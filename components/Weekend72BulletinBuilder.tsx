'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/utils/supabase';
import { getClubLogoUrl } from '@/components/FavoriteTeamSelector';
import { getMatchTimeMs, getUniqueMatchId, parseDateLocal } from '@/utils/themeEngine';

interface Weekend72BulletinBuilderProps {
  defaultStartWeek: number;
  dynamicLigHavuzu: Record<string, string[]>;
  toOfficialApiLeagueName: (rawCategory: string, country?: string) => string;
  onLoadWeekToSingleEditor?: (weekNum: number) => void;
}

interface PoolCandidateMatch {
  uid: string;
  fixture_id: number | string;
  api_league_id: number;
  category: string;
  country: string;
  date: string; // DD.MM.YYYY
  time: string; // HH:mm
  home_team: string;
  away_team: string;
  isCore: boolean;
  coreTag: string;
  specialPriority: number; // 3: Dev Derbi, 2: Özel Kulüp, 1: Özel Lig, 0: Diğer
  specialBadge: string;
  isManual?: boolean;
}

// 1) OTOMATİK SEÇİLEN ANA LİGLER (5 BÜYÜK LİG + SÜPER LİG + TFF 1. LİG)
const CORE_LEAGUE_BY_API_ID: Record<number, { category: string; shortLabel: string; order: number }> = {
  203: { category: 'Süper Lig', shortLabel: '🇹🇷 Süper Lig', order: 1 },
  204: { category: '1. Lig', shortLabel: '🇹🇷 1. Lig', order: 2 },
  39: { category: 'Premier League', shortLabel: '🇬🇧 Premier L.', order: 3 },
  140: { category: 'LaLiga', shortLabel: '🇪🇸 LaLiga', order: 4 },
  135: { category: 'Serie A', shortLabel: '🇮🇹 Serie A', order: 5 },
  78: { category: 'Bundesliga', shortLabel: '🇩🇪 Bundesliga', order: 6 },
  61: { category: 'Ligue 1', shortLabel: '🇫🇷 Ligue 1', order: 7 }
};

// 2) KALAN 5-6 MAÇ İÇİN TARANAN ÖZEL LİGLER
const SPECIAL_LEAGUE_BY_API_ID: Record<number, { category: string; group: string }> = {
  205: { category: '2. Lig', group: 'TFF_ALT' },
  552: { category: '3. Lig', group: 'TFF_ALT' },
  553: { category: '3. Lig', group: 'TFF_ALT' },
  554: { category: '3. Lig', group: 'TFF_ALT' },
  1027: { category: '3. Lig', group: 'TFF_ALT' },
  206: { category: 'Türkiye Kupası', group: 'TFF_ALT' },
  94: { category: 'Liga Portugal', group: 'PORTEKIZ' },
  88: { category: 'Eredivisie', group: 'HOLLANDA' },
  179: { category: 'Scottish Premiership', group: 'ISKOCYA' },
  197: { category: 'Super League Greece', group: 'YUNANISTAN' },
  144: { category: 'Belgian Pro League', group: 'BELCIKA' },
  40: { category: 'Championship', group: 'DIGER_AVRUPA' },
  45: { category: 'FA Cup', group: 'DIGER_AVRUPA' },
  48: { category: 'EFL Cup', group: 'DIGER_AVRUPA' },
  79: { category: '2. Bundesliga', group: 'DIGER_AVRUPA' },
  218: { category: 'Austrian Bundesliga', group: 'DIGER_AVRUPA' },
  207: { category: 'Swiss Super League', group: 'DIGER_AVRUPA' },
  119: { category: 'Danish Superliga', group: 'DIGER_AVRUPA' },
  103: { category: 'Eliteserien', group: 'DIGER_AVRUPA' },
  113: { category: 'Allsvenskan', group: 'DIGER_AVRUPA' },
  141: { category: 'LaLiga 2', group: 'DIGER_AVRUPA' },
  136: { category: 'Serie B', group: 'DIGER_AVRUPA' }
};

// ÖZEL KULÜP HAVUZU (KÖKLÜ TFF TAKIMLARI + AVRUPA DEVLERİ)
const PRIORITY_SPECIAL_CLUB_TOKENS: string[] = [
  // Türkiye Köklü Kulüpler
  'KARSIYAKA',
  'ESKISEHIRSPOR',
  'BURSASPOR',
  'ALTAY',
  'ALTINORDU',
  'BUCASPOR',
  'ANKARAGUCU',
  'SAKARYASPOR',
  'SANLIURFASPOR',
  'ELAZIGSPOR',
  'BATMAN PETROL',
  'VANSPOR',
  'GIRESUNSPOR',
  'ORDUSPOR',
  'BULANCAKSPOR',
  'DENIZLISPOR',
  'BALIKESIRSPOR',
  'MUGLASPOR',
  'KARS',
  // Portekiz
  'BENFICA',
  'PORTO',
  'SPORTING',
  'BRAGA',
  'GUIMARAES',
  // Hollanda
  'AJAX',
  'PSV',
  'FEYENOORD',
  'ALKMAAR',
  'TWENTE',
  // İskoçya
  'CELTIC',
  'RANGERS',
  'HEARTS',
  'ABERDEEN',
  // Yunanistan
  'OLYMPIACOS',
  'OLYMPIAKOS',
  'PANATHINAIKOS',
  'PAOK',
  'AEK',
  // Belçika & Diğer Avrupa Köklüleri
  'CLUB BRUGGE',
  'ANDERLECHT',
  'UNION ST',
  'GENK',
  'GENT',
  'STANDARD LIEGE',
  'SALZBURG',
  'STURM GRAZ',
  'RAPID WIEN',
  'YOUNG BOYS',
  'BASEL',
  'COPENHAGEN',
  'KOBENHAVN',
  'MIDTJYLLAND',
  'BRONDBY',
  'BODO',
  'ROSENBORG',
  'MALMO',
  'SCHALKE',
  'HAMBURGER',
  'HERTHA',
  'KAISERSLAUTERN',
  'LEEDS',
  'SUNDERLAND',
  'SHEFFIELD',
  'MIDDLESBROUGH',
  'COVENTRY',
  'WREXHAM',
  'SAMPDORIA',
  'PALERMO',
  'DEPORTIVO'
];

function normAscii(raw: string): string {
  return String(raw || '')
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C')
    .replace(/Ø/g, 'O')
    .replace(/Æ/g, 'AE')
    .replace(/ß/g, 'SS')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPrioritySpecialClub(teamName: string): boolean {
  const n = normAscii(teamName);
  if (!n) return false;
  return PRIORITY_SPECIAL_CLUB_TOKENS.some((tok) => n.includes(tok));
}

function formatDateObjToTr(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

function getDayNameTr(dateStr: string): string {
  const d = parseDateLocal(dateStr);
  return ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'][d.getDay()] || '';
}

function formatTurkeyDateTimeFromUnix(unixSec?: number, isoFallback?: string): {
  date: string;
  time: string;
} {
  const dt = unixSec ? new Date(unixSec * 1000) : new Date(isoFallback || Date.now());
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Istanbul',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(dt);
    const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
    const hh = get('hour') === '24' ? '00' : get('hour');
    return {
      date: `${get('day')}.${get('month')}.${get('year')}`,
      time: `${hh}:${get('minute')}`
    };
  } catch {
    return {
      date: formatDateObjToTr(dt),
      time: dt.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
    };
  }
}

function generateDateWindow(daysForward = 21): string[] {
  const list: string[] = [];
  const base = new Date();
  base.setHours(12, 0, 0, 0);
  for (let i = 0; i <= daysForward; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    list.push(formatDateObjToTr(d));
  }
  return list;
}

export default function Weekend72BulletinBuilder({
  defaultStartWeek,
  dynamicLigHavuzu,
  toOfficialApiLeagueName,
  onLoadWeekToSingleEditor
}: Weekend72BulletinBuilderProps) {
  const dateOptions = useMemo(() => generateDateWindow(21), []);

  const [startWeek, setStartWeek] = useState<number>(defaultStartWeek || 62);
  const [existingWeeksInfo, setExistingWeeksInfo] = useState<
    Record<number, { matches: number; preds: number }>
  >({});

  const [startDate, setStartDate] = useState<string>(dateOptions[0] || '');
  const [endDate, setEndDate] = useState<string>(dateOptions[3] || dateOptions[0] || '');
  const [startTime, setStartTime] = useState<string>('00:00');
  const [endTime, setEndTime] = useState<string>('23:59');

  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isSealing, setIsSealing] = useState<boolean>(false);
  const [quotaRem, setQuotaRem] = useState<string>('...');

  const [allCandidates, setAllCandidates] = useState<PoolCandidateMatch[]>([]);
  const [selectedMap, setSelectedMap] = useState<Record<string, PoolCandidateMatch>>({});

  const [builderSubTab, setBuilderSubTab] = useState<'SPECIAL' | 'CORE' | 'PREVIEW'>('SPECIAL');
  const [specialGroupFilter, setSpecialGroupFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Manuel Özel Maç Ekleme (Alt lig veya API'de henüz saati düşmemiş maçlar için)
  const [manCat, setManCat] = useState<string>('2. Lig');
  const [manDate, setManDate] = useState<string>(dateOptions[1] || dateOptions[0] || '');
  const [manTime, setManTime] = useState<string>('14:00');
  const [manHome, setManHome] = useState<string>('');
  const [manAway, setManAway] = useState<string>('');

  // İlk açılışta veritabanındaki en son bülten haftasını bulup otomatik bir sonrakini (ör. 62 -> 62,63,64) öner
  useEffect(() => {
    const detectNextStartWeek = async () => {
      const { data } = await supabase
        .from('matches_bulletin')
        .select('week_num')
        .order('week_num', { ascending: false })
        .limit(1);

      const maxWk = Number(data?.[0]?.week_num || 0);
      if (maxWk > 0) {
        setStartWeek(maxWk + 1);
      } else if (defaultStartWeek > 0) {
        setStartWeek(defaultStartWeek);
      }
    };
    detectNextStartWeek();

    // Varsayılan olarak yaklaşan Cuma-Pazartesi (veya bugün Cmt/Paz ise Bugün-Pazartesi) aralığını seç
    applyWeekendPreset(0);
  }, []);

  // Seçili 3 hedef haftada (N, N+1, N+2) önceden kayıtlı maç veya tahmin var mı kontrol et
  useEffect(() => {
    if (!startWeek || startWeek < 1) return;
    const targetWks = [startWeek, startWeek + 1, startWeek + 2];

    Promise.all([
      supabase.from('matches_bulletin').select('week_num').in('week_num', targetWks),
      supabase.from('player_predictions').select('week_num').in('week_num', targetWks).limit(1500)
    ]).then(([bRes, pRes]) => {
      const info: Record<number, { matches: number; preds: number }> = {
        [startWeek]: { matches: 0, preds: 0 },
        [startWeek + 1]: { matches: 0, preds: 0 },
        [startWeek + 2]: { matches: 0, preds: 0 }
      };
      (bRes.data || []).forEach((r: any) => {
        const w = Number(r.week_num);
        if (info[w]) info[w].matches += 1;
      });
      (pRes.data || []).forEach((r: any) => {
        const w = Number(r.week_num);
        if (info[w]) info[w].preds += 1;
      });
      setExistingWeeksInfo(info);
    });
  }, [startWeek]);

  // Hafta Sonu Tarih Kısayolu (offsetWeeks = 0 -> Bu Hafta Sonu, 1 -> Gelecek Hafta Sonu)
  const applyWeekendPreset = (offsetWeeks: 0 | 1, saturdayOnly = false) => {
    const now = new Date();
    now.setHours(12, 0, 0, 0);
    const day = now.getDay(); // 0:Paz, 5:Cum, 6:Cmt

    let friOffset = 0;
    if (offsetWeeks === 0) {
      if (day === 5) friOffset = 0;
      else if (day === 6) friOffset = saturdayOnly ? 0 : 0;
      else if (day === 0) friOffset = 0;
      else friOffset = (5 - day + 7) % 7;
    } else {
      const daysUntilThisFri = day <= 5 ? 5 - day : 5 - day + 7;
      friOffset = daysUntilThisFri + (day >= 5 || day === 0 ? 0 : 7);
      if (friOffset < 4) friOffset += 7;
    }

    const startObj = new Date(now);
    startObj.setDate(now.getDate() + friOffset + (saturdayOnly && offsetWeeks === 0 && day === 5 ? 1 : 0));

    // Bitiş her zaman o hafta sonunun Pazartesi gecesi
    const sDay = startObj.getDay();
    const daysToMonday = sDay === 1 ? 0 : sDay === 0 ? 1 : 8 - sDay;
    const endObj = new Date(startObj);
    endObj.setDate(startObj.getDate() + daysToMonday);

    const sStr = formatDateObjToTr(startObj);
    const eStr = formatDateObjToTr(endObj);

    if (dateOptions.includes(sStr)) setStartDate(sStr);
    if (dateOptions.includes(eStr)) setEndDate(eStr);
    setStartTime(startObj.getDay() === 5 ? '18:00' : '00:00');
    setEndTime('23:59');
  };

  // UYDUDAN HAFTA SONU MAÇLARINI ÇEK VE ANA (67) + ÖZEL KULÜPLER HAVUZUNA AYIR
  const handleScanWeekendFixtures = async () => {
    const sIdx = dateOptions.indexOf(startDate);
    const eIdx = dateOptions.indexOf(endDate);
    if (sIdx === -1 || eIdx === -1 || eIdx < sIdx) {
      alert('⚠️ Bitiş tarihi başlangıç tarihinden önce olamaz!');
      return;
    }

    const daysToScan = dateOptions.slice(sIdx, eIdx + 1);
    if (daysToScan.length > 5) {
      const ok = window.confirm(
        `Seçilen aralık ${daysToScan.length} gün (${daysToScan.length} API kontörü harcar). Devam edilsin mi?`
      );
      if (!ok) return;
    }

    const windowStartMs = getMatchTimeMs(startDate, startTime || '00:00');
    const windowEndMs = getMatchTimeMs(endDate, endTime || '23:59');

    setIsScanning(true);
    try {
      const rawPool: PoolCandidateMatch[] = [];
      const seenFixtureIds = new Set<string>();

      for (const trDate of daysToScan) {
        const [dd, mm, yyyy] = trDate.split('.');
        const isoDate = `${yyyy}-${mm}-${dd}`;

        const res = await fetch(
          `https://v3.football.api-sports.io/fixtures?date=${isoDate}&timezone=Europe/Istanbul`,
          {
            headers: {
              'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
              'x-rapidapi-host': 'v3.football.api-sports.io'
            },
            cache: 'no-store'
          }
        );

        const rem = res.headers.get('x-ratelimit-requests-remaining');
        if (rem !== null) setQuotaRem(rem);

        const json = await res.json();
        if (json?.errors && Object.keys(json.errors).length > 0) {
          alert('❌ API Uyarısı: ' + JSON.stringify(json.errors));
          setIsScanning(false);
          return;
        }

        const fixtures: any[] = Array.isArray(json?.response) ? json.response : [];

        fixtures.forEach((fix: any) => {
          const fixId = Number(fix?.fixture?.id || 0);
          if (!fixId || seenFixtureIds.has(String(fixId))) return;

          // Ertelenmiş / İptal edilmiş maçları bültene alma
          const stShort = String(fix?.fixture?.status?.short || 'NS').toUpperCase();
          if (['PST', 'CANC', 'ABD', 'AWD', 'WO'].includes(stShort)) return;

          const lgId = Number(fix?.league?.id || 0);
          const coreInfo = CORE_LEAGUE_BY_API_ID[lgId];
          const specInfo = SPECIAL_LEAGUE_BY_API_ID[lgId];

          const homeName = String(fix?.teams?.home?.name || '').trim();
          const awayName = String(fix?.teams?.away?.name || '').trim();
          if (!homeName || !awayName) return;

          const homeIsSpecial = isPrioritySpecialClub(homeName);
          const awayIsSpecial = isPrioritySpecialClub(awayName);

          // Ne Ana Lig ne Özel Lig ne de Özel Kulüp ise okyanusu şişirmemek için atla
          if (!coreInfo && !specInfo && !homeIsSpecial && !awayIsSpecial) return;

          // U19 / U21 / Kadın / Rezerv maçlarını dışla
          const combinedUpper = `${fix?.league?.name || ''} ${homeName} ${awayName}`.toUpperCase();
          if (/\b(U17|U18|U19|U20|U21|U23|WOMEN|FEMENINO|RESERVE|YOUTH)\b/.test(combinedUpper)) {
            return;
          }

          const { date: trMatchDate, time: trMatchTime } = formatTurkeyDateTimeFromUnix(
            fix?.fixture?.timestamp,
            fix?.fixture?.date
          );
          const kickMs = getMatchTimeMs(trMatchDate, trMatchTime);
          if (windowStartMs > 0 && kickMs < windowStartMs) return;
          if (windowEndMs > 0 && kickMs > windowEndMs) return;

          seenFixtureIds.add(String(fixId));

          const officialCat = coreInfo
            ? coreInfo.category
            : specInfo
            ? specInfo.category
            : toOfficialApiLeagueName(fix?.league?.name || '', fix?.league?.country || '');

          let specialPriority = 0;
          let specialBadge = '';
          if (!coreInfo) {
            if (homeIsSpecial && awayIsSpecial) {
              specialPriority = 3;
              specialBadge = '🔥🔥 DEV DERBİ';
            } else if (homeIsSpecial || awayIsSpecial) {
              specialPriority = 2;
              specialBadge = '⭐ ÖZEL KULÜP';
            } else if (specInfo) {
              specialPriority = 1;
              specialBadge = specInfo.category;
            }
          }

          rawPool.push({
            uid: `api-${fixId}`,
            fixture_id: fixId,
            api_league_id: lgId,
            category: officialCat,
            country: String(fix?.league?.country || ''),
            date: trMatchDate,
            time: trMatchTime,
            home_team: homeName,
            away_team: awayName,
            isCore: Boolean(coreInfo),
            coreTag: coreInfo?.shortLabel || '',
            specialPriority,
            specialBadge
          });
        });
      }

      rawPool.sort((a, b) => {
        const tA = getMatchTimeMs(a.date, a.time);
        const tB = getMatchTimeMs(b.date, b.time);
        return tA - tB || a.home_team.localeCompare(b.home_team, 'tr');
      });

      // Ana Havuzdaki (5 Büyük Lig + Süper Lig + 1. Lig) maçları otomatik seçili getir (72'yi aşmayacak şekilde)
      const nextSelected: Record<string, PoolCandidateMatch> = {};
      // Önceden eklenmiş manuel maçlar varsa koru
      Object.values(selectedMap).forEach((m) => {
        if (m.isManual) nextSelected[m.uid] = m;
      });

      rawPool
        .filter((m) => m.isCore)
        .forEach((m) => {
          if (Object.keys(nextSelected).length < 72) {
            nextSelected[m.uid] = m;
          }
        });

      setAllCandidates(rawPool);
      setSelectedMap(nextSelected);
      setBuilderSubTab('SPECIAL');
    } catch (err: any) {
      alert('❌ Uydu tarama hatası: ' + (err?.message || 'Bağlantı kurulamadı'));
    } finally {
      setIsScanning(false);
    }
  };

  const selectedListChronological = useMemo(() => {
    return Object.values(selectedMap).sort((a, b) => {
      const tA = getMatchTimeMs(a.date, a.time) || 0;
      const tB = getMatchTimeMs(b.date, b.time) || 0;
      if (tA !== tB) return tA - tB;
      return a.home_team.localeCompare(b.home_team, 'tr');
    });
  }, [selectedMap]);

  const totalSelected = selectedListChronological.length;
  const remainingTo72 = 72 - totalSelected;

  // Lig bazlı anlık dağılım özeti
  const leagueBreakdown = useMemo(() => {
    const counts: Record<string, number> = {
      'Süper Lig': 0,
      '1. Lig': 0,
      'Premier League': 0,
      LaLiga: 0,
      'Serie A': 0,
      Bundesliga: 0,
      'Ligue 1': 0,
      SPECIAL: 0
    };
    selectedListChronological.forEach((m) => {
      if (m.isCore && counts[m.category] !== undefined) {
        counts[m.category] += 1;
      } else {
        counts.SPECIAL += 1;
      }
    });
    return counts;
  }, [selectedListChronological]);

  const toggleCandidate = (m: PoolCandidateMatch) => {
    setSelectedMap((prev) => {
      const copy = { ...prev };
      if (copy[m.uid]) {
        delete copy[m.uid];
      } else {
        copy[m.uid] = m;
      }
      return copy;
    });
  };

  // Kalan boşluğu (ör. 5 veya 6 maç) farklı özel liglerden dengeli ve derbi öncelikli olarak 72'ye tamamla
  const handleAutoFillRemainingSpecials = () => {
    if (remainingTo72 <= 0) {
      alert('ℹ️ Havuz zaten 72 maça ulaşmış durumda!');
      return;
    }

    const availableSpecials = allCandidates
      .filter((m) => !m.isCore && !selectedMap[m.uid])
      .sort((a, b) => {
        if (b.specialPriority !== a.specialPriority) {
          return b.specialPriority - a.specialPriority;
        }
        return getMatchTimeMs(a.date, a.time) - getMatchTimeMs(b.date, b.time);
      });

    if (availableSpecials.length === 0) {
      alert('⚠️ Özel havuzda seçilebilecek maç bulunamadı. Önce tarih aralığını taratın.');
      return;
    }

    const picked: PoolCandidateMatch[] = [];
    const usedPerCat: Record<string, number> = {};

    // 1. Tur: Farklı liglerden en yüksek öncelikli (Derbi / Özel Kulüp) 1'er maç al (çeşitlilik garantisi)
    for (const cand of availableSpecials) {
      if (picked.length >= remainingTo72) break;
      if (cand.specialPriority >= 2 && !usedPerCat[cand.category]) {
        picked.push(cand);
        usedPerCat[cand.category] = 1;
      }
    }

    // 2. Tur: Hâlâ kontenjan kaldıysa sıradaki en yüksek öncelikli özel maçlarla 72'ye tamamla
    for (const cand of availableSpecials) {
      if (picked.length >= remainingTo72) break;
      if (!picked.some((p) => p.uid === cand.uid)) {
        picked.push(cand);
      }
    }

    setSelectedMap((prev) => {
      const copy = { ...prev };
      picked.forEach((p) => {
        copy[p.uid] = p;
      });
      return copy;
    });
  };

  const handleClearOnlySpecials = () => {
    setSelectedMap((prev) => {
      const copy: Record<string, PoolCandidateMatch> = {};
      Object.values(prev).forEach((m) => {
        if (m.isCore) copy[m.uid] = m;
      });
      return copy;
    });
  };

  const handleAddManualSpecialMatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manHome || !manAway || !manCat || !manDate) {
      alert('Lütfen lig, tarih, ev sahibi ve deplasman seçin!');
      return;
    }
    if (manHome === manAway) {
      alert('Ev sahibi ve deplasman aynı takım olamaz!');
      return;
    }

    const officialCat = toOfficialApiLeagueName(manCat);
    const uid = `manuel-${Date.now()}`;
    const item: PoolCandidateMatch = {
      uid,
      fixture_id: uid,
      api_league_id: 0,
      category: officialCat,
      country: '',
      date: manDate,
      time: manTime || '15:00',
      home_team: manHome,
      away_team: manAway,
      isCore: false,
      coreTag: '',
      specialPriority: 3,
      specialBadge: '✍️ MANUEL ÖZEL',
      isManual: true
    };

    setAllCandidates((prev) => [item, ...prev]);
    setSelectedMap((prev) => ({ ...prev, [uid]: item }));
    setManHome('');
    setManAway('');
  };

  const updateSelectedMatchDateTime = (uid: string, field: 'date' | 'time', val: string) => {
    setSelectedMap((prev) => {
      if (!prev[uid]) return prev;
      return {
        ...prev,
        [uid]: {
          ...prev[uid],
          [field]: val
        }
      };
    });
  };

  // KRONOLOJİK 3 BÜLTENİ (N, N+1, N+2) VERİTABANINA VE CANLI RADARA MÜHÜRLE
  const handleSealThreeBulletins = async () => {
    if (totalSelected !== 72) {
      alert(
        `⚠️ Tam 3 bülten (24 + 24 + 24) oluşturmak için seçili maç sayısı 72 olmalıdır!\n\nŞu an seçili: ${totalSelected} maç (${
          remainingTo72 > 0
            ? `${remainingTo72} özel maç daha ekleyin`
            : `${Math.abs(remainingTo72)} maç çıkarın`
        }).`
      );
      return;
    }

    const targetWeeks = [startWeek, startWeek + 1, startWeek + 2];
    const hasExistingPreds = targetWeeks.some((w) => (existingWeeksInfo[w]?.preds || 0) > 0);
    const hasExistingMatches = targetWeeks.some((w) => (existingWeeksInfo[w]?.matches || 0) > 0);

    if (hasExistingPreds) {
      const warnOk = window.confirm(
        `🚨 KRİTİK UYARI!\n${targetWeeks.join(', ')}. Haftalardan en az birinde yarışmacıların girmiş olduğu TAHMİNLER mevcut!\n\nÜzerine yazarsanız maç sıraları değişeceği için mevcut tahminler kayabilir. Yine de devam edilsin mi?`
      );
      if (!warnOk) return;
    } else if (hasExistingMatches) {
      const ok = window.confirm(
        `${targetWeeks.join(', ')}. Haftalarda kayıtlı taslak bülten maçları güncellenecek. Onaylıyor musunuz?`
      );
      if (!ok) return;
    } else {
      const ok = window.confirm(
        `✅ 72 Maç başlama saatine göre kronolojik sıralanıp:\n• ${startWeek}. Hafta (1–24. Maç)\n• ${
          startWeek + 1
        }. Hafta (25–48. Maç)\n• ${
          startWeek + 2
        }. Hafta (49–72. Maç)\nolarak 3 bültene mühürlenecek. Onaylıyor musunuz?`
      );
      if (!ok) return;
    }

    setIsSealing(true);
    try {
      const chunks = [
        selectedListChronological.slice(0, 24),
        selectedListChronological.slice(24, 48),
        selectedListChronological.slice(48, 72)
      ];

      const bulletinPayload: any[] = [];
      const liveMappingPayload: any[] = [];

      chunks.forEach((chunk24, bIdx) => {
        const wk = startWeek + bIdx;
        chunk24.forEach((m, idx) => {
          const matchIndex = idx + 1;
          const numericApiId =
            m.fixture_id &&
            !String(m.fixture_id).startsWith('manuel-') &&
            !String(m.fixture_id).startsWith('temp-')
              ? parseInt(String(m.fixture_id), 10)
              : null;

          bulletinPayload.push({
            week_num: wk,
            match_index: matchIndex,
            category: toOfficialApiLeagueName(m.category, m.country),
            match_date: m.date,
            match_time: m.time,
            home_team: String(m.home_team).trim(),
            away_team: String(m.away_team).trim(),
            api_match_id: numericApiId
          });

          if (numericApiId) {
            liveMappingPayload.push({
              id: getUniqueMatchId(wk, matchIndex),
              api_match_id: numericApiId
            });
          }
        });
      });

      const { error: bulErr } = await supabase
        .from('matches_bulletin')
        .upsert(bulletinPayload, { onConflict: 'week_num,match_index' });
      if (bulErr) throw bulErr;

      if (liveMappingPayload.length > 0) {
        await supabase
          .from('live_matches')
          .upsert(liveMappingPayload, { onConflict: 'id' });
      }

      await supabase.rpc('sync_etml_weeks', {
        p_from_week: startWeek,
        p_to_week: startWeek + 2,
        p_force: false
      });

      setExistingWeeksInfo({
        [startWeek]: { matches: 24, preds: existingWeeksInfo[startWeek]?.preds || 0 },
        [startWeek + 1]: { matches: 24, preds: existingWeeksInfo[startWeek + 1]?.preds || 0 },
        [startWeek + 2]: { matches: 24, preds: existingWeeksInfo[startWeek + 2]?.preds || 0 }
      });

      alert(
        `🎉 MUHTEŞEM! 72 Maç kronolojik olarak mühürlendi:\n\n• ${startWeek}. Hafta (24 Maç)\n• ${
          startWeek + 1
        }. Hafta (24 Maç)\n• ${startWeek + 2}. Hafta (24 Maç)`
      );
    } catch (e: any) {
      alert('❌ Kayıt hatası: ' + (e?.message || 'Bilinmeyen hata'));
    } finally {
      setIsSealing(false);
    }
  };

  // Özel Havuz listesi (Önce seçilip seçilmediği ve derbi/özel kulüp önceliğiyle sıralı)
  const filteredSpecialCandidates = useMemo(() => {
    const q = normAscii(searchQuery);
    return allCandidates
      .filter((m) => !m.isCore)
      .filter((m) => {
        if (specialGroupFilter === 'PRIORITY') return m.specialPriority >= 2 || Boolean(selectedMap[m.uid]);
        if (specialGroupFilter !== 'ALL') {
          const grp = SPECIAL_LEAGUE_BY_API_ID[m.api_league_id]?.group || (m.category.includes('Lig') ? 'TFF_ALT' : 'DIGER_AVRUPA');
          if (grp !== specialGroupFilter) return false;
        }
        if (!q) return true;
        return normAscii(`${m.home_team} ${m.away_team} ${m.category} ${m.country}`).includes(q);
      })
      .sort((a, b) => {
        const aSel = selectedMap[a.uid] ? 1 : 0;
        const bSel = selectedMap[b.uid] ? 1 : 0;
        if (bSel !== aSel) return bSel - aSel;
        if (b.specialPriority !== a.specialPriority) return b.specialPriority - a.specialPriority;
        return getMatchTimeMs(a.date, a.time) - getMatchTimeMs(b.date, b.time);
      });
  }, [allCandidates, specialGroupFilter, searchQuery, selectedMap]);

  const filteredCoreCandidates = useMemo(() => {
    const q = normAscii(searchQuery);
    return allCandidates
      .filter((m) => m.isCore)
      .filter((m) => {
        if (!q) return true;
        return normAscii(`${m.home_team} ${m.away_team} ${m.category}`).includes(q);
      })
      .sort((a, b) => {
        const oA = CORE_LEAGUE_BY_API_ID[a.api_league_id]?.order || 99;
        const oB = CORE_LEAGUE_BY_API_ID[b.api_league_id]?.order || 99;
        if (oA !== oB) return oA - oB;
        return getMatchTimeMs(a.date, a.time) - getMatchTimeMs(b.date, b.time);
      });
  }, [allCandidates, searchQuery]);

  const manualTeamsForCat = useMemo(() => {
    const list = dynamicLigHavuzu[manCat] || [];
    return [...list].sort((a, b) => a.localeCompare(b, 'tr'));
  }, [dynamicLigHavuzu, manCat]);

  const allFotmobCats = useMemo(
    () => Object.keys(dynamicLigHavuzu).sort((a, b) => a.localeCompare(b, 'tr')),
    [dynamicLigHavuzu]
  );

  return (
    <div className="w-full flex flex-col gap-4">
      {/* 1) ÜST KUMANDA KARTI: TARİH ARALIĞI + HEDEF 3 BÜLTEN HAFTASI + UYDU TARAMA */}
      <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-4 shadow-xl flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-black text-amber-400 uppercase tracking-wider flex items-center gap-2">
              <span>⚡</span> 72 MAÇLIK HAFTA SONU 3&apos;LÜ BÜLTEN MOTORU (24 + 24 + 24)
            </h3>
            <p className="text-[11px] text-slate-400 font-semibold mt-0.5">
              5 Büyük Lig (48) + Süper Lig (9) + 1. Lig (10) otomatik çekilir; kalan 5–6 maç Özel Kulüplerden tamamlanıp kronolojik 3 bültene bölünür.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applyWeekendPreset(0, false)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10.5px] font-black text-cyan-300 cursor-pointer"
            >
              📅 Bu Hafta Sonu (Cum–Pzt)
            </button>
            <button
              type="button"
              onClick={() => applyWeekendPreset(1, false)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10.5px] font-black text-amber-300 cursor-pointer"
            >
              📅 Gelecek Hafta Sonu (Cum–Pzt)
            </button>
            {quotaRem !== '...' && (
              <span className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[10.5px] font-black text-emerald-400">
                📡 Kota: {quotaRem}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-black text-slate-400 uppercase">İlk Gün</label>
            <select
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-slate-950 border border-slate-700 text-cyan-300 text-xs font-bold px-2.5 py-2 rounded-xl outline-none cursor-pointer"
            >
              {dateOptions.map((d) => (
                <option key={`w72-s-${d}`} value={d}>
                  {d} ({getDayNameTr(d)})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-black text-slate-400 uppercase">İlk Saat</label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="bg-slate-950 border border-slate-700 text-amber-300 text-xs font-bold px-2.5 py-2 rounded-xl outline-none cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-black text-slate-400 uppercase">Son Gün</label>
            <select
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-slate-950 border border-slate-700 text-cyan-300 text-xs font-bold px-2.5 py-2 rounded-xl outline-none cursor-pointer"
            >
              {dateOptions.map((d) => (
                <option key={`w72-e-${d}`} value={d}>
                  {d} ({getDayNameTr(d)})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-black text-slate-400 uppercase">Son Saat</label>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="bg-slate-950 border border-slate-700 text-amber-300 text-xs font-bold px-2.5 py-2 rounded-xl outline-none cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-black text-indigo-300 uppercase">
              Hedef 3 Bülten
            </label>
            <select
              value={startWeek}
              onChange={(e) => setStartWeek(Number(e.target.value))}
              className="bg-indigo-950 border border-indigo-500/60 text-white text-xs font-black px-2.5 py-2 rounded-xl outline-none cursor-pointer"
            >
              {[...Array(96)].map((_, idx) => {
                const w = idx + 1;
                return (
                  <option key={`swk-${w}`} value={w}>
                    {w} - {w + 1} - {w + 2}. HAFTA
                  </option>
                );
              })}
            </select>
          </div>

          <button
            type="button"
            disabled={isScanning}
            onClick={handleScanWeekendFixtures}
            className="col-span-2 sm:col-span-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wider shadow-[0_0_18px_rgba(245,158,11,0.4)] cursor-pointer"
          >
            {isScanning ? '⏳ TARANIYOR...' : '🛰️ HAVUZU ÇEK'}
          </button>
        </div>

        {/* HEDEF 3 HAFTA DOLULUK UYARISI */}
        <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-bold">
          {[startWeek, startWeek + 1, startWeek + 2].map((wk) => {
            const inf = existingWeeksInfo[wk];
            const hasP = (inf?.preds || 0) > 0;
            const hasM = (inf?.matches || 0) > 0;
            return (
              <span
                key={`wkst-${wk}`}
                className={`px-2.5 py-1 rounded-lg border ${
                  hasP
                    ? 'bg-rose-950/70 border-rose-500/50 text-rose-300'
                    : hasM
                    ? 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                    : 'bg-slate-950 border-slate-800 text-emerald-400'
                }`}
              >
                {wk}. Hafta:{' '}
                {hasP
                  ? `⚠️ ${inf.preds} Tahmin Var!`
                  : hasM
                  ? `${inf.matches} Taslak Maç Var`
                  : '✓ Boş (Hazır)'}
              </span>
            );
          })}
        </div>
      </div>

      {/* 2) CANLI 72 MAÇ SAYACI VE LİG DAĞILIMI BAR */}
      <div className="sticky top-2 z-30 bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-2xl p-3 shadow-2xl flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-black">
            <span className="px-2 py-1 rounded-lg bg-rose-950/80 border border-rose-500/40 text-rose-200">
              🇹🇷 SL: {leagueBreakdown['Süper Lig']}
            </span>
            <span className="px-2 py-1 rounded-lg bg-rose-950/80 border border-rose-500/40 text-rose-200">
              🇹🇷 1.Lig: {leagueBreakdown['1. Lig']}
            </span>
            <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200">
              🇬🇧 PL: {leagueBreakdown['Premier League']}
            </span>
            <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200">
              🇪🇸 LaLiga: {leagueBreakdown.LaLiga}
            </span>
            <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200">
              🇮🇹 Serie A: {leagueBreakdown['Serie A']}
            </span>
            <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200">
              🇩🇪 Bund: {leagueBreakdown.Bundesliga}
            </span>
            <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200">
              🇫🇷 L1: {leagueBreakdown['Ligue 1']}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300">
              ⭐ Özel Seçki: {leagueBreakdown.SPECIAL}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {remainingTo72 > 0 && allCandidates.length > 0 && (
              <button
                type="button"
                onClick={handleAutoFillRemainingSpecials}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black cursor-pointer shadow"
              >
                ✨ Kalan {remainingTo72} Maçı Özel Havuzdan Tamamla
              </button>
            )}

            {leagueBreakdown.SPECIAL > 0 && (
              <button
                type="button"
                onClick={handleClearOnlySpecials}
                className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-300 text-[10.5px] font-bold cursor-pointer"
              >
                🧹 Özel Seçimi Sıfırla
              </button>
            )}

            <div
              className={`px-3.5 py-1.5 rounded-xl font-black text-xs sm:text-sm border tabular-nums ${
                totalSelected === 72
                  ? 'bg-emerald-600 text-white border-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.5)]'
                  : totalSelected < 72
                  ? 'bg-amber-500/20 text-amber-300 border-amber-400/60'
                  : 'bg-rose-600/25 text-rose-300 border-rose-500/60'
              }`}
            >
              {totalSelected} / 72 MAÇ{' '}
              {remainingTo72 > 0
                ? `(${remainingTo72} Eksik)`
                : remainingTo72 < 0
                ? `(${Math.abs(remainingTo72)} Fazla)`
                : '✓ HAZIR'}
            </div>
          </div>
        </div>

        {/* ALT GÖRÜNÜM SEKMELERİ */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1 border-t border-slate-800">
          <button
            type="button"
            onClick={() => setBuilderSubTab('SPECIAL')}
            className={`py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wide cursor-pointer transition-all ${
              builderSubTab === 'SPECIAL'
                ? 'bg-amber-500 text-slate-950 shadow'
                : 'bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
            }`}
          >
            ⭐ 1. Özel Kulüpler Havuzu ({leagueBreakdown.SPECIAL} Seçili)
          </button>

          <button
            type="button"
            onClick={() => setBuilderSubTab('CORE')}
            className={`py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wide cursor-pointer transition-all ${
              builderSubTab === 'CORE'
                ? 'bg-cyan-500 text-slate-950 shadow'
                : 'bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
            }`}
          >
            🏆 2. Ana Ligler ({totalSelected - leagueBreakdown.SPECIAL} Seçili)
          </button>

          <button
            type="button"
            onClick={() => setBuilderSubTab('PREVIEW')}
            className={`py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wide cursor-pointer transition-all ${
              builderSubTab === 'PREVIEW'
                ? 'bg-emerald-500 text-slate-950 shadow'
                : 'bg-slate-950 text-emerald-300 border border-emerald-500/30 hover:bg-slate-800'
            }`}
          >
            📦 3. Kronolojik 3 Bülten &amp; Kaydet ({startWeek}–{startWeek + 2})
          </button>
        </div>
      </div>

      {/* 3) SEKME İÇERİKLERİ */}
      {builderSubTab === 'SPECIAL' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-4">
          {/* MANUEL ÖZEL MAÇ EKLEME ŞERİDİ (KARŞIYAKA / ESKİŞEHİRSPOR VB. API'DE YOKSA DİREKT EKLE) */}
          <form
            onSubmit={handleAddManualSpecialMatch}
            className="bg-slate-950 border border-fuchsia-500/35 rounded-xl p-3 flex flex-col gap-2.5"
          >
            <div className="text-[10.5px] font-black text-fuchsia-300 uppercase tracking-wider">
              ✍️ Manuel Özel Maç Ekle (Alt Lig veya API&apos;ye Düşmemiş Özel Maçları 72 Havuzuna Dahil Et)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-end">
              <select
                value={manCat}
                onChange={(e) => {
                  setManCat(e.target.value);
                  setManHome('');
                  setManAway('');
                }}
                className="bg-slate-900 border border-slate-700 text-white text-xs font-bold px-2.5 py-2 rounded-lg outline-none"
              >
                {allFotmobCats.map((c) => (
                  <option key={`m72-c-${c}`} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={manDate}
                onChange={(e) => setManDate(e.target.value)}
                className="bg-slate-900 border border-slate-700 text-cyan-300 text-xs font-bold px-2.5 py-2 rounded-lg outline-none"
              >
                {dateOptions.map((d) => (
                  <option key={`m72-d-${d}`} value={d}>
                    {d} ({getDayNameTr(d)})
                  </option>
                ))}
              </select>

              <input
                type="time"
                value={manTime}
                onChange={(e) => setManTime(e.target.value)}
                className="bg-slate-900 border border-slate-700 text-amber-300 text-xs font-bold px-2.5 py-2 rounded-lg outline-none"
              />

              <select
                value={manHome}
                onChange={(e) => setManHome(e.target.value)}
                className="bg-slate-900 border border-slate-700 text-emerald-300 text-xs font-bold px-2.5 py-2 rounded-lg outline-none"
              >
                <option value="">-- Ev Sahibi --</option>
                {manualTeamsForCat.map((t) => (
                  <option key={`m72-h-${t}`} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <select
                value={manAway}
                onChange={(e) => setManAway(e.target.value)}
                className="bg-slate-900 border border-slate-700 text-fuchsia-300 text-xs font-bold px-2.5 py-2 rounded-lg outline-none"
              >
                <option value="">-- Deplasman --</option>
                {manualTeamsForCat.map((t) => (
                  <option key={`m72-a-${t}`} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                className="py-2 px-3 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-black uppercase cursor-pointer"
              >
                + Havuza Ekle
              </button>
            </div>
          </form>

          {/* ÖZEL KULÜP VE ÜLKE FİLTRELERİ */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'ALL', label: 'Tüm Özel Havuz' },
                { id: 'PRIORITY', label: '⭐ Sadece Özel Kulüpler & Derbiler' },
                { id: 'TFF_ALT', label: '🇹🇷 TFF 2./3. Lig & Kupa' },
                { id: 'PORTEKIZ', label: '🇵🇹 Portekiz' },
                { id: 'HOLLANDA', label: '🇳🇱 Hollanda' },
                { id: 'ISKOCYA', label: '🏴󠁧󠁢󠁳󠁣󠁴󠁿 İskoçya' },
                { id: 'YUNANISTAN', label: '🇬🇷 Yunanistan' },
                { id: 'BELCIKA', label: '🇧🇪 Belçika' },
                { id: 'DIGER_AVRUPA', label: '🌍 Diğer Avrupa' }
              ].map((flt) => (
                <button
                  key={flt.id}
                  type="button"
                  onClick={() => setSpecialGroupFilter(flt.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[10.5px] font-black border cursor-pointer ${
                    specialGroupFilter === flt.id
                      ? 'bg-amber-500 text-slate-950 border-amber-300'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {flt.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="🔍 Takım veya lig ara (Benfica, Celtic, Karşıyaka...)"
              className="w-full sm:w-64 bg-slate-950 border border-slate-700 text-white text-xs font-bold px-3 py-1.5 rounded-xl outline-none"
            />
          </div>

          {filteredSpecialCandidates.length === 0 ? (
            <div className="py-12 text-center text-slate-500 font-bold text-xs">
              {allCandidates.length === 0
                ? 'Yukarıdan tarih aralığını seçip "🛰️ HAVUZU ÇEK" butonuna basın.'
                : 'Bu filtrede maç bulunamadı.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[58vh] overflow-y-auto custom-scrollbar pr-1">
              {filteredSpecialCandidates.map((m) => {
                const isPicked = Boolean(selectedMap[m.uid]);
                const hLogo = getClubLogoUrl(m.home_team);
                const aLogo = getClubLogoUrl(m.away_team);

                return (
                  <div
                    key={m.uid}
                    onClick={() => toggleCandidate(m)}
                    className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                      isPicked
                        ? 'bg-emerald-950/50 border-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.25)]'
                        : m.specialPriority === 3
                        ? 'bg-amber-950/25 border-amber-500/50 hover:border-amber-400'
                        : m.specialPriority === 2
                        ? 'bg-slate-950 border-indigo-500/40 hover:border-indigo-400'
                        : 'bg-slate-950 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-lg font-black text-xs flex items-center justify-center shrink-0 ${
                          isPicked
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {isPicked ? '✓' : '+'}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs sm:text-[13px] font-black text-white truncate">
                          {hLogo && <img src={hLogo} alt="" className="w-4 h-4 object-contain shrink-0" />}
                          <span className="truncate">{m.home_team}</span>
                          <span className="text-slate-500">-</span>
                          {aLogo && <img src={aLogo} alt="" className="w-4 h-4 object-contain shrink-0" />}
                          <span className="truncate">{m.away_team}</span>
                        </div>
                        <div className="text-[10px] font-bold text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="text-cyan-400">
                            {m.date} ({getDayNameTr(m.date)})
                          </span>
                          <span>•</span>
                          <span className="text-amber-400">{m.time}</span>
                          <span>•</span>
                          <span className="text-fuchsia-300">{m.category}</span>
                        </div>
                      </div>
                    </div>

                    {m.specialPriority >= 2 && (
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-md text-[9.5px] font-black ${
                          m.specialPriority === 3
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-indigo-950 text-indigo-300 border border-indigo-500/40'
                        }`}
                      >
                        {m.specialBadge}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {builderSubTab === 'CORE' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-black text-cyan-300">
              🏆 Ana Ligler Havuzu (İstemediğiniz Cuma erken / Pazartesi geç maçın tikini kaldırıp Özel Seçkiye yer açabilirsiniz)
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="🔍 Ana lig maçı ara..."
              className="w-full sm:w-60 bg-slate-950 border border-slate-700 text-white text-xs font-bold px-3 py-1.5 rounded-xl outline-none"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[60vh] overflow-y-auto custom-scrollbar pr-1">
            {filteredCoreCandidates.map((m) => {
              const isPicked = Boolean(selectedMap[m.uid]);
              return (
                <div
                  key={m.uid}
                  onClick={() => toggleCandidate(m)}
                  className={`p-2.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                    isPicked
                      ? 'bg-cyan-950/35 border-cyan-500/60'
                      : 'bg-slate-950/60 border-slate-800 opacity-60 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-6 h-6 rounded-md font-black text-xs flex items-center justify-center shrink-0 ${
                        isPicked ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {isPicked ? '✓' : '+'}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-white truncate">
                        {m.home_team} - {m.away_team}
                      </div>
                      <div className="text-[10px] font-bold text-slate-400">
                        <span className="text-cyan-400">
                          {m.date} ({getDayNameTr(m.date)})
                        </span>{' '}
                        • <span className="text-amber-400">{m.time}</span> •{' '}
                        <span className="text-emerald-300">{m.coreTag}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {builderSubTab === 'PREVIEW' && (
        <div className="flex flex-col gap-4">
          {/* 3 ARDIŞIK BÜLTEN KRONOLOJİK ÖNİZLEME TABLOSU */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
            {[0, 1, 2].map((bIdx) => {
              const wk = startWeek + bIdx;
              const slice24 = selectedListChronological.slice(bIdx * 24, (bIdx + 1) * 24);
              const firstM = slice24[0];
              const lastM = slice24[slice24.length - 1];

              return (
                <div
                  key={`prev-bul-${wk}`}
                  className="bg-slate-900 border border-indigo-500/40 rounded-2xl p-3.5 flex flex-col gap-2.5 shadow-xl"
                >
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <div>
                      <div className="text-sm font-black text-indigo-300">
                        📦 {wk}. HAFTA BÜLTENİ ({slice24.length}/24)
                      </div>
                      <div className="text-[10px] font-bold text-slate-400">
                        {firstM && lastM
                          ? `${firstM.date} ${firstM.time} → ${lastM.date} ${lastM.time}`
                          : 'Henüz maç düşmedi'}
                      </div>
                    </div>

                    {onLoadWeekToSingleEditor && (existingWeeksInfo[wk]?.matches || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => onLoadWeekToSingleEditor(wk)}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-black text-cyan-300 cursor-pointer"
                      >
                        Tekli Editörde Aç ↗
                      </button>
                    )}
                  </div>

                  <div className="max-h-[54vh] overflow-y-auto custom-scrollbar pr-1 space-y-1.5">
                    {slice24.map((m, idx) => (
                      <div
                        key={`pcard-${m.uid}`}
                        className={`p-2 rounded-xl border flex flex-col gap-1 ${
                          m.isCore
                            ? 'bg-slate-950 border-slate-800'
                            : 'bg-amber-950/20 border-amber-500/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-5 h-5 rounded bg-indigo-950 border border-indigo-500/50 text-indigo-300 text-[10px] font-black flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="text-[11.5px] font-black text-white truncate">
                              {m.home_team} - {m.away_team}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleCandidate(m)}
                            title="72 Havuzundan Çıkar"
                            className="text-rose-400 hover:text-white text-[10px] font-black px-1.5 cursor-pointer shrink-0"
                          >
                            ✖
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-1 pl-6 text-[10px] font-bold">
                          <span className={m.isCore ? 'text-fuchsia-300' : 'text-amber-300'}>
                            {!m.isCore && '⭐ '}
                            {m.category}
                          </span>
                          <div className="flex items-center gap-1">
                            <select
                              value={m.date}
                              onChange={(e) =>
                                updateSelectedMatchDateTime(m.uid, 'date', e.target.value)
                              }
                              className="bg-slate-900 border border-slate-700 text-cyan-300 rounded px-1 py-0.5 text-[9.5px] outline-none cursor-pointer"
                            >
                              {Array.from(new Set([m.date, ...dateOptions])).map((d) => (
                                <option key={`ed-${m.uid}-${d}`} value={d}>
                                  {d}
                                </option>
                              ))}
                            </select>
                            <input
                              type="time"
                              value={m.time}
                              onChange={(e) =>
                                updateSelectedMatchDateTime(m.uid, 'time', e.target.value)
                              }
                              className="bg-slate-900 border border-slate-700 text-amber-300 rounded px-1 py-0.5 text-[9.5px] w-[62px] outline-none cursor-pointer"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* TEK TUŞLA 3 BÜLTENİ MÜHÜRLEME BUTONU */}
          <button
            type="button"
            disabled={isSealing}
            onClick={handleSealThreeBulletins}
            className={`w-full py-4 rounded-2xl font-black text-xs sm:text-sm uppercase tracking-widest transition-all cursor-pointer ${
              totalSelected === 72 && !isSealing
                ? 'bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-600 hover:from-emerald-500 hover:to-emerald-500 text-white shadow-[0_0_25px_rgba(16,185,129,0.5)]'
                : 'bg-slate-800 text-slate-400 border border-slate-700'
            }`}
          >
            {isSealing
              ? '⏳ 3 BÜLTEN KRONOLOJİK MÜHÜRLENİYOR...'
              : `🚀 72 MAÇI KRONOLOJİK SIRALA VE 3 BÜLTENE MÜHÜRLE (${startWeek} • ${
                  startWeek + 1
                } • ${startWeek + 2}. HAFTA)`}
          </button>
        </div>
      )}
    </div>
  );
}