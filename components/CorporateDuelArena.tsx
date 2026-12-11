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
}

const DUEL_START_WEEK = 58;

function cleanPlayerName(raw: string, mode: 'corporate' | 'upper'): string {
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
  nameCaseMode
}: CorporateDuelArenaProps) {
  const [isArenaOpen, setIsArenaOpen] = useState<boolean>(false);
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

  // Ana sayfadaki predictionsMap ile 58+ tüm bültenlerin doğrudan veritabanı tahminlerini birleştir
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

  // Tek sayı kalkanı için Yapay Zeka hesabını otomatik bul
  const aiJokerUserId = useMemo(() => {
    const found = Object.keys(accountsMap).find((uid) => {
      const nm = String(accountsMap[uid]?.name || '')
        .toLocaleUpperCase('tr-TR')
        .replace(/İ/g, 'I');
      return nm.includes('YAPAY ZEKA');
    });
    return found || '';
  }, [accountsMap]);

  // 58, 59, 60... bülten haftaları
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

  // Her bülteni başlama saatine göre kronolojik sıralayıp 1-12 (1. Devre) ve 13-24 (2. Devre) olarak ayır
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
          const tA = getMatchTimeMs(a.date, a.time) || 0;
          const tB = getMatchTimeMs(b.date, b.time) || 0;
          if (tA !== tB) return tA - tB;
          return a.id - b.id;
        });

      const h1 = wMatches.slice(0, 12);
      const h2 = wMatches.slice(12, 24);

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

  // DEVRE BAZLI OTOMATİK KATILIM LİSTESİ:
  // 1. Devre için 1-12. maçlardan en az 1'ine, 2. Devre için 13-24. maçlardan en az 1'ine tahmin girenler!
  const autoPredictorsByWeekHalf = useMemo(() => {
    const res: Record<string, string[]> = {};
    const validAccountIds = Object.keys(accountsMap).filter(
      (uid) => uid.toLowerCase() !== 'mankoman'
    );

    duelWeeks.forEach((wk) => {
      ([1, 2] as const).forEach((hf) => {
        const hMatches = halvesByWeek[wk]?.[hf]?.matches || [];
        const list = validAccountIds.filter((uid) =>
          hMatches.some((m) => {
            const pr = String(mergedPredsMap[`${uid}-${wk}-${m.id}`] || '').trim();
            return pr !== '' && pr !== '-';
          })
        );
        res[`${wk}-${hf}`] = list.sort((a, b) =>
          String(accountsMap[a]?.name || a).localeCompare(
            String(accountsMap[b]?.name || b),
            'tr'
          )
        );
      });
    });

    return res;
  }, [duelWeeks, halvesByWeek, accountsMap, mergedPredsMap]);

  // Tekil maç durumunu çöz
  const evalMatchResult = (m: DuelBulletinMatch) => {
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

  // 58, 59, 60+ tüm bültenlerin tahminlerini doğrudan Supabase'den çek (60. Bülten dahil anında görünsün)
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

      if (pRes.data) setPoolRows(pRes.data as DuelPoolRow[]);
      if (mRes.data) setDuelMatches(mRes.data as DuelMatchRow[]);
      setDbReady(true);
    } catch {
      setDbReady(true);
    }
  };

  // Kilit anı öncesi havuzu canlı senkron tut, kilit anında (T - 1 dk) kurayı mühürle
  const syncHalfPoolAndDraw = async (
    wk: number,
    hf: 1 | 2,
    shouldDrawNow: boolean,
    forceAdminRedraw = false
  ) => {
    const hObj = halvesByWeek[wk]?.[hf];
    if (!hObj || hObj.matches.length < 2) return;

    const validAccountSet = new Set(
      Object.keys(accountsMap).filter((uid) => uid.toLowerCase() !== 'mankoman')
    );
    if (validAccountSet.size === 0) return;

    const halfMatchIds = new Set<number>(hObj.matches.map((m) => Number(m.id)));
    const firstMatchOfHalfId = Number(hObj.matches[0]?.id || 0);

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

    // O bültenin güncel tahminlerini taze çek
    const anyHalfPredUsers = new Set<string>();
    const firstMatchPredUsers = new Set<string>();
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
            if (halfMatchIds.has(mIdx)) {
              anyHalfPredUsers.add(uid);
              if (mIdx === firstMatchOfHalfId) {
                firstMatchPredUsers.add(uid);
              }
            }
          }
        });
        if (chunk.length < step) keepFetching = false;
        else from += step;
      }
    }

    if (Object.keys(freshWeekPreds).length > 0) {
      setDirectPredsMap((prev) => ({ ...prev, ...freshWeekPreds }));
    }

    // KURAL KORUMASI:
    // 1) Kilit saatinden önce (veya tam kilit dakikasında) o devrenin 12 maçından en az 1'ine tahmin giren herkes havuzdadır.
    // 2) Eğer kimse siteyi açmadığı için kura devrenin 1. maçı başladıktan çok sonra tetiklenirse;
    //    kilit öncesi havuza girmiş olanlar VEYA devrenin ilk maçına (1. maç veya 13. maç) tahmin girmiş olanlar alınır;
    //    1. maçı kaçırıp sonradan gelen kişi 1-12'ye sızamaz, 13-24 devresine otomatik dahil olur!
    const isLateTriggerAfterKickoff =
      !forceAdminRedraw &&
      shouldDrawNow &&
      hObj.firstKickoffMs > 0 &&
      Date.now() > hObj.firstKickoffMs + 2 * 60_000;

    let finalParticipantIds: string[] = [];

    if (isLateTriggerAfterKickoff) {
      const existingPreLockIds = poolRows
        .filter((p) => p.week_num === wk && p.half_num === hf && validAccountSet.has(p.user_id))
        .map((p) => p.user_id);
      const safeSet = new Set<string>([
        ...existingPreLockIds,
        ...Array.from(firstMatchPredUsers)
      ]);
      // Eğer hiç kimse yoksa (sistem ilk kez kuruluyorsa) mevcut devre tahmincilerini kullan
      finalParticipantIds =
        safeSet.size >= 2 ? Array.from(safeSet) : Array.from(anyHalfPredUsers);
    } else {
      finalParticipantIds = Array.from(anyHalfPredUsers);
    }

    if (finalParticipantIds.length > 0) {
      const poolPayload = finalParticipantIds.map((uid) => ({
        week_num: wk,
        half_num: hf,
        user_id: uid,
        is_joker: uid === aiJokerUserId
      }));

      await supabase
        .from('etml_duel_pool')
        .upsert(poolPayload, { onConflict: 'week_num,half_num,user_id' });
    }

    if (shouldDrawNow && finalParticipantIds.length >= 2) {
      await supabase.rpc('ensure_etml_duel_draw', {
        p_week_num: wk,
        p_half_num: hf,
        p_ai_user_id: aiJokerUserId
      });
    }

    await loadDuelDb();
  };

  useEffect(() => {
    loadDuelDb();
    loadDirectPredictions();

    const tick = setInterval(() => setNowTs(Date.now()), 1000);
    const predRefresh = setInterval(() => loadDirectPredictions(), 45_000);
    const openHandler = () => {
      setIsArenaOpen(true);
      loadDirectPredictions();
      loadDuelDb();
    };
    window.addEventListener('etml-open-duel-arena', openHandler);

    const ch = supabase
      .channel('etml-duel-arena-sync-v2')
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

  // Başlangıçta aktif bülteni ve devreyi otomatik seç
  useEffect(() => {
    if (duelWeeks.length === 0) return;
    const now = Date.now();
    for (const wk of duelWeeks) {
      const hInfo = halvesByWeek[wk];
      if (!hInfo) continue;
      const h1AllFin =
        hInfo[1].matches.length > 0 &&
        hInfo[1].matches.every((m) => {
          const r = evalMatchResult(m);
          return r.isFin || r.isPostponed;
        });
      const h2AllFin =
        hInfo[2].matches.length === 0 ||
        hInfo[2].matches.every((m) => {
          const r = evalMatchResult(m);
          return r.isFin || r.isPostponed;
        });

      if (!h1AllFin) {
        setSelectedWeek(wk);
        setSelectedHalf(1);
        return;
      }
      if (!h2AllFin) {
        setSelectedWeek(wk);
        setSelectedHalf(2);
        return;
      }
      if (hInfo[1].lockMs > now || hInfo[2].lockMs > now) {
        setSelectedWeek(wk);
        setSelectedHalf(hInfo[1].lockMs > now ? 1 : 2);
        return;
      }
    }
    setSelectedWeek(duelWeeks[duelWeeks.length - 1]);
  }, [duelWeeks.join(',')]);

  // KİLİT ÖNCESİ HAVUZ KAYDI + KİLİT ANINDA (1. MAÇ - 1 DK ve 13. MAÇ - 1 DK) OTONOM KURA MOTORU
  useEffect(() => {
    if (!dbReady || Object.keys(accountsMap).length === 0) return;

    duelWeeks.forEach((wk) => {
      ([1, 2] as const).forEach((hf) => {
        const hObj = halvesByWeek[wk]?.[hf];
        if (!hObj || hObj.matches.length < 2 || hObj.lockMs <= 0) return;

        const alreadyDrawn = duelMatches.some(
          (dm) => dm.week_num === wk && dm.half_num === hf
        );
        if (alreadyDrawn) return;

        const lockKey = `${wk}-${hf}`;

        // A) Kilit zamanı geldiyse (1. Maça 1 dk kala veya 13. Maça 1 dk kala) kurayı çek ve kilitle!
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

        // B) Kilit zamanından önceyse, o devrede en az 1 tahmini olanları sessizce havuz tablosuna işle
        const eligibleNow = autoPredictorsByWeekHalf[lockKey] || [];
        const dbPoolCount = poolRows.filter(
          (p) => p.week_num === wk && p.half_num === hf
        ).length;
        const lastPreSync = poolPreSyncRef.current[lockKey] || 0;

        if (eligibleNow.length > dbPoolCount && nowTs - lastPreSync > 20_000) {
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
    autoPredictorsByWeekHalf,
    accountsMap,
    aiJokerUserId
  ]);

  const handleAdminRedraw = async (wk: number, hf: 1 | 2) => {
    if (!isAdminUser) return;
    const ok = window.confirm(
      `${wk}. Bülten (${hf === 1 ? '1–12. Maçlar' : '13–24. Maçlar'}) için bu devrede en az 1 maça tahmin giren tüm yarışmacılarla kura şimdi çekilsin mi?`
    );
    if (!ok) return;

    setBusyAction(true);
    try {
      await syncHalfPoolAndDraw(wk, hf, true, true);
    } catch {}
    setBusyAction(false);
  };

  // Tüm eşleşmelerin canlı / bitmiş skorlarını hesapla
  const computedDuels = useMemo(() => {
    return duelMatches.map((dm) => {
      const hMatches = halvesByWeek[dm.week_num]?.[dm.half_num as 1 | 2]?.matches || [];
      let homeGoals = 0;
      let awayGoals = 0;
      let finCount = 0;
      let liveCount = 0;
      let validTotal = 0;

      const breakdown = hMatches.map((m) => {
        const res = evalMatchResult(m);
        if (!res.isPostponed) validTotal += 1;
        if (res.isFin) finCount += 1;
        else if (res.isLive) liveCount += 1;

        const targetScore = `${res.hScore}-${res.aScore}`;
        const hPred = mergedPredsMap[`${dm.home_user_id}-${m.week_num}-${m.id}`] || '';
        const aPred = mergedPredsMap[`${dm.away_user_id}-${m.week_num}-${m.id}`] || '';

        const hHit = res.hasScore && hPred === targetScore;
        const aHit = res.hasScore && aPred === targetScore;

        if (hHit) homeGoals += 1;
        if (aHit) awayGoals += 1;

        return {
          match: m,
          ...res,
          // SIFIR SPOILER: Başlamamış maçta tahminler kesinlikle gösterilmez!
          homePred: res.hasScore ? hPred || '-' : '🔒',
          awayPred: res.hasScore ? aPred || '-' : '🔒',
          hHit,
          aHit
        };
      });

      const isDuelFinished = validTotal > 0 && finCount === validTotal;
      const isDuelLive = !isDuelFinished && (liveCount > 0 || finCount > 0);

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
  }, [duelMatches, halvesByWeek, mergedPredsMap, liveMap, officialMatchMap]);

  // Düello Puan Cetveli (O, G, B, M, AG, YG, AV, P)
  const duelStandings = useMemo(() => {
    const filtered =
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

    filtered.forEach((d) => {
      if (!d.isDuelFinished && !d.isDuelLive) return;
      const h = ensureRow(d.home_user_id);
      const a = ensureRow(d.away_user_id);

      h.played += 1;
      a.played += 1;
      h.gf += d.homeGoals;
      h.ga += d.awayGoals;
      a.gf += d.awayGoals;
      a.ga += d.homeGoals;

      let hPts = 0;
      let aPts = 0;
      if (d.homeGoals > d.awayGoals) {
        h.win += 1;
        a.lose += 1;
        hPts = 3;
      } else if (d.homeGoals < d.awayGoals) {
        a.win += 1;
        h.lose += 1;
        aPts = 3;
      } else {
        h.draw += 1;
        a.draw += 1;
        hPts = 1;
        aPts = 1;
      }

      h.pts += hPts;
      a.pts += aPts;
      if (d.isDuelLive) {
        h.livePtsDelta += hPts;
        a.livePtsDelta += aPts;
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
  }, [computedDuels, standingsScope, accountsMap]);

  // Canlı sekmesinin üstünde görünecek kişisel aktif düello özeti
  const myFeaturedDuel = useMemo(() => {
    if (!activePlayerId) return null;
    const mine = computedDuels.filter(
      (d) => d.home_user_id === activePlayerId || d.away_user_id === activePlayerId
    );
    return (
      mine.find((d) => d.isDuelLive) ||
      mine.find((d) => !d.isDuelFinished) ||
      mine[mine.length - 1] ||
      null
    );
  }, [computedDuels, activePlayerId]);

  const curHalfObj = halvesByWeek[selectedWeek]?.[selectedHalf];
  const otherHalfObj = halvesByWeek[selectedWeek]?.[2];
  const curHalfKey = `${selectedWeek}-${selectedHalf}`;
  const curAutoPredictors = autoPredictorsByWeekHalf[curHalfKey] || [];
  const curDbPool = poolRows.filter(
    (p) => p.week_num === selectedWeek && p.half_num === selectedHalf
  );

  // Kilit saatinden önce bu devrenin (1-12 veya 13-24) maçlarına en az 1 tahmin giren herkes havuzda görünür
  const effectivePoolIds = useMemo(() => {
    const s = new Set<string>(curAutoPredictors);
    curDbPool.forEach((p) => {
      if (p.user_id && p.user_id.toLowerCase() !== 'mankoman') s.add(p.user_id);
    });
    return Array.from(s).sort((a, b) =>
      String(accountsMap[a]?.name || a).localeCompare(
        String(accountsMap[b]?.name || b),
        'tr'
      )
    );
  }, [curAutoPredictors, curDbPool, accountsMap]);

  const curDuels = computedDuels
    .filter((d) => d.week_num === selectedWeek && d.half_num === selectedHalf)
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
  const isSecondHalfStillOpen = Boolean(
    otherHalfObj && otherHalfObj.matches.length >= 2 && otherHalfObj.lockMs > nowTs
  );

  const amIInCurPool = Boolean(activePlayerId && effectivePoolIds.includes(activePlayerId));
  const amIInCurDuels = Boolean(
    activePlayerId &&
      curDuels.some(
        (d) => d.home_user_id === activePlayerId || d.away_user_id === activePlayerId
      )
  );

  return (
    <>
      {/* 1) CANLI EKRAN ÜSTÜ KOMPAKT DÜELLO SKORBORDU ŞERİDİ */}
      <div
        onClick={() => setIsArenaOpen(true)}
        className={`rounded-xl border ${ui.cardBg} px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${ui.rowHover}`}
      >
        {myFeaturedDuel ? (
          (() => {
            const hAcc = accountsMap[myFeaturedDuel.home_user_id];
            const aAcc = accountsMap[myFeaturedDuel.away_user_id];
            const hLogo = hAcc?.favTeam ? getClubLogoUrl(hAcc.favTeam) : '';
            const aLogo = aAcc?.favTeam ? getClubLogoUrl(aAcc.favTeam) : '';

            return (
              <>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      myFeaturedDuel.isDuelLive ? 'bg-[#26d07c] animate-pulse' : 'bg-amber-400'
                    }`}
                  />
                  <span className="text-[11px] font-black uppercase tracking-tight">
                    ⚔️ {myFeaturedDuel.week_num}.H (
                    {myFeaturedDuel.half_num === 1 ? '1-12' : '13-24'})
                  </span>
                </div>

                <div className="flex-1 min-w-0 flex items-center justify-center gap-1.5 tabular-nums">
                  <span className="text-[11.5px] sm:text-xs font-bold truncate max-w-[92px] sm:max-w-[140px] text-right">
                    {cleanPlayerName(hAcc?.name || myFeaturedDuel.home_user_id, nameCaseMode)}
                  </span>
                  {hLogo && <img src={hLogo} alt="" className="w-4 h-4 object-contain shrink-0" />}
                  <span className="px-2 py-0.5 rounded-md bg-[#00985f] text-white text-[11px] font-black shrink-0">
                    {myFeaturedDuel.homeGoals} - {myFeaturedDuel.awayGoals}
                  </span>
                  {aLogo && <img src={aLogo} alt="" className="w-4 h-4 object-contain shrink-0" />}
                  <span className="text-[11.5px] sm:text-xs font-bold truncate max-w-[92px] sm:max-w-[140px] text-left">
                    {cleanPlayerName(aAcc?.name || myFeaturedDuel.away_user_id, nameCaseMode)}
                  </span>
                </div>

                <span
                  className={`text-[11px] font-extrabold shrink-0 ${
                    isLight ? 'text-[#008a52]' : 'text-[#26d07c]'
                  }`}
                >
                  Tablo →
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
                  ETML Düello Ligi ({selectedWeek}. Bülten • 1–12 & 13–24. Maçlar)
                </div>
                <div className={`text-[10.5px] font-semibold truncate ${ui.muted}`}>
                  1. maçı kaçıran 13. maçtan itibaren 2. devreye otomatik katılır
                </div>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#00985f] text-white text-[11px] font-extrabold shrink-0">
              Aç →
            </span>
          </>
        )}
      </div>

      {/* 2) TAM EKRAN DÜELLO LİGİ MERKEZİ */}
      {isArenaOpen && (
        <div className={`fixed inset-0 z-[235] ${ui.appBg} flex flex-col overflow-hidden`}>
          <div className="w-full max-w-[780px] mx-auto h-full flex flex-col overflow-hidden">
            {/* ÜST BAR */}
            <div
              className={`px-4 py-3 border-b ${ui.headerBg} flex items-center justify-between gap-2`}
            >
              <button
                type="button"
                onClick={() => setIsArenaOpen(false)}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold cursor-pointer"
              >
                <span className="text-base leading-none">←</span>
                <span>Geri</span>
              </button>
              <div className="flex items-center gap-1.5">
                <span>⚔️</span>
                <span className="text-sm font-black tracking-tight">ETML Düello Ligi</span>
              </div>
              <button
                type="button"
                onClick={() => setIsArenaOpen(false)}
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold cursor-pointer ${ui.subBg}`}
              >
                ✕
              </button>
            </div>

            {/* ALT SEKMELER */}
            <div
              className={`px-3.5 py-2.5 border-b ${ui.divider} ${ui.headerBg} flex items-center gap-1.5`}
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
                  className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer ${
                    arenaTab === tb.id ? ui.pillActive : ui.pillIdle
                  }`}
                >
                  {tb.label}
                </button>
              ))}
            </div>

            {/* GÖVDE */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 flex flex-col gap-3 text-xs">
              {/* ================= SEKME 1: FİKSTÜR & HAVUZ ================= */}
              {arenaTab === 'FIXTURES' && (
                <>
                  {/* BÜLTEN VE 1-12 / 13-24 SEÇİCİ */}
                  <div
                    className={`rounded-2xl border ${ui.cardBg} p-3 flex flex-wrap items-center justify-between gap-2`}
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {duelWeeks.map((wk) => (
                        <button
                          key={`dwk-${wk}`}
                          type="button"
                          onClick={() => {
                            setSelectedWeek(wk);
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

                    <div
                      className={`inline-flex rounded-xl p-0.5 border ${ui.divider} ${ui.subBg}`}
                    >
                      {([1, 2] as const).map((hf) => (
                        <button
                          key={`dhf-${hf}`}
                          type="button"
                          onClick={() => {
                            setSelectedHalf(hf);
                            setExpandedDuelId(null);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                            selectedHalf === hf ? 'bg-[#00985f] text-white' : ui.muted
                          }`}
                        >
                          {hf === 1 ? '1–12. Maçlar' : '13–24. Maçlar'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* KİŞİSEL KATILIM DURUM BİLGİSİ (1. MAÇI KAÇIRANLAR İÇİN 13. MAÇ YÖNLENDİRMESİ DAHİL) */}
                  {activePlayerId && curHalfObj && curHalfObj.matches.length >= 2 && (
                    <div>
                      {curDuels.length > 0 ? (
                        amIInCurDuels ? (
                          <div className="px-3 py-2 rounded-xl border border-[#16a34a]/60 bg-[#00985f]/10 text-[#26d07c] font-extrabold">
                            ✓ {selectedWeek}. Bülten ({selectedHalf === 1 ? '1–12. Maçlar' : '13–24. Maçlar'}) düello eşleşmendesin.
                          </div>
                        ) : selectedHalf === 1 && isSecondHalfStillOpen ? (
                          <div className="px-3 py-2.5 rounded-xl border border-amber-500/50 bg-amber-500/10 flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-amber-300">
                              ⚠️ 1. Maç başladığı için 1–12. Maçlar kapandı. 13. Maça 1 dk kalana kadar tahmin girersen 13–24. Maçlar kurasına otomatik katılırsın!
                            </span>
                            <button
                              type="button"
                              onClick={() => setSelectedHalf(2)}
                              className="px-2.5 py-1 rounded-lg bg-[#00985f] text-white text-[11px] font-black cursor-pointer shrink-0"
                            >
                              13–24. Maçlara Geç →
                            </button>
                          </div>
                        ) : (
                          <div className={`px-3 py-2 rounded-xl border ${ui.cardBg} ${ui.muted} font-bold`}>
                            Bu devrenin kilit saatinden önce tahmin girilmediği için bu devrede eşleşmen bulunmuyor.
                          </div>
                        )
                      ) : isCurHalfOpen ? (
                        amIInCurPool ? (
                          <div className="px-3 py-2 rounded-xl border border-[#16a34a]/60 bg-[#00985f]/10 text-[#26d07c] font-extrabold">
                            ✓ Tahminin mevcut • {selectedHalf === 1 ? '1. Maça' : '13. Maça'} 1 dk kala ({formatLockClock(curHalfObj.lockMs)}) otomatik kuraya dahilsin.
                          </div>
                        ) : (
                          <div className={`px-3 py-2 rounded-xl border ${ui.cardBg} font-bold ${ui.muted}`}>
                            ℹ️ Henüz {selectedWeek}. Bülten ({selectedHalf === 1 ? '1–12.' : '13–24.'} maçlar) için tahmin girmedin.{' '}
                            <strong className="text-[#26d07c]">
                              {selectedHalf === 1 ? '1. Maça' : '13. Maça'} 1 dk kalana kadar
                            </strong>{' '}
                            en az 1 maça tahmin girdiğin an otomatik dahil olursun.
                          </div>
                        )
                      ) : null}
                    </div>
                  )}

                  {/* HAVUZ DURUMU VEYA ÇEKİLMİŞ EŞLEŞMELER */}
                  {!curHalfObj || curHalfObj.matches.length < 2 ? (
                    <div
                      className={`rounded-2xl border ${ui.cardBg} p-8 text-center font-bold ${ui.muted}`}
                    >
                      {selectedWeek}. Bülten ({selectedHalf === 1 ? '1–12. Maçlar' : '13–24. Maçlar'})
                      henüz yüklenmedi.
                    </div>
                  ) : curDuels.length === 0 ? (
                    <div className={`rounded-2xl border ${ui.cardBg} p-4 flex flex-col gap-3`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-black">
                            {selectedWeek}. Bülten •{' '}
                            {selectedHalf === 1
                              ? '1. Devre (1–12. Maçlar)'
                              : '2. Devre (13–24. Maçlar)'}{' '}
                            Havuzu
                          </div>
                          <div className={`text-[11px] font-semibold mt-0.5 ${ui.muted}`}>
                            {isCurHalfOpen
                              ? `${
                                  selectedHalf === 1 ? '1. Maça' : '13. Maça'
                                } 1 dk kala (${formatLockClock(
                                  curHalfObj.lockMs
                                )}) otomatik kura çekilir`
                              : 'Otomatik kura hazırlanıyor...'}
                          </div>
                        </div>

                        {isCurHalfOpen && (
                          <span className="px-3 py-1 rounded-full bg-[#00985f]/15 text-[#26d07c] text-xs font-black tabular-nums">
                            ⏱ {formatRemaining(curHalfObj.lockMs - nowTs)}
                          </span>
                        )}
                      </div>

                      <div className={`pt-2 border-t ${ui.divider}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className={`text-[11px] font-extrabold uppercase ${ui.muted}`}>
                            Havuza Otomatik Dahil Olanlar ({effectivePoolIds.length} Kişi)
                          </span>
                          {effectivePoolIds.length % 2 === 1 && (
                            <span className={`text-[10.5px] font-bold ${ui.muted}`}>
                              Tek sayı Yapay Zeka ile dengelenir
                            </span>
                          )}
                        </div>

                        {effectivePoolIds.length === 0 ? (
                          <div className={`py-4 text-center font-semibold ${ui.muted}`}>
                            Bu devredeki maçlara henüz tahmin giren yarışmacı bulunmuyor.
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {effectivePoolIds.map((uid) => {
                              const acc = accountsMap[uid];
                              const logo = acc?.favTeam ? getClubLogoUrl(acc.favTeam) : '';
                              const isMe = uid === activePlayerId;
                              return (
                                <span
                                  key={`pool-${uid}`}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold ${
                                    isMe
                                      ? 'border-[#00985f] bg-[#00985f]/15 text-[#26d07c]'
                                      : `${ui.subBg} ${ui.divider}`
                                  }`}
                                >
                                  {logo && (
                                    <img src={logo} alt="" className="w-4 h-4 object-contain" />
                                  )}
                                  <span>{cleanPlayerName(acc?.name || uid, nameCaseMode)}</span>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {isAdminUser && effectivePoolIds.length >= 2 && (
                        <div
                          className={`mt-1 pt-2.5 border-t ${ui.divider} flex flex-wrap items-center justify-between gap-2`}
                        >
                          <span className={`text-[10.5px] font-extrabold ${ui.muted}`}>
                            🛡️ Admin (Önder Aslan):
                          </span>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleAdminRedraw(selectedWeek, selectedHalf)}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-[10.5px] font-extrabold cursor-pointer"
                          >
                            {busyAction ? 'Çekiliyor...' : '🎲 Kurayı Şimdi Çek (Test)'}
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* ÇEKİLMİŞ CANLI / SONUÇLANMIŞ DÜELLO EŞLEŞMELERİ */
                    <div className="flex flex-col gap-2">
                      <div className="px-1 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-extrabold text-xs">
                          {selectedWeek}. Bülten (
                          {selectedHalf === 1 ? '1–12. Maçlar' : '13–24. Maçlar'}) Eşleşmeleri (
                          {curDuels.length} Maç)
                        </span>
                        <div className="flex items-center gap-2">
                          <span className={`text-[11px] font-bold tabular-nums ${ui.muted}`}>
                            Tamamlanan: {curDuels[0]?.finCount || 0}/
                            {curDuels[0]?.validTotal || 12} Maç
                          </span>
                          {isAdminUser && (
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => handleAdminRedraw(selectedWeek, selectedHalf)}
                              className={`px-2 py-0.5 rounded border ${ui.divider} ${ui.subBg} text-[10px] font-bold cursor-pointer`}
                              title="Yalnızca Önder Aslan görür"
                            >
                              🔄 Yeniden Çek
                            </button>
                          )}
                        </div>
                      </div>

                      {curDuels.map((d) => {
                        const isMine =
                          d.home_user_id === activePlayerId || d.away_user_id === activePlayerId;
                        const hAcc = accountsMap[d.home_user_id];
                        const aAcc = accountsMap[d.away_user_id];
                        const hLogo = hAcc?.favTeam ? getClubLogoUrl(hAcc.favTeam) : '';
                        const aLogo = aAcc?.favTeam ? getClubLogoUrl(aAcc.favTeam) : '';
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
                              className={`px-2.5 sm:px-3.5 py-3 grid grid-cols-[42px_minmax(0,1fr)_56px_minmax(0,1fr)_42px] items-center gap-1.5 cursor-pointer ${ui.rowHover}`}
                            >
                              <div>
                                {d.isDuelFinished ? (
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-black border ${ui.subBg} ${ui.muted}`}
                                  >
                                    MS
                                  </span>
                                ) : d.isDuelLive ? (
                                  <span className="px-1.5 py-0.5 rounded bg-[#00985f] text-white text-[9.5px] font-black">
                                    CANLI
                                  </span>
                                ) : (
                                  <span className={`text-[10px] font-bold ${ui.muted}`}>
                                    #{d.slot_no}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-end gap-1.5 min-w-0">
                                <span className="text-xs sm:text-[13px] font-extrabold truncate text-right">
                                  {cleanPlayerName(hAcc?.name || d.home_user_id, nameCaseMode)}
                                </span>
                                {hLogo && (
                                  <img
                                    src={hLogo}
                                    alt=""
                                    className="w-5 h-5 object-contain shrink-0"
                                  />
                                )}
                              </div>

                              <div className="flex items-center justify-center tabular-nums">
                                <span className="px-2 py-1 rounded-lg bg-[#00985f]/15 font-black text-sm">
                                  {d.homeGoals} - {d.awayGoals}
                                </span>
                              </div>

                              <div className="flex items-center justify-start gap-1.5 min-w-0">
                                {aLogo && (
                                  <img
                                    src={aLogo}
                                    alt=""
                                    className="w-5 h-5 object-contain shrink-0"
                                  />
                                )}
                                <span className="text-xs sm:text-[13px] font-extrabold truncate text-left">
                                  {cleanPlayerName(aAcc?.name || d.away_user_id, nameCaseMode)}
                                </span>
                              </div>

                              <div className="text-right tabular-nums">
                                {(d.isDuelFinished || d.isDuelLive) && (
                                  <span className={`text-[10.5px] font-black ${ui.muted}`}>
                                    {d.homeGoals > d.awayGoals
                                      ? '+3 / 0'
                                      : d.homeGoals < d.awayGoals
                                      ? '0 / +3'
                                      : '+1 / +1'}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* TIKLAYINCA AÇILAN 12 MAÇLIK GOL DETAYI (BAŞLAMAMIŞTA SIFIR SPOILER!) */}
                            {isOpen && (
                              <div
                                className={`px-3 py-2.5 border-t ${ui.divider} ${ui.subBg} flex flex-col gap-1.5`}
                              >
                                <div
                                  className={`text-[10.5px] font-bold flex justify-between ${ui.muted}`}
                                >
                                  <span>Ev Tahmini</span>
                                  <span>
                                    {selectedHalf === 1 ? '1–12. Maçlar' : '13–24. Maçlar'} Karşılaştırması
                                  </span>
                                  <span>Dep Tahmini</span>
                                </div>
                                {d.breakdown.map((b) => (
                                  <div
                                    key={`bd-${d.id}-${b.match.id}`}
                                    className={`px-2.5 py-1.5 rounded-lg border ${ui.cardBg} grid grid-cols-[52px_minmax(0,1fr)_52px] items-center gap-2 tabular-nums text-[11px]`}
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

              {/* ================= SEKME 2: DÜELLO PUAN CETVELİ ================= */}
              {arenaTab === 'STANDINGS' && (
                <>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setStandingsScope('ALL')}
                      className={`px-3 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer ${
                        standingsScope === 'ALL' ? ui.pillActive : ui.pillIdle
                      }`}
                    >
                      Genel Düello Ligi (58+)
                    </button>
                    {duelWeeks.map((wk) => (
                      <button
                        key={`stwk-${wk}`}
                        type="button"
                        onClick={() => setStandingsScope(wk)}
                        className={`px-3 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer ${
                          standingsScope === wk ? ui.pillActive : ui.pillIdle
                        }`}
                      >
                        {wk}. Bülten
                      </button>
                    ))}
                  </div>

                  <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                    {duelStandings.length === 0 ? (
                      <div className={`p-8 text-center font-bold ${ui.muted}`}>
                        Henüz başlamış veya sonuçlanmış düello müsabakası bulunmuyor.
                      </div>
                    ) : (
                      <table className="w-full table-fixed text-left border-collapse tabular-nums">
                        <thead>
                          <tr className={`border-b ${ui.divider} text-[11px] font-black`}>
                            <th className="py-2.5 pl-1.5 pr-0.5 w-[24px] text-center">#</th>
                            <th className="py-2.5 pl-1 pr-1 w-auto">Yarışmacı</th>
                            <th className="py-2.5 px-0 w-[22px] text-center">O</th>
                            <th className="py-2.5 px-0 w-[22px] text-center">G</th>
                            <th className="py-2.5 px-0 w-[22px] text-center">B</th>
                            <th className="py-2.5 px-0 w-[22px] text-center">M</th>
                            <th className="py-2.5 px-0 w-[26px] text-center">AG</th>
                            <th className="py-2.5 px-0 w-[26px] text-center">YG</th>
                            <th className="py-2.5 px-0 w-[28px] text-center">AV</th>
                            <th className={`py-2.5 px-0 w-[34px] text-center ${ui.ptsCell}`}>P</th>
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
                                <td className="py-2.5 pl-1.5 pr-0.5 text-center font-extrabold">
                                  {idx + 1}
                                </td>
                                <td className="py-2.5 pl-1 pr-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {logo && (
                                      <img
                                        src={logo}
                                        alt=""
                                        className="w-[19px] h-[19px] object-contain shrink-0"
                                      />
                                    )}
                                    <span className="text-[13px] sm:text-[14px] font-bold truncate">
                                      {cleanPlayerName(r.rawName, nameCaseMode)}
                                    </span>
                                    {trophies > 0 && (
                                      <span className="text-[11px] shrink-0">🏆</span>
                                    )}
                                    {r.livePtsDelta > 0 && (
                                      <span className="px-1 py-0.5 rounded bg-[#00985f] text-white text-[9.5px] font-black leading-none shrink-0">
                                        +{r.livePtsDelta}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-0 text-center font-bold">{r.played}</td>
                                <td className="py-2.5 px-0 text-center font-bold">{r.win}</td>
                                <td className="py-2.5 px-0 text-center font-bold">{r.draw}</td>
                                <td className="py-2.5 px-0 text-center font-bold">{r.lose}</td>
                                <td className="py-2.5 px-0 text-center font-extrabold">{r.gf}</td>
                                <td className="py-2.5 px-0 text-center font-bold">{r.ga}</td>
                                <td className="py-2.5 px-0 text-center font-extrabold">
                                  {av > 0 ? `+${av}` : av}
                                </td>
                                <td
                                  className={`py-2.5 px-0 text-center text-sm font-black ${ui.ptsCell}`}
                                >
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
              )}

              {/* ================= SEKME 3: KURALLAR ================= */}
              {arenaTab === 'RULES' && (
                <div
                  className={`rounded-2xl border ${ui.cardBg} p-4 flex flex-col gap-3 leading-relaxed`}
                >
                  <div className="text-sm font-black">⚔️ ETML Otonom Düello Ligi Kuralları</div>
                  <div>
                    <strong>1. İlk 12 Maç (1. Devre) Kilidi:</strong> Bültenin kronolojik{' '}
                    <strong>1. maçının başlamasına 1 dakika kala</strong> 1–12. maçlar havuzu
                    kilitlenir ve bu 12 maçtan en az 1 tanesine tahmin girmiş herkes otomatik
                    eşleştirilir.
                  </div>
                  <div>
                    <strong>2. 1. Maçı Kaçıranlar İçin 13–24. Maçlar (2. Devre):</strong> 1. maçı
                    kaçıran yarışmacı 12. maça kadar olan ilk devreye giremez; ancak{' '}
                    <strong>13. maçın başlamasına 1 dakika kalana kadar</strong> 13–24. maçlardan en
                    az 1 tanesine tahmin girerse <strong>13–24. Maçlar (2. Devre)</strong> kurasına
                    otomatik dahil olur.
                  </div>
                  <div>
                    <strong>3. Gol ve Puanlama:</strong> 12 maçlık dilimde yakalanan her doğru skor{' '}
                    <strong>1 Gol</strong> sayılır. Galibiyet <strong>3 Puan</strong>, beraberlik
                    (0-0, 1-1 vb.) <strong>1 Puan</strong>, mağlubiyet <strong>0 Puan</strong> yazar.
                  </div>
                  <div>
                    <strong>4. Sıfır Spoiler & Bağımsız Kupa:</strong> Başlamamış hiçbir maçın
                    tahmini gösterilmez. Düello puanları ana Master/DFO/TFF puanlarını etkilemez.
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