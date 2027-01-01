'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/utils/supabase';
import { getClubLogoUrl } from '@/components/FavoriteTeamSelector';
import { parseDateLocal, getUniqueMatchId, getMatchTimeMs } from '@/utils/themeEngine';

interface DraftPoolMatch {
  pool_key: string;
  api_match_id: string;
  category: string;
  match_date: string;
  match_time: string;
  kickoff_ms: number;
  home_team: string;
  away_team: string;
  pool_type?: string;
  extra_meta?: Record<string, any>;
  created_at?: string;
}

interface CustomFilterOption {
  id: string;
  ad: string;
  apiAd: string;
  isCustom: boolean;
}

interface GeneratedBulletinSlice {
  weekNum: number;
  matches: DraftPoolMatch[];
}

interface UnlimitedBulletinPoolProps {
  dynamicLigHavuzu: Record<string, string[]>;
  updateLigHavuzu: (newHavuz: Record<string, string[]>) => void;
  toOfficialApiLeagueName: (rawCategory: string, country?: string) => string;
  getEffectiveFotmobTeams: (
    category: string,
    pool: Record<string, string[]>,
    searchAll?: boolean
  ) => string[];
  fotmobMasterHavuzu: Record<string, string[]>;
  populerLigSecenekleri: Array<{
    id: string;
    ad: string;
    apiAd: string;
    country: string;
  }>;
  checkIsTurkishLeague: (category: string) => boolean;
}

const LOCAL_STORAGE_POOL_KEY = 'etml_raw_selection_pool_v3';

function generateDaysRange(daysCount: number): string[] {
  const dates: string[] = [];
  const baseDate = new Date();
  if (baseDate.getHours() < 3) {
    baseDate.setDate(baseDate.getDate() - 1);
  }
  for (let i = 0; i < daysCount; i++) {
    const temp = new Date(baseDate);
    temp.setDate(baseDate.getDate() + i);
    const dd = String(temp.getDate()).padStart(2, '0');
    const mm = String(temp.getMonth() + 1).padStart(2, '0');
    dates.push(`${dd}.${mm}.${temp.getFullYear()}`);
  }
  return dates;
}

function getShortDayTr(rawDate: string): string {
  const parts = String(rawDate || '').trim().split('.');
  if (parts.length === 3) {
    const d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]), 12, 0, 0);
    if (!isNaN(d.getTime())) {
      return ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'][d.getDay()] || '';
    }
  }
  return '';
}

function normKeyTr(raw: string): string {
  return String(raw || '')
    .trim()
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C')
    .replace(/[^A-Z0-9]/g, '');
}

function buildMatchSig(dateStr: string, home: string, away: string): string {
  return `sig:${String(dateStr || '').trim()}|${normKeyTr(home)}|${normKeyTr(away)}`;
}

function computeExactKickoffMs(dateStr: string, timeStr: string, exactApiMs?: number): number {
  if (exactApiMs && !Number.isNaN(exactApiMs) && exactApiMs > 0) {
    return exactApiMs;
  }
  const cleanTime = String(timeStr || '20:00').trim();
  const ms = getMatchTimeMs(dateStr, cleanTime);
  if (ms && !Number.isNaN(ms) && ms > 0) return ms;

  const d = parseDateLocal(dateStr);
  const parts = cleanTime.split(':');
  d.setHours(
    parseInt(parts[0] || '20', 10) || 20,
    parseInt(parts[1] || '0', 10) || 0,
    parseInt(parts[2] || '0', 10) || 0,
    0
  );
  return d.getTime();
}

export default function UnlimitedBulletinPool({
  dynamicLigHavuzu,
  updateLigHavuzu,
  toOfficialApiLeagueName,
  getEffectiveFotmobTeams,
  fotmobMasterHavuzu,
  populerLigSecenekleri,
  checkIsTurkishLeague
}: UnlimitedBulletinPoolProps) {
  const availableDates = useMemo(() => generateDaysRange(35), []);

  // İKİ NET AŞAMA: 'secim' (Hiçbir hafta numarası görünmez) | 'uyarlandi' (Bültene Uyarla'ya basınca açılır)
  const [stage, setStage] = useState<'secim' | 'uyarlandi'>('secim');

  // SEÇİLEN HAM MAÇ HAVUZU
  const [poolMatches, setPoolMatches] = useState<DraftPoolMatch[]>([]);
  const [publishedLookup, setPublishedLookup] = useState<Record<string, boolean>>({});
  const [showSelectedDrawer, setShowSelectedDrawer] = useState<boolean>(false);

  // "BÜLTENE UYARLA" DEDİĞİMİZDE OLUŞAN HAFTALAR VE ARTAN TASLAKLAR
  const [generatedSlices, setGeneratedSlices] = useState<GeneratedBulletinSlice[]>([]);
  const [generatedLeftovers, setGeneratedLeftovers] = useState<DraftPoolMatch[]>([]);
  const [expandedGeneratedWeeks, setExpandedGeneratedWeeks] = useState<Record<number, boolean>>({});
  const [isAdapting, setIsAdapting] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [infoMessage, setInfoMessage] = useState<string>('');

  // SEÇİM KAYNAĞI (UYDU / MANUEL)
  const [sourceTab, setSourceTab] = useState<'uydu' | 'manuel'>('uydu');

  // UYDU FİKSTÜR FİLTRELERİ
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(true);
  const [startDate, setStartDate] = useState<string>(() => availableDates[0] || '');
  const [endDate, setEndDate] = useState<string>(() => availableDates[3] || availableDates[0] || '');
  const [startTime, setStartTime] = useState<string>('00:00');
  const [endTime, setEndTime] = useState<string>('23:59');
  const [selectedLeagues, setSelectedLeagues] = useState<string[]>([]);
  const [customFilters, setCustomFilters] = useState<CustomFilterOption[]>([]);
  const [customFilterInput, setCustomFilterInput] = useState<string>('');
  const [keepPreviousFetched, setKeepPreviousFetched] = useState<boolean>(true);
  const [uyduSearchQuery, setUyduSearchQuery] = useState<string>('');
  const [apiFixtures, setApiFixtures] = useState<any[]>([]);
  const [isFetchingApi, setIsFetchingApi] = useState<boolean>(false);

  // MANUEL FOTMOB EKLEME
  const [isPoolManagerOpen, setIsPoolManagerOpen] = useState<boolean>(false);
  const [selectedManageLeague, setSelectedManageLeague] = useState<string>('');
  const [newLeagueNameInput, setNewLeagueNameInput] = useState<string>('');
  const [newTeamName, setNewTeamName] = useState<string>('');
  const [manuelLig, setManuelLig] = useState<string>('');
  const [manuelTarih, setManuelTarih] = useState<string>(() => availableDates[0] || '');
  const [manuelSaat, setManuelSaat] = useState<string>('20:00');
  const [manuelEv, setManuelEv] = useState<string>('');
  const [manuelDep, setManuelDep] = useState<string>('');
  const [manuelTeamSearch, setManuelTeamSearch] = useState<string>('');
  const [manuelSearchAll, setManuelSearchAll] = useState<boolean>(false);
  const [manuelQuickSecondTap, setManuelQuickSecondTap] = useState<boolean>(true);

  const saveLocalBackup = (list: DraftPoolMatch[]) => {
    try {
      localStorage.setItem(LOCAL_STORAGE_POOL_KEY, JSON.stringify(list));
    } catch {}
  };

  // AÇILIŞTA DAHA ÖNCE YAYINLANMIŞ MAÇLARI (LİSTEDE TEKRAR ÇIKMASIN DİYE) VE KALAN TASLAK HAVUZUNU YÜKLE
  useEffect(() => {
    try {
      const savedFilters = localStorage.getItem('etml_custom_league_filters');
      if (savedFilters) setCustomFilters(JSON.parse(savedFilters));
    } catch {}

    const initLoad = async () => {
      const [recentPubRes, poolRes] = await Promise.all([
        supabase
          .from('matches_bulletin')
          .select('match_date, home_team, away_team, api_match_id')
          .order('week_num', { ascending: false })
          .limit(960),
        supabase
          .from('etml_bulletin_draft_pool')
          .select('*')
          .order('created_at', { ascending: true })
      ]);

      if (recentPubRes.data) {
        const pubMap: Record<string, boolean> = {};
        recentPubRes.data.forEach((r: any) => {
          if (r.api_match_id && !String(r.api_match_id).startsWith('manuel-')) {
            pubMap[`api:${String(r.api_match_id)}`] = true;
          }
          pubMap[buildMatchSig(r.match_date, r.home_team, r.away_team)] = true;
        });
        setPublishedLookup(pubMap);
      }

      if (!poolRes.error && poolRes.data) {
        setPoolMatches(poolRes.data as DraftPoolMatch[]);
        saveLocalBackup(poolRes.data as DraftPoolMatch[]);
      } else {
        try {
          const rawLocal = localStorage.getItem(LOCAL_STORAGE_POOL_KEY);
          if (rawLocal) setPoolMatches(JSON.parse(rawLocal));
        } catch {}
      }
    };

    void initLoad();
  }, []);

  // SEÇİLİ MAÇ KONTROL HARİTASI (1. seçildi, 2. seçildi ... N. seçildi)
  const selectedOrderMap = useMemo(() => {
    const map: Record<string, { poolKey: string; pickOrder: number }> = {};
    poolMatches.forEach((m, index) => {
      const info = { poolKey: m.pool_key, pickOrder: index + 1 };
      map[`pk:${m.pool_key}`] = info;
      if (m.api_match_id && !String(m.api_match_id).startsWith('manuel-')) {
        map[`api:${String(m.api_match_id)}`] = info;
      }
      map[buildMatchSig(m.match_date, m.home_team, m.away_team)] = info;
    });
    return map;
  }, [poolMatches]);

  const getSelectedInfo = (mac: any): { poolKey: string; pickOrder: number } | null => {
    if (mac?.pool_key && selectedOrderMap[`pk:${mac.pool_key}`]) {
      return selectedOrderMap[`pk:${mac.pool_key}`];
    }
    if (mac?.fixture_id && !String(mac.fixture_id).startsWith('manuel-')) {
      const byApi = selectedOrderMap[`api:${String(mac.fixture_id)}`];
      if (byApi) return byApi;
    }
    const sig = buildMatchSig(mac?.date || mac?.match_date, mac?.home_team, mac?.away_team);
    return selectedOrderMap[sig] || null;
  };

  const isAlreadyInOfficialBulletin = (mac: any): boolean => {
    if (mac?.fixture_id && !String(mac.fixture_id).startsWith('manuel-')) {
      if (publishedLookup[`api:${String(mac.fixture_id)}`]) return true;
    }
    const sig = buildMatchSig(mac?.date || mac?.match_date, mac?.home_team, mac?.away_team);
    return Boolean(publishedLookup[sig]);
  };

  // MAÇ SEÇ / SEÇİMİ GERİ AL
  const handleSelectOrUnselectMatch = async (input: {
    pool_key: string;
    api_match_id: string;
    category: string;
    match_date: string;
    match_time: string;
    home_team: string;
    away_team: string;
    country?: string;
    exact_ms?: number;
  }) => {
    const existing = getSelectedInfo({
      pool_key: input.pool_key,
      fixture_id: input.api_match_id,
      date: input.match_date,
      home_team: input.home_team,
      away_team: input.away_team
    });

    if (existing) {
      setPoolMatches((prev) => {
        const next = prev.filter((x) => x.pool_key !== existing.poolKey);
        saveLocalBackup(next);
        return next;
      });
      await supabase.from('etml_bulletin_draft_pool').delete().eq('pool_key', existing.poolKey);
      return;
    }

    const officialCat = toOfficialApiLeagueName(input.category || 'Süper Lig', input.country);
    const kickoffMs = computeExactKickoffMs(input.match_date, input.match_time, input.exact_ms);

    const newRow: DraftPoolMatch = {
      pool_key: input.pool_key,
      api_match_id: String(input.api_match_id || ''),
      category: officialCat,
      match_date: input.match_date,
      match_time: input.match_time || '20:00',
      kickoff_ms: kickoffMs,
      home_team: String(input.home_team).trim(),
      away_team: String(input.away_team).trim(),
      pool_type: checkIsTurkishLeague(officialCat) ? 'TFF' : 'FIFA',
      extra_meta: {
        country: input.country || '',
        exact_ms: kickoffMs
      },
      created_at: new Date().toISOString()
    };

    setPoolMatches((prev) => {
      if (prev.some((x) => x.pool_key === newRow.pool_key)) return prev;
      const next = [...prev, newRow];
      saveLocalBackup(next);
      return next;
    });

    await supabase
      .from('etml_bulletin_draft_pool')
      .upsert(newRow, { onConflict: 'pool_key' });
  };

  const removeSelectedMatchByKey = async (poolKey: string) => {
    setPoolMatches((prev) => {
      const next = prev.filter((x) => x.pool_key !== poolKey);
      saveLocalBackup(next);
      return next;
    });
    await supabase.from('etml_bulletin_draft_pool').delete().eq('pool_key', poolKey);
  };

  const clearEntireSelection = async () => {
    if (poolMatches.length === 0) return;
    if (!window.confirm(`Seçili ${poolMatches.length} maçın tamamı sıfırlansın mı?`)) return;
    const keys = poolMatches.map((m) => m.pool_key);
    setPoolMatches([]);
    saveLocalBackup([]);
    setShowSelectedDrawer(false);
    if (keys.length > 0) {
      await supabase.from('etml_bulletin_draft_pool').delete().in('pool_key', keys);
    }
  };

  // =========================================================================
  // ANA KOMUT: "BÜLTENE UYARLA" BUTONUNA BASILDIĞI AN ÇALIŞAN MOTOR
  // =========================================================================
  const handleAdaptToBulletins = async () => {
    if (poolMatches.length < 24) {
      alert(`Bültene uyarlamak için en az 24 maç seçmelisiniz. Şu an ${poolMatches.length} maç seçili.`);
      return;
    }

    setIsAdapting(true);
    setInfoMessage('');
    try {
      // Veritabanındaki son yayınlanmış haftayı bul (Örn: 70 bittiyse otomatik 71'den başla)
      const { data: latestWkRows } = await supabase
        .from('matches_bulletin')
        .select('week_num')
        .order('week_num', { ascending: false })
        .limit(1);

      const lastPublishedWeek = Number(latestWkRows?.[0]?.week_num || 70);
      let nextWeekCounter = Math.max(71, lastPublishedWeek + 1);

      // Tüm seçilen maçları Tarih + Saat + Dakika + Saniye + Salise sırasına göre kronolojik diz
      const chronologicallySorted = [...poolMatches].sort((a, b) => {
        const msA =
          Number(a.extra_meta?.exact_ms) ||
          Number(a.kickoff_ms) ||
          computeExactKickoffMs(a.match_date, a.match_time);
        const msB =
          Number(b.extra_meta?.exact_ms) ||
          Number(b.kickoff_ms) ||
          computeExactKickoffMs(b.match_date, b.match_time);
        if (msA !== msB) return msA - msB;

        const createdCmp = String(a.created_at || '').localeCompare(String(b.created_at || ''));
        if (createdCmp !== 0) return createdCmp;

        return String(a.pool_key).localeCompare(String(b.pool_key));
      });

      const fullBulletinCount = Math.floor(chronologicallySorted.length / 24);
      const slices: GeneratedBulletinSlice[] = [];
      const openMap: Record<number, boolean> = {};

      for (let i = 0; i < fullBulletinCount; i++) {
        const wk = nextWeekCounter + i;
        slices.push({
          weekNum: wk,
          matches: chronologicallySorted.slice(i * 24, (i + 1) * 24)
        });
        openMap[wk] = true;
      }

      const leftovers = chronologicallySorted.slice(fullBulletinCount * 24);

      setGeneratedSlices(slices);
      setGeneratedLeftovers(leftovers);
      setExpandedGeneratedWeeks(openMap);
      setStage('uyarlandi');
    } catch (err: any) {
      alert('Bültene uyarlama sırasında hata: ' + err.message);
    } finally {
      setIsAdapting(false);
    }
  };

  // UYARLANAN HAFTALARI VERİTABANINA KAYDETME (TEK HAFTA VEYA TÜM OLUŞAN HAFTALAR)
  const publishSlicesToDatabase = async (slicesToPublish: GeneratedBulletinSlice[]) => {
    if (slicesToPublish.length === 0) return;

    setIsPublishing(true);
    try {
      const publishedKeys: string[] = [];
      const newPubLookup: Record<string, boolean> = {};

      for (const slice of slicesToPublish) {
        const payload = slice.matches.map((m, idx) => {
          const finalCat = toOfficialApiLeagueName(
            m.category || 'Süper Lig',
            m.extra_meta?.country
          );
          const rawApi = String(m.api_match_id || '').trim();
          const parsedApi =
            rawApi && !rawApi.startsWith('manuel-') && !rawApi.startsWith('temp-')
              ? parseInt(rawApi, 10)
              : null;

          return {
            week_num: slice.weekNum,
            match_index: idx + 1,
            category: finalCat,
            match_date: m.match_date,
            match_time: m.match_time,
            home_team: String(m.home_team).trim(),
            away_team: String(m.away_team).trim(),
            api_match_id: parsedApi && !Number.isNaN(parsedApi) ? parsedApi : null
          };
        });

        const { error } = await supabase
          .from('matches_bulletin')
          .upsert(payload, { onConflict: 'week_num,match_index' });
        if (error) throw error;

        const livePayload = payload
          .filter((p) => p.api_match_id !== null)
          .map((p) => ({
            id: getUniqueMatchId(slice.weekNum, p.match_index),
            api_match_id: p.api_match_id
          }));

        if (livePayload.length > 0) {
          await supabase.from('live_matches').upsert(livePayload, { onConflict: 'id' });
        }

        await supabase.rpc('sync_etml_weeks', {
          p_from_week: slice.weekNum,
          p_to_week: slice.weekNum,
          p_force: false
        });

        slice.matches.forEach((m) => {
          publishedKeys.push(m.pool_key);
          if (m.api_match_id && !String(m.api_match_id).startsWith('manuel-')) {
            newPubLookup[`api:${String(m.api_match_id)}`] = true;
          }
          newPubLookup[buildMatchSig(m.match_date, m.home_team, m.away_team)] = true;
        });
      }

      if (publishedKeys.length > 0) {
        await supabase.from('etml_bulletin_draft_pool').delete().in('pool_key', publishedKeys);
      }

      const publishedKeySet = new Set(publishedKeys);
      const remainingPool = poolMatches.filter((m) => !publishedKeySet.has(m.pool_key));
      setPoolMatches(remainingPool);
      saveLocalBackup(remainingPool);
      setPublishedLookup((prev) => ({ ...prev, ...newPubLookup }));

      const approvedWeekNums = new Set(slicesToPublish.map((s) => s.weekNum));
      const stillUnapprovedSlices = generatedSlices.filter(
        (s) => !approvedWeekNums.has(s.weekNum)
      );

      const weekNames = slicesToPublish.map((s) => `${s.weekNum}. Hafta`).join(', ');

      if (stillUnapprovedSlices.length === 0) {
        setGeneratedSlices([]);
        setStage('secim');
        setInfoMessage(
          `✅ ${weekNames} resmi bültene kaydedildi!${
            remainingPool.length > 0
              ? ` Artan ${remainingPool.length} maç yeni bülten seçiminiz için havuzda hazır bırakıldı.`
              : ''
          }`
        );
      } else {
        setGeneratedSlices(stillUnapprovedSlices);
        setInfoMessage(`✅ ${weekNames} resmi bültene kaydedildi.`);
      }
    } catch (err: any) {
      alert('❌ Kayıt hatası: ' + err.message);
    } finally {
      setIsPublishing(false);
    }
  };

  // UYDUDAN FİKSTÜR ÇEKME (SANİYE HASSASİYETLİ TIMESTAMP İLE)
  const fetchFixturesFromSatellite = async () => {
    const sIdx = availableDates.indexOf(startDate);
    const eIdx = availableDates.indexOf(endDate);
    if (sIdx !== -1 && eIdx !== -1 && sIdx > eIdx) {
      alert('Bitiş tarihi başlangıç tarihinden önce olamaz.');
      return;
    }

    const datesToPull =
      sIdx !== -1 && eIdx !== -1 ? availableDates.slice(sIdx, eIdx + 1) : [startDate];

    if (datesToPull.length > 5) {
      const ok = window.confirm(
        `Seçilen aralık ${datesToPull.length} gün (${datesToPull.length} API isteği). Devam edilsin mi?`
      );
      if (!ok) return;
    }

    setIsFetchingApi(true);
    let pulled: any[] = [];
    try {
      for (const dStr of datesToPull) {
        const parts = dStr.split('.');
        const isoDate =
          parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : dStr;

        const res = await fetch(
          `https://v3.football.api-sports.io/fixtures?date=${isoDate}`,
          {
            headers: {
              'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
              'x-rapidapi-host': 'v3.football.api-sports.io'
            }
          }
        );
        const data = await res.json();
        if (data.errors && Object.keys(data.errors).length > 0) {
          alert('API Uyarısı: ' + JSON.stringify(data.errors));
          setIsFetchingApi(false);
          return;
        }

        if (Array.isArray(data.response)) {
          const mapped = data.response.map((fix: any) => {
            const dt = new Date(fix.fixture.date);
            const exactMs = fix.fixture.timestamp
              ? Number(fix.fixture.timestamp) * 1000
              : dt.getTime();
            return {
              fixture_id: fix.fixture.id,
              home_team: fix.teams.home.name,
              away_team: fix.teams.away.name,
              date: dStr,
              time: dt.toLocaleTimeString('tr-TR', {
                hour: '2-digit',
                minute: '2-digit'
              }),
              exact_ms: exactMs,
              league_name: fix.league.name,
              country: fix.league.country,
              category: fix.league.name
            };
          });
          pulled = [...pulled, ...mapped];
        }
      }

      pulled = pulled.filter((m) => m.time >= startTime && m.time <= endTime);

      if (selectedLeagues.length > 0 || customFilterInput.trim() !== '') {
        pulled = pulled.filter((mac) => {
          const mLeague = String(mac.league_name || '').toLowerCase();
          const mCountry = String(mac.country || '').toLowerCase();

          let matchPop = false;
          if (selectedLeagues.length > 0) {
            matchPop = selectedLeagues.some((fid) => {
              const pop = populerLigSecenekleri.find((p) => p.id === fid);
              if (pop) {
                const lOk = mLeague === pop.apiAd.toLowerCase();
                const cOk =
                  pop.country === 'World' || mCountry === pop.country.toLowerCase();
                return lOk && cOk;
              }
              const cust = customFilters.find((c) => c.id === fid);
              if (cust) {
                const term = cust.apiAd.toLowerCase();
                return mLeague.includes(term) || mCountry.includes(term);
              }
              return false;
            });
          }

          let matchTyped = false;
          if (customFilterInput.trim() !== '') {
            const q = customFilterInput.toLowerCase().trim();
            matchTyped = mLeague.includes(q) || mCountry.includes(q);
          }

          return matchPop || matchTyped;
        });
      }

      setApiFixtures((prev) => {
        const map = new Map<string, any>();
        if (keepPreviousFetched) {
          prev.forEach((m) => map.set(String(m.fixture_id), m));
        }
        pulled.forEach((m) => map.set(String(m.fixture_id), m));
        return Array.from(map.values()).sort(
          (a, b) =>
            computeExactKickoffMs(a.date, a.time, a.exact_ms) -
            computeExactKickoffMs(b.date, b.time, b.exact_ms)
        );
      });

      if (pulled.length > 0) {
        setIsFilterOpen(false);
      } else {
        alert('Seçilen tarih ve lig filtresinde maç bulunamadı.');
      }
    } catch (e: any) {
      alert('Bağlantı hatası: ' + e.message);
    } finally {
      setIsFetchingApi(false);
    }
  };

  const saveCustomLeagueFilter = () => {
    const clean = customFilterInput.trim();
    if (!clean) return;
    const item: CustomFilterOption = {
      id: `custom-${Date.now()}`,
      ad: `🎯 ${clean.toUpperCase()}`,
      apiAd: clean,
      isCustom: true
    };
    const next = [...customFilters, item];
    setCustomFilters(next);
    localStorage.setItem('etml_custom_league_filters', JSON.stringify(next));
    setSelectedLeagues((prev) => [...prev, item.id]);
    setCustomFilterInput('');
  };

  const removeCustomLeagueFilter = (id: string) => {
    const next = customFilters.filter((f) => f.id !== id);
    setCustomFilters(next);
    localStorage.setItem('etml_custom_league_filters', JSON.stringify(next));
    setSelectedLeagues((prev) => prev.filter((x) => x !== id));
  };

  const addManualMatchToSelection = (evRaw: string, depRaw: string, catRaw: string) => {
    const ev = evRaw.trim();
    const dep = depRaw.trim();
    const cat = toOfficialApiLeagueName(catRaw || 'Süper Lig');
    if (!ev || !dep || !manuelTarih) return;
    if (ev === dep) {
      alert('Ev sahibi ve deplasman aynı takım olamaz.');
      return;
    }

    const poolKey = `man-${manuelTarih}-${normKeyTr(ev)}-${normKeyTr(dep)}`;
    void handleSelectOrUnselectMatch({
      pool_key: poolKey,
      api_match_id: `manuel-${Date.now()}`,
      category: cat,
      match_date: manuelTarih,
      match_time: manuelSaat || '20:00',
      home_team: ev,
      away_team: dep
    });

    setManuelEv('');
    setManuelDep('');
  };

  const handleAddTeamToFotmobPool = (e: React.FormEvent) => {
    e.preventDefault();
    const rawLeague =
      selectedManageLeague === 'YENI_LIG'
        ? newLeagueNameInput.trim()
        : selectedManageLeague.trim();
    const targetLeague = rawLeague ? toOfficialApiLeagueName(rawLeague) : '';
    const tName = newTeamName.trim();
    if (!targetLeague || !tName) return;

    const copy = { ...dynamicLigHavuzu };
    if (!copy[targetLeague]) copy[targetLeague] = [];
    if (
      !copy[targetLeague].some(
        (x) => x.toLocaleLowerCase('tr-TR') === tName.toLocaleLowerCase('tr-TR')
      )
    ) {
      copy[targetLeague] = [...copy[targetLeague], tName].sort((a, b) =>
        a.localeCompare(b, 'tr')
      );
      updateLigHavuzu(copy);
    }
    setNewTeamName('');
    setNewLeagueNameInput('');
    if (selectedManageLeague === 'YENI_LIG') {
      setSelectedManageLeague(targetLeague);
      setManuelLig(targetLeague);
    }
  };

  const handleRestoreFotmobPool = () => {
    const merged: Record<string, string[]> = { ...dynamicLigHavuzu };
    Object.keys(fotmobMasterHavuzu).forEach((cat) => {
      const s = new Set<string>([...(merged[cat] || []), ...(fotmobMasterHavuzu[cat] || [])]);
      merged[cat] = Array.from(s).sort((a, b) => a.localeCompare(b, 'tr'));
    });
    updateLigHavuzu(merged);
  };

  // ZATEN RESMİ BÜLTENDE YAYINLANMIŞ ESKİ MAÇLARI OTOMATİK AYIKLA
  const visibleFixtures = useMemo(() => {
    const q = normKeyTr(uyduSearchQuery);
    return apiFixtures.filter((mac) => {
      const picked = Boolean(getSelectedInfo(mac));
      if (!picked && isAlreadyInOfficialBulletin(mac)) return false;
      if (!q) return true;
      const hay = normKeyTr(
        `${mac.home_team} ${mac.away_team} ${toOfficialApiLeagueName(
          mac.league_name,
          mac.country
        )} ${mac.date}`
      );
      return hay.includes(q);
    });
  }, [apiFixtures, uyduSearchQuery, publishedLookup, selectedOrderMap]);

  const allFotmobCategories = useMemo(
    () => Object.keys(dynamicLigHavuzu).sort((a, b) => a.localeCompare(b, 'tr')),
    [dynamicLigHavuzu]
  );

  const activeManuelTeams = useMemo(
    () => getEffectiveFotmobTeams(manuelLig, dynamicLigHavuzu, manuelSearchAll),
    [manuelLig, dynamicLigHavuzu, manuelSearchAll, getEffectiveFotmobTeams]
  );

  const filteredManuelTeams = useMemo(() => {
    const q = normKeyTr(manuelTeamSearch);
    if (!q) return activeManuelTeams;
    return activeManuelTeams.filter((t) => normKeyTr(t).includes(q));
  }, [activeManuelTeams, manuelTeamSearch]);

  // ===========================================================================
  // AŞAMA 2 EKRANI: YALNIZCA "BÜLTENE UYARLA" BUTONUNA BASILDIĞINDA AÇILIR!
  // ===========================================================================
  if (stage === 'uyarlandi') {
    return (
      <div className="animate-fade-in flex flex-col gap-5">
        <div className="bg-slate-900 border border-emerald-500/50 rounded-2xl p-4 sm:p-5 shadow-2xl flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-black text-emerald-400 uppercase tracking-widest">
              KRONOLOJİK SIRALAMA TAMAMLANDI
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white mt-0.5">
              {generatedSlices.length === 1
                ? `${generatedSlices[0].weekNum}. Hafta Bülteni Oluştu`
                : `${generatedSlices[0]?.weekNum}. Hafta – ${
                    generatedSlices[generatedSlices.length - 1]?.weekNum
                  }. Hafta Arası ${generatedSlices.length} Bülten Oluştu`}
            </h2>
            <p className="text-xs text-slate-300 font-semibold mt-1">
              Maçlar tarih, saat, dakika ve saniye sırasına göre 24&apos;erli bültenlere ayrıldı.
              {generatedLeftovers.length > 0 && (
                <span className="text-amber-300 font-black">
                  {' '}
                  Geriye kalan {generatedLeftovers.length} maç yeni haftaya başlamak üzere taslakta bırakıldı.
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isPublishing}
              onClick={() => setStage('secim')}
              className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-black uppercase cursor-pointer"
            >
              ← Seçime Geri Dön (Maç Ekle / Çıkar)
            </button>

            <button
              type="button"
              disabled={isPublishing || generatedSlices.length === 0}
              onClick={() => publishSlicesToDatabase(generatedSlices)}
              className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-black uppercase tracking-wide shadow-[0_0_20px_rgba(16,185,129,0.5)] cursor-pointer"
            >
              {isPublishing
                ? 'KAYDEDİLİYOR...'
                : generatedSlices.length === 1
                ? `✅ ${generatedSlices[0].weekNum}. HAFTAYI ONAYLA VE KAYDET`
                : `✅ OLUŞAN ${generatedSlices.length} BÜLTENİN TAMAMINI ONAYLA VE KAYDET`}
            </button>
          </div>
        </div>

        {infoMessage && (
          <div className="px-4 py-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 text-xs font-bold">
            {infoMessage}
          </div>
        )}

        {/* OLUŞAN HAFTALAR LİSTESİ (71 BU OLUŞTU, 72 BU OLUŞTU, 73 BU OLUŞTU...) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {generatedSlices.map((slice) => {
            const firstM = slice.matches[0];
            const lastM = slice.matches[slice.matches.length - 1];
            const isOpen = expandedGeneratedWeeks[slice.weekNum] !== false;

            return (
              <div
                key={`gen-wk-${slice.weekNum}`}
                className="bg-slate-900 border border-emerald-500/40 rounded-2xl overflow-hidden shadow-xl"
              >
                <div className="px-4 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 text-xs font-black">
                        {slice.weekNum}. HAFTA OLUŞTU
                      </span>
                      <span className="text-xs font-extrabold text-emerald-300">
                        24 Maç (Kronolojik)
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-slate-400 mt-1">
                      {firstM.match_date} ({getShortDayTr(firstM.match_date)}) {firstM.match_time} →{' '}
                      {lastM.match_date} ({getShortDayTr(lastM.match_date)}) {lastM.match_time}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {generatedSlices.length > 1 && (
                      <button
                        type="button"
                        disabled={isPublishing}
                        onClick={() => publishSlicesToDatabase([slice])}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-black uppercase cursor-pointer"
                      >
                        ✅ Sadece {slice.weekNum}&apos;i Onayla
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedGeneratedWeeks((prev) => ({
                          ...prev,
                          [slice.weekNum]: !isOpen
                        }))
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[10.5px] font-black text-slate-300 cursor-pointer"
                    >
                      {isOpen ? 'Gizle ▲' : 'Göster ▼'}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="p-3 divide-y divide-slate-800/80 max-h-[460px] overflow-y-auto custom-scrollbar">
                    {slice.matches.map((m, idx) => (
                      <div
                        key={m.pool_key}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 h-6 rounded-md bg-slate-950 border border-slate-700 text-emerald-400 font-black text-[10.5px] flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="font-black text-white truncate">
                              {m.home_team} - {m.away_team}
                            </div>
                            <div className="text-[10.5px] font-bold text-slate-400">
                              <span className="text-cyan-400">
                                {m.match_date} ({getShortDayTr(m.match_date)})
                              </span>{' '}
                              • <span className="text-amber-400">{m.match_time}</span> •{' '}
                              <span className="text-fuchsia-400">{m.category}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ARTAN (YARIM KALAN) TASLAK MAÇLAR ÖZETİ */}
        {generatedLeftovers.length > 0 && (
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-4">
            <div className="text-xs font-black text-amber-300 uppercase">
              ⏳ YENİ HAFTA İÇİN TASLAK OLARAK AYRILAN ARTAN MAÇLAR ({generatedLeftovers.length} Maç)
            </div>
            <p className="text-[11px] text-slate-400 font-semibold mt-0.5 mb-3">
              Bu {generatedLeftovers.length} maç 24&apos;lük dilimden arttığı için yayınlanmaz; onaydan sonra bir sonraki bültenin ilk maçları olarak seçili kalmaya devam eder.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {generatedLeftovers.map((m) => (
                <div
                  key={m.pool_key}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                >
                  <div className="font-bold text-slate-200 truncate">
                    {m.home_team} - {m.away_team}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-400">
                    {m.match_date} ({getShortDayTr(m.match_date)}) • {m.match_time} • {m.category}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ===========================================================================
  // AŞAMA 1 EKRANI: SAF MAÇ SEÇİM MODU (HİÇBİR HAFTA NUMARASI YOK!)
  // ===========================================================================
  return (
    <div className="animate-fade-in flex flex-col gap-4">
      {/* ÜST SABİT ŞERİT: SADECE SEÇİLEN MAÇ SAYISI + "BÜLTENE UYARLA" BUTONU */}
      <div className="sticky top-2 z-40 bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-2xl p-3.5 sm:p-4 shadow-2xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="px-3.5 py-2 rounded-xl bg-slate-950 border border-emerald-500/40 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-sm sm:text-base font-black text-white tabular-nums">
              {poolMatches.length === 0
                ? 'Henüz Maç Seçilmedi'
                : `${poolMatches.length} Maç Seçildi`}
            </span>
          </div>

          {poolMatches.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowSelectedDrawer((p) => !p)}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-black text-cyan-300 cursor-pointer"
              >
                {showSelectedDrawer
                  ? 'Seçtiklerimi Gizle ▲'
                  : `Seçtiklerimi Gör (${poolMatches.length}) ▼`}
              </button>

              <button
                type="button"
                onClick={clearEntireSelection}
                className="px-3 py-2 rounded-xl bg-rose-950/80 hover:bg-rose-700 border border-rose-800/60 text-xs font-black text-rose-300 hover:text-white cursor-pointer"
              >
                Sıfırla
              </button>
            </>
          )}
        </div>

        {/* TEK ANA KOMUT BUTONU: BÜLTENE UYARLA */}
        <button
          type="button"
          disabled={poolMatches.length < 24 || isAdapting}
          onClick={handleAdaptToBulletins}
          className={`px-6 py-3 rounded-xl font-black text-xs sm:text-sm uppercase tracking-wider transition-all cursor-pointer disabled:cursor-not-allowed ${
            poolMatches.length >= 24
              ? 'bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 shadow-[0_0_22px_rgba(16,185,129,0.55)] scale-[1.01]'
              : 'bg-slate-800 text-slate-400 border border-slate-700 opacity-75'
          }`}
        >
          {isAdapting
            ? 'SIRALANIYOR...'
            : poolMatches.length < 24
            ? `⚡ BÜLTENE UYARLA (${poolMatches.length}/24)`
            : `⚡ BÜLTENE UYARLA (${poolMatches.length} MAÇ)`}
        </button>
      </div>

      {infoMessage && (
        <div className="px-4 py-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 text-xs font-bold flex items-center justify-between gap-2">
          <span>{infoMessage}</span>
          <button
            type="button"
            onClick={() => setInfoMessage('')}
            className="text-emerald-300 hover:text-white font-black cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* İSTEĞE BAĞLI AÇILIR PENCERE: SEÇİLEN HAM MAÇLAR (HAFTA NUMARASI YOK, SADECE SEÇİM LİSTESİ) */}
      {showSelectedDrawer && poolMatches.length > 0 && (
        <div className="bg-slate-900 border border-cyan-500/35 rounded-2xl p-3.5 max-h-[300px] overflow-y-auto custom-scrollbar">
          <div className="text-[11px] font-black text-cyan-300 uppercase mb-2.5">
            Şu Ana Kadar Seçilen Maçlar ({poolMatches.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {poolMatches.map((m, idx) => (
              <div
                key={m.pool_key}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-black text-white truncate">
                    <span className="text-emerald-400 mr-1.5">{idx + 1}.</span>
                    {m.home_team} - {m.away_team}
                  </div>
                  <div className="text-[10px] font-bold text-slate-400">
                    {m.match_date} ({getShortDayTr(m.match_date)}) • {m.match_time} • {m.category}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeSelectedMatchByKey(m.pool_key)}
                  className="px-2 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-600 text-rose-300 hover:text-white text-[10px] font-black shrink-0 cursor-pointer"
                >
                  Çıkar
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAM GENİŞLİK MAÇ SEÇME ALANI */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-5 shadow-xl flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="inline-flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setSourceTab('uydu')}
              className={`px-4 py-2 rounded-lg text-xs font-black uppercase cursor-pointer transition-colors ${
                sourceTab === 'uydu'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              📡 UYDU FİKSTÜRÜ ({visibleFixtures.length})
            </button>
            <button
              type="button"
              onClick={() => setSourceTab('manuel')}
              className={`px-4 py-2 rounded-lg text-xs font-black uppercase cursor-pointer transition-colors ${
                sourceTab === 'manuel'
                  ? 'bg-fuchsia-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              ⚽ MANUEL MAÇ EKLE
            </button>
          </div>

          {sourceTab === 'uydu' && (
            <button
              type="button"
              onClick={() => setIsFilterOpen((p) => !p)}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-300 text-xs font-black cursor-pointer"
            >
              {isFilterOpen ? '⚙️ Filtreleri Gizle ▲' : '⚙️ Yeni Gün / Lig Çek ▼'}
            </button>
          )}
        </div>

        {sourceTab === 'uydu' ? (
          <div className="flex flex-col gap-3">
            {isFilterOpen && (
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-slate-400 uppercase tracking-wider">
                    TARİH VE LİG FİLTRESİ
                  </span>

                  <label className="inline-flex items-center gap-1.5 text-[11px] font-black text-cyan-300 bg-slate-900 border border-cyan-500/30 px-3 py-1 rounded-lg cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={keepPreviousFetched}
                      onChange={(e) => setKeepPreviousFetched(e.target.checked)}
                      className="accent-cyan-500 cursor-pointer"
                    />
                    <span>🔗 Önceki Çektiğim Günlerle Birleştir</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                      İlk Gün
                    </label>
                    <select
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 text-cyan-300 text-xs p-2.5 rounded-lg font-bold outline-none cursor-pointer"
                    >
                      {availableDates.map((d) => (
                        <option key={`sd-${d}`} value={d}>
                          {d} ({getShortDayTr(d)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                      Son Gün
                    </label>
                    <select
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 text-cyan-300 text-xs p-2.5 rounded-lg font-bold outline-none cursor-pointer"
                    >
                      {availableDates.map((d) => (
                        <option key={`ed-${d}`} value={d}>
                          {d} ({getShortDayTr(d)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                      Başlangıç Saati
                    </label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 text-amber-400 text-xs p-2.5 rounded-lg font-bold outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                      Bitiş Saati
                    </label>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 text-amber-400 text-xs p-2.5 rounded-lg font-bold outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-bold text-emerald-400 uppercase">
                      Lig Filtreleri (Boş bırakılırsa tüm ligler gelir)
                    </span>
                    {selectedLeagues.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedLeagues([])}
                        className="text-[10px] font-black text-rose-400 hover:underline cursor-pointer"
                      >
                        Filtreleri Temizle ({selectedLeagues.length})
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {populerLigSecenekleri.map((lig) => {
                      const act = selectedLeagues.includes(lig.id);
                      return (
                        <button
                          key={lig.id}
                          type="button"
                          onClick={() =>
                            setSelectedLeagues((prev) =>
                              prev.includes(lig.id)
                                ? prev.filter((x) => x !== lig.id)
                                : [...prev, lig.id]
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-[10.5px] font-black border cursor-pointer transition-colors ${
                            act
                              ? 'bg-emerald-900/80 text-emerald-300 border-emerald-500'
                              : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                          }`}
                        >
                          {lig.ad}
                        </button>
                      );
                    })}

                    {customFilters.map((cf) => {
                      const act = selectedLeagues.includes(cf.id);
                      return (
                        <div key={cf.id} className="inline-flex">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedLeagues((prev) =>
                                prev.includes(cf.id)
                                  ? prev.filter((x) => x !== cf.id)
                                  : [...prev, cf.id]
                              )
                            }
                            className={`px-2.5 py-1.5 rounded-l-lg text-[10.5px] font-black border-y border-l cursor-pointer ${
                              act
                                ? 'bg-fuchsia-900/80 text-fuchsia-200 border-fuchsia-500'
                                : 'bg-slate-900 text-slate-400 border-slate-700'
                            }`}
                          >
                            {cf.ad}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeCustomLeagueFilter(cf.id)}
                            className="px-2 py-1.5 rounded-r-lg border bg-slate-900 border-slate-700 text-rose-400 text-[10px] font-black cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex gap-2 mt-3">
                    <input
                      type="text"
                      value={customFilterInput}
                      onChange={(e) => setCustomFilterInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          saveCustomLeagueFilter();
                        }
                      }}
                      placeholder="Özel kupa veya ülke filtresi ekle (Örn: FA Cup, Copa, Portugal)..."
                      className="flex-1 bg-slate-900 border border-slate-700 text-cyan-300 text-xs px-3 py-2 rounded-lg font-bold outline-none"
                    />
                    <button
                      type="button"
                      onClick={saveCustomLeagueFilter}
                      className="px-3.5 py-2 rounded-lg bg-fuchsia-700 hover:bg-fuchsia-600 text-white text-[10.5px] font-black uppercase cursor-pointer"
                    >
                      Filtre Ekle
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={fetchFixturesFromSatellite}
                disabled={isFetchingApi}
                className="flex-1 min-w-[220px] bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-700 text-white font-black text-xs px-4 py-3.5 rounded-xl shadow cursor-pointer transition-colors"
              >
                {isFetchingApi
                  ? '⏳ MAÇLAR GETİRİLİYOR...'
                  : '🛰️ MAÇLARI LİSTEYE GETİR'}
              </button>

              {apiFixtures.length > 0 && (
                <>
                  <input
                    type="text"
                    value={uyduSearchQuery}
                    onChange={(e) => setUyduSearchQuery(e.target.value)}
                    placeholder="🔍 Listede takım veya lig ara..."
                    className="flex-1 min-w-[200px] bg-slate-950 border border-slate-700 focus:border-cyan-400 text-white text-xs px-3.5 py-3.5 rounded-xl font-bold outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setApiFixtures([])}
                    className="px-3.5 py-3.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-400 text-xs font-bold cursor-pointer"
                  >
                    Ekranı Temizle
                  </button>
                </>
              )}
            </div>

            {/* MAÇ SEÇİM LİSTESİ: SADECE "SEÇ" VE "X. MAÇ SEÇİLDİ" */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[65vh] overflow-y-auto custom-scrollbar pr-1">
              {visibleFixtures.length === 0 && !isFetchingApi ? (
                <div className="col-span-full py-16 text-center text-slate-500 font-bold text-xs">
                  Tarih aralığını seçip &quot;MAÇLARI LİSTEYE GETİR&quot; butonuna basın; ardından istediğiniz kadar maç seçip sağ üstten &quot;BÜLTENE UYARLA&quot; deyin.
                </div>
              ) : (
                visibleFixtures.map((mac) => {
                  const selInfo = getSelectedInfo(mac);
                  const isPicked = Boolean(selInfo);

                  return (
                    <div
                      key={`fix-${mac.fixture_id}`}
                      onClick={() =>
                        void handleSelectOrUnselectMatch({
                          pool_key: `api-${mac.fixture_id}`,
                          api_match_id: String(mac.fixture_id),
                          category: mac.category || mac.league_name || 'Süper Lig',
                          match_date: mac.date,
                          match_time: mac.time || '20:00',
                          home_team: mac.home_team,
                          away_team: mac.away_team,
                          country: mac.country || '',
                          exact_ms: mac.exact_ms
                        })
                      }
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all select-none ${
                        isPicked
                          ? 'bg-emerald-950/50 border-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                          : 'bg-slate-950 border-slate-800 hover:border-cyan-500 hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-black truncate ${
                            isPicked ? 'text-emerald-300' : 'text-white'
                          }`}
                        >
                          {mac.home_team} - {mac.away_team}
                        </div>
                        <div className="text-[11px] font-bold text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="text-cyan-400">
                            {mac.date} ({getShortDayTr(mac.date)})
                          </span>
                          <span>•</span>
                          <span className="text-amber-400">{mac.time}</span>
                          <span>•</span>
                          <span className="text-fuchsia-400">
                            {toOfficialApiLeagueName(mac.league_name, mac.country)}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {isPicked ? (
                          <span className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black whitespace-nowrap">
                            ✓ {selInfo!.pickOrder}. Seçildi
                          </span>
                        ) : (
                          <span className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-cyan-600 text-white text-xs font-black border border-slate-600">
                            SEÇ
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          /* MANUEL MAÇ SEÇİM EKRANI */
          <div className="flex flex-col gap-3.5">
            <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setIsPoolManagerOpen((p) => !p)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-black text-cyan-300 cursor-pointer"
              >
                <span>⚙️ FOTMOB LİG &amp; TAKIM LİSTESİ YÖNETİMİ</span>
                <span>{isPoolManagerOpen ? '▲' : '▼'}</span>
              </button>
              {isPoolManagerOpen && (
                <div className="p-3.5 border-t border-slate-800 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <select
                      value={selectedManageLeague}
                      onChange={(e) => setSelectedManageLeague(e.target.value)}
                      className="flex-1 bg-slate-900 border border-slate-700 text-cyan-300 text-xs font-bold px-3 py-2 rounded-lg outline-none"
                    >
                      <option value="">-- Lig Seç --</option>
                      <option value="YENI_LIG">➕ Yeni Lig Oluştur</option>
                      {allFotmobCategories.map((c) => (
                        <option key={`mng-${c}`} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleRestoreFotmobPool}
                      className="text-[10.5px] font-black text-emerald-400 underline cursor-pointer"
                    >
                      Resmi Havuzu Tamamla
                    </button>
                  </div>
                  {selectedManageLeague === 'YENI_LIG' && (
                    <input
                      type="text"
                      value={newLeagueNameInput}
                      onChange={(e) => setNewLeagueNameInput(e.target.value)}
                      placeholder="Yeni Lig Adı..."
                      className="w-full bg-slate-900 border border-cyan-500 text-white text-xs font-bold px-3 py-2 rounded-lg outline-none"
                    />
                  )}
                  <form onSubmit={handleAddTeamToFotmobPool} className="flex gap-2">
                    <input
                      type="text"
                      value={newTeamName}
                      onChange={(e) => setNewTeamName(e.target.value)}
                      placeholder="Yeni Takım Adı..."
                      className="flex-1 bg-slate-900 border border-slate-700 text-white text-xs font-bold px-3 py-2 rounded-lg outline-none"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-cyan-600 text-white text-xs font-black cursor-pointer"
                    >
                      + Ekle
                    </button>
                  </form>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-6">
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Lig / Kupa Kategorisi
                </label>
                <select
                  value={manuelLig}
                  onChange={(e) => {
                    setManuelLig(e.target.value);
                    setManuelEv('');
                    setManuelDep('');
                  }}
                  className="w-full bg-slate-950 border border-slate-700 text-white font-bold px-3 py-2.5 rounded-xl text-xs outline-none cursor-pointer"
                >
                  <option value="">-- Lig / Kupa Seçin --</option>
                  {allFotmobCategories.map((c) => (
                    <option key={`ml-${c}`} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Tarih
                </label>
                <select
                  value={manuelTarih}
                  onChange={(e) => setManuelTarih(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 text-cyan-300 font-bold px-2.5 py-2.5 rounded-xl text-xs outline-none cursor-pointer"
                >
                  {availableDates.map((d) => (
                    <option key={`md-${d}`} value={d}>
                      {d} ({getShortDayTr(d)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Saat
                </label>
                <input
                  type="time"
                  value={manuelSaat}
                  onChange={(e) => setManuelSaat(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 text-amber-400 font-bold px-2.5 py-2 rounded-xl text-xs outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2">
              <select
                value={manuelEv}
                onChange={(e) => setManuelEv(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 text-emerald-300 font-black px-3 py-2.5 rounded-xl text-xs outline-none"
              >
                <option value="">-- Ev Sahibi --</option>
                {activeManuelTeams.map((t) => (
                  <option key={`mev-${t}`} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const tmp = manuelEv;
                  setManuelEv(manuelDep);
                  setManuelDep(tmp);
                }}
                className="px-3 py-2 rounded-xl bg-slate-800 text-amber-300 font-black text-xs cursor-pointer"
              >
                ⇄
              </button>
              <select
                value={manuelDep}
                onChange={(e) => setManuelDep(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 text-fuchsia-300 font-black px-3 py-2.5 rounded-xl text-xs outline-none"
              >
                <option value="">-- Deplasman --</option>
                {activeManuelTeams.map((t) => (
                  <option key={`mdep-${t}`} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={!manuelEv || !manuelDep || (!manuelLig && !manuelSearchAll)}
              onClick={() =>
                addManualMatchToSelection(manuelEv, manuelDep, manuelLig || 'Süper Lig')
              }
              className="w-full py-3 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-black text-xs uppercase tracking-wider cursor-pointer"
            >
              SEÇ ({manuelEv || '...'} - {manuelDep || '...'})
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
              <input
                type="text"
                value={manuelTeamSearch}
                onChange={(e) => setManuelTeamSearch(e.target.value)}
                placeholder="🔍 Kulüp veya milli takım ara..."
                className="flex-1 min-w-[180px] bg-slate-950 border border-slate-700 text-white text-xs font-bold px-3 py-2 rounded-xl outline-none"
              />
              <label className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-slate-300 bg-slate-950 border border-slate-800 px-2.5 py-1.5 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={manuelSearchAll}
                  onChange={(e) => setManuelSearchAll(e.target.checked)}
                  className="accent-cyan-500"
                />
                <span>Tüm Dünyada Ara</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-emerald-300 bg-slate-950 border border-emerald-500/30 px-2.5 py-1.5 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={manuelQuickSecondTap}
                  onChange={(e) => setManuelQuickSecondTap(e.target.checked)}
                  className="accent-emerald-500"
                />
                <span>⚡ 2. Tıkta Direkt Seç</span>
              </label>
            </div>

            {(manuelLig || manuelSearchAll) && (
              <div className="max-h-[280px] overflow-y-auto custom-scrollbar bg-slate-950 border border-slate-800 rounded-xl p-2.5 flex flex-wrap gap-1.5">
                {filteredManuelTeams.map((team) => {
                  const isEv = manuelEv === team;
                  const isDep = manuelDep === team;
                  const logo = getClubLogoUrl(team);
                  return (
                    <button
                      key={`tchip-${team}`}
                      type="button"
                      onClick={() => {
                        if (isEv) {
                          setManuelEv('');
                          return;
                        }
                        if (isDep) {
                          setManuelDep('');
                          return;
                        }
                        if (!manuelEv) {
                          setManuelEv(team);
                          return;
                        }
                        if (manuelQuickSecondTap) {
                          addManualMatchToSelection(
                            manuelEv,
                            team,
                            manuelLig || 'Süper Lig'
                          );
                        } else {
                          setManuelDep(team);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                        isEv
                          ? 'bg-emerald-600 text-white border-emerald-300'
                          : isDep
                          ? 'bg-fuchsia-600 text-white border-fuchsia-300'
                          : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
                      }`}
                    >
                      {logo && (
                        <img src={logo} alt="" className="w-4 h-4 object-contain" />
                      )}
                      <span>{team}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}