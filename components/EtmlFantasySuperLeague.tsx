'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/utils/supabase';
import { getClubLogoUrl } from '@/components/FavoriteTeamSelector';

type PositionCode = 'KL' | 'DF' | 'OS' | 'FV';
type TacticalStyleGroup = 'ALL' | 'CLASSIC' | 'WINGED' | 'WINGLESS' | 'MULTI_TIER';
type FantasyTabId = 'SQUAD' | 'RIVALS' | 'WEEKLY' | 'OVERALL' | 'FIXTURES_RULES';
type RowSpreadMode = 'wide' | 'normal' | 'narrow' | 'left' | 'right';

interface TacticalSlotSpec {
  pos: PositionCode;
  role: string;
}

interface TacticalRowSpec {
  spread: RowSpreadMode;
  slots: TacticalSlotSpec[];
}

interface TacticalFormationDef {
  code: string;
  title: string;
  styleTag: string;
  group: Exclude<TacticalStyleGroup, 'ALL'>;
  rows: TacticalRowSpec[]; // Üstten alta: Hücum -> Orta Kademeler -> Savunma -> Kale (Toplam 11)
}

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
  roleLabel?: string;
}

interface DbFantasySquadRow {
  id?: number;
  season: number;
  round_key: string;
  round_num: number;
  user_id: string;
  formation: string;
  starters: StarterSlotEntry[];
  bench?: any[];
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
  rawRating: number;
  timeWeight: number; // min(90, minutes) / 90
  weightedRating: number; // rawRating * timeWeight
  cleanSheet: boolean;
}

interface EvaluatedSlotDetail {
  slotIndex: number;
  slotPos: PositionCode;
  roleLabel: string;
  player: StarterSlotEntry;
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
  weightedRatingForTeam: number;
}

interface ContestantWeekScore {
  userId: string;
  rawName: string;
  favTeam: string;
  formation: string;
  formationDef: TacticalFormationDef;
  isConfirmed: boolean;
  updatedAt: string;
  activeSlots: EvaluatedSlotDetail[];
  playedCount: number;
  totalMinutesPlayed: number;
  finishedSlotsCount: number;
  allSlotsCompleted: boolean;
  totalGoals: number;
  totalAssists: number;
  totalCards: number;
  redCardCount: number;
  rawPlayedRatingAvg: number;
  teamWeightedRatingAvg11: number;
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
  cardOnlyModal?: boolean;
  onCloseCardOnly?: () => void;
}

const SUPER_LIG_ID = '203';
const MAX_CLUB_QUOTA = 3;
const STARTER_COUNT = 11;
const LOCK_RIVALS_SENTINEL = -99;

const LIVE_SHORTS = new Set(['1H', '2H', 'HT', 'ET', 'BT', 'P', 'LIVE']);
const FINISHED_SHORTS = new Set(['FT', 'AET', 'PEN', 'AWD', 'WO']);
const INACTIVE_MATCH_SHORTS = new Set(['PST', 'CANC', 'ABD']);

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

// ============================================================================
// 24 TAKTİK DİZİLİŞ KÜTÜPHANESİ (KLASİK • KANATLI • KANATSIZ • 5 KADEMELİ • ASİMETRİK)
// Her diziliş 1 Kaleci + 10 Saha Oyuncusu = 11 İlk 11 koltuğundan oluşur.
// ============================================================================
const TACTICAL_FORMATIONS: TacticalFormationDef[] = [
  // --- 1) KLASİK DİZİLİŞLER ---
  {
    code: '4-4-2',
    title: '4-4-2 Klasik',
    styleTag: 'Sağlı-Sollu Kanat',
    group: 'CLASSIC',
    rows: [
      { spread: 'normal', slots: [{ pos: 'FV', role: 'SNT' }, { pos: 'FV', role: 'SNT' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'OS', role: 'SLK' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'SĞK' }
        ]
      },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '4-3-3',
    title: '4-3-3 Hücum',
    styleTag: 'Açık Kanat Forvet',
    group: 'CLASSIC',
    rows: [
      {
        spread: 'wide',
        slots: [
          { pos: 'FV', role: 'SLÖ' },
          { pos: 'FV', role: 'SNT' },
          { pos: 'FV', role: 'SĞÖ' }
        ]
      },
      {
        spread: 'normal',
        slots: [
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'DOS' },
          { pos: 'OS', role: 'MO' }
        ]
      },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '3-5-2',
    title: '3-5-2 Kanatlı',
    styleTag: 'Sağlı-Sollu 5 Orta',
    group: 'CLASSIC',
    rows: [
      { spread: 'normal', slots: [{ pos: 'FV', role: 'SNT' }, { pos: 'FV', role: 'SNT' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'OS', role: 'SLK' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'DOS' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'SĞK' }
        ]
      },
      {
        spread: 'narrow',
        slots: [
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '4-5-1',
    title: '4-5-1 Dengeli',
    styleTag: 'Kalabalık Orta Saha',
    group: 'CLASSIC',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'OS', role: 'SLK' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'DOS' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'SĞK' }
        ]
      },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '3-4-3',
    title: '3-4-3 Total Hücum',
    styleTag: 'Çift Çizgi Kanat',
    group: 'CLASSIC',
    rows: [
      {
        spread: 'wide',
        slots: [
          { pos: 'FV', role: 'SLÖ' },
          { pos: 'FV', role: 'SNT' },
          { pos: 'FV', role: 'SĞÖ' }
        ]
      },
      {
        spread: 'wide',
        slots: [
          { pos: 'OS', role: 'SLK' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'SĞK' }
        ]
      },
      {
        spread: 'narrow',
        slots: [
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '5-3-2',
    title: '5-3-2 Kanat Bekli',
    styleTag: '3 Stoper + 2 Kanat Bek',
    group: 'CLASSIC',
    rows: [
      { spread: 'normal', slots: [{ pos: 'FV', role: 'SNT' }, { pos: 'FV', role: 'SNT' }] },
      {
        spread: 'narrow',
        slots: [
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'DOS' },
          { pos: 'OS', role: 'MO' }
        ]
      },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLKB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞKB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '5-4-1',
    title: '5-4-1 Katı Blok',
    styleTag: 'Savunma & Kenar Kontra',
    group: 'CLASSIC',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'OS', role: 'SLK' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'SĞK' }
        ]
      },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLKB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞKB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },

  // --- 2) KANATLI & SAĞLI-SOLLU MODERN TAKTİKLER ---
  {
    code: '4-2-3-1',
    title: '4-2-3-1 Modern',
    styleTag: 'Çift Libero + Kanatlar',
    group: 'WINGED',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'OS', role: 'SLK' },
          { pos: 'OS', role: 'OOS' },
          { pos: 'OS', role: 'SĞK' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'DOS' }, { pos: 'OS', role: 'DOS' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '4-1-4-1',
    title: '4-1-4-1 Tek Çapa',
    styleTag: 'Ön Libero + Sağlı-Sollu',
    group: 'WINGED',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'OS', role: 'SLK' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'SĞK' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'DOS' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '4-2-1-3',
    title: '4-2-1-3 Açık Hücum',
    styleTag: '10 Numara + Sağ/Sol Açık',
    group: 'WINGED',
    rows: [
      {
        spread: 'wide',
        slots: [
          { pos: 'FV', role: 'SLÖ' },
          { pos: 'FV', role: 'SNT' },
          { pos: 'FV', role: 'SĞÖ' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'OOS' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'DOS' }, { pos: 'OS', role: 'DOS' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '4-1-3-2',
    title: '4-1-3-2 Ofansif',
    styleTag: 'Kanatlar + Çift Forvet',
    group: 'WINGED',
    rows: [
      { spread: 'normal', slots: [{ pos: 'FV', role: 'SNT' }, { pos: 'FV', role: 'SNT' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'OS', role: 'SLK' },
          { pos: 'OS', role: 'OOS' },
          { pos: 'OS', role: 'SĞK' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'DOS' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '3-1-4-2',
    title: '3-1-4-2 Çapa & Kanat',
    styleTag: 'Libero + Sağlı-Sollu',
    group: 'WINGED',
    rows: [
      { spread: 'normal', slots: [{ pos: 'FV', role: 'SNT' }, { pos: 'FV', role: 'SNT' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'OS', role: 'SLK' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'SĞK' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'DOS' }] },
      {
        spread: 'narrow',
        slots: [
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '3-2-4-1',
    title: '3-2-4-1 Modern WM',
    styleTag: 'Çift 6 + Çift 10 + Kanat',
    group: 'WINGED',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'OS', role: 'SLK' },
          { pos: 'OS', role: 'OOS' },
          { pos: 'OS', role: 'OOS' },
          { pos: 'OS', role: 'SĞK' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'DOS' }, { pos: 'OS', role: 'DOS' }] },
      {
        spread: 'narrow',
        slots: [
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '5-2-2-1',
    title: '5-2-2-1 Kenar Baskı',
    styleTag: 'Kanat Bek + Çift Gölge',
    group: 'WINGED',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }] },
      { spread: 'normal', slots: [{ pos: 'OS', role: 'SLK' }, { pos: 'OS', role: 'SĞK' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'MO' }, { pos: 'OS', role: 'MO' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLKB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞKB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },

  // --- 3) KANATSIZ / DAR MERKEZ TAKTİKLERİ ---
  {
    code: '4-1-2-1-2',
    title: '4-1-2-1-2 Elmas',
    styleTag: 'Kanatsız Dar Merkez',
    group: 'WINGLESS',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }, { pos: 'FV', role: 'SNT' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'OOS' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'MO' }, { pos: 'OS', role: 'MO' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'DOS' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '4-2-2-2',
    title: '4-2-2-2 Kutu',
    styleTag: 'Kanatsız Çift 10 Numara',
    group: 'WINGLESS',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }, { pos: 'FV', role: 'SNT' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'OOS' }, { pos: 'OS', role: 'OOS' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'DOS' }, { pos: 'OS', role: 'DOS' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '4-3-2-1',
    title: '4-3-2-1 Çam Ağacı',
    styleTag: 'Kanatsız Merkez Omurga',
    group: 'WINGLESS',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'OOS' }, { pos: 'OS', role: 'OOS' }] },
      {
        spread: 'narrow',
        slots: [
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'DOS' },
          { pos: 'OS', role: 'MO' }
        ]
      },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '5-2-1-2',
    title: '5-2-1-2 Merkez 10',
    styleTag: 'Kanatsız Orta + Bekler',
    group: 'WINGLESS',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }, { pos: 'FV', role: 'SNT' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'OOS' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'DOS' }, { pos: 'OS', role: 'DOS' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLKB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞKB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },

  // --- 4) 5 KADEMELİ & ASİMETRİK (SAĞ / SOL) ÖZEL KOMBİNASYONLAR ---
  {
    code: '3-1-3-1-2',
    title: '3-1-3-1-2 Kademeli',
    styleTag: '5 Hat • Sağlı-Sollu + 10',
    group: 'MULTI_TIER',
    rows: [
      { spread: 'normal', slots: [{ pos: 'FV', role: 'SNT' }, { pos: 'FV', role: 'SNT' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'OOS' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'OS', role: 'SLK' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'SĞK' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'DOS' }] },
      {
        spread: 'narrow',
        slots: [
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '3-1-2-3-1',
    title: '3-1-2-3-1 Kademeli',
    styleTag: '5 Hat • Çift 8 + Kanatlar',
    group: 'MULTI_TIER',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'OS', role: 'SLK' },
          { pos: 'OS', role: 'OOS' },
          { pos: 'OS', role: 'SĞK' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'MO' }, { pos: 'OS', role: 'MO' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'DOS' }] },
      {
        spread: 'narrow',
        slots: [
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '4-1-1-3-1',
    title: '4-1-1-3-1 Zincir',
    styleTag: '5 Hat • 6-8-10 + Kanatlar',
    group: 'MULTI_TIER',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'OS', role: 'SLK' },
          { pos: 'OS', role: 'OOS' },
          { pos: 'OS', role: 'SĞK' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'MO' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'DOS' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '3-2-2-2-1',
    title: '3-2-2-2-1 Kule',
    styleTag: '5 Hat • Kanatsız Tam Merkez',
    group: 'MULTI_TIER',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'OOS' }, { pos: 'OS', role: 'OOS' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'MO' }, { pos: 'OS', role: 'MO' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'DOS' }, { pos: 'OS', role: 'DOS' }] },
      {
        spread: 'narrow',
        slots: [
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '3-4-2-1',
    title: '3-4-2-1 Çift Onluk',
    styleTag: 'Kanatlar + İki 10 Numara',
    group: 'MULTI_TIER',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'OOS' }, { pos: 'OS', role: 'OOS' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'OS', role: 'SLK' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'MO' },
          { pos: 'OS', role: 'SĞK' }
        ]
      },
      {
        spread: 'narrow',
        slots: [
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '4-2-2-1-1-L',
    title: '4-2-2-1-1 Sol Baskı',
    styleTag: 'Asimetrik Sol Kanat Hücum',
    group: 'MULTI_TIER',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }] },
      { spread: 'left', slots: [{ pos: 'FV', role: 'SLÖ' }, { pos: 'OS', role: 'OOS' }] },
      { spread: 'right', slots: [{ pos: 'OS', role: 'MO' }, { pos: 'OS', role: 'SĞK' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'DOS' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  },
  {
    code: '4-2-2-1-1-R',
    title: '4-2-2-1-1 Sağ Baskı',
    styleTag: 'Asimetrik Sağ Kanat Hücum',
    group: 'MULTI_TIER',
    rows: [
      { spread: 'narrow', slots: [{ pos: 'FV', role: 'SNT' }] },
      { spread: 'right', slots: [{ pos: 'OS', role: 'OOS' }, { pos: 'FV', role: 'SĞÖ' }] },
      { spread: 'left', slots: [{ pos: 'OS', role: 'SLK' }, { pos: 'OS', role: 'MO' }] },
      { spread: 'narrow', slots: [{ pos: 'OS', role: 'DOS' }] },
      {
        spread: 'wide',
        slots: [
          { pos: 'DF', role: 'SLB' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'STP' },
          { pos: 'DF', role: 'SĞB' }
        ]
      },
      { spread: 'narrow', slots: [{ pos: 'KL', role: 'KL' }] }
    ]
  }
];

function getFormationDef(code?: string | null): TacticalFormationDef {
  return (
    TACTICAL_FORMATIONS.find((f) => f.code === code) || TACTICAL_FORMATIONS[0]
  );
}

// Kaleci slotIndex = 0, ardından Savunma -> Orta Saha -> Hücum (slotIndex 0..10)
function buildIndexedPitchRows(def: TacticalFormationDef): Array<{
  spread: RowSpreadMode;
  items: Array<{ slotIndex: number; pos: PositionCode; role: string }>;
}> {
  // Alttan üste (KL -> Hücum) numara ver ki diziliş değişiminde KL her zaman 0 kalsın
  const reversedRows = [...def.rows].reverse();
  let runningIdx = 0;

  const indexedBottomUp = reversedRows.map((rw) => ({
    spread: rw.spread,
    items: rw.slots.map((sl) => {
      const item = { slotIndex: runningIdx, pos: sl.pos, role: sl.role };
      runningIdx += 1;
      return item;
    })
  }));

  return indexedBottomUp.reverse();
}

function getFlatSlotsByFormation(
  def: TacticalFormationDef
): Array<{ slotIndex: number; pos: PositionCode; role: string }> {
  const rows = buildIndexedPitchRows(def);
  const flat: Array<{ slotIndex: number; pos: PositionCode; role: string }> = [];
  rows.forEach((r) => r.items.forEach((it) => flat.push(it)));
  return flat.sort((a, b) => a.slotIndex - b.slotIndex);
}

function getRowSpreadLayoutClass(spread: RowSpreadMode): string {
  if (spread === 'wide') return 'justify-between px-1 sm:px-3';
  if (spread === 'narrow') return 'justify-center gap-3 sm:gap-7';
  if (spread === 'left') return 'justify-start gap-4 sm:gap-10 pl-2 sm:pl-6 pr-12';
  if (spread === 'right') return 'justify-end gap-4 sm:gap-10 pr-2 sm:pr-6 pl-12';
  return 'justify-around px-3 sm:px-8';
}

function mapApiPosToCode(rawPos?: string | null): PositionCode {
  const p = String(rawPos || '').trim().toUpperCase();
  if (p === 'KL' || p === 'G' || p.startsWith('GOAL')) return 'KL';
  if (p === 'DF' || p === 'D' || p.startsWith('DEF')) return 'DF';
  if (p === 'FV' || p === 'F' || p.startsWith('ATT') || p.startsWith('FORW')) return 'FV';
  return 'OS';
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

// Aldığı süre kadar hesaplanan (Reyting x dk/90) 11 kişilik takım ortalaması bonusu
function computeDurationWeightedTeamBonus(weightedAvg11: number): number {
  if (weightedAvg11 >= 7.2) return 8;
  if (weightedAvg11 >= 6.8) return 5;
  if (weightedAvg11 >= 6.4) return 3;
  if (weightedAvg11 >= 5.8) return 1;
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
  onStandaloneBack,
  cardOnlyModal = false,
  onCloseCardOnly
}: EtmlFantasySuperLeagueProps) {
  const [isOpen, setIsOpen] = useState<boolean>(standalone || cardOnlyModal);
  const [isLauncherExpanded, setIsLauncherExpanded] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<FantasyTabId>('SQUAD');
  const [tacticalGroupFilter, setTacticalGroupFilter] =
    useState<TacticalStyleGroup>('ALL');
  const [nowMs, setNowMs] = useState<number>(Date.now());

  // Lig & Fikstür Verileri
  const [seasonYear, setSeasonYear] = useState<number>(2026);
  const [teams, setTeams] = useState<SuperLigTeamMeta[]>([]);
  const [rounds, setRounds] = useState<SuperLigRoundMeta[]>([]);
  const [fixtures, setFixtures] = useState<SuperLigFixtureItem[]>([]);
  const [selectedRoundKey, setSelectedRoundKey] = useState<string>('');
  const [leagueLoading, setLeagueLoading] = useState<boolean>(false);

  // Süper Lig Oyuncu Havuzu
  const [playerPool, setPlayerPool] = useState<FantasySquadPlayer[]>([]);
  const [poolLoading, setPoolLoading] = useState<boolean>(false);
  const [poolProgressText, setPoolProgressText] = useState<string>('');

  // Sezon Ayarları
  const [officialStartRound, setOfficialStartRound] = useState<number>(18);
  const [settingsFlags, setSettingsFlags] = useState<number[]>([]);

  // Kullanıcının Seçili Hafta İlk 11'i (Kickbase Usulü • Yedeksiz)
  const [formation, setFormation] = useState<string>('4-2-3-1');
  const [starterBySlot, setStarterBySlot] = useState<Record<number, StarterSlotEntry>>({});
  const [isMySquadConfirmed, setIsMySquadConfirmed] = useState<boolean>(false);
  const [savingSquad, setSavingSquad] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Kayıtlı Kadrolar & Canlı Performanslar
  const [seasonSquadRows, setSeasonSquadRows] = useState<DbFantasySquadRow[]>([]);
  const [fixturePerfMap, setFixturePerfMap] = useState<
    Record<number, Record<number, LivePlayerMatchPerf>>
  >({});
  const [scoringLoading, setScoringLoading] = useState<boolean>(false);

  // Futbolcu Seçici Çekmecesi
  const [pickerTarget, setPickerTarget] = useState<{
    slotIndex: number;
    requiredPos: PositionCode;
    roleLabel: string;
  } | null>(null);
  const [pickerClubId, setPickerClubId] = useState<number>(0);
  const [pickerSearch, setPickerSearch] = useState<string>('');

  // Rakip Yeşil Saha İnceleme Penceresi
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

  const areRivalSquadsLockedBeforeKickoff = useMemo(
    () => settingsFlags.includes(LOCK_RIVALS_SENTINEL),
    [settingsFlags]
  );

  const safeUi = {
    appBg: ui?.appBg || (isLight ? 'bg-[#f2f4f7] text-slate-900' : 'bg-[#0b0e14] text-slate-100'),
    headerBg:
      ui?.headerBg ||
      (isLight ? 'bg-white border-slate-200' : 'bg-[#121621] border-slate-800'),
    cardBg:
      ui?.cardBg ||
      (isLight ? 'bg-white border-slate-200' : 'bg-[#151a26] border-slate-800'),
    subBg: ui?.subBg || (isLight ? 'bg-slate-100' : 'bg-[#1d2434]'),
    divider:
      ui?.divider ||
      (isLight ? 'border-slate-200 divide-slate-200' : 'border-slate-800 divide-slate-800'),
    muted: ui?.muted || (isLight ? 'text-slate-500' : 'text-slate-400'),
    rowHover: ui?.rowHover || (isLight ? 'hover:bg-slate-50' : 'hover:bg-white/5'),
    pillActive: ui?.pillActive || 'bg-[#00985f] text-white border-[#00985f]',
    pillIdle:
      ui?.pillIdle ||
      (isLight
        ? 'bg-slate-100 text-slate-700 border-slate-200'
        : 'bg-[#1c2230] text-slate-300 border-slate-700'),
    ptsCell: ui?.ptsCell || 'text-[#00985f]'
  };

  useEffect(() => {
    const openHandler = () => setIsOpen(true);
    window.addEventListener('etml-open-fantasy-arena', openHandler);
    return () => window.removeEventListener('etml-open-fantasy-arena', openHandler);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), isOpen ? 15_000 : 60_000);
    return () => clearInterval(interval);
  }, [isOpen]);

  // 1) Süper Lig Takımları ve Fikstürünü Yükle
  const loadSuperLigBase = useCallback(async () => {
    setLeagueLoading(true);
    try {
      const res = await fetch(`/api/lig-tablosu?league=${SUPER_LIG_ID}&season=2026`);
      if (!res.ok) return;
      const json: any = await res.json();

      const resolvedSeason = Number(json?.season || 2026);
      setSeasonYear(resolvedSeason);

      const rawTable: any[] = Array.isArray(json?.table) ? json.table : [];
      const parsedTeams: SuperLigTeamMeta[] = rawTable
        .map(
          (r: any, idx: number): SuperLigTeamMeta => ({
            teamId: Number(r.teamId || 0),
            teamName: String(r.teamName || ''),
            teamLogo: getClubLogoUrl(r.teamName || '') || String(r.teamLogo || ''),
            rank: Number(r.rank || idx + 1)
          })
        )
        .filter((t: SuperLigTeamMeta) => t.teamId > 0)
        .sort((a: SuperLigTeamMeta, b: SuperLigTeamMeta) => a.rank - b.rank);

      setTeams(parsedTeams);

      const fixtureSource: any[] = Array.isArray(json?.fixtures) ? json.fixtures : [];
      const rawFixtures: SuperLigFixtureItem[] = fixtureSource
        .map(
          (f: any): SuperLigFixtureItem => ({
            id: Number(f.id || 0),
            date: String(f.date || ''),
            timestamp: Number(f.timestamp || 0),
            statusShort: String(f.statusShort || 'NS').toUpperCase(),
            elapsed:
              f.elapsed !== null && f.elapsed !== undefined ? Number(f.elapsed) : null,
            roundKey: String(f.roundKey || ''),
            roundLabel: String(f.roundLabel || ''),
            homeId: Number(f.homeId || 0),
            homeName: String(f.homeName || ''),
            homeLogo: getClubLogoUrl(f.homeName || '') || String(f.homeLogo || ''),
            homeGoals:
              f.homeGoals !== null && f.homeGoals !== undefined
                ? Number(f.homeGoals)
                : null,
            awayId: Number(f.awayId || 0),
            awayName: String(f.awayName || ''),
            awayLogo: getClubLogoUrl(f.awayName || '') || String(f.awayLogo || ''),
            awayGoals:
              f.awayGoals !== null && f.awayGoals !== undefined
                ? Number(f.awayGoals)
                : null
          })
        )
        .filter((f: SuperLigFixtureItem) => f.id > 0);

      setFixtures(rawFixtures);

      const roundSource: any[] = Array.isArray(json?.rounds) ? json.rounds : [];
      const rawRounds: SuperLigRoundMeta[] = roundSource.map(
        (r: any, idx: number): SuperLigRoundMeta => ({
          key: String(r.key || ''),
          label: String(r.label || `${idx + 1}. Hafta`),
          roundNum: extractRoundNum(String(r.key || r.label || ''), idx),
          firstTs: Number(r.firstTs || 0)
        })
      );

      setRounds(rawRounds);

      if (!manualRoundPickedRef.current && rawRounds.length > 0) {
        const apiCurKey = String(json?.currentRoundKey || '');
        const liveFix = rawFixtures.find((f: SuperLigFixtureItem) =>
          LIVE_SHORTS.has(f.statusShort)
        );
        if (liveFix) {
          setSelectedRoundKey(liveFix.roundKey);
        } else {
          const nextOpenRound = rawRounds.find((rd: SuperLigRoundMeta) => {
            const rdFixes = rawFixtures.filter(
              (f: SuperLigFixtureItem) => f.roundKey === rd.key
            );
            if (rdFixes.length === 0) return false;
            const validTs = rdFixes
              .map((f: SuperLigFixtureItem) => f.timestamp)
              .filter((ts: number) => ts > 0);
            if (validTs.length === 0) return false;
            return Math.min(...validTs) > Date.now();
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

  // 2) Supabase Kadroları ve Sezon Ayarları
  const loadFantasyDb = useCallback(async (targetSeason: number) => {
    try {
      const [{ data: sqData }, { data: setRow }] = await Promise.all([
        supabase
          .from('etml_fantasy_squads')
          .select(
            'id, season, round_key, round_num, user_id, formation, starters, is_confirmed, updated_at'
          )
          .eq('season', targetSeason),
        supabase.from('etml_fantasy_settings').select('*').eq('id', 1).maybeSingle()
      ]);

      if (Array.isArray(sqData)) {
        setSeasonSquadRows(sqData as DbFantasySquadRow[]);
      }
      if (setRow) {
        if (setRow.start_round_num) {
          setOfficialStartRound(Number(setRow.start_round_num));
        }
        if (Array.isArray(setRow.concussion_fixture_ids)) {
          setSettingsFlags(
            setRow.concussion_fixture_ids.map((n: any) => Number(n)).filter((n: number) => !isNaN(n))
          );
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    loadSuperLigBase();
  }, [loadSuperLigBase]);

  useEffect(() => {
    loadFantasyDb(seasonYear);
    if (!isOpen) return;

    const ch = supabase
      .channel('etml-fantasy-kickbase-v2')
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

  // 3) 18 Süper Lig Kulübünün Futbolcu Havuzu (24s Sunucu + 12s Tarayıcı Önbellekli)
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
          setPlayerPool(parsed.players as FantasySquadPlayer[]);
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
          chunk.map((tm: SuperLigTeamMeta) =>
            fetch(`/api/lig-tablosu?squadTeamId=${tm.teamId}`)
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          )
        );

        batchResults.forEach((resJson: any, cIdx: number) => {
          const tm = chunk[cIdx];
          const pls: any[] = Array.isArray(resJson?.players) ? resJson.players : [];
          pls.forEach((p: any) => {
            const pid = Number(p.id || 0);
            if (!pid) return;
            collected.push({
              playerId: pid,
              playerName: String(p.name || ''),
              playerPhoto:
                String(p.photo || '') ||
                `https://media.api-sports.io/football/players/${pid}.png`,
              number:
                p.number !== null && p.number !== undefined ? Number(p.number) : null,
              pos: mapApiPosToCode(p.position),
              teamId: tm.teamId,
              teamName: tm.teamName,
              teamLogo: tm.teamLogo
            });
          });
        });
      }

      if (collected.length > 0) {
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

    return { firstKickoffMs, lockMs, isLocked, allFinished };
  }, [roundFixtures, nowMs]);

  // Seçili hafta değiştiğinde kullanıcının İlk 11'ini yükle
  useEffect(() => {
    setStatusBanner(null);
    if (!selectedRoundKey || !activePlayerId) {
      setStarterBySlot({});
      setIsMySquadConfirmed(false);
      return;
    }

    const myRow = seasonSquadRows.find(
      (r) => r.round_key === selectedRoundKey && r.user_id === activePlayerId
    );

    if (!myRow) {
      setFormation('4-2-3-1');
      setStarterBySlot({});
      setIsMySquadConfirmed(false);
      return;
    }

    const def = getFormationDef(myRow.formation);
    setFormation(def.code);

    const nextStarters: Record<number, StarterSlotEntry> = {};
    (Array.isArray(myRow.starters) ? myRow.starters : []).forEach((s) => {
      if (s && typeof s.slotIndex === 'number' && s.playerId > 0) {
        nextStarters[s.slotIndex] = s;
      }
    });

    setStarterBySlot(nextStarters);
    setIsMySquadConfirmed(Boolean(myRow.is_confirmed));
  }, [selectedRoundKey, activePlayerId, seasonSquadRows]);

  // 4) Canlı ve Biten Maçların Oyuncu Süre & Reyting Verisini Çek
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
          const j: any = await r.json().catch(() => null);
          return { fx, raw: j?.response?.[0] || null };
        })
      );

      const nextMap: Record<number, Record<number, LivePlayerMatchPerf>> = {};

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

        const subbedInMinuteByPid: Record<number, number> = {};
        const eventGoalsByPid: Record<number, number> = {};
        const eventAssistsByPid: Record<number, number> = {};

        (Array.isArray(raw.events) ? raw.events : []).forEach((ev: any) => {
          const evType = String(ev?.type || '').toLowerCase();
          const evDetail = String(ev?.detail || '').toLowerCase();
          const evComments = String(ev?.comments || '').toLowerCase();
          const evMin = Number(ev?.time?.elapsed || 45);

          if (evType === 'subst') {
            const p1 = Number(ev?.player?.id || 0);
            const p2 = Number(ev?.assist?.id || 0);
            if (p1 > 0 && !startXISet.has(p1)) subbedInMinuteByPid[p1] = evMin;
            if (p2 > 0 && !startXISet.has(p2)) subbedInMinuteByPid[p2] = evMin;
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
              mins = Math.max(1, isFin ? 90 : elapsed);
            }
            if (mins === 0 && subbedInMinuteByPid[pid] !== undefined) {
              const refEnd = isFin ? 90 : Math.max(subbedInMinuteByPid[pid] + 1, elapsed);
              mins = Math.max(1, refEnd - subbedInMinuteByPid[pid]);
            }

            const parsedRt = st0?.games?.rating ? parseFloat(String(st0.games.rating)) : 0;
            const rawRating =
              !isNaN(parsedRt) && parsedRt > 0 ? parsedRt : mins > 0 ? 6.0 : 0;
            const timeWeight = mins > 0 ? Math.min(90, mins) / 90 : 0;
            const weightedRating = rawRating * timeWeight;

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
              rawRating,
              timeWeight,
              weightedRating,
              cleanSheet
            };
          });
        });

        matchSquadSet.forEach((pid) => {
          if (!perfByPlayerId[pid]) {
            const started = startXISet.has(pid);
            const subInMin = subbedInMinuteByPid[pid];
            const tId = playerTeamIdMap.get(pid) || 0;
            const goalsConceded = tId === homeId ? awayGoals : tId === awayId ? homeGoals : 99;
            const mins = started
              ? Math.max(1, isFin ? 90 : elapsed)
              : subInMin !== undefined
              ? Math.max(1, (isFin ? 90 : elapsed) - subInMin)
              : 0;
            const rawRating = mins > 0 ? 6.0 : 0;
            const timeWeight = mins > 0 ? Math.min(90, mins) / 90 : 0;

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
              rawRating,
              timeWeight,
              weightedRating: rawRating * timeWeight,
              cleanSheet: isFin && mins >= 60 && goalsConceded === 0
            };
          }
        });

        nextMap[fx.id] = perfByPlayerId;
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

  const teamOpponentMap = useMemo(() => {
    const map: Record<number, { text: string; fixture: SuperLigFixtureItem }> = {};
    roundFixtures.forEach((f) => {
      map[f.homeId] = { text: `vs ${f.awayName} (İç)`, fixture: f };
      map[f.awayId] = { text: `vs ${f.homeName} (Dep)`, fixture: f };
    });
    return map;
  }, [roundFixtures]);

  const activeFormationDef = useMemo(() => getFormationDef(formation), [formation]);
  const activeIndexedPitchRows = useMemo(
    () => buildIndexedPitchRows(activeFormationDef),
    [activeFormationDef]
  );

  const mySelectedPlayersInfo = useMemo(() => {
    const allPicked = Object.values(starterBySlot);
    const pickedIds = new Set<number>(allPicked.map((p) => p.playerId));
    const clubCounts: Record<number, number> = {};
    allPicked.forEach((p) => {
      clubCounts[p.teamId] = (clubCounts[p.teamId] || 0) + 1;
    });

    return {
      starterCount: allPicked.length,
      pickedIds,
      clubCounts
    };
  }, [starterBySlot]);

  // Taktik değiştiğinde seçilmiş oyuncuları kendi mevkilerindeki yeni koltuklara koruyarak aktar
  const handleChangeFormation = (nextCode: string) => {
    if (roundLockInfo.isLocked || nextCode === formation) return;

    const nextDef = getFormationDef(nextCode);
    const nextFlatSlots = getFlatSlotsByFormation(nextDef);

    const oldStarters = Object.values(starterBySlot).sort((a, b) => a.slotIndex - b.slotIndex);
    const buckets: Record<PositionCode, FantasySquadPlayer[]> = {
      KL: [],
      DF: [],
      OS: [],
      FV: []
    };
    oldStarters.forEach((s) => buckets[s.pos]?.push(s));

    const nextStarterMap: Record<number, StarterSlotEntry> = {};
    nextFlatSlots.forEach((sl) => {
      const taken = buckets[sl.pos].shift();
      if (taken) {
        nextStarterMap[sl.slotIndex] = {
          ...taken,
          slotIndex: sl.slotIndex,
          slotPos: sl.pos,
          roleLabel: sl.role
        };
      }
    });

    setFormation(nextDef.code);
    setStarterBySlot(nextStarterMap);
    setIsMySquadConfirmed(false);
  };

  const handlePickPlayer = (player: FantasySquadPlayer) => {
    if (!pickerTarget || roundLockInfo.isLocked) return;

    const replacedPlayer = starterBySlot[pickerTarget.slotIndex];
    const currentClubCnt =
      (mySelectedPlayersInfo.clubCounts[player.teamId] || 0) -
      (replacedPlayer && replacedPlayer.teamId === player.teamId ? 1 : 0);

    if (currentClubCnt >= MAX_CLUB_QUOTA) {
      setStatusBanner({
        type: 'err',
        text: `${player.teamName} kulübünden İlk 11'e en fazla ${MAX_CLUB_QUOTA} futbolcu alabilirsiniz.`
      });
      return;
    }

    setStarterBySlot((prev) => ({
      ...prev,
      [pickerTarget.slotIndex]: {
        ...player,
        slotIndex: pickerTarget.slotIndex,
        slotPos: pickerTarget.requiredPos,
        roleLabel: pickerTarget.roleLabel
      }
    }));

    setIsMySquadConfirmed(false);
    setStatusBanner(null);
    setPickerTarget(null);
  };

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
        text: 'Önceki haftalara ait kayıtlı bir İlk 11 kadronuz bulunamadı.'
      });
      return;
    }

    const def = getFormationDef(latestPrev.formation);
    const flatSlots = getFlatSlotsByFormation(def);
    setFormation(def.code);

    const nextSt: Record<number, StarterSlotEntry> = {};
    (latestPrev.starters || []).forEach((s) => {
      const slotSpec = flatSlots.find((x) => x.slotIndex === s.slotIndex);
      if (slotSpec && s.playerId > 0) {
        nextSt[s.slotIndex] = {
          ...s,
          slotPos: slotSpec.pos,
          roleLabel: slotSpec.role
        };
      }
    });

    setStarterBySlot(nextSt);
    setIsMySquadConfirmed(false);
    setStatusBanner({
      type: 'ok',
      text: `${latestPrev.round_num}. Haftadaki İlk 11'iniz (${def.title}) getirildi. Kontrol edip onaylayabilirsiniz.`
    });
  };

  const handleSaveSquad = async (confirmForCompetition: boolean) => {
    if (!activePlayerId || !selectedRoundMeta) {
      setStatusBanner({
        type: 'err',
        text: 'İlk 11 kurmak için yarışmacı girişi yapmalısınız.'
      });
      return;
    }
    if (roundLockInfo.isLocked) {
      setStatusBanner({
        type: 'err',
        text: 'Haftanın ilk maçı başladığı için İlk 11 kadroları kilitlenmiştir.'
      });
      return;
    }

    const startersArr = Object.values(starterBySlot).sort((a, b) => a.slotIndex - b.slotIndex);

    if (confirmForCompetition && startersArr.length < STARTER_COUNT) {
      setStatusBanner({
        type: 'err',
        text: `Yarışmaya katılmak için İlk 11'in tamamı (${STARTER_COUNT} futbolcu) seçilmelidir. Şu an: ${startersArr.length}/11.`
      });
      return;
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
        bench: [],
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
            ? `✅ ${selectedRoundMeta.label} İlk 11'iniz (${activeFormationDef.title}) onaylandı!`
            : '💾 Taslak İlk 11 kaydedildi. Maç başlamadan önce 11/11 tamamlayıp onaylamayı unutmayın.'
        });
        await loadFantasyDb(seasonYear);
      }
    } finally {
      setSavingSquad(false);
    }
  };

  // =========================================================================
  // KICKBASE PUANLAMA MOTORU (SADECE İLK 11 • SÜRE ORANLI REYTİNG HESABI)
  // =========================================================================
  const evaluateSquadForRound = useCallback(
    (
      row: DbFantasySquadRow,
      rFixtures: SuperLigFixtureItem[],
      perfByFix: Record<number, Record<number, LivePlayerMatchPerf>>
    ): ContestantWeekScore => {
      const fixByTeamId = new Map<number, SuperLigFixtureItem>();
      rFixtures.forEach((f) => {
        fixByTeamId.set(f.homeId, f);
        fixByTeamId.set(f.awayId, f);
      });

      const anyRoundMatchStarted = rFixtures.some(
        (f) => LIVE_SHORTS.has(f.statusShort) || FINISHED_SHORTS.has(f.statusShort)
      );

      const fDef = getFormationDef(row.formation);
      const flatSpecs = getFlatSlotsByFormation(fDef);
      const sortedStarters = [...(row.starters || [])].sort(
        (a, b) => a.slotIndex - b.slotIndex
      );

      let teamRedRunningCount = 0;
      let totalGoals = 0;
      let totalAssists = 0;
      let totalCards = 0;
      let playedCount = 0;
      let totalMinutesPlayed = 0;
      let finishedSlotsCount = 0;
      let rawRatingsSum = 0;
      let rawRatedCount = 0;
      let sum11WeightedRatings = 0;
      let rawPlayerPtsSum = 0;

      const evaluatedSlots: EvaluatedSlotDetail[] = sortedStarters.map((st) => {
        const spec = flatSpecs.find((x) => x.slotIndex === st.slotIndex);
        const slotPos = spec?.pos || st.slotPos || st.pos;
        const roleLabel = spec?.role || st.roleLabel || slotPos;

        const fx = fixByTeamId.get(st.teamId);
        const p = fx ? perfByFix[fx.id]?.[st.playerId] || null : null;
        const isFinOrBye = !fx
          ? anyRoundMatchStarted
          : INACTIVE_MATCH_SHORTS.has(fx.statusShort) ||
            FINISHED_SHORTS.has(fx.statusShort) ||
            Boolean(p?.matchFinished);

        const playedAny = Boolean(p && (p.startedXI || p.minutes > 0));
        if (playedAny) {
          playedCount += 1;
          totalMinutesPlayed += p?.minutes || 0;
        }
        if (isFinOrBye) finishedSlotsCount += 1;

        const startPts = p?.startedXI ? 1 : 0;
        const min60Pts = p && p.minutes >= 60 ? 1 : 0;
        const goalPts = (p?.goals || 0) * POS_GOAL_PTS[st.pos];
        const assistPts = (p?.assists || 0) * 2;
        const cleanSheetPts =
          p?.cleanSheet ? (st.pos === 'KL' ? 3 : st.pos === 'DF' ? 2 : 0) : 0;
        const penPts =
          (st.pos === 'KL' ? (p?.penSaved || 0) * 4 : 0) - (p?.penMissed || 0) * 2;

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
        totalAssists += p?.assists || 0;

        const totalPlayerPts =
          startPts + min60Pts + goalPts + assistPts + cleanSheetPts + penPts + cardPts;
        rawPlayerPtsSum += totalPlayerPts;

        // Aldığı süre kadar reyting: rawRating * (min(90, minutes) / 90)
        const weightedRatingForTeam = playedAny && p ? p.weightedRating : 0;
        sum11WeightedRatings += weightedRatingForTeam;

        if (playedAny && p && p.rawRating > 0) {
          rawRatingsSum += p.rawRating;
          rawRatedCount += 1;
        }

        return {
          slotIndex: st.slotIndex,
          slotPos,
          roleLabel,
          player: st,
          perf: p,
          matchFinishedOrBye: isFinOrBye,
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
          weightedRatingForTeam
        };
      });

      const allSlotsCompleted =
        evaluatedSlots.length === STARTER_COUNT &&
        (finishedSlotsCount === STARTER_COUNT || roundLockInfo.allFinished);

      const rawPlayedRatingAvg = rawRatedCount > 0 ? rawRatingsSum / rawRatedCount : 0;
      const teamWeightedRatingAvg11 =
        evaluatedSlots.length > 0 ? sum11WeightedRatings / STARTER_COUNT : 0;

      const ratingBonusPts = allSlotsCompleted
        ? computeDurationWeightedTeamBonus(teamWeightedRatingAvg11)
        : 0;

      const acc = accountsMap[row.user_id];

      return {
        userId: row.user_id,
        rawName: acc?.name || row.user_id,
        favTeam: acc?.favTeam || '',
        formation: fDef.code,
        formationDef: fDef,
        isConfirmed: Boolean(row.is_confirmed),
        updatedAt: String(row.updated_at || ''),
        activeSlots: evaluatedSlots,
        playedCount,
        totalMinutesPlayed,
        finishedSlotsCount,
        allSlotsCompleted,
        totalGoals,
        totalAssists,
        totalCards,
        redCardCount: teamRedRunningCount,
        rawPlayedRatingAvg,
        teamWeightedRatingAvg11,
        ratingBonusPts,
        rawPlayerPtsSum,
        totalWeekPts: rawPlayerPtsSum + ratingBonusPts
      };
    },
    [roundLockInfo.allFinished, accountsMap]
  );

  // Seçili haftada kadro kuran TÜM yarışmacılar (Rakiplerin Sahası sekmesi için)
  const allRoundSquadEvaluations = useMemo<ContestantWeekScore[]>(() => {
    const rows = seasonSquadRows.filter(
      (r) =>
        r.round_key === selectedRoundKey &&
        Array.isArray(r.starters) &&
        r.starters.length > 0
    );

    return rows
      .map((row) => evaluateSquadForRound(row, roundFixtures, fixturePerfMap))
      .sort((a, b) => {
        if (a.isConfirmed !== b.isConfirmed) return a.isConfirmed ? -1 : 1;
        return (
          b.totalWeekPts - a.totalWeekPts ||
          b.teamWeightedRatingAvg11 - a.teamWeightedRatingAvg11 ||
          a.rawName.localeCompare(b.rawName, 'tr')
        );
      });
  }, [seasonSquadRows, selectedRoundKey, roundFixtures, fixturePerfMap, evaluateSquadForRound]);

  // Haftalık Resmi Sıralama (Yalnızca 11/11 Onaylılar)
  const weeklyLeaderboard = useMemo<ContestantWeekScore[]>(() => {
    return allRoundSquadEvaluations.filter(
      (ev) => ev.isConfirmed && ev.activeSlots.length === STARTER_COUNT
    );
  }, [allRoundSquadEvaluations]);

  // Sezonluk Genel Klasman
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
        weightedRatingSum: number;
        ratedWeeks: number;
        totalSeasonPts: number;
      }
    > = {};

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
          weightedRatingSum: 0,
          ratedWeeks: 0,
          totalSeasonPts: 0
        };
      }
      const u = byUser[r.user_id];
      u.weeksEntered += 1;
      if (ev.totalWeekPts > u.bestWeekPts) u.bestWeekPts = ev.totalWeekPts;
      u.totalGoals += ev.totalGoals;
      if (ev.teamWeightedRatingAvg11 > 0) {
        u.weightedRatingSum += ev.teamWeightedRatingAvg11;
        u.ratedWeeks += 1;
      }
      u.totalSeasonPts += ev.totalWeekPts;
    });

    return Object.values(byUser).sort(
      (a, b) =>
        b.totalSeasonPts - a.totalSeasonPts ||
        (b.ratedWeeks > 0 ? b.weightedRatingSum / b.ratedWeeks : 0) -
          (a.ratedWeeks > 0 ? a.weightedRatingSum / a.ratedWeeks : 0) ||
        b.totalGoals - a.totalGoals ||
        b.weeksEntered - a.weeksEntered ||
        a.rawName.localeCompare(b.rawName, 'tr')
    );
  }, [
    seasonSquadRows,
    officialStartRound,
    fixtures,
    fixturePerfMap,
    evaluateSquadForRound,
    accountsMap
  ]);

  const handleAdminUpdateSettings = async (nextStartRound: number, nextFlags: number[]) => {
    if (!isAdminUser) return;
    setOfficialStartRound(nextStartRound);
    setSettingsFlags(nextFlags);
    await supabase.from('etml_fantasy_settings').upsert({
      id: 1,
      season: seasonYear,
      start_round_num: nextStartRound,
      concussion_fixture_ids: nextFlags,
      updated_at: new Date().toISOString()
    });
  };

  const myLiveEvaluation = useMemo(
    () => weeklyLeaderboard.find((x) => x.userId === activePlayerId) || null,
    [weeklyLeaderboard, activePlayerId]
  );

  const inspectedEvaluation = useMemo(
    () => allRoundSquadEvaluations.find((x) => x.userId === inspectedContestantId) || null,
    [allRoundSquadEvaluations, inspectedContestantId]
  );

  const visibleFormations = useMemo(() => {
    if (tacticalGroupFilter === 'ALL') return TACTICAL_FORMATIONS;
    return TACTICAL_FORMATIONS.filter((f) => f.group === tacticalGroupFilter);
  }, [tacticalGroupFilter]);

  const filteredPoolPlayers = useMemo(() => {
    if (!pickerTarget) return [];
    const q = normSearchTr(pickerSearch);

    return playerPool.filter((p) => {
      if (p.pos !== pickerTarget.requiredPos) return false;
      if (pickerClubId > 0 && p.teamId !== pickerClubId) return false;
      if (q) {
        const hay = normSearchTr(`${p.playerName} ${p.teamName}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [playerPool, pickerTarget, pickerClubId, pickerSearch]);

  const hasAnyLiveSuperLig = roundFixtures.some((f) => LIVE_SHORTS.has(f.statusShort));

  const canViewRivalSquad = (targetUserId: string): boolean => {
    if (targetUserId === activePlayerId || isAdminUser) return true;
    if (!areRivalSquadsLockedBeforeKickoff) return true;
    return roundLockInfo.isLocked;
  };

  if (cardOnlyModal) {
    const myCardEval =
      allRoundSquadEvaluations.find((x) => x.userId === activePlayerId) || null;
    const myAcc = activePlayerId ? accountsMap[activePlayerId] : null;
    const myClubLogo = myAcc?.favTeam ? getClubLogoUrl(myAcc.favTeam) : '';
    const myDisplayName = formatContestantName(
      myAcc?.name || session?.name || 'İlk 11 Kartım',
      nameCaseMode
    );

    return (
      <div
        onClick={() => onCloseCardOnly?.()}
        className="fixed inset-0 z-[245] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 select-none"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className={`w-full max-w-[540px] max-h-[92dvh] overflow-y-auto rounded-3xl border ${safeUi.cardBg} shadow-2xl overflow-hidden flex flex-col`}
        >
          {/* KART ÜST BAŞLIĞI */}
          <div
            className={`px-4 py-3 border-b ${safeUi.divider} flex items-center justify-between gap-2`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {myClubLogo ? (
                <img
                  src={myClubLogo}
                  alt=""
                  className="w-7 h-7 object-contain shrink-0"
                />
              ) : (
                <span className="w-7 h-7 rounded-full bg-[#00985f] text-white text-xs font-black inline-flex items-center justify-center shrink-0">
                  11
                </span>
              )}
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black truncate">
                  {myDisplayName} • İlk 11 Kartım
                </div>
                <div className={`text-[10.5px] font-bold truncate ${safeUi.muted}`}>
                  ETML Fantezi Süper Lig • {selectedRoundMeta?.label || 'Aktif Hafta'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 tabular-nums">
              {myCardEval && (
                <span className="px-2.5 py-1 rounded-xl bg-[#00985f]/15 border border-[#00985f]/45 text-[#26d07c] text-xs font-black">
                  {myCardEval.totalWeekPts} P
                </span>
              )}
              <button
                type="button"
                onClick={() => onCloseCardOnly?.()}
                className={`w-8 h-8 rounded-full ${safeUi.subBg} text-xs font-black flex items-center justify-center cursor-pointer`}
              >
                ✕
              </button>
            </div>
          </div>

          {/* SADECE YEŞİL SAHA İLK 11 VİTRİNİ (KURULUM VE ADMİN YOK) */}
          <div className="p-3 sm:p-3.5 space-y-2.5">
            {leagueLoading && rounds.length === 0 ? (
              <div className={`py-12 text-center text-xs font-bold ${safeUi.muted}`}>
                İlk 11 kartınız yükleniyor...
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-b from-[#135632] via-[#1b7444] to-[#114e2d] text-white overflow-hidden shadow-md">
                <div className="px-3.5 py-2 bg-black/30 border-b border-white/15 flex items-center justify-between gap-2 text-[11px] font-black tabular-nums">
                  <span className="truncate">
                    🏟️ {activeFormationDef.title} ({activeFormationDef.styleTag})
                  </span>
                  <span className="text-emerald-200 shrink-0">
                    {isMySquadConfirmed
                      ? myCardEval && myCardEval.playedCount > 0
                        ? `Oynayan: ${myCardEval.playedCount}/11 • ★${myCardEval.teamWeightedRatingAvg11.toFixed(2)}`
                        : '✓ Onaylı İlk 11'
                      : `${mySelectedPlayersInfo.starterCount}/11 Seçili`}
                  </span>
                </div>

                <div className="relative px-1.5 sm:px-4 py-4 space-y-3.5">
                  <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-36 h-12 border-b border-x border-white/15" />
                  <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-36 h-12 border-t border-x border-white/15" />
                  <div className="pointer-events-none absolute top-1/2 left-0 right-0 -translate-y-1/2 border-t border-white/20" />
                  <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border border-white/20" />

                  {activeIndexedPitchRows.map((row, rIdx) => (
                    <div
                      key={`card-only-row-${rIdx}`}
                      className={`relative z-10 flex items-start ${getRowSpreadLayoutClass(
                        row.spread
                      )}`}
                    >
                      {row.items.map((slotSpec) => {
                        const entry = starterBySlot[slotSpec.slotIndex];
                        const liveSlot = myCardEval?.activeSlots.find(
                          (s) => s.slotIndex === slotSpec.slotIndex
                        );

                        return (
                          <div
                            key={`card-only-slot-${slotSpec.slotIndex}`}
                            className="flex flex-col items-center w-[60px] sm:w-[78px] text-center"
                          >
                            {entry ? (
                              <div className="flex flex-col items-center">
                                <div className="relative w-11 h-11 sm:w-12 sm:h-12">
                                  <img
                                    src={entry.playerPhoto}
                                    alt={entry.playerName}
                                    className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full object-cover border-2 ${
                                      liveSlot &&
                                      liveSlot.matchFinishedOrBye &&
                                      !liveSlot.playedAny
                                        ? 'border-rose-400 opacity-65'
                                        : 'border-white'
                                    } bg-[#0d3b22] shadow`}
                                  />
                                  {entry.teamLogo && (
                                    <img
                                      src={entry.teamLogo}
                                      alt=""
                                      className="absolute -bottom-0.5 -left-1 w-4 h-4 rounded-full bg-white p-[1px] object-contain shadow"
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
                                </div>

                                <span className="mt-1 px-1.5 py-[1px] rounded bg-black/70 text-white text-[9.5px] sm:text-[10px] font-extrabold max-w-[60px] sm:max-w-[78px] truncate">
                                  {shortSurname(entry.playerName)}
                                </span>
                                <span className="text-[8.5px] text-emerald-100/90 font-bold truncate max-w-full tabular-nums">
                                  {slotSpec.role}
                                  {liveSlot?.perf && liveSlot.playedAny
                                    ? ` • ${liveSlot.perf.minutes}'`
                                    : ''}
                                </span>
                              </div>
                            ) : (
                              <div className="flex flex-col items-center gap-0.5 opacity-60">
                                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-dashed border-white/55 bg-black/20 flex items-center justify-center">
                                  <span className="text-[9px] font-black">
                                    {slotSpec.role}
                                  </span>
                                </div>
                                <span className="px-1.5 py-[0.5px] rounded bg-black/35 text-[8px] font-bold text-white/80">
                                  Boş
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className={`text-center text-[10.5px] font-semibold ${safeUi.muted}`}>
              Kadro kurma, taktik ve lig ayarları <strong>Daha fazla</strong> menüsündedir.
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* 1) ANA EKRAN GİRİŞ KARTI */}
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
                    ETML Fantezi Süper Lig • {selectedRoundMeta?.label || 'İlk 11 & Taktik'}
                  </div>
                  <div className={`text-[10.5px] font-semibold truncate ${safeUi.muted}`}>
                    {isMySquadConfirmed
                      ? myLiveEvaluation
                        ? `✅ ${activeFormationDef.title} Onaylı • Oynayan: ${myLiveEvaluation.playedCount}/11 • Puan: ${myLiveEvaluation.totalWeekPts}`
                        : `✅ İlk 11'in Onaylandı (${activeFormationDef.title} • ${activeFormationDef.styleTag})`
                      : roundLockInfo.isLocked
                      ? '🔒 Hafta kilitlendi • Rakiplerin sahasını ve canlı puanları gör'
                      : `Taktik seç ve İlk 11'ini sahaya sür (${mySelectedPlayersInfo.starterCount}/11 seçildi)`}
                  </div>
                </div>
              </div>

              <span className="px-2.5 py-1 rounded-lg bg-[#00985f] text-white text-[11px] font-black shrink-0">
                {isMySquadConfirmed ? 'Saham →' : 'İlk 11 Kur →'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* 2) TAM EKRAN BAĞIMSIZ FANTEZİ SÜPER LİG PENCERESİ */}
      {(standalone || isOpen) && (
        <div
          className={`fixed inset-0 z-[236] ${safeUi.appBg} flex flex-col overflow-hidden select-none`}
        >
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

            {/* 5 ANA SEKME */}
            <div
              className={`shrink-0 px-2.5 sm:px-3.5 py-2 border-b ${safeUi.divider} ${safeUi.headerBg} flex items-center gap-1.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
            >
              {(
                [
                  { id: 'SQUAD', label: 'İlk 11 & Taktik Kur' },
                  {
                    id: 'RIVALS',
                    label: `Rakiplerin Sahası (${allRoundSquadEvaluations.length})`
                  },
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
                      {!isOfficial && <span className="text-[9px] opacity-75">(Test)</span>}
                    </button>
                  );
                })}
              </div>
            )}

            {/* KAYDIRILABİLİR ANA GÖVDE */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 sm:px-4 py-3 pb-24 space-y-3 text-xs">
              {leagueLoading && rounds.length === 0 && (
                <div
                  className={`rounded-2xl border ${safeUi.cardBg} p-6 text-center font-bold ${safeUi.muted}`}
                >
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

              {/* ================= SEKME 1: İLK 11 & TAKTİK KUR (KICKBASE USULÜ) ================= */}
              {activeTab === 'SQUAD' && (
                <>
                  {/* ÜST TAKTİK LABORATUVARI KARTI */}
                  <div className={`rounded-2xl border ${safeUi.cardBg} p-3 space-y-2.5`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-black ${
                            isMySquadConfirmed
                              ? 'bg-[#00985f] text-white'
                              : 'bg-amber-500/20 text-amber-400 border border-amber-400/50'
                          }`}
                        >
                          {isMySquadConfirmed
                            ? '✓ İLK 11 ONAYLI'
                            : `TASLAK (${mySelectedPlayersInfo.starterCount}/11 Futbolcu)`}
                        </span>
                        <span
                          className={`px-2 py-1 rounded-lg border ${safeUi.divider} ${safeUi.subBg} text-[10.5px] font-extrabold`}
                        >
                          📋 {activeFormationDef.title} • {activeFormationDef.styleTag}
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
                          <span>İlk 11 Seçimi Açık</span>
                        )}
                      </div>
                    </div>

                    {/* TAKTİK TARZI KATEGORİ SEÇİCİ */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex items-center gap-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {(
                          [
                            { id: 'ALL', label: 'Tüm Taktikler (24)' },
                            { id: 'CLASSIC', label: 'Klasik' },
                            { id: 'WINGED', label: 'Kanatlı / Sağlı-Sollu' },
                            { id: 'WINGLESS', label: 'Kanatsız / Merkez' },
                            { id: 'MULTI_TIER', label: '5 Kademeli & Asimetrik' }
                          ] as Array<{ id: TacticalStyleGroup; label: string }>
                        ).map((grp) => (
                          <button
                            key={grp.id}
                            type="button"
                            onClick={() => setTacticalGroupFilter(grp.id)}
                            className={`shrink-0 px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold border cursor-pointer ${
                              tacticalGroupFilter === grp.id
                                ? 'bg-amber-500 text-slate-950 border-amber-400'
                                : safeUi.pillIdle
                            }`}
                          >
                            {grp.label}
                          </button>
                        ))}
                      </div>

                      {!roundLockInfo.isLocked && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleCopyPreviousWeekSquad}
                            className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-extrabold cursor-pointer ${safeUi.pillIdle}`}
                          >
                            📋 Son 11&apos;imi Getir
                          </button>
                          {mySelectedPlayersInfo.starterCount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setStarterBySlot({});
                                setIsMySquadConfirmed(false);
                              }}
                              className="px-2.5 py-1 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-400 text-[10.5px] font-extrabold cursor-pointer"
                            >
                              Temizle
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* 24 TAKTİK DİZİLİŞ KARTLARI */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {visibleFormations.map((fDef) => {
                        const isSel = formation === fDef.code;
                        return (
                          <button
                            key={fDef.code}
                            type="button"
                            disabled={roundLockInfo.isLocked}
                            onClick={() => handleChangeFormation(fDef.code)}
                            className={`shrink-0 px-2.5 py-1.5 rounded-xl border text-left cursor-pointer disabled:opacity-50 transition-all ${
                              isSel ? safeUi.pillActive : safeUi.pillIdle
                            }`}
                          >
                            <div className="text-[11px] font-black leading-tight">
                              {fDef.title}
                            </div>
                            <div
                              className={`text-[9px] font-semibold leading-tight ${
                                isSel ? 'text-white/85' : safeUi.muted
                              }`}
                            >
                              {fDef.styleTag}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* KULÜP KOTASI ÖZETİ (MAKS 3 FUTBOLCU) */}
                    {Object.keys(mySelectedPlayersInfo.clubCounts).length > 0 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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

                  {/* YEŞİL FUTBOL SAHASI — KADEMELİ & SAĞLI-SOLLU / KANATSIZ İLK 11 */}
                  <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-b from-[#135632] via-[#1b7444] to-[#114e2d] text-white overflow-hidden shadow-md">
                    <div className="px-3.5 py-2 bg-black/30 border-b border-white/15 flex items-center justify-between text-xs font-black">
                      <span>
                        🏟️ {activeFormationDef.title} ({activeFormationDef.styleTag})
                      </span>
                      <span className="tabular-nums text-[11px] text-emerald-200">
                        {mySelectedPlayersInfo.starterCount} / 11 İlk 11
                      </span>
                    </div>

                    <div className="relative px-1.5 sm:px-4 py-4 space-y-3.5">
                      {/* Saha çizgileri */}
                      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-36 h-12 border-b border-x border-white/15" />
                      <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-36 h-12 border-t border-x border-white/15" />
                      <div className="pointer-events-none absolute top-1/2 left-0 right-0 -translate-y-1/2 border-t border-white/20" />
                      <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border border-white/20" />

                      {activeIndexedPitchRows.map((row, rIdx) => (
                        <div
                          key={`pitch-row-${rIdx}`}
                          className={`relative z-10 flex items-start ${getRowSpreadLayoutClass(
                            row.spread
                          )}`}
                        >
                          {row.items.map((slotSpec) => {
                            const entry = starterBySlot[slotSpec.slotIndex];
                            const liveSlot = myLiveEvaluation?.activeSlots.find(
                              (s) => s.slotIndex === slotSpec.slotIndex
                            );

                            return (
                              <div
                                key={`pitch-slot-${slotSpec.slotIndex}`}
                                className="flex flex-col items-center w-[62px] sm:w-[82px] text-center"
                              >
                                {entry ? (
                                  <div
                                    onClick={() => {
                                      if (!roundLockInfo.isLocked) {
                                        setPickerSearch('');
                                        setPickerTarget({
                                          slotIndex: slotSpec.slotIndex,
                                          requiredPos: slotSpec.pos,
                                          roleLabel: slotSpec.role
                                        });
                                      }
                                    }}
                                    className={`group relative flex flex-col items-center ${
                                      !roundLockInfo.isLocked ? 'cursor-pointer' : ''
                                    }`}
                                  >
                                    <div className="relative w-11 h-11 sm:w-12 sm:h-12">
                                      <img
                                        src={entry.playerPhoto}
                                        alt={entry.playerName}
                                        className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full object-cover border-2 ${
                                          liveSlot &&
                                          liveSlot.matchFinishedOrBye &&
                                          !liveSlot.playedAny
                                            ? 'border-rose-400 opacity-65'
                                            : 'border-white'
                                        } bg-[#0d3b22] shadow`}
                                      />
                                      {entry.teamLogo && (
                                        <img
                                          src={entry.teamLogo}
                                          alt=""
                                          className="absolute -bottom-0.5 -left-1 w-4 h-4 rounded-full bg-white p-[1px] object-contain shadow"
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
                                              delete next[slotSpec.slotIndex];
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

                                    <span className="mt-1 px-1.5 py-[1px] rounded bg-black/70 text-white text-[9.5px] sm:text-[10px] font-extrabold max-w-[62px] sm:max-w-[82px] truncate">
                                      {shortSurname(entry.playerName)}
                                    </span>
                                    <span className="text-[8.5px] text-emerald-100/90 font-bold truncate max-w-full tabular-nums">
                                      {slotSpec.role}
                                      {liveSlot?.perf && liveSlot.playedAny
                                        ? ` • ${liveSlot.perf.minutes}' • ★${liveSlot.weightedRatingForTeam.toFixed(1)}`
                                        : ''}
                                    </span>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={roundLockInfo.isLocked}
                                    onClick={() => {
                                      setPickerSearch('');
                                      setPickerTarget({
                                        slotIndex: slotSpec.slotIndex,
                                        requiredPos: slotSpec.pos,
                                        roleLabel: slotSpec.role
                                      });
                                    }}
                                    className="flex flex-col items-center gap-0.5 cursor-pointer disabled:opacity-45 group"
                                  >
                                    <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 border-dashed border-white/70 bg-black/25 group-hover:bg-white/15 flex flex-col items-center justify-center transition-colors">
                                      <span className="text-xs font-black leading-none">+</span>
                                      <span className="text-[8.5px] font-black">
                                        {slotSpec.role}
                                      </span>
                                    </div>
                                    <span className="px-1.5 py-[0.5px] rounded bg-black/45 text-[8.5px] font-bold text-white/90">
                                      {POS_LABELS[slotSpec.pos]}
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

                  {/* KICKBASE KURAL HATIRLATMA ŞERİDİ */}
                  <div
                    className={`rounded-xl border ${safeUi.cardBg} px-3 py-2 text-[11px] font-semibold ${safeUi.muted} flex items-center justify-between gap-2`}
                  >
                    <span>
                      ⚡ <strong>Kickbase Usulü (Yedeksiz):</strong> Sahaya sürdüğün 11 oyuncu
                      puan yazar; her oyuncunun reytingi <strong>oynadığı dakika / 90</strong>{' '}
                      oranında hesaplanır.
                    </span>
                  </div>

                  {/* ONAYLA & MÜHÜRLE BUTONLARI */}
                  {!roundLockInfo.isLocked && (
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_2fr] gap-2">
                      <button
                        type="button"
                        disabled={savingSquad || mySelectedPlayersInfo.starterCount === 0}
                        onClick={() => handleSaveSquad(false)}
                        className={`py-3 px-4 rounded-xl border font-extrabold text-xs cursor-pointer disabled:opacity-40 ${safeUi.cardBg}`}
                      >
                        💾 Taslak Kaydet ({mySelectedPlayersInfo.starterCount}/11)
                      </button>

                      <button
                        type="button"
                        disabled={
                          savingSquad || mySelectedPlayersInfo.starterCount < STARTER_COUNT
                        }
                        onClick={() => handleSaveSquad(true)}
                        className="py-3 px-4 rounded-xl bg-[#00985f] hover:bg-[#008653] text-white font-black text-xs sm:text-sm shadow-md cursor-pointer disabled:opacity-45"
                      >
                        {savingSquad
                          ? '⏳ Kaydediliyor...'
                          : isMySquadConfirmed
                          ? `✓ ${selectedRoundMeta?.label || ''} İlk 11'iniz Onaylı (Güncelle)`
                          : `✅ İLK 11'İMİ ONAYLA VE YARIŞMAYA KATIL (${mySelectedPlayersInfo.starterCount}/11)`}
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* ================= SEKME 2: RAKİPLERİN SAHASI & TAKTİKLERİ ================= */}
              {activeTab === 'RIVALS' && (
                <>
                  <div
                    className={`rounded-2xl border ${safeUi.cardBg} p-3 flex flex-wrap items-center justify-between gap-2`}
                  >
                    <div>
                      <div className="text-xs sm:text-[13px] font-black">
                        🏟️ {selectedRoundMeta?.label || ''} Arkadaşların Taktikleri &amp; İlk
                        11&apos;leri
                      </div>
                      <div className={`text-[10.5px] font-semibold ${safeUi.muted}`}>
                        Hangi yarışmacının hangi dizilişle sahaya çıktığını görmek için kartına
                        dokunun; yeşil saha dizilişi açılır.
                      </div>
                    </div>
                  </div>

                  {allRoundSquadEvaluations.length === 0 ? (
                    <div
                      className={`rounded-2xl border ${safeUi.cardBg} p-8 text-center font-bold ${safeUi.muted}`}
                    >
                      Bu hafta henüz İlk 11 oluşturan yarışmacı bulunmuyor.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {allRoundSquadEvaluations.map((ev) => {
                        const cLogo = ev.favTeam ? getClubLogoUrl(ev.favTeam) : '';
                        const canSee = canViewRivalSquad(ev.userId);
                        const isMe = ev.userId === activePlayerId;

                        return (
                          <div
                            key={`rival-card-${ev.userId}`}
                            onClick={() => {
                              if (canSee) setInspectedContestantId(ev.userId);
                            }}
                            className={`rounded-2xl border ${
                              isMe ? 'border-[#00985f]' : safeUi.divider
                            } ${safeUi.cardBg} p-3 flex flex-col gap-2.5 ${
                              canSee ? `${safeUi.rowHover} cursor-pointer` : 'opacity-80'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                {cLogo && (
                                  <img
                                    src={cLogo}
                                    alt=""
                                    className="w-5 h-5 object-contain shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="text-xs font-black truncate">
                                    {formatContestantName(ev.rawName, nameCaseMode)}
                                  </div>
                                  <div className={`text-[10px] font-bold ${safeUi.muted}`}>
                                    {ev.isConfirmed
                                      ? '✅ Onaylı İlk 11'
                                      : `📝 Taslak (${ev.activeSlots.length}/11)`}
                                  </div>
                                </div>
                              </div>

                              <span className="px-2 py-1 rounded-lg bg-[#00985f]/15 text-[#26d07c] text-[10.5px] font-black shrink-0">
                                {ev.formationDef.title}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-md ${safeUi.subBg} text-[10px] font-bold`}
                              >
                                Taktik: {ev.formationDef.styleTag}
                              </span>
                              <span className="text-[11px] font-black text-[#00985f]">
                                {canSee ? 'Sahasını Gör →' : '🔒 Maçta Açılır'}
                              </span>
                            </div>

                            {canSee && (
                              <div className="flex items-center -space-x-1.5 overflow-hidden pt-0.5">
                                {ev.activeSlots.slice(0, 11).map((sl) => (
                                  <img
                                    key={sl.slotIndex}
                                    src={sl.player.playerPhoto}
                                    alt={sl.player.playerName}
                                    title={`${sl.roleLabel}: ${sl.player.playerName}`}
                                    className="w-6 h-6 rounded-full object-cover border border-emerald-500/60 bg-slate-800"
                                  />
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

              {/* ================= SEKME 3: HAFTALIK CANLI PUANLAR ================= */}
              {activeTab === 'WEEKLY' && (
                <>
                  <div
                    className={`rounded-2xl border ${safeUi.cardBg} p-3 flex flex-wrap items-center justify-between gap-2`}
                  >
                    <div>
                      <div className="text-xs sm:text-[13px] font-black">
                        📊 {selectedRoundMeta?.label || ''} Haftalık Fantezi Klasmanı
                      </div>
                      <div className={`text-[10.5px] font-semibold ${safeUi.muted}`}>
                        Cuma&apos;dan Pazartesi&apos;ye maçlar oynandıkça puanlar ve süre ağırlıklı
                        reytingler canlı birikir. Satıra dokunarak yeşil sahayı açabilirsiniz.
                      </div>
                    </div>
                    {scoringLoading && (
                      <span className="text-[11px] font-bold text-[#26d07c]">
                        ⏳ Canlı veriler güncelleniyor...
                      </span>
                    )}
                  </div>

                  {weeklyLeaderboard.length === 0 ? (
                    <div
                      className={`rounded-2xl border ${safeUi.cardBg} p-8 text-center font-bold ${safeUi.muted}`}
                    >
                      Bu hafta için henüz İlk 11&apos;ini onaylamış yarışmacı bulunmuyor.
                    </div>
                  ) : (
                    <div className={`rounded-2xl border ${safeUi.cardBg} overflow-hidden`}>
                      <table className="w-full text-left border-collapse tabular-nums text-xs">
                        <thead>
                          <tr
                            className={`border-b ${safeUi.divider} ${safeUi.subBg} text-[10.5px] font-black`}
                          >
                            <th className="py-2.5 pl-2.5 pr-1 w-8 text-center">#</th>
                            <th className="py-2.5 px-2">Yarışmacı &amp; Taktik</th>
                            <th className="py-2.5 px-1 text-center w-14">Oynayan</th>
                            <th className="py-2.5 px-1 text-center w-12">G / K</th>
                            <th className="py-2.5 px-1 text-center w-16">Süre Rtg</th>
                            <th className="py-2.5 pl-1 pr-3 text-right w-14">Puan</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${safeUi.divider}`}>
                          {weeklyLeaderboard.map((row, idx) => {
                            const isMe = row.userId === activePlayerId;
                            const cLogo = row.favTeam ? getClubLogoUrl(row.favTeam) : '';
                            const canInspect = canViewRivalSquad(row.userId);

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
                                  {idx === 0
                                    ? '🥇'
                                    : idx === 1
                                    ? '🥈'
                                    : idx === 2
                                    ? '🥉'
                                    : idx + 1}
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
                                    <div className="min-w-0">
                                      <div className="font-extrabold truncate">
                                        {formatContestantName(row.rawName, nameCaseMode)}
                                      </div>
                                      <div className={`text-[10px] font-bold ${safeUi.muted}`}>
                                        {row.formationDef.title}
                                      </div>
                                    </div>
                                    {!canInspect && (
                                      <span className="text-[10px]" title="Maç başlayınca açılır">
                                        🔒
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-1 text-center font-bold">
                                  <div>{row.playedCount}/11</div>
                                  {row.totalMinutesPlayed > 0 && (
                                    <div className={`text-[9.5px] ${safeUi.muted}`}>
                                      {row.totalMinutesPlayed}&apos; dk
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-1 text-center text-[11px] font-bold">
                                  <span className="text-[#26d07c]">{row.totalGoals}G</span>
                                  <span className={safeUi.muted}>/</span>
                                  <span className="text-rose-400">{row.totalCards}K</span>
                                </td>
                                <td className="py-2.5 px-1 text-center font-bold">
                                  {row.playedCount > 0
                                    ? row.teamWeightedRatingAvg11.toFixed(2)
                                    : '-'}
                                </td>
                                <td
                                  className={`py-2.5 pl-1 pr-3 text-right text-sm font-black ${safeUi.ptsCell}`}
                                >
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

              {/* ================= SEKME 4: SEZONLUK GENEL KLASMAN ================= */}
              {activeTab === 'OVERALL' && (
                <>
                  <div
                    className={`rounded-2xl border ${safeUi.cardBg} p-3 flex flex-wrap items-center justify-between gap-2`}
                  >
                    <div>
                      <div className="text-xs sm:text-[13px] font-black">
                        🏆 Fantezi Süper Lig Genel Klasmanı ({officialStartRound}. Haftadan
                        İtibaren)
                      </div>
                      <div className={`text-[10.5px] font-semibold ${safeUi.muted}`}>
                        Düello eşleşmesi yoktur; her yarışmacının İlk 11 onayladığı haftalarda
                        topladığı puanlar üst üste birikir.
                      </div>
                    </div>
                  </div>

                  {overallLeaderboard.length === 0 ? (
                    <div
                      className={`rounded-2xl border ${safeUi.cardBg} p-8 text-center font-bold ${safeUi.muted}`}
                    >
                      {officialStartRound}. Hafta ve sonrasında henüz tamamlanmış resmi fantezi
                      puanı bulunmuyor.
                    </div>
                  ) : (
                    <div className={`rounded-2xl border ${safeUi.cardBg} overflow-hidden`}>
                      <table className="w-full text-left border-collapse tabular-nums text-xs">
                        <thead>
                          <tr
                            className={`border-b ${safeUi.divider} ${safeUi.subBg} text-[10.5px] font-black`}
                          >
                            <th className="py-2.5 pl-2.5 pr-1 w-8 text-center">#</th>
                            <th className="py-2.5 px-2">Yarışmacı</th>
                            <th className="py-2.5 px-1 text-center w-12">Hafta</th>
                            <th className="py-2.5 px-1 text-center w-14">En İyi</th>
                            <th className="py-2.5 px-1 text-center w-16">Süre Rtg</th>
                            <th className="py-2.5 pl-1 pr-3 text-right w-16">Toplam P</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${safeUi.divider}`}>
                          {overallLeaderboard.map((u, idx) => {
                            const isMe = u.userId === activePlayerId;
                            const cLogo = u.favTeam ? getClubLogoUrl(u.favTeam) : '';
                            const avgR =
                              u.ratedWeeks > 0 ? u.weightedRatingSum / u.ratedWeeks : 0;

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
                                <td
                                  className={`py-2.5 pl-1 pr-3 text-right text-sm font-black ${safeUi.ptsCell}`}
                                >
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

              {/* ================= SEKME 5: HAFTANIN MAÇLARI, ADMİN & KURALLAR ================= */}
              {activeTab === 'FIXTURES_RULES' && (
                <div className="space-y-3">
                  {isAdminUser && (
                    <div className="rounded-2xl border border-amber-400/50 bg-amber-500/10 p-3.5 space-y-2.5">
                      <div className="text-xs font-black text-amber-400">
                        🛠️ Admin Fantezi Sezon &amp; Gizlilik Kontrolü
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11.5px] font-bold">
                          Genel Klasman Resmi Başlangıç Haftası (2. Yarı = 18. Hafta / 17 Ocak):
                        </span>
                        <select
                          value={officialStartRound}
                          onChange={(e) =>
                            handleAdminUpdateSettings(Number(e.target.value), settingsFlags)
                          }
                          className={`px-2.5 py-1 rounded-lg border ${safeUi.divider} ${safeUi.cardBg} text-xs font-black cursor-pointer`}
                        >
                          {rounds.map((r) => (
                            <option
                              key={r.key}
                              value={r.roundNum}
                              className="bg-slate-900 text-white"
                            >
                              {r.label} {r.roundNum === 18 ? '(2. Yarı Başlangıcı)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11.5px] font-bold">
                          Maçlar Başlamadan Önce Rakiplerin Sahası Görünümü:
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextFlags = areRivalSquadsLockedBeforeKickoff
                              ? settingsFlags.filter((x) => x !== LOCK_RIVALS_SENTINEL)
                              : [...settingsFlags, LOCK_RIVALS_SENTINEL];
                            handleAdminUpdateSettings(officialStartRound, nextFlags);
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-black border cursor-pointer ${
                            !areRivalSquadsLockedBeforeKickoff
                              ? 'bg-[#00985f] text-white border-[#00985f]'
                              : 'bg-amber-500 text-slate-950 border-amber-400'
                          }`}
                        >
                          {!areRivalSquadsLockedBeforeKickoff
                            ? '👁️ Herkese Açık (Arkadaşlar Birbirini Görür)'
                            : '🔒 İlk Maça Kadar Gizli'}
                        </button>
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
                                  <img
                                    src={fx.homeLogo}
                                    alt=""
                                    className="w-4 h-4 object-contain"
                                  />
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
                                  <img
                                    src={fx.awayLogo}
                                    alt=""
                                    className="w-4 h-4 object-contain"
                                  />
                                )}
                                <span className="font-bold truncate">{fx.awayName}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* KURALLAR ÖZETİ */}
                  <div
                    className={`rounded-2xl border ${safeUi.cardBg} p-4 space-y-2.5 leading-relaxed`}
                  >
                    <div className="text-sm font-black">
                      📜 ETML Fantezi Süper Lig Kuralları (Kickbase Usulü)
                    </div>
                    <div>
                      <strong>1. Yedeksiz İlk 11 &amp; 24 Taktik Diziliş:</strong> Yedek kulübesi ve
                      transfer bütçesi yoktur. Yarışmacı 24 farklı taktik şablondan (kanatlı,
                      kanatsız elmas/çam ağacı, sağlı-sollu, asimetrik veya 5 kademeli) istediğini
                      seçip <strong>11 futbolcuyu</strong> sahaya sürer. Bir Süper Lig kulübünden en
                      fazla <strong>3 futbolcu</strong> seçilebilir.
                    </div>
                    <div>
                      <strong>2. Aldığı Süre Kadar Reyting Hesabı:</strong> Sahaya sürdüğün oyuncu
                      hiç oynamazsa (`0 dk`) yerine kimse girmez ve o koltuk `0 puan / 0.00 reyting`
                      yazar. Süre alan her oyuncunun maç reytingi,{' '}
                      <strong>oynadığı dakika / 90</strong> oranıyla çarpılarak hesaplanır (Örn: 90
                      dk oynayan %100, 45 dk oynayan %50, 15 dk oynayan %16,7 reyting katkısı
                      verir).
                    </div>
                    <div>
                      <strong>3. Puanlama Cetveli:</strong>
                      <ul className="list-disc pl-5 mt-1 space-y-0.5">
                        <li>
                          <strong>İlk 11 Başlama:</strong> +1 Puan •{' '}
                          <strong>60+ Dakika Sahada Kalma:</strong> +1 Puan
                        </li>
                        <li>
                          <strong>Gol Bonusu:</strong> Forvet +2 P • Orta Saha +3 P • Defans +4 P •
                          Kaleci +5 P
                        </li>
                        <li>
                          <strong>Asist:</strong> +2 Puan •{' '}
                          <strong>Gol Yememe (60+ dk):</strong> Kaleci +3 P, Defans +2 P
                        </li>
                        <li>
                          <strong>Penaltı:</strong> Kaleci Kurtarışı +4 P • Penaltı Kaçırma -2 P
                        </li>
                        <li>
                          <strong>Kart Cezaları:</strong> Sarı Kart -1 P • 1. Kırmızı Kart -3 P •
                          Aynı Hafta 2. Kırmızı Kart -5 P (Toplam -8 P)
                        </li>
                        <li>
                          <strong>11 Oyuncu Süre-Reyting Ortalaması Bonusu:</strong> 5.79 altı{' '}
                          <strong>-2 P</strong> • 5.80–6.39 <strong>+1 P</strong> • 6.40–6.79{' '}
                          <strong>+3 P</strong> • 6.80–7.19 <strong>+5 P</strong> • 7.20+{' '}
                          <strong>+8 P</strong>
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
                <div
                  className={`p-3 border-b ${safeUi.divider} flex items-center justify-between gap-2`}
                >
                  <div className="font-black text-xs sm:text-sm">
                    İlk 11 • {pickerTarget.roleLabel} ({POS_LABELS[pickerTarget.requiredPos]}) Seç
                  </div>
                  <button
                    type="button"
                    onClick={() => setPickerTarget(null)}
                    className={`w-7 h-7 rounded-full ${safeUi.subBg} text-xs font-black cursor-pointer`}
                  >
                    ✕
                  </button>
                </div>

                <div className={`p-2.5 border-b ${safeUi.divider} space-y-2`}>
                  <input
                    type="text"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="Futbolcu veya kulüp ara (Örn: Osimhen, Uğurcan, Göztepe)..."
                    className={`w-full px-3 py-2 rounded-xl border ${safeUi.divider} ${safeUi.subBg} text-xs font-semibold outline-none`}
                  />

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
                      const replacedPlayer = starterBySlot[pickerTarget.slotIndex];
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
                              <div
                                className={`text-[10.5px] flex items-center gap-1.5 truncate ${safeUi.muted}`}
                              >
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
                                ✓ İlk 11&apos;de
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

          {/* 4) ARKADAŞIN YEŞİL SAHA TAKTİK & PUAN DETAY PENCERESİ */}
          {inspectedEvaluation &&
            (() => {
              const rivalRows = buildIndexedPitchRows(inspectedEvaluation.formationDef);
              const slotMap = new Map<number, EvaluatedSlotDetail>();
              inspectedEvaluation.activeSlots.forEach((s) => slotMap.set(s.slotIndex, s));

              return (
                <div
                  onClick={() => setInspectedContestantId(null)}
                  className="fixed inset-0 z-[245] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className={`w-full max-w-[660px] max-h-[88dvh] rounded-t-2xl sm:rounded-2xl border ${safeUi.cardBg} flex flex-col overflow-hidden`}
                  >
                    <div
                      className={`p-3.5 border-b ${safeUi.divider} flex items-center justify-between gap-2`}
                    >
                      <div>
                        <div className="text-sm font-black">
                          {formatContestantName(inspectedEvaluation.rawName, nameCaseMode)} •{' '}
                          {inspectedEvaluation.formationDef.title}
                        </div>
                        <div className={`text-[11px] font-bold ${safeUi.muted}`}>
                          {inspectedEvaluation.formationDef.styleTag} • Toplam:{' '}
                          <strong className="text-[#26d07c]">
                            {inspectedEvaluation.totalWeekPts} Puan
                          </strong>{' '}
                          (Süre Reyting Ort: {inspectedEvaluation.teamWeightedRatingAvg11.toFixed(2)}
                          )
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
                      {/* RAKİBİN YEŞİL ÇİM SAHASI */}
                      <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-b from-[#135632] via-[#1b7444] to-[#114e2d] text-white overflow-hidden shadow">
                        <div className="relative px-1.5 sm:px-3 py-3.5 space-y-3">
                          <div className="pointer-events-none absolute top-1/2 left-0 right-0 -translate-y-1/2 border-t border-white/20" />
                          <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border border-white/20" />

                          {rivalRows.map((rw, rIdx) => (
                            <div
                              key={`riv-row-${rIdx}`}
                              className={`relative z-10 flex items-start ${getRowSpreadLayoutClass(
                                rw.spread
                              )}`}
                            >
                              {rw.items.map((sp) => {
                                const sl = slotMap.get(sp.slotIndex);
                                return (
                                  <div
                                    key={`riv-sl-${sp.slotIndex}`}
                                    className="flex flex-col items-center w-[58px] sm:w-[76px] text-center"
                                  >
                                    {sl ? (
                                      <>
                                        <div className="relative w-10 h-10 sm:w-11 sm:h-11">
                                          <img
                                            src={sl.player.playerPhoto}
                                            alt=""
                                            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover border-2 border-white bg-[#0d3b22]"
                                          />
                                          {sl.player.teamLogo && (
                                            <img
                                              src={sl.player.teamLogo}
                                              alt=""
                                              className="absolute -bottom-0.5 -left-1 w-3.5 h-3.5 rounded-full bg-white p-[1px] object-contain"
                                            />
                                          )}
                                          {(sl.playedAny || sl.matchFinishedOrBye) && (
                                            <span
                                              className={`absolute -top-1 -right-2 px-1 py-[0.5px] rounded text-[8.5px] font-black ${
                                                sl.ptsBreakdown.totalPlayerPts > 0
                                                  ? 'bg-[#00985f] text-white'
                                                  : sl.ptsBreakdown.totalPlayerPts < 0
                                                  ? 'bg-rose-600 text-white'
                                                  : 'bg-slate-800 text-slate-200'
                                              }`}
                                            >
                                              {sl.ptsBreakdown.totalPlayerPts > 0
                                                ? `+${sl.ptsBreakdown.totalPlayerPts}`
                                                : sl.ptsBreakdown.totalPlayerPts}
                                            </span>
                                          )}
                                        </div>
                                        <span className="mt-1 px-1 py-[0.5px] rounded bg-black/70 text-[9px] font-extrabold max-w-[58px] sm:max-w-[76px] truncate">
                                          {shortSurname(sl.player.playerName)}
                                        </span>
                                        <span className="text-[8px] text-emerald-100/90 font-bold">
                                          {sp.role}
                                          {sl.perf && sl.playedAny
                                            ? ` • ${sl.perf.minutes}'`
                                            : ''}
                                        </span>
                                      </>
                                    ) : (
                                      <div className="w-9 h-9 rounded-full border border-dashed border-white/40 flex items-center justify-center text-[8px]">
                                        {sp.role}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* OYUNCU BAZLI SÜRE VE REYTİNG DÖKÜMÜ */}
                      <div className={`rounded-xl border ${safeUi.divider} divide-y`}>
                        {inspectedEvaluation.activeSlots.map((sl) => (
                          <div
                            key={sl.slotIndex}
                            className="px-2.5 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="px-1.5 py-0.5 rounded bg-[#00985f]/20 text-[#26d07c] text-[9.5px] font-black shrink-0">
                                {sl.roleLabel}
                              </span>
                              <div className="min-w-0">
                                <div className="font-extrabold truncate">
                                  {sl.player.playerName}
                                </div>
                                <div className={`text-[10.5px] ${safeUi.muted}`}>
                                  {sl.player.teamName}
                                  {sl.perf && sl.playedAny
                                    ? ` • ${sl.perf.minutes}' dk • Maç Rtg: ${sl.perf.rawRating.toFixed(
                                        1
                                      )} → Süre Rtg: ${sl.weightedRatingForTeam.toFixed(2)}${
                                        sl.perf.goals > 0 ? ` • ⚽${sl.perf.goals}` : ''
                                      }${sl.perf.assists > 0 ? ` • 🅰️${sl.perf.assists}` : ''}`
                                    : sl.matchFinishedOrBye
                                    ? ' • Oynamadı (0 dk → 0.00 Rtg)'
                                    : ' • Maç bekleniyor'}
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
                    </div>
                  </div>
                </div>
              );
            })()}
        </div>
      )}
    </>
  );
}