    'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/utils/supabase';
import {
  PORTAL_SESSION_EVENT,
  PortalSession,
  readPortalSession,
  isSuperAdminUser
} from '@/components/PortalAuthGate';
import {
  getClubLogoUrl,
  isNationalTeamName,
  refreshCustomClubsCache
} from '@/components/FavoriteTeamSelector';
import PlayerSeasonDossierModal, {
  DossierMatchItem,
  DossierWeekBonusItem
} from '@/components/PlayerSeasonDossierModal';
import {
  TEST_ACCOUNTS,
  getMatchTimeMs,
  getUniqueMatchId
} from '@/utils/themeEngine';
import { isStrictTffMatch } from '@/utils/tffDetector';

type VisualMode = 'fotmob' | 'ebook-light' | 'ebook-dark';
type NameCaseMode = 'corporate' | 'upper';
type MainSectionTab = 'OVERALL' | 'WEEKLY' | 'PREDICTIONS';
type ScoreCategoryTab = 'MASTER' | 'DFO' | 'TFF' | 'SKOR';

interface SummaryRow {
  master_sira: number;
  user_id: string;
  oyuncu_adi: string;
  dfo_puan: number;
  tff_puan: number;
  bonus_puan: number;
  master_puan: number;
  tam_isabet: number;
}

interface BulletinMatch {
  id: number;
  week_num: number;
  category: string;
  date: string;
  time: string;
  homeTeam: string;
  awayTeam: string;
}

const EXCLUDED_IDS = new Set(['mankoman']);

const OFFICIAL_CHAMPIONS: Record<string, { stars: number; reigning: boolean }> = {
  'OSMAN ALI AYDIN': { stars: 2, reigning: true },
  'ISMAIL EKER': { stars: 1, reigning: true },
  'GAZI AYAN': { stars: 2, reigning: false },
  'RECEP ILHAN KARACA': { stars: 2, reigning: false },
  'RECEP ILAN KARACA': { stars: 2, reigning: false },
  'R ILHAN KARACA': { stars: 2, reigning: false },
  'YAHSI ERKAN': { stars: 1, reigning: false },
  'AHMET BIRCAN': { stars: 1, reigning: false },
  'CEMAL SIVRIKAYA': { stars: 1, reigning: false },
  'HUDAVERDI TOPARDIC': { stars: 1, reigning: false },
  'HUDAVER TOPARDIC': { stars: 1, reigning: false },
  'MURAT KARA': { stars: 1, reigning: false },
  'METE BUYUKGOL': { stars: 1, reigning: false }
};

function stripTrophies(rawName: string): string {
  return String(rawName || '')
    .replace(/(🏆|🇹🇷)+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normKey(s: string): string {
  return stripTrophies(s)
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C')
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatCompetitorName(rawName: string, mode: NameCaseMode): string {
  const clean = stripTrophies(rawName);
  if (!clean) return '';
  if (mode === 'upper') return clean.toLocaleUpperCase('tr-TR');
  return clean
    .toLocaleLowerCase('tr-TR')
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toLocaleUpperCase('tr-TR') + word.slice(1))
    .join(' ');
}

function calcMatchPts(winnerCount: number): number {
  if (winnerCount === 1) return 12;
  if (winnerCount === 2) return 6;
  if (winnerCount === 3) return 5;
  if (winnerCount === 4) return 4;
  if (winnerCount === 5) return 3;
  if (winnerCount === 6) return 2;
  if (winnerCount >= 7) return 1;
  return 0;
}

function CorporateChampionBadge({
  name,
  isLight
}: {
  name: string;
  isLight: boolean;
}) {
  const gradId = useId().replace(/:/g, '');
  const info = OFFICIAL_CHAMPIONS[normKey(name)];
  if (!info || info.stars <= 0) return null;

  return (
    <span
      title={
        info.reigning
          ? `${info.stars} Şampiyonluk • Son Şampiyon`
          : `${info.stars} Şampiyonluk`
      }
      className={`inline-flex items-center gap-1 px-1.5 py-[1px] rounded text-[10px] font-bold shrink-0 select-none border ${
        info.reigning
          ? isLight
            ? 'bg-amber-50 text-amber-800 border-amber-300'
            : 'bg-amber-500/15 text-amber-300 border-amber-400/35'
          : isLight
          ? 'bg-[#f3f1e8] text-[#785c12] border-[#d8cfa8]'
          : 'bg-[#262318] text-[#d8b75c] border-[#423a22]'
      }`}
    >
      <svg viewBox="0 0 20 20" className="w-3 h-3 shrink-0">
        <defs>
          <linearGradient id={`corpCup-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#CA8A04" />
          </linearGradient>
        </defs>
        <path
          d="M5 3h10v4.5c0 2.9-2.1 5.1-5 5.4V15h3v2H7v-2h3v-2.1C7.1 12.6 5 10.4 5 7.5V3zm-2 1.5h2v3c-1.2-.2-2-1.1-2-2.3v-.7zm14 0v.7c0 1.2-.8 2.1-2 2.3v-3h2z"
          fill={`url(#corpCup-${gradId})`}
        />
      </svg>
      <span>{info.stars > 1 ? `${info.stars}★` : '★'}</span>
    </span>
  );
}

export default function KurumsalTestPage() {
  const [session, setSession] = useState(null as PortalSession | null);
  const [authChecked, setAuthChecked] = useState(false);

  const [visualMode, setVisualMode] = useState('fotmob' as VisualMode);
  const [nameCaseMode, setNameCaseMode] = useState('corporate' as NameCaseMode);
  const [sectionTab, setSectionTab] = useState('OVERALL' as MainSectionTab);
  const [categoryTab, setCategoryTab] = useState('MASTER' as ScoreCategoryTab);
  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [accountsMap, setAccountsMap] = useState(
    {} as Record<string, { name: string; favTeam: string }>
  );
  const [summaryRows, setSummaryRows] = useState([] as SummaryRow[]);
  const [bulletinMatches, setBulletinMatches] = useState([] as BulletinMatch[]);
  const [liveMap, setLiveMap] = useState({} as Record<string, any>);
  const [officialMatchMap, setOfficialMatchMap] = useState({} as Record<string, any>);
  const [predictionsMap, setPredictionsMap] = useState({} as Record<string, string>);
  const [historicalSplitMap, setHistoricalSplitMap] = useState(
    {} as Record<string, { dfoSkor: number; tffSkor: number }>
  );
  const [pastPredCountMap, setPastPredCountMap] = useState({} as Record<string, number>);
  const [firstRecentWeek, setFirstRecentWeek] = useState(9999);
  const [predStatsReady, setPredStatsReady] = useState(false);
  const [selectedWeek, setSelectedWeek] = useState(0);
  const [expandedMatchUid, setExpandedMatchUid] = useState(null as string | null);

  const [selectedDossierPlayerId, setSelectedDossierPlayerId] = useState(null as string | null);
  const [dossierMatches, setDossierMatches] = useState([] as DossierMatchItem[]);
  const [dossierWeeks, setDossierWeeks] = useState([] as DossierWeekBonusItem[]);
  const [dossierLoaded, setDossierLoaded] = useState(false);

  useEffect(() => {
    const syncSession = () => {
      setSession(readPortalSession());
      setAuthChecked(true);
    };
    syncSession();

    const savedVisual = localStorage.getItem('etml_corp_test_visual') as VisualMode | null;
    if (savedVisual && ['fotmob', 'ebook-light', 'ebook-dark'].includes(savedVisual)) {
      setVisualMode(savedVisual);
    }
    const savedCase = localStorage.getItem('etml_corp_test_case') as NameCaseMode | null;
    if (savedCase && ['corporate', 'upper'].includes(savedCase)) {
      setNameCaseMode(savedCase);
    }

    window.addEventListener(PORTAL_SESSION_EVENT, syncSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener(PORTAL_SESSION_EVENT, syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  const isAuthorizedTester = useMemo(() => {
    if (typeof window !== 'undefined') {
      const h = window.location.hostname;
      if (h === 'localhost' || h === '127.0.0.1') return true;
    }
    if (!session || session.role !== 'player') return false;
    const isOnder = normKey(session.name || '').includes('ONDER ASLAN');
    return isOnder || isSuperAdminUser(session.userId);
  }, [session]);

  useEffect(() => {
    if (!authChecked || !isAuthorizedTester) {
      setLoading(false);
      return;
    }

    const loadAllData = async () => {
      setLoading(true);
      try {
        const [playersRes, offPlayersRes, sumRes, bultenRes] = await Promise.all([
          supabase.from('players').select('*'),
          supabase.from('etml_official_players').select('*'),
          supabase
            .from('etml_standings_summary')
            .select(
              'master_sira, user_id, oyuncu_adi, dfo_puan, tff_puan, bonus_puan, master_puan, tam_isabet'
            )
            .order('master_sira', { ascending: true }),
          supabase
            .from('matches_bulletin')
            .select(
              'week_num, match_index, category, match_date, match_time, home_team, away_team'
            )
            .gte('week_num', 41)
            .order('week_num', { ascending: true })
            .order('match_index', { ascending: true })
            .limit(500),
          refreshCustomClubsCache()
        ]);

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

        setAccountsMap(nextAcc);
        setSummaryRows((sumRes.data || []) as SummaryRow[]);

        const mappedBul: BulletinMatch[] = (bultenRes.data || []).map((m: any) => ({
          id: Number(m.match_index),
          week_num: Number(m.week_num),
          category: String(m.category || ''),
          date: String(m.match_date || '').trim(),
          time: String(m.match_time || '').trim(),
          homeTeam: String(m.home_team || ''),
          awayTeam: String(m.away_team || '')
        }));
        setBulletinMatches(mappedBul);

        const weeks = Array.from(new Set(mappedBul.map((m) => m.week_num))).sort(
          (a, b) => a - b
        );
        const recentWeeks = weeks.slice(-4);
        const defaultWk = weeks[weeks.length - 1] || 41;
        setSelectedWeek(defaultWk);

        if (recentWeeks.length > 0) {
          const matchIds = mappedBul
            .filter((m) => recentWeeks.includes(m.week_num))
            .map((m) => getUniqueMatchId(m.week_num, m.id));

          const [liveRes, offMatchRes, ...predChunks] = await Promise.all([
            supabase
              .from('live_matches')
              .select('id, home_score, away_score, status, elapsed, updated_at')
              .in('id', matchIds),
            supabase
              .from('etml_official_matches')
              .select(
                'id, week_num, match_index, status, pool_type, home_score, away_score, points_awarded, winner_ids'
              )
              .in('week_num', recentWeeks)
              .limit(400),
            ...recentWeeks.map((wk) =>
              supabase
                .from('player_predictions')
                .select('user_id, week_num, match_index, predicted_score')
                .eq('week_num', wk)
                .limit(1600)
            )
          ]);

          const lMap: Record<string, any> = {};
          (liveRes.data || []).forEach((r: any) => {
            lMap[String(r.id)] = r;
          });
          setLiveMap(lMap);

          const oMap: Record<string, any> = {};
          (offMatchRes.data || []).forEach((r: any) => {
            oMap[String(r.id)] = r;
          });
          setOfficialMatchMap(oMap);

          const pMap: Record<string, string> = {};
          predChunks.forEach((chunk: any) => {
            (chunk.data || []).forEach((pr: any) => {
              const uid = String(pr.user_id || '').trim();
              if (!uid || EXCLUDED_IDS.has(uid)) return;
              const sc = String(pr.predicted_score || '')
                .replace(/\s+/g, '')
                .replace(':', '-');
              if (sc) pMap[`${uid}-${pr.week_num}-${pr.match_index}`] = sc;
            });
          });
          setPredictionsMap(pMap);
        }

        // Tüm sezon biten resmi maçlardan DFO Skor ve TFF Skor ayrımını çıkar
        let allFinOff: any[] = [];
        let fromIdx = 0;
        const stepSize = 1000;
        let hasMoreOff = true;
        while (hasMoreOff) {
          const { data: offChunk } = await supabase
            .from('etml_official_matches')
            .select('pool_type, winner_ids')
            .eq('status', 'FINISHED')
            .range(fromIdx, fromIdx + stepSize - 1);
          if (offChunk && offChunk.length > 0) {
            allFinOff = [...allFinOff, ...offChunk];
            if (offChunk.length < stepSize) hasMoreOff = false;
            else fromIdx += stepSize;
          } else {
            hasMoreOff = false;
          }
        }

        const splitLookup: Record<string, { dfoSkor: number; tffSkor: number }> = {};
        allFinOff.forEach((m: any) => {
          const isTffPool = m.pool_type === 'TFF';
          (m.winner_ids || []).forEach((wIdRaw: any) => {
            const uid = String(wIdRaw || '').trim();
            if (!uid) return;
            if (!splitLookup[uid]) splitLookup[uid] = { dfoSkor: 0, tffSkor: 0 };
            if (isTffPool) splitLookup[uid].tffSkor += 1;
            else splitLookup[uid].dfoSkor += 1;
          });
        });
        setHistoricalSplitMap(splitLookup);

        // Arka planda her yarışmacının bugüne kadarki toplam oynanan tahmin sayısını say
        const firstRecentWk = recentWeeks[0] || 9999;
        setFirstRecentWeek(firstRecentWk);
        const activeUids = Object.keys(nextAcc).filter((id) => !EXCLUDED_IDS.has(id));

        (async () => {
          const pastCounts: Record<string, number> = {};
          const batchSize = 18;
          for (let i = 0; i < activeUids.length; i += batchSize) {
            const slice = activeUids.slice(i, i + batchSize);
            await Promise.all(
              slice.map(async (uid) => {
                const { count } = await supabase
                  .from('player_predictions')
                  .select('*', { count: 'exact', head: true })
                  .eq('user_id', uid)
                  .lt('week_num', firstRecentWk)
                  .gte('predicted_score', '0')
                  .lt('predicted_score', 'A');
                pastCounts[uid] = Number(count || 0);
              })
            );
          }
          setPastPredCountMap(pastCounts);
          setPredStatsReady(true);
        })();
      } finally {
        setLoading(false);
      }
    };

    loadAllData();
  }, [authChecked, isAuthorizedTester]);

  const openPlayerDossier = async (uid: string) => {
    setSelectedDossierPlayerId(uid);
    if (dossierLoaded) return;
    setDossierLoaded(true);

    const matchCols =
      'id, week_num, match_index, category, pool_type, match_date, match_time, home_team, away_team, home_score, away_score, status, winner_ids, points_awarded';
    const weekCols =
      'week_num, is_completed, bonus_enabled, puan_lideri_ids, puan_bonus, skor_krali_ids, skor_bonus';

    const [mRes, wRes] = await Promise.all([
      supabase
        .from('etml_official_matches')
        .select(matchCols)
        .order('week_num', { ascending: true })
        .order('match_index', { ascending: true })
        .limit(1500),
      supabase
        .from('etml_official_weeks')
        .select(weekCols)
        .order('week_num', { ascending: true })
    ]);

    setDossierMatches((mRes.data || []) as DossierMatchItem[]);
    setDossierWeeks((wRes.data || []) as DossierWeekBonusItem[]);
  };

  const availableWeeks = useMemo(() => {
    return Array.from(new Set(bulletinMatches.map((m) => m.week_num)))
      .sort((a, b) => b - a)
      .slice(0, 4);
  }, [bulletinMatches]);

  // Canlı + Kesin Genel Puan Hesaplaması
  const overallStandings = useMemo(() => {
    const activeIds = Object.keys(accountsMap).filter((id) => !EXCLUDED_IDS.has(id));
    const tableMap: Record<
      string,
      {
        id: string;
        rawName: string;
        favTeam: string;
        baseRank: number;
        dfo: number;
        tff: number;
        bonus: number;
        master: number;
        skor: number;
        dfoSkor: number;
        tffSkor: number;
        totalPreds: number;
        liveAddPts: number;
        liveAddDfoPts: number;
        liveAddTffPts: number;
        liveAddSkor: number;
      }
    > = {};

    summaryRows.forEach((r) => {
      const uid = String(r.user_id || '').trim();
      if (!uid || EXCLUDED_IDS.has(uid)) return;
      const hist = historicalSplitMap[uid];
      tableMap[uid] = {
        id: uid,
        rawName: accountsMap[uid]?.name || r.oyuncu_adi || uid,
        favTeam: accountsMap[uid]?.favTeam || '',
        baseRank: Number(r.master_sira || 99),
        dfo: Number(r.dfo_puan || 0),
        tff: Number(r.tff_puan || 0),
        bonus: Number(r.bonus_puan || 0),
        master: Number(r.master_puan || 0),
        skor: Number(r.tam_isabet || 0),
        dfoSkor: hist?.dfoSkor || 0,
        tffSkor: hist?.tffSkor || 0,
        totalPreds: pastPredCountMap[uid] || 0,
        liveAddPts: 0,
        liveAddDfoPts: 0,
        liveAddTffPts: 0,
        liveAddSkor: 0
      };
    });

    activeIds.forEach((uid) => {
      if (!tableMap[uid]) {
        const hist = historicalSplitMap[uid];
        tableMap[uid] = {
          id: uid,
          rawName: accountsMap[uid]?.name || uid,
          favTeam: accountsMap[uid]?.favTeam || '',
          baseRank: 99,
          dfo: 0,
          tff: 0,
          bonus: 0,
          master: 0,
          skor: 0,
          dfoSkor: hist?.dfoSkor || 0,
          tffSkor: hist?.tffSkor || 0,
          totalPreds: pastPredCountMap[uid] || 0,
          liveAddPts: 0,
          liveAddDfoPts: 0,
          liveAddTffPts: 0,
          liveAddSkor: 0
        };
      }
    });

    const nowMs = Date.now();
    const allPlayerIds = Object.keys(tableMap);

    bulletinMatches.forEach((m) => {
      const uidStr = String(getUniqueMatchId(m.week_num, m.id));
      const off = officialMatchMap[uidStr];
      const lv = liveMap[uidStr];

      // Son 4 haftadaki oynanmış veya şu an canlı oynanan maçların tahmin sayısını ekle
      if (m.week_num >= firstRecentWeek) {
        const isOffFinished = off?.status === 'FINISHED';
        const isLvPlayedOrLive =
          off?.status !== 'POSTPONED' &&
          Boolean(
            lv &&
              [
                'LIVE',
                '1H',
                '2H',
                'HT',
                'ET',
                'P',
                'WAITING_APPROVAL',
                'FINISHED',
                'FT',
                'AET',
                'PEN'
              ].includes(lv.status)
          );

        if (isOffFinished || isLvPlayedOrLive) {
          allPlayerIds.forEach((pid) => {
            const pr = predictionsMap[`${pid}-${m.week_num}-${m.id}`];
            if (pr && /^\d+-\d+$/.test(pr)) {
              tableMap[pid].totalPreds += 1;
            }
          });
        }
      }

      if (off && (off.status === 'FINISHED' || off.status === 'POSTPONED')) return;

      if (!lv || !['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'WAITING_APPROVAL'].includes(lv.status)) {
        return;
      }
      if (!lv.home_score || lv.home_score === '-' || !lv.away_score || lv.away_score === '-') {
        return;
      }
      const kMs = getMatchTimeMs(m.date, m.time);
      if (kMs > 0 && nowMs < kMs) return;

      const targetSc = `${lv.home_score}-${lv.away_score}`;
      const winners = allPlayerIds.filter(
        (pid) => predictionsMap[`${pid}-${m.week_num}-${m.id}`] === targetSc
      );
      const pts = calcMatchPts(winners.length);
      const isTff = isStrictTffMatch(m.category, m.homeTeam, m.awayTeam, off?.pool_type);

      winners.forEach((pid) => {
        tableMap[pid].master += pts;
        tableMap[pid].skor += 1;
        tableMap[pid].liveAddPts += pts;
        tableMap[pid].liveAddSkor += 1;
        if (isTff) {
          tableMap[pid].tff += pts;
          tableMap[pid].tffSkor += 1;
          tableMap[pid].liveAddTffPts += pts;
        } else {
          tableMap[pid].dfo += pts;
          tableMap[pid].dfoSkor += 1;
          tableMap[pid].liveAddDfoPts += pts;
        }
      });
    });

    const rows = Object.values(tableMap);
    rows.sort((a, b) => {
      if (categoryTab === 'DFO') {
        return b.dfo - a.dfo || b.dfoSkor - a.dfoSkor || a.rawName.localeCompare(b.rawName, 'tr');
      }
      if (categoryTab === 'TFF') {
        return b.tff - a.tff || b.tffSkor - a.tffSkor || a.rawName.localeCompare(b.rawName, 'tr');
      }
      if (categoryTab === 'SKOR') {
        return b.skor - a.skor || b.master - a.master || a.rawName.localeCompare(b.rawName, 'tr');
      }
      return b.master - a.master || b.skor - a.skor || a.rawName.localeCompare(b.rawName, 'tr');
    });

    const q = normKey(searchQuery);
    return rows
      .map((item, idx) => ({ ...item, displayRank: idx + 1 }))
      .filter((item) => !q || normKey(item.rawName).includes(q));
  }, [
    accountsMap,
    summaryRows,
    bulletinMatches,
    officialMatchMap,
    liveMap,
    predictionsMap,
    historicalSplitMap,
    pastPredCountMap,
    firstRecentWeek,
    categoryTab,
    searchQuery
  ]);

  // Seçili Hafta Puan Tablosu ve Maçları
  const weekMatches = useMemo(() => {
    return bulletinMatches.filter((m) => m.week_num === selectedWeek);
  }, [bulletinMatches, selectedWeek]);

  const weeklyStandings = useMemo(() => {
    const wMap: Record<
      string,
      {
        id: string;
        rawName: string;
        favTeam: string;
        dfo: number;
        tff: number;
        master: number;
        skor: number;
        liveAdd: number;
      }
    > = {};

    Object.keys(accountsMap).forEach((uid) => {
      if (EXCLUDED_IDS.has(uid)) return;
      wMap[uid] = {
        id: uid,
        rawName: accountsMap[uid].name,
        favTeam: accountsMap[uid].favTeam,
        dfo: 0,
        tff: 0,
        master: 0,
        skor: 0,
        liveAdd: 0
      };
    });

    weekMatches.forEach((m) => {
      const uidStr = String(getUniqueMatchId(m.week_num, m.id));
      const off = officialMatchMap[uidStr];
      const lv = liveMap[uidStr];
      const isTff = isStrictTffMatch(m.category, m.homeTeam, m.awayTeam, off?.pool_type);

      if (off && off.status === 'FINISHED') {
        const pts = Number(off.points_awarded || 0);
        (off.winner_ids || []).forEach((pid: string) => {
          if (!wMap[pid]) return;
          wMap[pid].master += pts;
          wMap[pid].skor += 1;
          if (isTff) wMap[pid].tff += pts;
          else wMap[pid].dfo += pts;
        });
      } else if (
        lv &&
        ['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'WAITING_APPROVAL', 'FINISHED', 'FT'].includes(
          lv.status
        ) &&
        lv.home_score &&
        lv.home_score !== '-' &&
        lv.away_score &&
        lv.away_score !== '-'
      ) {
        const targetSc = `${lv.home_score}-${lv.away_score}`;
        const winners = Object.keys(wMap).filter(
          (pid) => predictionsMap[`${pid}-${m.week_num}-${m.id}`] === targetSc
        );
        const pts = calcMatchPts(winners.length);
        const isLive = !['FINISHED', 'FT'].includes(lv.status);

        winners.forEach((pid) => {
          wMap[pid].master += pts;
          wMap[pid].skor += 1;
          if (isLive) wMap[pid].liveAdd += pts;
          if (isTff) wMap[pid].tff += pts;
          else wMap[pid].dfo += pts;
        });
      }
    });

    const q = normKey(searchQuery);
    return Object.values(wMap)
      .filter((r) => r.master > 0 || r.skor > 0)
      .sort((a, b) => b.master - a.master || b.skor - a.skor || a.rawName.localeCompare(b.rawName, 'tr'))
      .map((item, idx) => ({ ...item, displayRank: idx + 1 }))
      .filter((item) => !q || normKey(item.rawName).includes(q));
  }, [accountsMap, weekMatches, officialMatchMap, liveMap, predictionsMap, searchQuery]);

  const dossierDirectory = useMemo(() => {
    const dir: Record<string, { name: string; favoriteTeam?: string }> = {};
    Object.keys(accountsMap).forEach((uid) => {
      dir[uid] = {
        name: accountsMap[uid].name,
        favoriteTeam: accountsMap[uid].favTeam
      };
    });
    return dir;
  }, [accountsMap]);

  const isLight = visualMode === 'ebook-light';

  const ui = isLight
    ? {
        pageBg: 'bg-[#f4f3ef] text-[#111111]',
        cardBg: 'bg-[#ffffff] border-[#d6d5d0]',
        subBg: 'bg-[#ebeae4]',
        divider: 'divide-[#e2e1dc] border-[#d6d5d0]',
        rowHover: 'hover:bg-[#f0efe9]',
        muted: 'text-[#5c5c58]',
        pillActive: 'bg-[#111111] text-[#ffffff] border-[#111111]',
        pillIdle: 'bg-[#ffffff] text-[#333333] border-[#ccccc6] hover:border-[#111111]',
        liveBadge: 'bg-[#00985f] text-white',
        ptsHeadBg: 'bg-[#e8e7e0] text-[#111111]',
        ptsCellBg: 'bg-[#f0efe9] text-[#000000]',
        inputBg: 'bg-[#ffffff] border-[#ccccc6] text-[#111111]'
      }
    : visualMode === 'ebook-dark'
    ? {
        pageBg: 'bg-[#000000] text-[#f5f5f5]',
        cardBg: 'bg-[#0d0d0d] border-[#292929]',
        subBg: 'bg-[#1a1a1a]',
        divider: 'divide-[#222222] border-[#292929]',
        rowHover: 'hover:bg-[#181818]',
        muted: 'text-[#9a9a9a]',
        pillActive: 'bg-[#ffffff] text-[#000000] border-[#ffffff]',
        pillIdle: 'bg-[#111111] text-[#c4c4c4] border-[#2e2e2e] hover:border-[#ffffff]',
        liveBadge: 'bg-[#00985f] text-white',
        ptsHeadBg: 'bg-[#1d1d1d] text-[#ffffff]',
        ptsCellBg: 'bg-[#171717] text-[#ffffff]',
        inputBg: 'bg-[#111111] border-[#2e2e2e] text-[#f5f5f5]'
      }
    : {
        pageBg: 'bg-[#0f0f0f] text-[#f1f1f1]',
        cardBg: 'bg-[#1c1c1c] border-[#2b2b2b]',
        subBg: 'bg-[#252525]',
        divider: 'divide-[#262626] border-[#2b2b2b]',
        rowHover: 'hover:bg-[#252525]',
        muted: 'text-[#9e9e9e]',
        pillActive: 'bg-[#ffffff] text-[#0f0f0f] border-[#ffffff]',
        pillIdle:
          'bg-[#1c1c1c] text-[#b8b8b8] border-[#2e2e2e] hover:bg-[#262626] hover:text-white',
        liveBadge: 'bg-[#00985f] text-white',
        ptsHeadBg: 'bg-[#272727] text-[#ffffff]',
        ptsCellBg: 'bg-[#242424] text-[#ffffff]',
        inputBg: 'bg-[#141414] border-[#2e2e2e] text-[#f1f1f1]'
      };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#0f0f0f] text-[#9e9e9e] flex items-center justify-center p-6 text-sm">
        Yükleniyor...
      </div>
    );
  }

  if (!isAuthorizedTester) {
    return (
      <div className="min-h-screen bg-[#0f0f0f] text-[#f1f1f1] flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="max-w-md w-full rounded-2xl border border-[#2b2b2b] bg-[#1c1c1c] p-6">
          <h1 className="text-sm font-bold">Özel Tasarım Test Alanı</h1>
          <p className="text-xs text-[#9e9e9e] mt-2">
            Bu test sayfası yalnızca yönetici önizlemesi için aktiftir.
          </p>
          <Link
            href="/"
            className="mt-5 inline-block px-4 py-2 rounded-full bg-white text-black text-xs font-semibold"
          >
            ← Ana Ekrana Dön
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${ui.pageBg} px-2 sm:px-6 py-4 pb-20 font-sans transition-colors`}>
      <div className="max-w-[1140px] mx-auto flex flex-col gap-3.5">
        {/* ÜST KONTROL VE TEMA LABORATUVARI BARI */}
        <div className={`rounded-2xl border ${ui.cardBg} px-3.5 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2.5`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#00985f] text-white">
              KURUMSAL TEST
            </span>
            <h1 className="text-sm sm:text-[15px] font-bold tracking-tight">
              Elit Tahmin Master Ligi
            </h1>
            <span className={`text-xs ${ui.muted} hidden sm:inline`}>
              • Yalnızca Önder Aslan oturumunda görünür
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* YAZI TİPİ ŞALTERİ: Ad Soyad vs BÜYÜK HARF */}
            <div className={`inline-flex items-center rounded-full p-0.5 border ${ui.cardBg}`}>
              <button
                type="button"
                onClick={() => {
                  setNameCaseMode('corporate');
                  localStorage.setItem('etml_corp_test_case', 'corporate');
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                  nameCaseMode === 'corporate' ? ui.pillActive : ui.muted
                }`}
              >
                Ad Soyad
              </button>
              <button
                type="button"
                onClick={() => {
                  setNameCaseMode('upper');
                  localStorage.setItem('etml_corp_test_case', 'upper');
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                  nameCaseMode === 'upper' ? ui.pillActive : ui.muted
                }`}
              >
                BÜYÜK HARF
              </button>
            </div>

            {/* FOTMOB ZEMİN ŞALTERİ */}
            <div className={`inline-flex items-center rounded-full p-0.5 border ${ui.cardBg}`}>
              {(
                [
                  { id: 'fotmob', label: 'Gri' },
                  { id: 'ebook-light', label: 'E-Kitap (B/S)' },
                  { id: 'ebook-dark', label: 'E-Kitap (S/B)' }
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setVisualMode(m.id);
                    localStorage.setItem('etml_corp_test_visual', m.id);
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                    visualMode === m.id ? ui.pillActive : ui.muted
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <Link
              href="/canli"
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border ${ui.pillIdle}`}
            >
              ← Mevcut Ekrana Dön
            </Link>
          </div>
        </div>

        {/* ANA MODÜL SEKMELERİ VE ARAMA */}
        <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
          <div className={`px-3.5 sm:px-5 py-3 border-b ${ui.divider} flex flex-wrap items-center justify-between gap-2.5`}>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'OVERALL', label: 'Genel Puan Tablosu' },
                  { key: 'WEEKLY', label: 'Haftalık Bülten Puanı' },
                  { key: 'PREDICTIONS', label: 'Maçlar & Tahminler' }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setSectionTab(tab.key)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                    sectionTab === tab.key ? ui.pillActive : ui.pillIdle
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              {(sectionTab === 'WEEKLY' || sectionTab === 'PREDICTIONS') &&
                availableWeeks.length > 0 && (
                  <select
                    value={selectedWeek}
                    onChange={(e) => setSelectedWeek(Number(e.target.value))}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border outline-none cursor-pointer ${ui.inputBg}`}
                  >
                    {availableWeeks.map((wk) => (
                      <option key={wk} value={wk} className="bg-[#1c1c1c] text-white">
                        {wk}. Hafta Bülteni
                      </option>
                    ))}
                  </select>
                )}

              {sectionTab !== 'PREDICTIONS' && (
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Yarışmacı ara..."
                  className={`flex-1 sm:w-48 px-3.5 py-1.5 rounded-full text-xs border outline-none ${ui.inputBg}`}
                />
              )}
            </div>
          </div>

          {loading ? (
            <div className={`p-12 text-center text-xs ${ui.muted}`}>
              Veriler yükleniyor...
            </div>
          ) : (
            <>
              {/* ========================================================= */}
              {/* SEKME 1: KURUMSAL GENEL PUAN TABLOSU                       */}
              {/* ========================================================= */}
              {sectionTab === 'OVERALL' && (
                <>
                  <div className={`px-3.5 sm:px-5 py-2.5 border-b ${ui.divider} flex flex-wrap items-center justify-between gap-2`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { key: 'MASTER', label: 'Master Genel' },
                          { key: 'DFO', label: 'DFO (Avrupa)' },
                          { key: 'TFF', label: 'TFF (Türkiye)' },
                          { key: 'SKOR', label: 'Tam İsabet Krallığı (Skor)' }
                        ] as const
                      ).map((ct) => (
                        <button
                          key={ct.key}
                          type="button"
                          onClick={() => setCategoryTab(ct.key)}
                          className={`px-3 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer transition-colors ${
                            categoryTab === ct.key ? ui.subBg : ui.muted
                          }`}
                        >
                          {ct.label}
                        </button>
                      ))}
                    </div>
                    <span className={`text-[11px] ${ui.muted}`}>
                      Toplam {overallStandings.length} yarışmacı
                    </span>
                  </div>

                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse tabular-nums">
                      <thead>
                        <tr className={`border-b ${ui.divider} text-[11px] font-semibold ${ui.muted}`}>
                          <th className="py-2.5 pl-3 pr-1.5 w-11 text-center">#</th>
                          <th className="py-2.5 px-2.5">Yarışmacı</th>

                          {categoryTab === 'MASTER' && (
                            <>
                              <th className="py-2.5 px-2 text-center w-14 sm:w-16">DFO</th>
                              <th className="py-2.5 px-2 text-center w-14 sm:w-16">TFF</th>
                              <th className="py-2.5 px-2 text-center w-14 sm:w-16 hidden sm:table-cell">
                                Bonus
                              </th>
                              <th className="py-2.5 px-2 text-center w-14 sm:w-16">İsabet</th>
                              <th className={`py-2.5 px-2.5 text-center w-16 sm:w-20 font-bold ${ui.ptsHeadBg}`}>
                                PUAN
                              </th>
                            </>
                          )}

                          {categoryTab === 'DFO' && (
                            <>
                              <th className="py-2.5 px-2.5 text-center w-20 sm:w-24">DFO Skor</th>
                              <th className={`py-2.5 px-2.5 text-center w-20 sm:w-24 font-bold ${ui.ptsHeadBg}`}>
                                DFO Puan
                              </th>
                            </>
                          )}

                          {categoryTab === 'TFF' && (
                            <>
                              <th className="py-2.5 px-2.5 text-center w-20 sm:w-24">TFF Skor</th>
                              <th className={`py-2.5 px-2.5 text-center w-20 sm:w-24 font-bold ${ui.ptsHeadBg}`}>
                                TFF Puan
                              </th>
                            </>
                          )}

                          {categoryTab === 'SKOR' && (
                            <>
                              <th className="py-2.5 px-2 text-center w-16 sm:w-20 hidden sm:table-cell">
                                DFO Skor
                              </th>
                              <th className="py-2.5 px-2 text-center w-16 sm:w-20 hidden sm:table-cell">
                                TFF Skor
                              </th>
                              <th className="py-2.5 px-2 text-center w-16 sm:w-20">Tahmin</th>
                              <th className="py-2.5 px-2 text-center w-16 sm:w-20">İsabet %</th>
                              <th className={`py-2.5 px-2.5 text-center w-16 sm:w-20 font-bold ${ui.ptsHeadBg}`}>
                                SKOR
                              </th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${ui.divider} text-[13px]`}>
                        {overallStandings.map((row) => {
                          const logoUrl = row.favTeam ? getClubLogoUrl(row.favTeam) : '';
                          const isCurrentUser =
                            session?.role === 'player' &&
                            String(session.userId) === String(row.id);

                          const barColor =
                            row.displayRank === 1
                              ? '#00985f'
                              : row.displayRank <= 3
                              ? '#8bc34a'
                              : row.displayRank <= 10
                              ? '#2196f3'
                              : row.displayRank > 50
                              ? '#e53935'
                              : '';

                          const rankDiff =
                            categoryTab === 'MASTER' && row.baseRank < 90
                              ? row.baseRank - row.displayRank
                              : 0;

                          const activeLiveBadgeVal =
                            categoryTab === 'DFO'
                              ? row.liveAddDfoPts
                              : categoryTab === 'TFF'
                              ? row.liveAddTffPts
                              : categoryTab === 'SKOR'
                              ? row.liveAddSkor
                              : row.liveAddPts;

                          const hitPctText =
                            row.totalPreds > 0
                              ? `%${((row.skor / row.totalPreds) * 100).toFixed(2)}`
                              : '%0.00';

                          return (
                            <tr
                              key={row.id}
                              onClick={() => openPlayerDossier(row.id)}
                              className={`${ui.rowHover} ${
                                isCurrentUser ? ui.subBg : ''
                              } cursor-pointer transition-colors`}
                            >
                              <td className="py-2.5 pl-3 pr-1.5 text-center relative font-semibold">
                                {barColor && (
                                  <span
                                    style={{ backgroundColor: barColor }}
                                    className="absolute left-0 top-1.5 bottom-1.5 w-[3.5px] rounded-r"
                                  />
                                )}
                                <div className="inline-flex items-center justify-center gap-1">
                                  <span>{row.displayRank}</span>
                                  {rankDiff > 0 && (
                                    <span className="text-[9px] text-[#00c47c] font-bold">▲</span>
                                  )}
                                  {rankDiff < 0 && (
                                    <span className="text-[9px] text-[#e53935] font-bold">▼</span>
                                  )}
                                </div>
                              </td>

                              <td className="py-2.5 px-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    {logoUrl ? (
                                      <img
                                        src={logoUrl}
                                        alt={row.favTeam}
                                        title={row.favTeam}
                                        className="w-5 h-5 object-contain shrink-0"
                                        loading="lazy"
                                      />
                                    ) : (
                                      <span
                                        className={`w-5 h-5 rounded-full ${ui.subBg} inline-flex items-center justify-center text-[9.5px] font-bold ${ui.muted} shrink-0`}
                                      >
                                        {stripTrophies(row.rawName).slice(0, 2)}
                                      </span>
                                    )}
                                    <span className="font-semibold tracking-[-0.01em] truncate">
                                      {formatCompetitorName(row.rawName, nameCaseMode)}
                                    </span>
                                    <CorporateChampionBadge
                                      name={row.rawName}
                                      isLight={isLight}
                                    />
                                  </div>

                                  {activeLiveBadgeVal > 0 && (
                                    <span
                                      className={`shrink-0 px-1.5 py-[2px] rounded-[4px] text-[10.5px] font-bold leading-none ${ui.liveBadge}`}
                                    >
                                      +{activeLiveBadgeVal}
                                    </span>
                                  )}
                                </div>
                              </td>

                              {categoryTab === 'MASTER' && (
                                <>
                                  <td className={`py-2.5 px-2 text-center font-medium ${ui.muted}`}>
                                    {row.dfo}
                                  </td>
                                  <td className={`py-2.5 px-2 text-center font-medium ${ui.muted}`}>
                                    {row.tff}
                                  </td>
                                  <td className={`py-2.5 px-2 text-center font-medium hidden sm:table-cell ${ui.muted}`}>
                                    {row.bonus > 0 ? `+${row.bonus}` : '0'}
                                  </td>
                                  <td className="py-2.5 px-2 text-center font-semibold">
                                    {row.skor}
                                  </td>
                                  <td className={`py-2.5 px-2.5 text-center font-extrabold ${ui.ptsCellBg}`}>
                                    {row.master}
                                  </td>
                                </>
                              )}

                              {categoryTab === 'DFO' && (
                                <>
                                  <td className="py-2.5 px-2.5 text-center font-semibold">
                                    {row.dfoSkor}
                                  </td>
                                  <td className={`py-2.5 px-2.5 text-center font-extrabold ${ui.ptsCellBg}`}>
                                    {row.dfo}
                                  </td>
                                </>
                              )}

                              {categoryTab === 'TFF' && (
                                <>
                                  <td className="py-2.5 px-2.5 text-center font-semibold">
                                    {row.tffSkor}
                                  </td>
                                  <td className={`py-2.5 px-2.5 text-center font-extrabold ${ui.ptsCellBg}`}>
                                    {row.tff}
                                  </td>
                                </>
                              )}

                              {categoryTab === 'SKOR' && (
                                <>
                                  <td className={`py-2.5 px-2 text-center font-medium hidden sm:table-cell ${ui.muted}`}>
                                    {row.dfoSkor}
                                  </td>
                                  <td className={`py-2.5 px-2 text-center font-medium hidden sm:table-cell ${ui.muted}`}>
                                    {row.tffSkor}
                                  </td>
                                  <td className={`py-2.5 px-2 text-center font-medium ${ui.muted}`}>
                                    {predStatsReady ? row.totalPreds : '...'}
                                  </td>
                                  <td className="py-2.5 px-2 text-center font-semibold text-[#00c47c]">
                                    {predStatsReady ? hitPctText : '...'}
                                  </td>
                                  <td className={`py-2.5 px-2.5 text-center font-extrabold ${ui.ptsCellBg}`}>
                                    {row.skor}
                                  </td>
                                </>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* FOTMOB KURUMSAL RENK AÇIKLAMASI */}
                  <div className={`px-4 py-2.5 border-t ${ui.divider} flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] ${ui.muted}`}>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#00985f]" />
                      <span>Lider</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#8bc34a]" />
                      <span>Podyum (İlk 3)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#2196f3]" />
                      <span>İlk 10</span>
                    </span>
                    <span className="ml-auto text-[11px]">
                      Yarışmacıya tıklayarak sezon karnesini açabilirsiniz.
                    </span>
                  </div>
                </>
              )}

              {/* ========================================================= */}
              {/* SEKME 2: HAFTALIK BÜLTEN PUAN TABLOSU                      */}
              {/* ========================================================= */}
              {sectionTab === 'WEEKLY' && (
                <div className="w-full overflow-x-auto">
                  {weeklyStandings.length === 0 ? (
                    <div className={`p-10 text-center text-xs ${ui.muted}`}>
                      {selectedWeek}. Hafta bülteninde henüz puan alan yarışmacı bulunmuyor.
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse tabular-nums">
                      <thead>
                        <tr className={`border-b ${ui.divider} text-[11px] font-semibold ${ui.muted}`}>
                          <th className="py-2.5 pl-3 pr-1.5 w-11 text-center">#</th>
                          <th className="py-2.5 px-2.5">Yarışmacı</th>
                          <th className="py-2.5 px-2 text-center w-16">DFO</th>
                          <th className="py-2.5 px-2 text-center w-16">TFF</th>
                          <th className="py-2.5 px-2 text-center w-16">İsabet</th>
                          <th className={`py-2.5 px-2.5 text-center w-20 font-bold ${ui.ptsHeadBg}`}>
                            PUAN
                          </th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${ui.divider} text-[13px]`}>
                        {weeklyStandings.map((row) => {
                          const logoUrl = row.favTeam ? getClubLogoUrl(row.favTeam) : '';
                          return (
                            <tr
                              key={row.id}
                              onClick={() => openPlayerDossier(row.id)}
                              className={`${ui.rowHover} cursor-pointer transition-colors`}
                            >
                              <td className="py-2.5 pl-3 pr-1.5 text-center font-semibold">
                                {row.displayRank}
                              </td>
                              <td className="py-2.5 px-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    {logoUrl ? (
                                      <img
                                        src={logoUrl}
                                        alt={row.favTeam}
                                        className="w-5 h-5 object-contain shrink-0"
                                      />
                                    ) : (
                                      <span
                                        className={`w-5 h-5 rounded-full ${ui.subBg} inline-flex items-center justify-center text-[9.5px] font-bold ${ui.muted} shrink-0`}
                                      >
                                        {stripTrophies(row.rawName).slice(0, 2)}
                                      </span>
                                    )}
                                    <span className="font-semibold truncate">
                                      {formatCompetitorName(row.rawName, nameCaseMode)}
                                    </span>
                                    <CorporateChampionBadge
                                      name={row.rawName}
                                      isLight={isLight}
                                    />
                                  </div>
                                  {row.liveAdd > 0 && (
                                    <span
                                      className={`shrink-0 px-1.5 py-[2px] rounded-[4px] text-[10.5px] font-bold leading-none ${ui.liveBadge}`}
                                    >
                                      +{row.liveAdd}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className={`py-2.5 px-2 text-center font-medium ${ui.muted}`}>
                                {row.dfo}
                              </td>
                              <td className={`py-2.5 px-2 text-center font-medium ${ui.muted}`}>
                                {row.tff}
                              </td>
                              <td className="py-2.5 px-2 text-center font-semibold">
                                {row.skor}
                              </td>
                              <td className={`py-2.5 px-2.5 text-center font-extrabold ${ui.ptsCellBg}`}>
                                {row.master}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* ========================================================= */}
              {/* SEKME 3: BÜLTEN MAÇLARI VE KURUMSAL YARIŞMACI TAHMİNLERİ   */}
              {/* ========================================================= */}
              {sectionTab === 'PREDICTIONS' && (
                <div className="p-3 sm:p-4 flex flex-col gap-2">
                  {weekMatches.length === 0 ? (
                    <div className={`p-10 text-center text-xs ${ui.muted}`}>
                      Bu haftaya ait bülten maçı bulunamadı.
                    </div>
                  ) : (
                    <div className={`divide-y ${ui.divider} rounded-xl border ${ui.cardBg} overflow-hidden`}>
                      {weekMatches.map((m) => {
                        const uidStr = String(getUniqueMatchId(m.week_num, m.id));
                        const off = officialMatchMap[uidStr];
                        const lv = liveMap[uidStr];
                        const isExpanded = expandedMatchUid === uidStr;

                        const isFin =
                          off?.status === 'FINISHED' ||
                          ['FINISHED', 'FT', 'AET', 'PEN'].includes(lv?.status);
                        const isLive =
                          !isFin &&
                          ['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'WAITING_APPROVAL'].includes(
                            lv?.status
                          );

                        const hScore =
                          isFin && off?.home_score !== undefined
                            ? String(off.home_score)
                            : lv?.home_score && lv.home_score !== '-'
                            ? String(lv.home_score)
                            : '-';
                        const aScore =
                          isFin && off?.away_score !== undefined
                            ? String(off.away_score)
                            : lv?.away_score && lv.away_score !== '-'
                            ? String(lv.away_score)
                            : '-';

                        const hasScore = (isFin || isLive) && hScore !== '-' && aScore !== '-';
                        const myPred =
                          session?.role === 'player' && session.userId
                            ? predictionsMap[`${session.userId}-${m.week_num}-${m.id}`] || ''
                            : '';

                        const allMatchPreds = Object.keys(accountsMap)
                          .filter((pid) => !EXCLUDED_IDS.has(pid))
                          .map((pid) => ({
                            id: pid,
                            rawName: accountsMap[pid].name,
                            favTeam: accountsMap[pid].favTeam,
                            pred: predictionsMap[`${pid}-${m.week_num}-${m.id}`] || ''
                          }))
                          .filter((x) => x.pred && x.pred !== '-')
                          .sort((a, b) => a.rawName.localeCompare(b.rawName, 'tr'));

                        const exactHits = hasScore
                          ? allMatchPreds.filter((x) => x.pred === `${hScore}-${aScore}`)
                          : [];

                        return (
                          <div key={uidStr} className="flex flex-col">
                            <div
                              onClick={() =>
                                setExpandedMatchUid(isExpanded ? null : uidStr)
                              }
                              className={`px-3 sm:px-4 py-3 flex items-center justify-between gap-2 cursor-pointer transition-colors ${ui.rowHover}`}
                            >
                              {/* SOL: MAÇ NO & SAAT/DURUM */}
                              <div className="w-16 sm:w-24 shrink-0 flex items-center gap-2 tabular-nums">
                                <span className={`text-[11px] font-semibold ${ui.muted}`}>
                                  #{m.id}
                                </span>
                                {isLive ? (
                                  <span className="text-[11px] font-bold text-[#00c47c]">
                                    {lv?.status === 'HT'
                                      ? 'İY'
                                      : lv?.elapsed
                                      ? `${lv.elapsed}'`
                                      : 'Canlı'}
                                  </span>
                                ) : isFin ? (
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${ui.subBg} ${ui.muted}`}>
                                    MS
                                  </span>
                                ) : (
                                  <span className={`text-[11px] font-medium ${ui.muted}`}>
                                    {m.time}
                                  </span>
                                )}
                              </div>

                              {/* ORTA: EV - SKOR - DEPLASMAN */}
                              <div className="flex-1 flex items-center justify-center gap-2 sm:gap-4 min-w-0">
                                <span className="flex-1 text-right text-[12.5px] sm:text-[13.5px] font-semibold truncate">
                                  {formatCompetitorName(m.homeTeam, nameCaseMode)}
                                </span>

                                <div className={`px-2.5 py-1 rounded-lg text-xs sm:text-sm font-bold tabular-nums shrink-0 ${ui.subBg}`}>
                                  {hasScore ? `${hScore} - ${aScore}` : m.time}
                                </div>

                                <span className="flex-1 text-left text-[12.5px] sm:text-[13.5px] font-semibold truncate">
                                  {formatCompetitorName(m.awayTeam, nameCaseMode)}
                                </span>
                              </div>

                              {/* SAĞ: KENDİ TAHMİNİN & AÇILIR OK */}
                              <div className="w-20 sm:w-28 shrink-0 flex items-center justify-end gap-2 tabular-nums">
                                {myPred && (
                                  <span
                                    title="Sizin Tahmininiz"
                                    className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                                      hasScore && myPred === `${hScore}-${aScore}`
                                        ? 'bg-[#00985f] text-white border-[#00985f]'
                                        : `${ui.cardBg} ${ui.muted}`
                                    }`}
                                  >
                                    {myPred}
                                  </span>
                                )}
                                <span className={`text-[11px] ${ui.muted}`}>
                                  {isExpanded ? '▲' : '▼'}
                                </span>
                              </div>
                            </div>

                            {/* AÇILIR DETAY: BU MAÇA KİM NE TAHMİN YAPTI */}
                            {isExpanded && (
                              <div className={`px-3.5 sm:px-5 py-3.5 border-t ${ui.divider} ${ui.subBg} flex flex-col gap-3`}>
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <span className={`font-semibold ${ui.muted}`}>
                                    {m.category} • {m.date} {m.time}
                                  </span>
                                  {hasScore && (
                                    <span className="font-bold text-[#00c47c]">
                                      {exactHits.length > 0
                                        ? `${exactHits.length} Tam İsabet (+${calcMatchPts(
                                            exactHits.length
                                          )} Puan)`
                                        : 'Tam isabet bulunmuyor'}
                                    </span>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                                  {allMatchPreds.map((item) => {
                                    const isHit =
                                      hasScore && item.pred === `${hScore}-${aScore}`;
                                    const logo = item.favTeam
                                      ? getClubLogoUrl(item.favTeam)
                                      : '';

                                    return (
                                      <div
                                        key={item.id}
                                        className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs tabular-nums ${
                                          isHit
                                            ? 'bg-[#00985f]/15 border-[#00985f]'
                                            : ui.cardBg
                                        }`}
                                      >
                                        <div className="flex items-center gap-2 min-w-0">
                                          {logo && (
                                            <img
                                              src={logo}
                                              alt=""
                                              className="w-4 h-4 object-contain shrink-0"
                                            />
                                          )}
                                          <span className="font-medium truncate">
                                            {formatCompetitorName(
                                              item.rawName,
                                              nameCaseMode
                                            )}
                                          </span>
                                        </div>
                                        <span
                                          className={`font-bold shrink-0 ${
                                            isHit ? 'text-[#00c47c]' : ''
                                          }`}
                                        >
                                          {item.pred}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <PlayerSeasonDossierModal
        playerId={selectedDossierPlayerId}
        onClose={() => setSelectedDossierPlayerId(null)}
        playersDirectory={dossierDirectory}
        matches={dossierMatches}
        weeksBonus={dossierWeeks}
        seasonLabel="2026-2027 SEZONU"
      />
    </div>
  );
}