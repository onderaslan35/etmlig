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

type LeagueCategoryGroup = 'ALL' | 'TR' | 'UEFA' | 'BIG5' | 'EURO';

interface LeagueMenuItem {
  menuKey: string;
  defaultApiId: string;
  name: string;
  country: string;
  flag: string;
  group: Exclude<LeagueCategoryGroup, 'ALL'>;
  subLeagues?: { id: string; label: string }[];
}

// KULLANICI SIRALAMASI: 1) Türkiye Ligleri -> 2) UEFA Kupaları -> 3) 5 Büyük Lig -> 4) Diğer Avrupa Ligleri (Milli Takım Yok)
const LEAGUES_MENU: LeagueMenuItem[] = [
  // 1. BİZİM LİGLERİMİZ
  { menuKey: 'TR_203', defaultApiId: '203', name: 'Süper Lig', country: 'Türkiye', flag: '🇹🇷', group: 'TR' },
  { menuKey: 'TR_204', defaultApiId: '204', name: '1. Lig', country: 'Türkiye', flag: '🇹🇷', group: 'TR' },
  { menuKey: 'TR_205', defaultApiId: '205', name: '2. Lig', country: 'Türkiye', flag: '🇹🇷', group: 'TR' },
  {
    menuKey: 'TR_3LIG',
    defaultApiId: '552',
    name: '3. Lig',
    country: 'Türkiye',
    flag: '🇹🇷',
    group: 'TR',
    subLeagues: [
      { id: '552', label: '1. Grup' },
      { id: '553', label: '2. Grup' },
      { id: '554', label: '3. Grup' },
      { id: '1027', label: '4. Grup' }
    ]
  },
  // 2. AVRUPA KUPALARI (MİLLİ TAKIM YOK)
  { menuKey: 'UEFA_2', defaultApiId: '2', name: 'Champions League', country: 'UEFA', flag: '⭐', group: 'UEFA' },
  { menuKey: 'UEFA_3', defaultApiId: '3', name: 'Europa League', country: 'UEFA', flag: '🟠', group: 'UEFA' },
  { menuKey: 'UEFA_848', defaultApiId: '848', name: 'Conference League', country: 'UEFA', flag: '🟢', group: 'UEFA' },
  // 3. BEŞ BÜYÜK AVRUPA LİGİ
  { menuKey: 'BIG_39', defaultApiId: '39', name: 'Premier League', country: 'İngiltere', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', group: 'BIG5' },
  { menuKey: 'BIG_140', defaultApiId: '140', name: 'La Liga', country: 'İspanya', flag: '🇪🇸', group: 'BIG5' },
  { menuKey: 'BIG_135', defaultApiId: '135', name: 'Serie A', country: 'İtalya', flag: '🇮🇹', group: 'BIG5' },
  { menuKey: 'BIG_78', defaultApiId: '78', name: 'Bundesliga', country: 'Almanya', flag: '🇩🇪', group: 'BIG5' },
  { menuKey: 'BIG_61', defaultApiId: '61', name: 'Ligue 1', country: 'Fransa', flag: '🇫🇷', group: 'BIG5' },
  // 4. DİĞER AVRUPA LİGLERİ
  { menuKey: 'EU_88', defaultApiId: '88', name: 'Eredivisie', country: 'Hollanda', flag: '🇳🇱', group: 'EURO' },
  { menuKey: 'EU_94', defaultApiId: '94', name: 'Primeira Liga', country: 'Portekiz', flag: '🇵🇹', group: 'EURO' },
  { menuKey: 'EU_144', defaultApiId: '144', name: 'Jupiler Pro League', country: 'Belçika', flag: '🇧🇪', group: 'EURO' },
  { menuKey: 'EU_218', defaultApiId: '218', name: 'Bundesliga', country: 'Avusturya', flag: '🇦🇹', group: 'EURO' },
  { menuKey: 'EU_197', defaultApiId: '197', name: 'Super League 1', country: 'Yunanistan', flag: '🇬🇷', group: 'EURO' },
  { menuKey: 'EU_172', defaultApiId: '172', name: 'First League', country: 'Bulgaristan', flag: '🇧🇬', group: 'EURO' },
  { menuKey: 'EU_179', defaultApiId: '179', name: 'Premiership', country: 'İskoçya', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', group: 'EURO' },
  { menuKey: 'EU_119', defaultApiId: '119', name: 'Superliga', country: 'Danimarka', flag: '🇩🇰', group: 'EURO' },
  { menuKey: 'EU_207', defaultApiId: '207', name: 'Super League', country: 'İsviçre', flag: '🇨🇭', group: 'EURO' },
  { menuKey: 'EU_106', defaultApiId: '106', name: 'Ekstraklasa', country: 'Polonya', flag: '🇵🇱', group: 'EURO' },
  { menuKey: 'EU_345', defaultApiId: '345', name: 'Czech Liga', country: 'Çekya', flag: '🇨🇿', group: 'EURO' },
  { menuKey: 'EU_210', defaultApiId: '210', name: 'HNL', country: 'Hırvatistan', flag: '🇭🇷', group: 'EURO' },
  { menuKey: 'EU_286', defaultApiId: '286', name: 'Super Liga', country: 'Sırbistan', flag: '🇷🇸', group: 'EURO' },
  { menuKey: 'EU_333', defaultApiId: '333', name: 'Premier League', country: 'Ukrayna', flag: '🇺🇦', group: 'EURO' },
  { menuKey: 'EU_103', defaultApiId: '103', name: 'Eliteserien', country: 'Norveç', flag: '🇳🇴', group: 'EURO' },
  { menuKey: 'EU_113', defaultApiId: '113', name: 'Allsvenskan', country: 'İsveç', flag: '🇸🇪', group: 'EURO' }
];

const CATEGORY_TABS: { key: LeagueCategoryGroup; label: string }[] = [
  { key: 'ALL', label: '🌍 TÜMÜ (24 LİG)' },
  { key: 'TR', label: '🇹🇷 TÜRKİYE (SÜPER • 1 • 2 • 3. LİG)' },
  { key: 'UEFA', label: '⭐ ŞAMPİYONLAR • AVRUPA • KONFERANS' },
  { key: 'BIG5', label: '🔥 5 BÜYÜK LİG' },
  { key: 'EURO', label: '🇪🇺 DİĞER AVRUPA LİGLERİ' }
];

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
  groupName: string;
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

interface StandingGroup {
  groupKey: string;
  groupName: string;
  rows: StandingRow[];
}

interface RoundOption {
  key: string;
  label: string;
  firstTs: number;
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
  roundKey: string;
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

interface SquadPlayerItem {
  id: number;
  name: string;
  age: number | null;
  number: number | null;
  position: string;
  photo: string;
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
  round: string;
  roundLabel: string;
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
    playerId: number;
    playerName: string;
    playerPhoto: string;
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
    coachPhoto: string;
    startXI: {
      id: number;
      name: string;
      number: number | string;
      pos: string;
      photo: string;
      rating: string | null;
    }[];
    substitutes: {
      id: number;
      name: string;
      number: number | string;
      pos: string;
      photo: string;
      rating: string | null;
    }[];
  }[];
  topPerformers: {
    id: number;
    name: string;
    photo: string;
    teamId: number;
    teamName: string;
    teamLogo: string;
    rating: string;
    minutes: number;
    position: string;
    goals: number;
    assists: number;
    shotsOn: number;
    keyPasses: number;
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

const POS_TR_LABELS: Record<string, string> = {
  Goalkeeper: '🧤 KALECİLER',
  Defender: '🛡️ DEFANS OYUNCULARI',
  Midfielder: '🎯 ORTA SAHA OYUNCULARI',
  Attacker: '⚽ FORVET & HÜCUM HATTI'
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
    if (d.includes('play-off') || d.includes('group')) {
      return {
        cls: 'bg-orange-500/20 text-orange-300 border-orange-400/60',
        zone: 'Düşme Play-Out'
      };
    }
    return { cls: 'bg-rose-500/25 text-rose-300 border-rose-400/70', zone: 'Küme Düşme' };
  }
  if (d.includes('next round') || d.includes('8th finals') || d.includes('round of 16')) {
    return {
      cls: 'bg-emerald-500/25 text-emerald-300 border-emerald-400/70',
      zone: 'Doğrudan Son 16'
    };
  }
  if (d.includes('play-off')) {
    return { cls: 'bg-cyan-500/25 text-cyan-300 border-cyan-400/70', zone: 'Play-Off Turu' };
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
  if (d.includes('promotion') || d.includes('championship round')) {
    return {
      cls: 'bg-emerald-500/25 text-emerald-300 border-emerald-400/70',
      zone: 'Üst Tur / Yükselme'
    };
  }

  if (['2', '3', '848'].includes(leagueId)) {
    if (rank <= 8) return { cls: 'bg-emerald-500/25 text-emerald-300 border-emerald-400/70', zone: 'Doğrudan Son 16' };
    if (rank <= 24) return { cls: 'bg-cyan-500/25 text-cyan-300 border-cyan-400/70', zone: 'Eleme Play-Off' };
    return { cls: 'bg-rose-500/20 text-rose-300 border-rose-400/50', zone: 'Elendi' };
  }

  if (['204', '205', '552', '553', '554', '1027'].includes(leagueId)) {
    if (rank === 1) return { cls: 'bg-emerald-500/25 text-emerald-300 border-emerald-400/70', zone: 'Doğrudan Üst Lig' };
    if (rank <= 6) return { cls: 'bg-cyan-500/25 text-cyan-300 border-cyan-400/70', zone: 'Play-Off' };
    if (totalTeams >= 14 && rank > totalTeams - 3) {
      return { cls: 'bg-rose-500/25 text-rose-300 border-rose-400/70', zone: 'Küme Düşme' };
    }
  }

  return { cls: 'bg-slate-900 text-slate-300 border-slate-700', zone: '' };
}

export default function LiglerMerkeziPage() {
  const [session, setSession] = useState<PortalSession | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(false);

  const [categoryFilter, setCategoryFilter] = useState<LeagueCategoryGroup>('ALL');
  const [selectedMenuKey, setSelectedMenuKey] = useState<string>('TR_203');
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>('203');

  const [mainViewTab, setMainViewTab] = useState<'STANDINGS' | 'PLAYERS' | 'LEAGUE_STATS'>('STANDINGS');
  const [playerLeaderTab, setPlayerLeaderTab] = useState<'GOALS' | 'ASSISTS' | 'CONTRIB' | 'CARDS'>('GOALS');

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [playersLoading, setPlayersLoading] = useState<boolean>(false);
  const [playersLoadedForLeague, setPlayersLoadedForLeague] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [leagueTitle, setLeagueTitle] = useState<string>('Süper Lig');
  const [leagueLogo, setLeagueLogo] = useState<string>('');
  const [standingsGroups, setStandingsGroups] = useState<StandingGroup[]>([]);
  const [selectedGroupKey, setSelectedGroupKey] = useState<string>('0');
  const [fixtures, setFixtures] = useState<SeasonFixture[]>([]);
  const [rounds, setRounds] = useState<RoundOption[]>([]);
  const [selectedRoundKey, setSelectedRoundKey] = useState<string>('');

  const [playerStats, setPlayerStats] = useState<PlayerStatsBundle>(EMPTY_PLAYER_STATS);
  const [hasLiveMatch, setHasLiveMatch] = useState<boolean>(false);
  const [lastUpdatedText, setLastUpdatedText] = useState<string>('');
  const [remainingQuota, setRemainingQuota] = useState<number | null>(null);

  const [tableScope, setTableScope] = useState<'ALL' | 'HOME' | 'AWAY'>('ALL');

  // Kulüp Modalı (Fikstür + Fotoğraflı Kadro)
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [teamModalSection, setTeamModalSection] = useState<'FIXTURES' | 'SQUAD'>('FIXTURES');
  const [teamFilterMode, setTeamFilterMode] = useState<'ALL' | 'PLAYED' | 'UPCOMING'>('ALL');
  const [squadPlayers, setSquadPlayers] = useState<SquadPlayerItem[]>([]);
  const [squadLoading, setSquadLoading] = useState<boolean>(false);
  const [squadLoadedTeamId, setSquadLoadedTeamId] = useState<number | null>(null);

  // Canlı Maç Kartı Modalı
  const [activeMatchId, setActiveMatchId] = useState<number | null>(null);
  const [matchDetail, setMatchDetail] = useState<MatchDetailData | null>(null);
  const [matchDetailLoading, setMatchDetailLoading] = useState<boolean>(false);
  const [matchModalTab, setMatchModalTab] = useState<'EVENTS' | 'LINEUPS' | 'STARS' | 'STATS'>('EVENTS');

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

  const fetchLeagueSeason = async (leagueIdToLoad: string, isInitialLoad = false, force = false) => {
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
        const incomingGroups: StandingGroup[] = Array.isArray(data.standingsGroups)
          ? data.standingsGroups
          : [];
        setStandingsGroups(incomingGroups);
        if (isInitialLoad) {
          setSelectedGroupKey(incomingGroups[0]?.groupKey || '0');
        }
        setFixtures(Array.isArray(data.fixtures) ? data.fixtures : []);
        const incomingRounds: RoundOption[] = Array.isArray(data.rounds) ? data.rounds : [];
        setRounds(incomingRounds);
        setHasLiveMatch(Boolean(data.hasLiveMatch));

        if (data.remainingQuota !== undefined && data.remainingQuota !== null) {
          setRemainingQuota(Number(data.remainingQuota));
        }
        if (isInitialLoad && data.currentRoundKey) {
          setSelectedRoundKey(data.currentRoundKey);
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

  const [cardsLoadedForLeague, setCardsLoadedForLeague] = useState<string>('');

  const fetchLeaguePlayers = async (leagueIdToLoad: string, force = false) => {
    setPlayersLoading(true);
    try {
      const url = `/api/lig-tablosu?mode=players&league=${leagueIdToLoad}&season=2026${
        force ? '&force=1' : ''
      }`;
      const res = await fetch(url);
      const data = await res.json();
      if (!data?.error && data?.playerStats) {
        setPlayerStats((prev) => ({
          ...prev,
          topScorers: data.playerStats.topScorers || [],
          topAssists: data.playerStats.topAssists || [],
          topContributions: data.playerStats.topContributions || []
        }));
        setPlayersLoadedForLeague(leagueIdToLoad);
        if (data.remainingQuota !== undefined && data.remainingQuota !== null) {
          setRemainingQuota(Number(data.remainingQuota));
        }
      }
    } catch {}
    setPlayersLoading(false);
  };

  const fetchLeagueCards = async (leagueIdToLoad: string) => {
    setPlayersLoading(true);
    try {
      const res = await fetch(`/api/lig-tablosu?mode=cards&league=${leagueIdToLoad}&season=2026`);
      const data = await res.json();
      if (!data?.error) {
        setPlayerStats((prev) => ({
          ...prev,
          topYellowCards: data.topYellowCards || [],
          topRedCards: data.topRedCards || []
        }));
        setCardsLoadedForLeague(leagueIdToLoad);
        if (data.remainingQuota !== undefined && data.remainingQuota !== null) {
          setRemainingQuota(Number(data.remainingQuota));
        }
      }
    } catch {}
    setPlayersLoading(false);
  };

  // Lig değiştiğinde puan cetveli ve fikstürü yükle
  useEffect(() => {
    if (!authChecked || !canViewPage) {
      setLoading(false);
      return;
    }
    setSelectedTeamId(null);
    setActiveMatchId(null);
    setPlayerStats(EMPTY_PLAYER_STATS);
    setPlayersLoadedForLeague('');
    setCardsLoadedForLeague('');
    fetchLeagueSeason(selectedLeagueId, true, false);
  }, [authChecked, canViewPage, selectedLeagueId]);

  // Gol & Asist sekmesi açıldığında sadece gol+asisti çek (2 kontör); Kart sekmesine basılırsa kartları çek
  useEffect(() => {
    if (!authChecked || !canViewPage) return;
    if (mainViewTab === 'PLAYERS' && playersLoadedForLeague !== selectedLeagueId) {
      fetchLeaguePlayers(selectedLeagueId, false);
    }
    if (
      mainViewTab === 'PLAYERS' &&
      playerLeaderTab === 'CARDS' &&
      cardsLoadedForLeague !== selectedLeagueId
    ) {
      fetchLeagueCards(selectedLeagueId);
    }
  }, [
    authChecked,
    canViewPage,
    mainViewTab,
    playerLeaderTab,
    selectedLeagueId,
    playersLoadedForLeague,
    cardsLoadedForLeague
  ]);

  // Takım modalında "Fotoğraflı Kadro" sekmesine geçildiğinde kulübün oyuncularını çek (24 saat kalıcı önbellekli)
  useEffect(() => {
    if (!selectedTeamId || teamModalSection !== 'SQUAD') return;
    if (squadLoadedTeamId === selectedTeamId && squadPlayers.length > 0) return;

    let cancelled = false;
    setSquadLoading(true);
    fetch(`/api/lig-tablosu?squadTeamId=${selectedTeamId}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (Array.isArray(data?.players)) {
          setSquadPlayers(data.players);
          setSquadLoadedTeamId(selectedTeamId);
        } else {
          setSquadPlayers([]);
        }
        if (data?.remainingQuota !== undefined && data?.remainingQuota !== null) {
          setRemainingQuota(Number(data.remainingQuota));
        }
      })
      .catch(() => {
        if (!cancelled) setSquadPlayers([]);
      })
      .finally(() => {
        if (!cancelled) setSquadLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedTeamId, teamModalSection, squadLoadedTeamId, squadPlayers.length]);

  // YALNIZCA SAHADA CANLI MAÇ VARKEN VE 12:59 - 01:59 TR DÖNGÜSÜNDEYKEN OTOMATİK TAZELE (BOŞTA 0 KONTÖR)
  useEffect(() => {
    if (!authChecked || !canViewPage || !hasLiveMatch) return;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const trNow = new Date(Date.now() + 3 * 3600_000);
      const h = trNow.getUTCHours();
      const m = trNow.getUTCMinutes();
      if (h >= 2 && (h < 12 || (h === 12 && m < 59))) return;
      fetchLeagueSeason(selectedLeagueId, false, false);
    }, 90_000);
    return () => clearInterval(timer);
  }, [authChecked, canViewPage, selectedLeagueId, hasLiveMatch]);

  // Tıklanan maçın canlı kart detayı + biten maçlarda 24 saat kalıcı önbellek için status parametresi
  useEffect(() => {
    if (!activeMatchId) {
      setMatchDetail(null);
      return;
    }

    const targetFix = fixtures.find((f) => f.id === activeMatchId);
    const stParam = targetFix?.statusShort || '';
    const isTargetLive = targetFix ? LIVE_SET.has(targetFix.statusShort) : false;

    let cancelled = false;
    const loadDetail = async (showSpinner: boolean) => {
      if (showSpinner) setMatchDetailLoading(true);
      try {
        const res = await fetch(
          `/api/lig-tablosu?fixtureId=${activeMatchId}&status=${encodeURIComponent(stParam)}`
        );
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
    const detailTimer = isTargetLive ? setInterval(() => loadDetail(false), 60_000) : null;

    return () => {
      cancelled = true;
      if (detailTimer) clearInterval(detailTimer);
    };
  }, [activeMatchId, fixtures]);

  // TÜM GRUPLAR İÇİN CANLI PUAN HESAPLAYICI
  const computedGroups = useMemo(() => {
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

    return standingsGroups.map((grp) => {
      const rows = grp.rows.map((r) => {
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
        const pts = tableScope === 'ALL' && !applyLive ? r.points : win * 3 + draw;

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

      return {
        ...grp,
        rows: rows.map((item, idx) => ({
          ...item,
          displayRank: idx + 1,
          rankDelta: tableScope === 'ALL' ? item.officialRank - (idx + 1) : 0
        }))
      };
    });
  }, [standingsGroups, fixtures, tableScope]);

  const activeGroupObj =
    computedGroups.find((g) => g.groupKey === selectedGroupKey) || computedGroups[0] || null;
  const activeStandingsRows = activeGroupObj ? activeGroupObj.rows : [];
  const allTeamsFlat = useMemo(() => computedGroups.flatMap((g) => g.rows), [computedGroups]);

  // LİG GENEL İSTATİSTİKLERİ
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

    const uniqueByTeam = new Map<number, (typeof allTeamsFlat)[0]>();
    allTeamsFlat.forEach((t) => {
      if (!uniqueByTeam.has(t.teamId)) uniqueByTeam.set(t.teamId, t);
    });
    const uniqueTeams = Array.from(uniqueByTeam.values());

    const bestAttack = [...uniqueTeams]
      .sort((a, b) => b.goalsFor - a.goalsFor || b.points - a.points)
      .slice(0, 6);

    const bestDefense = [...uniqueTeams]
      .filter((t) => t.played > 0)
      .sort((a, b) => a.goalsAgainst - b.goalsAgainst || b.points - a.points)
      .slice(0, 6);

    const highestScoringMatches = [...completed]
      .sort((a, b) => {
        const totB = Number(b.homeGoals ?? 0) + Number(b.awayGoals ?? 0);
        const totA = Number(a.homeGoals ?? 0) + Number(a.awayGoals ?? 0);
        return totB - totA || b.timestamp - a.timestamp;
      })
      .slice(0, 6);

    return {
      totalScheduled: fixtures.length,
      playedCount,
      totalGoals,
      avgGoals,
      homeWinPct,
      drawPct,
      awayWinPct,
      bestAttack,
      bestDefense,
      highestScoringMatches
    };
  }, [fixtures, allTeamsFlat]);

  const liveFixturesNow = useMemo(
    () => fixtures.filter((f) => LIVE_SET.has(f.statusShort)),
    [fixtures]
  );

  const currentRoundIndex = useMemo(() => {
    const idx = rounds.findIndex((r) => r.key === selectedRoundKey);
    return idx >= 0 ? idx : 0;
  }, [rounds, selectedRoundKey]);

  const effectiveRoundKey = rounds[currentRoundIndex]?.key || selectedRoundKey;

  const roundFixtures = useMemo(
    () => fixtures.filter((f) => f.roundKey === effectiveRoundKey),
    [fixtures, effectiveRoundKey]
  );

  const openTeamModal = (teamId: number, initialSection: 'FIXTURES' | 'SQUAD' = 'FIXTURES') => {
    if (!teamId) return;
    if (teamId !== squadLoadedTeamId) {
      setSquadPlayers([]);
    }
    setTeamFilterMode('ALL');
    setTeamModalSection(initialSection);
    setSelectedTeamId(teamId);
  };

  const selectedTeamInfo = useMemo(() => {
    if (!selectedTeamId) return null;
    const rowFromTable = allTeamsFlat.find((r) => r.teamId === selectedTeamId) || null;
    const allTeamMatches = fixtures
      .filter((f) => f.homeId === selectedTeamId || f.awayId === selectedTeamId)
      .sort((a, b) => a.timestamp - b.timestamp);

    let fallbackName = rowFromTable?.teamName || '';
    let fallbackLogo = rowFromTable?.teamLogo || '';
    if (!fallbackName && allTeamMatches.length > 0) {
      const m0 = allTeamMatches[0];
      if (m0.homeId === selectedTeamId) {
        fallbackName = m0.homeName;
        fallbackLogo = m0.homeLogo;
      } else {
        fallbackName = m0.awayName;
        fallbackLogo = m0.awayLogo;
      }
    }

    const playedMatches = allTeamMatches.filter(
      (f) => FINISHED_SET.has(f.statusShort) || LIVE_SET.has(f.statusShort)
    );
    const upcomingMatches = allTeamMatches.filter(
      (f) => !FINISHED_SET.has(f.statusShort) && !LIVE_SET.has(f.statusShort)
    );

    return {
      teamId: selectedTeamId,
      teamName: fallbackName || 'Kulüp',
      teamLogo: fallbackLogo,
      row: rowFromTable,
      allTeamMatches,
      playedMatches,
      upcomingMatches
    };
  }, [selectedTeamId, allTeamsFlat, fixtures]);

  const activeMenuObj =
    LEAGUES_MENU.find((m) => m.menuKey === selectedMenuKey) || LEAGUES_MENU[0];

  const visibleMenuItems = useMemo(
    () =>
      categoryFilter === 'ALL'
        ? LEAGUES_MENU
        : LEAGUES_MENU.filter((m) => m.group === categoryFilter),
    [categoryFilter]
  );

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
            Türkiye & Avrupa Canlı Ligler Merkezİ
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

  const totalTeamsCount = activeStandingsRows.length || 18;

  return (
    <div className="min-h-screen bg-[#040917] text-slate-100 px-2.5 sm:px-6 py-5 pb-20">
      <div className="max-w-7xl mx-auto flex flex-col gap-4">
        {/* 1. KATMAN: BÖLGE FİLTRESİ + 24 LİG SEÇİCİ ŞERİT */}
        <div className="rounded-2xl border border-blue-500/30 bg-[#071126] p-3 shadow-xl flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 pb-2">
            {CATEGORY_TABS.map((ct) => (
              <button
                key={ct.key}
                type="button"
                onClick={() => setCategoryFilter(ct.key)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border cursor-pointer transition-colors ${
                  categoryFilter === ct.key
                    ? 'bg-sky-600 text-white border-sky-300'
                    : 'bg-[#040917] text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {ct.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {visibleMenuItems.map((item) => {
              const isActive = item.menuKey === selectedMenuKey;
              return (
                <button
                  key={item.menuKey}
                  type="button"
                  onClick={() => {
                    setSelectedMenuKey(item.menuKey);
                    setSelectedLeagueId(item.defaultApiId);
                  }}
                  className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 border-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.45)]'
                      : 'bg-[#040917] text-slate-200 border-slate-800 hover:border-sky-500/50 hover:text-white'
                  }`}
                >
                  <span className="text-base leading-none">{item.flag}</span>
                  <div className="flex flex-col text-left leading-tight">
                    <span>{item.name}</span>
                    <span
                      className={`text-[9px] font-bold ${
                        isActive ? 'text-slate-900/80' : 'text-slate-500'
                      }`}
                    >
                      {item.country}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* 3. LİG SEÇİLDİĞİNDE 1-2-3-4. GRUP ALT SEÇİCİSİ */}
          {activeMenuObj.subLeagues && (
            <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-slate-800">
              <span className="text-[10.5px] font-black text-amber-300 uppercase">
                🇹🇷 TFF 3. LİG GRUBU SEÇ:
              </span>
              {activeMenuObj.subLeagues.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedLeagueId(sub.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-black uppercase border cursor-pointer ${
                    selectedLeagueId === sub.id
                      ? 'bg-emerald-600 text-white border-emerald-300'
                      : 'bg-[#040917] text-slate-300 border-slate-700 hover:text-white'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 2. KATMAN: SEÇİLİ LİG ÜST BİLGİ + GÖRÜNÜM SEKMELERİ */}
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
                    2026–2027 SEZONU AKTİF
                  </span>
                )}
                {remainingQuota !== null && (
                  <span className="text-slate-400">• KOTA: {remainingQuota}</span>
                )}
              </div>
              <h1 className="text-base sm:text-xl font-black uppercase tracking-wider text-white truncate mt-0.5">
                {activeMenuObj.flag} {leagueTitle} ({activeMenuObj.country})
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-[#040917] p-1 rounded-xl border border-slate-800">
              {(
                [
                  { key: 'STANDINGS', label: '📊 PUAN & FİKSTÜR' },
                  { key: 'PLAYERS', label: '👑 GOL & ASİST (FOTOĞRAFLI)' },
                  { key: 'LEAGUE_STATS', label: '📈 İSTATİSTİKLER' }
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
              onClick={() => {
                fetchLeagueSeason(selectedLeagueId, false, true);
                if (mainViewTab === 'PLAYERS') fetchLeaguePlayers(selectedLeagueId, true);
              }}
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

        {/* ŞU AN CANLI OYNANAN MAÇLAR VİTRİNİ */}
        {liveFixturesNow.length > 0 && (
          <div className="rounded-2xl border border-emerald-500/50 bg-gradient-to-r from-emerald-950/60 via-[#071126] to-emerald-950/60 p-3.5 shadow-[0_0_25px_rgba(16,185,129,0.2)]">
            <div className="text-[11px] font-black uppercase tracking-widest text-emerald-300 mb-2.5 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
              ŞU AN CANLI OYNANAN {leagueTitle.toUpperCase()} MAÇLARI (KARTA TIKLA → FOTOĞRAFLI CANLI İNFO)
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
            {activeMenuObj.flag} {activeMenuObj.name} puan durumu ve tüm sezon fikstürü getiriliyor...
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
                  <div className="flex flex-col gap-2.5 px-4 py-3 bg-[#040a18] border-b border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">
                          CANLI PUAN CETVELİ
                        </h2>
                        <p className="text-[10px] text-sky-300/90 font-semibold mt-0.5">
                          Takıma tıklayarak hem tüm sezon maçlarını hem de <strong>fotoğraflı oyuncu kadrosunu</strong> açabilirsin.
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

                    {/* ÇOKLU GRUP SEÇİCİSİ (Örn: 2. Lig Beyaz Grup / Kırmızı Grup veya Şampiyonluk Grubu) */}
                    {computedGroups.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80">
                        {computedGroups.map((grp) => (
                          <button
                            key={grp.groupKey}
                            type="button"
                            onClick={() => setSelectedGroupKey(grp.groupKey)}
                            className={`px-3 py-1 rounded-lg text-[10.5px] font-black uppercase border cursor-pointer ${
                              activeGroupObj?.groupKey === grp.groupKey
                                ? 'bg-amber-500 text-slate-950 border-amber-200'
                                : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
                            }`}
                          >
                            {grp.groupName}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {activeStandingsRows.length === 0 ? (
                    <div className="p-10 text-center text-xs font-bold text-slate-400">
                      Bu aşama için lig puan tablosu bulunmuyor (Sağdaki fikstürden maç ve kadro kartlarını inceleyebilirsin).
                    </div>
                  ) : (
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
                          {activeStandingsRows.map((row) => {
                            const upperName = row.teamName.toLocaleUpperCase('tr-TR');
                            const isHighlightClub =
                              upperName.includes('GÖZTEPE') ||
                              upperName.includes('GOZTEPE') ||
                              upperName.includes('KARŞIYAKA') ||
                              upperName.includes('KARSIYAKA') ||
                              upperName.includes('ESKİŞEHİR') ||
                              upperName.includes('ESKISEHIR');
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
                                onClick={() => openTeamModal(row.teamId, 'FIXTURES')}
                                className={`cursor-pointer transition-colors ${
                                  row.liveMatch
                                    ? 'bg-emerald-950/30 hover:bg-emerald-950/50'
                                    : isSelected
                                    ? 'bg-blue-950/50'
                                    : isHighlightClub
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
                                      <span className="text-[9px] font-black text-emerald-400">
                                        ▲
                                      </span>
                                    )}
                                    {row.rankDelta < 0 && (
                                      <span className="text-[9px] font-black text-rose-400">
                                        ▼
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-2 font-black text-white">
                                  <div className="flex items-center justify-between gap-2 min-w-0">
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
                                          isHighlightClub ? 'text-amber-300' : 'text-white'
                                        }`}
                                      >
                                        {row.teamName}
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {row.liveMatch && (
                                        <span
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setMatchModalTab('EVENTS');
                                            setActiveMatchId(row.liveMatch!.fixture.id);
                                          }}
                                          className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9.5px] font-black animate-pulse"
                                          title="Canlı maç kartını aç"
                                        >
                                          {row.liveMatch.label}
                                        </span>
                                      )}
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openTeamModal(row.teamId, 'SQUAD');
                                        }}
                                        title={`${row.teamName} Fotoğraflı Oyuncu Kadrosu`}
                                        className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-slate-900 hover:bg-amber-500 text-slate-400 hover:text-slate-950 border border-slate-700 text-[9px] font-black uppercase cursor-pointer"
                                      >
                                        👥 KADRO
                                      </button>
                                    </div>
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
                  )}
                </div>

                {/* SAĞ 5 SÜTUN: HAFTALIK / TUR BAZLI FİKSTÜR VE MAÇ KARTLARI */}
                <div className="xl:col-span-5 rounded-2xl border border-slate-800 bg-[#071126] p-4 shadow-2xl flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        if (currentRoundIndex > 0) {
                          setSelectedRoundKey(rounds[currentRoundIndex - 1].key);
                        }
                      }}
                      disabled={currentRoundIndex <= 0}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-xs font-black text-sky-300 cursor-pointer shrink-0"
                    >
                      ◀ Önceki
                    </button>

                    <select
                      value={effectiveRoundKey}
                      onChange={(e) => setSelectedRoundKey(e.target.value)}
                      className="bg-[#040a18] border border-blue-500/40 text-amber-300 font-black text-xs sm:text-sm px-3 py-1.5 rounded-xl outline-none cursor-pointer flex-1 min-w-0 text-center"
                    >
                      {rounds.map((rd) => (
                        <option key={rd.key} value={rd.key} className="bg-[#071126] text-white">
                          {rd.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        if (currentRoundIndex < rounds.length - 1) {
                          setSelectedRoundKey(rounds[currentRoundIndex + 1].key);
                        }
                      }}
                      disabled={currentRoundIndex >= rounds.length - 1}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-xs font-black text-sky-300 cursor-pointer shrink-0"
                    >
                      Sonraki ▶
                    </button>
                  </div>

                  <div className="flex flex-col gap-2.5 max-h-[75vh] overflow-y-auto pr-1">
                    {roundFixtures.length === 0 ? (
                      <div className="py-8 text-center text-xs font-bold text-slate-400">
                        Bu haftaya / tura ait maç kaydı bulunamadı.
                      </div>
                    ) : (
                      roundFixtures.map((m) => {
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
            {/* GÖRÜNÜM 2: FOTOĞRAFLI GOL, ASİST, SKOR KATKISI VE KART KRALLIĞI       */}
            {/* ===================================================================== */}
            {mainViewTab === 'PLAYERS' && (
              <div className="flex flex-col gap-4">
                {playersLoading ? (
                  <div className="rounded-2xl border border-slate-800 bg-[#071126] p-12 text-center text-xs font-black uppercase tracking-widest text-amber-300 animate-pulse">
                    👑 {leagueTitle} fotoğraflı gol ve asist krallıkları yükleniyor...
                  </div>
                ) : (
                  <>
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
                                className="w-14 h-14 rounded-full object-cover border-2 border-amber-400/50 shrink-0 bg-slate-900"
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
                                    card.player.teamId && openTeamModal(card.player.teamId, 'SQUAD')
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
                            <div className="text-[10px] font-bold text-slate-400">
                              {card.subText}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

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
                          Kulüp adına tıklayarak takımın tüm fotoğraflı kadrosunu açabilirsin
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
                                          className="w-9 h-9 rounded-full object-cover bg-slate-900 border border-slate-700 shrink-0"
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
                                      onClick={() => p.teamId && openTeamModal(p.teamId, 'SQUAD')}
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
                                      <span className="font-bold text-slate-200 truncate max-w-[140px]">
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
                                        className="w-8 h-8 rounded-full object-cover shrink-0 bg-slate-900"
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
                                        className="w-8 h-8 rounded-full object-cover shrink-0 bg-slate-900"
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
                  </>
                )}
              </div>
            )}

            {/* ===================================================================== */}
            {/* GÖRÜNÜM 3: LİG & TAKIM GENEL İSTATİSTİKLERİ                           */}
            {/* ===================================================================== */}
            {mainViewTab === 'LEAGUE_STATS' && (
              <div className="flex flex-col gap-5">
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

                {leagueAnalytics.bestAttack.length > 0 && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="rounded-2xl border border-emerald-500/35 bg-[#071126] overflow-hidden shadow-xl">
                      <div className="px-4 py-3 bg-[#040a18] border-b border-slate-800 text-xs font-black uppercase tracking-wider text-emerald-300">
                        🔥 EN ÇOK GOL ATAN TAKIMLAR
                      </div>
                      <div className="divide-y divide-slate-800/70">
                        {leagueAnalytics.bestAttack.map((t, i) => (
                          <div
                            key={t.teamId}
                            onClick={() => openTeamModal(t.teamId, 'SQUAD')}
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
                            onClick={() => openTeamModal(t.teamId, 'SQUAD')}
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
                )}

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
                            <span>{m.roundLabel}</span>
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

      {/* ========================================================================= */}
      {/* MODAL 1: KULÜP KARTI (TÜM SEZON FİKSTÜRÜ + FOTOĞRAFLI TAM OYUNCU KADROSU) */}
      {/* ========================================================================= */}
      {selectedTeamInfo && (
        <div
          onClick={() => setSelectedTeamId(null)}
          className="fixed inset-0 z-[220] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[90vh] rounded-2xl border border-blue-500/40 bg-[#071126] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="p-4 sm:p-5 bg-gradient-to-r from-[#09193a] via-[#071126] to-[#040a18] border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {selectedTeamInfo.teamLogo && (
                  <img
                    src={selectedTeamInfo.teamLogo}
                    alt=""
                    className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0 drop-shadow-lg"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                    {leagueTitle}
                    {selectedTeamInfo.row ? ` • SIRA #${selectedTeamInfo.row.displayRank}` : ''}
                  </div>
                  <h3 className="text-base sm:text-xl font-black uppercase text-white truncate">
                    {selectedTeamInfo.teamName}
                  </h3>
                  {selectedTeamInfo.row && (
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
                  )}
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

            <div className="grid grid-cols-2 bg-[#040917] border-b border-slate-800">
              <button
                type="button"
                onClick={() => setTeamModalSection('FIXTURES')}
                className={`py-3 text-xs font-black uppercase tracking-wider border-b-2 cursor-pointer transition-colors ${
                  teamModalSection === 'FIXTURES'
                    ? 'border-sky-400 text-sky-300 bg-blue-950/30'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                📅 SEZON FİKSTÜRÜ ({selectedTeamInfo.allTeamMatches.length})
              </button>
              <button
                type="button"
                onClick={() => setTeamModalSection('SQUAD')}
                className={`py-3 text-xs font-black uppercase tracking-wider border-b-2 cursor-pointer transition-colors ${
                  teamModalSection === 'SQUAD'
                    ? 'border-amber-400 text-amber-300 bg-amber-950/20'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                👥 FOTOĞRAFLI TAKIM KADROSU
              </button>
            </div>

            {teamModalSection === 'FIXTURES' ? (
              <>
                <div className="px-4 py-2.5 bg-[#040a18] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        {
                          key: 'ALL',
                          label: `TÜMÜ (${selectedTeamInfo.allTeamMatches.length})`
                        },
                        {
                          key: 'PLAYED',
                          label: `OYNANAN (${selectedTeamInfo.playedMatches.length})`
                        },
                        {
                          key: 'UPCOMING',
                          label: `KALAN (${selectedTeamInfo.upcomingMatches.length})`
                        }
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setTeamFilterMode(tab.key)}
                        className={`px-3 py-1 rounded-xl text-[10.5px] font-black uppercase cursor-pointer border ${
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
                    Maça tıklayarak canlı maç kartını açabilirsin
                  </span>
                </div>

                <div className="p-3 sm:p-4 overflow-y-auto flex-1 space-y-2">
                  {(teamFilterMode === 'PLAYED'
                    ? selectedTeamInfo.playedMatches
                    : teamFilterMode === 'UPCOMING'
                    ? selectedTeamInfo.upcomingMatches
                    : selectedTeamInfo.allTeamMatches
                  ).map((m) => {
                    const isHome = m.homeId === selectedTeamInfo.teamId;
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
                          <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[10px] font-black text-amber-300 shrink-0">
                            {m.roundLabel}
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
              </>
            ) : (
              <div className="p-4 overflow-y-auto flex-1">
                {squadLoading ? (
                  <div className="py-12 text-center text-xs font-black uppercase tracking-widest text-amber-300 animate-pulse">
                    👥 {selectedTeamInfo.teamName} oyuncu fotoğrafları ve kadrosu yükleniyor...
                  </div>
                ) : squadPlayers.length === 0 ? (
                  <div className="py-10 text-center text-xs font-bold text-slate-400">
                    Bu kulüp için kayıtlı kadro listesi bulunamadı.
                  </div>
                ) : (
                  <div className="flex flex-col gap-5">
                    {(['Goalkeeper', 'Defender', 'Midfielder', 'Attacker'] as const).map((posKey) => {
                      const posList = squadPlayers.filter((pl) => pl.position === posKey);
                      if (posList.length === 0) return null;
                      return (
                        <div key={posKey} className="flex flex-col gap-2.5">
                          <div className="text-xs font-black uppercase tracking-wider text-amber-300 border-b border-slate-800 pb-1.5">
                            {POS_TR_LABELS[posKey]} ({posList.length})
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                            {posList.map((pl) => (
                              <div
                                key={pl.id || pl.name}
                                className="flex items-center gap-3 rounded-xl border border-slate-800 bg-[#040a18] hover:border-amber-400/50 p-2.5 transition-colors"
                              >
                                <img
                                  src={pl.photo}
                                  alt={pl.name}
                                  className="w-12 h-12 rounded-full object-cover bg-slate-900 border border-slate-700 shrink-0"
                                  loading="lazy"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs sm:text-[13px] font-black text-white truncate">
                                    {pl.name}
                                  </div>
                                  <div className="flex items-center gap-2 mt-1 text-[10.5px] font-bold text-slate-400">
                                    {pl.number !== null && pl.number !== undefined && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 font-black tabular-nums">
                                        #{pl.number}
                                      </span>
                                    )}
                                    {pl.age ? <span>{pl.age} yaş</span> : null}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: FOTOĞRAFLI CANLI MAÇ KARTI (OLAYLAR • KADROLAR • YILDIZLAR • İST) */}
      {/* ========================================================================= */}
      {activeMatchId !== null && (
        <div
          onClick={() => setActiveMatchId(null)}
          className="fixed inset-0 z-[250] bg-black/85 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[92vh] rounded-2xl border border-sky-400/50 bg-[#060f22] shadow-[0_20px_70px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-[#040917] border-b border-slate-800 flex items-center justify-between">
              <span className="text-[10.5px] font-black uppercase tracking-widest text-sky-300 truncate pr-2">
                {matchDetail
                  ? `${matchDetail.leagueName} • ${matchDetail.roundLabel}`
                  : 'MAÇ KARTI YÜKLENİYOR...'}
              </span>
              <button
                type="button"
                onClick={() => setActiveMatchId(null)}
                className="px-3 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-600 text-rose-200 hover:text-white border border-rose-500/40 text-xs font-black cursor-pointer shrink-0"
              >
                KAPAT ✕
              </button>
            </div>

            {matchDetailLoading || !matchDetail ? (
              <div className="p-12 text-center text-xs font-black uppercase tracking-widest text-sky-300 animate-pulse">
                📡 Canlı maç kartı, oyuncu fotoğrafları, kadrolar ve istatistikler çekiliyor...
              </div>
            ) : (
              <>
                <div className="p-4 sm:p-6 bg-gradient-to-b from-[#0b1d42] via-[#071229] to-[#040a18] border-b border-slate-800">
                  <div className="flex flex-wrap items-center justify-center gap-2.5 text-[10.5px] font-bold text-slate-300 mb-4">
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
                        const tid = matchDetail.homeTeam.id;
                        setActiveMatchId(null);
                        openTeamModal(tid, 'SQUAD');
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

                    <div className="flex flex-col items-center justify-center shrink-0 min-w-[115px] sm:min-w-[145px]">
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
                        const tid = matchDetail.awayTeam.id;
                        setActiveMatchId(null);
                        openTeamModal(tid, 'SQUAD');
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

                <div className="grid grid-cols-4 bg-[#040917] border-b border-slate-800">
                  {(
                    [
                      { key: 'EVENTS', label: `⚽ OLAYLAR (${matchDetail.events.length})` },
                      { key: 'LINEUPS', label: '👕 İLK 11' },
                      { key: 'STARS', label: '⭐ YILDIZLAR' },
                      { key: 'STATS', label: '📈 İSTATİSTİK' }
                    ] as const
                  ).map((tb) => (
                    <button
                      key={tb.key}
                      type="button"
                      onClick={() => setMatchModalTab(tb.key)}
                      className={`py-2.5 px-1 text-[10px] sm:text-xs font-black uppercase tracking-wider border-b-2 cursor-pointer transition-colors ${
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
                                <>
                                  <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 font-black text-[10px] tabular-nums shrink-0">
                                    {minStr}
                                  </span>
                                  <span className="text-sm shrink-0">{icon}</span>
                                  {ev.playerPhoto && (
                                    <img
                                      src={ev.playerPhoto}
                                      alt=""
                                      className="w-8 h-8 rounded-full object-cover bg-slate-900 border border-slate-700 shrink-0"
                                      loading="lazy"
                                    />
                                  )}
                                </>
                              )}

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

                              {!isHomeEv && (
                                <>
                                  {ev.playerPhoto && (
                                    <img
                                      src={ev.playerPhoto}
                                      alt=""
                                      className="w-8 h-8 rounded-full object-cover bg-slate-900 border border-slate-700 shrink-0"
                                      loading="lazy"
                                    />
                                  )}
                                  <span className="text-sm shrink-0">{icon}</span>
                                  <span className="px-2 py-0.5 rounded bg-sky-950 text-sky-300 font-black text-[10px] tabular-nums shrink-0">
                                    {minStr}
                                  </span>
                                </>
                              )}
                            </div>
                          );
                        })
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
                            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                              <div className="min-w-0">
                                <div className="text-xs font-black text-amber-300 uppercase truncate">
                                  {ln.teamName} {ln.formation ? `(${ln.formation})` : ''}
                                </div>
                                {ln.coachName && (
                                  <div className="text-[10.5px] text-slate-400 font-semibold truncate">
                                    T. Direktör: {ln.coachName}
                                  </div>
                                )}
                              </div>
                              {ln.coachPhoto && (
                                <img
                                  src={ln.coachPhoto}
                                  alt=""
                                  className="w-9 h-9 rounded-full object-cover border border-slate-700 shrink-0 bg-slate-900"
                                />
                              )}
                            </div>

                            <div className="text-[10px] font-black text-emerald-400 uppercase">
                              İLK 11
                            </div>
                            <div className="flex flex-col gap-1.5">
                              {ln.startXI.map((p) => (
                                <div
                                  key={p.id || p.name}
                                  className="flex items-center justify-between gap-2 text-xs bg-slate-950/60 px-2 py-1.5 rounded-lg border border-slate-800/60"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    {p.photo && (
                                      <img
                                        src={p.photo}
                                        alt=""
                                        className="w-7 h-7 rounded-full object-cover bg-slate-900 shrink-0"
                                        loading="lazy"
                                      />
                                    )}
                                    <span className="font-bold text-white truncate">
                                      <span className="inline-block w-5 text-amber-300 font-black tabular-nums">
                                        {p.number}
                                      </span>{' '}
                                      {p.name}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {p.rating && (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-500/40 text-emerald-300 text-[10px] font-black tabular-nums">
                                        {p.rating}
                                      </span>
                                    )}
                                    <span className="text-[10px] font-black text-slate-500">
                                      {p.pos}
                                    </span>
                                  </div>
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
                                      className="flex items-center justify-between gap-2 text-[11px] px-1.5 py-1"
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        {p.photo && (
                                          <img
                                            src={p.photo}
                                            alt=""
                                            className="w-6 h-6 rounded-full object-cover bg-slate-900 shrink-0"
                                            loading="lazy"
                                          />
                                        )}
                                        <span className="font-semibold text-slate-300 truncate">
                                          <span className="inline-block w-5 text-slate-500 font-bold tabular-nums">
                                            {p.number}
                                          </span>{' '}
                                          {p.name}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        {p.rating && (
                                          <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-sky-300 text-[9.5px] font-black tabular-nums">
                                            {p.rating}
                                          </span>
                                        )}
                                        <span className="text-[9.5px] font-bold text-slate-600">
                                          {p.pos}
                                        </span>
                                      </div>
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

                  {matchModalTab === 'STARS' && (
                    <div className="flex flex-col gap-2.5">
                      {!matchDetail.topPerformers || matchDetail.topPerformers.length === 0 ? (
                        <div className="py-8 text-center text-xs font-bold text-slate-400">
                          Bu maç için oyuncu reyting puanları henüz oluşmadı.
                        </div>
                      ) : (
                        matchDetail.topPerformers.map((sp, idx) => (
                          <div
                            key={sp.id || idx}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#040a18] px-3.5 py-2.5"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="w-5 text-xs font-black text-amber-300 tabular-nums shrink-0">
                                #{idx + 1}
                              </span>
                              {sp.photo && (
                                <img
                                  src={sp.photo}
                                  alt={sp.name}
                                  className="w-11 h-11 rounded-full object-cover bg-slate-900 border border-amber-400/40 shrink-0"
                                  loading="lazy"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="text-xs sm:text-sm font-black text-white truncate">
                                  {sp.name}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-bold text-slate-400 mt-0.5">
                                  <span className="text-sky-300">{sp.teamName}</span>
                                  <span>• {sp.minutes}&apos;</span>
                                  {sp.goals > 0 && (
                                    <span className="text-emerald-400">⚽ {sp.goals} Gol</span>
                                  )}
                                  {sp.assists > 0 && (
                                    <span className="text-amber-300">🎯 {sp.assists} Asist</span>
                                  )}
                                  {sp.keyPasses > 0 && <span>🔑 {sp.keyPasses} Kilit Pas</span>}
                                </div>
                              </div>
                            </div>

                            <span className="px-3 py-1 rounded-xl bg-amber-500/20 border border-amber-400 text-amber-300 font-black text-sm tabular-nums shrink-0">
                              ⭐ {sp.rating}
                            </span>
                          </div>
                        ))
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
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}