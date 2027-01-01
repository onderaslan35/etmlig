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

const LOCAL_STORAGE_POOL_KEY = 'etml_unlimited_draft_pool_v2';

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

function shiftDateStr(rawDate: string, deltaDays: number): string {
  const parts = String(rawDate || '').trim().split('.');
  if (parts.length === 3) {
    const d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]), 12, 0, 0);
    if (!isNaN(d.getTime())) {
      d.setDate(d.getDate() + deltaDays);
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      return `${dd}.${mm}.${d.getFullYear()}`;
    }
  }
  return rawDate;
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

function computeKickoffMs(dateStr: string, timeStr: string): number {
  const cleanTime = String(timeStr || '20:00').trim();
  const ms = getMatchTimeMs(dateStr, cleanTime);
  if (ms && !Number.isNaN(ms) && ms > 0) return ms;
  const d = parseDateLocal(dateStr);
  const parts = cleanTime.split(':');
  d.setHours(parseInt(parts[0] || '20', 10) || 20, parseInt(parts[1] || '0', 10) || 0, 0, 0);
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

  // HAVUZ VE YAYINDAKİ HAFTA HAFIZASI
  const [poolMatches, setPoolMatches] = useState<DraftPoolMatch[]>([]);
  const [baseStartWeek, setBaseStartWeek] = useState<number>(71);
  const [publishedWeeksSet, setPublishedWeeksSet] = useState<Set<number>>(new Set());
  const [publishedLookup, setPublishedLookup] = useState<Record<string, number>>({});
  const [dbSyncWarning, setDbSyncWarning] = useState<boolean>(false);

  // SOL TASLAK DİLİMLERİ EKRANI KONTROLLERİ
  const [expandedSliceWeeks, setExpandedSliceWeeks] = useState<Record<number, boolean>>({});
  const [confirmingWeekNum, setConfirmingWeekNum] = useState<number | null>(null);
  const [publishingWeekNum, setPublishingWeekNum] = useState<number | null>(null);
  const [statusBanner, setStatusBanner] = useState<string>('');

  // SAĞ SEÇİM EKRANI SEKMELERİ (UYDU / MANUEL) & MOBİL GÖRÜNÜM
  const [sourceTab, setSourceTab] = useState<'uydu' | 'manuel'>('uydu');
  const [mobilePanel, setMobilePanel] = useState<'secim' | 'dilimler'>('secim');

  // UYDU FİKSTÜR FİLTRELERİ
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(true);
  const [startDate, setStartDate] = useState<string>(() => availableDates[0] || '');
  const [endDate, setEndDate] = useState<string>(() => availableDates[2] || availableDates[0] || '');
  const [startTime, setStartTime] = useState<string>('00:00');
  const [endTime, setEndTime] = useState<string>('23:59');
  const [selectedLeagues, setSelectedLeagues] = useState<string[]>([]);
  const [customFilters, setCustomFilters] = useState<CustomFilterOption[]>([]);
  const [customFilterInput, setCustomFilterInput] = useState<string>('');
  const [keepPreviousFetched, setKeepPreviousFetched] = useState<boolean>(true);
  const [hideAlreadyPublished, setHideAlreadyPublished] = useState<boolean>(true);
  const [uyduSearchQuery, setUyduSearchQuery] = useState<string>('');
  const [apiFixtures, setApiFixtures] = useState<any[]>([]);
  const [isFetchingApi, setIsFetchingApi] = useState<boolean>(false);

  // MANUEL FOTMOB EKLEME KONTROLLERİ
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

  // İLK AÇILIŞTA SON RESMİ HAFTAYI (70 -> 71) VE KALICI HAVUZU YÜKLE
  useEffect(() => {
    try {
      const savedFilters = localStorage.getItem('etml_custom_league_filters');
      if (savedFilters) setCustomFilters(JSON.parse(savedFilters));
    } catch {}

    const loadInitialState = async () => {
      const [maxWkRes, recentPubRes, poolRes] = await Promise.all([
        supabase
          .from('matches_bulletin')
          .select('week_num')
          .order('week_num', { ascending: false })
          .limit(1),
        supabase
          .from('matches_bulletin')
          .select('week_num, match_date, home_team, away_team, api_match_id')
          .order('week_num', { ascending: false })
          .limit(720),
        supabase
          .from('etml_bulletin_draft_pool')
          .select('*')
          .order('kickoff_ms', { ascending: true })
      ]);

      const maxPubWeek = Number(maxWkRes.data?.[0]?.week_num || 70);
      const nextWeek = Math.max(71, maxPubWeek + 1);
      setBaseStartWeek(nextWeek);
      setExpandedSliceWeeks({ [nextWeek]: true });

      if (recentPubRes.data) {
        const wkCounts: Record<number, number> = {};
        const lookup: Record<string, number> = {};
        recentPubRes.data.forEach((r: any) => {
          const wk = Number(r.week_num);
          wkCounts[wk] = (wkCounts[wk] || 0) + 1;
          if (r.api_match_id && !String(r.api_match_id).startsWith('manuel-')) {
            lookup[`api:${String(r.api_match_id)}`] = wk;
          }
          lookup[buildMatchSig(r.match_date, r.home_team, r.away_team)] = wk;
        });

        const pubSet = new Set<number>();
        for (let w = 1; w <= maxPubWeek; w++) pubSet.add(w);
        Object.keys(wkCounts).forEach((w) => pubSet.add(Number(w)));
        setPublishedWeeksSet(pubSet);
        setPublishedLookup(lookup);
      }

      if (!poolRes.error && poolRes.data) {
        setDbSyncWarning(false);
        setPoolMatches(poolRes.data as DraftPoolMatch[]);
        saveLocalBackup(poolRes.data as DraftPoolMatch[]);
      } else {
        setDbSyncWarning(true);
        try {
          const rawLocal = localStorage.getItem(LOCAL_STORAGE_POOL_KEY);
          if (rawLocal) setPoolMatches(JSON.parse(rawLocal));
        } catch {}
      }
    };

    void loadInitialState();
  }, []);

  // HAVUZU TARİH VE SAATE GÖRE KRONOLOJİK SIRALA
  const sortedPool = useMemo(() => {
    return [...poolMatches].sort((a, b) => {
      const kA = Number(a.kickoff_ms) || computeKickoffMs(a.match_date, a.match_time);
      const kB = Number(b.kickoff_ms) || computeKickoffMs(b.match_date, b.match_time);
      if (kA !== kB) return kA - kB;
      const catCmp = String(a.category || '').localeCompare(String(b.category || ''), 'tr');
      if (catCmp !== 0) return catCmp;
      return String(a.home_team || '').localeCompare(String(b.home_team || ''), 'tr');
    });
  }, [poolMatches]);

  // ET DİLİMLER GİBİ TAM 24'LÜK BÜLTEN DİLİMLERİ + KENARDA BEKLEYEN ARTAN MAÇLAR
  const { fullSlices, leftoverMatches, nextPendingWeekNum } = useMemo(() => {
    const fullCount = Math.floor(sortedPool.length / 24);
    const slices: Array<{ weekNum: number; matches: DraftPoolMatch[] }> = [];
    let candidateWeek = Math.max(1, baseStartWeek);

    for (let i = 0; i < fullCount; i++) {
      while (publishedWeeksSet.has(candidateWeek)) {
        candidateWeek += 1;
      }
      slices.push({
        weekNum: candidateWeek,
        matches: sortedPool.slice(i * 24, (i + 1) * 24)
      });
      candidateWeek += 1;
    }

    while (publishedWeeksSet.has(candidateWeek)) {
      candidateWeek += 1;
    }

    const leftovers = sortedPool.slice(fullCount * 24);
    return {
      fullSlices: slices,
      leftoverMatches: leftovers,
      nextPendingWeekNum: candidateWeek
    };
  }, [sortedPool, baseStartWeek, publishedWeeksSet]);

  // HIZLI SEÇİLMİŞLİK KONTROL HARİTASI
  const selectedLookup = useMemo(() => {
    const map: Record<string, string> = {};
    sortedPool.forEach((m) => {
      map[`pk:${m.pool_key}`] = m.pool_key;
      if (m.api_match_id && !String(m.api_match_id).startsWith('manuel-')) {
        map[`api:${String(m.api_match_id)}`] = m.pool_key;
      }
      map[buildMatchSig(m.match_date, m.home_team, m.away_team)] = m.pool_key;
    });
    return map;
  }, [sortedPool]);

  const findPoolKeyForFixture = (mac: any): string | null => {
    if (mac?.pool_key && selectedLookup[`pk:${mac.pool_key}`]) {
      return selectedLookup[`pk:${mac.pool_key}`];
    }
    if (mac?.fixture_id && !String(mac.fixture_id).startsWith('manuel-')) {
      const byApi = selectedLookup[`api:${String(mac.fixture_id)}`];
      if (byApi) return byApi;
    }
    const sig = buildMatchSig(mac?.date || mac?.match_date, mac?.home_team, mac?.away_team);
    return selectedLookup[sig] || null;
  };

  const findPublishedWeekForFixture = (mac: any): number | null => {
    if (mac?.fixture_id && !String(mac.fixture_id).startsWith('manuel-')) {
      const byApi = publishedLookup[`api:${String(mac.fixture_id)}`];
      if (byApi) return byApi;
    }
    const sig = buildMatchSig(mac?.date || mac?.match_date, mac?.home_team, mac?.away_team);
    return publishedLookup[sig] || null;
  };

  // TEK TIKLA SEÇ / HAVUZDAN ÇIKAR (24 SINIRI YOK, HAFTA SORMAZ)
  const toggleMatchInPool = async (input: {
    pool_key: string;
    api_match_id: string;
    category: string;
    match_date: string;
    match_time: string;
    home_team: string;
    away_team: string;
    country?: string;
  }) => {
    const existingPoolKey = findPoolKeyForFixture({
      pool_key: input.pool_key,
      fixture_id: input.api_match_id,
      date: input.match_date,
      home_team: input.home_team,
      away_team: input.away_team
    });

    if (existingPoolKey) {
      setPoolMatches((prev) => {
        const next = prev.filter((x) => x.pool_key !== existingPoolKey);
        saveLocalBackup(next);
        return next;
      });
      await supabase.from('etml_bulletin_draft_pool').delete().eq('pool_key', existingPoolKey);
      return;
    }

    const officialCat = toOfficialApiLeagueName(input.category || 'Süper Lig', input.country);
    const newEntry: DraftPoolMatch = {
      pool_key: input.pool_key,
      api_match_id: String(input.api_match_id || ''),
      category: officialCat,
      match_date: input.match_date,
      match_time: input.match_time || '20:00',
      kickoff_ms: computeKickoffMs(input.match_date, input.match_time),
      home_team: String(input.home_team).trim(),
      away_team: String(input.away_team).trim(),
      pool_type: checkIsTurkishLeague(officialCat) ? 'TFF' : 'FIFA',
      extra_meta: { country: input.country || '' },
      created_at: new Date().toISOString()
    };

    setPoolMatches((prev) => {
      if (prev.some((x) => x.pool_key === newEntry.pool_key)) return prev;
      const next = [...prev, newEntry];
      saveLocalBackup(next);
      return next;
    });

    const { error } = await supabase
      .from('etml_bulletin_draft_pool')
      .upsert(newEntry, { onConflict: 'pool_key' });
    if (error) setDbSyncWarning(true);
  };

  const removePoolItemByKey = async (poolKey: string) => {
    setPoolMatches((prev) => {
      const next = prev.filter((x) => x.pool_key !== poolKey);
      saveLocalBackup(next);
      return next;
    });
    await supabase.from('etml_bulletin_draft_pool').delete().eq('pool_key', poolKey);
  };

  const updatePoolItemFields = async (
    poolKey: string,
    patch: { match_date?: string; match_time?: string; category?: string }
  ) => {
    let updatedRow: DraftPoolMatch | null = null;
    setPoolMatches((prev) => {
      const next = prev.map((item) => {
        if (item.pool_key !== poolKey) return item;
        const nDate = patch.match_date !== undefined ? patch.match_date : item.match_date;
        const nTime = patch.match_time !== undefined ? patch.match_time : item.match_time;
        const nCat =
          patch.category !== undefined ? toOfficialApiLeagueName(patch.category) : item.category;
        updatedRow = {
          ...item,
          match_date: nDate,
          match_time: nTime,
          category: nCat,
          pool_type: checkIsTurkishLeague(nCat) ? 'TFF' : 'FIFA',
          kickoff_ms: computeKickoffMs(nDate, nTime)
        };
        return updatedRow;
      });
      saveLocalBackup(next);
      return next;
    });

    if (updatedRow) {
      await supabase
        .from('etml_bulletin_draft_pool')
        .upsert(updatedRow, { onConflict: 'pool_key' });
    }
  };

  const clearAllDraftPool = async () => {
    if (poolMatches.length === 0) return;
    if (
      !window.confirm(
        `Havuzdaki onaylanmamış ${poolMatches.length} taslak maçın tamamı temizlensin mi?`
      )
    ) {
      return;
    }
    const keys = poolMatches.map((m) => m.pool_key);
    setPoolMatches([]);
    saveLocalBackup([]);
    setConfirmingWeekNum(null);
    if (keys.length > 0) {
      await supabase.from('etml_bulletin_draft_pool').delete().in('pool_key', keys);
    }
  };

  // TAM 24 MAÇLIK BİR TASLAK DİLİMİNİ ONAYLA ("EVET" DENİLDİĞİNDE ÇALIŞIR)
  const approveFullSlice = async (slice: { weekNum: number; matches: DraftPoolMatch[] }) => {
    if (slice.matches.length !== 24) return;
    setPublishingWeekNum(slice.weekNum);
    setStatusBanner('');

    try {
      const bulletinPayload = slice.matches.map((m, idx) => {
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
        .upsert(bulletinPayload, { onConflict: 'week_num,match_index' });
      if (error) throw error;

      const livePayload = bulletinPayload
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

      const approvedKeys = slice.matches.map((m) => m.pool_key);
      const approvedSet = new Set(approvedKeys);
      await supabase.from('etml_bulletin_draft_pool').delete().in('pool_key', approvedKeys);

      setPoolMatches((prev) => {
        const remaining = prev.filter((x) => !approvedSet.has(x.pool_key));
        saveLocalBackup(remaining);
        return remaining;
      });

      setPublishedWeeksSet((prev) => {
        const next = new Set(prev);
        next.add(slice.weekNum);
        return next;
      });

      setPublishedLookup((prev) => {
        const next = { ...prev };
        slice.matches.forEach((m) => {
          if (m.api_match_id && !String(m.api_match_id).startsWith('manuel-')) {
            next[`api:${String(m.api_match_id)}`] = slice.weekNum;
          }
          next[buildMatchSig(m.match_date, m.home_team, m.away_team)] = slice.weekNum;
        });
        return next;
      });

      if (baseStartWeek === slice.weekNum) {
        setBaseStartWeek(slice.weekNum + 1);
      }
      setConfirmingWeekNum(null);
      setExpandedSliceWeeks((prev) => ({ ...prev, [slice.weekNum + 1]: true }));
      setStatusBanner(
        `✅ ${slice.weekNum}. Hafta Bülteni (24 Maç) onaylanıp resmi sisteme yayınlandı! Kalan maçlar havuzda korunuyor.`
      );
    } catch (err: any) {
      alert('❌ Onay sırasında hata oluştu: ' + err.message);
    } finally {
      setPublishingWeekNum(null);
    }
  };

  // UYDUDAN FİKSTÜR ÇEKME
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
        `Seçilen aralık ${datesToPull.length} gün (${datesToPull.length} API isteği). Çekilsin mi?`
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
            return {
              fixture_id: fix.fixture.id,
              home_team: fix.teams.home.name,
              away_team: fix.teams.away.name,
              date: dStr,
              time: dt.toLocaleTimeString('tr-TR', {
                hour: '2-digit',
                minute: '2-digit'
              }),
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
          (a, b) => computeKickoffMs(a.date, a.time) - computeKickoffMs(b.date, b.time)
        );
      });

      if (pulled.length > 0) {
        setIsFilterOpen(false);
        setStatusBanner(
          `🛰️ ${pulled.length} maç listeye getirildi. İstediğiniz kadar "SEÇ" yapabilirsiniz.`
        );
      } else {
        setStatusBanner('⚠️ Seçtiğiniz tarih ve lig filtresinde maç bulunamadı.');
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

  // MANUEL HAVUZA MAÇ EKLEME
  const addManualMatchToPool = (evRaw: string, depRaw: string, catRaw: string) => {
    const ev = evRaw.trim();
    const dep = depRaw.trim();
    const cat = toOfficialApiLeagueName(catRaw || 'Süper Lig');
    if (!ev || !dep || !manuelTarih) return;
    if (ev === dep) {
      alert('Ev sahibi ve deplasman aynı takım olamaz.');
      return;
    }

    const poolKey = `man-${manuelTarih}-${normKeyTr(ev)}-${normKeyTr(dep)}`;
    void toggleMatchInPool({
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

  // FOTMOB TAKIM HAVUZU YÖNETİMİ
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

  const visibleFixtures = useMemo(() => {
    const q = normKeyTr(uyduSearchQuery);
    return apiFixtures.filter((mac) => {
      const pubWk = findPublishedWeekForFixture(mac);
      if (hideAlreadyPublished && pubWk) return false;
      if (!q) return true;
      const hay = normKeyTr(
        `${mac.home_team} ${mac.away_team} ${toOfficialApiLeagueName(
          mac.league_name,
          mac.country
        )} ${mac.date}`
      );
      return hay.includes(q);
    });
  }, [apiFixtures, hideAlreadyPublished, uyduSearchQuery, publishedLookup]);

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

  return (
    <div className="animate-fade-in flex flex-col gap-4">
      {/* ÜST ÖZET ÇATISI */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 shadow-xl">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🥩</span>
            <div>
              <h2 className="text-sm sm:text-base font-black text-white uppercase tracking-wider">
                SINIRSIZ BÜLTEN HAVUZU &amp; KRONOLOJİK DİLİMLEYİCİ
              </h2>
              <p className="text-[11px] text-slate-400 font-semibold">
                Sıra veya 24 sınırı olmadan maçları seçin; sistem tarih ve saate göre 24&apos;er 24&apos;er hafta taslaklarına böler.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-3 py-1.5 rounded-xl bg-slate-950 border border-emerald-500/40 text-xs font-black text-emerald-300">
            Havuzda Seçili: {sortedPool.length} Maç
          </span>

          <span className="px-3 py-1.5 rounded-xl bg-slate-950 border border-cyan-500/40 text-xs font-black text-cyan-300">
            Hazır Tam Bülten: {fullSlices.length} Adet
            {fullSlices.length > 0
              ? ` (${fullSlices.map((s) => `${s.weekNum}.H`).join(', ')})`
              : ''}
          </span>

          {leftoverMatches.length > 0 && (
            <span className="px-3 py-1.5 rounded-xl bg-amber-950/60 border border-amber-500/40 text-xs font-black text-amber-300">
              Kenarda Bekleyen: {leftoverMatches.length} Maç
            </span>
          )}
        </div>
      </div>

      {dbSyncWarning && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-950/70 border border-amber-500/50 text-amber-200 text-xs font-bold">
          ⚠️ Havuz şu an tarayıcı hafızasında çalışıyor. Cihazlar arası yedekli kayıt için Supabase SQL Editor&apos;da <code>etml_bulletin_draft_pool</code> tablosunu bir kez çalıştırın.
        </div>
      )}

      {statusBanner && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs font-bold flex items-center justify-between gap-2">
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner('')}
            className="text-emerald-300 hover:text-white font-black cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* MOBİL SEKME GEÇİŞİ */}
      <div className="grid grid-cols-2 gap-2 xl:hidden sticky top-2 z-40 bg-slate-950/95 p-1.5 rounded-xl border border-slate-800">
        <button
          type="button"
          onClick={() => setMobilePanel('secim')}
          className={`py-2.5 rounded-lg text-xs font-black uppercase cursor-pointer ${
            mobilePanel === 'secim'
              ? 'bg-cyan-600 text-white'
              : 'bg-slate-900 text-slate-300'
          }`}
        >
          📡 MAÇ SEÇ ({sortedPool.length} Seçili)
        </button>
        <button
          type="button"
          onClick={() => setMobilePanel('dilimler')}
          className={`py-2.5 rounded-lg text-xs font-black uppercase cursor-pointer ${
            mobilePanel === 'dilimler'
              ? 'bg-emerald-500 text-slate-950'
              : 'bg-slate-900 text-emerald-300'
          }`}
        >
          📋 TASLAK DİLİMLER ({fullSlices.length} Bülten)
        </button>
      </div>

      {/* ANA İKİ SÜTUNLU ÇALIŞMA ALANI */}
      <div className="flex flex-col xl:flex-row items-start gap-5">
        {/* ================================================================= */}
        {/* SOL SÜTUN: KRONOLOJİK 24'LÜK TASLAK DİLİMLER VE EVET/HAYIR ONAYI  */}
        {/* ================================================================= */}
        <div
          className={`${
            mobilePanel === 'dilimler' ? 'flex' : 'hidden xl:flex'
          } w-full xl:w-[470px] shrink-0 bg-slate-900 border border-emerald-500/40 rounded-2xl p-3.5 sm:p-4 shadow-2xl flex-col xl:max-h-[86vh]`}
        >
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800">
            <div>
              <div className="text-[10.5px] font-black text-emerald-400 uppercase tracking-widest">
                KRONOLOJİK 24&apos;LÜK TASLAKLAR
              </div>
              <div className="text-sm font-black text-white">
                {baseStartWeek}. Haftadan İtibaren Otomatik Dilimleme
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 px-2 py-1 rounded-lg">
                <span className="text-[9.5px] font-bold text-slate-400">BAŞLANGIÇ:</span>
                <select
                  value={baseStartWeek}
                  onChange={(e) => setBaseStartWeek(Number(e.target.value))}
                  className="bg-transparent text-emerald-400 font-black text-xs outline-none cursor-pointer"
                >
                  {[...Array(130)].map((_, i) => (
                    <option key={`bsw-${i + 1}`} value={i + 1} className="bg-slate-950">
                      {i + 1}. Hafta
                    </option>
                  ))}
                </select>
              </div>

              {sortedPool.length > 0 && (
                <button
                  type="button"
                  onClick={clearAllDraftPool}
                  title="Havuzdaki tüm taslakları boşalt"
                  className="px-2.5 py-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-700 text-rose-300 hover:text-white border border-rose-800/60 text-[10px] font-black cursor-pointer"
                >
                  Temizle
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar pr-1 space-y-3.5">
            {sortedPool.length === 0 && (
              <div className="py-14 px-5 text-center border border-dashed border-slate-800 rounded-2xl text-slate-400">
                <span className="text-4xl block mb-2">⚽</span>
                <div className="text-xs font-black text-white uppercase">
                  Havuzda Henüz Seçili Maç Yok
                </div>
                <p className="text-[11px] mt-1.5 leading-relaxed">
                  Sağ taraftan günleri çekip istediğiniz maçlarda <strong>SEÇ</strong> butonuna basın. Seçtiğiniz maçlar 24&apos;e ulaştıkça burada <strong>{baseStartWeek}. Hafta</strong>, <strong>{baseStartWeek + 1}. Hafta</strong>, <strong>{baseStartWeek + 2}. Hafta</strong> taslak dilimleri olarak alt alta dizilir.
                </p>
              </div>
            )}

            {/* TAM 24 MAÇLIK HAZIR BÜLTEN DİLİMLERİ */}
            {fullSlices.map((slice) => {
              const firstM = slice.matches[0];
              const lastM = slice.matches[slice.matches.length - 1];
              const isExpanded = Boolean(expandedSliceWeeks[slice.weekNum]);
              const isConfirming = confirmingWeekNum === slice.weekNum;
              const isBusy = publishingWeekNum === slice.weekNum;

              return (
                <div
                  key={`slice-${slice.weekNum}`}
                  className="rounded-2xl border border-emerald-500/45 bg-slate-950 overflow-hidden shadow-lg"
                >
                  {/* DİLİM BAŞLIĞI */}
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSliceWeeks((prev) => ({
                        ...prev,
                        [slice.weekNum]: !prev[slice.weekNum]
                      }))
                    }
                    className="w-full px-3.5 py-3 bg-gradient-to-r from-emerald-950/70 to-slate-950 flex items-center justify-between gap-2 text-left cursor-pointer hover:brightness-110"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500 text-slate-950 text-xs font-black">
                          {slice.weekNum}. HAFTA TASLAĞI
                        </span>
                        <span className="text-[11px] font-extrabold text-emerald-300">
                          24 Maçlık Dilim Hazır
                        </span>
                      </div>
                      <div className="text-[10.5px] font-bold text-slate-400 mt-1">
                        {firstM.match_date} ({getShortDayTr(firstM.match_date)}) {firstM.match_time}{' '}
                        → {lastM.match_date} ({getShortDayTr(lastM.match_date)}) {lastM.match_time}
                      </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[10.5px] font-black text-slate-200 shrink-0">
                      {isExpanded ? 'Gizle ▲' : 'Maçları Gör ▼'}
                    </span>
                  </button>

                  {/* DİLİMİN İÇİNDEKİ 24 KRONOLOJİK MAÇ (SIRA NUMARASIZ, TARİH & SAAT İLE) */}
                  {isExpanded && (
                    <div className="px-3 py-2.5 border-t border-slate-800/90 space-y-2 max-h-[380px] overflow-y-auto custom-scrollbar">
                      {slice.matches.map((mac) => {
                        const dateOpts = Array.from(
                          new Set([mac.match_date, ...availableDates].filter(Boolean))
                        ).sort(
                          (a, b) =>
                            parseDateLocal(a).getTime() - parseDateLocal(b).getTime()
                        );
                        const catOpts = Array.from(
                          new Set([...allFotmobCategories, mac.category].filter(Boolean))
                        ).sort((a, b) => a.localeCompare(b, 'tr'));

                        return (
                          <div
                            key={mac.pool_key}
                            className="p-2 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-col gap-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-black text-white truncate">
                                  {mac.home_team} - {mac.away_team}
                                </div>
                                <div className="text-[10px] font-bold text-slate-400">
                                  <span className="text-cyan-400">
                                    {mac.match_date} ({getShortDayTr(mac.match_date)})
                                  </span>{' '}
                                  • <span className="text-amber-400">{mac.match_time}</span> •{' '}
                                  <span className="text-fuchsia-400">{mac.category}</span>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => removePoolItemByKey(mac.pool_key)}
                                className="px-2 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-600 text-rose-300 hover:text-white text-[10px] font-black shrink-0 cursor-pointer"
                                title="Bu maçı havuzdan çıkar (Sıradaki maç otomatik kayar)"
                              >
                                Çıkar
                              </button>
                            </div>

                            {/* HIZLI TARİH / SAAT / LİG DÜZELTME */}
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updatePoolItemFields(mac.pool_key, {
                                    match_date: shiftDateStr(mac.match_date, -1)
                                  })
                                }
                                className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-cyan-300 text-[9px] font-black cursor-pointer"
                              >
                                ◀
                              </button>
                              <select
                                value={mac.match_date}
                                onChange={(e) =>
                                  updatePoolItemFields(mac.pool_key, {
                                    match_date: e.target.value
                                  })
                                }
                                className="bg-slate-950 border border-slate-700 text-cyan-300 text-[9.5px] px-1.5 py-0.5 rounded font-bold outline-none cursor-pointer"
                              >
                                {dateOpts.map((d) => (
                                  <option key={`sd-${mac.pool_key}-${d}`} value={d}>
                                    {d} ({getShortDayTr(d)})
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  updatePoolItemFields(mac.pool_key, {
                                    match_date: shiftDateStr(mac.match_date, 1)
                                  })
                                }
                                className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-cyan-300 text-[9px] font-black cursor-pointer"
                              >
                                ▶
                              </button>
                              <input
                                type="time"
                                value={mac.match_time}
                                onChange={(e) =>
                                  updatePoolItemFields(mac.pool_key, {
                                    match_time: e.target.value
                                  })
                                }
                                className="bg-slate-950 border border-slate-700 text-amber-300 text-[9.5px] px-1 py-0.5 rounded font-bold w-[64px] outline-none cursor-pointer"
                              />
                              <select
                                value={mac.category}
                                onChange={(e) =>
                                  updatePoolItemFields(mac.pool_key, {
                                    category: e.target.value
                                  })
                                }
                                className="bg-slate-950 border border-slate-700 text-emerald-300 text-[9.5px] px-1.5 py-0.5 rounded font-bold flex-1 min-w-0 outline-none cursor-pointer"
                              >
                                {catOpts.map((c) => (
                                  <option key={`sc-${mac.pool_key}-${c}`} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* ONAYLIYOR MUSUN? EVET / HAYIR BÖLÜMÜ */}
                  <div className="px-3.5 py-3 border-t border-slate-800 bg-slate-900/70">
                    {!isConfirming ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-300">
                          Kronolojik sıraya göre <strong>{slice.weekNum}. Haftaya</strong> bu 24 maç denk geldi.
                        </span>
                        <button
                          type="button"
                          disabled={publishingWeekNum !== null}
                          onClick={() => {
                            setExpandedSliceWeeks((prev) => ({
                              ...prev,
                              [slice.weekNum]: true
                            }));
                            setConfirmingWeekNum(slice.weekNum);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-black uppercase tracking-wide shrink-0 cursor-pointer transition-colors"
                        >
                          Onaylıyor musun?
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        <div className="text-xs font-black text-amber-300">
                          {slice.weekNum}. Hafta bültenini bu 24 maçla resmi yayına onaylıyor musun?
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => approveFullSlice(slice)}
                            className="py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-black uppercase cursor-pointer"
                          >
                            {isBusy ? 'YAYINLANIYOR...' : `✅ EVET, ${slice.weekNum}. HAFTAYI ONAYLA`}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmingWeekNum(null)}
                            className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-black uppercase border border-slate-600 cursor-pointer"
                          >
                            ✋ HAYIR, TASLAK KALSIN
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* KENARDA BEKLEYEN YARIM DİLİM (ONAYA KAPALIDIR, TASLAK OLARAK SAKLANIR) */}
            {leftoverMatches.length > 0 && (
              <div className="rounded-2xl border border-amber-500/40 bg-slate-950 overflow-hidden">
                <div className="px-3.5 py-3 bg-amber-950/30 border-b border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-amber-300 uppercase">
                      ⏳ KENARDA BEKLEYEN TASLAK HAVUZ ({leftoverMatches.length} Maç)
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-900 border border-amber-500/30 text-[10px] font-black text-amber-200">
                      Onaya Kapalı
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 font-semibold mt-1">
                    Yarım kalmaması için bu maçlar bekletiliyor. Üzerine{' '}
                    <strong className="text-amber-300">{24 - leftoverMatches.length} maç</strong>{' '}
                    daha seçtiğinizde otomatik olarak{' '}
                    <strong className="text-emerald-300">{nextPendingWeekNum}. Hafta Taslağı</strong>{' '}
                    dilimine dönüşür.
                  </p>
                </div>

                <div className="p-3 space-y-1.5 max-h-[260px] overflow-y-auto custom-scrollbar">
                  {leftoverMatches.map((mac) => (
                    <div
                      key={mac.pool_key}
                      className="px-2.5 py-2 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-200 truncate">
                          {mac.home_team} - {mac.away_team}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-400">
                          {mac.match_date} ({getShortDayTr(mac.match_date)}) • {mac.match_time} •{' '}
                          {mac.category}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removePoolItemByKey(mac.pool_key)}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-rose-600 text-rose-300 hover:text-white text-[10px] font-black shrink-0 cursor-pointer"
                      >
                        Çıkar
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ================================================================= */}
        {/* SAĞ SÜTUN: SADECE "SEÇ" HAVUZU (UYDU FİKSTÜRÜ & FOTMOB MANUEL)    */}
        {/* ================================================================= */}
        <div
          className={`${
            mobilePanel === 'secim' ? 'flex' : 'hidden xl:flex'
          } flex-1 w-full bg-slate-900 border border-slate-700 rounded-2xl p-3.5 sm:p-4 shadow-xl flex-col xl:max-h-[86vh]`}
        >
          {/* KAYNAK SEÇİCİ: UYDU vs MANUEL */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800">
            <div className="inline-flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setSourceTab('uydu')}
                className={`px-3.5 py-2 rounded-lg text-xs font-black uppercase cursor-pointer transition-colors ${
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
                className={`px-3.5 py-2 rounded-lg text-xs font-black uppercase cursor-pointer transition-colors ${
                  sourceTab === 'manuel'
                    ? 'bg-fuchsia-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                ⚽ MANUEL HAVUZA EKLE
              </button>
            </div>

            {sourceTab === 'uydu' && (
              <div className="flex items-center gap-2 flex-wrap">
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[10.5px] font-bold text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={hideAlreadyPublished}
                    onChange={(e) => setHideAlreadyPublished(e.target.checked)}
                    className="accent-cyan-500 cursor-pointer"
                  />
                  <span>Yayındakileri Gizle</span>
                </label>

                <button
                  type="button"
                  onClick={() => setIsFilterOpen((p) => !p)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-300 text-[10.5px] font-black cursor-pointer"
                >
                  {isFilterOpen ? '⚙️ Filtreyi Gizle ▲' : '⚙️ Tarih / Lig Çek ▼'}
                </button>
              </div>
            )}
          </div>

          {sourceTab === 'uydu' ? (
            <div className="flex-1 min-h-0 flex flex-col">
              {isFilterOpen && (
                <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 mb-3 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10.5px] font-black text-slate-400 uppercase tracking-wider">
                      TARİH VE LİG ARALIĞI (35 GÜNLÜK İLERİ PROGRAM)
                    </span>

                    <label className="inline-flex items-center gap-1.5 text-[10.5px] font-black text-cyan-300 bg-slate-900 border border-cyan-500/30 px-2.5 py-1 rounded-lg cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={keepPreviousFetched}
                        onChange={(e) => setKeepPreviousFetched(e.target.checked)}
                        className="accent-cyan-500 cursor-pointer"
                      />
                      <span>🔗 Önceki Çektiğim Günleri Listede Tut</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                        İlk Gün
                      </label>
                      <select
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 text-cyan-300 text-xs p-2 rounded-lg font-bold outline-none cursor-pointer"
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
                        className="w-full bg-slate-900 border border-slate-700 text-cyan-300 text-xs p-2 rounded-lg font-bold outline-none cursor-pointer"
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
                        className="w-full bg-slate-900 border border-slate-700 text-amber-400 text-xs p-2 rounded-lg font-bold outline-none"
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
                        className="w-full bg-slate-900 border border-slate-700 text-amber-400 text-xs p-2 rounded-lg font-bold outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] font-bold text-emerald-400 uppercase">
                        Lig Filtreleri (Seçilmezse Tüm Dünya Gelir)
                      </span>
                      {selectedLeagues.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedLeagues([])}
                          className="text-[10px] font-black text-rose-400 hover:underline cursor-pointer"
                        >
                          Temizle ({selectedLeagues.length})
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
                            className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black border cursor-pointer transition-colors ${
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
                              className={`px-2.5 py-1.5 rounded-l-lg text-[10px] font-black border-y border-l cursor-pointer ${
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

                    <div className="flex gap-2 mt-2.5">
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
                        placeholder="Özel kupa / ülke filtresi ekle (Örn: Copa, FA Cup, Portugal)..."
                        className="flex-1 bg-slate-900 border border-slate-700 text-cyan-300 text-xs px-3 py-1.5 rounded-lg font-bold outline-none"
                      />
                      <button
                        type="button"
                        onClick={saveCustomLeagueFilter}
                        className="px-3 py-1.5 rounded-lg bg-fuchsia-700 hover:bg-fuchsia-600 text-white text-[10px] font-black uppercase cursor-pointer"
                      >
                        Filtre Kaydet
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 mb-3">
                <button
                  type="button"
                  onClick={fetchFixturesFromSatellite}
                  disabled={isFetchingApi}
                  className="flex-1 min-w-[200px] bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-700 text-white font-black text-xs px-4 py-3 rounded-xl shadow cursor-pointer transition-colors"
                >
                  {isFetchingApi
                    ? '⏳ FİKSTÜR ÇEKİLİYOR...'
                    : '🛰️ TARİH ARALIĞINDAKİ MAÇLARI GETİR'}
                </button>

                {apiFixtures.length > 0 && (
                  <>
                    <input
                      type="text"
                      value={uyduSearchQuery}
                      onChange={(e) => setUyduSearchQuery(e.target.value)}
                      placeholder="🔍 Çekilen listede takım veya lig ara..."
                      className="flex-1 min-w-[190px] bg-slate-950 border border-slate-700 focus:border-cyan-400 text-white text-xs px-3.5 py-3 rounded-xl font-bold outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setApiFixtures([])}
                      className="px-3 py-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-400 text-[11px] font-bold cursor-pointer"
                      title="Sadece bu arama ekranını boşaltır, seçtiğiniz havuza dokunmaz"
                    >
                      Listeyi Boşalt
                    </button>
                  </>
                )}
              </div>

              {/* UYDU MAÇ LİSTESİ: SIRA NUMARASI YOK, SADECE "SEÇ" / "SEÇİLDİ" */}
              <div className="flex-1 overflow-y-auto custom-scrollbar pr-1.5 space-y-2">
                {visibleFixtures.length === 0 && !isFetchingApi ? (
                  <div className="py-16 text-center text-slate-500 font-bold text-xs">
                    Yukarıdan tarih ve ligleri seçip &quot;TARİH ARALIĞINDAKİ MAÇLARI GETİR&quot; butonuna basın.
                  </div>
                ) : (
                  visibleFixtures.map((mac) => {
                    const inPoolKey = findPoolKeyForFixture(mac);
                    const isPicked = Boolean(inPoolKey);
                    const pubWk = findPublishedWeekForFixture(mac);

                    return (
                      <div
                        key={`fix-${mac.fixture_id}`}
                        onClick={() => {
                          if (pubWk && !isPicked) return;
                          void toggleMatchInPool({
                            pool_key: `api-${mac.fixture_id}`,
                            api_match_id: String(mac.fixture_id),
                            category: mac.category || mac.league_name || 'Süper Lig',
                            match_date: mac.date,
                            match_time: mac.time || '20:00',
                            home_team: mac.home_team,
                            away_team: mac.away_team,
                            country: mac.country || ''
                          });
                        }}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                          isPicked
                            ? 'bg-emerald-950/45 border-emerald-400 cursor-pointer'
                            : pubWk
                            ? 'bg-slate-950/40 border-slate-800 opacity-55 cursor-not-allowed'
                            : 'bg-slate-950 border-slate-800 hover:border-cyan-500 hover:bg-slate-800/70 cursor-pointer'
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
                            <span className="px-3.5 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black">
                              ✓ SEÇİLDİ
                            </span>
                          ) : pubWk ? (
                            <span className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-400 text-[10.5px] font-black">
                              Yayında ({pubWk}.H)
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
            /* MANUEL FOTMOB MAÇ HAVUZUNA EKLEME (SIRA SEÇİCİ YOK, DİREKT HAVUZA ATAR) */
            <div className="flex-1 overflow-y-auto custom-scrollbar pr-1 flex flex-col gap-3.5">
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
                  addManualMatchToPool(manuelEv, manuelDep, manuelLig || 'Süper Lig')
                }
                className="w-full py-3 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-black text-xs uppercase tracking-wider cursor-pointer"
              >
                SEÇ VE HAVUZA AT ({manuelEv || '...'} - {manuelDep || '...'})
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
                  <span>⚡ 2. Tıkta Direkt Havuza At</span>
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
                            addManualMatchToPool(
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
    </div>
  );
}