'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import { getCustomLeagueTheme } from '@/components/LeagueThemeStudioModal';
import { getClubLogoUrl } from '@/components/FavoriteTeamSelector';
import { getUniqueMatchId } from '@/utils/themeEngine';
import { isStrictTffMatch } from '@/utils/tffDetector';

export type ShellVisualMode = 'fotmob' | 'ebook-light' | 'ebook-dark' | 'etml-classic';

// Diğer bileşenlerin kullandığı sabit anahtarlar korunur
export const FOLLOWED_LEAGUES_KEY = 'etml_world_followed_leagues_v1';
export const FOLLOWED_TEAMS_KEY = 'etml_world_followed_teams_v1';
export const FOLLOWED_PLAYERS_KEY = 'etml_world_followed_players_v1';
export const KNOWN_PLAYERS_POOL_KEY = 'etml_known_players_pool_v1';
export const FOLLOW_SYNC_EVENT = 'etml-follow-sync';

export const DEFAULT_FIVE_FAV_MENU_KEYS = [
  'TR_203',
  'TR_204',
  'UEFA_2',
  'UEFA_3',
  'UEFA_848'
];

const FOLLOWED_CONTESTANTS_KEY = 'etml_followed_contestants_v1';

const EMPTY_ACCOUNTS_MAP: Record<string, { name: string; favTeam: string }> = {};
const EMPTY_ARRAY: any[] = [];
const EMPTY_RECORD: Record<string, any> = {};
const EMPTY_PRED_MAP: Record<string, string> = {};
const EMPTY_BARAJ_MAP: Record<string, boolean> = {};
const DEFAULT_EXCLUDED_SET = new Set<string>(['mankoman', '262829']);

export interface FollowedTeamItem {
  teamId: number;
  name: string;
  leagueId: string;
  leagueTitle: string;
  logo: string;
}

export interface FollowedPlayerItem {
  playerId: number;
  name: string;
  photo: string;
  teamId: number;
  teamName: string;
  teamLogo: string;
}

type BaseVipKey =
  | 'UCL'
  | 'UEL'
  | 'UECL'
  | 'UNL'
  | 'ZTK'
  | 'LIGUE1'
  | 'BUNDESLIGA'
  | 'SERIEA'
  | 'LALIGA'
  | 'EPL'
  | 'TFF1LIG'
  | 'SUPERLIG';

export type EtmlCarouselSlideKey = 'MASTER' | 'TFF' | 'DFO' | 'SKOR' | BaseVipKey;

interface CarouselSlideDef {
  key: EtmlCarouselSlideKey;
  kind: 'MAIN' | 'VIP';
  title: string;
  subtitle: string;
  apiLogoId?: string;
  fotmobLogoId?: number;
  localDarkLogo?: string;
}

interface VipPlayerBucket {
  id: string;
  rawName: string;
  favTeam: string;
  pts: number;
  skor: number;
  solo12: number;
  liveAddPts: number;
}

interface VipRankedRow extends VipPlayerBucket {
  rank: number;
}

interface RightTableRenderRow {
  id: string;
  rank: number;
  rawName: string;
  favTeam: string;
  col1: number;
  col2: number | string;
  col2Green: boolean;
  mainVal: number;
  liveAdd: number;
}

interface RightTableData {
  col1Header: string;
  col2Header: string;
  mainHeader: string;
  rows: RightTableRenderRow[];
}

interface CrowdMatchStat {
  label: string;
  score: string;
  count: number;
}

interface SingleWeekRecord {
  wk: number;
  uid: string;
  pts: number;
}

interface PlayedScoreStat {
  score: string;
  count: number;
  pct: number;
}

interface HitScoreStat {
  score: string;
  matchCount: number;
  totalHits: number;
}

interface LeftColumnAnalyticsData {
  wkFinCount: number;
  wkLiveCount: number;
  wkTotalCount: number;
  maxWkPts: number;
  wkPtsLeaders: string[];
  maxWkSkor: number;
  wkSkorLeaders: string[];
  wkSolo12Hits: Array<{ uid: string; matchLabel: string }>;
  bestCrowdMatch: CrowdMatchStat | null;
  masterLeader: any | null;
  skorKing: any | null;
  bonusKing: any | null;
  sniperUid: string;
  sniperCount: number;
  bestSingleWeek: SingleWeekRecord | null;
  topPlayedWeek: PlayedScoreStat[];
  topPlayedAll: PlayedScoreStat[];
  totalPlayedWeek: number;
  totalPlayedAll: number;
  topHitScores: HitScoreStat[];
}

// 360° DÖNEN 16'LI ETML KLASMAN DİZİLİMİ
const ETML_CAROUSEL_SLIDES: CarouselSlideDef[] = [
  { key: 'MASTER', kind: 'MAIN', title: 'ETML Master Ligi', subtitle: 'Genel Master Klasmanı' },
  { key: 'TFF', kind: 'MAIN', title: 'ETML TFF Ligi', subtitle: 'Türkiye Klasmanı' },
  { key: 'DFO', kind: 'MAIN', title: 'ETML FIFA Ligi', subtitle: 'Avrupa & Dünya Klasmanı' },
  { key: 'SKOR', kind: 'MAIN', title: 'ETML Skor Krallığı', subtitle: 'Tam İsabet Klasmanı' },
  {
    key: 'UCL',
    kind: 'VIP',
    title: 'UEFA Şampiyonlar Ligi',
    subtitle: 'ETML Devler Ligi Klasmanı',
    apiLogoId: '2',
    fotmobLogoId: 42,
    localDarkLogo: '/logos/ucl-dark.png?v=2'
  },
  {
    key: 'UEL',
    kind: 'VIP',
    title: 'UEFA Avrupa Ligi',
    subtitle: 'ETML Avrupa Ligi Klasmanı',
    apiLogoId: '3',
    fotmobLogoId: 73,
    localDarkLogo: '/logos/uel-dark.png?v=2'
  },
  {
    key: 'UECL',
    kind: 'VIP',
    title: 'UEFA Konferans Ligi',
    subtitle: 'ETML Konferans Klasmanı',
    apiLogoId: '848',
    fotmobLogoId: 10216,
    localDarkLogo: '/logos/uecl-dark.png?v=2'
  },
  {
    key: 'UNL',
    kind: 'VIP',
    title: 'UEFA Uluslar Ligi',
    subtitle: 'ETML Milli Takımlar Klasmanı',
    apiLogoId: '5',
    fotmobLogoId: 9806
  },
  {
    key: 'ZTK',
    kind: 'VIP',
    title: 'Ziraat Türkiye Kupası',
    subtitle: 'ETML Türkiye Kupası Klasmanı',
    apiLogoId: '206',
    localDarkLogo: '/logos/ztk-dark.png?v=1'
  },
  {
    key: 'LIGUE1',
    kind: 'VIP',
    title: 'Fransa Ligue 1',
    subtitle: 'ETML Fransa Klasmanı',
    apiLogoId: '61',
    fotmobLogoId: 53
  },
  {
    key: 'BUNDESLIGA',
    kind: 'VIP',
    title: 'Almanya Bundesliga',
    subtitle: 'ETML Almanya Klasmanı',
    apiLogoId: '78',
    fotmobLogoId: 54
  },
  {
    key: 'SERIEA',
    kind: 'VIP',
    title: 'İtalya Serie A',
    subtitle: 'ETML İtalya Klasmanı',
    apiLogoId: '135',
    fotmobLogoId: 55
  },
  {
    key: 'LALIGA',
    kind: 'VIP',
    title: 'İspanya LaLiga',
    subtitle: 'ETML İspanya Klasmanı',
    apiLogoId: '140',
    fotmobLogoId: 87
  },
  {
    key: 'EPL',
    kind: 'VIP',
    title: 'Premier League',
    subtitle: 'ETML İngiltere Klasmanı',
    apiLogoId: '39',
    fotmobLogoId: 47
  },
  {
    key: 'TFF1LIG',
    kind: 'VIP',
    title: 'Trendyol 1. Lig',
    subtitle: 'ETML 1. Lig Klasmanı',
    apiLogoId: '204',
    fotmobLogoId: 165
  },
  {
    key: 'SUPERLIG',
    kind: 'VIP',
    title: 'Trendyol Süper Lig',
    subtitle: 'ETML Süper Lig Klasmanı',
    apiLogoId: '203',
    fotmobLogoId: 71
  }
];

const WORLD_LEAGUE_SHORTCUTS = [
  { apiId: '203', menuKey: 'TR_203', name: 'Trendyol Süper Lig', fmId: 71 },
  { apiId: '204', menuKey: 'TR_204', name: 'Trendyol 1. Lig', fmId: 165 },
  { apiId: '2', menuKey: 'UEFA_2', name: 'UEFA Şampiyonlar Ligi', fmId: 42 },
  { apiId: '3', menuKey: 'UEFA_3', name: 'UEFA Avrupa Ligi', fmId: 73 },
  { apiId: '848', menuKey: 'UEFA_848', name: 'UEFA Konferans Ligi', fmId: 10216 },
  { apiId: '39', menuKey: 'BIG_39', name: 'Premier League', fmId: 47 },
  { apiId: '140', menuKey: 'BIG_140', name: 'LaLiga', fmId: 87 },
  { apiId: '135', menuKey: 'BIG_135', name: 'Serie A', fmId: 55 },
  { apiId: '78', menuKey: 'BIG_78', name: 'Bundesliga', fmId: 54 },
  { apiId: '61', menuKey: 'BIG_61', name: 'Ligue 1', fmId: 53 }
];

type DomesticClubKey =
  | 'EPL'
  | 'LALIGA'
  | 'SERIEA'
  | 'BUNDESLIGA'
  | 'LIGUE1'
  | 'SUPERLIG'
  | 'TFF1LIG';

function stripTrophies(raw?: string | null): string {
  return String(raw || '')
    .replace(/(🏆|🇹🇷|\*)+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normTr(s?: string | null): string {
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

function formatContestantName(rawName: string, mode: 'corporate' | 'upper' = 'corporate'): string {
  const clean = stripTrophies(rawName);
  if (!clean) return '';
  if (mode === 'upper') return clean.toLocaleUpperCase('tr-TR');
  return clean
    .toLocaleLowerCase('tr-TR')
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1))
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

function resolveOfficialPts(offRow: any, uid: string, fallbackCount: number): number {
  if (
    offRow?.winner_points &&
    typeof offRow.winner_points === 'object' &&
    offRow.winner_points[uid] !== undefined
  ) {
    return Number(offRow.winner_points[uid] || 0);
  }
  if (
    offRow?.points_awarded !== null &&
    offRow?.points_awarded !== undefined &&
    Number(offRow.points_awarded) > 0
  ) {
    return Number(offRow.points_awarded);
  }
  return calcMatchPts(fallbackCount);
}

const BARAJ_INACTIVITY_MS = 14 * 86_400_000;

function getEffectiveBarajRem(meta: any, refNowMs: number): number {
  if (!meta) return 0;
  if (Number(meta.barajRemaining || 0) > 0) return Number(meta.barajRemaining);
  if (meta.barajExempt && !meta.lastPredAtMs) return 0;
  if (!meta.lastPredAtMs || refNowMs - Number(meta.lastPredAtMs) > BARAJ_INACTIVITY_MS) {
    return 24;
  }
  return 0;
}

function computeBarajSplitPts(
  winnerUids: string[],
  weekNum: number,
  matchIdx: number,
  predBarajMap: Record<string, boolean>,
  barajMetaMap: Record<string, any>,
  refNowMs: number
): Record<string, number> {
  const ptsByUid: Record<string, number> = {};
  if (winnerUids.length === 0) return ptsByUid;

  const isBarajByUid: Record<string, boolean> = {};
  winnerUids.forEach((uid) => {
    const pKey = `${uid}-${weekNum}-${matchIdx}`;
    isBarajByUid[uid] = Object.prototype.hasOwnProperty.call(predBarajMap, pKey)
      ? Boolean(predBarajMap[pKey])
      : getEffectiveBarajRem(barajMetaMap[uid], refNowMs) > 0;
  });

  const activeCount = winnerUids.filter((uid) => !isBarajByUid[uid]).length;
  const activePts = calcMatchPts(activeCount);
  const barajPts = calcMatchPts(winnerUids.length);

  winnerUids.forEach((uid) => {
    ptsByUid[uid] = isBarajByUid[uid] ? barajPts : activePts;
  });
  return ptsByUid;
}

const CLUB_PATTERNS: Record<DomesticClubKey, RegExp[]> = {
  EPL: [
    /\bARSENAL\b/, /\bASTON VILLA\b/, /\bBOURNEMOUTH\b/, /\bBRENTFORD\b/, /\bBRIGHTON\b/,
    /\bBURNLEY\b/, /\bCHELSEA\b/, /\bCOVENTRY\b/, /\bCRYSTAL PALACE\b/, /\bEVERTON\b/,
    /\bFULHAM\b/, /\bHULL\b/, /\bIPSWICH\b/, /\bLEEDS\b/, /\bLEICESTER\b/, /\bLIVERPOOL\b/,
    /\bLUTON\b/, /\bMANCHESTER CITY\b|\bMAN CITY\b|\bM CITY\b/,
    /\bMANCHESTER UNITED\b|\bMANCHESTER UTD\b|\bMAN UNITED\b|\bMAN UTD\b|\bM UNITED\b/,
    /\bNEWCASTLE\b/, /\bNOTTINGHAM\b|\bNOTTM FOREST\b/, /\bSHEFFIELD UNITED\b|\bSHEFFIELD UTD\b/,
    /\bSOUTHAMPTON\b/, /\bSUNDERLAND\b/, /\bTOTTENHAM\b|\bSPURS\b/, /\bWEST HAM\b/,
    /\bWOLVERHAMPTON\b|\bWOLVES\b/
  ],
  LALIGA: [
    /\bALAVES\b/, /\bATHLETIC BILBAO\b|\bATHLETIC CLUB\b|\bATH BILBAO\b/,
    /\bATLETICO MADRID\b|\bATL MADRID\b/, /\bBARCELONA\b/, /\bCELTA\b/,
    /\bDEPORTIVO\b|\bLA CORUNA\b/, /\bELCHE\b/, /\bESPANYOL\b/, /\bGETAFE\b/, /\bGIRONA\b/,
    /\bLAS PALMAS\b/, /\bLEGANES\b/, /\bLEVANTE\b/, /\bMALAGA\b/, /\bMALLORCA\b/,
    /\bOSASUNA\b/, /\bOVIEDO\b/, /\bRACING SANTANDER\b|\bSANTANDER\b/,
    /\bRAYO VALLECANO\b|\bVALLECANO\b/, /\bREAL BETIS\b|\bBETIS\b/,
    /\bREAL MADRID\b|\bR MADRID\b/, /\bREAL SOCIEDAD\b|\bR SOCIEDAD\b/,
    /\bSEVILLA\b/, /\bVALENCIA\b/, /\bVALLADOLID\b/, /\bVILLARREAL\b/
  ],
  SERIEA: [
    /\bATALANTA\b/, /\bBOLOGNA\b/, /\bCAGLIARI\b/, /\bCOMO\b/, /\bCREMONESE\b/, /\bEMPOLI\b/,
    /\bFIORENTINA\b/, /\bFROSINONE\b/, /\bGENOA\b/, /\bHELLAS VERONA\b|\bVERONA\b/,
    /\bINTER\b|\bINTERNAZIONALE\b/, /\bJUVENTUS\b/, /\bLAZIO\b/, /\bLECCE\b/,
    /\bAC MILAN\b|\bMILAN\b/, /\bMONZA\b/, /\bNAPOLI\b/, /\bPARMA\b/, /\bPISA\b/,
    /\bAS ROMA\b|\bROMA\b/, /\bSALERNITANA\b/, /\bSASSUOLO\b/, /\bTORINO\b/,
    /\bUDINESE\b/, /\bVENEZIA\b/
  ],
  BUNDESLIGA: [
    /\bAUGSBURG\b/, /\bBAYER LEVERKUSEN\b|\bLEVERKUSEN\b|\bBAYER 04\b/, /\bBAYERN\b/,
    /\bBOCHUM\b/, /\bDARMSTADT\b/, /\bDORTMUND\b|\bBVB\b/,
    /\bEINTRACHT FRANKFURT\b|\bE FRANKFURT\b|\bFRANKFURT\b/, /\bELVERSBERG\b/, /\bFREIBURG\b/,
    /\bHAMBURG\b|\bHAMBURGER\b|\bHSV\b/, /\bHEIDENHEIM\b/, /\bHOFFENHEIM\b/,
    /\bHOLSTEIN KIEL\b|\bKIEL\b/, /\bKOLN\b|\bCOLOGNE\b/, /\bLEIPZIG\b/, /\bMAINZ\b/,
    /\bMONCHENGLADBACH\b|\bGLADBACH\b|\bM GLADBACH\b/, /\bPADERBORN\b/, /\bSCHALKE\b/,
    /\bST PAULI\b|\bPAULI\b/, /\bSTUTTGART\b/, /\bUNION BERLIN\b|\bU BERLIN\b/,
    /\bWERDER BREMEN\b|\bW BREMEN\b|\bBREMEN\b/, /\bWOLFSBURG\b/
  ],
  LIGUE1: [
    /\bANGERS\b/, /\bAUXERRE\b/, /\bBREST\b/, /\bCLERMONT\b/, /\bLE HAVRE\b|\bHAVRE\b/,
    /\bLE MANS\b/, /\bLENS\b/, /\bLILLE\b|\bLOSC\b/, /\bLORIENT\b/,
    /\bLYON\b|\bOLYMPIQUE LYON\b/, /\bMARSEILLE\b|\bMARSILYA\b/, /\bMETZ\b/, /\bMONACO\b/,
    /\bMONTPELLIER\b/, /\bNANTES\b/, /\bNICE\b/, /\bPARIS FC\b/,
    /\bPARIS SAINT GERMAIN\b|\bPARIS SG\b|\bPSG\b/, /\bREIMS\b/, /\bRENNES\b/,
    /\bSAINT ETIENNE\b|\bST ETIENNE\b/, /\bSTRASBOURG\b/, /\bTOULOUSE\b/, /\bTROYES\b/
  ],
  SUPERLIG: [
    /\bALANYASPOR\b|\bALANYA\b/, /\bAMED\b/, /\bBESIKTAS\b/,
    /\bCAYKUR RIZESPOR\b|\bRIZESPOR\b|\bRIZE\b/, /\bCORUM\b/, /\bERZURUMSPOR\b|\bERZURUM\b/,
    /\bEYUPSPOR\b|\bEYUP\b/, /\bFENERBAHCE\b/, /\bGALATASARAY\b/, /\bGAZIANTEP\b/,
    /\bGENCLERBIRLIGI\b/, /\bGOZTEPE\b/, /\bBASAKSEHIR\b/, /\bKASIMPASA\b/,
    /\bKOCAELISPOR\b|\bKOCAELI\b/, /\bKONYASPOR\b|\bKONYA\b/, /\bSAMSUNSPOR\b|\bSAMSUN\b/,
    /\bTRABZONSPOR\b|\bTRABZON\b/
  ],
  TFF1LIG: [
    /\bKECIORENGUCU\b|\bKECIOREN\b/, /\bANTALYASPOR\b|\bANTALYA\b/,
    /\bBANDIRMASPOR\b|\bBANDIRMA\b/, /\bBATMAN PETROL\b|\bBATMAN\b/, /\bBODRUM\b/,
    /\bBOLUSPOR\b|\bBOLU\b/, /\bBURSASPOR\b|\bBURSA\b/,
    /\bEROKSPOR\b|\bESENLER EROK\b|\bEROK\b/, /\bKARAGUMRUK\b/, /\bIGDIR\b/,
    /\bISTANBULSPOR\b/, /\bKAYSERISPOR\b|\bKAYSERI\b/, /\bMANISA\b/, /\bMARDIN\b/,
    /\bMUGLASPOR\b|\bMUGLA\b/, /\bPENDIKSPOR\b|\bPENDIK\b/, /\bSARIYER\b/,
    /\bSIVASSPOR\b|\bSIVAS\b/, /\bUMRANIYESPOR\b|\bUMRANIYE\b/, /\bVANSPOR\b|\bVAN FK\b/,
    /\bADANA DEMIRSPOR\b|\bSAKARYASPOR\b|\bSANLIURFASPOR\b|\bANKARAGUCU\b|\bHATAYSPOR\b|\bYENI MALATYA\b/
  ]
};

const UEFA_NATIONS = new Set([
  'TURKIYE', 'TURKEY', 'ALMANYA', 'GERMANY', 'FRANSA', 'FRANCE', 'ISPANYA', 'SPAIN',
  'ITALYA', 'ITALY', 'INGILTERE', 'ENGLAND', 'PORTEKIZ', 'PORTUGAL', 'HOLLANDA', 'NETHERLANDS',
  'BELCIKA', 'BELGIUM', 'HIRVATISTAN', 'CROATIA', 'DANIMARKA', 'DENMARK', 'ISVICRE', 'SWITZERLAND',
  'AVUSTURYA', 'AUSTRIA', 'POLONYA', 'POLAND', 'MACARISTAN', 'HUNGARY', 'SIRBISTAN', 'SERBIA',
  'ISKOCYA', 'SCOTLAND', 'GALLER', 'WALES', 'IZLANDA', 'ICELAND', 'KARADAG', 'MONTENEGRO',
  'CEKYA', 'CEK CUMHURIYETI', 'CZECHIA', 'UKRAYNA', 'UKRAINE', 'ISVEC', 'SWEDEN',
  'NORVEC', 'NORWAY', 'FINLANDIYA', 'FINLAND', 'YUNANISTAN', 'GREECE', 'ROMANYA', 'ROMANIA',
  'SLOVAKYA', 'SLOVAKIA', 'SLOVENYA', 'SLOVENIA', 'IRLANDA', 'IRLANDA CUMHURIYETI', 'IRELAND',
  'KUZEY IRLANDA', 'NORTHERN IRELAND', 'BOSNA HERSEK', 'BOSNIA', 'ARNAVUTLUK', 'ALBANIA',
  'GURCISTAN', 'GEORGIA', 'KUZEY MAKEDONYA', 'MAKEDONYA', 'NORTH MACEDONIA', 'KOSOVA', 'KOSOVO',
  'BULGARISTAN', 'BULGARIA', 'ISRAIL', 'ISRAEL', 'BELARUS', 'BEYAZ RUSYA', 'LUKSEMBURG', 'LUXEMBOURG',
  'ERMENISTAN', 'ARMENIA', 'AZERBAYCAN', 'AZERBAIJAN', 'KAZAKISTAN', 'KAZAKHSTAN',
  'ESTONYA', 'ESTONIA', 'LETONYA', 'LATVIA', 'LITVANYA', 'LITHUANIA', 'KIBRIS', 'GUNEY KIBRIS', 'CYPRUS',
  'FAROE ADALARI', 'FAROE', 'MALTA', 'MOLDOVA', 'ANDORRA', 'SAN MARINO', 'CEBELITARIK', 'GIBRALTAR',
  'LIHTENSTAYN', 'LIECHTENSTEIN'
]);

function classifyTournamentMatch(
  category?: string | null,
  homeTeam?: string | null,
  awayTeam?: string | null,
  poolType?: string | null
): BaseVipKey | null {
  const cat = normTr(category);
  const hNorm = normTr(homeTeam);
  const aNorm = normTr(awayTeam);

  if (cat.includes('ULUSLAR') || cat.includes('NATIONS') || cat === 'UNL') {
    if (!cat.includes('AFRIKA') && !cat.includes('CONCACAF')) return 'UNL';
  }
  if (
    cat.includes('DUNYA KUPASI') ||
    cat.includes('WORLD CUP') ||
    cat.includes('EURO 20') ||
    cat.includes('AVRUPA SAMPIYONASI') ||
    cat.includes('HAZIRLIK') ||
    cat.includes('FRIENDLY') ||
    cat.includes('COPA AMERICA') ||
    cat.includes('AFRIKA')
  ) {
    return null;
  }
  if (UEFA_NATIONS.has(hNorm) && UEFA_NATIONS.has(aNorm)) {
    return 'UNL';
  }
  if (cat.includes('KONFERANS') || cat.includes('CONFERENCE') || cat === 'UECL') {
    return 'UECL';
  }
  if (
    cat.includes('SAMPIYONLAR LIGI') ||
    cat.includes('CHAMPIONS LEAGUE') ||
    cat.includes('UEFA SAMPIYONLAR') ||
    cat.includes('DEVLER LIGI') ||
    cat === 'SAMPIYONLAR' ||
    cat === 'CHAMPIONS' ||
    cat === 'UCL'
  ) {
    if (!cat.includes('AFC') && !cat.includes('ASYA')) return 'UCL';
  }
  if (
    cat.includes('AVRUPA LIGI') ||
    cat.includes('EUROPA LEAGUE') ||
    cat.includes('UEFA AVRUPA') ||
    cat.includes('EUROPA LIG') ||
    cat === 'EUROPA' ||
    cat === 'UEL'
  ) {
    return 'UEL';
  }
  if (cat.includes('ZIRAAT') || cat.includes('TURKIYE KUPASI') || cat === 'ZTK') {
    return 'ZTK';
  }
  if (
    cat.includes('UEFA SUPER') ||
    cat.includes('FA CUP') ||
    cat.includes('CARABAO') ||
    cat.includes('EFL') ||
    cat.includes('COPA DEL REY') ||
    cat.includes('KRAL KUPASI') ||
    cat.includes('COPPA ITALIA') ||
    cat.includes('DFB POKAL') ||
    cat.includes('COUPE DE FRANCE') ||
    cat.includes('SUPER KUPA') ||
    cat.includes('SUPER CUP') ||
    cat.includes('2 LIG') ||
    cat.includes('3 LIG') ||
    cat.includes('NESINE 2') ||
    cat.includes('NESINE 3') ||
    cat.includes('CHAMPIONSHIP') ||
    cat.includes('SEGUNDA') ||
    cat.includes('SERIE B') ||
    cat.includes('BUNDESLIGA 2') ||
    cat.includes('2 BUNDESLIGA') ||
    cat.includes('LIGUE 2') ||
    cat.includes('ISKOCYA') ||
    cat.includes('HOLLANDA') ||
    cat.includes('PORTEKIZ') ||
    cat.includes('BELCIKA') ||
    cat.includes('YUNANISTAN') ||
    cat.includes('GREECE') ||
    cat.includes('AVUSTURYA') ||
    cat.includes('ISVICRE')
  ) {
    return null;
  }
  if (cat.includes('SUPER LIG')) return 'SUPERLIG';
  if (cat.includes('TFF 1') || cat.includes('TRENDYOL 1') || /\b1 LIG\b/.test(cat)) {
    return 'TFF1LIG';
  }
  if (
    cat.includes('PREMIER LIG') ||
    cat.includes('PREMIER LEAGUE') ||
    cat.includes('INGILTERE PREMIER') ||
    cat === 'EPL'
  ) {
    return 'EPL';
  }
  if (cat.includes('LA LIGA') || cat.includes('LALIGA') || cat.includes('ISPANYA LA')) {
    return 'LALIGA';
  }
  if (cat.includes('SERIE A') || cat.includes('ITALYA SERIE')) {
    return 'SERIEA';
  }
  if (cat.includes('BUNDESLIGA')) {
    return 'BUNDESLIGA';
  }
  if (cat.includes('LIGUE 1') || cat.includes('FRANSA LIGUE')) {
    return 'LIGUE1';
  }

  if (!cat || cat === 'GENEL' || cat.includes('AVRUPA FUTBOLU') || cat === 'DFO' || cat === 'TFF') {
    const inDomestic = (lg: DomesticClubKey, tm?: string | null) => {
      const n = normTr(tm);
      return Boolean(n && CLUB_PATTERNS[lg].some((rx) => rx.test(n)));
    };
    const isTff = isStrictTffMatch(category || '', homeTeam || '', awayTeam || '', poolType || undefined);
    if (isTff) {
      if (inDomestic('SUPERLIG', homeTeam) && inDomestic('SUPERLIG', awayTeam)) return 'SUPERLIG';
      if (inDomestic('TFF1LIG', homeTeam) && inDomestic('TFF1LIG', awayTeam)) return 'TFF1LIG';
      return null;
    }
    const euroOrder: DomesticClubKey[] = ['EPL', 'LALIGA', 'SERIEA', 'BUNDESLIGA', 'LIGUE1'];
    for (const lg of euroOrder) {
      if (inDomestic(lg, homeTeam) && inDomestic(lg, awayTeam)) return lg;
    }
  }
  return null;
}

// ============================================================================
// ETML ÖZEL KLASMAN ROZETLERİ (MASTER, TFF, FIFA, SKOR VE LİG LOGOLARI)
// ============================================================================
function MasterLaurelBadge({ className = 'w-7 h-7' }: { className?: string }) {
  const gid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 40 40" className={`${className} inline-block shrink-0 drop-shadow`}>
      <defs>
        <linearGradient id={`mGold-${gid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="18.2" fill="#111827" stroke={`url(#mGold-${gid})`} strokeWidth="1.8" />
      <path
        d="M17.5 33.2 C10.2 30.8 6.8 24.4 7.6 16.4 C8.1 12.2 10.4 8.8 13.6 6.8"
        fill="none"
        stroke={`url(#mGold-${gid})`}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M22.5 33.2 C29.8 30.8 33.2 24.4 32.4 16.4 C31.9 12.2 29.6 8.8 26.4 6.8"
        fill="none"
        stroke={`url(#mGold-${gid})`}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M7.2 21.5 L10.6 19.2 M7.5 16.2 L11.1 14.8 M9.4 11.4 L12.8 11.0 M9.6 26.5 L12.8 24.4"
        stroke={`url(#mGold-${gid})`}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M32.8 21.5 L29.4 19.2 M32.5 16.2 L28.9 14.8 M30.6 11.4 L27.2 11.0 M30.4 26.5 L27.2 24.4"
        stroke={`url(#mGold-${gid})`}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <polygon
        points="20,4.5 21.1,6.9 23.6,7.1 21.7,8.7 22.3,11.1 20,9.8 17.7,11.1 18.3,8.7 16.4,7.1 18.9,6.9"
        fill="#FDE047"
      />
      <text
        x="20"
        y="25.5"
        textAnchor="middle"
        fill={`url(#mGold-${gid})`}
        fontSize="14.2"
        fontWeight="900"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        M
      </text>
    </svg>
  );
}

function TffShieldBadge({ className = 'w-6 h-7' }: { className?: string }) {
  const gid = useId().replace(/:/g, '');
  const shieldPath =
    'M40,7.2 C33,7.2 26.2,5.3 20.2,2.4 L4.6,18.4 C3.2,37.2 7.6,56.2 18.8,71.8 C25.8,81.4 33.6,87.2 40,90.2 C46.4,87.2 54.2,81.4 61.2,71.8 C72.4,56.2 76.8,37.2 75.4,18.4 L59.8,2.4 C53.8,5.3 47,7.2 40,7.2 Z';

  return (
    <svg viewBox="0 0 80 93" className={`${className} inline-block shrink-0 overflow-visible`}>
      <defs>
        <clipPath id={`tffClip-${gid}`}>
          <path d={shieldPath} />
        </clipPath>
      </defs>
      <path d={shieldPath} fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="3.2" strokeLinejoin="round" />
      <g clipPath={`url(#tffClip-${gid})`}>
        <rect x="0" y="0" width="80" height="93" fill="#FFFFFF" />
        <polygon points="0,0 80,0 80,19.5 7.5,60.5 0,60.5" fill="#E30A17" />
        <circle cx="26.5" cy="27.2" r="13.6" fill="#FFFFFF" />
        <circle cx="30.8" cy="25.6" r="10.8" fill="#E30A17" />
        <polygon
          points="41.5,14.5 43.2,19.1 48.1,19.3 44.2,22.2 45.6,26.8 41.5,24.1 37.4,26.8 38.8,22.2 34.9,19.3 39.8,19.1"
          fill="#FFFFFF"
          transform="rotate(-14 41.5 20.8)"
        />
        <text
          x="57.5"
          y="42.5"
          textAnchor="middle"
          fill="#E30A17"
          fontSize="13.8"
          fontWeight="900"
          fontFamily="Georgia, serif"
          transform="rotate(-30 57.5 42.5)"
        >
          1923
        </text>
        <circle cx="39.5" cy="66.2" r="14.2" fill="#FFFFFF" stroke="#E30A17" strokeWidth="1.4" />
        <polygon points="39.5,60.5 44.8,64.4 42.8,70.6 36.2,70.6 34.2,64.4" fill="#E30A17" />
      </g>
      <path d={shieldPath} fill="none" stroke="#E30A17" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

function FifaWordBadge({ className = 'w-8 h-4' }: { className?: string }) {
  const paths = (
    <>
      <path d="M4,4 H39 L36,14.5 H16.5 V20.5 H33.5 L30.5,30.5 H16.5 V42 H4 Z" />
      <path d="M43.5,4 H56.5 V42 H43.5 Z" />
      <path d="M63.5,4 H98.5 L95.5,14.5 H76 V20.5 H93 L90,30.5 H76 V42 H63.5 Z" />
      <path
        fillRule="evenodd"
        d="M108.5,4 H123.5 L136.5,42 H123.2 L121,34.5 H110.8 L108.6,42 H95.8 Z M115.9,14.2 L113,25.2 H118.8 Z"
      />
    </>
  );
  return (
    <svg viewBox="0 0 140 46" className={`${className} inline-block shrink-0 overflow-visible`}>
      <g fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="4.2" strokeLinejoin="round" opacity="0.95">
        {paths}
      </g>
      <g fill="#0634A0">{paths}</g>
    </svg>
  );
}

function ScoreBallBadge({ className = 'w-6 h-6' }: { className?: string }) {
  const gid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 36 36" className={`${className} inline-block shrink-0 drop-shadow`}>
      <defs>
        <radialGradient id={`sBall-${gid}`} cx="34%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="60%" stopColor="#F8FAFC" />
          <stop offset="100%" stopColor="#94A3B8" />
        </radialGradient>
      </defs>
      <circle cx="18" cy="18" r="15.5" fill={`url(#sBall-${gid})`} stroke="#0F172A" strokeWidth="1.5" />
      <g stroke="#334155" strokeWidth="1.15" fill="none">
        <path d="M18,12.7 L18,5.5 M23.1,16.4 L29.8,14.2 M21.2,22.5 L25.5,28.3 M14.8,22.5 L10.5,28.3 M12.9,16.4 L6.2,14.2" />
      </g>
      <polygon points="18,12.6 23.2,16.4 21.2,22.6 14.8,22.6 12.8,16.4" fill="#0F172A" />
    </svg>
  );
}

function SlideEmblem({
  slide,
  isLight,
  size = 'lg'
}: {
  slide: CarouselSlideDef;
  isLight: boolean;
  size?: 'sm' | 'lg';
}) {
  const [idx, setIdx] = useState<number>(0);

  useEffect(() => {
    setIdx(0);
  }, [slide.key, isLight]);

  const lgCls = size === 'lg' ? 'w-7 h-7' : 'w-4 h-4';

  if (slide.key === 'MASTER') return <MasterLaurelBadge className={lgCls} />;
  if (slide.key === 'TFF') {
    return <TffShieldBadge className={size === 'lg' ? 'w-6 h-7' : 'w-3.5 h-4'} />;
  }
  if (slide.key === 'DFO') {
    return <FifaWordBadge className={size === 'lg' ? 'w-9 h-4' : 'w-5 h-2.5'} />;
  }
  if (slide.key === 'SKOR') return <ScoreBallBadge className={lgCls} />;

  const custom = getCustomLeagueTheme(slide.title);
  const candidates: string[] = [];
  if (custom?.logoUrl) {
    candidates.push(isLight ? custom.lightLogoUrl || custom.logoUrl : custom.logoUrl);
  }
  if (!isLight && slide.localDarkLogo) {
    candidates.push(slide.localDarkLogo);
  }
  if (slide.fotmobLogoId) {
    candidates.push(
      isLight
        ? `https://images.fotmob.com/image_resources/logo/leaguelogo/${slide.fotmobLogoId}.png`
        : `https://images.fotmob.com/image_resources/logo/leaguelogo/dark/${slide.fotmobLogoId}.png`
    );
  }
  if (slide.apiLogoId) {
    candidates.push(`https://media.api-sports.io/football/leagues/${slide.apiLogoId}.png`);
  }

  const src = candidates[idx] || '';
  if (!src) return <MasterLaurelBadge className={lgCls} />;

  const needsHalo = !isLight && src.includes('media.api-sports.io');
  return (
    <img
      src={src}
      alt={slide.title}
      style={
        needsHalo
          ? { filter: 'drop-shadow(0 0 1.2px rgba(255,255,255,0.9))' }
          : undefined
      }
      className={`${lgCls} object-contain shrink-0`}
      onError={() => {
        if (idx + 1 < candidates.length) setIdx((p) => p + 1);
      }}
    />
  );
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
  currentUserId?: string;
  nameCaseMode?: 'corporate' | 'upper';
  accountsMap?: Record<string, { name: string; favTeam: string }>;
  excludedIds?: Set<string>;
  overallStandings?: any[];
  summaryRows?: any[];
  bulletinMatches?: any[];
  allFinOfficialRows?: any[];
  allOfficialWeeksMeta?: any[];
  officialMatchMap?: Record<string, any>;
  liveMap?: Record<string, any>;
  predictionsMap?: Record<string, string>;
  predBarajMap?: Record<string, boolean>;
  barajMetaMap?: Record<string, any>;
  liveBulletinWeek?: number;
  nowMs?: number;
  onOpenContestantDossier?: (uid: string) => void;
  onNavigateEtmlStandings?: (slideKey: EtmlCarouselSlideKey) => void;
  renderChampionBadge?: (rawName: string) => React.ReactNode;
  children: React.ReactNode;
}

export default function FotmobLiveHomeShell({
  visualMode,
  onNavigateLeague,
  currentUserId = '',
  nameCaseMode = 'corporate',
  accountsMap = EMPTY_ACCOUNTS_MAP,
  excludedIds,
  overallStandings = EMPTY_ARRAY,
  summaryRows = EMPTY_ARRAY,
  bulletinMatches = EMPTY_ARRAY,
  allFinOfficialRows = EMPTY_ARRAY,
  allOfficialWeeksMeta = EMPTY_ARRAY,
  officialMatchMap = EMPTY_RECORD,
  liveMap = EMPTY_RECORD,
  predictionsMap = EMPTY_PRED_MAP,
  predBarajMap = EMPTY_BARAJ_MAP,
  barajMetaMap = EMPTY_RECORD,
  liveBulletinWeek = 65,
  nowMs = 0,
  onOpenContestantDossier,
  onNavigateEtmlStandings,
  renderChampionBadge,
  children
}: FotmobLiveHomeShellProps) {
  const isLight = visualMode === 'ebook-light';
  const [isDesktopWeb, setIsDesktopWeb] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(
      '(min-width: 1024px) and (any-hover: hover) and (any-pointer: fine)'
    );
    const update = () => setIsDesktopWeb(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const ui = isLight
    ? {
        cardBg: 'bg-[#ffffff] border-[#d6d5d0] text-[#0f172a]',
        subBg: 'bg-[#eef1f6]',
        divider: 'border-[#e2e1dc] divide-[#e2e1dc]',
        rowHover: 'hover:bg-[#f3f4f6]',
        muted: 'text-[#64748b]',
        inputBg: 'bg-[#f4f6f9] border-[#cbd2de] text-[#0f172a]',
        ptsCell: 'bg-[#f4f6f9] text-[#0f172a]'
      }
    : visualMode === 'etml-classic'
    ? {
        cardBg: 'bg-[#071126] border-[#1e293b] text-white',
        subBg: 'bg-[#0c1a38]',
        divider: 'border-[#1e293b] divide-[#1e293b]/80',
        rowHover: 'hover:bg-[#10224a]/70',
        muted: 'text-[#94a3b8]',
        inputBg: 'bg-[#040917] border-[#1e293b] text-white',
        ptsCell: 'bg-[#0c1e46] text-white'
      }
    : {
        cardBg: 'bg-[#1a1a1a] border-[#2a2a2a] text-[#f3f4f6]',
        subBg: 'bg-[#252525]',
        divider: 'border-[#282828] divide-[#262626]',
        rowHover: 'hover:bg-[#242424]',
        muted: 'text-[#9e9e9e]',
        inputBg: 'bg-[#121212] border-[#2e2e2e] text-white',
        ptsCell: 'bg-[#232323] text-white'
      };

  const safeExcluded = useMemo(
    () => excludedIds || DEFAULT_EXCLUDED_SET,
    [excludedIds]
  );

  // SAĞ SÜTUN: 360° DÖNEN KLASMAN DURUMU
  const [slideIdx, setSlideIdx] = useState<number>(0);
  const [isSlidePickerOpen, setIsSlidePickerOpen] = useState<boolean>(false);

  // SOL SÜTUN: TAKİP EDİLEN YARIŞMACILAR & İSTATİSTİK SEKMELERİ
  const [followedContestants, setFollowedContestants] = useState<string[]>([]);
  const [isEditingContestants, setIsEditingContestants] = useState<boolean>(false);
  const [contestantQuery, setContestantQuery] = useState<string>('');
  const [scoreStatTab, setScoreStatTab] = useState<'PLAYED' | 'HIT'>('PLAYED');
  const [playedScope, setPlayedScope] = useState<'WEEK' | 'ALL'>('WEEK');
  const [isWorldShortcutOpen, setIsWorldShortcutOpen] = useState<boolean>(false);

  const masterSortedRows = useMemo(() => {
    return [...overallStandings]
      .sort(
        (a: any, b: any) =>
          Number(b.master || 0) - Number(a.master || 0) ||
          Number(b.skor || 0) - Number(a.skor || 0) ||
          String(a.rawName || '').localeCompare(String(b.rawName || ''), 'tr')
      )
      .map((r: any, idx: number) => ({ ...r, trueMasterRank: idx + 1 }));
  }, [overallStandings]);

  useEffect(() => {
    if (!isDesktopWeb || masterSortedRows.length === 0) return;
    try {
      const saved = localStorage.getItem(FOLLOWED_CONTESTANTS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setFollowedContestants(
            parsed.map((id: any) => String(id)).filter((id: string) => !safeExcluded.has(id))
          );
          return;
        }
      }
    } catch {}

    const seed: string[] = [];
    if (currentUserId && !safeExcluded.has(currentUserId)) {
      seed.push(currentUserId);
    }
    for (const r of masterSortedRows) {
      const rid = String(r.id || '');
      if (seed.length < 5 && rid && !seed.includes(rid)) {
        seed.push(rid);
      }
    }
    setFollowedContestants(seed);
  }, [isDesktopWeb, masterSortedRows, currentUserId, safeExcluded]);

  const toggleFollowContestant = (uid: string) => {
    setFollowedContestants((prev) => {
      const exists = prev.includes(uid);
      const next = exists ? prev.filter((x) => x !== uid) : [...prev, uid];
      try {
        localStorage.setItem(FOLLOWED_CONTESTANTS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // =========================================================================
  // SAĞ SÜTUN HESAPLAMASI: 16 KLASMANIN TAMAMI (CANLI + RESMİ PUANLAR)
  // =========================================================================
  const vipTablesByKey = useMemo<Partial<Record<BaseVipKey, VipRankedRow[]>>>(() => {
    if (!isDesktopWeb) return {};

    const effectiveNow = nowMs > 0 ? nowMs : Date.now();
    const bulByKey: Record<string, any> = {};
    for (const bm of bulletinMatches) {
      bulByKey[`${Number(bm.week_num)}-${Number(bm.id)}`] = bm;
    }

    const settledByKey = new Map<string, any>();
    for (const r of allFinOfficialRows) {
      const wk = Number(r.week_num || 0);
      const idx = Number(r.match_index || (Number(r.id || 0) % 100));
      if (wk > 0 && idx > 0) {
        settledByKey.set(`${wk}-${idx}`, { ...r, week_num: wk, match_index: idx });
      }
    }
    for (const r of Object.values(officialMatchMap)) {
      if (r?.status === 'FINISHED') {
        const wk = Number(r.week_num || Math.floor(Number(r.id || 0) / 100));
        const idx = Number(r.match_index || (Number(r.id || 0) % 100));
        if (wk > 0 && idx > 0) {
          settledByKey.set(`${wk}-${idx}`, {
            ...(settledByKey.get(`${wk}-${idx}`) || {}),
            ...r,
            week_num: wk,
            match_index: idx
          });
        }
      }
    }

    const allPlayerIds = Array.from(
      new Set([
        ...Object.keys(accountsMap),
        ...overallStandings.map((r: any) => String(r.id || ''))
      ])
    ).filter((uid) => uid && !safeExcluded.has(uid));

    const vipKeys: BaseVipKey[] = [
      'UCL', 'UEL', 'UECL', 'UNL', 'ZTK',
      'LIGUE1', 'BUNDESLIGA', 'SERIEA', 'LALIGA', 'EPL', 'TFF1LIG', 'SUPERLIG'
    ];

    const buckets = {} as Record<BaseVipKey, Record<string, VipPlayerBucket>>;
    for (const vk of vipKeys) {
      buckets[vk] = {};
      for (const uid of allPlayerIds) {
        const sumFb = summaryRows.find((s: any) => String(s.user_id) === uid);
        buckets[vk][uid] = {
          id: uid,
          rawName: accountsMap[uid]?.name || sumFb?.oyuncu_adi || uid,
          favTeam: accountsMap[uid]?.favTeam || '',
          pts: 0,
          skor: 0,
          solo12: 0,
          liveAddPts: 0
        };
      }
    }

    // 1) Tescilli resmi bitmiş maçlar
    settledByKey.forEach((m, mKey) => {
      const bul = bulByKey[mKey];
      const homeTeam = String(m.home_team || bul?.homeTeam || '').trim();
      const awayTeam = String(m.away_team || bul?.awayTeam || '').trim();
      const effCat = String(
        (m.category && m.category !== 'GENEL' ? m.category : '') ||
          bul?.category ||
          m.category ||
          ''
      ).trim();

      const det = classifyTournamentMatch(effCat, homeTeam, awayTeam, m.pool_type);
      if (!det || !buckets[det]) return;

      const winners: string[] = (m.winner_ids || [])
        .map((x: any) => String(x).trim())
        .filter((id: string) => id && !safeExcluded.has(id));

      for (const uid of winners) {
        if (!buckets[det][uid]) {
          buckets[det][uid] = {
            id: uid,
            rawName: accountsMap[uid]?.name || uid,
            favTeam: accountsMap[uid]?.favTeam || '',
            pts: 0,
            skor: 0,
            solo12: 0,
            liveAddPts: 0
          };
        }
        const p = resolveOfficialPts(m, uid, winners.length);
        buckets[det][uid].pts += p;
        buckets[det][uid].skor += 1;
        if (p === 12) buckets[det][uid].solo12 += 1;
      }
    });

    // 2) Sahada canlı oynanan maçlar
    for (const bm of bulletinMatches) {
      const mKey = `${Number(bm.week_num)}-${Number(bm.id)}`;
      if (settledByKey.has(mKey)) continue;

      const uidStr = String(getUniqueMatchId(bm.week_num, bm.id));
      const lv = liveMap[uidStr];
      const off = officialMatchMap[uidStr];
      const lvSt = String(lv?.status || '');
      const isFin =
        off?.status === 'FINISHED' ||
        ['FINISHED', 'FT', 'AET', 'PEN', 'WAITING_APPROVAL'].includes(lvSt);
      const isLive = !isFin && ['LIVE', '1H', '2H', 'HT', 'ET', 'P'].includes(lvSt);
      if (!isLive && !isFin) continue;

      const hSc = lv?.home_score;
      const aSc = lv?.away_score;
      if (hSc === undefined || hSc === null || hSc === '-' || aSc === '-') continue;

      const det = classifyTournamentMatch(bm.category, bm.homeTeam, bm.awayTeam, off?.pool_type);
      if (!det || !buckets[det]) continue;

      const targetSc = `${hSc}-${aSc}`;
      const winners = allPlayerIds.filter(
        (uid) => predictionsMap[`${uid}-${bm.week_num}-${bm.id}`] === targetSc
      );
      if (winners.length === 0) continue;

      const splitPts = computeBarajSplitPts(
        winners,
        Number(bm.week_num),
        Number(bm.id),
        predBarajMap,
        barajMetaMap,
        effectiveNow
      );

      for (const uid of winners) {
        const p = splitPts[uid] ?? calcMatchPts(winners.length);
        buckets[det][uid].pts += p;
        buckets[det][uid].skor += 1;
        if (p === 12) buckets[det][uid].solo12 += 1;
        if (isLive) buckets[det][uid].liveAddPts += p;
      }
    }

    const result: Partial<Record<BaseVipKey, VipRankedRow[]>> = {};
    for (const vk of vipKeys) {
      result[vk] = Object.values(buckets[vk])
        .sort(
          (a, b) =>
            b.pts - a.pts ||
            b.skor - a.skor ||
            b.solo12 - a.solo12 ||
            a.rawName.localeCompare(b.rawName, 'tr')
        )
        .map((r, i) => ({ ...r, rank: i + 1 }));
    }

    return result;
  }, [
    isDesktopWeb,
    bulletinMatches,
    allFinOfficialRows,
    officialMatchMap,
    liveMap,
    predictionsMap,
    predBarajMap,
    barajMetaMap,
    accountsMap,
    overallStandings,
    summaryRows,
    safeExcluded,
    nowMs
  ]);

  const totalSlides = ETML_CAROUSEL_SLIDES.length;
  const activeSlide = ETML_CAROUSEL_SLIDES[((slideIdx % totalSlides) + totalSlides) % totalSlides];

  const activeRightTable = useMemo<RightTableData>(() => {
    if (activeSlide.key === 'MASTER') {
      return {
        col1Header: 'S',
        col2Header: 'B',
        mainHeader: 'PUAN',
        rows: masterSortedRows.map((r: any, i: number) => ({
          id: String(r.id),
          rank: i + 1,
          rawName: String(r.rawName || r.id),
          favTeam: String(r.favTeam || ''),
          col1: Number(r.skor || 0),
          col2: Number(r.bonus || 0) > 0 ? `+${r.bonus}` : '0',
          col2Green: Number(r.bonus || 0) > 0,
          mainVal: Number(r.master || 0),
          liveAdd: Number(r.liveAddPts || 0)
        }))
      };
    }

    if (activeSlide.key === 'TFF') {
      const sorted = [...overallStandings].sort(
        (a: any, b: any) =>
          Number(b.tff || 0) - Number(a.tff || 0) ||
          Number(b.tffSkor || 0) - Number(a.tffSkor || 0) ||
          String(a.rawName || '').localeCompare(String(b.rawName || ''), 'tr')
      );
      return {
        col1Header: 'M',
        col2Header: 'SKOR',
        mainHeader: 'PUAN',
        rows: sorted.map((r: any, i: number) => ({
          id: String(r.id),
          rank: i + 1,
          rawName: String(r.rawName || r.id),
          favTeam: String(r.favTeam || ''),
          col1: Number(r.master || 0),
          col2: Number(r.tffSkor || 0),
          col2Green: false,
          mainVal: Number(r.tff || 0),
          liveAdd: Number(r.liveAddTffPts || 0)
        }))
      };
    }

    if (activeSlide.key === 'DFO') {
      const sorted = [...overallStandings].sort(
        (a: any, b: any) =>
          Number(b.dfo || 0) - Number(a.dfo || 0) ||
          Number(b.dfoSkor || 0) - Number(a.dfoSkor || 0) ||
          String(a.rawName || '').localeCompare(String(b.rawName || ''), 'tr')
      );
      return {
        col1Header: 'M',
        col2Header: 'SKOR',
        mainHeader: 'PUAN',
        rows: sorted.map((r: any, i: number) => ({
          id: String(r.id),
          rank: i + 1,
          rawName: String(r.rawName || r.id),
          favTeam: String(r.favTeam || ''),
          col1: Number(r.master || 0),
          col2: Number(r.dfoSkor || 0),
          col2Green: false,
          mainVal: Number(r.dfo || 0),
          liveAdd: Number(r.liveAddDfoPts || 0)
        }))
      };
    }

    if (activeSlide.key === 'SKOR') {
      const sorted = [...overallStandings].sort(
        (a: any, b: any) =>
          Number(b.skor || 0) - Number(a.skor || 0) ||
          Number(b.master || 0) - Number(a.master || 0) ||
          String(a.rawName || '').localeCompare(String(b.rawName || ''), 'tr')
      );
      return {
        col1Header: 'FIFA',
        col2Header: 'TFF',
        mainHeader: 'SKOR',
        rows: sorted.map((r: any, i: number) => ({
          id: String(r.id),
          rank: i + 1,
          rawName: String(r.rawName || r.id),
          favTeam: String(r.favTeam || ''),
          col1: Number(r.dfoSkor || 0),
          col2: Number(r.tffSkor || 0),
          col2Green: false,
          mainVal: Number(r.skor || 0),
          liveAdd: Number(r.liveAddSkor || 0)
        }))
      };
    }

    const vipRows: VipRankedRow[] = vipTablesByKey[activeSlide.key as BaseVipKey] || [];
    return {
      col1Header: '12P',
      col2Header: 'SKOR',
      mainHeader: 'PUAN',
      rows: vipRows.map((r) => ({
        id: r.id,
        rank: r.rank,
        rawName: r.rawName,
        favTeam: r.favTeam,
        col1: r.solo12,
        col2: r.skor,
        col2Green: false,
        mainVal: r.pts,
        liveAdd: r.liveAddPts
      }))
    };
  }, [activeSlide, masterSortedRows, overallStandings, vipTablesByKey]);

  // =========================================================================
  // SOL SÜTUN HESAPLAMALARI: HAFTANIN EN'LERİ, SEZON REKORLARI VE SKOR ANALİZİ
  // =========================================================================
  const leftColumnAnalytics = useMemo<LeftColumnAnalyticsData | null>(() => {
    if (!isDesktopWeb) return null;

    const effectiveNow = nowMs > 0 ? nowMs : Date.now();
    const allPlayerIds = Object.keys(accountsMap).filter((id) => !safeExcluded.has(id));

    // 1) AKTİF HAFTANIN EN'LERİ
    const wkMatches = bulletinMatches.filter(
      (m: any) => Number(m.week_num) === Number(liveBulletinWeek)
    );
    const wkPtsByUid: Record<string, number> = {};
    const wkSkorByUid: Record<string, number> = {};
    const wkSolo12Hits: Array<{ uid: string; matchLabel: string }> = [];
    let bestCrowdMatch: CrowdMatchStat | null = null;
    let wkFinCount = 0;
    let wkLiveCount = 0;

    for (const uid of allPlayerIds) {
      wkPtsByUid[uid] = 0;
      wkSkorByUid[uid] = 0;
    }

    for (const m of wkMatches) {
      const uidStr = String(getUniqueMatchId(m.week_num, m.id));
      const off = officialMatchMap[uidStr];
      const lv = liveMap[uidStr];
      const lvSt = String(lv?.status || '');
      const isFin =
        off?.status === 'FINISHED' ||
        ['FINISHED', 'FT', 'AET', 'PEN', 'WAITING_APPROVAL'].includes(lvSt);
      const isLive = !isFin && ['LIVE', '1H', '2H', 'HT', 'ET', 'P'].includes(lvSt);

      if (isFin) wkFinCount += 1;
      else if (isLive) wkLiveCount += 1;

      let winners: string[] = [];
      let ptsByWinner: Record<string, number> = {};
      let scoreTxt = '';

      if (off?.status === 'FINISHED') {
        scoreTxt = `${off.home_score}-${off.away_score}`;
        winners = (off.winner_ids || [])
          .map((x: any) => String(x).trim())
          .filter((id: string) => id && !safeExcluded.has(id));
        for (const wId of winners) {
          ptsByWinner[wId] = resolveOfficialPts(off, wId, winners.length);
        }
      } else if (
        (isLive || isFin) &&
        lv?.home_score !== '-' &&
        lv?.away_score !== '-' &&
        lv?.home_score !== undefined
      ) {
        scoreTxt = `${lv.home_score}-${lv.away_score}`;
        winners = allPlayerIds.filter(
          (pid) => predictionsMap[`${pid}-${m.week_num}-${m.id}`] === scoreTxt
        );
        ptsByWinner = computeBarajSplitPts(
          winners,
          Number(m.week_num),
          Number(m.id),
          predBarajMap,
          barajMetaMap,
          effectiveNow
        );
      }

      if (winners.length > 0) {
        for (const wId of winners) {
          const p = ptsByWinner[wId] ?? calcMatchPts(winners.length);
          wkPtsByUid[wId] = (wkPtsByUid[wId] || 0) + p;
          wkSkorByUid[wId] = (wkSkorByUid[wId] || 0) + 1;
          if (p === 12) {
            wkSolo12Hits.push({
              uid: wId,
              matchLabel: `${m.homeTeam} ${scoreTxt} ${m.awayTeam}`
            });
          }
        }

        if (bestCrowdMatch === null || winners.length > bestCrowdMatch.count) {
          bestCrowdMatch = {
            label: `${m.homeTeam} - ${m.awayTeam}`,
            score: scoreTxt,
            count: winners.length
          };
        }
      }
    }

    const maxWkPts = Math.max(0, ...Object.values(wkPtsByUid));
    const wkPtsLeaders =
      maxWkPts > 0
        ? allPlayerIds
            .filter((uid) => wkPtsByUid[uid] === maxWkPts)
            .sort((a, b) => (wkSkorByUid[b] || 0) - (wkSkorByUid[a] || 0))
        : [];

    const maxWkSkor = Math.max(0, ...Object.values(wkSkorByUid));
    const wkSkorLeaders =
      maxWkSkor > 0
        ? allPlayerIds
            .filter((uid) => wkSkorByUid[uid] === maxWkSkor)
            .sort((a, b) => (wkPtsByUid[b] || 0) - (wkPtsByUid[a] || 0))
        : [];

    // 2) SEZONUN EN'LERİ (REKORLAR & KESKİN NİŞANCILAR)
    const solo12ByUid: Record<string, number> = {};
    const weekPlayerTotals: Record<string, SingleWeekRecord> = {};
    const hitScoreStats: Record<string, HitScoreStat> = {};

    const settledAll = new Map<string, any>();
    for (const r of allFinOfficialRows) {
      const wk = Number(r.week_num || 0);
      const idx = Number(r.match_index || (Number(r.id || 0) % 100));
      if (wk > 0 && idx > 0) settledAll.set(`${wk}-${idx}`, r);
    }
    for (const r of Object.values(officialMatchMap)) {
      if (r?.status === 'FINISHED') {
        const wk = Number(r.week_num || Math.floor(Number(r.id || 0) / 100));
        const idx = Number(r.match_index || (Number(r.id || 0) % 100));
        if (wk > 0 && idx > 0) {
          settledAll.set(`${wk}-${idx}`, { ...(settledAll.get(`${wk}-${idx}`) || {}), ...r });
        }
      }
    }

    settledAll.forEach((m) => {
      const wk = Number(m.week_num || 0);
      const winners: string[] = (m.winner_ids || [])
        .map((x: any) => String(x).trim())
        .filter((id: string) => id && !safeExcluded.has(id));

      if (
        m.home_score !== null &&
        m.home_score !== undefined &&
        m.away_score !== null &&
        m.away_score !== undefined &&
        String(m.home_score) !== '-' &&
        String(m.away_score) !== '-'
      ) {
        const scKey = `${m.home_score}-${m.away_score}`;
        if (!hitScoreStats[scKey]) {
          hitScoreStats[scKey] = { score: scKey, matchCount: 0, totalHits: 0 };
        }
        hitScoreStats[scKey].matchCount += 1;
        hitScoreStats[scKey].totalHits += winners.length;
      }

      for (const uid of winners) {
        const p = resolveOfficialPts(m, uid, winners.length);
        if (p === 12) {
          solo12ByUid[uid] = (solo12ByUid[uid] || 0) + 1;
        }
        if (wk > 0) {
          const wpKey = `${wk}::${uid}`;
          if (!weekPlayerTotals[wpKey]) {
            weekPlayerTotals[wpKey] = { wk, uid, pts: 0 };
          }
          weekPlayerTotals[wpKey].pts += p;
        }
      }
    });

    for (const wm of allOfficialWeeksMeta) {
      if (!wm?.is_completed || wm?.bonus_enabled === false) continue;
      const wk = Number(wm.week_num || 0);
      if (wk <= 0) continue;
      const pB =
        wm.puan_bonus !== null && wm.puan_bonus !== undefined ? Number(wm.puan_bonus) : 3;
      const sB =
        wm.skor_bonus !== null && wm.skor_bonus !== undefined ? Number(wm.skor_bonus) : 3;

      for (const rawId of wm.puan_lideri_ids || []) {
        const uid = String(rawId || '').trim();
        if (!uid || safeExcluded.has(uid)) continue;
        const k = `${wk}::${uid}`;
        if (!weekPlayerTotals[k]) weekPlayerTotals[k] = { wk, uid, pts: 0 };
        weekPlayerTotals[k].pts += pB;
      }
      for (const rawId of wm.skor_krali_ids || []) {
        const uid = String(rawId || '').trim();
        if (!uid || safeExcluded.has(uid)) continue;
        const k = `${wk}::${uid}`;
        if (!weekPlayerTotals[k]) weekPlayerTotals[k] = { wk, uid, pts: 0 };
        weekPlayerTotals[k].pts += sB;
      }
    }

    const masterLeader = masterSortedRows[0] || null;
    const skorKing =
      [...overallStandings].sort(
        (a: any, b: any) =>
          Number(b.skor || 0) - Number(a.skor || 0) ||
          Number(b.master || 0) - Number(a.master || 0)
      )[0] || null;
    const bonusKing =
      [...overallStandings]
        .filter((r: any) => Number(r.bonus || 0) > 0)
        .sort(
          (a: any, b: any) =>
            Number(b.bonus || 0) - Number(a.bonus || 0) ||
            Number(b.master || 0) - Number(a.master || 0)
        )[0] || null;

    let sniperUid = '';
    let sniperCount = 0;
    for (const [uid, cnt] of Object.entries(solo12ByUid)) {
      if (cnt > sniperCount) {
        sniperCount = cnt;
        sniperUid = uid;
      }
    }

    let bestSingleWeek: SingleWeekRecord | null = null;
    for (const entry of Object.values(weekPlayerTotals)) {
      if (bestSingleWeek === null || entry.pts > bestSingleWeek.pts) {
        bestSingleWeek = entry;
      }
    }

    // 3) EN ÇOK OYNANAN SKORLAR & EN ÇOK İSABET EDEN SKORLAR
    const playedWeekCounts: Record<string, number> = {};
    const playedAllCounts: Record<string, number> = {};
    let totalPlayedWeek = 0;
    let totalPlayedAll = 0;

    for (const [pKey, rawSc] of Object.entries(predictionsMap)) {
      const sc = String(rawSc || '').trim();
      if (!/^\d+-\d+$/.test(sc)) continue;
      const dashIdx = pKey.indexOf('-');
      const secondDashIdx = pKey.indexOf('-', dashIdx + 1);
      if (dashIdx === -1 || secondDashIdx === -1) continue;
      const uid = pKey.slice(0, dashIdx);
      if (safeExcluded.has(uid)) continue;
      const wk = Number(pKey.slice(dashIdx + 1, secondDashIdx));

      playedAllCounts[sc] = (playedAllCounts[sc] || 0) + 1;
      totalPlayedAll += 1;

      if (wk === Number(liveBulletinWeek)) {
        playedWeekCounts[sc] = (playedWeekCounts[sc] || 0) + 1;
        totalPlayedWeek += 1;
      }
    }

    const buildTopPlayed = (
      countsObj: Record<string, number>,
      total: number
    ): PlayedScoreStat[] =>
      Object.entries(countsObj)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([score, count]) => ({
          score,
          count,
          pct: total > 0 ? Math.round((count / total) * 1000) / 10 : 0
        }));

    const topPlayedWeek = buildTopPlayed(playedWeekCounts, totalPlayedWeek);
    const topPlayedAll = buildTopPlayed(playedAllCounts, totalPlayedAll);

    const topHitScores: HitScoreStat[] = Object.values(hitScoreStats)
      .filter((x) => x.totalHits > 0)
      .sort((a, b) => b.totalHits - a.totalHits || b.matchCount - a.matchCount)
      .slice(0, 6);

    return {
      wkFinCount,
      wkLiveCount,
      wkTotalCount: wkMatches.length || 24,
      maxWkPts,
      wkPtsLeaders,
      maxWkSkor,
      wkSkorLeaders,
      wkSolo12Hits,
      bestCrowdMatch,
      masterLeader,
      skorKing,
      bonusKing,
      sniperUid,
      sniperCount,
      bestSingleWeek,
      topPlayedWeek,
      topPlayedAll,
      totalPlayedWeek,
      totalPlayedAll,
      topHitScores
    };
  }, [
    isDesktopWeb,
    accountsMap,
    safeExcluded,
    bulletinMatches,
    liveBulletinWeek,
    officialMatchMap,
    liveMap,
    predictionsMap,
    predBarajMap,
    barajMetaMap,
    allFinOfficialRows,
    allOfficialWeeksMeta,
    masterSortedRows,
    overallStandings,
    nowMs
  ]);

  if (!isDesktopWeb) {
    return <>{children}</>;
  }

  const renderPlayerAvatar = (uid: string, cls = 'w-5 h-5') => {
    const fav = accountsMap[uid]?.favTeam || '';
    const logo = fav ? getClubLogoUrl(fav) : '';
    const nm = stripTrophies(accountsMap[uid]?.name || uid);
    if (logo) {
      return <img src={logo} alt="" className={`${cls} object-contain shrink-0`} loading="lazy" />;
    }
    return (
      <span
        className={`${cls} rounded-full ${ui.subBg} inline-flex items-center justify-center text-[9px] font-black ${ui.muted} shrink-0`}
      >
        {nm.slice(0, 2).toUpperCase()}
      </span>
    );
  };

  const getPlayerDisplayName = (uid: string, fallbackRaw?: string) => {
    const raw = accountsMap[uid]?.name || fallbackRaw || uid;
    return formatContestantName(raw, nameCaseMode);
  };

  const filteredContestantsForPicker = masterSortedRows.filter((r: any) => {
    if (!contestantQuery.trim()) return true;
    return normTr(r.rawName).includes(normTr(contestantQuery));
  });

  const activePlayedList: PlayedScoreStat[] =
    playedScope === 'WEEK' && (leftColumnAnalytics?.topPlayedWeek.length || 0) > 0
      ? leftColumnAnalytics!.topPlayedWeek
      : leftColumnAnalytics?.topPlayedAll || [];

  const maxPlayedBar = Math.max(1, ...activePlayedList.map((x) => x.count));
  const maxHitBar = Math.max(
    1,
    ...(leftColumnAnalytics?.topHitScores || []).map((x) => x.totalHits)
  );

  const topWkPtsUid = leftColumnAnalytics?.wkPtsLeaders[0] || '';
  const topWkSkorUid = leftColumnAnalytics?.wkSkorLeaders[0] || '';
  const firstSolo12 = leftColumnAnalytics?.wkSolo12Hits[0] || null;
  const bestCrowd = leftColumnAnalytics?.bestCrowdMatch || null;
  const mLeader = leftColumnAnalytics?.masterLeader || null;
  const sKing = leftColumnAnalytics?.skorKing || null;
  const bKing = leftColumnAnalytics?.bonusKing || null;
  const bestWkRec = leftColumnAnalytics?.bestSingleWeek || null;

  return (
    <div className="w-full lg:w-[min(1320px,calc(100vw-2rem))] lg:relative lg:left-1/2 lg:-translate-x-1/2">
      <div className="grid grid-cols-[252px_minmax(0,1fr)_312px] xl:grid-cols-[262px_minmax(0,1fr)_324px] gap-4 items-start">
        {/* ================================================================= */}
        {/* 1. SÜTUN (WEB SOL): ETML RAKİP RADARI, EN'LER VE SKOR İSTATİSTİĞİ */}
        {/* ================================================================= */}
        <aside className="sticky top-3 flex flex-col gap-3.5 max-h-[calc(100vh-1.5rem)] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-4">
          {/* KART 1: TAKİP ETTİĞİN YARIŞMACILAR */}
          <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden shrink-0`}>
            <div className={`px-3.5 py-2.5 border-b ${ui.divider} flex items-center justify-between`}>
              <span className="text-[12.5px] font-extrabold tracking-tight">
                Takip Ettiğin Yarışmacılar
              </span>
              <button
                type="button"
                onClick={() => setIsEditingContestants((v) => !v)}
                className={`text-[11px] font-bold cursor-pointer hover:underline ${ui.muted}`}
              >
                {isEditingContestants ? 'Bitti' : 'Düzenle'}
              </button>
            </div>

            <div className={`divide-y ${ui.divider}`}>
              {followedContestants.length === 0 ? (
                <div className={`px-3.5 py-3 text-[11.5px] ${ui.muted}`}>
                  Düzenle&apos;den takip etmek istediğiniz rakipleri seçebilirsiniz.
                </div>
              ) : (
                followedContestants.map((uid) => {
                  const row = masterSortedRows.find((r: any) => String(r.id) === uid);
                  if (!row) return null;
                  const isMe = uid === currentUserId;
                  const liveAdd = Number(row.liveAddPts || 0);

                  return (
                    <div
                      key={uid}
                      onClick={() => onOpenContestantDossier && onOpenContestantDossier(uid)}
                      className={`px-3.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors tabular-nums ${
                        isMe ? 'bg-[#00985f]/[0.08]' : ''
                      } ${ui.rowHover}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {renderPlayerAvatar(uid, 'w-5 h-5')}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-[12px] font-bold truncate leading-tight">
                              {formatContestantName(row.rawName, nameCaseMode)}
                            </span>
                            {renderChampionBadge && renderChampionBadge(row.rawName)}
                          </div>
                          <div className={`text-[10.5px] font-medium ${ui.muted}`}>
                            #{row.trueMasterRank} Master · {row.skor} Skor
                          </div>
                        </div>
                      </div>

                      {isEditingContestants ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFollowContestant(uid);
                          }}
                          className="text-xs text-rose-500 font-black px-1.5 cursor-pointer"
                        >
                          ✕
                        </button>
                      ) : (
                        <div className="flex items-center gap-1 shrink-0">
                          {liveAdd > 0 && (
                            <span className="px-1.5 py-[1px] rounded bg-[#00985f] text-white text-[10px] font-black">
                              +{liveAdd}
                            </span>
                          )}
                          <span className="text-[12px] font-extrabold">{row.master} P</span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {isEditingContestants && (
              <div className={`p-2.5 border-t ${ui.divider} flex flex-col gap-2`}>
                <input
                  type="text"
                  value={contestantQuery}
                  onChange={(e) => setContestantQuery(e.target.value)}
                  placeholder="54 yarışmacı içinde ara..."
                  className={`w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none ${ui.inputBg}`}
                />
                <div className="max-h-44 overflow-y-auto divide-y divide-black/5 dark:divide-white/5 tabular-nums">
                  {filteredContestantsForPicker.map((cand: any) => {
                    const cid = String(cand.id);
                    const added = followedContestants.includes(cid);
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => toggleFollowContestant(cid)}
                        className={`w-full px-2 py-1.5 flex items-center justify-between text-left text-xs rounded cursor-pointer ${ui.rowHover}`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {renderPlayerAvatar(cid, 'w-4 h-4')}
                          <span className="truncate font-semibold">
                            #{cand.trueMasterRank} {formatContestantName(cand.rawName, nameCaseMode)}
                          </span>
                        </span>
                        <span className={added ? 'text-amber-500 font-black' : ui.muted}>
                          {added ? '★' : '+'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* KART 2: HAFTANIN EN'LERİ */}
          {leftColumnAnalytics && (
            <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden shrink-0 tabular-nums`}>
              <div className={`px-3.5 py-2.5 border-b ${ui.divider} flex items-center justify-between`}>
                <span className="text-[12.5px] font-extrabold tracking-tight flex items-center gap-1.5">
                  <span>🔥</span>
                  <span>{liveBulletinWeek}. Haftanın En&apos;leri</span>
                </span>
                <span className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${ui.subBg} ${ui.muted}`}>
                  {leftColumnAnalytics.wkFinCount}/{leftColumnAnalytics.wkTotalCount} Maç
                </span>
              </div>

              <div className={`divide-y ${ui.divider} text-xs`}>
                <div
                  onClick={() =>
                    topWkPtsUid && onOpenContestantDossier && onOpenContestantDossier(topWkPtsUid)
                  }
                  className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                    topWkPtsUid ? `cursor-pointer ${ui.rowHover}` : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className={`text-[10px] font-bold uppercase tracking-wide ${ui.muted}`}>
                      Haftanın Puan Lideri
                    </div>
                    {topWkPtsUid ? (
                      <div className="mt-1 flex items-center gap-1.5 min-w-0">
                        {renderPlayerAvatar(topWkPtsUid, 'w-4 h-4')}
                        <span className="font-bold truncate">
                          {getPlayerDisplayName(topWkPtsUid)}
                        </span>
                        {leftColumnAnalytics.wkPtsLeaders.length > 1 && (
                          <span className={`text-[10px] font-bold ${ui.muted}`}>
                            (+{leftColumnAnalytics.wkPtsLeaders.length - 1})
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className={`mt-0.5 text-[11px] ${ui.muted}`}>Henüz puan oluşmadı</div>
                    )}
                  </div>
                  {leftColumnAnalytics.maxWkPts > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-[#00985f] text-white text-[11px] font-black shrink-0">
                      {leftColumnAnalytics.maxWkPts} P
                    </span>
                  )}
                </div>

                <div
                  onClick={() =>
                    topWkSkorUid && onOpenContestantDossier && onOpenContestantDossier(topWkSkorUid)
                  }
                  className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                    topWkSkorUid ? `cursor-pointer ${ui.rowHover}` : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className={`text-[10px] font-bold uppercase tracking-wide ${ui.muted}`}>
                      En Çok Maç Bilen
                    </div>
                    {topWkSkorUid ? (
                      <div className="mt-1 flex items-center gap-1.5 min-w-0">
                        {renderPlayerAvatar(topWkSkorUid, 'w-4 h-4')}
                        <span className="font-bold truncate">
                          {getPlayerDisplayName(topWkSkorUid)}
                        </span>
                        {leftColumnAnalytics.wkSkorLeaders.length > 1 && (
                          <span className={`text-[10px] font-bold ${ui.muted}`}>
                            (+{leftColumnAnalytics.wkSkorLeaders.length - 1})
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className={`mt-0.5 text-[11px] ${ui.muted}`}>Henüz tam isabet yok</div>
                    )}
                  </div>
                  {leftColumnAnalytics.maxWkSkor > 0 && (
                    <span className={`px-2 py-0.5 rounded-md font-black text-[11px] shrink-0 ${ui.subBg}`}>
                      {leftColumnAnalytics.maxWkSkor} Maç
                    </span>
                  )}
                </div>

                {firstSolo12 && (
                  <div
                    onClick={() =>
                      onOpenContestantDossier && onOpenContestantDossier(firstSolo12.uid)
                    }
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer ${ui.rowHover}`}
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-extrabold uppercase tracking-wide text-amber-500">
                        💎 Tek Bilen (12 Puan)
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 min-w-0">
                        {renderPlayerAvatar(firstSolo12.uid, 'w-4 h-4')}
                        <span className="font-bold truncate">
                          {getPlayerDisplayName(firstSolo12.uid)}
                        </span>
                      </div>
                      <div className={`text-[10px] truncate mt-0.5 ${ui.muted}`}>
                        {firstSolo12.matchLabel}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10.5px] font-black shrink-0">
                      +12 P
                    </span>
                  </div>
                )}

                {bestCrowd && (
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className={`text-[10px] font-bold uppercase tracking-wide ${ui.muted}`}>
                        En Çok Bilinen Maç ({bestCrowd.score})
                      </div>
                      <div className="mt-0.5 font-bold truncate text-[11.5px]">
                        {bestCrowd.label}
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-md text-[10.5px] font-extrabold shrink-0 ${ui.subBg}`}>
                      {bestCrowd.count} Kişi
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* KART 3: SEZONUN EN'LERİ (REKORLAR PANOSU) */}
          {leftColumnAnalytics && (
            <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden shrink-0 tabular-nums`}>
              <div className={`px-3.5 py-2.5 border-b ${ui.divider} flex items-center justify-between`}>
                <span className="text-[12.5px] font-extrabold tracking-tight flex items-center gap-1.5">
                  <span>🏆</span>
                  <span>Sezonun En&apos;leri</span>
                </span>
                <span className={`text-[10px] font-bold ${ui.muted}`}>Rekorlar</span>
              </div>

              <div className={`divide-y ${ui.divider} text-xs`}>
                {mLeader && (
                  <div
                    onClick={() =>
                      onOpenContestantDossier && onOpenContestantDossier(String(mLeader.id))
                    }
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer ${ui.rowHover}`}
                  >
                    <div className="min-w-0">
                      <div className={`text-[10px] font-bold ${ui.muted}`}>👑 En Çok Puan (Master)</div>
                      <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                        {renderPlayerAvatar(String(mLeader.id), 'w-4 h-4')}
                        <span className="font-bold truncate">
                          {formatContestantName(mLeader.rawName, nameCaseMode)}
                        </span>
                      </div>
                    </div>
                    <span className="font-black text-[12.5px] shrink-0">
                      {mLeader.master} P
                    </span>
                  </div>
                )}

                {sKing && (
                  <div
                    onClick={() =>
                      onOpenContestantDossier && onOpenContestantDossier(String(sKing.id))
                    }
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer ${ui.rowHover}`}
                  >
                    <div className="min-w-0">
                      <div className={`text-[10px] font-bold ${ui.muted}`}>⚽ En Çok Tam Skor</div>
                      <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                        {renderPlayerAvatar(String(sKing.id), 'w-4 h-4')}
                        <span className="font-bold truncate">
                          {formatContestantName(sKing.rawName, nameCaseMode)}
                        </span>
                      </div>
                    </div>
                    <span className="font-black text-[12px] text-[#00985f] shrink-0">
                      {sKing.skor} Skor
                    </span>
                  </div>
                )}

                {leftColumnAnalytics.sniperUid && leftColumnAnalytics.sniperCount > 0 && (
                  <div
                    onClick={() =>
                      onOpenContestantDossier &&
                      onOpenContestantDossier(leftColumnAnalytics.sniperUid)
                    }
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer ${ui.rowHover}`}
                  >
                    <div className="min-w-0">
                      <div className={`text-[10px] font-bold ${ui.muted}`}>
                        🎯 Keskin Nişancı (Tek 12P)
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                        {renderPlayerAvatar(leftColumnAnalytics.sniperUid, 'w-4 h-4')}
                        <span className="font-bold truncate">
                          {getPlayerDisplayName(leftColumnAnalytics.sniperUid)}
                        </span>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-500 font-black text-[11px] shrink-0">
                      {leftColumnAnalytics.sniperCount} Kez
                    </span>
                  </div>
                )}

                {bKing && (
                  <div
                    onClick={() =>
                      onOpenContestantDossier && onOpenContestantDossier(String(bKing.id))
                    }
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer ${ui.rowHover}`}
                  >
                    <div className="min-w-0">
                      <div className={`text-[10px] font-bold ${ui.muted}`}>🏅 Bonus Rekortmeni</div>
                      <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                        {renderPlayerAvatar(String(bKing.id), 'w-4 h-4')}
                        <span className="font-bold truncate">
                          {formatContestantName(bKing.rawName, nameCaseMode)}
                        </span>
                      </div>
                    </div>
                    <span className="font-black text-[12px] text-[#00985f] shrink-0">
                      +{bKing.bonus} P
                    </span>
                  </div>
                )}

                {bestWkRec && (
                  <div
                    onClick={() =>
                      onOpenContestantDossier && onOpenContestantDossier(bestWkRec.uid)
                    }
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer ${ui.rowHover}`}
                  >
                    <div className="min-w-0">
                      <div className={`text-[10px] font-bold ${ui.muted}`}>
                        🚀 Tek Hafta Rekoru ({bestWkRec.wk}.H)
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                        {renderPlayerAvatar(bestWkRec.uid, 'w-4 h-4')}
                        <span className="font-bold truncate">
                          {getPlayerDisplayName(bestWkRec.uid)}
                        </span>
                      </div>
                    </div>
                    <span className="font-black text-[12px] shrink-0">
                      {bestWkRec.pts} P
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* KART 4: SKOR İSTATİSTİKLERİ */}
          {leftColumnAnalytics && (
            <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden shrink-0 tabular-nums`}>
              <div className={`px-3.5 py-2.5 border-b ${ui.divider} flex items-center justify-between`}>
                <span className="text-[12.5px] font-extrabold tracking-tight">
                  Skor İstatistikleri
                </span>
                <div className={`inline-flex rounded-lg p-0.5 ${ui.subBg}`}>
                  <button
                    type="button"
                    onClick={() => setScoreStatTab('PLAYED')}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold cursor-pointer transition-colors ${
                      scoreStatTab === 'PLAYED' ? 'bg-[#00985f] text-white' : ui.muted
                    }`}
                  >
                    Oynanan
                  </button>
                  <button
                    type="button"
                    onClick={() => setScoreStatTab('HIT')}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold cursor-pointer transition-colors ${
                      scoreStatTab === 'HIT' ? 'bg-[#00985f] text-white' : ui.muted
                    }`}
                  >
                    İsabet Eden
                  </button>
                </div>
              </div>

              {scoreStatTab === 'PLAYED' ? (
                <div className="p-3 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className={`font-bold ${ui.muted}`}>En Çok Oynanan Skorlar</span>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPlayedScope('WEEK')}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                          playedScope === 'WEEK'
                            ? 'bg-[#00985f]/15 text-[#00985f]'
                            : ui.muted
                        }`}
                      >
                        {liveBulletinWeek}.H
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlayedScope('ALL')}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                          playedScope === 'ALL'
                            ? 'bg-[#00985f]/15 text-[#00985f]'
                            : ui.muted
                        }`}
                      >
                        Genel
                      </button>
                    </div>
                  </div>

                  {activePlayedList.length === 0 ? (
                    <div className={`py-4 text-center text-[11px] ${ui.muted}`}>
                      Henüz tahmin verisi bulunmuyor.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {activePlayedList.map((item, idx) => (
                        <div key={item.score} className="flex flex-col gap-1">
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2">
                              <span className={`text-[10.5px] font-bold w-3 ${ui.muted}`}>
                                {idx + 1}.
                              </span>
                              <span className={`px-2 py-0.5 rounded-md font-black text-[11.5px] ${ui.subBg}`}>
                                {item.score}
                              </span>
                            </div>
                            <span className="text-[11px] font-bold">
                              {item.count} kez{' '}
                              <span className={ui.muted}>(%{item.pct})</span>
                            </span>
                          </div>
                          <div className={`w-full h-1.5 rounded-full ${ui.subBg} overflow-hidden`}>
                            <div
                              style={{
                                width: `${Math.max(8, Math.round((item.count / maxPlayedBar) * 100))}%`
                              }}
                              className="h-full rounded-full bg-[#00985f]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3 flex flex-col gap-2.5">
                  <div className={`text-[10.5px] font-bold ${ui.muted}`}>
                    Sezonda En Çok İsabet Ettirilen Skorlar
                  </div>

                  {leftColumnAnalytics.topHitScores.length === 0 ? (
                    <div className={`py-4 text-center text-[11px] ${ui.muted}`}>
                      Sezon arşiv verisi hazırlanıyor...
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {leftColumnAnalytics.topHitScores.map((item, idx) => (
                        <div key={item.score} className="flex flex-col gap-1">
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2">
                              <span className={`text-[10.5px] font-bold w-3 ${ui.muted}`}>
                                {idx + 1}.
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-[#00985f]/15 text-[#00985f] font-black text-[11.5px]">
                                {item.score}
                              </span>
                            </div>
                            <span className="text-[11px] font-bold">
                              {item.totalHits} isabet{' '}
                              <span className={ui.muted}>({item.matchCount} maç)</span>
                            </span>
                          </div>
                          <div className={`w-full h-1.5 rounded-full ${ui.subBg} overflow-hidden`}>
                            <div
                              style={{
                                width: `${Math.max(8, Math.round((item.totalHits / maxHitBar) * 100))}%`
                              }}
                              className="h-full rounded-full bg-amber-500"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* KART 5: DÜNYA LİGLERİ KISAYOLU */}
          <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden shrink-0`}>
            <button
              type="button"
              onClick={() => setIsWorldShortcutOpen((v) => !v)}
              className={`w-full px-3.5 py-2.5 flex items-center justify-between text-left cursor-pointer ${ui.rowHover}`}
            >
              <span className="text-[12px] font-extrabold tracking-tight">
                🌍 Dünya Ligleri Kısayolu
              </span>
              <span className={`text-[10.5px] ${ui.muted}`}>
                {isWorldShortcutOpen ? '▲' : '▼'}
              </span>
            </button>

            {isWorldShortcutOpen && (
              <div className={`py-1 border-t ${ui.divider}`}>
                {WORLD_LEAGUE_SHORTCUTS.map((lg) => (
                  <button
                    key={lg.menuKey}
                    type="button"
                    onClick={() => onNavigateLeague(lg.apiId, lg.menuKey)}
                    className={`w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer ${ui.rowHover}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={
                          isLight
                            ? `https://images.fotmob.com/image_resources/logo/leaguelogo/${lg.fmId}.png`
                            : `https://images.fotmob.com/image_resources/logo/leaguelogo/dark/${lg.fmId}.png`
                        }
                        alt=""
                        className="w-4 h-4 object-contain shrink-0"
                        loading="lazy"
                      />
                      <span className="text-xs font-semibold truncate">{lg.name}</span>
                    </div>
                    <span className={`text-xs ${ui.muted}`}>›</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* ================================================================= */}
        {/* 2. SÜTUN (ORTA): CANLI MAÇ AKIŞI VE HAFTALIK BÜLTEN                */}
        {/* ================================================================= */}
        <div className="min-w-0 flex flex-col gap-3">{children}</div>

        {/* ================================================================= */}
        {/* 3. SÜTUN (WEB SAĞ): 360° DÖNEN ETML YARIŞMACI KLASMAN VİTRİNİ     */}
        {/* ================================================================= */}
        <aside className="sticky top-3">
          <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
            <div className={`px-3.5 py-2.5 border-b ${ui.divider} flex items-center justify-between gap-2`}>
              <button
                type="button"
                onClick={() =>
                  setSlideIdx((prev) => (prev - 1 + totalSlides) % totalSlides)
                }
                className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-black cursor-pointer transition-transform active:scale-90 ${ui.subBg}`}
                title="Önceki Klasman (360° Döngü)"
              >
                ‹
              </button>

              <button
                type="button"
                onClick={() => setIsSlidePickerOpen((v) => !v)}
                title="Klasman Listesini Aç / Kapat"
                className="flex items-center gap-1.5 cursor-pointer"
              >
                <div className="flex items-center gap-1">
                  {ETML_CAROUSEL_SLIDES.slice(0, 8).map((sl, idx) => {
                    const isAct = sl.key === activeSlide.key;
                    return (
                      <span
                        key={sl.key}
                        className={`h-1.5 rounded-full transition-all ${
                          isAct
                            ? 'w-4 bg-[#00985f]'
                            : idx < 4
                            ? 'w-1.5 bg-amber-500/45'
                            : 'w-1.5 bg-slate-500/35'
                        }`}
                      />
                    );
                  })}
                </div>
                <span className={`text-[10.5px] font-extrabold tabular-nums ${ui.muted}`}>
                  {((slideIdx % totalSlides) + totalSlides) % totalSlides + 1}/{totalSlides} ▾
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSlideIdx((prev) => (prev + 1) % totalSlides)}
                className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-black cursor-pointer transition-transform active:scale-90 ${ui.subBg}`}
                title="Sonraki Klasman (360° Döngü)"
              >
                ›
              </button>
            </div>

            {isSlidePickerOpen && (
              <div className={`p-2.5 border-b ${ui.divider} ${ui.subBg} grid grid-cols-2 gap-1 max-h-64 overflow-y-auto`}>
                {ETML_CAROUSEL_SLIDES.map((sl, idx) => {
                  const active = sl.key === activeSlide.key;
                  return (
                    <button
                      key={sl.key}
                      type="button"
                      onClick={() => {
                        setSlideIdx(idx);
                        setIsSlidePickerOpen(false);
                      }}
                      className={`px-2 py-1.5 rounded-xl text-left text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#00985f] text-white'
                          : `${ui.cardBg} hover:brightness-95`
                      }`}
                    >
                      <SlideEmblem slide={sl} isLight={active ? false : isLight} size="sm" />
                      <span className="truncate">{sl.title.replace(/^ETML\s+/, '')}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                onNavigateEtmlStandings && onNavigateEtmlStandings(activeSlide.key)
              }
              className={`w-full px-4 py-3 border-b ${ui.divider} flex items-center justify-between gap-2.5 text-left cursor-pointer group ${ui.rowHover}`}
            >
              <div className="min-w-0">
                <div className="text-[14px] font-extrabold tracking-tight truncate group-hover:text-[#00985f] transition-colors">
                  {activeSlide.title}
                </div>
                <div className={`text-[11px] font-medium ${ui.muted}`}>
                  {activeSlide.subtitle}
                </div>
              </div>
              <SlideEmblem slide={activeSlide} isLight={isLight} size="lg" />
            </button>

            {activeRightTable.rows.length === 0 ? (
              <div className={`py-10 px-4 text-center text-xs ${ui.muted}`}>
                Klasman verileri yükleniyor...
              </div>
            ) : (
              <div className="max-h-[700px] overflow-y-auto">
                <table className="w-full text-left border-collapse tabular-nums">
                  <thead>
                    <tr className={`border-b ${ui.divider} text-[10.5px] font-extrabold ${ui.muted}`}>
                      <th className="py-2 pl-2.5 pr-1 w-7 text-center">#</th>
                      <th className="py-2 px-1.5">Yarışmacı</th>
                      <th className="py-2 px-1 w-8 text-center">{activeRightTable.col1Header}</th>
                      <th className="py-2 px-1 w-9 text-center">{activeRightTable.col2Header}</th>
                      <th className={`py-2 pl-1 pr-2.5 w-11 text-right ${ui.ptsCell}`}>
                        {activeRightTable.mainHeader}
                      </th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${ui.divider} text-[12px]`}>
                    {activeRightTable.rows.map((row) => {
                      const barColor =
                        row.rank === 1
                          ? '#eab308'
                          : row.rank <= 4
                          ? '#00985f'
                          : row.rank <= 8
                          ? '#3b82f6'
                          : '';
                      const isMe = row.id === currentUserId;
                      const crest = row.favTeam ? getClubLogoUrl(row.favTeam) : '';

                      return (
                        <tr
                          key={`${activeSlide.key}-${row.id}`}
                          onClick={() =>
                            onOpenContestantDossier && onOpenContestantDossier(row.id)
                          }
                          className={`cursor-pointer transition-colors ${
                            isMe ? 'bg-[#00985f]/[0.09]' : ''
                          } ${ui.rowHover}`}
                        >
                          <td className="py-2 pl-2.5 pr-1 text-center relative font-bold text-[11.5px]">
                            {barColor && (
                              <span
                                style={{ backgroundColor: barColor }}
                                className="absolute left-0 top-1 bottom-1 w-[3px] rounded-r"
                              />
                            )}
                            <span>{row.rank}</span>
                          </td>

                          <td className="py-2 px-1.5">
                            <div className="flex items-center justify-between gap-1 min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {crest ? (
                                  <img
                                    src={crest}
                                    alt=""
                                    className="w-4 h-4 object-contain shrink-0"
                                    loading="lazy"
                                  />
                                ) : (
                                  <span
                                    className={`w-4 h-4 rounded-full ${ui.subBg} inline-flex items-center justify-center text-[8px] font-black ${ui.muted} shrink-0`}
                                  >
                                    {stripTrophies(row.rawName).slice(0, 2)}
                                  </span>
                                )}
                                <span className="font-semibold truncate max-w-[122px]">
                                  {formatContestantName(row.rawName, nameCaseMode)}
                                </span>
                                {renderChampionBadge && renderChampionBadge(row.rawName)}
                              </div>

                              {row.liveAdd > 0 && (
                                <span className="shrink-0 px-1 py-[1px] rounded bg-[#00985f] text-white text-[9.5px] font-black leading-tight">
                                  +{row.liveAdd}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className={`py-2 px-1 text-center font-medium ${ui.muted}`}>
                            {row.col1}
                          </td>
                          <td
                            className={`py-2 px-1 text-center font-semibold ${
                              row.col2Green ? 'text-[#00985f]' : ui.muted
                            }`}
                          >
                            {row.col2}
                          </td>
                          <td className={`py-2 pl-1 pr-2.5 text-right font-black ${ui.ptsCell}`}>
                            {row.mainVal}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}