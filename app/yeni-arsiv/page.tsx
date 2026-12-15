'use client';
import { isStrictTffMatch } from '@/utils/tffDetector';
import PlayerSeasonDossierModal from '@/components/PlayerSeasonDossierModal';
import React, { useState, useEffect, useMemo, useRef, useId } from 'react';
import { supabase } from '@/utils/supabase';
import {
  TEST_ACCOUNTS,
  getEliteTheme,
  getMatchTimeMs,
  getUniqueMatchId
} from '@/utils/themeEngine';
import {
  getClubLogoUrl,
  isNationalTeamName,
  refreshCustomClubsCache
} from '@/components/FavoriteTeamSelector';
import {
  PORTAL_SESSION_EVENT,
  readPortalSession
} from '@/components/PortalAuthGate';

const EXCLUDED_IDS = new Set(['mankoman', '262829']);
const PREMIER_VIP_USER_ID = '262728';
const SEALED_MATCHES_CACHE_KEY = 'etml_sealed_matches_w1_40_v4';
const SEALED_WEEKS_CACHE_KEY = 'etml_sealed_weeks_v4';
const SEALED_CACHE_TS_KEY = 'etml_sealed_cache_ts_v4';
const SEALED_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

const stripTrophies = (s: string) =>
  (s || '')
    .replace(/(🏆|🇹🇷)+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeTrName = (s: string) =>
  stripTrophies(s)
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

const REMOVED_COMPETITOR_NAMES = new Set([
  'CEMALETTIN BELLI',
  '262829',
  'SEMSETTIN DUGER',
  'MUHAMMET ASLANOGLU',
  'MUHAMMED ASLANER',
  'SAHIN GEZGINCI',
  'MESUT ARSLAN',
  'MUSTAFA TUCI',
  'MUSTAFA DUCI',
  'EYUP ORETMEN',
  'EYUP OGRETMEN',
  'MUZAFFER KESKIN'
]);

Object.keys(TEST_ACCOUNTS).forEach((uid) => {
  const nm = normalizeTrName(TEST_ACCOUNTS[uid]?.name || '');
  if (REMOVED_COMPETITOR_NAMES.has(nm) || REMOVED_COMPETITOR_NAMES.has(normalizeTrName(uid))) {
    EXCLUDED_IDS.add(uid);
    delete (TEST_ACCOUNTS as any)[uid];
  }
});

// ============================================================================
// ÖNDER ASLAN (262728) ÖZEL LİG & UEFA KUPALARI LABORATUVARI (7 LİG + 5 UEFA)
// ============================================================================
type BaseVipLeagueKey =
  | 'EPL'
  | 'LALIGA'
  | 'SERIEA'
  | 'BUNDESLIGA'
  | 'LIGUE1'
  | 'SUPERLIG'
  | 'TFF1LIG'
  | 'ZTK'
  | 'UCL'
  | 'UEL'
  | 'UECL'
  | 'UNL';

type VipLeagueKey = BaseVipLeagueKey | 'UEFA_MASTER' | 'ALL_LEADERS';

interface VipLeagueMeta {
  key: VipLeagueKey;
  group: 'DOMESTIC' | 'UEFA';
  shortLabel: string;
  fullTitle: string;
  icon: string;
  headerGradCls: string;
  pillActiveCls: string;
  colHeaderBgCls: string;
  colCellBgCls: string;
  accentTextCls: string;
}

const VIP_LEAGUES: VipLeagueMeta[] = [
  // ÖZEL VİTRİN: TÜM KATEGORİ VE TURNUVA LİDERLERİ TABLOSU (DÜZ LACİVERT & BEYAZ)
  {
    key: 'ALL_LEADERS',
    group: 'UEFA',
    shortLabel: 'TÜM LİDERLER',
    fullTitle: 'TÜM KATEGORİ & TURNUVA LİDERLERİ',
    icon: '🏆',
    headerGradCls: 'from-[#0b193d] via-[#08122e] to-[#050b1c]',
    pillActiveCls: 'bg-white text-[#071126] border-white shadow-sm',
    colHeaderBgCls: 'from-[#102352] to-[#091536] border-white/20 text-white',
    colCellBgCls: 'bg-[#0b1a3d] border-white/15 text-white',
    accentTextCls: 'text-slate-200'
  },
  // 1. GRUP: 5 BÜYÜK AVRUPA LİGİ + SÜPER LİG + TFF 1. LİG + TÜRKİYE KUPASI
  {
    key: 'EPL',
    group: 'DOMESTIC',
    shortLabel: 'PREMIER LİG',
    fullTitle: 'İNGİLTERE PREMIER LİG PUAN DURUMU',
    icon: '🦁',
    headerGradCls: 'from-[#2b0430] via-[#1b0836] to-[#062925]',
    pillActiveCls: 'bg-emerald-500 text-slate-950 border-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.45)]',
    colHeaderBgCls: 'from-[#38003c] to-[#1f0324] border-emerald-400/50 text-emerald-300',
    colCellBgCls: 'bg-[#240429]/80 border-emerald-400/35 text-emerald-300',
    accentTextCls: 'text-emerald-300'
  },
  {
    key: 'LALIGA',
    group: 'DOMESTIC',
    shortLabel: 'LA LIGA',
    fullTitle: 'İSPANYA LA LIGA PUAN DURUMU',
    icon: '🇪🇸',
    headerGradCls: 'from-[#3d0c11] via-[#260b1c] to-[#121026]',
    pillActiveCls: 'bg-orange-500 text-slate-950 border-amber-200 shadow-[0_0_12px_rgba(249,115,22,0.45)]',
    colHeaderBgCls: 'from-[#5c1118] to-[#2e080c] border-orange-400/50 text-amber-200',
    colCellBgCls: 'bg-[#360a10]/80 border-orange-400/35 text-amber-300',
    accentTextCls: 'text-amber-300'
  },
  {
    key: 'SERIEA',
    group: 'DOMESTIC',
    shortLabel: 'SERIE A',
    fullTitle: 'İTALYA SERIE A PUAN DURUMU',
    icon: '🇮🇹',
    headerGradCls: 'from-[#06244f] via-[#071938] to-[#052424]',
    pillActiveCls: 'bg-sky-400 text-slate-950 border-sky-100 shadow-[0_0_12px_rgba(56,189,248,0.45)]',
    colHeaderBgCls: 'from-[#0a3678] to-[#061f47] border-sky-400/50 text-sky-200',
    colCellBgCls: 'bg-[#082654]/80 border-sky-400/35 text-sky-200',
    accentTextCls: 'text-sky-300'
  },
  {
    key: 'BUNDESLIGA',
    group: 'DOMESTIC',
    shortLabel: 'BUNDESLIGA',
    fullTitle: 'ALMANYA BUNDESLIGA PUAN DURUMU',
    icon: '🇩🇪',
    headerGradCls: 'from-[#45060c] via-[#260812] to-[#120d1c]',
    pillActiveCls: 'bg-red-500 text-white border-red-200 shadow-[0_0_12px_rgba(239,68,68,0.45)]',
    colHeaderBgCls: 'from-[#6b0913] to-[#38040a] border-red-400/50 text-red-100',
    colCellBgCls: 'bg-[#42060c]/80 border-red-400/35 text-red-200',
    accentTextCls: 'text-red-300'
  },
  {
    key: 'LIGUE1',
    group: 'DOMESTIC',
    shortLabel: 'LIGUE 1',
    fullTitle: 'FRANSA LIGUE 1 PUAN DURUMU',
    icon: '🇫🇷',
    headerGradCls: 'from-[#0c1d4d] via-[#091536] to-[#1b2909]',
    pillActiveCls: 'bg-lime-400 text-slate-950 border-lime-100 shadow-[0_0_12px_rgba(163,230,53,0.45)]',
    colHeaderBgCls: 'from-[#132c73] to-[#0a1842] border-lime-400/50 text-lime-300',
    colCellBgCls: 'bg-[#0d2054]/80 border-lime-400/35 text-lime-300',
    accentTextCls: 'text-lime-300'
  },
  {
    key: 'SUPERLIG',
    group: 'DOMESTIC',
    shortLabel: 'SÜPER LİG',
    fullTitle: 'TÜRKİYE SÜPER LİG PUAN DURUMU',
    icon: '🇹🇷',
    headerGradCls: 'from-[#4c0514] via-[#2d040e] to-[#14050a]',
    pillActiveCls: 'bg-rose-600 text-white border-rose-200 shadow-[0_0_12px_rgba(225,29,72,0.5)]',
    colHeaderBgCls: 'from-[#73081e] to-[#3d0410] border-rose-400/60 text-rose-100',
    colCellBgCls: 'bg-[#4a0513]/85 border-rose-400/40 text-rose-200',
    accentTextCls: 'text-rose-300'
  },
  {
    key: 'TFF1LIG',
    group: 'DOMESTIC',
    shortLabel: 'TFF 1. LİG',
    fullTitle: 'TÜRKİYE TFF 1. LİG PUAN DURUMU',
    icon: '🇹🇷',
    headerGradCls: 'from-[#3b1506] via-[#260d06] to-[#140806]',
    pillActiveCls: 'bg-amber-400 text-slate-950 border-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.45)]',
    colHeaderBgCls: 'from-[#61230a] to-[#361205] border-amber-400/60 text-amber-200',
    colCellBgCls: 'bg-[#401707]/85 border-amber-400/40 text-amber-300',
    accentTextCls: 'text-amber-300'
  },
  {
    key: 'ZTK',
    group: 'DOMESTIC',
    shortLabel: 'TÜRKİYE KUPASI',
    fullTitle: 'ZİRAAT TÜRKİYE KUPASI PUAN DURUMU',
    icon: '🏆',
    headerGradCls: 'from-[#540610] via-[#30040a] to-[#170306]',
    pillActiveCls: 'bg-red-600 text-white border-amber-200 shadow-[0_0_14px_rgba(220,38,38,0.55)]',
    colHeaderBgCls: 'from-[#7a0918] to-[#42040d] border-amber-400/60 text-amber-100',
    colCellBgCls: 'bg-[#4d0610]/85 border-amber-400/40 text-amber-200',
    accentTextCls: 'text-amber-300'
  },

  // 2. GRUP: ŞAMPİYONLAR LİGİ + AVRUPA LİGİ + KONFERANS LİGİ + UEFA MASTER + ULUSLAR LİGİ
  {
    key: 'UCL',
    group: 'UEFA',
    shortLabel: 'ŞAMPİYONLAR LİGİ',
    fullTitle: 'UEFA ŞAMPİYONLAR LİGİ PUAN DURUMU',
    icon: '⭐',
    headerGradCls: 'from-[#0d184f] via-[#091036] to-[#04081c]',
    pillActiveCls: 'bg-indigo-500 text-white border-indigo-200 shadow-[0_0_14px_rgba(99,102,241,0.55)]',
    colHeaderBgCls: 'from-[#1a2980] to-[#0d1647] border-indigo-400/60 text-indigo-100',
    colCellBgCls: 'bg-[#111c59]/85 border-indigo-400/40 text-indigo-200',
    accentTextCls: 'text-indigo-300'
  },
  {
    key: 'UEL',
    group: 'UEFA',
    shortLabel: 'AVRUPA LİGİ',
    fullTitle: 'UEFA AVRUPA LİGİ PUAN DURUMU',
    icon: '🟠',
    headerGradCls: 'from-[#4a1d05] via-[#2b1003] to-[#120702]',
    pillActiveCls: 'bg-orange-500 text-slate-950 border-orange-200 shadow-[0_0_14px_rgba(249,115,22,0.5)]',
    colHeaderBgCls: 'from-[#6e2a07] to-[#3b1604] border-orange-400/60 text-orange-100',
    colCellBgCls: 'bg-[#451a05]/85 border-orange-400/40 text-orange-300',
    accentTextCls: 'text-orange-300'
  },
  {
    key: 'UECL',
    group: 'UEFA',
    shortLabel: 'KONFERANS LİGİ',
    fullTitle: 'UEFA KONFERANS LİGİ PUAN DURUMU',
    icon: '🟢',
    headerGradCls: 'from-[#053b25] via-[#042417] to-[#02120b]',
    pillActiveCls: 'bg-emerald-500 text-slate-950 border-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.5)]',
    colHeaderBgCls: 'from-[#065f3c] to-[#043320] border-emerald-400/60 text-emerald-100',
    colCellBgCls: 'bg-[#054229]/85 border-emerald-400/40 text-emerald-300',
    accentTextCls: 'text-emerald-300'
  },
  {
    key: 'UEFA_MASTER',
    group: 'UEFA',
    shortLabel: 'UEFA MASTER',
    fullTitle: 'UEFA KULÜPLER MASTER (ŞL + AL + KL) PUAN DURUMU',
    icon: '🏆',
    headerGradCls: 'from-[#422c06] via-[#101e4a] to-[#062b1f]',
    pillActiveCls: 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-slate-950 border-white shadow-[0_0_16px_rgba(251,191,36,0.6)]',
    colHeaderBgCls: 'from-[#15368a] to-[#0e2460] border-amber-400/70 text-amber-200',
    colCellBgCls: 'bg-[#102a6b]/85 border-amber-400/45 text-amber-200',
    accentTextCls: 'text-amber-300'
  },
  {
    key: 'UNL',
    group: 'UEFA',
    shortLabel: 'ULUSLAR LİGİ',
    fullTitle: 'AVRUPA ULUSLAR LİGİ PUAN DURUMU',
    icon: '🌐',
    headerGradCls: 'from-[#082f49] via-[#1e163b] to-[#061826]',
    pillActiveCls: 'bg-cyan-400 text-slate-950 border-cyan-100 shadow-[0_0_14px_rgba(34,211,238,0.5)]',
    colHeaderBgCls: 'from-[#0e4f75] to-[#082c42] border-cyan-400/60 text-cyan-100',
    colCellBgCls: 'bg-[#0a3854]/85 border-cyan-400/40 text-cyan-200',
    accentTextCls: 'text-cyan-300'
  }
];

type DomesticClubLeagueKey =
  | 'EPL'
  | 'LALIGA'
  | 'SERIEA'
  | 'BUNDESLIGA'
  | 'LIGUE1'
  | 'SUPERLIG'
  | 'TFF1LIG';

const CLUB_PATTERNS_BY_LEAGUE: Record<DomesticClubLeagueKey, RegExp[]> = {
  EPL: [
    /\bARSENAL\b/,
    /\bASTON VILLA\b/,
    /\bBOURNEMOUTH\b/,
    /\bBRENTFORD\b/,
    /\bBRIGHTON\b/,
    /\bBURNLEY\b/,
    /\bCHELSEA\b/,
    /\bCOVENTRY\b/,
    /\bCRYSTAL PALACE\b/,
    /\bEVERTON\b/,
    /\bFULHAM\b/,
    /\bHULL\b/,
    /\bIPSWICH\b/,
    /\bLEEDS\b/,
    /\bLEICESTER\b/,
    /\bLIVERPOOL\b/,
    /\bLUTON\b/,
    /\bMANCHESTER CITY\b|\bMAN CITY\b|\bM CITY\b/,
    /\bMANCHESTER UNITED\b|\bMANCHESTER UTD\b|\bMAN UNITED\b|\bMAN UTD\b|\bM UNITED\b/,
    /\bNEWCASTLE\b/,
    /\bNOTTINGHAM\b|\bNOTTM FOREST\b/,
    /\bSHEFFIELD UNITED\b|\bSHEFFIELD UTD\b/,
    /\bSOUTHAMPTON\b/,
    /\bSUNDERLAND\b/,
    /\bTOTTENHAM\b|\bSPURS\b/,
    /\bWEST HAM\b/,
    /\bWOLVERHAMPTON\b|\bWOLVES\b/
  ],
  LALIGA: [
    /\bALAVES\b/,
    /\bATHLETIC BILBAO\b|\bATHLETIC CLUB\b|\bATH BILBAO\b/,
    /\bATLETICO MADRID\b|\bATL MADRID\b/,
    /\bBARCELONA\b/,
    /\bCELTA\b/,
    /\bDEPORTIVO\b|\bLA CORUNA\b/,
    /\bELCHE\b/,
    /\bESPANYOL\b/,
    /\bGETAFE\b/,
    /\bGIRONA\b/,
    /\bLAS PALMAS\b/,
    /\bLEGANES\b/,
    /\bLEVANTE\b/,
    /\bMALAGA\b/,
    /\bMALLORCA\b/,
    /\bOSASUNA\b/,
    /\bOVIEDO\b/,
    /\bRACING SANTANDER\b|\bSANTANDER\b/,
    /\bRAYO VALLECANO\b|\bVALLECANO\b/,
    /\bREAL BETIS\b|\bBETIS\b/,
    /\bREAL MADRID\b|\bR MADRID\b/,
    /\bREAL SOCIEDAD\b|\bR SOCIEDAD\b/,
    /\bSEVILLA\b/,
    /\bVALENCIA\b/,
    /\bVALLADOLID\b/,
    /\bVILLARREAL\b/
  ],
  SERIEA: [
    /\bATALANTA\b/,
    /\bBOLOGNA\b/,
    /\bCAGLIARI\b/,
    /\bCOMO\b/,
    /\bCREMONESE\b/,
    /\bEMPOLI\b/,
    /\bFIORENTINA\b/,
    /\bFROSINONE\b/,
    /\bGENOA\b/,
    /\bHELLAS VERONA\b|\bVERONA\b/,
    /\bINTER\b|\bINTERNAZIONALE\b/,
    /\bJUVENTUS\b/,
    /\bLAZIO\b/,
    /\bLECCE\b/,
    /\bAC MILAN\b|\bMILAN\b/,
    /\bMONZA\b/,
    /\bNAPOLI\b/,
    /\bPARMA\b/,
    /\bPISA\b/,
    /\bAS ROMA\b|\bROMA\b/,
    /\bSALERNITANA\b/,
    /\bSASSUOLO\b/,
    /\bTORINO\b/,
    /\bUDINESE\b/,
    /\bVENEZIA\b/
  ],
  BUNDESLIGA: [
    /\bAUGSBURG\b/,
    /\bBAYER LEVERKUSEN\b|\bLEVERKUSEN\b|\bBAYER 04\b/,
    /\bBAYERN\b/,
    /\bBOCHUM\b/,
    /\bDARMSTADT\b/,
    /\bDORTMUND\b|\bBVB\b/,
    /\bEINTRACHT FRANKFURT\b|\bE FRANKFURT\b|\bFRANKFURT\b/,
    /\bELVERSBERG\b/,
    /\bFREIBURG\b/,
    /\bHAMBURG\b|\bHAMBURGER\b|\bHSV\b/,
    /\bHEIDENHEIM\b/,
    /\bHOFFENHEIM\b/,
    /\bHOLSTEIN KIEL\b|\bKIEL\b/,
    /\bKOLN\b|\bCOLOGNE\b/,
    /\bLEIPZIG\b/,
    /\bMAINZ\b/,
    /\bMONCHENGLADBACH\b|\bGLADBACH\b|\bM GLADBACH\b/,
    /\bPADERBORN\b/,
    /\bSCHALKE\b/,
    /\bST PAULI\b|\bPAULI\b/,
    /\bSTUTTGART\b/,
    /\bUNION BERLIN\b|\bU BERLIN\b/,
    /\bWERDER BREMEN\b|\bW BREMEN\b|\bBREMEN\b/,
    /\bWOLFSBURG\b/
  ],
  LIGUE1: [
    /\bANGERS\b/,
    /\bAUXERRE\b/,
    /\bBREST\b/,
    /\bCLERMONT\b/,
    /\bLE HAVRE\b|\bHAVRE\b/,
    /\bLE MANS\b/,
    /\bLENS\b/,
    /\bLILLE\b|\bLOSC\b/,
    /\bLORIENT\b/,
    /\bLYON\b|\bOLYMPIQUE LYON\b/,
    /\bMARSEILLE\b|\bMARSILYA\b/,
    /\bMETZ\b/,
    /\bMONACO\b/,
    /\bMONTPELLIER\b/,
    /\bNANTES\b/,
    /\bNICE\b/,
    /\bPARIS FC\b/,
    /\bPARIS SAINT GERMAIN\b|\bPARIS SG\b|\bPSG\b/,
    /\bREIMS\b/,
    /\bRENNES\b/,
    /\bSAINT ETIENNE\b|\bST ETIENNE\b/,
    /\bSTRASBOURG\b/,
    /\bTOULOUSE\b/,
    /\bTROYES\b/
  ],
  SUPERLIG: [
    /\bALANYASPOR\b|\bALANYA\b/,
    /\bAMED\b/,
    /\bBESIKTAS\b/,
    /\bCAYKUR RIZESPOR\b|\bRIZESPOR\b|\bRIZE\b/,
    /\bCORUM\b/,
    /\bERZURUMSPOR\b|\bERZURUM\b/,
    /\bEYUPSPOR\b|\bEYUP\b/,
    /\bFENERBAHCE\b/,
    /\bGALATASARAY\b/,
    /\bGAZIANTEP\b/,
    /\bGENCLERBIRLIGI\b/,
    /\bGOZTEPE\b/,
    /\bBASAKSEHIR\b/,
    /\bKASIMPASA\b/,
    /\bKOCAELISPOR\b|\bKOCAELI\b/,
    /\bKONYASPOR\b|\bKONYA\b/,
    /\bSAMSUNSPOR\b|\bSAMSUN\b/,
    /\bTRABZONSPOR\b|\bTRABZON\b/
  ],
  TFF1LIG: [
    /\bKECIORENGUCU\b|\bKECIOREN\b/,
    /\bANTALYASPOR\b|\bANTALYA\b/,
    /\bBANDIRMASPOR\b|\bBANDIRMA\b/,
    /\bBATMAN PETROL\b|\bBATMAN\b/,
    /\bBODRUM\b/,
    /\bBOLUSPOR\b|\bBOLU\b/,
    /\bBURSASPOR\b|\bBURSA\b/,
    /\bEROKSPOR\b|\bESENLER EROK\b|\bEROK\b/,
    /\bKARAGUMRUK\b/,
    /\bIGDIR\b/,
    /\bISTANBULSPOR\b/,
    /\bKAYSERISPOR\b|\bKAYSERI\b/,
    /\bMANISA\b/,
    /\bMARDIN\b/,
    /\bMUGLASPOR\b|\bMUGLA\b/,
    /\bPENDIKSPOR\b|\bPENDIK\b/,
    /\bSARIYER\b/,
    /\bSIVASSPOR\b|\bSIVAS\b/,
    /\bUMRANIYESPOR\b|\bUMRANIYE\b/,
    /\bVANSPOR\b|\bVAN FK\b/,
    /\bADANA DEMIRSPOR\b|\bSAKARYASPOR\b|\bSANLIURFASPOR\b|\bANKARAGUCU\b|\bHATAYSPOR\b|\bYENI MALATYA\b/
  ]
};

// 55 UEFA ÜLKE MİLLİ TAKIMI TAM EŞLEŞME LİSTESİ (Eski bültenlerde kategori GENEL yazılmışsa Uluslar Ligi maçlarını yakalar)
const UEFA_NATIONAL_TEAMS_EXACT = new Set([
  'TURKIYE',
  'TURKEY',
  'ALMANYA',
  'GERMANY',
  'FRANSA',
  'FRANCE',
  'ISPANYA',
  'SPAIN',
  'ITALYA',
  'ITALY',
  'INGILTERE',
  'ENGLAND',
  'PORTEKIZ',
  'PORTUGAL',
  'HOLLANDA',
  'NETHERLANDS',
  'BELCIKA',
  'BELGIUM',
  'HIRVATISTAN',
  'CROATIA',
  'DANIMARKA',
  'DENMARK',
  'ISVICRE',
  'SWITZERLAND',
  'AVUSTURYA',
  'AUSTRIA',
  'POLONYA',
  'POLAND',
  'MACARISTAN',
  'HUNGARY',
  'SIRBISTAN',
  'SERBIA',
  'ISKOCYA',
  'SCOTLAND',
  'GALLER',
  'WALES',
  'IZLANDA',
  'ICELAND',
  'KARADAG',
  'MONTENEGRO',
  'CEKYA',
  'CEK CUMHURIYETI',
  'CZECHIA',
  'UKRAYNA',
  'UKRAINE',
  'ISVEC',
  'SWEDEN',
  'NORVEC',
  'NORWAY',
  'FINLANDIYA',
  'FINLAND',
  'YUNANISTAN',
  'GREECE',
  'ROMANYA',
  'ROMANIA',
  'SLOVAKYA',
  'SLOVAKIA',
  'SLOVENYA',
  'SLOVENIA',
  'IRLANDA',
  'IRLANDA CUMHURIYETI',
  'IRELAND',
  'KUZEY IRLANDA',
  'NORTHERN IRELAND',
  'BOSNA HERSEK',
  'BOSNIA',
  'ARNAVUTLUK',
  'ALBANIA',
  'GURCISTAN',
  'GEORGIA',
  'KUZEY MAKEDONYA',
  'MAKEDONYA',
  'NORTH MACEDONIA',
  'KOSOVA',
  'KOSOVO',
  'BULGARISTAN',
  'BULGARIA',
  'ISRAIL',
  'ISRAEL',
  'BELARUS',
  'BEYAZ RUSYA',
  'LUKSEMBURG',
  'LUXEMBOURG',
  'ERMENISTAN',
  'ARMENIA',
  'AZERBAYCAN',
  'AZERBAIJAN',
  'KAZAKISTAN',
  'KAZAKHSTAN',
  'ESTONYA',
  'ESTONIA',
  'LETONYA',
  'LATVIA',
  'LITVANYA',
  'LITHUANIA',
  'KIBRIS',
  'GUNEY KIBRIS',
  'CYPRUS',
  'FAROE ADALARI',
  'FAROE',
  'MALTA',
  'MOLDOVA',
  'ANDORRA',
  'SAN MARINO',
  'CEBELITARIK',
  'GIBRALTAR',
  'LIHTENSTAYN',
  'LIECHTENSTEIN'
]);

const isTeamInDomesticLeague = (league: DomesticClubLeagueKey, rawTeam?: string | null) => {
  const norm = normalizeTrName(rawTeam || '');
  if (!norm) return false;
  return CLUB_PATTERNS_BY_LEAGUE[league].some((rx) => rx.test(norm));
};

const classifyVipLeagueMatch = (
  category?: string | null,
  homeTeam?: string | null,
  awayTeam?: string | null,
  poolType?: string | null
): BaseVipLeagueKey | null => {
  const cat = normalizeTrName(category || '');
  const hNorm = normalizeTrName(homeTeam || '');
  const aNorm = normalizeTrName(awayTeam || '');

  // 1) AVRUPA ULUSLAR LİGİ KONTROLÜ
  if (cat.includes('ULUSLAR') || cat.includes('NATIONS') || cat === 'UNL') {
    if (!cat.includes('AFRIKA') && !cat.includes('CONCACAF')) {
      return 'UNL';
    }
  }

  // Dünya Kupası / Avrupa Şampiyonası Elemeleri veya Hazırlık maçlarını dışarıda tut,
  // ama kategori GENEL / MİLLİ yazılıp iki takım da UEFA Milli Takımı ise Uluslar Ligi'ne dahil et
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

  if (UEFA_NATIONAL_TEAMS_EXACT.has(hNorm) && UEFA_NATIONAL_TEAMS_EXACT.has(aNorm)) {
    return 'UNL';
  }

  // 2) UEFA KULÜP KUPALARI KONTROLÜ (ÖNCE KONFERANS KONTROL EDİLİR: "UEFA AVRUPA KONFERANS" ÇAKIŞMASINI ÖNLER!)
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
    if (!cat.includes('AFC') && !cat.includes('ASYA')) {
      return 'UCL';
    }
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

  // 3) ZİRAAT TÜRKİYE KUPASI PUANLAMASI (1. ve 2. Periyot Tüm Türkiye Kupası Maçları)
  if (cat.includes('ZIRAAT') || cat.includes('TURKIYE KUPASI') || cat === 'ZTK') {
    return 'ZTK';
  }

  // DİĞER YEREL KUPALAR, SÜPER KUPALAR VE ALT/DİĞER LİGLER HARİÇ TUTULUR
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
    cat.includes('AVUSTURYA') ||
    cat.includes('ISVICRE')
  ) {
    return null;
  }

  // 4) 7 YEREL LİG KATEGORİ METNİNDEN EŞLEŞME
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

  // 5) KATEGORİSİ "GENEL / AVRUPA FUTBOLU / TFF / DFO" OLAN ESKİ HAFTA MAÇLARINDA TAKIM EŞLEŞMESİ
  if (!cat || cat === 'GENEL' || cat.includes('AVRUPA FUTBOLU') || cat === 'DFO' || cat === 'TFF') {
    const isTff = isStrictTffMatch(category || '', homeTeam || '', awayTeam || '', poolType || undefined);
    if (isTff) {
      if (isTeamInDomesticLeague('SUPERLIG', homeTeam) && isTeamInDomesticLeague('SUPERLIG', awayTeam)) {
        return 'SUPERLIG';
      }
      if (isTeamInDomesticLeague('TFF1LIG', homeTeam) && isTeamInDomesticLeague('TFF1LIG', awayTeam)) {
        return 'TFF1LIG';
      }
      return null;
    }

    const euroCheckOrder: DomesticClubLeagueKey[] = [
      'EPL',
      'LALIGA',
      'SERIEA',
      'BUNDESLIGA',
      'LIGUE1'
    ];
    for (const lg of euroCheckOrder) {
      if (isTeamInDomesticLeague(lg, homeTeam) && isTeamInDomesticLeague(lg, awayTeam)) {
        return lg;
      }
    }
  }

  return null;
};

// 10 RESMİ ŞAMPİYON KÜNYESİ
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

const getChampionInfo = (rawName: string) => {
  const norm = normalizeTrName(rawName);
  if (OFFICIAL_CHAMPIONS[norm]) return OFFICIAL_CHAMPIONS[norm];
  return { stars: 0, reigning: false };
};

const hasChampionCup = (name: string, isChampFlag?: boolean) => {
  if (getChampionInfo(name).stars > 0) return true;
  return Boolean(isChampFlag);
};

const ChampionTrophyCrest = ({
  name,
  compact = false
}: {
  name: string;
  compact?: boolean;
}) => {
  const gradId = useId().replace(/:/g, '');
  const { stars, reigning } = getChampionInfo(name);

  if (stars <= 0) return null;

  const sizeClass = compact
    ? 'w-[21px] h-[21px] sm:w-7 sm:h-7'
    : 'w-6 h-6 sm:w-8 sm:h-8';

  const makeStarPoints = (cx: number, cy: number, rOut: number, rIn: number) => {
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? rOut : rIn;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
    }
    return pts.join(' ');
  };

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none ${sizeClass} drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]`}
      title={
        reigning
          ? `${stars} Şampiyonluk • Son Şampiyon`
          : `${stars} Şampiyonluk`
      }
    >
      <svg viewBox="0 0 64 68" className="w-full h-full overflow-visible block">
        <defs>
          <linearGradient id={`goldCup-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="45%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#CA8A04" />
          </linearGradient>
          <linearGradient id={`goldStar-${gradId}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="55%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>

        {stars === 1 ? (
          <polygon
            points={makeStarPoints(32, 9, 8.3, 3.6)}
            fill={`url(#goldStar-${gradId})`}
            stroke="#92400E"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        ) : (
          <>
            <polygon
              points={makeStarPoints(22, 9.5, 7.6, 3.3)}
              fill={`url(#goldStar-${gradId})`}
              stroke="#92400E"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <polygon
              points={makeStarPoints(42, 9.5, 7.6, 3.3)}
              fill={`url(#goldStar-${gradId})`}
              stroke="#92400E"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </>
        )}

        <path
          d="M17 24 H8.5 C6.5 24 5.5 25.5 6 28 C7.2 35.5 11.5 40.5 19.5 42"
          fill="none"
          stroke={`url(#goldCup-${gradId})`}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M47 24 H55.5 C57.5 24 58.5 25.5 58 28 C56.8 35.5 52.5 40.5 44.5 42"
          fill="none"
          stroke={`url(#goldCup-${gradId})`}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <path
          d="M15 20 H49 L46 39 C44.5 48.5 38.8 53 32 53 C25.2 53 19.5 48.5 18 39 Z"
          fill={`url(#goldCup-${gradId})`}
          stroke="#854D0E"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        <rect
          x="13.5"
          y="18"
          width="37"
          height="4.5"
          rx="2.2"
          fill="#FEF08A"
          stroke="#854D0E"
          strokeWidth="1.3"
        />

        <path
          d="M28.5 52.5 H35.5 L37 60 H27 Z"
          fill={`url(#goldCup-${gradId})`}
          stroke="#854D0E"
          strokeWidth="1.4"
        />
        <rect
          x="20"
          y="59.5"
          width="24"
          height="5.5"
          rx="2.5"
          fill={`url(#goldCup-${gradId})`}
          stroke="#854D0E"
          strokeWidth="1.5"
        />

        {reigning ? (
          <g>
            <path
              d="M32 22.8 C36.2 24.4 40.5 24.6 44 24 V36 C44 43.8 38.6 49 32 51.4 C25.4 49 20 43.8 20 36 V24 C23.5 24.6 27.8 24.4 32 22.8 Z"
              fill="#E30A17"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="30.1" cy="36.6" r="5.7" fill="#FFFFFF" />
            <circle cx="31.7" cy="36.6" r="4.5" fill="#E30A17" />
            <polygon
              points="35.3,36.6 39.2,37.9 36.8,34.5 36.8,38.7 39.2,35.3"
              fill="#FFFFFF"
            />
          </g>
        ) : (
          <path
            d="M21.5 25 L23 38 C23.6 42.5 25.8 45.8 28.5 47.5"
            fill="none"
            stroke="#FEF9C3"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.7"
          />
        )}
      </svg>
    </span>
  );
};

const calcMatchPts = (winnerCount: number) => {
  if (winnerCount === 1) return 12;
  if (winnerCount === 2) return 6;
  if (winnerCount === 3) return 5;
  if (winnerCount === 4) return 4;
  if (winnerCount === 5) return 3;
  if (winnerCount === 6) return 2;
  if (winnerCount >= 7) return 1;
  return 0;
};

const isLiveMatchStatus = (st?: string | null) =>
  ['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'BT', 'WAITING_APPROVAL'].includes(
    String(st || '').toUpperCase()
  );

interface OfficialMatchRow {
  id: number | string;
  week_num: number;
  match_index: number;
  category: string;
  pool_type: 'DFO' | 'TFF' | string;
  match_date: string;
  match_time: string;
  home_team: string;
  away_team: string;
  home_score: string | number | null;
  away_score: string | number | null;
  status: string;
  winner_ids: string[] | null;
  points_awarded: number | null;
}

interface OfficialWeekRow {
  week_num: number;
  is_completed: boolean;
  bonus_enabled: boolean;
  puan_lideri_ids: string[] | null;
  puan_bonus: number | null;
  skor_krali_ids: string[] | null;
  skor_bonus: number | null;
}

interface PlayerStatRow {
  id: string;
  name: string;
  isChampion: boolean;
  favoriteTeam: string;
  dfoPts: number;
  tffPts: number;
  bonusPts: number;
  masterPts: number;
  dfoSkor: number;
  tffSkor: number;
  totalSkor: number;
  liveAddPts: number;
  liveAddSkor: number;
  puanLiderWeeks: number[];
  skorKralWeeks: number[];
}

interface VipLeaguePlayerRow {
  id: string;
  name: string;
  isChampion: boolean;
  favoriteTeam: string;
  lgPts: number;
  lgSkor: number;
  solo12Count: number;
  uclPts: number;
  uelPts: number;
  ueclPts: number;
}

export default function YeniArsivPage() {
  const [selectedDossierPlayerId, setSelectedDossierPlayerId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [, setClubLogosVersion] = useState<number>(0);
  const [loggedViewerId, setLoggedViewerId] = useState<string>('');

  const [activeTab, setActiveTab] = useState<
    | 'TOTAL_STANDINGS'
    | 'CARDS'
    | 'WEEK_CHECK'
    | 'WEEK_CUMULATIVE'
    | 'LEADERS_TIMELINE'
    | 'VIP_LEAGUES'
  >('TOTAL_STANDINGS');

  const [selectedVipLeague, setSelectedVipLeague] = useState<VipLeagueKey>('EPL');
  const [vipSubView, setVipSubView] = useState<'STANDINGS' | 'MATCHES'>('STANDINGS');
  const [vipSortBy, setVipSortBy] = useState<'PUAN' | 'SKOR'>('PUAN');
  const [uefaMasterCardFilter, setUefaMasterCardFilter] = useState<'ALL' | 'UCL' | 'UEL' | 'UECL'>('ALL');
  const [cameFromAllLeaders, setCameFromAllLeaders] = useState<boolean>(false);

  const [standingsFilter, setStandingsFilter] = useState<
    'CANLI' | 'MASTER' | 'DFO' | 'TFF' | 'SKOR' | 'BONUS'
  >('MASTER');
  const [masterSubFilter, setMasterSubFilter] = useState<'DUZ' | 'DETAYLI'>('DETAYLI');
  const userManuallyChangedFilterRef = useRef<boolean>(false);

  const [skorSubFilter, setSkorSubFilter] = useState<'DUZ' | 'DETAYLI' | 'DFO' | 'TFF'>('DUZ');
  const [isStandingsMenuOpen, setIsStandingsMenuOpen] = useState<boolean>(false);

  const [weekSummaryFilter, setWeekSummaryFilter] = useState<'MASTER' | 'DFO' | 'TFF' | 'SKOR'>('MASTER');
  const [weekSummaryMasterMode, setWeekSummaryMasterMode] = useState<'DUZ' | 'DETAYLI'>('DETAYLI');
  const [isWeekSummaryMenuOpen, setIsWeekSummaryMenuOpen] = useState<boolean>(false);

  const [weekGenelFilter, setWeekGenelFilter] = useState<'MASTER' | 'DFO' | 'TFF' | 'SKOR' | 'BONUS'>('MASTER');
  const [weekGenelMasterMode, setWeekGenelMasterMode] = useState<'DUZ' | 'DETAYLI'>('DETAYLI');
  const [isWeekGenelMenuOpen, setIsWeekGenelMenuOpen] = useState<boolean>(false);

  const [archivePoolFilter, setArchivePoolFilter] = useState<'ALL' | 'DFO' | 'TFF'>('ALL');
  const [expandedArchiveCards, setExpandedArchiveCards] = useState<Record<string, boolean>>({});

  const [availableWeeks, setAvailableWeeks] = useState<number[]>([41]);
  const [selectedWeek, setSelectedWeek] = useState<number>(41);
  const [activeRealTimeWeeks, setActiveRealTimeWeeks] = useState<number[]>([41]);

  const [playersMap, setPlayersMap] = useState<
    Record<string, { name: string; isChampion: boolean; favoriteTeam: string }>
  >({});
  const [favTeamByNormName, setFavTeamByNormName] = useState<Record<string, string>>({});
  const [officialMatches, setOfficialMatches] = useState<OfficialMatchRow[]>([]);
  const [officialWeeks, setOfficialWeeks] = useState<OfficialWeekRow[]>([]);
  const [recentBulletins, setRecentBulletins] = useState<any[]>([]);
  const [liveMatchesMap, setLiveMatchesMap] = useState<Record<string, any>>({});
  const [activePredictionsMap, setActivePredictionsMap] = useState<Record<string, string>>({});
  const fetchedPredWeeksRef = useRef<Set<number>>(new Set());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // SADECE 262728 (ÖNDER ASLAN) OTURUM KONTROLÜ
  useEffect(() => {
    const syncSession = () => {
      try {
        const s = readPortalSession();
        const uid = s?.role === 'player' && s.userId ? String(s.userId).trim() : '';
        setLoggedViewerId(uid);
      } catch {
        setLoggedViewerId('');
      }
    };
    syncSession();
    window.addEventListener(PORTAL_SESSION_EVENT, syncSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener(PORTAL_SESSION_EVENT, syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  const isOnderVip = true;
  const [uefaSoundEnabled, setUefaSoundEnabled] = useState<boolean>(true);
  const uefaAudioRef = useRef<HTMLAudioElement | null>(null);
  const uefaSynthCtxRef = useRef<AudioContext | null>(null);

  const stopUefaAnthem = () => {
    if (uefaAudioRef.current) {
      try {
        uefaAudioRef.current.pause();
        uefaAudioRef.current.currentTime = 0;
      } catch {}
      uefaAudioRef.current = null;
    }
    if (uefaSynthCtxRef.current) {
      try {
        uefaSynthCtxRef.current.close();
      } catch {}
      uefaSynthCtxRef.current = null;
    }
  };

  const playFallbackSynthAnthem = (lgKey: VipLeagueKey) => {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    uefaSynthCtxRef.current = ctx;

    const baseThemes: Record<string, Array<{ f: number; d: number }>> = {
      UCL: [
        { f: 587.33, d: 0.75 }, { f: 880.0, d: 0.75 }, { f: 1174.66, d: 1.25 },
        { f: 1108.73, d: 0.6 }, { f: 987.77, d: 0.6 }, { f: 880.0, d: 1.2 },
        { f: 783.99, d: 0.7 }, { f: 880.0, d: 0.7 }, { f: 987.77, d: 1.1 },
        { f: 1108.73, d: 0.8 }, { f: 1174.66, d: 1.8 }
      ],
      UEL: [
        { f: 440.0, d: 0.55 }, { f: 440.0, d: 0.5 }, { f: 523.25, d: 0.75 }, { f: 587.33, d: 0.95 },
        { f: 659.25, d: 0.75 }, { f: 587.33, d: 0.6 }, { f: 523.25, d: 0.85 }, { f: 493.88, d: 0.85 },
        { f: 440.0, d: 0.7 }, { f: 523.25, d: 0.7 }, { f: 659.25, d: 1.0 }, { f: 880.0, d: 1.8 }
      ],
      UECL: [
        { f: 392.0, d: 0.55 }, { f: 493.88, d: 0.55 }, { f: 587.33, d: 0.75 }, { f: 783.99, d: 1.15 },
        { f: 739.99, d: 0.6 }, { f: 587.33, d: 0.6 }, { f: 659.25, d: 1.05 },
        { f: 587.33, d: 0.6 }, { f: 783.99, d: 0.85 }, { f: 987.77, d: 1.8 }
      ],
      UEFA_MASTER: [
        { f: 523.25, d: 0.65 }, { f: 659.25, d: 0.65 }, { f: 783.99, d: 0.8 }, { f: 1046.5, d: 1.3 },
        { f: 987.77, d: 0.65 }, { f: 1046.5, d: 0.75 }, { f: 1174.66, d: 1.1 }, { f: 1318.51, d: 2.0 }
      ],
      UNL: [
        { f: 493.88, d: 0.65 }, { f: 659.25, d: 0.65 }, { f: 739.99, d: 0.85 }, { f: 987.77, d: 1.25 },
        { f: 880.0, d: 0.7 }, { f: 739.99, d: 0.7 }, { f: 659.25, d: 1.0 }, { f: 987.77, d: 1.8 }
      ]
    };

    const motif = baseThemes[lgKey] || baseThemes.UCL;
    // 3 tam tur (~25-30 saniye) kesintisiz stadyum fanfarı
    const fullNotes = [...motif, ...motif.map((n) => ({ f: n.f * 1.122, d: n.d })), ...motif];

    let t = ctx.currentTime + 0.05;

    fullNotes.forEach((n) => {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'triangle';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(n.f, t);
      osc2.frequency.setValueAtTime(n.f * 0.5, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.08);
      gain.gain.setValueAtTime(0.09, t + n.d * 0.7);
      gain.gain.exponentialRampToValueAtTime(0.001, t + n.d);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + n.d + 0.03);
      osc2.stop(t + n.d + 0.03);
      t += n.d * 0.94;
    });
  };

  const triggerUefaAnthem = (lgKey: VipLeagueKey) => {
    stopUefaAnthem();
    if (!uefaSoundEnabled) return;

    const soundMap: Partial<Record<VipLeagueKey, string>> = {
      UCL: '/sounds/ucl.mp3',
      UEL: '/sounds/uel.mp3',
      UECL: '/sounds/uecl.mp3',
      UEFA_MASTER: '/sounds/ucl.mp3',
      UNL: '/sounds/unl.mp3'
    };

    const audioSrc = soundMap[lgKey];
    if (!audioSrc) return;

    try {
      // Süre kısıtlaması yok: MP3 varsa sonuna kadar serbest çalar
      const audio = new Audio(audioSrc);
      audio.volume = 0.65;
      uefaAudioRef.current = audio;

      audio.play().catch(() => {
        playFallbackSynthAnthem(lgKey);
      });
    } catch {
      playFallbackSynthAnthem(lgKey);
    }
  };

  type ArsivHistorySnapshot = {
    etmlArsivNav: true;
    activeTab:
      | 'TOTAL_STANDINGS'
      | 'CARDS'
      | 'WEEK_CHECK'
      | 'WEEK_CUMULATIVE'
      | 'LEADERS_TIMELINE'
      | 'VIP_LEAGUES';
    selectedVipLeague: VipLeagueKey;
    vipSubView: 'STANDINGS' | 'MATCHES';
    standingsFilter: 'CANLI' | 'MASTER' | 'DFO' | 'TFF' | 'SKOR' | 'BONUS';
    masterSubFilter: 'DUZ' | 'DETAYLI';
    skorSubFilter: 'DUZ' | 'DETAYLI' | 'DFO' | 'TFF';
    fromAllLeaders: boolean;
  };

  const pushArsivHistory = (nextState: Omit<ArsivHistorySnapshot, 'etmlArsivNav'>) => {
    if (typeof window === 'undefined') return;
    try {
      const payload: ArsivHistorySnapshot = {
        etmlArsivNav: true,
        ...nextState
      };
      window.history.pushState(payload, '', window.location.href);
    } catch {}
  };

  const returnToAllLeaders = () => {
    stopUefaAnthem();
    setIsStandingsMenuOpen(false);
    if (typeof window !== 'undefined' && window.history.state?.fromAllLeaders) {
      window.history.back();
      return;
    }
    setCameFromAllLeaders(false);
    setSelectedVipLeague('ALL_LEADERS');
    setVipSubView('STANDINGS');
    setActiveTab('VIP_LEAGUES');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (!window.history.state?.etmlArsivNav) {
        const initialPayload: ArsivHistorySnapshot = {
          etmlArsivNav: true,
          activeTab: 'TOTAL_STANDINGS',
          selectedVipLeague: 'EPL',
          vipSubView: 'STANDINGS',
          standingsFilter: 'MASTER',
          masterSubFilter: 'DETAYLI',
          skorSubFilter: 'DUZ',
          fromAllLeaders: false
        };
        window.history.replaceState(initialPayload, '', window.location.href);
      }
    } catch {}

    const onPopState = (e: PopStateEvent) => {
      const st = e.state as ArsivHistorySnapshot | null;
      if (!st || !st.etmlArsivNav) return;
      stopUefaAnthem();
      userManuallyChangedFilterRef.current = true;
      setIsStandingsMenuOpen(false);
      setActiveTab(st.activeTab);
      setSelectedVipLeague(st.selectedVipLeague);
      setVipSubView(st.vipSubView || 'STANDINGS');
      setStandingsFilter(st.standingsFilter || 'MASTER');
      setMasterSubFilter(st.masterSubFilter || 'DETAYLI');
      setSkorSubFilter(st.skorSubFilter || 'DUZ');
      setCameFromAllLeaders(Boolean(st.fromAllLeaders));
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (activeTab !== 'VIP_LEAGUES') {
      stopUefaAnthem();
    }
  }, [activeTab]);

  useEffect(() => {
    return () => stopUefaAnthem();
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const onCustomClubsReady = () => setClubLogosVersion((v) => v + 1);
    window.addEventListener('etml-custom-clubs-updated', onCustomClubsReady);
    refreshCustomClubsCache(false).then(() => setClubLogosVersion((v) => v + 1));
    return () => window.removeEventListener('etml-custom-clubs-updated', onCustomClubsReady);
  }, []);

  const ensurePredictionsLoadedForWeeks = async (weeks: number[]) => {
    const missing = weeks.filter((w) => w > 0 && !fetchedPredWeeksRef.current.has(w));
    if (missing.length === 0) return;

    missing.forEach((w) => fetchedPredWeeksRef.current.add(w));

    const chunks = await Promise.all(
      missing.map(async (w) => {
        let rows: any[] = [];
        let from = 0;
        const step = 1000;
        let more = true;
        while (more) {
          const { data, error } = await supabase
            .from('player_predictions')
            .select('user_id, week_num, match_index, predicted_score')
            .eq('week_num', w)
            .range(from, from + step - 1);
          if (error || !data || data.length === 0) {
            more = false;
          } else {
            rows = [...rows, ...data];
            if (data.length < step) more = false;
            else from += step;
          }
        }
        return rows;
      })
    );

    const flatRows = chunks.flat();
    if (flatRows.length > 0) {
      setActivePredictionsMap((prev) => {
        const next = { ...prev };
        flatRows.forEach((pr: any) => {
          const uid = String(pr.user_id || '').trim();
          if (!uid || EXCLUDED_IDS.has(uid)) return;
          const sc = String(pr.predicted_score || '')
            .replace(/\s+/g, '')
            .replace(':', '-');
          if (sc) {
            next[`${uid}-${pr.week_num}-${pr.match_index}`] = sc;
          }
        });
        return next;
      });
    }
  };

  useEffect(() => {
    let mounted = true;

    const fetchOptimizedOfficialData = async (): Promise<{
      allMatches: OfficialMatchRow[];
      allWeeks: OfficialWeekRow[];
    }> => {
      const matchCols =
        'id, week_num, match_index, category, pool_type, match_date, match_time, home_team, away_team, home_score, away_score, status, winner_ids, points_awarded';
      const weekCols =
        'week_num, is_completed, bonus_enabled, puan_lideri_ids, puan_bonus, skor_krali_ids, skor_bonus';

      let cachedSealedMatches: OfficialMatchRow[] | null = null;
      let cachedSealedWeeks: OfficialWeekRow[] | null = null;

      if (typeof window !== 'undefined') {
        try {
          const ts = Number(localStorage.getItem(SEALED_CACHE_TS_KEY) || '0');
          if (Date.now() - ts < SEALED_CACHE_TTL_MS) {
            const rawM = localStorage.getItem(SEALED_MATCHES_CACHE_KEY);
            const rawW = localStorage.getItem(SEALED_WEEKS_CACHE_KEY);
            if (rawM && rawW) {
              const parsedM = JSON.parse(rawM);
              const parsedW = JSON.parse(rawW);
              if (Array.isArray(parsedM) && parsedM.length >= 500 && Array.isArray(parsedW)) {
                cachedSealedMatches = parsedM;
                cachedSealedWeeks = parsedW;
              }
            }
          }
        } catch {}
      }

      if (cachedSealedMatches && cachedSealedWeeks) {
        const [recentMatchesRes, recentWeeksRes] = await Promise.all([
          supabase
            .from('etml_official_matches')
            .select(matchCols)
            .gt('week_num', 40)
            .order('week_num', { ascending: true })
            .order('match_index', { ascending: true })
            .limit(500),
          supabase
            .from('etml_official_weeks')
            .select(weekCols)
            .gt('week_num', 40)
            .order('week_num', { ascending: true })
        ]);

        return {
          allMatches: [...cachedSealedMatches, ...((recentMatchesRes.data || []) as OfficialMatchRow[])],
          allWeeks: [...cachedSealedWeeks, ...((recentWeeksRes.data || []) as OfficialWeekRow[])]
        };
      }

      let allRows: OfficialMatchRow[] = [];
      let from = 0;
      const step = 1000;
      let keepGoing = true;
      while (keepGoing) {
        const { data, error } = await supabase
          .from('etml_official_matches')
          .select(matchCols)
          .order('week_num', { ascending: true })
          .order('match_index', { ascending: true })
          .range(from, from + step - 1);
        if (error || !data || data.length === 0) {
          keepGoing = false;
        } else {
          allRows = [...allRows, ...(data as OfficialMatchRow[])];
          if (data.length < step) keepGoing = false;
          else from += step;
        }
      }

      const { data: weeksData } = await supabase
        .from('etml_official_weeks')
        .select(weekCols)
        .order('week_num', { ascending: true });

      const allW = (weeksData || []) as OfficialWeekRow[];

      if (typeof window !== 'undefined' && allRows.length > 0) {
        try {
          const sealedM = allRows.filter((m) => Number(m.week_num) <= 40);
          const sealedW = allW.filter((w) => Number(w.week_num) <= 40);
          localStorage.setItem(SEALED_MATCHES_CACHE_KEY, JSON.stringify(sealedM));
          localStorage.setItem(SEALED_WEEKS_CACHE_KEY, JSON.stringify(sealedW));
          localStorage.setItem(SEALED_CACHE_TS_KEY, String(Date.now()));
        } catch {}
      }

      return { allMatches: allRows, allWeeks: allW };
    };

    const loadArchiveSystem = async () => {
      try {
        const [offPlayersRes, legacyPlayersRes, officialBundle, recentBulRes] = await Promise.all([
          supabase.from('etml_official_players').select('*'),
          supabase.from('players').select('*'),
          fetchOptimizedOfficialData(),
          supabase
            .from('matches_bulletin')
            .select('week_num, match_index, category, match_date, match_time, home_team, away_team')
            .gte('week_num', 41)
            .order('week_num', { ascending: true })
            .order('match_index', { ascending: true })
            .limit(400),
          refreshCustomClubsCache(false)
        ]);

        if (!mounted) return;

        const pMap: Record<string, { name: string; isChampion: boolean; favoriteTeam: string }> = {};
        const nameToFav: Record<string, string> = {};
        const disabledIds = new Set<string>(EXCLUDED_IDS);

        Object.keys(TEST_ACCOUNTS).forEach((uid) => {
          if (!disabledIds.has(uid)) {
            const nm = TEST_ACCOUNTS[uid]?.name || uid;
            pMap[uid] = { name: nm, isChampion: hasChampionCup(nm), favoriteTeam: '' };
          }
        });

        pMap['600060'] = {
          name: 'METE BÜYÜKGÖL',
          isChampion: true,
          favoriteTeam: pMap['600060']?.favoriteTeam || ''
        };

        (legacyPlayersRes.data || []).forEach((lp: any) => {
          const uid = String(lp.username || lp.user_id || lp.id || '').trim();
          if (!uid || disabledIds.has(uid)) return;
          const nm = String(lp.name || lp.full_name || pMap[uid]?.name || uid).trim();
          const champ = Boolean(lp.is_champion || pMap[uid]?.isChampion || hasChampionCup(nm));
          const rawFav = String(lp.favorite_team || pMap[uid]?.favoriteTeam || '').trim();
          const favTeam = isNationalTeamName(rawFav) ? '' : rawFav;
          pMap[uid] = { name: nm, isChampion: champ, favoriteTeam: favTeam };
          if (nm && favTeam) nameToFav[normalizeTrName(nm)] = favTeam;
        });

        (offPlayersRes.data || []).forEach((op: any) => {
          const uid = String(op.user_id || op.username || op.id || '').trim();
          if (!uid) return;
          if (op.is_active === false || EXCLUDED_IDS.has(uid)) {
            disabledIds.add(uid);
            delete pMap[uid];
          } else {
            const nm = String(op.full_name || op.name || pMap[uid]?.name || uid).trim();
            const champ = Boolean(op.is_champion || op.has_cup || pMap[uid]?.isChampion || hasChampionCup(nm));
            const rawFav = String(op.favorite_team || pMap[uid]?.favoriteTeam || '').trim();
            const favTeam = isNationalTeamName(rawFav) ? '' : rawFav;
            pMap[uid] = { name: nm, isChampion: champ, favoriteTeam: favTeam };
            if (nm && favTeam) nameToFav[normalizeTrName(nm)] = favTeam;
          }
        });

        Object.keys(pMap).forEach((uid) => {
          if (!pMap[uid].favoriteTeam) {
            const fallbackFav = nameToFav[normalizeTrName(pMap[uid].name)];
            if (fallbackFav) pMap[uid].favoriteTeam = fallbackFav;
          }
        });

        Object.keys(pMap).forEach((uid) => {
          if (
            EXCLUDED_IDS.has(uid) ||
            REMOVED_COMPETITOR_NAMES.has(normalizeTrName(pMap[uid]?.name || '')) ||
            REMOVED_COMPETITOR_NAMES.has(normalizeTrName(uid))
          ) {
            EXCLUDED_IDS.add(uid);
            disabledIds.add(uid);
            delete pMap[uid];
          }
        });

        setFavTeamByNormName(nameToFav);
        setPlayersMap(pMap);

        const offMatchesAll = officialBundle.allMatches;
        const weeksRows = officialBundle.allWeeks;
        setOfficialWeeks(weeksRows);
        setOfficialMatches(offMatchesAll);

        const recentBul = recentBulRes.data || [];
        setRecentBulletins(recentBul);

        const currentNow = Date.now();
        const weekSet = new Set<number>();
        offMatchesAll.forEach((m) => weekSet.add(Number(m.week_num)));
        weeksRows.forEach((w) => weekSet.add(Number(w.week_num)));
        recentBul.forEach((b: any) => weekSet.add(Number(b.week_num)));

        const allDistinctWeeks = Array.from(weekSet)
          .filter((w) => w > 0)
          .sort((a, b) => a - b);

        const startedWeeks = allDistinctWeeks.filter((w) => {
          const bulForW = recentBul.filter((b: any) => Number(b.week_num) === w);
          const offForW = offMatchesAll.filter((m) => Number(m.week_num) === w);

          if (offForW.some((m) => m.status === 'FINISHED')) return true;

          const sourceMatches = bulForW.length > 0 ? bulForW : offForW;
          if (sourceMatches.length === 0) return w <= 41;

          const kickoffs = sourceMatches
            .map((m: any) =>
              getMatchTimeMs(String(m.match_date || '').trim(), String(m.match_time || '').trim())
            )
            .filter((ms: number) => ms > 0);

          if (kickoffs.length === 0) return w <= 41;
          const firstKickoffMs = Math.min(...kickoffs);
          return currentNow >= firstKickoffMs;
        });

        const effectiveWeeks = startedWeeks.length > 0 ? startedWeeks : [41];
        setAvailableWeeks(effectiveWeeks);

        const ongoingStartedWeeks = effectiveWeeks.filter((w) => {
          const offForW = offMatchesAll.filter((m) => Number(m.week_num) === w);
          const bulForW = recentBul.filter((b: any) => Number(b.week_num) === w);
          if (offForW.length > 0) {
            return offForW.some((m) => m.status !== 'FINISHED' && m.status !== 'POSTPONED');
          }
          if (bulForW.length > 0) return true;
          return false;
        });

        const defaultSyncedWeek =
          ongoingStartedWeeks.length > 0
            ? ongoingStartedWeeks[0]
            : effectiveWeeks[effectiveWeeks.length - 1];

        setSelectedWeek(defaultSyncedWeek);

        const liveTargetWeeks =
          ongoingStartedWeeks.length > 0
            ? ongoingStartedWeeks
            : [effectiveWeeks[effectiveWeeks.length - 1]];
        setActiveRealTimeWeeks(liveTargetWeeks);

        const targetLiveIds: number[] = [];
        liveTargetWeeks.forEach((w) => {
          for (let idx = 1; idx <= 24; idx++) {
            targetLiveIds.push(Number(getUniqueMatchId(w, idx)));
          }
        });

        const liveDbRes =
          targetLiveIds.length > 0
            ? await supabase
                .from('live_matches')
                .select('id, home_score, away_score, status')
                .in('id', targetLiveIds)
            : { data: [] as any[] };

        if (!mounted) return;

        const lMap: Record<string, any> = {};
        const weeksNeedingPreds = new Set<number>();

        (liveDbRes.data || []).forEach((r: any) => {
          lMap[String(r.id)] = r;
          const st = String(r.status || '').toUpperCase();
          if (
            ['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'BT', 'WAITING_APPROVAL', 'FINISHED', 'FT', 'AET', 'PEN'].includes(
              st
            ) &&
            r.home_score !== null &&
            r.home_score !== '-'
          ) {
            const wk = Math.floor(Number(r.id) / 100);
            const mIdx = Number(r.id) % 100;
            const alreadyFinInOff = offMatchesAll.some(
              (om) => Number(om.week_num) === wk && Number(om.match_index) === mIdx && om.status === 'FINISHED'
            );
            if (!alreadyFinInOff) {
              weeksNeedingPreds.add(wk);
            }
          }
        });

        setLiveMatchesMap(lMap);

        if (weeksNeedingPreds.size > 0) {
          await ensurePredictionsLoadedForWeeks(Array.from(weeksNeedingPreds));
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadArchiveSystem();

    const channel = supabase
      .channel('yeni-arsiv-live-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_matches' }, (payload: any) => {
        const row = payload.new;
        if (!row || row.id === undefined) return;
        setLiveMatchesMap((prev) => ({ ...prev, [String(row.id)]: row }));

        if (isLiveMatchStatus(row.status)) {
          const wk = Math.floor(Number(row.id) / 100);
          ensurePredictionsLoadedForWeeks([wk]);
        }
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'etml_official_players' },
        (payload: any) => {
          const row = payload.new;
          if (!row || !row.user_id) return;
          const uid = String(row.user_id).trim();
          const rawFav = String(row.favorite_team || '').trim();
          const safeFav = isNationalTeamName(rawFav) ? '' : rawFav;
          const nm = String(row.full_name || '').trim();
          if (nm && safeFav) {
            setFavTeamByNormName((prev) => ({ ...prev, [normalizeTrName(nm)]: safeFav }));
          }
          setPlayersMap((prev) => ({
            ...prev,
            [uid]: {
              name: String(row.full_name || prev[uid]?.name || uid).trim(),
              isChampion: Boolean(prev[uid]?.isChampion || hasChampionCup(row.full_name || '')),
              favoriteTeam: safeFav
            }
          }));
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, []);

  const resolvePlayerFavTeam = (uid: string, name: string) => {
    const direct = playersMap[uid]?.favoriteTeam || '';
    if (direct && !isNationalTeamName(direct)) return direct;
    const byName = favTeamByNormName[normalizeTrName(name)] || '';
    return !isNationalTeamName(byName) ? byName : '';
  };

  // ÖNDER ASLAN (262728) ÖZEL 7 YEREL LİG + 5 UEFA TURNUVASI PUAN VE MAÇ HAVUZU MOTORU
  const vipLeagueBundle = useMemo(() => {
    const emptyCounts: Record<VipLeagueKey, number> = {
      ALL_LEADERS: 19,
      EPL: 0,
      LALIGA: 0,
      SERIEA: 0,
      BUNDESLIGA: 0,
      LIGUE1: 0,
      SUPERLIG: 0,
      TFF1LIG: 0,
      ZTK: 0,
      UCL: 0,
      UEL: 0,
      UECL: 0,
      UEFA_MASTER: 0,
      UNL: 0
    };

    if (!isOnderVip) {
      return {
        standings: [] as VipLeaguePlayerRow[],
        matches: [] as Array<OfficialMatchRow & { detectedKey: BaseVipLeagueKey }>,
        distinctWeekCount: 0,
        totalAwardedPts: 0,
        matchCountsByLeague: emptyCounts
      };
    }

    const bulCatLookup: Record<string, string> = {};
    recentBulletins.forEach((b: any) => {
      if (b.category) {
        bulCatLookup[`${Number(b.week_num)}-${Number(b.match_index)}`] = String(b.category);
      }
    });

    const statsMap: Record<string, VipLeaguePlayerRow> = {};
    Object.keys(playersMap).forEach((uid) => {
      if (EXCLUDED_IDS.has(uid)) return;
      const nm = playersMap[uid]?.name || uid;
      statsMap[uid] = {
        id: uid,
        name: nm,
        isChampion: Boolean(playersMap[uid]?.isChampion),
        favoriteTeam: resolvePlayerFavTeam(uid, nm),
        lgPts: 0,
        lgSkor: 0,
        solo12Count: 0,
        uclPts: 0,
        uelPts: 0,
        ueclPts: 0
      };
    });

    const matchCountsByLeague: Record<VipLeagueKey, number> = { ...emptyCounts };
    const targetFinishedMatches: Array<OfficialMatchRow & { detectedKey: BaseVipLeagueKey }> = [];
    const weekSet = new Set<number>();
    let totalAwardedPts = 0;

    officialMatches.forEach((m) => {
      if (m.status !== 'FINISHED') return;
      const effCat =
        (m.category && m.category !== 'GENEL' ? m.category : '') ||
        bulCatLookup[`${Number(m.week_num)}-${Number(m.match_index)}`] ||
        m.category ||
        '';

      const detectedLeague = classifyVipLeagueMatch(
        effCat,
        m.home_team,
        m.away_team,
        m.pool_type
      );
      if (!detectedLeague) return;

      matchCountsByLeague[detectedLeague] += 1;
      const isUefaClubCup =
        detectedLeague === 'UCL' || detectedLeague === 'UEL' || detectedLeague === 'UECL';
      if (isUefaClubCup) {
        matchCountsByLeague.UEFA_MASTER += 1;
      }

      const matchesSelectedTab =
        selectedVipLeague === 'UEFA_MASTER'
          ? isUefaClubCup
          : detectedLeague === selectedVipLeague;

      if (!matchesSelectedTab) return;

      const cleanWinners = (m.winner_ids || [])
        .map((id) => String(id).trim())
        .filter((id) => id && !EXCLUDED_IDS.has(id));

      const pts =
        m.points_awarded !== null && m.points_awarded !== undefined
          ? Number(m.points_awarded)
          : calcMatchPts(cleanWinners.length);

      weekSet.add(Number(m.week_num));
      targetFinishedMatches.push({
        ...m,
        detectedKey: detectedLeague
      });

      cleanWinners.forEach((uid) => {
        if (!statsMap[uid]) {
          const nm = playersMap[uid]?.name || TEST_ACCOUNTS[uid]?.name || uid;
          statsMap[uid] = {
            id: uid,
            name: nm,
            isChampion: hasChampionCup(nm, playersMap[uid]?.isChampion),
            favoriteTeam: resolvePlayerFavTeam(uid, nm),
            lgPts: 0,
            lgSkor: 0,
            solo12Count: 0,
            uclPts: 0,
            uelPts: 0,
            ueclPts: 0
          };
        }
        statsMap[uid].lgPts += pts;
        statsMap[uid].lgSkor += 1;
        if (pts === 12) statsMap[uid].solo12Count += 1;
        if (detectedLeague === 'UCL') statsMap[uid].uclPts += pts;
        if (detectedLeague === 'UEL') statsMap[uid].uelPts += pts;
        if (detectedLeague === 'UECL') statsMap[uid].ueclPts += pts;
        totalAwardedPts += pts;
      });
    });

    targetFinishedMatches.sort(
      (a, b) => Number(b.week_num) - Number(a.week_num) || Number(b.match_index) - Number(a.match_index)
    );

    const sortedStandings = Object.values(statsMap).sort((a, b) => {
      if (vipSortBy === 'SKOR') {
        return (
          b.lgSkor - a.lgSkor ||
          b.lgPts - a.lgPts ||
          b.solo12Count - a.solo12Count ||
          a.name.localeCompare(b.name, 'tr')
        );
      }
      return (
        b.lgPts - a.lgPts ||
        b.lgSkor - a.lgSkor ||
        b.solo12Count - a.solo12Count ||
        a.name.localeCompare(b.name, 'tr')
      );
    });

    return {
      standings: sortedStandings,
      matches: targetFinishedMatches,
      distinctWeekCount: weekSet.size,
      totalAwardedPts,
      matchCountsByLeague
    };
  }, [
    isOnderVip,
    officialMatches,
    recentBulletins,
    playersMap,
    favTeamByNormName,
    selectedVipLeague,
    vipSortBy
  ]);

  const {
    totalStandings,
    weekSummaryRows,
    weekGenelRows,
    leadersTimeline,
    selectedWeekMatches,
    selectedWeekBonusInfo,
    liveActiveMatchCount
  } = useMemo(() => {
    const playerIds = Object.keys(playersMap).filter((id) => !EXCLUDED_IDS.has(id));

    const weeksByNum: Record<number, OfficialWeekRow> = {};
    officialWeeks.forEach((w) => {
      weeksByNum[Number(w.week_num)] = w;
    });

    const createBlankMap = () => {
      const m: Record<string, PlayerStatRow> = {};
      playerIds.forEach((uid) => {
        const nm = playersMap[uid]?.name || uid;
        m[uid] = {
          id: uid,
          name: nm,
          isChampion: Boolean(playersMap[uid]?.isChampion),
          favoriteTeam: resolvePlayerFavTeam(uid, nm),
          dfoPts: 0,
          tffPts: 0,
          bonusPts: 0,
          masterPts: 0,
          dfoSkor: 0,
          tffSkor: 0,
          totalSkor: 0,
          liveAddPts: 0,
          liveAddSkor: 0,
          puanLiderWeeks: [],
          skorKralWeeks: []
        };
      });
      return m;
    };

    const ensurePlayer = (mapObj: Record<string, PlayerStatRow>, uid: string) => {
      if (EXCLUDED_IDS.has(uid)) return null;
      if (!mapObj[uid]) {
        const nm = playersMap[uid]?.name || TEST_ACCOUNTS[uid]?.name || uid;
        mapObj[uid] = {
          id: uid,
          name: nm,
          isChampion: hasChampionCup(nm, playersMap[uid]?.isChampion),
          favoriteTeam: resolvePlayerFavTeam(uid, nm),
          dfoPts: 0,
          tffPts: 0,
          bonusPts: 0,
          masterPts: 0,
          dfoSkor: 0,
          tffSkor: 0,
          totalSkor: 0,
          liveAddPts: 0,
          liveAddSkor: 0,
          puanLiderWeeks: [],
          skorKralWeeks: []
        };
      }
      return mapObj[uid];
    };

    const maxStartedWeek =
      availableWeeks.length > 0 ? availableWeeks[availableWeeks.length - 1] : 41;

    const cumulativeMap = createBlankMap();
    const weekOnlyMap = createBlankMap();
    const upToSelectedMap = createBlankMap();

    const matchesByWeek: Record<number, OfficialMatchRow[]> = {};
    officialMatches.forEach((m) => {
      const wn = Number(m.week_num);
      if (!matchesByWeek[wn]) matchesByWeek[wn] = [];
      matchesByWeek[wn].push(m);
    });

    const timelineRows: {
      weekNum: number;
      leaderId: string;
      leaderName: string;
      isChampion: boolean;
      favoriteTeam: string;
      dfoPts: number;
      tffPts: number;
      bonusPts: number;
      totalSkor: number;
      masterPts: number;
      isCompleted: boolean;
    }[] = [];

    availableWeeks.forEach((wn) => {
      const wMatches = matchesByWeek[wn] || [];
      let finishedInWeek = 0;

      wMatches.forEach((m) => {
        if (m.status !== 'FINISHED') return;
        finishedInWeek += 1;
        const winners = (m.winner_ids || []).filter((id) => !EXCLUDED_IDS.has(String(id).trim()));
        const pts =
          m.points_awarded !== null && m.points_awarded !== undefined
            ? Number(m.points_awarded)
            : calcMatchPts(winners.length);
        const isTff = isStrictTffMatch(m.category, m.home_team, m.away_team, m.pool_type);

        winners.forEach((rawId) => {
          const uid = String(rawId).trim();
          const pCum = ensurePlayer(cumulativeMap, uid);
          if (pCum) {
            if (isTff) {
              pCum.tffPts += pts;
              pCum.tffSkor += 1;
            } else {
              pCum.dfoPts += pts;
              pCum.dfoSkor += 1;
            }
            pCum.masterPts += pts;
            pCum.totalSkor += 1;
          }

          if (wn === selectedWeek) {
            const pWk = ensurePlayer(weekOnlyMap, uid);
            if (pWk) {
              if (isTff) {
                pWk.tffPts += pts;
                pWk.tffSkor += 1;
              } else {
                pWk.dfoPts += pts;
                pWk.dfoSkor += 1;
              }
              pWk.masterPts += pts;
              pWk.totalSkor += 1;
            }
          }

          if (wn <= selectedWeek) {
            const pUp = ensurePlayer(upToSelectedMap, uid);
            if (pUp) {
              if (isTff) {
                pUp.tffPts += pts;
                pUp.tffSkor += 1;
              } else {
                pUp.dfoPts += pts;
                pUp.dfoSkor += 1;
              }
              pUp.masterPts += pts;
              pUp.totalSkor += 1;
            }
          }
        });
      });

      const wBonusRow = weeksByNum[wn];
      if (wBonusRow && wBonusRow.bonus_enabled !== false && wBonusRow.is_completed) {
        const pBonus = Number(wBonusRow.puan_bonus || 0);
        const sBonus = Number(wBonusRow.skor_bonus || 0);

        if (pBonus > 0 && Array.isArray(wBonusRow.puan_lideri_ids)) {
          wBonusRow.puan_lideri_ids.forEach((rawId) => {
            const uid = String(rawId).trim();
            const pCum = ensurePlayer(cumulativeMap, uid);
            if (pCum) {
              pCum.bonusPts += pBonus;
              pCum.masterPts += pBonus;
              pCum.puanLiderWeeks.push(wn);
            }
            if (wn === selectedWeek) {
              const pWk = ensurePlayer(weekOnlyMap, uid);
              if (pWk) {
                pWk.bonusPts += pBonus;
                pWk.masterPts += pBonus;
                pWk.puanLiderWeeks.push(wn);
              }
            }
            if (wn <= selectedWeek) {
              const pUp = ensurePlayer(upToSelectedMap, uid);
              if (pUp) {
                pUp.bonusPts += pBonus;
                pUp.masterPts += pBonus;
                pUp.puanLiderWeeks.push(wn);
              }
            }
          });
        }

        if (sBonus > 0 && Array.isArray(wBonusRow.skor_krali_ids)) {
          wBonusRow.skor_krali_ids.forEach((rawId) => {
            const uid = String(rawId).trim();
            const pCum = ensurePlayer(cumulativeMap, uid);
            if (pCum) {
              pCum.bonusPts += sBonus;
              pCum.masterPts += sBonus;
              pCum.skorKralWeeks.push(wn);
            }
            if (wn === selectedWeek) {
              const pWk = ensurePlayer(weekOnlyMap, uid);
              if (pWk) {
                pWk.bonusPts += sBonus;
                pWk.masterPts += sBonus;
                pWk.skorKralWeeks.push(wn);
              }
            }
            if (wn <= selectedWeek) {
              const pUp = ensurePlayer(upToSelectedMap, uid);
              if (pUp) {
                pUp.bonusPts += sBonus;
                pUp.masterPts += sBonus;
                pUp.skorKralWeeks.push(wn);
              }
            }
          });
        }
      }

      if (finishedInWeek > 0 && wn <= maxStartedWeek) {
        const snapshotSorted = Object.values(cumulativeMap).sort(
          (a, b) =>
            b.masterPts - a.masterPts ||
            b.totalSkor - a.totalSkor ||
            a.name.localeCompare(b.name, 'tr')
        );
        const topLeader = snapshotSorted[0];
        if (topLeader && topLeader.masterPts > 0) {
          timelineRows.push({
            weekNum: wn,
            leaderId: topLeader.id,
            leaderName: topLeader.name,
            isChampion: topLeader.isChampion,
            favoriteTeam: topLeader.favoriteTeam,
            dfoPts: topLeader.dfoPts,
            tffPts: topLeader.tffPts,
            bonusPts: topLeader.bonusPts,
            totalSkor: topLeader.totalSkor,
            masterPts: topLeader.masterPts,
            isCompleted: Boolean(wBonusRow?.is_completed || finishedInWeek >= 24)
          });
        }
      }
    });

    let liveCount = 0;
    const liveMapClone: Record<string, PlayerStatRow> = {};
    Object.keys(cumulativeMap).forEach((uid) => {
      liveMapClone[uid] = {
        ...cumulativeMap[uid],
        puanLiderWeeks: [...cumulativeMap[uid].puanLiderWeeks],
        skorKralWeeks: [...cumulativeMap[uid].skorKralWeeks]
      };
    });

    activeRealTimeWeeks.forEach((aw) => {
      const bulMatches = recentBulletins.filter((b: any) => Number(b.week_num) === aw);
      const offForAw = matchesByWeek[aw] || [];
      const offByIdx: Record<number, OfficialMatchRow> = {};
      offForAw.forEach((om) => {
        offByIdx[Number(om.match_index)] = om;
      });

      const matchList =
        bulMatches.length > 0
          ? bulMatches.map((b: any) => ({
              week_num: Number(b.week_num),
              match_index: Number(b.match_index),
              category: b.category || '',
              match_date: String(b.match_date || '').trim(),
              match_time: String(b.match_time || '').trim(),
              home_team: b.home_team || '',
              away_team: b.away_team || ''
            }))
          : offForAw.map((om) => ({
              week_num: Number(om.week_num),
              match_index: Number(om.match_index),
              category: om.category || '',
              match_date: String(om.match_date || '').trim(),
              match_time: String(om.match_time || '').trim(),
              home_team: om.home_team || '',
              away_team: om.away_team || ''
            }));

      matchList.forEach((m) => {
        const offM = offByIdx[m.match_index];
        if (offM && (offM.status === 'FINISHED' || offM.status === 'POSTPONED')) return;

        const uidStr = String(getUniqueMatchId(m.week_num, m.match_index));
        const dbLive = liveMatchesMap[uidStr];
        if (!dbLive) return;

        const st = String(dbLive.status || '').toUpperCase();
        const kMs = getMatchTimeMs(m.match_date, m.match_time);
        const withinMatchWindow = kMs === 0 || (nowMs >= kMs - 10 * 60 * 1000 && nowMs <= kMs + 14 * 3600 * 1000);

        if (isLiveMatchStatus(st) && withinMatchWindow) {
          liveCount += 1;
        }

        const hSc = String(dbLive.home_score ?? '-');
        const aSc = String(dbLive.away_score ?? '-');
        if (hSc === '-' || aSc === '-') return;

        const isLiveOrPendingFinish =
          ['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'BT', 'WAITING_APPROVAL', 'FINISHED', 'FT', 'AET', 'PEN'].includes(
            st
          ) && withinMatchWindow;

        if (!isLiveOrPendingFinish) return;

        const targetScore = `${hSc}-${aSc}`.replace(/\s+/g, '');
        const allKnownIds = Object.keys(liveMapClone);
        const winners = allKnownIds.filter(
          (pid) => activePredictionsMap[`${pid}-${m.week_num}-${m.match_index}`] === targetScore
        );
        const pts = calcMatchPts(winners.length);
        const isTff = isStrictTffMatch(m.category, m.home_team, m.away_team, offM?.pool_type);

        winners.forEach((wId) => {
          const row = liveMapClone[wId];
          if (!row) return;
          if (isTff) {
            row.tffPts += pts;
            row.tffSkor += 1;
          } else {
            row.dfoPts += pts;
            row.dfoSkor += 1;
          }
          row.masterPts += pts;
          row.totalSkor += 1;
          row.liveAddPts += pts;
          row.liveAddSkor += 1;
        });
      });
    });

    const offSelected = [...(matchesByWeek[selectedWeek] || [])].sort(
      (a, b) => Number(a.match_index) - Number(b.match_index)
    );
    const bulSelected = recentBulletins
      .filter((b: any) => Number(b.week_num) === selectedWeek)
      .sort((a: any, b: any) => Number(a.match_index) - Number(b.match_index));

    const mergedWeekMatches: OfficialMatchRow[] =
      offSelected.length >= bulSelected.length && offSelected.length > 0
        ? offSelected
        : bulSelected.map((b: any) => {
            const existing = offSelected.find(
              (o) => Number(o.match_index) === Number(b.match_index)
            );
            if (existing) return existing;
            const isTff = isStrictTffMatch(b.category || '', b.home_team || '', b.away_team || '');
            return {
              id: getUniqueMatchId(Number(b.week_num), Number(b.match_index)),
              week_num: Number(b.week_num),
              match_index: Number(b.match_index),
              category: b.category || '',
              pool_type: isTff ? 'TFF' : 'DFO',
              match_date: String(b.match_date || '').trim(),
              match_time: String(b.match_time || '').trim(),
              home_team: b.home_team || '',
              away_team: b.away_team || '',
              home_score: null,
              away_score: null,
              status: 'NOT_STARTED',
              winner_ids: [],
              points_awarded: 0
            };
          });

    return {
      totalStandings: {
        kesin: Object.values(cumulativeMap),
        canli: Object.values(liveMapClone)
      },
      weekSummaryRows: Object.values(weekOnlyMap),
      weekGenelRows: Object.values(upToSelectedMap),
      leadersTimeline: timelineRows,
      selectedWeekMatches: mergedWeekMatches,
      selectedWeekBonusInfo: weeksByNum[selectedWeek] || null,
      liveActiveMatchCount: liveCount
    };
  }, [
    playersMap,
    favTeamByNormName,
    officialMatches,
    officialWeeks,
    availableWeeks,
    selectedWeek,
    activeRealTimeWeeks,
    recentBulletins,
    liveMatchesMap,
    activePredictionsMap,
    nowMs
  ]);

  useEffect(() => {
    if (loading) return;
    if (userManuallyChangedFilterRef.current) return;

    if (liveActiveMatchCount > 0) {
      setStandingsFilter('CANLI');
      setMasterSubFilter('DETAYLI');
    } else {
      setStandingsFilter('MASTER');
      setMasterSubFilter('DETAYLI');
    }
  }, [loading, liveActiveMatchCount]);

  const sortMaster = (list: PlayerStatRow[]) =>
    [...list].sort(
      (a, b) =>
        b.masterPts - a.masterPts ||
        b.totalSkor - a.totalSkor ||
        a.name.localeCompare(b.name, 'tr')
    );

  const sortDfo = (list: PlayerStatRow[]) =>
    [...list].sort(
      (a, b) =>
        b.dfoPts - a.dfoPts || b.dfoSkor - a.dfoSkor || a.name.localeCompare(b.name, 'tr')
    );

  const sortTff = (list: PlayerStatRow[]) =>
    [...list].sort(
      (a, b) =>
        b.tffPts - a.tffPts || b.tffSkor - a.tffSkor || a.name.localeCompare(b.name, 'tr')
    );

  const sortSkorMaster = (list: PlayerStatRow[]) =>
    [...list].sort(
      (a, b) =>
        b.totalSkor - a.totalSkor ||
        b.masterPts - a.masterPts ||
        a.name.localeCompare(b.name, 'tr')
    );

  const sortSkorDfo = (list: PlayerStatRow[]) =>
    [...list].sort(
      (a, b) =>
        b.dfoSkor - a.dfoSkor || b.dfoPts - a.dfoPts || a.name.localeCompare(b.name, 'tr')
    );

  const sortSkorTff = (list: PlayerStatRow[]) =>
    [...list].sort(
      (a, b) =>
        b.tffSkor - a.tffSkor || b.tffPts - a.tffPts || a.name.localeCompare(b.name, 'tr')
    );

  const sortBonus = (list: PlayerStatRow[]) =>
    [...list]
      .filter((r) => r.bonusPts > 0)
      .sort(
        (a, b) =>
          b.bonusPts - a.bonusPts ||
          b.masterPts - a.masterPts ||
          a.name.localeCompare(b.name, 'tr')
      );

  const renderPlayerNameWithCup = (
    name: string,
    _isChamp: boolean,
    liveAdd: number = 0,
    favoriteTeam: string = '',
    playerId?: string,
    tightMobile: boolean = false
  ) => {
    const cleanDisplay = stripTrophies(name);
    const effectiveFav = favoriteTeam || favTeamByNormName[normalizeTrName(name)] || '';
    const clubLogo = getClubLogoUrl(effectiveFav);

    const resolvedId =
      playerId ||
      Object.keys(playersMap).find(
        (uid) => normalizeTrName(playersMap[uid]?.name || '') === normalizeTrName(cleanDisplay)
      ) ||
      '';

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={(e) => {
          if (resolvedId) {
            e.stopPropagation();
            setSelectedDossierPlayerId(resolvedId);
          }
        }}
        title={`${cleanDisplay} • Sezon İstatistikleri ve Bildiği Maç Kartları için tıklayın`}
        className={`flex items-center min-w-0 cursor-pointer hover:text-sky-300 transition-colors ${
          tightMobile ? 'gap-[4px] sm:gap-2' : 'gap-1.5 sm:gap-2'
        }`}
      >
        {clubLogo && (
          <img
            src={clubLogo}
            alt={effectiveFav}
            title={effectiveFav}
            className={`${
              tightMobile ? 'w-[22px] h-[22px] sm:w-7 sm:h-7' : 'w-6 h-6 sm:w-7 sm:h-7'
            } object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]`}
          />
        )}
        <span
          className={`truncate uppercase leading-none ${
            tightMobile
              ? 'tracking-[-0.03em] sm:tracking-normal'
              : 'tracking-tight sm:tracking-normal'
          }`}
        >
          {cleanDisplay}
        </span>
        <ChampionTrophyCrest name={cleanDisplay} compact={tightMobile} />
        {liveAdd > 0 && (
          <span
            className={`shrink-0 bg-emerald-500/20 border border-emerald-500/60 text-emerald-300 font-black rounded leading-none ${
              tightMobile
                ? 'text-[9.5px] sm:text-[10.5px] px-[4px] py-[2px] sm:px-1.5 sm:py-0.5'
                : 'text-[9.5px] sm:text-[10.5px] px-1.5 py-0.5'
            }`}
          >
            +{liveAdd}
          </span>
        )}
      </div>
    );
  };

  const renderSlidingMasterTable = (
    rows: PlayerStatRow[],
    isDetailOpen: boolean,
    onToggleDetail?: () => void,
    showLiveBadge: boolean = false,
    emptyText: string = 'VERİ BULUNAMADI'
  ) => {
    const sorted = sortMaster(rows);
    if (sorted.length === 0) {
      return (
        <div className="text-center py-10 text-slate-400 text-xs font-bold tracking-widest uppercase">
          {emptyText}
        </div>
      );
    }

    return (
      <div className="w-full text-left tabular-nums select-none">
        <div
          className={`sticky top-[104px] sm:top-[112px] z-20 bg-[#050c1d] border-b border-slate-700/90 shadow-[0_4px_10px_rgba(0,0,0,0.45)] flex items-end w-full uppercase font-black transition-all duration-300 ${
            isDetailOpen ? 'h-12 sm:h-11 text-[10px] sm:text-xs' : 'h-10 sm:h-11 text-[11px] sm:text-xs'
          }`}
        >
          <div
            className={`shrink-0 py-2 text-slate-400 transition-all duration-300 ${
              isDetailOpen
                ? 'w-[19px] sm:w-11 pl-[2px] sm:pl-3 text-left'
                : 'w-8 sm:w-14 pl-2 sm:pl-3'
            }`}
          >
            #
          </div>

          <div
            className={`flex-1 min-w-0 py-2 text-slate-200 tracking-wider transition-all duration-300 ${
              isDetailOpen ? 'px-[2px] sm:px-3' : 'px-1.5 sm:px-3'
            }`}
          >
            YARIŞMACI
          </div>

          <div
            className={`flex items-end shrink-0 overflow-hidden transition-all duration-300 ease-out origin-right ${
              isDetailOpen
                ? showLiveBadge
                  ? 'w-[119px] sm:w-[348px] opacity-100 translate-x-0 py-1.5 sm:py-2'
                  : 'w-[95px] sm:w-[288px] opacity-100 translate-x-0 py-1.5 sm:py-2'
                : 'w-0 opacity-0 translate-x-4 py-0 pointer-events-none'
            }`}
          >
            {showLiveBadge && (
              <div className="w-[24px] sm:w-[60px] shrink-0 flex flex-col sm:flex-row items-center justify-end sm:justify-center gap-0.5 sm:gap-1 text-center text-emerald-400">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-90" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                </span>
                <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none animate-pulse">
                  CANLI
                </span>
              </div>
            )}
            <div className="w-[26px] sm:w-[72px] shrink-0 text-center text-sky-400">
              <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">
                DFO
              </span>
            </div>
            <div className="w-[25px] sm:w-[72px] shrink-0 text-center text-rose-500">
              <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">
                TFF
              </span>
            </div>
            <div className="w-[23px] sm:w-[72px] shrink-0 text-center text-orange-400">
              <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">
                SKOR
              </span>
            </div>
            <div className="w-[21px] sm:w-[72px] shrink-0 text-center text-emerald-400">
              <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">
                BNS
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleDetail}
            title={isDetailOpen ? 'Sadece Master Göster' : 'Detaylı Sütunları Sağdan Sola Aç'}
            className={`shrink-0 self-stretch flex items-end justify-center text-center bg-gradient-to-b from-[#15368a] to-[#0e2460] hover:from-[#1b43a8] hover:to-[#13307a] border-l border-blue-400/50 text-white shadow-[inset_0_0_12px_rgba(37,99,235,0.45)] transition-all duration-300 cursor-pointer ${
              isDetailOpen
                ? 'w-[34px] sm:w-24 py-1.5 sm:py-2 px-0'
                : 'w-20 sm:w-36 py-2 px-2'
            }`}
          >
            {isDetailOpen ? (
              <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none text-blue-100">
                MASTER <span className="hidden sm:inline text-white">▶</span>
              </span>
            ) : (
              <span className="inline-flex items-center justify-center gap-1 leading-none tracking-wider text-white">
                <span className="text-sky-300 text-[9px] sm:text-[10px]">◀</span>
                <span>MASTER</span>
              </span>
            )}
          </button>
        </div>

        <div className="divide-y divide-slate-800/70">
          {sorted.map((row, idx) => (
            <div
              key={row.id}
              className={`flex items-center w-full transition-colors ${
                showLiveBadge && row.liveAddPts > 0
                  ? 'bg-emerald-950/25 hover:bg-emerald-950/40'
                  : 'hover:bg-slate-800/35'
              }`}
            >
              <div
                className={`shrink-0 py-[11px] sm:py-3 font-bold text-slate-400 transition-all duration-300 ${
                  isDetailOpen
                    ? 'w-[19px] sm:w-11 pl-[2px] sm:pl-3 text-[12px] sm:text-[15px] tracking-tighter leading-none'
                    : 'w-8 sm:w-14 pl-2 sm:pl-3 text-[13px] sm:text-[15px]'
                }`}
              >
                {idx + 1}
              </div>

              <div
                className={`flex-1 min-w-0 py-[11px] sm:py-3 font-black text-white transition-all duration-300 ${
                  isDetailOpen
                    ? 'pl-[1px] pr-[2px] sm:px-3 text-[12.6px] sm:text-[15px]'
                    : 'px-1.5 sm:px-3 text-[13.5px] sm:text-base'
                }`}
                title={row.name}
              >
                {renderPlayerNameWithCup(
                  row.name,
                  row.isChampion,
                  showLiveBadge && !isDetailOpen ? row.liveAddPts : 0,
                  row.favoriteTeam,
                  row.id,
                  isDetailOpen
                )}
              </div>

              <div
                className={`flex items-center shrink-0 overflow-hidden transition-all duration-300 ease-out origin-right ${
                  isDetailOpen
                    ? showLiveBadge
                      ? 'w-[119px] sm:w-[348px] opacity-100 translate-x-0 py-[11px] sm:py-3'
                      : 'w-[95px] sm:w-[288px] opacity-100 translate-x-0 py-[11px] sm:py-3'
                    : 'w-0 opacity-0 translate-x-4 py-0 pointer-events-none'
                }`}
              >
                {showLiveBadge && (
                  <div className="w-[24px] sm:w-[60px] shrink-0 text-center leading-none">
                    {row.liveAddPts > 0 ? (
                      <span className="inline-block bg-emerald-500/25 border border-emerald-400 text-emerald-300 font-black text-[10.5px] sm:text-xs px-[3px] sm:px-1.5 py-[2px] rounded leading-none animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.35)]">
                        +{row.liveAddPts}
                      </span>
                    ) : (
                      <span className="text-slate-600 font-bold text-[11px] sm:text-xs">-</span>
                    )}
                  </div>
                )}
                <div className="w-[26px] sm:w-[72px] shrink-0 text-center text-sky-400 font-bold text-[12.2px] sm:text-[15px] tracking-tighter sm:tracking-normal leading-none">
                  {row.dfoPts}
                </div>
                <div className="w-[25px] sm:w-[72px] shrink-0 text-center text-rose-500 font-bold text-[12.2px] sm:text-[15px] tracking-tighter sm:tracking-normal leading-none">
                  {row.tffPts}
                </div>
                <div className="w-[23px] sm:w-[72px] shrink-0 text-center text-orange-400 font-black text-[12.2px] sm:text-[15px] tracking-tighter sm:tracking-normal leading-none">
                  {row.totalSkor}
                </div>
                <div className="w-[21px] sm:w-[72px] shrink-0 text-center text-emerald-400 font-bold text-[11.8px] sm:text-[15px] tracking-tighter sm:tracking-normal leading-none">
                  {row.bonusPts > 0 ? `+${row.bonusPts}` : '0'}
                </div>
              </div>

              <div
                className={`shrink-0 self-stretch flex items-center justify-center text-center bg-[#102a6b]/75 border-l border-blue-400/40 font-black text-white shadow-[inset_0_0_10px_rgba(29,78,216,0.35)] transition-all duration-300 ${
                  isDetailOpen
                    ? 'w-[34px] sm:w-24 px-0 text-[13.5px] sm:text-base tracking-tighter sm:tracking-normal leading-none'
                    : 'w-20 sm:w-36 px-0 text-sm sm:text-lg'
                }`}
              >
                {row.masterPts}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderSingleMetricTable = (
    rows: PlayerStatRow[],
    metric: 'MASTER' | 'DFO' | 'TFF' | 'SKOR_MASTER' | 'SKOR_DFO' | 'SKOR_TFF',
    emptyText: string = 'VERİ BULUNAMADI'
  ) => {
    const sorted =
      metric === 'MASTER'
        ? sortMaster(rows)
        : metric === 'DFO'
        ? sortDfo(rows)
        : metric === 'TFF'
        ? sortTff(rows)
        : metric === 'SKOR_DFO'
        ? sortSkorDfo(rows)
        : metric === 'SKOR_TFF'
        ? sortSkorTff(rows)
        : sortSkorMaster(rows);

    if (sorted.length === 0) {
      return (
        <div className="text-center py-10 text-slate-400 text-xs font-bold tracking-widest uppercase">
          {emptyText}
        </div>
      );
    }

    const colTitle =
      metric === 'MASTER'
        ? 'MASTER PUAN'
        : metric === 'DFO'
        ? 'DFO PUAN'
        : metric === 'TFF'
        ? 'TFF PUAN'
        : metric === 'SKOR_DFO'
        ? 'DFO SKOR'
        : metric === 'SKOR_TFF'
        ? 'TFF SKOR'
        : 'TOPLAM SKOR';

    const colColor =
      metric === 'DFO' || metric === 'SKOR_DFO'
        ? 'text-sky-400'
        : metric === 'TFF' || metric === 'SKOR_TFF'
        ? 'text-rose-500'
        : metric.startsWith('SKOR')
        ? 'text-orange-400'
        : 'text-blue-100';

    return (
      <table className="w-full table-fixed text-left tabular-nums">
        <thead>
          <tr className="text-[11px] sm:text-xs uppercase tracking-wider font-black">
            <th className="sticky top-[104px] sm:top-[112px] z-20 bg-[#050c1d] border-b border-slate-700/90 py-2.5 px-2 sm:px-3 w-9 sm:w-14 text-slate-400">
              #
            </th>
            <th className="sticky top-[104px] sm:top-[112px] z-20 bg-[#050c1d] border-b border-slate-700/90 py-2.5 px-1.5 sm:px-3 text-slate-200">
              YARIŞMACI
            </th>
            <th
              className={`sticky top-[104px] sm:top-[112px] z-20 border-b border-slate-700/90 py-2.5 px-2 sm:px-3 w-28 sm:w-40 text-center ${colColor} ${
                metric === 'MASTER'
                  ? 'bg-gradient-to-b from-[#15368a] to-[#0e2460] border-l border-blue-400/50 text-white'
                  : 'bg-[#050c1d]'
              }`}
            >
              {colTitle}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/70">
          {sorted.map((row, idx) => {
            const val =
              metric === 'MASTER'
                ? row.masterPts
                : metric === 'DFO'
                ? row.dfoPts
                : metric === 'TFF'
                ? row.tffPts
                : metric === 'SKOR_DFO'
                ? row.dfoSkor
                : metric === 'SKOR_TFF'
                ? row.tffSkor
                : row.totalSkor;

            return (
              <tr key={row.id} className="hover:bg-slate-800/35 transition-colors">
                <td className="py-2.5 sm:py-3 px-2 sm:px-3 font-bold text-slate-400 text-[12.5px] sm:text-[15px]">
                  {idx + 1}
                </td>
                <td className="py-2.5 sm:py-3 px-1.5 sm:px-3 font-black text-white text-[13px] sm:text-base">
                  {renderPlayerNameWithCup(row.name, row.isChampion, 0, row.favoriteTeam, row.id)}
                </td>
                <td
                  className={`py-2.5 sm:py-3 px-2 sm:px-3 text-center font-black text-sm sm:text-lg ${
                    metric === 'MASTER'
                      ? 'bg-[#102a6b]/75 border-l border-blue-400/40 text-white'
                      : colColor
                  }`}
                >
                  {val}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  };

  const renderBonusTable = (rows: PlayerStatRow[], emptyText: string = 'HENÜZ BONUS KAZANAN YOK') => {
    const sorted = sortBonus(rows);
    if (sorted.length === 0) {
      return (
        <div className="text-center py-10 text-slate-400 text-xs font-bold tracking-widest uppercase">
          {emptyText}
        </div>
      );
    }

    return (
      <table className="w-full table-fixed text-left tabular-nums">
        <thead>
          <tr className="text-[11px] sm:text-xs uppercase tracking-wider font-black">
            <th className="sticky top-[104px] sm:top-[112px] z-20 bg-[#050c1d] border-b border-slate-700/90 py-2.5 px-2 sm:px-3 w-9 sm:w-14 text-slate-400">
              #
            </th>
            <th className="sticky top-[104px] sm:top-[112px] z-20 bg-[#050c1d] border-b border-slate-700/90 py-2.5 px-1.5 sm:px-3 text-slate-200">
              YARIŞMACI
            </th>
            <th className="sticky top-[104px] sm:top-[112px] z-20 bg-[#050c1d] border-b border-slate-700/90 py-2.5 px-2 sm:px-3 w-28 sm:w-40 text-center text-emerald-400">
              BONUS PUAN
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/70">
          {sorted.map((row, idx) => (
            <tr key={row.id} className="hover:bg-slate-800/35 transition-colors">
              <td className="py-2.5 sm:py-3 px-2 sm:px-3 font-bold text-slate-400 text-[12.5px] sm:text-[15px]">
                {idx + 1}
              </td>
              <td className="py-2.5 sm:py-3 px-1.5 sm:px-3 font-black text-white text-[13px] sm:text-base">
                {renderPlayerNameWithCup(row.name, row.isChampion, 0, row.favoriteTeam, row.id)}
              </td>
              <td className="py-2.5 sm:py-3 px-2 sm:px-3 text-center font-black text-sm sm:text-lg text-emerald-400">
                +{row.bonusPts}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  };

  if (loading) {
    return (
      <div className="w-full max-w-6xl mx-auto py-16 flex justify-center">
        <span className="text-sky-300 text-xs sm:text-sm font-black tracking-widest uppercase animate-pulse">
          Arşiv ve Puan Tablosu Yükleniyor...
        </span>
      </div>
    );
  }

  const filteredArchiveMatches = selectedWeekMatches.filter((m) => {
    if (archivePoolFilter === 'ALL') return true;
    const isTff = isStrictTffMatch(m.category, m.home_team, m.away_team, m.pool_type);
    return archivePoolFilter === 'TFF' ? isTff : !isTff;
  });

  const activeVipMeta =
    VIP_LEAGUES.find((x) => x.key === selectedVipLeague) || VIP_LEAGUES[0];

  const domesticVipList = VIP_LEAGUES.filter((x) => x.group === 'DOMESTIC');
  const uefaVipList = VIP_LEAGUES.filter((x) => x.group === 'UEFA' && x.key !== 'ALL_LEADERS');

  // TÜM LİDERLER TABLO MOTORU (20 KLASMAN — MAT KATEGORİ RENKLERİ & ÖZEL ARMALAR)
  const allCategoryLeadersRows = (() => {
    if (activeTab !== 'VIP_LEAGUES' || selectedVipLeague !== 'ALL_LEADERS') return [];
    const basePlayers = totalStandings?.kesin || [];
    if (basePlayers.length === 0) return [];

    const bulCatLookup: Record<string, string> = {};
    recentBulletins.forEach((b: any) => {
      if (b.category) {
        bulCatLookup[`${Number(b.week_num)}-${Number(b.match_index)}`] = String(b.category);
      }
    });

    type MiniLgStat = { pts: number; skor: number; solo12: number };
    const perLeagueStats: Record<string, Record<string, MiniLgStat>> = {};
    const trackedKeys = [
      'UEFA_MASTER',
      'UCL',
      'UEL',
      'UECL',
      'UNL',
      'SUPERLIG',
      'TFF1LIG',
      'ZTK',
      'EPL',
      'LALIGA',
      'SERIEA',
      'BUNDESLIGA',
      'LIGUE1'
    ];
    trackedKeys.forEach((k) => {
      perLeagueStats[k] = {};
    });

    officialMatches.forEach((m) => {
      if (m.status !== 'FINISHED') return;
      const effCat =
        (m.category && m.category !== 'GENEL' ? m.category : '') ||
        bulCatLookup[`${Number(m.week_num)}-${Number(m.match_index)}`] ||
        m.category ||
        '';
      const det = classifyVipLeagueMatch(effCat, m.home_team, m.away_team, m.pool_type);
      if (!det) return;

      const cleanWinners = (m.winner_ids || [])
        .map((id) => String(id).trim())
        .filter((id) => id && !EXCLUDED_IDS.has(id));
      if (cleanWinners.length === 0) return;

      const pts =
        m.points_awarded !== null && m.points_awarded !== undefined
          ? Number(m.points_awarded)
          : calcMatchPts(cleanWinners.length);

      const addStat = (bucketKey: string, uid: string) => {
        if (!perLeagueStats[bucketKey][uid]) {
          perLeagueStats[bucketKey][uid] = { pts: 0, skor: 0, solo12: 0 };
        }
        perLeagueStats[bucketKey][uid].pts += pts;
        perLeagueStats[bucketKey][uid].skor += 1;
        if (pts === 12) perLeagueStats[bucketKey][uid].solo12 += 1;
      };

      cleanWinners.forEach((uid) => {
        addStat(det, uid);
        if (det === 'UCL' || det === 'UEL' || det === 'UECL') {
          addStat('UEFA_MASTER', uid);
        }
      });
    });

    const pickGeneralLeader = (
      sorter: (a: PlayerStatRow, b: PlayerStatRow) => number
    ): PlayerStatRow | null => {
      const copy = [...basePlayers].sort(sorter);
      return copy[0] || null;
    };

    const pickVipLeader = (bucketKey: string) => {
      const mapObj = perLeagueStats[bucketKey] || {};
      const entries = Object.entries(mapObj).filter(([, st]) => st.pts > 0 || st.skor > 0);
      if (entries.length === 0) return null;

      entries.sort(([uidA, a], [uidB, b]) => {
        const nmA = playersMap[uidA]?.name || uidA;
        const nmB = playersMap[uidB]?.name || uidB;
        return (
          b.pts - a.pts ||
          b.skor - a.skor ||
          b.solo12 - a.solo12 ||
          nmA.localeCompare(nmB, 'tr')
        );
      });

      const [winUid, winStat] = entries[0];
      const pInfo = basePlayers.find((p) => p.id === winUid);
      const nm = pInfo?.name || playersMap[winUid]?.name || winUid;
      return {
        id: winUid,
        name: nm,
        isChampion: Boolean(pInfo?.isChampion ?? playersMap[winUid]?.isChampion),
        favoriteTeam: pInfo?.favoriteTeam || resolvePlayerFavTeam(winUid, nm),
        pts: winStat.pts,
        skor: winStat.skor
      };
    };

    const masterL = pickGeneralLeader(
      (a, b) => b.masterPts - a.masterPts || b.totalSkor - a.totalSkor || a.name.localeCompare(b.name, 'tr')
    );
    const tffL = pickGeneralLeader(
      (a, b) => b.tffPts - a.tffPts || b.tffSkor - a.tffSkor || a.name.localeCompare(b.name, 'tr')
    );
    const dfoL = pickGeneralLeader(
      (a, b) => b.dfoPts - a.dfoPts || b.dfoSkor - a.dfoSkor || a.name.localeCompare(b.name, 'tr')
    );
    const skorMasterL = pickGeneralLeader(
      (a, b) => b.totalSkor - a.totalSkor || b.masterPts - a.masterPts || a.name.localeCompare(b.name, 'tr')
    );
    const skorTffL = pickGeneralLeader(
      (a, b) => b.tffSkor - a.tffSkor || b.tffPts - a.tffPts || a.name.localeCompare(b.name, 'tr')
    );
    const skorDfoL = pickGeneralLeader(
      (a, b) => b.dfoSkor - a.dfoSkor || b.dfoPts - a.dfoPts || a.name.localeCompare(b.name, 'tr')
    );
    const bonusL = pickGeneralLeader(
      (a, b) =>
        b.bonusPts - a.bonusPts ||
        b.puanLiderWeeks.length + b.skorKralWeeks.length - (a.puanLiderWeeks.length + a.skorKralWeeks.length) ||
        b.masterPts - a.masterPts ||
        a.name.localeCompare(b.name, 'tr')
    );

    type CustomEmblemKind = 'GOLD_CUP' | 'TFF' | 'FIFA' | 'BIG_BALL' | 'DIAMOND';

    type PrizeJerseyKind = 'GOZTEPE' | 'ESKISEHIRSPOR' | 'BAYERN' | 'PSG';

    type LeaderBoardItem = {
      rowKey: string;
      catTitle: string;
      customEmblem?: CustomEmblemKind;
      vipLogoKey?: VipLeagueKey;
      prizeKit?: PrizeJerseyKind;
      rowCls: string;
      badgeBoxCls: string;
      ptsCellCls: string;
      primaryMetricMode: 'PUAN' | 'SKOR' | 'BONUS';
      player: {
        id: string;
        name: string;
        isChampion: boolean;
        favoriteTeam: string;
        pts: number;
        skor: number;
      } | null;
      onJump: () => void;
    };

    const ensureAllLeadersBaseHistory = () => {
      if (typeof window === 'undefined') return;
      try {
        const cur = window.history.state as ArsivHistorySnapshot | null;
        if (!cur?.etmlArsivNav || cur.activeTab !== 'VIP_LEAGUES' || cur.selectedVipLeague !== 'ALL_LEADERS') {
          const baseState: ArsivHistorySnapshot = {
            etmlArsivNav: true,
            activeTab: 'VIP_LEAGUES',
            selectedVipLeague: 'ALL_LEADERS',
            vipSubView: 'STANDINGS',
            standingsFilter,
            masterSubFilter,
            skorSubFilter,
            fromAllLeaders: false
          };
          window.history.replaceState(baseState, '', window.location.href);
        }
      } catch {}
    };

    const jumpGeneral = (
      f: 'MASTER' | 'TFF' | 'DFO' | 'SKOR' | 'BONUS',
      skSub?: 'DUZ' | 'TFF' | 'DFO'
    ) => {
      ensureAllLeadersBaseHistory();
      stopUefaAnthem();
      userManuallyChangedFilterRef.current = true;
      const nextMasterSub = f === 'MASTER' ? 'DETAYLI' : masterSubFilter;
      const nextSkorSub = f === 'SKOR' && skSub ? skSub : skorSubFilter;
      setStandingsFilter(f);
      if (f === 'MASTER') setMasterSubFilter('DETAYLI');
      if (f === 'SKOR' && skSub) setSkorSubFilter(skSub);
      setCameFromAllLeaders(true);
      setActiveTab('TOTAL_STANDINGS');
      pushArsivHistory({
        activeTab: 'TOTAL_STANDINGS',
        selectedVipLeague: 'ALL_LEADERS',
        vipSubView: 'STANDINGS',
        standingsFilter: f,
        masterSubFilter: nextMasterSub,
        skorSubFilter: nextSkorSub,
        fromAllLeaders: true
      });
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    const jumpVip = (lg: VipLeagueKey) => {
      ensureAllLeadersBaseHistory();
      setSelectedVipLeague(lg);
      setVipSubView('STANDINGS');
      setCameFromAllLeaders(true);
      setActiveTab('VIP_LEAGUES');
      pushArsivHistory({
        activeTab: 'VIP_LEAGUES',
        selectedVipLeague: lg,
        vipSubView: 'STANDINGS',
        standingsFilter,
        masterSubFilter,
        skorSubFilter,
        fromAllLeaders: true
      });
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    const items: LeaderBoardItem[] = [
      // ANA KLASMAN, SKOR VE BONUS (İLK 4 KLASMAN ÖDÜL FORMALI)
      {
        rowKey: 'GEN_MASTER',
        catTitle: 'MASTER',
        customEmblem: 'GOLD_CUP',
        prizeKit: 'GOZTEPE',
        rowCls: 'bg-gradient-to-r from-[#2b1f06] via-[#121c3b] to-[#091229] border-amber-400/35 hover:border-amber-300/70',
        badgeBoxCls: 'bg-black/30 border-amber-400/40',
        ptsCellCls: 'bg-[#2b1f06]/85 border-amber-400/30 text-amber-200',
        primaryMetricMode: 'PUAN',
        player: masterL
          ? {
              id: masterL.id,
              name: masterL.name,
              isChampion: masterL.isChampion,
              favoriteTeam: masterL.favoriteTeam,
              pts: masterL.masterPts,
              skor: masterL.totalSkor
            }
          : null,
        onJump: () => jumpGeneral('MASTER')
      },
      {
        rowKey: 'GEN_TFF',
        catTitle: 'TFF',
        customEmblem: 'TFF',
        prizeKit: 'ESKISEHIRSPOR',
        rowCls: 'bg-gradient-to-r from-[#520617] via-[#30040e] to-[#170207] border-rose-500/40 hover:border-rose-400/75',
        badgeBoxCls: 'bg-black/30 border-rose-400/40',
        ptsCellCls: 'bg-[#5e071a] border-rose-400/35 text-rose-100',
        primaryMetricMode: 'PUAN',
        player: tffL
          ? {
              id: tffL.id,
              name: tffL.name,
              isChampion: tffL.isChampion,
              favoriteTeam: tffL.favoriteTeam,
              pts: tffL.tffPts,
              skor: tffL.tffSkor
            }
          : null,
        onJump: () => jumpGeneral('TFF')
      },
      {
        rowKey: 'GEN_DFO',
        catTitle: 'DFO',
        customEmblem: 'FIFA',
        prizeKit: 'BAYERN',
        rowCls: 'bg-gradient-to-r from-[#0c2652] via-[#081838] to-[#050e24] border-sky-400/35 hover:border-sky-300/70',
        badgeBoxCls: 'bg-[#081c3d] border-sky-400/40',
        ptsCellCls: 'bg-[#0f2c5e] border-sky-400/30 text-sky-100',
        primaryMetricMode: 'PUAN',
        player: dfoL
          ? {
              id: dfoL.id,
              name: dfoL.name,
              isChampion: dfoL.isChampion,
              favoriteTeam: dfoL.favoriteTeam,
              pts: dfoL.dfoPts,
              skor: dfoL.dfoSkor
            }
          : null,
        onJump: () => jumpGeneral('DFO')
      },
      {
        rowKey: 'GEN_SKOR_MASTER',
        catTitle: 'SKOR MASTER',
        customEmblem: 'BIG_BALL',
        prizeKit: 'PSG',
        rowCls: 'bg-gradient-to-r from-[#361605] via-[#210e05] to-[#110805] border-orange-400/35 hover:border-orange-300/70',
        badgeBoxCls: 'bg-black/30 border-orange-400/40',
        ptsCellCls: 'bg-[#3d1906] border-orange-400/30 text-orange-100',
        primaryMetricMode: 'SKOR',
        player: skorMasterL
          ? {
              id: skorMasterL.id,
              name: skorMasterL.name,
              isChampion: skorMasterL.isChampion,
              favoriteTeam: skorMasterL.favoriteTeam,
              pts: skorMasterL.masterPts,
              skor: skorMasterL.totalSkor
            }
          : null,
        onJump: () => jumpGeneral('SKOR', 'DUZ')
      },
      {
        rowKey: 'GEN_SKOR_TFF',
        catTitle: 'SKOR TFF',
        customEmblem: 'TFF',
        rowCls: 'bg-gradient-to-r from-[#520617] via-[#30040e] to-[#170207] border-rose-500/40 hover:border-rose-400/75',
        badgeBoxCls: 'bg-black/30 border-rose-400/40',
        ptsCellCls: 'bg-[#5e071a] border-rose-400/35 text-rose-100',
        primaryMetricMode: 'SKOR',
        player: skorTffL
          ? {
              id: skorTffL.id,
              name: skorTffL.name,
              isChampion: skorTffL.isChampion,
              favoriteTeam: skorTffL.favoriteTeam,
              pts: skorTffL.tffPts,
              skor: skorTffL.tffSkor
            }
          : null,
        onJump: () => jumpGeneral('SKOR', 'TFF')
      },
      {
        rowKey: 'GEN_SKOR_DFO',
        catTitle: 'SKOR DFO',
        customEmblem: 'FIFA',
        rowCls: 'bg-gradient-to-r from-[#0e224d] via-[#091633] to-[#050d21] border-sky-400/35 hover:border-sky-300/70',
        badgeBoxCls: 'bg-[#081c3d] border-sky-400/40',
        ptsCellCls: 'bg-[#112a5c] border-sky-400/30 text-sky-100',
        primaryMetricMode: 'SKOR',
        player: skorDfoL
          ? {
              id: skorDfoL.id,
              name: skorDfoL.name,
              isChampion: skorDfoL.isChampion,
              favoriteTeam: skorDfoL.favoriteTeam,
              pts: skorDfoL.dfoPts,
              skor: skorDfoL.dfoSkor
            }
          : null,
        onJump: () => jumpGeneral('SKOR', 'DFO')
      },
      

      // UEFA MASTER -> ŞAMPİYONLAR LİGİ -> AVRUPA LİGİ -> KONFERANS LİGİ -> ULUSLAR LİGİ
      {
        rowKey: 'UEFA_MASTER',
        catTitle: 'UEFA MASTER',
        vipLogoKey: 'UEFA_MASTER',
        rowCls: 'bg-gradient-to-r from-[#2b1d05] via-[#0d1636] to-[#041c14] border-amber-400/35 hover:border-amber-300/70',
        badgeBoxCls: 'bg-black/30 border-amber-400/40',
        ptsCellCls: 'bg-[#102a6b] border-amber-400/30 text-amber-100',
        primaryMetricMode: 'PUAN',
        player: pickVipLeader('UEFA_MASTER'),
        onJump: () => jumpVip('UEFA_MASTER')
      },
      {
        rowKey: 'UCL',
        catTitle: 'ŞAMPİYONLAR LİGİ',
        vipLogoKey: 'UCL',
        rowCls: 'bg-gradient-to-r from-[#0d184f] via-[#091036] to-[#04081c] border-indigo-400/35 hover:border-indigo-300/70',
        badgeBoxCls: 'bg-black/30 border-indigo-400/40',
        ptsCellCls: 'bg-[#111c59] border-indigo-400/30 text-indigo-100',
        primaryMetricMode: 'PUAN',
        player: pickVipLeader('UCL'),
        onJump: () => jumpVip('UCL')
      },
      {
        rowKey: 'UEL',
        catTitle: 'AVRUPA LİGİ',
        vipLogoKey: 'UEL',
        rowCls: 'bg-gradient-to-r from-[#381604] via-[#210c02] to-[#0f0601] border-orange-500/35 hover:border-orange-400/70',
        badgeBoxCls: 'bg-black/30 border-orange-400/40',
        ptsCellCls: 'bg-[#451a05] border-orange-400/30 text-orange-100',
        primaryMetricMode: 'PUAN',
        player: pickVipLeader('UEL'),
        onJump: () => jumpVip('UEL')
      },
      {
        rowKey: 'UECL',
        catTitle: 'KONFERANS LİGİ',
        vipLogoKey: 'UECL',
        rowCls: 'bg-gradient-to-r from-[#053320] via-[#032014] to-[#02120b] border-emerald-500/35 hover:border-emerald-400/70',
        badgeBoxCls: 'bg-black/30 border-emerald-400/40',
        ptsCellCls: 'bg-[#054229] border-emerald-400/30 text-emerald-100',
        primaryMetricMode: 'PUAN',
        player: pickVipLeader('UECL'),
        onJump: () => jumpVip('UECL')
      },
      {
        rowKey: 'UNL',
        catTitle: 'ULUSLAR LİGİ',
        vipLogoKey: 'UNL',
        rowCls: 'bg-gradient-to-r from-[#082940] via-[#12112e] to-[#050f1a] border-cyan-500/35 hover:border-cyan-300/70',
        badgeBoxCls: 'bg-black/30 border-cyan-400/40',
        ptsCellCls: 'bg-[#0a3854] border-cyan-400/30 text-cyan-100',
        primaryMetricMode: 'PUAN',
        player: pickVipLeader('UNL'),
        onJump: () => jumpVip('UNL')
      },

      // SÜPER LİG -> TFF 1. LİG -> ZİRAAT TÜRKİYE KUPASI
      {
        rowKey: 'SUPERLIG',
        catTitle: 'SÜPER LİG',
        vipLogoKey: 'SUPERLIG',
        rowCls: 'bg-gradient-to-r from-[#520617] via-[#30040e] to-[#170207] border-rose-500/40 hover:border-rose-400/75',
        badgeBoxCls: 'bg-black/30 border-rose-400/40',
        ptsCellCls: 'bg-[#5e071a] border-rose-400/35 text-rose-100',
        primaryMetricMode: 'PUAN',
        player: pickVipLeader('SUPERLIG'),
        onJump: () => jumpVip('SUPERLIG')
      },
      {
        rowKey: 'TFF1LIG',
        catTitle: 'TFF 1. LİG',
        vipLogoKey: 'TFF1LIG',
        rowCls: 'bg-gradient-to-r from-[#361305] via-[#210c04] to-[#120602] border-amber-500/35 hover:border-amber-400/70',
        badgeBoxCls: 'bg-black/30 border-amber-400/40',
        ptsCellCls: 'bg-[#401707] border-amber-400/30 text-amber-100',
        primaryMetricMode: 'PUAN',
        player: pickVipLeader('TFF1LIG'),
        onJump: () => jumpVip('TFF1LIG')
      },
      {
        rowKey: 'ZTK',
        catTitle: 'TÜRKİYE KUPASI',
        vipLogoKey: 'ZTK',
        rowCls: 'bg-gradient-to-r from-[#45050e] via-[#260308] to-[#120204] border-red-500/35 hover:border-amber-400/70',
        badgeBoxCls: 'bg-black/30 border-amber-400/40',
        ptsCellCls: 'bg-[#4d0610] border-amber-400/30 text-amber-100',
        primaryMetricMode: 'PUAN',
        player: pickVipLeader('ZTK'),
        onJump: () => jumpVip('ZTK')
      },

      // PREMIER LİG -> LA LIGA -> SERIE A -> BUNDESLIGA -> LIGUE 1
      {
        rowKey: 'EPL',
        catTitle: 'PREMIER LİG',
        vipLogoKey: 'EPL',
        rowCls: 'bg-gradient-to-r from-[#2b0430] via-[#1b0836] to-[#062420] border-emerald-500/35 hover:border-emerald-400/70',
        badgeBoxCls: 'bg-black/30 border-emerald-400/40',
        ptsCellCls: 'bg-[#240429] border-emerald-400/30 text-emerald-200',
        primaryMetricMode: 'PUAN',
        player: pickVipLeader('EPL'),
        onJump: () => jumpVip('EPL')
      },
      {
        rowKey: 'LALIGA',
        catTitle: 'LA LIGA',
        vipLogoKey: 'LALIGA',
        rowCls: 'bg-gradient-to-r from-[#6e1d0f] via-[#451109] to-[#240905] border-[#ff6b4a]/45 hover:border-[#ff8566]/80',
        badgeBoxCls: 'bg-black/30 border-[#ff6b4a]/45',
        ptsCellCls: 'bg-[#7d2111] border-[#ff6b4a]/40 text-orange-50',
        primaryMetricMode: 'PUAN',
        player: pickVipLeader('LALIGA'),
        onJump: () => jumpVip('LALIGA')
      },
      {
        rowKey: 'SERIEA',
        catTitle: 'SERIE A',
        vipLogoKey: 'SERIEA',
        rowCls: 'bg-gradient-to-r from-[#06244f] via-[#071938] to-[#051e24] border-sky-500/35 hover:border-sky-400/70',
        badgeBoxCls: 'bg-black/30 border-sky-400/40',
        ptsCellCls: 'bg-[#082654] border-sky-400/30 text-sky-100',
        primaryMetricMode: 'PUAN',
        player: pickVipLeader('SERIEA'),
        onJump: () => jumpVip('SERIEA')
      },
      {
        rowKey: 'BUNDESLIGA',
        catTitle: 'BUNDESLIGA',
        vipLogoKey: 'BUNDESLIGA',
        rowCls: 'bg-gradient-to-r from-[#7c0a0a] via-[#3b0d0d] to-[#171214] border-red-400/50 hover:border-red-300/80',
        badgeBoxCls: 'bg-black/35 border-red-400/50',
        ptsCellCls: 'bg-[#8c0d0d] border-red-400/40 text-red-50',
        primaryMetricMode: 'PUAN',
        player: pickVipLeader('BUNDESLIGA'),
        onJump: () => jumpVip('BUNDESLIGA')
      },
      {
        rowKey: 'LIGUE1',
        catTitle: 'LIGUE 1',
        vipLogoKey: 'LIGUE1',
        rowCls: 'bg-gradient-to-r from-[#0c1d4d] via-[#091536] to-[#162408] border-lime-500/35 hover:border-lime-400/70',
        badgeBoxCls: 'bg-black/30 border-lime-400/40',
        ptsCellCls: 'bg-[#0d2054] border-lime-400/30 text-lime-200',
        primaryMetricMode: 'PUAN',
        player: pickVipLeader('LIGUE1'),
        onJump: () => jumpVip('LIGUE1')
      }
    ];

    return items;
  })();

  const vipDefaultLeagueTitleMap: Record<BaseVipLeagueKey, string> = {
    EPL: 'İNGİLTERE PREMIER LİG',
    LALIGA: 'İSPANYA LA LIGA',
    SERIEA: 'İTALYA SERIE A',
    BUNDESLIGA: 'ALMANYA BUNDESLIGA',
    LIGUE1: 'FRANSA LIGUE 1',
    SUPERLIG: 'TÜRKİYE SÜPER LİG',
    TFF1LIG: 'TÜRKİYE TFF 1. LİG',
    ZTK: 'ZİRAAT TÜRKİYE KUPASI',
    UCL: 'UEFA ŞAMPİYONLAR LİGİ',
    UEL: 'UEFA AVRUPA LİGİ',
    UECL: 'UEFA KONFERANS LİGİ',
    UNL: 'AVRUPA ULUSLAR LİGİ'
  };

  const displayedVipMatches =
    selectedVipLeague === 'UEFA_MASTER' && uefaMasterCardFilter !== 'ALL'
      ? vipLeagueBundle.matches.filter((m) => m.detectedKey === uefaMasterCardFilter)
      : vipLeagueBundle.matches;
const getUefaArchiveCardSkin = (
    detectedKey?: BaseVipLeagueKey | null,
    catNormStr: string = ''
  ) => {
    const rawKey = String(detectedKey || '').toUpperCase();

    const isUECL =
      rawKey === 'UECL' ||
      catNormStr.includes('KONFERANS') ||
      catNormStr.includes('CONFERENCE');
    const isUCL =
      !isUECL &&
      (rawKey === 'UCL' ||
        catNormStr.includes('SAMPIYONLAR') ||
        catNormStr.includes('CHAMPIONS') ||
        catNormStr.includes('U C L'));
    const isUEL =
      !isUECL &&
      !isUCL &&
      (rawKey === 'UEL' ||
        catNormStr.includes('AVRUPA LIGI') ||
        catNormStr.includes('EUROPA'));

    if (isUCL) {
      return {
        isUefa: true,
        type: 'UCL' as const,
        cardCls:
          'relative overflow-hidden bg-gradient-to-br from-[#0e1f6b] via-[#07113b] to-[#030617] border-indigo-400/65 shadow-[0_10px_28px_rgba(49,46,129,0.5)]',
        bannerCls:
          'bg-indigo-950/85 border-indigo-400/60 text-indigo-100 shadow-[0_0_16px_rgba(129,140,248,0.3)] backdrop-blur-sm',
        poolPillCls: 'bg-indigo-950/90 border-indigo-400/60 text-indigo-200',
        scoreBoxCls: 'bg-[#04081c]/90 border-indigo-400/50 text-white',
        bgTextureUrl: '/cl-bg.png',
        bgTextureFilterCls: 'opacity-35 mix-blend-screen',
        logoUrl: '/logos/ucl-dark.png?v=2'
      };
    }

    if (isUEL) {
      return {
        isUefa: true,
        type: 'UEL' as const,
        cardCls:
          'relative overflow-hidden bg-gradient-to-br from-[#4d1d04] via-[#240d02] to-[#0d0501] border-orange-500/65 shadow-[0_10px_28px_rgba(234,88,12,0.38)]',
        bannerCls:
          'bg-[#2e1103]/85 border-orange-400/60 text-orange-100 shadow-[0_0_16px_rgba(251,146,60,0.3)] backdrop-blur-sm',
        poolPillCls: 'bg-orange-950/90 border-orange-400/60 text-orange-200',
        scoreBoxCls: 'bg-[#170802]/90 border-orange-500/50 text-white',
        bgTextureUrl: '/el-bg.png',
        bgTextureFilterCls: 'opacity-35 mix-blend-screen',
        logoUrl: '/logos/uel-dark.png?v=2'
      };
    }

    if (isUECL) {
      return {
        isUefa: true,
        type: 'UECL' as const,
        cardCls:
          'relative overflow-hidden bg-gradient-to-br from-[#0c1f14] via-[#07110b] to-[#030705] border-[#00e65b]/55 shadow-[0_10px_28px_rgba(0,230,91,0.22)]',
        bannerCls:
          'bg-[#081a10]/90 border-[#00e65b]/55 text-[#bbf7d0] shadow-[0_0_16px_rgba(0,230,91,0.24)] backdrop-blur-sm',
        poolPillCls: 'bg-[#071a0f]/95 border-[#00e65b]/55 text-[#86efac]',
        scoreBoxCls: 'bg-[#030a06]/95 border-[#00e65b]/45 text-white',
        bgTextureUrl: '/el-bg.png',
        bgTextureFilterCls: 'opacity-35 mix-blend-screen hue-rotate-[110deg] saturate-150',
        logoUrl: '/logos/uecl-dark.png?v=2'
      };
    }

    return {
      isUefa: false,
      type: 'DEFAULT' as const,
      cardCls: '',
      bannerCls: '',
      poolPillCls: '',
      scoreBoxCls: '',
      bgTextureUrl: '',
      bgTextureFilterCls: '',
      logoUrl: ''
    };
  };

  // MAÇ ARŞİVİ İLE BİREBİR AYNI ORTAK MAÇ KARTI ÇİZİCİSİ (VARSAYILAN KAPALI & EŞİT BOY)
  const renderArchiveMatchCard = (m: OfficialMatchRow) => {
    const key = `${m.week_num}-${m.match_index}`;
    const isRadarOpen = Boolean(expandedArchiveCards[key]);
    const isFin = m.status === 'FINISHED';
    const isPost = m.status === 'POSTPONED';
    const isTff = isStrictTffMatch(m.category, m.home_team, m.away_team, m.pool_type);

    const bulMatch = recentBulletins.find(
      (b: any) =>
        Number(b.week_num) === Number(m.week_num) &&
        Number(b.match_index) === Number(m.match_index)
    );

    const detectedLg =
      ((m as any)?.detectedKey as BaseVipLeagueKey | undefined) ||
      classifyVipLeagueMatch(
        (m.category && m.category !== 'GENEL' ? m.category : '') || bulMatch?.category || '',
        m.home_team,
        m.away_team,
        m.pool_type
      );

    const rawCat = String(
      (m.category && m.category !== 'GENEL' ? m.category : '') ||
        bulMatch?.category ||
        (detectedLg ? vipDefaultLeagueTitleMap[detectedLg] : '') ||
        (isTff ? 'TÜRKİYE SÜPER LİG' : 'AVRUPA FUTBOLU')
    ).trim();

    const theme: any = getEliteTheme(
      isTff && !normalizeTrName(rawCat).includes('TURKIYE') && !normalizeTrName(rawCat).includes('TFF')
        ? `TÜRKİYE ${rawCat}`
        : rawCat,
      String(m.home_team || '').toUpperCase(),
      String(m.away_team || '').toUpperCase()
    );

    const leagueTitle = String(
      theme?.leagueName || theme?.title || rawCat || (isTff ? 'TÜRKİYE TFF' : 'DFO AVRUPA')
    ).toUpperCase();

    const catNorm = normalizeTrName(leagueTitle);
    const uefaSkin = !isTff ? getUefaArchiveCardSkin(detectedLg, catNorm) : getUefaArchiveCardSkin(null, '');

    const leagueLogo = uefaSkin.isUefa
      ? uefaSkin.logoUrl
      : String(theme?.leagueLogo || theme?.catLogo || theme?.tournamentLogo || '').trim();

    let cardOuterCls =
      theme?.cardBg ||
      'bg-gradient-to-b from-[#081529] via-[#061020] to-[#040a15] border-sky-500/35 shadow-[0_8px_26px_rgba(2,132,199,0.14)]';
    let bannerCls =
      'bg-[#071d36]/90 border-sky-400/45 text-sky-200 shadow-[0_0_16px_rgba(56,189,248,0.22)]';
    let poolPillCls = 'bg-sky-950/90 border-sky-500/50 text-sky-300';
    let scoreBoxCls = 'bg-[#040914] border-slate-700/80 text-white';

    if (isTff) {
      cardOuterCls =
        'bg-gradient-to-b from-[#4c0714] via-[#2f050d] to-[#170206] border-rose-500/75 shadow-[0_8px_28px_rgba(225,29,72,0.28)]';
      bannerCls =
        'bg-rose-950/90 border-rose-400/65 text-rose-100 shadow-[0_0_18px_rgba(244,63,94,0.32)]';
      poolPillCls = 'bg-rose-950 border-rose-400/70 text-rose-200';
      scoreBoxCls = 'bg-[#1c0308] border-rose-500/60 text-white';
    } else if (uefaSkin.isUefa) {
      cardOuterCls = uefaSkin.cardCls;
      bannerCls = uefaSkin.bannerCls;
      poolPillCls = uefaSkin.poolPillCls;
      scoreBoxCls = uefaSkin.scoreBoxCls;
    } else if (catNorm.includes('ULUSLAR') || catNorm.includes('NATIONS')) {
      cardOuterCls =
        'bg-gradient-to-b from-[#082c44] via-[#121636] to-[#050c1a] border-cyan-400/60 shadow-[0_8px_26px_rgba(34,211,238,0.2)]';
      bannerCls =
        'bg-cyan-950/90 border-cyan-400/55 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.25)]';
      poolPillCls = 'bg-cyan-950/90 border-cyan-400/60 text-cyan-200';
    }

    const winnerIds = (m.winner_ids || []).filter(
      (id) => !EXCLUDED_IDS.has(String(id).trim())
    );
    const pts =
      m.points_awarded !== null && m.points_awarded !== undefined
        ? Number(m.points_awarded)
        : calcMatchPts(winnerIds.length);

    const winnerEntries = winnerIds
      .map((uid) => {
        const cleanId = String(uid).trim();
        const pObj = playersMap[cleanId];
        const nm = pObj?.name || cleanId;
        return {
          id: cleanId,
          name: nm,
          favTeam: resolvePlayerFavTeam(cleanId, nm)
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'));

    return (
      <div
        key={key}
        className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col gap-3 transition-all ${cardOuterCls}`}
      >
        {/* SADECE ŞAMPİYONLAR LİGİ, AVRUPA LİGİ VE KONFERANS LİGİ ARKA PLAN DOKUSU */}
        {uefaSkin.isUefa && (
          <>
            <div
              className={`pointer-events-none absolute inset-0 bg-cover bg-center ${uefaSkin.bgTextureFilterCls}`}
              style={{ backgroundImage: `url('${uefaSkin.bgTextureUrl}')` }}
            />
            <img
              src={uefaSkin.logoUrl}
              alt=""
              className="pointer-events-none absolute -right-5 -bottom-5 w-32 h-32 object-contain opacity-[0.09] brightness-125"
            />
          </>
        )}

        <div className="relative z-10 flex items-center justify-center text-[10px] sm:text-[10.5px] font-black tracking-wider text-slate-200 uppercase">
          <span>
            {m.week_num}. HAFTA {m.match_index}. MAÇ
            {m.match_date ? ` • ${m.match_date}` : ''}
            {m.match_time ? ` ${m.match_time}` : ''}
          </span>
        </div>

        <div
          className={`relative z-10 w-full py-1.5 px-3 rounded-xl border text-center text-[10px] sm:text-[11px] font-black uppercase tracking-widest truncate ${bannerCls}`}
        >
          {leagueTitle}
        </div>

        <div className="relative z-10 grid grid-cols-3 items-center gap-2 py-1.5">
          <div className="flex flex-col items-center gap-2 min-w-0">
            <img
              src={theme.homeLogo}
              alt={m.home_team}
              className="w-[68px] h-[68px] sm:w-[78px] sm:h-[78px] object-contain shrink-0 drop-shadow-[0_6px_12px_rgba(0,0,0,0.6)]"
              loading="lazy"
            />
            <span className="text-[10.5px] sm:text-xs font-black text-white uppercase text-center leading-tight line-clamp-2">
              {m.home_team}
            </span>
          </div>

          <div className="flex flex-col items-center justify-center gap-1.5">
            {leagueLogo && (
              <img
                src={leagueLogo}
                alt={leagueTitle}
                className={`w-10 h-10 sm:w-11 sm:h-11 object-contain ${
                  uefaSkin.isUefa
                    ? 'brightness-110 drop-shadow-[0_2px_10px_rgba(255,255,255,0.35)]'
                    : 'drop-shadow'
                }`}
                loading="lazy"
              />
            )}

            <span
              className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                isFin
                  ? 'bg-slate-900/90 text-slate-200 border-slate-600/80'
                  : isPost
                  ? 'bg-amber-950/90 text-amber-300 border-amber-500/70'
                  : 'bg-sky-950/90 text-sky-300 border-sky-500/60'
              }`}
            >
              {isFin ? 'MS (BİTTİ)' : isPost ? 'ERTELENDİ' : m.match_time || 'BAŞLAMADI'}
            </span>

            <div
              className={`px-3.5 py-1.5 rounded-xl border min-w-[84px] sm:min-w-[96px] text-center shadow-inner ${scoreBoxCls}`}
            >
              {isFin ? (
                <span className="text-lg sm:text-xl font-black tracking-wider tabular-nums">
                  {m.home_score} <span className="text-slate-400 mx-0.5">:</span> {m.away_score}
                </span>
              ) : isPost ? (
                <span className="text-xs sm:text-sm font-black text-amber-400">ERT</span>
              ) : (
                <span className="text-sm sm:text-base font-black text-slate-400">- : -</span>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center gap-2 min-w-0">
            <img
              src={theme.awayLogo}
              alt={m.away_team}
              className="w-[68px] h-[68px] sm:w-[78px] sm:h-[78px] object-contain shrink-0 drop-shadow-[0_6px_12px_rgba(0,0,0,0.6)]"
              loading="lazy"
            />
            <span className="text-[10.5px] sm:text-xs font-black text-white uppercase text-center leading-tight line-clamp-2">
              {m.away_team}
            </span>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between pt-2 border-t border-white/10 text-[10px] font-black">
          <span
            className={
              isFin && winnerEntries.length > 0
                ? 'text-emerald-400'
                : isPost
                ? 'text-amber-400'
                : 'text-slate-400'
            }
          >
            {isPost
              ? 'Maç ertelendi'
              : isFin
              ? `${winnerEntries.length} kişi tam isabetli`
              : 'Henüz sonuçlanmadı'}
          </span>

          <span
            className={`px-2.5 py-0.5 rounded-full border text-[9px] uppercase tracking-wider ${poolPillCls}`}
          >
            {isTff ? 'TFF MAÇI' : 'DFO MAÇI'}
          </span>

          {isFin && winnerEntries.length > 0 ? (
            <button
              type="button"
              onClick={() =>
                setExpandedArchiveCards((prev) => ({
                  ...prev,
                  [key]: !isRadarOpen
                }))
              }
              className="text-sky-300 hover:text-white text-[10px] font-black cursor-pointer"
            >
              {isRadarOpen ? 'Radar Gizle ▲' : 'Radar Aç ▼'}
            </button>
          ) : (
            <span className="text-slate-500 text-[10px]">—</span>
          )}
        </div>

        {isFin && winnerEntries.length > 0 && isRadarOpen && (
          <div className="relative z-10 rounded-xl border border-emerald-500/35 bg-[#031214]/90 p-2.5 flex flex-col gap-2">
            <div className="flex justify-center">
              <span className="px-3.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow">
                +{pts} PUAN YAZILDI
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              {winnerEntries.map((wEntry) => {
                const cLogo = getClubLogoUrl(wEntry.favTeam);
                const cleanNm = stripTrophies(wEntry.name);

                return (
                  <div
                    key={wEntry.id}
                    onClick={() => setSelectedDossierPlayerId(wEntry.id)}
                    className="w-full py-1.5 px-3 rounded-lg bg-[#050b18]/95 hover:bg-slate-800/80 border border-slate-800/90 flex items-center justify-center gap-1.5 text-white text-[11px] sm:text-xs font-black uppercase cursor-pointer transition-colors"
                  >
                    {cLogo && (
                      <img
                        src={cLogo}
                        alt={wEntry.favTeam}
                        width={18}
                        height={18}
                        style={{ width: '18px', height: '18px', minWidth: '18px', maxWidth: '18px' }}
                        className="w-[18px] h-[18px] object-contain shrink-0"
                        loading="lazy"
                      />
                    )}
                    <span className="truncate">{cleanNm}</span>
                    <ChampionTrophyCrest name={cleanNm} compact />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const isTopWeekMenuOpen = Boolean(expandedArchiveCards['__TOP_WEEK_MENU__']);
  const isTopLeaguesMenuOpen = Boolean(expandedArchiveCards['__TOP_LEAGUE_MENU__']);

  const toggleTopWeekMenu = () => {
    setExpandedArchiveCards((prev) => ({
      ...prev,
      __TOP_WEEK_MENU__: !prev['__TOP_WEEK_MENU__'],
      __TOP_LEAGUE_MENU__: false
    }));
  };

  const toggleTopLeaguesMenu = () => {
    setExpandedArchiveCards((prev) => ({
      ...prev,
      __TOP_LEAGUE_MENU__: !prev['__TOP_LEAGUE_MENU__'],
      __TOP_WEEK_MENU__: false
    }));
  };

  const closeTopMenus = () => {
    setExpandedArchiveCards((prev) => ({
      ...prev,
      __TOP_WEEK_MENU__: false,
      __TOP_LEAGUE_MENU__: false
    }));
  };

  // HER LİG VE UEFA TURNUVASI İÇİN KENDİ RENK TEMASI
  const vipPillIdleThemeMap: Record<VipLeagueKey, string> = {
    ALL_LEADERS:
      'bg-gradient-to-r from-[#0d1b42] to-[#071126] text-white border-white/25 hover:border-white',
    EPL: 'bg-gradient-to-r from-[#2d0636] to-[#082b26] text-emerald-200 border-emerald-400/45 hover:border-emerald-300 hover:text-white',
    LALIGA: 'bg-gradient-to-r from-[#400d13] to-[#260a12] text-orange-200 border-orange-400/45 hover:border-orange-300 hover:text-white',
    SERIEA: 'bg-gradient-to-r from-[#072859] to-[#051a3b] text-sky-200 border-sky-400/45 hover:border-sky-300 hover:text-white',
    BUNDESLIGA: 'bg-gradient-to-r from-[#47070e] to-[#240509] text-red-200 border-red-400/45 hover:border-red-300 hover:text-white',
    LIGUE1: 'bg-gradient-to-r from-[#0e225c] to-[#17290b] text-lime-200 border-lime-400/45 hover:border-lime-300 hover:text-white',
    SUPERLIG: 'bg-gradient-to-r from-[#520616] to-[#29030c] text-rose-200 border-rose-400/50 hover:border-rose-300 hover:text-white',
    TFF1LIG: 'bg-gradient-to-r from-[#451907] to-[#240d04] text-amber-200 border-amber-400/50 hover:border-amber-300 hover:text-white',
    ZTK: 'bg-gradient-to-r from-[#590712] to-[#2b0409] text-amber-200 border-red-400/55 hover:border-amber-300 hover:text-white',
    UCL: 'bg-gradient-to-r from-[#11226e] to-[#070f36] text-indigo-100 border-indigo-400/55 hover:border-indigo-300 hover:text-white',
    UEL: 'bg-gradient-to-r from-[#4f1e05] to-[#240d02] text-orange-200 border-orange-400/55 hover:border-orange-300 hover:text-white',
    UECL: 'bg-gradient-to-r from-[#0a2919] to-[#05140c] text-[#86efac] border-[#00e65b]/50 hover:border-[#00e65b] hover:text-white',
    UEFA_MASTER: 'bg-gradient-to-r from-[#3d2806] via-[#122254] to-[#072e20] text-amber-200 border-amber-400/60 hover:border-amber-300 hover:text-white',
    UNL: 'bg-gradient-to-r from-[#093552] to-[#1a1538] text-cyan-200 border-cyan-400/50 hover:border-cyan-300 hover:text-white'
  };

  // RESMİ KOYU MOD LİG & TURNUVA LOGOLARI (TR/DE HARF HATASI SIFIR)
  const getMenuTournamentLogo = (lgKey: BaseVipLeagueKey): { primary: string; fallback: string } => {
    if (lgKey === 'UCL') return { primary: '/logos/ucl-dark.png?v=2', fallback: '/champions-league.png' };
    if (lgKey === 'UEL') return { primary: '/logos/uel-dark.png?v=2', fallback: '/europa-league.png' };
    if (lgKey === 'UECL') return { primary: '/logos/uecl-dark.png?v=2', fallback: '/conference-league.png' };
    if (lgKey === 'ZTK') {
      return {
        primary: 'https://upload.wikimedia.org/wikipedia/tr/e/ee/Ziraat_T%C3%BCrkiye_Kupasi_logo.png',
        fallback: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/206.png'
      };
    }

    const fotmobDarkDefaults: Record<BaseVipLeagueKey, string> = {
      EPL: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/47.png',
      LALIGA: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/87.png',
      SERIEA: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/55.png',
      BUNDESLIGA: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/54.png',
      LIGUE1: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/53.png',
      SUPERLIG: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/71.png',
      TFF1LIG: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/130.png',
      ZTK: 'https://upload.wikimedia.org/wikipedia/tr/e/ee/Ziraat_T%C3%BCrkiye_Kupasi_logo.png',
      UCL: '/logos/ucl-dark.png?v=2',
      UEL: '/logos/uel-dark.png?v=2',
      UECL: '/logos/uecl-dark.png?v=2',
      UNL: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/9806.png'
    };

    const sampleMatch = vipLeagueBundle.matches.find((m) => m.detectedKey === lgKey);
    const tObj: any = getEliteTheme(
      vipDefaultLeagueTitleMap[lgKey],
      String(sampleMatch?.home_team || '').toUpperCase(),
      String(sampleMatch?.away_team || '').toUpperCase()
    );
    const rawLogo = String(tObj?.leagueLogo || tObj?.catLogo || tObj?.tournamentLogo || '').trim();

    if (rawLogo.includes('images.fotmob.com/image_resources/logo/leaguelogo/') && !rawLogo.includes('/dark/')) {
      return {
        primary: rawLogo.replace('/leaguelogo/', '/leaguelogo/dark/'),
        fallback: rawLogo
      };
    }

    return {
      primary: fotmobDarkDefaults[lgKey] || rawLogo,
      fallback: rawLogo || fotmobDarkDefaults[lgKey]
    };
  };

  const renderLeagueMiniLogo = (lgKey: VipLeagueKey, sizeCls: string = 'w-4 h-4 sm:w-[18px] sm:h-[18px]') => {
    if (lgKey === 'ALL_LEADERS') {
      return <span className="text-sm leading-none">🏆</span>;
    }
    if (lgKey === 'UEFA_MASTER') {
      return (
        <span className="inline-flex items-center -space-x-1 shrink-0">
          <img src="/logos/ucl-dark.png?v=2" alt="" className="w-3.5 h-3.5 object-contain brightness-110" />
          <img src="/logos/uel-dark.png?v=2" alt="" className="w-3.5 h-3.5 object-contain brightness-110" />
          <img src="/logos/uecl-dark.png?v=2" alt="" className="w-3.5 h-3.5 object-contain brightness-110" />
        </span>
      );
    }
    const { primary, fallback } = getMenuTournamentLogo(lgKey);
    return (
      <img
        src={primary}
        alt=""
        onError={(e) => {
          if (fallback && e.currentTarget.src !== fallback) {
            e.currentTarget.src = fallback;
          }
        }}
        className={`${sizeCls} object-contain shrink-0 brightness-110 drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]`}
      />
    );
  };

  // ÇELENKLİ VE YILDIZLI ALTIN MAREŞAL / GENERAL RÜTBE ARMASI (MASTER PUAN ÖZEL)
  const renderMarshalRankCrest = (sizeCls: string = 'w-5 h-5 sm:w-6 sm:h-6') => (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none ${sizeCls} drop-shadow-[0_2px_8px_rgba(250,204,21,0.55)]`}
    >
      <svg viewBox="0 0 64 56" className="w-full h-full overflow-visible block">
        <defs>
          <linearGradient id="marshalGoldWreath" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="40%" stopColor="#FDE047" />
            <stop offset="80%" stopColor="#EAB308" />
            <stop offset="100%" stopColor="#A16207" />
          </linearGradient>
        </defs>
        {/* Sol Altın Defne Çelengi */}
        <path
          d="M28 49 C15 46 7 35 8 19 C9 12 13 6 19 3 C15 10 14 18 16 26 C18 35 23 42 30 46 Z"
          fill="url(#marshalGoldWreath)"
        />
        <path
          d="M11 33 C7 29 6 23 8 17 M13 40 C9 37 7 31 8 26 M18 45 C13 43 10 38 11 33 M13 24 C10 19 11 13 15 9"
          stroke="#FEF08A"
          strokeWidth="2.1"
          strokeLinecap="round"
          fill="none"
        />
        {/* Sağ Altın Defne Çelengi */}
        <path
          d="M36 49 C49 46 57 35 56 19 C55 12 51 6 45 3 C49 10 50 18 48 26 C46 35 41 42 34 46 Z"
          fill="url(#marshalGoldWreath)"
        />
        <path
          d="M53 33 C57 29 58 23 56 17 M51 40 C55 37 57 31 56 26 M46 45 C51 43 54 38 53 33 M51 24 C54 19 53 13 49 9"
          stroke="#FEF08A"
          strokeWidth="2.1"
          strokeLinecap="round"
          fill="none"
        />
        {/* Alt Kurdele Düğümü */}
        <path
          d="M25 48 L32 45 L39 48 L36 53 L32 50 L28 53 Z"
          fill="#FACC15"
          stroke="#854D0E"
          strokeWidth="1"
        />
        {/* Üst 3 Komuta Yıldızı */}
        <polygon points="21,14 22.4,17 25.6,17.3 23.2,19.4 23.9,22.5 21,20.8 18.1,22.5 18.8,19.4 16.4,17.3 19.6,17" fill="#FEF08A" />
        <polygon points="32,9 33.6,12.4 37.2,12.8 34.5,15.2 35.3,18.8 32,16.9 28.7,18.8 29.5,15.2 26.8,12.8 30.4,12.4" fill="#FFFBEB" />
        <polygon points="43,14 44.4,17 47.6,17.3 45.2,19.4 45.9,22.5 43,20.8 40.1,22.5 40.8,19.4 38.4,17.3 41.6,17" fill="#FEF08A" />
        {/* Merkez Büyük Mareşal Yıldızı */}
        <polygon
          points="32,19 35.4,26.2 43.2,27.2 37.4,32.6 38.9,40.4 32,36.6 25.1,40.4 26.6,32.6 20.8,27.2 28.6,26.2"
          fill="url(#marshalGoldWreath)"
          stroke="#713F12"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );

  const activeWeekViewLabel =
    activeTab === 'CARDS'
      ? `${selectedWeek}. HAFTA MAÇ ARŞİVİ`
      : activeTab === 'WEEK_CHECK'
      ? `${selectedWeek}. HAFTA ÖZETİ`
      : activeTab === 'WEEK_CUMULATIVE'
      ? `${selectedWeek}. HAFTA GENEL`
      : activeTab === 'LEADERS_TIMELINE'
      ? 'LİDERLER'
      : liveActiveMatchCount > 0
      ? `CANLI MASTER PUAN (${liveActiveMatchCount})`
      : 'MASTER PUAN';

  return (
    <div className="w-full max-w-5xl mx-auto px-2 sm:px-4 pt-3 pb-12 flex flex-col gap-3">
      {/* YENİ KOMPAKT AÇILIR-KAPANIR ÜST KOMUTA BAR (HAFTA KUTUCUĞU + LİGLER & UEFA KUTUCUĞU) */}
      <div className="bg-[#071126] border border-slate-800 rounded-2xl shadow-lg overflow-hidden">
        <div className="px-2.5 py-2.5 sm:px-4 sm:py-3 flex flex-wrap items-center justify-between gap-2">
          {/* 1. KUTUCUK: HAFTA SEÇİMİ + ÇELENKLİ MASTER PUAN / MAÇ ARŞİVİ / HAFTA ÖZETİ / HAFTA GENEL / LİDERLER */}
          <button
            type="button"
            onClick={toggleTopWeekMenu}
            className={`flex-1 min-w-[205px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
              activeTab === 'TOTAL_STANDINGS'
                ? 'bg-gradient-to-r from-[#3b2604] via-[#1c1608] to-[#0a142e] border-amber-400/80 text-amber-100 shadow-[0_0_18px_rgba(245,158,11,0.32)]'
                : activeTab !== 'VIP_LEAGUES'
                ? 'bg-gradient-to-r from-[#132d73] via-[#0c1d4d] to-[#071230] border-blue-400/70 text-white shadow-[0_0_14px_rgba(37,99,235,0.3)]'
                : 'bg-[#040917] border-slate-800 hover:border-amber-400/60 text-slate-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="shrink-0 px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/40 text-sky-300 text-[10px] sm:text-[11px] font-black uppercase tracking-wider">
                {selectedWeek}. HAFTA
              </span>
              {activeTab === 'TOTAL_STANDINGS' && renderMarshalRankCrest('w-5 h-5 sm:w-6 sm:h-6')}
              <span
                className={`text-[10.5px] sm:text-xs font-black uppercase tracking-wider truncate ${
                  activeTab === 'TOTAL_STANDINGS' ? 'text-amber-200' : 'text-white'
                }`}
              >
                {activeTab !== 'VIP_LEAGUES' ? activeWeekViewLabel : 'MASTER PUAN & ARŞİV'}
              </span>
              {liveActiveMatchCount > 0 && activeTab === 'TOTAL_STANDINGS' && (
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-90" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
                </span>
              )}
            </div>
            <span className="shrink-0 px-2 py-0.5 rounded-md bg-black/40 border border-white/15 text-[9.5px] sm:text-[10px] font-black text-amber-300">
              {isTopWeekMenuOpen ? 'KAPAT ▲' : 'SEÇENEKLER ▼'}
            </span>
          </button>

          {/* 2. KUTUCUK: RESMİ LOGOLU & RENK TEMALI LİGLER VE UEFA KUPALARI MENÜSÜ */}
          <div className="flex-1 min-w-[205px] flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleTopLeaguesMenu}
              className={`flex-1 min-w-0 px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeTab === 'VIP_LEAGUES'
                  ? `bg-gradient-to-r ${activeVipMeta.headerGradCls} border-white/40 text-white shadow-lg`
                  : 'bg-gradient-to-r from-[#101c42] via-[#0a1530] to-[#06241b] border-indigo-400/45 hover:border-amber-300/70 text-white'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {activeTab === 'VIP_LEAGUES' ? (
                  renderLeagueMiniLogo(selectedVipLeague, 'w-5 h-5 sm:w-6 sm:h-6')
                ) : (
                  renderLeagueMiniLogo('UEFA_MASTER')
                )}
                <span className="text-[10.5px] sm:text-xs font-black uppercase tracking-wider truncate">
                  {activeTab === 'VIP_LEAGUES'
                    ? `${activeVipMeta.shortLabel} (${vipLeagueBundle.matchCountsByLeague[selectedVipLeague] || 0})`
                    : 'LİGLER & UEFA KUPALARI'}
                </span>
              </div>
              <span className="shrink-0 px-2 py-0.5 rounded-md bg-black/45 border border-white/15 text-[9.5px] sm:text-[10px] font-black text-amber-300">
                {isTopLeaguesMenuOpen ? 'KAPAT ▲' : 'LİGLER ▼'}
              </span>
            </button>

            {activeTab === 'VIP_LEAGUES' && activeVipMeta.group === 'UEFA' && (
              <button
                type="button"
                onClick={() => {
                  const next = !uefaSoundEnabled;
                  setUefaSoundEnabled(next);
                  if (!next) stopUefaAnthem();
                }}
                title="Turnuva Müziğini Aç / Kapat"
                className={`shrink-0 px-2.5 py-2 rounded-xl text-xs font-black border cursor-pointer transition-colors ${
                  uefaSoundEnabled
                    ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/60 hover:border-emerald-300'
                    : 'bg-[#040917] text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {uefaSoundEnabled ? '🔊' : '🔇'}
              </button>
            )}
          </div>
        </div>

        {/* AÇILIR PANEL 1: HAFTA SEÇİMİ VE HAFTA GÖRÜNÜMLERİ (AŞAĞI DOĞRU AÇILIR) */}
        {isTopWeekMenuOpen && (
          <div className="bg-[#040a18] border-t border-slate-800 px-3 py-3 sm:px-4 flex flex-col gap-3 shadow-2xl">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    key: 'TOTAL_STANDINGS',
                    label:
                      liveActiveMatchCount > 0
                        ? `CANLI MASTER PUAN (${liveActiveMatchCount})`
                        : 'MASTER PUAN',
                    isLive: liveActiveMatchCount > 0,
                    isMarshal: true
                  },
                  {
                    key: 'CARDS',
                    label: `${selectedWeek}. HAFTA MAÇ ARŞİVİ`,
                    isLive: false,
                    isMarshal: false
                  },
                  {
                    key: 'WEEK_CHECK',
                    label: `${selectedWeek}. HAFTA ÖZETİ`,
                    isLive: false,
                    isMarshal: false
                  },
                  {
                    key: 'WEEK_CUMULATIVE',
                    label: `${selectedWeek}. HAFTA GENEL`,
                    isLive: false,
                    isMarshal: false
                  },
                  {
                    key: 'LEADERS_TIMELINE',
                    label: 'LİDERLER',
                    isLive: false,
                    isMarshal: false
                  }
                ] as const
              ).map((item) => {
                const isAct = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      stopUefaAnthem();
                      setActiveTab(item.key);
                      closeTopMenus();
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-wider border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                      item.isMarshal
                        ? isAct
                          ? 'bg-gradient-to-r from-[#573704] via-[#362204] to-[#1a1103] text-amber-100 border-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                          : 'bg-gradient-to-r from-[#2e1d04] to-[#140e03] text-amber-200 border-amber-500/60 hover:border-amber-300 hover:text-white'
                        : isAct
                        ? item.isLive
                          ? 'bg-emerald-700 text-white border-emerald-400/80 shadow-[0_0_12px_rgba(16,185,129,0.4)]'
                          : 'bg-[#15368a] text-white border-blue-400/80 shadow-[0_0_12px_rgba(37,99,235,0.4)]'
                        : 'bg-[#071126] text-slate-200 border-slate-800 hover:border-sky-400 hover:text-white'
                    }`}
                  >
                    {item.isMarshal && renderMarshalRankCrest('w-4 h-4 sm:w-5 sm:h-5')}
                    {item.isLive && (
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                    )}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-2.5 border-t border-slate-800/90 flex flex-col gap-1.5">
              <span className="text-[9.5px] font-black uppercase tracking-widest text-sky-400">
                HAFTA SEÇİN (SEÇTİĞİNİZ HAFTANIN ÖZET, ARŞİV VE GENEL TABLOSU YÜKLENİR):
              </span>
              <div className="flex flex-wrap items-center gap-1.5 max-h-36 overflow-y-auto pr-1">
                {[...availableWeeks]
                  .sort((a, b) => b - a)
                  .map((w) => {
                    const isWkSelected = w === selectedWeek;
                    return (
                      <button
                        key={w}
                        type="button"
                        onClick={() => {
                          setSelectedWeek(w);
                          if (activeTab === 'VIP_LEAGUES') {
                            stopUefaAnthem();
                            setActiveTab('WEEK_CUMULATIVE');
                          }
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[10px] sm:text-[10.5px] font-black uppercase border cursor-pointer transition-colors ${
                          isWkSelected
                            ? 'bg-sky-500 text-slate-950 border-sky-200 shadow-[0_0_10px_rgba(56,189,248,0.45)]'
                            : 'bg-[#071126] text-slate-300 border-slate-800 hover:border-sky-500/60 hover:text-white'
                        }`}
                      >
                        {w}. Hafta
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        )}

        {/* AÇILIR PANEL 2: TÜM LİDERLER + ULUSAL LİGLER + UEFA TURNUVALARI */}
        {isTopLeaguesMenuOpen && (
          <div className="bg-[#040a18] border-t border-slate-800 px-3 py-3 sm:px-4 flex flex-col gap-3 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
              <button
                type="button"
                onClick={() => {
                  stopUefaAnthem();
                  setCameFromAllLeaders(false);
                  setSelectedVipLeague('ALL_LEADERS');
                  setVipSubView('STANDINGS');
                  setActiveTab('VIP_LEAGUES');
                  pushArsivHistory({
                    activeTab: 'VIP_LEAGUES',
                    selectedVipLeague: 'ALL_LEADERS',
                    vipSubView: 'STANDINGS',
                    standingsFilter,
                    masterSubFilter,
                    skorSubFilter,
                    fromAllLeaders: false
                  });
                  closeTopMenus();
                }}
                className={`w-full sm:w-auto px-4 py-2 rounded-xl text-[11px] sm:text-xs font-black uppercase tracking-wider border transition-colors cursor-pointer inline-flex items-center justify-center gap-2 ${
                  activeTab === 'VIP_LEAGUES' && selectedVipLeague === 'ALL_LEADERS'
                    ? 'bg-white text-[#071126] border-white shadow-sm'
                    : 'bg-gradient-to-r from-[#0d1c45] to-[#071126] text-white border-white/25 hover:border-white'
                }`}
              >
                <span className="text-base leading-none">🏆</span>
                <span>TÜM LİDERLER</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[9.5px] border ${
                    activeTab === 'VIP_LEAGUES' && selectedVipLeague === 'ALL_LEADERS'
                      ? 'bg-[#071126]/10 text-[#071126] border-[#071126]/20'
                      : 'bg-black/35 text-slate-200 border-white/15'
                  }`}
                >
                  20 KLASMAN
                </span>
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[9.5px] font-black uppercase tracking-widest text-amber-300">
                ULUSAL LİGLER & KUPA (RESMİ LOGOLU & TEMALI KLASMAN):
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {domesticVipList.map((lg) => {
                  const isSelected = activeTab === 'VIP_LEAGUES' && selectedVipLeague === lg.key;
                  const cnt = vipLeagueBundle.matchCountsByLeague[lg.key] || 0;
                  return (
                    <button
                      key={lg.key}
                      type="button"
                      onClick={() => {
                        stopUefaAnthem();
                        setSelectedVipLeague(lg.key);
                        setUefaMasterCardFilter('ALL');
                        setActiveTab('VIP_LEAGUES');
                        closeTopMenus();
                      }}
                      className={`px-3 py-1.5 rounded-xl text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                        isSelected ? lg.pillActiveCls : vipPillIdleThemeMap[lg.key]
                      }`}
                    >
                      {renderLeagueMiniLogo(lg.key)}
                      <span>{lg.shortLabel}</span>
                      <span
                        className={`text-[9px] px-1 rounded ${
                          isSelected ? 'bg-black/25' : 'bg-black/35 text-white/80'
                        }`}
                      >
                        ({cnt})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2.5 border-t border-slate-800/90 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[9.5px] font-black uppercase tracking-widest text-sky-300">
                  UEFA KUPALARI & ULUSLAR LİGİ:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = !uefaSoundEnabled;
                    setUefaSoundEnabled(next);
                    if (!next) stopUefaAnthem();
                  }}
                  className={`px-2.5 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-wider border cursor-pointer transition-colors ${
                    uefaSoundEnabled
                      ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/50 hover:border-emerald-400'
                      : 'bg-[#071126] text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  {uefaSoundEnabled ? '🔊 MÜZİK AÇIK' : '🔇 SESSİZ'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {uefaVipList.map((lg) => {
                  const isSelected = activeTab === 'VIP_LEAGUES' && selectedVipLeague === lg.key;
                  const cnt = vipLeagueBundle.matchCountsByLeague[lg.key] || 0;
                  return (
                    <button
                      key={lg.key}
                      type="button"
                      onClick={() => {
                        setSelectedVipLeague(lg.key);
                        setUefaMasterCardFilter('ALL');
                        setActiveTab('VIP_LEAGUES');
                        triggerUefaAnthem(lg.key);
                        closeTopMenus();
                      }}
                      className={`px-3 py-1.5 rounded-xl text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                        isSelected ? lg.pillActiveCls : vipPillIdleThemeMap[lg.key]
                      }`}
                    >
                      {renderLeagueMiniLogo(lg.key)}
                      <span>{lg.shortLabel}</span>
                      <span
                        className={`text-[9px] px-1 rounded ${
                          isSelected ? 'bg-black/25' : 'bg-black/35 text-white/80'
                        }`}
                      >
                        ({cnt})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ===================== 1. SEKME: GENEL PUAN DURUMU ===================== */}
      {activeTab === 'TOTAL_STANDINGS' && (
        <div className="bg-[#071126] border border-slate-800 rounded-2xl shadow-lg">
          {cameFromAllLeaders && (
            <div className="px-2.5 py-2 sm:px-5 bg-[#0b193d] border-b border-amber-400/35 rounded-t-2xl flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={returnToAllLeaders}
                className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10.5px] sm:text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 shadow cursor-pointer transition-colors"
              >
                <span>←</span>
                <span>TÜM LİDERLER&apos;E DÖN</span>
              </button>
              <span className="text-[10px] sm:text-xs font-bold text-amber-200 truncate">
                Geri kaydırarak da dönebilirsiniz
              </span>
            </div>
          )}

          <div
            className={`sticky top-14 sm:top-16 z-30 bg-[#071126]/95 backdrop-blur-md border-b border-slate-800 ${
              cameFromAllLeaders ? '' : 'rounded-t-2xl'
            }`}
          >
            <div className="h-12 px-2.5 sm:px-5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                {cameFromAllLeaders && (
                  <button
                    type="button"
                    onClick={returnToAllLeaders}
                    title="Tüm Liderler Tablosuna Geri Dön"
                    className="shrink-0 px-2 py-1 rounded-lg bg-amber-400 text-slate-950 text-[9.5px] sm:text-[10.5px] font-black uppercase tracking-tight cursor-pointer hover:bg-amber-300 transition-colors"
                  >
                    ← GERİ
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsStandingsMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 sm:gap-2 min-w-0 text-left group cursor-pointer"
                >
                <h1 className="text-[11px] sm:text-sm font-black text-sky-100 group-hover:text-sky-300 uppercase tracking-wider truncate">
                  {standingsFilter === 'CANLI'
                    ? liveActiveMatchCount > 0
                      ? `CANLI PUAN DURUMU (${liveActiveMatchCount} MAÇ)`
                      : 'CANLI PUAN DURUMU'
                    : standingsFilter === 'DFO'
                    ? 'DFO PUAN DURUMU'
                    : standingsFilter === 'TFF'
                    ? 'TFF PUAN DURUMU'
                    : standingsFilter === 'SKOR'
                    ? 'SKOR SIRALAMASI'
                    : standingsFilter === 'BONUS'
                    ? 'BONUS PUANLARI'
                    : 'GENEL PUAN DURUMU'}
                </h1>
                <span className="shrink-0 px-2 py-0.5 rounded-md bg-[#040917] border border-slate-700 group-hover:border-sky-400 text-[9.5px] sm:text-[10px] font-black text-amber-300">
                  {isStandingsMenuOpen ? 'KAPAT ▲' : 'SEÇENEKLER ▼'}
                </span>
                {(liveActiveMatchCount > 0 || standingsFilter === 'CANLI') && (
                  <span className="relative flex h-3 w-3 shrink-0 ml-0.5" title="Canlı Skor Takibi Aktif">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-95" />
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-400 animate-pulse shadow-[0_0_10px_#10b981]" />
                  </span>
                )}
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    userManuallyChangedFilterRef.current = true;
                    if (standingsFilter !== 'CANLI') setStandingsFilter('MASTER');
                    setMasterSubFilter('DUZ');
                    setIsStandingsMenuOpen(false);
                  }}
                  className={`px-2.5 sm:px-3 py-1 rounded-lg text-[9.5px] sm:text-[10.5px] font-black uppercase tracking-wider border transition-colors cursor-pointer ${
                    (standingsFilter === 'MASTER' || standingsFilter === 'CANLI') &&
                    masterSubFilter === 'DUZ'
                      ? 'bg-[#15368a] text-white border-blue-400/80 shadow-[0_0_12px_rgba(37,99,235,0.4)]'
                      : 'bg-[#040917] text-slate-300 border-slate-800 hover:text-white'
                  }`}
                >
                  MASTER
                </button>

                <button
                  type="button"
                  onClick={() => {
                    userManuallyChangedFilterRef.current = true;
                    const isCurrentlyMasterOrLive =
                      standingsFilter === 'MASTER' || standingsFilter === 'CANLI';
                    if (!isCurrentlyMasterOrLive) {
                      setStandingsFilter(liveActiveMatchCount > 0 ? 'CANLI' : 'MASTER');
                      setMasterSubFilter('DETAYLI');
                    } else {
                      setMasterSubFilter((prev) => (prev === 'DETAYLI' ? 'DUZ' : 'DETAYLI'));
                    }
                    setIsStandingsMenuOpen(false);
                  }}
                  className={`px-2.5 sm:px-3 py-1 rounded-lg text-[9.5px] sm:text-[10.5px] font-black uppercase tracking-wider border transition-colors cursor-pointer ${
                    (standingsFilter === 'MASTER' || standingsFilter === 'CANLI') &&
                    masterSubFilter === 'DETAYLI'
                      ? 'bg-[#15368a] text-white border-blue-400/80 shadow-[0_0_12px_rgba(37,99,235,0.45)]'
                      : 'bg-[#040917] text-sky-300 border-slate-800 hover:border-blue-500 hover:text-white'
                  }`}
                >
                  {masterSubFilter === 'DETAYLI' &&
                  (standingsFilter === 'MASTER' || standingsFilter === 'CANLI')
                    ? 'DETAYLI MASTER ▶'
                    : '◀ DETAYLI MASTER'}
                </button>
              </div>
            </div>

            {isStandingsMenuOpen && (
              <div className="bg-[#040a18] border-t border-slate-800 px-3 py-3 flex flex-col gap-2.5 shadow-2xl">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      userManuallyChangedFilterRef.current = true;
                      ensurePredictionsLoadedForWeeks(activeRealTimeWeeks);
                      setStandingsFilter('CANLI');
                      setMasterSubFilter('DETAYLI');
                      setIsStandingsMenuOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border cursor-pointer inline-flex items-center gap-1.5 ${
                      standingsFilter === 'CANLI'
                        ? 'bg-emerald-700 text-white border-emerald-400/80'
                        : 'bg-[#071126] text-emerald-300 border-slate-800 hover:border-emerald-600'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                    <span>{liveActiveMatchCount > 0 ? `CANLI (${liveActiveMatchCount})` : 'CANLI'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      userManuallyChangedFilterRef.current = true;
                      setStandingsFilter('MASTER');
                      setMasterSubFilter('DUZ');
                      setIsStandingsMenuOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border cursor-pointer ${
                      standingsFilter === 'MASTER' && masterSubFilter === 'DUZ'
                        ? 'bg-[#15368a] text-white border-blue-400/80'
                        : 'bg-[#071126] text-slate-200 border-slate-800 hover:border-blue-500'
                    }`}
                  >
                    MASTER
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      userManuallyChangedFilterRef.current = true;
                      setStandingsFilter('MASTER');
                      setMasterSubFilter('DETAYLI');
                      setIsStandingsMenuOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border cursor-pointer ${
                      standingsFilter === 'MASTER' && masterSubFilter === 'DETAYLI'
                        ? 'bg-[#15368a] text-white border-blue-400/80'
                        : 'bg-[#071126] text-sky-300 border-slate-800 hover:border-blue-400'
                    }`}
                  >
                    ◀ DETAYLI MASTER
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      userManuallyChangedFilterRef.current = true;
                      setStandingsFilter('DFO');
                      setIsStandingsMenuOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border cursor-pointer ${
                      standingsFilter === 'DFO'
                        ? 'bg-sky-700 text-white border-sky-400/80'
                        : 'bg-[#071126] text-sky-400 border-slate-800 hover:border-sky-600'
                    }`}
                  >
                    DFO
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      userManuallyChangedFilterRef.current = true;
                      setStandingsFilter('TFF');
                      setIsStandingsMenuOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border cursor-pointer ${
                      standingsFilter === 'TFF'
                        ? 'bg-rose-700 text-white border-rose-400/80'
                        : 'bg-[#071126] text-rose-500 border-slate-800 hover:border-rose-600'
                    }`}
                  >
                    TFF
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      userManuallyChangedFilterRef.current = true;
                      setStandingsFilter('SKOR');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border cursor-pointer ${
                      standingsFilter === 'SKOR'
                        ? 'bg-orange-600 text-white border-orange-300/80'
                        : 'bg-[#071126] text-orange-400 border-slate-800 hover:border-orange-600'
                    }`}
                  >
                    SKOR
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      userManuallyChangedFilterRef.current = true;
                      setStandingsFilter('BONUS');
                      setIsStandingsMenuOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border cursor-pointer ${
                      standingsFilter === 'BONUS'
                        ? 'bg-emerald-700 text-white border-emerald-400/80'
                        : 'bg-[#071126] text-emerald-400 border-slate-800 hover:border-emerald-600'
                    }`}
                  >
                    BONUS
                  </button>
                </div>

                {standingsFilter === 'SKOR' && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800">
                    {(
                      [
                        { key: 'DUZ', label: 'MASTER SKOR' },
                        { key: 'DETAYLI', label: 'DETAYLI SKOR' },
                        { key: 'DFO', label: 'DFO SKOR' },
                        { key: 'TFF', label: 'TFF SKOR' }
                      ] as const
                    ).map((sf) => (
                      <button
                        key={sf.key}
                        type="button"
                        onClick={() => {
                          userManuallyChangedFilterRef.current = true;
                          setSkorSubFilter(sf.key);
                          setIsStandingsMenuOpen(false);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[9.5px] font-black uppercase tracking-wider border cursor-pointer ${
                          skorSubFilter === sf.key
                            ? 'bg-orange-950/80 text-orange-300 border-orange-400/80'
                            : 'bg-[#071126] text-slate-300 border-slate-800 hover:text-white'
                        }`}
                      >
                        {sf.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="px-0 pb-4 sm:px-4 sm:pb-6">
            {standingsFilter === 'CANLI' &&
              renderSlidingMasterTable(
                totalStandings.canli,
                masterSubFilter === 'DETAYLI',
                () => {
                  userManuallyChangedFilterRef.current = true;
                  setMasterSubFilter((prev) => (prev === 'DETAYLI' ? 'DUZ' : 'DETAYLI'));
                },
                true
              )}

            {standingsFilter === 'MASTER' &&
              renderSlidingMasterTable(
                totalStandings.kesin,
                masterSubFilter === 'DETAYLI',
                () => {
                  userManuallyChangedFilterRef.current = true;
                  setMasterSubFilter((prev) => (prev === 'DETAYLI' ? 'DUZ' : 'DETAYLI'));
                },
                false
              )}

            {standingsFilter === 'DFO' && renderSingleMetricTable(totalStandings.kesin, 'DFO')}
            {standingsFilter === 'TFF' && renderSingleMetricTable(totalStandings.kesin, 'TFF')}

            {standingsFilter === 'SKOR' &&
              (skorSubFilter === 'DETAYLI' ? (
                <table className="w-full table-fixed text-left tabular-nums">
                  <thead>
                    <tr className="text-[10px] sm:text-xs uppercase tracking-tight sm:tracking-wider font-black">
                      <th className="sticky top-[104px] sm:top-[112px] z-20 bg-[#050c1d] border-b border-slate-700/90 py-2 pl-[2px] pr-0.5 sm:px-3 w-[22px] sm:w-12 text-slate-400 align-bottom">
                        #
                      </th>
                      <th className="sticky top-[104px] sm:top-[112px] z-20 bg-[#050c1d] border-b border-slate-700/90 py-2 px-1 sm:px-3 text-slate-200 align-bottom">
                        YARIŞMACI
                      </th>
                      <th className="sticky top-[104px] sm:top-[112px] z-20 bg-[#050c1d] border-b border-slate-700/90 py-1.5 px-0 w-[28px] sm:w-24 text-center text-sky-400 align-bottom">
                        <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">
                          DFO
                        </span>
                      </th>
                      <th className="sticky top-[104px] sm:top-[112px] z-20 bg-[#050c1d] border-b border-slate-700/90 py-1.5 px-0 w-[28px] sm:w-24 text-center text-rose-500 align-bottom">
                        <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">
                          TFF
                        </span>
                      </th>
                      <th className="sticky top-[104px] sm:top-[112px] z-20 bg-[#050c1d] border-b border-slate-700/90 py-1.5 px-0 sm:px-3 w-[36px] sm:w-28 text-center text-orange-300 border-l border-orange-400/30 align-bottom">
                        <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">
                          SKOR
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {sortSkorMaster(totalStandings.kesin).map((row, idx) => (
                      <tr key={row.id} className="hover:bg-slate-800/35 transition-colors">
                        <td className="py-[11px] sm:py-3 pl-[2px] pr-0.5 sm:px-3 font-bold text-slate-400 text-[12px] sm:text-[15px]">
                          {idx + 1}
                        </td>
                        <td className="py-[11px] sm:py-3 px-1 sm:px-3 font-black text-white text-[12.8px] sm:text-[15px]">
                          {renderPlayerNameWithCup(row.name, row.isChampion, 0, row.favoriteTeam, row.id, true)}
                        </td>
                        <td className="py-[11px] sm:py-3 px-0 text-center text-sky-400 font-bold text-[12.5px] sm:text-[15px]">
                          {row.dfoSkor}
                        </td>
                        <td className="py-[11px] sm:py-3 px-0 text-center text-rose-500 font-bold text-[12.5px] sm:text-[15px]">
                          {row.tffSkor}
                        </td>
                        <td className="py-[11px] sm:py-3 px-0 sm:px-3 text-center text-orange-300 font-black text-[13.5px] sm:text-base bg-orange-500/15 border-l border-orange-400/25">
                          {row.totalSkor}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : skorSubFilter === 'DFO' ? (
                renderSingleMetricTable(totalStandings.kesin, 'SKOR_DFO')
              ) : skorSubFilter === 'TFF' ? (
                renderSingleMetricTable(totalStandings.kesin, 'SKOR_TFF')
              ) : (
                renderSingleMetricTable(totalStandings.kesin, 'SKOR_MASTER')
              ))}

            {standingsFilter === 'BONUS' && renderBonusTable(totalStandings.kesin)}
          </div>
        </div>
      )}

      {/* ===================== 2. SEKME: SEÇİLİ HAFTA MAÇ ARŞİVİ ===================== */}
      {activeTab === 'CARDS' && (
        <div className="bg-[#071126] border border-slate-800 rounded-2xl p-3 sm:p-5 flex flex-col gap-3.5 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
            <h2 className="text-xs sm:text-sm font-black text-sky-100 uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" />
              <span>
                {selectedWeek}. HAFTA MAÇ ARŞİVİ ({filteredArchiveMatches.length} MAÇ)
              </span>
            </h2>
            <div className="flex items-center gap-1">
              {(
                [
                  { key: 'ALL', label: 'TÜMÜ' },
                  { key: 'DFO', label: 'DFO' },
                  { key: 'TFF', label: 'TFF' }
                ] as const
              ).map((pf) => (
                <button
                  key={pf.key}
                  onClick={() => setArchivePoolFilter(pf.key)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-colors ${
                    archivePoolFilter === pf.key
                      ? pf.key === 'TFF'
                        ? 'bg-rose-700 text-white border-rose-400/80'
                        : 'bg-[#15368a] text-white border-blue-400/80'
                      : 'bg-[#040917] text-slate-300 border-slate-800 hover:text-white'
                  }`}
                >
                  {pf.label}
                </button>
              ))}
            </div>
          </div>

          {filteredArchiveMatches.length === 0 ? (
            <div className="text-center py-10 text-slate-400 text-xs font-bold uppercase tracking-widest">
              {selectedWeek}. HAFTA İÇİN KAYITLI MAÇ BULUNAMADI
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredArchiveMatches.map((m) => renderArchiveMatchCard(m))}
            </div>
          )}
        </div>
      )}

      {/* ===================== 3. SEKME: SEÇİLİ HAFTA ÖZETİ ===================== */}
      {activeTab === 'WEEK_CHECK' && (
        <div className="bg-[#071126] border border-slate-800 rounded-2xl shadow-lg">
          {selectedWeekBonusInfo && selectedWeekBonusInfo.is_completed && (
            <div className="px-3 pt-2.5 pb-1 sm:px-5 flex flex-wrap items-center gap-2 text-[10px] font-bold border-b border-slate-800/60">
              {(selectedWeekBonusInfo.puan_lideri_ids || []).length > 0 && (
                <span className="bg-sky-950/60 border border-sky-800/70 text-sky-300 px-2.5 py-0.5 rounded">
                  Puan Lideri (+{selectedWeekBonusInfo.puan_bonus || 0}):{' '}
                  {(selectedWeekBonusInfo.puan_lideri_ids || [])
                    .map((id) => playersMap[id]?.name || id)
                    .join(', ')}
                </span>
              )}
              {(selectedWeekBonusInfo.skor_krali_ids || []).length > 0 && (
                <span className="bg-orange-950/60 border border-orange-800/70 text-orange-300 px-2.5 py-0.5 rounded">
                  Skor Kralı (+{selectedWeekBonusInfo.skor_bonus || 0}):{' '}
                  {(selectedWeekBonusInfo.skor_krali_ids || [])
                    .map((id) => playersMap[id]?.name || id)
                    .join(', ')}
                </span>
              )}
            </div>
          )}

          <div className="sticky top-14 sm:top-16 z-30 bg-[#071126]/95 backdrop-blur-md rounded-t-2xl border-b border-slate-800">
            <div className="h-12 px-2.5 sm:px-5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsWeekSummaryMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 sm:gap-2 min-w-0 text-left group cursor-pointer"
              >
                <h2 className="text-[11px] sm:text-sm font-black text-sky-100 group-hover:text-sky-300 uppercase tracking-wider truncate">
                  {selectedWeek}. HAFTA ÖZETİ
                </h2>
                <span className="shrink-0 px-2 py-0.5 rounded-md bg-[#040917] border border-slate-700 text-[9.5px] sm:text-[10px] font-black text-amber-300">
                  {isWeekSummaryMenuOpen ? 'KAPAT ▲' : 'SEÇENEKLER ▼'}
                </span>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setWeekSummaryFilter('MASTER');
                    setWeekSummaryMasterMode('DUZ');
                    setIsWeekSummaryMenuOpen(false);
                  }}
                  className={`px-2.5 sm:px-3 py-1 rounded-lg text-[9.5px] sm:text-[10.5px] font-black uppercase tracking-wider border cursor-pointer ${
                    weekSummaryFilter === 'MASTER' && weekSummaryMasterMode === 'DUZ'
                      ? 'bg-[#15368a] text-white border-blue-400/80'
                      : 'bg-[#040917] text-slate-300 border-slate-800 hover:text-white'
                  }`}
                >
                  MASTER
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (weekSummaryFilter !== 'MASTER') {
                      setWeekSummaryFilter('MASTER');
                      setWeekSummaryMasterMode('DETAYLI');
                    } else {
                      setWeekSummaryMasterMode((prev) => (prev === 'DETAYLI' ? 'DUZ' : 'DETAYLI'));
                    }
                    setIsWeekSummaryMenuOpen(false);
                  }}
                  className={`px-2.5 sm:px-3 py-1 rounded-lg text-[9.5px] sm:text-[10.5px] font-black uppercase tracking-wider border cursor-pointer ${
                    weekSummaryFilter === 'MASTER' && weekSummaryMasterMode === 'DETAYLI'
                      ? 'bg-[#15368a] text-white border-blue-400/80'
                      : 'bg-[#040917] text-sky-300 border-slate-800 hover:text-white'
                  }`}
                >
                  {weekSummaryFilter === 'MASTER' && weekSummaryMasterMode === 'DETAYLI'
                    ? 'DETAYLI MASTER ▶'
                    : '◀ DETAYLI MASTER'}
                </button>
              </div>
            </div>

            {isWeekSummaryMenuOpen && (
              <div className="bg-[#040a18] border-t border-slate-800 px-3 py-3 flex flex-wrap items-center gap-1.5 shadow-2xl">
                {(['MASTER', 'DETAYLI_MASTER', 'DFO', 'TFF', 'SKOR'] as const).map((wf) => (
                  <button
                    key={wf}
                    type="button"
                    onClick={() => {
                      if (wf === 'MASTER') {
                        setWeekSummaryFilter('MASTER');
                        setWeekSummaryMasterMode('DUZ');
                      } else if (wf === 'DETAYLI_MASTER') {
                        setWeekSummaryFilter('MASTER');
                        setWeekSummaryMasterMode('DETAYLI');
                      } else {
                        setWeekSummaryFilter(wf);
                      }
                      setIsWeekSummaryMenuOpen(false);
                    }}
                    className="px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border bg-[#071126] text-slate-200 border-slate-800 hover:border-blue-400 cursor-pointer"
                  >
                    {wf === 'DETAYLI_MASTER' ? '◀ DETAYLI MASTER' : wf}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="px-0 pb-4 sm:px-4 sm:pb-6">
            {weekSummaryFilter === 'MASTER' &&
              renderSlidingMasterTable(
                weekSummaryRows.filter((r) => r.masterPts > 0),
                weekSummaryMasterMode === 'DETAYLI',
                () => setWeekSummaryMasterMode((prev) => (prev === 'DETAYLI' ? 'DUZ' : 'DETAYLI')),
                false,
                `${selectedWeek}. HAFTADA HENÜZ PUAN KAYDI BULUNMUYOR`
              )}
            {weekSummaryFilter === 'DFO' &&
              renderSingleMetricTable(
                weekSummaryRows.filter((r) => r.dfoPts > 0),
                'DFO',
                `${selectedWeek}. HAFTADA DFO PUANI BULUNMUYOR`
              )}
            {weekSummaryFilter === 'TFF' &&
              renderSingleMetricTable(
                weekSummaryRows.filter((r) => r.tffPts > 0),
                'TFF',
                `${selectedWeek}. HAFTADA TFF PUANI BULUNMUYOR`
              )}
            {weekSummaryFilter === 'SKOR' &&
              renderSingleMetricTable(
                weekSummaryRows.filter((r) => r.totalSkor > 0),
                'SKOR_MASTER',
                `${selectedWeek}. HAFTADA SKOR İSABETİ BULUNMUYOR`
              )}
          </div>
        </div>
      )}

      {/* ===================== 4. SEKME: SEÇİLİ HAFTA GENEL ===================== */}
      {activeTab === 'WEEK_CUMULATIVE' && (
        <div className="bg-[#071126] border border-slate-800 rounded-2xl shadow-lg">
          <div className="sticky top-14 sm:top-16 z-30 bg-[#071126]/95 backdrop-blur-md rounded-t-2xl border-b border-slate-800">
            <div className="h-12 px-2.5 sm:px-5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsWeekGenelMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 sm:gap-2 min-w-0 text-left group cursor-pointer"
              >
                <h2 className="text-[11px] sm:text-sm font-black text-sky-100 group-hover:text-sky-300 uppercase tracking-wider truncate">
                  {selectedWeek}. HAFTA GENEL
                </h2>
                <span className="shrink-0 px-2 py-0.5 rounded-md bg-[#040917] border border-slate-700 text-[9.5px] sm:text-[10px] font-black text-amber-300">
                  {isWeekGenelMenuOpen ? 'KAPAT ▲' : 'SEÇENEKLER ▼'}
                </span>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setWeekGenelFilter('MASTER');
                    setWeekGenelMasterMode('DUZ');
                    setIsWeekGenelMenuOpen(false);
                  }}
                  className={`px-2.5 sm:px-3 py-1 rounded-lg text-[9.5px] sm:text-[10.5px] font-black uppercase tracking-wider border cursor-pointer ${
                    weekGenelFilter === 'MASTER' && weekGenelMasterMode === 'DUZ'
                      ? 'bg-[#15368a] text-white border-blue-400/80'
                      : 'bg-[#040917] text-slate-300 border-slate-800 hover:text-white'
                  }`}
                >
                  MASTER
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (weekGenelFilter !== 'MASTER') {
                      setWeekGenelFilter('MASTER');
                      setWeekGenelMasterMode('DETAYLI');
                    } else {
                      setWeekGenelMasterMode((prev) => (prev === 'DETAYLI' ? 'DUZ' : 'DETAYLI'));
                    }
                    setIsWeekGenelMenuOpen(false);
                  }}
                  className={`px-2.5 sm:px-3 py-1 rounded-lg text-[9.5px] sm:text-[10.5px] font-black uppercase tracking-wider border cursor-pointer ${
                    weekGenelFilter === 'MASTER' && weekGenelMasterMode === 'DETAYLI'
                      ? 'bg-[#15368a] text-white border-blue-400/80'
                      : 'bg-[#040917] text-sky-300 border-slate-800 hover:text-white'
                  }`}
                >
                  {weekGenelFilter === 'MASTER' && weekGenelMasterMode === 'DETAYLI'
                    ? 'DETAYLI MASTER ▶'
                    : '◀ DETAYLI MASTER'}
                </button>
              </div>
            </div>

            {isWeekGenelMenuOpen && (
              <div className="bg-[#040a18] border-t border-slate-800 px-3 py-3 flex flex-wrap items-center gap-1.5 shadow-2xl">
                {(['MASTER', 'DETAYLI_MASTER', 'DFO', 'TFF', 'SKOR', 'BONUS'] as const).map((gf) => (
                  <button
                    key={gf}
                    type="button"
                    onClick={() => {
                      if (gf === 'MASTER') {
                        setWeekGenelFilter('MASTER');
                        setWeekGenelMasterMode('DUZ');
                      } else if (gf === 'DETAYLI_MASTER') {
                        setWeekGenelFilter('MASTER');
                        setWeekGenelMasterMode('DETAYLI');
                      } else {
                        setWeekGenelFilter(gf);
                      }
                      setIsWeekGenelMenuOpen(false);
                    }}
                    className="px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border bg-[#071126] text-slate-200 border-slate-800 hover:border-blue-400 cursor-pointer"
                  >
                    {gf === 'DETAYLI_MASTER' ? '◀ DETAYLI MASTER' : gf}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="px-0 pb-4 sm:px-4 sm:pb-6">
            {weekGenelFilter === 'MASTER' &&
              renderSlidingMasterTable(
                weekGenelRows,
                weekGenelMasterMode === 'DETAYLI',
                () => setWeekGenelMasterMode((prev) => (prev === 'DETAYLI' ? 'DUZ' : 'DETAYLI')),
                false
              )}
            {weekGenelFilter === 'DFO' && renderSingleMetricTable(weekGenelRows, 'DFO')}
            {weekGenelFilter === 'TFF' && renderSingleMetricTable(weekGenelRows, 'TFF')}
            {weekGenelFilter === 'SKOR' && renderSingleMetricTable(weekGenelRows, 'SKOR_MASTER')}
            {weekGenelFilter === 'BONUS' && renderBonusTable(weekGenelRows)}
          </div>
        </div>
      )}

      {/* ===================== 5. SEKME: LİDERLER ===================== */}
      {activeTab === 'LEADERS_TIMELINE' && (
        <div className="bg-[#071126] border border-slate-800 rounded-2xl shadow-lg">
          <div className="sticky top-14 sm:top-16 z-30 h-12 bg-[#071126]/95 backdrop-blur-md rounded-t-2xl border-b border-slate-800 px-3 sm:px-5 flex items-center justify-between gap-2">
            <h2 className="text-xs sm:text-sm font-black text-sky-100 uppercase tracking-wider truncate">
              HAFTALARA GÖRE GENEL LİDERLER
            </h2>
            <span className="text-[9.5px] sm:text-[10.5px] font-bold text-sky-400 shrink-0">
              Tablo için satıra dokunun ↗
            </span>
          </div>

          <div className="px-0 pb-4 sm:px-4 sm:pb-6">
            <div className="w-full text-left tabular-nums select-none">
              <div className="sticky top-[104px] sm:top-[112px] z-20 bg-[#050c1d] border-b border-slate-700/90 shadow-[0_4px_10px_rgba(0,0,0,0.45)] h-12 sm:h-11 flex items-end w-full uppercase font-black text-[10px] sm:text-xs">
                <div className="w-[33px] sm:w-16 shrink-0 py-2 pl-[3px] sm:pl-3 text-slate-400">
                  HFT
                </div>
                <div className="flex-1 min-w-0 py-2 px-[2px] sm:px-3 text-slate-200 tracking-wider">
                  LİDER YARIŞMACI
                </div>
                <div className="flex items-end shrink-0 w-[95px] sm:w-[288px] py-1.5 sm:py-2">
                  <div className="w-[26px] sm:w-[72px] shrink-0 text-center text-sky-400">
                    <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">
                      DFO
                    </span>
                  </div>
                  <div className="w-[25px] sm:w-[72px] shrink-0 text-center text-rose-500">
                    <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">
                      TFF
                    </span>
                  </div>
                  <div className="w-[23px] sm:w-[72px] shrink-0 text-center text-orange-400">
                    <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">
                      SKOR
                    </span>
                  </div>
                  <div className="w-[21px] sm:w-[72px] shrink-0 text-center text-emerald-400">
                    <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">
                      BNS
                    </span>
                  </div>
                </div>
                <div className="w-[34px] sm:w-24 shrink-0 self-stretch flex items-end justify-center text-center py-1.5 sm:py-2 bg-gradient-to-b from-[#15368a] to-[#0e2460] border-l border-blue-400/50 text-blue-100">
                  <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">
                    MASTER
                  </span>
                </div>
              </div>

              <div className="divide-y divide-slate-800/70">
                {[...leadersTimeline].reverse().map((row) => {
                  const goToWeekStandings = () => {
                    setSelectedWeek(row.weekNum);
                    setWeekGenelFilter('MASTER');
                    setWeekGenelMasterMode('DETAYLI');
                    setActiveTab('WEEK_CUMULATIVE');
                    if (typeof window !== 'undefined') {
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                  };

                  return (
                    <div
                      key={row.weekNum}
                      role="button"
                      tabIndex={0}
                      onClick={goToWeekStandings}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          goToWeekStandings();
                        }
                      }}
                      title={`${row.weekNum}. Hafta Genel Puan Durumunu Aç`}
                      className="group flex items-center w-full cursor-pointer hover:bg-sky-900/30 active:bg-sky-800/40 transition-colors"
                    >
                      <div className="w-[33px] sm:w-16 shrink-0 py-[11px] sm:py-3 pl-[3px] sm:pl-3 font-black text-sky-300 group-hover:text-sky-200 text-[11.5px] sm:text-[15px] underline decoration-sky-500/50 underline-offset-2 leading-none tracking-tighter">
                        {row.weekNum}.H
                      </div>
                      <div className="flex-1 min-w-0 py-[11px] sm:py-3 px-[2px] sm:px-3 font-black text-white group-hover:text-sky-200 text-[12.6px] sm:text-[15px] transition-colors">
                        {renderPlayerNameWithCup(
                          row.leaderName,
                          row.isChampion,
                          0,
                          row.favoriteTeam,
                          row.leaderId,
                          true
                        )}
                      </div>
                      <div className="flex items-center shrink-0 w-[95px] sm:w-[288px] py-[11px] sm:py-3">
                        <div className="w-[26px] sm:w-[72px] shrink-0 text-center text-sky-400 font-bold text-[12.2px] sm:text-[15px] tracking-tighter sm:tracking-normal leading-none">
                          {row.dfoPts}
                        </div>
                        <div className="w-[25px] sm:w-[72px] shrink-0 text-center text-rose-500 font-bold text-[12.2px] sm:text-[15px] tracking-tighter sm:tracking-normal leading-none">
                          {row.tffPts}
                        </div>
                        <div className="w-[23px] sm:w-[72px] shrink-0 text-center text-orange-400 font-black text-[12.2px] sm:text-[15px] tracking-tighter sm:tracking-normal leading-none">
                          {row.totalSkor}
                        </div>
                        <div className="w-[21px] sm:w-[72px] shrink-0 text-center text-emerald-400 font-bold text-[11.8px] sm:text-[15px] tracking-tighter sm:tracking-normal leading-none">
                          {row.bonusPts > 0 ? `+${row.bonusPts}` : '0'}
                        </div>
                      </div>
                      <div className="w-[34px] sm:w-24 shrink-0 self-stretch flex items-center justify-center text-center bg-[#102a6b]/75 group-hover:bg-[#15368a]/85 border-l border-blue-400/40 font-black text-white text-[13.5px] sm:text-base tracking-tighter sm:tracking-normal leading-none">
                        {row.masterPts}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== 6. ÖZEL SEKME: TAM TEMA & RESMİ LOGOLU 12 TURNUVA KLASMANI ===================== */}
      {activeTab === 'VIP_LEAGUES' &&
        isOnderVip &&
        (() => {
          const vipBodyThemeMap: Record<
            VipLeagueKey,
            {
              outerCls: string;
              sortBarBorderCls: string;
              stickyHeadCls: string;
              divideCls: string;
              rowBaseCls: string;
              rowHoverCls: string;
            }
          > = {
            EPL: {
              outerCls: 'bg-gradient-to-b from-[#230429] via-[#150421] to-[#090212] border-emerald-400/40',
              sortBarBorderCls: 'border-emerald-400/20 bg-[#1a0321]/70',
              stickyHeadCls: 'bg-[#210428]/95 border-emerald-400/35',
              divideCls: 'divide-fuchsia-300/15',
              rowBaseCls: 'odd:bg-[#1c0424]/55 even:bg-[#110218]/65',
              rowHoverCls: 'hover:bg-emerald-500/15'
            },
            LALIGA: {
              outerCls: 'bg-gradient-to-b from-[#2e090d] via-[#1b060b] to-[#0d0407] border-orange-400/40',
              sortBarBorderCls: 'border-orange-400/20 bg-[#24070b]/70',
              stickyHeadCls: 'bg-[#2b080d]/95 border-orange-400/35',
              divideCls: 'divide-orange-300/15',
              rowBaseCls: 'odd:bg-[#24070b]/55 even:bg-[#160407]/65',
              rowHoverCls: 'hover:bg-orange-500/15'
            },
            SERIEA: {
              outerCls: 'bg-gradient-to-b from-[#062047] via-[#051530] to-[#030b1a] border-sky-400/40',
              sortBarBorderCls: 'border-sky-400/20 bg-[#051a3b]/70',
              stickyHeadCls: 'bg-[#061e42]/95 border-sky-400/35',
              divideCls: 'divide-sky-300/15',
              rowBaseCls: 'odd:bg-[#061a3b]/55 even:bg-[#041126]/65',
              rowHoverCls: 'hover:bg-sky-500/15'
            },
            BUNDESLIGA: {
              outerCls: 'bg-gradient-to-b from-[#36050a] via-[#210408] to-[#100204] border-red-500/40',
              sortBarBorderCls: 'border-red-500/20 bg-[#290408]/70',
              stickyHeadCls: 'bg-[#300509]/95 border-red-500/35',
              divideCls: 'divide-red-400/15',
              rowBaseCls: 'odd:bg-[#290408]/55 even:bg-[#180305]/65',
              rowHoverCls: 'hover:bg-red-500/15'
            },
            LIGUE1: {
              outerCls: 'bg-gradient-to-b from-[#0b1a45] via-[#07112e] to-[#040a1a] border-lime-400/40',
              sortBarBorderCls: 'border-lime-400/20 bg-[#091538]/70',
              stickyHeadCls: 'bg-[#0a1840]/95 border-lime-400/35',
              divideCls: 'divide-lime-300/15',
              rowBaseCls: 'odd:bg-[#091538]/55 even:bg-[#060d24]/65',
              rowHoverCls: 'hover:bg-lime-400/15'
            },
            SUPERLIG: {
              outerCls: 'bg-gradient-to-b from-[#3d0410] via-[#26030a] to-[#120105] border-rose-500/50',
              sortBarBorderCls: 'border-rose-500/25 bg-[#30040d]/70',
              stickyHeadCls: 'bg-[#38040f]/95 border-rose-500/40',
              divideCls: 'divide-rose-400/15',
              rowBaseCls: 'odd:bg-[#2e040c]/55 even:bg-[#1c0207]/65',
              rowHoverCls: 'hover:bg-rose-500/15'
            },
            TFF1LIG: {
              outerCls: 'bg-gradient-to-b from-[#301105] via-[#1f0b04] to-[#0f0502] border-amber-400/45',
              sortBarBorderCls: 'border-amber-400/20 bg-[#260d04]/70',
              stickyHeadCls: 'bg-[#2e1005]/95 border-amber-400/35',
              divideCls: 'divide-amber-300/15',
              rowBaseCls: 'odd:bg-[#260d04]/55 even:bg-[#170802]/65',
              rowHoverCls: 'hover:bg-amber-500/15'
            },
            ZTK: {
              outerCls: 'bg-gradient-to-b from-[#3b050c] via-[#240308] to-[#120204] border-red-500/45',
              sortBarBorderCls: 'border-amber-400/25 bg-[#2e040a]/75',
              stickyHeadCls: 'bg-[#38050c]/95 border-amber-400/40',
              divideCls: 'divide-red-400/15',
              rowBaseCls: 'odd:bg-[#2b0409]/55 even:bg-[#1a0205]/65',
              rowHoverCls: 'hover:bg-red-500/15'
            },
            UCL: {
              outerCls: 'bg-gradient-to-b from-[#0b1547] via-[#070d2e] to-[#030617] border-indigo-400/50',
              sortBarBorderCls: 'border-indigo-400/25 bg-[#09113b]/70',
              stickyHeadCls: 'bg-[#0b1445]/95 border-indigo-400/40',
              divideCls: 'divide-indigo-300/15',
              rowBaseCls: 'odd:bg-[#09113b]/55 even:bg-[#050a24]/65',
              rowHoverCls: 'hover:bg-indigo-500/15'
            },
            UEL: {
              outerCls: 'bg-gradient-to-b from-[#381604] via-[#210c02] to-[#0f0601] border-orange-500/50',
              sortBarBorderCls: 'border-orange-500/25 bg-[#2b1003]/75',
              stickyHeadCls: 'bg-[#331304]/95 border-orange-500/40',
              divideCls: 'divide-orange-400/15',
              rowBaseCls: 'odd:bg-[#290f03]/60 even:bg-[#170802]/70',
              rowHoverCls: 'hover:bg-orange-500/15'
            },
            UECL: {
              outerCls: 'bg-gradient-to-b from-[#053320] via-[#032014] to-[#010f09] border-emerald-500/50',
              sortBarBorderCls: 'border-emerald-500/25 bg-[#042919]/75',
              stickyHeadCls: 'bg-[#05301e]/95 border-emerald-500/40',
              divideCls: 'divide-emerald-400/15',
              rowBaseCls: 'odd:bg-[#042618]/60 even:bg-[#02170e]/70',
              rowHoverCls: 'hover:bg-emerald-500/15'
            },
            UEFA_MASTER: {
              outerCls: 'bg-gradient-to-b from-[#2b1d05] via-[#0d1636] to-[#041c14] border-amber-400/50',
              sortBarBorderCls: 'border-amber-400/25 bg-[#1c1405]/75',
              stickyHeadCls: 'bg-[#211806]/95 border-amber-400/40',
              divideCls: 'divide-amber-300/15',
              rowBaseCls: 'odd:bg-[#17140b]/60 even:bg-[#0c1121]/70',
              rowHoverCls: 'hover:bg-amber-500/15'
            },
            UNL: {
              outerCls: 'bg-gradient-to-b from-[#072940] via-[#12112e] to-[#040e17] border-cyan-400/50',
              sortBarBorderCls: 'border-cyan-400/25 bg-[#072236]/75',
              stickyHeadCls: 'bg-[#08263d]/95 border-cyan-400/40',
              divideCls: 'divide-cyan-300/15',
              rowBaseCls: 'odd:bg-[#072033]/60 even:bg-[#051321]/70',
              rowHoverCls: 'hover:bg-cyan-500/15'
            },
            ALL_LEADERS: {
              outerCls: 'bg-[#071126] border-slate-700/90 shadow-2xl',
              sortBarBorderCls: 'border-slate-800 bg-[#071126]',
              stickyHeadCls: 'bg-[#081533]/95 border-white/15',
              divideCls: 'divide-slate-800/80',
              rowBaseCls: 'bg-[#071126]',
              rowHoverCls: 'hover:brightness-110'
            }
          };

          const activeBodyTheme = vipBodyThemeMap[selectedVipLeague];
          const singleOfficialLogoObj =
            selectedVipLeague !== 'UEFA_MASTER' && selectedVipLeague !== 'ALL_LEADERS'
              ? getMenuTournamentLogo(selectedVipLeague)
              : { primary: '', fallback: '' };
          const masterUefaLogos =
            selectedVipLeague === 'UEFA_MASTER'
              ? ['/logos/ucl-dark.png?v=2', '/logos/uel-dark.png?v=2', '/logos/uecl-dark.png?v=2']
              : [];

          return (
            <div className={`border rounded-2xl shadow-2xl overflow-hidden ${activeBodyTheme.outerCls}`}>
              {/* SADELEŞTİRİLMİŞ ÜST BAŞLIK: SADECE KOYU MOD LOGO + BÜYÜK BEYAZ BAŞLIK + 2 SEKME */}
              <div
                className={`bg-gradient-to-r ${activeVipMeta.headerGradCls} border-b border-white/15 px-3.5 py-3.5 sm:px-6 sm:py-4 flex flex-wrap items-center justify-between gap-3`}
              >
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                  {selectedVipLeague === 'UEFA_MASTER' ? (
                    <div className="flex items-center -space-x-2 shrink-0 bg-black/30 p-2 rounded-2xl border border-white/15">
                      {masterUefaLogos.map((src, i) => (
                        <img
                          key={i}
                          src={src}
                          alt="UEFA"
                          className="w-8 h-8 sm:w-11 sm:h-11 object-contain brightness-110 drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]"
                        />
                      ))}
                    </div>
                  ) : singleOfficialLogoObj.primary ? (
                    <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-black/30 border border-white/15 p-2 flex items-center justify-center shrink-0 shadow-inner">
                      <img
                        src={singleOfficialLogoObj.primary}
                        alt={activeVipMeta.shortLabel}
                        onError={(e) => {
                          if (
                            singleOfficialLogoObj.fallback &&
                            e.currentTarget.src !== singleOfficialLogoObj.fallback
                          ) {
                            e.currentTarget.src = singleOfficialLogoObj.fallback;
                          }
                        }}
                        className="w-full h-full object-contain brightness-110 drop-shadow-[0_4px_12px_rgba(0,0,0,0.75)]"
                      />
                    </div>
                  ) : (
                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-black/30 border border-white/15 flex items-center justify-center text-2xl shrink-0">
                      {activeVipMeta.icon}
                    </div>
                  )}

                  <h2 className="text-sm sm:text-xl font-black text-white uppercase tracking-wider leading-tight">
                    {activeVipMeta.fullTitle}
                  </h2>
                </div>

                {selectedVipLeague !== 'ALL_LEADERS' && (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={returnToAllLeaders}
                      className="px-2.5 py-1.5 rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-wider border bg-white text-[#071126] border-white hover:bg-amber-300 cursor-pointer transition-colors"
                    >
                      ← TÜM LİDERLER
                    </button>
                    <button
                      type="button"
                      onClick={() => setVipSubView('STANDINGS')}
                      className={`px-3 py-1.5 rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-wider border cursor-pointer transition-colors ${
                        vipSubView === 'STANDINGS'
                          ? activeVipMeta.pillActiveCls
                          : 'bg-black/45 text-slate-200 border-white/20 hover:text-white'
                      }`}
                    >
                      📊 PUAN SIRALAMASI
                    </button>
                    <button
                      type="button"
                      onClick={() => setVipSubView('MATCHES')}
                      className={`px-3 py-1.5 rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-wider border cursor-pointer transition-colors ${
                        vipSubView === 'MATCHES'
                          ? activeVipMeta.pillActiveCls
                          : 'bg-black/45 text-slate-200 border-white/20 hover:text-white'
                      }`}
                    >
                      ⚽ MAÇ ARŞİVİ ({vipLeagueBundle.matches.length})
                    </button>
                  </div>
                )}
              </div>

              {selectedVipLeague === 'ALL_LEADERS' ? (
                <div className="px-1 py-2 sm:px-4 sm:py-3.5">
                  {/* SÜTUN BAŞLIĞI: ÇAKIŞMASIZ SABİT AKIŞ | LİDER YATAY | ÖDÜL FORMA SOLA YAKIN */}
                  <div className="relative z-10 mb-2 rounded-xl border border-white/20 bg-[#081533] h-[44px] sm:h-11 flex items-center w-full uppercase font-black text-[9.5px] sm:text-xs select-none shadow-md">
                    {/* 1. SÜTUN: LİG (ORTALI) */}
                    <div className="w-[68px] sm:w-[112px] shrink-0 self-stretch flex items-center justify-center text-white">
                      <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none tracking-wider">
                        LİG
                      </span>
                    </div>

                    {/* 2. SÜTUN: ÖDÜL FORMA (SOLA YAKLAŞTIRILMIŞ & İNCE SÜTUN ÇİZGİLİ) */}
                    <div className="w-[30px] sm:w-[48px] shrink-0 self-stretch border-x border-white/[0.10] bg-white/[0.02] flex items-center justify-center text-amber-200">
                      <span className="inline-block [writing-mode:vertical-rl] rotate-180 sm:[writing-mode:horizontal-tb] sm:rotate-0 leading-[1.02] text-[8px] sm:text-[9px] tracking-tight text-center">
                        ÖDÜL FORMA
                      </span>
                    </div>

                    {/* 3. SÜTUN: LİDER (YATAY — OYUNCULARIN TAM ÜZERİNDE) */}
                    <div className="flex-1 min-w-0 self-stretch flex items-center justify-start pl-2 sm:pl-3 text-white">
                      <span className="leading-none tracking-wider text-[10.5px] sm:text-xs">
                        LİDER
                      </span>
                    </div>

                    {/* 4 & 5. SÜTUNLAR: SKOR VE PUAN EN SAĞA BİTİŞİK */}
                    <div className="w-[26px] sm:w-12 shrink-0 self-stretch flex items-center justify-center text-slate-200 border-l border-white/[0.08]">
                      <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none tracking-wider">
                        SKOR
                      </span>
                    </div>
                    <div className="w-[34px] sm:w-16 shrink-0 self-stretch flex items-center justify-center rounded-r-xl bg-[#0d214d] border-l border-white/20 text-white">
                      <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none tracking-wider">
                        PUAN
                      </span>
                    </div>
                  </div>

                  {/* SATIRLAR: SOLDA ÜSTTE LOGO + ALTTA LİG İSMİ | HEMEN YANINDA FORMA | YATAY LİDER */}
                  <div className="flex flex-col gap-1">
                    {allCategoryLeadersRows.map((item) => {
                      const tffFallbackUri = `data:image/svg+xml;utf8,${encodeURIComponent(
                        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#e30a17" stroke="#ffffff" stroke-width="3"/><circle cx="27" cy="24" r="9" fill="#ffffff"/><circle cx="29.5" cy="24" r="7.2" fill="#e30a17"/><polygon points="39,20 40.5,23.2 44,23.6 41.3,25.9 42.1,29.3 39,27.5 35.9,29.3 36.7,25.9 34,23.6 37.5,23.2" fill="#ffffff"/><text x="32" y="49" text-anchor="middle" fill="#ffffff" font-family="Arial,sans-serif" font-weight="900" font-size="13" letter-spacing="1">TFF</text></svg>'
                      )}`;
                      const fifaFallbackUri = `data:image/svg+xml;utf8,${encodeURIComponent(
                        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 44"><text x="60" y="33" text-anchor="middle" fill="#ffffff" font-family="Arial Black,Impact,sans-serif" font-weight="900" font-style="italic" font-size="34" letter-spacing="2">FIFA</text></svg>'
                      )}`;

                      const renderCategoryEmblem = () => {
                        if (item.vipLogoKey === 'UEFA_MASTER') {
                          return (
                            <span className="inline-flex items-center -space-x-1 shrink-0">
                              <img src="/logos/ucl-dark.png?v=2" alt="" className="w-3.5 h-3.5 sm:w-4 sm:h-4 object-contain brightness-110" />
                              <img src="/logos/uel-dark.png?v=2" alt="" className="w-3.5 h-3.5 sm:w-4 sm:h-4 object-contain brightness-110" />
                              <img src="/logos/uecl-dark.png?v=2" alt="" className="w-3.5 h-3.5 sm:w-4 sm:h-4 object-contain brightness-110" />
                            </span>
                          );
                        }
                        if (item.vipLogoKey) {
                          return renderLeagueMiniLogo(item.vipLogoKey, 'w-[17px] h-[17px] sm:w-5 sm:h-5');
                        }
                        if (item.customEmblem === 'GOLD_CUP') {
                          return <span className="text-[14px] sm:text-[17px] leading-none select-none">🏆</span>;
                        }
                        if (item.customEmblem === 'BIG_BALL') {
                          return <span className="text-[15px] sm:text-[18px] leading-none select-none">⚽</span>;
                        }
                        if (item.customEmblem === 'DIAMOND') {
                          return <span className="text-[14px] sm:text-[17px] leading-none select-none">💎</span>;
                        }
                        if (item.customEmblem === 'TFF') {
                          return (
                            <img
                              src="https://upload.wikimedia.org/wikipedia/tr/c/c7/TFF_logo.png"
                              alt="TFF"
                              onError={(e) => {
                                if (e.currentTarget.src !== tffFallbackUri) {
                                  e.currentTarget.src = tffFallbackUri;
                                }
                              }}
                              className="w-[17px] h-[17px] sm:w-5 sm:h-5 object-contain"
                            />
                          );
                        }
                        if (item.customEmblem === 'FIFA') {
                          return (
                            <img
                              src="https://upload.wikimedia.org/wikipedia/commons/a/aa/FIFA_logo_without_slogan.svg"
                              alt="FIFA"
                              onError={(e) => {
                                if (e.currentTarget.src !== fifaFallbackUri) {
                                  e.currentTarget.className = 'w-[24px] h-[15px] sm:w-[28px] sm:h-[17px] object-contain';
                                  e.currentTarget.src = fifaFallbackUri;
                                }
                              }}
                              className="w-[24px] h-[15px] sm:w-[28px] sm:h-[17px] object-contain brightness-0 invert"
                            />
                          );
                        }
                        return null;
                      };

                      // PES STİLİ ÖDÜL FORMA (ORTADA ARMA + TIKLAYINCA SPONSOR İSTATİSTİK KUTUSU)
                      const renderPrizeJersey = () => {
                        if (!item.prizeKit) {
                          return <span className="text-white/15 text-[9px] select-none">·</span>;
                        }

                        const findSponsorUid = (
                          matcher: (normName: string, uid: string) => boolean,
                          fallbackId: string = ''
                        ) => {
                          const fromPlayers = Object.keys(playersMap).find((uid) =>
                            matcher(normalizeTrName(playersMap[uid]?.name || ''), uid)
                          );
                          if (fromPlayers) return fromPlayers;
                          const fromTest = Object.keys(TEST_ACCOUNTS).find((uid) =>
                            matcher(normalizeTrName(TEST_ACCOUNTS[uid]?.name || ''), uid)
                          );
                          return fromTest || fallbackId;
                        };

                        const onderUid = findSponsorUid(
                          (nm, uid) => uid === PREMIER_VIP_USER_ID || nm.includes('ONDER ASLAN'),
                          PREMIER_VIP_USER_ID
                        );
                        const hudaverdiUid = findSponsorUid(
                          (nm) => nm.includes('TOPARDIC') || nm.includes('HUDAVER') || nm.includes('HUDAVE')
                        );
                        const osmanAliUid = findSponsorUid((nm) => nm.includes('OSMAN ALI AYDIN'));

                        const kitMeta = {
                          GOZTEPE: {
                            label: 'Göztepe Ödül Forması',
                            sponsorName: 'ÖNDER ASLAN',
                            sponsorUid: onderUid,
                            clubKey: 'GÖZTEPE',
                            base: '#FFE000',
                            stripe: '#DC2626',
                            sleeve: '#FACC15',
                            collar: '#DC2626',
                            mode: 'SOLID_GOZTEPE' as const
                          },
                          ESKISEHIRSPOR: {
                            label: 'Eskişehirspor Ödül Forması',
                            sponsorName: 'HÜDAVERDİ TOPARDIÇ',
                            sponsorUid: hudaverdiUid,
                            clubKey: 'ESKİŞEHİRSPOR',
                            base: '#DC2626',
                            stripe: '#111827',
                            sleeve: '#111827',
                            collar: '#FACC15',
                            mode: 'STRIPES' as const
                          },
                          BAYERN: {
                            label: 'Bayern Münih Ödül Forması',
                            sponsorName: 'OSMAN ALİ AYDIN',
                            sponsorUid: osmanAliUid,
                            clubKey: 'BAYERN MÜNİH',
                            base: '#DC052D',
                            stripe: '#FFFFFF',
                            sleeve: '#B91C1C',
                            collar: '#FFFFFF',
                            mode: 'SOLID_TRIM' as const
                          },
                          PSG: {
                            label: 'Paris Saint-Germain Ödül Forması',
                            sponsorName: 'OSMAN ALİ AYDIN',
                            sponsorUid: osmanAliUid,
                            clubKey: 'PSG',
                            base: '#0A1E46',
                            stripe: '#DA291C',
                            sleeve: '#071533',
                            collar: '#FFFFFF',
                            mode: 'HECHTER' as const
                          }
                        }[item.prizeKit];

                        const crestUrl = getClubLogoUrl(kitMeta.clubKey);
                        const clipId = `kit-clip-${item.rowKey}`;
                        const isGoztepeKit = item.prizeKit === 'GOZTEPE';

                        return (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (kitMeta.sponsorUid) {
                                setSelectedDossierPlayerId(kitMeta.sponsorUid);
                              }
                            }}
                            title={`${kitMeta.label} • ${kitMeta.sponsorName} İstatistik Kutusunu Aç`}
                            className="relative inline-flex items-center justify-center w-[25px] h-[25px] sm:w-[30px] sm:h-[30px] drop-shadow-[0_2px_5px_rgba(0,0,0,0.75)] cursor-pointer hover:scale-110 active:scale-95 transition-transform select-none"
                          >
                            <svg viewBox="0 0 44 44" className="w-full h-full overflow-visible block">
                              <defs>
                                <clipPath id={clipId}>
                                  <path d="M13 6 L17.5 9.2 Q22 11.5 26.5 9.2 L31 6 L41 12.5 L37.2 20.5 L33 18.2 L33 39 L11 39 L11 18.2 L6.8 20.5 L3 12.5 Z" />
                                </clipPath>
                              </defs>

                              <g clipPath={`url(#${clipId})`}>
                                <rect x="0" y="0" width="44" height="44" fill={kitMeta.base} />
                                {kitMeta.mode === 'STRIPES' && (
                                  <>
                                    <rect x="11" y="5" width="4.5" height="36" fill={kitMeta.stripe} />
                                    <rect x="19.8" y="5" width="4.5" height="36" fill={kitMeta.stripe} />
                                    <rect x="28.5" y="5" width="4.5" height="36" fill={kitMeta.stripe} />
                                  </>
                                )}
                                {kitMeta.mode === 'HECHTER' && (
                                  <>
                                    <rect x="17.8" y="6" width="8.4" height="34" fill="#FFFFFF" />
                                    <rect x="19.2" y="6" width="5.6" height="34" fill={kitMeta.stripe} />
                                  </>
                                )}
                                {kitMeta.mode === 'SOLID_TRIM' && (
                                  <>
                                    <rect x="11" y="34.5" width="22" height="2.2" fill="#FFFFFF" opacity="0.85" />
                                    <rect x="3" y="16.5" width="8" height="2" fill="#FFFFFF" opacity="0.85" />
                                    <rect x="33" y="16.5" width="8" height="2" fill="#FFFFFF" opacity="0.85" />
                                  </>
                                )}
                                <rect x="0" y="5" width="11" height="16" fill={kitMeta.sleeve} opacity="0.95" />
                                <rect x="33" y="5" width="11" height="16" fill={kitMeta.sleeve} opacity="0.95" />
                                {kitMeta.mode === 'SOLID_GOZTEPE' && (
                                  <>
                                    <rect x="11" y="36" width="22" height="2" fill="#DC2626" opacity="0.95" />
                                    <rect x="3" y="17.2" width="8" height="2" fill="#DC2626" opacity="0.95" />
                                    <rect x="33" y="17.2" width="8" height="2" fill="#DC2626" opacity="0.95" />
                                  </>
                                )}
                              </g>

                              <path
                                d="M13 6 L17.5 9.2 Q22 11.5 26.5 9.2 L31 6 L41 12.5 L37.2 20.5 L33 18.2 L33 39 L11 39 L11 18.2 L6.8 20.5 L3 12.5 Z"
                                fill="none"
                                stroke={isGoztepeKit ? 'rgba(220,38,38,0.85)' : 'rgba(255,255,255,0.65)'}
                                strokeWidth="1.35"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M16.5 6.8 Q22 11.8 27.5 6.8"
                                fill="none"
                                stroke={kitMeta.collar}
                                strokeWidth="1.9"
                                strokeLinecap="round"
                              />
                            </svg>

                            {/* TAM FORMANIN ORTASINA BİNEN KULÜP ARMASI (GÖZTEPE SARI ZEMİNDE BORDO-SİYAH KONTURLU) */}
                            {crestUrl && (
                              <img
                                src={crestUrl}
                                alt={kitMeta.clubKey}
                                className={`pointer-events-none absolute left-1/2 top-[55%] -translate-x-1/2 -translate-y-1/2 object-contain ${
                                  isGoztepeKit
                                    ? 'w-[14px] h-[14px] sm:w-[17px] sm:h-[17px] [filter:drop-shadow(0_0_1.2px_rgba(153,27,27,0.98))_drop-shadow(0_1px_2.5px_rgba(0,0,0,0.9))]'
                                    : 'w-[13px] h-[13px] sm:w-[16px] sm:h-[16px] [filter:drop-shadow(0_0_1.5px_rgba(255,255,255,0.6))_drop-shadow(0_1px_3px_rgba(0,0,0,0.95))]'
                                }`}
                              />
                            )}
                          </button>
                        );
                      };

                      return (
                        <div
                          key={item.rowKey}
                          onClick={item.onJump}
                          title="İlgili puan tablosunu açmak için tıklayın"
                          className={`group flex items-center w-full min-h-[38px] sm:min-h-[42px] rounded-lg border transition-colors cursor-pointer ${item.rowCls}`}
                        >
                          {/* 1. SÜTUN (DİKEY İSTİF): ÜSTTE LOGO, ALTTA KATEGORİ / LİG ADI */}
                          <div className="w-[68px] sm:w-[112px] shrink-0 py-1 sm:py-1.5 px-1 flex flex-col items-center justify-center gap-[2px] text-center">
                            <span className="h-[17px] sm:h-[20px] flex items-center justify-center shrink-0">
                              {renderCategoryEmblem()}
                            </span>
                            <span className="w-full text-[7.5px] sm:text-[9.5px] font-black uppercase tracking-tight leading-[1.06] text-white text-center group-hover:text-slate-100">
                              {item.catTitle}
                            </span>
                          </div>

                          {/* 2. SÜTUN (SOLA YAKIN, İNCE SÜTUN ÇİZGİLİ): ÖDÜL FORMA */}
                          <div className="w-[30px] sm:w-[48px] shrink-0 self-stretch border-x border-white/[0.08] bg-black/[0.14] flex items-center justify-center py-0.5">
                            {renderPrizeJersey()}
                          </div>

                          {/* 3. SÜTUN (GENİŞ ALAN): LİDER + TAKIM LOGOSU + KUPA */}
                          <div className="flex-1 min-w-0 py-1 sm:py-1.5 pl-1.5 pr-1 sm:px-3 font-black text-white text-[11.5px] sm:text-[14.5px] text-left">
                            {item.player ? (
                              renderPlayerNameWithCup(
                                item.player.name,
                                item.player.isChampion,
                                0,
                                item.player.favoriteTeam,
                                item.player.id,
                                true
                              )
                            ) : (
                              <span className="text-white/45 text-[10px] sm:text-xs italic font-semibold">
                                Sonuçlanmış maç yok
                              </span>
                            )}
                          </div>

                          {/* 4. SÜTUN: SKOR */}
                          <div
                            className={`w-[26px] sm:w-12 shrink-0 self-stretch border-l border-white/[0.08] flex items-center justify-center font-black text-[11.5px] sm:text-[14.5px] tabular-nums ${
                              item.primaryMetricMode === 'SKOR'
                                ? 'text-amber-200 sm:text-base'
                                : item.primaryMetricMode === 'BONUS'
                                ? 'text-emerald-100'
                                : 'text-white/90'
                            }`}
                          >
                            {item.player
                              ? item.primaryMetricMode === 'BONUS'
                                ? `${item.player.skor}x`
                                : item.player.skor
                              : '-'}
                          </div>

                          {/* 5. SÜTUN: PUAN */}
                          <div
                            className={`w-[34px] sm:w-16 shrink-0 self-stretch flex items-center justify-center rounded-r-lg border-l font-black text-[12px] sm:text-[15.5px] tabular-nums ${item.ptsCellCls}`}
                          >
                            {item.player
                              ? item.primaryMetricMode === 'BONUS'
                                ? `+${item.player.pts}`
                                : item.player.pts
                              : '-'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : vipSubView === 'STANDINGS' ? (
                <div className="px-0 pb-4 sm:px-4 sm:pb-6">
                  <div
                    className={`px-3 py-2 flex items-center justify-end gap-1.5 border-b ${activeBodyTheme.sortBarBorderCls}`}
                  >
                    <span className="text-[10px] font-black text-white/70 uppercase mr-1">Sıralama:</span>
                    <button
                      type="button"
                      onClick={() => setVipSortBy('PUAN')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border cursor-pointer transition-colors ${
                        vipSortBy === 'PUAN'
                          ? activeVipMeta.pillActiveCls
                          : 'bg-black/40 text-slate-300 border-white/15 hover:text-white'
                      }`}
                    >
                      PUANA GÖRE
                    </button>
                    <button
                      type="button"
                      onClick={() => setVipSortBy('SKOR')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border cursor-pointer transition-colors ${
                        vipSortBy === 'SKOR'
                          ? activeVipMeta.pillActiveCls
                          : 'bg-black/40 text-slate-300 border-white/15 hover:text-white'
                      }`}
                    >
                      SKOR ADEDİNE GÖRE
                    </button>
                  </div>

                  {vipLeagueBundle.matches.length === 0 ? (
                    <div className="text-center py-12 text-white/60 text-xs font-black uppercase tracking-widest">
                      ARŞİVDE HENÜZ SONUÇLANMIŞ {activeVipMeta.shortLabel} MAÇI BULUNAMADI
                    </div>
                  ) : selectedVipLeague === 'UEFA_MASTER' ? (
                    /* UEFA MASTER ÖZEL TABLOSU: TAM SİĞDIRILMIŞ YARIŞMACI İSMİ + ŞL / AL / KL / SKOR / MASTER */
                    <div className="w-full text-left tabular-nums select-none">
                      <div
                        className={`sticky top-[104px] sm:top-[112px] z-20 border-b backdrop-blur-md h-11 flex items-center w-full uppercase font-black text-[10px] sm:text-xs ${activeBodyTheme.stickyHeadCls}`}
                      >
                        <div className="w-[22px] sm:w-11 shrink-0 pl-1 sm:pl-3 text-white/60">#</div>
                        <div className="flex-1 min-w-0 px-1 sm:px-3 text-white">YARIŞMACI</div>
                        <div className="w-[26px] sm:w-16 shrink-0 text-center text-indigo-300" title="Şampiyonlar Ligi Puanı">
                          ŞL
                        </div>
                        <div className="w-[26px] sm:w-16 shrink-0 text-center text-orange-300" title="Avrupa Ligi Puanı">
                          AL
                        </div>
                        <div className="w-[26px] sm:w-16 shrink-0 text-center text-emerald-300" title="Konferans Ligi Puanı">
                          KL
                        </div>
                        <div className="w-[30px] sm:w-16 shrink-0 text-center text-amber-300">SKOR</div>
                        <div
                          className={`w-[38px] sm:w-24 shrink-0 self-stretch flex items-center justify-center bg-gradient-to-b border-l text-[9.5px] sm:text-xs ${activeVipMeta.colHeaderBgCls}`}
                        >
                          PUAN
                        </div>
                      </div>

                      <div className={`divide-y ${activeBodyTheme.divideCls}`}>
                        {vipLeagueBundle.standings.map((row, idx) => {
                          const isZero = row.lgPts === 0;
                          const isViewerRow = Boolean(loggedViewerId && row.id === loggedViewerId);
                          return (
                            <div
                              key={row.id}
                              className={`flex items-center w-full transition-colors ${activeBodyTheme.rowBaseCls} ${activeBodyTheme.rowHoverCls} ${
                                isViewerRow
                                  ? 'ring-1 ring-inset ring-white/25 bg-white/[0.06]'
                                  : isZero
                                  ? 'opacity-55 hover:opacity-95'
                                  : ''
                              }`}
                            >
                              <div className="w-[22px] sm:w-11 shrink-0 py-2.5 sm:py-3 pl-1 sm:pl-3 font-bold text-white/65 text-[11px] sm:text-[15px]">
                                {idx + 1}
                              </div>

                              <div className="flex-1 min-w-0 py-2.5 sm:py-3 px-1 sm:px-3 font-black text-white text-[12px] sm:text-base">
                                {renderPlayerNameWithCup(
                                  row.name,
                                  row.isChampion,
                                  0,
                                  row.favoriteTeam,
                                  row.id,
                                  true
                                )}
                              </div>

                              <div className="w-[26px] sm:w-16 shrink-0 text-center font-bold text-[11.5px] sm:text-[15px] text-indigo-300">
                                {row.uclPts}
                              </div>

                              <div className="w-[26px] sm:w-16 shrink-0 text-center font-bold text-[11.5px] sm:text-[15px] text-orange-300">
                                {row.uelPts}
                              </div>

                              <div className="w-[26px] sm:w-16 shrink-0 text-center font-bold text-[11.5px] sm:text-[15px] text-emerald-300">
                                {row.ueclPts}
                              </div>

                              <div className="w-[30px] sm:w-16 shrink-0 text-center font-black text-[11.5px] sm:text-[15px] text-amber-300">
                                {row.lgSkor}
                              </div>

                              <div
                                className={`w-[38px] sm:w-24 shrink-0 self-stretch flex items-center justify-center border-l font-black text-[13px] sm:text-lg ${activeVipMeta.colCellBgCls}`}
                              >
                                {row.lgPts}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    /* TÜM LİGLER VE UEFA TURNUVALARI: SADECE # | YARIŞMACI | SKOR | PUAN (İSİMLER %100 SIĞAR) */
                    <div className="w-full text-left tabular-nums select-none">
                      <div
                        className={`sticky top-[104px] sm:top-[112px] z-20 border-b backdrop-blur-md h-11 flex items-center w-full uppercase font-black text-[10.5px] sm:text-xs ${activeBodyTheme.stickyHeadCls}`}
                      >
                        <div className="w-7 sm:w-12 shrink-0 pl-2 sm:pl-3 text-white/60">#</div>
                        <div className="flex-1 min-w-0 px-1.5 sm:px-3 text-white">YARIŞMACI</div>
                        <div className={`w-12 sm:w-24 shrink-0 text-center ${activeVipMeta.accentTextCls}`}>
                          SKOR
                        </div>
                        <div
                          className={`w-14 sm:w-28 shrink-0 self-stretch flex items-center justify-center bg-gradient-to-b border-l ${activeVipMeta.colHeaderBgCls}`}
                        >
                          PUAN
                        </div>
                      </div>

                      <div className={`divide-y ${activeBodyTheme.divideCls}`}>
                        {vipLeagueBundle.standings.map((row, idx) => {
                          const isZero = row.lgPts === 0;
                          const isViewerRow = Boolean(loggedViewerId && row.id === loggedViewerId);

                          return (
                            <div
                              key={row.id}
                              className={`flex items-center w-full transition-colors ${activeBodyTheme.rowBaseCls} ${activeBodyTheme.rowHoverCls} ${
                                isViewerRow
                                  ? 'ring-1 ring-inset ring-white/25 bg-white/[0.06]'
                                  : isZero
                                  ? 'opacity-55 hover:opacity-95'
                                  : ''
                              }`}
                            >
                              <div className="w-7 sm:w-12 shrink-0 py-2.5 sm:py-3 pl-2 sm:pl-3 font-bold text-white/65 text-xs sm:text-[15px]">
                                {idx + 1}
                              </div>

                              <div className="flex-1 min-w-0 py-2.5 sm:py-3 px-1.5 sm:px-3 font-black text-white text-[13px] sm:text-base">
                                {renderPlayerNameWithCup(
                                  row.name,
                                  row.isChampion,
                                  0,
                                  row.favoriteTeam,
                                  row.id,
                                  false
                                )}
                              </div>

                              <div
                                className={`w-12 sm:w-24 shrink-0 text-center font-black text-[13px] sm:text-base ${activeVipMeta.accentTextCls}`}
                              >
                                {row.lgSkor}
                              </div>

                              <div
                                className={`w-14 sm:w-28 shrink-0 self-stretch flex items-center justify-center border-l font-black text-sm sm:text-lg ${activeVipMeta.colCellBgCls}`}
                              >
                                {row.lgPts}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* MAÇ ARŞİVİ SEKME KARTLARININ BİREBİR AYNISI */
                <div className="p-3 sm:p-5 space-y-3.5">
                  {selectedVipLeague === 'UEFA_MASTER' && vipLeagueBundle.matches.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-1.5 pb-2 border-b border-white/15">
                      {(
                        [
                          { key: 'ALL', label: `TÜMÜ (${vipLeagueBundle.matches.length})` },
                          { key: 'UCL', label: `⭐ ŞL (${vipLeagueBundle.matchCountsByLeague.UCL})` },
                          { key: 'UEL', label: `🟠 AL (${vipLeagueBundle.matchCountsByLeague.UEL})` },
                          { key: 'UECL', label: `🟢 KL (${vipLeagueBundle.matchCountsByLeague.UECL})` }
                        ] as const
                      ).map((cf) => (
                        <button
                          key={cf.key}
                          type="button"
                          onClick={() => setUefaMasterCardFilter(cf.key)}
                          className={`px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border cursor-pointer ${
                            uefaMasterCardFilter === cf.key
                              ? 'bg-amber-400 text-slate-950 border-amber-100'
                              : 'bg-black/45 text-slate-300 border-white/15 hover:text-white'
                          }`}
                        >
                          {cf.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {displayedVipMatches.length === 0 ? (
                    <div className="text-center py-10 text-white/60 text-xs font-bold uppercase tracking-widest">
                      ARŞİVDE HENÜZ SONUÇLANMIŞ {activeVipMeta.shortLabel} MAÇI BULUNAMADI
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {displayedVipMatches.map((m) => renderArchiveMatchCard(m))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}

      <PlayerSeasonDossierModal
        playerId={selectedDossierPlayerId}
        onClose={() => setSelectedDossierPlayerId(null)}
        playersDirectory={playersMap}
        matches={officialMatches}
        weeksBonus={officialWeeks}
        seasonLabel="2026-2027 SEZONU"
      />
    </div>
  );
}