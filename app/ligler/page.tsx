'use client';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  PORTAL_SESSION_EVENT,
  readPortalSession,
  PortalSession
} from '@/components/PortalAuthGate';

// ŞİMDİLİK SADECE ÖNDER ASLAN GÖRÜR; HERKESE AÇMAK İÇİN true YAPMAN YETERLİ
const HERKESE_ACIK = false;

const LEAGUES_CONFIG = [
  { id: '203', name: 'Süper Lig', country: 'Türkiye', flag: '🇹🇷' },
  { id: '204', name: '1. Lig', country: 'Türkiye', flag: '🇹🇷' },
  { id: '39', name: 'Premier League', country: 'İngiltere', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  { id: '140', name: 'La Liga', country: 'İspanya', flag: '🇪🇸' },
  { id: '135', name: 'Serie A', country: 'İtalya', flag: '🇮🇹' },
  { id: '78', name: 'Bundesliga', country: 'Almanya', flag: '🇩🇪' },
  { id: '61', name: 'Ligue 1', country: 'Fransa', flag: '🇫🇷' }
] as const;

const LIVE_SET = new Set(['1H', '2H', 'HT', 'ET', 'BT', 'P', 'LIVE']);
const FINISHED_SET = new Set(['FT', 'AET', 'PEN']);

interface SubStats {
  played: number;
  win: number;
  draw: number;
  lose: number;
  goalsFor: number;
  goalsAgainst: number;
}

interface StandingRow {
  rank: number;
  teamId: number;
  teamName: string;
  teamLogo: string;
  description: string;
  played: number;
  win: number;
  draw: number;
  lose: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  form: string;
  homeStats: SubStats;
  awayStats: SubStats;
}

interface SeasonFixture {
  id: number;
  date: string;
  timestamp: number;
  venueName: string;
  venueCity: string;
  referee: string;
  statusShort: string;
  elapsed: number | null;
  extra: number | null;
  week: number;
  roundLabel: string;
  homeId: number;
  homeName: string;
  homeLogo: string;
  homeGoals: number | null;
  awayId: number;
  awayName: string;
  awayLogo: string;
  awayGoals: number | null;
  htHome: number | null;
  htAway: number | null;
}

interface PlayerStatRow {
  rank: number;
  playerId: number;
  playerName: string;
  playerPhoto: string;
  nationality: string;
  age: number | null;
  position: string;
  teamId: number;
  teamName: string;
  teamLogo: string;
  appearances: number;
  minutes: number;
  goals: number;
  assists: number;
  contributions: number;
  penalties: number;
  yellowCards: number;
  redCards: number;
  rating: string | null;
}

interface PlayerStatsBundle {
  topScorers: PlayerStatRow[];
  topAssists: PlayerStatRow[];
  topContributions: PlayerStatRow[];
  topYellowCards: PlayerStatRow[];
  topRedCards: PlayerStatRow[];
}

interface MatchDetailData {
  id: number;
  date: string;
  timestamp: number;
  referee: string;
  venueName: string;
  venueCity: string;
  statusShort: string;
  statusLong: string;
  elapsed: number | null;
  extraTime: number | null;
  week: number;
  leagueName: string;
  leagueLogo: string;
  homeTeam: { id: number; name: string; logo: string };
  awayTeam: { id: number; name: string; logo: string };
  goalsHome: number | null;
  goalsAway: number | null;
  htHome: number | null;
  htAway: number | null;
  events: {
    elapsed: number;
    extra: number | null;
    teamId: number;
    teamName: string;
    playerName: string;
    assistName: string;
    type: string;
    detail: string;
    comments: string;
  }[];
  statistics: {
    teamId: number;
    teamName: string;
    items: { type: string; value: any }[];
  }[];
  lineups: {
    teamId: number;
    teamName: string;
    teamLogo: string;
    formation: string;
    coachName: string;
    startXI: { id: number; name: string; number: number | string; pos: string }[];
    substitutes: { id: number; name: string; number: number | string; pos: string }[];
  }[];
}

const EMPTY_PLAYER_STATS: PlayerStatsBundle = {
  topScorers: [],
  topAssists: [],
  topContributions: [],
  topYellowCards: [],
  topRedCards: []
};

const STAT_TR_MAP: Record<string, string> = {
  'Ball Possession': 'Topla Oynama',
  'Shots on Goal': 'İsabetli Şut',
  'Shots off Goal': 'İsabetsiz Şut',
  'Total Shots': 'Toplam Şut',
  'Blocked Shots': 'Engellenen Şut',
  'Shots insidebox': 'Ceza Sahası İçi Şut',
  'Shots outsidebox': 'Ceza Sahası Dışı Şut',
  'Corner Kicks': 'Korner',
  Offsides: 'Ofsayt',
  Fouls: 'Faul',
  'Yellow Cards': 'Sarı Kart',
  'Red Cards': 'Kırmızı Kart',
  'Goalkeeper Saves': 'Kaleci Kurtarışı',
  'Total passes': 'Toplam Pas',
  'Passes accurate': 'İsabetli Pas',
  'Passes %': 'Pas İsabeti (%)',
  expected_goals: 'Gol Beklentisi (xG)'
};

function formatTrDateTime(isoOrDate: string) {
  if (!isoOrDate) return { dayText: '', timeText: '' };
  const d = new Date(isoOrDate);
  if (isNaN(d.getTime())) return { dayText: isoOrDate, timeText: '' };
  const dayText = d.toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: 'short',
    weekday: 'short',
    timeZone: 'Europe/Istanbul'
  });
  const timeText = d.toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul'
  });
  return { dayText, timeText };
}

function getStatusDisplay(f: {
  statusShort: string;
  elapsed: number | null;
  extra?: number | null;
  date: string;
}) {
  const st = f.statusShort;
  if (st === 'HT') return { text: 'İY', isLive: true, isFin: false };
  if (LIVE_SET.has(st)) {
    const min = f.elapsed ? (f.extra ? `${f.elapsed}+${f.extra}'` : `${f.elapsed}'`) : 'CANLI';
    return { text: min, isLive: true, isFin: false };
  }
  if (FINISHED_SET.has(st)) return { text: 'MS', isLive: false, isFin: true };
  if (st === 'PST') return { text: 'ERT', isLive: false, isFin: false };
  if (st === 'CANC') return { text: 'İPT', isLive: false, isFin: false };
  const { timeText } = formatTrDateTime(f.date);
  return { text: timeText || 'NS', isLive: false, isFin: false };
}

function getZoneBadgeInfo(description: string, rank: number, totalTeams: number, leagueId: string) {
  const d = String(description || '').toLowerCase();
  if (d.includes('relegation')) {
    if (d.includes('play-off')) {
      return {
        cls: 'bg-orange-500/20 text-orange-300 border-orange-400/60',
        zone: 'Düşme Play-Out'
      };
    }
    return { cls: 'bg-rose-500/25 text-rose-300 border-rose-400/70', zone: 'Küme Düşme' };
  }
  if (d.includes('champions league')) {
    return {
      cls: 'bg-emerald-500/25 text-emerald-300 border-emerald-400/70',
      zone: 'Şampiyonlar Ligi'
    };
  }
  if (d.includes('europa league')) {
    return { cls: 'bg-sky-500/25 text-sky-300 border-sky-400/70', zone: 'Avrupa Ligi' };
  }
  if (d.includes('conference league')) {
    return { cls: 'bg-amber-500/25 text-amber-300 border-amber-400/70', zone: 'Konferans Ligi' };
  }
  if (d.includes('promotion')) {
    if (d.includes('play-off')) {
      return { cls: 'bg-cyan-500/25 text-cyan-300 border-cyan-400/70', zone: 'Yükselme Play-Off' };
    }
    return {
      cls: 'bg-emerald-500/25 text-emerald-300 border-emerald-400/70',
      zone: 'Üst Lige Doğrudan Yükselme'
    };
  }

  // API description boş gelirse yedek standart sıra renklendirmesi
  if (leagueId === '204') {
    if (rank <= 2) return { cls: 'bg-emerald-500/25 text-emerald-300 border-emerald-400/70', zone: 'Süper Lig' };
    if (rank <= 7) return { cls: 'bg-cyan-500/25 text-cyan-300 border-cyan-400/70', zone: 'Play-Off' };
    if (rank > totalTeams - 4) return { cls: 'bg-rose-500/25 text-rose-300 border-rose-400/70', zone: 'Küme Düşme' };
  } else {
    if (rank <= 2) return { cls: 'bg-emerald-500/25 text-emerald-300 border-emerald-400/70', zone: 'Şampiyonlar Ligi' };
    if (rank === 3) return { cls: 'bg-sky-500/25 text-sky-300 border-sky-400/70', zone: 'Avrupa Ligi' };
    if (rank === 4) return { cls: 'bg-amber-500/25 text-amber-300 border-amber-400/70', zone: 'Konferans Ligi' };
    if (rank > totalTeams - 3) return { cls: 'bg-rose-500/25 text-rose-300 border-rose-400/70', zone: 'Küme Düşme' };
  }

  return { cls: 'bg-slate-900 text-slate-300 border-slate-700', zone: '' };
}

export default function LiglerMerkeziPage() {
  const [session, setSession] = useState<PortalSession | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(false);

  const [selectedLeagueId, setSelectedLeagueId] = useState<string>('203');
  const [mainViewTab, setMainViewTab] = useState<'STANDINGS' | 'PLAYERS' | 'LEAGUE_STATS'>('STANDINGS');
  const [playerLeaderTab, setPlayerLeaderTab] = useState<'GOALS' | 'ASSISTS' | 'CONTRIB' | 'CARDS'>('GOALS');

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [leagueTitle, setLeagueTitle] = useState<string>('Süper Lig');
  const [leagueLogo, setLeagueLogo] = useState<string>('');
  const [rawTable, setRawTable] = useState<StandingRow[]>([]);
  const [fixtures, setFixtures] = useState<SeasonFixture[]>([]);
  const [playerStats, setPlayerStats] = useState<PlayerStatsBundle>(EMPTY_PLAYER_STATS);

  const [selectedWeek, setSelectedWeek] = useState<number>(14);
  const [totalWeeks, setTotalWeeks] = useState<number>(34);
  const [hasLiveMatch, setHasLiveMatch] = useState<boolean>(false);
  const [lastUpdatedText, setLastUpdatedText] = useState<string>('');
  const [remainingQuota, setRemainingQuota] = useState<number | null>(null);

  const [tableScope, setTableScope] = useState<'ALL' | 'HOME' | 'AWAY'>('ALL');
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [teamFilterMode, setTeamFilterMode] = useState<'ALL' | 'PLAYED' | 'UPCOMING'>('ALL');

  const [activeMatchId, setActiveMatchId] = useState<number | null>(null);
  const [matchDetail, setMatchDetail] = useState<MatchDetailData | null>(null);
  const [matchDetailLoading, setMatchDetailLoading] = useState<boolean>(false);
  const [matchModalTab, setMatchModalTab] = useState<'EVENTS' | 'STATS' | 'LINEUPS'>('EVENTS');

  useEffect(() => {
    const syncSession = () => {
      setSession(readPortalSession());
      setAuthChecked(true);
    };
    syncSession();
    window.addEventListener(PORTAL_SESSION_EVENT, syncSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener(PORTAL_SESSION_EVENT, syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  const isOnderAslan = Boolean(
    session &&
      session.role === 'player' &&
      String(session.name || '')
        .toLocaleUpperCase('tr-TR')
        .includes('ÖNDER ASLAN')
  );

  const canViewPage = HERKESE_ACIK || isOnderAslan;

  const fetchLeagueHub = async (leagueIdToLoad: string, isInitialLoad = false, force = false) => {
    if (isInitialLoad) setLoading(true);
    else setRefreshing(true);

    try {
      const url = `/api/lig-tablosu?league=${leagueIdToLoad}&season=2026${force ? '&force=1' : ''}`;
      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json();

      if (data?.error) {
        setErrorMsg(data.error);
      } else {
        setErrorMsg('');
        setLeagueTitle(data.leagueName || 'Lig');
        setLeagueLogo(data.leagueLogo || '');
        setRawTable(Array.isArray(data.table) ? data.table : []);
        setFixtures(Array.isArray(data.fixtures) ? data.fixtures : []);
        setPlayerStats(data.playerStats || EMPTY_PLAYER_STATS);
        setTotalWeeks(Number(data.totalWeeks || 34));
        setHasLiveMatch(Boolean(data.hasLiveMatch));

        if (data.remainingQuota !== undefined && data.remainingQuota !== null) {
          setRemainingQuota(Number(data.remainingQuota));
        }
        if (isInitialLoad && data.currentWeek) {
          setSelectedWeek(Number(data.currentWeek));
        }
        const nowTr = new Date().toLocaleTimeString('tr-TR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        });
        setLastUpdatedText(nowTr);
      }
    } catch (e: any) {
      if (isInitialLoad) setErrorMsg(e?.message || 'Bağlantı hatası');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Lig değiştiğinde yeni ligin tüm verilerini ve aktif haftasını yükle
  useEffect(() => {
    if (!authChecked || !canViewPage) {
      setLoading(false);
      return;
    }
    setSelectedTeamId(null);
    setActiveMatchId(null);
    fetchLeagueHub(selectedLeagueId, true, false);
  }, [authChecked, canViewPage, selectedLeagueId]);

  // Canlı maç varsa 60 saniyede bir, yoksa 3 dakikada bir F5'siz otomatik yenile
  useEffect(() => {
    if (!authChecked || !canViewPage) return;
    const intervalMs = hasLiveMatch ? 60_000 : 180_000;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      fetchLeagueHub(selectedLeagueId, false, false);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [authChecked, canViewPage, selectedLeagueId, hasLiveMatch]);

  // Tıklanan maçın canlı kart detayı
  useEffect(() => {
    if (!activeMatchId) {
      setMatchDetail(null);
      return;
    }

    let cancelled = false;
    const loadDetail = async (showSpinner: boolean) => {
      if (showSpinner) setMatchDetailLoading(true);
      try {
        const res = await fetch(`/api/lig-tablosu?fixtureId=${activeMatchId}`, {
          cache: 'no-store'
        });
        const data = await res.json();
        if (!cancelled && !data?.error) {
          setMatchDetail(data);
          if (data.remainingQuota !== undefined && data.remainingQuota !== null) {
            setRemainingQuota(Number(data.remainingQuota));
          }
        }
      } catch {}
      if (!cancelled && showSpinner) setMatchDetailLoading(false);
    };

    loadDetail(true);

    const targetFix = fixtures.find((f) => f.id === activeMatchId);
    const isTargetLive = targetFix ? LIVE_SET.has(targetFix.statusShort) : false;
    const detailTimer = isTargetLive ? setInterval(() => loadDetail(false), 45_000) : null;

    return () => {
      cancelled = true;
      if (detailTimer) clearInterval(detailTimer);
    };
  }, [activeMatchId, fixtures]);

  // CANLI PUAN DURUMU HESAPLAYICI (GENEL / İÇ SAHA / DEPLASMAN)
  const computedStandings = useMemo(() => {
    const liveByTeam = new Map<
      number,
      { fixture: SeasonFixture; gf: number; ga: number; isHome: boolean; label: string }
    >();

    fixtures.forEach((f) => {
      if (!LIVE_SET.has(f.statusShort)) return;
      const hg = Number(f.homeGoals ?? 0);
      const ag = Number(f.awayGoals ?? 0);
      const disp = getStatusDisplay(f);
      liveByTeam.set(f.homeId, {
        fixture: f,
        gf: hg,
        ga: ag,
        isHome: true,
        label: `${disp.text} ${hg}-${ag}`
      });
      liveByTeam.set(f.awayId, {
        fixture: f,
        gf: ag,
        ga: hg,
        isHome: false,
        label: `${disp.text} ${hg}-${ag}`
      });
    });

    const rows = rawTable.map((r) => {
      const teamFinished = fixtures.filter(
        (f) => FINISHED_SET.has(f.statusShort) && (f.homeId === r.teamId || f.awayId === r.teamId)
      );

      let basePlayed = r.played;
      let baseW = r.win;
      let baseD = r.draw;
      let baseL = r.lose;
      let baseGF = r.goalsFor;
      let baseGA = r.goalsAgainst;

      if (tableScope === 'HOME') {
        basePlayed = r.homeStats.played;
        baseW = r.homeStats.win;
        baseD = r.homeStats.draw;
        baseL = r.homeStats.lose;
        baseGF = r.homeStats.goalsFor;
        baseGA = r.homeStats.goalsAgainst;
      } else if (tableScope === 'AWAY') {
        basePlayed = r.awayStats.played;
        baseW = r.awayStats.win;
        baseD = r.awayStats.draw;
        baseL = r.awayStats.lose;
        baseGF = r.awayStats.goalsFor;
        baseGA = r.awayStats.goalsAgainst;
      } else if (teamFinished.length > r.played) {
        basePlayed = 0;
        baseW = 0;
        baseD = 0;
        baseL = 0;
        baseGF = 0;
        baseGA = 0;
        teamFinished.forEach((m) => {
          const isH = m.homeId === r.teamId;
          const gf = Number(isH ? m.homeGoals ?? 0 : m.awayGoals ?? 0);
          const ga = Number(isH ? m.awayGoals ?? 0 : m.homeGoals ?? 0);
          basePlayed += 1;
          baseGF += gf;
          baseGA += ga;
          if (gf > ga) baseW += 1;
          else if (gf === ga) baseD += 1;
          else baseL += 1;
        });
      }

      const recent5 = teamFinished.slice(-5).map((m) => {
        const isH = m.homeId === r.teamId;
        const gf = Number(isH ? m.homeGoals ?? 0 : m.awayGoals ?? 0);
        const ga = Number(isH ? m.awayGoals ?? 0 : m.homeGoals ?? 0);
        return gf > ga ? 'W' : gf === ga ? 'D' : 'L';
      });

      const liveInfo = liveByTeam.get(r.teamId);
      const applyLive =
        liveInfo &&
        (tableScope === 'ALL' ||
          (tableScope === 'HOME' && liveInfo.isHome) ||
          (tableScope === 'AWAY' && !liveInfo.isHome));

      let played = basePlayed;
      let win = baseW;
      let draw = baseD;
      let lose = baseL;
      let gf = baseGF;
      let ga = baseGA;

      if (applyLive && liveInfo) {
        played += 1;
        gf += liveInfo.gf;
        ga += liveInfo.ga;
        if (liveInfo.gf > liveInfo.ga) win += 1;
        else if (liveInfo.gf === liveInfo.ga) draw += 1;
        else lose += 1;
      }

      const gd = gf - ga;
      const pts =
        tableScope === 'ALL' && !applyLive && teamFinished.length <= r.played
          ? r.points
          : win * 3 + draw;

      return {
        ...r,
        officialRank: r.rank,
        played,
        win,
        draw,
        lose,
        goalsFor: gf,
        goalsAgainst: ga,
        goalDiff: gd,
        points: pts,
        recentForm: recent5.length > 0 ? recent5 : (r.form || '').split('').slice(-5),
        liveMatch: applyLive ? liveInfo : null
      };
    });

    rows.sort(
      (a, b) =>
        b.points - a.points ||
        b.goalDiff - a.goalDiff ||
        b.goalsFor - a.goalsFor ||
        a.officialRank - b.officialRank
    );

    return rows.map((item, idx) => ({
      ...item,
      displayRank: idx + 1,
      rankDelta: tableScope === 'ALL' ? item.officialRank - (idx + 1) : 0
    }));
  }, [rawTable, fixtures, tableScope]);

  // LİG & TAKIM GENEL İSTATİSTİKLERİ HESAPLAYICI
  const leagueAnalytics = useMemo(() => {
    const completed = fixtures.filter((f) => FINISHED_SET.has(f.statusShort));
    const playedCount = completed.length;
    let totalGoals = 0;
    let homeWins = 0;
    let draws = 0;
    let awayWins = 0;

    completed.forEach((m) => {
      const hg = Number(m.homeGoals ?? 0);
      const ag = Number(m.awayGoals ?? 0);
      totalGoals += hg + ag;
      if (hg > ag) homeWins += 1;
      else if (hg === ag) draws += 1;
      else awayWins += 1;
    });

    const avgGoals = playedCount > 0 ? (totalGoals / playedCount).toFixed(2) : '0.00';
    const homeWinPct = playedCount > 0 ? Math.round((homeWins / playedCount) * 100) : 0;
    const drawPct = playedCount > 0 ? Math.round((draws / playedCount) * 100) : 0;
    const awayWinPct = playedCount > 0 ? Math.round((awayWins / playedCount) * 100) : 0;

    const bestAttack = [...computedStandings]
      .sort((a, b) => b.goalsFor - a.goalsFor || b.points - a.points)
      .slice(0, 6);

    const bestDefense = [...computedStandings]
      .filter((t) => t.played > 0)
      .sort((a, b) => a.goalsAgainst - b.goalsAgainst || b.points - a.points)
      .slice(0, 6);

    const highestScoringMatches = [...completed]
      .sort((a, b) => {
        const totB = Number(b.homeGoals ?? 0) + Number(b.awayGoals ?? 0);
        const totA = Number(a.homeGoals ?? 0) + Number(a.awayGoals ?? 0);
        const diffB = Math.abs(Number(b.homeGoals ?? 0) - Number(b.awayGoals ?? 0));
        const diffA = Math.abs(Number(a.homeGoals ?? 0) - Number(a.awayGoals ?? 0));
        return totB - totA || diffB - diffA || b.timestamp - a.timestamp;
      })
      .slice(0, 6);

    return {
      totalScheduled: fixtures.length,
      playedCount,
      totalGoals,
      avgGoals,
      homeWins,
      draws,
      awayWins,
      homeWinPct,
      drawPct,
      awayWinPct,
      bestAttack,
      bestDefense,
      highestScoringMatches
    };
  }, [fixtures, computedStandings]);

  const liveFixturesNow = useMemo(
    () => fixtures.filter((f) => LIVE_SET.has(f.statusShort)),
    [fixtures]
  );

  const weekFixtures = useMemo(
    () => fixtures.filter((f) => f.week === selectedWeek),
    [fixtures, selectedWeek]
  );

  const selectedTeamInfo = useMemo(() => {
    if (!selectedTeamId) return null;
    const row = computedStandings.find((r) => r.teamId === selectedTeamId) || null;
    const allTeamMatches = fixtures
      .filter((f) => f.homeId === selectedTeamId || f.awayId === selectedTeamId)
      .sort((a, b) => a.week - b.week || a.timestamp - b.timestamp);

    const playedMatches = allTeamMatches.filter(
      (f) => FINISHED_SET.has(f.statusShort) || LIVE_SET.has(f.statusShort)
    );
    const upcomingMatches = allTeamMatches.filter(
      (f) => !FINISHED_SET.has(f.statusShort) && !LIVE_SET.has(f.statusShort)
    );

    return {
      row,
      allTeamMatches,
      playedMatches,
      upcomingMatches
    };
  }, [selectedTeamId, computedStandings, fixtures]);

  const activeLeagueMeta =
    LEAGUES_CONFIG.find((l) => l.id === selectedLeagueId) || LEAGUES_CONFIG[0];

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#040917] text-slate-200 flex items-center justify-center p-6">
        <span className="text-xs font-black tracking-widest uppercase animate-pulse">
          Yükleniyor...
        </span>
      </div>
    );
  }

  if (!canViewPage) {
    return (
      <div className="min-h-screen bg-[#040917] text-slate-100 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-[#071126] p-6 shadow-2xl">
          <div className="text-3xl mb-2">🔒</div>
          <h1 className="text-base sm:text-lg font-black uppercase tracking-wider text-amber-300">
            Avrupa & Türkiye Canlı Ligler Merkezİ
          </h1>
          <p className="mt-2 text-xs text-slate-400 leading-relaxed">
            Bu bölüm şu an yalnızca Önder Aslan test oturumuna açıktır. Hazır olduğunda tüm yarışmacılara açılacaktır.
          </p>
          <Link
            href="/"
            className="mt-5 inline-block px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black uppercase tracking-wider"
          >
            ← Canlı Ekrana Dön
          </Link>
        </div>
      </div>
    );
  }

  const totalTeamsCount = computedStandings.length || 18;

  return (
    <div className="min-h-screen bg-[#040917] text-slate-100 px-2.5 sm:px-6 py-5 pb-20">
      <div className="max-w-7xl mx-auto flex flex-col gap-4">
        {/* 1. KATMAN: 7 BÜYÜK LİG SEÇİCİ ŞERİT */}
        <div className="rounded-2xl border border-blue-500/30 bg-[#071126] p-2.5 shadow-xl">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {LEAGUES_CONFIG.map((lg) => {
              const isActive = lg.id === selectedLeagueId;
              return (
                <button
                  key={lg.id}
                  type="button"
                  onClick={() => setSelectedLeagueId(lg.id)}
                  className={`shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 border-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.45)]'
                      : 'bg-[#040917] text-slate-300 border-slate-800 hover:border-sky-500/50 hover:text-white'
                  }`}
                >
                  <span className="text-base leading-none">{lg.flag}</span>
                  <span>{lg.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. KATMAN: SEÇİLİ LİG ÜST BİLGİ + ALT MODÜL SEKMELERİ */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#071126] px-4 py-3.5 shadow-xl">
          <div className="flex items-center gap-3 min-w-0">
            {leagueLogo && (
              <img
                src={leagueLogo}
                alt={leagueTitle}
                className="w-10 h-10 sm:w-12 sm:h-12 object-contain rounded-xl bg-white/95 p-1 shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-black tracking-widest uppercase">
                <span className="text-amber-300">ÖNDER ASLAN ÖZEL</span>
                {liveFixturesNow.length > 0 ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-400 text-emerald-300 animate-pulse">
                    🟢 {liveFixturesNow.length} MAÇ CANLI
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-sky-300">
                    1–{totalWeeks}. HAFTA • 2026–2027
                  </span>
                )}
                {remainingQuota !== null && (
                  <span className="text-slate-400">• KOTA: {remainingQuota}</span>
                )}
              </div>
              <h1 className="text-base sm:text-xl font-black uppercase tracking-wider text-white truncate mt-0.5">
                {activeLeagueMeta.flag} {leagueTitle} ({activeLeagueMeta.country})
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-[#040917] p-1 rounded-xl border border-slate-800">
              {(
                [
                  { key: 'STANDINGS', label: '📊 PUAN & FİKSTÜR' },
                  { key: 'PLAYERS', label: '👑 GOL & ASİST KRALLIĞI' },
                  { key: 'LEAGUE_STATS', label: '📈 LİG İSTATİSTİKLERİ' }
                ] as const
              ).map((vt) => (
                <button
                  key={vt.key}
                  type="button"
                  onClick={() => setMainViewTab(vt.key)}
                  className={`px-3 py-1.5 rounded-lg text-[10.5px] sm:text-xs font-black uppercase tracking-wider cursor-pointer transition-colors ${
                    mainViewTab === vt.key
                      ? 'bg-blue-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {vt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={refreshing}
              onClick={() => fetchLeagueHub(selectedLeagueId, false, true)}
              className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-[11px] font-black uppercase tracking-wider cursor-pointer"
            >
              {refreshing ? '...' : `🔄 ${lastUpdatedText || 'YENİLE'}`}
            </button>

            <Link
              href="/"
              className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-black uppercase tracking-wider text-sky-300"
            >
              ← ETML
            </Link>
          </div>
        </div>

        {/* ŞU AN SAHADA CANLI OYNANAN MAÇLAR ŞERİDİ */}
        {liveFixturesNow.length > 0 && (
          <div className="rounded-2xl border border-emerald-500/50 bg-gradient-to-r from-emerald-950/60 via-[#071126] to-emerald-950/60 p-3.5 shadow-[0_0_25px_rgba(16,185,129,0.2)]">
            <div className="text-[11px] font-black uppercase tracking-widest text-emerald-300 mb-2.5 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
              ŞU AN CANLI OYNANAN {leagueTitle.toUpperCase()} MAÇLARI (KARTA TIKLA → CANLI İNFO)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {liveFixturesNow.map((lf) => {
                const st = getStatusDisplay(lf);
                return (
                  <button
                    key={lf.id}
                    type="button"
                    onClick={() => {
                      setMatchModalTab('EVENTS');
                      setActiveMatchId(lf.id);
                    }}
                    className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/50 bg-[#040a18]/90 hover:border-amber-300 px-3 py-2.5 text-left transition-all cursor-pointer shadow-lg"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {lf.homeLogo && (
                        <img src={lf.homeLogo} alt="" className="w-6 h-6 object-contain shrink-0" />
                      )}
                      <span className="text-xs font-black text-white truncate">{lf.homeName}</span>
                    </div>
                    <div className="flex flex-col items-center shrink-0 px-2">
                      <span className="text-[10px] font-black text-emerald-400 animate-pulse">
                        {st.text}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-emerald-950 border border-emerald-400/60 text-sm font-black text-white tabular-nums">
                        {lf.homeGoals ?? 0} - {lf.awayGoals ?? 0}
                      </span>
                    </div>
                    <div className="flex items-center justify-end gap-2 min-w-0 flex-1 text-right">
                      <span className="text-xs font-black text-white truncate">{lf.awayName}</span>
                      {lf.awayLogo && (
                        <img src={lf.awayLogo} alt="" className="w-6 h-6 object-contain shrink-0" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-800 bg-[#071126] p-12 text-center text-xs font-black uppercase tracking-widest text-sky-300 animate-pulse">
            {activeLeagueMeta.flag} {activeLeagueMeta.name} puan durumu, tüm sezon fikstürü ve gol/asist krallıkları yükleniyor...
          </div>
        ) : errorMsg ? (
          <div className="rounded-2xl border border-rose-500/50 bg-rose-950/40 p-6 text-center text-xs font-bold text-rose-200">
            ❌ {errorMsg}
          </div>
        ) : (
          <>
            {/* ===================================================================== */}
            {/* GÖRÜNÜM 1: CANLI PUAN CETVELİ + TAM SEZON FİKSTÜR GEZGİNİ             */}
            {/* ===================================================================== */}
            {mainViewTab === 'STANDINGS' && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* SOL 7 SÜTUN: CANLI PUAN CETVELİ */}
                <div className="xl:col-span-7 rounded-2xl border border-slate-800 bg-[#071126] overflow-hidden shadow-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[#040a18] border-b border-slate-800">
                    <div>
                      <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">
                        CANLI PUAN CETVELİ
                      </h2>
                      <p className="text-[10px] text-sky-300/90 font-semibold mt-0.5">
                        Takıma tıklayarak tüm sezon maçlarını ve karnesini açabilirsin.
                      </p>
                    </div>

                    <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                      {(
                        [
                          { key: 'ALL', label: 'GENEL' },
                          { key: 'HOME', label: 'İÇ SAHA' },
                          { key: 'AWAY', label: 'DEPLASMAN' }
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setTableScope(item.key)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition-colors ${
                            tableScope === item.key
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse tabular-nums">
                      <thead>
                        <tr className="bg-[#050d1f] border-b border-slate-800 text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-slate-400">
                          <th className="py-2.5 px-2 w-11 text-center">#</th>
                          <th className="py-2.5 px-2">Takım</th>
                          <th className="py-2.5 px-1.5 text-center">O</th>
                          <th className="py-2.5 px-1.5 text-center text-emerald-400">G</th>
                          <th className="py-2.5 px-1.5 text-center text-slate-300">B</th>
                          <th className="py-2.5 px-1.5 text-center text-rose-400">M</th>
                          <th className="py-2.5 px-1.5 text-center hidden sm:table-cell">A</th>
                          <th className="py-2.5 px-1.5 text-center hidden sm:table-cell">Y</th>
                          <th className="py-2.5 px-1.5 text-center">AV</th>
                          <th className="py-2.5 px-2 text-center text-amber-300">P</th>
                          <th className="py-2.5 px-2 hidden md:table-cell text-center">Son 5</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 text-xs sm:text-[13px]">
                        {computedStandings.map((row) => {
                          const isGoztepe =
                            selectedLeagueId === '203' &&
                            (row.teamName.toLocaleUpperCase('tr-TR').includes('GÖZTEPE') ||
                              row.teamName.toUpperCase().includes('GOZTEPE'));
                          const isSelected = selectedTeamId === row.teamId;
                          const badge = getZoneBadgeInfo(
                            row.description,
                            row.displayRank,
                            totalTeamsCount,
                            selectedLeagueId
                          );

                          return (
                            <tr
                              key={row.teamId}
                              onClick={() => {
                                setTeamFilterMode('ALL');
                                setSelectedTeamId(row.teamId);
                              }}
                              className={`cursor-pointer transition-colors ${
                                row.liveMatch
                                  ? 'bg-emerald-950/30 hover:bg-emerald-950/50'
                                  : isSelected
                                  ? 'bg-blue-950/50'
                                  : isGoztepe
                                  ? 'bg-amber-950/20 hover:bg-amber-950/35'
                                  : 'hover:bg-blue-950/30'
                              }`}
                            >
                              <td className="py-2.5 px-2 text-center">
                                <div className="inline-flex items-center gap-0.5">
                                  <span
                                    title={badge.zone || row.description}
                                    className={`inline-flex items-center justify-center w-6 h-6 rounded-md border text-[11px] font-black ${badge.cls}`}
                                  >
                                    {row.displayRank}
                                  </span>
                                  {row.rankDelta > 0 && (
                                    <span className="text-[9px] font-black text-emerald-400">▲</span>
                                  )}
                                  {row.rankDelta < 0 && (
                                    <span className="text-[9px] font-black text-rose-400">▼</span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-2 font-black text-white">
                                <div className="flex items-center gap-2 min-w-0">
                                  {row.teamLogo && (
                                    <img
                                      src={row.teamLogo}
                                      alt={row.teamName}
                                      className="w-5 h-5 sm:w-6 sm:h-6 object-contain shrink-0"
                                      loading="lazy"
                                    />
                                  )}
                                  <span
                                    className={`truncate ${
                                      isGoztepe ? 'text-amber-300' : 'text-white'
                                    }`}
                                  >
                                    {row.teamName}
                                  </span>
                                  {row.liveMatch && (
                                    <span
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setMatchModalTab('EVENTS');
                                        setActiveMatchId(row.liveMatch!.fixture.id);
                                      }}
                                      className="shrink-0 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9.5px] font-black animate-pulse"
                                      title="Canlı maç kartını aç"
                                    >
                                      {row.liveMatch.label}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-1.5 text-center font-bold text-slate-200">
                                {row.played}
                              </td>
                              <td className="py-2.5 px-1.5 text-center font-bold text-emerald-400">
                                {row.win}
                              </td>
                              <td className="py-2.5 px-1.5 text-center font-bold text-slate-400">
                                {row.draw}
                              </td>
                              <td className="py-2.5 px-1.5 text-center font-bold text-rose-400">
                                {row.lose}
                              </td>
                              <td className="py-2.5 px-1.5 text-center text-slate-400 hidden sm:table-cell">
                                {row.goalsFor}
                              </td>
                              <td className="py-2.5 px-1.5 text-center text-slate-400 hidden sm:table-cell">
                                {row.goalsAgainst}
                              </td>
                              <td className="py-2.5 px-1.5 text-center font-bold text-sky-300">
                                {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                              </td>
                              <td className="py-2.5 px-2 text-center font-black text-amber-300 text-sm sm:text-[15px]">
                                {row.points}
                              </td>
                              <td className="py-2.5 px-2 hidden md:table-cell">
                                <div className="flex items-center justify-center gap-1">
                                  {row.recentForm.map((ch, i) => {
                                    const cls =
                                      ch === 'W'
                                        ? 'bg-emerald-600 text-white'
                                        : ch === 'D'
                                        ? 'bg-slate-600 text-white'
                                        : 'bg-rose-600 text-white';
                                    return (
                                      <span
                                        key={i}
                                        className={`w-4 h-4 rounded text-[9px] font-black flex items-center justify-center ${cls}`}
                                      >
                                        {ch === 'W' ? 'G' : ch === 'D' ? 'B' : 'M'}
                                      </span>
                                    );
                                  })}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="px-4 py-2.5 bg-[#040a18] border-t border-slate-800 flex flex-wrap items-center gap-3 text-[10px] font-bold text-slate-400">
                    {selectedLeagueId === '204' ? (
                      <>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" /> Doğrudan Süper Lig
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400 inline-block" /> Yükselme Play-Off
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" /> Küme Düşme
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" /> Şampiyonlar Ligi
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-sky-400 inline-block" /> Avrupa Ligi
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" /> Konferans Ligi
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" /> Küme Düşme
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* SAĞ 5 SÜTUN: HAFTALIK FİKSTÜR VE CANLI MAÇ KARTLARI */}
                <div className="xl:col-span-5 rounded-2xl border border-slate-800 bg-[#071126] p-4 shadow-2xl flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
                    <button
                      type="button"
                      onClick={() => setSelectedWeek((w) => Math.max(1, w - 1))}
                      disabled={selectedWeek <= 1}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-xs font-black text-sky-300 cursor-pointer"
                    >
                      ◀ Önceki
                    </button>

                    <select
                      value={selectedWeek}
                      onChange={(e) => setSelectedWeek(Number(e.target.value))}
                      className="bg-[#040a18] border border-blue-500/40 text-amber-300 font-black text-xs sm:text-sm px-3.5 py-1.5 rounded-xl outline-none cursor-pointer"
                    >
                      {Array.from({ length: totalWeeks }, (_, idx) => idx + 1).map((wk) => (
                        <option key={wk} value={wk} className="bg-[#071126] text-white">
                          {wk}. HAFTA MAÇLARI
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setSelectedWeek((w) => Math.min(totalWeeks, w + 1))}
                      disabled={selectedWeek >= totalWeeks}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-xs font-black text-sky-300 cursor-pointer"
                    >
                      Sonraki ▶
                    </button>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {weekFixtures.length === 0 ? (
                      <div className="py-8 text-center text-xs font-bold text-slate-400">
                        Bu haftaya ait maç kaydı bulunamadı.
                      </div>
                    ) : (
                      weekFixtures.map((m) => {
                        const st = getStatusDisplay(m);
                        const { dayText, timeText } = formatTrDateTime(m.date);
                        const hasScore = st.isLive || st.isFin;

                        return (
                          <div
                            key={m.id}
                            onClick={() => {
                              setMatchModalTab('EVENTS');
                              setActiveMatchId(m.id);
                            }}
                            className={`rounded-xl border p-3 transition-all cursor-pointer ${
                              st.isLive
                                ? 'bg-emerald-950/35 border-emerald-400/60 shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                                : 'bg-[#040a18] border-slate-800 hover:border-sky-500/60'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 mb-2">
                              <span>
                                📅 {dayText} • {timeText}
                              </span>
                              <span className="text-sky-400 font-black">📊 MAÇ KARTI →</span>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {m.homeLogo && (
                                  <img
                                    src={m.homeLogo}
                                    alt=""
                                    className="w-6 h-6 object-contain shrink-0"
                                    loading="lazy"
                                  />
                                )}
                                <span className="text-xs sm:text-[13px] font-black text-white truncate">
                                  {m.homeName}
                                </span>
                              </div>

                              <div className="flex flex-col items-center shrink-0 min-w-[68px]">
                                <span
                                  className={`text-[9.5px] font-black mb-0.5 ${
                                    st.isLive
                                      ? 'text-emerald-400 animate-pulse'
                                      : st.isFin
                                      ? 'text-slate-400'
                                      : 'text-sky-300'
                                  }`}
                                >
                                  {st.text}
                                </span>
                                <span
                                  className={`px-2.5 py-0.5 rounded-lg border text-xs sm:text-sm font-black tabular-nums ${
                                    st.isLive
                                      ? 'bg-emerald-950 border-emerald-400 text-white'
                                      : hasScore
                                      ? 'bg-slate-900 border-slate-700 text-amber-300'
                                      : 'bg-slate-950 border-slate-800 text-slate-300'
                                  }`}
                                >
                                  {hasScore ? `${m.homeGoals ?? 0} - ${m.awayGoals ?? 0}` : 'v'}
                                </span>
                              </div>

                              <div className="flex items-center justify-end gap-2 min-w-0 flex-1 text-right">
                                <span className="text-xs sm:text-[13px] font-black text-white truncate">
                                  {m.awayName}
                                </span>
                                {m.awayLogo && (
                                  <img
                                    src={m.awayLogo}
                                    alt=""
                                    className="w-6 h-6 object-contain shrink-0"
                                    loading="lazy"
                                  />
                                )}
                              </div>
                            </div>

                            {m.venueName && (
                              <div className="mt-2 pt-1.5 border-t border-slate-800/70 flex items-center justify-between text-[9.5px] text-slate-500 font-semibold">
                                <span className="truncate">🏟️ {m.venueName}</span>
                                {m.htHome !== null && m.htAway !== null && (
                                  <span className="shrink-0 text-slate-400">
                                    İY: {m.htHome}-{m.htAway}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ===================================================================== */}
            {/* GÖRÜNÜM 2: GOL KRALLIĞI, ASİST KRALLIĞI, G+A KATKISI VE KARTLAR       */}
            {/* ===================================================================== */}
            {mainViewTab === 'PLAYERS' && (
              <div className="flex flex-col gap-4">
                {/* ÜST 3 ÖZET LİDER KARTI */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {[
                    {
                      label: '⚽ GOL KRALI LİDERİ',
                      player: playerStats.topScorers[0],
                      statText: playerStats.topScorers[0]
                        ? `${playerStats.topScorers[0].goals} GOL`
                        : '-',
                      subText: playerStats.topScorers[0]
                        ? `${playerStats.topScorers[0].appearances} Maç • ${playerStats.topScorers[0].penalties} Penaltı`
                        : '',
                      border: 'border-emerald-500/45'
                    },
                    {
                      label: '🎯 ASİST KRALI LİDERİ',
                      player: playerStats.topAssists[0],
                      statText: playerStats.topAssists[0]
                        ? `${playerStats.topAssists[0].assists} ASİST`
                        : '-',
                      subText: playerStats.topAssists[0]
                        ? `${playerStats.topAssists[0].appearances} Maç • ${playerStats.topAssists[0].goals} Gol`
                        : '',
                      border: 'border-sky-500/45'
                    },
                    {
                      label: '🔥 EN ÇOK SKOR KATKISI (G+A)',
                      player: playerStats.topContributions[0],
                      statText: playerStats.topContributions[0]
                        ? `${playerStats.topContributions[0].contributions} KATKI`
                        : '-',
                      subText: playerStats.topContributions[0]
                        ? `${playerStats.topContributions[0].goals} Gol + ${playerStats.topContributions[0].assists} Asist`
                        : '',
                      border: 'border-amber-500/45'
                    }
                  ].map((card, i) => (
                    <div
                      key={i}
                      className={`rounded-2xl border ${card.border} bg-[#071126] p-4 flex items-center justify-between gap-3 shadow-xl`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {card.player?.playerPhoto ? (
                          <img
                            src={card.player.playerPhoto}
                            alt=""
                            className="w-14 h-14 rounded-full object-cover border-2 border-white/20 shrink-0 bg-slate-900"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center text-xl shrink-0">
                            👤
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                            {card.label}
                          </div>
                          <div className="text-sm sm:text-base font-black text-white truncate mt-0.5">
                            {card.player?.playerName || 'Veri Yok'}
                          </div>
                          {card.player && (
                            <div
                              onClick={() =>
                                card.player.teamId && setSelectedTeamId(card.player.teamId)
                              }
                              className="flex items-center gap-1.5 text-[11px] font-bold text-sky-300 cursor-pointer hover:underline mt-0.5"
                            >
                              {card.player.teamLogo && (
                                <img
                                  src={card.player.teamLogo}
                                  alt=""
                                  className="w-4 h-4 object-contain"
                                />
                              )}
                              <span className="truncate">{card.player.teamName}</span>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-base sm:text-lg font-black text-amber-300 tabular-nums">
                          {card.statText}
                        </div>
                        <div className="text-[10px] font-bold text-slate-400">{card.subText}</div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* ALT KRALLIK KATEGORİ SEÇİCİ */}
                <div className="rounded-2xl border border-slate-800 bg-[#071126] overflow-hidden shadow-2xl">
                  <div className="px-4 py-3 bg-[#040a18] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { key: 'GOALS', label: '⚽ GOL KRALLIĞI' },
                          { key: 'ASSISTS', label: '🎯 ASİST KRALLIĞI' },
                          { key: 'CONTRIB', label: '🔥 GOL + ASİST KATKISI' },
                          { key: 'CARDS', label: '🟨🟥 KART İSTATİSTİKLERİ' }
                        ] as const
                      ).map((pt) => (
                        <button
                          key={pt.key}
                          type="button"
                          onClick={() => setPlayerLeaderTab(pt.key)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider border cursor-pointer transition-colors ${
                            playerLeaderTab === pt.key
                              ? 'bg-amber-500 text-slate-950 border-amber-200'
                              : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-white'
                          }`}
                        >
                          {pt.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-[10.5px] font-bold text-slate-400">
                      Kulüp adına tıklayarak takım fikstürünü açabilirsin
                    </span>
                  </div>

                  {playerLeaderTab !== 'CARDS' ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse tabular-nums">
                        <thead>
                          <tr className="bg-[#050d1f] border-b border-slate-800 text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-slate-400">
                            <th className="py-3 px-2.5 w-12 text-center">#</th>
                            <th className="py-3 px-2.5">Futbolcu</th>
                            <th className="py-3 px-2.5">Kulüp</th>
                            <th className="py-3 px-2 text-center">Maç</th>
                            <th className="py-3 px-2 text-center hidden sm:table-cell">Dakika</th>
                            <th className="py-3 px-2 text-center text-emerald-400">Gol</th>
                            <th className="py-3 px-2 text-center hidden md:table-cell">Penaltı</th>
                            <th className="py-3 px-2 text-center text-sky-400">Asist</th>
                            <th className="py-3 px-2 text-center text-amber-300">G+A</th>
                            <th className="py-3 px-2.5 text-center hidden lg:table-cell">Reyting</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70 text-xs sm:text-[13px]">
                          {(playerLeaderTab === 'GOALS'
                            ? playerStats.topScorers
                            : playerLeaderTab === 'ASSISTS'
                            ? playerStats.topAssists
                            : playerStats.topContributions
                          ).map((p, idx) => (
                            <tr
                              key={`${p.playerId}-${idx}`}
                              className="hover:bg-blue-950/30 transition-colors"
                            >
                              <td className="py-2.5 px-2.5 text-center">
                                <span
                                  className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-[11px] font-black border ${
                                    idx === 0
                                      ? 'bg-amber-500/25 text-amber-300 border-amber-400'
                                      : idx < 3
                                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60'
                                      : 'bg-slate-900 text-slate-400 border-slate-700'
                                  }`}
                                >
                                  {idx + 1}
                                </span>
                              </td>
                              <td className="py-2.5 px-2.5">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {p.playerPhoto && (
                                    <img
                                      src={p.playerPhoto}
                                      alt=""
                                      className="w-8 h-8 rounded-full object-cover bg-slate-900 border border-slate-700 shrink-0"
                                      loading="lazy"
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <div className="font-black text-white truncate">
                                      {p.playerName}
                                    </div>
                                    <div className="text-[10px] text-slate-400 font-semibold">
                                      {p.nationality}
                                      {p.age ? ` • ${p.age} yaş` : ''}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-2.5">
                                <button
                                  type="button"
                                  onClick={() => p.teamId && setSelectedTeamId(p.teamId)}
                                  className="flex items-center gap-1.5 text-left hover:text-amber-300 cursor-pointer"
                                >
                                  {p.teamLogo && (
                                    <img
                                      src={p.teamLogo}
                                      alt=""
                                      className="w-5 h-5 object-contain shrink-0"
                                      loading="lazy"
                                    />
                                  )}
                                  <span className="font-bold text-slate-200 truncate max-w-[130px]">
                                    {p.teamName}
                                  </span>
                                </button>
                              </td>
                              <td className="py-2.5 px-2 text-center font-bold text-slate-300">
                                {p.appearances}
                              </td>
                              <td className="py-2.5 px-2 text-center text-slate-400 hidden sm:table-cell">
                                {p.minutes}&apos;
                              </td>
                              <td
                                className={`py-2.5 px-2 text-center font-black ${
                                  playerLeaderTab === 'GOALS'
                                    ? 'text-emerald-300 text-sm sm:text-base bg-emerald-950/25'
                                    : 'text-emerald-400'
                                }`}
                              >
                                {p.goals}
                              </td>
                              <td className="py-2.5 px-2 text-center text-slate-400 hidden md:table-cell">
                                {p.penalties}
                              </td>
                              <td
                                className={`py-2.5 px-2 text-center font-black ${
                                  playerLeaderTab === 'ASSISTS'
                                    ? 'text-sky-300 text-sm sm:text-base bg-sky-950/25'
                                    : 'text-sky-400'
                                }`}
                              >
                                {p.assists}
                              </td>
                              <td
                                className={`py-2.5 px-2 text-center font-black ${
                                  playerLeaderTab === 'CONTRIB'
                                    ? 'text-amber-300 text-sm sm:text-base bg-amber-950/25'
                                    : 'text-amber-300'
                                }`}
                              >
                                {p.contributions}
                              </td>
                              <td className="py-2.5 px-2.5 text-center hidden lg:table-cell">
                                {p.rating ? (
                                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-sky-300 font-black text-xs">
                                    {p.rating}
                                  </span>
                                ) : (
                                  <span className="text-slate-600">-</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 p-4">
                      {/* SARI KART LİSTESİ */}
                      <div className="rounded-xl border border-amber-500/35 bg-[#040a18] overflow-hidden">
                        <div className="px-3.5 py-2.5 bg-amber-950/30 border-b border-slate-800 text-xs font-black uppercase text-amber-300">
                          🟨 EN ÇOK SARI KART GÖRENLER
                        </div>
                        <div className="divide-y divide-slate-800/70">
                          {playerStats.topYellowCards.slice(0, 12).map((p, idx) => (
                            <div
                              key={`yc-${p.playerId}-${idx}`}
                              className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-5 text-slate-500 font-black tabular-nums">
                                  {idx + 1}.
                                </span>
                                {p.playerPhoto && (
                                  <img
                                    src={p.playerPhoto}
                                    alt=""
                                    className="w-7 h-7 rounded-full object-cover shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="font-black text-white truncate">
                                    {p.playerName}
                                  </div>
                                  <div className="text-[10px] text-slate-400 truncate">
                                    {p.teamName} • {p.appearances} Maç
                                  </div>
                                </div>
                              </div>
                              <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 font-black tabular-nums shrink-0">
                                🟨 {p.yellowCards}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* KIRMIZI KART LİSTESİ */}
                      <div className="rounded-xl border border-rose-500/35 bg-[#040a18] overflow-hidden">
                        <div className="px-3.5 py-2.5 bg-rose-950/30 border-b border-slate-800 text-xs font-black uppercase text-rose-300">
                          🟥 EN ÇOK KIRMIZI KART GÖRENLER
                        </div>
                        <div className="divide-y divide-slate-800/70">
                          {playerStats.topRedCards.slice(0, 12).map((p, idx) => (
                            <div
                              key={`rc-${p.playerId}-${idx}`}
                              className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-5 text-slate-500 font-black tabular-nums">
                                  {idx + 1}.
                                </span>
                                {p.playerPhoto && (
                                  <img
                                    src={p.playerPhoto}
                                    alt=""
                                    className="w-7 h-7 rounded-full object-cover shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="font-black text-white truncate">
                                    {p.playerName}
                                  </div>
                                  <div className="text-[10px] text-slate-400 truncate">
                                    {p.teamName} • {p.appearances} Maç
                                  </div>
                                </div>
                              </div>
                              <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/50 text-rose-300 font-black tabular-nums shrink-0">
                                🟥 {p.redCards}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ===================================================================== */}
            {/* GÖRÜNÜM 3: LİG & TAKIM GENEL İSTATİSTİKLERİ                           */}
            {/* ===================================================================== */}
            {mainViewTab === 'LEAGUE_STATS' && (
              <div className="flex flex-col gap-5">
                {/* ÜST 4 SEZON METRİK KARTI */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="rounded-2xl border border-slate-800 bg-[#071126] p-4 shadow-xl">
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      TAMAMLANAN MAÇ
                    </div>
                    <div className="text-xl sm:text-2xl font-black text-white mt-1 tabular-nums">
                      {leagueAnalytics.playedCount}{' '}
                      <span className="text-xs text-slate-500 font-bold">
                        / {leagueAnalytics.totalScheduled}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-800 bg-[#071126] p-4 shadow-xl">
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      ATILAN TOPLAM GOL
                    </div>
                    <div className="text-xl sm:text-2xl font-black text-emerald-400 mt-1 tabular-nums">
                      {leagueAnalytics.totalGoals}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-800 bg-[#071126] p-4 shadow-xl">
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      MAÇ BAŞI GOL ORT.
                    </div>
                    <div className="text-xl sm:text-2xl font-black text-amber-300 mt-1 tabular-nums">
                      {leagueAnalytics.avgGoals}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-800 bg-[#071126] p-4 shadow-xl">
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      EV / BERABERLİK / DEP
                    </div>
                    <div className="text-xs sm:text-sm font-black text-sky-300 mt-2 tabular-nums">
                      %{leagueAnalytics.homeWinPct} Ev • %{leagueAnalytics.drawPct} Ber • %
                      {leagueAnalytics.awayWinPct} Dep
                    </div>
                  </div>
                </div>

                {/* EN GOLCÜ TAKIMLAR & EN SAĞLAM SAVUNMALAR */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="rounded-2xl border border-emerald-500/35 bg-[#071126] overflow-hidden shadow-xl">
                    <div className="px-4 py-3 bg-[#040a18] border-b border-slate-800 text-xs font-black uppercase tracking-wider text-emerald-300">
                      🔥 EN ÇOK GOL ATAN TAKIMLAR
                    </div>
                    <div className="divide-y divide-slate-800/70">
                      {leagueAnalytics.bestAttack.map((t, i) => (
                        <div
                          key={t.teamId}
                          onClick={() => setSelectedTeamId(t.teamId)}
                          className="flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-blue-950/30 cursor-pointer text-xs sm:text-sm"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-5 font-black text-slate-500 tabular-nums">
                              {i + 1}.
                            </span>
                            {t.teamLogo && (
                              <img src={t.teamLogo} alt="" className="w-6 h-6 object-contain" />
                            )}
                            <span className="font-black text-white truncate">{t.teamName}</span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0 tabular-nums">
                            <span className="text-[11px] text-slate-400 font-bold">
                              {t.played > 0 ? (t.goalsFor / t.played).toFixed(2) : '0.00'} Gol/Maç
                            </span>
                            <span className="px-2.5 py-0.5 rounded-lg bg-emerald-950 border border-emerald-500/50 text-emerald-300 font-black">
                              {t.goalsFor} Gol
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-sky-500/35 bg-[#071126] overflow-hidden shadow-xl">
                    <div className="px-4 py-3 bg-[#040a18] border-b border-slate-800 text-xs font-black uppercase tracking-wider text-sky-300">
                      🛡️ EN AZ GOL YİYEN SAVUNMALAR
                    </div>
                    <div className="divide-y divide-slate-800/70">
                      {leagueAnalytics.bestDefense.map((t, i) => (
                        <div
                          key={t.teamId}
                          onClick={() => setSelectedTeamId(t.teamId)}
                          className="flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-blue-950/30 cursor-pointer text-xs sm:text-sm"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-5 font-black text-slate-500 tabular-nums">
                              {i + 1}.
                            </span>
                            {t.teamLogo && (
                              <img src={t.teamLogo} alt="" className="w-6 h-6 object-contain" />
                            )}
                            <span className="font-black text-white truncate">{t.teamName}</span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0 tabular-nums">
                            <span className="text-[11px] text-slate-400 font-bold">
                              {t.played > 0 ? (t.goalsAgainst / t.played).toFixed(2) : '0.00'}{' '}
                              Yenen/Maç
                            </span>
                            <span className="px-2.5 py-0.5 rounded-lg bg-sky-950 border border-sky-500/50 text-sky-300 font-black">
                              {t.goalsAgainst} Gol
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* SEZONUN EN GOLLÜ MAÇLARI */}
                {leagueAnalytics.highestScoringMatches.length > 0 && (
                  <div className="rounded-2xl border border-slate-800 bg-[#071126] p-4 shadow-xl">
                    <div className="text-xs font-black uppercase tracking-wider text-amber-300 mb-3">
                      ⚡ SEZONUN EN GOLLÜ MAÇLARI (KARTA TIKLA → DETAY)
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {leagueAnalytics.highestScoringMatches.map((m) => (
                        <div
                          key={m.id}
                          onClick={() => {
                            setMatchModalTab('EVENTS');
                            setActiveMatchId(m.id);
                          }}
                          className="rounded-xl border border-slate-800 bg-[#040a18] hover:border-amber-400/60 p-3 cursor-pointer transition-colors"
                        >
                          <div className="text-[10px] font-bold text-slate-400 mb-1.5 flex justify-between">
                            <span>{m.week}. Hafta</span>
                            <span>{formatTrDateTime(m.date).dayText}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs font-black">
                            <span className="truncate text-white flex-1">{m.homeName}</span>
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 tabular-nums shrink-0">
                              {m.homeGoals} - {m.awayGoals}
                            </span>
                            <span className="truncate text-white flex-1 text-right">
                              {m.awayName}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* MODAL 1: KULÜP SEZON KARNESİ (TÜM OYNANAN VE KALAN MAÇLAR) */}
      {selectedTeamInfo && selectedTeamInfo.row && (
        <div
          onClick={() => setSelectedTeamId(null)}
          className="fixed inset-0 z-[220] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[90vh] rounded-2xl border border-blue-500/40 bg-[#071126] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="p-4 sm:p-5 bg-gradient-to-r from-[#09193a] via-[#071126] to-[#040a18] border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {selectedTeamInfo.row.teamLogo && (
                  <img
                    src={selectedTeamInfo.row.teamLogo}
                    alt=""
                    className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0 drop-shadow-lg"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                    {leagueTitle} • SIRA #{selectedTeamInfo.row.displayRank}
                  </div>
                  <h3 className="text-base sm:text-xl font-black uppercase text-white truncate">
                    {selectedTeamInfo.row.teamName}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] font-bold text-slate-300">
                    <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700">
                      {selectedTeamInfo.row.played} Maç
                    </span>
                    <span className="text-emerald-400">{selectedTeamInfo.row.win}G</span>
                    <span className="text-slate-400">{selectedTeamInfo.row.draw}B</span>
                    <span className="text-rose-400">{selectedTeamInfo.row.lose}M</span>
                    <span className="text-sky-300">
                      Gol: {selectedTeamInfo.row.goalsFor}:{selectedTeamInfo.row.goalsAgainst}
                    </span>
                    <span className="text-amber-300 font-black">
                      {selectedTeamInfo.row.points} Puan
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTeamId(null)}
                className="w-9 h-9 rounded-full bg-slate-900 hover:bg-rose-600 text-slate-200 hover:text-white border border-slate-700 font-black text-sm cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="px-4 py-2.5 bg-[#040a18] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    {
                      key: 'ALL',
                      label: `TÜM SEZON (${selectedTeamInfo.allTeamMatches.length})`
                    },
                    {
                      key: 'PLAYED',
                      label: `OYNANAN (${selectedTeamInfo.playedMatches.length})`
                    },
                    {
                      key: 'UPCOMING',
                      label: `KALAN FİKSTÜR (${selectedTeamInfo.upcomingMatches.length})`
                    }
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setTeamFilterMode(tab.key)}
                    className={`px-3 py-1.5 rounded-xl text-[10.5px] font-black uppercase cursor-pointer border ${
                      teamFilterMode === tab.key
                        ? 'bg-blue-600 text-white border-sky-300'
                        : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="text-[10px] font-bold text-slate-400">
                Maç satırına tıklayarak maç kartını açabilirsin
              </span>
            </div>

            <div className="p-3 sm:p-4 overflow-y-auto flex-1 space-y-2">
              {(teamFilterMode === 'PLAYED'
                ? selectedTeamInfo.playedMatches
                : teamFilterMode === 'UPCOMING'
                ? selectedTeamInfo.upcomingMatches
                : selectedTeamInfo.allTeamMatches
              ).map((m) => {
                const isHome = m.homeId === selectedTeamInfo.row!.teamId;
                const oppName = isHome ? m.awayName : m.homeName;
                const oppLogo = isHome ? m.awayLogo : m.homeLogo;
                const st = getStatusDisplay(m);
                const { dayText, timeText } = formatTrDateTime(m.date);

                let resultBadge = null;
                if (st.isFin || st.isLive) {
                  const myG = Number(isHome ? m.homeGoals ?? 0 : m.awayGoals ?? 0);
                  const opG = Number(isHome ? m.awayGoals ?? 0 : m.homeGoals ?? 0);
                  const letter = myG > opG ? 'G' : myG === opG ? 'B' : 'M';
                  const badgeCls =
                    myG > opG
                      ? 'bg-emerald-600 text-white'
                      : myG === opG
                      ? 'bg-slate-600 text-white'
                      : 'bg-rose-600 text-white';
                  resultBadge = (
                    <span
                      className={`w-6 h-6 rounded-md text-[11px] font-black flex items-center justify-center shrink-0 ${badgeCls}`}
                    >
                      {letter}
                    </span>
                  );
                }

                return (
                  <div
                    key={m.id}
                    onClick={() => {
                      setMatchModalTab('EVENTS');
                      setActiveMatchId(m.id);
                    }}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 cursor-pointer transition-colors ${
                      st.isLive
                        ? 'bg-emerald-950/40 border-emerald-400/70'
                        : 'bg-[#040a18] border-slate-800 hover:border-sky-400/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[10px] font-black text-amber-300 shrink-0 tabular-nums">
                        {m.week}.H
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-black shrink-0 ${
                          isHome
                            ? 'bg-sky-950 text-sky-300 border border-sky-500/40'
                            : 'bg-purple-950 text-purple-300 border border-purple-500/40'
                        }`}
                      >
                        {isHome ? 'İÇ' : 'DEP'}
                      </span>
                      {oppLogo && (
                        <img src={oppLogo} alt="" className="w-5 h-5 object-contain shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-black text-white truncate">
                          {oppName}
                        </div>
                        <div className="text-[10px] text-slate-400 font-semibold">
                          {dayText} • {timeText} {m.venueName ? `• ${m.venueName}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {st.isLive && (
                        <span className="text-[10px] font-black text-emerald-400 animate-pulse">
                          {st.text}
                        </span>
                      )}
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs sm:text-sm font-black text-white tabular-nums min-w-[56px] text-center">
                        {st.isFin || st.isLive
                          ? `${m.homeGoals ?? 0} - ${m.awayGoals ?? 0}`
                          : timeText}
                      </span>
                      {resultBadge}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: CANLI MAÇ KARTI & DETAY İNFOSU */}
      {activeMatchId !== null && (
        <div
          onClick={() => setActiveMatchId(null)}
          className="fixed inset-0 z-[250] bg-black/85 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92vh] rounded-2xl border border-sky-400/50 bg-[#060f22] shadow-[0_20px_70px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-[#040917] border-b border-slate-800 flex items-center justify-between">
              <span className="text-[10.5px] font-black uppercase tracking-widest text-sky-300">
                {matchDetail
                  ? `${matchDetail.leagueName} • ${matchDetail.week}. HAFTA MAÇ KARTI`
                  : 'MAÇ KARTI YÜKLENİYOR...'}
              </span>
              <button
                type="button"
                onClick={() => setActiveMatchId(null)}
                className="px-3 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-600 text-rose-200 hover:text-white border border-rose-500/40 text-xs font-black cursor-pointer"
              >
                KAPAT ✕
              </button>
            </div>

            {matchDetailLoading || !matchDetail ? (
              <div className="p-12 text-center text-xs font-black uppercase tracking-widest text-sky-300 animate-pulse">
                📡 Canlı maç kartı, hakem, olaylar ve istatistikler çekiliyor...
              </div>
            ) : (
              <>
                <div className="p-4 sm:p-6 bg-gradient-to-b from-[#0b1d42] via-[#071229] to-[#040a18] border-b border-slate-800">
                  <div className="flex flex-wrap items-center justify-center gap-3 text-[10.5px] font-bold text-slate-300 mb-4">
                    <span className="px-2.5 py-0.5 rounded-full bg-black/45 border border-white/10">
                      🏟️ {matchDetail.venueName}
                      {matchDetail.venueCity ? ` (${matchDetail.venueCity})` : ''}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-black/45 border border-white/10">
                      ⚖️ Hakem: {matchDetail.referee}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 sm:gap-4">
                    <div
                      onClick={() => {
                        setActiveMatchId(null);
                        setSelectedTeamId(matchDetail.homeTeam.id);
                      }}
                      className="flex-1 flex flex-col items-center gap-2 cursor-pointer group"
                    >
                      {matchDetail.homeTeam.logo && (
                        <img
                          src={matchDetail.homeTeam.logo}
                          alt=""
                          className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow-xl group-hover:scale-105 transition-transform"
                        />
                      )}
                      <span className="text-xs sm:text-sm font-black uppercase text-center text-white group-hover:text-amber-300">
                        {matchDetail.homeTeam.name}
                      </span>
                    </div>

                    <div className="flex flex-col items-center justify-center shrink-0 min-w-[115px] sm:min-w-[140px]">
                      {(() => {
                        const st = getStatusDisplay({
                          statusShort: matchDetail.statusShort,
                          elapsed: matchDetail.elapsed,
                          extra: matchDetail.extraTime,
                          date: matchDetail.date
                        });
                        return (
                          <span
                            className={`px-3 py-0.5 rounded-full text-[10px] sm:text-xs font-black tracking-widest mb-2 border ${
                              st.isLive
                                ? 'bg-emerald-950 text-emerald-300 border-emerald-400 animate-pulse'
                                : 'bg-slate-900 text-slate-300 border-slate-700'
                            }`}
                          >
                            {st.isLive
                              ? `🟢 CANLI • ${st.text}`
                              : st.isFin
                              ? 'MAÇ SONUCU (MS)'
                              : st.text}
                          </span>
                        );
                      })()}

                      <div className="px-4 py-2.5 rounded-2xl bg-[#040917]/90 border border-sky-400/40 flex items-center justify-center gap-3 shadow-inner">
                        <span className="text-2xl sm:text-4xl font-black text-white tabular-nums">
                          {matchDetail.goalsHome ?? '-'}
                        </span>
                        <span className="text-xl font-black text-sky-400">:</span>
                        <span className="text-2xl sm:text-4xl font-black text-white tabular-nums">
                          {matchDetail.goalsAway ?? '-'}
                        </span>
                      </div>

                      {matchDetail.htHome !== null && matchDetail.htAway !== null && (
                        <span className="mt-1.5 text-[10.5px] font-bold text-amber-300">
                          İlk Yarı: {matchDetail.htHome} - {matchDetail.htAway}
                        </span>
                      )}
                    </div>

                    <div
                      onClick={() => {
                        setActiveMatchId(null);
                        setSelectedTeamId(matchDetail.awayTeam.id);
                      }}
                      className="flex-1 flex flex-col items-center gap-2 cursor-pointer group"
                    >
                      {matchDetail.awayTeam.logo && (
                        <img
                          src={matchDetail.awayTeam.logo}
                          alt=""
                          className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow-xl group-hover:scale-105 transition-transform"
                        />
                      )}
                      <span className="text-xs sm:text-sm font-black uppercase text-center text-white group-hover:text-amber-300">
                        {matchDetail.awayTeam.name}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 bg-[#040917] border-b border-slate-800">
                  {(
                    [
                      { key: 'EVENTS', label: `⚽ OLAYLAR (${matchDetail.events.length})` },
                      { key: 'STATS', label: '📈 İSTATİSTİKLER' },
                      { key: 'LINEUPS', label: '👕 KADROLAR' }
                    ] as const
                  ).map((tb) => (
                    <button
                      key={tb.key}
                      type="button"
                      onClick={() => setMatchModalTab(tb.key)}
                      className={`py-2.5 text-[11px] sm:text-xs font-black uppercase tracking-wider border-b-2 cursor-pointer transition-colors ${
                        matchModalTab === tb.key
                          ? 'border-amber-400 text-amber-300 bg-blue-950/30'
                          : 'border-transparent text-slate-400 hover:text-white'
                      }`}
                    >
                      {tb.label}
                    </button>
                  ))}
                </div>

                <div className="p-4 overflow-y-auto flex-1">
                  {matchModalTab === 'EVENTS' && (
                    <div className="flex flex-col gap-2">
                      {matchDetail.events.length === 0 ? (
                        <div className="py-8 text-center text-xs font-bold text-slate-400">
                          Henüz kaydedilmiş maç olayı bulunmuyor.
                        </div>
                      ) : (
                        matchDetail.events.map((ev, i) => {
                          const isHomeEv = ev.teamId === matchDetail.homeTeam.id;
                          let icon = '•';
                          if (ev.type === 'Goal') {
                            icon =
                              ev.detail === 'Penalty'
                                ? '🎯'
                                : ev.detail === 'Own Goal'
                                ? '🤦‍♂️'
                                : '⚽';
                          } else if (ev.type === 'Card') {
                            icon = ev.detail === 'Yellow Card' ? '🟨' : '🟥';
                          } else if (ev.type === 'subst') {
                            icon = '🔄';
                          } else if (ev.type === 'Var') {
                            icon = '🖥️';
                          }

                          const minStr = ev.extra ? `${ev.elapsed}+${ev.extra}'` : `${ev.elapsed}'`;

                          return (
                            <div
                              key={i}
                              className={`flex items-center gap-2.5 rounded-xl border border-slate-800/90 bg-[#040a18] px-3 py-2 text-xs ${
                                isHomeEv ? 'justify-start' : 'justify-end text-right'
                              }`}
                            >
                              {isHomeEv && (
                                <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 font-black text-[10px] tabular-nums shrink-0">
                                  {minStr}
                                </span>
                              )}
                              {isHomeEv && <span className="text-sm shrink-0">{icon}</span>}

                              <div className="min-w-0">
                                <div className="font-black text-white">
                                  {ev.type === 'subst'
                                    ? `Giren: ${ev.assistName || '-'} / Çıkan: ${
                                        ev.playerName || '-'
                                      }`
                                    : ev.playerName}
                                </div>
                                {ev.type === 'Goal' && ev.assistName && (
                                  <div className="text-[10.5px] text-sky-300 font-semibold">
                                    Asist: {ev.assistName}
                                  </div>
                                )}
                                {ev.type === 'Var' && (
                                  <div className="text-[10.5px] text-amber-300 font-semibold">
                                    VAR: {ev.detail}
                                  </div>
                                )}
                              </div>

                              {!isHomeEv && <span className="text-sm shrink-0">{icon}</span>}
                              {!isHomeEv && (
                                <span className="px-2 py-0.5 rounded bg-sky-950 text-sky-300 font-black text-[10px] tabular-nums shrink-0">
                                  {minStr}
                                </span>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {matchModalTab === 'STATS' && (
                    <div className="flex flex-col gap-3">
                      {matchDetail.statistics.length < 2 ? (
                        <div className="py-8 text-center text-xs font-bold text-slate-400">
                          Bu maç için istatistik verisi henüz oluşmadı.
                        </div>
                      ) : (
                        (() => {
                          const homeStats =
                            matchDetail.statistics.find(
                              (s) => s.teamId === matchDetail.homeTeam.id
                            )?.items || matchDetail.statistics[0].items;
                          const awayStats =
                            matchDetail.statistics.find(
                              (s) => s.teamId === matchDetail.awayTeam.id
                            )?.items || matchDetail.statistics[1].items;

                          return homeStats.map((hs, idx) => {
                            const as = awayStats.find((x) => x.type === hs.type);
                            const hValRaw = hs.value ?? 0;
                            const aValRaw = as?.value ?? 0;
                            const hNum = parseFloat(String(hValRaw).replace('%', '')) || 0;
                            const aNum = parseFloat(String(aValRaw).replace('%', '')) || 0;
                            const sum = hNum + aNum;
                            const hPct = sum > 0 ? Math.round((hNum / sum) * 100) : 50;
                            const label = STAT_TR_MAP[hs.type] || hs.type;

                            return (
                              <div key={idx} className="flex flex-col gap-1">
                                <div className="flex items-center justify-between text-xs font-black tabular-nums">
                                  <span className="text-emerald-300">{String(hValRaw)}</span>
                                  <span className="text-[11px] text-slate-300 uppercase">
                                    {label}
                                  </span>
                                  <span className="text-sky-300">{String(aValRaw)}</span>
                                </div>
                                <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden flex">
                                  <div
                                    style={{ width: `${hPct}%` }}
                                    className="h-full bg-emerald-500 transition-all"
                                  />
                                  <div
                                    style={{ width: `${100 - hPct}%` }}
                                    className="h-full bg-sky-500 transition-all"
                                  />
                                </div>
                              </div>
                            );
                          });
                        })()
                      )}
                    </div>
                  )}

                  {matchModalTab === 'LINEUPS' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {matchDetail.lineups.length === 0 ? (
                        <div className="col-span-full py-8 text-center text-xs font-bold text-slate-400">
                          Resmi maç kadroları henüz açıklanmadı.
                        </div>
                      ) : (
                        matchDetail.lineups.map((ln) => (
                          <div
                            key={ln.teamId}
                            className="rounded-xl border border-slate-800 bg-[#040a18] p-3 flex flex-col gap-2"
                          >
                            <div className="border-b border-slate-800 pb-2">
                              <div className="text-xs font-black text-amber-300 uppercase">
                                {ln.teamName} {ln.formation ? `(${ln.formation})` : ''}
                              </div>
                              {ln.coachName && (
                                <div className="text-[10.5px] text-slate-400 font-semibold">
                                  Teknik Direktör: {ln.coachName}
                                </div>
                              )}
                            </div>

                            <div className="text-[10px] font-black text-emerald-400 uppercase">
                              İLK 11
                            </div>
                            <div className="flex flex-col gap-1">
                              {ln.startXI.map((p) => (
                                <div
                                  key={p.id || p.name}
                                  className="flex items-center justify-between text-xs"
                                >
                                  <span className="font-bold text-white truncate">
                                    <span className="inline-block w-6 text-amber-300 font-black tabular-nums">
                                      {p.number}
                                    </span>
                                    {p.name}
                                  </span>
                                  <span className="text-[10px] font-black text-slate-500">
                                    {p.pos}
                                  </span>
                                </div>
                              ))}
                            </div>

                            {ln.substitutes.length > 0 && (
                              <>
                                <div className="text-[10px] font-black text-sky-400 uppercase mt-2 pt-2 border-t border-slate-800">
                                  YEDEKLER
                                </div>
                                <div className="flex flex-col gap-1">
                                  {ln.substitutes.map((p) => (
                                    <div
                                      key={p.id || p.name}
                                      className="flex items-center justify-between text-[11px]"
                                    >
                                      <span className="font-semibold text-slate-300 truncate">
                                        <span className="inline-block w-6 text-slate-500 font-bold tabular-nums">
                                          {p.number}
                                        </span>
                                        {p.name}
                                      </span>
                                      <span className="text-[9.5px] font-bold text-slate-600">
                                        {p.pos}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}