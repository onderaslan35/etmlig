'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import etmlIcon512 from '../app/icon.png';
import { supabase } from '@/utils/supabase';
import { getClubLogoUrl } from '@/components/FavoriteTeamSelector';
import { getMatchTimeMs, getUniqueMatchId } from '@/utils/themeEngine';

export interface DuelBulletinMatch {
  id: number;
  week_num: number;
  category: string;
  date: string;
  time: string;
  homeTeam: string;
  awayTeam: string;
}

type DuelDivisionCode = 'S1' | 'SUPER' | 'CHAMP';

interface DuelMatchRow {
  id: number;
  week_num: number;
  half_num: number;
  slot_no: number;
  home_user_id: string;
  away_user_id: string;
  division?: string;
}

interface DuelRosterRow {
  season_no: number;
  user_id: string;
  division: 'SUPER' | 'CHAMP';
  seed_rank: number;
}

interface DuelVirtualClock {
  phase: 'IDLE' | 'UPCOMING' | 'FIRST_HALF' | 'HT_BREAK' | 'SECOND_HALF' | 'FULL_TIME';
  badgeText: string;
  shortBadge: string;
  progressPct: number;
  isLive: boolean;
  isFinished: boolean;
  isStoppage: boolean;
}

interface DuelStandingRow {
  userId: string;
  rawName: string;
  favTeam: string;
  played: number;
  hasLiveNow: boolean;
  liveScoreLabel: string;
  win: number;
  draw: number;
  lose: number;
  gf: number;
  ga: number;
  pts: number;
  livePtsDelta: number;
}

interface CorporateDuelArenaProps {
  session: any;
  isAdminUser: boolean;
  bulletinMatches: DuelBulletinMatch[];
  accountsMap: Record<string, { name: string; favTeam: string }>;
  predictionsMap: Record<string, string>;
  liveMap: Record<string, any>;
  officialMatchMap: Record<string, any>;
  ui: any;
  isLight: boolean;
  nameCaseMode: 'corporate' | 'upper';
  standalone?: boolean;
  onStandaloneBack?: () => void;
  headerRightExtra?: React.ReactNode;
}

// 1. SEZON: 60..83. Bülten = 48 Düello Haftası (Tamamen Eski Usul Tek Tablo)
// 2. SEZON (20 + 20): Yalnızca 48. Hafta (83. Bülten 2. Yarı) bittikten sonra 84. Bültende devreye girer
const DUEL_START_WEEK = 60;
const DUEL_SEASON_BULLETINS = 24; // 60..83. Bülten
const DUEL_SEASON_END_WEEK = DUEL_START_WEEK + DUEL_SEASON_BULLETINS - 1; // 83
const TOTAL_SEASON_WEEKS = DUEL_SEASON_BULLETINS * 2; // 48 Hafta

const S2_START_BULLETIN = 84;
const TIERED_SEASON_BULLETINS = 19; // 2. Sezon ve sonrası: 19 Bülten = 38 Hafta
const PROMO_RELEG_COUNT = 3;

export const ETML_JOKER_ID = 'ETML_LIGI_JOKER';
export const ETML_CHAMP_JOKER_ID = 'ETML_CHAMP_JOKER';

interface SeasonMeta {
  seasonNo: number;
  startBulletin: number;
  endBulletin: number;
  totalWeeks: number;
  isTiered: boolean;
}

function getSeasonMeta(seasonNo: number): SeasonMeta {
  if (seasonNo <= 1) {
    return {
      seasonNo: 1,
      startBulletin: DUEL_START_WEEK,
      endBulletin: DUEL_SEASON_END_WEEK,
      totalWeeks: TOTAL_SEASON_WEEKS,
      isTiered: false
    };
  }
  const startB = S2_START_BULLETIN + (seasonNo - 2) * TIERED_SEASON_BULLETINS;
  const endB = startB + TIERED_SEASON_BULLETINS - 1;
  return {
    seasonNo,
    startBulletin: startB,
    endBulletin: endB,
    totalWeeks: TIERED_SEASON_BULLETINS * 2,
    isTiered: true
  };
}

function getSeasonNoForBulletin(bulletinWeek: number): number {
  if (bulletinWeek <= DUEL_SEASON_END_WEEK) return 1;
  return 2 + Math.floor((bulletinWeek - S2_START_BULLETIN) / TIERED_SEASON_BULLETINS);
}

function isExcludedDuelMatch(weekNum: number, matchId: number): boolean {
  return weekNum === 61 && (matchId === 1 || matchId === 2);
}

function toSeasonDuelWeekNo(bulletinWeek: number, halfNum: 1 | 2, meta: SeasonMeta): number {
  return Math.max(1, (bulletinWeek - meta.startBulletin) * 2 + halfNum);
}

function fromSeasonDuelWeekNo(duelWeekNo: number, meta: SeasonMeta): { wk: number; hf: 1 | 2 } {
  const safe = Math.max(1, Math.min(meta.totalWeeks, duelWeekNo));
  const wk = meta.startBulletin + Math.floor((safe - 1) / 2);
  const hf: 1 | 2 = safe % 2 === 1 ? 1 : 2;
  return { wk, hf };
}

function isEtmlJoker(userId?: string | null): boolean {
  const s = String(userId || '').trim();
  return s === ETML_JOKER_ID || s === ETML_CHAMP_JOKER_ID;
}

function normalizeMatchDivision(dm: DuelMatchRow): DuelDivisionCode {
  if (dm.week_num <= DUEL_SEASON_END_WEEK) return 'S1';
  const raw = String(dm.division || '').toUpperCase();
  if (raw === 'CHAMP') return 'CHAMP';
  if (raw === 'SUPER') return 'SUPER';
  return dm.slot_no > 100 ? 'CHAMP' : 'SUPER';
}

const FALLBACK_ETML_512_SRC: string =
  (etmlIcon512 as any)?.src ||
  (typeof etmlIcon512 === 'string' ? etmlIcon512 : '/icon.png');

let CACHED_MANIFEST_512_SRC = '';
let MANIFEST_512_CHECKED = false;

function EtmlLeagueCrest({ sizeClass = 'w-5 h-5' }: { sizeClass?: string }) {
  const [logoSrc, setLogoSrc] = useState<string>(
    () => CACHED_MANIFEST_512_SRC || FALLBACK_ETML_512_SRC
  );

  useEffect(() => {
    if (MANIFEST_512_CHECKED) {
      if (CACHED_MANIFEST_512_SRC) setLogoSrc(CACHED_MANIFEST_512_SRC);
      return;
    }
    MANIFEST_512_CHECKED = true;
    fetch('/manifest.webmanifest')
      .then((r) => (r.ok ? r.json() : null))
      .then((mf) => {
        const icons: any[] = Array.isArray(mf?.icons) ? mf.icons : [];
        const icon512 =
          icons.find((ic) => String(ic?.sizes || '').includes('512')) || icons[0];
        if (icon512?.src) {
          CACHED_MANIFEST_512_SRC = String(icon512.src);
          setLogoSrc(CACHED_MANIFEST_512_SRC);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <span
      title="ETML • Gerçek Yarışmacıların Ortak Aklı"
      className={`inline-flex items-center justify-center shrink-0 select-none ${sizeClass}`}
    >
      <img
        src={logoSrc}
        alt="ETML"
        onError={() => {
          if (logoSrc !== FALLBACK_ETML_512_SRC) {
            setLogoSrc(FALLBACK_ETML_512_SRC);
          }
        }}
        className="w-full h-full object-contain rounded-[4px] drop-shadow-xs"
      />
    </span>
  );
}

function cleanPlayerName(raw: string, mode: 'corporate' | 'upper', userId?: string): string {
  if (isEtmlJoker(userId) || isEtmlJoker(raw)) {
    return 'ETML';
  }
  const base = String(raw || '')
    .replace(/🏆/g, '')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) return '';
  const upperCheck = base.toLocaleUpperCase('tr-TR');
  if (
    upperCheck === 'ETML LİGİ' ||
    upperCheck === 'ETM LİGİ' ||
    upperCheck === 'ETML LIGI' ||
    upperCheck === 'ETM LIGI'
  ) {
    return 'ETML';
  }
  if (mode === 'upper') return upperCheck;
  return base
    .toLocaleLowerCase('tr-TR')
    .split(' ')
    .map((w) => (w ? w[0].toLocaleUpperCase('tr-TR') + w.slice(1) : ''))
    .join(' ');
}

function countTrophies(raw: string): number {
  const s = String(raw || '');
  const emojiMatches = s.match(/🏆/g);
  if (emojiMatches && emojiMatches.length > 0) return emojiMatches.length;
  const starMatches = s.match(/\*/g);
  return starMatches ? starMatches.length : 0;
}

function formatLockClock(ms: number): string {
  if (!ms || ms <= 0) return '-';
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}.${mm} ${hh}:${mi}`;
}

function formatRemaining(diffMs: number): string {
  if (diffMs <= 0) return 'Eşleşmeler Açılıyor...';
  const totalSec = Math.floor(diffMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 24) {
    const days = Math.floor(hrs / 24);
    return `${days}g ${hrs % 24}s`;
  }
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function CorporateDuelArena({
  session,
  isAdminUser,
  bulletinMatches,
  accountsMap,
  predictionsMap,
  liveMap,
  officialMatchMap,
  ui,
  isLight,
  nameCaseMode,
  standalone = false,
  onStandaloneBack,
  headerRightExtra
}: CorporateDuelArenaProps) {
  const [isArenaOpen, setIsArenaOpen] = useState<boolean>(standalone);
  const [arenaTab, setArenaTab] = useState<'STANDINGS' | 'MATCHES' | 'RULES'>('STANDINGS');
  const [isEditPairingsMode, setIsEditPairingsMode] = useState<boolean>(false);
  const [swappingDuelId, setSwappingDuelId] = useState<number | null>(null);

  const [duelMatches, setDuelMatches] = useState<DuelMatchRow[]>([]);
  const [seasonRosters, setSeasonRosters] = useState<DuelRosterRow[]>([]);
  const [directPredsMap, setDirectPredsMap] = useState<Record<string, string>>({});
  const [seasonBulletinMatches, setSeasonBulletinMatches] = useState<DuelBulletinMatch[]>([]);
  const [seasonOfficialMap, setSeasonOfficialMap] = useState<Record<string, any>>({});
  const [dbReady, setDbReady] = useState<boolean>(false);

  const [selectedSeasonNo, setSelectedSeasonNo] = useState<number>(1);
  const [activeTierDivision, setActiveTierDivision] = useState<'SUPER' | 'CHAMP'>('SUPER');

  const [selectedDuelWeek, setSelectedDuelWeek] = useState<number>(1);
  const [expandedDuelId, setExpandedDuelId] = useState<number | null>(null);
  const [celebratingHalfKey, setCelebratingHalfKey] = useState<string | null>(null);

  const [nowTs, setNowTs] = useState<number>(Date.now());
  const drawInFlightRef = useRef<Set<string>>(new Set());
  const userManualWeekPickRef = useRef<boolean>(false);
  const userManualSeasonPickRef = useRef<boolean>(false);
  const userManualDivisionPickRef = useRef<boolean>(false);
  const loadedMissingWeeksRef = useRef<Set<number>>(new Set());
  const prevHalfPhaseRef = useRef<Record<string, string>>({});

  // 48. Hafta (83. Bülten 2. Yarı) oynanmadan 2. Sezon (20+20) devreye girmez
  const hasSeason1ReachedWeek48 = useMemo(() => {
    return duelMatches.some(
      (dm) => Number(dm.week_num) === DUEL_SEASON_END_WEEK && Number(dm.half_num) === 2
    );
  }, [duelMatches]);

  const maxAllowedBulletinWeek = hasSeason1ReachedWeek48 ? 102 : DUEL_SEASON_END_WEEK;

  const effectiveBulletinMatches = useMemo(() => {
    const byKey = new Map<string, DuelBulletinMatch>();
    seasonBulletinMatches.forEach((m) => {
      if (m.week_num >= DUEL_START_WEEK && m.week_num <= maxAllowedBulletinWeek) {
        byKey.set(`${m.week_num}-${m.id}`, m);
      }
    });
    bulletinMatches.forEach((m) => {
      if (m.week_num >= DUEL_START_WEEK && m.week_num <= maxAllowedBulletinWeek) {
        byKey.set(`${m.week_num}-${m.id}`, m);
      }
    });
    return Array.from(byKey.values());
  }, [bulletinMatches, seasonBulletinMatches, maxAllowedBulletinWeek]);

  // page.tsx son 6 bülteni tuttuğu için eski haftaların (60. Bülten = 1-2. Hafta vb.) resmi skorlarını birleştir
  const effectiveOfficialMatchMap = useMemo(() => {
    return { ...seasonOfficialMap, ...officialMatchMap };
  }, [seasonOfficialMap, officialMatchMap]);

  const mergedPredsMap = useMemo(() => {
    return { ...directPredsMap, ...predictionsMap };
  }, [directPredsMap, predictionsMap]);

  const activePlayerId = useMemo(() => {
    if (session?.role === 'player' && session.userId) {
      const uid = String(session.userId).trim();
      if (uid.toLowerCase() !== 'mankoman') return uid;
    }
    return '';
  }, [session]);

  const allLoadedBulletinWeeks = useMemo(() => {
    return Array.from(
      new Set(
        effectiveBulletinMatches
          .filter(
            (m) =>
              Number(m.week_num) >= DUEL_START_WEEK &&
              Number(m.week_num) <= maxAllowedBulletinWeek
          )
          .map((m) => Number(m.week_num))
      )
    ).sort((a, b) => a - b);
  }, [effectiveBulletinMatches, maxAllowedBulletinWeek]);

  const availableSeasons = useMemo<number[]>(() => {
    if (!hasSeason1ReachedWeek48) return [1];
    const sSet = new Set<number>([1]);
    allLoadedBulletinWeeks.forEach((wk) => sSet.add(getSeasonNoForBulletin(wk)));
    duelMatches
      .filter((dm) => dm.week_num <= maxAllowedBulletinWeek)
      .forEach((dm) => sSet.add(getSeasonNoForBulletin(Number(dm.week_num))));
    return Array.from(sSet).sort((a, b) => a - b);
  }, [hasSeason1ReachedWeek48, allLoadedBulletinWeeks, duelMatches, maxAllowedBulletinWeek]);

  const latestSeasonNo = availableSeasons[availableSeasons.length - 1] || 1;

  useEffect(() => {
    if (!hasSeason1ReachedWeek48) {
      if (selectedSeasonNo !== 1) setSelectedSeasonNo(1);
      return;
    }
    if (userManualSeasonPickRef.current) return;
    setSelectedSeasonNo(latestSeasonNo);
  }, [hasSeason1ReachedWeek48, latestSeasonNo, selectedSeasonNo]);

  const activeSeasonMeta = useMemo(
    () => getSeasonMeta(hasSeason1ReachedWeek48 ? selectedSeasonNo : 1),
    [hasSeason1ReachedWeek48, selectedSeasonNo]
  );

  const loadedBulletinWeeks = useMemo(() => {
    return allLoadedBulletinWeeks.filter(
      (wk) => wk >= activeSeasonMeta.startBulletin && wk <= activeSeasonMeta.endBulletin
    );
  }, [allLoadedBulletinWeeks, activeSeasonMeta]);

  const halvesByBulletin = useMemo(() => {
    const map: Record<
      number,
      {
        1: { matches: DuelBulletinMatch[]; firstKickoffMs: number; lockMs: number };
        2: { matches: DuelBulletinMatch[]; firstKickoffMs: number; lockMs: number };
      }
    > = {};

    allLoadedBulletinWeeks.forEach((wk) => {
      const wMatches = effectiveBulletinMatches
        .filter((m) => Number(m.week_num) === wk && !isExcludedDuelMatch(wk, Number(m.id)))
        .sort((a, b) => a.id - b.id);

      const h1 = wMatches.filter((m) => m.id <= 12);
      const h2 = wMatches.filter((m) => m.id >= 13);

      const getIstanbulKickoffMs = (dateStr: string, timeStr: string): number => {
        const dm = String(dateStr || '')
          .trim()
          .match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
        const tm = String(timeStr || '')
          .trim()
          .match(/^(\d{1,2}):(\d{2})/);
        if (dm && tm) {
          const isoTr = `${dm[3]}-${dm[2].padStart(2, '0')}-${dm[1].padStart(
            2,
            '0'
          )}T${tm[1].padStart(2, '0')}:${tm[2]}:00+03:00`;
          const parsed = Date.parse(isoTr);
          if (!Number.isNaN(parsed) && parsed > 0) return parsed;
        }
        return getMatchTimeMs(dateStr, timeStr);
      };

      const calcLock = (arr: DuelBulletinMatch[]) => {
        const times = arr
          .map((m) => getIstanbulKickoffMs(m.date, m.time))
          .filter((ms) => ms > 0)
          .sort((a, b) => a - b);
        const firstKickoffMs = times[0] || 0;
        // Tahminler ilk maça 1 dk kala kapanır; Düello kurası santradan 2 dk sonra çekilir
        const lockMs = firstKickoffMs > 0 ? firstKickoffMs + 2 * 60_000 : 0;
        return { firstKickoffMs, lockMs };
      };

      map[wk] = {
        1: { matches: h1, ...calcLock(h1) },
        2: { matches: h2, ...calcLock(h2) }
      };
    });

    return map;
  }, [effectiveBulletinMatches, allLoadedBulletinWeeks]);

  const availableDuelWeeks = useMemo(() => {
    const list: number[] = [];
    loadedBulletinWeeks.forEach((wk) => {
      ([1, 2] as const).forEach((hf) => {
        if ((halvesByBulletin[wk]?.[hf]?.matches?.length || 0) >= 2) {
          list.push(toSeasonDuelWeekNo(wk, hf, activeSeasonMeta));
        }
      });
    });
    return list.length > 0 ? list.sort((a, b) => a - b) : [1];
  }, [loadedBulletinWeeks, halvesByBulletin, activeSeasonMeta]);

  const consensusScoreByMatchKey = useMemo(() => {
    const map: Record<string, { score: string; votes: number; total: number }> = {};
    const realPlayerIds = Object.keys(accountsMap).filter(
      (uid) => uid.toLowerCase() !== 'mankoman' && !isEtmlJoker(uid)
    );

    effectiveBulletinMatches.forEach((m) => {
      if (Number(m.week_num) < DUEL_START_WEEK) return;
      const freq: Record<string, number> = {};
      let total = 0;

      realPlayerIds.forEach((uid) => {
        const raw = String(mergedPredsMap[`${uid}-${m.week_num}-${m.id}`] || '')
          .trim()
          .replace(':', '-');
        if (/^\d+-\d+$/.test(raw)) {
          freq[raw] = (freq[raw] || 0) + 1;
          total += 1;
        }
      });

      const entries = Object.entries(freq);
      if (entries.length === 0) {
        map[`${m.week_num}-${m.id}`] = { score: '1-1', votes: 0, total: 0 };
        return;
      }

      entries.sort(([scA, cntA], [scB, cntB]) => {
        if (cntB !== cntA) return cntB - cntA;
        const [hA, aA] = scA.split('-').map(Number);
        const [hB, aB] = scB.split('-').map(Number);
        const sumDiff = hA + aA - (hB + aB);
        if (sumDiff !== 0) return sumDiff;
        return scA.localeCompare(scB);
      });

      map[`${m.week_num}-${m.id}`] = {
        score: entries[0][0],
        votes: entries[0][1],
        total
      };
    });

    return map;
  }, [effectiveBulletinMatches, accountsMap, mergedPredsMap]);

  const evalMatchResult = (m: DuelBulletinMatch, currentClockMs: number) => {
    const kMs = getMatchTimeMs(m.date, m.time) || 0;
    if (kMs > 0 && currentClockMs < kMs) {
      return {
        isFin: false,
        isLive: false,
        isPostponed: false,
        hasScore: false,
        hScore: '-',
        aScore: '-',
        realMinute: 0,
        rawStatus: 'NS'
      };
    }

    const uid = String(getUniqueMatchId(m.week_num, m.id));
    const off = effectiveOfficialMatchMap[uid];
    const lv = liveMap[uid];
    const lvSt = String(lv?.status || '').toUpperCase();

    if (off?.status === 'POSTPONED' || ['POSTPONED', 'PST', 'CANC', 'ABD'].includes(lvSt)) {
      return {
        isFin: false,
        isLive: false,
        isPostponed: true,
        hasScore: false,
        hScore: '-',
        aScore: '-',
        realMinute: 0,
        rawStatus: 'PST'
      };
    }

    if (off?.status === 'FINISHED') {
      const h = String(off.home_score ?? lv?.home_score ?? '-');
      const a = String(off.away_score ?? lv?.away_score ?? '-');
      return {
        isFin: true,
        isLive: false,
        isPostponed: false,
        hasScore: h !== '-' && a !== '-',
        hScore: h,
        aScore: a,
        realMinute: 90,
        rawStatus: 'FT'
      };
    }

    if (['FINISHED', 'FT', 'AET', 'PEN', 'WAITING_APPROVAL'].includes(lvSt)) {
      const h = String(lv?.home_score ?? '-');
      const a = String(lv?.away_score ?? '-');
      return {
        isFin: true,
        isLive: false,
        isPostponed: false,
        hasScore: h !== '-' && a !== '-',
        hScore: h,
        aScore: a,
        realMinute: 90,
        rawStatus: 'FT'
      };
    }

    // Başlama saati 8 saatten fazla geçmiş eski bir maç asla 'Canlı' sayılmaz
    const isStalePastMatch = kMs > 0 && currentClockMs > kMs + 8 * 3600_000;
    if (isStalePastMatch) {
      const h = String(off?.home_score ?? lv?.home_score ?? '-');
      const a = String(off?.away_score ?? lv?.away_score ?? '-');
      const hasNumeric = /^\d+$/.test(h) && /^\d+$/.test(a);
      return {
        isFin: true,
        isLive: false,
        isPostponed: false,
        hasScore: hasNumeric,
        hScore: hasNumeric ? h : '-',
        aScore: hasNumeric ? a : '-',
        realMinute: 90,
        rawStatus: 'FT'
      };
    }

    const calcEstimatedRealMin = () => {
      if (lvSt === 'HT') return 45;
      const rawEl =
        typeof lv?.elapsed === 'object' && lv?.elapsed !== null
          ? lv.elapsed.elapsed
          : lv?.elapsed;
      const parsedEl = parseInt(String(rawEl ?? ''), 10);
      if (!isNaN(parsedEl) && parsedEl > 0) return Math.min(97, parsedEl);

      if (kMs > 0 && currentClockMs >= kMs) {
        const wallMin = Math.floor((currentClockMs - kMs) / 60_000);
        if (wallMin <= 47) return Math.max(1, Math.min(46, wallMin));
        if (wallMin <= 62) return 45;
        return Math.min(96, 45 + (wallMin - 62));
      }
      return 1;
    };

    const rawH = String(lv?.home_score ?? '-');
    const rawA = String(lv?.away_score ?? '-');
    const hasNumericLiveScore = /^\d+$/.test(rawH) && /^\d+$/.test(rawA);

    if (
      ['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'BT'].includes(lvSt) ||
      (hasNumericLiveScore && lvSt !== 'NOT_STARTED')
    ) {
      const h = hasNumericLiveScore ? rawH : '0';
      const a = hasNumericLiveScore ? rawA : '0';
      return {
        isFin: false,
        isLive: true,
        isPostponed: false,
        hasScore: h !== '-' && a !== '-',
        hScore: h,
        aScore: a,
        realMinute: calcEstimatedRealMin(),
        rawStatus: lvSt || 'LIVE'
      };
    }

    return {
      isFin: false,
      isLive: false,
      isPostponed: false,
      hasScore: false,
      hScore: '-',
      aScore: '-',
      realMinute: 0,
      rawStatus: 'NS'
    };
  };

  const computeHalfVirtualClock = (
    hMatches: DuelBulletinMatch[],
    currentClockMs: number
  ): DuelVirtualClock => {
    if (!hMatches || hMatches.length === 0) {
      return {
        phase: 'IDLE',
        badgeText: 'Bekliyor',
        shortBadge: '-',
        progressPct: 0,
        isLive: false,
        isFinished: false,
        isStoppage: false
      };
    }

    const chron = [...hMatches]
      .map((m) => ({
        match: m,
        kMs: getMatchTimeMs(m.date, m.time) || 0,
        ev: evalMatchResult(m, currentClockMs)
      }))
      .filter((x) => !x.ev.isPostponed)
      .sort((a, b) => (a.kMs || 0) - (b.kMs || 0) || a.match.id - b.match.id);

    const N = chron.length;
    if (N === 0) {
      return {
        phase: 'IDLE',
        badgeText: 'Ertelendi',
        shortBadge: 'ERT',
        progressPct: 0,
        isLive: false,
        isFinished: false,
        isStoppage: false
      };
    }

    const finCount = chron.filter((x) => x.ev.isFin).length;
    const liveItems = chron.filter((x) => x.ev.isLive);
    const firstK = chron[0].kMs;
    const lastK = chron[N - 1].kMs;

    // Tüm maçlar bittiyse VEYA haftanın son maçının üstünden 8+ saat geçtiyse kesin olarak '90 MS' (Canlı değil!)
    if (
      finCount === N ||
      (lastK > 0 && currentClockMs > lastK + 8 * 3600_000 && liveItems.length === 0)
    ) {
      return {
        phase: 'FULL_TIME',
        badgeText: "90' • Maç Sonucu",
        shortBadge: "90' MS",
        progressPct: 100,
        isLive: false,
        isFinished: true,
        isStoppage: false
      };
    }

    const anyStarted =
      finCount > 0 ||
      liveItems.length > 0 ||
      (firstK > 0 && currentClockMs >= firstK);

    if (!anyStarted) {
      return {
        phase: 'UPCOMING',
        badgeText: firstK > 0 ? formatLockClock(firstK) : 'Başlamadı',
        shortBadge: chron[0].match.time || 'Bekliyor',
        progressPct: 0,
        isLive: false,
        isFinished: false,
        isStoppage: false
      };
    }

    const isSimultaneousWave = firstK > 0 && lastK > 0 && lastK - firstK <= 45 * 60_000;
    if (isSimultaneousWave) {
      if (
        liveItems.length > 0 &&
        liveItems.every((x) => x.ev.rawStatus === 'HT') &&
        finCount === 0
      ) {
        return {
          phase: 'HT_BREAK',
          badgeText: 'DEVRE ARASI',
          shortBadge: 'DEVRE',
          progressPct: 50,
          isLive: true,
          isFinished: false,
          isStoppage: false
        };
      }

      const startedPool = chron.filter(
        (x) => x.ev.isFin || x.ev.isLive || currentClockMs >= x.kMs
      );
      const anySecondHalfReal = startedPool.some(
        (x) => x.ev.isFin || x.ev.rawStatus === '2H' || x.ev.realMinute > 46
      );

      if (!anySecondHalfReal) {
        const maxM = Math.max(
          1,
          ...startedPool.map((x) =>
            x.ev.realMinute > 0
              ? x.ev.realMinute
              : Math.max(1, Math.floor((currentClockMs - x.kMs) / 60_000))
          )
        );
        if (maxM >= 45) {
          const ext1 = Math.min(
            5,
            Math.max(1, Math.floor((currentClockMs - firstK) / 60_000) - 44)
          );
          const lbl = `45+${ext1}'`;
          return {
            phase: 'FIRST_HALF',
            badgeText: lbl,
            shortBadge: lbl,
            progressPct: 49,
            isLive: true,
            isFinished: false,
            isStoppage: true
          };
        }
        const m1 = Math.max(1, Math.min(44, maxM));
        return {
          phase: 'FIRST_HALF',
          badgeText: `${m1}'`,
          shortBadge: `${m1}'`,
          progressPct: Math.round((m1 / 90) * 100),
          isLive: true,
          isFinished: false,
          isStoppage: false
        };
      }

      const avgMin = Math.round(
        chron.reduce(
          (acc, x) => acc + (x.ev.isFin ? 90 : Math.max(46, x.ev.realMinute || 46)),
          0
        ) / N
      );
      if (avgMin >= 90) {
        const maxLiveEl = Math.max(90, ...liveItems.map((x) => x.ev.realMinute || 90));
        const ext2 = Math.min(7, Math.max(1, maxLiveEl - 89));
        const lbl = `90+${ext2}'`;
        return {
          phase: 'SECOND_HALF',
          badgeText: lbl,
          shortBadge: lbl,
          progressPct: 98,
          isLive: true,
          isFinished: false,
          isStoppage: true
        };
      }
      const m2 = Math.max(46, Math.min(90, avgMin));
      return {
        phase: 'SECOND_HALF',
        badgeText: `${m2}'`,
        shortBadge: `${m2}'`,
        progressPct: Math.round((m2 / 90) * 100),
        isLive: true,
        isFinished: false,
        isStoppage: false
      };
    }

    const firstHalfCnt = Math.ceil(N / 2);
    const secondHalfCnt = Math.max(1, N - firstHalfCnt);
    const firstSet = chron.slice(0, firstHalfCnt);
    const secondSet = chron.slice(firstHalfCnt);

    const getRatio = (item: (typeof chron)[number]) => {
      if (item.ev.isFin) return 1.0;
      const started = item.ev.isLive || (item.kMs > 0 && currentClockMs >= item.kMs);
      if (!started) return 0.0;
      const el =
        item.ev.realMinute > 0
          ? item.ev.realMinute
          : Math.max(1, Math.min(92, Math.floor((currentClockMs - item.kMs) / 60_000)));
      return Math.min(0.98, Math.max(0.02, el / 92));
    };

    const pFirst = firstSet.reduce((s, x) => s + getRatio(x), 0) / firstHalfCnt;
    const pSecond = secondSet.reduce((s, x) => s + getRatio(x), 0) / secondHalfCnt;
    const allFirstFin = firstSet.every((x) => x.ev.isFin);
    const anySecondStarted = secondSet.some(
      (x) => x.ev.isFin || x.ev.isLive || (x.kMs > 0 && currentClockMs >= x.kMs)
    );

    if (allFirstFin && !anySecondStarted) {
      return {
        phase: 'HT_BREAK',
        badgeText: 'DEVRE ARASI',
        shortBadge: 'DEVRE',
        progressPct: 50,
        isLive: true,
        isFinished: false,
        isStoppage: false
      };
    }

    if (!anySecondStarted) {
      const lastFirstItem = firstSet[firstSet.length - 1];
      const nearlyDoneFirst =
        firstSet.filter((x) => x.ev.isFin).length >= firstHalfCnt - 1 &&
        lastFirstItem &&
        !lastFirstItem.ev.isFin &&
        lastFirstItem.ev.realMinute >= 84;

      if (nearlyDoneFirst || pFirst >= 0.96) {
        const refMin = lastFirstItem?.ev.realMinute || 86;
        const ext1 = Math.min(5, Math.max(1, Math.floor((refMin - 82) / 2)));
        const lbl = `45+${ext1}'`;
        return {
          phase: 'FIRST_HALF',
          badgeText: lbl,
          shortBadge: lbl,
          progressPct: 49,
          isLive: true,
          isFinished: false,
          isStoppage: true
        };
      }

      const min1 = Math.max(1, Math.min(45, Math.round(pFirst * 45)));
      return {
        phase: 'FIRST_HALF',
        badgeText: `${min1}'`,
        shortBadge: `${min1}'`,
        progressPct: Math.round((min1 / 90) * 100),
        isLive: true,
        isFinished: false,
        isStoppage: false
      };
    }

    const pOverall = chron.reduce((s, x) => s + getRatio(x), 0) / N;
    if (!allFirstFin && pOverall < 0.5) {
      const overlapMin = Math.max(1, Math.min(45, Math.round(pOverall * 90)));
      return {
        phase: 'FIRST_HALF',
        badgeText: `${overlapMin}'`,
        shortBadge: `${overlapMin}'`,
        progressPct: Math.round((overlapMin / 90) * 100),
        isLive: true,
        isFinished: false,
        isStoppage: false
      };
    }

    const remainingItems = chron.filter((x) => !x.ev.isFin);
    const maxRemMin = Math.max(0, ...remainingItems.map((x) => x.ev.realMinute || 0));

    if (finCount >= N - 2 && remainingItems.every((x) => x.ev.realMinute >= 86)) {
      if (maxRemMin <= 87) {
        return {
          phase: 'SECOND_HALF',
          badgeText: "90'",
          shortBadge: "90'",
          progressPct: 96,
          isLive: true,
          isFinished: false,
          isStoppage: false
        };
      }
      const ext2 = Math.min(7, Math.max(1, maxRemMin - 87));
      const lbl = `90+${ext2}'`;
      return {
        phase: 'SECOND_HALF',
        badgeText: lbl,
        shortBadge: lbl,
        progressPct: 99,
        isLive: true,
        isFinished: false,
        isStoppage: true
      };
    }

    const min2 = Math.max(46, Math.min(89, 45 + Math.max(1, Math.round(pSecond * 44))));
    return {
      phase: 'SECOND_HALF',
      badgeText: `${min2}'`,
      shortBadge: `${min2}'`,
      progressPct: Math.round((min2 / 90) * 100),
      isLive: true,
      isFinished: false,
      isStoppage: false
    };
  };

  const halfClockMap = useMemo(() => {
    const res: Record<string, DuelVirtualClock> = {};
    allLoadedBulletinWeeks.forEach((wk) => {
      ([1, 2] as const).forEach((hf) => {
        const hMatches = halvesByBulletin[wk]?.[hf]?.matches || [];
        res[`${wk}-${hf}`] = computeHalfVirtualClock(hMatches, nowTs);
      });
    });
    return res;
  }, [allLoadedBulletinWeeks, halvesByBulletin, liveMap, effectiveOfficialMatchMap, nowTs]);

  useEffect(() => {
    Object.entries(halfClockMap).forEach(([key, clk]) => {
      const prevPhase = prevHalfPhaseRef.current[key];
      if (
        prevPhase &&
        ['FIRST_HALF', 'HT_BREAK', 'SECOND_HALF'].includes(prevPhase) &&
        clk.phase === 'FULL_TIME'
      ) {
        setCelebratingHalfKey(key);
      }
      prevHalfPhaseRef.current[key] = clk.phase;
    });
  }, [halfClockMap]);

  const ensureSeasonPredictionsLoaded = async (weeksToCheck: number[], forceAll = false) => {
    try {
      const cacheKey = 'etml_duel_s60_preds_v4';
      let cachedMap: Record<string, string> = {};
      let cachedWeeks: number[] = [];

      try {
        const raw = localStorage.getItem(cacheKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (
            parsed?.ts &&
            Date.now() - parsed.ts < 6 * 3600_000 &&
            parsed?.map &&
            Array.isArray(parsed?.weeks)
          ) {
            cachedMap = parsed.map;
            cachedWeeks = parsed.weeks;
          }
        }
      } catch {}

      if (Object.keys(cachedMap).length > 0) {
        setDirectPredsMap((prev) => ({ ...cachedMap, ...prev }));
      }

      const missingWeeks = weeksToCheck.filter((wk) => {
        if (wk < DUEL_START_WEEK) return false;
        if (forceAll) return true;
        if (loadedMissingWeeksRef.current.has(wk)) return false;
        if (cachedWeeks.includes(wk)) return false;
        const hasInParent = Object.keys(predictionsMap).some((k) => k.includes(`-${wk}-`));
        return !hasInParent;
      });

      if (missingWeeks.length === 0) return;
      missingWeeks.forEach((w) => loadedMissingWeeksRef.current.add(w));

      const nextFetched: Record<string, string> = {};
      let from = 0;
      const step = 1000;
      let keepFetching = true;

      while (keepFetching) {
        const { data: chunk, error } = await supabase
          .from('player_predictions')
          .select('user_id, week_num, match_index, predicted_score')
          .in('week_num', missingWeeks)
          .range(from, from + step - 1);

        if (error || !chunk || chunk.length === 0) {
          keepFetching = false;
        } else {
          chunk.forEach((r: any) => {
            const uid = String(r.user_id || '').trim();
            const sc = String(r.predicted_score || '')
              .trim()
              .replace(':', '-');
            if (uid && sc && sc !== '-') {
              nextFetched[`${uid}-${r.week_num}-${r.match_index}`] = sc;
            }
          });
          if (chunk.length < step) keepFetching = false;
          else from += step;
        }
      }

      const combinedCache = { ...cachedMap, ...nextFetched };
      setDirectPredsMap((prev) => ({ ...prev, ...combinedCache }));

      try {
        const mergedCachedWeeks = Array.from(new Set([...cachedWeeks, ...missingWeeks]));
        localStorage.setItem(
          cacheKey,
          JSON.stringify({ ts: Date.now(), weeks: mergedCachedWeeks, map: combinedCache })
        );
      } catch {}
    } catch {}
  };

  const loadDuelDb = async () => {
    try {
      let allFetchedMatches: DuelMatchRow[] | null = null;

      const withDiv = await supabase
        .from('etml_duel_matches')
        .select('id, week_num, half_num, slot_no, home_user_id, away_user_id, division')
        .gte('week_num', DUEL_START_WEEK)
        .lte('week_num', 102)
        .order('slot_no', { ascending: true });

      if (!withDiv.error && Array.isArray(withDiv.data)) {
        allFetchedMatches = withDiv.data as DuelMatchRow[];
      } else {
        const fallback = await supabase
          .from('etml_duel_matches')
          .select('id, week_num, half_num, slot_no, home_user_id, away_user_id')
          .gte('week_num', DUEL_START_WEEK)
          .lte('week_num', DUEL_SEASON_END_WEEK)
          .order('slot_no', { ascending: true });

        if (fallback.error || !Array.isArray(fallback.data)) {
          return;
        }
        allFetchedMatches = fallback.data as DuelMatchRow[];
      }

      const s1Done = allFetchedMatches.some(
        (m) => Number(m.week_num) === DUEL_SEASON_END_WEEK && Number(m.half_num) === 2
      );
      const validMatches = s1Done
        ? allFetchedMatches
        : allFetchedMatches.filter((m) => Number(m.week_num) <= DUEL_SEASON_END_WEEK);

      const duelBulWeeks = Array.from(
        new Set(validMatches.map((m) => Number(m.week_num)))
      ).filter((wk) => wk >= DUEL_START_WEEK);

      // 1) page.tsx'te olmayan geçmiş bülten maçlarını (60. Bülten vb.) çek
      const parentWeeks = new Set(bulletinMatches.map((b) => Number(b.week_num)));
      const missingBulWeeks = duelBulWeeks.filter((wk) => !parentWeeks.has(wk));

      // 2) page.tsx'in officialMatchMap paketinden düşmüş eski haftaların (60. Bülten = 1-2. Hafta vb.) resmi sonuçlarını da çek!
      const missingOffWeeks = duelBulWeeks.filter((wk) => {
        let foundInParent = 0;
        for (let idx = 1; idx <= 24; idx++) {
          const uid = String(getUniqueMatchId(wk, idx));
          if (officialMatchMap[uid] || seasonOfficialMap[uid]) {
            foundInParent += 1;
          }
        }
        return foundInParent < 18;
      });

      const [extraBulRes, extraOffRes] = await Promise.all([
        missingBulWeeks.length > 0
          ? supabase
              .from('matches_bulletin')
              .select(
                'week_num, match_index, category, match_date, match_time, home_team, away_team'
              )
              .in('week_num', missingBulWeeks)
              .order('week_num', { ascending: true })
              .order('match_index', { ascending: true })
          : Promise.resolve({ data: null }),
        missingOffWeeks.length > 0
          ? supabase
              .from('etml_official_matches')
              .select('id, week_num, match_index, status, home_score, away_score')
              .in('week_num', missingOffWeeks)
          : Promise.resolve({ data: null })
      ]);

      if (extraBulRes.data && extraBulRes.data.length > 0) {
        setSeasonBulletinMatches(
          extraBulRes.data.map((b: any) => ({
            id: Number(b.match_index),
            week_num: Number(b.week_num),
            category: String(b.category || ''),
            date: String(b.match_date || '').trim(),
            time: String(b.match_time || '').trim(),
            homeTeam: String(b.home_team || ''),
            awayTeam: String(b.away_team || '')
          }))
        );
      }

      if (extraOffRes.data && extraOffRes.data.length > 0) {
        const nextOff: Record<string, any> = {};
        extraOffRes.data.forEach((row: any) => {
          const k1 = String(row.id);
          const k2 = String(getUniqueMatchId(Number(row.week_num), Number(row.match_index)));
          nextOff[k1] = row;
          nextOff[k2] = row;
        });
        setSeasonOfficialMap((prev) => ({ ...prev, ...nextOff }));
      }

      if (s1Done) {
        try {
          const { data: rData, error: rErr } = await supabase
            .from('etml_duel_season_rosters')
            .select('season_no, user_id, division, seed_rank')
            .order('seed_rank', { ascending: true });

          if (!rErr && Array.isArray(rData)) {
            setSeasonRosters(rData as DuelRosterRow[]);
          }
        } catch {}
      }

      setDuelMatches(validMatches);
      setDbReady(true);
    } catch {}
  };

  const handleAdminSwapPlayer = async (
    matchId: number,
    side: 'home' | 'away',
    newUserId: string
  ) => {
    if (!isAdminUser || !newUserId) return;
    setSwappingDuelId(matchId);
    try {
      const { error: rpcErr } = await supabase.rpc('admin_swap_duel_player', {
        p_match_id: matchId,
        p_side: side,
        p_new_user_id: newUserId
      });

      if (rpcErr) {
        alert('⚠️ Eşleşme güncellenemedi: ' + rpcErr.message);
      } else {
        await loadDuelDb();
      }
    } finally {
      setSwappingDuelId(null);
    }
  };

  const handleAdminDeleteDuelSlot = async (matchId: number, labelTxt: string) => {
    if (!isAdminUser) return;
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`"${labelTxt}" eşleşme satırını bu haftadan silmek istiyor musunuz?`)
    ) {
      return;
    }
    setSwappingDuelId(matchId);
    try {
      const { error: rpcErr } = await supabase.rpc('admin_delete_duel_slot', {
        p_match_id: matchId
      });
      if (rpcErr) {
        alert('⚠️ Silinemedi: ' + rpcErr.message);
      } else {
        await loadDuelDb();
      }
    } finally {
      setSwappingDuelId(null);
    }
  };

  useEffect(() => {
    loadDuelDb();

    const openHandler = () => {
      setIsArenaOpen(true);
      loadDuelDb();
    };
    window.addEventListener('etml-open-duel-arena', openHandler);

    const ch = supabase
      .channel('etml-duel-arena-sync-v13')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'etml_duel_matches' }, () => {
        loadDuelDb();
      })
      .subscribe();

    return () => {
      window.removeEventListener('etml-open-duel-arena', openHandler);
      supabase.removeChannel(ch);
    };
  }, []);

  useEffect(() => {
    if (allLoadedBulletinWeeks.length === 0) return;
    ensureSeasonPredictionsLoaded(allLoadedBulletinWeeks, standalone);
  }, [allLoadedBulletinWeeks.join(','), standalone]);

  const serverTimeOffsetRef = useRef<number>(0);

  useEffect(() => {
    let cancelled = false;
    fetch(`/manifest.webmanifest?ts=${Date.now()}`, {
      method: 'HEAD',
      cache: 'no-store'
    })
      .then((res) => {
        const srvDate = res.headers.get('date');
        const srvMs = srvDate ? Date.parse(srvDate) : 0;
        if (!cancelled && srvMs > 0) {
          serverTimeOffsetRef.current = srvMs - Date.now();
          setNowTs(Date.now() + serverTimeOffsetRef.current);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const ms = standalone || isArenaOpen ? 1_000 : 30_000;
    const tick = setInterval(
      () => setNowTs(Date.now() + serverTimeOffsetRef.current),
      ms
    );
    return () => clearInterval(tick);
  }, [standalone, isArenaOpen]);

  useEffect(() => {
    if (!dbReady || allLoadedBulletinWeeks.length === 0) return;

    allLoadedBulletinWeeks.forEach((wk) => {
      if (!hasSeason1ReachedWeek48 && wk > DUEL_SEASON_END_WEEK) return;

      ([1, 2] as const).forEach((hf) => {
        const hObj = halvesByBulletin[wk]?.[hf];
        if (!hObj || hObj.matches.length < 2 || hObj.lockMs <= 0) return;

        const alreadyDrawn = duelMatches.some(
          (dm) => dm.week_num === wk && dm.half_num === hf
        );
        if (alreadyDrawn) return;

        const lockKey = `${wk}-${hf}`;
        if (nowTs >= hObj.lockMs) {
          if (drawInFlightRef.current.has(lockKey)) return;
          drawInFlightRef.current.add(lockKey);

          (async () => {
            try {
              // Sunucu saati kontrolü: Cihaz saati ileri olanların kurayı erken çekmesini engeller
              try {
                const headRes = await fetch(`/manifest.webmanifest?ts=${Date.now()}`, {
                  method: 'HEAD',
                  cache: 'no-store'
                });
                const srvDateStr = headRes.headers.get('date');
                const srvMs = srvDateStr ? Date.parse(srvDateStr) : 0;
                if (srvMs > 0) {
                  serverTimeOffsetRef.current = srvMs - Date.now();
                  if (srvMs < hObj.lockMs) {
                    setNowTs(srvMs);
                    return;
                  }
                }
              } catch {}

              const { count, error: cntErr } = await supabase
                .from('etml_duel_matches')
                .select('id', { count: 'exact', head: true })
                .eq('week_num', wk)
                .eq('half_num', hf);

              if (!cntErr && (count ?? 0) === 0) {
                await supabase.rpc('ensure_etml_duel_draw', {
                  p_week_num: wk,
                  p_half_num: hf,
                  p_ai_user_id: ETML_JOKER_ID
                });
              }
              await loadDuelDb();
            } catch {
            } finally {
              setTimeout(() => {
                drawInFlightRef.current.delete(lockKey);
              }, 15_000);
            }
          })();
        }
      });
    });
  }, [
    dbReady,
    nowTs,
    allLoadedBulletinWeeks,
    halvesByBulletin,
    duelMatches,
    hasSeason1ReachedWeek48
  ]);

  useEffect(() => {
    if (!activeSeasonMeta.isTiered || !activePlayerId || userManualDivisionPickRef.current) {
      return;
    }
    const myRoster = seasonRosters.find(
      (r) => r.season_no === activeSeasonMeta.seasonNo && r.user_id === activePlayerId
    );
    if (myRoster?.division === 'CHAMP' || myRoster?.division === 'SUPER') {
      setActiveTierDivision(myRoster.division);
    }
  }, [activeSeasonMeta, activePlayerId, seasonRosters]);

  // İLK AKTİF HAFTA (Örn: 13. Hafta): Tamamlanmış eski haftalar (1..12) canlılardan ve maç şeridinden tamamen çıkarılır!
  const firstActiveDuelWeek = useMemo((): number => {
    for (const dWk of availableDuelWeeks) {
      const { wk, hf } = fromSeasonDuelWeekNo(dWk, activeSeasonMeta);
      const clk = halfClockMap[`${wk}-${hf}`];
      if (clk && (clk.isLive || !clk.isFinished)) {
        return dWk;
      }
    }
    return availableDuelWeeks[availableDuelWeeks.length - 1] || 1;
  }, [availableDuelWeeks, activeSeasonMeta, halfClockMap]);

  // O an canlı oynanan veya sıradaki aktif hafta (13. Hafta ve ilerisi)
  const activeDuelWeekTarget = useMemo((): number => {
    for (const dWk of availableDuelWeeks) {
      if (dWk < firstActiveDuelWeek) continue;
      const { wk, hf } = fromSeasonDuelWeekNo(dWk, activeSeasonMeta);
      if (halfClockMap[`${wk}-${hf}`]?.isLive) return dWk;
    }
    for (const dWk of availableDuelWeeks) {
      if (dWk < firstActiveDuelWeek) continue;
      const { wk, hf } = fromSeasonDuelWeekNo(dWk, activeSeasonMeta);
      const clk = halfClockMap[`${wk}-${hf}`];
      if (clk && !clk.isFinished && clk.phase !== 'IDLE') return dWk;
    }
    return firstActiveDuelWeek;
  }, [availableDuelWeeks, firstActiveDuelWeek, activeSeasonMeta, halfClockMap]);

  // Haftalık Maçlar barında 1. Haftadan itibaren tüm haftalar görünür (Geçmişler MS, aktif hafta Canlı)
  const visibleDuelWeeks = useMemo((): number[] => {
    return availableDuelWeeks;
  }, [availableDuelWeeks]);

  useEffect(() => {
    if (!isArenaOpen && !standalone) {
      userManualWeekPickRef.current = false;
      return;
    }
    if (userManualWeekPickRef.current) return;
    setSelectedDuelWeek(activeDuelWeekTarget);
  }, [activeDuelWeekTarget, isArenaOpen, standalone]);

  // Haftalık Maçlar açıldığında üst şeridi otomatik olarak aktif haftaya (13. Hafta) ortala
  useEffect(() => {
    if (!isArenaOpen && !standalone) return;
    if (arenaTab !== 'MATCHES') return;
    const timer = setTimeout(() => {
      const el = document.getElementById(`dwk-pill-${selectedDuelWeek}`);
      el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }, 60);
    return () => clearTimeout(timer);
  }, [arenaTab, selectedDuelWeek, isArenaOpen, standalone]);

  const initialTabSetRef = useRef<boolean>(false);
  useEffect(() => {
    if (!dbReady || initialTabSetRef.current) return;
    initialTabSetRef.current = true;
    setArenaTab(duelMatches.length > 0 ? 'MATCHES' : 'STANDINGS');
  }, [dbReady, duelMatches.length]);

  const computedDuels = useMemo(() => {
    return duelMatches
      .filter(
        (dm) =>
          dm.week_num >= activeSeasonMeta.startBulletin &&
          dm.week_num <= activeSeasonMeta.endBulletin
      )
      .map((dm) => {
        const hf = dm.half_num as 1 | 2;
        const divCode = normalizeMatchDivision(dm);
        const hObj = halvesByBulletin[dm.week_num]?.[hf];
        const hMatches = hObj?.matches || [];
        const firstKickMs = hObj?.firstKickoffMs || 0;
        const halfKickoffReached = firstKickMs > 0 && nowTs >= firstKickMs;
        const clock = halfClockMap[`${dm.week_num}-${hf}`];
        const duelWeekNo = toSeasonDuelWeekNo(dm.week_num, hf, activeSeasonMeta);

        let homeGoals = 0;
        let awayGoals = 0;
        let finCount = 0;
        let liveCount = 0;
        let validTotal = 0;

        const homeIsJoker = isEtmlJoker(dm.home_user_id);
        const awayIsJoker = isEtmlJoker(dm.away_user_id);

        const breakdown = hMatches.map((m) => {
          const res = evalMatchResult(m, nowTs);
          if (!res.isPostponed) validTotal += 1;
          if (res.isFin) finCount += 1;
          else if (res.isLive) liveCount += 1;

          const targetScore = `${res.hScore}-${res.aScore}`;
          const consensus = consensusScoreByMatchKey[`${m.week_num}-${m.id}`];

          const hPred = homeIsJoker
            ? consensus?.score || '1-1'
            : mergedPredsMap[`${dm.home_user_id}-${m.week_num}-${m.id}`] || '';
          const aPred = awayIsJoker
            ? consensus?.score || '1-1'
            : mergedPredsMap[`${dm.away_user_id}-${m.week_num}-${m.id}`] || '';

          const hHit = halfKickoffReached && res.hasScore && hPred === targetScore;
          const aHit = halfKickoffReached && res.hasScore && aPred === targetScore;

          if (hHit) homeGoals += 1;
          if (aHit) awayGoals += 1;

          return {
            match: m,
            ...res,
            homePred: halfKickoffReached && res.hasScore ? hPred || '-' : '🔒',
            awayPred: halfKickoffReached && res.hasScore ? aPred || '-' : '🔒',
            consensusVotes: consensus?.votes || 0,
            hHit,
            aHit
          };
        });

        const isPastArchivedWeek = duelWeekNo < firstActiveDuelWeek;
        const isDuelFinished =
          isPastArchivedWeek ||
          Boolean(clock?.isFinished) ||
          (halfKickoffReached && validTotal > 0 && finCount === validTotal);
        const isDuelLive =
          !isPastArchivedWeek &&
          !isDuelFinished &&
          (Boolean(clock?.isLive) || (halfKickoffReached && (liveCount > 0 || finCount > 0)));

        return {
          ...dm,
          divCode,
          duelWeekNo,
          clock,
          homeGoals,
          awayGoals,
          finCount,
          validTotal,
          isDuelFinished,
          isDuelLive,
          breakdown
        };
      });
  }, [
    duelMatches,
    activeSeasonMeta,
    firstActiveDuelWeek,
    halvesByBulletin,
    halfClockMap,
    mergedPredsMap,
    consensusScoreByMatchKey,
    liveMap,
    effectiveOfficialMatchMap,
    nowTs
  ]);

  const seasonProgress = useMemo(() => {
    const finishedWeeksSet = new Set<number>();
    let primaryLive: { duelWeekNo: number; clock: DuelVirtualClock } | null = null;

    for (const d of computedDuels) {
      if (d.isDuelFinished) {
        finishedWeeksSet.add(d.duelWeekNo);
      } else if (
        d.isDuelLive &&
        d.duelWeekNo >= firstActiveDuelWeek &&
        primaryLive === null &&
        d.clock
      ) {
        primaryLive = { duelWeekNo: d.duelWeekNo, clock: d.clock };
      }
    }

    if (primaryLive === null) {
      for (const dWk of visibleDuelWeeks) {
        const { wk, hf } = fromSeasonDuelWeekNo(dWk, activeSeasonMeta);
        const clk = halfClockMap[`${wk}-${hf}`];
        if (clk?.isLive) {
          primaryLive = { duelWeekNo: dWk, clock: clk };
          break;
        }
      }
    }

    const finishedCount = finishedWeeksSet.size;
    const maxWeekSeen = Math.max(
      finishedCount,
      primaryLive ? primaryLive.duelWeekNo : 0,
      ...computedDuels.map((d) => d.duelWeekNo),
      0
    );

    const totalW = activeSeasonMeta.totalWeeks;
    const isFinalBulletin = maxWeekSeen >= totalW - 1;
    const isPenultimateBulletin = !isFinalBulletin && maxWeekSeen >= totalW - 3;
    const isSeasonCompleted = finishedCount >= totalW;

    return {
      finishedCount,
      totalWeeks: totalW,
      primaryLive,
      isFinalBulletin,
      isPenultimateBulletin,
      isSeasonCompleted
    };
  }, [computedDuels, firstActiveDuelWeek, visibleDuelWeeks, activeSeasonMeta, halfClockMap]);

  const standingsByView = useMemo(() => {
    const buildTable = (targetDiv: DuelDivisionCode, seedPlayerIds: string[]): DuelStandingRow[] => {
      const table: Record<string, DuelStandingRow> = {};

      const ensureRow = (uid: string) => {
        if (!uid || uid.toLowerCase() === 'mankoman' || isEtmlJoker(uid)) return null;
        if (!table[uid]) {
          table[uid] = {
            userId: uid,
            rawName: accountsMap[uid]?.name || uid,
            favTeam: accountsMap[uid]?.favTeam || '',
            played: 0,
            hasLiveNow: false,
            liveScoreLabel: '',
            win: 0,
            draw: 0,
            lose: 0,
            gf: 0,
            ga: 0,
            pts: 0,
            livePtsDelta: 0
          };
        }
        return table[uid];
      };

      seedPlayerIds.forEach((uid) => ensureRow(uid));

      const divDuels = computedDuels.filter((d) => d.divCode === targetDiv);
      divDuels.forEach((d) => {
        ensureRow(d.home_user_id);
        ensureRow(d.away_user_id);
      });

      divDuels.forEach((d) => {
        if (!d.isDuelFinished && !d.isDuelLive) return;
        // Resmi sonuçları henüz yüklenmemiş geçmiş hafta varsa 0-0 sahte beraberlik yazmasını engelle
        if (
          d.duelWeekNo < firstActiveDuelWeek &&
          d.finCount === 0 &&
          d.homeGoals === 0 &&
          d.awayGoals === 0
        ) {
          return;
        }

        const h = ensureRow(d.home_user_id);
        const a = ensureRow(d.away_user_id);

        let hPts = 0;
        let aPts = 0;
        if (d.homeGoals > d.awayGoals) {
          hPts = 3;
          aPts = 0;
        } else if (d.homeGoals < d.awayGoals) {
          hPts = 0;
          aPts = 3;
        } else {
          hPts = 1;
          aPts = 1;
        }

        if (h) {
          h.played += 1;
          h.gf += d.homeGoals;
          h.ga += d.awayGoals;
          if (hPts === 3) h.win += 1;
          else if (hPts === 1) h.draw += 1;
          else h.lose += 1;
          h.pts += hPts;
          if (d.isDuelLive) {
            h.hasLiveNow = true;
            h.livePtsDelta += hPts;
            h.liveScoreLabel = `${d.homeGoals}-${d.awayGoals}`;
          }
        }

        if (a) {
          a.played += 1;
          a.gf += d.awayGoals;
          a.ga += d.homeGoals;
          if (aPts === 3) a.win += 1;
          else if (aPts === 1) a.draw += 1;
          else a.lose += 1;
          a.pts += aPts;
          if (d.isDuelLive) {
            a.hasLiveNow = true;
            a.livePtsDelta += aPts;
            a.liveScoreLabel = `${d.awayGoals}-${d.homeGoals}`;
          }
        }
      });

      return Object.values(table).sort((x, y) => {
        if (y.pts !== x.pts) return y.pts - x.pts;
        const gdX = x.gf - x.ga;
        const gdY = y.gf - y.ga;
        if (gdY !== gdX) return gdY - gdX;
        if (y.gf !== x.gf) return y.gf - x.gf;
        if (y.win !== x.win) return y.win - x.win;
        if (y.played !== x.played) return y.played - x.played;
        return x.rawName.localeCompare(y.rawName, 'tr');
      });
    };

    if (!activeSeasonMeta.isTiered) {
      const s1Seeds: string[] = [];
      Object.keys(accountsMap).forEach((uid) => {
        if (!uid || uid.toLowerCase() === 'mankoman' || isEtmlJoker(uid)) return;
        const hasPredictedFrom60 = effectiveBulletinMatches.some((m) => {
          if (m.week_num < DUEL_START_WEEK || m.week_num > DUEL_SEASON_END_WEEK) return false;
          if (isExcludedDuelMatch(m.week_num, m.id)) return false;
          const pr = String(mergedPredsMap[`${uid}-${m.week_num}-${m.id}`] || '').trim();
          return pr !== '' && pr !== '-' && pr !== 'PAS' && pr !== '---';
        });
        if (hasPredictedFrom60) s1Seeds.push(uid);
      });

      return { S1: buildTable('S1', s1Seeds), SUPER: [], CHAMP: [] };
    }

    const superSeeds = seasonRosters
      .filter((r) => r.season_no === activeSeasonMeta.seasonNo && r.division === 'SUPER')
      .map((r) => r.user_id);
    const champSeeds = seasonRosters
      .filter((r) => r.season_no === activeSeasonMeta.seasonNo && r.division === 'CHAMP')
      .map((r) => r.user_id);

    return {
      S1: [],
      SUPER: buildTable('SUPER', superSeeds),
      CHAMP: buildTable('CHAMP', champSeeds)
    };
  }, [
    activeSeasonMeta,
    firstActiveDuelWeek,
    computedDuels,
    seasonRosters,
    accountsMap,
    effectiveBulletinMatches,
    mergedPredsMap
  ]);

  // KİŞİSEL MAÇ KARTI: Yalnızca aktif haftayı (13. Hafta • Salih Karacaoğlu) ve ilerisini baz alır
  const myFeaturedDuel = useMemo(() => {
    if (!activePlayerId) return null;
    const mineForward = computedDuels
      .filter(
        (d) =>
          d.duelWeekNo >= firstActiveDuelWeek &&
          (d.home_user_id === activePlayerId || d.away_user_id === activePlayerId)
      )
      .sort((a, b) => a.duelWeekNo - b.duelWeekNo);

    if (mineForward.length > 0) {
      return (
        mineForward.find((d) => d.isDuelLive) ||
        mineForward.find((d) => d.duelWeekNo === activeDuelWeekTarget) ||
        mineForward.find((d) => !d.isDuelFinished) ||
        mineForward[0]
      );
    }

    const allMine = computedDuels
      .filter((d) => d.home_user_id === activePlayerId || d.away_user_id === activePlayerId)
      .sort((a, b) => a.duelWeekNo - b.duelWeekNo);
    return allMine[allMine.length - 1] || null;
  }, [computedDuels, activePlayerId, firstActiveDuelWeek, activeDuelWeekTarget]);

  const effectiveSelectedDuelWeek = selectedDuelWeek;
  const { wk: selBulWk, hf: selBulHf } = fromSeasonDuelWeekNo(
    effectiveSelectedDuelWeek,
    activeSeasonMeta
  );
  const selHalfKey = `${selBulWk}-${selBulHf}`;
  const selHalfObj = halvesByBulletin[selBulWk]?.[selBulHf];
  const selHalfClock = halfClockMap[selHalfKey];

  const curDuels = useMemo(() => {
    return computedDuels
      .filter((d) => {
        if (d.duelWeekNo !== effectiveSelectedDuelWeek) return false;
        if (activeSeasonMeta.isTiered) return d.divCode === activeTierDivision;
        return true;
      })
      .sort((a, b) => {
        const aMine =
          a.home_user_id === activePlayerId || a.away_user_id === activePlayerId ? 0 : 1;
        const bMine =
          b.home_user_id === activePlayerId || b.away_user_id === activePlayerId ? 0 : 1;
        if (aMine !== bMine) return aMine - bMine;
        return a.slot_no - b.slot_no;
      });
  }, [
    computedDuels,
    effectiveSelectedDuelWeek,
    activeSeasonMeta.isTiered,
    activeTierDivision,
    activePlayerId
  ]);

  const mySelectedWeekDuel = useMemo(() => {
    if (!activePlayerId) return null;
    return (
      curDuels.find(
        (d) => d.home_user_id === activePlayerId || d.away_user_id === activePlayerId
      ) || null
    );
  }, [curDuels, activePlayerId]);

  const editablePlayerOptions = useMemo(() => {
    const ids = new Set<string>();
    Object.keys(accountsMap).forEach((uid) => {
      if (uid && uid.toLowerCase() !== 'mankoman' && !isEtmlJoker(uid)) {
        ids.add(uid);
      }
    });
    curDuels.forEach((d) => {
      if (d.home_user_id && !isEtmlJoker(d.home_user_id)) ids.add(d.home_user_id);
      if (d.away_user_id && !isEtmlJoker(d.away_user_id)) ids.add(d.away_user_id);
    });
    const list = Array.from(ids)
      .map((uid) => ({
        uid,
        label: cleanPlayerName(accountsMap[uid]?.name || uid, nameCaseMode, uid)
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'tr'));

    const jokerId =
      activeSeasonMeta.isTiered && activeTierDivision === 'CHAMP'
        ? ETML_CHAMP_JOKER_ID
        : ETML_JOKER_ID;
    list.push({ uid: jokerId, label: 'ETML (Ortak Akıl)' });
    return list;
  }, [accountsMap, curDuels, nameCaseMode, activeSeasonMeta.isTiered, activeTierDivision]);

  const [isPersonalDuelOpen, setIsPersonalDuelOpen] = useState<boolean>(true);

  const renderParticipantCrest = (uid: string, sizeCls = 'w-5 h-5') => {
    if (isEtmlJoker(uid)) {
      return <EtmlLeagueCrest sizeClass={sizeCls} />;
    }
    const fav = accountsMap[uid]?.favTeam || '';
    const logo = fav ? getClubLogoUrl(fav) : '';
    if (!logo) return null;
    return <img src={logo} alt="" className={`${sizeCls} object-contain shrink-0`} />;
  };

  const renderClockPill = (clk?: DuelVirtualClock, compact = false) => {
    if (!clk) return null;
    if (clk.isFinished) {
      return (
        <span
          className={`inline-flex items-center gap-1 ${
            compact ? 'px-1.5 py-0.5 text-[9.5px]' : 'px-2.5 py-1 text-[11px]'
          } rounded-full bg-amber-500/20 border border-amber-400/60 text-amber-400 font-black tabular-nums`}
        >
          <span>🏁</span>
          <span>90&apos; MS</span>
        </span>
      );
    }
    if (clk.phase === 'HT_BREAK') {
      return (
        <span
          className={`inline-flex items-center gap-1 ${
            compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[11px]'
          } rounded-full bg-amber-500 text-slate-950 font-black tracking-tight shadow-sm`}
        >
          <span>⏸</span>
          <span>{compact ? 'DEVRE' : 'DEVRE ARASI'}</span>
        </span>
      );
    }
    if (clk.isLive) {
      return (
        <span
          className={`inline-flex items-center gap-1 ${
            compact ? 'px-1.5 py-0.5 text-[9.5px]' : 'px-2.5 py-1 text-[11.5px]'
          } rounded-full ${
            clk.isStoppage
              ? 'bg-rose-600 text-white ring-2 ring-rose-400/50'
              : 'bg-[#00985f] text-white'
          } font-black tabular-nums shadow-sm`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping shrink-0" />
          <span>{clk.badgeText}</span>
        </span>
      );
    }
    return null;
  };

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @keyframes etmlDuelFtSweep {
              0% { background-position: 0% 50%; transform: scale(0.996); }
              50% { background-position: 100% 50%; transform: scale(1.004); }
              100% { background-position: 0% 50%; transform: scale(0.996); }
            }
            .etml-duel-ft-banner {
              background-size: 220% 220%;
              animation: etmlDuelFtSweep 3.2s ease-in-out infinite;
            }
          `
        }}
      />

      {/* 1) CANLI MAÇLAR İLE HAFTALIK PUAN ARASINDA AÇILIR-KAPANIR KİŞİSEL MAÇ KARTI */}
      {!standalone &&
        activePlayerId &&
        myFeaturedDuel &&
        (() => {
          const hAcc = accountsMap[myFeaturedDuel.home_user_id];
          const aAcc = accountsMap[myFeaturedDuel.away_user_id];
          const homeName = cleanPlayerName(
            hAcc?.name || myFeaturedDuel.home_user_id,
            nameCaseMode,
            myFeaturedDuel.home_user_id
          );
          const awayName = cleanPlayerName(
            aAcc?.name || myFeaturedDuel.away_user_id,
            nameCaseMode,
            myFeaturedDuel.away_user_id
          );
          const clk = myFeaturedDuel.clock;
          const isHomeMe = myFeaturedDuel.home_user_id === activePlayerId;
          const isAwayMe = myFeaturedDuel.away_user_id === activePlayerId;

          const openMainDuelPage = () => {
            userManualWeekPickRef.current = true;
            setSelectedDuelWeek(myFeaturedDuel.duelWeekNo);
            setArenaTab('MATCHES');
            setExpandedDuelId(null);
            setIsArenaOpen(true);
          };

          return (
            <div className="flex flex-col gap-[3px]">
              <button
                type="button"
                onClick={() => setIsPersonalDuelOpen((prev) => !prev)}
                className={`relative w-full h-[27px] sm:h-[29px] px-7 rounded-lg border ${
                  myFeaturedDuel.isDuelLive
                    ? 'border-[#00985f]/65 bg-[#00985f]/15'
                    : `${ui.cardBg} ${ui.subBg}`
                } flex items-center justify-center text-center cursor-pointer select-none transition-colors`}
              >
                <div className="inline-flex items-center justify-center gap-1.5">
                  {myFeaturedDuel.isDuelLive && (
                    <span className="w-2 h-2 rounded-full bg-[#26d07c] animate-pulse shrink-0" />
                  )}
                  <span className="text-[13px] leading-none">⚔️</span>
                </div>
                <span
                  className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold leading-none ${ui.muted}`}
                >
                  {isPersonalDuelOpen ? '▲' : '▼'}
                </span>
              </button>

              {isPersonalDuelOpen && (
                <div
                  onClick={openMainDuelPage}
                  className={`rounded-xl border ${
                    myFeaturedDuel.isDuelLive
                      ? 'border-[#00985f]/70 ring-1 ring-[#00985f]/25'
                      : ui.divider
                  } ${ui.cardBg} overflow-hidden transition-colors`}
                >
                  <div
                    className={`px-2 sm:px-3 py-2 grid grid-cols-[54px_minmax(0,1fr)_44px_minmax(0,1fr)_54px] sm:grid-cols-[76px_minmax(0,1fr)_56px_minmax(0,1fr)_76px] items-center gap-1 cursor-pointer transition-colors ${ui.rowHover}`}
                  >
                    <div className="flex items-center justify-start tabular-nums">
                      {myFeaturedDuel.isDuelLive && clk ? (
                        clk.phase === 'HT_BREAK' ? (
                          <span className="min-w-[24px] h-[23px] px-1.5 rounded-full bg-amber-500 text-slate-950 text-[9.5px] sm:text-[10px] font-black inline-flex items-center justify-center leading-none whitespace-nowrap shadow-sm">
                            İY
                          </span>
                        ) : (
                          <span
                            className={`min-w-[24px] h-[23px] px-1.5 rounded-full ${
                              clk.isStoppage
                                ? 'bg-rose-600 text-white animate-pulse'
                                : 'bg-[#00985f] text-white'
                            } text-[9.5px] sm:text-[10px] font-black inline-flex items-center justify-center leading-none whitespace-nowrap shadow-sm`}
                          >
                            {clk.shortBadge}
                          </span>
                        )
                      ) : myFeaturedDuel.isDuelFinished ? (
                        <span
                          className={`px-1.5 h-[21px] rounded-md border ${ui.divider} ${ui.subBg} ${ui.muted} text-[9.5px] font-extrabold inline-flex items-center justify-center leading-none`}
                        >
                          MS
                        </span>
                      ) : (
                        <span className={`text-[10.5px] font-bold leading-none ${ui.muted}`}>
                          {clk?.shortBadge && clk.shortBadge !== '-' ? clk.shortBadge : ''}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-1.5 sm:gap-2 min-w-0 overflow-hidden">
                      <span
                        className={`text-[11.5px] sm:text-[13.5px] ${
                          isHomeMe ? 'font-extrabold' : 'font-semibold'
                        } text-right leading-[1.15] line-clamp-2 min-w-0`}
                      >
                        {homeName}
                      </span>
                      {renderParticipantCrest(
                        myFeaturedDuel.home_user_id,
                        'w-[24px] h-[24px] sm:w-[27px] sm:h-[27px]'
                      )}
                    </div>

                    <div className="flex items-center justify-center text-center tabular-nums">
                      <span className="text-[13.5px] sm:text-[15px] font-extrabold tracking-tight leading-none">
                        {myFeaturedDuel.homeGoals} - {myFeaturedDuel.awayGoals}
                      </span>
                    </div>

                    <div className="flex items-center justify-start gap-1.5 sm:gap-2 min-w-0 overflow-hidden">
                      {renderParticipantCrest(
                        myFeaturedDuel.away_user_id,
                        'w-[24px] h-[24px] sm:w-[27px] sm:h-[27px]'
                      )}
                      <span
                        className={`text-[11.5px] sm:text-[13.5px] ${
                          isAwayMe ? 'font-extrabold' : 'font-semibold'
                        } text-left leading-[1.15] line-clamp-2 min-w-0`}
                      >
                        {awayName}
                      </span>
                    </div>

                    <div className="flex items-center justify-end">
                      <span
                        className={`px-1.5 h-[21px] rounded-md border ${ui.divider} ${ui.subBg} text-[11px] inline-flex items-center justify-center leading-none`}
                      >
                        ⚔️
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

      {/* 2) TAM EKRAN DÜELLO LİGİ MERKEZİ */}
      {(standalone || isArenaOpen) && (
        <div className={`fixed inset-0 z-[235] ${ui.appBg} flex flex-col overflow-hidden`}>
          <div className="w-full max-w-[780px] mx-auto flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* ÜST BAŞLIK */}
            <div
              className={`shrink-0 px-3.5 py-2.5 border-b ${ui.headerBg} flex items-center justify-between gap-2`}
            >
              <button
                type="button"
                onClick={() => {
                  if (standalone && onStandaloneBack) onStandaloneBack();
                  else setIsArenaOpen(false);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold cursor-pointer"
              >
                <span className="text-base leading-none">←</span>
                <span>{standalone ? 'Klasik Ekran' : 'Geri'}</span>
              </button>
              <div className="flex items-center gap-1.5">
                <EtmlLeagueCrest sizeClass="w-5 h-5" />
                <span className="text-sm font-black tracking-tight">ETML Düello Ligi</span>
                {seasonProgress.primaryLive &&
                  renderClockPill(seasonProgress.primaryLive.clock, true)}
              </div>
              <div className="flex items-center gap-1.5">
                {headerRightExtra}
                <button
                  type="button"
                  onClick={() => {
                    if (standalone && onStandaloneBack) onStandaloneBack();
                    else setIsArenaOpen(false);
                  }}
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold cursor-pointer ${ui.subBg}`}
                >
                  ✕
                </button>
              </div>
            </div>

            {/* SADECE 3 TEMİZ SEKME */}
            <div
              className={`shrink-0 px-2.5 sm:px-3.5 py-2 border-b ${ui.divider} ${ui.headerBg} flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
            >
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'STANDINGS', label: 'Düello Puan Durumu' },
                    { id: 'MATCHES', label: 'Haftalık Maçlar' },
                    { id: 'RULES', label: 'Kurallar' }
                  ] as const
                ).map((tb) => (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => setArenaTab(tb.id)}
                    className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer ${
                      arenaTab === tb.id ? ui.pillActive : ui.pillIdle
                    }`}
                  >
                    {tb.label}
                  </button>
                ))}
              </div>

              {availableSeasons.length > 1 && (
                <div className="flex items-center gap-1 shrink-0">
                  {availableSeasons.map((sNo) => (
                    <button
                      key={`s-btn-${sNo}`}
                      type="button"
                      onClick={() => {
                        userManualSeasonPickRef.current = true;
                        userManualWeekPickRef.current = false;
                        setSelectedSeasonNo(sNo);
                        setExpandedDuelId(null);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer ${
                        activeSeasonMeta.seasonNo === sNo
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : ui.pillIdle
                      }`}
                    >
                      {sNo}. Sezon
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* YALNIZCA 48 HAFTA BİTTİKTEN SONRA (2. SEZONDA) GÖRÜNEN 20+20 SEÇİCİ */}
            {activeSeasonMeta.isTiered && arenaTab !== 'RULES' && (
              <div
                className={`shrink-0 px-2.5 sm:px-4 py-2 border-b ${ui.divider} ${ui.cardBg} grid grid-cols-2 gap-1.5`}
              >
                <button
                  type="button"
                  onClick={() => {
                    userManualDivisionPickRef.current = true;
                    setActiveTierDivision('SUPER');
                    setExpandedDuelId(null);
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    activeTierDivision === 'SUPER'
                      ? 'bg-[#00985f] text-white border-[#00985f] shadow-sm'
                      : ui.pillIdle
                  }`}
                >
                  <span>🏆</span>
                  <span>ETML Süper Lig ({standingsByView.SUPER.length || 20})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    userManualDivisionPickRef.current = true;
                    setActiveTierDivision('CHAMP');
                    setExpandedDuelId(null);
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    activeTierDivision === 'CHAMP'
                      ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm'
                      : ui.pillIdle
                  }`}
                >
                  <span>⚔️</span>
                  <span>ETML Championship ({standingsByView.CHAMP.length})</span>
                </button>
              </div>
            )}

            {/* KAYDIRILABİLİR ANA GÖVDE */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-1.5 sm:px-4 py-2.5 sm:py-4 pb-20 space-y-2.5 text-xs">
              {(seasonProgress.isFinalBulletin || seasonProgress.isPenultimateBulletin) &&
                !seasonProgress.isSeasonCompleted && (
                  <div className="rounded-2xl border border-amber-400/75 bg-amber-500/15 px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-base">
                        {seasonProgress.isFinalBulletin ? '🏁' : '⚠️'}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-black text-amber-500">
                          {seasonProgress.isFinalBulletin
                            ? `SON BÜLTEN (FİNAL HAFTALARI: ${seasonProgress.totalWeeks - 1}–${seasonProgress.totalWeeks}. HAFTA)`
                            : 'FİNAL VİRAJI: SEZON BİTİMİNE SON 2 BÜLTEN KALDI'}
                        </div>
                        <div className={`text-[10.5px] font-bold ${ui.muted}`}>
                          {seasonProgress.totalWeeks}. Hafta tamamlandığında Düello Ligi Şampiyonu
                          resmen ilan edilecektir.
                        </div>
                      </div>
                    </div>
                  </div>
                )}

              {/* ================= SEKME 1: DÜELLO PUAN DURUMU ================= */}
              {arenaTab === 'STANDINGS' &&
                (() => {
                  const liveRound = seasonProgress.primaryLive;
                  const duelStandings = !activeSeasonMeta.isTiered
                    ? standingsByView.S1
                    : activeTierDivision === 'SUPER'
                    ? standingsByView.SUPER
                    : standingsByView.CHAMP;

                  const championRow = !activeSeasonMeta.isTiered
                    ? standingsByView.S1[0]
                    : standingsByView.SUPER[0];

                  const hasAnyLiveInTable =
                    Boolean(liveRound) || duelStandings.some((r) => r.hasLiveNow);
                  const completionPct = Math.min(
                    100,
                    Math.round((seasonProgress.finishedCount / seasonProgress.totalWeeks) * 100)
                  );

                  const superRelegationStartIdx = Math.max(
                    1,
                    duelStandings.length - PROMO_RELEG_COUNT
                  );

                  return (
                    <>
                      <div className={`rounded-2xl border ${ui.cardBg} p-3 flex flex-col gap-2.5`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm">🏆</span>
                            <span className="text-xs sm:text-[13px] font-black">
                              {!activeSeasonMeta.isTiered
                                ? 'Düello Puan Durumu • 1. Sezon'
                                : activeTierDivision === 'SUPER'
                                ? `${activeSeasonMeta.seasonNo}. Sezon • ETML Süper Lig`
                                : `${activeSeasonMeta.seasonNo}. Sezon • ETML Championship`}
                            </span>
                          </div>
                          <span className={`text-[11px] font-extrabold tabular-nums ${ui.muted}`}>
                            {seasonProgress.finishedCount} / {seasonProgress.totalWeeks} Hafta (%
                            {completionPct})
                          </span>
                        </div>

                        {liveRound ? (
                          <div
                            onClick={() => {
                              userManualWeekPickRef.current = true;
                              setSelectedDuelWeek(liveRound.duelWeekNo);
                              setArenaTab('MATCHES');
                            }}
                            className={`rounded-xl border cursor-pointer ${
                              liveRound.clock.phase === 'HT_BREAK'
                                ? 'border-amber-400/60 bg-amber-500/10'
                                : liveRound.clock.isStoppage
                                ? 'border-rose-500/60 bg-rose-500/10'
                                : 'border-[#00985f]/60 bg-[#00985f]/10'
                            } px-3 py-2 flex flex-col gap-1.5`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="w-2 h-2 rounded-full bg-[#26d07c] animate-ping shrink-0" />
                                <span className="text-xs font-black truncate">
                                  CANLI OYNANIYOR • {liveRound.duelWeekNo}. Hafta Maçları →
                                </span>
                              </div>
                              {renderClockPill(liveRound.clock, false)}
                            </div>

                            <div className={`relative w-full h-1.5 rounded-full ${ui.subBg} overflow-hidden`}>
                              <div className="absolute left-1/2 top-0 bottom-0 w-[2px] bg-white/40 z-10" />
                              <div
                                style={{ width: `${liveRound.clock.progressPct}%` }}
                                className={`h-full transition-all duration-700 ${
                                  liveRound.clock.phase === 'HT_BREAK'
                                    ? 'bg-amber-400'
                                    : liveRound.clock.isStoppage
                                    ? 'bg-rose-500'
                                    : 'bg-[#00985f]'
                                }`}
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-1">
                            <div className={`w-full h-1.5 rounded-full ${ui.subBg} overflow-hidden`}>
                              <div
                                style={{ width: `${completionPct}%` }}
                                className="h-full bg-[#00985f] transition-all"
                              />
                            </div>
                          </div>
                        )}

                        {seasonProgress.isSeasonCompleted && championRow && (
                          <div className="etml-duel-ft-banner mt-0.5 p-2.5 rounded-xl border border-amber-400/70 bg-gradient-to-r from-amber-500/20 via-[#00985f]/20 to-amber-500/20 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-lg">👑</span>
                              <div className="min-w-0">
                                <div className="text-[10px] font-black uppercase text-amber-500">
                                  {activeSeasonMeta.seasonNo}. Sezon Düello Ligi Şampiyonu
                                </div>
                                <div className="text-sm font-black truncate">
                                  {cleanPlayerName(
                                    championRow.rawName,
                                    nameCaseMode,
                                    championRow.userId
                                  )}
                                </div>
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-black tabular-nums shrink-0">
                              {championRow.pts} Puan
                            </span>
                          </div>
                        )}
                      </div>

                      <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                        <table className="w-full table-fixed text-left border-collapse tabular-nums">
                          <thead>
                            <tr className={`border-b ${ui.divider} text-[10.5px] sm:text-xs font-black`}>
                              <th className="py-2 pl-1 pr-0.5 w-[22px] sm:w-[30px] text-center">#</th>
                              <th className="py-2 pl-1 pr-1 w-auto">Yarışmacı</th>

                              {hasAnyLiveInTable && (
                                <th className="py-2 px-0 w-[28px] sm:w-[38px] text-center text-[#26d07c]">
                                  <span className="inline-flex items-center justify-center gap-0.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#26d07c] animate-pulse shrink-0" />
                                    <span>C</span>
                                  </span>
                                </th>
                              )}

                              <th className="py-2 px-0 w-[18px] sm:w-[25px] text-center">O</th>
                              <th className="py-2 px-0 w-[18px] sm:w-[25px] text-center">G</th>
                              <th className="py-2 px-0 w-[18px] sm:w-[25px] text-center">B</th>
                              <th className="py-2 px-0 w-[18px] sm:w-[25px] text-center">M</th>
                              <th className="py-2 px-0 w-[27px] sm:w-[38px] text-center">A:Y</th>
                              <th className="py-2 px-0 w-[22px] sm:w-[30px] text-center">AV</th>
                              <th className={`py-2 px-0 w-[32px] sm:w-[44px] text-center ${ui.ptsCell}`}>
                                P
                              </th>
                            </tr>
                          </thead>
                          <tbody className={`divide-y ${ui.divider}`}>
                            {duelStandings.map((r, idx) => {
                              const logo = r.favTeam ? getClubLogoUrl(r.favTeam) : '';
                              const trophies = countTrophies(r.rawName);
                              const av = r.gf - r.ga;
                              const isMe = r.userId === activePlayerId;
                              const isLeader = idx === 0 && r.pts > 0;
                              const colSpanTotal = hasAnyLiveInTable ? 10 : 9;

                              const showTieredDivider =
                                activeSeasonMeta.isTiered &&
                                (activeTierDivision === 'SUPER'
                                  ? duelStandings.length > PROMO_RELEG_COUNT &&
                                    idx === superRelegationStartIdx - 1
                                    ? 'SUPER_RELEG'
                                    : null
                                  : duelStandings.length > PROMO_RELEG_COUNT &&
                                    idx === PROMO_RELEG_COUNT - 1
                                  ? 'CHAMP_PROMO'
                                  : null);

                              return (
                                <React.Fragment key={`dst-${r.userId}`}>
                                  <tr
                                    className={
                                      isMe
                                        ? 'bg-[#00985f]/15'
                                        : isLeader
                                        ? 'bg-amber-500/[0.07]'
                                        : ui.rowHover
                                    }
                                  >
                                    <td className="py-2.5 pl-1 pr-0.5 text-center text-[11.5px] sm:text-[13px] font-extrabold">
                                      {isLeader ? (
                                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-500 text-slate-950 text-[10.5px] font-black">
                                          1
                                        </span>
                                      ) : (
                                        idx + 1
                                      )}
                                    </td>

                                    <td className="py-2.5 pl-1 pr-1">
                                      <div className="flex items-center gap-1 min-w-0">
                                        {logo && (
                                          <img
                                            src={logo}
                                            alt=""
                                            className="w-[18px] h-[18px] sm:w-[20px] sm:h-[20px] object-contain shrink-0"
                                          />
                                        )}
                                        <span className="text-[12.5px] sm:text-[14px] font-bold tracking-[-0.015em] truncate leading-tight">
                                          {cleanPlayerName(r.rawName, nameCaseMode, r.userId)}
                                        </span>
                                        {trophies > 0 && (
                                          <span className="text-[10.5px] leading-none shrink-0">
                                            🏆
                                          </span>
                                        )}
                                      </div>
                                    </td>

                                    {hasAnyLiveInTable && (
                                      <td className="py-2 px-0 text-center">
                                        {r.hasLiveNow ? (
                                          <span
                                            title={
                                              r.liveScoreLabel
                                                ? `Canlı Düello Skoru: ${r.liveScoreLabel}`
                                                : undefined
                                            }
                                            className={`inline-flex items-center justify-center min-w-[22px] px-1 py-[2px] rounded-md text-[10px] font-black leading-none ${
                                              r.livePtsDelta === 3
                                                ? 'bg-[#00985f] text-white'
                                                : r.livePtsDelta === 1
                                                ? 'bg-amber-500/25 text-amber-400 border border-amber-400/50'
                                                : `${ui.subBg} ${ui.muted}`
                                            }`}
                                          >
                                            {r.livePtsDelta > 0 ? `+${r.livePtsDelta}` : '0'}
                                          </span>
                                        ) : (
                                          <span className={`text-[11px] opacity-35 ${ui.muted}`}>
                                            -
                                          </span>
                                        )}
                                      </td>
                                    )}

                                    <td className="py-2.5 px-0 text-center text-[11.5px] sm:text-xs font-bold">
                                      {r.played}
                                    </td>
                                    <td className="py-2.5 px-0 text-center text-[11.5px] sm:text-xs font-bold">
                                      {r.win}
                                    </td>
                                    <td className="py-2.5 px-0 text-center text-[11.5px] sm:text-xs font-bold">
                                      {r.draw}
                                    </td>
                                    <td className="py-2.5 px-0 text-center text-[11.5px] sm:text-xs font-bold">
                                      {r.lose}
                                    </td>
                                    <td className="py-2.5 px-0 text-center text-[11px] sm:text-xs font-bold">
                                      {r.gf}:{r.ga}
                                    </td>
                                    <td className="py-2.5 px-0 text-center text-[11.5px] sm:text-xs font-extrabold">
                                      {av > 0 ? `+${av}` : av}
                                    </td>

                                    <td className={`py-2 px-0 text-center text-[13px] sm:text-[14.5px] font-black ${ui.ptsCell}`}>
                                      {r.pts}
                                    </td>
                                  </tr>

                                  {showTieredDivider === 'SUPER_RELEG' && (
                                    <tr className="bg-rose-500/15">
                                      <td
                                        colSpan={colSpanTotal}
                                        className="py-1.5 px-2.5 text-center text-[10.5px] font-black text-rose-400 tracking-tight"
                                      >
                                        ▼ CHAMPIONSHIP KÜME DÜŞME HATTI (SON {PROMO_RELEG_COUNT})
                                      </td>
                                    </tr>
                                  )}

                                  {showTieredDivider === 'CHAMP_PROMO' && (
                                    <tr className="bg-[#00985f]/15">
                                      <td
                                        colSpan={colSpanTotal}
                                        className="py-1.5 px-2.5 text-center text-[10.5px] font-black text-[#26d07c] tracking-tight"
                                      >
                                        ▲ ETML SÜPER LİG&apos;E YÜKSELME HATTI (İLK {PROMO_RELEG_COUNT})
                                      </td>
                                    </tr>
                                  )}
                                </React.Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  );
                })()}

              {/* ================= SEKME 2: HAFTALIK MAÇLAR (SADECE AKTİF 13. HAFTA VE İLERİSİ) ================= */}
              {arenaTab === 'MATCHES' && (
                <>
                  <div
                    className={`rounded-2xl border ${ui.cardBg} p-2 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
                  >
                    {visibleDuelWeeks.map((dWk) => {
                      const { wk, hf } = fromSeasonDuelWeekNo(dWk, activeSeasonMeta);
                      const clk = halfClockMap[`${wk}-${hf}`];
                      const isSel = effectiveSelectedDuelWeek === dWk;
                      return (
                        <button
                          id={`dwk-pill-${dWk}`}
                          key={`dwk-pill-${dWk}`}
                          type="button"
                          onClick={() => {
                            userManualWeekPickRef.current = true;
                            setSelectedDuelWeek(dWk);
                            setExpandedDuelId(null);
                          }}
                          className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            isSel
                              ? 'bg-[#00985f] text-white border-[#00985f] shadow-sm'
                              : ui.pillIdle
                          }`}
                        >
                          <span>{dWk}. Hafta</span>
                          {dWk >= firstActiveDuelWeek && clk?.isLive && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-black tabular-nums ${
                                isSel ? 'bg-black/25 text-white' : 'bg-[#00985f] text-white'
                              }`}
                            >
                              {clk.shortBadge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {curDuels.length > 0 && selHalfClock?.isLive && (
                    <div
                      className={`rounded-2xl border ${
                        selHalfClock.phase === 'HT_BREAK'
                          ? 'border-amber-400/60 bg-amber-500/10'
                          : selHalfClock.isStoppage
                          ? 'border-rose-500/65 bg-rose-500/10'
                          : 'border-[#00985f]/65 bg-[#00985f]/10'
                      } p-3 flex flex-col gap-2`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm">⏱</span>
                          <div className="min-w-0">
                            <div className="text-xs font-black truncate">
                              {effectiveSelectedDuelWeek}. Hafta Canlı Oynanıyor
                            </div>
                            <div className={`text-[10.5px] font-bold ${ui.muted}`}>
                              {selHalfClock.phase === 'HT_BREAK'
                                ? 'İlk yarı müsabakaları bitti • İkinci yarı bekleniyor'
                                : selHalfClock.isStoppage
                                ? 'Uzatma dakikaları oynanıyor!'
                                : 'Müsabakalar canlı devam ediyor'}
                            </div>
                          </div>
                        </div>
                        {renderClockPill(selHalfClock, false)}
                      </div>

                      <div className="flex flex-col gap-1">
                        <div className={`relative w-full h-2 rounded-full ${ui.subBg} overflow-hidden`}>
                          <div className="absolute left-1/2 top-0 bottom-0 w-[2px] bg-white/40 z-10" />
                          <div
                            style={{ width: `${selHalfClock.progressPct}%` }}
                            className={`h-full transition-all duration-700 ${
                              selHalfClock.phase === 'HT_BREAK'
                                ? 'bg-amber-400'
                                : selHalfClock.isStoppage
                                ? 'bg-rose-500'
                                : 'bg-[#00985f]'
                            }`}
                          />
                        </div>
                        <div className={`flex justify-between text-[9.5px] font-black tabular-nums ${ui.muted}`}>
                          <span>1&apos;</span>
                          <span>45&apos; (Devre)</span>
                          <span>90&apos;</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {curDuels.length > 0 && selHalfClock?.isFinished && (
                    <div
                      className={`etml-duel-ft-banner rounded-2xl border ${
                        celebratingHalfKey === selHalfKey
                          ? 'border-amber-400 ring-2 ring-amber-400/45 bg-gradient-to-r from-[#063322] via-[#134e35] to-[#422c06] text-white'
                          : 'border-[#16a34a]/55 bg-gradient-to-r from-[#00985f]/15 via-amber-500/10 to-[#00985f]/15'
                      } p-3 flex items-center justify-between gap-2.5 shadow-md`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xl shrink-0">🏁</span>
                        <div className="min-w-0">
                          <div className="text-xs font-black tracking-tight">
                            {effectiveSelectedDuelWeek}. HAFTA SONA ERDİ (90&apos; MS)
                          </div>
                          <div className="text-[11px] font-bold opacity-95 mt-0.5">
                            {mySelectedWeekDuel
                              ? (() => {
                                  const amHome =
                                    mySelectedWeekDuel.home_user_id === activePlayerId;
                                  const oppId = amHome
                                    ? mySelectedWeekDuel.away_user_id
                                    : mySelectedWeekDuel.home_user_id;
                                  const oppName = cleanPlayerName(
                                    accountsMap[oppId]?.name || oppId,
                                    nameCaseMode,
                                    oppId
                                  );
                                  const myG = amHome
                                    ? mySelectedWeekDuel.homeGoals
                                    : mySelectedWeekDuel.awayGoals;
                                  const opG = amHome
                                    ? mySelectedWeekDuel.awayGoals
                                    : mySelectedWeekDuel.homeGoals;
                                  if (myG > opG) {
                                    return `🎉 Tebrikler! ${oppName} karşısında ${myG}-${opG} kazandın (+3 Puan)`;
                                  }
                                  if (myG === opG) {
                                    return `🤝 ${oppName} ile ${myG}-${opG} berabere kaldın (+1 Puan)`;
                                  }
                                  return `${oppName} karşısında maç sonucu: ${myG}-${opG}`;
                                })()
                              : 'Haftanın tüm müsabakaları tamamlandı ve puan durumuna işlendi.'}
                          </div>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-amber-500 text-slate-950 text-[10.5px] font-black shrink-0 shadow">
                        90&apos; MS
                      </span>
                    </div>
                  )}

                  {curDuels.length === 0 ? (
                    <div className={`rounded-2xl border ${ui.cardBg} p-8 text-center flex flex-col items-center gap-2.5`}>
                      <span className="text-2xl">🔒</span>
                      <div className="text-sm font-black">
                        {effectiveSelectedDuelWeek}. Hafta Eşleşmeleri Gizli &amp; Kilitli
                      </div>
                      <p className={`text-xs font-semibold max-w-md ${ui.muted}`}>
                        {selHalfObj && selHalfObj.lockMs > 0
                          ? `Tahminler kapandıktan sonra, haftanın ilk müsabakasının santrasından 2 dakika sonra (${formatLockClock(
                              selHalfObj.lockMs
                            )}) sistem tarafından tam otomatik eşleştirilir ve açıklanır.`
                          : 'Hafta takvimi başladığında sistem tarafından otomatik eşleştirilir.'}
                      </p>
                      {selHalfObj && selHalfObj.lockMs > nowTs && (
                        <span className="mt-1 px-3.5 py-1.5 rounded-full bg-[#00985f]/15 text-[#008a52] dark:text-[#26d07c] text-xs font-black tabular-nums">
                          ⏱ Açılışa Kalan: {formatRemaining(selHalfObj.lockMs - nowTs)}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      <div className="px-1 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-extrabold text-xs">
                          {effectiveSelectedDuelWeek}. Hafta Eşleşmeleri ({curDuels.length} Maç)
                        </span>
                        <div className="flex items-center gap-2">
                          {isAdminUser && (
                            <button
                              type="button"
                              onClick={() => setIsEditPairingsMode((p) => !p)}
                              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black border cursor-pointer transition-colors ${
                                isEditPairingsMode
                                  ? 'bg-amber-500 text-slate-950 border-amber-300'
                                  : 'bg-amber-500/15 text-amber-400 border-amber-400/40 hover:bg-amber-500/25'
                              }`}
                            >
                              {isEditPairingsMode ? '✓ Düzeltmeyi Bitir' : '🛠️ Eşleşme Düzelt'}
                            </button>
                          )}
                          <span className={`text-[11px] font-bold tabular-nums ${ui.muted}`}>
                            Tamamlanan: {curDuels[0]?.finCount || 0}/{curDuels[0]?.validTotal || 12}
                          </span>
                        </div>
                      </div>

                      {curDuels.map((d, dispIdx) => {
                        const isMine =
                          d.home_user_id === activePlayerId || d.away_user_id === activePlayerId;
                        const hAcc = accountsMap[d.home_user_id];
                        const aAcc = accountsMap[d.away_user_id];
                        const homeIsJoker = isEtmlJoker(d.home_user_id);
                        const awayIsJoker = isEtmlJoker(d.away_user_id);
                        const isOpen = expandedDuelId === d.id;
                        const homeWon = d.isDuelFinished && d.homeGoals > d.awayGoals;
                        const awayWon = d.isDuelFinished && d.awayGoals > d.homeGoals;
                        const displaySlotNo =
                          d.slot_no > 100 ? d.slot_no - 100 : d.slot_no || dispIdx + 1;

                        return (
                          <div
                            key={`duel-${d.id}`}
                            className={`rounded-xl border overflow-hidden ${
                              isMine ? 'border-[#00985f] ring-1 ring-[#00985f]/50' : ui.divider
                            } ${ui.cardBg}`}
                          >
                            <div
                              onClick={() => setExpandedDuelId(isOpen ? null : d.id)}
                              className={`px-2 sm:px-3.5 py-2.5 grid grid-cols-[44px_minmax(0,1fr)_50px_minmax(0,1fr)_36px] sm:grid-cols-[56px_minmax(0,1fr)_58px_minmax(0,1fr)_46px] items-center gap-1 sm:gap-2 cursor-pointer ${ui.rowHover}`}
                            >
                              <div className="tabular-nums">
                                {d.isDuelFinished ? (
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-black border ${ui.subBg} ${ui.muted}`}
                                  >
                                    90&apos; MS
                                  </span>
                                ) : d.isDuelLive && d.clock ? (
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[8.5px] sm:text-[9.5px] font-black inline-flex items-center gap-0.5 ${
                                      d.clock.phase === 'HT_BREAK'
                                        ? 'bg-amber-500 text-slate-950'
                                        : d.clock.isStoppage
                                        ? 'bg-rose-600 text-white animate-pulse'
                                        : 'bg-[#00985f] text-white'
                                    }`}
                                  >
                                    {d.clock.shortBadge}
                                  </span>
                                ) : (
                                  <span className={`text-[10px] font-bold ${ui.muted}`}>
                                    #{displaySlotNo}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-end gap-1.5 min-w-0">
                                <span
                                  className={`text-[12px] sm:text-[13.5px] font-bold tracking-[-0.015em] leading-[1.15] line-clamp-2 text-right ${
                                    homeWon
                                      ? isLight
                                        ? 'text-[#008a52] font-black'
                                        : 'text-[#4ade80] font-black'
                                      : homeIsJoker
                                      ? isLight
                                        ? 'text-[#008a52]'
                                        : 'text-[#26d07c]'
                                      : ''
                                  }`}
                                >
                                  {cleanPlayerName(
                                    hAcc?.name || d.home_user_id,
                                    nameCaseMode,
                                    d.home_user_id
                                  )}
                                </span>
                                {renderParticipantCrest(
                                  d.home_user_id,
                                  'w-[19px] h-[19px] sm:w-5 sm:h-5'
                                )}
                              </div>

                              <div className="flex items-center justify-center tabular-nums">
                                <span
                                  className={`px-1.5 py-1 rounded-lg font-black text-[13px] sm:text-sm leading-none ${
                                    d.isDuelLive
                                      ? 'bg-[#00985f] text-white shadow-sm'
                                      : 'bg-[#00985f]/15'
                                  }`}
                                >
                                  {d.homeGoals} - {d.awayGoals}
                                </span>
                              </div>

                              <div className="flex items-center justify-start gap-1.5 min-w-0">
                                {renderParticipantCrest(
                                  d.away_user_id,
                                  'w-[19px] h-[19px] sm:w-5 sm:h-5'
                                )}
                                <span
                                  className={`text-[12px] sm:text-[13.5px] font-bold tracking-[-0.015em] leading-[1.15] line-clamp-2 text-left ${
                                    awayWon
                                      ? isLight
                                        ? 'text-[#008a52] font-black'
                                        : 'text-[#4ade80] font-black'
                                      : awayIsJoker
                                      ? isLight
                                        ? 'text-[#008a52]'
                                        : 'text-[#26d07c]'
                                      : ''
                                  }`}
                                >
                                  {cleanPlayerName(
                                    aAcc?.name || d.away_user_id,
                                    nameCaseMode,
                                    d.away_user_id
                                  )}
                                </span>
                              </div>

                              <div className="flex items-center justify-end">
                                <span
                                  className={`px-1.5 h-[20px] rounded-md border ${ui.divider} ${ui.subBg} text-[10.5px] inline-flex items-center justify-center leading-none`}
                                >
                                  ⚔️
                                </span>
                              </div>
                            </div>

                            {isAdminUser && isEditPairingsMode && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={`px-2.5 py-2 border-t ${ui.divider} bg-amber-500/10 flex items-center justify-between gap-1.5`}
                              >
                                <select
                                  disabled={swappingDuelId === d.id}
                                  value={d.home_user_id}
                                  onChange={(e) =>
                                    handleAdminSwapPlayer(d.id, 'home', e.target.value)
                                  }
                                  className={`flex-1 min-w-0 px-2 py-1 rounded-lg border ${ui.divider} ${ui.cardBg} text-[11px] font-bold outline-none cursor-pointer`}
                                >
                                  {editablePlayerOptions.map((opt) => (
                                    <option
                                      key={`h-opt-${d.id}-${opt.uid}`}
                                      value={opt.uid}
                                      className="bg-[#181818] text-white"
                                    >
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>

                                <button
                                  type="button"
                                  disabled={swappingDuelId === d.id}
                                  onClick={() =>
                                    handleAdminSwapPlayer(d.id, 'home', d.away_user_id)
                                  }
                                  title="İç Saha / Deplasman Yer Değiştir"
                                  className={`px-2 py-1 rounded-lg border ${ui.divider} ${ui.cardBg} text-[11px] font-black shrink-0 cursor-pointer hover:border-amber-400`}
                                >
                                  ⇄
                                </button>

                                <select
                                  disabled={swappingDuelId === d.id}
                                  value={d.away_user_id}
                                  onChange={(e) =>
                                    handleAdminSwapPlayer(d.id, 'away', e.target.value)
                                  }
                                  className={`flex-1 min-w-0 px-2 py-1 rounded-lg border ${ui.divider} ${ui.cardBg} text-[11px] font-bold outline-none cursor-pointer`}
                                >
                                  {editablePlayerOptions.map((opt) => (
                                    <option
                                      key={`a-opt-${d.id}-${opt.uid}`}
                                      value={opt.uid}
                                      className="bg-[#181818] text-white"
                                    >
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>

                                <button
                                  type="button"
                                  disabled={swappingDuelId === d.id}
                                  onClick={() =>
                                    handleAdminDeleteDuelSlot(
                                      d.id,
                                      `${cleanPlayerName(
                                        hAcc?.name || d.home_user_id,
                                        nameCaseMode,
                                        d.home_user_id
                                      )} - ${cleanPlayerName(
                                        aAcc?.name || d.away_user_id,
                                        nameCaseMode,
                                        d.away_user_id
                                      )}`
                                    )
                                  }
                                  title="Sonradan eklenmiş fazla satırsa sil"
                                  className="px-2 py-1 rounded-lg border border-rose-500/45 bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white text-[11px] font-black shrink-0 cursor-pointer"
                                >
                                  🗑️
                                </button>
                              </div>
                            )}

                            {isOpen && (
                              <div
                                className={`px-2.5 py-2.5 border-t ${ui.divider} ${ui.subBg} flex flex-col gap-1.5`}
                              >
                                {(homeIsJoker || awayIsJoker) && (
                                  <div className="px-2.5 py-1.5 rounded-lg border border-[#16a34a]/45 bg-[#00985f]/10 text-[10.5px] font-bold flex items-center gap-1.5">
                                    <EtmlLeagueCrest sizeClass="w-4 h-4" />
                                    <span>
                                      <strong>ETML (Ortak Akıl):</strong> Her maçta gerçek
                                      yarışmacıların en çok oynadığı ortak skor baz alınır.
                                    </span>
                                  </div>
                                )}

                                <div
                                  className={`text-[10.5px] font-bold flex justify-between ${ui.muted}`}
                                >
                                  <span>{homeIsJoker ? 'Ortak Akıl' : 'Ev Tahmini'}</span>
                                  <span>{d.duelWeekNo}. Hafta Maç Detayı</span>
                                  <span>{awayIsJoker ? 'Ortak Akıl' : 'Dep Tahmini'}</span>
                                </div>

                                {d.breakdown.map((b) => (
                                  <div
                                    key={`bd-${d.id}-${b.match.id}`}
                                    className={`px-2 py-1.5 rounded-lg border ${ui.cardBg} grid grid-cols-[46px_minmax(0,1fr)_46px] items-center gap-1.5 tabular-nums text-[11px]`}
                                  >
                                    <div className="flex items-center justify-start">
                                      <span
                                        className={`px-1.5 py-0.5 rounded font-black ${
                                          b.hHit
                                            ? 'bg-[#16a34a] text-white'
                                            : `${ui.subBg} ${ui.muted}`
                                        }`}
                                      >
                                        {b.homePred}
                                      </span>
                                    </div>

                                    <div className="text-center truncate font-semibold">
                                      <span>{b.match.homeTeam}</span>{' '}
                                      <strong className="mx-1 font-black">
                                        {b.hasScore ? `${b.hScore}-${b.aScore}` : b.match.time}
                                      </strong>{' '}
                                      <span>{b.match.awayTeam}</span>
                                    </div>

                                    <div className="flex items-center justify-end">
                                      <span
                                        className={`px-1.5 py-0.5 rounded font-black ${
                                          b.aHit
                                            ? 'bg-[#16a34a] text-white'
                                            : `${ui.subBg} ${ui.muted}`
                                        }`}
                                      >
                                        {b.awayPred}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {/* ================= SEKME 3: KURALLAR ================= */}
              {arenaTab === 'RULES' && (
                <div
                  className={`rounded-2xl border ${ui.cardBg} p-4 flex flex-col gap-3 leading-relaxed`}
                >
                  <div className="text-sm font-black flex items-center gap-2">
                    <EtmlLeagueCrest sizeClass="w-5 h-5" />
                    <span>ETML Otonom Düello Ligi Kuralları</span>
                  </div>
                  <div>
                    <strong>1. Tam Otomatik &amp; Gizli Havuz Sistemi:</strong> Kura havuzu önceden
                    kimseye gösterilmez ve sistemde manuel kura/yenileme müdahalesi yoktur. Tahmin
                    girişleri ilk maça 1 dakika kala kapandıktan sonra, ilk maçın santrasından{' '}
                    <strong>2 dakika sonra</strong> otonom motor sunucu saatiyle devreye girer ve
                    daha önce birbiriyle karşılaşmamış yarışmacıları içeride/dışarıda dengeli olarak
                    eşleştirip mühürler.
                  </div>
                  <div>
                    <strong>2. Sezon Süresi (48 Hafta / 24 Bülten):</strong> Her bültenin ilk yarısı
                    ve ikinci yarısı birer düello haftasıdır (1. Hafta, 2. Hafta... 48. Hafta). Her
                    yarışmacı sezon boyunca dengeli iç saha ve dış saha serisiyle tüm rakipleriyle
                    karşılaşır; son bülten öncesinde sistem otomatik final uyarısı verir ve{' '}
                    <strong>48. Hafta</strong> sonunda lider yarışmacı{' '}
                    <strong>Düello Ligi Şampiyonu</strong> olur.
                  </div>
                  <div>
                    <strong>3. ETML (Ortak Akıl):</strong> Aktif tahmin giren yarışmacı sayısı tek
                    kalırsa açıkta kalan kişiye sistem <strong>ETML</strong>&apos;yi rakip atar.
                    ETML her maçta gerçek yarışmacıların en çok oynadığı popüler skoru baz alır ve
                    puan tablosunda sıra işgal etmez.
                  </div>
                  <div>
                    <strong>4. Gol ve Puanlama:</strong> Yakalanan her tam skor{' '}
                    <strong>1 Gol</strong> yazar. Galibiyet <strong>3 Puan</strong>, beraberlik{' '}
                    <strong>1 Puan</strong>, mağlubiyet <strong>0 Puan</strong> kazandırır. Puan
                    eşitliğinde sırasıyla Averaj (AV), Atılan Gol (A) ve Galibiyet Sayısı (G) esas
                    alınır.
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}