'use client';

import React, { useEffect, useMemo, useState } from 'react';

type VisualMode = 'fotmob' | 'ebook-light' | 'ebook-dark' | 'etml-classic';
type ProfileTab = 'STATS' | 'TRANSFERS' | 'TROPHIES';

export interface PlayerProfileModalProps {
  playerId: number | null;
  initialName?: string;
  initialPhoto?: string;
  initialTeamName?: string;
  initialTeamLogo?: string;
  visualMode?: VisualMode;
  onClose: () => void;
  onQuotaUpdate?: (rem: string) => void;
}

interface CompetitionStatItem {
  compKey: string;
  leagueId: number;
  leagueName: string;
  leagueLogo: string;
  country: string;
  teamId: number;
  teamName: string;
  teamLogo: string;
  position: string;
  appearances: number;
  lineups: number;
  subIn: number;
  minutes: number;
  rating: number | null;
  goals: number;
  assists: number;
  conceded: number;
  saves: number;
  shotsTotal: number;
  shotsOn: number;
  passesTotal: number;
  keyPasses: number;
  passAccuracy: number;
  dribblesAttempts: number;
  dribblesSuccess: number;
  duelsTotal: number;
  duelsWon: number;
  tackles: number;
  blocks: number;
  interceptions: number;
  foulsDrawn: number;
  foulsCommitted: number;
  yellow: number;
  yellowRed: number;
  red: number;
  penScored: number;
  penMissed: number;
  penSaved: number;
  penWon: number;
}

interface PlayerBioInfo {
  id: number;
  name: string;
  fullName: string;
  photo: string;
  age: number | null;
  birthDate: string;
  birthPlace: string;
  birthCountry: string;
  nationality: string;
  height: string;
  weight: string;
  injured: boolean;
  position: string;
  currentTeamName: string;
  currentTeamLogo: string;
}

interface TransferRecordItem {
  dateRaw: string;
  dateTs: number;
  dateLabel: string;
  seasonLabel: string;
  typeRaw: string;
  fromTeamId: number;
  fromTeamName: string;
  fromTeamLogo: string;
  toTeamId: number;
  toTeamName: string;
  toTeamLogo: string;
}

interface TrophyRecordItem {
  league: string;
  country: string;
  season: string;
  place: string;
  isWinner: boolean;
}

const API_HEADERS = {
  'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
  'x-rapidapi-host': 'v3.football.api-sports.io'
};

const MEMORY_STATS_CACHE = new Map<
  string,
  { bio: PlayerBioInfo | null; stats: CompetitionStatItem[] }
>();
const MEMORY_CAREER_CACHE = new Map<
  number,
  { transfers: TransferRecordItem[]; trophies: TrophyRecordItem[] }
>();

const COUNTRY_TR_MAP: Record<string, string> = {
  Turkey: 'Türkiye',
  Türkiye: 'Türkiye',
  Brazil: 'Brezilya',
  Argentina: 'Arjantin',
  France: 'Fransa',
  Germany: 'Almanya',
  Spain: 'İspanya',
  Italy: 'İtalya',
  England: 'İngiltere',
  Portugal: 'Portekiz',
  Netherlands: 'Hollanda',
  Belgium: 'Belçika',
  Croatia: 'Hırvatistan',
  Serbia: 'Sırbistan',
  Nigeria: 'Nijerya',
  Senegal: 'Senegal',
  Morocco: 'Fas',
  Egypt: 'Mısır',
  Ghana: 'Gana',
  Cameroon: 'Kamerun',
  'Ivory Coast': 'Fildişi Sahili',
  Uruguay: 'Uruguay',
  Colombia: 'Kolombiya',
  Chile: 'Şili',
  Poland: 'Polonya',
  Denmark: 'Danimarka',
  Sweden: 'İsveç',
  Norway: 'Norveç',
  Switzerland: 'İsviçre',
  Austria: 'Avusturya',
  Scotland: 'İskoçya',
  Greece: 'Yunanistan',
  Ukraine: 'Ukrayna',
  Romania: 'Romanya',
  'Czech Republic': 'Çekya',
  Czechia: 'Çekya',
  'Bosnia and Herzegovina': 'Bosna-Hersek',
  Albania: 'Arnavutluk',
  Kosovo: 'Kosova',
  Georgia: 'Gürcistan',
  Japan: 'Japonya',
  'Korea Republic': 'Güney Kore'
};

const TR_SHORT_MONTHS = [
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara'
];

function translatePositionTr(posRaw: string): string {
  const p = String(posRaw || '').toLowerCase();
  if (p.includes('goalkeeper') || p === 'g') return 'Kaleci';
  if (p.includes('defender') || p === 'd') return 'Defans';
  if (p.includes('midfielder') || p === 'm') return 'Orta Saha';
  if (p.includes('attacker') || p === 'f') return 'Forvet';
  return posRaw || 'Futbolcu';
}

function translateCountryTr(raw: string): string {
  const s = String(raw || '').trim();
  return COUNTRY_TR_MAP[s] || s;
}

function formatBirthDateTr(iso: string): string {
  const clean = String(iso || '').trim();
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return clean;
  return `${m[3]}.${m[2]}.${m[1]}`;
}

function parseTransferDateInfo(raw: string): {
  ts: number;
  label: string;
  seasonLabel: string;
} {
  const clean = String(raw || '').trim();
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const y = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    const d = parseInt(m[3], 10);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    const ts = isNaN(dt.getTime()) ? 0 : dt.getTime();
    const label = `${d} ${TR_SHORT_MONTHS[Math.max(0, Math.min(11, mo - 1))]} ${y}`;
    const startYr = mo >= 7 ? y : y - 1;
    const seasonLabel = `${String(startYr).slice(-2)}/${String(startYr + 1).slice(-2)}`;
    return { ts, label, seasonLabel };
  }
  const parsed = Date.parse(clean);
  return {
    ts: isNaN(parsed) ? 0 : parsed,
    label: clean || '-',
    seasonLabel: ''
  };
}

function formatTransferBadge(rawType: string): {
  text: string;
  cls: string;
} {
  const clean = String(rawType || '').trim();
  const low = clean.toLowerCase();

  if (low.includes('return') || low.includes('end of loan')) {
    return {
      text: 'Kiralıktan Dönüş',
      cls: 'bg-slate-500/20 text-slate-300 border-slate-500/40'
    };
  }
  if (low === 'free' || low.includes('free transfer') || low.includes('free agent')) {
    return {
      text: 'Bedelsiz',
      cls: 'bg-emerald-500/20 text-[#34d399] border-emerald-500/45'
    };
  }
  if (low.includes('loan')) {
    const feePart = clean.replace(/paid\s*loan|loan\s*fee|loan/gi, '').trim();
    return {
      text: feePart ? `Kiralık (${feePart})` : 'Kiralık',
      cls: 'bg-sky-500/20 text-sky-300 border-sky-400/45'
    };
  }
  if (low === 'swap' || low.includes('exchange')) {
    return {
      text: 'Takas',
      cls: 'bg-purple-500/20 text-purple-300 border-purple-400/45'
    };
  }
  if (!clean || low === 'n/a' || low === 'undisclosed' || clean === '-' || clean === '?') {
    return {
      text: 'Bedel Açıklanmadı',
      cls: 'bg-slate-500/15 text-slate-400 border-slate-500/30'
    };
  }

  return {
    text: clean,
    cls: 'bg-amber-500/20 text-amber-300 border-amber-400/55'
  };
}

function mapApiSeasonPayload(respItem: any): {
  bio: PlayerBioInfo | null;
  stats: CompetitionStatItem[];
} {
  if (!respItem) return { bio: null, stats: [] };
  const p = respItem.player || {};
  const rawStats: any[] = Array.isArray(respItem.statistics) ? respItem.statistics : [];

  const stats: CompetitionStatItem[] = rawStats
    .map((st: any, idx: number) => {
      const apps = Number(st?.games?.appearences || 0);
      const mins = Number(st?.games?.minutes || 0);
      const rtRaw = st?.games?.rating ? parseFloat(String(st.games.rating)) : NaN;

      return {
        compKey: `${st?.league?.id || idx}-${st?.team?.id || idx}-${idx}`,
        leagueId: Number(st?.league?.id || 0),
        leagueName: String(st?.league?.name || 'Turnuva'),
        leagueLogo: String(st?.league?.logo || ''),
        country: String(st?.league?.country || ''),
        teamId: Number(st?.team?.id || 0),
        teamName: String(st?.team?.name || ''),
        teamLogo: String(st?.team?.logo || ''),
        position: String(st?.games?.position || ''),
        appearances: apps,
        lineups: Number(st?.games?.lineups || 0),
        subIn: Number(st?.substitutes?.in || 0),
        minutes: mins,
        rating: !isNaN(rtRaw) && rtRaw > 0 ? rtRaw : null,
        goals: Number(st?.goals?.total || 0),
        assists: Number(st?.goals?.assists || 0),
        conceded: Number(st?.goals?.conceded || 0),
        saves: Number(st?.goals?.saves || 0),
        shotsTotal: Number(st?.shots?.total || 0),
        shotsOn: Number(st?.shots?.on || 0),
        passesTotal: Number(st?.passes?.total || 0),
        keyPasses: Number(st?.passes?.key || 0),
        passAccuracy: Number(st?.passes?.accuracy || 0),
        dribblesAttempts: Number(st?.dribbles?.attempts || 0),
        dribblesSuccess: Number(st?.dribbles?.success || 0),
        duelsTotal: Number(st?.duels?.total || 0),
        duelsWon: Number(st?.duels?.won || 0),
        tackles: Number(st?.tackles?.total || 0),
        blocks: Number(st?.tackles?.blocks || 0),
        interceptions: Number(st?.tackles?.interceptions || 0),
        foulsDrawn: Number(st?.fouls?.drawn || 0),
        foulsCommitted: Number(st?.fouls?.committed || 0),
        yellow: Number(st?.cards?.yellow || 0),
        yellowRed: Number(st?.cards?.yellowred || 0),
        red: Number(st?.cards?.red || 0),
        penScored: Number(st?.penalty?.scored || 0),
        penMissed: Number(st?.penalty?.missed || 0),
        penSaved: Number(st?.penalty?.saved || 0),
        penWon: Number(st?.penalty?.won || 0)
      };
    })
    .filter(
      (s) =>
        s.appearances > 0 ||
        s.minutes > 0 ||
        s.goals > 0 ||
        s.assists > 0 ||
        s.yellow > 0 ||
        s.red > 0
    );

  const primaryStat: any =
    [...stats].sort((a, b) => b.minutes - a.minutes || b.appearances - a.appearances)[0] ||
    rawStats[0];

  const fullName = [p.firstname, p.lastname].filter(Boolean).join(' ').trim();
  const bio: PlayerBioInfo = {
    id: Number(p.id || 0),
    name: String(p.name || fullName || ''),
    fullName: fullName || String(p.name || ''),
    photo: String(p.photo || ''),
    age: p.age ? Number(p.age) : null,
    birthDate: formatBirthDateTr(p?.birth?.date || ''),
    birthPlace: String(p?.birth?.place || ''),
    birthCountry: translateCountryTr(p?.birth?.country || ''),
    nationality: translateCountryTr(p.nationality || ''),
    height: String(p.height || '').trim(),
    weight: String(p.weight || '').trim(),
    injured: Boolean(p.injured),
    position: translatePositionTr(primaryStat?.position || primaryStat?.games?.position || ''),
    currentTeamName: String(primaryStat?.teamName || primaryStat?.team?.name || ''),
    currentTeamLogo: String(primaryStat?.teamLogo || primaryStat?.team?.logo || '')
  };

  return { bio, stats };
}

export default function PlayerProfileModal({
  playerId,
  initialName,
  initialPhoto,
  initialTeamName,
  initialTeamLogo,
  visualMode = 'fotmob',
  onClose,
  onQuotaUpdate
}: PlayerProfileModalProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>('STATS');
  const [selectedSeason, setSelectedSeason] = useState<number>(2026);
  const [selectedCompKey, setSelectedCompKey] = useState<string>('ALL');

  const [bio, setBio] = useState<PlayerBioInfo | null>(null);
  const [seasonStats, setSeasonStats] = useState<CompetitionStatItem[]>([]);
  const [transfers, setTransfers] = useState<TransferRecordItem[]>([]);
  const [trophies, setTrophies] = useState<TrophyRecordItem[]>([]);

  const [statsLoading, setStatsLoading] = useState<boolean>(false);
  const [careerLoading, setCareerLoading] = useState<boolean>(false);

  const isLight = visualMode === 'ebook-light';
  const ui = isLight
    ? {
        overlay: 'bg-black/65',
        appBg: 'bg-[#f1f3f6] text-[#0f172a]',
        headerBg: 'bg-[#e6e9ef] border-[#cbd1dc]',
        cardBg: 'bg-[#ffffff] border-[#d8dde6]',
        subBg: 'bg-[#e8ebf0]',
        divider: 'divide-[#e6e9ef] border-[#d8dde6]',
        muted: 'text-[#525b6b]',
        pillActive: 'bg-[#0f172a] text-[#ffffff] border-[#0f172a]',
        pillIdle: 'bg-[#ffffff] text-[#1e293b] border-[#cbd2de]'
      }
    : visualMode === 'etml-classic'
    ? {
        overlay: 'bg-black/80',
        appBg: 'bg-[#040917] text-[#f8fafc]',
        headerBg: 'bg-[#050c1d] border-[#1e293b]',
        cardBg: 'bg-[#071126] border-[#1e293b]',
        subBg: 'bg-[#0c1a38]',
        divider: 'divide-[#1e293b] border-[#1e293b]',
        muted: 'text-[#94a3b8]',
        pillActive: 'bg-[#15368a] text-[#ffffff] border-[#60a5fa]/80',
        pillIdle: 'bg-[#040917] text-[#cbd5e1] border-[#1e293b]'
      }
    : visualMode === 'ebook-dark'
    ? {
        overlay: 'bg-black/85',
        appBg: 'bg-[#000000] text-[#f5f5f5]',
        headerBg: 'bg-[#0b0b0b] border-[#242424]',
        cardBg: 'bg-[#121212] border-[#262626]',
        subBg: 'bg-[#1c1c1c]',
        divider: 'divide-[#222222] border-[#262626]',
        muted: 'text-[#9ca3af]',
        pillActive: 'bg-[#ffffff] text-[#000000] border-[#ffffff]',
        pillIdle: 'bg-[#181818] text-[#cbd5e1] border-[#2d2d2d]'
      }
    : {
        overlay: 'bg-black/80',
        appBg: 'bg-[#0f0f0f] text-[#f1f1f1]',
        headerBg: 'bg-[#171717] border-[#2a2a2a]',
        cardBg: 'bg-[#1e1e1e] border-[#2d2d2d]',
        subBg: 'bg-[#282828]',
        divider: 'divide-[#2a2a2a] border-[#2d2d2d]',
        muted: 'text-[#9e9e9e]',
        pillActive: 'bg-[#ffffff] text-[#0f0f0f] border-[#ffffff]',
        pillIdle: 'bg-[#252525] text-[#d1d5db] border-[#363636]'
      };

  // Oyuncu değiştiğinde varsayılan sekmeleri sıfırla
  useEffect(() => {
    if (!playerId) return;
    setActiveTab('STATS');
    setSelectedSeason(2026);
    setSelectedCompKey('ALL');
    setBio(null);
    setSeasonStats([]);
    setTransfers([]);
    setTrophies([]);
  }, [playerId]);

  // 1) Kariyer Transferleri & Kupaları (24 Saat Önbellekli • 0 Supabase Sorgusu)
  useEffect(() => {
    if (!playerId || playerId <= 0) return;

    const memHit = MEMORY_CAREER_CACHE.get(playerId);
    if (memHit) {
      setTransfers(memHit.transfers);
      setTrophies(memHit.trophies);
      return;
    }

    const lsKey = `etml_p_career_v1_${playerId}`;
    try {
      const raw = localStorage.getItem(lsKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.ts && Date.now() - parsed.ts < 24 * 3600_000 && parsed.data) {
          MEMORY_CAREER_CACHE.set(playerId, parsed.data);
          setTransfers(parsed.data.transfers || []);
          setTrophies(parsed.data.trophies || []);
          return;
        }
      }
    } catch {}

    let cancelled = false;
    setCareerLoading(true);

    Promise.all([
      fetch(`https://v3.football.api-sports.io/transfers?player=${playerId}`, {
        headers: API_HEADERS,
        cache: 'no-store'
      })
        .then((r) => {
          const rem = r.headers.get('x-ratelimit-requests-remaining');
          if (rem !== null && onQuotaUpdate) onQuotaUpdate(rem);
          return r.json();
        })
        .catch(() => null),
      fetch(`https://v3.football.api-sports.io/trophies?player=${playerId}`, {
        headers: API_HEADERS,
        cache: 'no-store'
      })
        .then((r) => r.json())
        .catch(() => null)
    ])
      .then(([trJson, tpJson]) => {
        if (cancelled) return;

        const rawTransfers: any[] = trJson?.response?.[0]?.transfers || [];
        const mappedTransfers: TransferRecordItem[] = rawTransfers
          .map((t: any) => {
            const dInfo = parseTransferDateInfo(t?.date || '');
            return {
              dateRaw: String(t?.date || ''),
              dateTs: dInfo.ts,
              dateLabel: dInfo.label,
              seasonLabel: dInfo.seasonLabel,
              typeRaw: String(t?.type || ''),
              fromTeamId: Number(t?.teams?.out?.id || 0),
              fromTeamName: String(t?.teams?.out?.name || 'Kulüpsüz / Altyapı'),
              fromTeamLogo: String(t?.teams?.out?.logo || ''),
              toTeamId: Number(t?.teams?.in?.id || 0),
              toTeamName: String(t?.teams?.in?.name || '-'),
              toTeamLogo: String(t?.teams?.in?.logo || '')
            };
          })
          .sort((a, b) => b.dateTs - a.dateTs);

        const rawTrophies: any[] = Array.isArray(tpJson?.response) ? tpJson.response : [];
        const mappedTrophies: TrophyRecordItem[] = rawTrophies
          .filter((x: any) => x?.league)
          .map((x: any) => {
            const place = String(x?.place || '');
            return {
              league: String(x.league || ''),
              country: translateCountryTr(x.country || ''),
              season: String(x.season || ''),
              place,
              isWinner: place.toLowerCase().includes('winner') || place === '1st Place'
            };
          });

        const payload = { transfers: mappedTransfers, trophies: mappedTrophies };
        MEMORY_CAREER_CACHE.set(playerId, payload);
        try {
          localStorage.setItem(lsKey, JSON.stringify({ ts: Date.now(), data: payload }));
        } catch {}

        setTransfers(mappedTransfers);
        setTrophies(mappedTrophies);
      })
      .finally(() => {
        if (!cancelled) setCareerLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [playerId, onQuotaUpdate]);

  // 2) Sezonluk Geniş İstatistikler & Künye (6 Saat Önbellekli + Boşsa Bir Önceki Sezona Otomatik Geçiş)
  useEffect(() => {
    if (!playerId || playerId <= 0) return;

    let cancelled = false;
    setSelectedCompKey('ALL');

    const loadForSeason = async (yr: number, allowAutoFallback: boolean) => {
      const cacheKey = `${playerId}_${yr}`;
      const mem = MEMORY_STATS_CACHE.get(cacheKey);
      if (mem) {
        if (mem.stats.length === 0 && allowAutoFallback && yr === 2026) {
          setSelectedSeason(2025);
          return;
        }
        if (mem.bio) setBio((prev) => mem.bio || prev);
        setSeasonStats(mem.stats);
        return;
      }

      const lsKey = `etml_p_stats_v1_${cacheKey}`;
      try {
        const raw = localStorage.getItem(lsKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.ts && Date.now() - parsed.ts < 6 * 3600_000 && parsed.data) {
            MEMORY_STATS_CACHE.set(cacheKey, parsed.data);
            if (parsed.data.stats.length === 0 && allowAutoFallback && yr === 2026) {
              setSelectedSeason(2025);
              return;
            }
            if (parsed.data.bio) setBio((prev) => parsed.data.bio || prev);
            setSeasonStats(parsed.data.stats || []);
            return;
          }
        }
      } catch {}

      setStatsLoading(true);
      try {
        const res = await fetch(
          `https://v3.football.api-sports.io/players?id=${playerId}&season=${yr}`,
          { headers: API_HEADERS, cache: 'no-store' }
        );
        const rem = res.headers.get('x-ratelimit-requests-remaining');
        if (rem !== null && onQuotaUpdate) onQuotaUpdate(rem);

        const json = await res.json();
        if (cancelled) return;

        const mapped = mapApiSeasonPayload(json?.response?.[0]);
        MEMORY_STATS_CACHE.set(cacheKey, mapped);
        try {
          localStorage.setItem(lsKey, JSON.stringify({ ts: Date.now(), data: mapped }));
        } catch {}

        if (mapped.bio) {
          setBio((prev) => mapped.bio || prev);
        }

        if (mapped.stats.length === 0 && allowAutoFallback && yr === 2026) {
          setSelectedSeason(2025);
          return;
        }

        setSeasonStats(mapped.stats);
      } catch {
        if (!cancelled) setSeasonStats([]);
      } finally {
        if (!cancelled) setStatsLoading(false);
      }
    };

    loadForSeason(selectedSeason, selectedSeason === 2026 && bio === null);

    return () => {
      cancelled = true;
    };
  }, [playerId, selectedSeason]);

  // Seçili kulvara veya tüm kulvarlara göre birleştirilmiş istatistikler
  const aggregatedStats = useMemo(() => {
    const filtered =
      selectedCompKey === 'ALL'
        ? seasonStats
        : seasonStats.filter((s) => s.compKey === selectedCompKey);

    let ratingWeightedSum = 0;
    let ratingWeightApps = 0;

    const totals = filtered.reduce(
      (acc, s) => {
        acc.appearances += s.appearances;
        acc.lineups += s.lineups;
        acc.subIn += s.subIn;
        acc.minutes += s.minutes;
        acc.goals += s.goals;
        acc.assists += s.assists;
        acc.conceded += s.conceded;
        acc.saves += s.saves;
        acc.shotsTotal += s.shotsTotal;
        acc.shotsOn += s.shotsOn;
        acc.passesTotal += s.passesTotal;
        acc.keyPasses += s.keyPasses;
        acc.dribblesAttempts += s.dribblesAttempts;
        acc.dribblesSuccess += s.dribblesSuccess;
        acc.duelsTotal += s.duelsTotal;
        acc.duelsWon += s.duelsWon;
        acc.tackles += s.tackles;
        acc.blocks += s.blocks;
        acc.interceptions += s.interceptions;
        acc.foulsDrawn += s.foulsDrawn;
        acc.foulsCommitted += s.foulsCommitted;
        acc.yellow += s.yellow;
        acc.yellowRed += s.yellowRed;
        acc.red += s.red;
        acc.penScored += s.penScored;
        acc.penMissed += s.penMissed;
        acc.penSaved += s.penSaved;
        acc.penWon += s.penWon;

        if (s.rating && s.rating > 0) {
          const w = Math.max(1, s.appearances);
          ratingWeightedSum += s.rating * w;
          ratingWeightApps += w;
        }
        return acc;
      },
      {
        appearances: 0,
        lineups: 0,
        subIn: 0,
        minutes: 0,
        goals: 0,
        assists: 0,
        conceded: 0,
        saves: 0,
        shotsTotal: 0,
        shotsOn: 0,
        passesTotal: 0,
        keyPasses: 0,
        dribblesAttempts: 0,
        dribblesSuccess: 0,
        duelsTotal: 0,
        duelsWon: 0,
        tackles: 0,
        blocks: 0,
        interceptions: 0,
        foulsDrawn: 0,
        foulsCommitted: 0,
        yellow: 0,
        yellowRed: 0,
        red: 0,
        penScored: 0,
        penMissed: 0,
        penSaved: 0,
        penWon: 0
      }
    );

    const avgRating =
      ratingWeightApps > 0 ? (ratingWeightedSum / ratingWeightApps).toFixed(2) : null;

    return { ...totals, avgRating };
  }, [seasonStats, selectedCompKey]);

  const groupedTrophies = useMemo(() => {
    const winnersMap = new Map<
      string,
      { title: string; country: string; seasons: string[] }
    >();
    const runnerUpsMap = new Map<
      string,
      { title: string; country: string; seasons: string[] }
    >();

    trophies.forEach((t) => {
      const target = t.isWinner ? winnersMap : runnerUpsMap;
      const key = `${t.league}__${t.country}`;
      if (!target.has(key)) {
        target.set(key, { title: t.league, country: t.country, seasons: [] });
      }
      if (t.season && !target.get(key)!.seasons.includes(t.season)) {
        target.get(key)!.seasons.push(t.season);
      }
    });

    return {
      winners: Array.from(winnersMap.values()).sort(
        (a, b) => b.seasons.length - a.seasons.length
      ),
      runnerUps: Array.from(runnerUpsMap.values()).sort(
        (a, b) => b.seasons.length - a.seasons.length
      )
    };
  }, [trophies]);

  if (!playerId) return null;

  const displayName = bio?.name || initialName || 'Futbolcu Profili';
  const displayPhoto =
    bio?.photo ||
    initialPhoto ||
    `https://media.api-sports.io/football/players/${playerId}.png`;
  const displayTeamName = bio?.currentTeamName || initialTeamName || '';
  const displayTeamLogo = bio?.currentTeamLogo || initialTeamLogo || '';
  const isGoalkeeper = bio?.position === 'Kaleci' || aggregatedStats.saves > 0;

  const ratingNum = aggregatedStats.avgRating ? parseFloat(aggregatedStats.avgRating) : 0;
  const ratingBadgeCls =
    ratingNum >= 7.4
      ? 'bg-[#16a34a] text-white'
      : ratingNum >= 6.8
      ? 'bg-amber-500 text-slate-950'
      : 'bg-slate-600 text-white';

  return (
    <div
      data-etml-player-modal="1"
      onClick={onClose}
      className={`fixed inset-0 z-[265] ${ui.overlay} backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 font-sans`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[680px] h-[92vh] sm:h-auto sm:max-h-[90vh] rounded-t-3xl sm:rounded-2xl border ${ui.cardBg} ${ui.appBg} flex flex-col overflow-hidden shadow-2xl`}
      >
        {/* ÜST BAR */}
        <div
          className={`shrink-0 px-4 py-3 border-b ${ui.headerBg} flex items-center justify-between gap-2`}
        >
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs font-extrabold cursor-pointer"
          >
            <span className="text-base leading-none">←</span>
            <span>Geri</span>
          </button>
          <span className="text-xs font-black tracking-tight truncate">
            Oyuncu Kariyer &amp; İstatistik Kartı
          </span>
          <button
            type="button"
            onClick={onClose}
            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black cursor-pointer ${ui.subBg}`}
          >
            ✕
          </button>
        </div>

        {/* OYUNCU KÜNYE KARTI */}
        <div className={`shrink-0 px-4 py-3.5 border-b ${ui.divider} ${ui.cardBg}`}>
          <div className="flex items-center gap-3.5">
            <div className="relative w-16 h-16 sm:w-20 sm:h-20 shrink-0">
              <img
                src={displayPhoto}
                alt={displayName}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-[#00985f]/60 bg-[#222] shadow-md"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
              {bio?.position && (
                <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#00985f] text-white text-[9.5px] font-black whitespace-nowrap shadow">
                  {bio.position}
                </span>
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black tracking-tight truncate">
                  {displayName}
                </h2>
                {bio?.injured && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/50 text-rose-400 text-[10px] font-black">
                    🚑 Sakat
                  </span>
                )}
              </div>

              {displayTeamName && (
                <div className="mt-1 flex items-center gap-1.5 text-xs font-bold">
                  {displayTeamLogo && (
                    <img
                      src={displayTeamLogo}
                      alt={displayTeamName}
                      className="w-4 h-4 object-contain shrink-0"
                    />
                  )}
                  <span className="truncate">{displayTeamName}</span>
                </div>
              )}

              <div
                className={`mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold tabular-nums ${ui.muted}`}
              >
                {bio?.nationality && <span>🌍 {bio.nationality}</span>}
                {bio?.age && (
                  <span>
                    🎂 {bio.age} Yaş{bio.birthDate ? ` (${bio.birthDate})` : ''}
                  </span>
                )}
                {bio?.height && <span>📏 {bio.height}</span>}
                {bio?.weight && <span>⚖️ {bio.weight}</span>}
                {bio?.birthPlace && (
                  <span className="truncate">
                    📍 {bio.birthPlace}
                    {bio.birthCountry && bio.birthCountry !== bio.nationality
                      ? `, ${bio.birthCountry}`
                      : ''}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 3 ANA SEKME: İSTATİSTİKLER | TRANSFER GEÇMİŞİ | KUPALAR */}
        <div
          className={`shrink-0 px-3.5 py-2 border-b ${ui.divider} ${ui.headerBg} flex items-center gap-1.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
        >
          <button
            type="button"
            onClick={() => setActiveTab('STATS')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer transition-colors ${
              activeTab === 'STATS' ? ui.pillActive : ui.pillIdle
            }`}
          >
            📊 İstatistikler
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('TRANSFERS')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer transition-colors ${
              activeTab === 'TRANSFERS' ? ui.pillActive : ui.pillIdle
            }`}
          >
            🔄 Transfer Geçmişi{transfers.length > 0 ? ` (${transfers.length})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('TROPHIES')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer transition-colors ${
              activeTab === 'TROPHIES' ? ui.pillActive : ui.pillIdle
            }`}
          >
            🏆 Kupalar
            {groupedTrophies.winners.length > 0
              ? ` (${groupedTrophies.winners.reduce((s, x) => s + x.seasons.length, 0)})`
              : ''}
          </button>
        </div>

        {/* KAYDIRILABİLİR İÇERİK GÖVDESİ */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-4 space-y-3 text-xs">
          {/* ================= 1. SEKME: GENİŞ SEZON İSTATİSTİKLERİ ================= */}
          {activeTab === 'STATS' && (
            <>
              {/* SEZON VE KULVAR FİLTRESİ */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <button
                    type="button"
                    onClick={() => setSelectedCompKey('ALL')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border cursor-pointer ${
                      selectedCompKey === 'ALL'
                        ? 'bg-[#00985f] text-white border-[#00985f]'
                        : ui.pillIdle
                    }`}
                  >
                    Tüm Kulvarlar
                  </button>
                  {seasonStats.map((st) => (
                    <button
                      key={st.compKey}
                      type="button"
                      onClick={() => setSelectedCompKey(st.compKey)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold border cursor-pointer ${
                        selectedCompKey === st.compKey
                          ? 'bg-[#00985f] text-white border-[#00985f]'
                          : ui.pillIdle
                      }`}
                    >
                      {st.leagueLogo && (
                        <img
                          src={st.leagueLogo}
                          alt=""
                          className="w-3.5 h-3.5 object-contain shrink-0"
                        />
                      )}
                      <span>{st.leagueName}</span>
                    </button>
                  ))}
                </div>

                {/* SEZON SEÇİCİ */}
                <select
                  value={selectedSeason}
                  onChange={(e) => setSelectedSeason(Number(e.target.value))}
                  className={`px-2.5 py-1 rounded-xl border ${ui.divider} ${ui.subBg} text-[11px] font-black outline-none cursor-pointer shrink-0 tabular-nums`}
                >
                  <option value={2026} className="bg-[#1d1d1d] text-white">
                    2026/27 Sezonu
                  </option>
                  <option value={2025} className="bg-[#1d1d1d] text-white">
                    2025/26 Sezonu
                  </option>
                  <option value={2024} className="bg-[#1d1d1d] text-white">
                    2024/25 Sezonu
                  </option>
                  <option value={2023} className="bg-[#1d1d1d] text-white">
                    2023/24 Sezonu
                  </option>
                </select>
              </div>

              {statsLoading ? (
                <div className={`rounded-2xl border ${ui.cardBg} p-10 text-center font-bold ${ui.muted}`}>
                  Sezon istatistikleri yükleniyor...
                </div>
              ) : seasonStats.length === 0 ? (
                <div className={`rounded-2xl border ${ui.cardBg} p-10 text-center font-bold ${ui.muted}`}>
                  Seçilen sezonda kayıtlı resmi maç istatistiği bulunamadı. Sağ üstten önceki
                  sezonları seçebilirsiniz.
                </div>
              ) : (
                <>
                  {/* 4 ANA ÖZET KUTUSU */}
                  <div className="grid grid-cols-4 gap-2 tabular-nums">
                    <div className={`rounded-2xl border ${ui.cardBg} p-2.5 text-center`}>
                      <div className={`text-[10px] font-extrabold uppercase ${ui.muted}`}>
                        Maç (İlk 11)
                      </div>
                      <div className="text-base sm:text-lg font-black mt-0.5">
                        {aggregatedStats.appearances}
                        <span className={`text-xs font-bold ml-0.5 ${ui.muted}`}>
                          ({aggregatedStats.lineups})
                        </span>
                      </div>
                      <div className={`text-[10px] font-bold ${ui.muted}`}>
                        {aggregatedStats.minutes}&apos; dk
                      </div>
                    </div>

                    <div className={`rounded-2xl border ${ui.cardBg} p-2.5 text-center`}>
                      <div className={`text-[10px] font-extrabold uppercase ${ui.muted}`}>
                        {isGoalkeeper ? 'Kurtarış' : 'Gol'}
                      </div>
                      <div className="text-base sm:text-lg font-black text-[#00985f] mt-0.5">
                        {isGoalkeeper ? aggregatedStats.saves : aggregatedStats.goals}
                      </div>
                      <div className={`text-[10px] font-bold ${ui.muted}`}>
                        {isGoalkeeper
                          ? `${aggregatedStats.penSaved} Pen. Kurt.`
                          : aggregatedStats.penScored > 0
                          ? `${aggregatedStats.penScored} Penaltı`
                          : 'Sezon'}
                      </div>
                    </div>

                    <div className={`rounded-2xl border ${ui.cardBg} p-2.5 text-center`}>
                      <div className={`text-[10px] font-extrabold uppercase ${ui.muted}`}>
                        {isGoalkeeper ? 'Yenen Gol' : 'Asist'}
                      </div>
                      <div className="text-base sm:text-lg font-black mt-0.5">
                        {isGoalkeeper ? aggregatedStats.conceded : aggregatedStats.assists}
                      </div>
                      <div className={`text-[10px] font-bold ${ui.muted}`}>
                        {isGoalkeeper
                          ? 'Kalesinde'
                          : `${aggregatedStats.keyPasses} Kilit Pas`}
                      </div>
                    </div>

                    <div className={`rounded-2xl border ${ui.cardBg} p-2.5 text-center flex flex-col items-center justify-center`}>
                      <div className={`text-[10px] font-extrabold uppercase ${ui.muted}`}>
                        Ort. Reyting
                      </div>
                      {aggregatedStats.avgRating ? (
                        <span
                          className={`mt-1 px-2.5 py-0.5 rounded-lg text-sm sm:text-base font-black ${ratingBadgeCls}`}
                        >
                          {aggregatedStats.avgRating}
                        </span>
                      ) : (
                        <span className={`mt-1 text-sm font-black ${ui.muted}`}>-</span>
                      )}
                    </div>
                  </div>

                  {/* DETAYLI PERFORMANS METRİKLERİ */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 tabular-nums">
                    {/* HÜCUM & PAS */}
                    <div className={`rounded-2xl border ${ui.cardBg} p-3 flex flex-col gap-2`}>
                      <div className="text-[11px] font-black uppercase tracking-wide text-[#00985f]">
                        ⚽ Hücum &amp; Oyun Kurma
                      </div>
                      <div className={`divide-y ${ui.divider}`}>
                        <div className="py-1.5 flex justify-between">
                          <span className={ui.muted}>Toplam Şut / İsabetli</span>
                          <span className="font-extrabold">
                            {aggregatedStats.shotsTotal} / {aggregatedStats.shotsOn}
                            {aggregatedStats.shotsTotal > 0
                              ? ` (%${Math.round(
                                  (aggregatedStats.shotsOn / aggregatedStats.shotsTotal) * 100
                                )})`
                              : ''}
                          </span>
                        </div>
                        <div className="py-1.5 flex justify-between">
                          <span className={ui.muted}>Başarılı Çalım (Dripling)</span>
                          <span className="font-extrabold">
                            {aggregatedStats.dribblesSuccess} / {aggregatedStats.dribblesAttempts}
                          </span>
                        </div>
                        <div className="py-1.5 flex justify-between">
                          <span className={ui.muted}>Kilit Pas (Gol Şansı)</span>
                          <span className="font-extrabold">{aggregatedStats.keyPasses}</span>
                        </div>
                        <div className="py-1.5 flex justify-between">
                          <span className={ui.muted}>Toplam Pas (Maç Başı)</span>
                          <span className="font-extrabold">
                            {aggregatedStats.passesTotal}
                            {aggregatedStats.appearances > 0
                              ? ` (${(
                                  aggregatedStats.passesTotal / aggregatedStats.appearances
                                ).toFixed(1)})`
                              : ''}
                          </span>
                        </div>
                        <div className="py-1.5 flex justify-between">
                          <span className={ui.muted}>Penaltı (Gol / Kaçan / Kaz.)</span>
                          <span className="font-extrabold">
                            {aggregatedStats.penScored} / {aggregatedStats.penMissed} /{' '}
                            {aggregatedStats.penWon}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* SAVUNMA, İKİLİ MÜCADELE & DİSİPLİN */}
                    <div className={`rounded-2xl border ${ui.cardBg} p-3 flex flex-col gap-2`}>
                      <div className="text-[11px] font-black uppercase tracking-wide text-sky-400">
                        🛡️ Savunma &amp; Disiplin
                      </div>
                      <div className={`divide-y ${ui.divider}`}>
                        <div className="py-1.5 flex justify-between">
                          <span className={ui.muted}>Kazanılan İkili Mücadele</span>
                          <span className="font-extrabold">
                            {aggregatedStats.duelsWon} / {aggregatedStats.duelsTotal}
                            {aggregatedStats.duelsTotal > 0
                              ? ` (%${Math.round(
                                  (aggregatedStats.duelsWon / aggregatedStats.duelsTotal) * 100
                                )})`
                              : ''}
                          </span>
                        </div>
                        <div className="py-1.5 flex justify-between">
                          <span className={ui.muted}>Top Kapma / Pas Arası</span>
                          <span className="font-extrabold">
                            {aggregatedStats.tackles} / {aggregatedStats.interceptions}
                          </span>
                        </div>
                        <div className="py-1.5 flex justify-between">
                          <span className={ui.muted}>Şut Engelleme (Blok)</span>
                          <span className="font-extrabold">{aggregatedStats.blocks}</span>
                        </div>
                        <div className="py-1.5 flex justify-between">
                          <span className={ui.muted}>Kazanılan / Yapılan Faul</span>
                          <span className="font-extrabold">
                            {aggregatedStats.foulsDrawn} / {aggregatedStats.foulsCommitted}
                          </span>
                        </div>
                        <div className="py-1.5 flex justify-between">
                          <span className={ui.muted}>Kartlar</span>
                          <span className="font-extrabold flex items-center gap-2">
                            <span>🟨 {aggregatedStats.yellow}</span>
                            {aggregatedStats.yellowRed > 0 && (
                              <span>🟨🟥 {aggregatedStats.yellowRed}</span>
                            )}
                            <span>🟥 {aggregatedStats.red}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* KULVAR BAZLI SEZON TABLOSU (TRANSFERMARKT USULÜ) */}
                  <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden tabular-nums`}>
                    <div className={`px-3.5 py-2 border-b ${ui.divider} ${ui.subBg} text-[11px] font-black`}>
                      Turnuva Bazlı Sezon Dökümü ({selectedSeason}/{String(selectedSeason + 1).slice(-2)})
                    </div>
                    <table className="w-full text-left border-collapse text-[11.5px]">
                      <thead>
                        <tr className={`border-b ${ui.divider} text-[10.5px] font-extrabold ${ui.muted}`}>
                          <th className="py-2 pl-3 pr-1">Turnuva / Kulüp</th>
                          <th className="py-2 px-1 text-center w-9">Maç</th>
                          <th className="py-2 px-1 text-center w-12">Dk</th>
                          <th className="py-2 px-1 text-center w-9">
                            {isGoalkeeper ? 'Krt' : 'Gol'}
                          </th>
                          <th className="py-2 px-1 text-center w-9">
                            {isGoalkeeper ? 'YG' : 'Ast'}
                          </th>
                          <th className="py-2 pl-1 pr-3 text-right w-12">Puan</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${ui.divider}`}>
                        {seasonStats.map((st) => (
                          <tr
                            key={`row-${st.compKey}`}
                            onClick={() => setSelectedCompKey(st.compKey)}
                            className={`cursor-pointer ${
                              selectedCompKey === st.compKey ? 'bg-[#00985f]/15' : ''
                            }`}
                          >
                            <td className="py-2 pl-3 pr-1">
                              <div className="flex items-center gap-2 min-w-0">
                                {st.leagueLogo && (
                                  <img
                                    src={st.leagueLogo}
                                    alt=""
                                    className="w-4 h-4 object-contain shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="font-extrabold truncate">{st.leagueName}</div>
                                  <div className={`text-[10px] truncate ${ui.muted}`}>
                                    {st.teamName}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-2 px-1 text-center font-bold">{st.appearances}</td>
                            <td className={`py-2 px-1 text-center ${ui.muted}`}>{st.minutes}&apos;</td>
                            <td className="py-2 px-1 text-center font-black text-[#00985f]">
                              {isGoalkeeper ? st.saves : st.goals}
                            </td>
                            <td className="py-2 px-1 text-center font-bold">
                              {isGoalkeeper ? st.conceded : st.assists}
                            </td>
                            <td className="py-2 pl-1 pr-3 text-right font-black">
                              {st.rating ? st.rating.toFixed(2) : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}

          {/* ================= 2. SEKME: TRANSFERMARKT USULÜ TRANSFER GEÇMİŞİ ================= */}
          {activeTab === 'TRANSFERS' && (
            <>
              {careerLoading ? (
                <div className={`rounded-2xl border ${ui.cardBg} p-10 text-center font-bold ${ui.muted}`}>
                  Transfer geçmişi yükleniyor...
                </div>
              ) : transfers.length === 0 ? (
                <div className={`rounded-2xl border ${ui.cardBg} p-10 text-center font-bold ${ui.muted}`}>
                  Bu futbolcu için kayıtlı transfer geçmişi bulunmuyor (altyapı çıkışlı veya tek
                  kulüp oyuncusu olabilir).
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {transfers.map((tr, idx) => {
                    const badge = formatTransferBadge(tr.typeRaw);
                    return (
                      <div
                        key={`tr-${idx}-${tr.dateRaw}`}
                        className={`rounded-2xl border ${ui.cardBg} p-3 flex flex-col gap-2`}
                      >
                        <div className="flex items-center justify-between gap-2 tabular-nums">
                          <div className="flex items-center gap-1.5">
                            {tr.seasonLabel && (
                              <span
                                className={`px-2 py-0.5 rounded-md ${ui.subBg} text-[10px] font-black`}
                              >
                                {tr.seasonLabel}
                              </span>
                            )}
                            <span className={`text-[11px] font-bold ${ui.muted}`}>
                              {tr.dateLabel}
                            </span>
                          </div>

                          <span
                            className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-black ${badge.cls}`}
                          >
                            {badge.text}
                          </span>
                        </div>

                        <div className="grid grid-cols-[minmax(0,1fr)_28px_minmax(0,1fr)] items-center gap-1.5">
                          {/* AYRILDIĞI KULÜP */}
                          <div
                            className={`rounded-xl ${ui.subBg} px-2.5 py-2 flex items-center gap-2 min-w-0`}
                          >
                            {tr.fromTeamLogo ? (
                              <img
                                src={tr.fromTeamLogo}
                                alt={tr.fromTeamName}
                                className="w-6 h-6 object-contain shrink-0"
                                loading="lazy"
                              />
                            ) : (
                              <span className="w-6 h-6 rounded-full bg-black/20 inline-flex items-center justify-center text-[10px] font-black shrink-0">
                                •
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className={`text-[9.5px] font-bold ${ui.muted}`}>Önceki</div>
                              <div className="text-xs font-extrabold truncate">
                                {tr.fromTeamName}
                              </div>
                            </div>
                          </div>

                          <div className="text-center text-sm font-black text-[#00985f]">→</div>

                          {/* GİTTİĞİ YENİ KULÜP */}
                          <div
                            className={`rounded-xl border border-[#00985f]/35 bg-[#00985f]/[0.07] px-2.5 py-2 flex items-center gap-2 min-w-0`}
                          >
                            {tr.toTeamLogo ? (
                              <img
                                src={tr.toTeamLogo}
                                alt={tr.toTeamName}
                                className="w-6 h-6 object-contain shrink-0"
                                loading="lazy"
                              />
                            ) : (
                              <span className="w-6 h-6 rounded-full bg-black/20 inline-flex items-center justify-center text-[10px] font-black shrink-0">
                                •
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="text-[9.5px] font-bold text-[#00985f]">
                                Yeni Kulüp
                              </div>
                              <div className="text-xs font-extrabold truncate">
                                {tr.toTeamName}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* ================= 3. SEKME: KARİYER KUPALARI & BAŞARILAR ================= */}
          {activeTab === 'TROPHIES' && (
            <>
              {careerLoading ? (
                <div className={`rounded-2xl border ${ui.cardBg} p-10 text-center font-bold ${ui.muted}`}>
                  Kariyer kupaları yükleniyor...
                </div>
              ) : groupedTrophies.winners.length === 0 &&
                groupedTrophies.runnerUps.length === 0 ? (
                <div className={`rounded-2xl border ${ui.cardBg} p-10 text-center font-bold ${ui.muted}`}>
                  Kayıtlı kupa veya final verisi bulunmuyor.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {groupedTrophies.winners.length > 0 && (
                    <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                      <div className="px-3.5 py-2.5 border-b border-amber-500/30 bg-amber-500/10 flex items-center justify-between">
                        <span className="text-xs font-black text-amber-400">
                          🏆 Şampiyonluklar &amp; Kupalar
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10.5px] font-black tabular-nums">
                          {groupedTrophies.winners.reduce((s, x) => s + x.seasons.length, 0)} Kupa
                        </span>
                      </div>
                      <div className={`divide-y ${ui.divider}`}>
                        {groupedTrophies.winners.map((w, idx) => (
                          <div
                            key={`win-${idx}`}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <div className="font-extrabold text-xs sm:text-[13px] truncate">
                                🏆 {w.title}
                                {w.country ? ` (${w.country})` : ''}
                              </div>
                              <div className={`text-[11px] font-semibold mt-0.5 ${ui.muted}`}>
                                {w.seasons.join(' • ')}
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-400 text-xs font-black shrink-0 tabular-nums">
                              {w.seasons.length}x
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {groupedTrophies.runnerUps.length > 0 && (
                    <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                      <div
                        className={`px-3.5 py-2 border-b ${ui.divider} ${ui.subBg} text-xs font-extrabold ${ui.muted}`}
                      >
                        🥈 İkincilikler &amp; Finaller
                      </div>
                      <div className={`divide-y ${ui.divider}`}>
                        {groupedTrophies.runnerUps.map((ru, idx) => (
                          <div
                            key={`ru-${idx}`}
                            className="px-3.5 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-xs truncate">
                                🥈 {ru.title}
                                {ru.country ? ` (${ru.country})` : ''}
                              </div>
                              <div className={`text-[10.5px] ${ui.muted}`}>
                                {ru.seasons.join(' • ')}
                              </div>
                            </div>
                            <span className={`text-xs font-black shrink-0 ${ui.muted}`}>
                              {ru.seasons.length}x
                            </span>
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
      </div>
    </div>
  );
}