'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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

interface DuelPoolRow {
  week_num: number;
  half_num: number;
  user_id: string;
  is_joker?: boolean;
  joined_at?: string;
}

interface DuelMatchRow {
  id: number;
  week_num: number;
  half_num: number;
  slot_no: number;
  home_user_id: string;
  away_user_id: string;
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

// 1. SEZON: 58. BÜLTEN – 79. BÜLTEN (TAM 22 BÜLTEN = 43 DÜELLO HAFTASI)
const DUEL_START_WEEK = 58;
const DUEL_SEASON_LENGTH = 22;
const DUEL_SEASON_END_WEEK = DUEL_START_WEEK + DUEL_SEASON_LENGTH - 1; // 79. Bülten
export const ETML_JOKER_ID = 'ETML_LIGI_JOKER';

// ÖZEL KURAL: 61. Bültenin ilk 12 maçı (61-1) kapsam dışıdır; 61-2 doğrudan 7. Hafta olur
const CANCELLED_DUEL_HALVES = new Set<string>(['61-1']);

function isHalfCancelled(weekNum: number, halfNum: number): boolean {
  return CANCELLED_DUEL_HALVES.has(`${weekNum}-${halfNum}`);
}

function getValidHalvesForWeek(weekNum: number): (1 | 2)[] {
  return ([1, 2] as const).filter((hf) => !isHalfCancelled(weekNum, hf));
}

// 58->(1,2), 59->(3,4), 60->(5,6), 61->(7), 62->(8,9) ... 79->(42,43)
function getDuelWeekNumber(weekNum: number, halfNum: 1 | 2): number {
  let count = 0;
  for (let wk = DUEL_START_WEEK; wk <= weekNum; wk++) {
    const halves = getValidHalvesForWeek(wk);
    for (const hf of halves) {
      count += 1;
      if (wk === weekNum && hf === halfNum) {
        return count;
      }
    }
  }
  return Math.max(1, count);
}

function isEtmlJoker(userId?: string | null): boolean {
  return String(userId || '').trim() === ETML_JOKER_ID;
}

function EtmlLeagueCrest({ sizeClass = 'w-5 h-5' }: { sizeClass?: string }) {
  return (
    <span
      title="ETML Ligi • Gerçek Yarışmacıların Ortak Aklı"
      className={`inline-flex items-center justify-center shrink-0 select-none ${sizeClass}`}
    >
      <svg viewBox="0 0 36 36" className="w-full h-full drop-shadow-sm">
        <defs>
          <linearGradient id="etmlShieldBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#052e1c" />
            <stop offset="55%" stopColor="#00985f" />
            <stop offset="100%" stopColor="#041f14" />
          </linearGradient>
          <linearGradient id="etmlShieldRim" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="100%" stopColor="#ca8a04" />
          </linearGradient>
        </defs>
        <path
          d="M18 2.2 L31.2 7.2 V17.6 C31.2 25.8 25.4 31.5 18 34 C10.6 31.5 4.8 25.8 4.8 17.6 V7.2 Z"
          fill="url(#etmlShieldBg)"
          stroke="url(#etmlShieldRim)"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <text
          x="18"
          y="17.2"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="8.4"
          fontWeight="900"
          fontFamily="system-ui, -apple-system, sans-serif"
          letterSpacing="-0.4"
        >
          ETML
        </text>
        <text
          x="18"
          y="26.2"
          textAnchor="middle"
          fill="#fde047"
          fontSize="9.5"
          fontWeight="900"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          ★
        </text>
      </svg>
    </span>
  );
}

function cleanPlayerName(raw: string, mode: 'corporate' | 'upper', userId?: string): string {
  if (isEtmlJoker(userId) || isEtmlJoker(raw)) {
    return mode === 'upper' ? 'ETML LİGİ' : 'ETML Ligi';
  }
  const base = String(raw || '')
    .replace(/🏆/g, '')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) return '';
  if (mode === 'upper') return base.toLocaleUpperCase('tr-TR');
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
  if (diffMs <= 0) return 'Kilitlendi';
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
  const [arenaTab, setArenaTab] = useState<'FIXTURES' | 'STANDINGS' | 'RULES'>('FIXTURES');

  const [poolRows, setPoolRows] = useState<DuelPoolRow[]>([]);
  const [duelMatches, setDuelMatches] = useState<DuelMatchRow[]>([]);
  const [directPredsMap, setDirectPredsMap] = useState<Record<string, string>>({});
  const [seasonBulletinMatches, setSeasonBulletinMatches] = useState<DuelBulletinMatch[]>([]);
  const [dbReady, setDbReady] = useState<boolean>(false);
  const [busyAction, setBusyAction] = useState<boolean>(false);

  const [selectedWeek, setSelectedWeek] = useState<number>(DUEL_START_WEEK);
  const [selectedHalf, setSelectedHalf] = useState<1 | 2>(1);
  const [expandedDuelId, setExpandedDuelId] = useState<number | null>(null);
  const [celebratingHalfKey, setCelebratingHalfKey] = useState<string | null>(null);

  const [nowTs, setNowTs] = useState<number>(Date.now());
  const drawInFlightRef = useRef<Set<string>>(new Set());
  const userManualDuelPickRef = useRef<boolean>(false);
  const loadedMissingWeeksRef = useRef<Set<number>>(new Set());
  const prevHalfPhaseRef = useRef<Record<string, string>>({});

  const effectiveBulletinMatches = useMemo(() => {
    const byKey = new Map<string, DuelBulletinMatch>();
    seasonBulletinMatches.forEach((m) => {
      if (m.week_num >= DUEL_START_WEEK && m.week_num <= DUEL_SEASON_END_WEEK) {
        byKey.set(`${m.week_num}-${m.id}`, m);
      }
    });
    bulletinMatches.forEach((m) => {
      if (m.week_num >= DUEL_START_WEEK && m.week_num <= DUEL_SEASON_END_WEEK) {
        byKey.set(`${m.week_num}-${m.id}`, m);
      }
    });
    return Array.from(byKey.values());
  }, [bulletinMatches, seasonBulletinMatches]);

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

  const duelWeeks = useMemo(() => {
    const wks = Array.from(
      new Set(
        effectiveBulletinMatches
          .filter(
            (m) =>
              Number(m.week_num) >= DUEL_START_WEEK &&
              Number(m.week_num) <= DUEL_SEASON_END_WEEK
          )
          .map((m) => Number(m.week_num))
      )
    ).sort((a, b) => a - b);
    return wks.length > 0 ? wks : [DUEL_START_WEEK];
  }, [effectiveBulletinMatches]);

  const totalSeasonPlannedMatches = useMemo(() => {
    let cnt = 0;
    for (let wk = DUEL_START_WEEK; wk <= DUEL_SEASON_END_WEEK; wk++) {
      cnt += getValidHalvesForWeek(wk).length;
    }
    return cnt;
  }, []);

  useEffect(() => {
    if (isHalfCancelled(selectedWeek, selectedHalf)) {
      const valid = getValidHalvesForWeek(selectedWeek);
      if (valid.length > 0) setSelectedHalf(valid[0]);
    }
  }, [selectedWeek, selectedHalf]);

  // 1–12. Maçlar ve 13–24. Maçlar her bültende sabit sıra numarasındadır
  const halvesByWeek = useMemo(() => {
    const map: Record<
      number,
      {
        1: { matches: DuelBulletinMatch[]; firstKickoffMs: number; lockMs: number };
        2: { matches: DuelBulletinMatch[]; firstKickoffMs: number; lockMs: number };
      }
    > = {};

    duelWeeks.forEach((wk) => {
      const wMatches = effectiveBulletinMatches
        .filter((m) => Number(m.week_num) === wk)
        .sort((a, b) => a.id - b.id);

      const h1 = isHalfCancelled(wk, 1) ? [] : wMatches.filter((m) => m.id <= 12);
      const h2 = isHalfCancelled(wk, 2) ? [] : wMatches.filter((m) => m.id >= 13);

      const calcLock = (arr: DuelBulletinMatch[]) => {
        const times = arr
          .map((m) => getMatchTimeMs(m.date, m.time))
          .filter((ms) => ms > 0)
          .sort((a, b) => a - b);
        const firstKickoffMs = times[0] || 0;
        const lockMs = firstKickoffMs > 0 ? firstKickoffMs - 60_000 : 0;
        return { firstKickoffMs, lockMs };
      };

      map[wk] = {
        1: { matches: h1, ...calcLock(h1) },
        2: { matches: h2, ...calcLock(h2) }
      };
    });

    return map;
  }, [effectiveBulletinMatches, duelWeeks]);

  const autoPredictorsByWeek = useMemo(() => {
    const res: Record<number, string[]> = {};
    const validAccountIds = Object.keys(accountsMap).filter(
      (uid) => uid.toLowerCase() !== 'mankoman' && !isEtmlJoker(uid)
    );

    duelWeeks.forEach((wk) => {
      const wMatches = effectiveBulletinMatches.filter((m) => Number(m.week_num) === wk);
      const list = validAccountIds.filter((uid) =>
        wMatches.some((m) => {
          const pr = String(mergedPredsMap[`${uid}-${wk}-${m.id}`] || '').trim();
          return pr !== '' && pr !== '-';
        })
      );
      res[wk] = list.sort((a, b) =>
        String(accountsMap[a]?.name || a).localeCompare(
          String(accountsMap[b]?.name || b),
          'tr'
        )
      );
    });

    return res;
  }, [duelWeeks, effectiveBulletinMatches, accountsMap, mergedPredsMap]);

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
    const off = officialMatchMap[uid];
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

    if (['FINISHED', 'FT', 'AET', 'PEN'].includes(lvSt)) {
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

    // Tahmini gerçek dakika (API elapsed varsa o, yoksa başlama saatinden geçen süre)
    const calcEstimatedRealMin = () => {
      if (lvSt === 'HT') return 45;
      if (lvSt === 'WAITING_APPROVAL') return 94;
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

    if (lvSt === 'WAITING_APPROVAL') {
      const h = String(lv?.home_score ?? '0');
      const a = String(lv?.away_score ?? '0');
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

  // 12 MAÇLIK DÜELLO HAFTASI İÇİN 90 DAKİKALIK CANLI MAÇ SAATİ MOTORU
  // (1' -> 45' -> 45+1'..45+5' -> DEVRE ARASI -> 46'..90' -> 90+1'..90+7' -> 90' MS)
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

    // 1) 12 MAÇIN TAMAMI BİTTİĞİNDE -> 90' MS
    if (finCount === N) {
      return {
        phase: 'FULL_TIME',
        badgeText: "90' • Maç Bitti",
        shortBadge: "90' MS",
        progressPct: 100,
        isLive: false,
        isFinished: true,
        isStoppage: false
      };
    }

    // 2) HENÜZ 1. MAÇ BAŞLAMADIYSA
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

    // 3) TÜM MAÇLAR AYNI SEANSTA BAŞLIYORSA (Fark <= 45 dk)
    const isSimultaneousWave = firstK > 0 && lastK > 0 && lastK - firstK <= 45 * 60_000;
    if (isSimultaneousWave) {
      if (liveItems.length > 0 && liveItems.every((x) => x.ev.rawStatus === 'HT') && finCount === 0) {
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

      const startedPool = chron.filter((x) => x.ev.isFin || x.ev.isLive || currentClockMs >= x.kMs);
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
        chron.reduce((acc, x) => acc + (x.ev.isFin ? 90 : Math.max(46, x.ev.realMinute || 46)), 0) /
          N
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

    // 4) FARKLI SAAT / GÜNLERE YAYILMIŞ 12 MAÇ (İLK 6 MAÇ = İLK YARI, SON 6 MAÇ = İKİNCİ YARI)
    const firstHalfCnt = Math.ceil(N / 2); // 6 maç
    const secondHalfCnt = Math.max(1, N - firstHalfCnt); // 6 maç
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

    // A) İLK 6 MAÇ BİTTİ VE 7. MAÇ HENÜZ BAŞLAMADIYSA -> DEVRE ARASI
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

    // B) İLK YARI DEVAM EDİYOR (1' .. 45' ve 45+1' .. 45+5')
    if (!anySecondStarted) {
      const lastFirstItem = firstSet[firstSet.length - 1];
      const fiveDoneLastPlaying =
        firstSet.filter((x) => x.ev.isFin).length >= firstHalfCnt - 1 &&
        lastFirstItem &&
        !lastFirstItem.ev.isFin &&
        lastFirstItem.ev.realMinute >= 84;

      if (fiveDoneLastPlaying || pFirst >= 0.96) {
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

    // C) İKİNCİ YARI DEVAM EDİYOR (46' .. 90' ve 90+1' .. 90+7')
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

    // Son kalan maç(lar) 86. dakikayı geçtiyse 90' ve ardından 90+1' .. 90+7' uzatma sayar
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

  // Her bülten devresi için anlık 90 dk düello saati haritası
  const halfClockMap = useMemo(() => {
    const res: Record<string, DuelVirtualClock> = {};
    duelWeeks.forEach((wk) => {
      getValidHalvesForWeek(wk).forEach((hf) => {
        const hMatches = halvesByWeek[wk]?.[hf]?.matches || [];
        res[`${wk}-${hf}`] = computeHalfVirtualClock(hMatches, nowTs);
      });
    });
    return res;
  }, [duelWeeks, halvesByWeek, liveMap, officialMatchMap, nowTs]);

  // Canlıdan 90' Bitişe geçtiği saniye kutlama animasyonunu ateşle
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
      const cacheKey = 'etml_duel_season_preds_v1';
      let cachedMap: Record<string, string> = {};
      let cachedWeeks: number[] = [];

      try {
        const raw = sessionStorage.getItem(cacheKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.map && Array.isArray(parsed?.weeks)) {
            cachedMap = parsed.map;
            cachedWeeks = parsed.weeks;
          }
        }
      } catch {}

      if (Object.keys(cachedMap).length > 0) {
        setDirectPredsMap((prev) => ({ ...cachedMap, ...prev }));
      }

      const missingWeeks = weeksToCheck.filter((wk) => {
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
        sessionStorage.setItem(
          cacheKey,
          JSON.stringify({ weeks: mergedCachedWeeks, map: combinedCache })
        );
      } catch {}
    } catch {}
  };

  const loadDuelDb = async () => {
    try {
      const [pRes, mRes] = await Promise.all([
        supabase
          .from('etml_duel_pool')
          .select('week_num, half_num, user_id, is_joker, joined_at')
          .gte('week_num', DUEL_START_WEEK)
          .lte('week_num', DUEL_SEASON_END_WEEK)
          .order('joined_at', { ascending: true }),
        supabase
          .from('etml_duel_matches')
          .select('id, week_num, half_num, slot_no, home_user_id, away_user_id')
          .gte('week_num', DUEL_START_WEEK)
          .lte('week_num', DUEL_SEASON_END_WEEK)
          .order('slot_no', { ascending: true })
      ]);

      if (pRes.data) {
        setPoolRows(
          (pRes.data as DuelPoolRow[]).filter(
            (r) => !isHalfCancelled(Number(r.week_num), Number(r.half_num))
          )
        );
      }
      if (mRes.data) {
        const validMatches = (mRes.data as DuelMatchRow[]).filter(
          (r) => !isHalfCancelled(Number(r.week_num), Number(r.half_num))
        );
        setDuelMatches(validMatches);

        const parentWeeks = new Set(bulletinMatches.map((b) => Number(b.week_num)));
        const missingBulWeeks = Array.from(
          new Set(validMatches.map((m) => Number(m.week_num)))
        ).filter((wk) => !parentWeeks.has(wk));

        if (missingBulWeeks.length > 0) {
          const { data: extraBul } = await supabase
            .from('matches_bulletin')
            .select('week_num, match_index, category, match_date, match_time, home_team, away_team')
            .in('week_num', missingBulWeeks)
            .order('week_num', { ascending: true })
            .order('match_index', { ascending: true });

          if (extraBul && extraBul.length > 0) {
            setSeasonBulletinMatches(
              extraBul.map((b: any) => ({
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
        }
      }
      setDbReady(true);
    } catch {
      setDbReady(true);
    }
  };

  const syncHalfPoolAndDraw = async (
    wk: number,
    hf: 1 | 2,
    shouldDrawNow: boolean,
    forceAdminRedraw = false
  ) => {
    if (isHalfCancelled(wk, hf) || wk < DUEL_START_WEEK || wk > DUEL_SEASON_END_WEEK) return;

    const hObj = halvesByWeek[wk]?.[hf];
    if (!hObj || hObj.matches.length < 2) return;

    const validAccountSet = new Set(
      Object.keys(accountsMap).filter(
        (uid) => uid.toLowerCase() !== 'mankoman' && !isEtmlJoker(uid)
      )
    );
    if (validAccountSet.size === 0) return;

    if (forceAdminRedraw) {
      await supabase
        .from('etml_duel_matches')
        .delete()
        .eq('week_num', wk)
        .eq('half_num', hf);
      await supabase
        .from('etml_duel_pool')
        .delete()
        .eq('week_num', wk)
        .eq('half_num', hf);
    }

    const anyBulletinPredUsers = new Set<string>();
    const freshWeekPreds: Record<string, string> = {};

    let from = 0;
    const step = 1000;
    let keepFetching = true;

    while (keepFetching) {
      const { data: chunk, error } = await supabase
        .from('player_predictions')
        .select('user_id, match_index, predicted_score')
        .eq('week_num', wk)
        .range(from, from + step - 1);

      if (error || !chunk || chunk.length === 0) {
        keepFetching = false;
      } else {
        chunk.forEach((row: any) => {
          const uid = String(row.user_id || '').trim();
          const mIdx = Number(row.match_index);
          const sc = String(row.predicted_score || '')
            .trim()
            .replace(':', '-');
          if (uid && sc && sc !== '-' && validAccountSet.has(uid)) {
            freshWeekPreds[`${uid}-${wk}-${mIdx}`] = sc;
            anyBulletinPredUsers.add(uid);
          }
        });
        if (chunk.length < step) keepFetching = false;
        else from += step;
      }
    }

    if (Object.keys(freshWeekPreds).length > 0) {
      setDirectPredsMap((prev) => ({ ...prev, ...freshWeekPreds }));
    }

    (autoPredictorsByWeek[wk] || []).forEach((uid) => {
      if (validAccountSet.has(uid)) anyBulletinPredUsers.add(uid);
    });

    const finalParticipantIds = Array.from(anyBulletinPredUsers);

    if (finalParticipantIds.length > 0) {
      const poolPayload = finalParticipantIds.map((uid) => ({
        week_num: wk,
        half_num: hf,
        user_id: uid,
        is_joker: false
      }));

      await supabase
        .from('etml_duel_pool')
        .upsert(poolPayload, { onConflict: 'week_num,half_num,user_id' });
    }

    if (shouldDrawNow && finalParticipantIds.length >= 1) {
      await supabase.rpc('ensure_etml_duel_draw', {
        p_week_num: wk,
        p_half_num: hf,
        p_ai_user_id: ETML_JOKER_ID
      });
    }

    await loadDuelDb();
  };

  useEffect(() => {
    loadDuelDb();

    const openHandler = () => {
      setIsArenaOpen(true);
      loadDuelDb();
    };
    window.addEventListener('etml-open-duel-arena', openHandler);

    const ch = supabase
      .channel('etml-duel-arena-sync-v9')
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
    if (duelWeeks.length === 0) return;
    ensureSeasonPredictionsLoaded(duelWeeks, standalone);
  }, [duelWeeks.join(','), standalone]);

  useEffect(() => {
    const ms = standalone || isArenaOpen ? 1_000 : 30_000;
    const tick = setInterval(() => setNowTs(Date.now()), ms);
    return () => clearInterval(tick);
  }, [standalone, isArenaOpen]);

  // Canlı oynanan veya sıradaki ilk tamamlanmamış düello haftasını bul
  const activeDuelTarget = useMemo((): { wk: number; hf: 1 | 2 } | null => {
    if (duelWeeks.length === 0) return null;

    for (const wk of duelWeeks) {
      for (const hf of getValidHalvesForWeek(wk)) {
        const clk = halfClockMap[`${wk}-${hf}`];
        if (clk?.isLive) return { wk, hf };
      }
    }

    for (const wk of duelWeeks) {
      for (const hf of getValidHalvesForWeek(wk)) {
        const hMatches = halvesByWeek[wk]?.[hf]?.matches || [];
        if (hMatches.length === 0) continue;
        const clk = halfClockMap[`${wk}-${hf}`];
        if (clk && !clk.isFinished && clk.phase !== 'IDLE') {
          return { wk, hf };
        }
      }
    }

    const lastWk = duelWeeks[duelWeeks.length - 1];
    const validHalves = getValidHalvesForWeek(lastWk);
    return { wk: lastWk, hf: validHalves[validHalves.length - 1] || 1 };
  }, [duelWeeks, halvesByWeek, halfClockMap]);

  useEffect(() => {
    if (!activeDuelTarget || userManualDuelPickRef.current) return;
    setSelectedWeek(activeDuelTarget.wk);
    setSelectedHalf(activeDuelTarget.hf);
  }, [activeDuelTarget?.wk, activeDuelTarget?.hf, isArenaOpen]);

  useEffect(() => {
    if (!dbReady || Object.keys(accountsMap).length === 0) return;

    duelWeeks.forEach((wk) => {
      getValidHalvesForWeek(wk).forEach((hf) => {
        const hObj = halvesByWeek[wk]?.[hf];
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
              await syncHalfPoolAndDraw(wk, hf, true, false);
            } catch {}
            setTimeout(() => {
              drawInFlightRef.current.delete(lockKey);
            }, 10_000);
          })();
        }
      });
    });
  }, [dbReady, nowTs, duelWeeks, halvesByWeek, duelMatches, accountsMap]);

  const handleAdminRedraw = async (wk: number, hf: 1 | 2) => {
    if (!isAdminUser || isHalfCancelled(wk, hf)) return;
    const duelWkNo = getDuelWeekNumber(wk, hf);
    const ok = window.confirm(
      `${duelWkNo}. Hafta (${wk}. Bülten • ${hf === 1 ? '1–12. Maç' : '13–24. Maç'}) için daha önce karşılaşmamış rakiplerle kura yeniden çekilsin mi?`
    );
    if (!ok) return;

    setBusyAction(true);
    try {
      await syncHalfPoolAndDraw(wk, hf, true, true);
    } catch {}
    setBusyAction(false);
  };

  const computedDuels = useMemo(() => {
    return duelMatches
      .filter(
        (dm) =>
          dm.week_num >= DUEL_START_WEEK &&
          dm.week_num <= DUEL_SEASON_END_WEEK &&
          !isHalfCancelled(dm.week_num, dm.half_num)
      )
      .map((dm) => {
        const hf = dm.half_num as 1 | 2;
        const hObj = halvesByWeek[dm.week_num]?.[hf];
        const hMatches = hObj?.matches || [];
        const firstKickMs = hObj?.firstKickoffMs || 0;
        const halfKickoffReached = firstKickMs > 0 && nowTs >= firstKickMs;
        const clock = halfClockMap[`${dm.week_num}-${hf}`];
        const duelWeekNo = getDuelWeekNumber(dm.week_num, hf);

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

        const isDuelFinished =
          Boolean(clock?.isFinished) ||
          (halfKickoffReached && validTotal > 0 && finCount === validTotal);
        const isDuelLive =
          !isDuelFinished &&
          (Boolean(clock?.isLive) || (halfKickoffReached && (liveCount > 0 || finCount > 0)));

        return {
          ...dm,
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
    halvesByWeek,
    halfClockMap,
    mergedPredsMap,
    consensusScoreByMatchKey,
    liveMap,
    officialMatchMap,
    nowTs
  ]);

  // Sezon İlerleme & O An Oynanan Canlı Düello Haftası Özeti
  const seasonProgress = useMemo(() => {
    const finishedHalfKeys = new Set<string>();
    const liveHalfList: {
      key: string;
      wk: number;
      hf: 1 | 2;
      duelWeekNo: number;
      clock: DuelVirtualClock;
    }[] = [];
    const seenLive = new Set<string>();

    computedDuels.forEach((d) => {
      const hk = `${d.week_num}-${d.half_num}`;
      if (d.isDuelFinished) {
        finishedHalfKeys.add(hk);
      } else if (d.isDuelLive && !seenLive.has(hk) && d.clock) {
        seenLive.add(hk);
        liveHalfList.push({
          key: hk,
          wk: d.week_num,
          hf: d.half_num as 1 | 2,
          duelWeekNo: d.duelWeekNo,
          clock: d.clock
        });
      }
    });

    // Kura henüz çekilmemiş olsa bile maçları başlamış bir devre varsa saatini yakala
    if (liveHalfList.length === 0) {
      duelWeeks.forEach((wk) => {
        getValidHalvesForWeek(wk).forEach((hf) => {
          const hk = `${wk}-${hf}`;
          const clk = halfClockMap[hk];
          if (clk?.isLive && !seenLive.has(hk)) {
            seenLive.add(hk);
            liveHalfList.push({
              key: hk,
              wk,
              hf,
              duelWeekNo: getDuelWeekNumber(wk, hf),
              clock: clk
            });
          }
        });
      });
    }

    liveHalfList.sort((a, b) => a.duelWeekNo - b.duelWeekNo);

    const isSeasonCompleted =
      finishedHalfKeys.size >= totalSeasonPlannedMatches &&
      computedDuels.some((d) => d.week_num === DUEL_SEASON_END_WEEK && d.isDuelFinished);

    return {
      finishedRounds: finishedHalfKeys.size,
      liveHalfList,
      primaryLiveHalf: liveHalfList[0] || null,
      isSeasonCompleted
    };
  }, [computedDuels, duelWeeks, halfClockMap, totalSeasonPlannedMatches]);

  // TEK GENEL DÜELLO PUAN DURUMU (CANLI MAÇLAR VE CANLI SKOR İLE)
  const duelStandings = useMemo(() => {
    const table: Record<
      string,
      {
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
    > = {};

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

    duelWeeks.forEach((wk) => {
      (autoPredictorsByWeek[wk] || []).forEach((uid) => ensureRow(uid));
      poolRows
        .filter((p) => p.week_num === wk && !isHalfCancelled(p.week_num, p.half_num))
        .forEach((p) => ensureRow(p.user_id));
    });
    computedDuels.forEach((d) => {
      ensureRow(d.home_user_id);
      ensureRow(d.away_user_id);
    });

    computedDuels.forEach((d) => {
      if (!d.isDuelFinished && !d.isDuelLive) return;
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
      return x.rawName.localeCompare(y.rawName, 'tr');
    });
  }, [computedDuels, duelWeeks, autoPredictorsByWeek, poolRows, accountsMap]);

  const myFeaturedDuel = useMemo(() => {
    if (!activePlayerId) return null;
    const mine = computedDuels
      .filter((d) => d.home_user_id === activePlayerId || d.away_user_id === activePlayerId)
      .sort((a, b) => a.week_num - b.week_num || a.half_num - b.half_num);

    return (
      mine.find((d) => d.isDuelLive) ||
      (activeDuelTarget
        ? mine.find(
            (d) => d.week_num === activeDuelTarget.wk && d.half_num === activeDuelTarget.hf
          )
        : null) ||
      mine.find((d) => !d.isDuelFinished) ||
      mine[mine.length - 1] ||
      null
    );
  }, [computedDuels, activePlayerId, activeDuelTarget]);

  const validHalvesForSelectedWeek = getValidHalvesForWeek(selectedWeek);
  const safeHalf: 1 | 2 = isHalfCancelled(selectedWeek, selectedHalf)
    ? validHalvesForSelectedWeek[0] || 2
    : selectedHalf;

  const selectedDuelWeekNo = getDuelWeekNumber(selectedWeek, safeHalf);
  const selectedMatchRangeLabel = safeHalf === 1 ? '1–12. Maç' : '13–24. Maç';
  const curHalfKey = `${selectedWeek}-${safeHalf}`;
  const curHalfClock = halfClockMap[curHalfKey];

  const curHalfObj = halvesByWeek[selectedWeek]?.[safeHalf];
  const curAutoPredictors = autoPredictorsByWeek[selectedWeek] || [];
  const curDbPool = poolRows.filter(
    (p) => p.week_num === selectedWeek && p.half_num === safeHalf && !isEtmlJoker(p.user_id)
  );

  const effectivePoolIds = useMemo(() => {
    const s = new Set<string>(curAutoPredictors);
    curDbPool.forEach((p) => {
      if (p.user_id && p.user_id.toLowerCase() !== 'mankoman' && !isEtmlJoker(p.user_id)) {
        s.add(p.user_id);
      }
    });
    return Array.from(s).sort((a, b) =>
      String(accountsMap[a]?.name || a).localeCompare(
        String(accountsMap[b]?.name || b),
        'tr'
      )
    );
  }, [curAutoPredictors, curDbPool, accountsMap]);

  const curDuels = computedDuels
    .filter((d) => d.week_num === selectedWeek && d.half_num === safeHalf)
    .sort((a, b) => {
      const aMine =
        a.home_user_id === activePlayerId || a.away_user_id === activePlayerId ? 0 : 1;
      const bMine =
        b.home_user_id === activePlayerId || b.away_user_id === activePlayerId ? 0 : 1;
      if (aMine !== bMine) return aMine - bMine;
      return a.slot_no - b.slot_no;
    });

  const isCurHalfOpen = Boolean(
    curHalfObj && curHalfObj.matches.length >= 2 && curHalfObj.lockMs > nowTs
  );
  const amIInCurPool = Boolean(activePlayerId && effectivePoolIds.includes(activePlayerId));
  const amIInCurDuels = Boolean(
    activePlayerId &&
      curDuels.some(
        (d) => d.home_user_id === activePlayerId || d.away_user_id === activePlayerId
      )
  );

  const myCurrentSelectedDuel = useMemo(() => {
    if (!activePlayerId) return null;
    return (
      curDuels.find(
        (d) => d.home_user_id === activePlayerId || d.away_user_id === activePlayerId
      ) || null
    );
  }, [curDuels, activePlayerId]);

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
              0% { background-position: 0% 50%; transform: scale(0.995); }
              50% { background-position: 100% 50%; transform: scale(1.005); }
              100% { background-position: 0% 50%; transform: scale(0.995); }
            }
            .etml-duel-ft-banner {
              background-size: 220% 220%;
              animation: etmlDuelFtSweep 3.2s ease-in-out infinite;
            }
          `
        }}
      />

      {/* 1) CANLI EKRAN ÜSTÜ KOMPAKT DÜELLO SKORBORDU ŞERİDİ */}
      {!standalone && (
        <div
          onClick={() => {
            userManualDuelPickRef.current = false;
            if (activeDuelTarget) {
              setSelectedWeek(activeDuelTarget.wk);
              setSelectedHalf(activeDuelTarget.hf);
            }
            setExpandedDuelId(null);
            setIsArenaOpen(true);
          }}
          className={`rounded-xl border ${ui.cardBg} px-2.5 sm:px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${ui.rowHover}`}
        >
          {myFeaturedDuel ? (
            (() => {
              const hAcc = accountsMap[myFeaturedDuel.home_user_id];
              const aAcc = accountsMap[myFeaturedDuel.away_user_id];

              return (
                <>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10.5px] font-black uppercase tracking-tight">
                      ⚔️ {myFeaturedDuel.duelWeekNo}.H
                    </span>
                    {renderClockPill(myFeaturedDuel.clock, true)}
                  </div>

                  <div className="flex-1 min-w-0 flex items-center justify-center gap-1.5 tabular-nums">
                    <span className="flex-1 min-w-0 text-[11.5px] sm:text-xs font-bold truncate text-right">
                      {cleanPlayerName(
                        hAcc?.name || myFeaturedDuel.home_user_id,
                        nameCaseMode,
                        myFeaturedDuel.home_user_id
                      )}
                    </span>
                    {renderParticipantCrest(myFeaturedDuel.home_user_id, 'w-4 h-4')}
                    <span className="px-2 py-0.5 rounded-md bg-[#00985f] text-white text-[11px] font-black shrink-0">
                      {myFeaturedDuel.homeGoals} - {myFeaturedDuel.awayGoals}
                    </span>
                    {renderParticipantCrest(myFeaturedDuel.away_user_id, 'w-4 h-4')}
                    <span className="flex-1 min-w-0 text-[11.5px] sm:text-xs font-bold truncate text-left">
                      {cleanPlayerName(
                        aAcc?.name || myFeaturedDuel.away_user_id,
                        nameCaseMode,
                        myFeaturedDuel.away_user_id
                      )}
                    </span>
                  </div>

                  <span
                    className={`text-[10.5px] font-extrabold shrink-0 ${
                      isLight ? 'text-[#008a52]' : 'text-[#26d07c]'
                    }`}
                  >
                    Puan →
                  </span>
                </>
              );
            })()
          ) : (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-sm">⚔️</span>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold truncate">
                    ETML Düello Ligi ({selectedDuelWeekNo}. Hafta • {selectedWeek}. Bülten)
                  </div>
                  <div className={`text-[10.5px] font-semibold truncate ${ui.muted}`}>
                    22 bültenlik tek devreli lig • Herkes birbiriyle 1 kez karşılaşır
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#00985f] text-white text-[11px] font-extrabold shrink-0">
                Aç →
              </span>
            </>
          )}
        </div>
      )}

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
                {seasonProgress.primaryLiveHalf &&
                  renderClockPill(seasonProgress.primaryLiveHalf.clock, true)}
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

            {/* SEKMELER */}
            <div
              className={`shrink-0 px-2.5 sm:px-3.5 py-2 border-b ${ui.divider} ${ui.headerBg} flex items-center gap-1.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
            >
              {(
                [
                  { id: 'FIXTURES', label: 'Fikstür & Havuz' },
                  { id: 'STANDINGS', label: 'Düello Puan Durumu' },
                  { id: 'RULES', label: 'Kurallar (22 Bülten)' }
                ] as const
              ).map((tb) => (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setArenaTab(tb.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer ${
                    arenaTab === tb.id ? ui.pillActive : ui.pillIdle
                  }`}
                >
                  {tb.label}
                </button>
              ))}
            </div>

            {/* KAYDIRILABİLİR ANA ALAN */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-1.5 sm:px-4 py-2.5 sm:py-4 pb-20 space-y-2.5 text-xs">
              {/* ================= SEKME 1: FİKSTÜR & HAVUZ ================= */}
              {arenaTab === 'FIXTURES' && (
                <>
                  <div className={`rounded-2xl border ${ui.cardBg} p-2.5 flex flex-col gap-2`}>
                    {/* 1. SATIR: SEZON & BÜLTEN SEÇİCİ */}
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <span className={`text-[10.5px] font-extrabold ${ui.muted}`}>
                        🏆 1. Sezon ({DUEL_SEASON_LENGTH} Bülten: {DUEL_START_WEEK}–{DUEL_SEASON_END_WEEK})
                      </span>
                      <span className="text-[10.5px] font-black text-[#26d07c] tabular-nums">
                        {selectedDuelWeekNo}. Hafta / {totalSeasonPlannedMatches}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {duelWeeks.map((wk) => {
                        const validH = getValidHalvesForWeek(wk);
                        const w1 = getDuelWeekNumber(wk, validH[0] || 1);
                        const w2 =
                          validH.length > 1 ? getDuelWeekNumber(wk, validH[1]) : null;
                        return (
                          <button
                            key={`dwk-${wk}`}
                            type="button"
                            onClick={() => {
                              userManualDuelPickRef.current = true;
                              setSelectedWeek(wk);
                              setSelectedHalf(validH[0] || 1);
                              setExpandedDuelId(null);
                            }}
                            className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                              selectedWeek === wk ? ui.pillActive : ui.pillIdle
                            }`}
                          >
                            {wk}. Bülten{' '}
                            <span className="opacity-75 text-[10.5px]">
                              ({w2 ? `${w1}-${w2}.H` : `${w1}.H`})
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* 2. SATIR: ARDIŞIK HAFTA SEÇİCİ (1. Hafta 1-12. Maç | 2. Hafta 13-24. Maç ...) */}
                    <div
                      className={`grid ${
                        validHalvesForSelectedWeek.length > 1 ? 'grid-cols-2' : 'grid-cols-1'
                      } gap-1 rounded-xl p-1 border ${ui.divider} ${ui.subBg}`}
                    >
                      {validHalvesForSelectedWeek.map((hf) => {
                        const dWkNo = getDuelWeekNumber(selectedWeek, hf);
                        const rangeTxt = hf === 1 ? '1–12. Maç' : '13–24. Maç';
                        const hClk = halfClockMap[`${selectedWeek}-${hf}`];
                        const isSel = safeHalf === hf;

                        return (
                          <button
                            key={`dhf-${hf}`}
                            type="button"
                            onClick={() => {
                              userManualDuelPickRef.current = true;
                              setSelectedHalf(hf);
                              setExpandedDuelId(null);
                            }}
                            className={`py-2 px-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                              isSel ? 'bg-[#00985f] text-white shadow-sm' : ui.muted
                            }`}
                          >
                            <span>
                              {dWkNo}. Hafta ({rangeTxt})
                            </span>
                            {hClk?.isLive && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9.5px] font-black tabular-nums ${
                                  isSel
                                    ? 'bg-black/30 text-white'
                                    : 'bg-[#00985f] text-white'
                                }`}
                              >
                                {hClk.shortBadge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* CANLI MAÇ SAATİ VE 0' - 45' - 90' İLERLEME BARI (AKTİF OYNANAN HAFTADA) */}
                  {curHalfClock && curHalfClock.isLive && (
                    <div
                      className={`rounded-2xl border ${
                        curHalfClock.phase === 'HT_BREAK'
                          ? 'border-amber-400/60 bg-amber-500/10'
                          : curHalfClock.isStoppage
                          ? 'border-rose-500/65 bg-rose-500/10'
                          : 'border-[#00985f]/65 bg-[#00985f]/10'
                      } p-3 flex flex-col gap-2`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm">⏱</span>
                          <div className="min-w-0">
                            <div className="text-xs font-black truncate">
                              {selectedDuelWeekNo}. Hafta Canlı Oynanıyor ({selectedMatchRangeLabel})
                            </div>
                            <div className={`text-[10.5px] font-bold ${ui.muted}`}>
                              {curHalfClock.phase === 'HT_BREAK'
                                ? 'İlk 6 maç tamamlandı • İkinci yarı maçları bekleniyor'
                                : curHalfClock.isStoppage
                                ? 'Uzatma dakikaları oynanıyor!'
                                : curHalfClock.phase === 'FIRST_HALF'
                                ? 'İlk yarı müsabakaları devam ediyor'
                                : 'İkinci yarı müsabakaları devam ediyor'}
                            </div>
                          </div>
                        </div>
                        {renderClockPill(curHalfClock, false)}
                      </div>

                      <div className="flex flex-col gap-1">
                        <div className={`relative w-full h-2 rounded-full ${ui.subBg} overflow-hidden`}>
                          <div
                            className="absolute left-1/2 top-0 bottom-0 w-[2px] bg-white/40 z-10"
                            title="45' Devre Çizgisi"
                          />
                          <div
                            style={{ width: `${curHalfClock.progressPct}%` }}
                            className={`h-full transition-all duration-700 ${
                              curHalfClock.phase === 'HT_BREAK'
                                ? 'bg-amber-400'
                                : curHalfClock.isStoppage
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

                  {/* 90' BİTİŞ DÜDÜĞÜ KUTLAMA ANİMASYONU KARTI */}
                  {curDuels.length > 0 && curHalfClock?.isFinished && (
                    <div
                      className={`etml-duel-ft-banner rounded-2xl border ${
                        celebratingHalfKey === curHalfKey
                          ? 'border-amber-400 ring-2 ring-amber-400/45 bg-gradient-to-r from-[#063322] via-[#134e35] to-[#422c06] text-white'
                          : 'border-[#16a34a]/55 bg-gradient-to-r from-[#00985f]/15 via-amber-500/10 to-[#00985f]/15'
                      } p-3 flex items-center justify-between gap-2.5 shadow-md`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xl animate-bounce shrink-0">🏁</span>
                        <div className="min-w-0">
                          <div className="text-xs font-black tracking-tight flex items-center gap-1.5 flex-wrap">
                            <span>
                              {selectedDuelWeekNo}. HAFTA SONA ERDİ (90&apos; MAÇ SONUCU)
                            </span>
                          </div>
                          <div className="text-[11px] font-bold opacity-90 truncate mt-0.5">
                            {myCurrentSelectedDuel
                              ? (() => {
                                  const amHome =
                                    myCurrentSelectedDuel.home_user_id === activePlayerId;
                                  const myG = amHome
                                    ? myCurrentSelectedDuel.homeGoals
                                    : myCurrentSelectedDuel.awayGoals;
                                  const opG = amHome
                                    ? myCurrentSelectedDuel.awayGoals
                                    : myCurrentSelectedDuel.homeGoals;
                                  if (myG > opG) {
                                    return `🎉 Tebrikler! Düellonu ${myG}-${opG} kazandın (+3 Puan yazıldı)`;
                                  }
                                  if (myG === opG) {
                                    return `🤝 Düellon ${myG}-${opG} berabere tamamlandı (+1 Puan yazıldı)`;
                                  }
                                  return `12 maç tamamlandı • Düello sonucu: ${myG}-${opG}`;
                                })()
                              : '12 müsabakanın tamamı sonuçlandı ve puanlar tabloya tescil edildi.'}
                          </div>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-amber-500 text-slate-950 text-[10.5px] font-black shrink-0 shadow">
                        90&apos; FT
                      </span>
                    </div>
                  )}

                  {activePlayerId && curHalfObj && curHalfObj.matches.length >= 2 && (
                    <div>
                      {curDuels.length > 0 ? (
                        amIInCurDuels && !curHalfClock?.isFinished ? (
                          <div
                            className={`px-3 py-2 rounded-xl border border-[#16a34a]/60 bg-[#00985f]/10 font-extrabold ${
                              isLight ? 'text-[#008a52]' : 'text-[#26d07c]'
                            }`}
                          >
                            ✓ {selectedDuelWeekNo}. Hafta ({selectedMatchRangeLabel}) düello
                            eşleşmendesin.
                          </div>
                        ) : null
                      ) : isCurHalfOpen ? (
                        amIInCurPool ? (
                          <div
                            className={`px-3 py-2 rounded-xl border border-[#16a34a]/60 bg-[#00985f]/10 font-extrabold ${
                              isLight ? 'text-[#008a52]' : 'text-[#26d07c]'
                            }`}
                          >
                            ✓ Havuzdasın • {safeHalf === 1 ? '1. Maça' : '13. Maça'} 1 dk kala (
                            {formatLockClock(curHalfObj.lockMs)}) daha önce karşılaşmadığın bir
                            rakiple otomatik kura çekilir.
                          </div>
                        ) : (
                          <div
                            className={`px-3 py-2 rounded-xl border ${ui.cardBg} font-bold ${ui.muted}`}
                          >
                            ℹ️ {selectedWeek}. Bültende en az 1 maça tahmin girdiğin an otomatik
                            olarak {selectedDuelWeekNo}. Hafta havuzuna dahil olursun.
                          </div>
                        )
                      ) : null}
                    </div>
                  )}

                  {!curHalfObj || curHalfObj.matches.length < 2 ? (
                    <div
                      className={`rounded-2xl border ${ui.cardBg} p-8 text-center font-bold ${ui.muted}`}
                    >
                      {selectedDuelWeekNo}. Hafta ({selectedMatchRangeLabel}) henüz yüklenmedi.
                    </div>
                  ) : curDuels.length === 0 ? (
                    <div className={`rounded-2xl border ${ui.cardBg} p-3.5 flex flex-col gap-3`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-black">
                            {selectedDuelWeekNo}. Hafta ({selectedMatchRangeLabel}) Kura Havuzu
                          </div>
                          <div className={`text-[11px] font-semibold mt-0.5 ${ui.muted}`}>
                            {isCurHalfOpen
                              ? `${
                                  safeHalf === 1 ? '1. Maça' : '13. Maça'
                                } 1 dk kala (${formatLockClock(
                                  curHalfObj.lockMs
                                )}) sezon boyunca karşılaşmamış rakiplerle otomatik kura çekilir`
                              : 'Otomatik kura çekiliyor...'}
                          </div>
                        </div>

                        {isCurHalfOpen && (
                          <span className="px-3 py-1 rounded-full bg-[#00985f]/15 text-[#008a52] dark:text-[#26d07c] text-xs font-black tabular-nums">
                            ⏱ {formatRemaining(curHalfObj.lockMs - nowTs)}
                          </span>
                        )}
                      </div>

                      <div className={`pt-2 border-t ${ui.divider}`}>
                        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                          <span className={`text-[11px] font-extrabold uppercase ${ui.muted}`}>
                            Yarışmaya Dahil Olanlar ({effectivePoolIds.length} Kişi)
                          </span>
                          {effectivePoolIds.length % 2 === 1 && (
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-[#26d07c]">
                              <EtmlLeagueCrest sizeClass="w-3.5 h-3.5" />
                              <span>Tek kalırsa ETML Ligi (Ortak Akıl) tamamlar</span>
                            </span>
                          )}
                        </div>

                        {effectivePoolIds.length === 0 ? (
                          <div className={`py-4 text-center font-semibold ${ui.muted}`}>
                            Bu bültene henüz tahmin giren yarışmacı bulunmuyor.
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {effectivePoolIds.map((uid) => {
                              const acc = accountsMap[uid];
                              const isMe = uid === activePlayerId;
                              return (
                                <span
                                  key={`pool-${uid}`}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold ${
                                    isMe
                                      ? 'border-[#00985f] bg-[#00985f]/15'
                                      : `${ui.subBg} ${ui.divider}`
                                  }`}
                                >
                                  {renderParticipantCrest(uid, 'w-4 h-4')}
                                  <span>{cleanPlayerName(acc?.name || uid, nameCaseMode, uid)}</span>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {isAdminUser && effectivePoolIds.length >= 1 && (
                        <div
                          className={`mt-1 pt-2.5 border-t ${ui.divider} flex flex-wrap items-center justify-between gap-2`}
                        >
                          <span className={`text-[10.5px] font-extrabold ${ui.muted}`}>
                            🛡️ Admin (Önder Aslan):
                          </span>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleAdminRedraw(selectedWeek, safeHalf)}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-[10.5px] font-extrabold cursor-pointer"
                          >
                            {busyAction
                              ? 'Çekiliyor...'
                              : `🎲 Tüm ${effectivePoolIds.length} Kişiyle Kurayı Şimdi Çek`}
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      <div className="px-1 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-extrabold text-xs">
                          {selectedDuelWeekNo}. Hafta ({selectedMatchRangeLabel}) • {curDuels.length}{' '}
                          Maç
                        </span>
                        <div className="flex items-center gap-2">
                          <span className={`text-[11px] font-bold tabular-nums ${ui.muted}`}>
                            Müsabaka: {curDuels[0]?.finCount || 0}/{curDuels[0]?.validTotal || 12}
                          </span>
                          {isAdminUser && (
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => handleAdminRedraw(selectedWeek, safeHalf)}
                              className={`px-2 py-0.5 rounded border ${ui.divider} ${ui.subBg} text-[10px] font-bold cursor-pointer`}
                            >
                              🔄 Yenile
                            </button>
                          )}
                        </div>
                      </div>

                      {curDuels.map((d) => {
                        const isMine =
                          d.home_user_id === activePlayerId || d.away_user_id === activePlayerId;
                        const hAcc = accountsMap[d.home_user_id];
                        const aAcc = accountsMap[d.away_user_id];
                        const homeIsJoker = isEtmlJoker(d.home_user_id);
                        const awayIsJoker = isEtmlJoker(d.away_user_id);
                        const isOpen = expandedDuelId === d.id;
                        const homeWon = d.isDuelFinished && d.homeGoals > d.awayGoals;
                        const awayWon = d.isDuelFinished && d.awayGoals > d.homeGoals;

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
                                    #{d.slot_no}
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

                              <div className="text-right tabular-nums">
                                {(d.isDuelFinished || d.isDuelLive) && (
                                  <span
                                    className={`text-[9.5px] sm:text-[10.5px] font-black ${
                                      d.isDuelLive
                                        ? isLight
                                          ? 'text-[#008a52]'
                                          : 'text-[#26d07c]'
                                        : ui.muted
                                    }`}
                                  >
                                    {d.homeGoals > d.awayGoals
                                      ? '+3 / 0'
                                      : d.homeGoals < d.awayGoals
                                      ? '0 / +3'
                                      : '+1/+1'}
                                  </span>
                                )}
                              </div>
                            </div>

                            {isOpen && (
                              <div
                                className={`px-2.5 py-2.5 border-t ${ui.divider} ${ui.subBg} flex flex-col gap-1.5`}
                              >
                                {(homeIsJoker || awayIsJoker) && (
                                  <div className="px-2.5 py-1.5 rounded-lg border border-[#16a34a]/45 bg-[#00985f]/10 text-[10.5px] font-bold flex items-center gap-1.5">
                                    <EtmlLeagueCrest sizeClass="w-4 h-4" />
                                    <span>
                                      <strong>ETML Ligi (Ortak Akıl):</strong> Her maçta gerçek
                                      yarışmacıların en çok oynadığı ortak skor baz alınır.
                                    </span>
                                  </div>
                                )}

                                <div
                                  className={`text-[10.5px] font-bold flex justify-between ${ui.muted}`}
                                >
                                  <span>{homeIsJoker ? 'Ortak Akıl' : 'Ev Tahmini'}</span>
                                  <span>
                                    {d.duelWeekNo}. Hafta ({selectedMatchRangeLabel}) Detayı
                                  </span>
                                  <span>{awayIsJoker ? 'Ortak Akıl' : 'Dep Tahmini'}</span>
                                </div>

                                {d.breakdown.map((b) => (
                                  <div
                                    key={`bd-${d.id}-${b.match.id}`}
                                    className={`px-2 py-1.5 rounded-lg border ${ui.cardBg} grid grid-cols-[46px_minmax(0,1fr)_46px] items-center gap-1.5 tabular-nums text-[11px]`}
                                  >
                                    <div className="flex items-center justify-start">
                                      <span
                                        title={
                                          homeIsJoker && b.homePred !== '🔒'
                                            ? `Ligin Ortak Aklı (${b.consensusVotes} yarışmacının ortak tercihi)`
                                            : undefined
                                        }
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
                                        title={
                                          awayIsJoker && b.awayPred !== '🔒'
                                            ? `Ligin Ortak Aklı (${b.consensusVotes} yarışmacının ortak tercihi)`
                                            : undefined
                                        }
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

              {/* ================= SEKME 2: DÜELLO PUAN DURUMU (TEK GENEL TABLO + CANLI) ================= */}
              {arenaTab === 'STANDINGS' && (() => {
                const liveRound = seasonProgress.primaryLiveHalf;
                const hasAnyLiveInTable =
                  Boolean(liveRound) || duelStandings.some((r) => r.hasLiveNow);

                return (
                  <>
                    {/* ÜST SEZON & CANLI MAÇ DAKİKASI KARTI */}
                    <div className={`rounded-2xl border ${ui.cardBg} p-3 flex flex-col gap-2.5`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm">🏆</span>
                          <span className="text-xs sm:text-[13px] font-black">
                            Düello Puan Durumu • 1. Sezon ({DUEL_SEASON_LENGTH} Bülten)
                          </span>
                        </div>
                        <span className={`text-[11px] font-extrabold tabular-nums ${ui.muted}`}>
                          Tamamlanan: {seasonProgress.finishedRounds} / {totalSeasonPlannedMatches}{' '}
                          Hafta
                        </span>
                      </div>

                      {liveRound ? (
                        <div
                          className={`rounded-xl border ${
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
                                CANLI • {liveRound.duelWeekNo}. Hafta (
                                {liveRound.hf === 1 ? '1–12. Maç' : '13–24. Maç'})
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
                        <div className={`w-full h-1.5 rounded-full ${ui.subBg} overflow-hidden`}>
                          <div
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(
                                  (seasonProgress.finishedRounds /
                                    Math.max(1, totalSeasonPlannedMatches)) *
                                    100
                                )
                              )}%`
                            }}
                            className="h-full bg-[#00985f] transition-all"
                          />
                        </div>
                      )}

                      {seasonProgress.isSeasonCompleted && duelStandings[0] && (
                        <div className="etml-duel-ft-banner mt-0.5 p-2.5 rounded-xl border border-amber-400/70 bg-gradient-to-r from-amber-500/20 via-[#00985f]/20 to-amber-500/20 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-lg">👑</span>
                            <div className="min-w-0">
                              <div className="text-[10px] font-black uppercase text-amber-500">
                                22 Bülten Sonu 1. Sezon Düello Şampiyonu
                              </div>
                              <div className="text-sm font-black truncate">
                                {cleanPlayerName(
                                  duelStandings[0].rawName,
                                  nameCaseMode,
                                  duelStandings[0].userId
                                )}
                              </div>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-black tabular-nums shrink-0">
                            {duelStandings[0].pts} Puan
                          </span>
                        </div>
                      )}
                    </div>

                    {/* TEK GENEL PUAN DURUMU TABLOSU (AKTİF MAÇ VARKEN 'C' CANLI SÜTUNU AÇILIR) */}
                    <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                      {duelStandings.length === 0 ? (
                        <div className={`p-8 text-center font-bold ${ui.muted}`}>
                          Henüz düello puan durumu oluşmadı.
                        </div>
                      ) : (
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

                              return (
                                <tr
                                  key={`dst-${r.userId}`}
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
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </>
                );
              })()}

              {/* ================= SEKME 3: KURALLAR ================= */}
              {arenaTab === 'RULES' && (
                <div
                  className={`rounded-2xl border ${ui.cardBg} p-4 flex flex-col gap-3 leading-relaxed`}
                >
                  <div className="text-sm font-black flex items-center gap-2">
                    <EtmlLeagueCrest sizeClass="w-5 h-5" />
                    <span>ETML Otonom Düello Ligi Kuralları (22 Bültenlik Sezon)</span>
                  </div>
                  <div>
                    <strong>1. 22 Bültenlik Sezon &amp; Tek Devreli Lig Usulü:</strong> 1. Düello
                    Sezonu <strong>{DUEL_START_WEEK}. Bülten (1. Hafta)</strong> ile başlar ve{' '}
                    <strong>
                      {DUEL_SEASON_END_WEEK}. Bülten ({totalSeasonPlannedMatches}. Hafta)
                    </strong>{' '}
                    sonunda tamamlanır. Kura motoru sezon boyunca daha önce birbiriyle oynamamış
                    rakipleri eşleştirir; 22 bülten sonunda herkes birbirleriyle birer kez
                    karşılaşır ve zirvedeki yarışmacı <strong>Düello Ligi Şampiyonu</strong> olur.
                  </div>
                  <div>
                    <strong>2. Ardışık Düello Haftaları &amp; 90 Dakika Canlı Saat:</strong> Her
                    bültenin <strong>1–12. Maçları</strong> bir düello haftası,{' '}
                    <strong>13–24. Maçları</strong> bir sonraki düello haftasıdır (58. Bülten: 1–2.
                    Hafta, 59. Bülten: 3–4. Hafta, 60. Bülten: 5–6. Hafta, 61. Bülten: 7. Hafta...).
                    İlk maç başladığında düello saati <strong>1&apos;</strong> olarak başlar; ilk 6
                    maç sonunda devre arasına girer ve 12. maç bittiğinde <strong>90&apos; MS</strong>{' '}
                    olarak tescillenir.
                  </div>
                  <div>
                    <strong>3. En Az 1 Tahmin Yeterli:</strong> İlgili bültende en az 1 maça tahmin
                    girmiş olan tüm yarışmacılar kura havuzuna otomatik dahil edilir.
                  </div>
                  <div>
                    <strong>4. ETML Ligi (Ortak Akıl):</strong> Havuz tek sayı kalırsa açıkta kalan
                    yarışmacıya sistem <strong>ETML Ligi</strong>&apos;ni rakip atar. ETML Ligi her
                    maçta gerçek yarışmacıların en çok oynadığı popüler skoru (Ortak Akıl) baz alır
                    ve puan durumunda sıralama işgal etmez.
                  </div>
                  <div>
                    <strong>5. Gol ve Puanlama:</strong> 12 maçlık haftada yakalanan her tam skor{' '}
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