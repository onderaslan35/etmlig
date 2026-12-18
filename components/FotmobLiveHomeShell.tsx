'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { getCustomLeagueTheme } from '@/components/LeagueThemeStudioModal';

const ClubOverviewModal = dynamic(() => import('@/components/ClubOverviewModal'), {
  ssr: false
});

export type ShellVisualMode = 'fotmob' | 'ebook-light' | 'ebook-dark' | 'etml-classic';

export const FOLLOWED_LEAGUES_KEY = 'etml_world_followed_leagues_v1';
export const FOLLOWED_TEAMS_KEY = 'etml_world_followed_teams_v1';
export const DEFAULT_FIVE_FAV_MENU_KEYS = [
  'TR_203',
  'TR_204',
  'UEFA_2',
  'UEFA_3',
  'UEFA_848'
];

interface PublishedLeagueItem {
  menuKey: string;
  apiId: string;
  name: string;
  shortName: string;
  country: string;
  isTop?: boolean;
}

interface FollowedTeamItem {
  teamId: number;
  name: string;
  leagueId: string;
  leagueTitle: string;
  logo: string;
}

const PUBLISHED_LEAGUES: PublishedLeagueItem[] = [
  // TÜRKİYE
  { menuKey: 'TR_203', apiId: '203', name: 'Trendyol Süper Lig', shortName: 'Süper Lig', country: 'Türkiye', isTop: true },
  { menuKey: 'TR_204', apiId: '204', name: 'Trendyol 1. Lig', shortName: '1. Lig', country: 'Türkiye' },
  { menuKey: 'TR_206', apiId: '206', name: 'Ziraat Türkiye Kupası', shortName: 'Türkiye Kupası', country: 'Türkiye', isTop: true },
  { menuKey: 'TR_551', apiId: '551', name: 'Turkcell Süper Kupa', shortName: 'Süper Kupa', country: 'Türkiye' },
  { menuKey: 'TR_205', apiId: '205', name: 'Nesine 2. Lig', shortName: '2. Lig', country: 'Türkiye' },
  { menuKey: 'TR_3LIG', apiId: '552', name: 'Nesine 3. Lig - 1. Grup', shortName: '3. Lig (1.G)', country: 'Türkiye' },
  { menuKey: 'TR_3LIG_2', apiId: '553', name: 'Nesine 3. Lig - 2. Grup', shortName: '3. Lig (2.G)', country: 'Türkiye' },
  { menuKey: 'TR_3LIG_3', apiId: '554', name: 'Nesine 3. Lig - 3. Grup', shortName: '3. Lig (3.G)', country: 'Türkiye' },
  { menuKey: 'TR_3LIG_4', apiId: '1027', name: 'Nesine 3. Lig - 4. Grup', shortName: '3. Lig (4.G)', country: 'Türkiye' },

  // ULUSLARARASI (UEFA & FIFA)
  { menuKey: 'UEFA_2', apiId: '2', name: 'UEFA Şampiyonlar Ligi', shortName: 'Şampiyonlar Ligi', country: 'Uluslararası', isTop: true },
  { menuKey: 'UEFA_3', apiId: '3', name: 'UEFA Avrupa Ligi', shortName: 'Avrupa Ligi', country: 'Uluslararası', isTop: true },
  { menuKey: 'UEFA_848', apiId: '848', name: 'UEFA Konferans Ligi', shortName: 'Konferans Ligi', country: 'Uluslararası', isTop: true },
  { menuKey: 'UEFA_531', apiId: '531', name: 'UEFA Süper Kupa', shortName: 'UEFA Süper Kupa', country: 'Uluslararası' },
  { menuKey: 'UEFA_5', apiId: '5', name: 'Avrupa Uluslar Ligi', shortName: 'Uluslar Ligi', country: 'Uluslararası' },
  { menuKey: 'FIFA_1168', apiId: '1168', name: 'FIFA Intercontinental Cup', shortName: 'Kıtalararası Kupa', country: 'Uluslararası' },
  { menuKey: 'FIFA_15', apiId: '15', name: 'FIFA Kulüpler Dünya Kupası', shortName: 'Kulüpler Dünya Kupası', country: 'Uluslararası' },
  { menuKey: 'FIFA_32', apiId: '32', name: 'Dünya Kupası Elemeleri', shortName: 'Dünya Kupası Elem.', country: 'Uluslararası' },

  // İNGİLTERE
  { menuKey: 'BIG_39', apiId: '39', name: 'Premier League', shortName: 'Premier League', country: 'İngiltere', isTop: true },
  { menuKey: 'BIG_40', apiId: '40', name: 'Championship', shortName: 'Championship', country: 'İngiltere' },
  { menuKey: 'CUP_45', apiId: '45', name: 'FA Cup', shortName: 'FA Cup', country: 'İngiltere' },
  { menuKey: 'CUP_48', apiId: '48', name: 'Carabao Cup (EFL)', shortName: 'EFL Cup', country: 'İngiltere' },

  // İSPANYA
  { menuKey: 'BIG_140', apiId: '140', name: 'LaLiga', shortName: 'LaLiga', country: 'İspanya', isTop: true },
  { menuKey: 'CUP_143', apiId: '143', name: 'Copa del Rey', shortName: 'Copa del Rey', country: 'İspanya' },

  // ALMANYA
  { menuKey: 'BIG_78', apiId: '78', name: 'Bundesliga', shortName: 'Bundesliga', country: 'Almanya', isTop: true },
  { menuKey: 'BIG_79', apiId: '79', name: '2. Bundesliga', shortName: '2. Bundesliga', country: 'Almanya' },
  { menuKey: 'CUP_81', apiId: '81', name: 'DFB-Pokal', shortName: 'DFB-Pokal', country: 'Almanya' },

  // İTALYA
  { menuKey: 'BIG_135', apiId: '135', name: 'Serie A', shortName: 'Serie A', country: 'İtalya', isTop: true },
  { menuKey: 'CUP_137', apiId: '137', name: 'Coppa Italia', shortName: 'Coppa Italia', country: 'İtalya' },

  // FRANSA
  { menuKey: 'BIG_61', apiId: '61', name: 'Ligue 1', shortName: 'Ligue 1', country: 'Fransa', isTop: true },
  { menuKey: 'CUP_66', apiId: '66', name: 'Coupe de France', shortName: 'Coupe de France', country: 'Fransa' },

  // DİĞER YAYINLANAN AVRUPA LİGLERİ
  { menuKey: 'EU_88', apiId: '88', name: 'Eredivisie', shortName: 'Eredivisie', country: 'Hollanda' },
  { menuKey: 'EU_94', apiId: '94', name: 'Primeira Liga', shortName: 'Primeira Liga', country: 'Portekiz' },
  { menuKey: 'CUP_96', apiId: '96', name: 'Taça de Portugal', shortName: 'Taça de Portugal', country: 'Portekiz' },
  { menuKey: 'EU_144', apiId: '144', name: 'Jupiler Pro League', shortName: 'Pro League', country: 'Belçika' },
  { menuKey: 'EU_179', apiId: '179', name: 'Premiership', shortName: 'Premiership', country: 'İskoçya' },
  { menuKey: 'EU_218', apiId: '218', name: 'Bundesliga', shortName: 'Bundesliga (AUT)', country: 'Avusturya' },
  { menuKey: 'EU_197', apiId: '197', name: 'Super League 1', shortName: 'Super League 1', country: 'Yunanistan' },
  { menuKey: 'EU_207', apiId: '207', name: 'Super League', shortName: 'Super League (SUI)', country: 'İsviçre' },
  { menuKey: 'EU_119', apiId: '119', name: 'Superliga', shortName: 'Superliga', country: 'Danimarka' },
  { menuKey: 'EU_172', apiId: '172', name: 'First League', shortName: 'First League', country: 'Bulgaristan' },
  { menuKey: 'EU_106', apiId: '106', name: 'Ekstraklasa', shortName: 'Ekstraklasa', country: 'Polonya' },
  { menuKey: 'EU_345', apiId: '345', name: 'Czech Liga', shortName: 'Czech Liga', country: 'Çekya' },
  { menuKey: 'EU_210', apiId: '210', name: 'HNL', shortName: 'HNL', country: 'Hırvatistan' },
  { menuKey: 'EU_286', apiId: '286', name: 'Super Liga', shortName: 'Super Liga', country: 'Sırbistan' },
  { menuKey: 'EU_333', apiId: '333', name: 'Premier League', shortName: 'Premier League (UKR)', country: 'Ukrayna' },
  { menuKey: 'EU_103', apiId: '103', name: 'Eliteserien', shortName: 'Eliteserien', country: 'Norveç' },
  { menuKey: 'EU_113', apiId: '113', name: 'Allsvenskan', shortName: 'Allsvenskan', country: 'İsveç' }
];

const TOP_LEAGUES_ORDER = [
  'BIG_39',
  'TR_203',
  'UEFA_2',
  'BIG_140',
  'BIG_78',
  'UEFA_3',
  'BIG_135',
  'UEFA_848',
  'BIG_61',
  'TR_206'
];

const PRESET_TEAMS: FollowedTeamItem[] = [
  { teamId: 777, name: 'Türkiye', leagueId: '5', leagueTitle: 'Avrupa Uluslar Ligi', logo: 'https://media.api-sports.io/football/teams/777.png' },
  { teamId: 994, name: 'Göztepe', leagueId: '203', leagueTitle: 'Trendyol Süper Lig', logo: 'https://media.api-sports.io/football/teams/994.png' },
  { teamId: 645, name: 'Galatasaray', leagueId: '203', leagueTitle: 'Trendyol Süper Lig', logo: 'https://media.api-sports.io/football/teams/645.png' },
  { teamId: 611, name: 'Fenerbahçe', leagueId: '203', leagueTitle: 'Trendyol Süper Lig', logo: 'https://media.api-sports.io/football/teams/611.png' },
  { teamId: 549, name: 'Beşiktaş', leagueId: '203', leagueTitle: 'Trendyol Süper Lig', logo: 'https://media.api-sports.io/football/teams/549.png' },
  { teamId: 998, name: 'Trabzonspor', leagueId: '203', leagueTitle: 'Trendyol Süper Lig', logo: 'https://media.api-sports.io/football/teams/998.png' },
  { teamId: 3603, name: 'Karşıyaka', leagueId: '552', leagueTitle: 'Nesine 3. Lig', logo: 'https://media.api-sports.io/football/teams/3603.png' },
  { teamId: 1002, name: 'Samsunspor', leagueId: '203', leagueTitle: 'Trendyol Süper Lig', logo: 'https://media.api-sports.io/football/teams/1002.png' },
  { teamId: 3574, name: 'Kocaelispor', leagueId: '203', leagueTitle: 'Trendyol Süper Lig', logo: 'https://media.api-sports.io/football/teams/3574.png' },
  { teamId: 1001, name: 'Bursaspor', leagueId: '204', leagueTitle: 'Trendyol 1. Lig', logo: 'https://media.api-sports.io/football/teams/1001.png' },
  { teamId: 541, name: 'Real Madrid', leagueId: '140', leagueTitle: 'LaLiga', logo: 'https://media.api-sports.io/football/teams/541.png' },
  { teamId: 529, name: 'Barcelona', leagueId: '140', leagueTitle: 'LaLiga', logo: 'https://media.api-sports.io/football/teams/529.png' },
  { teamId: 40, name: 'Liverpool', leagueId: '39', leagueTitle: 'Premier League', logo: 'https://media.api-sports.io/football/teams/40.png' },
  { teamId: 42, name: 'Arsenal', leagueId: '39', leagueTitle: 'Premier League', logo: 'https://media.api-sports.io/football/teams/42.png' },
  { teamId: 50, name: 'Manchester City', leagueId: '39', leagueTitle: 'Premier League', logo: 'https://media.api-sports.io/football/teams/50.png' },
  { teamId: 157, name: 'Bayern Münih', leagueId: '78', leagueTitle: 'Bundesliga', logo: 'https://media.api-sports.io/football/teams/157.png' },
  { teamId: 505, name: 'Inter', leagueId: '135', leagueTitle: 'Serie A', logo: 'https://media.api-sports.io/football/teams/505.png' },
  { teamId: 85, name: 'PSG', leagueId: '61', leagueTitle: 'Ligue 1', logo: 'https://media.api-sports.io/football/teams/85.png' }
];

const MINI_TABLE_MEMORY_CACHE: Record<string, { ts: number; payload: any }> = {};

function normStr(s: string): string {
  return String(s || '')
    .replace(/\./g, '')
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C')
    .replace(/\s+/g, ' ')
    .trim();
}

function getLeagueIconSrc(item: PublishedLeagueItem): string {
  const custom = getCustomLeagueTheme(item.name)?.logoUrl;
  if (custom) return custom;
  if (item.apiId === '2') return '/logos/ucl-dark.png?v=2';
  if (item.apiId === '3') return '/logos/uel-dark.png?v=2';
  if (item.apiId === '848') return '/logos/uecl-dark.png?v=2';
  if (item.apiId === '206') return '/logos/ztk-dark.png?v=1';
  if (item.apiId === '203') return 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/71.png';
  if (item.apiId === '204') return 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/165.png';
  return `https://media.api-sports.io/football/leagues/${item.apiId}.png`;
}

function getLeagueLogoFilter(apiId: string, isLight: boolean): React.CSSProperties | undefined {
  if (isLight && ['2', '3', '848', '206'].includes(apiId)) {
    return { filter: 'brightness(0.2) contrast(1.2)' };
  }
  if (!isLight && (apiId === '39' || apiId === '61')) {
    return { filter: 'brightness(0) invert(1)' };
  }
  return undefined;
}

function resolveMiniZoneBar(description: string, rank: number, total: number, leagueId: string): string {
  const d = String(description || '').toLowerCase();
  if (d.includes('relegation')) return '#e53935';
  if (d.includes('champions league')) return d.includes('qualif') ? '#8bc34a' : '#00985f';
  if (d.includes('europa league')) return '#2196f3';
  if (d.includes('conference league')) return '#00bcd4';
  if (d.includes('next round') || d.includes('8th finals') || d.includes('round of 16') || d.includes('promotion')) {
    return '#00985f';
  }
  if (d.includes('play-off')) return '#2196f3';

  if (leagueId === '203') {
    if (rank === 1) return '#00985f';
    if (rank === 2) return '#8bc34a';
    if (rank === 3) return '#2196f3';
    if (rank === 4) return '#00bcd4';
    if (total >= 16 && rank > total - 3) return '#e53935';
  } else if (['2', '3', '848'].includes(leagueId)) {
    if (rank <= 8) return '#00985f';
    if (rank <= 24) return '#2196f3';
  } else if (leagueId === '204') {
    if (rank <= 2) return '#00985f';
    if (rank <= 7) return '#2196f3';
    if (total >= 16 && rank > total - 4) return '#e53935';
  }
  return '';
}

export interface FotmobLiveHomeShellProps {
  visualMode: ShellVisualMode;
  favoriteTeamName?: string;
  onNavigateLeague: (apiLeagueId: string, menuKey?: string) => void;
  onOpenMatch?: (fixtureId: number, categoryTitle?: string) => void;
  onOpenPlayer?: (
    playerId: number,
    playerName?: string,
    playerPhoto?: string,
    teamName?: string,
    teamLogo?: string
  ) => void;
  children: React.ReactNode;
}

export default function FotmobLiveHomeShell({
  visualMode,
  favoriteTeamName,
  onNavigateLeague,
  onOpenMatch,
  children
}: FotmobLiveHomeShellProps) {
  const isLight = visualMode === 'ebook-light';

  const ui = isLight
    ? {
        cardBg: 'bg-[#ffffff] border-[#d6d5d0] text-[#0f172a]',
        subBg: 'bg-[#eef1f6]',
        divider: 'border-[#e2e1dc] divide-[#e2e1dc]',
        rowHover: 'hover:bg-[#f3f4f6]',
        muted: 'text-[#64748b]',
        inputBg: 'bg-[#f4f6f9] border-[#cbd2de] text-[#0f172a]'
      }
    : visualMode === 'etml-classic'
    ? {
        cardBg: 'bg-[#071126] border-[#1e293b] text-white',
        subBg: 'bg-[#0c1a38]',
        divider: 'border-[#1e293b] divide-[#1e293b]/80',
        rowHover: 'hover:bg-[#10224a]/70',
        muted: 'text-[#94a3b8]',
        inputBg: 'bg-[#040917] border-[#1e293b] text-white'
      }
    : {
        cardBg: 'bg-[#1a1a1a] border-[#2a2a2a] text-[#f3f4f6]',
        subBg: 'bg-[#252525]',
        divider: 'border-[#282828] divide-[#262626]',
        rowHover: 'hover:bg-[#242424]',
        muted: 'text-[#9e9e9e]',
        inputBg: 'bg-[#121212] border-[#2e2e2e] text-white'
      };

  // 1) TAKİP EDİLEN LİGLER (VARSAYILAN 5 FAVORİ LİG)
  const [followedMenuKeys, setFollowedMenuKeys] = useState<string[]>(DEFAULT_FIVE_FAV_MENU_KEYS);
  const [isEditingLeagues, setIsEditingLeagues] = useState<boolean>(false);
  const [showAllFollowedLeagues, setShowAllFollowedLeagues] = useState<boolean>(false);

  // 2) TAKİP EDİLEN TAKIMLAR
  const [followedTeams, setFollowedTeams] = useState<FollowedTeamItem[]>([]);
  const [isEditingTeams, setIsEditingTeams] = useState<boolean>(false);
  const [teamPickerQuery, setTeamPickerQuery] = useState<string>('');

  // 3) TÜM LİGLER AKORDİYON & FİLTRE
  const [isAllLeaguesOpen, setIsAllLeaguesOpen] = useState<boolean>(true);
  const [allLeaguesFilter, setAllLeaguesFilter] = useState<string>('');
  const [expandedCountries, setExpandedCountries] = useState<Record<string, boolean>>({
    Türkiye: true
  });

  // 4) MOBİL HIZLI ÇEKMECE (MASAÜSTÜNDE OTOMATİK 3 SÜTUN)
  const [mobilePanel, setMobilePanel] = useState<'NONE' | 'LEFT' | 'RIGHT'>('NONE');

  // 5) SAĞ SÜTUN MİNİ PUAN TABLOSU DURUMLARI
  const [miniSlideIdx, setMiniSlideIdx] = useState<number>(0);
  const [miniGroupIdx, setMiniGroupIdx] = useState<number>(0);
  const [miniData, setMiniData] = useState<any>(null);
  const [miniLoading, setMiniLoading] = useState<boolean>(false);
  const [logoOverrides, setLogoOverrides] = useState<
    Record<string, { url?: string; effect?: string }>
  >({});

  // KULÜP DETAY PENCERESİ
  const [activeClubModal, setActiveClubModal] = useState<{
    teamId: number;
    teamName: string;
    teamLogo: string;
    leagueId: string;
    leagueTitle: string;
    standingsRows: any[];
  } | null>(null);

  useEffect(() => {
    try {
      const rawLg = localStorage.getItem(FOLLOWED_LEAGUES_KEY);
      if (rawLg) {
        const parsed = JSON.parse(rawLg);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setFollowedMenuKeys(parsed);
        } else {
          localStorage.setItem(FOLLOWED_LEAGUES_KEY, JSON.stringify(DEFAULT_FIVE_FAV_MENU_KEYS));
        }
      } else {
        localStorage.setItem(FOLLOWED_LEAGUES_KEY, JSON.stringify(DEFAULT_FIVE_FAV_MENU_KEYS));
      }
    } catch {}

    try {
      const rawOv = localStorage.getItem('etml_ligler_logo_overrides_v1');
      if (rawOv) {
        const parsedOv = JSON.parse(rawOv);
        if (parsedOv && typeof parsedOv === 'object') setLogoOverrides(parsedOv);
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      const rawTm = localStorage.getItem(FOLLOWED_TEAMS_KEY);
      if (rawTm) {
        const parsed = JSON.parse(rawTm);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setFollowedTeams(parsed);
          return;
        }
      }
    } catch {}

    const seed: FollowedTeamItem[] = [PRESET_TEAMS[0]]; // Türkiye
    if (favoriteTeamName) {
      const favNorm = normStr(favoriteTeamName);
      const matched = PRESET_TEAMS.find(
        (p) => normStr(p.name) === favNorm || normStr(p.name).includes(favNorm)
      );
      if (matched && !seed.some((s) => s.teamId === matched.teamId)) {
        seed.unshift(matched);
      }
    }
    setFollowedTeams(seed);
  }, [favoriteTeamName]);

  const toggleFollowedLeague = (menuKey: string) => {
    setFollowedMenuKeys((prev) => {
      const exists = prev.includes(menuKey);
      const next = exists ? prev.filter((k) => k !== menuKey) : [...prev, menuKey];
      const safeNext = next.length > 0 ? next : DEFAULT_FIVE_FAV_MENU_KEYS;
      try {
        localStorage.setItem(FOLLOWED_LEAGUES_KEY, JSON.stringify(safeNext));
      } catch {}
      return safeNext;
    });
  };

  const toggleFollowedTeam = (team: FollowedTeamItem) => {
    setFollowedTeams((prev) => {
      const exists = prev.some((t) => t.teamId === team.teamId);
      const next = exists ? prev.filter((t) => t.teamId !== team.teamId) : [...prev, team];
      try {
        localStorage.setItem(FOLLOWED_TEAMS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const followedLeagueObjects = useMemo(() => {
    const mapped = followedMenuKeys
      .map((mk) => PUBLISHED_LEAGUES.find((l) => l.menuKey === mk))
      .filter((x): x is PublishedLeagueItem => Boolean(x));
    return mapped.length > 0
      ? mapped
      : DEFAULT_FIVE_FAV_MENU_KEYS.map(
          (mk) => PUBLISHED_LEAGUES.find((l) => l.menuKey === mk)!
        ).filter(Boolean);
  }, [followedMenuKeys]);

  const topLeagueObjects = useMemo(
    () =>
      TOP_LEAGUES_ORDER.map((mk) => PUBLISHED_LEAGUES.find((l) => l.menuKey === mk)).filter(
        (x): x is PublishedLeagueItem => Boolean(x)
      ),
    []
  );

  const groupedAllLeagues = useMemo(() => {
    const q = normStr(allLeaguesFilter);
    const filtered = PUBLISHED_LEAGUES.filter(
      (l) => !q || normStr(l.name).includes(q) || normStr(l.country).includes(q)
    );
    const map = new Map<string, PublishedLeagueItem[]>();
    filtered.forEach((l) => {
      const arr = map.get(l.country) || [];
      arr.push(l);
      map.set(l.country, arr);
    });
    return Array.from(map.entries());
  }, [allLeaguesFilter]);

  const safeSlideIdx =
    followedLeagueObjects.length > 0 ? miniSlideIdx % followedLeagueObjects.length : 0;
  const activeMiniLeague = followedLeagueObjects[safeSlideIdx] || PUBLISHED_LEAGUES[0];

  useEffect(() => {
    if (!activeMiniLeague?.apiId) return;
    const lgId = activeMiniLeague.apiId;
    setMiniGroupIdx(0);

    const mem = MINI_TABLE_MEMORY_CACHE[lgId];
    if (mem && Date.now() - mem.ts < 10 * 60_000) {
      setMiniData(mem.payload);
      setMiniLoading(false);
      return;
    }

    try {
      const ssRaw = sessionStorage.getItem(`etml_mini_tbl_v1_${lgId}`);
      if (ssRaw) {
        const parsed = JSON.parse(ssRaw);
        if (parsed?.ts && Date.now() - parsed.ts < 10 * 60_000 && parsed.payload) {
          MINI_TABLE_MEMORY_CACHE[lgId] = parsed;
          setMiniData(parsed.payload);
          setMiniLoading(false);
          return;
        }
      }
    } catch {}

    let cancelled = false;
    setMiniLoading(true);

    fetch(`/api/lig-tablosu?league=${lgId}&season=2026`)
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        if (!json?.error) {
          const entry = { ts: Date.now(), payload: json };
          MINI_TABLE_MEMORY_CACHE[lgId] = entry;
          try {
            sessionStorage.setItem(`etml_mini_tbl_v1_${lgId}`, JSON.stringify(entry));
          } catch {}
          setMiniData(json);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setMiniLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeMiniLeague?.apiId]);

  const renderClubLogo = (teamName: string, apiLogo: string, cls = 'w-4 h-4') => {
    const ov = logoOverrides[normStr(teamName)];
    const src = ov?.url || apiLogo;
    if (!src) return null;
    const efStyle: React.CSSProperties | undefined =
      ov?.effect === 'white-outline'
        ? {
            filter:
              'drop-shadow(0 0 1.2px rgba(255,255,255,0.95)) brightness(1.15)'
          }
        : ov?.effect === 'invert-fix'
        ? { filter: 'invert(1) hue-rotate(180deg)' }
        : undefined;
    const badgeCls = ov?.effect === 'light-badge' ? 'bg-white rounded-full p-[1.5px]' : '';

    return (
      <img
        src={src}
        alt={teamName}
        style={efStyle}
        className={`${cls} object-contain shrink-0 ${badgeCls}`.trim()}
        loading="lazy"
      />
    );
  };

  const miniStandingsComputed = useMemo(() => {
    const groups = Array.isArray(miniData?.standingsGroups) ? miniData.standingsGroups : [];
    const fixtures = Array.isArray(miniData?.fixtures) ? miniData.fixtures : [];
    const liveSet = new Set(['1H', '2H', 'HT', 'ET', 'BT', 'P', 'LIVE']);

    const liveByTeam = new Map<number, { scoreText: string; fixtureId: number }>();
    fixtures.forEach((f: any) => {
      if (!liveSet.has(String(f.statusShort || ''))) return;
      const sc = `${f.homeGoals ?? 0}-${f.awayGoals ?? 0}`;
      if (f.homeId) liveByTeam.set(Number(f.homeId), { scoreText: sc, fixtureId: Number(f.id) });
      if (f.awayId) liveByTeam.set(Number(f.awayId), { scoreText: sc, fixtureId: Number(f.id) });
    });

    const activeGrp = groups[miniGroupIdx] || groups[0] || null;
    const rows = Array.isArray(activeGrp?.rows) ? activeGrp.rows : [];
    return {
      groups,
      rows: rows.map((r: any, idx: number) => ({
        ...r,
        displayRank: Number(r.rank || idx + 1),
        liveInfo: liveByTeam.get(Number(r.teamId)) || null
      }))
    };
  }, [miniData, miniGroupIdx]);

  // SOL SÜTUN İÇERİĞİ
  const renderLeftSidebar = () => {
    const visibleFollowedLeagues = showAllFollowedLeagues
      ? followedLeagueObjects
      : followedLeagueObjects.slice(0, 10);

    const candidateTeamsPool = useMemoResetSafeTeams(
      PRESET_TEAMS,
      miniStandingsComputed.rows,
      activeMiniLeague,
      teamPickerQuery
    );

    return (
      <div className="flex flex-col gap-3.5">
        {/* KART 1: TAKİP ETTİĞİN TAKIMLAR */}
        <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
          <div className={`px-3.5 py-2.5 border-b ${ui.divider} flex items-center justify-between`}>
            <span className="text-[12.5px] font-extrabold tracking-tight">
              Takip ettiğin Takımlar
            </span>
            <button
              type="button"
              onClick={() => setIsEditingTeams((v) => !v)}
              className={`text-[11px] font-bold cursor-pointer hover:underline ${ui.muted}`}
            >
              {isEditingTeams ? 'Bitti' : 'Düzenle'}
            </button>
          </div>

          <div className="py-1.5">
            {followedTeams.map((tm) => (
              <div
                key={tm.teamId}
                onClick={() =>
                  setActiveClubModal({
                    teamId: tm.teamId,
                    teamName: tm.name,
                    teamLogo: tm.logo,
                    leagueId: tm.leagueId,
                    leagueTitle: tm.leagueTitle,
                    standingsRows: []
                  })
                }
                className={`px-3.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${ui.rowHover}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {renderClubLogo(tm.name, tm.logo, 'w-4 h-4')}
                  <span className="text-[12.5px] font-semibold truncate">{tm.name}</span>
                </div>
                {isEditingTeams ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFollowedTeam(tm);
                    }}
                    className="text-xs text-rose-400 font-black px-1.5 cursor-pointer"
                  >
                    ✕
                  </button>
                ) : (
                  <span className={`text-xs ${ui.muted}`}>›</span>
                )}
              </div>
            ))}
          </div>

          {isEditingTeams && (
            <div className={`p-2.5 border-t ${ui.divider} flex flex-col gap-2`}>
              <input
                type="text"
                value={teamPickerQuery}
                onChange={(e) => setTeamPickerQuery(e.target.value)}
                placeholder="Takım ara ve ekle..."
                className={`w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none ${ui.inputBg}`}
              />
              <div className="max-h-40 overflow-y-auto divide-y divide-white/5">
                {candidateTeamsPool.map((cand) => {
                  const added = followedTeams.some((f) => f.teamId === cand.teamId);
                  return (
                    <button
                      key={cand.teamId}
                      type="button"
                      onClick={() => toggleFollowedTeam(cand)}
                      className={`w-full px-2 py-1.5 flex items-center justify-between text-left text-xs rounded cursor-pointer ${ui.rowHover}`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        {renderClubLogo(cand.name, cand.logo, 'w-4 h-4')}
                        <span className="truncate font-medium">{cand.name}</span>
                      </span>
                      <span className={added ? 'text-amber-400 font-black' : ui.muted}>
                        {added ? '★' : '+'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* KART 2: TAKİP ETTİĞİN LİGLER */}
        <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
          <div className={`px-3.5 py-2.5 border-b ${ui.divider} flex items-center justify-between`}>
            <span className="text-[12.5px] font-extrabold tracking-tight">
              Takip Ettiğin Ligler
            </span>
            <button
              type="button"
              onClick={() => setIsEditingLeagues((v) => !v)}
              className={`text-[11px] font-bold cursor-pointer hover:underline ${ui.muted}`}
            >
              {isEditingLeagues ? 'Bitti' : 'Düzenle'}
            </button>
          </div>

          {!isEditingLeagues ? (
            <div className="py-1.5">
              {visibleFollowedLeagues.map((lg) => (
                <button
                  key={lg.menuKey}
                  type="button"
                  onClick={() => {
                    setMobilePanel('NONE');
                    onNavigateLeague(lg.apiId, lg.menuKey);
                  }}
                  className={`w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${ui.rowHover}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={getLeagueIconSrc(lg)}
                      alt={lg.shortName}
                      style={getLeagueLogoFilter(lg.apiId, isLight)}
                      className="w-4 h-4 object-contain shrink-0"
                      loading="lazy"
                    />
                    <span className="text-[12.5px] font-semibold truncate">{lg.shortName}</span>
                  </div>
                  <span className={`text-xs ${ui.muted}`}>›</span>
                </button>
              ))}

              {followedLeagueObjects.length > 10 && (
                <button
                  type="button"
                  onClick={() => setShowAllFollowedLeagues((v) => !v)}
                  className={`w-full pt-2 pb-1.5 text-center text-[11.5px] font-bold cursor-pointer ${ui.muted}`}
                >
                  {showAllFollowedLeagues ? 'Daha az göster ▲' : 'Tümünü göster ▼'}
                </button>
              )}
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto py-1.5 divide-y divide-white/5">
              {PUBLISHED_LEAGUES.map((lg) => {
                const isFav = followedMenuKeys.includes(lg.menuKey);
                return (
                  <button
                    key={lg.menuKey}
                    type="button"
                    onClick={() => toggleFollowedLeague(lg.menuKey)}
                    className={`w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer ${ui.rowHover}`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={getLeagueIconSrc(lg)}
                        alt=""
                        style={getLeagueLogoFilter(lg.apiId, isLight)}
                        className="w-4 h-4 object-contain shrink-0"
                      />
                      <span className="text-xs font-semibold truncate">{lg.shortName}</span>
                    </span>
                    <span className={isFav ? 'text-amber-400 text-sm' : `text-sm ${ui.muted}`}>
                      {isFav ? '★' : '☆'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* KART 3: EN İYİ LİGLER */}
        <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
          <div className={`px-3.5 py-2.5 border-b ${ui.divider}`}>
            <span className="text-[12.5px] font-extrabold tracking-tight">En İyi Ligler</span>
          </div>
          <div className="py-1.5">
            {topLeagueObjects.map((lg) => (
              <button
                key={lg.menuKey}
                type="button"
                onClick={() => {
                  setMobilePanel('NONE');
                  onNavigateLeague(lg.apiId, lg.menuKey);
                }}
                className={`w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${ui.rowHover}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={getLeagueIconSrc(lg)}
                    alt={lg.shortName}
                    style={getLeagueLogoFilter(lg.apiId, isLight)}
                    className="w-4 h-4 object-contain shrink-0"
                    loading="lazy"
                  />
                  <span className="text-[12.5px] font-semibold truncate">{lg.shortName}</span>
                </div>
                <span className={`text-xs ${ui.muted}`}>›</span>
              </button>
            ))}
          </div>
        </div>

        {/* KART 4: TÜM LİGLER (YAYINLANAN TÜM LİGLER • FİLTRELİ & ÜLKE GRUPLU) */}
        <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
          <button
            type="button"
            onClick={() => setIsAllLeaguesOpen((v) => !v)}
            className={`w-full px-3.5 py-2.5 border-b ${ui.divider} flex items-center justify-between cursor-pointer`}
          >
            <span className="text-[12.5px] font-extrabold tracking-tight">Tüm ligler</span>
            <span className={`text-[11px] ${ui.muted}`}>{isAllLeaguesOpen ? '▲' : '▼'}</span>
          </button>

          {isAllLeaguesOpen && (
            <div className="p-2.5 flex flex-col gap-2">
              <input
                type="text"
                value={allLeaguesFilter}
                onChange={(e) => setAllLeaguesFilter(e.target.value)}
                placeholder="🔍 Filtre"
                className={`w-full px-3 py-1.5 rounded-xl border text-xs outline-none ${ui.inputBg}`}
              />

              <div className="max-h-[380px] overflow-y-auto divide-y divide-white/5">
                {groupedAllLeagues.map(([country, items]) => {
                  const isOpen =
                    Boolean(allLeaguesFilter.trim()) || Boolean(expandedCountries[country]);
                  return (
                    <div key={country} className="py-1">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCountries((prev) => ({
                            ...prev,
                            [country]: !prev[country]
                          }))
                        }
                        className={`w-full px-2 py-1.5 rounded-lg flex items-center justify-between text-left cursor-pointer ${ui.rowHover}`}
                      >
                        <span className="text-[12.5px] font-bold truncate">{country}</span>
                        <span className={`text-[10px] ${ui.muted}`}>{isOpen ? '▲' : '▼'}</span>
                      </button>

                      {isOpen && (
                        <div className="pl-2.5 pt-0.5 flex flex-col">
                          {items.map((lg) => (
                            <button
                              key={lg.menuKey}
                              type="button"
                              onClick={() => {
                                setMobilePanel('NONE');
                                onNavigateLeague(lg.apiId, lg.menuKey);
                              }}
                              className={`w-full px-2 py-1.5 rounded-lg flex items-center gap-2 text-left cursor-pointer ${ui.rowHover}`}
                            >
                              <img
                                src={getLeagueIconSrc(lg)}
                                alt=""
                                style={getLeagueLogoFilter(lg.apiId, isLight)}
                                className="w-3.5 h-3.5 object-contain shrink-0"
                                loading="lazy"
                              />
                              <span className="text-[12px] font-medium truncate">
                                {lg.shortName}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  // SAĞ SÜTUN İÇERİĞİ (HABERLER YOK • FAVORİ LİGLER KOMPAKT KISAYOL PUAN TABLOSU)
  const renderRightMiniStandings = () => {
    const totalCount = miniStandingsComputed.rows.length || 18;

    return (
      <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
        {/* ÜST SLIDER BAR: <  ● • • • •  > */}
        <div className={`px-3.5 py-2.5 border-b ${ui.divider} flex items-center justify-between`}>
          <button
            type="button"
            onClick={() =>
              setMiniSlideIdx(
                (prev) =>
                  (prev - 1 + followedLeagueObjects.length) % followedLeagueObjects.length
              )
            }
            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black cursor-pointer ${ui.subBg}`}
            title="Önceki Favori Lig"
          >
            ‹
          </button>

          <div className="flex items-center gap-1.5">
            {followedLeagueObjects.slice(0, 8).map((lg, idx) => {
              const active = idx === safeSlideIdx;
              return (
                <button
                  key={lg.menuKey}
                  type="button"
                  onClick={() => setMiniSlideIdx(idx)}
                  title={lg.shortName}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    active ? 'w-4 bg-[#00985f]' : 'w-2 bg-slate-500/45 hover:bg-slate-400'
                  }`}
                />
              );
            })}
          </div>

          <button
            type="button"
            onClick={() =>
              setMiniSlideIdx((prev) => (prev + 1) % followedLeagueObjects.length)
            }
            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black cursor-pointer ${ui.subBg}`}
            title="Sonraki Favori Lig"
          >
            ›
          </button>
        </div>

        {/* LİG BAŞLIĞI + LOGO (TIKLAYINCA TAM LİG SAYFASINA GİDER) */}
        <button
          type="button"
          onClick={() => {
            setMobilePanel('NONE');
            onNavigateLeague(activeMiniLeague.apiId, activeMiniLeague.menuKey);
          }}
          className={`w-full px-4 py-3 border-b ${ui.divider} flex items-center justify-between gap-2 text-left cursor-pointer group ${ui.rowHover}`}
        >
          <div className="min-w-0">
            <div className="text-[13.5px] font-extrabold tracking-tight truncate group-hover:text-[#00985f] transition-colors">
              {activeMiniLeague.shortName}
            </div>
            <div className={`text-[11px] font-medium ${ui.muted}`}>
              {activeMiniLeague.country}
            </div>
          </div>
          <img
            src={getLeagueIconSrc(activeMiniLeague)}
            alt={activeMiniLeague.shortName}
            style={getLeagueLogoFilter(activeMiniLeague.apiId, isLight)}
            className="w-7 h-7 object-contain shrink-0"
          />
        </button>

        {/* ÇOK GRUPLU KUPA İSE GRUP SEÇİCİ */}
        {miniStandingsComputed.groups.length > 1 && (
          <div className={`px-3 py-1.5 border-b ${ui.divider} flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}>
            {miniStandingsComputed.groups.map((g: any, gIdx: number) => (
              <button
                key={g.groupKey || gIdx}
                type="button"
                onClick={() => setMiniGroupIdx(gIdx)}
                className={`shrink-0 px-2 py-0.5 rounded-full text-[10.5px] font-bold cursor-pointer ${
                  miniGroupIdx === gIdx ? 'bg-[#00985f] text-white' : `${ui.subBg} ${ui.muted}`
                }`}
              >
                {g.groupName}
              </button>
            ))}
          </div>
        )}

        {/* KOMPAKT TABLO: # | TAKIM | O | AV | PUAN */}
        {miniLoading && miniStandingsComputed.rows.length === 0 ? (
          <div className={`py-10 text-center text-xs ${ui.muted}`}>
            {activeMiniLeague.shortName} yükleniyor...
          </div>
        ) : miniStandingsComputed.rows.length === 0 ? (
          <div className={`py-8 px-4 text-center text-xs ${ui.muted}`}>
            Bu turnuva aşamasında puan tablosu bulunmuyor. Eleme ağacı için başlığa dokunun.
          </div>
        ) : (
          <div className="max-h-[680px] overflow-y-auto">
            <table className="w-full text-left border-collapse tabular-nums">
              <thead>
                <tr className={`border-b ${ui.divider} text-[10.5px] font-bold ${ui.muted}`}>
                  <th className="py-2 pl-2.5 pr-1 w-7 text-center">#</th>
                  <th className="py-2 px-1.5">Takım</th>
                  <th className="py-2 px-1 w-7 text-center">O</th>
                  <th className="py-2 px-1 w-8 text-center">AV</th>
                  <th className="py-2 pl-1 pr-3 w-10 text-right">PUAN</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${ui.divider} text-[12px]`}>
                {miniStandingsComputed.rows.map((row: any) => {
                  const barColor = resolveMiniZoneBar(
                    row.description,
                    row.displayRank,
                    totalCount,
                    activeMiniLeague.apiId
                  );
                  const gd = Number(row.goalDiff ?? 0);

                  return (
                    <tr
                      key={row.teamId}
                      onClick={() =>
                        setActiveClubModal({
                          teamId: Number(row.teamId),
                          teamName: row.teamName,
                          teamLogo: row.teamLogo,
                          leagueId: activeMiniLeague.apiId,
                          leagueTitle: activeMiniLeague.name,
                          standingsRows: miniStandingsComputed.rows
                        })
                      }
                      className={`cursor-pointer transition-colors ${ui.rowHover}`}
                    >
                      <td className="py-2 pl-2.5 pr-1 text-center relative font-semibold text-[11.5px]">
                        {barColor && (
                          <span
                            style={{ backgroundColor: barColor }}
                            className="absolute left-0 top-1 bottom-1 w-[3px] rounded-r"
                          />
                        )}
                        <span>{row.displayRank}</span>
                      </td>

                      <td className="py-2 px-1.5">
                        <div className="flex items-center justify-between gap-1.5 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            {renderClubLogo(row.teamName, row.teamLogo, 'w-4 h-4')}
                            <span className="font-semibold truncate max-w-[120px]">
                              {row.teamName}
                            </span>
                          </div>

                          {row.liveInfo && (
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                if (onOpenMatch) {
                                  onOpenMatch(row.liveInfo.fixtureId, activeMiniLeague.name);
                                }
                              }}
                              className="shrink-0 px-1.5 py-[1px] rounded bg-[#00985f] text-white text-[10px] font-black leading-tight"
                            >
                              {row.liveInfo.scoreText}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className={`py-2 px-1 text-center font-medium ${ui.muted}`}>
                        {row.played}
                      </td>
                      <td className={`py-2 px-1 text-center font-medium ${ui.muted}`}>
                        {gd > 0 ? `+${gd}` : gd}
                      </td>
                      <td className="py-2 pl-1 pr-3 text-right font-extrabold">{row.points}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full lg:w-[min(1320px,calc(100vw-2rem))] lg:relative lg:left-1/2 lg:-translate-x-1/2">
      {/* MOBİL & TABLET İÇİN KOMPAKT KISAYOL ÇUBUĞU (ORTA MAÇ AKIŞINI AŞAĞI İTMEMEK İÇİN) */}
      <div className="flex lg:hidden items-center justify-between gap-2 mb-2.5">
        <button
          type="button"
          onClick={() => setMobilePanel((p) => (p === 'LEFT' ? 'NONE' : 'LEFT'))}
          className={`flex-1 py-1.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${ui.cardBg}`}
        >
          <span>★</span>
          <span>Takip &amp; Ligler</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePanel((p) => (p === 'RIGHT' ? 'NONE' : 'RIGHT'))}
          className={`flex-1 py-1.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${ui.cardBg}`}
        >
          <span>📊</span>
          <span>{activeMiniLeague.shortName} Tablo</span>
        </button>
      </div>

      {mobilePanel === 'LEFT' && <div className="lg:hidden mb-3">{renderLeftSidebar()}</div>}
      {mobilePanel === 'RIGHT' && (
        <div className="lg:hidden mb-3">{renderRightMiniStandings()}</div>
      )}

      {/* MASAÜSTÜ 3 SÜTUNLU FOTMOB ANA DÜZENİ */}
      <div className="grid grid-cols-1 lg:grid-cols-[246px_minmax(0,1fr)_300px] xl:grid-cols-[256px_minmax(0,1fr)_316px] gap-4 items-start">
        {/* 1. SÜTUN (SOL): TAKİP TAKIMLAR + TAKİP LİGLER + EN İYİ LİGLER + TÜM LİGLER */}
        <aside className="hidden lg:block sticky top-3">{renderLeftSidebar()}</aside>

        {/* 2. SÜTUN (ORTA): MEVCUT CANLI / BUGÜN PROGRAMI (HİÇ DEĞİŞMEDEN AYNEN KORUNUR) */}
        <div className="min-w-0 flex flex-col gap-3">{children}</div>

        {/* 3. SÜTUN (SAĞ): HABERLER YOK • FAVORİ LİGLER KOMPAKT PUAN DURUMU */}
        <aside className="hidden lg:block sticky top-3">{renderRightMiniStandings()}</aside>
      </div>

      {activeClubModal && (
        <ClubOverviewModal
          teamId={activeClubModal.teamId}
          teamNameFallback={activeClubModal.teamName}
          teamLogoFallback={activeClubModal.teamLogo}
          leagueId={activeClubModal.leagueId}
          leagueTitle={activeClubModal.leagueTitle}
          leagueLogo=""
          visualMode={visualMode === 'etml-classic' ? 'fotmob' : visualMode}
          standingsRows={activeClubModal.standingsRows}
          initialSection="FIXTURES"
          onClose={() => setActiveClubModal(null)}
          onSelectTeam={(nextId) =>
            setActiveClubModal((prev) => (prev ? { ...prev, teamId: nextId } : null))
          }
          onOpenMatch={(fixId) => {
            const cat = activeClubModal.leagueTitle;
            setActiveClubModal(null);
            if (onOpenMatch) onOpenMatch(Number(fixId), cat);
          }}
          renderCrest={(tName, tLogo, cls) => renderClubLogo(tName, tLogo, cls)}
        />
      )}
    </div>
  );
}

function useMemoResetSafeTeams(
  presets: FollowedTeamItem[],
  currentRows: any[],
  activeLg: PublishedLeagueItem,
  query: string
): FollowedTeamItem[] {
  const map = new Map<number, FollowedTeamItem>();
  presets.forEach((p) => map.set(p.teamId, p));
  currentRows.forEach((r: any) => {
    const id = Number(r.teamId || 0);
    if (id > 0 && !map.has(id)) {
      map.set(id, {
        teamId: id,
        name: r.teamName,
        leagueId: activeLg.apiId,
        leagueTitle: activeLg.name,
        logo: r.teamLogo
      });
    }
  });
  const q = normStr(query);
  return Array.from(map.values()).filter((t) => !q || normStr(t.name).includes(q));
}