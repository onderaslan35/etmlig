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

const DUEL_START_WEEK = 58;
export const ETML_JOKER_ID = 'ETML_LIGI_JOKER';

// ÖZEL KURAL: 61. Haftanın İlk 12 maçı (61-1) iptaldir; yalnızca İkinci 12 (61-2) oynanır ve sayılır
const CANCELLED_DUEL_HALVES = new Set<string>(['61-1']);

function isHalfCancelled(weekNum: number, halfNum: number): boolean {
  return CANCELLED_DUEL_HALVES.has(`${weekNum}-${halfNum}`);
}

function getValidHalvesForWeek(weekNum: number): (1 | 2)[] {
  return ([1, 2] as const).filter((hf) => !isHalfCancelled(weekNum, hf));
}

function isEtmlJoker(userId?: string | null): boolean {
  return String(userId || '').trim() === ETML_JOKER_ID;
}

// ETML LİGİ (ORTAK AKIL) ÖZEL KALKAN ARMASI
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
  const [dbReady, setDbReady] = useState<boolean>(false);
  const [busyAction, setBusyAction] = useState<boolean>(false);

  const [selectedWeek, setSelectedWeek] = useState<number>(DUEL_START_WEEK);
  const [selectedHalf, setSelectedHalf] = useState<1 | 2>(1);
  const [standingsScope, setStandingsScope] = useState<'ALL' | number>('ALL');
  const [expandedDuelId, setExpandedDuelId] = useState<number | null>(null);

  const [nowTs, setNowTs] = useState<number>(Date.now());
  const drawInFlightRef = useRef<Set<string>>(new Set());
  const poolPreSyncRef = useRef<Record<string, number>>({});
  const userManualDuelPickRef = useRef<boolean>(false);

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
        bulletinMatches
          .filter((m) => Number(m.week_num) >= DUEL_START_WEEK)
          .map((m) => Number(m.week_num))
      )
    ).sort((a, b) => a - b);
    return wks.length > 0 ? wks : [DUEL_START_WEEK];
  }, [bulletinMatches]);

  useEffect(() => {
    if (isHalfCancelled(selectedWeek, selectedHalf)) {
      const valid = getValidHalvesForWeek(selectedWeek);
      if (valid.length > 0) setSelectedHalf(valid[0]);
    }
  }, [selectedWeek, selectedHalf]);

  const halvesByWeek = useMemo(() => {
    const map: Record<
      number,
      {
        1: { matches: DuelBulletinMatch[]; firstKickoffMs: number; lockMs: number };
        2: { matches: DuelBulletinMatch[]; firstKickoffMs: number; lockMs: number };
      }
    > = {};

    duelWeeks.forEach((wk) => {
      const wMatches = bulletinMatches
        .filter((m) => Number(m.week_num) === wk)
        .sort((a, b) => {
          if (wk === 61) return a.id - b.id;
          const tA = getMatchTimeMs(a.date, a.time) || 0;
          const tB = getMatchTimeMs(b.date, b.time) || 0;
          if (tA !== tB) return tA - tB;
          return a.id - b.id;
        });

      const h1 = isHalfCancelled(wk, 1)
        ? []
        : wk === 61
        ? wMatches.filter((m) => m.id <= 12)
        : wMatches.slice(0, 12);

      const h2 = isHalfCancelled(wk, 2)
        ? []
        : wk === 61
        ? wMatches
            .filter((m) => m.id >= 13)
            .sort((a, b) => {
              const tA = getMatchTimeMs(a.date, b.time ? a.time : '00:00') || 0;
              const tB = getMatchTimeMs(b.date, b.time) || 0;
              return tA !== tB ? tA - tB : a.id - b.id;
            })
        : wMatches.slice(12, 24);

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
  }, [bulletinMatches, duelWeeks]);

  // Tüm gerçek yarışmacılar ("Yapay Zeka" adlı gerçek yarışmacımız da %100 dahildir!)
  const autoPredictorsByWeek = useMemo(() => {
    const res: Record<number, string[]> = {};
    const validAccountIds = Object.keys(accountsMap).filter(
      (uid) => uid.toLowerCase() !== 'mankoman' && !isEtmlJoker(uid)
    );

    duelWeeks.forEach((wk) => {
      const wMatches = bulletinMatches.filter((m) => Number(m.week_num) === wk);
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
  }, [duelWeeks, bulletinMatches, accountsMap, mergedPredsMap]);

  // ETML LİGİ "ORTAK AKIL" SKOR MOTORU:
  // Her maç için gerçek yarışmacıların en çok oynadığı (mod / konsensüs) skoru hesaplar
  const consensusScoreByMatchKey = useMemo(() => {
    const map: Record<string, { score: string; votes: number; total: number }> = {};
    const realPlayerIds = Object.keys(accountsMap).filter(
      (uid) => uid.toLowerCase() !== 'mankoman' && !isEtmlJoker(uid)
    );

    bulletinMatches.forEach((m) => {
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

      // En çok oynanan skor kazanır; eşitlik halinde daha düşük toplam gol (gerçekçi futbol skoru) önceliklidir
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
  }, [bulletinMatches, accountsMap, mergedPredsMap]);

  const evalMatchResult = (m: DuelBulletinMatch, currentClockMs: number) => {
    const kMs = getMatchTimeMs(m.date, m.time) || 0;
    if (kMs > 0 && currentClockMs < kMs) {
      return {
        isFin: false,
        isLive: false,
        isPostponed: false,
        hasScore: false,
        hScore: '-',
        aScore: '-'
      };
    }

    const uid = String(getUniqueMatchId(m.week_num, m.id));
    const off = officialMatchMap[uid];
    const lv = liveMap[uid];
    const lvSt = String(lv?.status || '');

    if (off?.status === 'POSTPONED' || lvSt === 'POSTPONED') {
      return {
        isFin: false,
        isLive: false,
        isPostponed: true,
        hasScore: false,
        hScore: '-',
        aScore: '-'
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
        aScore: a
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
        aScore: a
      };
    }

    if (['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'BT'].includes(lvSt)) {
      const h = String(lv?.home_score ?? '0');
      const a = String(lv?.away_score ?? '0');
      return {
        isFin: false,
        isLive: true,
        isPostponed: false,
        hasScore: h !== '-' && a !== '-',
        hScore: h,
        aScore: a
      };
    }

    return {
      isFin: false,
      isLive: false,
      isPostponed: false,
      hasScore: false,
      hScore: '-',
      aScore: '-'
    };
  };

  const loadDirectPredictions = async () => {
    try {
      const nextMap: Record<string, string> = {};
      let from = 0;
      const step = 1000;
      let keepFetching = true;

      while (keepFetching) {
        const { data: chunk, error } = await supabase
          .from('player_predictions')
          .select('user_id, week_num, match_index, predicted_score')
          .gte('week_num', DUEL_START_WEEK)
          .range(from, from + step - 1);

        if (error || !chunk || chunk.length === 0) {
          keepFetching = false;
        } else {
          chunk.forEach((r: any) => {
            const uid = String(r.user_id || '').trim();
            const sc = String(r.predicted_score || '').trim();
            if (uid && sc && sc !== '-') {
              nextMap[`${uid}-${r.week_num}-${r.match_index}`] = sc;
            }
          });
          if (chunk.length < step) keepFetching = false;
          else from += step;
        }
      }

      setDirectPredsMap(nextMap);
    } catch {}
  };

  const loadDuelDb = async () => {
    try {
      const [pRes, mRes] = await Promise.all([
        supabase
          .from('etml_duel_pool')
          .select('week_num, half_num, user_id, is_joker, joined_at')
          .gte('week_num', DUEL_START_WEEK)
          .order('joined_at', { ascending: true }),
        supabase
          .from('etml_duel_matches')
          .select('id, week_num, half_num, slot_no, home_user_id, away_user_id')
          .gte('week_num', DUEL_START_WEEK)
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
        setDuelMatches(
          (mRes.data as DuelMatchRow[]).filter(
            (r) => !isHalfCancelled(Number(r.week_num), Number(r.half_num))
          )
        );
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
    if (isHalfCancelled(wk, hf)) return;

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
          const sc = String(row.predicted_score || '').trim();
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
    loadDirectPredictions();

    supabase
      .from('etml_duel_matches')
      .delete()
      .eq('week_num', 61)
      .eq('half_num', 1)
      .then(() => {});
    supabase
      .from('etml_duel_pool')
      .delete()
      .eq('week_num', 61)
      .eq('half_num', 1)
      .then(() => {});

    const tick = setInterval(() => setNowTs(Date.now()), 1000);
    const predRefresh = setInterval(() => loadDirectPredictions(), 30_000);
    const openHandler = () => {
      setIsArenaOpen(true);
      loadDirectPredictions();
      loadDuelDb();
    };
    window.addEventListener('etml-open-duel-arena', openHandler);

    const ch = supabase
      .channel('etml-duel-arena-sync-v6')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'etml_duel_pool' }, () => {
        loadDuelDb();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'etml_duel_matches' }, () => {
        loadDuelDb();
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'player_predictions' },
        (payload: any) => {
          const row = payload.new;
          if (row && Number(row.week_num) >= DUEL_START_WEEK) {
            const uid = String(row.user_id || '').trim();
            const sc = String(row.predicted_score || '').trim();
            const key = `${uid}-${row.week_num}-${row.match_index}`;
            setDirectPredsMap((prev) => {
              const copy = { ...prev };
              if (!sc || sc === '-') delete copy[key];
              else copy[key] = sc;
              return copy;
            });
          }
        }
      )
      .subscribe();

    return () => {
      clearInterval(tick);
      clearInterval(predRefresh);
      window.removeEventListener('etml-open-duel-arena', openHandler);
      supabase.removeChannel(ch);
    };
  }, []);

  // Canlı oynanan veya henüz tamamlanmamış müteakip maçı olan İLK bülten ve devreyi bul (Örn: 58. Bülten 1. Devre)
  const activeDuelTarget = useMemo((): { wk: number; hf: 1 | 2 } | null => {
    if (duelWeeks.length === 0) return null;
    const checkClock = Date.now();

    // 1. ÖNCELİK: O an canlı maç oynanan bülten ve devre
    for (const wk of duelWeeks) {
      for (const hf of getValidHalvesForWeek(wk)) {
        const hMatches = halvesByWeek[wk]?.[hf]?.matches || [];
        if (hMatches.length === 0) continue;
        if (hMatches.some((m) => evalMatchResult(m, checkClock).isLive)) {
          return { wk, hf };
        }
      }
    }

    // 2. ÖNCELİK: Maçları henüz bitmemiş (ör. ilk 6'sı bitip kalan 6'sı bekleyen) ilk bülten ve devre
    for (const wk of duelWeeks) {
      for (const hf of getValidHalvesForWeek(wk)) {
        const hMatches = halvesByWeek[wk]?.[hf]?.matches || [];
        if (hMatches.length === 0) continue;
        const hasRemaining = hMatches.some((m) => {
          const r = evalMatchResult(m, checkClock);
          return !r.isFin && !r.isPostponed;
        });
        if (hasRemaining) {
          return { wk, hf };
        }
      }
    }

    // 3. YEDEK: Tüm bültenler tamamlandıysa son bültenin son devresi
    const lastWk = duelWeeks[duelWeeks.length - 1];
    const validHalves = getValidHalvesForWeek(lastWk);
    return { wk: lastWk, hf: validHalves[validHalves.length - 1] || 1 };
  }, [duelWeeks, halvesByWeek, liveMap, officialMatchMap, nowTs]);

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
          return;
        }

        const eligibleNow = autoPredictorsByWeek[wk] || [];
        const dbPoolCount = poolRows.filter(
          (p) => p.week_num === wk && p.half_num === hf && !isEtmlJoker(p.user_id)
        ).length;
        const lastPreSync = poolPreSyncRef.current[lockKey] || 0;

        if (eligibleNow.length > dbPoolCount && nowTs - lastPreSync > 15_000) {
          poolPreSyncRef.current[lockKey] = nowTs;
          (async () => {
            try {
              await syncHalfPoolAndDraw(wk, hf, false, false);
            } catch {}
          })();
        }
      });
    });
  }, [
    dbReady,
    nowTs,
    duelWeeks,
    halvesByWeek,
    duelMatches,
    poolRows,
    autoPredictorsByWeek,
    accountsMap
  ]);

  const handleAdminRedraw = async (wk: number, hf: 1 | 2) => {
    if (!isAdminUser || isHalfCancelled(wk, hf)) return;
    const ok = window.confirm(
      `${wk}. Bülten (${hf === 1 ? '1–12. Maçlar' : '13–24. Maçlar'}) için en az 1 maça katılmış tüm yarışmacılarla kura şimdi yeniden çekilsin mi?`
    );
    if (!ok) return;

    setBusyAction(true);
    try {
      await syncHalfPoolAndDraw(wk, hf, true, true);
    } catch {}
    setBusyAction(false);
  };

  // EŞLEŞME SKORLARI ("ETML Ligi" rakip olduğunda Ortak Akıl skorlarını kullanır!)
  const computedDuels = useMemo(() => {
    return duelMatches
      .filter((dm) => !isHalfCancelled(dm.week_num, dm.half_num))
      .map((dm) => {
        const hObj = halvesByWeek[dm.week_num]?.[dm.half_num as 1 | 2];
        const hMatches = hObj?.matches || [];
        const firstKickMs = hObj?.firstKickoffMs || 0;
        const halfKickoffReached = firstKickMs > 0 && nowTs >= firstKickMs;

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

        const isDuelFinished = halfKickoffReached && validTotal > 0 && finCount === validTotal;
        const isDuelLive =
          halfKickoffReached && !isDuelFinished && (liveCount > 0 || finCount > 0);

        return {
          ...dm,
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
    mergedPredsMap,
    consensusScoreByMatchKey,
    liveMap,
    officialMatchMap,
    nowTs
  ]);

  // DÜELLO PUAN CETVELİ:
  // ETML Ligi (Ortak Akıl) puan cetvelinde satır işgal etmez; ancak onunla oynayan gerçek yarışmacının puanları eksiksiz yazılır!
  const duelStandings = useMemo(() => {
    const targetWeeks =
      standingsScope === 'ALL' ? duelWeeks : [Number(standingsScope)];

    const filteredDuels =
      standingsScope === 'ALL'
        ? computedDuels
        : computedDuels.filter((d) => d.week_num === standingsScope);

    const table: Record<
      string,
      {
        userId: string;
        rawName: string;
        favTeam: string;
        played: number;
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

    targetWeeks.forEach((wk) => {
      (autoPredictorsByWeek[wk] || []).forEach((uid) => ensureRow(uid));
      poolRows
        .filter((p) => p.week_num === wk && !isHalfCancelled(p.week_num, p.half_num))
        .forEach((p) => ensureRow(p.user_id));
    });
    filteredDuels.forEach((d) => {
      ensureRow(d.home_user_id);
      ensureRow(d.away_user_id);
    });

    filteredDuels.forEach((d) => {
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
        if (d.isDuelLive) h.livePtsDelta += hPts;
      }

      if (a) {
        a.played += 1;
        a.gf += d.awayGoals;
        a.ga += d.homeGoals;
        if (aPts === 3) a.win += 1;
        else if (aPts === 1) a.draw += 1;
        else a.lose += 1;
        a.pts += aPts;
        if (d.isDuelLive) a.livePtsDelta += aPts;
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
  }, [computedDuels, standingsScope, duelWeeks, autoPredictorsByWeek, poolRows, accountsMap]);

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

  const renderParticipantCrest = (uid: string, sizeCls = 'w-5 h-5') => {
    if (isEtmlJoker(uid)) {
      return <EtmlLeagueCrest sizeClass={sizeCls} />;
    }
    const fav = accountsMap[uid]?.favTeam || '';
    const logo = fav ? getClubLogoUrl(fav) : '';
    if (!logo) return null;
    return <img src={logo} alt="" className={`${sizeCls} object-contain shrink-0`} />;
  };

  return (
    <>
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
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        myFeaturedDuel.isDuelLive ? 'bg-[#26d07c] animate-pulse' : 'bg-amber-400'
                      }`}
                    />
                    <span className="text-[10.5px] font-black uppercase tracking-tight">
                      ⚔️ {myFeaturedDuel.week_num}.H
                    </span>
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
                    Cetvel →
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
                    ETML Düello Ligi ({selectedWeek}. Bülten •{' '}
                    {selectedWeek === 61
                      ? 'Sadece 13–24. Maçlar'
                      : `${effectivePoolIds.length} Yarışmacı`}
                    )
                  </div>
                  <div className={`text-[10.5px] font-semibold truncate ${ui.muted}`}>
                    En az 1 maça tahmin giren herkes otomatik dahildir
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

      {/* 2) TAM EKRAN DÜELLO LİGİ MERKEZİ (MOBİL TAM GENİŞLİK & FERAH TABLO) */}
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
                  { id: 'STANDINGS', label: 'Düello Puan Cetveli' },
                  { id: 'RULES', label: 'Kurallar' }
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
                    {/* 1. SATIR: BÜLTEN SEÇİCİ */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {duelWeeks.map((wk) => (
                        <button
                          key={`dwk-${wk}`}
                          type="button"
                          onClick={() => {
                            userManualDuelPickRef.current = true;
                            const validH = getValidHalvesForWeek(wk);
                            setSelectedWeek(wk);
                            setSelectedHalf(validH[0] || 1);
                            setExpandedDuelId(null);
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                            selectedWeek === wk ? ui.pillActive : ui.pillIdle
                          }`}
                        >
                          {wk}. Bülten
                        </button>
                      ))}
                    </div>

                    {/* 2. SATIR: DİKEY EKRANDA TAM GÖRÜNÜR 1. DEVRE / 2. DEVRE SEÇİCİ */}
                    <div
                      className={`grid ${
                        validHalvesForSelectedWeek.length > 1 ? 'grid-cols-2' : 'grid-cols-1'
                      } gap-1 rounded-xl p-1 border ${ui.divider} ${ui.subBg}`}
                    >
                      {validHalvesForSelectedWeek.map((hf) => (
                        <button
                          key={`dhf-${hf}`}
                          type="button"
                          onClick={() => {
                            userManualDuelPickRef.current = true;
                            setSelectedHalf(hf);
                            setExpandedDuelId(null);
                          }}
                          className={`py-2 px-2 rounded-lg text-xs font-extrabold text-center cursor-pointer transition-colors ${
                            safeHalf === hf ? 'bg-[#00985f] text-white shadow-sm' : ui.muted
                          }`}
                        >
                          {hf === 1 ? '1. Devre (1–12. Maç)' : '2. Devre (13–24. Maç)'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {selectedWeek === 61 && (
                    <div
                      className={`px-3 py-2 rounded-xl border ${ui.cardBg} ${ui.muted} text-[11px] font-bold`}
                    >
                      ℹ️ 61. Bültenin 1–12. maçları özel kuralla devre dışıdır; yalnızca{' '}
                      <strong className={isLight ? 'text-[#008a52]' : 'text-[#26d07c]'}>
                        13–24. Maçlar (İkinci 12)
                      </strong>{' '}
                      düello puanlamasına dahildir.
                    </div>
                  )}

                  {activePlayerId && curHalfObj && curHalfObj.matches.length >= 2 && (
                    <div>
                      {curDuels.length > 0 ? (
                        amIInCurDuels ? (
                          <div
                            className={`px-3 py-2 rounded-xl border border-[#16a34a]/60 bg-[#00985f]/10 font-extrabold ${
                              isLight ? 'text-[#008a52]' : 'text-[#26d07c]'
                            }`}
                          >
                            ✓ {selectedWeek}. Bülten (
                            {safeHalf === 1 ? '1–12. Maçlar' : '13–24. Maçlar'}) düello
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
                            {formatLockClock(curHalfObj.lockMs)}) otomatik kura çekilir.
                          </div>
                        ) : (
                          <div
                            className={`px-3 py-2 rounded-xl border ${ui.cardBg} font-bold ${ui.muted}`}
                          >
                            ℹ️ {selectedWeek}. Bültende en az 1 maça tahmin girdiğin an otomatik
                            havuza dahil olursun.
                          </div>
                        )
                      ) : null}
                    </div>
                  )}

                  {!curHalfObj || curHalfObj.matches.length < 2 ? (
                    <div
                      className={`rounded-2xl border ${ui.cardBg} p-8 text-center font-bold ${ui.muted}`}
                    >
                      {selectedWeek}. Bülten (
                      {safeHalf === 1 ? '1–12. Maçlar' : '13–24. Maçlar'}) henüz yüklenmedi.
                    </div>
                  ) : curDuels.length === 0 ? (
                    <div className={`rounded-2xl border ${ui.cardBg} p-3.5 flex flex-col gap-3`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-black">
                            {selectedWeek}. Bülten •{' '}
                            {safeHalf === 1
                              ? '1. Devre (1–12. Maçlar)'
                              : '2. Devre (13–24. Maçlar)'}{' '}
                            Havuzu
                          </div>
                          <div className={`text-[11px] font-semibold mt-0.5 ${ui.muted}`}>
                            {isCurHalfOpen
                              ? `${
                                  safeHalf === 1 ? '1. Maça' : '13. Maça'
                                } 1 dk kala (${formatLockClock(
                                  curHalfObj.lockMs
                                )}) tüm katılımcılarla otomatik kura çekilir`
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
                          {selectedWeek}. Bülten (
                          {safeHalf === 1 ? '1–12. Maçlar' : '13–24. Maçlar'}) • {curDuels.length}{' '}
                          Eşleşme
                        </span>
                        <div className="flex items-center gap-2">
                          <span className={`text-[11px] font-bold tabular-nums ${ui.muted}`}>
                            Biten: {curDuels[0]?.finCount || 0}/{curDuels[0]?.validTotal || 12}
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

                        return (
                          <div
                            key={`duel-${d.id}`}
                            className={`rounded-xl border overflow-hidden ${
                              isMine ? 'border-[#00985f] ring-1 ring-[#00985f]/50' : ui.divider
                            } ${ui.cardBg}`}
                          >
                            <div
                              onClick={() => setExpandedDuelId(isOpen ? null : d.id)}
                              className={`px-2 sm:px-3.5 py-2.5 grid grid-cols-[34px_minmax(0,1fr)_48px_minmax(0,1fr)_32px] sm:grid-cols-[46px_minmax(0,1fr)_58px_minmax(0,1fr)_44px] items-center gap-1 sm:gap-2 cursor-pointer ${ui.rowHover}`}
                            >
                              <div>
                                {d.isDuelFinished ? (
                                  <span
                                    className={`px-1 py-0.5 rounded text-[9px] font-black border ${ui.subBg} ${ui.muted}`}
                                  >
                                    MS
                                  </span>
                                ) : d.isDuelLive ? (
                                  <span className="px-1 py-0.5 rounded bg-[#00985f] text-white text-[8.5px] font-black">
                                    CNL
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
                                    homeIsJoker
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
                                <span className="px-1.5 py-1 rounded-lg bg-[#00985f]/15 font-black text-[13px] sm:text-sm leading-none">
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
                                    awayIsJoker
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
                                  <span className={`text-[9.5px] sm:text-[10.5px] font-black ${ui.muted}`}>
                                    {d.homeGoals > d.awayGoals
                                      ? '3-0'
                                      : d.homeGoals < d.awayGoals
                                      ? '0-3'
                                      : '1-1'}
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
                                    {safeHalf === 1 ? '1–12. Maçlar' : '13–24. Maçlar'}{' '}
                                    Karşılaştırması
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

              {/* ================= SEKME 2: DÜELLO PUAN CETVELİ ================= */}
              {arenaTab === 'STANDINGS' && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-0.5">
                      <button
                        type="button"
                        onClick={() => setStandingsScope('ALL')}
                        className={`shrink-0 px-3 py-1.5 rounded-full text-[11.5px] font-extrabold border cursor-pointer ${
                          standingsScope === 'ALL' ? ui.pillActive : ui.pillIdle
                        }`}
                      >
                        Genel
                      </button>
                      {duelWeeks.map((wk) => (
                        <button
                          key={`stwk-${wk}`}
                          type="button"
                          onClick={() => setStandingsScope(wk)}
                          className={`shrink-0 px-2.5 py-1.5 rounded-full text-[11.5px] font-extrabold border cursor-pointer ${
                            standingsScope === wk ? ui.pillActive : ui.pillIdle
                          }`}
                        >
                          {wk}. Bülten
                        </button>
                      ))}
                    </div>

                    <span className={`shrink-0 text-[10.5px] font-bold tabular-nums ${ui.muted}`}>
                      {duelStandings.length} Yarışmacı
                    </span>
                  </div>

                  <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                    {duelStandings.length === 0 ? (
                      <div className={`p-8 text-center font-bold ${ui.muted}`}>
                        Henüz bu bültene tahmin girmiş yarışmacı bulunmuyor.
                      </div>
                    ) : (
                      <table className="w-full table-fixed text-left border-collapse tabular-nums">
                        <thead>
                          <tr className={`border-b ${ui.divider} text-[10.5px] sm:text-[11px] font-black`}>
                            <th className="py-2 pl-1 pr-0.5 w-[22px] sm:w-[30px] text-center">#</th>
                            <th className="py-2 pl-1 pr-1 w-auto">Yarışmacı</th>
                            <th className="py-2 px-0 w-[18px] sm:w-[26px] text-center">O</th>
                            <th className="py-2 px-0 w-[18px] sm:w-[26px] text-center">G</th>
                            <th className="py-2 px-0 w-[18px] sm:w-[26px] text-center">B</th>
                            <th className="py-2 px-0 w-[18px] sm:w-[26px] text-center">M</th>
                            <th className="py-2 px-0 w-[28px] sm:w-[38px] text-center">A:Y</th>
                            <th className="py-2 px-0 w-[23px] sm:w-[32px] text-center">AV</th>
                            <th className={`py-2 px-0 w-[33px] sm:w-[44px] text-center ${ui.ptsCell}`}>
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

                            return (
                              <tr
                                key={`dst-${r.userId}`}
                                className={isMe ? 'bg-[#00985f]/15' : ui.rowHover}
                              >
                                <td className="py-2.5 pl-1 pr-0.5 text-center text-[11.5px] sm:text-[13px] font-extrabold">
                                  {idx + 1}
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

                                <td className={`py-1.5 px-0 text-center ${ui.ptsCell}`}>
                                  <div className="flex flex-col items-center justify-center leading-none">
                                    <span className="text-[13px] sm:text-[14.5px] font-black">
                                      {r.pts}
                                    </span>
                                    {r.livePtsDelta > 0 && (
                                      <span
                                        className={`mt-[2px] text-[9px] font-black ${
                                          isLight ? 'text-[#008a52]' : 'text-[#26d07c]'
                                        }`}
                                      >
                                        +{r.livePtsDelta}
                                      </span>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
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
                    <strong>1. 61. Bülten Başlangıç Kuralı:</strong> 61. Bültenin ilk 12 maçı (1–12)
                    düello kapsamı dışındadır; 61. Bülten yalnızca{' '}
                    <strong>13–24. Maçlar (İkinci 12)</strong> üzerinden oynanır. Sonraki
                    bültenlerde hem 1–12 hem 13–24 devreleri aktiftir.
                  </div>
                  <div>
                    <strong>2. En Az 1 Tahmin Yeterli:</strong> İlgili bültende en az 1 maça bile
                    tahmin girmiş olan tüm yarışmacılar düello havuzuna ve puan cetveline otomatik
                    olarak dahil edilir.
                  </div>
                  <div>
                    <strong>3. Tek Kalan Yarışmacı &amp; ETML Ligi (Ortak Akıl):</strong> Havuzdaki
                    yarışmacı sayısı tek kalırsa kimse maçsız (BAY) kalmasın diye sistem otomatik
                    olarak <strong>ETML Ligi</strong>&apos;ni rakip atar. ETML Ligi&apos;nin skorları
                    rastgele değildir; her maç için gerçek yarışmacılarımızın en çok oynadığı ortak
                    skor (<strong>Ligin Ortak Aklı</strong>) baz alınır. ETML Ligi puan cetvelinde
                    sıralamaya girmez, yalnızca rakibi olan gerçek yarışmacının aldığı puanlar
                    cetvele işlenir.
                  </div>
                  <div>
                    <strong>4. Gol ve Puanlama:</strong> 12 maçlık devrede yakalanan her tam skor{' '}
                    <strong>1 Gol</strong> yazar. Galibiyet <strong>3 Puan</strong>, beraberlik{' '}
                    <strong>1 Puan</strong>, mağlubiyet <strong>0 Puan</strong> kazandırır.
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