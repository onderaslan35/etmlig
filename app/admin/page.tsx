'use client';
import AutoBulletinEngine from '@/components/AutoBulletinEngine';
import ApiBulletinPoolSelector from '@/components/ApiBulletinPoolSelector';
import CustomClubFactory from '@/components/CustomClubFactory';
import { refreshCustomClubsCache } from '@/components/FavoriteTeamSelector';
import { OnlineVisitorsAdminModule, OnlineCountPill } from '@/components/OnlineVisitorsRadar';
import React, { useState, useEffect, useRef, useMemo } from "react";
import { supabase } from '@/utils/supabase';
import AdminSirenStudio from '@/components/AdminSirenStudio';
import {
  staticPlayersList,
  parseDateLocal,
  generateTimeOptions,
  getUniqueMatchId,
  isTffMatchCheck,
  getMatchTimeMs,
  getEliteTheme
} from '@/utils/themeEngine';

const getCustomTodayDateString = () => {
    const d = new Date();
    if (d.getHours() < 3) {
        d.setDate(d.getDate() - 1);
    }
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}.${month}.${year}`;
};

const generateNextDays = (daysCount: number) => {
    const dates = [];
    const baseDate = new Date();
    if (baseDate.getHours() < 3) {
        baseDate.setDate(baseDate.getDate() - 1); 
    }
    for (let i = 0; i < daysCount; i++) {
        const tempDate = new Date(baseDate);
        tempDate.setDate(baseDate.getDate() + i);
        const day = String(tempDate.getDate()).padStart(2, '0');
        const month = String(tempDate.getMonth() + 1).padStart(2, '0');
        const year = tempDate.getFullYear();
        dates.push(`${day}.${month}.${year}`);
    }
    return dates;
};

const checkIsTurkishLeague = (category: string) => {
    if (!category) return false;
    if (isTffMatchCheck(category)) return true;
    
    const c = category.toUpperCase().replace(/İ/g, 'I').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/\s+/g, '');
    return c.includes('TFF') || 
           c.includes('TURKIYE') || 
           c.includes('TURKEY') || 
           c.includes('SUPERLIG') || 
           c.includes('1.LIG') || 
           c.includes('2.LIG') || 
           c.includes('3.LIG') || 
           c.includes('KUPA') ||
           c.includes('AMATOR') ||
           c.includes('BAL');
};

const timeOptionsArr = generateTimeOptions();

const POPULER_LIG_SECENEKLERI = [
  { id: 'superlig', ad: '🇹🇷 Süper Lig', apiAd: 'Süper Lig', country: 'Turkey' },
  { id: 'tff1', ad: '🇹🇷 1. Lig', apiAd: '1. Lig', country: 'Turkey' },
  { id: 'ztk', ad: '🏆 Türkiye Kupası (ZTK)', apiAd: 'Cup', country: 'Turkey' },
  { id: 'copadelrey', ad: '🏆 Copa del Rey', apiAd: 'Copa del Rey', country: 'Spain' },
  { id: 'dfbpokal', ad: '🏆 DFB-Pokal', apiAd: 'DFB Pokal', country: 'Germany' },
  { id: 'coppaitalia', ad: '🏆 Coppa Italia', apiAd: 'Coppa Italia', country: 'Italy' },
  { id: 'facup', ad: '🏆 FA Cup', apiAd: 'FA Cup', country: 'England' },
  { id: 'eflcup', ad: '🏆 Carabao Cup', apiAd: 'League Cup', country: 'England' },
  { id: 'premier', ad: '🏴󠁧󠁢󠁥󠁮󠁧󠁿 Premier Lig', apiAd: 'Premier League', country: 'England' },
  { id: 'laliga', ad: '🇪🇸 La Liga', apiAd: 'La Liga', country: 'Spain' },
  { id: 'seriea', ad: '🇮🇹 Serie A', apiAd: 'Serie A', country: 'Italy' },
  { id: 'bundesliga', ad: '🇩🇪 Bundesliga', apiAd: 'Bundesliga', country: 'Germany' },
  { id: 'ligue1', ad: '🇫🇷 Ligue 1', apiAd: 'Ligue 1', country: 'France' },
  { id: 'eredivisie', ad: '🇳🇱 Eredivisie', apiAd: 'Eredivisie', country: 'Netherlands' },
  { id: 'primeira', ad: '🇵🇹 Primeira Liga', apiAd: 'Primeira Liga', country: 'Portugal' },
  { id: 'austria', ad: '🇦🇹 Avusturya Bundes.', apiAd: 'Bundesliga', country: 'Austria' },
  { id: 'belgium', ad: '🇧🇪 Belçika Pro Lig', apiAd: 'Jupiler Pro League', country: 'Belgium' },
  { id: 'bulgaria', ad: '🇧🇬 Bulgaristan 1. Lig', apiAd: 'First League', country: 'Bulgaria' },
  { id: 'greece', ad: '🇬🇷 Yunanistan S.L', apiAd: 'Super League 1', country: 'Greece' },
  { id: 'ucl', ad: '⭐ Şampiyonlar L.', apiAd: 'UEFA Champions League', country: 'World' },
  { id: 'uel', ad: '🟠 Avrupa L.', apiAd: 'UEFA Europa League', country: 'World' },
  { id: 'uecl', ad: '🟢 Konferans L.', apiAd: 'UEFA Europa Conference League', country: 'World' },
  { id: 'unl', ad: '🌍 Uluslar L.', apiAd: 'UEFA Nations League', country: 'World' }
];

type CustomFilterOption = { id: string; ad: string; apiAd: string; isCustom: boolean };

type BulletinPayload = {
    week_num: number;
    match_index: number;
    category: any;
    match_date: any;
    match_time: any;
    home_team: string;
    away_team: string;
    api_match_id: number | null;
};

export default function AdminRadarPortal() {
  const [now, setNow] = useState<number>(Date.now());
  const [, setClubsCacheTick] = useState<number>(0);

  useEffect(() => {
      const interval = setInterval(() => setNow(Date.now()), 1000);
      const syncCustomLogos = () => {
          refreshCustomClubsCache(true).then(() => setClubsCacheTick((v) => v + 1));
      };
      refreshCustomClubsCache(false).then(() => setClubsCacheTick((v) => v + 1));
      window.addEventListener('etml-custom-clubs-updated', syncCustomLogos);
      return () => {
          clearInterval(interval);
          window.removeEventListener('etml-custom-clubs-updated', syncCustomLogos);
      };
  }, []);

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [userRole, setUserRole] = useState<'master' | 'skorcum01' | 'skorcum06' | 'skorcum34' | 'skorcumlevent' | null>(null);
  const [usernameInput, setUsernameInput] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('');

  
  const [activeTab, setActiveTab] = useState<'live' | 'bulletin' | 'players' | 'visitors' | 'siren'>('live');
  const [mergedPlayers, setMergedPlayers] = useState<Record<string, string>>(staticPlayersList);
  

  const [dbPlayersList, setDbPlayersList] = useState<any[]>([]);
  const [newPlayerId, setNewPlayerId] = useState<string>('');
  const [newPlayerName, setNewPlayerName] = useState<string>('');
  const [newPlayerPass, setNewPlayerPass] = useState<string>('');
  const [isPlayerLoading, setIsPlayerLoading] = useState<boolean>(false);

  const [dynamicLigHavuzu, setDynamicLigHavuzu] = useState<Record<string, string[]>>({});
  const [customLeagueFilters, setCustomLeagueFilters] = useState<CustomFilterOption[]>([]);
  const [isApiFilterOpen, setIsApiFilterOpen] = useState<boolean>(true);

  const [selectedManageLeague, setSelectedManageLeague] = useState<string>('');
  const [newLeagueNameInput, setNewLeagueNameInput] = useState<string>('');
  const [newTeamName, setNewTeamName] = useState<string>('');

  const [isSoundEnabled, setIsSoundEnabled] = useState<boolean>(false);
  const previousScoresRef = useRef<Record<string, number>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [isManualFetching, setIsManualFetching] = useState<boolean>(false);
  
  const [apiLimitRemaining, setApiLimitRemaining] = useState<number | string>('...');
  const [apiTotalLimit, setApiTotalLimit] = useState<number | string>('100');

  const [apiHavuz, setApiHavuz] = useState<any[]>([]);
  const [secilenMaclar, setSecilenMaclar] = useState<any[]>(Array(24).fill(null));
  const [isHavuzLoading, setIsHavuzLoading] = useState<boolean>(false);

  const [currentWeekDates, setCurrentWeekDates] = useState<string[]>([]);
  
  const [havuzBaslangicTarihi, setHavuzBaslangicTarihi] = useState<string>('');
  const [havuzBitisTarihi, setHavuzBitisTarihi] = useState<string>('');
  const [havuzBaslangicSaati, setHavuzBaslangicSaati] = useState<string>('00:00'); 
  const [havuzBitisSaati, setHavuzBitisSaati] = useState<string>('23:59');

  const [seciliLigFiltreleri, setSeciliLigFiltreleri] = useState<string[]>([]);
  const [ozelLigFiltresi, setOzelLigFiltresi] = useState<string>('');

  const [manuelEv, setManuelEv] = useState<string>('');
  const [manuelDep, setManuelDep] = useState<string>('');
  const [manuelLig, setManuelLig] = useState<string>('');
  const [manuelTarih, setManuelTarih] = useState<string>('');
  const [manuelSaat, setManuelSaat] = useState<string>('21:00');

  const [skorcuStatusMap, setSkorcuStatusMap] = useState<Record<string, boolean>>({});
  const [showOnlyToday, setShowOnlyToday] = useState<boolean>(false);

  const [selectedLiveWeek, setSelectedLiveWeek] = useState<number>(0); 
  const [liveWeekOptions, setLiveWeekOptions] = useState<number[]>([]);
  const [systemActiveWeek, setSystemActiveWeek] = useState<number>(0);

  const [liveMatchesDB, setLiveMatchesDB] = useState<any[]>([]);
  const [adminScores, setAdminScores] = useState<Record<number, { home: string, away: string }>>({});
  const [openWinnersMap, setOpenWinnersMap] = useState<{ [key: number]: boolean }>({});
  const [distributedMatches, setDistributedMatches] = useState<{ [key: number]: boolean }>({});
  const [predictionsDB, setPredictionsDB] = useState<Record<string, string[]>>({}); 
  const [liveInfoStateMap, setLiveInfoStateMap] = useState<Record<number, any>>({}); 
  
  const [weeklyDbPoints, setWeeklyDbPoints] = useState<any[]>([]);

  const [bulletinWeek, setBulletinWeek] = useState<number>(0);
  const [mobileFactoryTab, setMobileFactoryTab] = useState<'uydu' | 'manuel' | 'hedef'>('uydu');
  const [isPublishing, setIsPublishing] = useState<boolean>(false);

  const [historicalBonuses, setHistoricalBonuses] = useState<Record<number, { puanLiderleri: string[], skorKrallari: string[] }>>({});
  const [showHistory, setShowHistory] = useState<boolean>(false);

  const getDynamicElapsed = (logInfo: any) => {
     if (!logInfo || logInfo.status !== 'LIVE' || !logInfo.updated_at || !logInfo.elapsed) {
         return logInfo?.elapsed ? `${logInfo.elapsed}'` : 'Canlı';
     }
     const parts = String(logInfo.updated_at).split(':');
     if (parts.length >= 2) {
         const upDate = new Date(now);
         upDate.setHours(parseInt(parts[0], 10), parseInt(parts[1], 10), parseInt(parts[2] || '0', 10), 0);
         let diffMs = now - upDate.getTime();
         if (diffMs < -43200000) diffMs += 86400000; 
         const diffMins = Math.floor(Math.max(0, diffMs) / 60000);
         return `${parseInt(String(logInfo.elapsed), 10) + diffMins}'`;
     }
     return `${logInfo.elapsed}'`;
  };

  const displayedMatches = useMemo(() => {
    const filtered = liveMatchesDB.filter((match: any) => {
        const logInfo = liveInfoStateMap[match.match_index];
        const status = logInfo?.status || 'NOT_STARTED';

        const isFinished = status === 'FINISHED';
        const isLive = status === 'LIVE' || status === 'WAITING_APPROVAL' || status === 'HT';
        const isToday = match.match_date === getCustomTodayDateString(); 

        const matchTimeMs = getMatchTimeMs(match.match_date, match.match_time);
        const isWithinLast5Hours = (now - matchTimeMs) >= 0 && (now - matchTimeMs) <= (5 * 60 * 60 * 1000);

        if (userRole && userRole.startsWith('skorcum')) {
            if (isFinished) return false; 
            if (isLive || isWithinLast5Hours) return true; 
            
            const mDate = parseDateLocal(match.match_date);
            const today = new Date();
            today.setHours(0,0,0,0);
            
            if (mDate < today && !isWithinLast5Hours) return false; 
            return true; 
        }

        if (showOnlyToday) {
            if (isFinished) return false; 
            if (isLive || isWithinLast5Hours) return true;     
            return isToday;                
        }
        return true; 
    });

    return filtered.sort((a: any, b: any) => {
        const statusA = liveInfoStateMap[a.match_index]?.status || 'NOT_STARTED';
        const statusB = liveInfoStateMap[b.match_index]?.status || 'NOT_STARTED';
        
        if (statusA === 'WAITING_APPROVAL' && statusB !== 'WAITING_APPROVAL') return -1;
        if (statusA !== 'WAITING_APPROVAL' && statusB === 'WAITING_APPROVAL') return 1;
        
        return a.match_index - b.match_index; 
    });

  }, [liveMatchesDB, liveInfoStateMap, now, userRole, showOnlyToday]);

  const handleForce1Lig = async (matchIndex: number) => {
    try {
        const { error } = await supabase
            .from('matches_bulletin')
            .update({ category: '1. Lig' })
            .eq('week_num', selectedLiveWeek)
            .eq('match_index', matchIndex);
        
        if (error) throw error;
        alert(`✅ KOMUTANIN STRATEJİSİ İŞE YARADI!\n\n${matchIndex}. Maçın kategorisi veritabanında gizlice "1. Lig" yapıldı.\n\nLÜTFEN ŞİMDİ SAYFAYI YENİLEYİN (F5 YAPIN) ve maçı onaylayın. TFF sayfası artık bu maçı kesinlikle görecek!`);
        
        setLiveMatchesDB(prev => prev.map(m => m.match_index === matchIndex ? { ...m, category: '1. Lig' } : m));
    } catch (e: any) {
        alert("❌ Hata oluştu: " + e.message);
    }
  };

  useEffect(() => {
    setAdminScores({});
    setLiveMatchesDB([]);
    setLiveInfoStateMap({});
  }, [selectedLiveWeek]);

  useEffect(() => {
      const nextDays = generateNextDays(14); 
      setCurrentWeekDates(nextDays);
      setHavuzBaslangicTarihi(nextDays[0]); 
      setHavuzBitisTarihi(nextDays[0]);     
      setManuelTarih(nextDays[0]);          
  }, []);

  useEffect(() => {
      if (bulletinWeek === 0) return;
      
      const fetchBulletinForWeek = async () => {
          const { data } = await supabase
              .from('matches_bulletin')
              .select('week_num, match_index, category, match_date, match_time, home_team, away_team, api_match_id')
              .eq('week_num', bulletinWeek)
              .order('match_index', { ascending: true });
          
          const newSecilen = Array(24).fill(null);
          
          if (data && data.length > 0) {
              data.forEach((b: any) => {
                  const idx = b.match_index - 1;
                  if (idx >= 0 && idx < 24) {
                      newSecilen[idx] = {
                          fixture_id: b.api_match_id || `temp-${b.match_index}`,
                          home_team: b.home_team,
                          away_team: b.away_team,
                          date: b.match_date,
                          time: b.match_time,
                          category: b.category,
                          league_name: b.category
                      };
                  }
              });
          }
          setSecilenMaclar(newSecilen);
      };
      
      fetchBulletinForWeek();
  }, [bulletinWeek]);

  const toggleLigFiltresi = (id: string) => {
     if (seciliLigFiltreleri.includes(id)) {
         setSeciliLigFiltreleri((prev: string[]) => prev.filter((l: string) => l !== id));
     } else {
         setSeciliLigFiltreleri((prev: string[]) => [...prev, id]);
     }
  };

  const handleOzelLigKaydet = () => {
      if (!ozelLigFiltresi.trim()) {
          alert("Lütfen önce bir ülke veya lig adı yazın!");
          return;
      }
      const newFilter: CustomFilterOption = {
          id: `custom-${Date.now()}`,
          ad: `🎯 ${ozelLigFiltresi.trim().toUpperCase()}`,
          apiAd: ozelLigFiltresi.trim(),
          isCustom: true
      };
      const updated = [...customLeagueFilters, newFilter];
      setCustomLeagueFilters(updated);
      localStorage.setItem('etml_custom_league_filters', JSON.stringify(updated));
      setOzelLigFiltresi('');
  };

  const handleRemoveCustomFilter = (id: string, e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      const updated = customLeagueFilters.filter((f: any) => f.id !== id);
      setCustomLeagueFilters(updated);
      localStorage.setItem('etml_custom_league_filters', JSON.stringify(updated));
      setSeciliLigFiltreleri((prev: any) => prev.filter((f: any) => f !== id));
  };

  const checkApiLimit = async () => {
      try {
          const res = await fetch('https://v3.football.api-sports.io/status', {
              headers: {
                  'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
                  'x-rapidapi-host': 'v3.football.api-sports.io'
              }
          });
          const data = await res.json();
          if (data?.response && (data.response.requests || data.response.subscription)) {
              const current = data.response.requests?.current ?? data.response.subscription?.current ?? 0;
              const limit = data.response.requests?.limit_day ?? data.response.subscription?.limit_day ?? 7500;
              setApiTotalLimit(limit);
              setApiLimitRemaining(Math.max(0, limit - current));
          } else {
              setApiLimitRemaining('?');
          }
      } catch (e) {
          console.error("Limit kontrol hatası:", e);
          setApiLimitRemaining('?');
      }
  };

  useEffect(() => {
      if (isAuthenticated && userRole === 'master' && activeTab === 'live') {
          checkApiLimit();
      }
  }, [isAuthenticated, userRole, activeTab]);

  const handleManualApiFetch = async () => {
     setIsManualFetching(true);
     try {
        const todayStr = getCustomTodayDateString(); 
        const bugununBultenMaclari = liveMatchesDB.filter((m: any) => m.match_date === todayStr);

        if (bugununBultenMaclari.length === 0) {
           alert(`⚠️ Bültende BUGÜN (${todayStr}) oynanacak hiçbir maç yok! Kontör harcanmadı.`);
           setIsManualFetching(false);
           return;
        }

        // Başlama saatine henüz ulaşılmamışsa boşuna kontör yakmamak için uyar
        const nowMs = Date.now();
        const startedOrSoonCount = bugununBultenMaclari.filter((m: any) => {
           const logInfo = liveInfoStateMap[m.match_index];
           if (logInfo?.status === 'FINISHED') return false;
           const mMs = getMatchTimeMs(m.match_date, m.match_time);
           return nowMs >= mMs - 5 * 60 * 1000;
        }).length;

        if (startedOrSoonCount === 0) {
           const proceed = window.confirm(
              `⚠️ Bugünün bülteninde henüz başlamış (veya başlamasına 5 dk kalmış) bitmemiş maç görünmüyor!\n\nYine de 1 API kontörü harcayarak çekmek istiyor musunuz?`
           );
           if (!proceed) {
              setIsManualFetching(false);
              return;
           }
        }

        let formattedDate = todayStr;
        if (formattedDate.includes('.')) {
            const parts = formattedDate.split('.');
            formattedDate = `${parts[2]}-${parts[1]}-${parts[0]}`; 
        }

        const res = await fetch(`https://v3.football.api-sports.io/fixtures?date=${formattedDate}`, {
           headers: {
              'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
              'x-rapidapi-host': 'v3.football.api-sports.io'
           }
        });

        // Ekstra /status isteği atmadan doğrudan yanıt başlığından kalan kotayı güncelle
        const hdrRem = res.headers.get('x-ratelimit-requests-remaining');
        const hdrLim = res.headers.get('x-ratelimit-requests-limit');
        if (hdrLim) setApiTotalLimit(hdrLim);
        if (hdrRem !== null) setApiLimitRemaining(hdrRem);

        const data = await res.json();
        
        if (data.errors && Object.keys(data.errors).length > 0) {
           if (String(JSON.stringify(data.errors)).toLowerCase().includes('limit')) {
              setApiLimitRemaining(0);
           }
           alert("❌ API HATASI: " + JSON.stringify(data.errors));
           setIsManualFetching(false);
           return;
        }

        if (!data.response || data.response.length === 0) {
           alert(`⚠️ Uydu bugün için boş yanıt verdi. Maç verisine ulaşılamadı.`);
           setIsManualFetching(false);
           return;
        }

        const allFixtures = data.response;
        const nowTime = new Date();
        const timeString = `${String(nowTime.getHours()).padStart(2, '0')}:${String(nowTime.getMinutes()).padStart(2, '0')}:${String(nowTime.getSeconds()).padStart(2, '0')}`;

        const idsToFetch = bugununBultenMaclari.map((m: any) => getUniqueMatchId(selectedLiveWeek, m.match_index));
        const { data: latestLiveDb } = await supabase.from('live_matches').select('id, status').in('id', idsToFetch);
        const dbStatusMap: Record<string, string> = {};
        if (latestLiveDb) {
            latestLiveDb.forEach((l: any) => { dbStatusMap[l.id] = l.status; });
        }

        const updates = [];
        const bulletinUpdates = [];

        for (const bultenMaci of bugununBultenMaclari) {
            const uniqueId = getUniqueMatchId(selectedLiveWeek, bultenMaci.match_index);
            
            const isAlreadyFinished = dbStatusMap[uniqueId] === 'FINISHED';
            if (isAlreadyFinished) {
                continue; 
            }

            let fixtureId = bultenMaci.api_match_id;
            let fix = null;
            
            if (fixtureId && !String(fixtureId).startsWith('manuel-')) {
                fix = allFixtures.find((f: any) => f.fixture.id == fixtureId);
            } else {
                const normApiCompare = (s: string) =>
                    String(s || '')
                        .trim()
                        .toLocaleUpperCase('tr-TR')
                        .replace(/İ/g, 'I')
                        .replace(/Ş/g, 'S')
                        .replace(/Ğ/g, 'G')
                        .replace(/Ü/g, 'U')
                        .replace(/Ö/g, 'O')
                        .replace(/Ç/g, 'C')
                        .replace(/[^A-Z0-9]/g, '');

                const hName = normApiCompare(bultenMaci.home_team);
                const aName = normApiCompare(bultenMaci.away_team);

                fix = allFixtures.find((f: any) => {
                    const apiHome = normApiCompare(f.teams.home.name);
                    const apiAway = normApiCompare(f.teams.away.name);
                    return (
                        (apiHome === hName || apiHome.includes(hName) || hName.includes(apiHome)) &&
                        (apiAway === aName || apiAway.includes(aName) || aName.includes(apiAway))
                    );
                });

                if (fix) {
                    fixtureId = fix.fixture.id;
                    bulletinUpdates.push({
                        week_num: selectedLiveWeek,
                        match_index: bultenMaci.match_index,
                        api_match_id: fixtureId
                    });
                }
            }

            if (fix) {
                let homeScore = fix.goals.home !== null ? String(fix.goals.home) : '-';
                let awayScore = fix.goals.away !== null ? String(fix.goals.away) : '-';
                let status = fix.fixture.status.short; 
                
                if (['1H', '2H', 'ET', 'P', 'LIVE'].includes(status)) status = 'LIVE';
                else if (status === 'HT') status = 'HT';
                else if (['FT', 'AET', 'PEN', 'FINISHED'].includes(status)) status = 'WAITING_APPROVAL';

                updates.push({
                   id: uniqueId,
                   api_match_id: fixtureId,
                   home_score: homeScore,
                   away_score: awayScore,
                   status: status,
                   updated_by: 'MASTER_RADAR',
                   updated_at: timeString,
                   events: JSON.stringify(
                     (fix.events || []).map((ev: any) => ({
                       type: ev.type,
                       detail: ev.detail,
                       time: { elapsed: ev.time?.elapsed },
                       team: { id: ev.team?.id, name: ev.team?.name },
                       player: { name: ev.player?.name },
                       assist: ev.assist?.name ? { name: ev.assist.name } : undefined
                     }))
                   ),
                   elapsed: fix.fixture.status.elapsed
                });
            }
        }

        if (bulletinUpdates.length > 0) {
           for(const bu of bulletinUpdates) {
              await supabase.from('matches_bulletin').update({ api_match_id: bu.api_match_id }).eq('week_num', bu.week_num).eq('match_index', bu.match_index);
              await supabase.from('live_matches').update({ api_match_id: bu.api_match_id }).eq('id', getUniqueMatchId(bu.week_num, bu.match_index));
           }
        }

        if (updates.length > 0) {
            const { error } = await supabase.from('live_matches').upsert(updates, { onConflict: 'id' });
            if (error) {
                alert("❌ Supabase güncellenirken hata: " + error.message);
            } else {
                alert(`✅ Ultra Radar Başarılı! Ekranda BUGÜN oynanan ve ARŞİVLENMEMİŞ ${updates.length} maçın verisi güncellendi.`);
                if (hdrRem === null) {
                   setTimeout(() => { checkApiLimit(); }, 1200);
                }
            }
        } else {
            alert("⚠️ Veriler çekildi ancak bugünün maçları için güncellenecek BİTMEMİŞ maç bulunamadı.");
        }

     } catch (e) {
        console.log("Radar hatası:", e);
        alert("❌ Uydu bağlantı hatası!");
     } finally {
        setIsManualFetching(false);
     }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
       audioRef.current = new Audio('/sounds/goal.mp3');
       audioRef.current.load(); 
    }
  }, []);

  const handleSoundToggle = () => {
     const newState = !isSoundEnabled;
     setIsSoundEnabled(newState);
     if (newState && audioRef.current) {
         audioRef.current.muted = true;
         audioRef.current.play().then(() => {
             audioRef.current!.pause();
             audioRef.current!.currentTime = 0;
             audioRef.current!.muted = false; 
         }).catch((e: any) => console.log("Ses kilidi açılamadı:", e));
     }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
       const auth = sessionStorage.getItem('admin_auth');
       const role = sessionStorage.getItem('admin_role') as any;
       if (auth === 'true' && role) {
          setIsAuthenticated(true);
          setUserRole(role);
          if (role.startsWith('skorcum')) setShowOnlyToday(true);
       }

       const localRaw = localStorage.getItem('ekmel_lig_havuzu');
       const localParsed: Record<string, string[]> = localRaw ? JSON.parse(localRaw) : {};
       setDynamicLigHavuzu(localParsed);

       const savedCustomFilters = localStorage.getItem('etml_custom_league_filters');
       if (savedCustomFilters) {
           setCustomLeagueFilters(JSON.parse(savedCustomFilters));
       }

       (async () => {
         try {
           const deletedLeagues = new Set<string>(
             JSON.parse(localStorage.getItem('etml_deleted_leagues') || '[]')
           );
           const deletedTeams = new Set<string>(
             JSON.parse(localStorage.getItem('etml_deleted_teams') || '[]')
           );

           const isTrFirstLeagueCat = (c: string) => {
             const u = String(c || '').trim().toLocaleUpperCase('tr-TR');
             return (
               u === '1. LİG' ||
               u === '1. LIG' ||
               u === 'TÜRKİYE 1. LİG' ||
               u === 'TÜRKİYE 1.LİG' ||
               u === 'TFF 1. LİG' ||
               u === 'TÜRKİYE TFF 1. LİG' ||
               u === 'TRENDYOL 1. LİG'
             );
           };

           const isPureTff1Club = (teamName: string) => {
             const u = String(teamName || '').trim().toLocaleUpperCase('tr-TR');
             return /(ANTALYASPOR|BANDIRMASPOR|BATMAN PETROL|BODRUM|BOLUSPOR|BURSASPOR|EROKSPOR|KARAGÜMRÜK|KARAGUMRUK|IĞDIR|IGDIR|İSTANBULSPOR|ISTANBULSPOR|KAYSERİSPOR|KAYSERISPOR|KEÇİÖRENGÜCÜ|KECIORENGUCU|MANİSA|MANISA|MARDİN|MARDIN|MUĞLASPOR|MUGLASPOR|PENDİKSPOR|PENDIKSPOR|SARIYER|SİVASSPOR|SIVASSPOR|ÜMRANİYE|UMRANIYE|VANSPOR)/.test(
               u
             );
           };

           // Sayfa açılışında kara listedeki takımları temizle ve 1. Lig içine karışan kupa takımlarını Türkiye Kupası'na ayır
           const cleanedLocal: Record<string, string[]> = {};
           const movedCupTeams = new Set<string>();

           Object.keys(localParsed).forEach((cat) => {
             if (!deletedLeagues.has(cat)) {
               const rawTeams = (localParsed[cat] || []).filter(
                 (t) => !deletedTeams.has(`${cat}::${t}`)
               );
               if (isTrFirstLeagueCat(cat)) {
                 const onlyTff1: string[] = [];
                 rawTeams.forEach((t) => {
                   if (isPureTff1Club(t)) onlyTff1.push(t);
                   else movedCupTeams.add(t);
                 });
                 if (onlyTff1.length > 0) cleanedLocal[cat] = onlyTff1;
               } else if (rawTeams.length > 0) {
                 cleanedLocal[cat] = rawTeams;
               }
             }
           });

           if (movedCupTeams.size > 0 && !deletedLeagues.has('TÜRKİYE KUPASI')) {
             const cupSet = new Set<string>(cleanedLocal['TÜRKİYE KUPASI'] || []);
             movedCupTeams.forEach((t) => {
               if (!deletedTeams.has(`TÜRKİYE KUPASI::${t}`)) cupSet.add(t);
             });
             cleanedLocal['TÜRKİYE KUPASI'] = Array.from(cupSet).sort((x, y) =>
               x.localeCompare(y, 'tr')
             );
           }

           setDynamicLigHavuzu(cleanedLocal);
           localStorage.setItem('ekmel_lig_havuzu', JSON.stringify(cleanedLocal));

           const lastSync = Number(localStorage.getItem('ekmel_lig_havuzu_sync_ts_v2') || '0');
           if (Object.keys(cleanedLocal).length > 0 && Date.now() - lastSync < 24 * 60 * 60 * 1000) {
             return;
           }

           const merged: Record<string, Set<string>> = {};
           Object.keys(cleanedLocal).forEach((cat) => {
             merged[cat] = new Set(cleanedLocal[cat] || []);
           });

           const { data: pastRows } = await supabase
             .from('matches_bulletin')
             .select('category, home_team, away_team')
             .gte('week_num', 35)
             .limit(500);

           (pastRows || []).forEach((r: any) => {
             const cat = String(r.category || '').trim().toLocaleUpperCase('tr-TR');
             const h = String(r.home_team || '').trim().toLocaleUpperCase('tr-TR');
             const a = String(r.away_team || '').trim().toLocaleUpperCase('tr-TR');
             if (!cat || deletedLeagues.has(cat)) return;

             const targetCatH = isTrFirstLeagueCat(cat) && h && !isPureTff1Club(h) ? 'TÜRKİYE KUPASI' : cat;
             const targetCatA = isTrFirstLeagueCat(cat) && a && !isPureTff1Club(a) ? 'TÜRKİYE KUPASI' : cat;

             if (h && !deletedLeagues.has(targetCatH) && !deletedTeams.has(`${targetCatH}::${h}`)) {
               if (!merged[targetCatH]) merged[targetCatH] = new Set();
               merged[targetCatH].add(h);
             }
             if (a && !deletedLeagues.has(targetCatA) && !deletedTeams.has(`${targetCatA}::${a}`)) {
               if (!merged[targetCatA]) merged[targetCatA] = new Set();
               merged[targetCatA].add(a);
             }
           });

           const finalPool: Record<string, string[]> = {};
           Object.keys(merged).forEach((cat) => {
             if (merged[cat].size > 0) {
               finalPool[cat] = Array.from(merged[cat]).sort((x, y) => x.localeCompare(y, 'tr'));
             }
           });

           setDynamicLigHavuzu(finalPool);
           localStorage.setItem('ekmel_lig_havuzu', JSON.stringify(finalPool));
           localStorage.setItem('ekmel_lig_havuzu_sync_ts_v2', String(Date.now()));
         } catch (err) {
           console.log('Mobil havuz senkronu:', err);
         }
       })();
    }
  }, []);

  const updateLigHavuzu = (newHavuz: Record<string, string[]>) => {
    setDynamicLigHavuzu(newHavuz);
    localStorage.setItem('ekmel_lig_havuzu', JSON.stringify(newHavuz));
  };

  const fetchSkorcuStatus = async () => {
     try {
       const { data } = await supabase.from('skorcu_auth').select('username, is_active');
       if (data) {
          const newMap: Record<string, boolean> = {};
          data.forEach((row: any) => { newMap[row.username] = row.is_active; });
          setSkorcuStatusMap((prev: any) => ({...prev, ...newMap}));
       }
     } catch (e) {}
  };

  useEffect(() => {
    if (isAuthenticated && userRole === 'master') {
       fetchSkorcuStatus();
    }
  }, [isAuthenticated, userRole]);

  const fetchAllSystemPlayers = async () => {
    const { data } = await supabase.from('players').select('id, username, name, password').order('name');
    if (data) {
       setDbPlayersList(data);
       const newMergedMap = { ...staticPlayersList };
       data.forEach((p: any) => {
          newMergedMap[String(p.username)] = p.name; 
       });
       setMergedPlayers(newMergedMap); 
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
        fetchAllSystemPlayers();
        const fetchAvailableWeeks = async () => {
            const { data } = await supabase.from('matches_bulletin').select('week_num, match_date').gte('week_num', 40);
            if (data) {
                const todayDate = new Date();
                todayDate.setHours(0,0,0,0);

                const weeksSet = new Set<number>(data.map((d: any) => d.week_num));
                const weeks = Array.from(weeksSet).filter((w: any) => w >= 1).sort((a: any, b: any) => a-b);
                
                let targetWeek = 1;
                const upcomingMatches = data.filter((d: any) => parseDateLocal(d.match_date) >= todayDate).sort((a: any, b: any) => parseDateLocal(a.match_date).getTime() - parseDateLocal(b.match_date).getTime());
                
                if (upcomingMatches.length > 0) {
                    targetWeek = upcomingMatches[0].week_num;
                } else if (weeks.length > 0) {
                    targetWeek = Math.max(...weeks);
                }

                setSystemActiveWeek(targetWeek);

                if (weeks.length > 0) setLiveWeekOptions(weeks);
                
                if (selectedLiveWeek === 0) setSelectedLiveWeek(targetWeek);
                if (bulletinWeek === 0) setBulletinWeek(targetWeek);
            }
        };
        fetchAvailableWeeks();
    }
  }, [isAuthenticated]);

  const fetchBonusHistory = async () => {
     try {
         const { data } = await supabase
             .from('etml_official_weeks')
             .select('week_num, puan_lideri_ids, skor_krali_ids')
             .eq('is_completed', true)
             .order('week_num', { ascending: false });
         
         if (data) {
             const grouped: Record<number, { puanLiderleri: string[], skorKrallari: string[] }> = {};
             data.forEach((row: any) => {
                 grouped[row.week_num] = {
                     puanLiderleri: (row.puan_lideri_ids || []).map((uid: string) => mergedPlayers[uid] || uid),
                     skorKrallari: (row.skor_krali_ids || []).map((uid: string) => mergedPlayers[uid] || uid)
                 };
             });
             setHistoricalBonuses(grouped);
         }
     } catch (e) {
         console.log("Geçmiş bonuslar çekilemedi", e);
     }
  };

  useEffect(() => {
    if (!isAuthenticated || selectedLiveWeek === 0) return;

    const fetchLiveAdminData = async () => {
      if (userRole && userRole.startsWith('skorcum')) {
         try {
           const { data } = await supabase.from('skorcu_auth').select('is_active').eq('username', userRole).single();
           if (data && data.is_active === false) {
              handleLogout();
              return;
           }
         } catch(e) {}
      }

      fetchBonusHistory();

      const { data: bultenData } = await supabase
        .from('matches_bulletin')
        .select('week_num, match_index, category, match_date, match_time, home_team, away_team, api_match_id')
        .eq('week_num', selectedLiveWeek)
        .order('match_index', { ascending: true });

      let currentBulten = bultenData || [];
      setLiveMatchesDB(currentBulten);

      const idsToFetch = currentBulten.map((m: any) => getUniqueMatchId(selectedLiveWeek, m.match_index));
      let liveData: any[] = [];
      if (idsToFetch.length > 0) {
         const { data } = await supabase
           .from('live_matches')
           .select('id, api_match_id, home_score, away_score, status, updated_by, updated_at, elapsed')
           .in('id', idsToFetch);
         if (data) liveData = data;
      }
      
      const { data: dbPointsData } = await supabase.from('etml_official_matches').select('match_index, winner_ids, points_awarded').eq('week_num', selectedLiveWeek).eq('status', 'FINISHED');
      setWeeklyDbPoints(dbPointsData || []);

      let allPredictions: any[] = [];
      let fetchMore = true;
      let from = 0;
      const step = 1000;

      while (fetchMore) {
        const { data: pDataChunk, error } = await supabase
          .from('player_predictions')
          .select('user_id, match_index, predicted_score')
          .eq('week_num', selectedLiveWeek)
          .order('user_id', { ascending: true })
          .order('match_index', { ascending: true })
          .range(from, from + step - 1);

        if (error) break;

        if (pDataChunk && pDataChunk.length > 0) {
           allPredictions = [...allPredictions, ...pDataChunk];
           if (pDataChunk.length < step) fetchMore = false; 
           else from += step; 
        } else {
           fetchMore = false; 
        }
      }

      const initialScores: Record<number, { home: string, away: string }> = {};
      const lockedMatches: Record<number, boolean> = {};
      const infoMap: Record<number, any> = {}; 
      let goalHappened = false;

      currentBulten.forEach((m: any) => {
         const uniqueId = getUniqueMatchId(selectedLiveWeek, m.match_index);
         const liveInfo = liveData.find((l: any) => l.id === uniqueId);

         if (liveInfo) {
           initialScores[m.match_index] = { home: liveInfo.home_score, away: liveInfo.away_score };
           infoMap[m.match_index] = liveInfo; 

           if (liveInfo.status === 'FINISHED') {
              lockedMatches[m.match_index] = true;
           }

           if (liveInfo.home_score !== '-' && liveInfo.away_score !== '-') {
             const newTotal = parseInt(liveInfo.home_score) + parseInt(liveInfo.away_score);
             const prevTotal = previousScoresRef.current[uniqueId];
             if (prevTotal !== undefined && newTotal > prevTotal) goalHappened = true;
             previousScoresRef.current[uniqueId] = newTotal;
           }
         } else {
           initialScores[m.match_index] = { home: "-", away: "-" };
         }
      });

      setAdminScores(initialScores);
      setDistributedMatches(lockedMatches);
      setLiveInfoStateMap(infoMap);

      if (goalHappened && isSoundEnabled && audioRef.current) {
         audioRef.current.currentTime = 0; 
         audioRef.current.play().catch((e: any) => console.log("Ses çalınamadı:", e));
      }

      if (allPredictions.length > 0) {
         const pMap: Record<string, string[]> = {};
         allPredictions.forEach((row: any) => {
            const rowUserId = String(row.user_id);
            if(!pMap[rowUserId]) pMap[rowUserId] = Array(24).fill('-');
            pMap[rowUserId][row.match_index - 1] = row.predicted_score;
         });
         setPredictionsDB(pMap);
      }
    };

    if (activeTab === 'live') {
        fetchLiveAdminData();
        const channel = supabase.channel('public:live_matches')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'live_matches' }, (payload: any) => {
                const row = payload.new;
                if (!row || row.id === undefined) return;
                const weekPrefix = selectedLiveWeek * 100;
                const numId = Number(row.id);
                const mIdx = numId - weekPrefix;
                if (mIdx >= 1 && mIdx <= 24) {
                    setLiveInfoStateMap((prev) => ({ ...prev, [mIdx]: row }));
                    setAdminScores((prev) => ({
                        ...prev,
                        [mIdx]: { home: row.home_score ?? '-', away: row.away_score ?? '-' }
                    }));
                    setDistributedMatches((prev) => ({
                        ...prev,
                        [mIdx]: row.status === 'FINISHED'
                    }));
                }
            })
            .subscribe();

        return () => { supabase.removeChannel(channel); };
    }
  }, [activeTab, selectedLiveWeek, isAuthenticated, userRole]);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    
    const cleanUsername = usernameInput.toLowerCase().trim();
    const cleanPassword = passwordInput.trim();

    if (cleanUsername === 'mankoman' && cleanPassword === '24351324Yurt.') {
       setIsAuthenticated(true);
       setUserRole('master');
       sessionStorage.setItem('admin_auth', 'true');
       sessionStorage.setItem('admin_role', 'master');
       localStorage.setItem('etml_master_commander', 'mankoman');
       window.dispatchEvent(new CustomEvent('etml-identity-updated'));
       setShowOnlyToday(false);
       return;
    } 

    const validSkorcular: Record<string, string> = {
       'skorcum01': '150101',
       'skorcum06': '191006',
       'skorcum34': '343434',
       'skorcumlevent': '190706'
    };

    if (validSkorcular[cleanUsername]) {
       if (cleanPassword === validSkorcular[cleanUsername]) {
          try {
             const { data } = await supabase.from('skorcu_auth').select('is_active').eq('username', cleanUsername).single();
             if (data && data.is_active === false) {
                 alert("❌ YETKİLERİNİZ DONDURULDU!\nSistemden uzaklaştırıldınız. Lütfen Genelkurmay ile iletişime geçin.");
                 return;
             }
          } catch(err) {}

          setIsAuthenticated(true);
          setUserRole(cleanUsername as any);
          sessionStorage.setItem('admin_auth', 'true');
          sessionStorage.setItem('admin_role', cleanUsername);
          setActiveTab('live');
          setShowOnlyToday(true);
          return;
       }
    }

    alert("❌ Erişim Reddedildi! Hatalı Kullanıcı Adı veya Şifre.");
    setPasswordInput('');
  };

  const handleLogout = () => {
    sessionStorage.removeItem('admin_auth');
    sessionStorage.removeItem('admin_role');
    localStorage.removeItem('etml_master_commander');
    window.dispatchEvent(new CustomEvent('etml-identity-updated'));
    setIsAuthenticated(false);
    setUserRole(null);
    setUsernameInput('');
    setPasswordInput('');
  };

  const toggleSkorcuAccess = async (skorcuName: string, currentStatus: boolean) => {
     const newStatus = !currentStatus;
     setSkorcuStatusMap((prev: any) => ({...prev, [skorcuName]: newStatus}));
     try {
        await supabase.from('skorcu_auth').upsert({ username: skorcuName, is_active: newStatus }, { onConflict: 'username' });
     } catch (e) {}
  };

  const weeklyStats = useMemo(() => {
     const stats: Record<string, { points: number, exactScores: number }> = {};
     Object.keys(mergedPlayers).forEach((uid: string) => {
         stats[uid] = { points: 0, exactScores: 0 };
     });

     weeklyDbPoints.forEach((row: any) => {
         (row.winner_ids || []).forEach((uid: string) => {
             if (stats[uid]) {
                 stats[uid].points += Number(row.points_awarded || 0);
                 stats[uid].exactScores += 1;
             }
         });
     });

     liveMatchesDB.forEach((match: any) => {
         const isLocked = distributedMatches[match.match_index];
         if (isLocked) return; 

         const hScore = adminScores[match.match_index]?.home || "-";
         const aScore = adminScores[match.match_index]?.away || "-";

         if (hScore !== "-" && aScore !== "-") {
             const targetScore = `${hScore}-${aScore}`;
             const predsSource: any = predictionsDB;

             const winners = Object.keys(predsSource).filter((uid: string) => {
                 const targetIndex = match.match_index - 1;
                 return predsSource[uid] && predsSource[uid][targetIndex] === targetScore;
             });

             const wCount = winners.length;
             let pts = 0;
             if (wCount === 1) pts = 12;
             else if (wCount === 2) pts = 6;
             else if (wCount === 3) pts = 5;
             else if (wCount === 4) pts = 4;
             else if (wCount === 5) pts = 3;
             else if (wCount === 6) pts = 2;
             else if (wCount >= 7) pts = 1;

             winners.forEach((uid: string) => {
                 if (stats[uid]) {
                     stats[uid].points += pts;
                     stats[uid].exactScores += 1;
                 }
             });
         }
     });

     let maxPts = 0;
     let maxScores = 0;
     Object.values(stats).forEach((s: any) => {
         if (s.points > maxPts) maxPts = s.points;
         if (s.exactScores > maxScores) maxScores = s.exactScores;
     });

     let pLeadersArray: string[] = [];
     let sLeadersArray: string[] = [];

     if (maxPts > 0) {
         pLeadersArray = Object.keys(stats).filter((uid: string) => stats[uid].points === maxPts);
     }
     if (maxScores > 0) {
         sLeadersArray = Object.keys(stats).filter((uid: string) => stats[uid].exactScores === maxScores);
     }

     return { stats, maxPts, maxScores, pLeadersArray, sLeadersArray };
  }, [adminScores, predictionsDB, liveMatchesDB, mergedPlayers, selectedLiveWeek, weeklyDbPoints, distributedMatches]);

  const handleDistributeBonuses = async () => {
     if (selectedLiveWeek <= 40) {
         alert(`🔒 1-40. Haftalar Resmi Kasada mühürlüdür, değiştirilemez!`);
         return;
     }
     try {
         const { error } = await supabase.rpc('sync_etml_weeks', {
             p_from_week: selectedLiveWeek,
             p_to_week: selectedLiveWeek,
             p_force: true
         });
         if (error) throw error;
         await fetchBonusHistory();
         alert(`✅ ${selectedLiveWeek}. Hafta liderleri ve +3 Bonus puanları Resmi Kasaya işlendi!`);
     } catch (e: any) {
         alert("❌ HATA: " + e.message);
     }
  };

  const handleAction = async (action: string, matchId: number, matchData: any, currentWinners: string[], displayPoints: number) => {
    const homeScore = adminScores[matchId]?.home || "-";
    const awayScore = adminScores[matchId]?.away || "-";
    const uniqueId = getUniqueMatchId(selectedLiveWeek, matchId);

    const nowTime = new Date();
    const timeString = `${String(nowTime.getHours()).padStart(2, '0')}:${String(nowTime.getMinutes()).padStart(2, '0')}:${String(nowTime.getSeconds()).padStart(2, '0')}`;

    if (selectedLiveWeek <= 40) {
      alert("🔒 1-40. Haftalar Resmi Kasada kilitlidir; geçmiş haftalarda değişiklik yapılamaz!");
      return;
    }

    if (action === 'Skoru Güncelle') {
      if (isSoundEnabled && audioRef.current) {
         audioRef.current.currentTime = 0;
         audioRef.current.play().catch((e: any) => console.log("Ses çalınamadı:", e));
      }

      const { error: liveError } = await supabase.from('live_matches').upsert({ 
         id: uniqueId, home_score: homeScore, away_score: awayScore, status: 'LIVE',
         updated_by: userRole, updated_at: timeString 
      }, { onConflict: 'id' });
      
      if (liveError) alert("Canlı skor tablosu güncellenirken hata: " + liveError.message);
      else alert(`✅ ${matchId}. Maçın skoru canlı ekrana yansıtıldı!`);
      return;
    }

    if (action === 'Maçı Onayla (Puan Dağıt)') {
      if (homeScore === "-" || awayScore === "-") {
        alert("Lütfen önce takımların skorunu girin!");
        return;
      }

      if (!window.confirm(`${matchId}. Maç (${matchData.home_team} ${homeScore}-${awayScore} ${matchData.away_team}) bitirilip Resmi Kasaya işlenecek. Onaylıyor musunuz?`)) return;

      try {
        const { error: liveErr } = await supabase.from('live_matches').upsert({ 
           id: uniqueId, home_score: homeScore, away_score: awayScore, status: 'FINISHED',
           updated_by: userRole, updated_at: timeString 
        }, { onConflict: 'id' });
        if (liveErr) throw liveErr;

        await supabase.rpc('sync_etml_weeks', {
           p_from_week: selectedLiveWeek,
           p_to_week: selectedLiveWeek,
           p_force: false
        });

        setDistributedMatches((prev: any) => ({ ...prev, [matchId]: true }));
        alert(`✅ ${matchId}. MAÇ ONAYLANDI! Puanlar (${currentWinners.length} bilen, kişi başı ${displayPoints} P) otonom kasaya anında işlendi.`);
      } catch (error: any) {
        alert("❌ BEKLENMEYEN HATA: " + error.message);
      }
      return;
    }

    if (action === 'Geri Al' || action === 'Resetle') {
      const isLocked = distributedMatches[matchId];
      if (isLocked) {
        if (!window.confirm(`DİKKAT: Bu maçın onayı kaldırılacak ve Resmi Kasadaki puanları otomatik geri çekilecek. Emin misin?`)) return;
      }

      try {
        const { error: resetErr } = await supabase.from('live_matches').upsert({ 
           id: uniqueId, home_score: '-', away_score: '-', status: 'NOT_STARTED',
           updated_by: userRole, updated_at: timeString 
        }, { onConflict: 'id' });
        if (resetErr) throw resetErr;

        await supabase.rpc('sync_etml_weeks', {
           p_from_week: selectedLiveWeek,
           p_to_week: selectedLiveWeek,
           p_force: false
        });

        setAdminScores((prev: any) => ({ ...prev, [matchId]: { home: "-", away: "-" } }));
        setOpenWinnersMap((prev: any) => ({ ...prev, [matchId]: false }));
        setDistributedMatches((prev: any) => ({ ...prev, [matchId]: false }));
        alert(isLocked ? "✅ Maç geri alındı ve puanlar Resmi Kasadan otomatik düşüldü." : "✅ Skor sıfırlandı.");
      } catch (error: any) {
        alert("❌ HATA: " + error.message);
      }
    }
  };

  const fetchHaftalikHavuz = async () => {
    setIsHavuzLoading(true);
    let havuzTemp: any[] = [];
    try {
        const startIndex = currentWeekDates.indexOf(havuzBaslangicTarihi);
        const endIndex = currentWeekDates.indexOf(havuzBitisTarihi);
        
        let datesToFetch = currentWeekDates.slice(0, 1);
        if (startIndex !== -1 && endIndex !== -1 && startIndex <= endIndex) {
            datesToFetch = currentWeekDates.slice(startIndex, endIndex + 1);
        } else if (startIndex !== -1 && endIndex !== -1 && startIndex > endIndex) {
            alert("❌ HATA: Bitiş tarihi, başlangıç tarihinden önce olamaz komutanım!");
            setIsHavuzLoading(false);
            return;
        }
        if (datesToFetch.length > 3) {
            const ok = window.confirm(`⚠️ Seçtiğiniz tarih aralığı ${datesToFetch.length} gün (${datesToFetch.length} API kontörü harcar). Devam edilsin mi?`);
            if (!ok) {
                setIsHavuzLoading(false);
                return;
            }
        }

        for (const dateStr of datesToFetch) {
            let formattedDate = dateStr;
            if (formattedDate.includes('.')) {
                const parts = formattedDate.split('.');
                formattedDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
            }
            const res = await fetch(`https://v3.football.api-sports.io/fixtures?date=${formattedDate}`, {
                headers: {
                    'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
                    'x-rapidapi-host': 'v3.football.api-sports.io'
                }
            });
            const data = await res.json();
            
            if (data.errors && Object.keys(data.errors).length > 0) {
                alert("❌ API UYARISI: " + JSON.stringify(data.errors) + "\n\n(Günlük 100 limitiniz bitmiş olabilir!)");
                setIsHavuzLoading(false);
                return;
            }

            if (data.response && data.response.length > 0) {
                const mapped = data.response.map((fix: any) => {
                    const d = new Date(fix.fixture.date);
                    return {
                        fixture_id: fix.fixture.id,
                        home_team: fix.teams.home.name,
                        away_team: fix.teams.away.name,
                        date: dateStr,
                        time: d.toLocaleTimeString('tr-TR', {hour: '2-digit', minute:'2-digit'}),
                        league_name: fix.league.name,
                        country: fix.league.country,
                        category: fix.league.name
                    };
                });
                havuzTemp = [...havuzTemp, ...mapped];
            }
        }
        
        havuzTemp = havuzTemp.filter((mac: any) => {
            return mac.time >= havuzBaslangicSaati && mac.time <= havuzBitisSaati;
        });

        if (seciliLigFiltreleri.length > 0 || ozelLigFiltresi.trim() !== '') {
            havuzTemp = havuzTemp.filter((mac: any) => {
                const matchLeague = (mac.league_name || '').toLowerCase();
                const matchCountry = (mac.country || '').toLowerCase();
                
                let matchesPopuler = false;
                
                if (seciliLigFiltreleri.length > 0) {
                    matchesPopuler = seciliLigFiltreleri.some((filterId: string) => {
                        const popObj = POPULER_LIG_SECENEKLERI.find((f: any) => f.id === filterId);
                        if (popObj) {
                            const isLeagueMatch = matchLeague === popObj.apiAd.toLowerCase();
                            const isCountryMatch = popObj.country === 'World' ? true : matchCountry === popObj.country.toLowerCase();
                            return isLeagueMatch && isCountryMatch;
                        }
                        
                        const customObj = customLeagueFilters.find((f: any) => f.id === filterId);
                        if (customObj) {
                            const searchTerm = customObj.apiAd.toLowerCase();
                            return matchLeague.includes(searchTerm) || matchCountry.includes(searchTerm);
                        }
                        
                        return false;
                    });
                }
                
                let matchesOzel = false;
                if (ozelLigFiltresi.trim() !== '') {
                    const searchOzel = ozelLigFiltresi.toLowerCase().trim();
                    matchesOzel = matchLeague.includes(searchOzel) || matchCountry.includes(searchOzel);
                }
                
                return matchesPopuler || matchesOzel;
            });
        }

        havuzTemp.sort((a: any, b: any) => {
            if (a.date !== b.date) {
                const dA = parseDateLocal(a.date).getTime();
                const dB = parseDateLocal(b.date).getTime();
                return dA - dB;
            }
            return a.time.localeCompare(b.time);
        });

        setApiHavuz(havuzTemp);
        
        if(havuzTemp.length > 0) {
           alert(`✅ Mükemmel Daraltma! Okyanustan tam isabet ${havuzTemp.length} adet maç çekildi.`);
           setIsApiFilterOpen(false); 
        }
        else alert("⚠️ Belirttiğin tarih, saat ve lig kalkanından hiçbir maç geçemedi. Başka ligler seçebilirsin.");
    } catch (error: any) {
        console.error(error);
        alert("API Hatası: " + error.message);
    } finally {
        setIsHavuzLoading(false);
    }
  };

  const toggleHavuzMac = (mac: any) => {
    const newSecilen = [...secilenMaclar];
    const existingIndex = newSecilen.findIndex((m: any) => m && m.fixture_id === mac.fixture_id);
    
    if (existingIndex !== -1) {
        newSecilen[existingIndex] = null;
        setSecilenMaclar(newSecilen);
    } else {
        const emptyIndex = newSecilen.findIndex((m: any) => m === null);
        if (emptyIndex !== -1) {
            newSecilen[emptyIndex] = { ...mac };
            setSecilenMaclar(newSecilen);
        } else {
            alert("⚠️ Başkomutanım, 24 maçlık kapasite doldu! Önce listeden bir maçı çıkararak yer açın.");
        }
    }
  };

  const bulteniPatlat = async () => {
    const selectedCount = secilenMaclar.filter((m: any) => m !== null).length;

    if (selectedCount !== 24) {
      if(!window.confirm(`Bülten henüz 24 maça ulaşmadı! Şu an sadece ${selectedCount} maç var. Boş slotlar silinerek MÜHÜRLEMEK istiyor musun?`)) return;
    }

    setIsPublishing(true);
    try {
      const payload: BulletinPayload[] = secilenMaclar.filter((m: any) => m !== null).map((m: any, idx: number) => {
         let rawCat = m.category || m.league_name || '';
         let catLower = rawCat.toLocaleLowerCase('tr-TR');
         let finalCat = rawCat;

         // Artık Türkiye Kupası, 2. Lig ve 3. Lig kendi gerçek adıyla kaydedilir (TFF motoru hepsini tanır)
         if (!finalCat.trim()) {
             finalCat = 'TÜRKİYE SÜPER LİG';
         }

         // Uydu veya API Havuzundan gelen orijinal API ismine KESİNLİKLE dokunma!
         return {
             week_num: bulletinWeek, 
             match_index: idx + 1, 
             category: finalCat, 
             match_date: m.date, 
             match_time: m.time,
             home_team: String(m.home_team).trim(), 
             away_team: String(m.away_team).trim(),
             api_match_id: m.fixture_id && !String(m.fixture_id).startsWith('temp-') && !String(m.fixture_id).startsWith('manuel-') ? parseInt(String(m.fixture_id)) : null 
         };
      });

      const { error } = await supabase.from('matches_bulletin').upsert(payload, { onConflict: 'week_num,match_index' });
      if (error) throw error;
      
      const liveMatchesPayload = secilenMaclar
         .filter((m: any) => m !== null && m.fixture_id && !String(m.fixture_id).startsWith('temp-') && !String(m.fixture_id).startsWith('manuel-'))
         .map((m: any, idx: number) => ({
             id: getUniqueMatchId(bulletinWeek, idx + 1), 
             api_match_id: parseInt(String(m.fixture_id)) 
         }));

      if (liveMatchesPayload.length > 0) {
          await supabase.from('live_matches').upsert(liveMatchesPayload, { onConflict: 'id' });
      }
      await supabase.rpc('sync_etml_weeks', { p_from_week: bulletinWeek, p_to_week: bulletinWeek, p_force: false });

      alert(`✅ MÜKEMMEL! ${bulletinWeek}. Hafta Bülteni mühürlendi!\n\nSeçilen maçlar otomatik olarak Canlı Sisteme kilitlendi!`);
    } catch (e: any) { alert("❌ HATA: Bülten kaydedilemedi! Detay: " + e.message); }
    setIsPublishing(false);
  };

  const handleAddLocalTeam = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    
    const targetLeague = selectedManageLeague === 'YENI_LIG' ? newLeagueNameInput.trim().toUpperCase() : selectedManageLeague.trim().toUpperCase();
    
    if(!newTeamName.trim() || !targetLeague) {
      alert("Lütfen takım adını ve ligini boş bırakmayın Komutanım!");
      return;
    }
    
    const tName = newTeamName.trim().toUpperCase();

    const delLeagues: string[] = JSON.parse(localStorage.getItem('etml_deleted_leagues') || '[]');
    if (delLeagues.includes(targetLeague)) {
      localStorage.setItem(
        'etml_deleted_leagues',
        JSON.stringify(delLeagues.filter((l) => l !== targetLeague))
      );
    }
    const delTeams: string[] = JSON.parse(localStorage.getItem('etml_deleted_teams') || '[]');
    const teamKey = `${targetLeague}::${tName}`;
    if (delTeams.includes(teamKey)) {
      localStorage.setItem(
        'etml_deleted_teams',
        JSON.stringify(delTeams.filter((tk) => tk !== teamKey))
      );
    }

    const updatedHavuz = { ...dynamicLigHavuzu };
    if (!updatedHavuz[targetLeague]) updatedHavuz[targetLeague] = [];

    if (updatedHavuz[targetLeague].includes(tName)) {
        alert(`Bu takım zaten havuzda var!`);
        return;
    }

    updatedHavuz[targetLeague].push(tName);
    updatedHavuz[targetLeague].sort((a: string, b: string) => a.localeCompare(b, 'tr'));

    updateLigHavuzu(updatedHavuz);
    setNewTeamName(''); 
    setNewLeagueNameInput(''); 
    
    if (selectedManageLeague === 'YENI_LIG') {
        setSelectedManageLeague(targetLeague); 
    }
    
    alert(`✅ EKLENDİ!\n${tName}, ${targetLeague} havuzuna kaydedildi.`);
  };

  const handleDeleteLocalTeam = (leagueName: string, teamName: string) => {
      if (window.confirm(`DİKKAT: ${teamName} takımını ${leagueName} havuzundan kalıcı olarak silmek istediğinize emin misiniz?`)) {
          const delTeams: string[] = JSON.parse(localStorage.getItem('etml_deleted_teams') || '[]');
          const teamKey = `${leagueName}::${teamName}`;
          if (!delTeams.includes(teamKey)) {
              delTeams.push(teamKey);
              localStorage.setItem('etml_deleted_teams', JSON.stringify(delTeams));
          }

          const updatedHavuz = { ...dynamicLigHavuzu };
          if (updatedHavuz[leagueName]) {
              updatedHavuz[leagueName] = updatedHavuz[leagueName].filter((t: string) => t !== teamName);
              if (updatedHavuz[leagueName].length === 0) {
                  delete updatedHavuz[leagueName]; 
                  const delLeagues: string[] = JSON.parse(localStorage.getItem('etml_deleted_leagues') || '[]');
                  if (!delLeagues.includes(leagueName)) {
                      delLeagues.push(leagueName);
                      localStorage.setItem('etml_deleted_leagues', JSON.stringify(delLeagues));
                  }
                  setSelectedManageLeague(''); 
              }
              updateLigHavuzu(updatedHavuz);
          }
      }
  };

  const handleDeleteLeague = (leagueName: string) => {
      if (window.confirm(`DİKKAT: "${leagueName}" kategorisini ve içindeki TÜM TAKIMLARI tamamen silmek istediğinize emin misiniz?`)) {
          const delLeagues: string[] = JSON.parse(localStorage.getItem('etml_deleted_leagues') || '[]');
          if (!delLeagues.includes(leagueName)) {
              delLeagues.push(leagueName);
              localStorage.setItem('etml_deleted_leagues', JSON.stringify(delLeagues));
          }

          const updatedHavuz = { ...dynamicLigHavuzu };
          delete updatedHavuz[leagueName];
          updateLigHavuzu(updatedHavuz);
          setSelectedManageLeague(''); 
          alert(`✅ KALICI OLARAK SİLİNDİ! "${leagueName}" kara listeye alındı, bir daha asla geri gelmeyecek.`);
      }
  };

  const handleRenameOrTransferLeague = (oldLeagueName: string) => {
      const targetRaw = window.prompt(
          `"${oldLeagueName}" kategorisindeki ${dynamicLigHavuzu[oldLeagueName]?.length || 0} takımı hangi kategori adına taşımak / değiştirmek istiyorsunuz?\n\n(Not: Yazdığınız isimde bir lig zaten varsa takımlar orayla birleştirilir!)`,
          oldLeagueName === '1. LİG' || oldLeagueName === '1. LIG' ? 'TÜRKİYE KUPASI' : oldLeagueName
      );
      if (!targetRaw) return;
      const newLeagueName = targetRaw.trim().toUpperCase();
      if (!newLeagueName || newLeagueName === oldLeagueName) return;

      const updatedHavuz = { ...dynamicLigHavuzu };
      const existingTargetTeams = updatedHavuz[newLeagueName] || [];
      const sourceTeams = updatedHavuz[oldLeagueName] || [];

      // Takımları yeni kategoriye aktar (tekrarları önle ve alfabetik sırala)
      const mergedSet = new Set<string>([...existingTargetTeams, ...sourceTeams]);
      updatedHavuz[newLeagueName] = Array.from(mergedSet).sort((a, b) => a.localeCompare(b, 'tr'));

      // Eski kategoriyi sil ve geri hortlamaması için kara listeye al
      delete updatedHavuz[oldLeagueName];
      const delLeagues: string[] = JSON.parse(localStorage.getItem('etml_deleted_leagues') || '[]');
      if (!delLeagues.includes(oldLeagueName)) {
          delLeagues.push(oldLeagueName);
          localStorage.setItem('etml_deleted_leagues', JSON.stringify(delLeagues));
      }
      // Eğer yeni isim eskiden kara listedeyse oradan çıkar
      const filteredDel = delLeagues.filter((l) => l !== newLeagueName);
      localStorage.setItem('etml_deleted_leagues', JSON.stringify(filteredDel));

      updateLigHavuzu(updatedHavuz);
      setSelectedManageLeague(newLeagueName);
      alert(`✅ TRANSFER TAMAMLANDI!\n\n"${oldLeagueName}" içindeki tüm takımlar "${newLeagueName}" kategorisine taşındı!`);
  };

  const handleManuelMacEkle = (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if(!manuelEv || !manuelDep || !manuelLig || !manuelTarih) {
          alert("Lütfen Ev Sahibi, Deplasman ve Kategori alanlarını boş bırakmayın!"); return;
      }
      const emptyIndex = secilenMaclar.findIndex((m: any) => m === null);
      if (emptyIndex === -1) {
          alert("Bülten kapasitesi (24 maç) tamamen dolu! Yer açmak için listeden maç çıkarın."); return;
      }
      
      const evName = manuelEv.trim().toUpperCase();
      const depName = manuelDep.trim().toUpperCase();
      const ligName = manuelLig.trim().toUpperCase();

      const newSecilen = [...secilenMaclar];
      newSecilen[emptyIndex] = {
          fixture_id: `manuel-${Date.now()}`,
          home_team: evName,
          away_team: depName,
          date: manuelTarih,
          time: manuelSaat,
          category: ligName,
          league_name: ligName
      };
      setSecilenMaclar(newSecilen);
      
      setManuelEv(''); setManuelDep('');
      alert(`✅ MAÇ EKLENDİ!\n\n${evName} - ${depName} bültene yerleştirildi.\n"BÜLTENİ PATLAT" butonuna basmayı unutmayın.`);
  };

  const toggleWinners = (matchId: number) => setOpenWinnersMap((prev: any) => ({ ...prev, [matchId]: !prev[matchId] }));

  const handleScoreChange = (matchId: number, team: 'home' | 'away', score: string) => {
    setAdminScores((prev: any) => ({ ...prev, [matchId]: { ...(prev[matchId] || { home: "-", away: "-" }), [team]: score } }));
  };

  const handleBanishPlayer = async (userId: string, userName: string) => {
    const confirmDelete = window.confirm(`DİKKAT: ${userName} (ID: ${userId}) ihraç edilecek.\n\nEmin misiniz?`);
    if (!confirmDelete) return;
    try {
      await supabase.from('players').delete().eq('username', userId);
      await supabase.from('etml_official_players').upsert({ user_id: userId, full_name: userName, is_active: false }, { onConflict: 'user_id' });
      alert(`✅ İhraç başarılı. ${userName} puan tablolarından gizlendi.`);
      fetchAllSystemPlayers();
    } catch (err: any) {
      alert("❌ Hata: " + err.message);
    }
  };

  const handleAddNewPlayer = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newPlayerId || !newPlayerName || !newPlayerPass) return;
    setIsPlayerLoading(true);
    try {
      const cleanId = newPlayerId.trim();
      const cleanName = newPlayerName.trim().toLocaleUpperCase('tr-TR');
      const { error } = await supabase.from('players').insert({ username: cleanId, name: cleanName, password: newPlayerPass.trim() });
      if (error) throw error;
      await supabase.from('etml_official_players').upsert({ user_id: cleanId, full_name: cleanName, is_active: true }, { onConflict: 'user_id' });
      alert(`✅ BAŞARILI! ${cleanName} hem Karargaha hem Resmi Kasaya eklendi!`);
      setNewPlayerId('');
      setNewPlayerName('');
      setNewPlayerPass('');
      fetchAllSystemPlayers();
    } catch (err: any) {
      alert("❌ HATA: " + err.message);
    }
    setIsPlayerLoading(false);
  };

  const scoreOptions = ["-", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"];

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-700 p-8 rounded-3xl shadow-2xl max-w-sm w-full text-center relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-amber-500 via-orange-500 to-red-500"></div>
          <span className="text-5xl mb-4 block drop-shadow-[0_0_15px_rgba(245,158,11,0.5)]">🛡️</span>
          <h1 className="text-2xl font-black text-white mb-2 tracking-widest uppercase drop-shadow-md">Karargah Girişi</h1>

          <form onSubmit={(e: React.FormEvent<HTMLFormElement>) => handleLogin(e)} className="flex flex-col gap-4 mt-6">
            <input 
              type="text" 
              value={usernameInput} 
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUsernameInput(e.target.value)} 
              className="bg-slate-950 border border-slate-700 text-slate-300 px-4 py-3.5 rounded-xl outline-none focus:border-amber-500 text-center tracking-widest font-bold text-sm shadow-inner placeholder:text-slate-600 lowercase" 
              placeholder="KULLANICI ADI" 
            />
            <input 
              type="password" 
              value={passwordInput} 
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPasswordInput(e.target.value)} 
              className="bg-slate-950 border border-slate-700 text-amber-400 px-4 py-3.5 rounded-xl outline-none focus:border-amber-500 text-center tracking-[0.3em] font-black text-lg shadow-inner placeholder:text-slate-600" 
              placeholder="••••••••" 
            />
            <button 
              type="submit" 
              className="bg-amber-600 hover:bg-amber-500 text-white font-black tracking-widest py-3.5 rounded-xl transition-all shadow-[0_0_15px_rgba(245,158,11,0.4)] mt-2"
            >
              KAPIYI AÇ
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-3 sm:p-6 font-sans pb-24 relative">
      <div className="max-w-7xl mx-auto pt-6">

        <div className="flex flex-col lg:flex-row gap-3 mb-8 bg-slate-900/50 p-3 rounded-2xl border border-slate-800 shadow-xl flex-wrap">
           <button 
             type="button"
             onClick={() => setActiveTab('live')}
             className={`flex-1 min-w-[140px] py-3 lg:py-4 rounded-xl font-black text-xs lg:text-sm tracking-widest transition-all ${activeTab === 'live' ? 'bg-amber-500 text-slate-950 shadow-[0_0_15px_rgba(245,158,11,0.5)] scale-[1.02]' : 'bg-slate-800/50 text-slate-400 hover:bg-slate-800'}`}
           >
             🔴 CANLI YÖNETİM
           </button>

           {userRole === 'master' && (
             <>
               <button 
                 type="button"
                 onClick={() => setActiveTab('bulletin')}
                 className={`flex-1 min-w-[140px] py-3 lg:py-4 rounded-xl font-black text-xs lg:text-sm tracking-widest transition-all ${activeTab === 'bulletin' ? 'bg-indigo-600 text-white shadow-[0_0_15px_rgba(79,70,229,0.5)] scale-[1.02]' : 'bg-slate-800/50 text-slate-400 hover:bg-slate-800'}`}
               >
                 🛠️ BÜLTEN FABRİKASI
               </button>
               <button 
                 type="button"
                 onClick={() => setActiveTab('players')}
                 className={`flex-1 min-w-[140px] py-3 lg:py-4 rounded-xl font-black text-xs lg:text-sm tracking-widest transition-all ${activeTab === 'players' ? 'bg-fuchsia-600 text-white shadow-[0_0_15px_rgba(192,38,211,0.5)] scale-[1.02]' : 'bg-slate-800/50 text-slate-400 hover:bg-slate-800'}`}
               >
                 👥 YARIŞMACILAR
               </button>
               <button 
                 type="button"
                 onClick={() => setActiveTab('visitors')}
                 className={`flex-1 min-w-[140px] py-3 lg:py-4 rounded-xl font-black text-xs lg:text-sm tracking-widest transition-all flex items-center justify-center gap-2 ${activeTab === 'visitors' ? 'bg-emerald-600 text-white shadow-[0_0_15px_rgba(16,185,129,0.5)] scale-[1.02]' : 'bg-slate-800/50 text-slate-400 hover:bg-slate-800'}`}
               >
                 <span>🟢 SİTEDEKİLER</span>
                 <button 
                 type="button"
                 onClick={() => setActiveTab('siren')}
                 className={`flex-1 min-w-[140px] py-3 lg:py-4 rounded-xl font-black text-xs lg:text-sm tracking-widest transition-all ${activeTab === 'siren' ? 'bg-rose-600 text-white shadow-[0_0_15px_rgba(225,29,72,0.5)] scale-[1.02]' : 'bg-slate-800/50 text-slate-400 hover:bg-slate-800'}`}
               >
                 🎵 SİREN & MP3
               </button>
                 <OnlineCountPill />
               </button>
               <div className="flex items-center justify-center">
                 <CustomClubFactory />
               </div>
             </>
           )}
        </div>

        {activeTab === 'live' && (
          <div className="animate-fade-in">
            {userRole === 'master' && (
               <div className="mb-6 bg-slate-900 border border-slate-700/80 rounded-2xl p-4 shadow-[0_0_20px_rgba(0,0,0,0.5)]">
                  <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
                     <div className="flex items-center gap-2">
                        <span className="text-2xl drop-shadow-md">⚔️</span>
                        <div>
                           <h2 className="text-white font-black tracking-widest uppercase text-sm">SKORCU DİSİPLİN PANELİ</h2>
                           <p className="text-slate-400 text-[10px]">Aktif Skorcuları anında sistemden atabilir veya yetki verebilirsin.</p>
                        </div>
                     </div>
                     <div className="flex gap-3 flex-wrap justify-center">
                        {['skorcum01', 'skorcum06', 'skorcum34', 'skorcumlevent'].map((sk: string) => {
                           const isActive = skorcuStatusMap[sk] !== false; 
                           return (
                              <button 
                                 key={sk}
                                 onClick={() => toggleSkorcuAccess(sk, isActive)}
                                 className={`flex items-center gap-2 px-4 py-2 rounded-xl border font-bold text-xs transition-all shadow-md ${
                                    isActive ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-400 hover:bg-emerald-900' : 'bg-rose-950/80 border-rose-500/50 text-rose-400 hover:bg-rose-900'
                                 }`}
                              >
                                 <span className="uppercase tracking-widest">{sk}</span>
                                 <div className={`w-2.5 h-2.5 rounded-full ${isActive ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]' : 'bg-rose-500 shadow-[0_0_8px_rgba(225,29,72,0.8)]'}`}></div>
                              </button>
                           )
                        })}
                     </div>
                  </div>
               </div>
            )}

            {userRole === 'master' && (
            <div className="mb-8 p-5 bg-gradient-to-r from-blue-950/80 via-slate-900 to-indigo-950/80 border border-blue-500/30 rounded-2xl shadow-[0_0_30px_rgba(30,58,138,0.3)]">
                <h2 className="text-center font-black text-blue-400 text-sm tracking-widest uppercase mb-4 flex items-center justify-center gap-2">
                    <span className="text-xl">🏆</span> {selectedLiveWeek}. HAFTA CANLI LİDERLİK RADARI
                </h2>
                <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
                    <div className="bg-slate-950/80 border border-emerald-500/50 rounded-xl p-3 w-full max-w-xs shadow-inner flex flex-col items-center">
                        <span className="text-emerald-400 text-[10px] font-bold tracking-widest mb-1">🔥 HAFTANIN PUAN LİDERİ</span>
                        <span className="text-white font-black text-sm uppercase text-center leading-snug">
                            {weeklyStats.pLeadersArray.length > 0 
                                ? weeklyStats.pLeadersArray.map((uid: string) => mergedPlayers[uid]).join(' & ') 
                                : 'MÜSTAKİL LİDER YOK'}
                        </span>
                        <span className="text-emerald-500 font-bold text-xs mt-1 bg-emerald-950/50 px-2 rounded">
                            {weeklyStats.pLeadersArray.length > 0 ? `${weeklyStats.maxPts} PUAN TOPLADI` : '---'}
                        </span>
                    </div>

                    <div className="bg-slate-950/80 border border-amber-500/50 rounded-xl p-3 w-full max-w-xs shadow-inner flex flex-col items-center">
                        <span className="text-amber-400 text-[10px] font-bold tracking-widest mb-1">⚽ HAFTANIN SKOR KRALI</span>
                        <span className="text-white font-black text-sm uppercase text-center leading-snug">
                            {weeklyStats.sLeadersArray.length > 0 
                                ? weeklyStats.sLeadersArray.map((uid: string) => mergedPlayers[uid]).join(' & ') 
                                : 'MÜSTAKİL KRAL YOK'}
                        </span>
                        <span className="text-amber-500 font-bold text-xs mt-1 bg-amber-950/50 px-2 rounded">
                            {weeklyStats.sLeadersArray.length > 0 ? `${weeklyStats.maxScores} MAÇ BİLDİ` : '---'}
                        </span>
                    </div>
                </div>
                <p className="text-center text-slate-500 text-[10px] mt-4 italic">
                    Not: Bu radar artık veritabanındaki ana puanlar + o anki canlı skorlar toplanarak %100 kusursuz hesaplanmaktadır.
                </p>

                <div className="mt-6 flex flex-col items-center border-t border-slate-700/50 pt-4 gap-3">
                    
                    <button 
                        onClick={handleDistributeBonuses}
                        className="bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-black text-[11px] sm:text-xs px-8 py-3 rounded-full border border-amber-400 transition-all flex items-center gap-2 tracking-widest shadow-[0_0_15px_rgba(245,158,11,0.5)] transform hover:scale-105"
                    >
                        <span>🎁 {selectedLiveWeek}. HAFTANIN BONUSLARINI KESİNLEŞTİR VE DAĞIT (+3 Puan)</span>
                    </button>

                    <button 
                        onClick={() => setShowHistory(!showHistory)}
                        className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[10px] sm:text-xs px-6 py-2 rounded-full border border-slate-600 transition-all flex items-center gap-2 tracking-widest shadow-md"
                    >
                        <span>{showHistory ? '📜 GEÇMİŞ HAFTA LİDERLERİNİ GİZLE ▲' : '📜 GEÇMİŞ HAFTA LİDERLERİNİ GÖSTER ▼'}</span>
                    </button>

                    {showHistory && (
                        <div className="w-full mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-fade-in max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
                            {Object.keys(historicalBonuses).sort((a, b) => Number(b) - Number(a)).map(h => {
                                const hafta = Number(h);
                                const bData = historicalBonuses[hafta];
                                return (
                                    <div key={`h-bonus-${hafta}`} className="bg-slate-950/80 border border-slate-700 rounded-xl p-3 shadow-inner flex flex-col gap-2 transition-transform hover:scale-[1.02]">
                                        <span className="text-center font-black text-indigo-400 text-xs tracking-widest uppercase border-b border-slate-800 pb-1.5">{hafta}. HAFTA ŞAMPİYONLARI</span>
                                        <div className="flex flex-col gap-1.5">
                                            <div className="bg-emerald-950/30 border border-emerald-900/50 p-1.5 rounded flex flex-col items-center">
                                                <span className="text-[9px] text-emerald-500 font-bold uppercase tracking-wider mb-0.5">🔥 PUAN LİDERİ</span>
                                                <span className="text-[10px] text-emerald-100 font-black uppercase text-center leading-snug">{bData.puanLiderleri.length > 0 ? bData.puanLiderleri.join(' & ') : '-'}</span>
                                            </div>
                                            <div className="bg-amber-950/30 border border-amber-900/50 p-1.5 rounded flex flex-col items-center">
                                                <span className="text-[9px] text-amber-500 font-bold uppercase tracking-wider mb-0.5">⚽ SKOR KRALI</span>
                                                <span className="text-[10px] text-amber-100 font-black uppercase text-center leading-snug">{bData.skorKrallari.length > 0 ? bData.skorKrallari.join(' & ') : '-'}</span>
                                            </div>
                                        </div>
                                    </div>
                                )
                            })}
                            {Object.keys(historicalBonuses).length === 0 && (
                                <div className="col-span-full text-center text-slate-500 text-xs font-bold py-4">Henüz geçmiş hafta verisi bulunmuyor.</div>
                            )}
                        </div>
                    )}
                </div>
            </div>
            )}

            {userRole === 'master' && (() => {
              const isOtoRadarActive = skorcuStatusMap['SISTEM_OTO_RADAR'] !== false;
              return (
                <div className="w-full flex flex-col justify-center gap-4 mb-8 max-w-5xl mx-auto">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
                    <button
                      type="button"
                      onClick={() => toggleSkorcuAccess('SISTEM_OTO_RADAR', isOtoRadarActive)}
                      className={`w-full px-5 py-4 rounded-2xl border font-black text-xs sm:text-sm transition-all flex flex-col items-center justify-center gap-1 cursor-pointer ${
                        isOtoRadarActive
                          ? 'bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-700 text-white border-emerald-300 shadow-[0_0_25px_rgba(16,185,129,0.5)]'
                          : 'bg-gradient-to-r from-amber-700 via-orange-700 to-rose-800 text-amber-100 border-amber-400/70 shadow-[0_0_20px_rgba(245,158,11,0.35)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 tracking-wider uppercase">
                        <span className="text-xl">{isOtoRadarActive ? '🟢' : '🟠'}</span>
                        {isOtoRadarActive
                          ? 'OTONOM PRO MOD: AKTİF (1 DK OTOMATİK)'
                          : 'MANUEL MOD: AKTİF (OTOMATİK ÇEKİM KAPALI)'}
                      </span>
                      <span className="text-[10px] font-bold opacity-90">
                        {isOtoRadarActive
                          ? 'Ücretli paket devrede • Kapatıp Manuel Moda geçmek için tıkla'
                          : 'Ücretsiz dönem koruması • Otonom Pro Moda geçmek için tıkla'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleManualApiFetch}
                      disabled={isManualFetching}
                      className="w-full bg-gradient-to-r from-blue-600 via-indigo-500 to-purple-600 hover:from-blue-500 hover:to-purple-500 disabled:opacity-50 text-white font-black text-xs sm:text-sm px-5 py-4 rounded-2xl shadow-[0_0_25px_rgba(79,70,229,0.5)] border border-blue-300/50 transition-all flex flex-col items-center justify-center gap-1 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 uppercase tracking-wider">
                        <span className={`text-xl ${isManualFetching ? 'animate-spin' : ''}`}>📡</span>
                        {isManualFetching ? 'UYDUYA BAĞLANILIYOR...' : `ANLIK MANUEL ÇEK (KOTA: ${apiLimitRemaining} / ${apiTotalLimit})`}
                      </span>
                      <span className="text-[10px] font-bold text-blue-100/90">
                        Bu kota göstergesi yalnızca Önder Aslan (Master) hesabında görünür
                      </span>
                    </button>
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-col sm:flex-row justify-between items-center mb-6 gap-4 border-b border-slate-800 pb-4">
              <div className="text-center sm:text-left">
                <h1 className="text-xl sm:text-2xl font-bold text-amber-400 tracking-tight flex items-center justify-center sm:justify-start gap-2">
                  🔴 KÖK KOMUTA MERKEZİ / CANLI RADAR
                </h1>
                <p className="text-slate-400 text-xs mt-1 flex items-center justify-center sm:justify-start gap-2">
                  Veritabanındaki maçların skorunu gir ve puanları dağıt.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-end gap-3">
                 
                 {userRole === 'master' && (
                     <div className="bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-800 flex items-center gap-2" title="Günlük Kalan API İsteği">
                        <span className="text-slate-400 font-bold text-xs tracking-wider">📡 KOTA:</span>
                        <span className={`font-black text-sm drop-shadow-md ${Number(apiLimitRemaining) > 20 ? 'text-emerald-400' : 'text-rose-500 animate-pulse'}`}>
                            {apiLimitRemaining} <span className="text-slate-600 text-xs">/ {apiTotalLimit}</span>
                        </span>
                     </div>
                 )}

                 <button 
                   onClick={handleLogout} 
                   className="px-4 py-2 bg-rose-950 hover:bg-rose-900 text-rose-400 text-xs font-bold rounded-xl shadow-md border border-rose-900/50 flex items-center gap-2 transition-all"
                 >
                   🔒 KİLİTLE ÇIK
                 </button>

                 <button 
                    onClick={handleSoundToggle}
                    className={`px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-md ${
                        isSoundEnabled ? 'bg-emerald-900/50 text-emerald-400 border border-emerald-500' : 'bg-slate-800/50 text-slate-500 border border-slate-700 hover:bg-slate-800'
                    }`}
                 >
                    {isSoundEnabled ? '🔊 GOL SESİ AÇIK' : '🔇 GOL SESİ KAPALI'}
                 </button>

                 <div className="flex items-center gap-2 ml-0 sm:ml-2">
                    {userRole === 'master' && (
                       <button 
                          onClick={() => setShowOnlyToday(!showOnlyToday)}
                          className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-md ${
                              showOnlyToday ? 'bg-indigo-900/80 text-indigo-300 border border-indigo-500 shadow-[0_0_10px_rgba(79,70,229,0.3)]' : 'bg-slate-800/50 text-slate-400 border border-slate-700 hover:bg-slate-800'
                          }`}
                       >
                          {showOnlyToday ? '📅 SADECE BUGÜN (BİTENLER GİZLİ)' : '📋 TÜM LİSTE'}
                       </button>
                    )}

                    <div className="bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-800 flex items-center gap-2">
                       <span className="text-slate-400 font-bold text-xs tracking-wider">AKTİF HAFTA:</span>
                       <select 
                         value={selectedLiveWeek}
                         onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSelectedLiveWeek(Number(e.target.value))}
                         className="bg-amber-500 border border-amber-600 text-slate-950 font-black text-sm px-2 py-0.5 rounded shadow-[0_0_10px_rgba(245,158,11,0.3)] outline-none cursor-pointer"
                       >
                          {[...Array(100)].map((_: any, i: number) => <option key={`lw-${i+1}`} value={i+1}>{i+1}. HAFTA</option>)}
                       </select>
                    </div>
                 </div>
              </div>
            </div>

            {displayedMatches.length === 0 ? (
                 <div className="w-full py-20 text-center bg-slate-900/50 border border-slate-800 rounded-2xl shadow-inner">
                    <span className="text-5xl mb-4 block opacity-50">{userRole && userRole.startsWith('skorcum') ? '🛡️' : '📡'}</span>
                    <h2 className={`text-xl font-bold mb-2 tracking-widest uppercase ${userRole && userRole.startsWith('skorcum') ? 'text-amber-500' : 'text-slate-400'}`}>
                       {userRole && userRole.startsWith('skorcum') 
                          ? `EKRANDA İŞLEM YAPILACAK (BEKLEYEN VEYA GELECEK) MAÇ YOK` 
                          : (liveMatchesDB.length > 0 ? "FİLTREYE UYGUN MAÇ BULUNMUYOR" : `${selectedLiveWeek}. HAFTA BÜLTENİ BULUNAMADI`)}
                    </h2>
                 </div>
            ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {displayedMatches.map((match: any) => {
                const isWinnersOpen = !!openWinnersMap[match.match_index];
                const isTffMatchUI = checkIsTurkishLeague(match.category);

                const homeTeamUpper = match.home_team?.toUpperCase() || match.homeTeam?.toUpperCase() || "";
                const awayTeamUpper = match.away_team?.toUpperCase() || match.awayTeam?.toUpperCase() || "";

                let theme = getEliteTheme(match.category, homeTeamUpper, awayTeamUpper);
                
                if (isTffMatchUI) {
                    theme = {
                        ...theme,
                        containerBorder: "border-red-500/50 hover:border-red-500/80",
                        containerShadow: "shadow-[0_0_20px_rgba(220,38,38,0.15)]",
                        containerBg: "bg-gradient-to-br from-red-950/40 via-slate-950 to-[#0a0f1c]",
                        badgeBg: "bg-red-950/80",
                        badgeText: "text-red-400",
                        badgeBorder: "border-red-500/50",
                        tagBg: "bg-red-950/80",
                        tagText: "text-red-400",
                        tagBorder: "border-red-500/50",
                        scoreBorder: "border-red-900/50"
                    };
                }

                const homeScore = adminScores[match.match_index]?.home || "-";
                const awayScore = adminScores[match.match_index]?.away || "-";

                let currentWinners: string[] = [];
                let winnersCount = 0;
                let displayPoints = 0;

                if (homeScore !== "-" && awayScore !== "-") {
                  const targetScore = `${homeScore}-${awayScore}`;
                  let predictionsSource: any = predictionsDB;

                  currentWinners = Object.keys(predictionsSource)
                    .filter((uid: string) => {
                        return predictionsSource[uid] && predictionsSource[uid][match.match_index - 1] === targetScore;
                    })
                    .map((uid: string) => mergedPlayers[uid] || "Bilinmeyen")
                    .sort((a, b) => a.localeCompare(b, 'tr'));

                  winnersCount = currentWinners.length;

                  if(winnersCount === 1) displayPoints = 12;
                  else if(winnersCount === 2) displayPoints = 6;
                  else if(winnersCount === 3) displayPoints = 5;
                  else if(winnersCount === 4) displayPoints = 4;
                  else if(winnersCount === 5) displayPoints = 3;
                  else if(winnersCount === 6) displayPoints = 2;
                  else if(winnersCount >= 7) displayPoints = 1;
                  else displayPoints = 0;
                }

                const isLocked = distributedMatches[match.match_index];
                const logInfo = liveInfoStateMap[match.match_index];
                let timerBadge = "BEKLİYOR";
                let badgeClass = "text-slate-300";
                if (logInfo?.status === 'FINISHED') { timerBadge = "BİTTİ (FT)"; badgeClass = "text-emerald-400"; }
                else if (logInfo?.status === 'HT') { timerBadge = "DEVRE ARASI"; badgeClass = "text-amber-400"; }
                else if (logInfo?.status === 'WAITING_APPROVAL') { timerBadge = "ONAY BEKLİYOR"; badgeClass = "text-blue-400 animate-pulse"; }
                else if (logInfo?.status === 'LIVE') { timerBadge = `🔴 CANLI (${getDynamicElapsed(logInfo)})`; badgeClass = "text-red-400 animate-pulse"; }

                const rawCatUpper = (match.category || '').toUpperCase();
                const showForce1LigButton = userRole === 'master' && 
                                            isTffMatchUI && 
                                            !rawCatUpper.includes('DFO') && 
                                            !rawCatUpper.includes('1. LİG') && 
                                            !rawCatUpper.includes('1. LIG') && 
                                            !rawCatUpper.includes('SÜPER') && 
                                            !rawCatUpper.includes('SUPER');

                return (
                  <div key={match.match_index} className={`w-full mx-auto border rounded-2xl overflow-hidden transition-all duration-500 flex flex-col relative ${theme.containerBorder} ${theme.containerShadow} ${theme.containerBg}`}>
                    <div className="p-4 sm:p-6 relative flex-grow overflow-hidden flex flex-col justify-center">
                      {theme.bgImg && (
                        <>
                          <div className="absolute inset-0 z-0 opacity-100" style={{ backgroundImage: theme.bgImg, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat'}}></div>
                          <div className="absolute inset-0 bg-slate-900/40 z-0"></div>
                        </>
                      )}
                      <div className="relative z-10 flex flex-col h-full justify-between">

                        <div className="flex flex-col items-center justify-center mb-2 sm:mb-4 gap-1.5 sm:gap-2">
                          <span className="text-[9px] sm:text-[10px] font-extrabold text-white bg-black/80 border border-white/30 px-3 py-0.5 rounded-full uppercase tracking-widest shadow-md backdrop-blur-sm">
                            {match.week_num}. Hafta - {match.match_index}. MAÇ ({match.match_date} - {match.match_time})
                          </span>
                          <div className="flex items-center gap-2">
                              <span className={`text-[10px] sm:text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-lg border text-center flex items-center gap-1.5 ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}>
                                🏆 {match.category} - <span className={badgeClass}>{timerBadge}</span>
                              </span>
                              
                              {showForce1LigButton && (
                                  <button 
                                     onClick={() => handleForce1Lig(match.match_index)}
                                     className="bg-fuchsia-700 hover:bg-fuchsia-500 text-white text-[9px] font-black px-2 py-1 rounded-lg shadow-[0_0_10px_rgba(192,38,211,0.8)] transition-all uppercase"
                                     title="TFF sorunu çözümü: Veritabanında adı 1. Lig olur"
                                  >
                                     🛠️ 1. LİG YAP
                                  </button>
                              )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between px-0 sm:px-4">
                          <div className="flex flex-col items-center justify-center flex-1 gap-1.5 sm:gap-3">
                            <div className="w-16 h-16 sm:w-24 sm:h-24 flex items-center justify-center relative z-20">
                              <img src={theme.homeLogo} alt={homeTeamUpper} className="w-full h-full object-contain drop-shadow-[0_10px_15px_rgba(0,0,0,0.6)] hover:scale-110 transition-transform duration-500" />
                            </div>
                            <span className="text-white font-extrabold text-[9px] sm:text-[12px] text-center uppercase tracking-wide drop-shadow-lg leading-tight px-1">{homeTeamUpper}</span>
                          </div>

                          <div className="flex flex-col items-center justify-center mx-1.5 sm:mx-4 w-24 sm:w-36 z-30">
                            <div className={`w-full bg-[#080d1a]/80 border ${theme.scoreBorder} py-2.5 sm:py-3.5 rounded-xl flex items-center justify-center gap-1 sm:gap-2 shadow-[0_0_15px_rgba(0,0,0,0.5)] backdrop-blur-md`}>
                              <select disabled={isLocked} value={homeScore} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => handleScoreChange(match.match_index, 'home', e.target.value)} className="bg-transparent text-xl sm:text-3xl font-black text-amber-400 outline-none appearance-none text-center cursor-pointer drop-shadow-md disabled:opacity-80" style={{textAlignLast: 'center'}}>
                                {scoreOptions.map((sc: string, i: number) => <option key={`h-${i}`} value={sc}>{sc}</option>)}
                              </select>
                              <span className={`text-base sm:text-xl font-bold ${theme.colonText}`}>:</span>
                              <select disabled={isLocked} value={awayScore} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => handleScoreChange(match.match_index, 'away', e.target.value)} className="bg-transparent text-xl sm:text-3xl font-black text-amber-400 outline-none appearance-none text-center cursor-pointer drop-shadow-md disabled:opacity-80" style={{textAlignLast: 'center'}}>
                                {scoreOptions.map((sc: string, i: number) => <option key={`a-${i}`} value={sc}>{sc}</option>)}
                              </select>
                            </div>
                          </div>

                          <div className="flex flex-col items-center justify-center flex-1 gap-1.5 sm:gap-3">
                             <div className="w-16 h-16 sm:w-24 sm:h-24 flex items-center justify-center relative z-20">
                              <img src={theme.awayLogo} alt={awayTeamUpper} className="w-full h-full object-contain drop-shadow-[0_10px_15px_rgba(0,0,0,0.6)] hover:scale-110 transition-transform duration-500" />
                            </div>
                            <span className="text-white font-extrabold text-[9px] sm:text-[12px] text-center uppercase tracking-wide drop-shadow-lg leading-tight px-1">{awayTeamUpper}</span>
                          </div>
                        </div>

                        {logInfo?.updated_by && (
                           <div className="mt-4 flex justify-center">
                              <div className="bg-slate-950/80 border border-slate-700/50 rounded-lg px-3 py-1.5 flex items-center gap-2 shadow-inner">
                                 <span className="text-[10px] sm:text-xs drop-shadow-md">📝</span>
                                 <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium">
                                    Son İşlem: <strong className="text-amber-400 uppercase tracking-widest">{logInfo.updated_by}</strong> tarafından <span className="text-slate-300 font-bold">{logInfo.updated_at}</span>.
                                 </span>
                              </div>
                           </div>
                        )}

                        <div className="flex justify-center gap-2 mt-5 min-h-[32px] items-center">
                          {isLocked ? (
                            <div className="w-full text-center">
                              <div className="bg-emerald-950/80 text-emerald-400 text-[10px] sm:text-[11px] font-black px-6 py-2 rounded-lg border border-emerald-500/30 uppercase tracking-widest shadow-inner inline-block w-full">
                                ✅ BU MAÇIN PUANLARI DAĞITILDI
                              </div>
                              <button onClick={() => handleAction('Geri Al', match.match_index, match, currentWinners, displayPoints)} className="bg-red-900/80 hover:bg-red-700 text-red-200 text-[9px] font-bold px-3 py-1.5 rounded uppercase border border-red-500/50 transition-all shadow-[0_0_10px_rgba(220,38,38,0.3)] mt-2 w-3/4 mx-auto block">
                                İPTAL ET & PUANLARI GERİ AL
                              </button>
                            </div>
                          ) : (
                            <>
                              <button onClick={() => handleAction('Skoru Güncelle', match.match_index, match, currentWinners, displayPoints)} className="bg-blue-600/80 hover:bg-blue-500 text-white text-[9px] sm:text-[10px] font-bold px-3 py-1.5 rounded uppercase border border-blue-400 transition-all shadow-md">
                                1. ADIM: CANLIYA YANSIT
                              </button>
                              
                              <button onClick={() => handleAction('Maçı Onayla (Puan Dağıt)', match.match_index, match, currentWinners, displayPoints)} className="bg-emerald-600/80 hover:bg-emerald-500 text-white text-[9px] sm:text-[10px] font-bold px-3 py-1.5 rounded uppercase border border-emerald-400 transition-all shadow-[0_0_10px_rgba(16,185,129,0.5)]">
                                2. ADIM: MAÇI BİTİR (DAĞIT)
                              </button>
                              
                              <button onClick={() => handleAction('Resetle', match.match_index, match, currentWinners, displayPoints)} className="bg-red-600/80 hover:bg-red-500 text-white text-[9px] sm:text-[10px] font-bold px-3 py-1.5 rounded uppercase border border-red-400 transition-all shadow-md">
                                SIFIRLA
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className={`${theme.bottomBar} border-t px-4 py-4 w-full backdrop-blur-md z-10 relative min-h-[90px]`}>
                      <div className="flex items-center justify-between mb-3 w-full">
                         <div className="flex items-center gap-2">
                             <span className="text-red-500 text-sm drop-shadow-md">🎯</span> 
                             <span className="text-amber-500 font-bold text-[10px] sm:text-xs tracking-widest uppercase">
                                 {winnersCount > 0 ? `${winnersCount} KİŞİ BİLDİ (Kişi Başı: ${displayPoints} Puan)` : "BU SKORU BİLEN YOK"}
                             </span>
                         </div>
                         <span className={`text-[9px] font-black tracking-widest whitespace-nowrap px-2.5 py-0.5 rounded block shadow-[0_0_10px_currentColor] border ${theme.tagText} ${theme.tagBg} ${theme.tagBorder}`}>
                            {isTffMatchUI ? "TFF MAÇI" : "MASTER & DFO MAÇI"}
                         </span>
                         {winnersCount > 0 && (
                            <button onClick={() => toggleWinners(match.match_index)} className="text-blue-400 hover:text-blue-300 transition-colors font-medium text-[10px] sm:text-xs outline-none whitespace-nowrap drop-shadow-sm">
                              {isWinnersOpen ? "Gizle ▲" : "Bilenleri gör →"}
                            </button>
                         )}
                      </div>

                      {isWinnersOpen && winnersCount > 0 && (
                         <div className="flex items-center justify-center border-t border-slate-700/50 pt-3 animate-fadeIn">
                            <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2">
                               {currentWinners.map((p: string, i: number) => (
                                   <span key={i} className="bg-slate-950/80 border px-2 py-1 rounded text-[9px] sm:text-[10px] font-bold text-white shadow-sm uppercase tracking-wider border-slate-600/50">
                                      {p}
                                   </span>
                               ))}
                            </div>
                         </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        )}

        {activeTab === 'bulletin' && userRole === 'master' && (() => {
          // Sağ taraftaki çalışma sekmesi: 'safi' (varsayılan) | 'oto' | 'uydu' | 'manuel'
          const rightPoolTab: 'safi' | 'oto' | 'uydu' | 'manuel' =
            (openWinnersMap as any)[-998] === 4
              ? 'oto'
              : (openWinnersMap as any)[-998] === 2
              ? 'uydu'
              : (openWinnersMap as any)[-998] === 3
              ? 'manuel'
              : 'safi';

          const setRightPoolTab = (tab: 'safi' | 'oto' | 'uydu' | 'manuel') => {
            const code = tab === 'oto' ? 4 : tab === 'uydu' ? 2 : tab === 'manuel' ? 3 : 1;
            setOpenWinnersMap((prev: any) => ({ ...prev, [-998]: code }));
            if (tab === 'uydu') setMobileFactoryTab('uydu');
            else if (tab === 'manuel') setMobileFactoryTab('manuel');
            else setMobileFactoryTab('uydu');
          };

          return (
          <div className="animate-fade-in">
             {/* ÜST BAŞLIK + SAĞ SEKME GEÇİŞ BUTONLARI + HAFTA SEÇİCİ */}
             <div className="flex flex-wrap items-center justify-between gap-2 mb-3 border-b border-slate-800 pb-3">
                <h2 className="text-lg sm:text-xl font-black text-indigo-400 flex items-center gap-2">
                    <span className="text-2xl">🏭</span> BÜLTEN FABRİKASI
                </h2>

                <div className="flex flex-wrap items-center gap-2">
                   <div className="hidden xl:flex items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setRightPoolTab('safi')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                          rightPoolTab === 'safi'
                            ? 'bg-amber-500 text-slate-950 shadow-[0_0_12px_rgba(245,158,11,0.45)]'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        ⚡ SAF API HAVUZU
                      </button>
                      <button
                        type="button"
                        onClick={() => setRightPoolTab('oto')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                          rightPoolTab === 'oto'
                            ? 'bg-emerald-500 text-slate-950 shadow-[0_0_12px_rgba(16,185,129,0.5)]'
                            : 'text-emerald-300 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        🤖 OTO-BÜLTEN (AI + FOTMOB)
                      </button>
                      <button
                        type="button"
                        onClick={() => setRightPoolTab('uydu')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                          rightPoolTab === 'uydu'
                            ? 'bg-cyan-600 text-white shadow-[0_0_12px_rgba(8,145,178,0.45)]'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        📡 UYDU ({apiHavuz.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setRightPoolTab('manuel')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                          rightPoolTab === 'manuel'
                            ? 'bg-fuchsia-600 text-white shadow-[0_0_12px_rgba(192,38,211,0.45)]'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        ⏳ MANUEL
                      </button>
                   </div>

                   <select value={bulletinWeek} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setBulletinWeek(Number(e.target.value))} className="bg-indigo-950 text-indigo-300 font-bold px-3 py-1.5 rounded-lg text-xs sm:text-sm outline-none border border-indigo-700/50 cursor-pointer">
                      {[...Array(100)].map((_: any, i: number) => <option key={`bw-${i+1}`} value={i+1}>{i+1}. HAFTA</option>)}
                   </select>
                </div>
             </div>

             {/* MOBİL/TABLET HIZLI GEÇİŞ ÇUBUĞU */}
             <div className="grid grid-cols-5 gap-1 mb-4 xl:hidden sticky top-2 z-40 bg-slate-950/95 p-1.5 rounded-xl border border-slate-800 shadow-lg backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setMobileFactoryTab('hedef')}
                  className={`py-2 px-1 rounded-lg text-[9.5px] font-black uppercase tracking-tight border ${
                    mobileFactoryTab === 'hedef'
                      ? 'bg-emerald-700 text-white border-emerald-400'
                      : 'bg-slate-900 text-emerald-400 border-slate-800'
                  }`}
                >
                  📝 ({secilenMaclar.filter((m: any) => m !== null).length}/24)
                </button>
                <button
                  type="button"
                  onClick={() => setRightPoolTab('safi')}
                  className={`py-2 px-1 rounded-lg text-[9.5px] font-black uppercase tracking-tight border ${
                    mobileFactoryTab !== 'hedef' && rightPoolTab === 'safi'
                      ? 'bg-amber-500 text-slate-950 border-amber-300'
                      : 'bg-slate-900 text-amber-300 border-slate-800'
                  }`}
                >
                  ⚡ SAF API
                </button>
                <button
                  type="button"
                  onClick={() => setRightPoolTab('oto')}
                  className={`py-2 px-1 rounded-lg text-[9.5px] font-black uppercase tracking-tight border ${
                    mobileFactoryTab !== 'hedef' && rightPoolTab === 'oto'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                      : 'bg-slate-900 text-emerald-300 border-slate-800'
                  }`}
                >
                  🤖 OTO AI
                </button>
                <button
                  type="button"
                  onClick={() => setRightPoolTab('uydu')}
                  className={`py-2 px-1 rounded-lg text-[9.5px] font-black uppercase tracking-tight border ${
                    mobileFactoryTab !== 'hedef' && rightPoolTab === 'uydu'
                      ? 'bg-cyan-700 text-white border-cyan-400'
                      : 'bg-slate-900 text-slate-400 border-slate-800'
                  }`}
                >
                  📡 UYDU
                </button>
                <button
                  type="button"
                  onClick={() => setRightPoolTab('manuel')}
                  className={`py-2 px-1 rounded-lg text-[9.5px] font-black uppercase tracking-tight border ${
                    mobileFactoryTab !== 'hedef' && rightPoolTab === 'manuel'
                      ? 'bg-fuchsia-700 text-white border-fuchsia-400'
                      : 'bg-slate-900 text-slate-400 border-slate-800'
                  }`}
                >
                  ⏳ MANUEL
                </button>
             </div>

             {/* ANA ÇALIŞMA İSKELETİ: SOLDA SABİT HEDEF BÜLTEN (order-1) | SAĞDA SEÇİCİ SEKMELER (order-2) */}
             <div className="flex flex-col xl:flex-row items-start gap-5">

                {/* SAĞ SEKME 0: 🤖 OTO-BÜLTEN (GEMINI VISION + FOTMOB 24/48/72/96) */}
                {rightPoolTab === 'oto' && (
                  <div className={`${mobileFactoryTab !== 'hedef' ? 'flex' : 'hidden xl:flex'} xl:order-2 flex-1 w-full bg-slate-900/95 border border-emerald-500/45 rounded-xl p-3 sm:p-4 shadow-2xl flex-col xl:h-[85vh] overflow-hidden`}>
                    <AutoBulletinEngine
                      activeWeek={bulletinWeek}
                      defaultDate={manuelTarih || currentWeekDates[0] || ''}
                      defaultTime={manuelSaat || '20:00'}
                      availableCategories={Object.keys(dynamicLigHavuzu)}
                      onChangeBulletinWeek={setBulletinWeek}
                      onLoadPackageToBulletin={setSecilenMaclar}
                      onAppendToEmptySlots={function (incoming: any[]) {
                        const nextList = [...secilenMaclar];
                        let cursor = 0;
                        for (let i = 0; i < 24 && cursor < incoming.length; i++) {
                          if (nextList[i] === null) {
                            nextList[i] = incoming[cursor];
                            cursor += 1;
                          }
                        }
                        setSecilenMaclar(nextList);
                      }}
                    />
                  </div>
                )}

                {/* SAĞ SEKME 1: ⚡ SAF API HAVUZU */}
                {rightPoolTab === 'safi' && (
                  <div className={`${mobileFactoryTab !== 'hedef' ? 'flex' : 'hidden xl:flex'} xl:order-2 flex-1 w-full bg-slate-900/95 border border-amber-500/45 rounded-xl p-3 sm:p-4 shadow-2xl flex-col xl:h-[85vh] overflow-hidden`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-800 shrink-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-black">
                        <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 uppercase">
                          ⚡ SAF API HAVUZU:
                        </span>
                        {!manuelEv ? (
                          <span className="text-sky-300">
                            1. Tık: <strong>Ev Sahibi</strong> → 2. Tık: <strong>Deplasman</strong> (Soldaki bültene anında düşer)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-950 border border-emerald-400 text-emerald-300 font-mono">
                            <span>EV: {manuelEv}</span>
                            <span className="text-amber-300 font-sans">→ Şimdi Deplasman takımına tıklayın!</span>
                            <button
                              type="button"
                              onClick={() => setManuelEv('')}
                              className="ml-1 px-1.5 py-0.5 rounded bg-rose-700 text-white text-[10px] font-sans cursor-pointer"
                            >
                              İptal ✕
                            </button>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          value={manuelTarih}
                          onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setManuelTarih(e.target.value)}
                          className="bg-slate-950 border border-slate-700 text-cyan-400 font-bold px-2.5 py-1.5 rounded-lg outline-none text-xs cursor-pointer"
                        >
                          {currentWeekDates.map((d: any) => (
                            <option key={`apidate-${d}`} value={d}>
                              📅 {d}
                            </option>
                          ))}
                        </select>
                        <input
                          type="time"
                          value={manuelSaat}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setManuelSaat(e.target.value)}
                          className="bg-slate-950 border border-slate-700 text-amber-400 font-bold px-2.5 py-1.5 rounded-lg outline-none text-xs cursor-pointer"
                        />
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto pr-1 custom-scrollbar">
                      <ApiBulletinPoolSelector
                        onPickApiTeam={({ apiName, etmlCategory }) => {
                          if (!manuelEv) {
                            setManuelEv(apiName);
                            setManuelLig(etmlCategory);
                            return;
                          }
                          if (manuelEv === apiName) {
                            alert('⚠️ Ev sahibi ve deplasman aynı takım olamaz!');
                            return;
                          }
                          const emptyIndex = secilenMaclar.findIndex((m: any) => m === null);
                          if (emptyIndex === -1) {
                            alert('⚠️ 24 maçlık bülten kapasitesi dolu! Soldaki listeden bir maç çıkarın.');
                            return;
                          }
                          const targetCat = etmlCategory || manuelLig || 'TÜRKİYE SÜPER LİG';
                          const nextList = [...secilenMaclar];
                          nextList[emptyIndex] = {
                            fixture_id: `manuel-${Date.now()}`,
                            home_team: manuelEv,
                            away_team: apiName,
                            date: manuelTarih,
                            time: manuelSaat,
                            category: targetCat,
                            league_name: targetCat
                          };
                          setSecilenMaclar(nextList);
                          setManuelEv('');
                          setManuelDep('');
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* SAĞ SEKME 2: 📡 UYDU MAÇ HAVUZU */}
                <div className={`${mobileFactoryTab !== 'hedef' && rightPoolTab === 'uydu' ? 'flex' : 'hidden'} xl:order-2 flex-1 w-full bg-slate-900 border border-slate-700 rounded-xl p-3 sm:p-4 shadow-xl flex-col min-h-[70vh] xl:h-[85vh]`}>
                    <div className="flex flex-col sm:flex-row justify-between items-center mb-2 gap-3">
                        <h3 className="font-black text-cyan-400 flex items-center gap-2"><span className="text-lg">📡</span> UYDU MAÇ HAVUZU</h3>
                        <button 
                            type="button"
                            onClick={() => setIsApiFilterOpen(!isApiFilterOpen)}
                            className="bg-slate-800 hover:bg-slate-700 text-cyan-400 text-[10px] font-bold px-3 py-1.5 rounded border border-slate-600 transition-all shadow-sm"
                        >
                            {isApiFilterOpen ? '⚙️ FİLTRELERİ GİZLE ▲' : '⚙️ FİLTRELERİ GÖSTER ▼'}
                        </button>
                    </div>

                    {isApiFilterOpen && (
                        <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 mb-3 flex flex-col gap-2 shadow-inner animate-fade-in">
                           <div className="text-[10px] font-black tracking-widest text-slate-500 mb-1 flex items-center gap-1">
                              <span>⚙️</span> API RADAR FİLTRELERİ (Kesin Eşleşme - Tam İsabet)
                           </div>
                           
                           <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                              <div className="flex flex-col gap-1">
                                 <label className="text-[10px] font-bold text-slate-400 uppercase">İlk Gün</label>
                                 <select value={havuzBaslangicTarihi} onChange={(e: React.ChangeEvent<HTMLSelectElement>)=>setHavuzBaslangicTarihi(e.target.value)} className="w-full bg-slate-900 border border-slate-700 text-cyan-400 text-[11px] p-2 rounded outline-none font-bold">
                                    {currentWeekDates.map((d: any)=><option key={`start-${d}`} value={d}>{d}</option>)}
                                 </select>
                              </div>
                              <div className="flex flex-col gap-1">
                                 <label className="text-[10px] font-bold text-slate-400 uppercase">Son Gün</label>
                                 <select value={havuzBitisTarihi} onChange={(e: React.ChangeEvent<HTMLSelectElement>)=>setHavuzBitisTarihi(e.target.value)} className="w-full bg-slate-900 border border-slate-700 text-cyan-400 text-[11px] p-2 rounded outline-none font-bold">
                                    {currentWeekDates.map((d: any)=><option key={`end-${d}`} value={d}>{d}</option>)}
                                 </select>
                              </div>
                              <div className="flex flex-col gap-1">
                                 <label className="text-[10px] font-bold text-slate-400 uppercase">Hangi Saatten İtibaren?</label>
                                 <input type="time" value={havuzBaslangicSaati} onChange={(e: React.ChangeEvent<HTMLInputElement>)=>setHavuzBaslangicSaati(e.target.value)} className="w-full bg-slate-900 border border-slate-700 text-amber-500 text-[11px] p-2 rounded outline-none font-bold cursor-pointer" />
                              </div>
                              <div className="flex flex-col gap-1">
                                 <label className="text-[10px] font-bold text-slate-400 uppercase">Hangi Saate Kadar?</label>
                                 <input type="time" value={havuzBitisSaati} onChange={(e: React.ChangeEvent<HTMLInputElement>)=>setHavuzBitisSaati(e.target.value)} className="w-full bg-slate-900 border border-slate-700 text-amber-500 text-[11px] p-2 rounded outline-none font-bold cursor-pointer" />
                              </div>
                           </div>

                           <div className="mt-3 border-t border-slate-800 pt-3">
                              <label className="text-[10px] font-bold text-emerald-400 uppercase mb-2 block tracking-widest">🏆 DEV LİG FİLTRELERİ <span className="text-slate-500 font-normal">(Boş bırakırsanız tüm dünyayı çeker)</span></label>
                              <div className="flex flex-wrap gap-2">
                                 {POPULER_LIG_SECENEKLERI.map((lig: any) => {
                                    const isActive = seciliLigFiltreleri.includes(lig.id);
                                    return (
                                       <button
                                          key={lig.id}
                                          type="button"
                                          onClick={() => toggleLigFiltresi(lig.id)}
                                          className={`px-3 py-1.5 rounded-lg text-[10px] font-black tracking-wider transition-all border ${
                                             isActive 
                                             ? 'bg-emerald-900/80 text-emerald-300 border-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' 
                                             : 'bg-slate-900 text-slate-500 border-slate-700 hover:border-slate-500 hover:text-slate-300'
                                          }`}
                                       >
                                          {lig.ad}
                                       </button>
                                    )
                                 })}
                                 
                                 {customLeagueFilters.map((lig: any) => {
                                    const isActive = seciliLigFiltreleri.includes(lig.id);
                                    return (
                                       <div key={lig.id} className="relative group flex">
                                         <button
                                            type="button"
                                            onClick={() => toggleLigFiltresi(lig.id)}
                                            className={`px-3 py-1.5 rounded-l-lg text-[10px] font-black tracking-wider transition-all border-y border-l ${
                                               isActive 
                                               ? 'bg-fuchsia-900/80 text-fuchsia-300 border-fuchsia-500 shadow-[0_0_8px_rgba(192,38,211,0.5)]' 
                                               : 'bg-slate-900 text-slate-400 border-slate-700 hover:border-slate-500 hover:text-slate-200'
                                            }`}
                                         >
                                            {lig.ad}
                                         </button>
                                         <button 
                                            type="button"
                                            onClick={(e: React.MouseEvent<HTMLButtonElement>) => handleRemoveCustomFilter(lig.id, e)}
                                            className={`px-2 py-1.5 rounded-r-lg border-y border-r transition-all flex items-center justify-center ${
                                                isActive
                                                ? 'bg-fuchsia-900/80 border-fuchsia-500 text-fuchsia-400 hover:text-rose-400 hover:bg-fuchsia-950'
                                                : 'bg-slate-900 border-slate-700 text-slate-600 hover:text-rose-400 hover:bg-slate-800'
                                            }`}
                                            title="Bu filtreyi kalıcı olarak sil"
                                         >
                                            ✖
                                         </button>
                                       </div>
                                    )
                                 })}
                              </div>
                              
                              <div className="flex flex-col gap-1 mt-4 border-t border-slate-800 pt-3">
                                 <label className="text-[10px] font-bold text-slate-400 uppercase">KENDİ LİG FİLTRENİ OLUŞTUR VE KAYDET</label>
                                 <div className="flex gap-2 w-full sm:w-2/3">
                                   <input 
                                      type="text" 
                                      value={ozelLigFiltresi} 
                                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setOzelLigFiltresi(e.target.value)} 
                                      onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') { e.preventDefault(); handleOzelLigKaydet(); } }}
                                      placeholder="Lig veya ülke adı yazın..."
                                      className="flex-1 bg-slate-900 border border-slate-700 text-cyan-400 text-[11px] p-2 rounded outline-none font-bold placeholder:text-slate-600"
                                   />
                                   <button 
                                      type="button"
                                      onClick={handleOzelLigKaydet}
                                      className="bg-fuchsia-700 hover:bg-fuchsia-600 text-white font-black px-4 py-2 rounded text-[10px] tracking-widest shadow-md transition-all whitespace-nowrap"
                                   >
                                      BUTON OLARAK EKLE
                                   </button>
                                 </div>
                              </div>
                           </div>
                        </div>
                    )}

                    <button
                        type="button"
                        onClick={fetchHaftalikHavuz}
                        disabled={isHavuzLoading}
                        className="bg-cyan-700 hover:bg-cyan-600 disabled:bg-slate-700 text-white font-black tracking-widest text-xs px-5 py-3 rounded-lg shadow-[0_0_15px_rgba(8,145,178,0.5)] transition-all flex items-center gap-2 w-full justify-center mb-3"
                    >
                        {isHavuzLoading ? (
                            <>⏳ UYDU TARANIYOR VE FİLTRELENİYOR...</>
                        ) : (
                            <>🛰️ FİLTREYE UYGUN MAÇLARI ÇEK</>
                        )}
                    </button>

                    <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 space-y-2">
                        {apiHavuz.length === 0 && !isHavuzLoading && (
                            <div className="flex flex-col items-center justify-center h-full text-slate-500 opacity-60">
                                <span className="text-6xl mb-4">📡</span>
                                <span className="text-sm font-bold tracking-widest text-center">HAVUZ BOŞ.<br/>YUKARIDAKİ FİLTRELERİ AYARLAYIP "ÇEK" BUTONUNA BASIN.</span>
                            </div>
                        )}
                        {apiHavuz.map((mac: any) => {
                            const isSelected = secilenMaclar.some((m: any) => m && m.fixture_id === mac.fixture_id);
                            const secimSirasi = secilenMaclar.findIndex((m: any) => m && m.fixture_id === mac.fixture_id) + 1;
                            return (
                                <div
                                    key={`havuz-${mac.fixture_id}`}
                                    onClick={() => toggleHavuzMac(mac)}
                                    className={`p-3 rounded-lg border cursor-pointer transition-all flex justify-between items-center ${
                                        isSelected
                                            ? 'bg-emerald-950/40 border-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.3)]'
                                            : 'bg-slate-950 border-slate-700 hover:border-cyan-500 hover:bg-slate-800'
                                    }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`w-8 h-8 rounded-md flex items-center justify-center font-black text-sm shadow-inner transition-colors ${isSelected ? 'bg-emerald-500 text-black shadow-[0_0_10px_rgba(16,185,129,0.8)]' : 'bg-slate-800 text-slate-400'}`}>
                                            {isSelected ? secimSirasi : '+'}
                                        </div>
                                        <div>
                                            <div className={`font-black text-sm uppercase ${isSelected ? 'text-emerald-400' : 'text-slate-200'}`}>
                                                {mac.home_team} - {mac.away_team}
                                            </div>
                                            <div className="text-[10px] text-slate-400 font-bold tracking-wider mt-0.5">
                                                <span className="text-cyan-500">{mac.date}</span> | <span className="text-amber-500">{mac.time}</span> | <span className="text-fuchsia-400">{mac.country} - {mac.league_name}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>

                <div className={`${mobileFactoryTab !== 'hedef' && rightPoolTab === 'manuel' ? 'flex' : 'hidden'} xl:order-2 flex-1 w-full flex-col gap-6 xl:h-[85vh] xl:overflow-y-auto custom-scrollbar pr-0 xl:pr-2`}>
                   
                   <div className="bg-slate-900 border border-slate-700 rounded-xl p-4 shadow-xl shrink-0">
                      <h3 className="font-black text-cyan-400 flex items-center gap-2 mb-4 border-b border-slate-800 pb-3">
                         <span className="text-xl">⚙️</span> TAKIM HAVUZU YÖNETİMİ
                      </h3>
                      
                      <div className="mb-4">
                          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">1. İşlem Yapılacak Ligi Seç (Zorunlu)</label>
                          <div className="flex gap-2 mb-2">
                              <select 
                                  value={selectedManageLeague} 
                                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                                      setSelectedManageLeague(e.target.value);
                                      setNewLeagueNameInput(''); 
                                  }} 
                                  className="flex-1 bg-slate-950 border border-slate-700 text-cyan-400 font-bold px-3 py-2 rounded-lg outline-none text-xs cursor-pointer"
                              >
                                  <option value="">-- LİG SEÇ VEYA YENİ EKLE --</option>
                                  <option value="YENI_LIG">➕ YENİ LİG KATEGORİSİ OLUŞTUR</option>
                                  {Array.from(new Set(Object.keys(dynamicLigHavuzu))).sort((a: any, b: any) => a.localeCompare(b, 'tr')).map((c: string) => <option key={`managelig-${c}`} value={c}>{c}</option>)}
                              </select>
                              
                              {selectedManageLeague && selectedManageLeague !== 'YENI_LIG' && dynamicLigHavuzu[selectedManageLeague] && (
                                  <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                          type="button"
                                          onClick={() => handleRenameOrTransferLeague(selectedManageLeague)}
                                          className="bg-amber-600 hover:bg-amber-500 text-slate-950 font-black px-2.5 py-2 rounded-lg text-[10px] uppercase shadow-md transition-all flex items-center gap-1"
                                          title="Kategorinin adını değiştir veya başka lige aktar"
                                      >
                                          ✏️ TAŞI / AD DEĞİŞTİR
                                      </button>
                                      <button
                                          type="button"
                                          onClick={() => handleDeleteLeague(selectedManageLeague)}
                                          className="bg-rose-700 hover:bg-rose-600 text-white font-black px-2.5 py-2 rounded-lg text-[10px] uppercase shadow-md transition-all flex items-center gap-1"
                                          title="Bu kategoriyi tamamen sil"
                                      >
                                          🗑️ SİL
                                      </button>
                                  </div>
                              )}
                          </div>

                          {selectedManageLeague === 'YENI_LIG' && (
                              <input 
                                  type="text" 
                                  value={newLeagueNameInput}
                                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewLeagueNameInput(e.target.value.toUpperCase())}
                                  placeholder="YENİ LİG ADINI BURAYA YAZIN..."
                                  className="w-full bg-slate-950 border border-cyan-700 text-cyan-300 font-bold px-3 py-2 rounded-lg outline-none text-xs mb-2 shadow-[0_0_8px_rgba(8,145,178,0.3)]"
                              />
                          )}
                      </div>

                      <form onSubmit={handleAddLocalTeam} className="flex flex-col gap-3 border-t border-slate-800 pt-3">
                         <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">2. Yeni Takım Ekle (API İle Aynı)</label>
                            <div className="flex gap-2">
                                <input 
                                   type="text" 
                                   value={newTeamName} 
                                   onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewTeamName(e.target.value.toUpperCase())} 
                                   className="flex-1 bg-slate-950 border border-slate-700 text-cyan-400 font-black px-3 py-2 rounded-lg outline-none uppercase text-xs" 
                                   placeholder="Örn: GALATASARAY" 
                                   disabled={!selectedManageLeague && !newLeagueNameInput}
                                />
                                <button 
                                   type="submit" 
                                   disabled={!selectedManageLeague && !newLeagueNameInput}
                                   className="bg-cyan-700 hover:bg-cyan-600 disabled:bg-slate-700 text-white font-black tracking-widest text-[10px] px-3 py-2 rounded-lg transition-all uppercase whitespace-nowrap"
                                >
                                   EKLE
                                </button>
                            </div>
                         </div>
                      </form>

                      {(selectedManageLeague && selectedManageLeague !== 'YENI_LIG') && dynamicLigHavuzu[selectedManageLeague] && dynamicLigHavuzu[selectedManageLeague].length > 0 && (
                          <div className="mt-4 border-t border-slate-800 pt-3 animate-fade-in">
                              <label className="text-[10px] font-bold text-rose-400 uppercase tracking-widest mb-2 block flex items-center justify-between">
                                  <span>🗑️ {selectedManageLeague} TAKIMLARI</span>
                                  <span className="text-slate-500">{dynamicLigHavuzu[selectedManageLeague].length} Takım</span>
                              </label>
                              <div className="max-h-[150px] overflow-y-auto custom-scrollbar flex flex-col gap-1 pr-1">
                                  {dynamicLigHavuzu[selectedManageLeague].map((tName: string) => (
                                      <div key={tName} className="flex items-center justify-between bg-slate-950/50 border border-slate-700/50 px-2 py-1.5 rounded group hover:border-rose-500/50 transition-colors">
                                          <span className="text-[10px] font-bold text-slate-300 uppercase">{tName}</span>
                                          <button 
                                              type="button"
                                              onClick={() => handleDeleteLocalTeam(selectedManageLeague, tName)}
                                              className="text-rose-500 hover:text-white hover:bg-rose-600 w-5 h-5 rounded flex items-center justify-center text-[10px] font-black transition-all opacity-100 xl:opacity-50 xl:group-hover:opacity-100"
                                              title="Takımı Sil"
                                          >
                                              ✖
                                          </button>
                                      </div>
                                  ))}
                              </div>
                          </div>
                      )}
                   </div>

                   <div className="bg-slate-900 border border-slate-700 rounded-xl p-4 shadow-xl flex-1 flex flex-col">
                      <h3 className="font-black text-fuchsia-400 flex items-center gap-2 mb-4 border-b border-slate-800 pb-3">
                         <span className="text-xl">⏳</span> MANUEL MAÇ HAVUZU
                      </h3>
                      
                      <form onSubmit={handleManuelMacEkle} className="flex flex-col gap-4 flex-1">
                         
                         <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">1. LİG / KATEGORİ SEÇİN (ZORUNLU)</label>
                            <select 
                              value={manuelLig} 
                              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                                 setManuelLig(e.target.value);
                                 setManuelEv(''); 
                                 setManuelDep('');
                              }} 
                              className="w-full bg-slate-950 border border-slate-700 text-slate-200 font-bold px-3 py-2 rounded-lg outline-none text-xs cursor-pointer"
                            >
                               <option value="">-- ÖNCE LİG SEÇİN --</option>
                               {Array.from(new Set(Object.keys(dynamicLigHavuzu))).sort((a: any, b: any) => a.localeCompare(b, 'tr')).map((c: string) => <option key={`manlig-${c}`} value={c}>{c}</option>)}
                            </select>
                         </div>

                         <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">2. Ev Sahibi (Havuzdan Seç)</label>
                            <select 
                              value={manuelEv} 
                              onChange={(e: React.ChangeEvent<HTMLSelectElement>)=>setManuelEv(e.target.value)} 
                              disabled={!manuelLig}
                              className="w-full bg-slate-950 border border-slate-700 text-fuchsia-400 font-black px-3 py-2 rounded-lg outline-none uppercase text-sm shadow-inner disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                               <option value="">-- EV SAHİBİ SEÇ --</option>
                               {manuelLig && dynamicLigHavuzu[manuelLig] ? dynamicLigHavuzu[manuelLig].map((t: string) => <option key={`ev-${t}`} value={t}>{t}</option>) : null}
                            </select>
                         </div>

                         <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">3. Deplasman (Havuzdan Seç)</label>
                            <select 
                              value={manuelDep} 
                              onChange={(e: React.ChangeEvent<HTMLSelectElement>)=>setManuelDep(e.target.value)} 
                              disabled={!manuelLig}
                              className="w-full bg-slate-950 border border-slate-700 text-fuchsia-400 font-black px-3 py-2 rounded-lg outline-none uppercase text-sm shadow-inner disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                               <option value="">-- DEPLASMAN SEÇ --</option>
                               {manuelLig && dynamicLigHavuzu[manuelLig] ? dynamicLigHavuzu[manuelLig].map((t: string) => <option key={`dep-${t}`} value={t}>{t}</option>) : null}
                            </select>
                         </div>

                         <div className="flex gap-2">
                            <div className="flex-1">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">Tarih</label>
                                <select value={manuelTarih} onChange={(e: React.ChangeEvent<HTMLSelectElement>)=>setManuelTarih(e.target.value)} className="w-full bg-slate-950 border border-slate-700 text-slate-300 font-bold px-2 py-2 rounded-lg outline-none text-xs cursor-pointer">
                                   {currentWeekDates.map((d: any)=><option key={`mandate-${d}`} value={d}>{d}</option>)}
                                </select>
                            </div>
                            <div className="flex-1">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">Saat</label>
                                <input type="time" value={manuelSaat} onChange={(e: React.ChangeEvent<HTMLInputElement>)=>setManuelSaat(e.target.value)} className="w-full bg-slate-950 border border-slate-700 text-slate-300 font-bold px-2 py-2 rounded-lg outline-none text-xs cursor-pointer" />
                            </div>
                         </div>

                         <button type="submit" className="mt-2 bg-fuchsia-700 hover:bg-fuchsia-600 text-white font-black tracking-widest text-xs px-4 py-4 rounded-xl shadow-[0_0_15px_rgba(192,38,211,0.5)] transition-all uppercase">
                            🚀 BÜLTENE YAPIŞTIR
                         </button>

                      </form>
                   </div>
                </div>

                {/* SOL SÜTUN (xl:order-1): SABİT HEDEF BÜLTEN (SAĞDAN SEÇTİKÇE SOLDA ANINDA GÖRÜNÜR) */}
                <div className={`${mobileFactoryTab === 'hedef' ? 'flex' : 'hidden xl:flex'} xl:order-1 w-full xl:w-[410px] shrink-0 bg-slate-900 border border-indigo-500/45 rounded-xl p-3 sm:p-4 shadow-2xl flex-col min-h-[70vh] xl:h-[85vh]`}>
                    <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-800">
                        <h3 className="font-black text-indigo-400 flex items-center gap-2">
                            <span className="text-lg">📝</span> {bulletinWeek}. HAFTA HEDEF BÜLTEN
                        </h3>
                        <div className="text-lg font-black bg-slate-950 px-3 py-1 rounded-lg border border-slate-800">
                            <span className={secilenMaclar.filter((m: any) => m !== null).length === 24 ? "text-emerald-500 drop-shadow-[0_0_8px_rgba(16,185,129,0.8)]" : "text-amber-500"}>
                                {secilenMaclar.filter((m: any) => m !== null).length}
                            </span>
                            <span className="text-slate-600"> / 24</span>
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar pr-1.5 space-y-2 mb-3">
                        {secilenMaclar.map((mac: any, idx: number) => {
                            if (!mac) {
                                return (
                                    <div key={`secilen-bos-${idx}`} className="bg-slate-950/50 p-2 rounded-lg border border-slate-800 border-dashed flex items-center gap-3">
                                        <span className="bg-slate-900 text-slate-500 border border-slate-700 font-black text-[10px] w-5 h-5 flex items-center justify-center rounded">{idx + 1}</span>
                                        <span className="text-slate-500 font-bold text-[10px] italic">BOŞ KONTENJAN</span>
                                    </div>
                                );
                            }

                            const isManuel = String(mac.fixture_id).startsWith('manuel-');
                            const allKnownCats = Array.from(
                                new Set([
                                    ...Object.keys(dynamicLigHavuzu),
                                    mac.category,
                                    mac.league_name
                                ].filter(Boolean))
                            ).sort((a: any, b: any) => String(a).localeCompare(String(b), 'tr'));

                            const shiftCardDate = (rawDate: string, deltaDays: number): string => {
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
                            };

                            const getShortDayTr = (rawDate: string): string => {
                                const parts = String(rawDate || '').trim().split('.');
                                if (parts.length === 3) {
                                    const d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]), 12, 0, 0);
                                    if (!isNaN(d.getTime())) {
                                        return ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'][d.getDay()] || '';
                                    }
                                }
                                return '';
                            };

                            const cardDateOptions = Array.from(
                                new Set([mac.date, ...currentWeekDates].filter(Boolean))
                            ).sort((a: any, b: any) => parseDateLocal(String(a)).getTime() - parseDateLocal(String(b)).getTime());

                            return (
                                <div key={`secilen-${idx}`} className={`bg-slate-950 p-2 rounded-lg border flex flex-col gap-1.5 relative group transition-colors ${isManuel ? 'border-amber-500/40 hover:border-amber-400' : 'border-indigo-900/50 hover:border-indigo-500'}`}>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const newSecilen = [...secilenMaclar];
                                            newSecilen[idx] = null; 
                                            setSecilenMaclar(newSecilen);
                                        }}
                                        className="absolute top-1.5 right-1.5 text-rose-400 hover:text-white bg-rose-950/80 hover:bg-rose-600 rounded-full w-5 h-5 flex items-center justify-center font-bold text-[10px] cursor-pointer"
                                        title="Listeden Çıkar"
                                    >
                                        ✖
                                    </button>

                                    <div className="flex items-center gap-2 pr-6">
                                        <span className={`font-black text-[10px] w-5 h-5 shrink-0 flex items-center justify-center rounded border ${isManuel ? 'bg-amber-950 text-amber-300 border-amber-500/50' : 'bg-indigo-950 text-indigo-400 border-indigo-500/50'}`}>{idx + 1}</span>
                                        <span className="text-white font-bold text-[11px] truncate font-mono">{mac.home_team} - {mac.away_team}</span>
                                    </div>

                                    {/* KART ÜZERİNDEN DOĞRUDAN TARİH VE SAAT OYNAMA SATIRI */}
                                    <div className="flex items-center gap-1 pl-7">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const newSecilen = [...secilenMaclar];
                                                newSecilen[idx] = {
                                                    ...newSecilen[idx],
                                                    date: shiftCardDate(mac.date || currentWeekDates[0] || '', -1)
                                                };
                                                setSecilenMaclar(newSecilen);
                                            }}
                                            title="1 Gün Geri Al"
                                            className="px-1.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 text-[9px] font-black cursor-pointer shrink-0"
                                        >
                                            ◀
                                        </button>

                                        <select
                                            value={mac.date || ''}
                                            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                                                const newSecilen = [...secilenMaclar];
                                                newSecilen[idx] = { ...newSecilen[idx], date: e.target.value };
                                                setSecilenMaclar(newSecilen);
                                            }}
                                            className="bg-slate-900 border border-cyan-500/40 focus:border-cyan-400 text-cyan-300 text-[9.5px] px-1.5 py-1 rounded outline-none font-bold flex-1 min-w-0 cursor-pointer"
                                        >
                                            {cardDateOptions.map((d: any) => {
                                                const dayLbl = getShortDayTr(String(d));
                                                return (
                                                    <option key={`cdate-${idx}-${d}`} value={d}>
                                                        {d}{dayLbl ? ` (${dayLbl})` : ''}
                                                    </option>
                                                );
                                            })}
                                        </select>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                const newSecilen = [...secilenMaclar];
                                                newSecilen[idx] = {
                                                    ...newSecilen[idx],
                                                    date: shiftCardDate(mac.date || currentWeekDates[0] || '', 1)
                                                };
                                                setSecilenMaclar(newSecilen);
                                            }}
                                            title="1 Gün İleri Al"
                                            className="px-1.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 text-[9px] font-black cursor-pointer shrink-0"
                                        >
                                            ▶
                                        </button>

                                        <input
                                            type="time"
                                            value={mac.time || '20:00'}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                                const newSecilen = [...secilenMaclar];
                                                newSecilen[idx] = { ...newSecilen[idx], time: e.target.value };
                                                setSecilenMaclar(newSecilen);
                                            }}
                                            className="bg-slate-900 border border-amber-500/40 focus:border-amber-400 text-amber-300 text-[9.5px] px-1.5 py-0.5 rounded outline-none font-bold w-[68px] shrink-0 cursor-pointer"
                                        />
                                    </div>

                                    <div className="flex items-center gap-2 pl-7">
                                        <select
                                            value={mac.category}
                                            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                                                const newSecilen = [...secilenMaclar];
                                                newSecilen[idx] = { ...newSecilen[idx], category: e.target.value };
                                                setSecilenMaclar(newSecilen);
                                            }}
                                            className={`bg-slate-900 border text-[9.5px] px-2 py-1 rounded outline-none font-bold flex-1 cursor-pointer ${mac.category ? 'border-emerald-500/50 text-emerald-400' : 'border-rose-500/50 text-rose-400'}`}
                                        >
                                            <option value="">-- KATEGORİ SEÇ (ZORUNLU) --</option>
                                            {allKnownCats.map((c: any) => (
                                                <option key={`hedef-${idx}-${c}`} value={c}>{c}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <button
                        type="button"
                        onClick={bulteniPatlat}
                        disabled={isPublishing}
                        className={`w-full py-3.5 rounded-xl font-black text-sm tracking-widest uppercase transition-all flex justify-center items-center gap-2 ${
                            secilenMaclar.filter((m: any) => m !== null).length === 24 && !isPublishing
                                ? 'bg-gradient-to-r from-rose-600 to-red-600 text-white shadow-[0_0_20px_rgba(225,29,72,0.6)] hover:scale-[1.02] active:scale-95 cursor-pointer'
                                : 'bg-slate-800 text-slate-400 border border-slate-700 hover:border-slate-500 cursor-pointer'
                        }`}
                    >
                        {isPublishing ? 'MÜHÜRLENİYOR...' : '🚀 PATLAT VE KAYDET'}
                    </button>
                </div>
             </div>
          </div>
          );
        })()}

        {activeTab === 'players' && userRole === 'master' && (
          <div className="animate-fade-in">
            <div className="flex flex-col sm:flex-row justify-between items-center mb-6 gap-4 border-b border-slate-800 pb-4">
              <div className="text-center sm:text-left">
                <h1 className="text-2xl font-black text-fuchsia-400 tracking-tight flex items-center justify-center sm:justify-start gap-3 uppercase">
                  <span className="text-3xl">👥</span> YARIŞMACI YÖNETİMİ
                </h1>
                <p className="text-slate-400 text-sm mt-1">
                  Buradan eklediğiniz veya sildiğiniz yarışmacılar listelere anında yansır.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl h-fit">
                 <div className="flex items-center justify-between mb-6 border-b border-slate-800 pb-4">
                    <h2 className="text-lg font-black text-fuchsia-400 flex items-center gap-2">
                       <span className="text-xl">➕</span> YENİ ASLAN PARÇASI EKLE
                    </h2>
                 </div>

                 <form onSubmit={handleAddNewPlayer} className="flex flex-col gap-5">
                    <div>
                       <label className="block text-xs font-bold text-slate-400 tracking-widest mb-1.5 ml-1">6 HANELİ YARIŞMACI ID</label>
                       <input 
                         type="text" 
                         value={newPlayerId} 
                         onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewPlayerId(e.target.value)} 
                         placeholder="Örn: 262888"
                         maxLength={6}
                         className="w-full bg-slate-950 border border-slate-700 text-slate-200 px-4 py-3 rounded-xl outline-none focus:border-fuchsia-500 font-black tracking-widest shadow-inner placeholder:text-slate-600"
                       />
                    </div>
                    <div>
                       <label className="block text-xs font-bold text-slate-400 tracking-widest mb-1.5 ml-1">İSİM SOYİSİM</label>
                       <input 
                         type="text" 
                         value={newPlayerName} 
                         onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewPlayerName(e.target.value)} 
                         placeholder="Örn: SİNAN ENGİN"
                         className="w-full bg-slate-950 border border-slate-700 text-slate-200 px-4 py-3 rounded-xl outline-none focus:border-fuchsia-500 font-black tracking-widest uppercase shadow-inner placeholder:text-slate-600"
                       />
                    </div>
                    <div>
                       <label className="block text-xs font-bold text-slate-400 tracking-widest mb-1.5 ml-1">GİRİŞ ŞİFRESİ</label>
                       <input 
                         type="text" 
                         value={newPlayerPass} 
                         onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewPlayerPass(e.target.value)} 
                         placeholder="Örn: 19030"
                         className="w-full bg-slate-950 border border-slate-700 text-amber-400 px-4 py-3 rounded-xl outline-none focus:border-fuchsia-500 font-black tracking-widest shadow-inner placeholder:text-slate-600"
                       />
                    </div>

                    <button 
                      type="submit" 
                      disabled={isPlayerLoading}
                      className="mt-4 bg-fuchsia-600 hover:bg-fuchsia-500 disabled:bg-slate-700 text-white font-black tracking-widest py-4 rounded-xl transition-all shadow-[0_0_15px_rgba(192,38,211,0.4)] flex justify-center items-center gap-2"
                    >
                      {isPlayerLoading ? 'KAYDEDİLİYOR...' : 'SİSTEME KAYDET VE DAHİL ET'}
                    </button>
                 </form>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
                 <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-4">
                    <h2 className="text-lg font-black text-rose-500 flex items-center gap-2">
                       <span className="text-xl">⚖️</span> DİSİPLİN KURULU (TÜM LİSTE)
                    </h2>
                    <span className="bg-slate-950 text-slate-400 px-3 py-1 rounded-lg text-xs font-bold border border-slate-800">
                       {dbPlayersList.length + Object.keys(staticPlayersList).length} Toplam Aktif
                    </span>
                 </div>

                 <div className="flex flex-col gap-2 max-h-[500px] overflow-y-auto custom-scrollbar pr-2">
                    {dbPlayersList.map((p: any) => (
                      <div key={`dyn-${p.id}`} className="bg-slate-950/80 border border-slate-800 p-3 rounded-xl flex justify-between items-center group hover:border-slate-600 transition-colors">
                         <div className="flex flex-col">
                            <span className="font-black text-fuchsia-400 text-sm uppercase tracking-wide flex items-center gap-2">
                               {p.name} <span className="text-[8px] bg-fuchsia-950/50 border border-fuchsia-500/30 px-1.5 py-0.5 rounded text-fuchsia-300">YENİ</span>
                            </span>
                            <span className="text-[10px] font-bold text-slate-500 tracking-widest mt-0.5">ID: {p.username} | ŞİFRE: {p.password}</span>
                         </div>
                         <button 
                           onClick={() => handleBanishPlayer(p.username, p.name)}
                           className="bg-rose-950/80 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-900/50 hover:border-rose-500 px-3 py-1.5 rounded-lg text-[10px] font-black tracking-widest transition-all shadow-[0_0_10px_rgba(225,29,72,0.1)] hover:shadow-[0_0_15px_rgba(225,29,72,0.4)]"
                         >
                           ❌ İHRAÇ ET
                         </button>
                      </div>
                    ))}

                    {Object.keys(staticPlayersList).map((id: string) => (
                      <div key={`static-${id}`} className="bg-slate-950/50 border border-slate-800 p-3 rounded-xl flex justify-between items-center group hover:border-slate-600 transition-colors">
                         <div className="flex flex-col">
                            <span className="font-black text-slate-300 text-sm uppercase tracking-wide">{staticPlayersList[id]}</span>
                            <span className="text-[10px] font-bold text-slate-500 tracking-widest mt-0.5">ID: {id}</span>
                         </div>
                         <button 
                           onClick={() => handleBanishPlayer(id, staticPlayersList[id])}
                           className="bg-rose-950/80 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-900/50 hover:border-rose-500 px-3 py-1.5 rounded-lg text-[10px] font-black tracking-widest transition-all shadow-[0_0_10px_rgba(225,29,72,0.1)] hover:shadow-[0_0_15px_rgba(225,29,72,0.4)] opacity-80 hover:opacity-100"
                         >
                           ❌ İHRAÇ ET
                         </button>
                      </div>
                    ))}
                 </div>
              </div>

            </div>
          </div>
        )}

        {activeTab === 'visitors' && userRole === 'master' && (
          <OnlineVisitorsAdminModule />
        )}
{activeTab === 'siren' && userRole === 'master' && (
          <AdminSirenStudio playersMap={mergedPlayers} />
        )}
      </div>
    </div>
  );
}