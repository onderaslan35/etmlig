'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import CorporateDuelArena, { DuelBulletinMatch } from '@/components/CorporateDuelArena';
import { supabase } from '@/utils/supabase';
import {
  PORTAL_SESSION_EVENT,
  PortalSession,
  readPortalSession,
  isSuperAdminUser
} from '@/components/PortalAuthGate';
import {
  isNationalTeamName,
  refreshCustomClubsCache
} from '@/components/FavoriteTeamSelector';
import { TEST_ACCOUNTS, getUniqueMatchId } from '@/utils/themeEngine';

const EXCLUDED_IDS = new Set(['mankoman']);

export default function StandaloneDuelPage() {
  const router = useRouter();

  const [session, setSession] = useState<PortalSession | null>(null);
  const [isLight, setIsLight] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  const [bulletinMatches, setBulletinMatches] = useState<DuelBulletinMatch[]>([]);
  const [accountsMap, setAccountsMap] = useState<Record<string, { name: string; favTeam: string }>>(
    {}
  );
  const [liveMap, setLiveMap] = useState<Record<string, any>>({});
  const [officialMatchMap, setOfficialMatchMap] = useState<Record<string, any>>({});

  const trackedIdsRef = useRef<number[]>([]);

  useEffect(() => {
    const syncSession = () => setSession(readPortalSession());
    syncSession();

    const savedTheme = localStorage.getItem('etml_duel_public_theme');
    if (savedTheme === 'light') setIsLight(true);

    window.addEventListener(PORTAL_SESSION_EVENT, syncSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener(PORTAL_SESSION_EVENT, syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadAllDuelData = async () => {
      setLoading(true);
      try {
        await refreshCustomClubsCache();

        const [playersRes, offPlayersRes, sumRes, bultenRes, offMatchRes] = await Promise.all([
          supabase.from('players').select('*'),
          supabase.from('etml_official_players').select('*'),
          supabase.from('etml_standings_summary').select('user_id, oyuncu_adi'),
          supabase
            .from('matches_bulletin')
            .select('week_num, match_index, category, match_date, match_time, home_team, away_team')
            .gte('week_num', 58)
            .order('week_num', { ascending: true })
            .order('match_index', { ascending: true })
            .limit(1000),
          supabase
            .from('etml_official_matches')
            .select('id, week_num, match_index, status, home_score, away_score')
            .gte('week_num', 58)
            .limit(1000)
        ]);

        if (cancelled) return;

        const nextAcc: Record<string, { name: string; favTeam: string }> = {};
        const disabledIds = new Set<string>(EXCLUDED_IDS);

        Object.keys(TEST_ACCOUNTS).forEach((uid) => {
          if (!disabledIds.has(uid)) {
            nextAcc[uid] = { name: TEST_ACCOUNTS[uid].name, favTeam: '' };
          }
        });
        nextAcc['600060'] = { name: 'METE BÜYÜKGÖL', favTeam: '' };

        (offPlayersRes.data || []).forEach((op: any) => {
          const uid = String(op.user_id || '').trim();
          if (!uid) return;
          if (op.is_active === false) {
            disabledIds.add(uid);
            delete nextAcc[uid];
            return;
          }
          const rawFav = String(op.favorite_team || '').trim();
          const fav = isNationalTeamName(rawFav) ? '' : rawFav;
          nextAcc[uid] = {
            name: op.full_name || nextAcc[uid]?.name || uid,
            favTeam: fav || nextAcc[uid]?.favTeam || ''
          };
        });

        (playersRes.data || []).forEach((p: any) => {
          const uid = String(p.username || p.user_id || p.id || '').trim();
          if (!uid || disabledIds.has(uid)) return;
          const rawFav = String(p.favorite_team || '').trim();
          const fav = isNationalTeamName(rawFav) ? '' : rawFav;
          nextAcc[uid] = {
            name: p.name || p.full_name || nextAcc[uid]?.name || uid,
            favTeam: nextAcc[uid]?.favTeam || fav || ''
          };
        });

        (sumRes.data || []).forEach((sr: any) => {
          const uid = String(sr.user_id || '').trim();
          if (uid && !disabledIds.has(uid) && !nextAcc[uid] && sr.oyuncu_adi) {
            nextAcc[uid] = { name: sr.oyuncu_adi, favTeam: '' };
          }
        });

        const mappedBul: DuelBulletinMatch[] = (bultenRes.data || []).map((m: any) => ({
          id: Number(m.match_index),
          week_num: Number(m.week_num),
          category: String(m.category || ''),
          date: String(m.match_date || '').trim(),
          time: String(m.match_time || '').trim(),
          homeTeam: String(m.home_team || ''),
          awayTeam: String(m.away_team || '')
        }));

        const matchIds = mappedBul.map((m) => getUniqueMatchId(m.week_num, m.id));
        trackedIdsRef.current = matchIds;

        const lMap: Record<string, any> = {};
        if (matchIds.length > 0) {
          const { data: liveData } = await supabase
            .from('live_matches')
            .select('id, home_score, away_score, status, elapsed, updated_at')
            .in('id', matchIds);

          (liveData || []).forEach((r: any) => {
            lMap[String(r.id)] = r;
          });
        }

        const oMap: Record<string, any> = {};
        (offMatchRes.data || []).forEach((r: any) => {
          oMap[String(r.id)] = r;
        });

        if (!cancelled) {
          setAccountsMap(nextAcc);
          setBulletinMatches(mappedBul);
          setLiveMap(lMap);
          setOfficialMatchMap(oMap);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadAllDuelData();

    // Canlı maç skorlarını 15 saniyede bir ve Realtime ile anlık senkron tut
    const pullLatestScores = async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const ids = trackedIdsRef.current;
      if (!ids || ids.length === 0) return;

      const [lvRes, offRes] = await Promise.all([
        supabase
          .from('live_matches')
          .select('id, home_score, away_score, status, elapsed, updated_at')
          .in('id', ids),
        supabase
          .from('etml_official_matches')
          .select('id, week_num, match_index, status, home_score, away_score')
          .in('id', ids)
      ]);

      if (lvRes.data) {
        setLiveMap((prev) => {
          const next = { ...prev };
          lvRes.data!.forEach((r: any) => {
            next[String(r.id)] = r;
          });
          return next;
        });
      }
      if (offRes.data) {
        setOfficialMatchMap((prev) => {
          const next = { ...prev };
          offRes.data!.forEach((r: any) => {
            next[String(r.id)] = r;
          });
          return next;
        });
      }
    };

    const pollTimer = setInterval(pullLatestScores, 120_000);
    const ch = supabase
      .channel('etml-standalone-duel-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_matches' }, (payload: any) => {
        if (payload.new && payload.new.id !== undefined) {
          setLiveMap((prev) => ({
            ...prev,
            [String(payload.new.id)]: { ...(prev[String(payload.new.id)] || {}), ...payload.new }
          }));
        }
      })
      .subscribe();

    return () => {
      cancelled = true;
      clearInterval(pollTimer);
      supabase.removeChannel(ch);
    };
  }, []);

  const ui = isLight
    ? {
        appBg: 'bg-[#f2f2f2] text-[#111111]',
        headerBg: 'bg-[#ffffff] border-[#e0e0e0]',
        cardBg: 'bg-[#ffffff] border-[#e2e2e2]',
        subBg: 'bg-[#ededed]',
        divider: 'divide-[#ebebeb] border-[#e2e2e2]',
        rowHover: 'hover:bg-[#f7f7f7]',
        muted: 'text-[#6e6e6e]',
        pillActive: 'bg-[#111111] text-[#ffffff] border-[#111111]',
        pillIdle: 'bg-[#f2f2f2] text-[#333333] border-[#d6d6d6]',
        ptsCell: 'bg-[#f0efe9] text-[#000000]'
      }
    : {
        appBg: 'bg-[#0f0f0f] text-[#f1f1f1]',
        headerBg: 'bg-[#161616] border-[#262626]',
        cardBg: 'bg-[#1d1d1d] border-[#2a2a2a]',
        subBg: 'bg-[#282828]',
        divider: 'divide-[#272727] border-[#2a2a2a]',
        rowHover: 'hover:bg-[#252525]',
        muted: 'text-[#9e9e9e]',
        pillActive: 'bg-[#ffffff] text-[#0f0f0f] border-[#ffffff]',
        pillIdle: 'bg-[#252525] text-[#c4c4c4] border-[#333333]',
        ptsCell: 'bg-[#242424] text-[#ffffff]'
      };

  const isAdminUser = Boolean(
    session?.role === 'player' && isSuperAdminUser(session.userId)
  );

  if (loading) {
    return (
      <div className={`fixed inset-0 z-[235] ${ui.appBg} flex items-center justify-center text-xs font-extrabold`}>
        ⚔️ ETML Düello Ligi yükleniyor...
      </div>
    );
  }

  return (
    <CorporateDuelArena
      session={session}
      isAdminUser={isAdminUser}
      bulletinMatches={bulletinMatches}
      accountsMap={accountsMap}
      predictionsMap={{}}
      liveMap={liveMap}
      officialMatchMap={officialMatchMap}
      ui={ui}
      isLight={isLight}
      nameCaseMode="corporate"
      standalone={true}
      onStandaloneBack={() => router.push('/canli')}
      headerRightExtra={
        <button
          type="button"
          onClick={() => {
            const next = !isLight;
            setIsLight(next);
            localStorage.setItem('etml_duel_public_theme', next ? 'light' : 'dark');
          }}
          title="Açık / Koyu Görünüm"
          className={`px-2.5 h-8 rounded-full text-[11px] font-extrabold border cursor-pointer ${ui.pillIdle}`}
        >
          {isLight ? '🌙 Koyu' : '☀️ Açık'}
        </button>
      }
    />
  );
}