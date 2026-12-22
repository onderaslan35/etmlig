'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/utils/supabase';
import { getClubLogoUrl } from '@/components/FavoriteTeamSelector';

type PositionCode = 'KL' | 'DF' | 'OS' | 'FV';
type FormationCode = '4-4-2' | '4-3-3' | '4-5-1' | '3-5-2' | '3-4-3' | '5-3-2' | '5-4-1';
type FantasyTabId = 'SQUAD' | 'WEEKLY' | 'OVERALL' | 'FIXTURES_RULES';

export interface FantasySquadPlayer {
  playerId: number;
  playerName: string;
  playerPhoto: string;
  number: number | null;
  pos: PositionCode;
  teamId: number;
  teamName: string;
  teamLogo: string;
}

interface StarterSlotEntry extends FantasySquadPlayer {
  slotIndex: number;
  slotPos: PositionCode;
}

interface BenchSlotEntry extends FantasySquadPlayer {
  benchOrder: number; // 1..10
}

interface DbFantasySquadRow {
  id?: number;
  season: number;
  round_key: string;
  round_num: number;
  user_id: string;
  formation: FormationCode;
  starters: StarterSlotEntry[];
  bench: BenchSlotEntry[];
  is_confirmed: boolean;
  updated_at?: string;
}

interface SuperLigTeamMeta {
  teamId: number;
  teamName: string;
  teamLogo: string;
  rank: number;
}

interface SuperLigRoundMeta {
  key: string;
  label: string;
  roundNum: number;
  firstTs: number;
}

interface SuperLigFixtureItem {
  id: number;
  date: string;
  timestamp: number;
  statusShort: string;
  elapsed: number | null;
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
}

interface LivePlayerMatchPerf {
  fixtureId: number;
  matchStarted: boolean;
  matchFinished: boolean;
  inMatchSquad: boolean;
  startedXI: boolean;
  minutes: number;
  goals: number;
  assists: number;
  yellow: number;
  red: number;
  penSaved: number;
  penMissed: number;
  rating: number; // 0 if not rated yet
  cleanSheet: boolean;
}

interface EvaluatedSlotDetail {
  slotIndex: number;
  slotPos: PositionCode;
  originalStarter: StarterSlotEntry;
  activePlayer: FantasySquadPlayer;
  subbedInFromBenchOrder: number | null;
  perf: LivePlayerMatchPerf | null;
  matchFinishedOrBye: boolean;
  playedAny: boolean;
  ptsBreakdown: {
    startPts: number;
    min60Pts: number;
    goalPts: number;
    assistPts: number;
    cleanSheetPts: number;
    penPts: number;
    cardPts: number;
    totalPlayerPts: number;
  };
  effectiveRatingForAvg: number;
}

interface ContestantWeekScore {
  userId: string;
  rawName: string;
  favTeam: string;
  formation: FormationCode;
  activeSlots: EvaluatedSlotDetail[];
  benchWithStatus: Array<{
    entry: BenchSlotEntry;
    perf: LivePlayerMatchPerf | null;
    usedForSlotIndex: number | null;
  }>;
  playedCount: number;
  finishedSlotsCount: number;
  allSlotsCompleted: boolean;
  subsUsedCount: number;
  maxSubsAllowed: number;
  totalGoals: number;
  totalCards: number;
  redCardCount: number;
  playedRatingAvg: number;
  teamRatingAvg11: number;
  ratingBonusPts: number;
  rawPlayerPtsSum: number;
  totalWeekPts: number;
}

export interface EtmlFantasySuperLeagueProps {
  session: any;
  isAdminUser: boolean;
  accountsMap: Record<string, { name: string; favTeam: string }>;
  ui: any;
  isLight: boolean;
  nameCaseMode: 'corporate' | 'upper';
  standalone?: boolean;
  onStandaloneBack?: () => void;
}

const SUPER_LIG_ID = '203';
const MAX_CLUB_QUOTA = 3;
const STARTER_COUNT = 11;
const BENCH_COUNT = 10;
const TOTAL_SQUAD_SIZE = STARTER_COUNT + BENCH_COUNT; // 21

const LIVE_SHORTS = new Set(['1H', '2H', 'HT', 'ET', 'BT', 'P', 'LIVE']);
const FINISHED_SHORTS = new Set(['FT', 'AET', 'PEN', 'AWD', 'WO']);
const INACTIVE_MATCH_SHORTS = new Set(['PST', 'CANC', 'ABD']);

const FORMATIONS: Record<FormationCode, { df: number; os: number; fv: number }> = {
  '4-4-2': { df: 4, os: 4, fv: 2 },
  '4-3-3': { df: 4, os: 3, fv: 3 },
  '4-5-1': { df: 4, os: 5, fv: 1 },
  '3-5-2': { df: 3, os: 5, fv: 2 },
  '3-4-3': { df: 3, os: 4, fv: 3 },
  '5-3-2': { df: 5, os: 3, fv: 2 },
  '5-4-1': { df: 5, os: 4, fv: 1 }
};

const FORMATION_LIST: FormationCode[] = [
  '4-4-2',
  '4-3-3',
  '4-5-1',
  '3-5-2',
  '3-4-3',
  '5-3-2',
  '5-4-1'
];

const POS_LABELS: Record<PositionCode, string> = {
  KL: 'Kaleci',
  DF: 'Defans',
  OS: 'Orta Saha',
  FV: 'Forvet'
};

const POS_GOAL_PTS: Record<PositionCode, number> = {
  KL: 5,
  DF: 4,
  OS: 3,
  FV: 2
};

function mapApiPosToCode(rawPos?: string | null): PositionCode {
  const p = String(rawPos || '').trim().toUpperCase();
  if (p === 'KL' || p === 'G' || p.startsWith('GOAL')) return 'KL';
  if (p === 'DF' || p === 'D' || p.startsWith('DEF')) return 'DF';
  if (p === 'FV' || p === 'F' || p.startsWith('ATT') || p.startsWith('FORW')) return 'FV';
  return 'OS';
}

function getFormationSlotPositions(formation: FormationCode): PositionCode[] {
  const cfg = FORMATIONS[formation] || FORMATIONS['4-4-2'];
  const slots: PositionCode[] = ['KL'];
  for (let i = 0; i < cfg.df; i++) slots.push('DF');
  for (let i = 0; i < cfg.os; i++) slots.push('OS');
  for (let i = 0; i < cfg.fv; i++) slots.push('FV');
  return slots;
}

function extractRoundNum(roundKey: string, fallbackIdx: number): number {
  const m = String(roundKey || '').match(/(\d+)\s*$/);
  return m ? parseInt(m[1], 10) : fallbackIdx + 1;
}

function shortSurname(fullName: string): string {
  const clean = String(fullName || '').trim();
  if (!clean) return 'Oyuncu';
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return clean;
  const last = parts[parts.length - 1];
  if (last.length <= 2 && parts.length >= 2) {
    return `${parts[parts.length - 2]} ${last}`;
  }
  return last;
}

function formatContestantName(raw: string, mode: 'corporate' | 'upper'): string {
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

function normSearchTr(raw: string): string {
  return String(raw || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function formatKickoffTr(ms: number): string {
  if (!ms || ms <= 0) return '-';
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}.${mm} ${hh}:${mi}`;
}

function formatCountdownTr(diffMs: number): string {
  if (diffMs <= 0) return 'Kilitlendi';
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) return `${days}g ${hrs}s ${mins}dk`;
  if (hrs > 0) return `${hrs}s ${mins}dk`;
  return `${mins}dk`;
}

function computeTeamRatingBonus(avg11: number): number {
  if (avg11 >= 7.5) return 8;
  if (avg11 >= 7.2) return 5;
  if (avg11 >= 6.9) return 3;
  if (avg11 >= 6.5) return 1;
  return -2;
}

export default function EtmlFantasySuperLeague({
  session,
  isAdminUser,
  accountsMap,
  ui,
  isLight,
  nameCaseMode,
  standalone = false,
  onStandaloneBack
}: EtmlFantasySuperLeagueProps) {
  const [isOpen, setIsOpen] = useState<boolean>(standalone);
  const [isLauncherExpanded, setIsLauncherExpanded] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<FantasyTabId>('SQUAD');
  const [nowMs, setNowMs] = useState<number>(Date.now());

  // Lig & Fikstür Verileri
  const [seasonYear, setSeasonYear] = useState<number>(2026);
  const [teams, setTeams] = useState<SuperLigTeamMeta[]>([]);
  const [rounds, setRounds] = useState<SuperLigRoundMeta[]>([]);
  const [fixtures, setFixtures] = useState<SuperLigFixtureItem[]>([]);
  const [selectedRoundKey, setSelectedRoundKey] = useState<string>('');
  const [leagueLoading, setLeagueLoading] = useState<boolean>(false);

  // Süper Lig Oyuncu Havuzu (24s Sunucu + 12s Tarayıcı Önbellekli)
  const [playerPool, setPlayerPool] = useState<FantasySquadPlayer[]>([]);
  const [poolLoading, setPoolLoading] = useState<boolean>(false);
  const [poolProgressText, setPoolProgressText] = useState<string>('');

  // Sezon Ayarları (17 Ocak 2. Yarı Başlangıç Haftası & Beyin Sarsıntısı Maçları)
  const [officialStartRound, setOfficialStartRound] = useState<number>(18);
  const [concussionFixtureIds, setConcussionFixtureIds] = useState<number[]>([]);

  // Kullanıcının Seçili Hafta Kadrosu (11 As + 10 Yedek)
  const [formation, setFormation] = useState<FormationCode>('4-4-2');
  const [starterBySlot, setStarterBySlot] = useState<Record<number, StarterSlotEntry>>({});
  const [benchByOrder, setBenchByOrder] = useState<Record<number, BenchSlotEntry>>({});
  const [isMySquadConfirmed, setIsMySquadConfirmed] = useState<boolean>(false);
  const [savingSquad, setSavingSquad] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Tüm Yarışmacıların Kadroları & Canlı Maç Oyuncu Performansları
  const [seasonSquadRows, setSeasonSquadRows] = useState<DbFantasySquadRow[]>([]);
  const [fixturePerfMap, setFixturePerfMap] = useState<
    Record<number, { perfByPlayerId: Record<number, LivePlayerMatchPerf>; autoConcussion: boolean }>
  >({});
  const [scoringLoading, setScoringLoading] = useState<boolean>(false);

  // Futbolcu Seçici Çekmecesi
  const [pickerTarget, setPickerTarget] = useState<
    | { kind: 'STARTER'; slotIndex: number; requiredPos: PositionCode }
    | { kind: 'BENCH'; benchOrder: number; defaultPos: PositionCode | 'ALL' }
    | null
  >(null);
  const [pickerClubId, setPickerClubId] = useState<number>(0);
  const [pickerPosFilter, setPickerPosFilter] = useState<PositionCode | 'ALL'>('ALL');
  const [pickerSearch, setPickerSearch] = useState<string>('');

  // Rakip Kadro Detay İnceleme Penceresi
  const [inspectedContestantId, setInspectedContestantId] = useState<string | null>(null);

  const manualRoundPickedRef = useRef<boolean>(false);
  const poolFetchInFlightRef = useRef<boolean>(false);

  const activePlayerId = useMemo(() => {
    if (session?.role === 'player' && session?.userId) {
      const uid = String(session.userId).trim();
      if (uid && uid.toLowerCase() !== 'mankoman' && uid !== '262829') return uid;
    }
    return '';
  }, [session]);

  const safeUi = {
    appBg: ui?.appBg || (isLight ? 'bg-[#f2f4f7] text-slate-900' : 'bg-[#0b0e14] text-slate-100'),
    headerBg:
      ui?.headerBg ||
      (isLight ? 'bg-white border-slate-200' : 'bg-[#121621] border-slate-800'),
    cardBg:
      ui?.cardBg ||
      (isLight ? 'bg-white border-slate-200' : 'bg-[#151a26] border-slate-800'),
    subBg: ui?.subBg || (isLight ? 'bg-slate-100' : 'bg-[#1d2434]'),
    divider: ui?.divider || (isLight ? 'border-slate-200 divide-slate-200' : 'border-slate-800 divide-slate-800'),
    muted: ui?.muted || (isLight ? 'text-slate-500' : 'text-slate-400'),
    rowHover: ui?.rowHover || (isLight ? 'hover:bg-slate-50' : 'hover:bg-white/5'),
    pillActive:
      ui?.pillActive || 'bg-[#00985f] text-white border-[#00985f]',
    pillIdle:
      ui?.pillIdle ||
      (isLight
        ? 'bg-slate-100 text-slate-700 border-slate-200'
        : 'bg-[#1c2230] text-slate-300 border-slate-700'),
    ptsCell: ui?.ptsCell || 'text-[#00985f]'
  };

  // Global pencere açma olayı (Üst veya alt menüden tek satırla tetiklenebilir)
  useEffect(() => {
    const openHandler = () => setIsOpen(true);
    window.addEventListener('etml-open-fantasy-arena', openHandler);
    return () => window.removeEventListener('etml-open-fantasy-arena', openHandler);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), isOpen ? 15_000 : 60_000);
    return () => clearInterval(interval);
  }, [isOpen]);

  // 1) Süper Lig Puan Tablosu, Takımlar ve Fikstür bilgisini ortak sunucu kalkanından yükle
  const loadSuperLigBase = useCallback(async () => {
    setLeagueLoading(true);
    try {
      const res = await fetch(`/api/lig-tablosu?league=${SUPER_LIG_ID}&season=2026`);
      if (!res.ok) return;
      const json = await res.json();

      const resolvedSeason = Number(json?.season || 2026);
      setSeasonYear(resolvedSeason);

      const rawTable: any[] = Array.isArray(json?.table) ? json.table : [];
      const parsedTeams: SuperLigTeamMeta[] = rawTable
        .map((r: any, idx: number) => ({
          teamId: Number(r.teamId || 0),
          teamName: String(r.teamName || ''),
          teamLogo: getClubLogoUrl(r.teamName || '') || String(r.teamLogo || ''),
          rank: Number(r.rank || idx + 1)
        }))
        .filter((t) => t.teamId > 0)
        .sort((a, b) => a.rank - b.rank);

      setTeams(parsedTeams);

      const rawFixtures: SuperLigFixtureItem[] = (Array.isArray(json?.fixtures) ? json.fixtures : [])
        .map((f: any) => ({
          id: Number(f.id || 0),
          date: String(f.date || ''),
          timestamp: Number(f.timestamp || 0),
          statusShort: String(f.statusShort || 'NS').toUpperCase(),
          elapsed: f.elapsed !== null && f.elapsed !== undefined ? Number(f.elapsed) : null,
          roundKey: String(f.roundKey || ''),
          roundLabel: String(f.roundLabel || ''),
          homeId: Number(f.homeId || 0),
          homeName: String(f.homeName || ''),
          homeLogo: getClubLogoUrl(f.homeName || '') || String(f.homeLogo || ''),
          homeGoals: f.homeGoals !== null && f.homeGoals !== undefined ? Number(f.homeGoals) : null,
          awayId: Number(f.awayId || 0),
          awayName: String(f.awayName || ''),
          awayLogo: getClubLogoUrl(f.awayName || '') || String(f.awayLogo || ''),
          awayGoals: f.awayGoals !== null && f.awayGoals !== undefined ? Number(f.awayGoals) : null
        }))
        .filter((f: SuperLigFixtureItem) => f.id > 0);

      setFixtures(rawFixtures);

      const rawRounds: SuperLigRoundMeta[] = (Array.isArray(json?.rounds) ? json.rounds : []).map(
        (r: any, idx: number) => ({
          key: String(r.key || ''),
          label: String(r.label || `${idx + 1}. Hafta`),
          roundNum: extractRoundNum(String(r.key || r.label || ''), idx),
          firstTs: Number(r.firstTs || 0)
        })
      );

      setRounds(rawRounds);

      if (!manualRoundPickedRef.current && rawRounds.length > 0) {
        const apiCurKey = String(json?.currentRoundKey || '');
        // Canlı maç olan hafta varsa onu, yoksa ilk maçı henüz başlamamış sıradaki haftayı odakla
        const liveFix = rawFixtures.find((f) => LIVE_SHORTS.has(f.statusShort));
        if (liveFix) {
          setSelectedRoundKey(liveFix.roundKey);
        } else {
          const nextOpenRound = rawRounds.find((rd) => {
            const rdFixes = rawFixtures.filter((f) => f.roundKey === rd.key);
            if (rdFixes.length === 0) return false;
            const firstK = Math.min(
              ...rdFixes.map((f) => f.timestamp).filter((ts) => ts > 0)
            );
            return firstK > Date.now();
          });
          setSelectedRoundKey(
            nextOpenRound?.key || apiCurKey || rawRounds[rawRounds.length - 1].key
          );
        }
      }
    } catch {
    } finally {
      setLeagueLoading(false);
    }
  }, []);

  // 2) Supabase'den Fantezi Kadrolarını ve Sezon Ayarlarını Yükle
  const loadFantasyDb = useCallback(
    async (targetSeason: number) => {
      try {
        const [{ data: sqData }, { data: setRow }] = await Promise.all([
          supabase
            .from('etml_fantasy_squads')
            .select(
              'id, season, round_key, round_num, user_id, formation, starters, bench, is_confirmed, updated_at'
            )
            .eq('season', targetSeason),
          supabase.from('etml_fantasy_settings').select('*').eq('id', 1).maybeSingle()
        ]);

        if (Array.isArray(sqData)) {
          setSeasonSquadRows(sqData as DbFantasySquadRow[]);
        }
        if (setRow) {
          if (setRow.start_round_num) setOfficialStartRound(Number(setRow.start_round_num));
          if (Array.isArray(setRow.concussion_fixture_ids)) {
            setConcussionFixtureIds(
              setRow.concussion_fixture_ids.map((n: any) => Number(n)).filter((n: number) => n > 0)
            );
          }
        }
      } catch {}
    },
    []
  );

  useEffect(() => {
    loadSuperLigBase();
  }, [loadSuperLigBase]);

  useEffect(() => {
    loadFantasyDb(seasonYear);
    if (!isOpen) return;

    const ch = supabase
      .channel('etml-fantasy-sl-sync-v1')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'etml_fantasy_squads' },
        () => {
          loadFantasyDb(seasonYear);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ch);
    };
  }, [seasonYear, isOpen, loadFantasyDb]);

  // 3) 18 Süper Lig Kulübünün Kadro Havuzunu Yükle (24s Vercel + 12s LocalStorage Kalkanlı)
  const ensurePlayerPoolLoaded = useCallback(async () => {
    if (teams.length === 0 || poolFetchInFlightRef.current || playerPool.length > 50) return;

    const cacheKey = `etml_fantasy_sl_pool_v2_${seasonYear}`;
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          parsed?.ts &&
          Date.now() - parsed.ts < 12 * 3600_000 &&
          Array.isArray(parsed?.players) &&
          parsed.players.length > 100
        ) {
          setPlayerPool(parsed.players);
          return;
        }
      }
    } catch {}

    poolFetchInFlightRef.current = true;
    setPoolLoading(true);
    try {
      const collected: FantasySquadPlayer[] = [];
      const batchSize = 5;

      for (let i = 0; i < teams.length; i += batchSize) {
        const chunk = teams.slice(i, i + batchSize);
        setPoolProgressText(
          `Süper Lig kadroları yükleniyor (${Math.min(i + batchSize, teams.length)}/${teams.length})`
        );

        const batchResults = await Promise.all(
          chunk.map((tm) =>
            fetch(`/api/lig-tablosu?squadTeamId=${tm.teamId}`)
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          )
        );

        batchResults.forEach((resJson, cIdx) => {
          const tm = chunk[cIdx];
          const pls: any[] = Array.isArray(resJson?.players) ? resJson.players : [];
          pls.forEach((p) => {
            const pid = Number(p.id || 0);
            if (!pid) return;
            collected.push({
              playerId: pid,
              playerName: String(p.name || ''),
              playerPhoto:
                String(p.photo || '') ||
                `https://media.api-sports.io/football/players/${pid}.png`,
              number: p.number !== null && p.number !== undefined ? Number(p.number) : null,
              pos: mapApiPosToCode(p.position),
              teamId: tm.teamId,
              teamName: tm.teamName,
              teamLogo: tm.teamLogo
            });
          });
        });
      }

      if (collected.length > 0) {
        // Aynı oyuncu tekilleştirme ve sıralama
        const uniq = new Map<number, FantasySquadPlayer>();
        collected.forEach((pl) => uniq.set(pl.playerId, pl));
        const finalPool = Array.from(uniq.values()).sort((a, b) =>
          a.playerName.localeCompare(b.playerName, 'tr')
        );
        setPlayerPool(finalPool);
        try {
          localStorage.setItem(
            cacheKey,
            JSON.stringify({ ts: Date.now(), players: finalPool })
          );
        } catch {}
      }
    } finally {
      poolFetchInFlightRef.current = false;
      setPoolLoading(false);
      setPoolProgressText('');
    }
  }, [teams, seasonYear, playerPool.length]);

  useEffect(() => {
    if (isOpen && teams.length > 0) {
      ensurePlayerPoolLoaded();
    }
  }, [isOpen, teams.length, ensurePlayerPoolLoaded]);

  const selectedRoundMeta = useMemo(
    () => rounds.find((r) => r.key === selectedRoundKey) || null,
    [rounds, selectedRoundKey]
  );

  const roundFixtures = useMemo(
    () =>
      fixtures
        .filter((f) => f.roundKey === selectedRoundKey)
        .sort((a, b) => a.timestamp - b.timestamp),
    [fixtures, selectedRoundKey]
  );

  // Haftanın kilit saati: İlk maçın santrasına 1 dakika kala
  const roundLockInfo = useMemo(() => {
    const validTimes = roundFixtures
      .filter((f) => !INACTIVE_MATCH_SHORTS.has(f.statusShort) && f.timestamp > 0)
      .map((f) => f.timestamp)
      .sort((a, b) => a - b);

    const firstKickoffMs = validTimes[0] || 0;
    const lockMs = firstKickoffMs > 0 ? firstKickoffMs - 60_000 : 0;
    const anyStartedOrFinished = roundFixtures.some(
      (f) => LIVE_SHORTS.has(f.statusShort) || FINISHED_SHORTS.has(f.statusShort)
    );
    const isLocked = anyStartedOrFinished || (lockMs > 0 && nowMs >= lockMs);
    const allFinished =
      roundFixtures.length > 0 &&
      roundFixtures.every(
        (f) => FINISHED_SHORTS.has(f.statusShort) || INACTIVE_MATCH_SHORTS.has(f.statusShort)
      );

    return {
      firstKickoffMs,
      lockMs,
      isLocked,
      allFinished
    };
  }, [roundFixtures, nowMs]);

  // Seçili hafta değiştiğinde aktif kullanıcının kayıtlı kadrosunu ekrana yükle
  useEffect(() => {
    setStatusBanner(null);
    if (!selectedRoundKey || !activePlayerId) {
      setStarterBySlot({});
      setBenchByOrder({});
      setIsMySquadConfirmed(false);
      return;
    }

    const myRow = seasonSquadRows.find(
      (r) => r.round_key === selectedRoundKey && r.user_id === activePlayerId
    );

    if (!myRow) {
      setFormation('4-4-2');
      setStarterBySlot({});
      setBenchByOrder({});
      setIsMySquadConfirmed(false);
      return;
    }

    const fmt: FormationCode = FORMATIONS[myRow.formation] ? myRow.formation : '4-4-2';
    setFormation(fmt);

    const nextStarters: Record<number, StarterSlotEntry> = {};
    (Array.isArray(myRow.starters) ? myRow.starters : []).forEach((s) => {
      if (s && typeof s.slotIndex === 'number' && s.playerId > 0) {
        nextStarters[s.slotIndex] = s;
      }
    });

    const nextBench: Record<number, BenchSlotEntry> = {};
    (Array.isArray(myRow.bench) ? myRow.bench : []).forEach((b) => {
      if (b && typeof b.benchOrder === 'number' && b.playerId > 0) {
        nextBench[b.benchOrder] = b;
      }
    });

    setStarterBySlot(nextStarters);
    setBenchByOrder(nextBench);
    setIsMySquadConfirmed(Boolean(myRow.is_confirmed));
  }, [selectedRoundKey, activePlayerId, seasonSquadRows]);

  // 4) Seçili Haftada Canlı veya Bitmiş Maçların Oyuncu İstatistiklerini Çek (En Fazla 9 Maç • Ortak Edge Cache)
  const syncActiveRoundMatchStats = useCallback(async () => {
    if (!isOpen || roundFixtures.length === 0) return;

    const playableStarted = roundFixtures.filter(
      (f) => LIVE_SHORTS.has(f.statusShort) || FINISHED_SHORTS.has(f.statusShort)
    );
    if (playableStarted.length === 0) return;

    setScoringLoading(true);
    try {
      const results = await Promise.all(
        playableStarted.map(async (fx) => {
          const stHint = FINISHED_SHORTS.has(fx.statusShort) ? 'FT' : 'LIVE';
          const r = await fetch(
            `/api/lig-tablosu?proxyFixture=${fx.id}&status=${stHint}`
          ).catch(() => null);
          if (!r || !r.ok) return null;
          const j = await r.json().catch(() => null);
          return { fx, raw: j?.response?.[0] || null };
        })
      );

      const nextMap: Record<
        number,
        { perfByPlayerId: Record<number, LivePlayerMatchPerf>; autoConcussion: boolean }
      > = {};

      results.forEach((item) => {
        if (!item || !item.raw) return;
        const { fx, raw } = item;
        const realShort = String(raw.fixture?.status?.short || fx.statusShort).toUpperCase();
        const isFin = FINISHED_SHORTS.has(realShort);
        const isLv = LIVE_SHORTS.has(realShort);
        const elapsed = Number(raw.fixture?.status?.elapsed || fx.elapsed || 0);

        const homeId = Number(raw.teams?.home?.id || fx.homeId);
        const awayId = Number(raw.teams?.away?.id || fx.awayId);
        const homeGoals = Number(raw.goals?.home ?? fx.homeGoals ?? 0);
        const awayGoals = Number(raw.goals?.away ?? fx.awayGoals ?? 0);

        const startXISet = new Set<number>();
        const matchSquadSet = new Set<number>();
        const playerTeamIdMap = new Map<number, number>();

        (Array.isArray(raw.lineups) ? raw.lineups : []).forEach((ln: any) => {
          const tId = Number(ln?.team?.id || 0);
          (Array.isArray(ln?.startXI) ? ln.startXI : []).forEach((entry: any) => {
            const pid = Number(entry?.player?.id || 0);
            if (pid > 0) {
              startXISet.add(pid);
              matchSquadSet.add(pid);
              if (tId > 0) playerTeamIdMap.set(pid, tId);
            }
          });
          (Array.isArray(ln?.substitutes) ? ln.substitutes : []).forEach((entry: any) => {
            const pid = Number(entry?.player?.id || 0);
            if (pid > 0) {
              matchSquadSet.add(pid);
              if (tId > 0) playerTeamIdMap.set(pid, tId);
            }
          });
        });

        // Olaylardan yedek gol/kart ve 6. değişiklik (beyin sarsıntısı protokolü) tespiti
        const subsCountByTeam: Record<number, number> = {};
        const subbedInPlayerSet = new Set<number>();
        const eventGoalsByPid: Record<number, number> = {};
        const eventAssistsByPid: Record<number, number> = {};

        (Array.isArray(raw.events) ? raw.events : []).forEach((ev: any) => {
          const tId = Number(ev?.team?.id || 0);
          const evType = String(ev?.type || '').toLowerCase();
          const evDetail = String(ev?.detail || '').toLowerCase();
          const evComments = String(ev?.comments || '').toLowerCase();

          if (evType === 'subst') {
            if (tId > 0) subsCountByTeam[tId] = (subsCountByTeam[tId] || 0) + 1;
            // API-Sports'ta bazen assist oyuna giren oyuncudur; her iki ID'yi de kontrol et
            const p1 = Number(ev?.player?.id || 0);
            const p2 = Number(ev?.assist?.id || 0);
            if (p1 > 0 && !startXISet.has(p1)) subbedInPlayerSet.add(p1);
            if (p2 > 0 && !startXISet.has(p2)) subbedInPlayerSet.add(p2);
          } else if (
            evType === 'goal' &&
            !evDetail.includes('own goal') &&
            !evDetail.includes('missed') &&
            !evComments.includes('shootout')
          ) {
            const scorerId = Number(ev?.player?.id || 0);
            const assisterId = Number(ev?.assist?.id || 0);
            if (scorerId > 0) eventGoalsByPid[scorerId] = (eventGoalsByPid[scorerId] || 0) + 1;
            if (assisterId > 0) {
              eventAssistsByPid[assisterId] = (eventAssistsByPid[assisterId] || 0) + 1;
            }
          }
        });

        const autoConcussion = Object.values(subsCountByTeam).some((cnt) => cnt >= 6);
        const perfByPlayerId: Record<number, LivePlayerMatchPerf> = {};

        (Array.isArray(raw.players) ? raw.players : []).forEach((teamBlock: any) => {
          const tId = Number(teamBlock?.team?.id || 0);
          const goalsConceded = tId === homeId ? awayGoals : tId === awayId ? homeGoals : 99;

          (Array.isArray(teamBlock?.players) ? teamBlock.players : []).forEach((plObj: any) => {
            const pid = Number(plObj?.player?.id || 0);
            if (!pid) return;
            const st0 = plObj?.statistics?.[0] || {};
            const started = startXISet.has(pid) || st0?.games?.substitute === false;
            let mins = Number(st0?.games?.minutes ?? 0);
            if (mins === 0 && started && (isLv || isFin)) {
              mins = Math.max(1, elapsed);
            }
            if (mins === 0 && subbedInPlayerSet.has(pid)) {
              mins = 1;
            }

            const rawRt = st0?.games?.rating ? parseFloat(String(st0.games.rating)) : 0;
            const goals = Number(st0?.goals?.total ?? eventGoalsByPid[pid] ?? 0);
            const assists = Number(st0?.goals?.assists ?? eventAssistsByPid[pid] ?? 0);
            const yellow = Number(st0?.cards?.yellow ?? 0);
            const red = Number(st0?.cards?.red ?? 0);
            const penSaved = Number(st0?.penalty?.saved ?? 0);
            const penMissed = Number(st0?.penalty?.missed ?? 0);
            const cleanSheet = isFin && mins >= 60 && goalsConceded === 0;

            perfByPlayerId[pid] = {
              fixtureId: fx.id,
              matchStarted: isLv || isFin,
              matchFinished: isFin,
              inMatchSquad: matchSquadSet.has(pid) || mins > 0,
              startedXI: started,
              minutes: mins,
              goals,
              assists,
              yellow,
              red,
              penSaved,
              penMissed,
              rating: !isNaN(rawRt) && rawRt > 0 ? rawRt : 0,
              cleanSheet
            };
          });
        });

        // Canlı maçın ilk dakikalarında raw.players henüz boşsa lineups üzerinden ilk 11 puanını hemen yansıt
        matchSquadSet.forEach((pid) => {
          if (!perfByPlayerId[pid]) {
            const started = startXISet.has(pid);
            const subIn = subbedInPlayerSet.has(pid);
            const tId = playerTeamIdMap.get(pid) || 0;
            const goalsConceded = tId === homeId ? awayGoals : tId === awayId ? homeGoals : 99;
            const mins = started ? Math.max(1, elapsed) : subIn ? 1 : 0;

            perfByPlayerId[pid] = {
              fixtureId: fx.id,
              matchStarted: isLv || isFin,
              matchFinished: isFin,
              inMatchSquad: true,
              startedXI: started,
              minutes: mins,
              goals: eventGoalsByPid[pid] || 0,
              assists: eventAssistsByPid[pid] || 0,
              yellow: 0,
              red: 0,
              penSaved: 0,
              penMissed: 0,
              rating: 0,
              cleanSheet: isFin && mins >= 60 && goalsConceded === 0
            };
          }
        });

        nextMap[fx.id] = { perfByPlayerId, autoConcussion };
      });

      setFixturePerfMap((prev) => ({ ...prev, ...nextMap }));
    } finally {
      setScoringLoading(false);
    }
  }, [isOpen, roundFixtures]);

  useEffect(() => {
    if (!isOpen) return;
    syncActiveRoundMatchStats();
    const hasLive = roundFixtures.some((f) => LIVE_SHORTS.has(f.statusShort));
    if (!hasLive) return;
    const t = setInterval(() => syncActiveRoundMatchStats(), 60_000);
    return () => clearInterval(t);
  }, [isOpen, selectedRoundKey, roundFixtures, syncActiveRoundMatchStats]);

  // Seçili haftada kulüp bazlı rakip bilgisi (Futbolcu seçicide "vs Göztepe (İç)" göstermek için)
  const teamOpponentMap = useMemo(() => {
    const map: Record<number, { text: string; fixture: SuperLigFixtureItem }> = {};
    roundFixtures.forEach((f) => {
      map[f.homeId] = { text: `vs ${f.awayName} (İç)`, fixture: f };
      map[f.awayId] = { text: `vs ${f.homeName} (Dep)`, fixture: f };
    });
    return map;
  }, [roundFixtures]);

  // Mevcut 21 kişilik kadrodaki seçili oyuncu ID'leri ve kulüp kotaları (Maks 3)
  const mySelectedPlayersInfo = useMemo(() => {
    const allPicked: FantasySquadPlayer[] = [
      ...Object.values(starterBySlot),
      ...Object.values(benchByOrder)
    ];
    const pickedIds = new Set<number>(allPicked.map((p) => p.playerId));
    const clubCounts: Record<number, number> = {};
    allPicked.forEach((p) => {
      clubCounts[p.teamId] = (clubCounts[p.teamId] || 0) + 1;
    });

    return {
      starterCount: Object.keys(starterBySlot).length,
      benchCount: Object.keys(benchByOrder).length,
      totalCount: allPicked.length,
      hasBackupGk: Object.values(benchByOrder).some((b) => b.pos === 'KL'),
      pickedIds,
      clubCounts
    };
  }, [starterBySlot, benchByOrder]);

  // Diziliş değiştiğinde (Örn: 4-4-2 -> 4-5-1) sahadaki oyuncuları koruyarak yeni şablona yerleştir
  const handleChangeFormation = (nextFmt: FormationCode) => {
    if (roundLockInfo.isLocked || nextFmt === formation) return;

    const targetPositions = getFormationSlotPositions(nextFmt);
    const oldStarters = Object.values(starterBySlot).sort((a, b) => a.slotIndex - b.slotIndex);
    const buckets: Record<PositionCode, FantasySquadPlayer[]> = {
      KL: [],
      DF: [],
      OS: [],
      FV: []
    };
    oldStarters.forEach((s) => buckets[s.pos]?.push(s));

    const nextStarterMap: Record<number, StarterSlotEntry> = {};
    const overflowPlayers: FantasySquadPlayer[] = [];

    targetPositions.forEach((pos, idx) => {
      const taken = buckets[pos].shift();
      if (taken) {
        nextStarterMap[idx] = { ...taken, slotIndex: idx, slotPos: pos };
      }
    });

    (['KL', 'DF', 'OS', 'FV'] as PositionCode[]).forEach((pos) => {
      buckets[pos].forEach((rem) => overflowPlayers.push(rem));
    });

    // Sahadan taşan oyuncu varsa yedek kulübesindeki ilk boş koltuğa kaydır
    const nextBenchMap = { ...benchByOrder };
    overflowPlayers.forEach((ov) => {
      for (let b = 1; b <= BENCH_COUNT; b++) {
        if (!nextBenchMap[b]) {
          nextBenchMap[b] = { ...ov, benchOrder: b };
          break;
        }
      }
    });

    setFormation(nextFmt);
    setStarterBySlot(nextStarterMap);
    setBenchByOrder(nextBenchMap);
    setIsMySquadConfirmed(false);
  };

  // Futbolcu seçiciden oyuncuyu saha veya yedek koltuğuna yerleştir
  const handlePickPlayer = (player: FantasySquadPlayer) => {
    if (!pickerTarget || roundLockInfo.isLocked) return;

    // Değiştirilen koltuktaki eski oyuncuyu düşerek 3'lü kulüp kotasını kontrol et
    const replacedPlayer: FantasySquadPlayer | undefined =
      pickerTarget.kind === 'STARTER'
        ? starterBySlot[pickerTarget.slotIndex]
        : benchByOrder[pickerTarget.benchOrder];

    const currentClubCnt =
      (mySelectedPlayersInfo.clubCounts[player.teamId] || 0) -
      (replacedPlayer && replacedPlayer.teamId === player.teamId ? 1 : 0);

    if (currentClubCnt >= MAX_CLUB_QUOTA) {
      setStatusBanner({
        type: 'err',
        text: `${player.teamName} takımından en fazla ${MAX_CLUB_QUOTA} futbolcu seçebilirsiniz.`
      });
      return;
    }

    if (pickerTarget.kind === 'STARTER') {
      setStarterBySlot((prev) => ({
        ...prev,
        [pickerTarget.slotIndex]: {
          ...player,
          slotIndex: pickerTarget.slotIndex,
          slotPos: pickerTarget.requiredPos
        }
      }));
    } else {
      setBenchByOrder((prev) => ({
        ...prev,
        [pickerTarget.benchOrder]: {
          ...player,
          benchOrder: pickerTarget.benchOrder
        }
      }));
    }

    setIsMySquadConfirmed(false);
    setStatusBanner(null);
    setPickerTarget(null);
  };

  const handleMoveBenchOrder = (order: number, dir: -1 | 1) => {
    if (roundLockInfo.isLocked) return;
    const targetOrder = order + dir;
    if (targetOrder < 1 || targetOrder > BENCH_COUNT) return;

    setBenchByOrder((prev) => {
      const next = { ...prev };
      const curItem = next[order];
      const swapItem = next[targetOrder];
      if (curItem) next[targetOrder] = { ...curItem, benchOrder: targetOrder };
      else delete next[targetOrder];

      if (swapItem) next[order] = { ...swapItem, benchOrder: order };
      else delete next[order];

      return next;
    });
    setIsMySquadConfirmed(false);
  };

  // Geçen Haftaki 21 Kişilik Kadroyu Tek Tıkla Getir
  const handleCopyPreviousWeekSquad = () => {
    if (!activePlayerId || roundLockInfo.isLocked) return;
    const curRoundNum = selectedRoundMeta?.roundNum || 99;
    const myPrevRows = seasonSquadRows
      .filter((r) => r.user_id === activePlayerId && r.round_num < curRoundNum)
      .sort((a, b) => b.round_num - a.round_num);

    const latestPrev = myPrevRows[0];
    if (!latestPrev) {
      setStatusBanner({
        type: 'err',
        text: 'Daha önceki haftalara ait kayıtlı bir kadronuz bulunamadı.'
      });
      return;
    }

    const fmt: FormationCode = FORMATIONS[latestPrev.formation] ? latestPrev.formation : '4-4-2';
    setFormation(fmt);

    const nextSt: Record<number, StarterSlotEntry> = {};
    (latestPrev.starters || []).forEach((s) => {
      nextSt[s.slotIndex] = s;
    });
    const nextBn: Record<number, BenchSlotEntry> = {};
    (latestPrev.bench || []).forEach((b) => {
      nextBn[b.benchOrder] = b;
    });

    setStarterBySlot(nextSt);
    setBenchByOrder(nextBn);
    setIsMySquadConfirmed(false);
    setStatusBanner({
      type: 'ok',
      text: `${latestPrev.round_num}. Haftadaki kadronuz kopyalandı. Değişiklik yapıp onaylayabilirsiniz.`
    });
  };

  // Kadroyu Taslak Kaydet veya Haftalık Yarışma İçin Mühürle & Onayla
  const handleSaveSquad = async (confirmForCompetition: boolean) => {
    if (!activePlayerId || !selectedRoundMeta) {
      setStatusBanner({
        type: 'err',
        text: 'Kadro kurmak için yarışmacı girişi yapmalısınız.'
      });
      return;
    }
    if (roundLockInfo.isLocked) {
      setStatusBanner({
        type: 'err',
        text: 'Bu haftanın ilk maçı başladığı için kadrolar kilitlenmiştir.'
      });
      return;
    }

    const startersArr = Object.values(starterBySlot).sort((a, b) => a.slotIndex - b.slotIndex);
    const benchArr = Object.values(benchByOrder).sort((a, b) => a.benchOrder - b.benchOrder);

    if (confirmForCompetition) {
      if (startersArr.length < STARTER_COUNT || benchArr.length < BENCH_COUNT) {
        setStatusBanner({
          type: 'err',
          text: `Yarışmaya katılmak için 11 İlk 11 + 10 Yedek (${TOTAL_SQUAD_SIZE} futbolcu) eksiksiz seçilmelidir. Şu an: ${startersArr.length} As + ${benchArr.length} Yedek.`
        });
        return;
      }
    }

    setSavingSquad(true);
    setStatusBanner(null);
    try {
      const payload = {
        season: seasonYear,
        round_key: selectedRoundMeta.key,
        round_num: selectedRoundMeta.roundNum,
        user_id: activePlayerId,
        formation,
        starters: startersArr,
        bench: benchArr,
        is_confirmed: confirmForCompetition,
        updated_at: new Date().toISOString()
      };

      const { error } = await supabase
        .from('etml_fantasy_squads')
        .upsert(payload, { onConflict: 'season,round_key,user_id' });

      if (error) {
        setStatusBanner({
          type: 'err',
          text: `Kadro kaydedilemedi: ${error.message}`
        });
      } else {
        setIsMySquadConfirmed(confirmForCompetition);
        setStatusBanner({
          type: 'ok',
          text: confirmForCompetition
            ? `✅ ${selectedRoundMeta.label} kadronuz onaylandı ve yarışma listesine dahil edildi!`
            : '💾 Taslak kadronuz kaydedildi. Maç başlamadan önce 21 kişiyi tamamlayıp onaylamayı unutmayın.'
        });
        await loadFantasyDb(seasonYear);
      }
    } finally {
      setSavingSquad(false);
    }
  };

  // =========================================================================
  // PUANLAMA VE OTOMATİK 5 (+1 BEYİN SARSINTISI) YEDEK DEĞİŞİKLİK MOTORU
  // =========================================================================
  const evaluateSquadForRound = useCallback(
    (
      row: DbFantasySquadRow,
      rFixtures: SuperLigFixtureItem[],
      perfByFix: typeof fixturePerfMap
    ): ContestantWeekScore => {
      const fixByTeamId = new Map<number, SuperLigFixtureItem>();
      rFixtures.forEach((f) => {
        fixByTeamId.set(f.homeId, f);
        fixByTeamId.set(f.awayId, f);
      });

      const anyRoundMatchStarted = rFixtures.some(
        (f) => LIVE_SHORTS.has(f.statusShort) || FINISHED_SHORTS.has(f.statusShort)
      );

      const concussionSet = new Set<number>(concussionFixtureIds);
      Object.entries(perfByFix).forEach(([fid, val]) => {
        if (val?.autoConcussion) concussionSet.add(Number(fid));
      });

      const all21Players: FantasySquadPlayer[] = [
        ...(row.starters || []),
        ...(row.bench || [])
      ];
      const hasConcussionInSquadMatches = all21Players.some((pl) => {
        const fx = fixByTeamId.get(pl.teamId);
        return fx ? concussionSet.has(fx.id) : false;
      });
      const maxSubsAllowed = hasConcussionInSquadMatches ? 6 : 5;

      const getPlayerPerf = (pl: FantasySquadPlayer): {
        perf: LivePlayerMatchPerf | null;
        fx: SuperLigFixtureItem | undefined;
        isFinishedOrBye: boolean;
        definitelyZeroMins: boolean;
      } => {
        const fx = fixByTeamId.get(pl.teamId);
        if (!fx) {
          // Takımın BAY geçtiği hafta
          return {
            perf: null,
            fx: undefined,
            isFinishedOrBye: anyRoundMatchStarted,
            definitelyZeroMins: anyRoundMatchStarted
          };
        }
        if (INACTIVE_MATCH_SHORTS.has(fx.statusShort)) {
          return {
            perf: null,
            fx,
            isFinishedOrBye: true,
            definitelyZeroMins: true
          };
        }
        const fPack = perfByFix[fx.id];
        const pPerf = fPack?.perfByPlayerId?.[pl.playerId] || null;
        const isFin = FINISHED_SHORTS.has(fx.statusShort) || Boolean(pPerf?.matchFinished);
        const isLv = LIVE_SHORTS.has(fx.statusShort) || Boolean(pPerf?.matchStarted);

        const playedAny = Boolean(pPerf && (pPerf.startedXI || pPerf.minutes > 0));
        // Maç bitti ve 0 dakika aldıysa VEYA maç canlı ama oyuncu 21 kişilik resmi maç kadrosunda bile yoksa
        const definitelyZero =
          (isFin && !playedAny) ||
          (isLv && fPack !== undefined && (!pPerf || !pPerf.inMatchSquad) && !playedAny);

        return {
          perf: pPerf,
          fx,
          isFinishedOrBye: isFin,
          definitelyZeroMins: definitelyZero
        };
      };

      const sortedStarters = [...(row.starters || [])].sort(
        (a, b) => a.slotIndex - b.slotIndex
      );
      const sortedBench = [...(row.bench || [])].sort(
        (a, b) => a.benchOrder - b.benchOrder
      );

      // Hangi yedekler gerçekte sahaya çıkıp süre aldı?
      const benchEvaluated = sortedBench.map((b) => {
        const info = getPlayerPerf(b);
        const played = Boolean(info.perf && (info.perf.startedXI || info.perf.minutes > 0));
        return {
          entry: b,
          perf: info.perf,
          played,
          usedForSlotIndex: null as number | null
        };
      });

      // Sahadaki aktif mevki sayılarını takip et (Formasyon bütünlüğü: en az 1 KL, 3 DF, 2 OS, 1 FV)
      const activePosCounts: Record<PositionCode, number> = { KL: 0, DF: 0, OS: 0, FV: 0 };
      sortedStarters.forEach((s) => {
        const sp = s.slotPos || s.pos;
        activePosCounts[sp] = (activePosCounts[sp] || 0) + 1;
      });

      let subsUsedCount = 0;

      const tempSlots = sortedStarters.map((st) => {
        const slotPos = st.slotPos || st.pos;
        const stInfo = getPlayerPerf(st);
        let activePlayer: FantasySquadPlayer = st;
        let activePerf = stInfo.perf;
        let activeFinOrBye = stInfo.isFinishedOrBye;
        let subbedFromOrder: number | null = null;

        if (stInfo.definitelyZeroMins && subsUsedCount < maxSubsAllowed) {
          if (slotPos === 'KL') {
            // Kaleci oynamadıysa sadece yedek kulübesindeki oynayan KL girebilir (Jankat kadroda yoksa 0 puan!)
            const gkSub = benchEvaluated.find(
              (b) => b.usedForSlotIndex === null && b.entry.pos === 'KL' && b.played
            );
            if (gkSub) {
              gkSub.usedForSlotIndex = st.slotIndex;
              activePlayer = gkSub.entry;
              activePerf = gkSub.perf;
              activeFinOrBye = Boolean(gkSub.perf?.matchFinished);
              subbedFromOrder = gkSub.entry.benchOrder;
              subsUsedCount += 1;
            }
          } else {
            // 1. Öncelik: Aynı mevkideki ilk oynayan yedek
            let outSub = benchEvaluated.find(
              (b) => b.usedForSlotIndex === null && b.entry.pos === slotPos && b.played
            );

            // 2. Öncelik: Asgari dizilişi (3 DF, 2 OS, 1 FV) bozmayan sıradaki oynayan saha yedeği
            const minReq: Record<PositionCode, number> = { KL: 1, DF: 3, OS: 2, FV: 1 };
            if (!outSub && activePosCounts[slotPos] > minReq[slotPos]) {
              outSub = benchEvaluated.find(
                (b) => b.usedForSlotIndex === null && b.entry.pos !== 'KL' && b.played
              );
              if (outSub) {
                activePosCounts[slotPos] -= 1;
                activePosCounts[outSub.entry.pos] += 1;
              }
            }

            if (outSub) {
              outSub.usedForSlotIndex = st.slotIndex;
              activePlayer = outSub.entry;
              activePerf = outSub.perf;
              activeFinOrBye = Boolean(outSub.perf?.matchFinished);
              subbedFromOrder = outSub.entry.benchOrder;
              subsUsedCount += 1;
            }
          }
        }

        return {
          slotIndex: st.slotIndex,
          slotPos,
          originalStarter: st,
          activePlayer,
          activePerf,
          activeFinOrBye,
          subbedFromOrder
        };
      });

      // Kırmızı kart katlamalı ceza sayacı (1. kırmızı: -3, 2. ve sonraki kırmızı: -5 => 2 kırmızı = -8 Puan)
      let teamRedRunningCount = 0;
      let totalGoals = 0;
      let totalCards = 0;
      let playedCount = 0;
      let finishedSlotsCount = 0;
      let playedRatingsSum = 0;
      let playedRatedCount = 0;
      let sum11Ratings = 0;
      let rawPlayerPtsSum = 0;

      const evaluatedSlots: EvaluatedSlotDetail[] = tempSlots.map((item) => {
        const p = item.activePerf;
        const pos = item.activePlayer.pos;
        const playedAny = Boolean(p && (p.startedXI || p.minutes > 0));

        if (playedAny) playedCount += 1;
        if (item.activeFinOrBye) finishedSlotsCount += 1;

        const startPts = p?.startedXI ? 1 : 0;
        const min60Pts = p && p.minutes >= 60 ? 1 : 0;
        const goalPts = (p?.goals || 0) * POS_GOAL_PTS[pos];
        const assistPts = (p?.assists || 0) * 2;
        const cleanSheetPts =
          p?.cleanSheet ? (pos === 'KL' ? 3 : pos === 'DF' ? 2 : 0) : 0;
        const penPts =
          (pos === 'KL' ? (p?.penSaved || 0) * 4 : 0) - (p?.penMissed || 0) * 2;

        let cardPts = 0;
        if (p) {
          if (p.red > 0) {
            teamRedRunningCount += 1;
            totalCards += 1;
            cardPts += teamRedRunningCount === 1 ? -3 : -5;
          } else if (p.yellow > 0) {
            totalCards += p.yellow;
            cardPts -= p.yellow * 1;
          }
        }

        totalGoals += p?.goals || 0;

        const totalPlayerPts =
          startPts + min60Pts + goalPts + assistPts + cleanSheetPts + penPts + cardPts;
        rawPlayerPtsSum += totalPlayerPts;

        // Oynayıp son dakikalarda girdiği için API reytingi boş kalan oyuncuya nötr 6.0, hiç oynamayana 0.0
        const effRating = playedAny ? (p && p.rating > 0 ? p.rating : 6.0) : 0;
        sum11Ratings += effRating;

        if (playedAny && p && p.rating > 0) {
          playedRatingsSum += p.rating;
          playedRatedCount += 1;
        }

        return {
          slotIndex: item.slotIndex,
          slotPos: item.slotPos,
          originalStarter: item.originalStarter,
          activePlayer: item.activePlayer,
          subbedInFromBenchOrder: item.subbedFromOrder,
          perf: p,
          matchFinishedOrBye: item.activeFinOrBye,
          playedAny,
          ptsBreakdown: {
            startPts,
            min60Pts,
            goalPts,
            assistPts,
            cleanSheetPts,
            penPts,
            cardPts,
            totalPlayerPts
          },
          effectiveRatingForAvg: effRating
        };
      });

      const allSlotsCompleted =
        evaluatedSlots.length === STARTER_COUNT &&
        (finishedSlotsCount === STARTER_COUNT || roundLockInfo.allFinished);

      const playedRatingAvg =
        playedRatedCount > 0 ? playedRatingsSum / playedRatedCount : 0;
      const teamRatingAvg11 =
        evaluatedSlots.length > 0 ? sum11Ratings / STARTER_COUNT : 0;

      // Takım reyting ortalaması bonusu (-2 .. +8) 11 koltuğun maçları tamamlandığında toplama mühürlenir
      const ratingBonusPts = allSlotsCompleted
        ? computeTeamRatingBonus(teamRatingAvg11)
        : 0;

      const acc = accountsMap[row.user_id];

      return {
        userId: row.user_id,
        rawName: acc?.name || row.user_id,
        favTeam: acc?.favTeam || '',
        formation: row.formation,
        activeSlots: evaluatedSlots,
        benchWithStatus: benchEvaluated.map((b) => ({
          entry: b.entry,
          perf: b.perf,
          usedForSlotIndex: b.usedForSlotIndex
        })),
        playedCount,
        finishedSlotsCount,
        allSlotsCompleted,
        subsUsedCount,
        maxSubsAllowed,
        totalGoals,
        totalCards,
        redCardCount: teamRedRunningCount,
        playedRatingAvg,
        teamRatingAvg11,
        ratingBonusPts,
        rawPlayerPtsSum,
        totalWeekPts: rawPlayerPtsSum + ratingBonusPts
      };
    },
    [concussionFixtureIds, roundLockInfo.allFinished, accountsMap]
  );

  // Haftalık Onaylı Yarışmacı Sıralaması
  const weeklyLeaderboard = useMemo<ContestantWeekScore[]>(() => {
    const confirmedForRound = seasonSquadRows.filter(
      (r) =>
        r.round_key === selectedRoundKey &&
        r.is_confirmed &&
        Array.isArray(r.starters) &&
        r.starters.length === STARTER_COUNT
    );

    return confirmedForRound
      .map((row) => evaluateSquadForRound(row, roundFixtures, fixturePerfMap))
      .sort(
        (a, b) =>
          b.totalWeekPts - a.totalWeekPts ||
          b.teamRatingAvg11 - a.teamRatingAvg11 ||
          b.playedRatingAvg - a.playedRatingAvg ||
          b.totalGoals - a.totalGoals ||
          a.rawName.localeCompare(b.rawName, 'tr')
      );
  }, [seasonSquadRows, selectedRoundKey, roundFixtures, fixturePerfMap, evaluateSquadForRound]);

  // Sezonluk Genel Klasman (Resmi Başlangıç Haftasından İtibaren Onaylı Haftaların Toplamı)
  const overallLeaderboard = useMemo(() => {
    const eligibleRows = seasonSquadRows.filter(
      (r) =>
        r.is_confirmed &&
        r.round_num >= officialStartRound &&
        Array.isArray(r.starters) &&
        r.starters.length === STARTER_COUNT
    );

    const byUser: Record<
      string,
      {
        userId: string;
        rawName: string;
        favTeam: string;
        weeksEntered: number;
        bestWeekPts: number;
        totalGoals: number;
        ratingSum: number;
        ratedWeeks: number;
        totalSeasonPts: number;
      }
    > = {};

    // Seçili hafta için detaylı canlı hesap, diğer bitmiş haftalar için fikstür skoru
    const fixturesByRoundKey = new Map<string, SuperLigFixtureItem[]>();
    fixtures.forEach((f) => {
      const arr = fixturesByRoundKey.get(f.roundKey) || [];
      arr.push(f);
      fixturesByRoundKey.set(f.roundKey, arr);
    });

    eligibleRows.forEach((r) => {
      const rFixes = fixturesByRoundKey.get(r.round_key) || [];
      const ev = evaluateSquadForRound(r, rFixes, fixturePerfMap);
      if (!byUser[r.user_id]) {
        const acc = accountsMap[r.user_id];
        byUser[r.user_id] = {
          userId: r.user_id,
          rawName: acc?.name || r.user_id,
          favTeam: acc?.favTeam || '',
          weeksEntered: 0,
          bestWeekPts: -99,
          totalGoals: 0,
          ratingSum: 0,
          ratedWeeks: 0,
          totalSeasonPts: 0
        };
      }
      const u = byUser[r.user_id];
      u.weeksEntered += 1;
      if (ev.totalWeekPts > u.bestWeekPts) u.bestWeekPts = ev.totalWeekPts;
      u.totalGoals += ev.totalGoals;
      if (ev.playedRatingAvg > 0) {
        u.ratingSum += ev.playedRatingAvg;
        u.ratedWeeks += 1;
      }
      u.totalSeasonPts += ev.totalWeekPts;
    });

    return Object.values(byUser).sort(
      (a, b) =>
        b.totalSeasonPts - a.totalSeasonPts ||
        (b.ratedWeeks > 0 ? b.ratingSum / b.ratedWeeks : 0) -
          (a.ratedWeeks > 0 ? a.ratingSum / a.ratedWeeks : 0) ||
        b.totalGoals - a.totalGoals ||
        b.weeksEntered - a.weeksEntered ||
        a.rawName.localeCompare(b.rawName, 'tr')
    );
  }, [seasonSquadRows, officialStartRound, fixtures, fixturePerfMap, evaluateSquadForRound, accountsMap]);

  // Admin: Resmi Sezon Başlangıç Haftasını veya Beyin Sarsıntısı Maçını Güncelle
  const handleAdminUpdateSettings = async (
    nextStartRound: number,
    nextConcussionIds: number[]
  ) => {
    if (!isAdminUser) return;
    setOfficialStartRound(nextStartRound);
    setConcussionFixtureIds(nextConcussionIds);
    await supabase.from('etml_fantasy_settings').upsert({
      id: 1,
      season: seasonYear,
      start_round_num: nextStartRound,
      concussion_fixture_ids: nextConcussionIds,
      updated_at: new Date().toISOString()
    });
  };

  const myLiveEvaluation = useMemo(
    () => weeklyLeaderboard.find((x) => x.userId === activePlayerId) || null,
    [weeklyLeaderboard, activePlayerId]
  );

  const inspectedEvaluation = useMemo(
    () => weeklyLeaderboard.find((x) => x.userId === inspectedContestantId) || null,
    [weeklyLeaderboard, inspectedContestantId]
  );

  // Futbolcu seçicide filtrelenmiş liste
  const filteredPoolPlayers = useMemo(() => {
    if (!pickerTarget) return [];
    const targetPos =
      pickerTarget.kind === 'STARTER' ? pickerTarget.requiredPos : pickerPosFilter;
    const q = normSearchTr(pickerSearch);

    return playerPool.filter((p) => {
      if (targetPos !== 'ALL' && p.pos !== targetPos) return false;
      if (pickerClubId > 0 && p.teamId !== pickerClubId) return false;
      if (q) {
        const hay = normSearchTr(`${p.playerName} ${p.teamName}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [playerPool, pickerTarget, pickerPosFilter, pickerClubId, pickerSearch]);

  const slotPositions = useMemo(() => getFormationSlotPositions(formation), [formation]);

  // Yeşil Saha Satırları (Üstte Forvet -> Orta Saha -> Defans -> Altta Kaleci)
  const pitchLines = useMemo(() => {
    const fvIdx: number[] = [];
    const osIdx: number[] = [];
    const dfIdx: number[] = [];
    const klIdx: number[] = [];

    slotPositions.forEach((pos, idx) => {
      if (pos === 'FV') fvIdx.push(idx);
      else if (pos === 'OS') osIdx.push(idx);
      else if (pos === 'DF') dfIdx.push(idx);
      else klIdx.push(idx);
    });

    return [
      { label: 'HÜCUM', indices: fvIdx },
      { label: 'ORTA SAHA', indices: osIdx },
      { label: 'SAVUNMA', indices: dfIdx },
      { label: 'KALE', indices: klIdx }
    ];
  }, [slotPositions]);

  const hasAnyLiveSuperLig = roundFixtures.some((f) => LIVE_SHORTS.has(f.statusShort));

  return (
    <>
      {/* 1) ANA EKRAN GİRİŞ KARTI (DÜELLO LİGİ GİBİ AÇILIR-KAPANIR VE TIKLAYINCA TAM EKRAN AÇILIR) */}
      {!standalone && (
        <div className="flex flex-col gap-[3px]">
          <button
            type="button"
            onClick={() => setIsLauncherExpanded((v) => !v)}
            className={`relative w-full h-[27px] sm:h-[29px] px-7 rounded-lg border ${
              hasAnyLiveSuperLig
                ? 'border-[#00985f]/65 bg-[#00985f]/15'
                : `${safeUi.cardBg} ${safeUi.subBg}`
            } flex items-center justify-center text-center cursor-pointer select-none transition-colors`}
          >
            <div className="inline-flex items-center justify-center gap-1.5">
              {hasAnyLiveSuperLig && (
                <span className="w-2 h-2 rounded-full bg-[#26d07c] animate-pulse shrink-0" />
              )}
              <span className="text-[12.5px] leading-none">⚽</span>
              <span className="text-[10px] sm:text-[10.5px] font-black tracking-tight">
                FANTEZİ SÜPER LİG
              </span>
            </div>
            <span
              className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold leading-none ${safeUi.muted}`}
            >
              {isLauncherExpanded ? '▲' : '▼'}
            </span>
          </button>

          {isLauncherExpanded && (
            <div
              onClick={() => setIsOpen(true)}
              className={`rounded-xl border ${
                isMySquadConfirmed ? 'border-[#00985f]/65' : safeUi.divider
              } ${safeUi.cardBg} px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${safeUi.rowHover}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#00985f] to-emerald-700 text-white text-sm font-black inline-flex items-center justify-center shrink-0 shadow-xs">
                  11
                </span>
                <div className="min-w-0">
                  <div className="text-xs sm:text-[13px] font-extrabold truncate">
                    ETML Fantezi Süper Lig • {selectedRoundMeta?.label || '11 As + 10 Yedek'}
                  </div>
                  <div className={`text-[10.5px] font-semibold truncate ${safeUi.muted}`}>
                    {isMySquadConfirmed
                      ? myLiveEvaluation
                        ? `✅ Kadron Onaylı • Oynayan: ${myLiveEvaluation.playedCount}/11 • Puan: ${myLiveEvaluation.totalWeekPts}`
                        : `✅ 21 Kişilik Kadron Onaylandı (${formation})`
                      : roundLockInfo.isLocked
                      ? '🔒 Hafta kilitlendi • Canlı fantezi puan tablosunu gör'
                      : `İlk 11 + 10 Yedek kadronu kur (${mySelectedPlayersInfo.totalCount}/21 seçildi)`}
                  </div>
                </div>
              </div>

              <span className="px-2.5 py-1 rounded-lg bg-[#00985f] text-white text-[11px] font-black shrink-0">
                {isMySquadConfirmed ? 'Saham →' : 'Kadro Kur →'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* 2) TAM EKRAN BAĞIMSIZ FANTEZİ SÜPER LİG PENCERESİ */}
      {(standalone || isOpen) && (
        <div className={`fixed inset-0 z-[236] ${safeUi.appBg} flex flex-col overflow-hidden select-none`}>
          <div className="w-full max-w-[820px] mx-auto flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* ÜST BAŞLIK */}
            <div
              className={`shrink-0 px-3.5 py-2.5 border-b ${safeUi.headerBg} flex items-center justify-between gap-2`}
            >
              <button
                type="button"
                onClick={() => {
                  if (standalone && onStandaloneBack) onStandaloneBack();
                  else setIsOpen(false);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold cursor-pointer"
              >
                <span className="text-base leading-none">←</span>
                <span>Geri</span>
              </button>

              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-sm">⚽</span>
                <span className="text-sm font-black tracking-tight truncate">
                  ETML Fantezi Süper Lig
                </span>
                {hasAnyLiveSuperLig && (
                  <span className="px-2 py-0.5 rounded-full bg-[#00985f] text-white text-[9.5px] font-black inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                    <span>CANLI</span>
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (standalone && onStandaloneBack) onStandaloneBack();
                  else setIsOpen(false);
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold cursor-pointer ${safeUi.subBg}`}
              >
                ✕
              </button>
            </div>

            {/* 4 ANA SEKME */}
            <div
              className={`shrink-0 px-2.5 sm:px-3.5 py-2 border-b ${safeUi.divider} ${safeUi.headerBg} flex items-center gap-1.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
            >
              {(
                [
                  { id: 'SQUAD', label: '11 As + 10 Yedek Kur' },
                  {
                    id: 'WEEKLY',
                    label: `Haftalık Puanlar (${weeklyLeaderboard.length})`
                  },
                  { id: 'OVERALL', label: 'Genel Klasman' },
                  { id: 'FIXTURES_RULES', label: 'Maçlar & Kurallar' }
                ] as Array<{ id: FantasyTabId; label: string }>
              ).map((tb) => (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setActiveTab(tb.id)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer ${
                    activeTab === tb.id ? safeUi.pillActive : safeUi.pillIdle
                  }`}
                >
                  {tb.label}
                </button>
              ))}
            </div>

            {/* HAFTA SEÇİCİ ŞERİT */}
            {rounds.length > 0 && (
              <div
                className={`shrink-0 px-2.5 sm:px-4 py-1.5 border-b ${safeUi.divider} ${safeUi.cardBg} flex items-center gap-1.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
              >
                {rounds.map((rd) => {
                  const isSel = rd.key === selectedRoundKey;
                  const isOfficial = rd.roundNum >= officialStartRound;
                  return (
                    <button
                      key={rd.key}
                      type="button"
                      onClick={() => {
                        manualRoundPickedRef.current = true;
                        setSelectedRoundKey(rd.key);
                      }}
                      className={`shrink-0 px-2.5 py-1 rounded-xl text-[11px] font-extrabold border cursor-pointer inline-flex items-center gap-1 ${
                        isSel
                          ? 'bg-[#00985f] text-white border-[#00985f]'
                          : safeUi.pillIdle
                      }`}
                    >
                      <span>{rd.label}</span>
                      {!isOfficial && (
                        <span className="text-[9px] opacity-75">(Test)</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* KAYDIRILABİLİR ANA GÖVDE */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 sm:px-4 py-3 pb-24 space-y-3 text-xs">
              {leagueLoading && rounds.length === 0 && (
                <div className={`rounded-2xl border ${safeUi.cardBg} p-6 text-center font-bold ${safeUi.muted}`}>
                  Trendyol Süper Lig fikstürü ve kulüpler yükleniyor...
                </div>
              )}

              {poolLoading && (
                <div className="rounded-xl border border-[#00985f]/45 bg-[#00985f]/10 px-3 py-2 text-[11px] font-bold text-[#26d07c] flex items-center justify-between">
                  <span>⏳ {poolProgressText || 'Süper Lig oyuncu havuzu hazırlanıyor...'}</span>
                  <span>24s Önbellek</span>
                </div>
              )}

              {statusBanner && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold flex items-center justify-between gap-2 ${
                    statusBanner.type === 'ok'
                      ? 'border-[#00985f]/65 bg-[#00985f]/15 text-[#26d07c]'
                      : 'border-rose-500/65 bg-rose-500/15 text-rose-400'
                  }`}
                >
                  <span>{statusBanner.text}</span>
                  <button
                    type="button"
                    onClick={() => setStatusBanner(null)}
                    className="text-xs font-black cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* ================= SEKME 1: KADROMU KUR (11 AS + 10 YEDEK) ================= */}
              {activeTab === 'SQUAD' && (
                <>
                  {/* ÜST KONTROL VE KİLİT KARTI */}
                  <div className={`rounded-2xl border ${safeUi.cardBg} p-3 space-y-2.5`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-black ${
                            isMySquadConfirmed
                              ? 'bg-[#00985f] text-white'
                              : 'bg-amber-500/20 text-amber-400 border border-amber-400/50'
                          }`}
                        >
                          {isMySquadConfirmed
                            ? '✓ KADRONUZ ONAYLI'
                            : `TASLAK (${mySelectedPlayersInfo.starterCount}/11 As • ${mySelectedPlayersInfo.benchCount}/10 Yedek)`}
                        </span>
                        {myLiveEvaluation && (
                          <span className="px-2.5 py-1 rounded-lg bg-[#00985f]/15 text-[#26d07c] text-[11px] font-black tabular-nums">
                            Bu Hafta: {myLiveEvaluation.totalWeekPts} Puan
                          </span>
                        )}
                      </div>

                      <div className={`text-[11px] font-extrabold tabular-nums ${safeUi.muted}`}>
                        {roundLockInfo.isLocked ? (
                          <span className="text-amber-400">
                            🔒 Hafta Kilitlendi ({selectedRoundMeta?.label})
                          </span>
                        ) : roundLockInfo.lockMs > 0 ? (
                          <span>
                            ⏱ Kilit: {formatKickoffTr(roundLockInfo.lockMs)} (
                            <strong className="text-[#26d07c]">
                              {formatCountdownTr(roundLockInfo.lockMs - nowMs)}
                            </strong>
                            )
                          </span>
                        ) : (
                          <span>Kadro Seçimi Açık</span>
                        )}
                      </div>
                    </div>

                    {/* TAKTİK DİZİLİŞ VE HIZLI ARAÇLAR */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {FORMATION_LIST.map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            disabled={roundLockInfo.isLocked}
                            onClick={() => handleChangeFormation(fmt)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer disabled:opacity-50 ${
                              formation === fmt ? safeUi.pillActive : safeUi.pillIdle
                            }`}
                          >
                            {fmt}
                          </button>
                        ))}
                      </div>

                      {!roundLockInfo.isLocked && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleCopyPreviousWeekSquad}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-extrabold cursor-pointer ${safeUi.pillIdle}`}
                          >
                            📋 Son Kadromu Getir
                          </button>
                          {mySelectedPlayersInfo.totalCount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setStarterBySlot({});
                                setBenchByOrder({});
                                setIsMySquadConfirmed(false);
                              }}
                              className="px-2.5 py-1 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-400 text-[11px] font-extrabold cursor-pointer"
                            >
                              Temizle
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* KULÜP KOTASI ÖZETİ (MAKS 3 FUTBOLCU) */}
                    {Object.keys(mySelectedPlayersInfo.clubCounts).length > 0 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        <span className={`text-[10.5px] font-bold shrink-0 ${safeUi.muted}`}>
                          Kulüp Kotası (Maks 3):
                        </span>
                        {Object.entries(mySelectedPlayersInfo.clubCounts)
                          .sort((a, b) => b[1] - a[1])
                          .map(([tIdStr, cnt]) => {
                            const tm = teams.find((t) => t.teamId === Number(tIdStr));
                            if (!tm) return null;
                            return (
                              <span
                                key={tIdStr}
                                className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 border ${
                                  cnt >= MAX_CLUB_QUOTA
                                    ? 'border-amber-400/60 bg-amber-500/15 text-amber-400'
                                    : `${safeUi.divider} ${safeUi.subBg}`
                                }`}
                              >
                                {tm.teamLogo && (
                                  <img
                                    src={tm.teamLogo}
                                    alt=""
                                    className="w-3.5 h-3.5 object-contain"
                                  />
                                )}
                                <span>
                                  {tm.teamName.split(' ')[0]} {cnt}/{MAX_CLUB_QUOTA}
                                </span>
                              </span>
                            );
                          })}
                      </div>
                    )}
                  </div>

                  {/* YEŞİL FUTBOL SAHASI — İLK 11 */}
                  <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-b from-[#145834] via-[#1b7243] to-[#135331] text-white overflow-hidden shadow-md">
                    <div className="px-3.5 py-2 bg-black/30 border-b border-white/15 flex items-center justify-between text-xs font-black">
                      <span>🏟️ İLK 11 SAHASI ({formation})</span>
                      <span className="tabular-nums text-[11px] text-emerald-200">
                        {mySelectedPlayersInfo.starterCount} / 11 Seçildi
                      </span>
                    </div>

                    <div className="relative px-1.5 sm:px-4 py-4 space-y-4">
                      {/* Orta saha çizgisi ve orta yuvarlak */}
                      <div className="pointer-events-none absolute top-1/2 left-0 right-0 -translate-y-1/2 border-t border-white/20" />
                      <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border border-white/20" />

                      {pitchLines.map((line) => (
                        <div
                          key={line.label}
                          className="relative z-10 flex items-start justify-around gap-1"
                        >
                          {line.indices.map((slotIdx) => {
                            const reqPos = slotPositions[slotIdx];
                            const entry = starterBySlot[slotIdx];
                            const liveSlot = myLiveEvaluation?.activeSlots.find(
                              (s) => s.slotIndex === slotIdx
                            );
                            const dispPlayer = liveSlot?.activePlayer || entry;
                            const subbedIn = Boolean(
                              liveSlot && liveSlot.subbedInFromBenchOrder !== null
                            );

                            return (
                              <div
                                key={`pitch-slot-${slotIdx}`}
                                className="flex flex-col items-center w-[64px] sm:w-[84px] text-center"
                              >
                                {dispPlayer ? (
                                  <div
                                    onClick={() => {
                                      if (!roundLockInfo.isLocked) {
                                        setPickerPosFilter(reqPos);
                                        setPickerSearch('');
                                        setPickerTarget({
                                          kind: 'STARTER',
                                          slotIndex: slotIdx,
                                          requiredPos: reqPos
                                        });
                                      }
                                    }}
                                    className={`group relative flex flex-col items-center ${
                                      !roundLockInfo.isLocked ? 'cursor-pointer' : ''
                                    }`}
                                  >
                                    <div className="relative w-11 h-11 sm:w-13 sm:h-13">
                                      <img
                                        src={dispPlayer.playerPhoto}
                                        alt={dispPlayer.playerName}
                                        className={`w-11 h-11 sm:w-13 sm:h-13 rounded-full object-cover border-2 ${
                                          subbedIn
                                            ? 'border-amber-300 ring-2 ring-amber-400/50'
                                            : 'border-white'
                                        } bg-[#0d3b22] shadow`}
                                      />
                                      {dispPlayer.teamLogo && (
                                        <img
                                          src={dispPlayer.teamLogo}
                                          alt=""
                                          className="absolute -bottom-0.5 -left-1 w-4 h-4 sm:w-4.5 sm:h-4.5 rounded-full bg-white p-[1px] object-contain shadow"
                                        />
                                      )}
                                      {liveSlot &&
                                        (liveSlot.playedAny || liveSlot.matchFinishedOrBye) && (
                                          <span
                                            className={`absolute -top-1 -right-2 px-1.5 py-[0.5px] rounded-md text-[9px] font-black tabular-nums shadow ${
                                              liveSlot.ptsBreakdown.totalPlayerPts > 0
                                                ? 'bg-[#00985f] text-white'
                                                : liveSlot.ptsBreakdown.totalPlayerPts < 0
                                                ? 'bg-rose-600 text-white'
                                                : 'bg-slate-800 text-slate-200'
                                            }`}
                                          >
                                            {liveSlot.ptsBreakdown.totalPlayerPts > 0
                                              ? `+${liveSlot.ptsBreakdown.totalPlayerPts}`
                                              : liveSlot.ptsBreakdown.totalPlayerPts}
                                          </span>
                                        )}
                                      {!roundLockInfo.isLocked && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setStarterBySlot((prev) => {
                                              const next = { ...prev };
                                              delete next[slotIdx];
                                              return next;
                                            });
                                            setIsMySquadConfirmed(false);
                                          }}
                                          className="absolute -top-1 -left-1.5 w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center shadow cursor-pointer"
                                          title="Kaldır"
                                        >
                                          ✕
                                        </button>
                                      )}
                                    </div>

                                    <span className="mt-1 px-1.5 py-[1.5px] rounded bg-black/65 text-white text-[9.5px] sm:text-[10.5px] font-extrabold max-w-[64px] sm:max-w-[84px] truncate">
                                      {subbedIn ? '↑ ' : ''}
                                      {shortSurname(dispPlayer.playerName)}
                                    </span>
                                    <span className="text-[8.5px] text-emerald-100/85 font-bold truncate max-w-full">
                                      {reqPos}
                                      {liveSlot?.perf?.rating
                                        ? ` • ★${liveSlot.perf.rating.toFixed(1)}`
                                        : ''}
                                    </span>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={roundLockInfo.isLocked}
                                    onClick={() => {
                                      setPickerPosFilter(reqPos);
                                      setPickerSearch('');
                                      setPickerTarget({
                                        kind: 'STARTER',
                                        slotIndex: slotIdx,
                                        requiredPos: reqPos
                                      });
                                    }}
                                    className="flex flex-col items-center gap-1 cursor-pointer disabled:opacity-45 group"
                                  >
                                    <div className="w-11 h-11 sm:w-13 sm:h-13 rounded-full border-2 border-dashed border-white/65 bg-black/25 group-hover:bg-white/15 flex flex-col items-center justify-center transition-colors">
                                      <span className="text-sm font-black leading-none">+</span>
                                      <span className="text-[9px] font-black">{reqPos}</span>
                                    </div>
                                    <span className="px-1.5 py-[1px] rounded bg-black/40 text-[9.5px] font-bold text-white/90">
                                      {POS_LABELS[reqPos]}
                                    </span>
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 10 KİŞİLİK SIRALI YEDEK KULÜBESİ (5 DEĞİŞİKLİK + BEYİN SARSINTISINDA +1) */}
                  <div className={`rounded-2xl border ${safeUi.cardBg} p-3.5 space-y-2.5`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[13px] font-black">
                          🪑 Yedek Kulübesi (10 Futbolcu • Öncelik Sıralı)
                        </div>
                        <div className={`text-[10.5px] font-semibold ${safeUi.muted}`}>
                          İlk 11&apos;de 0 dk kalan oyuncunun yerine 1. Yedekten başlayarak en fazla
                          5 yedek (beyin sarsıntısı protokolünde 6) otomatik girer.
                        </div>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#00985f]/15 text-[#26d07c] text-[11px] font-black tabular-nums">
                        {mySelectedPlayersInfo.benchCount} / 10 Yedek
                      </span>
                    </div>

                    {!mySelectedPlayersInfo.hasBackupGk && mySelectedPlayersInfo.benchCount > 0 && (
                      <div className="rounded-xl border border-amber-400/50 bg-amber-500/10 px-3 py-1.5 text-[11px] font-bold text-amber-400">
                        💡 İpucu: As kaleciniz oynamazsa puan kaçırmamak için yedek kulübesine en az
                        1 Kaleci (KL) eklemeniz önerilir.
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {Array.from({ length: BENCH_COUNT }, (_, i) => i + 1).map((bOrder) => {
                        const bEntry = benchByOrder[bOrder];
                        const bStatus = myLiveEvaluation?.benchWithStatus.find(
                          (x) => x.entry.benchOrder === bOrder
                        );
                        const enteredPitch =
                          bStatus && bStatus.usedForSlotIndex !== null;

                        return (
                          <div
                            key={`bench-slot-${bOrder}`}
                            className={`p-2 rounded-xl border ${
                              enteredPitch
                                ? 'border-[#00985f] bg-[#00985f]/10'
                                : `${safeUi.divider} ${safeUi.subBg}`
                            } flex items-center justify-between gap-2`}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className="w-6 h-6 rounded-lg bg-black/20 text-[10.5px] font-black inline-flex items-center justify-center shrink-0 tabular-nums">
                                {bOrder}
                              </span>

                              {bEntry ? (
                                <div
                                  onClick={() => {
                                    if (!roundLockInfo.isLocked) {
                                      setPickerPosFilter(bEntry.pos);
                                      setPickerSearch('');
                                      setPickerTarget({
                                        kind: 'BENCH',
                                        benchOrder: bOrder,
                                        defaultPos: bEntry.pos
                                      });
                                    }
                                  }}
                                  className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer"
                                >
                                  <img
                                    src={bEntry.playerPhoto}
                                    alt=""
                                    className="w-8 h-8 rounded-full object-cover bg-slate-800 shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="px-1.5 py-[0.5px] rounded bg-[#00985f]/20 text-[#26d07c] text-[9.5px] font-black">
                                        {bEntry.pos}
                                      </span>
                                      <span className="text-xs font-extrabold truncate">
                                        {bEntry.playerName}
                                      </span>
                                    </div>
                                    <div className={`text-[10px] truncate ${safeUi.muted}`}>
                                      {bEntry.teamName}
                                      {enteredPitch ? ' • ↑ İlk 11 Yerine Girdi' : ''}
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={roundLockInfo.isLocked}
                                  onClick={() => {
                                    const defPos: PositionCode | 'ALL' =
                                      bOrder === 1 && !mySelectedPlayersInfo.hasBackupGk
                                        ? 'KL'
                                        : 'ALL';
                                    setPickerPosFilter(defPos);
                                    setPickerSearch('');
                                    setPickerTarget({
                                      kind: 'BENCH',
                                      benchOrder: bOrder,
                                      defaultPos: defPos
                                    });
                                  }}
                                  className={`flex-1 text-left py-1 text-xs font-bold cursor-pointer disabled:opacity-40 ${safeUi.muted}`}
                                >
                                  + {bOrder}. Yedek Futbolcu Seç{' '}
                                  {bOrder === 1 && !mySelectedPlayersInfo.hasBackupGk
                                    ? '(KL Önerilir)'
                                    : ''}
                                </button>
                              )}
                            </div>

                            {bEntry && !roundLockInfo.isLocked && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={bOrder === 1}
                                  onClick={() => handleMoveBenchOrder(bOrder, -1)}
                                  className={`w-6 h-6 rounded border ${safeUi.divider} text-[10px] font-black disabled:opacity-25 cursor-pointer`}
                                  title="Önceliği Yükselt"
                                >
                                  ▲
                                </button>
                                <button
                                  type="button"
                                  disabled={bOrder === BENCH_COUNT}
                                  onClick={() => handleMoveBenchOrder(bOrder, 1)}
                                  className={`w-6 h-6 rounded border ${safeUi.divider} text-[10px] font-black disabled:opacity-25 cursor-pointer`}
                                  title="Önceliği Düşür"
                                >
                                  ▼
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBenchByOrder((prev) => {
                                      const next = { ...prev };
                                      delete next[bOrder];
                                      return next;
                                    });
                                    setIsMySquadConfirmed(false);
                                  }}
                                  className="w-6 h-6 rounded bg-rose-500/15 text-rose-400 text-[10px] font-black cursor-pointer"
                                  title="Çıkar"
                                >
                                  ✕
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* ONAYLA & MÜHÜRLE ANA BUTONU */}
                  {!roundLockInfo.isLocked && (
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_2fr] gap-2">
                      <button
                        type="button"
                        disabled={savingSquad || mySelectedPlayersInfo.totalCount === 0}
                        onClick={() => handleSaveSquad(false)}
                        className={`py-3 px-4 rounded-xl border font-extrabold text-xs cursor-pointer disabled:opacity-40 ${safeUi.cardBg}`}
                      >
                        💾 Taslak Kaydet ({mySelectedPlayersInfo.totalCount}/21)
                      </button>

                      <button
                        type="button"
                        disabled={
                          savingSquad || mySelectedPlayersInfo.totalCount < TOTAL_SQUAD_SIZE
                        }
                        onClick={() => handleSaveSquad(true)}
                        className="py-3 px-4 rounded-xl bg-[#00985f] hover:bg-[#008653] text-white font-black text-xs sm:text-sm shadow-md cursor-pointer disabled:opacity-45"
                      >
                        {savingSquad
                          ? '⏳ Kaydediliyor...'
                          : isMySquadConfirmed
                          ? `✓ ${selectedRoundMeta?.label || ''} Kadronuz Onaylı (Güncelle)`
                          : `✅ KADROMU ONAYLA VE YARIŞMAYA KATIL (${mySelectedPlayersInfo.totalCount}/21)`}
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* ================= SEKME 2: HAFTALIK CANLI PUANLAR ================= */}
              {activeTab === 'WEEKLY' && (
                <>
                  <div className={`rounded-2xl border ${safeUi.cardBg} p-3 flex flex-wrap items-center justify-between gap-2`}>
                    <div>
                      <div className="text-xs sm:text-[13px] font-black">
                        📊 {selectedRoundMeta?.label || ''} Haftalık Fantezi Klasmanı
                      </div>
                      <div className={`text-[10.5px] font-semibold ${safeUi.muted}`}>
                        Cuma&apos;dan Pazartesi&apos;ye maçlar oynandıkça puanlar canlı birikir.
                        {roundLockInfo.isLocked
                          ? ' Kadrosunu görmek istediğiniz yarışmacıya tıklayın.'
                          : ' Rakip kadrolar ilk maç başladığında açılır.'}
                      </div>
                    </div>
                    {scoringLoading && (
                      <span className="text-[11px] font-bold text-[#26d07c]">
                        ⏳ Canlı veriler güncelleniyor...
                      </span>
                    )}
                  </div>

                  {weeklyLeaderboard.length === 0 ? (
                    <div className={`rounded-2xl border ${safeUi.cardBg} p-8 text-center font-bold ${safeUi.muted}`}>
                      Bu hafta için henüz 21 kişilik kadrosunu onaylamış yarışmacı bulunmuyor.
                    </div>
                  ) : (
                    <div className={`rounded-2xl border ${safeUi.cardBg} overflow-hidden`}>
                      <table className="w-full text-left border-collapse tabular-nums text-xs">
                        <thead>
                          <tr className={`border-b ${safeUi.divider} ${safeUi.subBg} text-[10.5px] font-black`}>
                            <th className="py-2.5 pl-2.5 pr-1 w-8 text-center">#</th>
                            <th className="py-2.5 px-2">Yarışmacı</th>
                            <th className="py-2.5 px-1 text-center w-14">Oynayan</th>
                            <th className="py-2.5 px-1 text-center w-12">G / K</th>
                            <th className="py-2.5 px-1 text-center w-14">Reyting</th>
                            <th className="py-2.5 pl-1 pr-3 text-right w-14">Puan</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${safeUi.divider}`}>
                          {weeklyLeaderboard.map((row, idx) => {
                            const isMe = row.userId === activePlayerId;
                            const cLogo = row.favTeam ? getClubLogoUrl(row.favTeam) : '';
                            const canInspect = roundLockInfo.isLocked || isMe || isAdminUser;

                            return (
                              <tr
                                key={row.userId}
                                onClick={() => {
                                  if (canInspect) setInspectedContestantId(row.userId);
                                }}
                                className={`${
                                  isMe ? 'bg-[#00985f]/15' : safeUi.rowHover
                                } ${canInspect ? 'cursor-pointer' : ''}`}
                              >
                                <td className="py-2.5 pl-2.5 pr-1 text-center font-black">
                                  {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                                </td>
                                <td className="py-2.5 px-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {cLogo && (
                                      <img
                                        src={cLogo}
                                        alt=""
                                        className="w-4.5 h-4.5 object-contain shrink-0"
                                      />
                                    )}
                                    <span className="font-extrabold truncate">
                                      {formatContestantName(row.rawName, nameCaseMode)}
                                    </span>
                                    <span className={`text-[10px] font-bold ${safeUi.muted}`}>
                                      ({row.formation})
                                    </span>
                                    {!canInspect && (
                                      <span className="text-[10px]" title="Maç başlayınca açılır">
                                        🔒
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-1 text-center font-bold">
                                  {row.playedCount}/11
                                  {row.subsUsedCount > 0 && (
                                    <span className="ml-0.5 text-[9.5px] text-amber-400">
                                      (↑{row.subsUsedCount})
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-1 text-center text-[11px] font-bold">
                                  <span className="text-[#26d07c]">{row.totalGoals}G</span>
                                  <span className={safeUi.muted}>/</span>
                                  <span className="text-rose-400">{row.totalCards}K</span>
                                </td>
                                <td className="py-2.5 px-1 text-center font-bold">
                                  {row.allSlotsCompleted
                                    ? row.teamRatingAvg11.toFixed(2)
                                    : row.playedRatingAvg > 0
                                    ? row.playedRatingAvg.toFixed(2)
                                    : '-'}
                                </td>
                                <td className={`py-2.5 pl-1 pr-3 text-right text-sm font-black ${safeUi.ptsCell}`}>
                                  {row.totalWeekPts}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}

              {/* ================= SEKME 3: SEZONLUK GENEL KLASMAN ================= */}
              {activeTab === 'OVERALL' && (
                <>
                  <div className={`rounded-2xl border ${safeUi.cardBg} p-3 flex flex-wrap items-center justify-between gap-2`}>
                    <div>
                      <div className="text-xs sm:text-[13px] font-black">
                        🏆 Fantezi Süper Lig Genel Klasmanı ({officialStartRound}. Haftadan İtibaren)
                      </div>
                      <div className={`text-[10.5px] font-semibold ${safeUi.muted}`}>
                        Düello eşleşmesi yoktur; her yarışmacının kadro kurup onayladığı haftalarda
                        topladığı puanlar üst üste birikir.
                      </div>
                    </div>
                  </div>

                  {overallLeaderboard.length === 0 ? (
                    <div className={`rounded-2xl border ${safeUi.cardBg} p-8 text-center font-bold ${safeUi.muted}`}>
                      {officialStartRound}. Hafta ve sonrasında henüz tamamlanmış resmi fantezi
                      puanı bulunmuyor.
                    </div>
                  ) : (
                    <div className={`rounded-2xl border ${safeUi.cardBg} overflow-hidden`}>
                      <table className="w-full text-left border-collapse tabular-nums text-xs">
                        <thead>
                          <tr className={`border-b ${safeUi.divider} ${safeUi.subBg} text-[10.5px] font-black`}>
                            <th className="py-2.5 pl-2.5 pr-1 w-8 text-center">#</th>
                            <th className="py-2.5 px-2">Yarışmacı</th>
                            <th className="py-2.5 px-1 text-center w-12">Hafta</th>
                            <th className="py-2.5 px-1 text-center w-14">En İyi</th>
                            <th className="py-2.5 px-1 text-center w-14">Ort. Rtg</th>
                            <th className="py-2.5 pl-1 pr-3 text-right w-16">Toplam P</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${safeUi.divider}`}>
                          {overallLeaderboard.map((u, idx) => {
                            const isMe = u.userId === activePlayerId;
                            const cLogo = u.favTeam ? getClubLogoUrl(u.favTeam) : '';
                            const avgR = u.ratedWeeks > 0 ? u.ratingSum / u.ratedWeeks : 0;

                            return (
                              <tr
                                key={u.userId}
                                className={isMe ? 'bg-[#00985f]/15' : safeUi.rowHover}
                              >
                                <td className="py-2.5 pl-2.5 pr-1 text-center font-black">
                                  {idx + 1}
                                </td>
                                <td className="py-2.5 px-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {cLogo && (
                                      <img
                                        src={cLogo}
                                        alt=""
                                        className="w-4.5 h-4.5 object-contain shrink-0"
                                      />
                                    )}
                                    <span className="font-extrabold truncate">
                                      {formatContestantName(u.rawName, nameCaseMode)}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-2.5 px-1 text-center font-bold">
                                  {u.weeksEntered}
                                </td>
                                <td className="py-2.5 px-1 text-center font-bold">
                                  {u.bestWeekPts > -90 ? u.bestWeekPts : 0}
                                </td>
                                <td className="py-2.5 px-1 text-center font-bold">
                                  {avgR > 0 ? avgR.toFixed(2) : '-'}
                                </td>
                                <td className={`py-2.5 pl-1 pr-3 text-right text-sm font-black ${safeUi.ptsCell}`}>
                                  {u.totalSeasonPts}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}

              {/* ================= SEKME 4: HAFTANIN MAÇLARI, ADMİN & KURALLAR ================= */}
              {activeTab === 'FIXTURES_RULES' && (
                <div className="space-y-3">
                  {/* ADMİN PANELİ: RESMİ BAŞLANGIÇ HAFTASI (17 OCAK) & BEYİN SARSINTISI PROTOKOLÜ */}
                  {isAdminUser && (
                    <div className="rounded-2xl border border-amber-400/50 bg-amber-500/10 p-3.5 space-y-2.5">
                      <div className="text-xs font-black text-amber-400">
                        🛠️ Admin Fantezi Sezon Kontrolü
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11.5px] font-bold">
                          Genel Klasman Resmi Başlangıç Haftası (2. Yarı = 18. Hafta / 17 Ocak):
                        </span>
                        <select
                          value={officialStartRound}
                          onChange={(e) =>
                            handleAdminUpdateSettings(
                              Number(e.target.value),
                              concussionFixtureIds
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg border ${safeUi.divider} ${safeUi.cardBg} text-xs font-black cursor-pointer`}
                        >
                          {rounds.map((r) => (
                            <option key={r.key} value={r.roundNum} className="bg-slate-900 text-white">
                              {r.label} {r.roundNum === 18 ? '(2. Yarı Başlangıcı)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {/* HAFTANIN SÜPER LİG MAÇLARI */}
                  <div className={`rounded-2xl border ${safeUi.cardBg} p-3.5 space-y-2`}>
                    <div className="text-xs sm:text-[13px] font-black">
                      📅 {selectedRoundMeta?.label || ''} Trendyol Süper Lig Maçları
                    </div>
                    <div className={`divide-y ${safeUi.divider} tabular-nums`}>
                      {roundFixtures.map((fx) => {
                        const isFin = FINISHED_SHORTS.has(fx.statusShort);
                        const isLv = LIVE_SHORTS.has(fx.statusShort);
                        const hasConc = concussionFixtureIds.includes(fx.id);

                        return (
                          <div
                            key={fx.id}
                            className="py-2 flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className={`text-[10.5px] font-bold w-24 ${safeUi.muted}`}>
                              {isLv
                                ? `🟢 ${fx.elapsed || ''}'`
                                : isFin
                                ? 'MS'
                                : formatKickoffTr(fx.timestamp)}
                            </span>

                            <div className="flex-1 min-w-[180px] grid grid-cols-[1fr_54px_1fr] items-center gap-1.5 text-xs">
                              <div className="flex items-center justify-end gap-1.5 min-w-0">
                                <span className="font-bold truncate text-right">{fx.homeName}</span>
                                {fx.homeLogo && (
                                  <img src={fx.homeLogo} alt="" className="w-4 h-4 object-contain" />
                                )}
                              </div>
                              <span
                                className={`px-1.5 py-0.5 rounded text-center font-black ${safeUi.subBg}`}
                              >
                                {isLv || isFin
                                  ? `${fx.homeGoals ?? 0} - ${fx.awayGoals ?? 0}`
                                  : 'v'}
                              </span>
                              <div className="flex items-center justify-start gap-1.5 min-w-0">
                                {fx.awayLogo && (
                                  <img src={fx.awayLogo} alt="" className="w-4 h-4 object-contain" />
                                )}
                                <span className="font-bold truncate">{fx.awayName}</span>
                              </div>
                            </div>

                            {isAdminUser && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = hasConc
                                    ? concussionFixtureIds.filter((id) => id !== fx.id)
                                    : [...concussionFixtureIds, fx.id];
                                  handleAdminUpdateSettings(officialStartRound, next);
                                }}
                                className={`px-2 py-0.5 rounded text-[10px] font-black border cursor-pointer ${
                                  hasConc
                                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                                    : `${safeUi.divider} ${safeUi.muted}`
                                }`}
                                title="TFF Beyin Sarsıntısı Protokolü (+1 Değişiklik Hakkı)"
                              >
                                🧠 {hasConc ? '+1 Aktif' : '+1 Sarsıntı'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* KURALLAR ÖZETİ */}
                  <div className={`rounded-2xl border ${safeUi.cardBg} p-4 space-y-2.5 leading-relaxed`}>
                    <div className="text-sm font-black">📜 ETML Fantezi Süper Lig Kuralları</div>
                    <div>
                      <strong>1. Kadro Yapısı (11 As + 10 Yedek = 21 Futbolcu):</strong> Transfer
                      bütçesi sınırı yoktur; herkes istediği yıldızı seçebilir ancak{' '}
                      <strong>bir Süper Lig kulübünden en fazla 3 futbolcu</strong> alınabilir.
                      Haftanın ilk maçına 1 dakika kalana kadar 21 kişilik kadrosunu onaylamayan
                      yarışmacı o haftanın değerlendirmesine katılamaz.
                    </div>
                    <div>
                      <strong>2. Otomatik 5 Değişiklik (+ Beyin Sarsıntısında 6):</strong> İlk
                      11&apos;deki futbolcunuz o hafta hiç süre almazsa (`0 dk`), 10 kişilik yedek
                      kulübenizdeki sıraya göre gerçekte sahaya çıkmış yedeğiniz (en fazla 5,
                      beyin sarsıntısı protokolü uygulanan maç varsa 6 değişiklik) otomatik puanıyla
                      devreye girer. Kaleci yerine yalnızca yedek kaleci girebilir.
                    </div>
                    <div>
                      <strong>3. Puanlama Cetveli:</strong>
                      <ul className="list-disc pl-5 mt-1 space-y-0.5">
                        <li>
                          <strong>İlk 11 Başlama:</strong> +1 Puan •{' '}
                          <strong>60+ Dakika Oynama:</strong> +1 Puan
                        </li>
                        <li>
                          <strong>Gol Bonusu:</strong> Forvet +2 P • Orta Saha +3 P • Defans +4 P •
                          Kaleci +5 P
                        </li>
                        <li>
                          <strong>Asist:</strong> +2 Puan • <strong>Gol Yememe (60+ dk):</strong>{' '}
                          Kaleci +3 P, Defans +2 P
                        </li>
                        <li>
                          <strong>Penaltı:</strong> Kaleci Kurtarışı +4 P • Penaltı Kaçırma -2 P
                        </li>
                        <li>
                          <strong>Kart Cezaları:</strong> Sarı Kart -1 P • 1. Kırmızı Kart -3 P •
                          Aynı Hafta 2. Kırmızı Kart -5 P (Toplam -8 P)
                        </li>
                        <li>
                          <strong>11 Oyuncu Reyting Ortalaması Bonusu:</strong> 6.49 altı{' '}
                          <strong>-2 P</strong> • 6.50–6.89 <strong>+1 P</strong> • 6.90–7.19{' '}
                          <strong>+3 P</strong> • 7.20–7.49 <strong>+5 P</strong> • 7.50+{' '}
                          <strong>+8 P</strong> (Oynamayan ve yedeği olmayan boş koltuk ortalamaya 0
                          girer).
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 3) FUTBOLCU SEÇİCİ ALT ÇEKMECESİ */}
          {pickerTarget && (
            <div
              onClick={() => setPickerTarget(null)}
              className="fixed inset-0 z-[245] bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className={`w-full max-w-[640px] h-[85dvh] sm:h-[78dvh] rounded-t-2xl sm:rounded-2xl border ${safeUi.cardBg} flex flex-col overflow-hidden`}
              >
                <div className={`p-3 border-b ${safeUi.divider} flex items-center justify-between gap-2`}>
                  <div className="font-black text-xs sm:text-sm">
                    {pickerTarget.kind === 'STARTER'
                      ? `İlk 11 • ${POS_LABELS[pickerTarget.requiredPos]} (${pickerTarget.requiredPos}) Seç`
                      : `${pickerTarget.benchOrder}. Yedek Futbolcu Seç`}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPickerTarget(null)}
                    className={`w-7 h-7 rounded-full ${safeUi.subBg} text-xs font-black cursor-pointer`}
                  >
                    ✕
                  </button>
                </div>

                {/* ARAMA + MEVKİ + KULÜP FİLTRELERİ */}
                <div className={`p-2.5 border-b ${safeUi.divider} space-y-2`}>
                  <input
                    type="text"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="Futbolcu veya kulüp ara (Örn: Osimhen, Uğurcan, Göztepe)..."
                    className={`w-full px-3 py-2 rounded-xl border ${safeUi.divider} ${safeUi.subBg} text-xs font-semibold outline-none`}
                  />

                  {pickerTarget.kind === 'BENCH' && (
                    <div className="flex items-center gap-1.5">
                      {(['ALL', 'KL', 'DF', 'OS', 'FV'] as const).map((posOpt) => (
                        <button
                          key={posOpt}
                          type="button"
                          onClick={() => setPickerPosFilter(posOpt)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer ${
                            pickerPosFilter === posOpt ? safeUi.pillActive : safeUi.pillIdle
                          }`}
                        >
                          {posOpt === 'ALL' ? 'Tüm Mevkiler' : `${posOpt} (${POS_LABELS[posOpt]})`}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <button
                      type="button"
                      onClick={() => setPickerClubId(0)}
                      className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
                        pickerClubId === 0 ? safeUi.pillActive : safeUi.pillIdle
                      }`}
                    >
                      Tüm Kulüpler
                    </button>
                    {teams.map((tm) => {
                      const used = mySelectedPlayersInfo.clubCounts[tm.teamId] || 0;
                      const isSel = pickerClubId === tm.teamId;
                      return (
                        <button
                          key={tm.teamId}
                          type="button"
                          onClick={() => setPickerClubId(tm.teamId)}
                          className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-extrabold border inline-flex items-center gap-1 cursor-pointer ${
                            isSel ? safeUi.pillActive : safeUi.pillIdle
                          }`}
                        >
                          {tm.teamLogo && (
                            <img src={tm.teamLogo} alt="" className="w-3.5 h-3.5 object-contain" />
                          )}
                          <span>{tm.teamName.split(' ')[0]}</span>
                          <span className="opacity-75">
                            ({used}/{MAX_CLUB_QUOTA})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* OYUNCU LİSTESİ */}
                <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-800/40 p-2">
                  {filteredPoolPlayers.length === 0 ? (
                    <div className={`py-10 text-center text-xs font-bold ${safeUi.muted}`}>
                      {poolLoading
                        ? 'Oyuncu havuzu yükleniyor, lütfen birkaç saniye bekleyin...'
                        : 'Filtreye uygun futbolcu bulunamadı.'}
                    </div>
                  ) : (
                    filteredPoolPlayers.map((pl) => {
                      const alreadyInSquad = mySelectedPlayersInfo.pickedIds.has(pl.playerId);
                      const clubCnt = mySelectedPlayersInfo.clubCounts[pl.teamId] || 0;
                      const replacedPlayer =
                        pickerTarget.kind === 'STARTER'
                          ? starterBySlot[pickerTarget.slotIndex]
                          : benchByOrder[pickerTarget.benchOrder];
                      const effClubCnt =
                        clubCnt -
                        (replacedPlayer && replacedPlayer.teamId === pl.teamId ? 1 : 0);
                      const clubQuotaFull = !alreadyInSquad && effClubCnt >= MAX_CLUB_QUOTA;
                      const oppInfo = teamOpponentMap[pl.teamId];

                      return (
                        <div
                          key={pl.playerId}
                          onClick={() => {
                            if (!alreadyInSquad && !clubQuotaFull) {
                              handlePickPlayer(pl);
                            }
                          }}
                          className={`px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 ${
                            alreadyInSquad || clubQuotaFull
                              ? 'opacity-45 cursor-not-allowed'
                              : `${safeUi.rowHover} cursor-pointer`
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={pl.playerPhoto}
                              alt=""
                              className="w-9 h-9 rounded-full object-cover bg-slate-800 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="px-1.5 py-[0.5px] rounded bg-[#00985f]/20 text-[#26d07c] text-[9.5px] font-black">
                                  {pl.pos}
                                </span>
                                <span className="text-xs font-extrabold truncate">
                                  {pl.playerName}
                                </span>
                                {pl.number && (
                                  <span className={`text-[10.5px] font-bold ${safeUi.muted}`}>
                                    #{pl.number}
                                  </span>
                                )}
                              </div>
                              <div className={`text-[10.5px] flex items-center gap-1.5 truncate ${safeUi.muted}`}>
                                {pl.teamLogo && (
                                  <img
                                    src={pl.teamLogo}
                                    alt=""
                                    className="w-3.5 h-3.5 object-contain shrink-0"
                                  />
                                )}
                                <span className="font-semibold">{pl.teamName}</span>
                                {oppInfo && <span>• {oppInfo.text}</span>}
                                {!oppInfo && <span>• Bu hafta BAY</span>}
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0">
                            {alreadyInSquad ? (
                              <span className="px-2 py-1 rounded-lg bg-slate-700 text-white text-[10px] font-black">
                                ✓ Kadroda
                              </span>
                            ) : clubQuotaFull ? (
                              <span className="px-2 py-1 rounded-lg bg-amber-500/20 text-amber-400 text-[10px] font-black">
                                3/3 Kota
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-lg bg-[#00985f] text-white text-[10.5px] font-black">
                                Seç +
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 4) YARIŞMACI KADRO VE PUAN DETAY PENCERESİ */}
          {inspectedEvaluation && (
            <div
              onClick={() => setInspectedContestantId(null)}
              className="fixed inset-0 z-[245] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className={`w-full max-w-[620px] max-h-[86dvh] rounded-t-2xl sm:rounded-2xl border ${safeUi.cardBg} flex flex-col overflow-hidden`}
              >
                <div className={`p-3.5 border-b ${safeUi.divider} flex items-center justify-between gap-2`}>
                  <div>
                    <div className="text-sm font-black">
                      {formatContestantName(inspectedEvaluation.rawName, nameCaseMode)} •{' '}
                      {inspectedEvaluation.formation}
                    </div>
                    <div className={`text-[11px] font-bold ${safeUi.muted}`}>
                      Toplam: {inspectedEvaluation.totalWeekPts} Puan (Oyuncu:{' '}
                      {inspectedEvaluation.rawPlayerPtsSum} P • Reyting Bonusu:{' '}
                      {inspectedEvaluation.ratingBonusPts >= 0
                        ? `+${inspectedEvaluation.ratingBonusPts}`
                        : inspectedEvaluation.ratingBonusPts}{' '}
                      P)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedContestantId(null)}
                    className={`w-8 h-8 rounded-full ${safeUi.subBg} text-xs font-black cursor-pointer`}
                  >
                    ✕
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 text-xs tabular-nums">
                  <div className="font-black text-[11.5px] text-[#26d07c]">
                    🏟️ Aktif İlk 11 ({inspectedEvaluation.subsUsedCount}/
                    {inspectedEvaluation.maxSubsAllowed} Otomatik Değişiklik)
                  </div>

                  <div className={`rounded-xl border ${safeUi.divider} divide-y`}>
                    {inspectedEvaluation.activeSlots.map((sl) => (
                      <div
                        key={sl.slotIndex}
                        className="px-2.5 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-1.5 py-0.5 rounded bg-[#00985f]/20 text-[#26d07c] text-[9.5px] font-black shrink-0">
                            {sl.activePlayer.pos}
                          </span>
                          <div className="min-w-0">
                            <div className="font-extrabold truncate">
                              {sl.activePlayer.playerName}
                              {sl.subbedInFromBenchOrder !== null && (
                                <span className="ml-1.5 text-[10px] text-amber-400">
                                  (↑ {sl.subbedInFromBenchOrder}. Yedek • Çıkan:{' '}
                                  {shortSurname(sl.originalStarter.playerName)})
                                </span>
                              )}
                            </div>
                            <div className={`text-[10.5px] ${safeUi.muted}`}>
                              {sl.activePlayer.teamName}
                              {sl.perf
                                ? ` • ${sl.perf.minutes}' dk${
                                    sl.perf.goals > 0 ? ` • ⚽${sl.perf.goals}` : ''
                                  }${sl.perf.assists > 0 ? ` • 🅰️${sl.perf.assists}` : ''}${
                                    sl.perf.rating > 0 ? ` • ★${sl.perf.rating.toFixed(1)}` : ''
                                  }`
                                : ' • Henüz oynamadı'}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-md font-black text-xs shrink-0 ${
                            sl.ptsBreakdown.totalPlayerPts > 0
                              ? 'bg-[#00985f] text-white'
                              : sl.ptsBreakdown.totalPlayerPts < 0
                              ? 'bg-rose-600 text-white'
                              : safeUi.subBg
                          }`}
                        >
                          {sl.ptsBreakdown.totalPlayerPts > 0
                            ? `+${sl.ptsBreakdown.totalPlayerPts}`
                            : sl.ptsBreakdown.totalPlayerPts}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className={`font-black text-[11.5px] pt-1 ${safeUi.muted}`}>
                    🪑 Yedek Kulübesi (10 Futbolcu)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {inspectedEvaluation.benchWithStatus.map((b) => (
                      <div
                        key={b.entry.benchOrder}
                        className={`px-2.5 py-1.5 rounded-lg border ${safeUi.divider} ${safeUi.subBg} flex items-center justify-between gap-2 text-[11px]`}
                      >
                        <span className="truncate font-semibold">
                          <strong>#{b.entry.benchOrder}</strong> [{b.entry.pos}]{' '}
                          {b.entry.playerName}
                        </span>
                        <span className="text-[10px] font-black shrink-0">
                          {b.usedForSlotIndex !== null
                            ? '↑ Oyuna Girdi'
                            : b.perf && b.perf.minutes > 0
                            ? `${b.perf.minutes}' dk`
                            : '-'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}