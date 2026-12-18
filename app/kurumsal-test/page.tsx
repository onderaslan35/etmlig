'use client';
import etmlLogo512 from '../icon.png';
import dynamic from 'next/dynamic';
import FotmobLiveHomeShell from '@/components/FotmobLiveHomeShell';
import LeagueThemeStudioModal, {
  LEAGUE_THEME_UPDATED_EVENT,
  buildDynamicCardStylesFromHex,
  getCustomLeagueTheme,
  refreshLeagueThemesCache
} from '@/components/LeagueThemeStudioModal';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';

const CorporateDuelArena = dynamic(() => import('@/components/CorporateDuelArena'), {
  ssr: false
});
const ClubOverviewModal = dynamic(() => import('@/components/ClubOverviewModal'), {
  ssr: false
});
const PlayerProfileModal = dynamic(() => import('@/components/PlayerProfileModal'), {
  ssr: false
});
const CorporateWorldLeaguesPanel = dynamic(
  () => import('@/components/CorporateWorldLeaguesPanel'),
  { ssr: false }
);
import { supabase } from '@/utils/supabase';
import {
  PORTAL_SESSION_EVENT,
  PortalSession,
  readPortalSession,
  writePortalSession,
  isSuperAdminUser,
  isFrictionUser,
  canTriggerLiveApi,
  CORPORATE_OPEN_TO_ALL
} from '@/components/PortalAuthGate';

const TEAM_EN_TR_MAP: Record<string, string> = {
  TURKIYE: 'TURKEY',
  INGILTERE: 'ENGLAND',
  ISPANYA: 'SPAIN',
  ITALYA: 'ITALY',
  ALMANYA: 'GERMANY',
  FRANSA: 'FRANCE',
  HOLLANDA: 'NETHERLANDS',
  PORTEKIZ: 'PORTUGAL',
  BELCIKA: 'BELGIUM',
  ISKOCYA: 'SCOTLAND',
  AVUSTURYA: 'AUSTRIA',
  ISVICRE: 'SWITZERLAND',
  HIRVATISTAN: 'CROATIA',
  SIRBISTAN: 'SERBIA',
  YUNANISTAN: 'GREECE',
  NORVEC: 'NORWAY',
  ISVEC: 'SWEDEN',
  DANIMARKA: 'DENMARK',
  CEKYA: 'CZECHREPUBLIC',
  GALLER: 'WALES',
  MACARISTAN: 'HUNGARY',
  ROMANYA: 'ROMANIA',
  UKRAYNA: 'UKRAINE',
  POLONYA: 'POLAND',
  GURCISTAN: 'GEORGIA',
  ARNAVUTLUK: 'ALBANIA',
  SLOVENYA: 'SLOVENIA',
  SLOVAKYA: 'SLOVAKIA'
};

function cleanTeamToken(raw: string): string {
  if (!raw) return '';
  const ascii = String(raw)
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C')
    .replace(/Ø/g, 'O')
    .replace(/Æ/g, 'AE')
    .replace(/ß/g, 'SS')
    .replace(/Ł/g, 'L')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const compact = ascii.replace(/\s+/g, '');
  if (TEAM_EN_TR_MAP[compact]) return TEAM_EN_TR_MAP[compact];

  const stripped = ascii
    .split(' ')
    .filter(
      (w) =>
        ![
          'FC',
          'FK',
          'SK',
          'SC',
          'CF',
          'AC',
          'AS',
          'RC',
          'SV',
          'VFB',
          'BSC',
          'LOSC',
          '1907',
          '1905',
          '1903',
          '1928',
          'LINZ',
          'EINDHOVEN'
        ].includes(w)
    )
    .join('');

  return stripped || compact;
}

const GLOBAL_TEAM_ALIASES: Record<string, string> = {
  PSG: 'Paris Saint Germain',
  'PARIS SAINT GERMAIN': 'Paris Saint Germain',
  PSV: 'PSV Eindhoven',
  'PSV EINDHOVEN': 'PSV Eindhoven',
  MAMELODI: 'Mamelodi Sundowns',
  'MAMELODI SUNDOWNS': 'Mamelodi Sundowns',
  'MAMELODI SUNDOWNS FC': 'Mamelodi Sundowns',
  'MAN CITY': 'Manchester City',
  'MANCHESTER CITY': 'Manchester City',
  'MAN UNITED': 'Manchester United',
  'MAN UTD': 'Manchester United',
  'MANCHESTER UNITED': 'Manchester United',
  'ATL MADRID': 'Atletico Madrid',
  'ATLETICO MADRID': 'Atletico Madrid',
  'BAYERN MUNIH': 'Bayern Munich',
  KOPENHAG: 'FC Copenhagen',
  'FC KOPENHAG': 'FC Copenhagen',
  'SPORTING LIZBON': 'Sporting CP',
  SPORTING: 'Sporting CP',
  KIZILYILDIZ: 'Crvena Zvezda',
  'M GLADBACH': 'Borussia Monchengladbach',
  MONCHENGLADBACH: 'Borussia Monchengladbach',
  'CLUB BRUGGE': 'Club Brugge KV',
  BRUGGE: 'Club Brugge KV',
  OLIMPIAKOS: 'Olympiakos Piraeus',
  OLYMPIAKOS: 'Olympiakos Piraeus',
  FERENCVAROS: 'Ferencvarosi TC',
  'AZ ALKMAAR': 'AZ Alkmaar',
  'SPARTA PRAG': 'Sparta Praha',
  'SLAVIA PRAG': 'Slavia Praha',
  'VIKTORIA PLZEN': 'Plzen',
  'DINAMO ZAGREB': 'Dinamo Zagreb',
  'YOUNG BOYS': 'BSC Young Boys',
  'STURM GRAZ': 'Sturm Graz',
  'ATHLETIC BILBAO': 'Athletic Club',
  'GLASGOW RANGERS': 'Rangers',
  WOLVES: 'Wolverhampton',
  SPURS: 'Tottenham',
  'NOTTM FOREST': 'Nottingham Forest',
  QPR: 'Queens Park Rangers'
};

function resolveTeamAliasGlobal(rawName: string): string {
  const clean = String(rawName || '')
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
  return GLOBAL_TEAM_ALIASES[clean] || rawName;
}

function smartTeamMatch(bulletinTeam: string, apiTeam: string): boolean {
  const bRaw = String(bulletinTeam || '').toUpperCase();
  const aRaw = String(apiTeam || '').toUpperCase();

  // Bültende U19/U21/Kadın maçı değilse API'deki altyapı veya kadın takımını eşleştirme
  const youthOrWomen = /\b(U17|U18|U19|U20|U21|U23|WOMEN|FEMENINO|II)\b/;
  if (!youthOrWomen.test(bRaw) && youthOrWomen.test(aRaw)) return false;

  const b = cleanTeamToken(resolveTeamAliasGlobal(bulletinTeam));
  const a = cleanTeamToken(resolveTeamAliasGlobal(apiTeam));
  if (!b || !a) return false;

  // Kısa kök isimlerin farklı kulüplerle (Inter vs Inter Escaldes, Paris FC vs PSG, Milan vs Inter Milan, Riga vs Rigas FS) karışmasını engelle
  if (b === 'INTER' || a === 'INTER') {
    return ['INTER', 'INTERNAZIONALE', 'INTERMILAN'].includes(b) &&
      ['INTER', 'INTERNAZIONALE', 'INTERMILAN'].includes(a);
  }
  if ((b === 'MILAN' && a.includes('INTER')) || (a === 'MILAN' && b.includes('INTER'))) {
    return false;
  }
  if (b === 'PARIS' || a === 'PARIS') {
    return ['PARIS', 'PARISFC'].includes(b) && ['PARIS', 'PARISFC'].includes(a);
  }
  if ((b === 'RIGA' && a.startsWith('RIGAS')) || (a === 'RIGA' && b.startsWith('RIGAS'))) {
    return false;
  }

  if (b === a) return true;
  if (b.length >= 4 && a.includes(b)) return true;
  if (a.length >= 4 && b.includes(a)) return true;
  return false;
}

function hasSharedDistinctClubWord(name1: string, name2: string): boolean {
  const genericWords = new Set([
    'UNITED', 'CITY', 'REAL', 'SPORTING', 'ATHLETIC', 'ATLETICO',
    'DINAMO', 'DYNAMO', 'LOKOMOTIV', 'CSKA', 'SPARTA', 'SLAVIA',
    'UNION', 'RACING', 'VITORIA', 'INTER', 'CLUB', 'SPORT', 'SPORTS',
    'BORUSSIA', 'EINTRACHT', 'OLIMPIJA', 'RAPID', 'YOUNG', 'SAINT', 'SANTA'
  ]);
  const extractWords = (s: string) =>
    String(s || '')
      .toLocaleUpperCase('tr-TR')
      .replace(/İ/g, 'I')
      .replace(/Ş/g, 'S')
      .replace(/Ğ/g, 'G')
      .replace(/Ü/g, 'U')
      .replace(/Ö/g, 'O')
      .replace(/Ç/g, 'C')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 5 && !genericWords.has(w));
  const w1 = extractWords(name1);
  const w2 = extractWords(name2);
  return w1.some((x) => w2.includes(x));
}

function doesApiFixtureMatchTeams(
  bMatch?: { homeTeam?: string; awayTeam?: string } | null,
  apiHome?: string,
  apiAway?: string
): boolean {
  if (!bMatch?.homeTeam || !bMatch?.awayTeam) return true;
  if (!apiHome || !apiAway) return false;

  const sideOk = (bSide: string, aSide: string) =>
    smartTeamMatch(bSide, aSide) || hasSharedDistinctClubWord(bSide, aSide);

  if (sideOk(bMatch.homeTeam, apiHome) && sideOk(bMatch.awayTeam, apiAway)) {
    return true;
  }
  if (sideOk(bMatch.homeTeam, apiAway) && sideOk(bMatch.awayTeam, apiHome)) {
    return true;
  }
  return false;
}
import {
  getClubLogoUrl,
  isNationalTeamName,
  refreshCustomClubsCache
} from '@/components/FavoriteTeamSelector';
import type {
  DossierMatchItem,
  DossierWeekBonusItem
} from '@/components/PlayerSeasonDossierModal';
import {
  TEST_ACCOUNTS,
  getEliteTheme,
  getMatchTimeMs,
  parseDateLocal,
  getUniqueMatchId,
  getTodayDateString
} from '@/utils/themeEngine';
import { isStrictTffMatch } from '@/utils/tffDetector';

const PlayerSeasonDossierModal = dynamic(
  () => import('@/components/PlayerSeasonDossierModal'),
  { ssr: false }
);

type BottomNavTab = 'MACLAR' | 'TAHMIN' | 'PUANLAR' | 'LIGLER' | 'DAHA_FAZLA';
type VisualMode = 'fotmob' | 'ebook-light' | 'ebook-dark' | 'etml-classic';
type NameCaseMode = 'corporate' | 'upper';
type StandingsScope = 'GENEL' | 'HAFTALIK' | 'KUMULATIF' | 'ARSIV';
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
  dfo_skor?: number;
  tff_skor?: number;
}

interface BulletinMatch {
  id: number;
  week_num: number;
  category: string;
  date: string;
  time: string;
  homeTeam: string;
  awayTeam: string;
  apiMatchId?: number;
}

interface FotmobLeagueDirectoryItem {
  apiId: string;
  name: string;
  country: string;
  logo: string;
}

const POPULAR_CLUB_PRESETS: string[] = [
  'GÖZTEPE',
  'GALATASARAY',
  'FENERBAHÇE',
  'BEŞİKTAŞ',
  'TRABZONSPOR',
  'KARŞIYAKA',
  'ALTAY',
  'ESKİŞEHİRSPOR',
  'BURSASPOR',
  'SAMSUNSPOR',
  'KOCAELİSPOR',
  'SAKARYASPOR',
  'ANKARAGÜCÜ',
  'GENÇLERBİRLİĞİ',
  'BAŞAKŞEHİR',
  'EYÜPSPOR',
  'KASIMPAŞA',
  'KONYASPOR',
  'ANTALYASPOR',
  'ALANYASPOR',
  'ÇAYKUR RİZESPOR',
  'GAZİANTEP FK',
  'KAYSERİSPOR',
  'SİVASSPOR',
  'BODRUM FK',
  'ADANA DEMİRSPOR',
  'HATAYSPOR',
  'FATİH KARAGÜMRÜK',
  'ÇORUM FK',
  'AMEDSPOR',
  'BANDIRMASPOR',
  'ERZURUMSPOR FK',
  'MANİSA FK',
  'BOLUSPOR',
  'İSTANBULSPOR',
  'PENDİKSPOR',
  'ÜMRANİYESPOR',
  'ALTINORDU',
  'BUCASPOR 1928',
  'SARIYER',
  'IĞDIR FK',
  'BATMAN PETROLSPOR',
  'MUĞLASPOR',
  'ELAZIĞSPOR',
  'VANSPOR',
  'ŞANLIURFASPOR',
  'GİRESUNSPOR',
  'ORDUSPOR',
  'DENİZLİSPOR',
  'REAL MADRID',
  'BARCELONA',
  'ATLETICO MADRID',
  'LIVERPOOL',
  'ARSENAL',
  'MANCHESTER CITY',
  'MANCHESTER UNITED',
  'CHELSEA',
  'TOTTENHAM',
  'BAYERN MÜNİH',
  'BORUSSIA DORTMUND',
  'BAYER LEVERKUSEN',
  'INTER',
  'AC MILAN',
  'JUVENTUS',
  'NAPOLI',
  'AS ROMA',
  'PSG',
  'AJAX',
  'PSV EINDHOVEN',
  'FEYENOORD',
  'FC PORTO',
  'BENFICA',
  'SPORTING CP',
  'CELTIC',
  'SHAKHTAR DONETSK'
];

const FOTMOB_LEAGUES_LIST: FotmobLeagueDirectoryItem[] = [
  {
    apiId: '203',
    name: 'Trendyol Süper Lig',
    country: 'Türkiye',
    logo: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/71.png'
  },
  
  {
    apiId: '204',
    name: 'Trendyol 1. Lig',
    country: 'Türkiye',
    logo: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/165.png'
  },
  {
    apiId: '206',
    name: 'Ziraat Türkiye Kupası',
    country: 'Türkiye',
    logo: '/logos/ztk-dark.png?v=1'
  },
  {
    apiId: '2',
    name: 'Şampiyonlar Ligi',
    country: 'UEFA',
    logo: '/logos/ucl-dark.png?v=2'
  },
  {
    apiId: '3',
    name: 'Avrupa Ligi',
    country: 'UEFA',
    logo: '/logos/uel-dark.png?v=2'
  },
  {
    apiId: '848',
    name: 'Konferans Ligi',
    country: 'UEFA',
    logo: '/logos/uecl-dark.png?v=2'
  },
  {
    apiId: '39',
    name: 'Premier League',
    country: 'İngiltere',
    logo: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/47.png'
  },
  {
    apiId: '140',
    name: 'LaLiga',
    country: 'İspanya',
    logo: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/87.png'
  },
  {
    apiId: '78',
    name: 'Bundesliga',
    country: 'Almanya',
    logo: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/54.png'
  },
  {
    apiId: '135',
    name: 'Serie A',
    country: 'İtalya',
    logo: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/55.png'
  },
  {
    apiId: '61',
    name: 'Ligue 1',
    country: 'Fransa',
    logo: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/53.png'
  },
  {
    apiId: '205',
    name: 'Nesine 2. Lig',
    country: 'Türkiye',
    logo: 'https://media.api-sports.io/football/leagues/205.png'
  },
  {
    apiId: '552',
    name: 'Nesine 3. Lig - 1. Grup',
    country: 'Türkiye',
    logo: 'https://media.api-sports.io/football/leagues/552.png'
  },
  {
    apiId: '553',
    name: 'Nesine 3. Lig - 2. Grup',
    country: 'Türkiye',
    logo: 'https://media.api-sports.io/football/leagues/553.png'
  },
  {
    apiId: '554',
    name: 'Nesine 3. Lig - 3. Grup',
    country: 'Türkiye',
    logo: 'https://media.api-sports.io/football/leagues/554.png'
  },
  {
    apiId: '1027',
    name: 'Nesine 3. Lig - 4. Grup',
    country: 'Türkiye',
    logo: 'https://media.api-sports.io/football/leagues/1027.png'
  },
  {
    apiId: '88',
    name: 'Eredivisie',
    country: 'Hollanda',
    logo: 'https://media.api-sports.io/football/leagues/88.png'
  },
  {
    apiId: '94',
    name: 'Primeira Liga',
    country: 'Portekiz',
    logo: 'https://media.api-sports.io/football/leagues/94.png'
  },
  {
    apiId: '144',
    name: 'Jupiler Pro League',
    country: 'Belçika',
    logo: 'https://media.api-sports.io/football/leagues/144.png'
  },
  {
    apiId: '179',
    name: 'Premiership',
    country: 'İskoçya',
    logo: 'https://media.api-sports.io/football/leagues/179.png'
  },
  {
    apiId: '218',
    name: 'Bundesliga',
    country: 'Avusturya',
    logo: 'https://media.api-sports.io/football/leagues/218.png'
  },
  {
    apiId: '197',
    name: 'Super League 1',
    country: 'Yunanistan',
    logo: 'https://media.api-sports.io/football/leagues/197.png'
  },
  {
    apiId: '119',
    name: 'Superliga',
    country: 'Danimarka',
    logo: 'https://media.api-sports.io/football/leagues/119.png'
  },
  {
    apiId: '207',
    name: 'Super League',
    country: 'İsviçre',
    logo: 'https://media.api-sports.io/football/leagues/207.png'
  }
];

const EXCLUDED_IDS = new Set(['mankoman', '262829']);
const REMOVED_COMPETITOR_NAMES_CORP = new Set([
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

const normRemovedCheck = (raw?: string | null) =>
  String(raw || '')
    .replace(/(🏆|🇹🇷|\*)+/g, '')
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

Object.keys(TEST_ACCOUNTS).forEach((uid) => {
  const nm = normRemovedCheck((TEST_ACCOUNTS as any)[uid]?.name);
  if (REMOVED_COMPETITOR_NAMES_CORP.has(nm) || REMOVED_COMPETITOR_NAMES_CORP.has(normRemovedCheck(uid))) {
    EXCLUDED_IDS.add(uid);
    delete (TEST_ACCOUNTS as any)[uid];
  }
});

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

function formatNameByMode(rawName: string, mode: NameCaseMode): string {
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

const CANONICAL_FOOTBALL_NAMES: Record<string, string> = {
  'SUPER LIG': 'Trendyol Süper Lig',
  'TRENDYOL SUPER LIG': 'Trendyol Süper Lig',
  'TURKIYE SUPER LIG': 'Trendyol Süper Lig',
  '1 LIG': 'Trendyol 1. Lig',
  'TFF 1 LIG': 'Trendyol 1. Lig',
  'TRENDYOL 1 LIG': 'Trendyol 1. Lig',
  '2 LIG': 'Nesine 2. Lig',
  'TFF 2 LIG': 'Nesine 2. Lig',
  'NESINE 2 LIG': 'Nesine 2. Lig',
  '3 LIG': 'Nesine 3. Lig',
  'TFF 3 LIG': 'Nesine 3. Lig',
  'NESINE 3 LIG': 'Nesine 3. Lig',
  'TURKIYE KUPASI': 'Ziraat Türkiye Kupası',
  'ZIRAAT TURKIYE KUPASI': 'Ziraat Türkiye Kupası',
  'CUP TURKEY': 'Ziraat Türkiye Kupası',
  'TURKIYE SUPER KUPA': 'Türkiye Süper Kupa',
  'UEFA CHAMPIONS LEAGUE': 'UEFA Champions League',
  'UEFA EUROPA LEAGUE': 'UEFA Europa League',
  'UEFA CONFERENCE LEAGUE': 'UEFA Conference League',
  'UEFA EUROPA CONFERENCE LEAGUE': 'UEFA Conference League',
  'UEFA SUPER CUP': 'UEFA Super Cup',
  'UEFA NATIONS LEAGUE': 'UEFA Nations League',
  'WORLD CUP QUALIFICATION': 'Dünya Kupası Elemeleri',
  'EURO QUALIFICATION': 'EURO Elemeleri',
  'INTERNATIONAL FRIENDLIES': 'Milli Hazırlık',
  'PREMIER LEAGUE': 'Premier League',
  'CHAMPIONSHIP': 'Championship',
  'FA CUP': 'FA Cup',
  'EFL CUP': 'EFL Cup',
  'LEAGUE CUP': 'EFL Cup',
  'LA LIGA': 'LaLiga',
  'LALIGA': 'LaLiga',
  'LALIGA 2': 'LaLiga 2',
  'SEGUNDA DIVISION': 'LaLiga 2',
  'COPA DEL REY': 'Copa del Rey',
  'SERIE A': 'Serie A',
  'SERIE B': 'Serie B',
  'COPPA ITALIA': 'Coppa Italia',
  'BUNDESLIGA': 'Bundesliga',
  '2 BUNDESLIGA': '2. Bundesliga',
  'DFB POKAL': 'DFB-Pokal',
  'AUSTRIAN BUNDESLIGA': 'Austrian Bundesliga',
  'LIGUE 1': 'Ligue 1',
  'LIGUE 2': 'Ligue 2',
  'COUPE DE FRANCE': 'Coupe de France',
  'EREDIVISIE': 'Eredivisie',
  'LIGA PORTUGAL': 'Liga Portugal',
  'PRIMEIRA LIGA': 'Liga Portugal',
  'BELGIAN PRO LEAGUE': 'Belgian Pro League',
  'JUPILER PRO LEAGUE': 'Belgian Pro League',
  'SCOTTISH PREMIERSHIP': 'Scottish Premiership',
  'PREMIERSHIP': 'Scottish Premiership',
  'SUPER LEAGUE GREECE': 'Super League Greece',
  'SUPER LEAGUE 1': 'Super League Greece',
  'SWISS SUPER LEAGUE': 'Swiss Super League',
  'DANISH SUPERLIGA': 'Danish Superliga',
  'ELITESERIEN': 'Eliteserien',
  'ALLSVENSKAN': 'Allsvenskan',
  'GENCLERBIRLIGI S K': 'Gençlerbirliği',
  'GENCLERBIRLIGI SK': 'Gençlerbirliği',
  'FSV MAINZ 05': 'FSV Mainz 05',
  'DEPORTIVO LA CORUNA': 'Deportivo La Coruña',
  'REAL BETIS': 'Real Betis',
  'REAL MADRID': 'Real Madrid',
  'ATLETICO MADRID': 'Atlético Madrid',
  'ATHLETIC CLUB': 'Athletic Club',
  'ATHLETIC BILBAO': 'Athletic Club',
  'RAYO VALLECANO': 'Rayo Vallecano',
  'BORUSSIA DORTMUND': 'Borussia Dortmund',
  'BAYERN MUNIH': 'Bayern Münih',
  'BAYERN MUNICH': 'Bayern Münih',
  'BAYER LEVERKUSEN': 'Bayer Leverkusen',
  'VFB STUTTGART': 'VfB Stuttgart',
  'LASK LINZ': 'LASK',
  'LASK': 'LASK',
  'BODO GLIMT': 'Bodø/Glimt',
  'FC PORTO': 'FC Porto',
  'PSV EINDHOVEN': 'PSV Eindhoven',
  'PSV': 'PSV',
  'SLOVAN BRATISLAVA': 'Slovan Bratislava',
  'SHAKHTAR DONETSK': 'Shakhtar Donetsk',
  'INTER': 'Inter',
  'AC MILAN': 'AC Milan',
  'AS ROMA': 'AS Roma',
  'LIVERPOOL': 'Liverpool',
  'ARSENAL': 'Arsenal',
  'LILLE': 'Lille',
  'LENS': 'Lens',
  'COMO': 'Como'
};

const UPPER_FOOTBALL_TOKENS = new Set([
  'FC', 'CF', 'AC', 'AS', 'SC', 'SK', 'FK', 'SV', 'FSV', 'TSV', 'RB', 'PSV', 'LASK',
  'PSG', 'PAOK', 'AEK', 'OFI', 'AZ', 'NEC', 'PEC', 'NAC', 'RKC', 'UD', 'CD', 'RCD',
  'SSC', 'IFK', 'BK', 'IK', 'KFUM', 'CSKA', 'UEFA', 'TFF', 'DFB', 'FA', 'EFL',
  'HJK', 'AIK', 'APOEL', 'QPR', 'II'
]);

function isTurkishFootballEntity(raw: string): boolean {
  if (/[ÇĞÖŞÜçğöşü]/.test(raw)) return true;
  const k = normKey(raw);
  return /(SPOR|GUCU|BELEDIYE|BIRLIGI|SEHIR|FENERBAHCE|BESIKTAS|GALATASARAY|GOZTEPE|KARSIYAKA|KASIMPASA|KARAGUMRUK|GAZIANTEP|CAYKUR|RIZE|SIVAS|KAYSERI|MANISA|PENDIK|DENIZLI|GIRESUN|ESKISEHIR|ISTANBUL|IZMIR|ANKARA|BURSA|TRABZON|SAMSUN|KOCAELI|SAKARYA|ANTALYA|ALANYA|KONYA|HATAY|ADANA|BODRUM|EYUP|BASAKSEHIR|IGDIR|SARIYER|CORUM|BOLU|BANDIRMA|ERZURUM|UMRANIYE|SANLIURFA|ALTAY|ALTINORDU|BUCA|MUGLA|ELAZIG|BATMAN|MARDIN|AMED|TURKIYE|SUPER LIG|1 LIG|2 LIG|3 LIG|ZIRAAT|SAMPIYONLAR LIGI|AVRUPA LIGI|KONFERANS LIGI|ULUSLAR LIGI)/.test(
    k
  );
}

function formatFootballEntityName(rawName: string, mode: NameCaseMode): string {
  const clean = stripTrophies(rawName);
  if (!clean) return '';

  const lookupKey = normKey(clean);
  const canonical = CANONICAL_FOOTBALL_NAMES[lookupKey];

  if (isTurkishFootballEntity(clean) && !canonical) {
    return formatNameByMode(clean, mode);
  }

  if (canonical) {
    return mode === 'upper'
      ? canonical.replace(/İ/g, 'I').replace(/ı/g, 'i').toLocaleUpperCase('en-US')
      : canonical;
  }

  // Yabancı kulüp/lig isimlerinde Türkçe İ/ı dönüşümünü engelle (en-US kuralı)
  const latinFixed = clean.replace(/İ/g, 'I').replace(/ı/g, 'i');
  if (mode === 'upper') {
    return latinFixed.toLocaleUpperCase('en-US');
  }

  return latinFixed
    .split(' ')
    .filter(Boolean)
    .map((word) =>
      word
        .split('/')
        .map((part) => {
          const up = part.toLocaleUpperCase('en-US');
          if (up === 'VFB' || up === 'VFL') return `Vf${up.charAt(2)}`;
          if (UPPER_FOOTBALL_TOKENS.has(up)) return up;
          const low = part.toLocaleLowerCase('en-US');
          return low.charAt(0).toLocaleUpperCase('en-US') + low.slice(1);
        })
        .join('/')
    )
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

const BARAJ_INACTIVITY_MS = 14 * 86_400_000; // 14 tam gün (336 saat)

interface PlayerBarajMeta {
  barajRemaining: number;
  lastPredAtMs: number;
  barajExempt: boolean;
}

function getEffectiveBarajRemaining(
  meta: PlayerBarajMeta | undefined,
  refNowMs: number
): number {
  if (!meta) return 0;
  if (meta.barajRemaining > 0) return meta.barajRemaining;
  if (meta.barajExempt && !meta.lastPredAtMs) return 0;
  if (!meta.lastPredAtMs || refNowMs - meta.lastPredAtMs > BARAJ_INACTIVITY_MS) {
    return 24;
  }
  return 0;
}

function resolveOfficialWinnerPts(offRow: any, uid: string): number {
  if (
    offRow?.winner_points &&
    typeof offRow.winner_points === 'object' &&
    offRow.winner_points[uid] !== undefined
  ) {
    return Number(offRow.winner_points[uid] || 0);
  }
  return Number(offRow?.points_awarded || 0);
}

function isOfficialWinnerBaraj(offRow: any, uid: string): boolean {
  return Array.isArray(offRow?.baraj_winner_ids) && offRow.baraj_winner_ids.includes(uid);
}

function computeSplitWinnerPtsMap(
  winnerUids: string[],
  weekNum: number,
  matchIdx: number,
  predBarajMap: Record<string, boolean>,
  barajMetaMap: Record<string, PlayerBarajMeta>,
  refNowMs: number
): { ptsByUid: Record<string, number>; isBarajByUid: Record<string, boolean>; displayBasePts: number } {
  const ptsByUid: Record<string, number> = {};
  const isBarajByUid: Record<string, boolean> = {};
  if (winnerUids.length === 0) {
    return { ptsByUid, isBarajByUid, displayBasePts: 0 };
  }

  winnerUids.forEach((uid) => {
    const pKey = `${uid}-${weekNum}-${matchIdx}`;
    const hasExplicitFlag = Object.prototype.hasOwnProperty.call(predBarajMap, pKey);
    isBarajByUid[uid] = hasExplicitFlag
      ? Boolean(predBarajMap[pKey])
      : getEffectiveBarajRemaining(barajMetaMap[uid], refNowMs) > 0;
  });

  const activeCount = winnerUids.filter((uid) => !isBarajByUid[uid]).length;
  const activePts = calcMatchPts(activeCount);
  const barajPts = calcMatchPts(winnerUids.length);

  winnerUids.forEach((uid) => {
    ptsByUid[uid] = isBarajByUid[uid] ? barajPts : activePts;
  });

  return {
    ptsByUid,
    isBarajByUid,
    displayBasePts: activeCount > 0 ? activePts : barajPts
  };
}

function extractTeamRedCardInfo(evList: any[]): { count: number; tooltip: string } {
  if (!Array.isArray(evList) || evList.length === 0) {
    return { count: 0, tooltip: '' };
  }
  const byKey = new Map<string, string>();
  evList.forEach((ev: any) => {
    if (!ev || String(ev.type || '').toLowerCase() !== 'card') return;
    const det = String(ev.detail || '').toLowerCase();
    if (det.includes('red') || det.includes('second yellow')) {
      const rawName = String(ev.player?.name || ev.playerName || '').trim();
      const pNameKey = normKey(rawName);
      const pId = Number(ev.player?.id || ev.playerId || 0);
      const el = Number(ev.time?.elapsed ?? ev.elapsed ?? 0);
      const ex = Number(ev.time?.extra ?? ev.extra ?? 0);
      const minTxt = el > 0 ? `${el}${ex > 0 ? `+${ex}` : ''}'` : '';
      // Aynı oyuncunun 2. sarı + kırmızı çift kaydını tek kırmızı kart olarak say
      const key = pNameKey ? `p:${pNameKey}` : pId > 0 ? `id:${pId}` : `m:${el}`;
      if (!byKey.has(key)) {
        const label = [minTxt, rawName].filter(Boolean).join(' ') || 'Kırmızı Kart';
        byKey.set(key, label);
      }
    }
  });
  const list = Array.from(byKey.values());
  return {
    count: list.length,
    tooltip: list.length > 0 ? `Kırmızı Kart (${list.length}): ${list.join(', ')}` : ''
  };
}

function ScoreDigitWithRed({
  score,
  redCount,
  tooltip,
  badgeSize = 'sm'
}: {
  score: string | number;
  redCount: number;
  tooltip?: string;
  badgeSize?: 'xs' | 'sm' | 'md';
}) {
  const badgeCls =
    badgeSize === 'md'
      ? '-top-[15px] min-w-[12px] h-[15px] px-[2.5px] text-[9.5px] rounded-[2.5px]'
      : badgeSize === 'xs'
      ? '-top-[11px] min-w-[8.5px] h-[10.5px] px-[1.5px] text-[7.5px] rounded-[1.5px]'
      : '-top-[12px] sm:-top-[13px] min-w-[9.5px] h-[11.5px] sm:min-w-[10.5px] sm:h-[12.5px] px-[2px] text-[8.5px] sm:text-[9px] rounded-[2px]';

  return (
    <span className="relative inline-flex flex-col items-center justify-center">
      {redCount > 0 && (
        <span
          title={tooltip || `${redCount} Kırmızı Kart`}
          className={`absolute left-1/2 -translate-x-1/2 inline-flex items-center justify-center bg-[#dc2626] ring-[0.8px] ring-white/55 text-white font-black leading-none tabular-nums select-none shadow-[0_1px_3px_rgba(0,0,0,0.5)] ${badgeCls}`}
        >
          {redCount}
        </span>
      )}
      <span>{score}</span>
    </span>
  );
}

const COMPACT_TEAM_ALIASES: Record<string, string> = {
  'UNIVERSITATEA CRAIOVA': 'U. Craiova',
  'CS UNIVERSITATEA CRAIOVA': 'U. Craiova',
  'HEART OF MIDLOTHIAN': 'Hearts',
  'HNK HAJDUK SPLIT': 'Hajduk Split',
  'LINCOLN RED IMPS FC': 'Lincoln Red Imps',
  'FC NORDSJAELLAND': 'Nordsjaelland',
  'FC COPENHAGEN': 'Copenhagen',
  'FC KOBENHAVN': 'København',
  'SC FREIBURG': 'Freiburg',
  'FC MIDTJYLLAND': 'Midtjylland',
  'FK JABLONEC': 'Jablonec',
  'ST TRUIDEN': 'St. Truiden',
  'FERENCVAROSI TC': 'Ferencváros',
  'BORUSSIA MONCHENGLADBACH': "M'gladbach",
  'BORUSSIA DORTMUND': 'Dortmund',
  'BAYER LEVERKUSEN': 'Leverkusen',
  'WOLVERHAMPTON WANDERERS': 'Wolves',
  'BRIGHTON HOVE ALBION': 'Brighton',
  'BRIGHTON AND HOVE ALBION': 'Brighton',
  'TOTTENHAM HOTSPUR': 'Tottenham',
  'NOTTINGHAM FOREST': 'Nottm Forest',
  'MANCHESTER UNITED': 'Man United',
  'MANCHESTER CITY': 'Man City',
  'NEWCASTLE UNITED': 'Newcastle',
  'WEST HAM UNITED': 'West Ham',
  'WEST BROMWICH ALBION': 'West Brom',
  'QUEENS PARK RANGERS': 'QPR',
  'SHEFFIELD WEDNESDAY': 'Sheffield Wed',
  'SHEFFIELD UNITED': 'Sheffield Utd',
  'PARIS SAINT GERMAIN': 'PSG',
  'VITORIA DE GUIMARAES': 'Vitória SC',
  'UNION ST GILLOISE': 'Union SG',
  'RED BULL SALZBURG': 'RB Salzburg',
  'LUDOGORETS RAZGRAD': 'Ludogorets',
  'JAGIELLONIA BIALYSTOK': 'Jagiellonia',
  'RAKOW CZESTOCHOWA': 'Raków',
  'OLIMPIJA LJUBLJANA': 'Olimpija',
  'FATIH KARAGUMRUK': 'Karagümrük',
  'MKE ANKARAGUCU': 'Ankaragücü',
  'CAYKUR RIZESPOR': 'Ç. Rizespor',
  'KAHRAMANMARAS ISTIKLALSPOR': 'K.Maraş İstiklal',
  '68 AKSARAY BELEDIYESPOR': '68 Aksaray Bld',
  'AYVALIKGUCU BELEDIYESPOR': 'Ayvalıkgücü',
  'YOZGAT BELEDIYESI BOZOKSPOR': 'Yozgat Bozokspor',
  'TOKAT BELEDIYE PLEVNESPOR': 'Tokat Plevnespor',
  'BITLIS OZGUZELDERESPOR': 'Bitlis Özgüzeldere'
};

function getCompactMatchTeamDisplay(
  rawName: string,
  mode: NameCaseMode
): { text: string; sizeClass: string } {
  const key = normKey(rawName);
  let base = COMPACT_TEAM_ALIASES[key]
    ? formatFootballEntityName(COMPACT_TEAM_ALIASES[key], mode)
    : formatFootballEntityName(rawName, mode);

  // 11 karakterden uzun kulüp adlarında gereksiz FC/SC/FK/HNK eklerini temizle (SK Brann, SC Braga gibi kısalar korunur)
  if (base.length >= 11) {
    const trimmed = base
      .replace(/^(HNK|GNK|FC|SC|SK|FK|NK|CF|RC|SV|VfB|VfL|VFB|VFL|BSC|TSG)\s+/i, '')
      .replace(/\s+(FC|SC|FK|SK|TC|CF)$/i, '')
      .trim();
    if (trimmed.length >= 5) base = trimmed;
  }

  const words = base.split(/\s+/).filter(Boolean);
  const maxWordLen = words.reduce((mx, w) => Math.max(mx, w.length), 0);

  if (words.length <= 1) {
    if (maxWordLen >= 12) {
      return {
        text: base,
        sizeClass: 'text-[10px] sm:text-[12.5px] tracking-[-0.03em] truncate'
      };
    }
    if (maxWordLen >= 10) {
      return {
        text: base,
        sizeClass: 'text-[10.5px] sm:text-[13px] tracking-[-0.02em] truncate'
      };
    }
    return {
      text: base,
      sizeClass: 'text-[11.5px] sm:text-[13.5px] truncate'
    };
  }

  if (maxWordLen >= 10 || base.length >= 15) {
    return {
      text: base,
      sizeClass: 'text-[10.5px] sm:text-[12.5px] tracking-[-0.02em] line-clamp-2 overflow-hidden'
    };
  }

  return {
    text: base,
    sizeClass: 'text-[11.5px] sm:text-[13.5px] line-clamp-2 overflow-hidden'
  };
}

const SHORT_TR_MONTHS = [
  '',
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara'
];
const SHORT_TR_DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

const FULL_TR_MONTHS = [
  '',
  'OCAK',
  'ŞUBAT',
  'MART',
  'NİSAN',
  'MAYIS',
  'HAZİRAN',
  'TEMMUZ',
  'AĞUSTOS',
  'EYLÜL',
  'EKİM',
  'KASIM',
  'ARALIK'
];
const FULL_TR_DAYS = [
  'PAZAR',
  'PAZARTESİ',
  'SALI',
  'ÇARŞAMBA',
  'PERŞEMBE',
  'CUMA',
  'CUMARTESİ'
];

function formatClassicDatePill(dateStr: string): string {
  const clean = String(dateStr || '').trim();
  const parts = clean.split('.');
  if (parts.length !== 3) return clean;
  const d = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const dt = parseDateLocal(clean);
  return `${d} ${FULL_TR_MONTHS[m] || ''} ${FULL_TR_DAYS[dt.getDay()] || ''}`.trim();
}

function formatFotmobDateTab(dateStr: string, todayStr: string): string {
  return formatClassicDatePill(dateStr);
}

function VerticalStackLabel({
  text,
  liveDot = false,
  className = ''
}: {
  text: string;
  liveDot?: boolean;
  className?: string;
}) {
  const upper = text.toLocaleUpperCase('tr-TR');
  const hasMasterSuffix = upper.endsWith('(M)');
  const baseText = hasMasterSuffix ? upper.slice(0, -3).trim() : upper;
  const chars = Array.from(baseText);

  return (
    <span
      style={{ WebkitTextStroke: '0.4px currentColor' }}
      className={`inline-flex flex-col items-center justify-end text-[9.5px] sm:text-[10.5px] font-black tracking-normal select-none mx-auto ${className}`}
    >
      {liveDot && (
        <span className="w-2 h-2 rounded-full bg-[#26d07c] animate-pulse mb-0.5 shrink-0" />
      )}
      {chars.map((ch, idx) => (
        <span key={idx} className="block leading-[1.06]">
          {ch === ' ' ? '\u00A0' : ch}
        </span>
      ))}
      {hasMasterSuffix && (
        <span className="block leading-[1.05] text-[8.5px] sm:text-[9px] mt-0.5">(M)</span>
      )}
    </span>
  );
}

function formatFotmobEventMethod(
  type: string,
  detailRaw: string,
  commentsRaw: string
): string {
  const d = String(detailRaw || '').toLowerCase();
  const c = String(commentsRaw || '').toLowerCase();

  if (type === 'Goal') {
    if (d.includes('missed penalty')) return 'Kaçan Penaltı';
    if (d.includes('own goal')) return 'Kendi Kalesine';
    if (d.includes('penalty')) return 'Penaltı';
    if (c.includes('free kick') || c.includes('free-kick')) return 'Frikik';
    if (c.includes('header')) return 'Kafa Vuruşu';
    if (c.includes('right-footed') || c.includes('right foot')) return 'Sağ Ayak';
    if (c.includes('left-footed') || c.includes('left foot')) return 'Sol Ayak';
    if (c.includes('outside the box') || c.includes('long range')) return 'Uzaktan Şut';
    if (c.includes('close range')) return 'Yakın Mesafe';
    if (c.includes('counter') || c.includes('fast break')) return 'Kontratak';
    if (c.includes('corner')) return 'Korner';
    if (c.includes('solo')) return 'Bireysel Gol';
    return commentsRaw ? String(commentsRaw) : '';
  }

  if (type === 'Card') {
    if (d.includes('second yellow')) return '2. Sarıdan Kırmızı';
    if (c.includes('foul')) return 'Faul';
    if (c.includes('argument') || c.includes('dissent')) return 'İtiraz';
    if (c.includes('time wasting')) return 'Zaman Geçirme';
    if (c.includes('handball') || c.includes('handling')) return 'Elle Oynama';
    if (c.includes('holding')) return 'Formadan Çekme';
    if (c.includes('tripping')) return 'Çelme';
    if (c.includes('simulation') || c.includes('diving')) return 'Aldatma';
    if (c.includes('roughing') || c.includes('dangerous')) return 'Sert Müdahale';
    if (c.includes('unsportsmanlike')) return 'Sportmenlik Dışı';
    return '';
  }

  if (String(type || '').toLowerCase() === 'var') {
    const combined = `${d} ${c}`;
    const reason = combined.includes('offside')
      ? 'Ofsayt'
      : combined.includes('handball') || combined.includes('handling')
      ? 'Elle Oynama'
      : combined.includes('foul')
      ? 'Faul'
      : combined.includes('out of play') || combined.includes('out of bounds')
      ? 'Top Oyun Dışı'
      : '';

    if (d.includes('goal') && (d.includes('cancel') || d.includes('disallow') || d.includes('no goal'))) {
      return reason ? `Gol İptali (${reason})` : 'Gol İptali (VAR)';
    }
    if (d.includes('penalty') && (d.includes('cancel') || d.includes('overturn') || d.includes('no penalty'))) {
      return reason ? `Penaltı İptali (${reason})` : 'Penaltı İptali (VAR)';
    }
    if (d.includes('penalty') && d.includes('confirm')) {
      return reason ? `Penaltı Onaylandı (${reason})` : 'Penaltı Onaylandı (VAR)';
    }
    if (d.includes('goal') && d.includes('confirm')) {
      return 'Gol Onaylandı (VAR)';
    }
    if (d.includes('card upgrade') || (d.includes('red') && d.includes('card'))) {
      return 'Kırmızı Kart (VAR Yükseltme)';
    }
    if (d.includes('card') && d.includes('cancel')) {
      return 'Kart İptali (VAR)';
    }
    if (d.includes('card')) {
      return 'Kart İncelemesi (VAR)';
    }
    if (d.includes('mistaken identity')) {
      return 'Kart Oyuncu Düzeltmesi (VAR)';
    }
    return detailRaw ? `VAR • ${detailRaw}` : 'VAR İncelemesi';
  }

  return '';
}

interface LeagueLogoBundle {
  dark: string;
  light: string;
  apiFallback?: string;
}

function resolveCategoryLogoBundle(
  category: string,
  fallbackLogo?: string
): LeagueLogoBundle {
  const customOverride = getCustomLeagueTheme(category);
  if (customOverride?.logoUrl) {
    return {
      dark: customOverride.logoUrl,
      light: customOverride.lightLogoUrl || customOverride.logoUrl,
      apiFallback: fallbackLogo || customOverride.logoUrl
    };
  }

  const c = normKey(category);
  const fmDark = (id: number | string) =>
    `https://images.fotmob.com/image_resources/logo/leaguelogo/dark/${id}.png`;
  const fmLight = (id: number | string) =>
    `https://images.fotmob.com/image_resources/logo/leaguelogo/${id}.png`;
  const apiLg = (id: number | string) =>
    `https://media.api-sports.io/football/leagues/${id}.png`;

  if (c.includes('INTERCONTINENTAL') || c.includes('KITALARARASI')) {
    return { dark: fmDark(10703), light: fmLight(10703), apiFallback: apiLg(15) };
  }
  if (c.includes('CLUB WORLD') || c.includes('KULUPLER DUNYA')) {
    return { dark: apiLg(15), light: apiLg(15), apiFallback: apiLg(15) };
  }
  if (c.includes('TACA DE PORTUGAL') || c.includes('PORTEKIZ KUPASI')) {
    return { dark: fmDark(186), light: fmLight(186), apiFallback: apiLg(96) };
  }

  // 1) TÜRKİYE LİGLERİ VE KUPALARI (1. Lig FotMob ID = 165; MLS 130 hatası temizlendi)
  if (c.includes('ZIRAAT') || c.includes('TURKIYE KUPASI') || c === 'ZTK') {
    return { dark: '/logos/ztk-dark.png?v=1', light: apiLg(206), apiFallback: apiLg(206) };
  }
  if (c.includes('TURKIYE SUPER KUPA')) {
    return { dark: apiLg(551), light: apiLg(551), apiFallback: apiLg(206) };
  }
  if (
    c.includes('SUPER LIG') &&
    !c.includes('YUNAN') &&
    !c.includes('GREECE') &&
    !c.includes('ISVICRE') &&
    !c.includes('SWISS') &&
    !c.includes('DANIMARKA') &&
    !c.includes('DANISH')
  ) {
    return { dark: fmDark(71), light: fmLight(71), apiFallback: apiLg(203) };
  }
  if (
    c === '1 LIG' ||
    c.includes('TRENDYOL 1') ||
    c.includes('TFF 1') ||
    c.includes('PTT 1')
  ) {
    return { dark: fmDark(165), light: fmLight(165), apiFallback: apiLg(204) };
  }
  if (c === '2 LIG' || c.includes('NESINE 2') || c.includes('TFF 2')) {
    return { dark: fmDark(513), light: fmLight(513), apiFallback: apiLg(205) };
  }
  if (c.includes('3 LIG') || c.includes('NESINE 3') || c.includes('TFF 3')) {
    return { dark: apiLg(552), light: apiLg(552), apiFallback: apiLg(552) };
  }

  // 2) UEFA & MİLLİ TAKIM TURNUVA LOGOLARI
  if (c.includes('SAMPIYONLAR') || c.includes('CHAMPIONS LEAGUE') || c === 'UCL') {
    return { dark: '/logos/ucl-dark.png?v=2', light: fmLight(42), apiFallback: apiLg(2) };
  }
  if (c.includes('KONFERANS') || c.includes('CONFERENCE') || c.includes('UECL')) {
    return { dark: '/logos/uecl-dark.png?v=2', light: fmLight(10216), apiFallback: apiLg(848) };
  }
  if (c.includes('UEFA SUPER') || c.includes('AVRUPA SUPER KUPA')) {
    return { dark: apiLg(531), light: apiLg(531), apiFallback: apiLg(531) };
  }
  if (c.includes('AVRUPA LIGI') || c.includes('EUROPA')) {
    return { dark: '/logos/uel-dark.png?v=2', light: fmLight(73), apiFallback: apiLg(3) };
  }
  if (c.includes('ULUSLAR') || c.includes('NATIONS')) {
    return { dark: fmDark(9806), light: fmLight(9806), apiFallback: apiLg(5) };
  }
  if (c.includes('DUNYA KUPASI') || c.includes('WORLD CUP')) {
    return { dark: apiLg(1), light: apiLg(1), apiFallback: apiLg(32) };
  }
  if (c.includes('EURO') || c.includes('AVRUPA SAMPIYONASI')) {
    return { dark: apiLg(4), light: apiLg(4), apiFallback: apiLg(4) };
  }
  if (c.includes('FRIENDL') || c.includes('HAZIRLIK')) {
    return { dark: apiLg(10), light: apiLg(10), apiFallback: apiLg(10) };
  }

  // 3) İSKOÇYA & İNGİLTERE (İskoçya Premiership, Premier League'den ÖNCE kontrol edilir!)
  if (c.includes('ISKOC') || c.includes('SCOTTISH') || c.includes('PREMIERSHIP')) {
    return { dark: fmDark(64), light: fmLight(64), apiFallback: apiLg(179) };
  }
  if (c.includes('PREMIER')) {
    return { dark: fmDark(47), light: fmLight(47), apiFallback: apiLg(39) };
  }
  if (c.includes('CHAMPIONSHIP')) {
    return { dark: apiLg(40), light: apiLg(40), apiFallback: apiLg(40) };
  }
  if (c.includes('FA CUP') || c.includes('FEDERASYON KUPASI')) {
    return { dark: fmDark(132), light: fmLight(132), apiFallback: apiLg(45) };
  }
  if (c.includes('EFL CUP') || c.includes('CARABAO') || c.includes('LEAGUE CUP')) {
    return { dark: fmDark(133), light: fmLight(133), apiFallback: apiLg(48) };
  }

  // 4) İSPANYA (LaLiga 2, LaLiga'dan ÖNCE kontrol edilir)
  if (c.includes('LALIGA 2') || c.includes('LA LIGA 2') || c.includes('SEGUNDA')) {
    return { dark: fmDark(140), light: fmLight(140), apiFallback: apiLg(141) };
  }
  if (c.includes('COPA DEL REY') || c.includes('KRAL KUPASI')) {
    return { dark: fmDark(138), light: fmLight(138), apiFallback: apiLg(143) };
  }
  if (c.includes('LA LIGA') || c.includes('LALIGA')) {
    return { dark: fmDark(87), light: fmLight(87), apiFallback: apiLg(140) };
  }

  // 5) İTALYA (Serie B, Serie A'dan ÖNCE kontrol edilir)
  if (c.includes('SERIE B')) {
    return { dark: fmDark(86), light: fmLight(86), apiFallback: apiLg(136) };
  }
  if (c.includes('COPPA ITALIA') || c.includes('ITALYA KUPASI')) {
    return { dark: fmDark(141), light: fmLight(141), apiFallback: apiLg(137) };
  }
  if (c.includes('SERIE A')) {
    return { dark: fmDark(55), light: fmLight(55), apiFallback: apiLg(135) };
  }

  // 6) AVUSTURYA & ALMANYA (Avusturya ve 2. Bundesliga, Bundesliga'dan ÖNCE kontrol edilir!)
  if (c.includes('AVUSTURYA') || c.includes('AUSTRIA')) {
    return { dark: apiLg(218), light: apiLg(218), apiFallback: apiLg(218) };
  }
  if (c.includes('2 BUNDESLIGA') || c.includes('BUNDESLIGA 2')) {
    return { dark: fmDark(146), light: fmLight(146), apiFallback: apiLg(79) };
  }
  if (c.includes('DFB') || c.includes('POKAL')) {
    return { dark: '/logos/dfb-pokal-dark.png?v=1', light: apiLg(81), apiFallback: apiLg(81) };
  }
  if (c.includes('BUNDESLIGA')) {
    return { dark: fmDark(54), light: fmLight(54), apiFallback: apiLg(78) };
  }

  // 7) FRANSA
  if (c.includes('LIGUE 2')) {
    return { dark: apiLg(62), light: apiLg(62), apiFallback: apiLg(62) };
  }
  if (c.includes('COUPE DE FRANCE') || c.includes('FRANSA KUPASI')) {
    return { dark: fmDark(134), light: fmLight(134), apiFallback: apiLg(66) };
  }
  if (c.includes('LIGUE 1')) {
    return { dark: fmDark(53), light: fmLight(53), apiFallback: apiLg(61) };
  }

  // 8) HOLLANDA, PORTEKİZ, BELÇİKA, YUNANİSTAN, İSVİÇRE, İSKANDİNAV LİGLERİ
  if (c.includes('EREDIVISIE') || c.includes('HOLLANDA')) {
    return { dark: fmDark(57), light: fmLight(57), apiFallback: apiLg(88) };
  }
  if (c.includes('PRIMEIRA') || c.includes('LIGA PORTUGAL') || c.includes('PORTEKIZ')) {
    return { dark: fmDark(61), light: fmLight(61), apiFallback: apiLg(94) };
  }
  if (c.includes('JUPILER') || c.includes('BELGIAN') || c.includes('BELCIKA') || c.includes('PRO LEAGUE')) {
    return { dark: apiLg(144), light: apiLg(144), apiFallback: apiLg(144) };
  }
  if (c.includes('SUPER LEAGUE 1') || c.includes('GREECE') || c.includes('YUNAN')) {
    return { dark: apiLg(197), light: apiLg(197), apiFallback: apiLg(197) };
  }
  if (c.includes('SWISS') || c.includes('ISVICRE')) {
    return { dark: apiLg(207), light: apiLg(207), apiFallback: apiLg(207) };
  }
  if (c.includes('SUPERLIGA') || c.includes('DANISH') || c.includes('DANIMARKA')) {
    return { dark: apiLg(119), light: apiLg(119), apiFallback: apiLg(119) };
  }
  if (c.includes('ELITESERIEN') || c.includes('NORVEC')) {
    return { dark: apiLg(103), light: apiLg(103), apiFallback: apiLg(103) };
  }
  if (c.includes('ALLSVENSKAN') || c.includes('ISVEC')) {
    return { dark: apiLg(113), light: apiLg(113), apiFallback: apiLg(113) };
  }

  const fb = String(fallbackLogo || '').trim();
  if (!fb) return { dark: '', light: '' };

  if (fb.includes('images.fotmob.com/image_resources/logo/leaguelogo/dark/')) {
    return { dark: fb, light: fb.replace('/leaguelogo/dark/', '/leaguelogo/') };
  }
  if (fb.includes('images.fotmob.com/image_resources/logo/leaguelogo/')) {
    return { dark: fb.replace('/leaguelogo/', '/leaguelogo/dark/'), light: fb };
  }
  return { dark: fb, light: fb };
}

function resolveCategoryLogo(
  category: string,
  fallbackLogo?: string,
  forDarkBg: boolean = true
): string {
  const bundle = resolveCategoryLogoBundle(category, fallbackLogo);
  return forDarkBg ? bundle.dark || bundle.light : bundle.light || bundle.dark;
}

function AdaptiveLeagueLogo({
  category,
  fallbackLogo,
  forDarkBg,
  className,
  title
}: {
  category: string;
  fallbackLogo?: string;
  forDarkBg: boolean;
  className: string;
  title?: string;
}) {
  const [themeRev, setThemeRev] = useState<number>(0);
  useEffect(() => {
    const onThemeUpd = () => setThemeRev((v) => v + 1);
    window.addEventListener(LEAGUE_THEME_UPDATED_EVENT, onThemeUpd);
    return () => window.removeEventListener(LEAGUE_THEME_UPDATED_EVENT, onThemeUpd);
  }, []);

  const bundle = useMemo(
    () => resolveCategoryLogoBundle(category, fallbackLogo),
    [category, fallbackLogo, themeRev]
  );
  const candidates = useMemo(() => {
    const ordered = forDarkBg
      ? [bundle.dark, bundle.light, bundle.apiFallback]
      : [bundle.light, bundle.apiFallback, bundle.dark];
    return Array.from(new Set(ordered.filter(Boolean) as string[]));
  }, [bundle, forDarkBg]);

  const [idx, setIdx] = useState<number>(0);
  useEffect(() => {
    setIdx(0);
  }, [candidates.join('|')]);

  const activeSrc = candidates[idx] || '';
  if (!activeSrc) return null;

  // Koyu zeminde koyu mürekkepli API-Sports logosu veya yedek logo kullanılıyorsa ince beyaz kontrast halkası ekle
  const needsDarkBgHalo =
    forDarkBg &&
    (activeSrc.includes('media.api-sports.io') ||
      (idx > 0 && !activeSrc.includes('/dark/') && !activeSrc.includes('-dark.png')));

  // Açık (Beyaz) zeminde yalnızca beyaz (-dark.png) yerel dosya kaldıysa koyulaştır ki beyazda kaybolmasın
  const needsLightBgDarken =
    !forDarkBg && (activeSrc.includes('/dark/') || activeSrc.includes('-dark.png'));

  const filterStyle: React.CSSProperties | undefined = needsDarkBgHalo
    ? {
        filter:
          'drop-shadow(0 0 1.2px rgba(255,255,255,0.92)) drop-shadow(0 0 2px rgba(255,255,255,0.45))'
      }
    : needsLightBgDarken
    ? { filter: 'brightness(0.18) contrast(1.15)' }
    : undefined;

  return (
    <img
      src={activeSrc}
      alt={title || category}
      title={title || category}
      style={filterStyle}
      className={className}
      loading="lazy"
      onError={() => {
        if (idx + 1 < candidates.length) {
          setIdx((prev) => prev + 1);
        }
      }}
    />
  );
}

function getTournamentCardTheme(
  categoryTitle: string,
  sampleHome: string,
  sampleAway: string
): {
  bgImage: string;
  wrap: string;
  overlay: string;
  divider: string;
  rowHover: string;
  subBg: string;
  innerCard: string;
  muted: string;
  bgOpacity?: number;
  showWatermark?: boolean;
  hasCustomOverride?: boolean;
  customWrapStyle?: React.CSSProperties;
  customSubStyle?: React.CSSProperties;
  customBannerStyle?: React.CSSProperties;
  customConsoleStyle?: React.CSSProperties;
  customActionStyle?: React.CSSProperties;
} {
  const customTh = getCustomLeagueTheme(categoryTitle);
  if (customTh && (customTh.bgImageUrl || customTh.accentHex || customTh.bgBaseHex)) {
    const dyn = buildDynamicCardStylesFromHex(customTh.accentHex, customTh.bgBaseHex);
    const eliteFb = getEliteTheme(categoryTitle, sampleHome, sampleAway) as any;
    const resolvedBg = customTh.bgImageUrl
      ? `url('${customTh.bgImageUrl}')`
      : customTh.bgImageUrl === ''
      ? ''
      : eliteFb?.bgImg || '';

    return {
      bgImage: resolvedBg,
      wrap: 'relative rounded-xl border text-white overflow-hidden shadow-sm',
      overlay: 'bg-gradient-to-r from-black/55 via-black/25 to-black/50',
      divider: 'divide-white/15 border-white/20',
      rowHover: 'hover:brightness-110',
      subBg: 'bg-black/45',
      innerCard: 'bg-black/45 border-white/20 text-white',
      muted: 'text-slate-100/80',
      bgOpacity: typeof customTh.bgOpacity === 'number' ? customTh.bgOpacity : 0.42,
      showWatermark: customTh.showWatermark !== false,
      hasCustomOverride: true,
      customWrapStyle: dyn.wrapStyle,
      customSubStyle: dyn.subStyle,
      customBannerStyle: dyn.bannerStyle,
      customConsoleStyle: dyn.consoleStyle,
      customActionStyle: dyn.actionStyle
    };
  }

  const c = normKey(categoryTitle);

  if (c.includes('SAMPIYONLAR') || c.includes('CHAMPIONS')) {
    const elite = getEliteTheme('UEFA ŞAMPİYONLAR LİGİ', sampleHome, sampleAway) as any;
    const bgImage = elite?.bgImg || "url('/cl-bg.png')";
    return {
      bgImage,
      wrap: 'relative rounded-xl border border-indigo-400/45 bg-[#061038] text-white overflow-hidden shadow-sm',
      overlay: 'bg-gradient-to-r from-[#040a24]/55 via-[#071548]/30 to-[#040a24]/50',
      divider: 'divide-indigo-200/15 border-indigo-300/25',
      rowHover: 'hover:brightness-110',
      subBg: 'bg-[#03081c]/90',
      innerCard: 'bg-[#0a153d]/90 border-indigo-300/25 text-white',
      muted: 'text-indigo-100/80'
    };
  }

  // UEFA KONFERANS LİGİ: NET ORİJİNAL YEŞİL KART DESENİ
  if (c.includes('KONFERANS') || c.includes('CONFERENCE') || c.includes('UECL')) {
    const elite = getEliteTheme('UEFA KONFERANS LİGİ', sampleHome, sampleAway) as any;
    const rawBg = String(elite?.bgImg || '');
    const safeUeclBg =
      rawBg && !rawBg.toLowerCase().includes('uel') ? rawBg : '';
    return {
      bgImage: safeUeclBg,
      wrap: 'relative rounded-xl border border-[#4ade80]/45 bg-[#062912] text-white overflow-hidden shadow-sm',
      overlay: safeUeclBg
        ? 'bg-gradient-to-r from-[#031a0a]/45 via-[#062e14]/20 to-[#031a0a]/40'
        : 'bg-[radial-gradient(ellipse_at_right,_rgba(132,204,22,0.45)_0%,_rgba(21,128,61,0.55)_48%,_rgba(5,28,12,0.95)_100%)]',
      divider: 'divide-[#86efac]/20 border-[#4ade80]/30',
      rowHover: 'hover:brightness-110',
      subBg: 'bg-[#04180a]/90',
      innerCard: 'bg-[#092e14]/90 border-[#4ade80]/35 text-white',
      muted: 'text-[#dcfce7]/80'
    };
  }

  // UEFA AVRUPA LİGİ
  if (c.includes('AVRUPA LIGI') || c.includes('EUROPA')) {
    const elite = getEliteTheme('UEFA AVRUPA LİGİ', sampleHome, sampleAway) as any;
    return {
      bgImage: elite?.bgImg || '',
      wrap: 'relative rounded-xl border border-amber-500/40 bg-[#210f04] text-white overflow-hidden shadow-sm',
      overlay: 'bg-gradient-to-r from-[#170a02]/55 via-[#381905]/30 to-[#170a02]/50',
      divider: 'divide-amber-200/15 border-amber-400/25',
      rowHover: 'hover:brightness-110',
      subBg: 'bg-[#120803]/90',
      innerCard: 'bg-[#261206]/90 border-amber-400/25 text-white',
      muted: 'text-amber-100/80'
    };
  }

  const elite = getEliteTheme(categoryTitle, sampleHome, sampleAway) as any;
  const bgImage: string = elite?.bgImg || '';

  if (
    c.includes('LA LIGA') ||
    c.includes('LALIGA') ||
    c.includes('ISPANYA') ||
    c.includes('COPA DEL REY')
  ) {
    return {
      bgImage,
      wrap: 'relative rounded-xl border border-rose-500/40 bg-[#24080c] text-white overflow-hidden shadow-sm',
      overlay: 'bg-gradient-to-r from-[#170508]/55 via-[#380c12]/30 to-[#170508]/50',
      divider: 'divide-rose-200/15 border-rose-400/25',
      rowHover: 'hover:brightness-110',
      subBg: 'bg-[#140507]/90',
      innerCard: 'bg-[#2b0b10]/90 border-rose-400/25 text-white',
      muted: 'text-rose-100/80'
    };
  }

  if (
    c.includes('PREMIER') ||
    c.includes('INGILTERE') ||
    c.includes('FA CUP') ||
    c.includes('EFL')
  ) {
    return {
      bgImage,
      wrap: 'relative rounded-xl border border-purple-400/40 bg-[#20082b] text-white overflow-hidden shadow-sm',
      overlay: 'bg-gradient-to-r from-[#13041a]/55 via-[#2e0b3d]/30 to-[#13041a]/50',
      divider: 'divide-purple-200/15 border-purple-400/25',
      rowHover: 'hover:brightness-110',
      subBg: 'bg-[#120418]/90',
      innerCard: 'bg-[#260a33]/90 border-purple-400/25 text-white',
      muted: 'text-purple-100/80'
    };
  }

  if (c.includes('SERIE A') || c.includes('ITALYA') || c.includes('COPPA ITALIA')) {
    return {
      bgImage,
      wrap: 'relative rounded-xl border border-sky-400/40 bg-[#071d38] text-white overflow-hidden shadow-sm',
      overlay: 'bg-gradient-to-r from-[#041021]/55 via-[#09294f]/30 to-[#041021]/50',
      divider: 'divide-sky-200/15 border-sky-400/25',
      rowHover: 'hover:brightness-110',
      subBg: 'bg-[#040f1e]/90',
      innerCard: 'bg-[#082240]/90 border-sky-400/25 text-white',
      muted: 'text-sky-100/80'
    };
  }

  if (
    c.includes('BUNDESLIGA') ||
    c.includes('ALMANYA') ||
    c.includes('DFB') ||
    c.includes('POKAL')
  ) {
    return {
      bgImage,
      wrap: 'relative rounded-xl border border-red-500/40 bg-[#24080a] text-white overflow-hidden shadow-sm',
      overlay: 'bg-gradient-to-r from-[#140405]/55 via-[#360a0d]/30 to-[#140405]/50',
      divider: 'divide-red-200/15 border-red-400/25',
      rowHover: 'hover:brightness-110',
      subBg: 'bg-[#120405]/90',
      innerCard: 'bg-[#29090b]/90 border-red-400/25 text-white',
      muted: 'text-red-100/80'
    };
  }

  if (c.includes('LIGUE 1') || c.includes('FRANSA')) {
    return {
      bgImage,
      wrap: 'relative rounded-xl border border-blue-400/35 bg-[#08172e] text-white overflow-hidden shadow-sm',
      overlay: 'bg-gradient-to-r from-[#050d1c]/55 via-[#0c2242]/30 to-[#050d1c]/50',
      divider: 'divide-blue-200/15 border-blue-300/25',
      rowHover: 'hover:brightness-110',
      subBg: 'bg-[#050d1a]/90',
      innerCard: 'bg-[#0b1d38]/90 border-blue-300/25 text-white',
      muted: 'text-blue-100/80'
    };
  }

  if (
    c.includes('SUPER LIG') ||
    c.includes('1 LIG') ||
    c.includes('2 LIG') ||
    c.includes('3 LIG') ||
    c.includes('TFF') ||
    c.includes('ZIRAAT') ||
    c.includes('TURKIYE')
  ) {
    return {
      bgImage,
      wrap: 'relative rounded-xl border border-red-500/40 bg-[#24080d] text-white overflow-hidden shadow-sm',
      overlay: 'bg-gradient-to-r from-[#140407]/55 via-[#380b12]/30 to-[#140407]/50',
      divider: 'divide-red-200/15 border-red-400/25',
      rowHover: 'hover:brightness-110',
      subBg: 'bg-[#140508]/90',
      innerCard: 'bg-[#2b0910]/90 border-red-400/25 text-white',
      muted: 'text-red-100/80'
    };
  }

  return {
    bgImage,
    wrap: 'relative rounded-xl border border-slate-500/35 bg-[#171d26] text-white overflow-hidden shadow-sm',
    overlay: 'bg-gradient-to-r from-[#0f131a]/60 via-[#1d2532]/35 to-[#0f131a]/60',
    divider: 'divide-white/15 border-white/15',
    rowHover: 'hover:brightness-110',
    subBg: 'bg-[#0e1218]/90',
    innerCard: 'bg-[#1b222e]/90 border-white/15 text-white',
    muted: 'text-slate-200/80'
  };
}



function getDynamicMinuteText(lv: any, currentNowMs: number): string {
  if (!lv) return '1';
  const st = String(lv.status || '');
  if (st === 'HT') return 'İY';
  if (st === 'WAITING_APPROVAL') return '90+';

  const rawEl =
    typeof lv.elapsed === 'object' && lv.elapsed !== null ? lv.elapsed.elapsed : lv.elapsed;
  const baseMin = parseInt(String(rawEl ?? ''), 10);
  if (isNaN(baseMin) || baseMin <= 0) return '1';

  if (st === 'LIVE' && lv.updated_at) {
    const parts = String(lv.updated_at).split(':');
    if (parts.length >= 2) {
      const upDate = new Date(currentNowMs);
      upDate.setHours(
        parseInt(parts[0], 10),
        parseInt(parts[1], 10),
        parseInt(parts[2] || '0', 10),
        0
      );
      let diffMs = currentNowMs - upDate.getTime();
      if (diffMs < -43_200_000) diffMs += 86_400_000;
      const addMins = Math.min(8, Math.floor(Math.max(0, diffMs) / 60_000));
      const total = baseMin + addMins;
      return total > 90 ? '90+' : String(total);
    }
  }
  return baseMin > 90 ? '90+' : String(baseMin);
}

// ÖZEL ROZET GÖRSELLERİ:
// Kendi PNG/SVG rozetlerini (public/logos/ içine atıp) buradaki tırnakların içine yazarsan otomatik onu gösterir.
// Boş ('') bırakılanlar hazır rozeti kullanır; MASTER boş kaldığında altın çelenkli yuvarlak M rozeti çalışır.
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

type VipLeagueKey = BaseVipLeagueKey | 'UEFA_MASTER' | 'ALL_LEADERS' | 'BONUS_ONLY';

interface VipLeagueMeta {
  key: Exclude<VipLeagueKey, 'ALL_LEADERS' | 'BONUS_ONLY'>;
  group: 'UEFA' | 'DOMESTIC';
  shortLabel: string;
  frameLabel: string;
  fullTitle: string;
  logoCategory: string;
  activeChipCls: string;
}

const VIP_LEAGUES_META: VipLeagueMeta[] = [
  {
    key: 'UEFA_MASTER',
    group: 'UEFA',
    shortLabel: 'UEFA Master',
    frameLabel: 'UEFA MASTER',
    fullTitle: 'UEFA Master (ŞL + AL + KL + UL)',
    logoCategory: 'UEFA Champions League',
    activeChipCls: 'bg-amber-500 text-slate-950 border-amber-400'
  },
  {
    key: 'UCL',
    group: 'UEFA',
    shortLabel: 'Şampiyonlar Ligi',
    frameLabel: 'ŞAMP. LİGİ',
    fullTitle: 'UEFA Şampiyonlar Ligi Puan Durumu',
    logoCategory: 'UEFA Champions League',
    activeChipCls: 'bg-indigo-600 text-white border-indigo-400'
  },
  {
    key: 'UEL',
    group: 'UEFA',
    shortLabel: 'Avrupa Ligi',
    frameLabel: 'AVRUPA LİGİ',
    fullTitle: 'UEFA Avrupa Ligi Puan Durumu',
    logoCategory: 'UEFA Europa League',
    activeChipCls: 'bg-orange-500 text-slate-950 border-orange-300'
  },
  {
    key: 'UECL',
    group: 'UEFA',
    shortLabel: 'Konferans Ligi',
    frameLabel: 'KONFERANS',
    fullTitle: 'UEFA Konferans Ligi Puan Durumu',
    logoCategory: 'UEFA Conference League',
    activeChipCls: 'bg-[#00985f] text-white border-[#34d399]'
  },
  {
    key: 'UNL',
    group: 'UEFA',
    shortLabel: 'Uluslar Ligi',
    frameLabel: 'ULUSLAR LİGİ',
    fullTitle: 'UEFA Uluslar Ligi Puan Durumu',
    logoCategory: 'UEFA Nations League',
    activeChipCls: 'bg-cyan-500 text-slate-950 border-cyan-300'
  },
  {
    key: 'SUPERLIG',
    group: 'DOMESTIC',
    shortLabel: 'Süper Lig',
    frameLabel: 'SÜPER LİG',
    fullTitle: 'Trendyol Süper Lig Puan Durumu',
    logoCategory: 'Trendyol Süper Lig',
    activeChipCls: 'bg-rose-600 text-white border-rose-400'
  },
  {
    key: 'TFF1LIG',
    group: 'DOMESTIC',
    shortLabel: 'TFF 1. Lig',
    frameLabel: 'TFF 1. LİG',
    fullTitle: 'Trendyol 1. Lig Puan Durumu',
    logoCategory: 'Trendyol 1. Lig',
    activeChipCls: 'bg-amber-500 text-slate-950 border-amber-300'
  },
  {
    key: 'ZTK',
    group: 'DOMESTIC',
    shortLabel: 'Türkiye Kupası',
    frameLabel: 'TÜRKİYE KUP.',
    fullTitle: 'Ziraat Türkiye Kupası Puan Durumu',
    logoCategory: 'Ziraat Türkiye Kupası',
    activeChipCls: 'bg-red-600 text-white border-amber-300'
  },
  {
    key: 'EPL',
    group: 'DOMESTIC',
    shortLabel: 'Premier Lig',
    frameLabel: 'PREMIER LİG',
    fullTitle: 'İngiltere Premier League Puan Durumu',
    logoCategory: 'Premier League',
    activeChipCls: 'bg-emerald-600 text-white border-emerald-300'
  },
  {
    key: 'LALIGA',
    group: 'DOMESTIC',
    shortLabel: 'LaLiga',
    frameLabel: 'LA LIGA',
    fullTitle: 'İspanya LaLiga Puan Durumu',
    logoCategory: 'LaLiga',
    activeChipCls: 'bg-orange-600 text-white border-orange-300'
  },
  {
    key: 'SERIEA',
    group: 'DOMESTIC',
    shortLabel: 'Serie A',
    frameLabel: 'SERIE A',
    fullTitle: 'İtalya Serie A Puan Durumu',
    logoCategory: 'Serie A',
    activeChipCls: 'bg-sky-600 text-white border-sky-300'
  },
  {
    key: 'BUNDESLIGA',
    group: 'DOMESTIC',
    shortLabel: 'Bundesliga',
    frameLabel: 'BUNDESLIGA',
    fullTitle: 'Almanya Bundesliga Puan Durumu',
    logoCategory: 'Bundesliga',
    activeChipCls: 'bg-red-600 text-white border-red-300'
  },
  {
    key: 'LIGUE1',
    group: 'DOMESTIC',
    shortLabel: 'Ligue 1',
    frameLabel: 'LIGUE 1',
    fullTitle: 'Fransa Ligue 1 Puan Durumu',
    logoCategory: 'Ligue 1',
    activeChipCls: 'bg-blue-700 text-white border-lime-300'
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

const normalizeVipTr = (s?: string | null) =>
  String(s || '')
    .replace(/(🏆|🇹🇷)+/g, '')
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

const CLUB_PATTERNS_BY_LEAGUE: Record<DomesticClubLeagueKey, RegExp[]> = {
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

const UEFA_NATIONAL_TEAMS_EXACT = new Set([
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

const isTeamInDomesticLeague = (league: DomesticClubLeagueKey, rawTeam?: string | null) => {
  const norm = normalizeVipTr(rawTeam);
  if (!norm) return false;
  return CLUB_PATTERNS_BY_LEAGUE[league].some((rx) => rx.test(norm));
};

const classifyVipLeagueMatch = (
  category?: string | null,
  homeTeam?: string | null,
  awayTeam?: string | null,
  poolType?: string | null
): BaseVipLeagueKey | null => {
  const cat = normalizeVipTr(category);
  const hNorm = normalizeVipTr(homeTeam);
  const aNorm = normalizeVipTr(awayTeam);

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

  if (UEFA_NATIONAL_TEAMS_EXACT.has(hNorm) && UEFA_NATIONAL_TEAMS_EXACT.has(aNorm)) {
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

    const euroCheckOrder: DomesticClubLeagueKey[] = ['EPL', 'LALIGA', 'SERIEA', 'BUNDESLIGA', 'LIGUE1'];
    for (const lg of euroCheckOrder) {
      if (isTeamInDomesticLeague(lg, homeTeam) && isTeamInDomesticLeague(lg, awayTeam)) {
        return lg;
      }
    }
  }

  return null;
};

const VIP_DEFAULT_LEAGUE_TITLE: Record<BaseVipLeagueKey, string> = {
  EPL: 'Premier League',
  LALIGA: 'LaLiga',
  SERIEA: 'Serie A',
  BUNDESLIGA: 'Bundesliga',
  LIGUE1: 'Ligue 1',
  SUPERLIG: 'Trendyol Süper Lig',
  TFF1LIG: 'Trendyol 1. Lig',
  ZTK: 'Ziraat Türkiye Kupası',
  UCL: 'UEFA Champions League',
  UEL: 'UEFA Europa League',
  UECL: 'UEFA Conference League',
  UNL: 'UEFA Nations League'
};

const STANDINGS_BADGE_IMAGES = {
  FIFA: '',   // Örn: '/logos/fifa.png'
  TFF: '',    // Örn: '/logos/tff.png'
  UEFA: '',   // Örn: '/logos/uefa.png'
  SKOR: '',   // Örn: '/logos/top.png'
  BONUS: '',  // Örn: '/logos/bonus.png'
  MASTER: ''  // Boş bırakılırsa altın çelenkli yuvarlak M rozeti kalır
};

function FifaBadgeIcon({
  className = 'w-[25px] h-[13px] sm:w-[32px] sm:h-[16px]'
}: {
  className?: string;
}) {
  if (STANDINGS_BADGE_IMAGES.FIFA) {
    return (
      <img
        src={STANDINGS_BADGE_IMAGES.FIFA}
        alt="FIFA"
        className={`${className} object-contain inline-block shrink-0 drop-shadow-xs`}
      />
    );
  }
  const fifaPaths = (
    <>
      {/* F */}
      <path d="M4,4 H39 L36,14.5 H16.5 V20.5 H33.5 L30.5,30.5 H16.5 V42 H4 Z" />
      {/* I */}
      <path d="M43.5,4 H56.5 V42 H43.5 Z" />
      {/* F */}
      <path d="M63.5,4 H98.5 L95.5,14.5 H76 V20.5 H93 L90,30.5 H76 V42 H63.5 Z" />
      {/* A */}
      <path
        fillRule="evenodd"
        d="M108.5,4 H123.5 L136.5,42 H123.2 L121,34.5 H110.8 L108.6,42 H95.8 Z M115.9,14.2 L113,25.2 H118.8 Z"
      />
    </>
  );

  return (
    <svg
      viewBox="0 0 140 46"
      className={`${className} inline-block shrink-0 overflow-visible`}
      aria-label="FIFA"
    >
      {/* Koyu ve açık zeminde net okunurluk için ince beyaz kontur katmanı */}
      <g
        fill="#FFFFFF"
        stroke="#FFFFFF"
        strokeWidth="4.2"
        strokeLinejoin="round"
        opacity="0.92"
      >
        {fifaPaths}
      </g>
      {/* Resmi Koyu Mavi FIFA Dolgusu */}
      <g fill="#0634A0">{fifaPaths}</g>
    </svg>
  );
}

function TffBadgeIcon({
  className = 'w-[21px] h-[24px] sm:w-[24px] sm:h-[27px]'
}: {
  className?: string;
}) {
  const gid = useId().replace(/:/g, '');
  if (STANDINGS_BADGE_IMAGES.TFF) {
    return (
      <img
        src={STANDINGS_BADGE_IMAGES.TFF}
        alt="TFF"
        className={`${className} object-contain inline-block shrink-0 drop-shadow-xs`}
      />
    );
  }

  const shieldPath =
    'M40,7.2 C33,7.2 26.2,5.3 20.2,2.4 L4.6,18.4 C3.2,37.2 7.6,56.2 18.8,71.8 C25.8,81.4 33.6,87.2 40,90.2 C46.4,87.2 54.2,81.4 61.2,71.8 C72.4,56.2 76.8,37.2 75.4,18.4 L59.8,2.4 C53.8,5.3 47,7.2 40,7.2 Z';

  return (
    <svg
      viewBox="0 0 80 93"
      className={`${className} inline-block shrink-0 drop-shadow-xs overflow-visible`}
      aria-label="TFF"
    >
      <defs>
        <clipPath id={`tffShieldClip-${gid}`}>
          <path d={shieldPath} />
        </clipPath>
        <clipPath id={`tffBallClip-${gid}`}>
          <circle cx="39.5" cy="66.2" r="14.6" />
        </clipPath>
      </defs>

      {/* Dış İnce Beyaz Koruma Konturu (Koyu Tema Netliği İçin) */}
      <path
        d={shieldPath}
        fill="#FFFFFF"
        stroke="#FFFFFF"
        strokeWidth="3.4"
        strokeLinejoin="round"
      />

      {/* Kalkan İçi: Üst Sol Kırmızı Ay-Yıldız + Alt Sağ Beyaz 1923 & Kırmızı-Beyaz Top */}
      <g clipPath={`url(#tffShieldClip-${gid})`}>
        <rect x="0" y="0" width="80" height="93" fill="#FFFFFF" />
        {/* Çapraz Kırmızı Üst Bölge */}
        <polygon points="0,0 80,0 80,19.5 7.5,60.5 0,60.5" fill="#E30A17" />

        {/* Beyaz Ay-Yıldız */}
        <circle cx="26.5" cy="27.2" r="13.6" fill="#FFFFFF" />
        <circle cx="30.8" cy="25.6" r="10.8" fill="#E30A17" />
        <polygon
          points="41.5,14.5 43.2,19.1 48.1,19.3 44.2,22.2 45.6,26.8 41.5,24.1 37.4,26.8 38.8,22.2 34.9,19.3 39.8,19.1"
          fill="#FFFFFF"
          transform="rotate(-14 41.5 20.8)"
        />

        {/* Çapraz Kırmızı 1923 Yazısı */}
        <text
          x="57.5"
          y="42.5"
          textAnchor="middle"
          fill="#E30A17"
          fontSize="13.8"
          fontWeight="900"
          fontFamily="Georgia, 'Times New Roman', serif"
          transform="rotate(-30 57.5 42.5)"
          letterSpacing="0.4"
        >
          1923
        </text>

        {/* Alt Merkez Kırmızı-Beyaz Futbol Topu */}
        <g clipPath={`url(#tffBallClip-${gid})`}>
          <circle cx="39.5" cy="66.2" r="14.6" fill="#FFFFFF" />
          <g stroke="#E30A17" strokeWidth="1.05" fill="none">
            <line x1="39.5" y1="61.2" x2="39.5" y2="54.8" />
            <line x1="44.3" y1="64.6" x2="50.4" y2="62.6" />
            <line x1="42.5" y1="70.4" x2="46.4" y2="75.8" />
            <line x1="36.5" y1="70.4" x2="32.6" y2="75.8" />
            <line x1="34.7" y1="64.6" x2="28.6" y2="62.6" />
            <circle cx="39.5" cy="66.2" r="10.8" strokeOpacity="0.45" />
          </g>
          {/* Merkez Kırmızı Beşgen */}
          <polygon
            points="39.5,61.0 44.5,64.6 42.6,70.5 36.4,70.5 34.5,64.6"
            fill="#E30A17"
          />
          {/* Kenar Kırmızı Beşgenler */}
          <polygon points="39.5,55.0 35.2,51.6 43.8,51.6" fill="#E30A17" />
          <polygon points="50.2,62.6 53.8,58.5 54.5,66.4" fill="#E30A17" />
          <polygon points="46.3,75.6 51.4,75.4 47.4,80.6" fill="#E30A17" />
          <polygon points="32.7,75.6 27.6,75.4 31.6,80.6" fill="#E30A17" />
          <polygon points="28.8,62.6 25.2,58.5 24.5,66.4" fill="#E30A17" />
        </g>
        <circle
          cx="39.5"
          cy="66.2"
          r="14.6"
          fill="none"
          stroke="#E30A17"
          strokeWidth="1.25"
        />
      </g>

      {/* Resmi Kırmızı Kalkan Çerçevesi */}
      <path
        d={shieldPath}
        fill="none"
        stroke="#E30A17"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function UefaOfficialLogo({
  className = 'w-[22px] h-[22px] sm:w-[25px] sm:h-[25px]'
}: {
  className?: string;
}) {
  const gid = useId().replace(/:/g, '');
  if (STANDINGS_BADGE_IMAGES.UEFA) {
    return (
      <img
        src={STANDINGS_BADGE_IMAGES.UEFA}
        alt="UEFA"
        className={`${className} object-contain inline-block shrink-0 drop-shadow-xs`}
      />
    );
  }

  // Mavi Küre İçindeki Noktalı Avrupa Haritası Koordinatları
  const europeDots: Array<[number, number]> = [
    // İskandinavya
    [48, 39], [51, 39], [54, 40], [47, 42], [50, 42], [53, 42], [49, 45], [52, 45], [55, 44],
    // Britanya & İrlanda
    [36, 48], [39, 48], [35, 51], [38, 51], [40, 52],
    // Batı & Orta Avrupa
    [41, 55], [44, 54], [47, 53], [50, 52], [53, 52], [56, 51],
    [39, 58], [42, 58], [45, 57], [48, 56], [51, 56], [54, 55], [57, 55],
    // İber Yarımadası
    [33, 62], [36, 62], [39, 61], [33, 65], [36, 65],
    // İtalya, Balkanlar & Türkiye
    [45, 61], [48, 60], [51, 60], [54, 59], [57, 59], [60, 58], [63, 58], [66, 58],
    [47, 64], [49, 67], [52, 64], [54, 67], [57, 63], [60, 63], [63, 63], [66, 63], [69, 62],
    // Doğu Avrupa
    [59, 47], [62, 47], [65, 48], [59, 51], [62, 51], [65, 52], [68, 52], [62, 55], [65, 55], [69, 56]
  ];

  return (
    <svg
      viewBox="0 0 100 100"
      className={`${className} inline-block shrink-0 drop-shadow-xs`}
      aria-label="UEFA"
    >
      <defs>
        <linearGradient id={`uefaGoldRim-${gid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#C89B14" />
          <stop offset="50%" stopColor="#A67C00" />
          <stop offset="100%" stopColor="#856200" />
        </linearGradient>
        <clipPath id={`uefaGlobeClip-${gid}`}>
          <circle cx="50" cy="56.5" r="22.4" />
        </clipPath>
      </defs>

      {/* Altın Dış Çember */}
      <circle cx="50" cy="50" r="48.5" fill={`url(#uefaGoldRim-${gid})`} />

      {/* Ana Kırmızı Kuşak */}
      <circle cx="50" cy="50" r="44.2" fill="#EE1C25" />

      {/* Üst Kırmızı Yay Üzerindeki Resmi Kavisli Beyaz U E F A Harfleri */}
      <g
        fill="#FFFFFF"
        fontFamily="Arial Black, Impact, system-ui, sans-serif"
        fontWeight="900"
        fontSize="17.5"
        textAnchor="middle"
      >
        <text x="50" y="24.5" transform="rotate(-37 50 56.5)">
          U
        </text>
        <text x="50" y="23.8" transform="rotate(-12.5 50 56.5)">
          E
        </text>
        <text x="50" y="23.8" transform="rotate(12.5 50 56.5)">
          F
        </text>
        <text x="50" y="24.5" transform="rotate(37 50 56.5)">
          A
        </text>
      </g>

      {/* İç Küre Halkaları (Beyaz + Altın + Beyaz Çerçeve) */}
      <circle cx="50" cy="56.5" r="26.8" fill="#FFFFFF" />
      <circle cx="50" cy="56.5" r="25.5" fill={`url(#uefaGoldRim-${gid})`} />
      <circle cx="50" cy="56.5" r="23.6" fill="#FFFFFF" />

      {/* Koyu Mavi Avrupa Haritası Küresi */}
      <circle cx="50" cy="56.5" r="22.6" fill="#003580" />
      <g clipPath={`url(#uefaGlobeClip-${gid})`} fill="#FFFFFF">
        {europeDots.map(([dx, dy], idx) => (
          <circle key={idx} cx={dx} cy={dy} r="1.25" />
        ))}
      </g>
    </svg>
  );
}

function FootballScoreIcon({ className = 'w-[20px] h-[20px] sm:w-[23px] sm:h-[23px]' }: { className?: string }) {
  const gid = useId().replace(/:/g, '');
  if (STANDINGS_BADGE_IMAGES.SKOR) {
    return (
      <img
        src={STANDINGS_BADGE_IMAGES.SKOR}
        alt="Skor"
        className={`${className} object-contain inline-block shrink-0 drop-shadow-sm`}
      />
    );
  }
  return (
    <svg viewBox="0 0 36 36" className={`${className} inline-block shrink-0 drop-shadow-sm`}>
      <defs>
        <radialGradient id={`realBall-${gid}`} cx="34%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="58%" stopColor="#F8FAFC" />
          <stop offset="84%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#94A3B8" />
        </radialGradient>
        <clipPath id={`ballClip-${gid}`}>
          <circle cx="18" cy="18" r="15.4" />
        </clipPath>
      </defs>

      {/* 3B Küre Gövdesi */}
      <circle cx="18" cy="18" r="15.5" fill={`url(#realBall-${gid})`} />

      {/* Küre İçine Tam Oturan Klasik 32 Panelli Telstar Beşgen & Altıgen Dikişleri */}
      <g clipPath={`url(#ballClip-${gid})`}>
        {/* Altıgen Dikiş Ağları */}
        <g stroke="#334155" strokeWidth="1.15" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18,12.7 L18,5.8" />
          <path d="M23.1,16.4 L29.6,14.2" />
          <path d="M21.2,22.5 L25.3,28.1" />
          <path d="M14.8,22.5 L10.7,28.1" />
          <path d="M12.9,16.4 L6.4,14.2" />
          <path d="M13.3,2.4 Q8.2,5.4 4.2,10.2" />
          <path d="M22.7,2.4 Q27.8,5.4 31.8,10.2" />
          <path d="M33.2,19.6 Q32.6,24.2 30.6,28.0" />
          <path d="M21.6,33.0 Q18.0,34.0 14.4,33.0" />
          <path d="M5.4,28.0 Q3.4,24.2 2.8,19.6" />
        </g>

        {/* Merkez Siyah Beşgen */}
        <polygon
          points="18,12.6 23.2,16.4 21.2,22.6 14.8,22.6 12.8,16.4"
          fill="#0F172A"
          stroke="#0F172A"
          strokeWidth="0.6"
          strokeLinejoin="round"
        />

        {/* Küre Kenarına Sarılan 5 Dış Siyah Beşgen */}
        <polygon points="18,5.9 13.1,2.3 14.8,-1.5 21.2,-1.5 22.9,2.3" fill="#0F172A" />
        <polygon points="29.5,14.2 31.9,9.6 36.8,12.4 35.8,19.3 33.1,19.8" fill="#0F172A" />
        <polygon points="25.2,28.0 30.8,27.8 32.2,33.5 24.8,36.4 21.5,33.0" fill="#0F172A" />
        <polygon points="10.8,28.0 14.5,33.0 11.2,36.4 3.8,33.5 5.2,27.8" fill="#0F172A" />
        <polygon points="6.5,14.2 2.9,19.8 0.2,19.3 -0.8,12.4 4.1,9.6" fill="#0F172A" />

        {/* Üst Sol 3B Parlama Efekti */}
        <ellipse
          cx="12.5"
          cy="9.5"
          rx="5.5"
          ry="2.8"
          transform="rotate(-28 12.5 9.5)"
          fill="#FFFFFF"
          opacity="0.32"
        />
      </g>

      {/* Dış Çember Konturu */}
      <circle cx="18" cy="18" r="15.5" fill="none" stroke="#0F172A" strokeWidth="1.55" />
    </svg>
  );
}

function BonusCoinIcon({ className = 'w-[21px] h-[21px] sm:w-[24px] sm:h-[24px]' }: { className?: string }) {
  const gid = useId().replace(/:/g, '');
  if (STANDINGS_BADGE_IMAGES.BONUS) {
    return (
      <img
        src={STANDINGS_BADGE_IMAGES.BONUS}
        alt="Bonus"
        className={`${className} object-contain inline-block shrink-0 drop-shadow-sm`}
      />
    );
  }
  return (
    <svg viewBox="0 0 36 36" className={`${className} inline-block shrink-0 drop-shadow-sm`}>
      <defs>
        <linearGradient id={`coinBg-${gid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="50%" stopColor="#059669" />
          <stop offset="100%" stopColor="#065F46" />
        </linearGradient>
      </defs>
      <circle cx="18" cy="18" r="16" fill={`url(#coinBg-${gid})`} stroke="#064E3B" strokeWidth="1.8" />
      <circle
        cx="18"
        cy="18"
        r="12.6"
        fill="none"
        stroke="#A7F3D0"
        strokeWidth="1.3"
        strokeDasharray="2.6 1.8"
      />
      <text
        x="18"
        y="23.4"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="15.5"
        fontWeight="900"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        B
      </text>
    </svg>
  );
}

function MasterLaurelIcon({ className = 'w-[24px] h-[24px] sm:w-[27px] sm:h-[27px]' }: { className?: string }) {
  const gid = useId().replace(/:/g, '');
  if (STANDINGS_BADGE_IMAGES.MASTER) {
    return (
      <img
        src={STANDINGS_BADGE_IMAGES.MASTER}
        alt="Master"
        className={`${className} object-contain inline-block shrink-0 drop-shadow-sm`}
      />
    );
  }
  return (
    <svg viewBox="0 0 40 40" className={`${className} inline-block shrink-0 drop-shadow-sm`}>
      <defs>
        <linearGradient id={`laurelGold-${gid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="18.2" fill="#111827" stroke={`url(#laurelGold-${gid})`} strokeWidth="1.8" />
      <path
        d="M17.5 33.2 C10.2 30.8 6.8 24.4 7.6 16.4 C8.1 12.2 10.4 8.8 13.6 6.8"
        fill="none"
        stroke={`url(#laurelGold-${gid})`}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M22.5 33.2 C29.8 30.8 33.2 24.4 32.4 16.4 C31.9 12.2 29.6 8.8 26.4 6.8"
        fill="none"
        stroke={`url(#laurelGold-${gid})`}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M7.2 21.5 L10.6 19.2 M7.5 16.2 L11.1 14.8 M9.4 11.4 L12.8 11.0 M9.6 26.5 L12.8 24.4"
        stroke={`url(#laurelGold-${gid})`}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M32.8 21.5 L29.4 19.2 M32.5 16.2 L28.9 14.8 M30.6 11.4 L27.2 11.0 M30.4 26.5 L27.2 24.4"
        stroke={`url(#laurelGold-${gid})`}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M16.2 33.8 L20 31.8 L23.8 33.8"
        fill="none"
        stroke={`url(#laurelGold-${gid})`}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <polygon points="20,4.5 21.1,6.9 23.6,7.1 21.7,8.7 22.3,11.1 20,9.8 17.7,11.1 18.3,8.7 16.4,7.1 18.9,6.9" fill="#FDE047" />
      <text
        x="20"
        y="25.5"
        textAnchor="middle"
        fill={`url(#laurelGold-${gid})`}
        fontSize="14.2"
        fontWeight="900"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        M
      </text>
    </svg>
  );
}



function CorporateChampionBadge({ name }: { name: string }) {
  const gradId = useId().replace(/:/g, '');
  const info = OFFICIAL_CHAMPIONS[normKey(name)];
  if (!info || info.stars <= 0) return null;

  const { stars, reigning } = info;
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
      className="inline-flex items-center justify-center shrink-0 select-none w-[20px] h-[20px] sm:w-[22px] sm:h-[22px]"
      title={reigning ? `${stars} Şampiyonluk • Son Şampiyon` : `${stars} Şampiyonluk`}
    >
      <svg viewBox="0 0 64 68" className="w-full h-full overflow-visible block">
        <defs>
          <linearGradient id={`fmGoldCup-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="45%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#CA8A04" />
          </linearGradient>
          <linearGradient id={`fmGoldStar-${gradId}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="55%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>

        {stars === 1 ? (
          <polygon
            points={makeStarPoints(32, 9, 8.3, 3.6)}
            fill={`url(#fmGoldStar-${gradId})`}
            stroke="#92400E"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        ) : (
          <>
            <polygon
              points={makeStarPoints(22, 9.5, 7.6, 3.3)}
              fill={`url(#fmGoldStar-${gradId})`}
              stroke="#92400E"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <polygon
              points={makeStarPoints(42, 9.5, 7.6, 3.3)}
              fill={`url(#fmGoldStar-${gradId})`}
              stroke="#92400E"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </>
        )}

        <path
          d="M17 24 H8.5 C6.5 24 5.5 25.5 6 28 C7.2 35.5 11.5 40.5 19.5 42"
          fill="none"
          stroke={`url(#fmGoldCup-${gradId})`}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M47 24 H55.5 C57.5 24 58.5 25.5 58 28 C56.8 35.5 52.5 40.5 44.5 42"
          fill="none"
          stroke={`url(#fmGoldCup-${gradId})`}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M15 20 H49 L46 39 C44.5 48.5 38.8 53 32 53 C25.2 53 19.5 48.5 18 39 Z"
          fill={`url(#fmGoldCup-${gradId})`}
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
          fill={`url(#fmGoldCup-${gradId})`}
          stroke="#854D0E"
          strokeWidth="1.4"
        />
        <rect
          x="20"
          y="59.5"
          width="24"
          height="5.5"
          rx="2.5"
          fill={`url(#fmGoldCup-${gradId})`}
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
}

export default function FotmobShellTestPage() {
  const [session, setSession] = useState<PortalSession | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(false);

  // Alt Menü Sekmesi
  const [bottomTab, setBottomTab] = useState<BottomNavTab>('MACLAR');

  // Görünüm, Ölçek (+/-) ve Yazı Modları
  const [visualMode, setVisualMode] = useState<VisualMode>('etml-classic');
  const [nameCaseMode, setNameCaseMode] = useState<NameCaseMode>('corporate');
  const [uiScaleStep, setUiScaleStep] = useState<number>(0);

  useEffect(() => {
    const savedStep = Number(localStorage.getItem('etml_corp_scale_step') || '0');
    if (!Number.isNaN(savedStep) && savedStep >= -2 && savedStep <= 3) {
      setUiScaleStep(savedStep);
    }
  }, []);

  const changeUiScaleStep = (nextStep: number) => {
    const clamped = Math.max(-2, Math.min(3, nextStep));
    setUiScaleStep(clamped);
    localStorage.setItem('etml_corp_scale_step', String(clamped));
  };

  const uiZoomValue = useMemo(() => {
    const scaleMap: Record<number, number> = {
      [-2]: 0.9,
      [-1]: 0.95,
      0: 1,
      1: 1.06,
      2: 1.12,
      3: 1.18
    };
    return scaleMap[uiScaleStep] || 1;
  }, [uiScaleStep]);
  const [isQuickMenuOpen, setIsQuickMenuOpen] = useState<boolean>(false);
  const quickMenuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isQuickMenuOpen) return;
    const handleOutsideClick = (ev: MouseEvent) => {
      if (quickMenuWrapRef.current && !quickMenuWrapRef.current.contains(ev.target as Node)) {
        setIsQuickMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isQuickMenuOpen]);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [globalSearch, setGlobalSearch] = useState<string>('');
  const [matchViewMode, setMatchViewMode] = useState<'ALL' | 'LIVE_FIRST' | 'ONLY_LIVE'>('ALL');

  const updateMatchViewMode = (nextMode: 'ALL' | 'LIVE_FIRST' | 'ONLY_LIVE') => {
    setMatchViewMode(nextMode);
    try {
      localStorage.setItem('etml_corp_match_view_mode', nextMode);
      if (nextMode === 'ALL' || nextMode === 'LIVE_FIRST') {
        localStorage.setItem('etml_corp_base_view_mode', nextMode);
      }
    } catch {}
  };
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [soundOnlyFavorites, setSoundOnlyFavorites] = useState<boolean>(false);
  const [favoriteMatchUids, setFavoriteMatchUids] = useState<Record<string, boolean>>({});

  const toggleFavoriteMatch = (uidStr: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setFavoriteMatchUids((prev) => {
      const next = { ...prev };
      if (next[uidStr]) delete next[uidStr];
      else next[uidStr] = true;
      try {
        localStorage.setItem('etml_fav_matches_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Veri Hafızaları
  const [loading, setLoading] = useState<boolean>(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isAutoRadarMode, setIsAutoRadarMode] = useState<boolean>(true);
  const [accountsMap, setAccountsMap] = useState<
    Record<string, { name: string; favTeam: string }>
  >({});
  const playerTableLookupRef = useRef<Record<string, { col: string; val: any }>>({});
  const trackedMatchIdsRef = useRef<number[]>([]);

  const [summaryRows, setSummaryRows] = useState<SummaryRow[]>([]);
  const [bulletinMatches, setBulletinMatches] = useState<BulletinMatch[]>([]);
  const [allSeasonWeeks, setAllSeasonWeeks] = useState<number[]>([]);
  const [liveMap, setLiveMap] = useState<Record<string, any>>({});
  const [officialMatchMap, setOfficialMatchMap] = useState<Record<string, any>>({});
  const [predictionsMap, setPredictionsMap] = useState<Record<string, string>>({});
  const [predBarajMap, setPredBarajMap] = useState<Record<string, boolean>>({});
  const [barajMetaMap, setBarajMetaMap] = useState<Record<string, PlayerBarajMeta>>({});
  const [historicalSplitMap, setHistoricalSplitMap] = useState<
    Record<string, { dfoSkor: number; tffSkor: number }>
  >({});
  const [pastPredCountMap, setPastPredCountMap] = useState<Record<string, number>>({});
  const [firstRecentWeek, setFirstRecentWeek] = useState<number>(9999);
  const [predStatsReady, setPredStatsReady] = useState<boolean>(false);

  // Maçlar & Tahmin Sekmesi Durumları
  const [selectedDateStr, setSelectedDateStr] = useState<string>('');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [expandedMatchUid, setExpandedMatchUid] = useState<string | null>(null);
  const [openPossibleMap, setOpenPossibleMap] = useState<Record<string, boolean>>({});
  const [showEliminatedMap, setShowEliminatedMap] = useState<Record<string, boolean>>({});
  const [activePredWeek, setActivePredWeek] = useState<number>(57);
  const [predFilterMode, setPredFilterMode] = useState<'ALL' | 'UNFILLED' | 'FILLED'>('ALL');
  const [expandedPredCards, setExpandedPredCards] = useState<Record<string, boolean>>({});
  const pendingJumpMatchUidRef = useRef<string | null>(null);

  useEffect(() => {
    if (pendingJumpMatchUidRef.current) {
      const targetUid = pendingJumpMatchUidRef.current;
      setExpandedPredCards({ [targetUid]: true });
      return;
    }
    setExpandedPredCards({});
  }, [activePredWeek]);

  useEffect(() => {
    if (bottomTab !== 'TAHMIN' || !pendingJumpMatchUidRef.current) return;
    const targetUid = pendingJumpMatchUidRef.current;
    if (!expandedPredCards[targetUid]) {
      setExpandedPredCards({ [targetUid]: true });
      return;
    }
    const timer = setTimeout(() => {
      const el = document.getElementById(`pred-card-anchor-${targetUid}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      pendingJumpMatchUidRef.current = null;
    }, 80);
    return () => clearTimeout(timer);
  }, [bottomTab, activePredWeek, expandedPredCards]);
  const [liveBulletinWeek, setLiveBulletinWeek] = useState<number>(57);
  const [liveWeekExtMatches, setLiveWeekExtMatches] = useState<any[]>([]);
  const [liveWeekExtLoading, setLiveWeekExtLoading] = useState<boolean>(false);
  const userPickedLiveWeekRef = useRef<boolean>(false);
  const [savingPredKey, setSavingPredKey] = useState<string | null>(null);

  // Puanlar & Arşiv Sekmesi Durumları (Genel / Bülten / Haftalık Puan / Maç Arşivi)
  const [standingsScope, setStandingsScope] = useState<StandingsScope>('GENEL');
  const [categoryTab, setCategoryTab] = useState<ScoreCategoryTab>('MASTER');
  const [skorSubTab, setSkorSubTab] = useState<'M' | 'DFO' | 'TFF'>('M');
  const [archiveWeek, setArchiveWeek] = useState<number>(58);
  const [archiveWeekMatches, setArchiveWeekMatches] = useState<any[]>([]);
  const [archiveLoading, setArchiveLoading] = useState<boolean>(false);
  const [standingsSearch, setStandingsSearch] = useState<string>('');
  const [allFinOfficialRows, setAllFinOfficialRows] = useState<any[]>([]);
  const [allOfficialWeeksMeta, setAllOfficialWeeksMeta] = useState<any[]>([]);
  const [archiveFullCards, setArchiveFullCards] = useState<any[]>([]);
  const [archiveCardsLoading, setArchiveCardsLoading] = useState<boolean>(false);
  const [archivePoolFilter, setArchivePoolFilter] = useState<'ALL' | 'DFO' | 'TFF'>('ALL');
  const [collapsedArchiveCards, setCollapsedArchiveCards] = useState<Record<string, boolean>>({});
  const [isWeekDigestOpen, setIsWeekDigestOpen] = useState<boolean>(false);
  const [isWeekJumpOpen, setIsWeekJumpOpen] = useState<boolean>(false);

  // ETML LİGLERİ, UEFA KLASMANLARI VE TÜM LİDERLER DURUMLARI (PUANLAR SEKMESİ İÇİ)
  const [selectedVipLeague, setSelectedVipLeague] = useState<VipLeagueKey | null>(null);
  const [isVipPickerOpen, setIsVipPickerOpen] = useState<boolean>(false);
  const [vipSubView, setVipSubView] = useState<'STANDINGS' | 'MATCHES'>('STANDINGS');
  const [vipSortBy, setVipSortBy] = useState<'PUAN' | 'SKOR'>('PUAN');
  const [uefaMasterCardFilter, setUefaMasterCardFilter] = useState<'ALL' | 'UCL' | 'UEL' | 'UECL' | 'UNL'>('ALL');
  const [cameFromAllLeaders, setCameFromAllLeaders] = useState<boolean>(false);
  const [uefaSoundEnabled, setUefaSoundEnabled] = useState<boolean>(true);
  const uefaAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopUefaAnthem = () => {
    if (uefaAudioRef.current) {
      try {
        uefaAudioRef.current.pause();
        uefaAudioRef.current.currentTime = 0;
      } catch {}
      uefaAudioRef.current = null;
    }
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
    const src = soundMap[lgKey];
    if (!src) return;
    try {
      const audio = new Audio(src);
      audio.volume = 0.65;
      uefaAudioRef.current = audio;
      audio.play().catch(() => {});
    } catch {}
  };

  useEffect(() => {
    if (bottomTab !== 'PUANLAR' || !selectedVipLeague) {
      stopUefaAnthem();
    }
  }, [bottomTab, selectedVipLeague]);

  useEffect(() => {
    return () => stopUefaAnthem();
  }, []);

  // Arşiv sekmesinde 1. Haftadan son haftaya kadar seçilen haftanın tam maç kartlarını ve bilenlerini çek
  useEffect(() => {
    if (standingsScope !== 'ARSIV' || !archiveWeek) return;
    let cancelled = false;
    setArchiveCardsLoading(true);

    Promise.all([
      supabase
        .from('etml_official_matches')
        .select(
          'week_num, match_index, category, pool_type, match_date, match_time, home_team, away_team, home_score, away_score, status, winner_ids, points_awarded, baraj_winner_ids, winner_points'
        )
        .eq('week_num', archiveWeek)
        .order('match_index', { ascending: true }),
      supabase
        .from('matches_bulletin')
        .select(
          'week_num, match_index, category, match_date, match_time, home_team, away_team, api_match_id'
        )
        .eq('week_num', archiveWeek)
        .order('match_index', { ascending: true }),
      supabase
        .from('live_matches')
        .select('id, api_match_id')
        .gte('id', archiveWeek * 100)
        .lt('id', (archiveWeek + 1) * 100)
    ])
      .then(([offRes, bulRes, lvRes]) => {
        if (cancelled) return;
        const mergedByIdx = new Map<number, any>();
        const liveApiByIdx = new Map<number, any>();

        (lvRes.data || []).forEach((lv: any) => {
          const idx = Number(lv.id) % 100;
          if (idx > 0 && lv.api_match_id && !String(lv.api_match_id).startsWith('manuel-')) {
            liveApiByIdx.set(idx, Number(lv.api_match_id));
          }
        });

        (offRes.data || []).forEach((o: any) => {
          const idx = Number(o.match_index);
          mergedByIdx.set(idx, {
            ...o,
            api_match_id: liveApiByIdx.get(idx) || 0
          });
        });

        (bulRes.data || []).forEach((b: any) => {
          const idx = Number(b.match_index);
          const bApiId =
            b.api_match_id && !String(b.api_match_id).startsWith('manuel-')
              ? Number(b.api_match_id)
              : liveApiByIdx.get(idx) || 0;
          const prev = mergedByIdx.get(idx);
          if (!prev) {
            mergedByIdx.set(idx, { ...b, api_match_id: bApiId });
          } else {
            mergedByIdx.set(idx, {
              ...prev,
              category: b.category || prev.category,
              match_date: b.match_date || prev.match_date,
              match_time: b.match_time || prev.match_time,
              home_team: b.home_team || prev.home_team,
              away_team: b.away_team || prev.away_team,
              api_match_id: bApiId || prev.api_match_id || 0
            });
          }
        });

        const sorted = Array.from(mergedByIdx.values()).sort(
          (a, b) => Number(a.match_index) - Number(b.match_index)
        );
        setArchiveFullCards(sorted);
      })
      .finally(() => {
        if (!cancelled) setArchiveCardsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [standingsScope, archiveWeek]);

  // Dünya Ligleri Sekmesi Durumları
  const [leagueSearchQuery, setLeagueSearchQuery] = useState<string>('');
  const [openedWorldLeague, setOpenedWorldLeague] = useState<FotmobLeagueDirectoryItem | null>(
    null
  );
  const [worldLeagueData, setWorldLeagueData] = useState<any>(null);
  const [worldLeagueLoading, setWorldLeagueLoading] = useState<boolean>(false);
  const [worldLeagueSubTab, setWorldLeagueSubTab] = useState<'TABLO' | 'MACLAR' | 'KRALLIK'>(
    'TABLO'
  );
  const [worldLeagueGroupIdx, setWorldLeagueGroupIdx] = useState<number>(0);
  const [worldLeagueRoundKey, setWorldLeagueRoundKey] = useState<string>('');
  const [worldLeadersMode, setWorldLeadersMode] = useState<'GOALS' | 'ASSISTS'>('GOALS');
  const [worldLeadersData, setWorldLeadersData] = useState<{
    scorers: any[];
    assists: any[];
  } | null>(null);
  const [worldLeadersLoading, setWorldLeadersLoading] = useState<boolean>(false);
  const [selectedWorldClub, setSelectedWorldClub] = useState<{
    teamId: number;
    teamName: string;
    teamLogo: string;
    leagueId: string;
    leagueTitle: string;
    leagueLogo: string;
    standingsRows: any[];
  } | null>(null);
  const [worldLogoOverrides, setWorldLogoOverrides] = useState<
    Record<string, { url?: string; effect?: string }>
  >({});
  const worldLeagueCacheRef = useRef<Record<string, { ts: number; data: any }>>({});

  useEffect(() => {
    try {
      const rawOv = localStorage.getItem('etml_ligler_logo_overrides_v1');
      if (rawOv) {
        const parsed = JSON.parse(rawOv);
        if (parsed && typeof parsed === 'object') setWorldLogoOverrides(parsed);
      }
    } catch {}
  }, []);

  // Kulüp Arması Değiştirme Modalı ("Daha fazla" sekmesinden açılır)
  const [isClubPickerOpen, setIsClubPickerOpen] = useState<boolean>(false);
  const [clubPickerSearch, setClubPickerSearch] = useState<string>('');
  const [savingClubCrest, setSavingClubCrest] = useState<boolean>(false);

  // Yarışmacı Sezon Karnesi Modalı
  const [selectedFootballPlayer, setSelectedFootballPlayer] = useState<{
    playerId: number;
    playerName?: string;
    playerPhoto?: string;
    teamName?: string;
    teamLogo?: string;
  } | null>(null);

  const openFootballPlayerProfile = (
    playerId: number,
    playerName?: string,
    playerPhoto?: string,
    teamName?: string,
    teamLogo?: string
  ) => {
    if (!playerId || Number(playerId) <= 0) return;
    setSelectedFootballPlayer({
      playerId: Number(playerId),
      playerName,
      playerPhoto,
      teamName,
      teamLogo
    });
  };

  const [selectedDossierPlayerId, setSelectedDossierPlayerId] = useState<string | null>(null);
  const [dossierMatches, setDossierMatches] = useState<DossierMatchItem[]>([]);
  const [dossierWeeks, setDossierWeeks] = useState<DossierWeekBonusItem[]>([]);
  const [dossierLoaded, setDossierLoaded] = useState<boolean>(false);

  useEffect(() => {
    const syncSession = () => {
      setSession(readPortalSession());
      setAuthChecked(true);
    };
    syncSession();

    if (!localStorage.getItem('etml_launch_classic_v1')) {
      localStorage.setItem('etml_launch_classic_v1', '1');
      localStorage.setItem('etml_corp_test_visual', 'etml-classic');
      setVisualMode('etml-classic');
    } else {
      const savedVisual = localStorage.getItem('etml_corp_test_visual') as VisualMode | null;
      if (
        savedVisual &&
        ['etml-classic', 'fotmob', 'ebook-light', 'ebook-dark'].includes(savedVisual)
      ) {
        setVisualMode(savedVisual);
      } else {
        setVisualMode('etml-classic');
      }
    }
    setNameCaseMode('corporate');
    localStorage.removeItem('etml_corp_test_case');
    const savedMatchView = localStorage.getItem('etml_corp_match_view_mode');
    if (
      savedMatchView === 'ALL' ||
      savedMatchView === 'LIVE_FIRST' ||
      savedMatchView === 'ONLY_LIVE'
    ) {
      setMatchViewMode(savedMatchView);
    }
    setSoundEnabled(localStorage.getItem('etml_goal_sound_on') === '1');
    setSoundOnlyFavorites(localStorage.getItem('etml_goal_sound_fav_only') === '1');
    try {
      const rawFavs = localStorage.getItem('etml_fav_matches_v1');
      if (rawFavs) {
        const parsedFavs = JSON.parse(rawFavs);
        if (parsedFavs && typeof parsedFavs === 'object') {
          setFavoriteMatchUids(parsedFavs);
        }
      }
    } catch {}

    supabase
      .from('skorcu_auth')
      .select('is_active')
      .eq('username', 'SISTEM_OTO_RADAR')
      .maybeSingle()
      .then(({ data }) => {
        if (data && typeof data.is_active === 'boolean') {
          setIsAutoRadarMode(data.is_active);
        }
      });

    window.addEventListener(PORTAL_SESSION_EVENT, syncSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener(PORTAL_SESSION_EVENT, syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  const dateStripRef = useRef<HTMLDivElement | null>(null);
  const initialWeeksSeededRef = useRef<boolean>(false);
  const userPickedPredWeekRef = useRef<boolean>(false);
  const userPickedArchiveWeekRef = useRef<boolean>(false);

  // Sayfa içi veya mobil yenilemelerde sekme ve seçili bültenin geri atmamasını sağla
  useEffect(() => {
    try {
      const savedTab = sessionStorage.getItem('etml_corp_active_tab') as BottomNavTab | null;
      if (savedTab && ['MACLAR', 'TAHMIN', 'PUANLAR', 'LIGLER', 'DAHA_FAZLA'].includes(savedTab)) {
        setBottomTab(savedTab);
      }
      const savedPredWk = Number(sessionStorage.getItem('etml_corp_pred_wk') || '0');
      if (savedPredWk > 0) {
        userPickedPredWeekRef.current = true;
        setActivePredWeek(savedPredWk);
      }
      const savedArchWk = Number(sessionStorage.getItem('etml_corp_arch_wk') || '0');
      if (savedArchWk > 0) {
        userPickedArchiveWeekRef.current = true;
        setArchiveWeek(savedArchWk);
      }
      const savedScope = sessionStorage.getItem('etml_corp_st_scope') as StandingsScope | null;
      if (savedScope && ['GENEL', 'HAFTALIK', 'KUMULATIF', 'ARSIV'].includes(savedScope)) {
        setStandingsScope(savedScope);
      }
      const savedCat = sessionStorage.getItem('etml_corp_st_cat') as ScoreCategoryTab | null;
      if (savedCat && ['MASTER', 'DFO', 'TFF', 'SKOR'].includes(savedCat)) {
        setCategoryTab(savedCat);
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem('etml_corp_active_tab', bottomTab);
    } catch {}
  }, [bottomTab]);

  useEffect(() => {
    if (!initialWeeksSeededRef.current) return;
    userPickedPredWeekRef.current = true;
    try {
      sessionStorage.setItem('etml_corp_pred_wk', String(activePredWeek));
    } catch {}
  }, [activePredWeek]);

  useEffect(() => {
    if (!initialWeeksSeededRef.current) return;
    userPickedArchiveWeekRef.current = true;
    try {
      sessionStorage.setItem('etml_corp_arch_wk', String(archiveWeek));
    } catch {}
  }, [archiveWeek]);

  useEffect(() => {
    try {
      sessionStorage.setItem('etml_corp_st_scope', standingsScope);
      sessionStorage.setItem('etml_corp_st_cat', categoryTab);
    } catch {}
  }, [standingsScope, categoryTab]);

  // Saniye sayacını yalnızca Tahmin sekmesinde veya maç detayı açıkken 1 sn çalıştır (Puanlar'da titreme yapmaz)
  useEffect(() => {
    const intervalMs =
      bottomTab === 'TAHMIN' || expandedMatchUid !== null ? 1_000 : 30_000;
    const t = setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [bottomTab, expandedMatchUid]);

  const isAdminUser = useMemo(() => {
    if (!session || session.role !== 'player') return false;
    const isOnder = normKey(session.name || '').includes('ONDER ASLAN');
    return isOnder || isSuperAdminUser(session.userId);
  }, [session]);

  const isAuthorizedTester = useMemo(() => {
    if (typeof window !== 'undefined') {
      const h = window.location.hostname;
      if (h === 'localhost' || h === '127.0.0.1') return true;
    }
    return Boolean(session && session.role === 'player');
  }, [session]);

  const canRunBackgroundApi = useMemo(() => {
    if (!session || session.role !== 'player') return false;
    return isAdminUser || canTriggerLiveApi(String(session.userId || ''));
  }, [isAdminUser, session]);

  // Ana Verileri Yükle
  useEffect(() => {
    if (!authChecked || !isAuthorizedTester) {
      setLoading(false);
      return;
    }

    const loadInitial = async () => {
      const BOOT_CACHE_KEY = 'etml_fotmob_boot_v1';
      let hydratedFromCache = false;

      // 0) FOTMOB ANLIK AÇILIŞ: Son ekranı telefon hafızasından beklemesiz bas, arkada sessizce tazele
      try {
        const rawBoot = localStorage.getItem(BOOT_CACHE_KEY);
        if (rawBoot) {
          const boot = JSON.parse(rawBoot);
          if (
            boot?.ts &&
            Date.now() - boot.ts < 24 * 3600_000 &&
            Array.isArray(boot.bulletinMatches) &&
            boot.bulletinMatches.length > 0
          ) {
            if (boot.accountsMap) setAccountsMap(boot.accountsMap);
            if (boot.barajMetaMap) setBarajMetaMap(boot.barajMetaMap);
            if (Array.isArray(boot.summaryRows)) setSummaryRows(boot.summaryRows);
            setBulletinMatches(boot.bulletinMatches);
            if (Array.isArray(boot.allSeasonWeeks)) setAllSeasonWeeks(boot.allSeasonWeeks);
            if (boot.currentWk) {
              if (!userPickedPredWeekRef.current) setActivePredWeek(boot.currentWk);
              if (!userPickedLiveWeekRef.current) setLiveBulletinWeek(boot.currentWk);
              if (!userPickedArchiveWeekRef.current) setArchiveWeek(boot.currentWk);
            }
            if (Array.isArray(boot.trackedIds)) {
              trackedMatchIdsRef.current = boot.trackedIds;
            }
            if (boot.liveMap) setLiveMap(boot.liveMap);
            if (boot.officialMatchMap) setOfficialMatchMap(boot.officialMatchMap);
            if (boot.predictionsMap) {
              setPredictionsMap(boot.predictionsMap);
              const bSet = new Set<string>(
                Array.isArray(boot.barajPredKeys) ? boot.barajPredKeys : []
              );
              const restoredPb: Record<string, boolean> = {};
              Object.keys(boot.predictionsMap).forEach((k) => {
                restoredPb[k] = bSet.has(k);
              });
              setPredBarajMap(restoredPb);
            }
            if (boot.historicalSplitMap) setHistoricalSplitMap(boot.historicalSplitMap);
            if (Array.isArray(boot.allOfficialWeeksMeta)) {
              setAllOfficialWeeksMeta(boot.allOfficialWeeksMeta);
            }
            hydratedFromCache = true;
            setLoading(false);
          }
        }
      } catch {}

      if (!hydratedFromCache) {
        setLoading(true);
      }

      try {
        // 1) TEK PARALEL DALGA
        const [, playersRes, offPlayersRes, sumRes, bultenRes, weeksRes] = await Promise.all([
          Promise.all([refreshCustomClubsCache(), refreshLeagueThemesCache()]),
          supabase.from('players').select('*'),
          supabase
            .from('etml_official_players')
            .select(
              'user_id, full_name, is_active, favorite_team, baraj_remaining, last_prediction_at, baraj_exempt'
            ),
          supabase
            .from('etml_standings_summary')
            .select(
              'master_sira, user_id, oyuncu_adi, dfo_puan, tff_puan, bonus_puan, master_puan, tam_isabet, dfo_skor, tff_skor'
            )
            .order('master_sira', { ascending: true }),
          supabase
            .from('matches_bulletin')
            .select(
              'week_num, match_index, category, match_date, match_time, home_team, away_team, api_match_id'
            )
            .order('week_num', { ascending: false })
            .order('match_index', { ascending: true })
            .limit(240),
          supabase
            .from('etml_official_weeks')
            .select(
              'week_num, is_completed, bonus_enabled, puan_lideri_ids, puan_bonus, skor_krali_ids, skor_bonus'
            )
            .order('week_num', { ascending: false })
        ]);

        const nextAcc: Record<string, { name: string; favTeam: string }> = {};
        const pLookup: Record<string, { col: string; val: any }> = {};
        const disabledIds = new Set<string>(EXCLUDED_IDS);

        Object.keys(TEST_ACCOUNTS).forEach((uid) => {
          if (!disabledIds.has(uid)) {
            nextAcc[uid] = { name: TEST_ACCOUNTS[uid].name, favTeam: '' };
          }
        });
        nextAcc['600060'] = { name: 'METE BÜYÜKGÖL', favTeam: '' };

        const nextBarajMeta: Record<string, PlayerBarajMeta> = {};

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
          nextBarajMeta[uid] = {
            barajRemaining: Number(op.baraj_remaining ?? 0),
            lastPredAtMs: op.last_prediction_at
              ? Date.parse(String(op.last_prediction_at)) || 0
              : 0,
            barajExempt: Boolean(op.baraj_exempt)
          };
        });

        (playersRes.data || []).forEach((p: any) => {
          const uid = String(p.username || p.user_id || p.id || '').trim();
          if (!uid || disabledIds.has(uid)) return;
          if (p.username !== undefined && String(p.username).trim() === uid) {
            pLookup[uid] = { col: 'username', val: p.username };
          } else if (p.user_id !== undefined && String(p.user_id).trim() === uid) {
            pLookup[uid] = { col: 'user_id', val: p.user_id };
          } else if (p.id !== undefined) {
            pLookup[uid] = { col: 'id', val: p.id };
          }

          const rawFav = String(p.favorite_team || '').trim();
          const fav = isNationalTeamName(rawFav) ? '' : rawFav;
          nextAcc[uid] = {
            name: p.name || p.full_name || nextAcc[uid]?.name || uid,
            favTeam: nextAcc[uid]?.favTeam || fav || ''
          };
        });

        const sumList = (sumRes.data || []) as unknown as SummaryRow[];
        const fastSplitLookup: Record<string, { dfoSkor: number; tffSkor: number }> = {};
        sumList.forEach((sr: any) => {
          const uid = String(sr.user_id || '').trim();
          if (!uid) return;
          if (!EXCLUDED_IDS.has(uid) && !nextAcc[uid] && sr.oyuncu_adi) {
            nextAcc[uid] = { name: sr.oyuncu_adi, favTeam: '' };
          }
          fastSplitLookup[uid] = {
            dfoSkor: Number(sr.dfo_skor || 0),
            tffSkor: Number(sr.tff_skor || 0)
          };
        });

        playerTableLookupRef.current = pLookup;
        setAccountsMap(nextAcc);
        setBarajMetaMap(nextBarajMeta);
        setSummaryRows(sumList);
        setHistoricalSplitMap(fastSplitLookup);

        const mappedBul: BulletinMatch[] = [...(bultenRes.data || [])]
          .sort(
            (a: any, b: any) =>
              Number(a.week_num) - Number(b.week_num) ||
              Number(a.match_index) - Number(b.match_index)
          )
          .map((m: any) => ({
            id: Number(m.match_index),
            week_num: Number(m.week_num),
            category: String(m.category || ''),
            date: String(m.match_date || '').trim(),
            time: String(m.match_time || '').trim(),
            homeTeam: String(m.home_team || ''),
            awayTeam: String(m.away_team || ''),
            apiMatchId:
              m.api_match_id && !String(m.api_match_id).startsWith('manuel-')
                ? Number(m.api_match_id)
                : 0
          }));
        setBulletinMatches(mappedBul);

        const bulWeeks = Array.from(new Set(mappedBul.map((m) => m.week_num))).sort(
          (a, b) => a - b
        );
        const weeksData = weeksRes.data || [];
        const offWeekNums = weeksData.map((w: any) => Number(w.week_num));
        const mergedWeeks = Array.from(new Set([...bulWeeks, ...offWeekNums]))
          .filter((w) => w > 0)
          .sort((a, b) => b - a);
        setAllSeasonWeeks(mergedWeeks);
        setAllOfficialWeeksMeta(weeksData);

        const checkNow = Date.now();
        const todayDateKey = getTodayDateString();
        const todayWeeks = Array.from(
          new Set(mappedBul.filter((m) => m.date === todayDateKey).map((m) => m.week_num))
        ).sort((a, b) => b - a);
        let currentWk = todayWeeks[0] || 0;

        if (!currentWk) {
          let bestDiff = Infinity;
          mappedBul.forEach((m) => {
            const kMs = getMatchTimeMs(m.date, m.time);
            if (kMs > 0 && Math.abs(kMs - checkNow) < bestDiff) {
              bestDiff = Math.abs(kMs - checkNow);
              currentWk = m.week_num;
            }
          });
        }
        if (!currentWk) currentWk = bulWeeks[bulWeeks.length - 1] || 57;

        if (!userPickedPredWeekRef.current) setActivePredWeek(currentWk);
        if (!userPickedLiveWeekRef.current) setLiveBulletinWeek(currentWk);
        if (!userPickedArchiveWeekRef.current) setArchiveWeek(currentWk);

        const recentWeeks = bulWeeks.filter((wk) => {
          if (wk >= currentWk || Math.abs(wk - currentWk) <= 2) return true;
          return mappedBul
            .filter((m) => m.week_num === wk)
            .some((m) => {
              const kMs = getMatchTimeMs(m.date, m.time);
              return kMs > 0 && Math.abs(kMs - checkNow) <= 10 * 86_400_000;
            });
        });

        const freshLiveMap: Record<string, any> = {};
        const freshOffMap: Record<string, any> = {};
        const freshPredMap: Record<string, string> = {};
        const freshBarajPredKeys: string[] = [];

        if (recentWeeks.length > 0) {
          const recentMatchIds = mappedBul
            .filter((m) => recentWeeks.includes(m.week_num))
            .map((m) => getUniqueMatchId(m.week_num, m.id));
          trackedMatchIdsRef.current = recentMatchIds;
          const minRecentWk = Math.min(...recentWeeks);

          const sealedWeekNums = new Set(
            weeksData
              .filter((w: any) => Boolean(w.is_completed))
              .map((w: any) => Number(w.week_num))
          );

          const [liveRes, offMatchRes, predLists] = await Promise.all([
            supabase
              .from('live_matches')
              .select(
                'id, api_match_id, home_score, away_score, status, elapsed, updated_at, events'
              )
              .in('id', recentMatchIds),
            supabase
              .from('etml_official_matches')
              .select(
                'id, week_num, match_index, status, pool_type, home_score, away_score, points_awarded, winner_ids, baraj_winner_ids, winner_points'
              )
              .gte('week_num', minRecentWk),
            Promise.all(
              recentWeeks.map(async (wk): Promise<any[]> => {
                const isSealedWk = sealedWeekNums.has(wk) && wk < currentWk;
                const wkCacheKey = `etml_sealed_wk_preds_v3_${wk}`;
                if (isSealedWk) {
                  try {
                    const rawC = localStorage.getItem(wkCacheKey);
                    if (rawC) {
                      const parsedC = JSON.parse(rawC);
                      if (
                        parsedC?.ts &&
                        Date.now() - parsedC.ts < 72 * 3600_000 &&
                        Array.isArray(parsedC.rows)
                      ) {
                        return parsedC.rows;
                      }
                    }
                  } catch {}
                }

                let wkRows: any[] = [];
                let from = 0;
                const step = 1000;
                let keepGoing = true;
                while (keepGoing) {
                  const { data, error } = await supabase
                    .from('player_predictions')
                    .select('user_id, week_num, match_index, predicted_score, is_baraj')
                    .eq('week_num', wk)
                    .range(from, from + step - 1);
                  if (error || !data || data.length === 0) {
                    keepGoing = false;
                  } else {
                    wkRows = [...wkRows, ...data];
                    if (data.length < step) keepGoing = false;
                    else from += step;
                  }
                }

                if (isSealedWk && wkRows.length > 0) {
                  try {
                    localStorage.setItem(
                      wkCacheKey,
                      JSON.stringify({ ts: Date.now(), rows: wkRows })
                    );
                  } catch {}
                }
                return wkRows;
              })
            )
          ]);

          (liveRes.data || []).forEach((r: any) => {
            freshLiveMap[String(r.id)] = r;
          });
          setLiveMap(freshLiveMap);

          (offMatchRes.data || []).forEach((r: any) => {
            freshOffMap[String(r.id)] = r;
          });
          setOfficialMatchMap(freshOffMap);

          const pbMap: Record<string, boolean> = {};
          predLists.flat().forEach((pr: any) => {
            const uid = String(pr.user_id || '').trim();
            if (!uid || EXCLUDED_IDS.has(uid)) return;
            const sc = String(pr.predicted_score || '')
              .replace(/\s+/g, '')
              .replace(':', '-');
            if (sc) {
              const pKey = `${uid}-${pr.week_num}-${pr.match_index}`;
              const isB = Boolean(pr.is_baraj);
              freshPredMap[pKey] = sc;
              pbMap[pKey] = isB;
              if (isB) freshBarajPredKeys.push(pKey);
            }
          });
          setPredictionsMap(freshPredMap);
          setPredBarajMap(pbMap);
        }

        // 2) EKRANI ANINDA AÇ
        setLoading(false);

        try {
          localStorage.setItem(
            BOOT_CACHE_KEY,
            JSON.stringify({
              ts: Date.now(),
              accountsMap: nextAcc,
              barajMetaMap: nextBarajMeta,
              summaryRows: sumList,
              bulletinMatches: mappedBul,
              allSeasonWeeks: mergedWeeks,
              currentWk,
              trackedIds: trackedMatchIdsRef.current,
              liveMap: freshLiveMap,
              officialMatchMap: freshOffMap,
              predictionsMap: freshPredMap,
              barajPredKeys: freshBarajPredKeys,
              historicalSplitMap: fastSplitLookup,
              allOfficialWeeksMeta: weeksData
            })
          );
        } catch {}

        // 3) 60 HAFTALIK GEÇMİŞ ARŞİVİ EKRAN AÇILDIKTAN SONRA ARKADA SESSİZCE YÜKLE
        const firstRecentWk = recentWeeks[0] || 9999;
        setFirstRecentWeek(firstRecentWk);

        setTimeout(() => {
          void (async () => {
            try {
              const weeksSealSig = weeksData
                .map((w: any) => `${w.week_num}:${w.is_completed ? 1 : 0}`)
                .join('|');
              let allFinOff: any[] = [];
              try {
                const cachedOffRaw = localStorage.getItem('etml_fin_off_cache_v4');
                if (cachedOffRaw) {
                  const parsed = JSON.parse(cachedOffRaw);
                  if (
                    parsed?.sig === weeksSealSig &&
                    parsed?.ts &&
                    Date.now() - parsed.ts < 72 * 3600_000 &&
                    Array.isArray(parsed.rows) &&
                    parsed.rows.length > 0
                  ) {
                    allFinOff = parsed.rows;
                  }
                }
              } catch {}

              if (allFinOff.length === 0) {
                let fromIdx = 0;
                const stepSize = 1000;
                let hasMoreOff = true;
                while (hasMoreOff) {
                  const { data: offChunk } = await supabase
                    .from('etml_official_matches')
                    .select(
                      'id, week_num, match_index, category, pool_type, match_date, match_time, home_team, away_team, home_score, away_score, status, winner_ids, points_awarded, baraj_winner_ids, winner_points'
                    )
                    .eq('status', 'FINISHED')
                    .order('week_num', { ascending: true })
                    .order('match_index', { ascending: true })
                    .range(fromIdx, fromIdx + stepSize - 1);
                  if (offChunk && offChunk.length > 0) {
                    allFinOff = [...allFinOff, ...offChunk];
                    if (offChunk.length < stepSize) hasMoreOff = false;
                    else fromIdx += stepSize;
                  } else {
                    hasMoreOff = false;
                  }
                }
                try {
                  localStorage.setItem(
                    'etml_fin_off_cache_v4',
                    JSON.stringify({ ts: Date.now(), sig: weeksSealSig, rows: allFinOff })
                  );
                } catch {}
              }

              const byId = new Map<number, any>();
              allFinOff.forEach((r: any) => byId.set(Number(r.id), r));
              Object.values(freshOffMap).forEach((r: any) => {
                if (r?.status === 'FINISHED' && r?.id) {
                  byId.set(Number(r.id), { ...(byId.get(Number(r.id)) || {}), ...r });
                }
              });
              const mergedFinRows = Array.from(byId.values());
              setAllFinOfficialRows(mergedFinRows);

              if (mergedFinRows.length > 0) {
                const splitLookup: Record<string, { dfoSkor: number; tffSkor: number }> = {};
                mergedFinRows.forEach((m: any) => {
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
              }
            } catch {}
          })();

          void (async () => {
            const cacheKey = `etml_past_pred_counts_v2_${firstRecentWk}`;
            try {
              const rawCached = localStorage.getItem(cacheKey);
              if (rawCached) {
                const parsed = JSON.parse(rawCached);
                if (parsed?.ts && Date.now() - parsed.ts < 24 * 3600_000 && parsed.map) {
                  setPastPredCountMap(parsed.map);
                  setPredStatsReady(true);
                  return;
                }
              }
            } catch {}

            const pastCounts: Record<string, number> = {};
            const { data: rpcCounts, error: rpcErr } = await supabase.rpc(
              'get_etml_past_pred_counts',
              { p_before_week: firstRecentWk }
            );

            if (!rpcErr && Array.isArray(rpcCounts)) {
              rpcCounts.forEach((r: any) => {
                const uid = String(r.user_id || '').trim();
                if (uid) pastCounts[uid] = Number(r.pred_count || 0);
              });
              try {
                localStorage.setItem(
                  cacheKey,
                  JSON.stringify({ ts: Date.now(), map: pastCounts })
                );
              } catch {}
            }
            setPastPredCountMap(pastCounts);
            setPredStatsReady(true);
          })();
        }, 250);
      } finally {
        setLoading(false);
      }
    };

    loadInitial();
  }, [authChecked, isAuthorizedTester]);

  const [apiQuotaRem, setApiQuotaRem] = useState<string | number>('...');
  const [isSatelliteSyncing, setIsSatelliteSyncing] = useState<boolean>(false);
  const [isManualScorerMode, setIsManualScorerMode] = useState<boolean>(false);
  const [manualDrafts, setManualDrafts] = useState<Record<string, { h: string; a: string }>>({});
  const [savingManualUid, setSavingManualUid] = useState<string | null>(null);
  const [goalFlashMap, setGoalFlashMap] = useState<Record<string, boolean>>({});
  const [openEventsMap, setOpenEventsMap] = useState<Record<string, boolean>>({});
  const [openWinnerRankKey, setOpenWinnerRankKey] = useState<Record<string, boolean>>({});
  const [isLiveWeekCardOpen, setIsLiveWeekCardOpen] = useState<boolean>(true);
  const [isLiveOverallCardOpen, setIsLiveOverallCardOpen] = useState<boolean>(false);
  const [liveCardCatTab, setLiveCardCatTab] = useState<ScoreCategoryTab>('MASTER');
  const [liveWeekMasterMode, setLiveWeekMasterMode] = useState<'DETAYLI' | 'DUZ'>('DETAYLI');
  const [liveOverallCatTab, setLiveOverallCatTab] = useState<ScoreCategoryTab>('MASTER');
  const [liveOverallMasterMode, setLiveOverallMasterMode] = useState<'DETAYLI' | 'DUZ'>('DETAYLI');

  // FotMob Tam Maç Detay Penceresi (Olaylar, Saha Dizilişi & Yedek/Sakat, İstatistik, Sıralama)
  const [activeFotmobFixtureId, setActiveFotmobFixtureId] = useState<number | null>(null);
  const [activeFotmobCategory, setActiveFotmobCategory] = useState<string>('');
  const [isLeagueThemeStudioOpen, setIsLeagueThemeStudioOpen] = useState<boolean>(false);
  const [studioInitialCategory, setStudioInitialCategory] = useState<string>('');
  const [leagueThemeTick, setLeagueThemeTick] = useState<number>(0);

  useEffect(() => {
    const onUpd = () => setLeagueThemeTick((v) => v + 1);
    window.addEventListener(LEAGUE_THEME_UPDATED_EVENT, onUpd);
    return () => window.removeEventListener(LEAGUE_THEME_UPDATED_EVENT, onUpd);
  }, []);

  const openLeagueThemeStudio = (catName = '') => {
    setStudioInitialCategory(catName);
    setIsLeagueThemeStudioOpen(true);
  };
  const [fotmobModalData, setFotmobModalData] = useState<any>(null);
  const [fotmobModalLoading, setFotmobModalLoading] = useState<boolean>(false);
  const [fotmobModalTab, setFotmobModalTab] = useState<
    'EVENTS' | 'LINEUPS' | 'STATS' | 'STANDINGS'
  >('EVENTS');

  const prevLiveScoresRef = useRef<Record<string, string>>({});
  const scoresSeededRef = useRef<boolean>(false);
  const goalAudioRef = useRef<HTMLAudioElement | null>(null);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const soundOnlyFavoritesRef = useRef<boolean>(soundOnlyFavorites);
  soundOnlyFavoritesRef.current = soundOnlyFavorites;
  const favoriteMatchUidsRef = useRef<Record<string, boolean>>(favoriteMatchUids);
  favoriteMatchUidsRef.current = favoriteMatchUids;

  const playGoalSound = (isPreview = false) => {
    try {
      if (!goalAudioRef.current) {
        goalAudioRef.current = new Audio('/sounds/goal.mp3');
        goalAudioRef.current.preload = 'auto';
      }
      const el = goalAudioRef.current;
      el.muted = false;
      el.volume = isPreview ? 0.65 : 1.0;
      el.currentTime = 0;
      const p = el.play();
      if (p !== undefined) {
        p.then(() => {
          if (isPreview) {
            setTimeout(() => {
              if (el && !el.paused) {
                el.pause();
                el.currentTime = 0;
              }
            }, 1300);
          }
        }).catch(() => {
          const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
          if (!AudioCtx) return;
          const ctx = new AudioCtx();
          const t0 = ctx.currentTime;
          [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t0 + idx * 0.14);
            gain.gain.setValueAtTime(0.2, t0 + idx * 0.14);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + idx * 0.14 + 0.34);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t0 + idx * 0.14);
            osc.stop(t0 + idx * 0.14 + 0.35);
          });
        });
      }
    } catch {}
  };

  const liveScoreGuardRef = useRef<
    Record<
      string,
      { h: number; a: number; elapsed: number; goalAtMs: number; rollbackStrikes: number }
    >
  >({});
  const announcedGoalsRef = useRef<Set<string>>(new Set());
  const [finEventsVaultMap, setFinEventsVaultMap] = useState<Record<string, any[]>>({});
  const liveRealEventsMemRef = useRef<Record<string, any[]>>({});

  const parseEventsListSafe = (raw: any): any[] => {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  };

  const hasRealMatchEventsInList = (arr: any[]): boolean =>
    Array.isArray(arr) && arr.some((e: any) => e && e.type && e.type !== 'SystemTime');

  const readVaultEventsFromStorage = (uidStr: string): any[] | null => {
    try {
      const raw = localStorage.getItem(`etml_fin_ev_vault_v3_${uidStr}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
    } catch {
      return null;
    }
  };

  const writeVaultEventsToStorage = (uidStr: string, evList: any[]) => {
    if (!uidStr || !Array.isArray(evList) || evList.length === 0) return;
    liveRealEventsMemRef.current[uidStr] = evList;
    try {
      localStorage.setItem(`etml_fin_ev_vault_v3_${uidStr}`, JSON.stringify(evList));
    } catch {}
    setFinEventsVaultMap((prev) => ({ ...prev, [uidStr]: evList }));
  };

  const applyLiveRowsWithGoalCheck = (
    rows: any[],
    source: 'satellite' | 'db' = 'db'
  ) => {
    if (!rows || rows.length === 0) return;
    const nowTs = Date.now();

    setLiveMap((prev) => {
      const next = { ...prev };
      rows.forEach((row: any) => {
        if (!row || row.id === undefined) return;
        const k = String(row.id);
        let h = parseInt(String(row.home_score ?? ''), 10);
        let a = parseInt(String(row.away_score ?? ''), 10);
        const incomingEl =
          parseInt(
            String(
              typeof row.elapsed === 'object' && row.elapsed !== null
                ? row.elapsed.elapsed
                : row.elapsed ?? '0'
            ),
            10
          ) || 0;

        let effectiveRow = row;

        if (!isNaN(h) && !isNaN(a)) {
          const guard = liveScoreGuardRef.current[k];

          if (guard && h + a < guard.h + guard.a) {
            const ageMs = nowTs - guard.goalAtMs;
            if (source === 'db' && ageMs < 180_000 && incomingEl <= guard.elapsed + 1) {
              h = guard.h;
              a = guard.a;
              effectiveRow = {
                ...row,
                home_score: String(guard.h),
                away_score: String(guard.a),
                elapsed: guard.elapsed || row.elapsed
              };
            } else if (source === 'satellite' && ageMs < 120_000 && guard.rollbackStrikes < 1) {
              guard.rollbackStrikes += 1;
              h = guard.h;
              a = guard.a;
              effectiveRow = {
                ...row,
                home_score: String(guard.h),
                away_score: String(guard.a),
                elapsed: guard.elapsed || row.elapsed
              };
            } else {
              announcedGoalsRef.current.delete(`${k}:${guard.h}-${guard.a}`);
              liveScoreGuardRef.current[k] = {
                h,
                a,
                elapsed: incomingEl,
                goalAtMs: 0,
                rollbackStrikes: 0
              };
            }
          } else if (!guard || h + a > guard.h + guard.a) {
            liveScoreGuardRef.current[k] = {
              h,
              a,
              elapsed: Math.max(incomingEl, guard?.elapsed || 0),
              goalAtMs: scoresSeededRef.current && guard ? nowTs : 0,
              rollbackStrikes: 0
            };
          } else {
            guard.rollbackStrikes = 0;
            if (incomingEl > guard.elapsed) guard.elapsed = incomingEl;
          }

          const newSc = `${h}-${a}`;
          const prevSc = prevLiveScoresRef.current[k];
          if (scoresSeededRef.current && prevSc && prevSc !== newSc) {
            const [pH, pA] = prevSc.split('-').map((n) => parseInt(n, 10) || 0);
            const goalKey = `${k}:${newSc}`;
            if (h + a > pH + pA && !announcedGoalsRef.current.has(goalKey)) {
              announcedGoalsRef.current.add(goalKey);
              setGoalFlashMap((gf) => ({ ...gf, [k]: true }));
              const shouldRingGoal =
                soundEnabledRef.current &&
                (!soundOnlyFavoritesRef.current || Boolean(favoriteMatchUidsRef.current[k]));
              if (shouldRingGoal) playGoalSound(false);
              setTimeout(() => {
                setGoalFlashMap((gf) => {
                  const copy = { ...gf };
                  delete copy[k];
                  return copy;
                });
              }, 10_000);
            }
          }
          prevLiveScoresRef.current[k] = newSc;
        }

        // KIRMIZI KART / OLAY KORUMASI: Maç MS olduğunda arka plan servisi boş events ('[]') gönderse bile mevcut kartları silme!
        const incomingEvList = parseEventsListSafe(effectiveRow.events);
        const prevEvList = parseEventsListSafe(prev[k]?.events);
        const rowStUpper = String(effectiveRow.status ?? prev[k]?.status ?? '').toUpperCase();

        if (hasRealMatchEventsInList(incomingEvList)) {
          liveRealEventsMemRef.current[k] = incomingEvList;
          if (['FT', 'FINISHED', 'AET', 'PEN', 'WAITING_APPROVAL'].includes(rowStUpper)) {
            try {
              localStorage.setItem(`etml_fin_ev_vault_v3_${k}`, JSON.stringify(incomingEvList));
            } catch {}
          }
        } else if (rowStUpper !== 'NOT_STARTED') {
          const preserved = hasRealMatchEventsInList(prevEvList)
            ? prevEvList
            : liveRealEventsMemRef.current[k] || readVaultEventsFromStorage(k) || [];
          if (preserved.length > 0) {
            effectiveRow = {
              ...effectiveRow,
              events: JSON.stringify(preserved)
            };
          }
        }

        next[k] = { ...(prev[k] || {}), ...effectiveRow };
      });
      scoresSeededRef.current = true;
      return next;
    });
  };

  const radarContextRef = useRef({
    matches: bulletinMatches,
    offMap: officialMatchMap,
    liveMap: liveMap,
    activeDate: selectedDateStr,
    canRunApi: canRunBackgroundApi
  });
  radarContextRef.current = {
    matches: bulletinMatches,
    offMap: officialMatchMap,
    liveMap: liveMap,
    activeDate: selectedDateStr,
    canRunApi: canRunBackgroundApi
  };

  // GERÇEK REAL-TIME UYDU MOTORU (Yalnızca yetkili oturum API tetikler; diğer yarışmacılar Supabase Realtime ile 0 kotayla okur)
  const syncLiveTimingFromSatellite = async (forceManual = false) => {
    if (!forceManual && !radarContextRef.current.canRunApi) {
      return;
    }
    if (!forceManual && typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      return;
    }

    // 02:00 - 12:58 TR arası uyku koruması (0 kontör)
    if (!forceManual) {
      const trNow = new Date(Date.now() + 3 * 3600_000);
      const h = trNow.getUTCHours();
      const m = trNow.getUTCMinutes();
      if (h >= 2 && (h < 12 || (h === 12 && m < 59))) return;
    }

    const checkMs = Date.now();
    const { matches, offMap, liveMap: lvMap } = radarContextRef.current;

    const activeWindowMatches = matches.filter((m) => {
      const uid = String(getUniqueMatchId(m.week_num, m.id));
      const offSt = offMap[uid]?.status;
      const lvSt = String(lvMap[uid]?.status || '');
      if (
        offSt === 'FINISHED' ||
        offSt === 'POSTPONED' ||
        lvSt === 'FINISHED' ||
        lvSt === 'POSTPONED'
      ) {
        return false;
      }
      const kMs = getMatchTimeMs(m.date, m.time);
      if (!kMs) return false;
      return forceManual
        ? checkMs >= kMs - 6 * 3600_000 && checkMs <= kMs + 18 * 3600_000
        : checkMs >= kMs - 5 * 60_000 && checkMs <= kMs + 6 * 3600_000;
    });

    if (activeWindowMatches.length === 0 && !forceManual) return;

    if (!forceManual) {
      const lastDirectMs = Number(localStorage.getItem('etml_fotmob_direct_sync_ms') || '0');
      if (checkMs - lastDirectMs < 26_000) return;
    }

    localStorage.setItem('etml_fotmob_direct_sync_ms', String(checkMs));
    if (forceManual) setIsSatelliteSyncing(true);

    try {
      // EGRESS & LOG TASARRUFU: Dakikada bir matches_bulletin tablosunu tekrar çekmek yerine bellekteki apiMatchId değerini kullan
      const apiIdLookup: Record<string, any> = {};
      activeWindowMatches.forEach((b) => {
        if (b.apiMatchId && Number(b.apiMatchId) > 0) {
          apiIdLookup[`${b.week_num}-${b.id}`] = Number(b.apiMatchId);
        }
      });

      // 1) Tüm canlı maçları olaylarıyla (gol/kart/dakika) tek sorguda çek
      const liveRes = await fetch('https://v3.football.api-sports.io/fixtures?live=all', {
        headers: {
          'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
          'x-rapidapi-host': 'v3.football.api-sports.io'
        },
        cache: 'no-store'
      });

      const remHdr = liveRes.headers.get('x-ratelimit-requests-remaining');
      if (remHdr !== null) setApiQuotaRem(remHdr);

      const liveJson = await liveRes.json();
      const liveFixtures: any[] = Array.isArray(liveJson?.response) ? liveJson.response : [];

      const findMatchingFixture = (bMac: BulletinMatch, pool: any[]) => {
        const knownId =
          apiIdLookup[`${bMac.week_num}-${bMac.id}`] ||
          lvMap[String(getUniqueMatchId(bMac.week_num, bMac.id))]?.api_match_id;
        if (knownId && !String(knownId).startsWith('manuel-')) {
          const byId = pool.find((f: any) => Number(f?.fixture?.id) === Number(knownId));
          // Yalnızca takımlar gerçekten eşleşiyorsa kayıtlı ID'ye güven (kaymış ID'yi reddet)
          if (
            byId &&
            doesApiFixtureMatchTeams(bMac, byId?.teams?.home?.name, byId?.teams?.away?.name)
          ) {
            return byId;
          }
        }
        const kMs = getMatchTimeMs(bMac.date, bMac.time);
        return pool.find((f: any) => {
          const fTs = Number(f?.fixture?.timestamp || 0) * 1000;
          if (kMs > 0 && fTs > 0 && Math.abs(fTs - kMs) > 4 * 3600_000) return false;
          return doesApiFixtureMatchTeams(bMac, f?.teams?.home?.name, f?.teams?.away?.name);
        });
      };

      // 2) Başlamış ama live=all listesinde olmayan (yeni bitmiş FT vb.) maç varsa İstanbul tarihiyle tamamla
      const missingDates = new Set<string>();
      activeWindowMatches.forEach((m) => {
        const kMs = getMatchTimeMs(m.date, m.time);
        if (checkMs >= kMs && !findMatchingFixture(m, liveFixtures)) {
          const parts = m.date.split('.');
          if (parts.length === 3) {
            missingDates.add(`${parts[2]}-${parts[1]}-${parts[0]}`);
          }
        }
      });

      const dateFixtures: any[] = [];
      for (const isoDate of Array.from(missingDates).slice(0, 2)) {
        const dRes = await fetch(
          `https://v3.football.api-sports.io/fixtures?date=${isoDate}&timezone=Europe/Istanbul`,
          {
            headers: {
              'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
              'x-rapidapi-host': 'v3.football.api-sports.io'
            },
            cache: 'no-store'
          }
        );
        const dRem = dRes.headers.get('x-ratelimit-requests-remaining');
        if (dRem !== null) setApiQuotaRem(dRem);
        const dJson = await dRes.json();
        if (Array.isArray(dJson?.response)) {
          dateFixtures.push(...dJson.response);
        }
      }

      const nowDt = new Date();
      const timeStr = `${String(nowDt.getHours()).padStart(2, '0')}:${String(
        nowDt.getMinutes()
      ).padStart(2, '0')}:${String(nowDt.getSeconds()).padStart(2, '0')}`;

      const upserts: any[] = [];
      const bulIdUpdates: { week_num: number; match_index: number; api_match_id: number }[] = [];

      for (const bMac of activeWindowMatches) {
        const uniqueId = getUniqueMatchId(bMac.week_num, bMac.id);
        const uidStr = String(uniqueId);
        if (offMap[uidStr]?.status === 'FINISHED' || lvMap[uidStr]?.status === 'FINISHED') {
          continue;
        }

        const liveHit = findMatchingFixture(bMac, liveFixtures);
        const fix = liveHit || findMatchingFixture(bMac, dateFixtures);
        if (!fix) continue;

        const fromLiveFeed = Boolean(liveHit);
        const fixtureId = Number(fix.fixture.id);
        const fixHomeTeamId = Number(fix.teams?.home?.id || 0);

        if (apiIdLookup[`${bMac.week_num}-${bMac.id}`] !== fixtureId && fixtureId) {
          bulIdUpdates.push({
            week_num: bMac.week_num,
            match_index: bMac.id,
            api_match_id: fixtureId
          });
        }

        const stShort = String(fix.fixture?.status?.short || 'NS');
        let mappedStatus = 'NOT_STARTED';
        if (['1H', '2H', 'ET', 'P', 'BT', 'LIVE'].includes(stShort)) mappedStatus = 'LIVE';
        else if (stShort === 'HT') mappedStatus = 'HT';
        else if (['FT', 'AET', 'PEN', 'FINISHED'].includes(stShort)) {
          mappedStatus = 'FT';
        } else if (['PST', 'CANC', 'ABD'].includes(stShort)) {
          mappedStatus = 'POSTPONED';
        }

        const homeScore = fix.goals?.home !== null && fix.goals?.home !== undefined
          ? String(fix.goals.home)
          : mappedStatus === 'NOT_STARTED'
          ? '-'
          : '0';
        const awayScore = fix.goals?.away !== null && fix.goals?.away !== undefined
          ? String(fix.goals.away)
          : mappedStatus === 'NOT_STARTED'
          ? '-'
          : '0';

        const incomingEvents = Array.isArray(fix.events) ? fix.events : [];
        let prevSys: any = null;
        let prevRealEvents: any[] = [];
        try {
          const prevParsed =
            typeof lvMap[uidStr]?.events === 'string'
              ? JSON.parse(lvMap[uidStr].events)
              : lvMap[uidStr]?.events;
          if (Array.isArray(prevParsed)) {
            prevSys = prevParsed.find((x: any) => x?.type === 'SystemTime') || null;
            prevRealEvents = prevParsed.filter((x: any) => x && x.type !== 'SystemTime');
          }
        } catch {}

        const curEl = Number(fix.fixture?.status?.elapsed || 0);
        const curExtra = Number(fix.fixture?.status?.extra || 0);

        let maxExtra1H = Number(prevSys?.extra1H || 0);
        let maxExtra2H = Number(prevSys?.extra2H || 0);

        if (curExtra > 0) {
          if (stShort === '1H' || curEl <= 45) {
            maxExtra1H = Math.max(maxExtra1H, curExtra);
          } else if (stShort === '2H' || curEl >= 90) {
            maxExtra2H = Math.max(maxExtra2H, curExtra);
          }
        }

        incomingEvents.forEach((ev: any) => {
          const eEl = Number(ev?.time?.elapsed || 0);
          const eEx = Number(ev?.time?.extra || 0);
          if (eEx > 0) {
            if (eEl <= 45) maxExtra1H = Math.max(maxExtra1H, eEx);
            else if (eEl <= 90) maxExtra2H = Math.max(maxExtra2H, eEx);
          }
        });

        const mappedIncoming = incomingEvents.map((ev: any) => ({
          type: ev.type,
          detail: ev.detail,
          isHome:
            fixHomeTeamId > 0 && ev.team?.id
              ? Number(ev.team.id) === fixHomeTeamId
              : undefined,
          time: { elapsed: ev.time?.elapsed, extra: ev.time?.extra },
          team: { id: ev.team?.id, name: ev.team?.name },
          player: { id: ev.player?.id, name: ev.player?.name },
          assist: ev.assist?.name ? { name: ev.assist.name } : undefined
        }));

        // date= sorgusunda events alanı gelmediği için önceki canlı kırmızı kart/gol olaylarını koru
        const effectiveEvents = fromLiveFeed
          ? mappedIncoming
          : mappedIncoming.length > 0
          ? mappedIncoming
          : prevRealEvents;

        let finalEventsJson = lvMap[uidStr]?.events || '[]';
        if (
          fromLiveFeed ||
          effectiveEvents.length > 0 ||
          curExtra > 0 ||
          maxExtra1H > 0 ||
          maxExtra2H > 0
        ) {
          const evList: any[] = [...effectiveEvents];
          evList.push({
            type: 'SystemTime',
            detail: mappedStatus === 'LIVE' && curExtra > 0 ? curExtra : null,
            extra1H: maxExtra1H > 0 ? maxExtra1H : null,
            extra2H: maxExtra2H > 0 ? maxExtra2H : null,
            finalEventsSynced:
              Boolean(fromLiveFeed && mappedStatus === 'FT') ||
              Boolean(prevSys?.finalEventsSynced)
          });
          finalEventsJson = JSON.stringify(evList);
        }

        upserts.push({
          id: uniqueId,
          api_match_id: fixtureId,
          home_score: homeScore,
          away_score: awayScore,
          status: mappedStatus,
          elapsed: fix.fixture?.status?.elapsed ?? null,
          events: finalEventsJson,
          updated_by: 'MASTER_RADAR',
          updated_at: timeStr
        });
      }

      for (const bu of bulIdUpdates) {
        await supabase
          .from('matches_bulletin')
          .update({ api_match_id: bu.api_match_id })
          .eq('week_num', bu.week_num)
          .eq('match_index', bu.match_index);
      }

      if (upserts.length > 0) {
        applyLiveRowsWithGoalCheck(upserts, 'satellite');
        // DELTA UPSERT: Skor, statü, dakika veya olay listesi değişmediyse Supabase'e boşuna yazıp Log/Realtime üretme!
        const changedUpserts = upserts.filter((u: any) => {
          const prevRow = lvMap[String(u.id)];
          if (!prevRow) return true;
          const prevEl =
            typeof prevRow.elapsed === 'object' && prevRow.elapsed !== null
              ? prevRow.elapsed.elapsed
              : prevRow.elapsed ?? null;
          return (
            String(prevRow.home_score ?? '-') !== String(u.home_score ?? '-') ||
            String(prevRow.away_score ?? '-') !== String(u.away_score ?? '-') ||
            String(prevRow.status ?? '') !== String(u.status ?? '') ||
            String(prevEl ?? '') !== String(u.elapsed ?? '') ||
            String(prevRow.api_match_id ?? '') !== String(u.api_match_id ?? '') ||
            String(prevRow.events ?? '[]') !== String(u.events ?? '[]')
          );
        });

        if (changedUpserts.length > 0) {
          await supabase.from('live_matches').upsert(changedUpserts, { onConflict: 'id' });
        }
      }

      if (upserts.some((u: any) => u.status === 'FT')) {
        fetch(`/api/canli-skor?t=${Date.now()}`, { cache: 'no-store' }).catch(() => {});
      }
    } catch {
    } finally {
      if (forceManual) setIsSatelliteSyncing(false);
    }
  };

  useEffect(() => {
    if (!authChecked || !isAuthorizedTester || bulletinMatches.length === 0) return;

    const pullLatestFromSupabase = async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;

      // Yalnızca şu an gerçekten sahada oynanma penceresinde olan ve bitmemiş maçları sorgula (maç yoksa 0 sorgu!)
      const checkTs = Date.now();
      const { matches, offMap, liveMap: lvMap } = radarContextRef.current;
      const activeIds = matches
        .filter((m) => {
          const u = String(getUniqueMatchId(m.week_num, m.id));
          if (offMap[u]?.status === 'FINISHED' || offMap[u]?.status === 'POSTPONED') return false;
          const lst = String(lvMap[u]?.status || '');
          if (['FINISHED', 'POSTPONED'].includes(lst)) return false;
          const kMs = getMatchTimeMs(m.date, m.time);
          return kMs > 0 && checkTs >= kMs - 5 * 60_000 && checkTs <= kMs + 3.5 * 3600_000;
        })
        .map((m) => getUniqueMatchId(m.week_num, m.id));

      if (activeIds.length === 0) return;

      // EGRESS TASARRUFU: Yedek yoklamada ağır events JSON sütununu tekrar indirme (applyLiveRows mevcut kırmızı kartları zaten koruyor)
      const [liveDbRes, offDbRes] = await Promise.all([
        supabase
          .from('live_matches')
          .select('id, api_match_id, home_score, away_score, status, elapsed, updated_at')
          .in('id', activeIds),
        supabase
          .from('etml_official_matches')
          .select(
            'id, week_num, match_index, status, pool_type, home_score, away_score, points_awarded, winner_ids, baraj_winner_ids, winner_points'
          )
          .in('id', activeIds)
      ]);

      if (liveDbRes.data && liveDbRes.data.length > 0) {
        applyLiveRowsWithGoalCheck(liveDbRes.data);
      }
      if (offDbRes.data && offDbRes.data.length > 0) {
        setOfficialMatchMap((prev) => {
          const next = { ...prev };
          offDbRes.data!.forEach((r: any) => {
            next[String(r.id)] = r;
          });
          return next;
        });
      }
    };

    syncLiveTimingFromSatellite(false);

    // Realtime anlık aktif; yedek DB kontrolü 90 sn yerine 180 sn'de (3 dk) bir hafif sorguyla çalışır
    const satTimer = setInterval(() => syncLiveTimingFromSatellite(false), 60_000);
    const dbTimer = setInterval(pullLatestFromSupabase, 180_000);

    const ch = supabase
      .channel('etml-fotmob-shell-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'live_matches' },
        (payload: any) => {
          if (payload.new && payload.new.id !== undefined) {
            applyLiveRowsWithGoalCheck([payload.new]);
          }
        }
      )
      .subscribe();

    const onWake = () => {
      if (document.visibilityState === 'visible') {
        pullLatestFromSupabase();
        syncLiveTimingFromSatellite(false);
      }
    };
    document.addEventListener('visibilitychange', onWake);

    return () => {
      clearInterval(satTimer);
      clearInterval(dbTimer);
      document.removeEventListener('visibilitychange', onWake);
      supabase.removeChannel(ch);
    };
  }, [authChecked, isAuthorizedTester, bulletinMatches.length]);

  // FotMob İlk 11 / İstatistik / Hakem Detay Penceresini Açma
  const fotmobDetailCacheRef = useRef<Record<number, { ts: number; data: any }>>({});

  // İlk yüklemede yalnızca 1 kez aktif haftayı bul; arka plan sorgularında kullanıcının haftasını ASLA geri atma!
  useEffect(() => {
    if (initialWeeksSeededRef.current || bulletinMatches.length === 0) return;
    initialWeeksSeededRef.current = true;

    const weeksDesc = Array.from(new Set(bulletinMatches.map((m) => m.week_num))).sort(
      (a, b) => b - a
    );
    const isFinishedMatch = (m: BulletinMatch) => {
      const u = String(getUniqueMatchId(m.week_num, m.id));
      return (
        officialMatchMap[u]?.status === 'FINISHED' ||
        ['FINISHED', 'FT', 'AET', 'PEN', 'WAITING_APPROVAL'].includes(
          String(liveMap[u]?.status || '')
        )
      );
    };
    const isLiveMatch = (m: BulletinMatch) => {
      if (isFinishedMatch(m)) return false;
      const u = String(getUniqueMatchId(m.week_num, m.id));
      return ['LIVE', '1H', '2H', 'HT', 'ET', 'P'].includes(String(liveMap[u]?.status || ''));
    };

    const tStr = getTodayDateString();
    const pickedWk =
      weeksDesc.find((wk) => bulletinMatches.some((m) => m.week_num === wk && isLiveMatch(m))) ||
      [...weeksDesc]
        .reverse()
        .find((wk) =>
          bulletinMatches.some((m) => m.week_num === wk && m.date === tStr && !isFinishedMatch(m))
        ) ||
      [...weeksDesc]
        .reverse()
        .find((wk) => bulletinMatches.some((m) => m.week_num === wk && !isFinishedMatch(m)));

    if (pickedWk) {
      if (!userPickedLiveWeekRef.current) setLiveBulletinWeek(pickedWk);
      if (!userPickedPredWeekRef.current) setActivePredWeek(pickedWk);
      if (!userPickedArchiveWeekRef.current) setArchiveWeek(pickedWk);
    }
  }, [bulletinMatches]);

  useEffect(() => {
    if (!liveBulletinWeek) return;
    const inMemory = bulletinMatches.some((m) => m.week_num === liveBulletinWeek);
    if (inMemory) {
      setLiveWeekExtMatches([]);
      return;
    }
    let cancelled = false;
    setLiveWeekExtLoading(true);
    supabase
      .from('etml_official_matches')
      .select(
        'id, week_num, match_index, category, pool_type, home_team, away_team, home_score, away_score, status, winner_ids, points_awarded, baraj_winner_ids, winner_points'
      )
      .eq('week_num', liveBulletinWeek)
      .order('match_index', { ascending: true })
      .then(({ data }) => {
        if (!cancelled) {
          setLiveWeekExtMatches(data || []);
          setLiveWeekExtLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [liveBulletinWeek, bulletinMatches]);

  const standingsCacheRef = useRef<Record<string, any[]>>({});

  const translateInjuryReason = (rawReason: string, rawType: string): string => {
    const r = String(rawReason || '').toLowerCase();
    const t = String(rawType || '').toLowerCase();
    if (r.includes('cruciate') || r.includes('acl')) return 'Çapraz Bağ Sakatlığı';
    if (r.includes('knee')) return 'Diz Sakatlığı';
    if (r.includes('hamstring')) return 'Arka Adale Sakatlığı';
    if (r.includes('muscle') || r.includes('muscular')) return 'Kas Sakatlığı';
    if (r.includes('ankle')) return 'Ayak Bileği Sakatlığı';
    if (r.includes('thigh')) return 'Uyluk Sakatlığı';
    if (r.includes('calf')) return 'Baldır Sakatlığı';
    if (r.includes('groin') || r.includes('hip')) return 'Kasık / Kalça Sakatlığı';
    if (r.includes('achilles')) return 'Aşil Tendonu Sakatlığı';
    if (r.includes('shoulder') || r.includes('arm') || r.includes('wrist')) return 'Üst Vücut Sakatlığı';
    if (r.includes('back') || r.includes('spine')) return 'Bel / Sırt Sakatlığı';
    if (r.includes('foot') || r.includes('toe') || r.includes('heel')) return 'Ayak Sakatlığı';
    if (r.includes('head') || r.includes('concussion')) return 'Kafa Travması';
    if (r.includes('broken') || r.includes('fracture')) return 'Kırık';
    if (r.includes('surgery') || r.includes('operation')) return 'Ameliyat Sonrası Tedavi';
    if (r.includes('illness') || r.includes('virus') || r.includes('flu')) return 'Hastalık';
    if (r.includes('knock') || r.includes('bruise')) return 'Darbe / Ağrı';
    if (r.includes('fitness') || r.includes('conditioning')) return 'Kondisyon Eksiği';
    if (r.includes('red card')) return 'Kırmızı Kart Cezalısı';
    if (r.includes('yellow card')) return 'Sarı Kart Cezalısı';
    if (r.includes('suspended') || r.includes('suspension')) return 'Kart / Disiplin Cezalısı';
    if (r.includes('international') || r.includes('national')) return 'Milli Takımda';
    if (r.includes('inactive') || r.includes('coach') || r.includes('ineligible')) return 'Statü / Kadro Dışı';
    if (t.includes('questionable') || r.includes('doubtful')) return 'Durumu Şüpheli';
    return rawReason || 'Kadroda Yok';
  };

  const getShortPlayerLabel = (fullName: string): string => {
    const clean = String(fullName || '').trim();
    if (!clean) return '';
    const parts = clean.split(/\s+/);
    if (parts.length === 1) return clean.length > 12 ? `${clean.slice(0, 11)}.` : clean;
    const last = parts[parts.length - 1];
    return last.length > 12 ? `${last.slice(0, 11)}.` : last;
  };

  const buildPitchFormationRows = (players: any[], formation: string, isAway: boolean): any[][] => {
    if (!players || players.length === 0) return [];

    const withGrid = players.filter((p) => p.grid && String(p.grid).includes(':'));
    let rows: any[][] = [];

    if (withGrid.length >= Math.min(8, players.length)) {
      const rowMap: Record<number, { col: number; p: any }[]> = {};
      players.forEach((p, idx) => {
        const gParts = String(p.grid || '').split(':');
        const rNum = parseInt(gParts[0], 10) || (idx === 0 ? 1 : 2);
        const cNum = parseInt(gParts[1], 10) || idx + 1;
        if (!rowMap[rNum]) rowMap[rNum] = [];
        rowMap[rNum].push({ col: cNum, p });
      });

      rows = Object.keys(rowMap)
        .map(Number)
        .sort((a, b) => a - b)
        .map((rk) =>
          rowMap[rk]
            .sort((a, b) => (isAway ? b.col - a.col : a.col - b.col))
            .map((x) => x.p)
        );
    } else {
      const fNums = String(formation || '')
        .split('-')
        .map((n) => parseInt(n.trim(), 10))
        .filter((n) => !isNaN(n) && n > 0);
      const counts =
        fNums.reduce((s, n) => s + n, 0) === players.length - 1
          ? [1, ...fNums]
          : [1, 4, 3, 3];

      let cursor = 0;
      counts.forEach((cnt) => {
        const slice = players.slice(cursor, cursor + cnt);
        if (slice.length > 0) {
          rows.push(isAway ? [...slice].reverse() : slice);
        }
        cursor += cnt;
      });
      if (cursor < players.length) {
        rows.push(players.slice(cursor));
      }
    }

    return isAway ? [...rows].reverse() : rows;
  };

  const [matchInsightsMap, setMatchInsightsMap] = useState<Record<string, any>>({});
  const [insightLoadingMap, setInsightLoadingMap] = useState<Record<string, boolean>>({});
  const insightMemCacheRef = useRef<Record<number, any>>({});
  const insightInFlightRef = useRef<Set<string>>(new Set());

  const normalizeArchiveAlias = (rawName: string): string => {
    const k = normKey(rawName);
    const aliasDict: Record<string, string> = {
      PSG: 'Paris Saint Germain',
      'PARIS SAINT GERMAIN': 'Paris Saint Germain',
      'MAMELODI SUNDOWNS': 'Mamelodi Sundowns',
      'MAMELODI SUNDOWNS FC': 'Mamelodi Sundowns',
      'MAN CITY': 'Manchester City',
      'MANCHESTER CITY': 'Manchester City',
      'MAN UNITED': 'Manchester United',
      'MAN UTD': 'Manchester United',
      'MANCHESTER UNITED': 'Manchester United',
      'ATL MADRID': 'Atletico Madrid',
      'ATLETICO MADRID': 'Atletico Madrid',
      'BAYERN MUNIH': 'Bayern Munich',
      KOPENHAG: 'FC Copenhagen',
      'FC KOPENHAG': 'FC Copenhagen',
      'SPORTING LIZBON': 'Sporting CP',
      SPORTING: 'Sporting CP',
      KIZILYILDIZ: 'Crvena Zvezda',
      'M GLADBACH': 'Borussia Monchengladbach',
      MONCHENGLADBACH: 'Borussia Monchengladbach',
      'CLUB BRUGGE': 'Club Brugge KV',
      BRUGGE: 'Club Brugge KV',
      OLIMPIAKOS: 'Olympiakos Piraeus',
      OLYMPIAKOS: 'Olympiakos Piraeus',
      FERENCVAROS: 'Ferencvarosi TC',
      'AZ ALKMAAR': 'AZ Alkmaar',
      'SPARTA PRAG': 'Sparta Praha',
      'SLAVIA PRAG': 'Slavia Praha',
      'VIKTORIA PLZEN': 'Plzen',
      'DINAMO ZAGREB': 'Dinamo Zagreb',
      'YOUNG BOYS': 'BSC Young Boys',
      'STURM GRAZ': 'Sturm Graz',
      'ATHLETIC BILBAO': 'Athletic Club',
      'GLASGOW RANGERS': 'Rangers',
      WOLVES: 'Wolverhampton',
      SPURS: 'Tottenham',
      'NOTTM FOREST': 'Nottingham Forest',
      QPR: 'Queens Park Rangers'
    };
    return aliasDict[k] || rawName;
  };

  const persistRepairedMatchApiId = (bMatch: BulletinMatch, repairedId: number | null) => {
    if (!bMatch?.week_num || !bMatch?.id) return;
    const uidNum = getUniqueMatchId(bMatch.week_num, bMatch.id);
    const uidStr = String(uidNum);

    setBulletinMatches((prev) =>
      prev.map((item) =>
        item.week_num === bMatch.week_num && item.id === bMatch.id
          ? { ...item, apiMatchId: repairedId || 0 }
          : item
      )
    );

    setLiveMap((prev) => {
      if (!prev[uidStr]) return prev;
      return {
        ...prev,
        [uidStr]: {
          ...prev[uidStr],
          api_match_id: repairedId
        }
      };
    });

    supabase
      .from('matches_bulletin')
      .update({ api_match_id: repairedId })
      .eq('week_num', bMatch.week_num)
      .eq('match_index', bMatch.id)
      .then(() => {});

    supabase
      .from('live_matches')
      .update({ api_match_id: repairedId })
      .eq('id', uidNum)
      .then(() => {});
  };

  const resolveFixtureIdForMatch = async (
    initialApiId: number,
    fallbackMatch?: BulletinMatch,
    expectedScore?: { h: string; a: string }
  ): Promise<number> => {
    if (initialApiId && initialApiId > 0) return initialApiId;

    // Takım isimlerine bağlı önbellek anahtarı (sıra kaymalarında eski maçın ID'sini asla okumaz)
    const localMapKey =
      fallbackMatch?.week_num && fallbackMatch?.id && fallbackMatch?.homeTeam
        ? `etml_fix_v3_${fallbackMatch.week_num}_${fallbackMatch.id}_${cleanTeamToken(
            fallbackMatch.homeTeam
          )}_${cleanTeamToken(fallbackMatch.awayTeam)}`
        : '';

    if (localMapKey) {
      const savedLocalId = Number(localStorage.getItem(localMapKey) || '0');
      if (savedLocalId > 0) return savedLocalId;
    }

    if (!fallbackMatch?.date) return 0;

    const cleanDate = String(fallbackMatch.date || '').trim();
    let baseIso = '';
    const dmy = cleanDate.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
    if (dmy) {
      baseIso = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    } else {
      const ymd = cleanDate.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
      if (ymd) {
        baseIso = `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
      }
    }
    if (!baseIso) return 0;

    const shiftIso = (iso: string, deltaDays: number): string => {
      const dt = new Date(`${iso}T12:00:00Z`);
      if (isNaN(dt.getTime())) return '';
      dt.setUTCDate(dt.getUTCDate() + deltaDays);
      return dt.toISOString().slice(0, 10);
    };

    const apiHeaders = {
      'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
      'x-rapidapi-host': 'v3.football.api-sports.io'
    };

    const hTeamNorm = normalizeArchiveAlias(fallbackMatch.homeTeam);
    const aTeamNorm = normalizeArchiveAlias(fallbackMatch.awayTeam);
    const candidateDates = [baseIso, shiftIso(baseIso, 1), shiftIso(baseIso, -1)].filter(Boolean);

    for (const isoDate of candidateDates) {
      try {
        const dRes = await fetch(
          `https://v3.football.api-sports.io/fixtures?date=${isoDate}&timezone=Europe/Istanbul`,
          { headers: apiHeaders, cache: 'no-store' }
        );
        const rem = dRes.headers.get('x-ratelimit-requests-remaining');
        if (rem !== null) setApiQuotaRem(rem);
        const dJson = await dRes.json();
        const pool: any[] = Array.isArray(dJson?.response) ? dJson.response : [];

        let found = pool.find((f: any) =>
          doesApiFixtureMatchTeams(fallbackMatch, f?.teams?.home?.name, f?.teams?.away?.name)
        );

        if (!found && expectedScore) {
          const expH = Number(expectedScore.h);
          const expA = Number(expectedScore.a);
          if (!isNaN(expH) && !isNaN(expA)) {
            found = pool.find((f: any) => {
              if (Number(f?.goals?.home) !== expH || Number(f?.goals?.away) !== expA) return false;
              const homeOk =
                smartTeamMatch(fallbackMatch.homeTeam, f?.teams?.home?.name) ||
                smartTeamMatch(hTeamNorm, f?.teams?.home?.name);
              const awayOk =
                smartTeamMatch(fallbackMatch.awayTeam, f?.teams?.away?.name) ||
                smartTeamMatch(aTeamNorm, f?.teams?.away?.name);
              return homeOk && awayOk;
            });
          }
        }

        if (found?.fixture?.id) {
          const foundId = Number(found.fixture.id);
          if (localMapKey) {
            try {
              localStorage.setItem(localMapKey, String(foundId));
            } catch {}
          }
          persistRepairedMatchApiId(fallbackMatch, foundId);
          return foundId;
        }
      } catch {}
    }

    return 0;
  };

  const fetchMatchInsightByFixtureId = async (
    targetId: number,
    bulKey?: string
  ): Promise<any | null> => {
    if (!targetId || targetId <= 0) return null;

    if (insightMemCacheRef.current[targetId]) {
      const mem = insightMemCacheRef.current[targetId];
      setMatchInsightsMap((prev) => ({
        ...prev,
        [`fix:${targetId}`]: mem,
        ...(bulKey ? { [bulKey]: mem } : {})
      }));
      return mem;
    }

    const sessionCacheKey = `etml_insight_v1_${targetId}`;
    try {
      const rawSaved = sessionStorage.getItem(sessionCacheKey);
      if (rawSaved) {
        const parsed = JSON.parse(rawSaved);
        if (parsed?.ts && Date.now() - parsed.ts < 3 * 3600_000 && parsed.data) {
          insightMemCacheRef.current[targetId] = parsed.data;
          setMatchInsightsMap((prev) => ({
            ...prev,
            [`fix:${targetId}`]: parsed.data,
            ...(bulKey ? { [bulKey]: parsed.data } : {})
          }));
          return parsed.data;
        }
      }
    } catch {}

    const apiHeaders = {
      'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
      'x-rapidapi-host': 'v3.football.api-sports.io'
    };

    const parsePct = (val: any): number => {
      const n = parseFloat(String(val ?? '0').replace('%', '').trim());
      return Number.isFinite(n) ? Math.max(0, n) : 0;
    };

    const computePoissonScores = (
      hPct: number,
      dPct: number,
      aPct: number,
      avgGoalsHint = 2.55
    ) => {
      const safeTotal = Math.max(
        1.75,
        Math.min(3.5, Number.isFinite(avgGoalsHint) && avgGoalsHint > 0.8 ? avgGoalsHint : 2.55)
      );
      const hW = Math.max(8, hPct) + dPct * 0.48;
      const aW = Math.max(8, aPct) + dPct * 0.48;
      const shareH = Math.max(0.18, Math.min(0.82, hW / (hW + aW || 1)));
      const lamH = Math.max(0.35, safeTotal * shareH);
      const lamA = Math.max(0.35, safeTotal * (1 - shareH));

      const fact = [1, 1, 2, 6, 24, 120];
      const pois = (lam: number, k: number) => (Math.pow(lam, k) * Math.exp(-lam)) / fact[k];

      const pool: { score: string; rawP: number }[] = [];
      let sumP = 0;
      for (let h = 0; h <= 5; h++) {
        const pH = pois(lamH, h);
        for (let a = 0; a <= 5; a++) {
          const p = pH * pois(lamA, a);
          pool.push({ score: `${h}-${a}`, rawP: p });
          sumP += p;
        }
      }
      if (sumP <= 0) {
        return [
          { score: '1-0', pct: 14 },
          { score: '1-1', pct: 12 },
          { score: '2-0', pct: 11 },
          { score: '2-1', pct: 10 }
        ];
      }
      return pool
        .sort((x, y) => y.rawP - x.rawP)
        .slice(0, 4)
        .map((it) => ({
          score: it.score,
          pct: Math.max(1, Math.round((it.rawP / sumP) * 100))
        }));
    };

    try {
      const [predRes, oddsRes] = await Promise.all([
        fetch(`https://v3.football.api-sports.io/predictions?fixture=${targetId}`, {
          headers: apiHeaders,
          cache: 'no-store'
        }).catch(() => null),
        fetch(`https://v3.football.api-sports.io/odds?fixture=${targetId}`, {
          headers: apiHeaders,
          cache: 'no-store'
        }).catch(() => null)
      ]);

      const remHdr =
        oddsRes?.headers?.get('x-ratelimit-requests-remaining') ||
        predRes?.headers?.get('x-ratelimit-requests-remaining');
      if (remHdr) setApiQuotaRem(remHdr);

      const predJson = predRes ? await predRes.json().catch(() => null) : null;
      const oddsJson = oddsRes ? await oddsRes.json().catch(() => null) : null;

      const predObj = predJson?.response?.[0] || null;
      const bookmakers: any[] = Array.isArray(oddsJson?.response?.[0]?.bookmakers)
        ? oddsJson.response[0].bookmakers
        : [];

      // Bet365 (id: 8) varsa öncelik ver, yoksa oran açan ilk sağlayıcıyı al
      const orderedBms = [
        ...bookmakers.filter((b: any) => Number(b?.id) === 8),
        ...bookmakers.filter((b: any) => Number(b?.id) !== 8)
      ];

      let homePct = 0;
      let drawPct = 0;
      let awayPct = 0;
      let pctSource: 'ODDS' | 'PREDICTIONS' = 'PREDICTIONS';

      // 1) GERÇEK 1X2 ORANLARINDAN NET YÜZDE (%63 - %21 - %16)
      for (const bm of orderedBms) {
        const mwBet = (bm?.bets || []).find(
          (bt: any) =>
            Number(bt?.id) === 1 ||
            String(bt?.name || '').toLowerCase() === 'match winner'
        );
        if (!mwBet || !Array.isArray(mwBet.values)) continue;

        const findOdd = (labels: string[]) => {
          const hit = mwBet.values.find((v: any) =>
            labels.includes(String(v?.value || '').toLowerCase())
          );
          const n = parseFloat(String(hit?.odd || '0'));
          return Number.isFinite(n) && n > 1 ? n : 0;
        };

        const oH = findOdd(['home', '1']);
        const oD = findOdd(['draw', 'x']);
        const oA = findOdd(['away', '2']);
        if (oH > 1 && oD > 1 && oA > 1) {
          const iH = 1 / oH;
          const iD = 1 / oD;
          const iA = 1 / oA;
          const iSum = iH + iD + iA;
          homePct = Math.round((iH / iSum) * 100);
          drawPct = Math.round((iD / iSum) * 100);
          awayPct = Math.max(0, 100 - homePct - drawPct);
          pctSource = 'ODDS';
          break;
        }
      }

      // 2) ORAN HENÜZ AÇILMADIYSA /predictions YÜZDESİNİ KULLAN
      if (homePct + drawPct + awayPct <= 0 && predObj) {
        const pH = parsePct(predObj?.predictions?.percent?.home);
        const pD = parsePct(predObj?.predictions?.percent?.draw);
        const pA = parsePct(predObj?.predictions?.percent?.away);
        const cH = parsePct(predObj?.comparison?.total?.home);
        const cA = parsePct(predObj?.comparison?.total?.away);

        if (
          cH + cA > 0 &&
          ((pH === 45 && pD === 45) || (pA === 45 && pD === 45) || (pH === 50 && pD === 50))
        ) {
          const dEst = Math.round(
            Math.max(19, Math.min(31, 29 - Math.abs(cH - cA) * 0.18))
          );
          const rem = 100 - dEst;
          const mixH = pH * 0.5 + cH * 0.5;
          const mixA = pA * 0.5 + cA * 0.5;
          const mixSum = mixH + mixA || 1;
          homePct = Math.round((rem * mixH) / mixSum);
          drawPct = dEst;
          awayPct = Math.max(0, 100 - homePct - drawPct);
        } else if (pH + pD + pA > 0) {
          const pSum = pH + pD + pA;
          homePct = Math.round((pH / pSum) * 100);
          drawPct = Math.round((pD / pSum) * 100);
          awayPct = Math.max(0, 100 - homePct - drawPct);
        }
      }

      // 3) EN OLASI SKORLAR (2-0, 1-0, 1-1, 0-1...)
      let topScores: { score: string; pct: number; odd?: string }[] = [];
      for (const bm of orderedBms) {
        const csBet = (bm?.bets || []).find((bt: any) => {
          const bId = Number(bt?.id);
          const bNm = String(bt?.name || '').toLowerCase();
          return (
            bId === 10 ||
            bNm === 'exact score' ||
            bNm === 'correct score'
          );
        });
        if (!csBet || !Array.isArray(csBet.values) || csBet.values.length < 4) continue;

        let sumImp = 0;
        const parsedScores: { score: string; imp: number; odd: string }[] = [];
        csBet.values.forEach((v: any) => {
          const oddNum = parseFloat(String(v?.odd || '0'));
          if (!Number.isFinite(oddNum) || oddNum <= 1) return;
          const imp = 1 / oddNum;
          sumImp += imp;
          const rawVal = String(v?.value || '').trim();
          const mSc = rawVal.match(/^(\d+)\s*[:\-]\s*(\d+)$/);
          if (mSc) {
            parsedScores.push({
              score: `${mSc[1]}-${mSc[2]}`,
              imp,
              odd: oddNum.toFixed(2)
            });
          }
        });

        if (parsedScores.length >= 3 && sumImp > 0) {
          topScores = parsedScores
            .sort((a, b) => b.imp - a.imp)
            .slice(0, 4)
            .map((x) => ({
              score: x.score,
              pct: Math.max(1, Math.round((x.imp / sumImp) * 100)),
              odd: x.odd
            }));
          break;
        }
      }

      if (topScores.length === 0 && homePct + drawPct + awayPct > 0) {
        const hFor = parseFloat(
          predObj?.teams?.home?.league?.goals?.for?.average?.total || '0'
        );
        const hAgn = parseFloat(
          predObj?.teams?.home?.league?.goals?.against?.average?.total || '0'
        );
        const aFor = parseFloat(
          predObj?.teams?.away?.league?.goals?.for?.average?.total || '0'
        );
        const aAgn = parseFloat(
          predObj?.teams?.away?.league?.goals?.against?.average?.total || '0'
        );
        const avgHint =
          hFor > 0 && aFor > 0 ? (hFor + aAgn) / 2 + (aFor + hAgn) / 2 : 2.55;
        topScores = computePoissonScores(homePct, drawPct, awayPct, avgHint);
      }

      const compRaw = predObj?.comparison;
      const comparison =
        compRaw && (parsePct(compRaw?.total?.home) > 0 || parsePct(compRaw?.form?.home) > 0)
          ? {
              formH: parsePct(compRaw?.form?.home) || 50,
              formA: parsePct(compRaw?.form?.away) || 50,
              attH: parsePct(compRaw?.att?.home) || 50,
              attA: parsePct(compRaw?.att?.away) || 50,
              defH: parsePct(compRaw?.def?.home) || 50,
              defA: parsePct(compRaw?.def?.away) || 50,
              totalH: parsePct(compRaw?.total?.home) || 50,
              totalA: parsePct(compRaw?.total?.away) || 50
            }
          : null;

      const h2hList = Array.isArray(predObj?.h2h)
        ? predObj.h2h
            .filter(
              (hx: any) =>
                hx?.goals?.home !== null &&
                hx?.goals?.home !== undefined &&
                hx?.goals?.away !== null &&
                hx?.goals?.away !== undefined
            )
            .slice(0, 4)
            .map((hx: any) => {
              const dt = hx?.fixture?.date ? new Date(hx.fixture.date) : null;
              const dateTxt =
                dt && !isNaN(dt.getTime())
                  ? dt.toLocaleDateString('tr-TR', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric'
                    })
                  : '';
              return {
                date: dateTxt,
                homeName: hx?.teams?.home?.name || '',
                awayName: hx?.teams?.away?.name || '',
                homeGoals: Number(hx.goals.home),
                awayGoals: Number(hx.goals.away)
              };
            })
        : [];

      if (homePct + drawPct + awayPct <= 0 && topScores.length === 0 && !comparison) {
        return null;
      }

      const builtInsight = {
        fixtureId: targetId,
        homePct,
        drawPct,
        awayPct,
        pctSource,
        topScores,
        comparison,
        h2h: h2hList
      };

      insightMemCacheRef.current[targetId] = builtInsight;
      try {
        sessionStorage.setItem(
          sessionCacheKey,
          JSON.stringify({ ts: Date.now(), data: builtInsight })
        );
      } catch {}

      setMatchInsightsMap((prev) => ({
        ...prev,
        [`fix:${targetId}`]: builtInsight,
        ...(bulKey ? { [bulKey]: builtInsight } : {})
      }));

      return builtInsight;
    } catch {
      return null;
    }
  };

  // Tahmin sekmesinde açılan stadyum kartları için kazanma yüzdelerini ve olası skorları otomatik yükle
  useEffect(() => {
    if (bottomTab !== 'TAHMIN') return;
    const weekList = bulletinMatches.filter((m) => m.week_num === activePredWeek);
    const openedMatches = weekList.filter((m) =>
      Boolean(expandedPredCards[String(getUniqueMatchId(m.week_num, m.id))])
    );
    if (openedMatches.length === 0) return;

    let cancelled = false;
    (async () => {
      for (const m of openedMatches) {
        if (cancelled) break;
        const bulKey = `bul:${m.week_num}-${m.id}`;
        const uidStr = String(getUniqueMatchId(m.week_num, m.id));
        const rawApi = liveMap[uidStr]?.api_match_id || m.apiMatchId;
        const knownId =
          rawApi && !String(rawApi).startsWith('manuel-') ? Number(rawApi) : 0;

        if (
          matchInsightsMap[bulKey] ||
          (knownId > 0 && matchInsightsMap[`fix:${knownId}`]) ||
          insightInFlightRef.current.has(bulKey)
        ) {
          continue;
        }

        insightInFlightRef.current.add(bulKey);
        setInsightLoadingMap((p) => ({ ...p, [bulKey]: true }));
        try {
          const resolvedId = await resolveFixtureIdForMatch(knownId, m);
          if (!cancelled && resolvedId > 0) {
            await fetchMatchInsightByFixtureId(resolvedId, bulKey);
          }
        } finally {
          insightInFlightRef.current.delete(bulKey);
          if (!cancelled) {
            setInsightLoadingMap((p) => {
              const copy = { ...p };
              delete copy[bulKey];
              return copy;
            });
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [bottomTab, activePredWeek, expandedPredCards, bulletinMatches, liveMap]);

  const openFotmobMatchModal = async (
    apiFixtureId: number,
    _statusShort = 'LIVE',
    fallbackMatch?: BulletinMatch,
    expectedScore?: { h: string; a: string }
  ) => {
    setFotmobModalTab('EVENTS');
    setActiveFotmobCategory(fallbackMatch?.category || '');
    setFotmobModalData(null);
    setFotmobModalLoading(true);
    setActiveFotmobFixtureId(apiFixtureId > 0 ? apiFixtureId : -1);

    const apiHeaders = {
      'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
      'x-rapidapi-host': 'v3.football.api-sports.io'
    };

    try {
      const preferredSeedId =
        (fallbackMatch?.apiMatchId && fallbackMatch.apiMatchId > 0
          ? fallbackMatch.apiMatchId
          : 0) || apiFixtureId;

      let targetId = await resolveFixtureIdForMatch(
        preferredSeedId,
        fallbackMatch,
        expectedScore
      );

      if (!targetId || targetId <= 0) {
        setFotmobModalLoading(false);
        return;
      }
      setActiveFotmobFixtureId(targetId);

      const bulKey =
        fallbackMatch?.week_num && fallbackMatch?.id
          ? `bul:${fallbackMatch.week_num}-${fallbackMatch.id}`
          : undefined;

      const cacheTtlMs = _statusShort === 'FT' ? 12 * 3600_000 : 25_000;
      const cached = fotmobDetailCacheRef.current[targetId];
      if (cached && Date.now() - cached.ts < cacheTtlMs) {
        const cacheMatchesTeams = doesApiFixtureMatchTeams(
          fallbackMatch,
          cached.data?.homeTeam?.name,
          cached.data?.awayTeam?.name
        );
        if (cacheMatchesTeams) {
          if (!cached.data?.insight) {
            const ins = await fetchMatchInsightByFixtureId(targetId, bulKey);
            if (ins) cached.data.insight = ins;
          }
          setFotmobModalData({ ...cached.data });
          setFotmobModalLoading(false);
          return;
        }
        // Önbellekteki ID başka maça (kaymış sıraya) aitse sıfırdan gerçek maçı bul!
        targetId = await resolveFixtureIdForMatch(0, fallbackMatch, expectedScore);
        if (!targetId || targetId <= 0) {
          if (fallbackMatch) persistRepairedMatchApiId(fallbackMatch, null);
          setFotmobModalLoading(false);
          return;
        }
        setActiveFotmobFixtureId(targetId);
      }

      let [fixRes, injRes, insightData] = await Promise.all([
        fetch(
          `https://v3.football.api-sports.io/fixtures?id=${targetId}&timezone=Europe/Istanbul`,
          { headers: apiHeaders, cache: 'no-store' }
        ),
        fetch(`https://v3.football.api-sports.io/injuries?fixture=${targetId}`, {
          headers: apiHeaders,
          cache: 'no-store'
        }).catch(() => null),
        fetchMatchInsightByFixtureId(targetId, bulKey)
      ]);

      const remHdr = fixRes.headers.get('x-ratelimit-requests-remaining');
      if (remHdr !== null) setApiQuotaRem(remHdr);

      let json = await fixRes.json();
      let fix = json?.response?.[0];

      // KRİTİK KONTROL: Gelen API maçı tıklanan bülten maçıyla uyuşmuyorsa (Örn: PSV yerine Sporting geldiyse) anında reddet ve doğrusunu çek!
      if (
        fix &&
        fallbackMatch?.homeTeam &&
        fallbackMatch?.awayTeam &&
        !doesApiFixtureMatchTeams(
          fallbackMatch,
          fix?.teams?.home?.name,
          fix?.teams?.away?.name
        )
      ) {
        const repairedId = await resolveFixtureIdForMatch(0, fallbackMatch, expectedScore);
        if (!repairedId || repairedId <= 0 || repairedId === targetId) {
          persistRepairedMatchApiId(fallbackMatch, null);
          setFotmobModalLoading(false);
          return;
        }
        targetId = repairedId;
        setActiveFotmobFixtureId(targetId);
        [fixRes, injRes, insightData] = await Promise.all([
          fetch(
            `https://v3.football.api-sports.io/fixtures?id=${targetId}&timezone=Europe/Istanbul`,
            { headers: apiHeaders, cache: 'no-store' }
          ),
          fetch(`https://v3.football.api-sports.io/injuries?fixture=${targetId}`, {
            headers: apiHeaders,
            cache: 'no-store'
          }).catch(() => null),
          fetchMatchInsightByFixtureId(targetId, bulKey)
        ]);
        json = await fixRes.json();
        fix = json?.response?.[0];
      }

      if (!fix) {
        setFotmobModalLoading(false);
        return;
      }

      const injJson = injRes ? await injRes.json().catch(() => null) : null;
      const rawInjuries: any[] = Array.isArray(injJson?.response) ? injJson.response : [];

      const photoById: Record<number, string> = {};
      const ratingById: Record<number, string> = {};
      const ratedCandidates: Array<{
        id: number;
        name: string;
        photo: string;
        teamId: number;
        teamName: string;
        teamLogo: string;
        rating: string;
        ratingNum: number;
        goals: number;
        assists: number;
        minutes: number;
      }> = [];

      (fix.players || []).forEach((tp: any) => {
        const tId = Number(tp?.team?.id || 0);
        const tName = String(tp?.team?.name || '');
        const tLogo = String(tp?.team?.logo || '');
        (tp.players || []).forEach((pItem: any) => {
          const pid = Number(pItem?.player?.id || 0);
          if (pid > 0) {
            const pPhoto =
              pItem?.player?.photo ||
              `https://media.api-sports.io/football/players/${pid}.png`;
            photoById[pid] = pPhoto;
            const st0 = pItem?.statistics?.[0] || {};
            const rtRaw = st0?.games?.rating;
            const rtNum = rtRaw ? parseFloat(String(rtRaw)) : 0;
            if (rtNum > 0 && !isNaN(rtNum)) {
              const rtFixed = rtNum.toFixed(1);
              ratingById[pid] = rtFixed;
              ratedCandidates.push({
                id: pid,
                name: String(pItem?.player?.name || ''),
                photo: pPhoto,
                teamId: tId,
                teamName: tName,
                teamLogo: tLogo,
                rating: rtFixed,
                ratingNum: rtNum,
                goals: Number(st0?.goals?.total || 0),
                assists: Number(st0?.goals?.assists || 0),
                minutes: Number(st0?.games?.minutes || 0)
              });
            }
          }
        });
      });

      ratedCandidates.sort(
        (a, b) =>
          b.ratingNum - a.ratingNum ||
          b.goals - a.goals ||
          b.assists - a.assists ||
          b.minutes - a.minutes
      );
      const manOfTheMatch =
        ratedCandidates[0] && ratedCandidates[0].ratingNum >= 6.5
          ? ratedCandidates[0]
          : null;

      const homeId = Number(fix.teams?.home?.id || 0);
      const awayId = Number(fix.teams?.away?.id || 0);
      let runH = 0;
      let runA = 0;

      const playerMatchBadges: Record<
        number,
        {
          goals: number;
          yellow: boolean;
          red: boolean;
          subOutMin: number | null;
          subInMin: number | null;
          subPartner: string;
        }
      > = {};

      const ensureBadge = (pid: number) => {
        if (!playerMatchBadges[pid]) {
          playerMatchBadges[pid] = {
            goals: 0,
            yellow: false,
            red: false,
            subOutMin: null,
            subInMin: null,
            subPartner: ''
          };
        }
        return playerMatchBadges[pid];
      };

      const richEvents = (fix.events || []).map((ev: any) => {
        const isHome =
          (homeId > 0 && Number(ev.team?.id) === homeId) ||
          smartTeamMatch(fix.teams?.home?.name || '', ev.team?.name || '');
        const isValidGoal =
          ev.type === 'Goal' &&
          ev.detail !== 'Missed Penalty' &&
          !String(ev.comments || '').toLowerCase().includes('shootout');

        let runningScore = '';
        if (isValidGoal) {
          if (isHome) runH += 1;
          else runA += 1;
          runningScore = `${runH} - ${runA}`;
        }

        const pId = Number(ev.player?.id || 0);
        const aId = Number(ev.assist?.id || 0);
        const elMin = Number(ev.time?.elapsed || 0);

        if (isValidGoal && pId > 0) {
          ensureBadge(pId).goals += 1;
        } else if (ev.type === 'Card' && pId > 0) {
          const dLow = String(ev.detail || '').toLowerCase();
          if (dLow.includes('red') || dLow.includes('second')) ensureBadge(pId).red = true;
          else ensureBadge(pId).yellow = true;
        } else if (ev.type === 'subst') {
          if (pId > 0) {
            ensureBadge(pId).subOutMin = elMin;
            ensureBadge(pId).subPartner = ev.assist?.name || '';
          }
          if (aId > 0) {
            ensureBadge(aId).subInMin = elMin;
            ensureBadge(aId).subPartner = ev.player?.name || '';
          }
        }

        const methodLabel = formatFotmobEventMethod(
          ev.type || '',
          ev.detail || '',
          ev.comments || ''
        );

        return {
          type: ev.type || '',
          detail: ev.detail || '',
          comments: ev.comments || '',
          methodLabel,
          elapsed: elMin,
          extra: ev.time?.extra ?? null,
          teamId: ev.team?.id,
          isHome,
          playerId: pId,
          playerName: ev.player?.name || '',
          playerPhoto:
            pId > 0
              ? photoById[pId] || `https://media.api-sports.io/football/players/${pId}.png`
              : '',
          assistId: aId,
          assistName: ev.assist?.name || '',
          assistPhoto:
            aId > 0
              ? photoById[aId] || `https://media.api-sports.io/football/players/${aId}.png`
              : '',
          runningScore
        };
      });

      const mapSquadPlayer = (item: any) => {
        const pid = Number(item?.player?.id || 0);
        const b = pid > 0 ? playerMatchBadges[pid] : undefined;
        const rawName = item?.player?.name || '';
        return {
          id: pid,
          number: item?.player?.number ?? '',
          name: rawName,
          shortName: getShortPlayerLabel(rawName),
          pos: item?.player?.pos || '',
          grid: item?.player?.grid || '',
          photo:
            pid > 0
              ? photoById[pid] || `https://media.api-sports.io/football/players/${pid}.png`
              : '',
          rating: pid > 0 ? ratingById[pid] || '' : '',
          goals: b?.goals || 0,
          yellow: Boolean(b?.yellow),
          red: Boolean(b?.red),
          subOutMin: b?.subOutMin ?? null,
          subInMin: b?.subInMin ?? null,
          subPartner: b?.subPartner || ''
        };
      };

      const mappedLineups = (fix.lineups || []).map((ln: any, idx: number) => {
        const isAwayTeam =
          (awayId > 0 && Number(ln.team?.id) === awayId) || idx === 1;
        const startList = (ln.startXI || []).map(mapSquadPlayer);
        const subList = (ln.substitutes || []).map(mapSquadPlayer);
        const formStr = ln.formation || '';

        return {
          teamId: ln.team?.id,
          isAway: isAwayTeam,
          teamName: ln.team?.name || '',
          teamLogo: ln.team?.logo || '',
          formation: formStr,
          coachName: ln.coach?.name || '',
          coachPhoto: ln.coach?.photo || '',
          startXI: startList,
          pitchRows: buildPitchFormationRows(startList, formStr, isAwayTeam),
          substitutes: subList
        };
      });

      const mappedInjuries = rawInjuries.map((inj: any) => {
        const pid = Number(inj.player?.id || 0);
        const isHome =
          (homeId > 0 && Number(inj.team?.id) === homeId) ||
          smartTeamMatch(fix.teams?.home?.name || '', inj.team?.name || '');
        const isQuestionable = String(inj.player?.type || '')
          .toLowerCase()
          .includes('questionable');
        return {
          playerId: pid,
          playerName: inj.player?.name || '',
          playerPhoto:
            inj.player?.photo ||
            (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : ''),
          teamId: inj.team?.id,
          teamName: inj.team?.name || '',
          teamLogo: inj.team?.logo || '',
          isHome,
          isQuestionable,
          reasonTr: translateInjuryReason(inj.player?.reason || '', inj.player?.type || '')
        };
      });

      let standingsRows: any[] = [];
      const lgId = Number(fix.league?.id || 0);
      const lgSeason = Number(fix.league?.season || 2026);
      if (lgId > 0) {
        const stCacheKey = `${lgId}-${lgSeason}`;
        if (standingsCacheRef.current[stCacheKey]) {
          standingsRows = standingsCacheRef.current[stCacheKey];
        } else {
          try {
            const stRes = await fetch(
              `https://v3.football.api-sports.io/standings?league=${lgId}&season=${lgSeason}`,
              { headers: apiHeaders, cache: 'no-store' }
            );
            const stJson = await stRes.json();
            const groups: any[][] = stJson?.response?.[0]?.league?.standings || [];
            if (groups.length > 0) {
              const matchingGroup =
                groups.find((grp) =>
                  (grp || []).some(
                    (r: any) =>
                      Number(r?.team?.id) === homeId || Number(r?.team?.id) === awayId
                  )
                ) || groups[0];

              standingsRows = (matchingGroup || []).map((r: any) => ({
                rank: r.rank,
                teamId: Number(r.team?.id || 0),
                teamName: r.team?.name || '',
                teamLogo: r.team?.logo || '',
                played: r.all?.played ?? 0,
                win: r.all?.win ?? 0,
                draw: r.all?.draw ?? 0,
                lose: r.all?.lose ?? 0,
                goalsDiff: r.goalsDiff ?? 0,
                points: r.points ?? 0,
                form: r.form || ''
              }));
              standingsCacheRef.current[stCacheKey] = standingsRows;
            }
          } catch {}
        }
      }

      const mappedStats = (fix.statistics || []).map((stItem: any) => ({
        teamId: stItem.team?.id,
        items: stItem.statistics || []
      }));

      const stShort = String(fix.fixture?.status?.short || '').toUpperCase();
      const stElapsed = fix.fixture?.status?.elapsed ?? null;
      const stExtra = fix.fixture?.status?.extra ?? null;

      const hasMatchStarted = [
        '1H',
        'HT',
        '2H',
        'ET',
        'BT',
        'P',
        'LIVE',
        'FT',
        'AET',
        'PEN',
        'FINISHED'
      ].includes(stShort);
      const hasSecondHalfStarted = [
        '2H',
        'ET',
        'BT',
        'P',
        'FT',
        'AET',
        'PEN',
        'FINISHED'
      ].includes(stShort);

      // İlk 1-3 dakikada canlı pas istatistiğinden santrayı yapan takım yakalanırsa hafızaya al
      const koStorageKey = `etml_ko_starter_${targetId}`;
      let kickoffStarterName = '';
      try {
        kickoffStarterName = localStorage.getItem(koStorageKey) || '';
      } catch {}

      if (
        !kickoffStarterName &&
        hasMatchStarted &&
        Number(stElapsed) > 0 &&
        Number(stElapsed) <= 3
      ) {
        const hPass = Number(
          mappedStats[0]?.items?.find((x: any) => x.type === 'Total passes')?.value || 0
        );
        const aPass = Number(
          mappedStats[1]?.items?.find((x: any) => x.type === 'Total passes')?.value || 0
        );
        if (hPass > 0 && aPass === 0) {
          kickoffStarterName = fix.teams?.home?.name || '';
        } else if (aPass > 0 && hPass === 0) {
          kickoffStarterName = fix.teams?.away?.name || '';
        }
        if (kickoffStarterName) {
          try {
            localStorage.setItem(koStorageKey, kickoffStarterName);
          } catch {}
        }
      }

      let kickoffDateTimeText = '';
      if (fix.fixture?.date) {
        const kd = new Date(fix.fixture.date);
        if (!isNaN(kd.getTime())) {
          kickoffDateTimeText = kd.toLocaleString('tr-TR', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'Europe/Istanbul'
          });
        }
      }

      let savedExtra1H = 0;
      let savedExtra2H = 0;
      Object.values(radarContextRef.current.liveMap || {}).forEach((lvRow: any) => {
        if (Number(lvRow?.api_match_id) === Number(targetId) && lvRow?.events) {
          try {
            const parsed =
              typeof lvRow.events === 'string' ? JSON.parse(lvRow.events) : lvRow.events;
            const sys = Array.isArray(parsed)
              ? parsed.find((x: any) => x?.type === 'SystemTime')
              : null;
            if (sys) {
              savedExtra1H = Math.max(savedExtra1H, Number(sys.extra1H || 0));
              savedExtra2H = Math.max(savedExtra2H, Number(sys.extra2H || 0));
            }
          } catch {}
        }
      });

      let evExtra1H = 0;
      let evExtra2H = 0;
      richEvents.forEach((ev: any) => {
        const el = Number(ev.elapsed || 0);
        const ex = Number(ev.extra || 0);
        if (ex > 0) {
          if (el <= 45) evExtra1H = Math.max(evExtra1H, ex);
          else if (el <= 90) evExtra2H = Math.max(evExtra2H, ex);
        }
      });

      const added1H = Math.max(
        savedExtra1H,
        evExtra1H,
        (stShort === '1H' || Number(stElapsed) <= 45) && stExtra ? Number(stExtra) : 0
      );
      const added2H = Math.max(
        savedExtra2H,
        evExtra2H,
        (stShort === '2H' || Number(stElapsed) >= 90) && stExtra ? Number(stExtra) : 0
      );

      const builtData = {
        fixtureId: targetId,
        leagueName: fix.league?.name || '',
        roundLabel: fix.league?.round || '',
        venueName: fix.fixture?.venue?.name || '',
        referee: fix.fixture?.referee || '',
        kickoffDateTimeText,
        statusShort: stShort,
        elapsed: stElapsed,
        statusExtra: stExtra,
        hasMatchStarted,
        hasSecondHalfStarted,
        kickoffStarterName,
        added1H,
        added2H,
        homeTeam: fix.teams?.home || {},
        awayTeam: fix.teams?.away || {},
        goalsHome: fix.goals?.home,
        goalsAway: fix.goals?.away,
        htHome: fix.score?.halftime?.home ?? null,
        htAway: fix.score?.halftime?.away ?? null,
        events: richEvents,
        lineups: mappedLineups,
        injuries: mappedInjuries,
        standingsRows,
        statistics: mappedStats,
        manOfTheMatch,
        insight: insightData || null
      };

      if (fallbackMatch?.week_num && fallbackMatch?.id && hasMatchStarted) {
        const fbUidStr = String(getUniqueMatchId(fallbackMatch.week_num, fallbackMatch.id));
        const isFinModal = ['FT', 'AET', 'PEN', 'FINISHED'].includes(stShort);
        const syncedEvList: any[] = (fix.events || []).map((ev: any) => ({
          type: ev.type,
          detail: ev.detail,
          isHome:
            (homeId > 0 && Number(ev.team?.id) === homeId) ||
            smartTeamMatch(fix.teams?.home?.name || '', ev.team?.name || ''),
          time: { elapsed: ev.time?.elapsed, extra: ev.time?.extra },
          team: { id: ev.team?.id, name: ev.team?.name },
          player: { id: ev.player?.id, name: ev.player?.name },
          assist: ev.assist?.name ? { name: ev.assist.name } : undefined
        }));
        syncedEvList.push({
          type: 'SystemTime',
          detail: !isFinModal && stExtra ? Number(stExtra) : null,
          extra1H: added1H > 0 ? added1H : null,
          extra2H: added2H > 0 ? added2H : null,
          finalEventsSynced: isFinModal
        });

        if (isFinModal || hasRealMatchEventsInList(syncedEvList)) {
          if (isFinModal) {
            writeVaultEventsToStorage(fbUidStr, syncedEvList);
          } else {
            liveRealEventsMemRef.current[fbUidStr] = syncedEvList;
          }
          setLiveMap((prev) => ({
            ...prev,
            [fbUidStr]: {
              ...(prev[fbUidStr] || {}),
              id: Number(fbUidStr),
              api_match_id: targetId,
              events: JSON.stringify(syncedEvList)
            }
          }));
        }
      }

      fotmobDetailCacheRef.current[targetId] = { ts: Date.now(), data: builtData };
      setFotmobModalData(builtData);
    } catch {
    } finally {
      setFotmobModalLoading(false);
    }
  };

  // 4 Komutan Manuel Skor & Resmi Kasa Onay Motoru (LiveMatchCard ile birebir aynı muhasebe)
  const handleScorerManualSave = async (
    match: BulletinMatch,
    nextStatus: 'LIVE' | 'HT' | 'FINISHED' | 'NOT_STARTED',
    curH: string,
    curA: string
  ) => {
    const sess = readPortalSession();
    if (!sess || sess.role !== 'player' || !canTriggerLiveApi(String(sess.userId || ''))) return;

    const uniqueId = getUniqueMatchId(match.week_num, match.id);
    const uidStr = String(uniqueId);
    const draft = manualDrafts[uidStr];

    const rawH = draft?.h !== undefined ? draft.h : curH === '-' ? '0' : String(curH);
    const rawA = draft?.a !== undefined ? draft.a : curA === '-' ? '0' : String(curA);
    const numH = Math.max(0, parseInt(rawH || '0', 10) || 0);
    const numA = Math.max(0, parseInt(rawA || '0', 10) || 0);

    const finalH = nextStatus === 'NOT_STARTED' ? '-' : String(numH);
    const finalA = nextStatus === 'NOT_STARTED' ? '-' : String(numA);
    const finalElapsed =
      nextStatus === 'HT' ? 45 : nextStatus === 'FINISHED' ? 90 : null;

    const nowDt = new Date();
    const timeString = `${String(nowDt.getHours()).padStart(2, '0')}:${String(
      nowDt.getMinutes()
    ).padStart(2, '0')}:${String(nowDt.getSeconds()).padStart(2, '0')}`;

    setSavingManualUid(uidStr);
    try {
      const prevOff = officialMatchMap[uidStr];
      const poolType: 'TFF' | 'DFO' = isStrictTffMatch(
        match.category,
        match.homeTeam,
        match.awayTeam,
        prevOff?.pool_type
      )
        ? 'TFF'
        : 'DFO';

      if (
        prevOff &&
        prevOff.status === 'FINISHED' &&
        Array.isArray(prevOff.winner_ids) &&
        prevOff.winner_ids.length > 0
      ) {
        const oldPts = Number(prevOff.points_awarded || 0);
        const oldPool = prevOff.pool_type === 'TFF' ? 'TFF' : 'DFO';
        const { data: oldRows } = await supabase
          .from('etml_standings_summary')
          .select('*')
          .in('user_id', prevOff.winner_ids);

        if (oldRows && oldRows.length > 0) {
          const reverted = oldRows.map((r: any) => {
            const nextDfo =
              oldPool === 'DFO'
                ? Math.max(0, Number(r.dfo_puan || 0) - oldPts)
                : Number(r.dfo_puan || 0);
            const nextTff =
              oldPool === 'TFF'
                ? Math.max(0, Number(r.tff_puan || 0) - oldPts)
                : Number(r.tff_puan || 0);
            const bonus = Number(r.bonus_puan || 0);
            return {
              ...r,
              dfo_puan: nextDfo,
              tff_puan: nextTff,
              master_puan: nextDfo + nextTff + bonus,
              tam_isabet: Math.max(0, Number(r.tam_isabet || 0) - 1)
            };
          });
          await supabase
            .from('etml_standings_summary')
            .upsert(reverted, { onConflict: 'user_id' });
        }
      }

      const livePayload = {
        id: uniqueId,
        home_score: finalH,
        away_score: finalA,
        status: nextStatus,
        elapsed: finalElapsed,
        updated_by: sess.name || sess.userId,
        updated_at: timeString
      };

      const { error: liveErr } = await supabase
        .from('live_matches')
        .upsert([livePayload], { onConflict: 'id' });
      if (liveErr) {
        alert('❌ Canlı skor yazılamadı: ' + liveErr.message);
        return;
      }

      applyLiveRowsWithGoalCheck([livePayload]);

      if (nextStatus === 'FINISHED') {
        const { data: matchPreds } = await supabase
          .from('player_predictions')
          .select('user_id, predicted_score')
          .eq('week_num', match.week_num)
          .eq('match_index', match.id);

        const targetScore = `${numH}-${numA}`;
        const winnerIds = Array.from(
          new Set(
            (matchPreds || [])
              .filter((p: any) => {
                const uid = String(p.user_id || '').trim();
                if (!uid || EXCLUDED_IDS.has(uid)) return false;
                const sc = String(p.predicted_score || '')
                  .replace(/\s+/g, '')
                  .replace(':', '-');
                return sc === targetScore;
              })
              .map((p: any) => String(p.user_id).trim())
          )
        );

        const awardedPts = calcMatchPts(winnerIds.length);
        const offPayload = {
          id: uniqueId,
          week_num: Number(match.week_num),
          match_index: Number(match.id),
          category: match.category || '',
          pool_type: poolType,
          match_date: match.date || '',
          match_time: match.time || '',
          home_team: match.homeTeam || '',
          away_team: match.awayTeam || '',
          home_score: numH,
          away_score: numA,
          status: 'FINISHED',
          winner_ids: winnerIds,
          points_awarded: awardedPts
        };

        await supabase.from('etml_official_matches').upsert([offPayload], { onConflict: 'id' });

        if (winnerIds.length > 0) {
          const { data: sumRows } = await supabase
            .from('etml_standings_summary')
            .select('*')
            .in('user_id', winnerIds);

          const exMap: Record<string, any> = {};
          (sumRows || []).forEach((r: any) => {
            exMap[String(r.user_id)] = r;
          });

          const updatedSum = winnerIds.map((wId) => {
            const ex = exMap[wId] || {
              master_sira: 99,
              user_id: wId,
              oyuncu_adi: accountsMap[wId]?.name || wId,
              dfo_puan: 0,
              tff_puan: 0,
              bonus_puan: 0,
              master_puan: 0,
              tam_isabet: 0
            };
            const nextDfo =
              poolType === 'DFO' ? Number(ex.dfo_puan || 0) + awardedPts : Number(ex.dfo_puan || 0);
            const nextTff =
              poolType === 'TFF' ? Number(ex.tff_puan || 0) + awardedPts : Number(ex.tff_puan || 0);
            const bonus = Number(ex.bonus_puan || 0);
            return {
              ...ex,
              dfo_puan: nextDfo,
              tff_puan: nextTff,
              master_puan: nextDfo + nextTff + bonus,
              tam_isabet: Number(ex.tam_isabet || 0) + 1
            };
          });
          await supabase
            .from('etml_standings_summary')
            .upsert(updatedSum, { onConflict: 'user_id' });
        }

        const { data: allSum } = await supabase.from('etml_standings_summary').select('*');
        if (allSum && allSum.length > 0) {
          const sorted = [...allSum].sort(
            (a: any, b: any) =>
              Number(b.master_puan || 0) - Number(a.master_puan || 0) ||
              Number(b.tam_isabet || 0) - Number(a.tam_isabet || 0) ||
              String(a.oyuncu_adi || '').localeCompare(String(b.oyuncu_adi || ''), 'tr')
          );
          const ranked = sorted.map((r: any, idx: number) => ({ ...r, master_sira: idx + 1 }));
          await supabase.from('etml_standings_summary').upsert(ranked, { onConflict: 'user_id' });
          setSummaryRows(ranked as SummaryRow[]);
        }

        setOfficialMatchMap((prev) => ({ ...prev, [uidStr]: offPayload }));
      } else if (prevOff && prevOff.status === 'FINISHED') {
        const resetOff = {
          ...prevOff,
          status: nextStatus === 'NOT_STARTED' ? 'NOT_STARTED' : 'LIVE',
          winner_ids: [],
          points_awarded: 0
        };
        await supabase.from('etml_official_matches').upsert([resetOff], { onConflict: 'id' });
        setOfficialMatchMap((prev) => ({ ...prev, [uidStr]: resetOff }));
        const { data: allSum } = await supabase
          .from('etml_standings_summary')
          .select('*')
          .order('master_puan', { ascending: false });
        if (allSum) setSummaryRows(allSum as SummaryRow[]);
      }
    } finally {
      setSavingManualUid(null);
    }
  };

  // Geçmiş Arşiv Haftası (1..55) Seçildiğinde Verisini Çek
  useEffect(() => {
    if (bottomTab !== 'PUANLAR' || standingsScope !== 'HAFTALIK' || !archiveWeek) return;
    const alreadyInMemory = bulletinMatches.some((m) => m.week_num === archiveWeek);
    if (alreadyInMemory) {
      setArchiveWeekMatches([]);
      return;
    }

    let cancelled = false;
    setArchiveLoading(true);
    supabase
      .from('etml_official_matches')
      .select(
        'id, week_num, match_index, category, pool_type, home_team, away_team, home_score, away_score, status, winner_ids, points_awarded, baraj_winner_ids, winner_points'
      )
      .eq('week_num', archiveWeek)
      .order('match_index', { ascending: true })
      .then(({ data }) => {
        if (!cancelled) {
          setArchiveWeekMatches(data || []);
          setArchiveLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bottomTab, standingsScope, archiveWeek, bulletinMatches]);

  // Dünya Ligleri Sekmesinde Bir Lig Seçildiğinde Canlı Tablo & Tüm Sezon Fikstürünü Çek
  useEffect(() => {
    if (!openedWorldLeague) {
      setWorldLeagueData(null);
      setWorldLeadersData(null);
      return;
    }

    setWorldLeagueGroupIdx(0);
    setWorldLeagueRoundKey('');
    setWorldLeadersData(null);

    const cached = worldLeagueCacheRef.current[openedWorldLeague.apiId];
    if (cached && Date.now() - cached.ts < 180_000) {
      setWorldLeagueData(cached.data);
      setWorldLeagueLoading(false);
      const hasTable = (cached.data?.standingsGroups?.[0]?.rows || []).length > 0;
      if (!hasTable && (cached.data?.fixtures || []).length > 0) {
        setWorldLeagueSubTab('MACLAR');
      }
      return;
    }

    let cancelled = false;
    setWorldLeagueLoading(true);
    fetch(`/api/lig-tablosu?league=${openedWorldLeague.apiId}&season=2026&t=${Date.now()}`, {
      cache: 'no-store'
    })
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled) {
          worldLeagueCacheRef.current[openedWorldLeague.apiId] = {
            ts: Date.now(),
            data: json
          };
          setWorldLeagueData(json);
          setWorldLeagueLoading(false);
          const hasTable = (json?.standingsGroups?.[0]?.rows || []).length > 0;
          if (!hasTable && (json?.fixtures || []).length > 0) {
            setWorldLeagueSubTab('MACLAR');
          }
        }
      })
      .catch(() => {
        if (!cancelled) setWorldLeagueLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [openedWorldLeague]);

  // Gol & Asist Krallığı Sekmesine Tıklandığında 6 Saat Önbellekli Olarak Çek
  useEffect(() => {
    if (!openedWorldLeague || worldLeagueSubTab !== 'KRALLIK') return;
    if (worldLeadersData) return;

    const lgId = openedWorldLeague.apiId;
    const seasonUsed = Number(worldLeagueData?.season || 2026);
    const cacheKey = `etml_world_leaders_v1_${lgId}_${seasonUsed}`;

    try {
      const rawCached = sessionStorage.getItem(cacheKey);
      if (rawCached) {
        const parsed = JSON.parse(rawCached);
        if (parsed?.ts && Date.now() - parsed.ts < 6 * 3600_000 && parsed.data) {
          setWorldLeadersData(parsed.data);
          return;
        }
      }
    } catch {}

    let cancelled = false;
    setWorldLeadersLoading(true);

    const apiHeaders = {
      'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
      'x-rapidapi-host': 'v3.football.api-sports.io'
    };

    const mapLeaderItem = (item: any, mode: 'GOALS' | 'ASSISTS') => {
      const p = item?.player || {};
      const st = item?.statistics?.[0] || {};
      return {
        playerId: Number(p.id || 0),
        playerName: String(p.name || ''),
        playerPhoto: String(p.photo || ''),
        teamId: Number(st?.team?.id || 0),
        teamName: String(st?.team?.name || ''),
        teamLogo: String(st?.team?.logo || ''),
        appearances: Number(st?.games?.appearences || 0),
        penalties: Number(st?.penalty?.scored || 0),
        value:
          mode === 'GOALS'
            ? Number(st?.goals?.total || 0)
            : Number(st?.goals?.assists || 0)
      };
    };

    Promise.all([
      fetch(
        `https://v3.football.api-sports.io/players/topscorers?league=${lgId}&season=${seasonUsed}`,
        { headers: apiHeaders, cache: 'no-store' }
      ).then((r) => {
        const rem = r.headers.get('x-ratelimit-requests-remaining');
        if (rem !== null) setApiQuotaRem(rem);
        return r.json();
      }),
      fetch(
        `https://v3.football.api-sports.io/players/topassists?league=${lgId}&season=${seasonUsed}`,
        { headers: apiHeaders, cache: 'no-store' }
      ).then((r) => r.json())
    ])
      .then(([scJson, asJson]) => {
        if (cancelled) return;
        const built = {
          scorers: (scJson?.response || [])
            .map((x: any) => mapLeaderItem(x, 'GOALS'))
            .filter((x: any) => x.value > 0),
          assists: (asJson?.response || [])
            .map((x: any) => mapLeaderItem(x, 'ASSISTS'))
            .filter((x: any) => x.value > 0)
        };
        setWorldLeadersData(built);
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: built }));
        } catch {}
      })
      .catch(() => {
        if (!cancelled) setWorldLeadersData({ scorers: [], assists: [] });
      })
      .finally(() => {
        if (!cancelled) setWorldLeadersLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [openedWorldLeague, worldLeagueSubTab, worldLeagueData, worldLeadersData]);

  const openPlayerDossier = async (uid: string) => {
    setSelectedDossierPlayerId(uid);
    if (dossierLoaded) return;
    setDossierLoaded(true);

    const matchCols =
      'id, week_num, match_index, category, pool_type, match_date, match_time, home_team, away_team, home_score, away_score, status, winner_ids, points_awarded, baraj_winner_ids, winner_points';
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

  // Kulüp Arması Seçenek Havuzu (Tümü Geçerli Logolu Kulüpler)
  const selectableClubs = useMemo(() => {
    const seen = new Set<string>();
    const list: { name: string; logo: string }[] = [];

    const tryAdd = (rawClub: string) => {
      const clean = String(rawClub || '').trim();
      if (!clean || isNationalTeamName(clean)) return;
      const k = normKey(clean);
      if (!k || seen.has(k)) return;
      const logo = getClubLogoUrl(clean);
      if (!logo) return;
      seen.add(k);
      list.push({ name: clean, logo });
    };

    POPULAR_CLUB_PRESETS.forEach(tryAdd);
    Object.values(accountsMap).forEach((acc) => {
      if (acc.favTeam) tryAdd(acc.favTeam);
    });
    bulletinMatches.forEach((m) => {
      tryAdd(m.homeTeam);
      tryAdd(m.awayTeam);
    });

    return list;
  }, [accountsMap, bulletinMatches]);

  const handleSelectNewClubCrest = async (clubName: string) => {
    if (!session || session.role !== 'player' || !session.userId) return;
    const uid = String(session.userId).trim();
    setSavingClubCrest(true);
    try {
      await supabase
        .from('etml_official_players')
        .update({ favorite_team: clubName })
        .eq('user_id', uid);

      const pKey = playerTableLookupRef.current[uid];
      if (pKey) {
        await supabase
          .from('players')
          .update({ favorite_team: clubName })
          .eq(pKey.col, pKey.val);
      }

      setAccountsMap((prev) => ({
        ...prev,
        [uid]: {
          name: prev[uid]?.name || session.name || uid,
          favTeam: clubName
        }
      }));

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('etml-custom-clubs-updated'));
      }
      setIsClubPickerOpen(false);
    } finally {
      setSavingClubCrest(false);
    }
  };

  const applyLocalBarajTransition = (uid: string, predKey: string, action: 'ADD' | 'UPDATE' | 'DELETE') => {
    const tsNow = Date.now();
    if (action === 'DELETE') {
      const wasBaraj = Boolean(predBarajMap[predKey]);
      setPredBarajMap((prev) => {
        const copy = { ...prev };
        delete copy[predKey];
        return copy;
      });
      if (wasBaraj) {
        setBarajMetaMap((prev) => {
          const cur = prev[uid] || { barajRemaining: 0, lastPredAtMs: tsNow, barajExempt: false };
          return {
            ...prev,
            [uid]: {
              ...cur,
              barajRemaining: Math.min(24, cur.barajRemaining + 1)
            }
          };
        });
      }
      return;
    }

    if (action === 'UPDATE') {
      setBarajMetaMap((prev) => {
        const cur = prev[uid] || { barajRemaining: 0, lastPredAtMs: tsNow, barajExempt: false };
        return { ...prev, [uid]: { ...cur, lastPredAtMs: tsNow } };
      });
      return;
    }

    // YENİ MAÇ TAHMİNİ (ADD)
    const curMeta = barajMetaMap[uid];
    const effRem = getEffectiveBarajRemaining(curMeta, tsNow);
    const isBarajNow = effRem > 0;
    const nextRem = isBarajNow ? Math.max(0, effRem - 1) : 0;

    setPredBarajMap((prev) => ({ ...prev, [predKey]: isBarajNow }));
    setBarajMetaMap((prev) => ({
      ...prev,
      [uid]: {
        barajRemaining: nextRem,
        lastPredAtMs: tsNow,
        barajExempt: curMeta?.barajExempt || false
      }
    }));
  };

  // Olası Skor Rozetine Tıklayınca Tek Dokunuşla Tahmin Yazma (%25 Kota Korumalı)
  const handleDirectScorePick = async (
    weekNum: number,
    matchIdx: number,
    scoreStr: string
  ) => {
    if (!session || session.role !== 'player' || !session.userId) return;
    const uid = String(session.userId).trim();
    const cleanScore = String(scoreStr || '').trim().replace(':', '-');
    if (!/^\d+-\d+$/.test(cleanScore)) return;

    const predKey = `${uid}-${weekNum}-${matchIdx}`;
    const hadExisting = Boolean(predictionsMap[predKey] && predictionsMap[predKey].includes('-'));
    if (predictionsMap[predKey] === cleanScore) return;

    if (isFrictionUser(uid)) {
      if (savingPredKey) return;
      setSavingPredKey(predKey);
      await new Promise((r) => setTimeout(r, 4000));
    }

    let sameWeekCount = 0;
    for (let i = 1; i <= 24; i++) {
      if (i === matchIdx) continue;
      if (predictionsMap[`${uid}-${weekNum}-${i}`] === cleanScore) {
        sameWeekCount += 1;
      }
    }

    if (sameWeekCount >= 6) {
      alert(
        `⚠️ DİKKAT ${session.name}!\nBir bültende aynı skoru (${cleanScore}) en fazla 6 kez kullanabilirsiniz! (%25 Kuralı)`
      );
      setSavingPredKey(null);
      return;
    }

    setPredictionsMap((prev) => ({ ...prev, [predKey]: cleanScore }));
    applyLocalBarajTransition(uid, predKey, hadExisting ? 'UPDATE' : 'ADD');
    setSavingPredKey(predKey);
    const { data: savedRow } = await supabase
      .from('player_predictions')
      .upsert(
        [
          {
            user_id: uid,
            week_num: weekNum,
            match_index: matchIdx,
            predicted_score: cleanScore
          }
        ],
        { onConflict: 'user_id,week_num,match_index' }
      )
      .select('is_baraj')
      .maybeSingle();
    if (savedRow && typeof savedRow.is_baraj === 'boolean') {
      setPredBarajMap((prev) => ({ ...prev, [predKey]: savedRow.is_baraj }));
    }
    setSavingPredKey(null);
  };

  // Canlı Tahmin Kaydetme (+/-)
  const handleStepPrediction = async (
    weekNum: number,
    matchIdx: number,
    side: 'home' | 'away',
    delta: 1 | -1
  ) => {
    if (!session || session.role !== 'player' || !session.userId) return;
    const uid = String(session.userId).trim();
    const predKey = `${uid}-${weekNum}-${matchIdx}`;

    if (isFrictionUser(uid)) {
      if (savingPredKey) return;
      setSavingPredKey(predKey);
      await new Promise((r) => setTimeout(r, 4000));
    }

    const curRaw = predictionsMap[predKey] || '';
    const hadExisting = Boolean(curRaw && curRaw.includes('-'));
    let h = -1;
    let a = -1;
    if (hadExisting) {
      const parts = curRaw.split('-');
      h = parseInt(parts[0], 10);
      a = parseInt(parts[1], 10);
    }

    if (isNaN(h) || isNaN(a) || h < 0 || a < 0) {
      if (delta === -1) return;
      h = 0;
      a = 0;
    } else if (delta === -1 && h === 0 && a === 0) {
      setSavingPredKey(predKey);
      await supabase
        .from('player_predictions')
        .delete()
        .eq('user_id', uid)
        .eq('week_num', weekNum)
        .eq('match_index', matchIdx);
      setPredictionsMap((prev) => {
        const next = { ...prev };
        delete next[predKey];
        return next;
      });
      applyLocalBarajTransition(uid, predKey, 'DELETE');
      setSavingPredKey(null);
      return;
    } else {
      if (side === 'home') h = Math.min(15, Math.max(0, h + delta));
      else a = Math.min(15, Math.max(0, a + delta));
    }

    const nextScore = `${h}-${a}`;
    let sameWeekCount = 0;
    for (let i = 1; i <= 24; i++) {
      if (i === matchIdx) continue;
      if (predictionsMap[`${uid}-${weekNum}-${i}`] === nextScore) {
        sameWeekCount += 1;
      }
    }

    if (sameWeekCount >= 6) {
      alert(
        `⚠️ DİKKAT ${session.name}!\nBir bültende aynı skoru (${nextScore}) en fazla 6 kez kullanabilirsiniz! (%25 Kuralı)`
      );
      setSavingPredKey(null);
      return;
    }

    setPredictionsMap((prev) => ({ ...prev, [predKey]: nextScore }));
    applyLocalBarajTransition(uid, predKey, hadExisting ? 'UPDATE' : 'ADD');
    setSavingPredKey(predKey);
    const { data: savedRow } = await supabase
      .from('player_predictions')
      .upsert(
        [
          {
            user_id: uid,
            week_num: weekNum,
            match_index: matchIdx,
            predicted_score: nextScore
          }
        ],
        { onConflict: 'user_id,week_num,match_index' }
      )
      .select('is_baraj')
      .maybeSingle();
    if (savedRow && typeof savedRow.is_baraj === 'boolean') {
      setPredBarajMap((prev) => ({ ...prev, [predKey]: savedRow.is_baraj }));
    }
    setSavingPredKey(null);
  };

  // Maç Durum, Gerçek Dakika/Uzatma, Olaylar ve Geri Sayım Çözümleyici
  const getMatchState = (m: BulletinMatch) => {
    const uidStr = String(getUniqueMatchId(m.week_num, m.id));
    const off = officialMatchMap[uidStr];
    const lv = liveMap[uidStr];
    const kMs = getMatchTimeMs(m.date, m.time);

    const isFin =
      off?.status === 'FINISHED' ||
      ['FINISHED', 'FT', 'AET', 'PEN', 'WAITING_APPROVAL'].includes(String(lv?.status || ''));

    const lvStatus = String(lv?.status || '');
    const isHT = !isFin && lvStatus === 'HT';
    const isWaitingApproval = false;

    const isLiveDb =
      !isFin &&
      ['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'WAITING_APPROVAL'].includes(lvStatus);

    // Yalnızca gerçek API canlı statüsü varsa canlı göster (sahte 90+ ve sahte 0-0 üretmez)
    const isLive = isLiveDb;

    let hScore = '-';
    let aScore = '-';
    if (isFin && off?.status === 'FINISHED' && off?.home_score !== undefined) {
      hScore = String(off.home_score);
      aScore = String(off.away_score);
    } else if (lv?.home_score !== undefined && lv?.home_score !== null && lv?.home_score !== '-') {
      hScore = String(lv.home_score);
      aScore = String(lv.away_score);
    } else if (isLive) {
      hScore = '0';
      aScore = '0';
    }

    let safeEvents: any[] = [];
    if (Array.isArray(lv?.events)) {
      safeEvents = lv.events;
    } else if (typeof lv?.events === 'string') {
      try {
        const parsed = JSON.parse(lv.events);
        if (Array.isArray(parsed)) safeEvents = parsed;
      } catch {}
    }

    if (
      !hasRealMatchEventsInList(safeEvents) &&
      !Boolean(safeEvents.find((e: any) => e?.type === 'SystemTime')?.finalEventsSynced)
    ) {
      const vaulted =
        finEventsVaultMap[uidStr] ||
        liveRealEventsMemRef.current[uidStr] ||
        readVaultEventsFromStorage(uidStr);
      if (Array.isArray(vaulted) && vaulted.length > 0) {
        safeEvents = vaulted;
      }
    }

    const sysObj = safeEvents.find((e: any) => e?.type === 'SystemTime') || null;
    const sysExtra = Number(sysObj?.detail || 0) || null;

    let extra1H = Number(sysObj?.extra1H || 0);
    let extra2H = Number(sysObj?.extra2H || 0);
    safeEvents.forEach((ev: any) => {
      if (!ev || ev.type === 'SystemTime') return;
      const eEl = Number(ev?.time?.elapsed || 0);
      const eEx = Number(ev?.time?.extra || 0);
      if (eEx > 0) {
        if (eEl <= 45) extra1H = Math.max(extra1H, eEx);
        else if (eEl <= 90) extra2H = Math.max(extra2H, eEx);
      }
    });

    let minuteText = '';
    let isStoppageNow = false;
    if (isLive) {
      if (isHT) {
        minuteText = 'İY';
      } else if (lv?.elapsed) {
        const rawBase =
          typeof lv.elapsed === 'object' && lv.elapsed !== null
            ? lv.elapsed.elapsed
            : lv.elapsed;
        const baseEl = parseInt(String(rawBase ?? '0'), 10) || 0;

        if (sysExtra && baseEl <= 45) {
          minuteText = `45+${sysExtra}'`;
          isStoppageNow = true;
        } else if (sysExtra && baseEl >= 90) {
          minuteText = `90+${sysExtra}'`;
          isStoppageNow = true;
        } else {
          const dyn = getDynamicMinuteText(lv, nowMs);
          minuteText = dyn === '90+' && extra2H > 0 ? `90+${extra2H}'` : dyn;
          if (minuteText.includes('+')) isStoppageNow = true;
        }
      } else {
        minuteText = '1';
      }
    }

    const homeEvents: any[] = [];
    const awayEvents: any[] = [];
    const hAlias = normalizeArchiveAlias(m.homeTeam);
    const aAlias = normalizeArchiveAlias(m.awayTeam);

    safeEvents.forEach((ev: any) => {
      if (!ev || ev.type === 'SystemTime') return;
      const evTeam = ev.team?.name || '';
      if (
        ev.isHome === true ||
        (ev.isHome !== false &&
          (smartTeamMatch(m.homeTeam, evTeam) || smartTeamMatch(hAlias, evTeam)))
      ) {
        homeEvents.push(ev);
      } else if (
        ev.isHome === false ||
        smartTeamMatch(m.awayTeam, evTeam) ||
        smartTeamMatch(aAlias, evTeam)
      ) {
        awayEvents.push(ev);
      }
    });

    const homeRedInfo = extractTeamRedCardInfo(homeEvents);
    const awayRedInfo = extractTeamRedCardInfo(awayEvents);
    const finalEventsSynced = Boolean(sysObj?.finalEventsSynced);

    let countdownText = '';
    if (!isLive && !isFin && kMs > nowMs) {
      const dist = kMs - nowMs;
      const hrs = Math.floor(dist / 3600_000);
      const mins = Math.floor((dist % 3600_000) / 60_000);
      const secs = Math.floor((dist % 60_000) / 1000);
      countdownText = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(
        secs
      ).padStart(2, '0')}`;
    }

    // Bülten tablosundaki kendi apiMatchId değeri her zaman live_matches sıra kaymasından önceliklidir
    const rawApiId = m.apiMatchId || lv?.api_match_id;
    const apiMatchId =
      rawApiId && !String(rawApiId).startsWith('manuel-') ? Number(rawApiId) : 0;

    return {
      uidStr,
      off,
      lv,
      kMs,
      isFin,
      isLive,
      isHT,
      isStoppageNow,
      extra1H,
      extra2H,
      isWaitingApproval,
      hScore,
      aScore,
      minuteText,
      homeEvents,
      awayEvents,
      homeRedCards: homeRedInfo.count,
      awayRedCards: awayRedInfo.count,
      homeRedTooltip: homeRedInfo.tooltip,
      awayRedTooltip: awayRedInfo.tooltip,
      finalEventsSynced,
      countdownText,
      apiMatchId
    };
  };

  // ADMİN OTURUMUNDA OTOMATİK BÜLTEN API_MATCH_ID DENETÇİSİ:
  // Bültende sıra kayması nedeniyle yanlış maça (bir alttaki maça) bağlanmış tüm api_match_id kayıtlarını tek seferde bulup Supabase'de onarır
  const bulletinAuditRunningRef = useRef<boolean>(false);
  useEffect(() => {
    if (loading || !canRunBackgroundApi || bulletinMatches.length === 0) return;
    if (bulletinAuditRunningRef.current) return;

    const cutoffMs = Date.now() - 36 * 3600_000;
    const targetMatches = bulletinMatches.filter((m) => {
      if (!m.date || !m.homeTeam || !m.awayTeam) return false;
      const uid = String(getUniqueMatchId(m.week_num, m.id));
      if (officialMatchMap[uid]?.status === 'FINISHED') return false;
      const kMs = getMatchTimeMs(m.date, m.time);
      return kMs >= cutoffMs;
    });

    if (targetMatches.length === 0) return;

    const auditSig = targetMatches
      .map(
        (m) =>
          `${m.week_num}-${m.id}:${cleanTeamToken(m.homeTeam)}-${cleanTeamToken(m.awayTeam)}:${
            m.apiMatchId || 0
          }`
      )
      .join('|');

    try {
      if (localStorage.getItem('etml_bul_apiid_audit_v1') === auditSig) return;
    } catch {}

    bulletinAuditRunningRef.current = true;

    (async () => {
      try {
        const toIso = (dStr: string) => {
          const m = String(dStr || '')
            .trim()
            .match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
          return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
        };
        const shiftIso = (iso: string, delta: number) => {
          const dt = new Date(`${iso}T12:00:00Z`);
          if (isNaN(dt.getTime())) return '';
          dt.setUTCDate(dt.getUTCDate() + delta);
          return dt.toISOString().slice(0, 10);
        };

        const uniqueIsos = Array.from(
          new Set(targetMatches.map((m) => toIso(m.date)).filter(Boolean))
        );

        const apiHeaders = {
          'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
          'x-rapidapi-host': 'v3.football.api-sports.io'
        };

        const poolByIso = new Map<string, any[]>();
        const fetchDatePool = async (iso: string): Promise<any[]> => {
          if (!iso) return [];
          if (poolByIso.has(iso)) return poolByIso.get(iso)!;
          try {
            const res = await fetch(
              `https://v3.football.api-sports.io/fixtures?date=${iso}&timezone=Europe/Istanbul`,
              { headers: apiHeaders, cache: 'no-store' }
            );
            const rem = res.headers.get('x-ratelimit-requests-remaining');
            if (rem !== null) setApiQuotaRem(rem);
            const json = await res.json();
            const arr = Array.isArray(json?.response) ? json.response : [];
            poolByIso.set(iso, arr);
            return arr;
          } catch {
            poolByIso.set(iso, []);
            return [];
          }
        };

        for (const iso of uniqueIsos) {
          await fetchDatePool(iso);
        }

        const allFetchedFixtures = () => Array.from(poolByIso.values()).flat();

        for (const m of targetMatches) {
          const baseIso = toIso(m.date);
          if (!baseIso) continue;
          const uidStr = String(getUniqueMatchId(m.week_num, m.id));
          const curBulId = Number(m.apiMatchId || 0);
          const curLvId = Number(liveMap[uidStr]?.api_match_id || 0);
          const effId = curBulId || curLvId;

          const dayPool = await fetchDatePool(baseIso);

          if (effId > 0) {
            const hitInLoaded = allFetchedFixtures().find(
              (f: any) => Number(f?.fixture?.id) === effId
            );
            if (
              hitInLoaded &&
              doesApiFixtureMatchTeams(
                m,
                hitInLoaded?.teams?.home?.name,
                hitInLoaded?.teams?.away?.name
              )
            ) {
              if (curBulId !== effId || (curLvId > 0 && curLvId !== effId)) {
                persistRepairedMatchApiId(m, effId);
              }
              continue;
            }
          }

          let trueFix = dayPool.find((f: any) =>
            doesApiFixtureMatchTeams(m, f?.teams?.home?.name, f?.teams?.away?.name)
          );

          if (!trueFix) {
            for (const adj of [shiftIso(baseIso, 1), shiftIso(baseIso, -1)]) {
              const adjPool = await fetchDatePool(adj);
              trueFix = adjPool.find((f: any) =>
                doesApiFixtureMatchTeams(m, f?.teams?.home?.name, f?.teams?.away?.name)
              );
              if (trueFix) break;
            }
          }

          if (trueFix?.fixture?.id) {
            const trueId = Number(trueFix.fixture.id);
            if (curBulId !== trueId || (curLvId > 0 && curLvId !== trueId)) {
              persistRepairedMatchApiId(m, trueId);
            }
          } else if (effId > 0) {
            // Mevcut ID başka bir maça aitse sıfırla ki yanlış maç açılmasın
            const belongsToOtherMatch = allFetchedFixtures().some(
              (f: any) =>
                Number(f?.fixture?.id) === effId &&
                !doesApiFixtureMatchTeams(m, f?.teams?.home?.name, f?.teams?.away?.name)
            );
            if (belongsToOtherMatch) {
              persistRepairedMatchApiId(m, null);
            }
          }
        }

        try {
          localStorage.setItem('etml_bul_apiid_audit_v1', auditSig);
        } catch {}
      } finally {
        bulletinAuditRunningRef.current = false;
      }
    })();
  }, [loading, canRunBackgroundApi, bulletinMatches.length]);

  // Aktif Haftanın (Örn: 56. Hafta) Canlı Sayfası Altındaki Anlık Puan Tablosu
  const activeWeekLiveSummary = useMemo(() => {
    const wMatches = bulletinMatches.filter((m) => m.week_num === liveBulletinWeek);
    let finCount = 0;
    let lvCount = 0;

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
        dfoSkor: number;
        tffSkor: number;
        liveAdd: number;
        liveAddDfo: number;
        liveAddTff: number;
        liveAddSkor: number;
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
        dfoSkor: 0,
        tffSkor: 0,
        liveAdd: 0,
        liveAddDfo: 0,
        liveAddTff: 0,
        liveAddSkor: 0
      };
    });

    if (wMatches.length > 0) {
      wMatches.forEach((m) => {
        const st = getMatchState(m);
        const isTff = isStrictTffMatch(m.category, m.homeTeam, m.awayTeam, st.off?.pool_type);
        if (st.isFin) finCount += 1;
        else if (st.isLive) lvCount += 1;

        if (st.off && st.off.status === 'FINISHED') {
          (st.off.winner_ids || []).forEach((pid: string) => {
            if (!wMap[pid]) return;
            const pts = resolveOfficialWinnerPts(st.off, pid);
            wMap[pid].master += pts;
            wMap[pid].skor += 1;
            if (isTff) {
              wMap[pid].tff += pts;
              wMap[pid].tffSkor += 1;
            } else {
              wMap[pid].dfo += pts;
              wMap[pid].dfoSkor += 1;
            }
          });
        } else if ((st.isLive || st.isFin) && st.hScore !== '-' && st.aScore !== '-') {
          const targetSc = `${st.hScore}-${st.aScore}`;
          const winners = Object.keys(wMap).filter(
            (pid) => predictionsMap[`${pid}-${m.week_num}-${m.id}`] === targetSc
          );
          const { ptsByUid } = computeSplitWinnerPtsMap(
            winners,
            m.week_num,
            m.id,
            predBarajMap,
            barajMetaMap,
            nowMs
          );
          winners.forEach((pid) => {
            const pts = ptsByUid[pid] ?? 0;
            wMap[pid].master += pts;
            wMap[pid].skor += 1;
            if (st.isLive) {
              wMap[pid].liveAdd += pts;
              wMap[pid].liveAddSkor += 1;
            }
            if (isTff) {
              wMap[pid].tff += pts;
              wMap[pid].tffSkor += 1;
              if (st.isLive) wMap[pid].liveAddTff += pts;
            } else {
              wMap[pid].dfo += pts;
              wMap[pid].dfoSkor += 1;
              if (st.isLive) wMap[pid].liveAddDfo += pts;
            }
          });
        }
      });
    } else {
      liveWeekExtMatches.forEach((m: any) => {
        if (m.status !== 'FINISHED') return;
        finCount += 1;
        const isTff = m.pool_type === 'TFF';
        (m.winner_ids || []).forEach((pid: string) => {
          if (!wMap[pid]) return;
          const pts = resolveOfficialWinnerPts(m, pid);
          wMap[pid].master += pts;
          wMap[pid].skor += 1;
          if (isTff) {
            wMap[pid].tff += pts;
            wMap[pid].tffSkor += 1;
          } else {
            wMap[pid].dfo += pts;
            wMap[pid].dfoSkor += 1;
          }
        });
      });
    }

    const rows = Object.values(wMap)
      .filter((r) => {
        if (liveCardCatTab === 'DFO') return r.dfo > 0 || r.dfoSkor > 0;
        if (liveCardCatTab === 'TFF') return r.tff > 0 || r.tffSkor > 0;
        if (liveCardCatTab === 'SKOR') return r.skor > 0;
        return r.master > 0 || r.skor > 0;
      })
      .sort((a, b) => {
        if (liveCardCatTab === 'DFO') {
          return b.dfo - a.dfo || b.dfoSkor - a.dfoSkor || a.rawName.localeCompare(b.rawName, 'tr');
        }
        if (liveCardCatTab === 'TFF') {
          return b.tff - a.tff || b.tffSkor - a.tffSkor || a.rawName.localeCompare(b.rawName, 'tr');
        }
        if (liveCardCatTab === 'SKOR') {
          return b.skor - a.skor || b.master - a.master || a.rawName.localeCompare(b.rawName, 'tr');
        }
        return b.master - a.master || b.skor - a.skor || a.rawName.localeCompare(b.rawName, 'tr');
      })
      .map((r, i) => ({ ...r, rank: i + 1 }));

    const totalCount = wMatches.length > 0 ? wMatches.length : liveWeekExtMatches.length || 24;
    return { total: totalCount, finCount, lvCount, rows };
  }, [
    bulletinMatches,
    liveBulletinWeek,
    liveWeekExtMatches,
    accountsMap,
    officialMatchMap,
    liveMap,
    predictionsMap,
    liveCardCatTab,
    nowMs
  ]);

  // FotMob Üst Tarih Şeridi (Etkili ve etkisiz tüm takvim günleri kesintisiz sıralanır: Sol=Dün, Orta=Bugün, Sağ=Yarın)
  const todayStr = getTodayDateString();
  const dateTabs = useMemo(() => {
    const todayDate = parseDateLocal(todayStr);
    todayDate.setHours(0, 0, 0, 0);
    const cutoffMs = todayDate.getTime() - 4 * 86_400_000;

    const toDateKey = (dt: Date) => {
      const dd = String(dt.getDate()).padStart(2, '0');
      const mm = String(dt.getMonth() + 1).padStart(2, '0');
      const yyyy = dt.getFullYear();
      return `${dd}.${mm}.${yyyy}`;
    };

    const map: Record<
      string,
      {
        dateStr: string;
        sortMs: number;
        label: string;
        count: number;
        liveCount: number;
        unfinishedCount: number;
      }
    > = {};

    // Bugünün -4 gün öncesinden +7 gün sonrasına kadar tüm günleri (maç olmasa da) kesintisiz ekle
    for (let offset = -4; offset <= 7; offset++) {
      const d = new Date(todayDate);
      d.setDate(todayDate.getDate() + offset);
      d.setHours(0, 0, 0, 0);
      const dKey = toDateKey(d);
      map[dKey] = {
        dateStr: dKey,
        sortMs: d.getTime(),
        label: formatClassicDatePill(dKey),
        count: 0,
        liveCount: 0,
        unfinishedCount: 0
      };
    }

    bulletinMatches.forEach((m) => {
      if (!m.date) return;
      const d = parseDateLocal(m.date);
      d.setHours(0, 0, 0, 0);
      const dMs = d.getTime();
      if (dMs < cutoffMs) return;

      const dKey = toDateKey(d);
      const st = getMatchState(m);

      if (!map[dKey]) {
        map[dKey] = {
          dateStr: dKey,
          sortMs: dMs,
          label: formatClassicDatePill(dKey),
          count: 0,
          liveCount: 0,
          unfinishedCount: 0
        };
      }
      map[dKey].count += 1;
      if (st.isLive) map[dKey].liveCount += 1;
      if (!st.isFin) map[dKey].unfinishedCount += 1;
    });

    return Object.values(map).sort((a, b) => a.sortMs - b.sortMs);
  }, [bulletinMatches, officialMatchMap, liveMap, todayStr, nowMs]);

  const activeDateStr = useMemo(() => {
    if (selectedDateStr && dateTabs.some((t) => t.dateStr === selectedDateStr)) {
      return selectedDateStr;
    }

    const todayDate = parseDateLocal(todayStr);
    todayDate.setHours(0, 0, 0, 0);
    const todayMs = todayDate.getTime();

    // Yalnızca gece 00:00 - 02:59 TR arasında dün akşamdan hâlâ oynanan canlı maç varsa dün açık kalsın
    const trNow = new Date(Date.now() + 3 * 3600_000);
    const trHour = trNow.getUTCHours();
    if (trHour < 3) {
      const yesterdayTab = dateTabs.find((t) => t.sortMs === todayMs - 86_400_000);
      if (yesterdayTab && yesterdayTab.liveCount > 0) return yesterdayTab.dateStr;
    }

    // Varsayılan her zaman BUGÜNDÜR (Örn: 12 Aralık Cumartesi)
    const todayTab = dateTabs.find((t) => t.dateStr === todayStr);
    if (todayTab) return todayTab.dateStr;

    return dateTabs[dateTabs.length - 1]?.dateStr || todayStr;
  }, [selectedDateStr, dateTabs, todayStr]);

  const finSyncInFlightRef = useRef<Set<string>>(new Set());
  const finSyncCompletedRef = useRef<Set<string>>(new Set());

  const visibleFinishedMissingList = useMemo(() => {
    if (loading || bulletinMatches.length === 0) return [] as BulletinMatch[];

    let scopeList: BulletinMatch[] = [];
    if (bottomTab === 'MACLAR') {
      scopeList = bulletinMatches.filter((m) => m.date === activeDateStr);
    } else if (bottomTab === 'TAHMIN') {
      scopeList = bulletinMatches.filter((m) => m.week_num === activePredWeek);
    } else if (bottomTab === 'PUANLAR' && standingsScope === 'ARSIV') {
      scopeList = archiveFullCards.map((c: any) => ({
        id: Number(c.match_index),
        week_num: Number(c.week_num),
        category: String(c.category || ''),
        date: String(c.match_date || ''),
        time: String(c.match_time || ''),
        homeTeam: String(c.home_team || ''),
        awayTeam: String(c.away_team || ''),
        apiMatchId: Number(c.api_match_id || 0)
      }));
    }

    return scopeList.filter((m) => {
      if (!m.homeTeam || !m.awayTeam) return false;
      const st = getMatchState(m);
      if (!st.isFin || st.finalEventsSynced) return false;
      if (finSyncCompletedRef.current.has(st.uidStr)) return false;
      if (readVaultEventsFromStorage(st.uidStr)) return false;
      return st.apiMatchId > 0 || Boolean(m.date);
    });
  }, [
    loading,
    bottomTab,
    activeDateStr,
    activePredWeek,
    standingsScope,
    archiveFullCards,
    bulletinMatches,
    liveMap,
    officialMatchMap,
    finEventsVaultMap
  ]);

  const pendingFinSyncKey = useMemo(
    () =>
      visibleFinishedMissingList
        .map((m) => String(getUniqueMatchId(m.week_num, m.id)))
        .sort()
        .join(','),
    [visibleFinishedMissingList]
  );

  // Ekrandaki bitmiş (MS) maçların kırmızı kart/olay kaydı eksikse iptal kilidine takılmadan tamamla ve kalıcı kasaya mühürle
  useEffect(() => {
    if (!canRunBackgroundApi || !pendingFinSyncKey || visibleFinishedMissingList.length === 0) return;

    const toProcess = visibleFinishedMissingList
      .filter((m) => {
        const u = String(getUniqueMatchId(m.week_num, m.id));
        return !finSyncInFlightRef.current.has(u) && !finSyncCompletedRef.current.has(u);
      })
      .slice(0, 24);

    if (toProcess.length === 0) return;

    const lockedUids = toProcess.map((m) => String(getUniqueMatchId(m.week_num, m.id)));
    lockedUids.forEach((u) => finSyncInFlightRef.current.add(u));

    (async () => {
      try {
        const resolvedPairs: { match: BulletinMatch; uidStr: string; fixId: number }[] = [];

        for (const m of toProcess) {
          const st = getMatchState(m);
          const fId = await resolveFixtureIdForMatch(
            st.apiMatchId,
            m,
            st.hScore !== '-' && st.aScore !== '-' ? { h: st.hScore, a: st.aScore } : undefined
          );
          if (fId > 0) {
            resolvedPairs.push({ match: m, uidStr: st.uidStr, fixId: fId });
          } else {
            finSyncCompletedRef.current.add(st.uidStr);
          }
        }

        if (resolvedPairs.length === 0) return;

        const apiHeaders = {
          'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
          'x-rapidapi-host': 'v3.football.api-sports.io'
        };

        for (let i = 0; i < resolvedPairs.length; i += 20) {
          const batch = resolvedPairs.slice(i, i + 20);
          const idsParam = Array.from(new Set(batch.map((b) => b.fixId))).join('-');
          try {
            const res = await fetch(
              `https://v3.football.api-sports.io/fixtures?ids=${idsParam}&timezone=Europe/Istanbul`,
              { headers: apiHeaders, cache: 'no-store' }
            );
            const rem = res.headers.get('x-ratelimit-requests-remaining');
            if (rem !== null) setApiQuotaRem(rem);
            const json = await res.json();
            const respList: any[] = Array.isArray(json?.response) ? json.response : [];

            const nowDt = new Date();
            const tStr = `${String(nowDt.getHours()).padStart(2, '0')}:${String(
              nowDt.getMinutes()
            ).padStart(2, '0')}:${String(nowDt.getSeconds()).padStart(2, '0')}`;
            const dbUpserts: any[] = [];

            batch.forEach((item) => {
              const fix = respList.find((f: any) => Number(f?.fixture?.id) === item.fixId);
              if (!fix) return;
              const fixHomeId = Number(fix.teams?.home?.id || 0);
              const rawEvs: any[] = Array.isArray(fix.events) ? fix.events : [];

              let ex1 = 0;
              let ex2 = 0;
              const evList: any[] = rawEvs.map((ev: any) => {
                const eEl = Number(ev?.time?.elapsed || 0);
                const eEx = Number(ev?.time?.extra || 0);
                if (eEx > 0) {
                  if (eEl <= 45) ex1 = Math.max(ex1, eEx);
                  else if (eEl <= 90) ex2 = Math.max(ex2, eEx);
                }
                return {
                  type: ev.type,
                  detail: ev.detail,
                  isHome:
                    fixHomeId > 0 && ev.team?.id
                      ? Number(ev.team.id) === fixHomeId
                      : smartTeamMatch(fix.teams?.home?.name || '', ev.team?.name || ''),
                  time: { elapsed: ev.time?.elapsed, extra: ev.time?.extra },
                  team: { id: ev.team?.id, name: ev.team?.name },
                  player: { id: ev.player?.id, name: ev.player?.name },
                  assist: ev.assist?.name ? { name: ev.assist.name } : undefined
                };
              });

              evList.push({
                type: 'SystemTime',
                detail: null,
                extra1H: ex1 > 0 ? ex1 : null,
                extra2H: ex2 > 0 ? ex2 : null,
                finalEventsSynced: true
              });

              finSyncCompletedRef.current.add(item.uidStr);
              writeVaultEventsToStorage(item.uidStr, evList);

              const curSt = getMatchState(item.match);
              const hVal =
                curSt.hScore !== '-'
                  ? curSt.hScore
                  : fix.goals?.home !== null && fix.goals?.home !== undefined
                  ? String(fix.goals.home)
                  : '0';
              const aVal =
                curSt.aScore !== '-'
                  ? curSt.aScore
                  : fix.goals?.away !== null && fix.goals?.away !== undefined
                  ? String(fix.goals.away)
                  : '0';

              dbUpserts.push({
                id: Number(item.uidStr),
                api_match_id: item.fixId,
                home_score: hVal,
                away_score: aVal,
                status: curSt.lv?.status || 'FINISHED',
                elapsed: curSt.lv?.elapsed ?? 90,
                events: JSON.stringify(evList),
                updated_by: 'MASTER_RADAR',
                updated_at: tStr
              });
            });

            if (dbUpserts.length > 0) {
              setLiveMap((prev) => {
                const next = { ...prev };
                dbUpserts.forEach((u) => {
                  next[String(u.id)] = { ...(prev[String(u.id)] || {}), ...u };
                });
                return next;
              });
              await supabase.from('live_matches').upsert(dbUpserts, { onConflict: 'id' });
            }
          } catch {}
        }
      } finally {
        lockedUids.forEach((u) => finSyncInFlightRef.current.delete(u));
      }
    })();
  }, [pendingFinSyncKey]);

  // Seçili günü (Varsayılan: Bugün) tarih şeridinin TAM ORTASINA yerleştir (Sol=Dün, Sağ=Yarın)
  useEffect(() => {
    if (loading || bottomTab !== 'MACLAR') return;

    const centerActivePill = () => {
      const strip = dateStripRef.current;
      if (!strip) return;
      const btn = strip.querySelector(
        `[data-date-pill="${activeDateStr}"]`
      ) as HTMLElement | null;
      if (!btn) return;
      const targetLeft = btn.offsetLeft - strip.clientWidth / 2 + btn.offsetWidth / 2;
      strip.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: 'auto'
      });
    };

    centerActivePill();
    const raf = requestAnimationFrame(centerActivePill);
    const timer = setTimeout(centerActivePill, 80);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [loading, bottomTab, activeDateStr, dateTabs.length, uiZoomValue]);

  // Seçili Günün Lig Bazlı Gruplanmış Maçları (Hepsi | Canlıya Göre Ayarla | Sadece Canlı)
  const groupedDayMatches = useMemo(() => {
    const q = normKey(globalSearch);

    const getStatusOrder = (m: BulletinMatch) => {
      const st = getMatchState(m);
      if (st.isLive) return 0; // Canlılar kategorinin en üstünde
      if (!st.isFin) return 1; // Başlamamışlar ortada
      return 2; // Bitenler (MS) kendi kategorisinin en altında
    };

    const buildGroups = (list: BulletinMatch[], prefix: string) => {
      const groups: {
        categoryKey: string;
        categoryTitle: string;
        categoryLogo: string;
        matches: BulletinMatch[];
      }[] = [];

      list.forEach((m) => {
        const catTitle = m.category || 'Müsabakalar';
        const catNorm = normKey(catTitle);
        const fullKey = `${prefix}::${catNorm}`;
        let existing = groups.find((g) => g.categoryKey === fullKey);
        if (!existing) {
          const th = getEliteTheme(catTitle, m.homeTeam, m.awayTeam);
          existing = {
            categoryKey: fullKey,
            categoryTitle: catTitle,
            categoryLogo: resolveCategoryLogo(catTitle, (th as any)?.leagueLogo),
            matches: []
          };
          groups.push(existing);
        }
        existing.matches.push(m);
      });

      // Her kategorinin içinde biten (MS) maçları otomatik en alta indir (FotMob sırası)
      groups.forEach((g) => {
        g.matches.sort(
          (a, b) =>
            getStatusOrder(a) - getStatusOrder(b) ||
            getMatchTimeMs(a.date, a.time) - getMatchTimeMs(b.date, b.time) ||
            a.id - b.id
        );
      });

      return groups;
    };

    const matchesSearch = (m: BulletinMatch) => {
      if (!q) return true;
      return (
        normKey(m.homeTeam).includes(q) ||
        normKey(m.awayTeam).includes(q) ||
        normKey(m.category).includes(q)
      );
    };

    // 1) SADECE CANLI MODU
    if (matchViewMode === 'ONLY_LIVE') {
      const liveOnly = bulletinMatches
        .filter((m) => getMatchState(m).isLive && matchesSearch(m))
        .sort(
          (a, b) =>
            getMatchTimeMs(a.date, a.time) - getMatchTimeMs(b.date, b.time) || a.id - b.id
        );
      return buildGroups(liveOnly, 'ONLY_LIVE');
    }

    const dayList = bulletinMatches
      .filter((m) => m.date === activeDateStr && matchesSearch(m))
      .sort(
        (a, b) =>
          getMatchTimeMs(a.date, a.time) - getMatchTimeMs(b.date, b.time) || a.id - b.id
      );

    // 2) HEPSİ VE SAATE GÖRE: Canlılar günün en üstünde, başlamamışlar ortada, MS (bitenler) günün en altında
    const livePart = dayList.filter((m) => getMatchState(m).isLive);
    const upcomingPart = dayList.filter((m) => {
      const st = getMatchState(m);
      return !st.isLive && !st.isFin;
    });
    const finishedPart = dayList.filter((m) => getMatchState(m).isFin);

    return [
      ...buildGroups(livePart, 'LIVE_TOP'),
      ...buildGroups(upcomingPart, 'REST_UPCOMING'),
      ...buildGroups(finishedPart, 'REST_FINISHED')
    ];
  }, [
    bulletinMatches,
    activeDateStr,
    matchViewMode,
    globalSearch,
    officialMatchMap,
    liveMap,
    leagueThemeTick,
    nowMs
  ]);

  const totalLiveCountNow = useMemo(() => {
    return bulletinMatches.filter((m) => getMatchState(m).isLive).length;
  }, [bulletinMatches, officialMatchMap, liveMap, nowMs]);

  // Genel Puan Tablosu ve Anlık Sıralama Haritası
  const { overallStandings, liveMasterRankByPlayer } = useMemo(() => {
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
        liveAddDfoSkor: number;
        liveAddTffSkor: number;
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
        liveAddSkor: 0,
        liveAddDfoSkor: 0,
        liveAddTffSkor: 0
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
          liveAddSkor: 0,
          liveAddDfoSkor: 0,
          liveAddTffSkor: 0
        };
      }
    });

    const allPlayerIds = Object.keys(tableMap);
    bulletinMatches.forEach((m) => {
      const st = getMatchState(m);

      if (m.week_num >= firstRecentWeek && (st.isFin || st.isLive)) {
        allPlayerIds.forEach((pid) => {
          const pr = predictionsMap[`${pid}-${m.week_num}-${m.id}`];
          if (pr && /^\d+-\d+$/.test(pr)) {
            tableMap[pid].totalPreds += 1;
          }
        });
      }

      if (st.isFin || !st.isLive || st.hScore === '-' || st.aScore === '-') return;

      const targetSc = `${st.hScore}-${st.aScore}`;
      const winners = allPlayerIds.filter(
        (pid) => predictionsMap[`${pid}-${m.week_num}-${m.id}`] === targetSc
      );
      const { ptsByUid } = computeSplitWinnerPtsMap(
        winners,
        m.week_num,
        m.id,
        predBarajMap,
        barajMetaMap,
        nowMs
      );
      const isTff = isStrictTffMatch(m.category, m.homeTeam, m.awayTeam, st.off?.pool_type);

      winners.forEach((pid) => {
        const pts = ptsByUid[pid] ?? 0;
        tableMap[pid].master += pts;
        tableMap[pid].skor += 1;
        tableMap[pid].liveAddPts += pts;
        tableMap[pid].liveAddSkor += 1;
        if (isTff) {
          tableMap[pid].tff += pts;
          tableMap[pid].tffSkor += 1;
          tableMap[pid].liveAddTffPts += pts;
          tableMap[pid].liveAddTffSkor += 1;
        } else {
          tableMap[pid].dfo += pts;
          tableMap[pid].dfoSkor += 1;
          tableMap[pid].liveAddDfoPts += pts;
          tableMap[pid].liveAddDfoSkor += 1;
        }
      });
    });

    const allRows = Object.values(tableMap);
    const rankLookup: Record<string, { rank: number; master: number; skor: number }> = {};
    [...allRows]
      .sort(
        (a, b) =>
          b.master - a.master ||
          b.skor - a.skor ||
          a.rawName.localeCompare(b.rawName, 'tr')
      )
      .forEach((r, idx) => {
        rankLookup[r.id] = { rank: idx + 1, master: r.master, skor: r.skor };
      });

    allRows.sort((a, b) => {
      if (categoryTab === 'DFO') {
        return b.dfo - a.dfo || b.dfoSkor - a.dfoSkor || a.rawName.localeCompare(b.rawName, 'tr');
      }
      if (categoryTab === 'TFF') {
        return b.tff - a.tff || b.tffSkor - a.tffSkor || a.rawName.localeCompare(b.rawName, 'tr');
      }
      if (categoryTab === 'SKOR') {
        if (skorSubTab === 'DFO') {
          return (
            b.dfoSkor - a.dfoSkor ||
            b.skor - a.skor ||
            b.dfo - a.dfo ||
            a.rawName.localeCompare(b.rawName, 'tr')
          );
        }
        if (skorSubTab === 'TFF') {
          return (
            b.tffSkor - a.tffSkor ||
            b.skor - a.skor ||
            b.tff - a.tff ||
            a.rawName.localeCompare(b.rawName, 'tr')
          );
        }
        return b.skor - a.skor || b.master - a.master || a.rawName.localeCompare(b.rawName, 'tr');
      }
      return b.master - a.master || b.skor - a.skor || a.rawName.localeCompare(b.rawName, 'tr');
    });

    return {
      overallStandings: allRows.map((item, idx) => ({ ...item, displayRank: idx + 1 })),
      liveMasterRankByPlayer: rankLookup
    };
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
    skorSubTab,
    nowMs
  ]);

  // Seçili Haftanın Ham Bülten Verisi + Kazanılan Hafta Bonusları + Haftanın Özeti
  const { weeklyArchiveStandings, archiveWeekDigest } = useMemo(() => {
    const wMap: Record<
      string,
      {
        id: string;
        rawName: string;
        favTeam: string;
        dfo: number;
        tff: number;
        bonus: number;
        rawMatchPts: number;
        master: number;
        dfoSkor: number;
        tffSkor: number;
        skor: number;
        totalPreds: number;
        liveAddPts: number;
        liveAddDfoPts: number;
        liveAddTffPts: number;
        liveAddSkor: number;
        liveAddDfoSkor: number;
        liveAddTffSkor: number;
      }
    > = {};

    const ensurePlayer = (uidRaw: string) => {
      const uid = String(uidRaw || '').trim();
      if (!uid || EXCLUDED_IDS.has(uid)) return null;
      if (!wMap[uid]) {
        const sumFallback = summaryRows.find((s) => String(s.user_id) === uid);
        wMap[uid] = {
          id: uid,
          rawName: accountsMap[uid]?.name || sumFallback?.oyuncu_adi || uid,
          favTeam: accountsMap[uid]?.favTeam || '',
          dfo: 0,
          tff: 0,
          bonus: 0,
          rawMatchPts: 0,
          master: 0,
          dfoSkor: 0,
          tffSkor: 0,
          skor: 0,
          totalPreds: 0,
          liveAddPts: 0,
          liveAddDfoPts: 0,
          liveAddTffPts: 0,
          liveAddSkor: 0,
          liveAddDfoSkor: 0,
          liveAddTffSkor: 0
        };
      }
      return wMap[uid];
    };

    Object.keys(accountsMap).forEach(ensurePlayer);

    let finMatchCount = 0;
    let totalMatchCount = 24;

    const memMatches = bulletinMatches.filter((m) => m.week_num === archiveWeek);
    if (memMatches.length > 0) {
      totalMatchCount = memMatches.length;
      memMatches.forEach((m) => {
        const st = getMatchState(m);
        const isTff = isStrictTffMatch(m.category, m.homeTeam, m.awayTeam, st.off?.pool_type);
        if (st.isFin) finMatchCount += 1;

        if (st.off && st.off.status === 'FINISHED') {
          (st.off.winner_ids || []).forEach((pid: string) => {
            const p = ensurePlayer(pid);
            if (!p) return;
            const pts = resolveOfficialWinnerPts(st.off, pid);
            p.rawMatchPts += pts;
            p.skor += 1;
            if (isTff) {
              p.tff += pts;
              p.tffSkor += 1;
            } else {
              p.dfo += pts;
              p.dfoSkor += 1;
            }
          });
        } else if ((st.isLive || st.isFin) && st.hScore !== '-' && st.aScore !== '-') {
          const targetSc = `${st.hScore}-${st.aScore}`;
          const winners = Object.keys(wMap).filter(
            (pid) => predictionsMap[`${pid}-${m.week_num}-${m.id}`] === targetSc
          );
          const { ptsByUid } = computeSplitWinnerPtsMap(
            winners,
            m.week_num,
            m.id,
            predBarajMap,
            barajMetaMap,
            nowMs
          );
          winners.forEach((pid) => {
            const p = ensurePlayer(pid);
            if (!p) return;
            const pts = ptsByUid[pid] ?? 0;
            p.rawMatchPts += pts;
            p.skor += 1;
            if (st.isLive) {
              p.liveAddPts += pts;
              p.liveAddSkor += 1;
            }
            if (isTff) {
              p.tff += pts;
              p.tffSkor += 1;
              if (st.isLive) {
                p.liveAddTffPts += pts;
                p.liveAddTffSkor += 1;
              }
            } else {
              p.dfo += pts;
              p.dfoSkor += 1;
              if (st.isLive) {
                p.liveAddDfoPts += pts;
                p.liveAddDfoSkor += 1;
              }
            }
          });
        }
      });
    } else {
      const memFinForWeek = allFinOfficialRows.filter(
        (m: any) => Number(m.week_num) === Number(archiveWeek)
      );
      const sourceMatches =
        memFinForWeek.length > 0
          ? memFinForWeek
          : archiveWeekMatches.filter((m: any) => m.status === 'FINISHED');

      finMatchCount = sourceMatches.length;
      totalMatchCount = Math.max(24, sourceMatches.length);

      sourceMatches.forEach((m: any) => {
        const isTff = m.pool_type === 'TFF';
        (m.winner_ids || []).forEach((pid: string) => {
          const p = ensurePlayer(pid);
          if (!p) return;
          const pts = resolveOfficialWinnerPts(m, pid);
          p.rawMatchPts += pts;
          p.skor += 1;
          if (isTff) {
            p.tff += pts;
            p.tffSkor += 1;
          } else {
            p.dfo += pts;
            p.dfoSkor += 1;
          }
        });
      });
    }

    // Seçili haftanın resmi bonuslarını (Puan Lideri +3 / Skor Kralı +3) işle
    const wkMeta = allOfficialWeeksMeta.find(
      (w: any) => Number(w.week_num) === Number(archiveWeek)
    );
    const isWeekSealed = Boolean(wkMeta?.is_completed);
    const bonusActive = isWeekSealed && wkMeta?.bonus_enabled !== false;

    const pBonusVal = bonusActive
      ? wkMeta?.puan_bonus !== null && wkMeta?.puan_bonus !== undefined
        ? Number(wkMeta.puan_bonus)
        : 3
      : 0;
    const sBonusVal = bonusActive
      ? wkMeta?.skor_bonus !== null && wkMeta?.skor_bonus !== undefined
        ? Number(wkMeta.skor_bonus)
        : 3
      : 0;

    const officialPuanIds: string[] = isWeekSealed
      ? (wkMeta?.puan_lideri_ids || []).map((x: any) => String(x).trim()).filter(Boolean)
      : [];
    const officialSkorIds: string[] = isWeekSealed
      ? (wkMeta?.skor_krali_ids || []).map((x: any) => String(x).trim()).filter(Boolean)
      : [];

    if (pBonusVal > 0) {
      officialPuanIds.forEach((uid) => {
        const p = ensurePlayer(uid);
        if (p) p.bonus += pBonusVal;
      });
    }
    if (sBonusVal > 0) {
      officialSkorIds.forEach((uid) => {
        const p = ensurePlayer(uid);
        if (p) p.bonus += sBonusVal;
      });
    }

    Object.values(wMap).forEach((p) => {
      p.master = p.dfo + p.tff + p.bonus;
    });

    // Haftanın Özeti Liderlerini Belirle (Resmi mühürlüyse resmi kayıt, devam ediyorsa anlık lider)
    const allWeekPlayers = Object.values(wMap);
    const maxRawPts = allWeekPlayers.reduce((mx, r) => Math.max(mx, r.rawMatchPts), 0);
    const maxSkorCnt = allWeekPlayers.reduce((mx, r) => Math.max(mx, r.skor), 0);

    const effectivePuanIds =
      officialPuanIds.length > 0
        ? officialPuanIds
        : maxRawPts > 0
        ? allWeekPlayers.filter((r) => r.rawMatchPts === maxRawPts).map((r) => r.id)
        : [];

    const effectiveSkorIds =
      officialSkorIds.length > 0
        ? officialSkorIds
        : maxSkorCnt > 0
        ? allWeekPlayers.filter((r) => r.skor === maxSkorCnt).map((r) => r.id)
        : [];

    const digest = {
      isSealed: isWeekSealed,
      finCount: finMatchCount,
      totalCount: totalMatchCount,
      puanBonus: pBonusVal,
      skorBonus: sBonusVal,
      puanLeaders: effectivePuanIds.map((uid) => {
        const p = ensurePlayer(uid);
        return {
          id: uid,
          rawName: p?.rawName || uid,
          favTeam: p?.favTeam || '',
          val: p?.rawMatchPts || maxRawPts
        };
      }),
      skorLeaders: effectiveSkorIds.map((uid) => {
        const p = ensurePlayer(uid);
        return {
          id: uid,
          rawName: p?.rawName || uid,
          favTeam: p?.favTeam || '',
          val: p?.skor || maxSkorCnt
        };
      })
    };

    const filteredRows = allWeekPlayers
      .filter((r) => {
        if (categoryTab === 'DFO') return r.dfo > 0 || r.dfoSkor > 0;
        if (categoryTab === 'TFF') return r.tff > 0 || r.tffSkor > 0;
        if (categoryTab === 'SKOR') {
          if (skorSubTab === 'DFO') return r.dfoSkor > 0;
          if (skorSubTab === 'TFF') return r.tffSkor > 0;
          return r.skor > 0;
        }
        return r.master > 0 || r.skor > 0 || r.bonus > 0;
      })
      .sort((a, b) => {
        if (categoryTab === 'DFO') {
          return b.dfo - a.dfo || b.dfoSkor - a.dfoSkor || a.rawName.localeCompare(b.rawName, 'tr');
        }
        if (categoryTab === 'TFF') {
          return b.tff - a.tff || b.tffSkor - a.tffSkor || a.rawName.localeCompare(b.rawName, 'tr');
        }
        if (categoryTab === 'SKOR') {
          if (skorSubTab === 'DFO') {
            return (
              b.dfoSkor - a.dfoSkor ||
              b.skor - a.skor ||
              b.dfo - a.dfo ||
              a.rawName.localeCompare(b.rawName, 'tr')
            );
          }
          if (skorSubTab === 'TFF') {
            return (
              b.tffSkor - a.tffSkor ||
              b.skor - a.skor ||
              b.tff - a.tff ||
              a.rawName.localeCompare(b.rawName, 'tr')
            );
          }
          return b.skor - a.skor || b.master - a.master || a.rawName.localeCompare(b.rawName, 'tr');
        }
        return b.master - a.master || b.skor - a.skor || a.rawName.localeCompare(b.rawName, 'tr');
      })
      .map((item, idx) => ({ ...item, displayRank: idx + 1 }));

    return {
      weeklyArchiveStandings: filteredRows,
      archiveWeekDigest: digest
    };
  }, [
    accountsMap,
    summaryRows,
    bulletinMatches,
    archiveWeek,
    archiveWeekMatches,
    allFinOfficialRows,
    allOfficialWeeksMeta,
    officialMatchMap,
    liveMap,
    predictionsMap,
    categoryTab,
    skorSubTab,
    nowMs
  ]);

  // Seçili Hafta Sonu İtibarıyla Genel Puan Durumu (Örn: 1. Hafta Genel, 3. Hafta Genel...)
  const cumulativeArchiveStandings = useMemo(() => {
    const activeIds = Object.keys(accountsMap).filter((id) => !EXCLUDED_IDS.has(id));
    const cMap: Record<
      string,
      {
        id: string;
        rawName: string;
        favTeam: string;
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
        liveAddDfoSkor: number;
        liveAddTffSkor: number;
      }
    > = {};

    summaryRows.forEach((r) => {
      const uid = String(r.user_id || '').trim();
      if (!uid || EXCLUDED_IDS.has(uid)) return;
      const hist = historicalSplitMap[uid];
      cMap[uid] = {
        id: uid,
        rawName: accountsMap[uid]?.name || r.oyuncu_adi || uid,
        favTeam: accountsMap[uid]?.favTeam || '',
        dfo: Number(r.dfo_puan || 0),
        tff: Number(r.tff_puan || 0),
        bonus: Number(r.bonus_puan || 0),
        master: Number(r.master_puan || 0),
        skor: Number(r.tam_isabet || 0),
        dfoSkor: hist?.dfoSkor || 0,
        tffSkor: hist?.tffSkor || 0,
        totalPreds: 0,
        liveAddPts: 0,
        liveAddDfoPts: 0,
        liveAddTffPts: 0,
        liveAddSkor: 0,
        liveAddDfoSkor: 0,
        liveAddTffSkor: 0
      };
    });

    activeIds.forEach((uid) => {
      if (!cMap[uid]) {
        const hist = historicalSplitMap[uid];
        cMap[uid] = {
          id: uid,
          rawName: accountsMap[uid]?.name || uid,
          favTeam: accountsMap[uid]?.favTeam || '',
          dfo: 0,
          tff: 0,
          bonus: 0,
          master: 0,
          skor: 0,
          dfoSkor: hist?.dfoSkor || 0,
          tffSkor: hist?.tffSkor || 0,
          totalPreds: 0,
          liveAddPts: 0,
          liveAddDfoPts: 0,
          liveAddTffPts: 0,
          liveAddSkor: 0,
          liveAddDfoSkor: 0,
          liveAddTffSkor: 0
        };
      }
    });

    // Seçili haftadan sonraki haftaların resmi maç puanlarını düş
    allFinOfficialRows.forEach((m: any) => {
      if (Number(m.week_num) <= archiveWeek) return;
      const isTff = m.pool_type === 'TFF';
      (m.winner_ids || []).forEach((wRaw: any) => {
        const uid = String(wRaw || '').trim();
        if (!cMap[uid]) return;
        const pts = resolveOfficialWinnerPts(m, uid);
        if (isTff) {
          cMap[uid].tff = Math.max(0, cMap[uid].tff - pts);
          cMap[uid].tffSkor = Math.max(0, cMap[uid].tffSkor - 1);
        } else {
          cMap[uid].dfo = Math.max(0, cMap[uid].dfo - pts);
          cMap[uid].dfoSkor = Math.max(0, cMap[uid].dfoSkor - 1);
        }
        cMap[uid].skor = Math.max(0, cMap[uid].skor - 1);
      });
    });

    // Seçili haftadan sonraki haftaların mühürlü bonuslarını düş
    allOfficialWeeksMeta.forEach((w: any) => {
      if (Number(w.week_num) <= archiveWeek) return;
      if (!w.is_completed || w.bonus_enabled === false) return;
      const pBns =
        w.puan_bonus !== null && w.puan_bonus !== undefined ? Number(w.puan_bonus) : 3;
      if (pBns > 0) {
        (w.puan_lideri_ids || []).forEach((idRaw: any) => {
          const uid = String(idRaw || '').trim();
          if (cMap[uid]) cMap[uid].bonus = Math.max(0, cMap[uid].bonus - pBns);
        });
      }
      const sBns =
        w.skor_bonus !== null && w.skor_bonus !== undefined ? Number(w.skor_bonus) : 3;
      if (sBns > 0) {
        (w.skor_krali_ids || []).forEach((idRaw: any) => {
          const uid = String(idRaw || '').trim();
          if (cMap[uid]) cMap[uid].bonus = Math.max(0, cMap[uid].bonus - sBns);
        });
      }
    });

    // Seçili hafta veya öncesinde aktif canlı maç varsa ekle
    const allPlayerIds = Object.keys(cMap);
    bulletinMatches.forEach((m) => {
      if (m.week_num > archiveWeek) return;
      const st = getMatchState(m);
      if (st.off && st.off.status === 'FINISHED') return;
      if ((!st.isLive && !st.isFin) || st.hScore === '-' || st.aScore !== '-' === false) return;

      const targetSc = `${st.hScore}-${st.aScore}`;
      const winners = allPlayerIds.filter(
        (pid) => predictionsMap[`${pid}-${m.week_num}-${m.id}`] === targetSc
      );
      const pts = calcMatchPts(winners.length);
      const isTff = isStrictTffMatch(m.category, m.homeTeam, m.awayTeam, st.off?.pool_type);

      winners.forEach((pid) => {
        cMap[pid].skor += 1;
        if (st.isLive) {
          cMap[pid].liveAddPts += pts;
          cMap[pid].liveAddSkor += 1;
        }
        if (isTff) {
          cMap[pid].tff += pts;
          cMap[pid].tffSkor += 1;
          if (st.isLive) {
            cMap[pid].liveAddTffPts += pts;
            cMap[pid].liveAddTffSkor += 1;
          }
        } else {
          cMap[pid].dfo += pts;
          cMap[pid].dfoSkor += 1;
          if (st.isLive) {
            cMap[pid].liveAddDfoPts += pts;
            cMap[pid].liveAddDfoSkor += 1;
          }
        }
      });
    });

    const list = Object.values(cMap).map((r) => ({
      ...r,
      master: r.dfo + r.tff + r.bonus
    }));

    list.sort((a, b) => {
      if (categoryTab === 'DFO') {
        return b.dfo - a.dfo || b.dfoSkor - a.dfoSkor || a.rawName.localeCompare(b.rawName, 'tr');
      }
      if (categoryTab === 'TFF') {
        return b.tff - a.tff || b.tffSkor - a.tffSkor || a.rawName.localeCompare(b.rawName, 'tr');
      }
      if (categoryTab === 'SKOR') {
        if (skorSubTab === 'DFO') {
          return (
            b.dfoSkor - a.dfoSkor ||
            b.skor - a.skor ||
            b.dfo - a.dfo ||
            a.rawName.localeCompare(b.rawName, 'tr')
          );
        }
        if (skorSubTab === 'TFF') {
          return (
            b.tffSkor - a.tffSkor ||
            b.skor - a.skor ||
            b.tff - a.tff ||
            a.rawName.localeCompare(b.rawName, 'tr')
          );
        }
        return b.skor - a.skor || b.master - a.master || a.rawName.localeCompare(b.rawName, 'tr');
      }
      return b.master - a.master || b.skor - a.skor || a.rawName.localeCompare(b.rawName, 'tr');
    });

    return list.map((item, idx) => ({ ...item, displayRank: idx + 1 }));
  }, [
    accountsMap,
    summaryRows,
    historicalSplitMap,
    allFinOfficialRows,
    allOfficialWeeksMeta,
    bulletinMatches,
    archiveWeek,
    officialMatchMap,
    liveMap,
    predictionsMap,
    categoryTab,
    skorSubTab,
    nowMs
  ]);

  const predWeekOptions = useMemo(() => {
    return Array.from(new Set(bulletinMatches.map((m) => m.week_num))).sort((a, b) => a - b);
  }, [bulletinMatches]);

  const activePredMatches = useMemo(() => {
    return bulletinMatches.filter((m) => m.week_num === activePredWeek);
  }, [bulletinMatches, activePredWeek]);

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

  // =========================================================================
  // SİTEYE GİRİŞ: GÜNDE 1 KEZ HATIRLATMA + SON 2 SAAT ACİL SİNYAL ALARMI
  // =========================================================================
  const [isMissingAlertOpen, setIsMissingAlertOpen] = useState<boolean>(false);
  const lastAlarmBeepSigRef = useRef<string>('');

  const playUrgentTwoHourSignal = () => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([200, 100, 200]);
      }
      const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const t0 = ctx.currentTime;
      [880, 1174.66, 880, 1174.66].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0 + idx * 0.13);
        gain.gain.setValueAtTime(0.16, t0 + idx * 0.13);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + idx * 0.13 + 0.11);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0 + idx * 0.13);
        osc.stop(t0 + idx * 0.13 + 0.12);
      });
    } catch {}
  };

  const missingPredSummary = useMemo(() => {
    if (loading || !session || session.role !== 'player' || !session.userId) return null;
    const uid = String(session.userId).trim();
    if (!uid || EXCLUDED_IDS.has(uid)) return null;

    const checkTs = Date.now();
    const lockBuf = isFrictionUser(uid) ? 90_000 : 60_000;
    const TWO_HOURS_MS = 2 * 3600_000;

    const byWeek = new Map<
      number,
      {
        weekNum: number;
        totalInWeek: number;
        filledInWeek: number;
        openMissingMatches: BulletinMatch[];
        nearestLockMs: number;
      }
    >();

    const urgentMatches2h: Array<{ match: BulletinMatch; lockAtMs: number }> = [];

    bulletinMatches.forEach((m) => {
      if (!byWeek.has(m.week_num)) {
        byWeek.set(m.week_num, {
          weekNum: m.week_num,
          totalInWeek: 0,
          filledInWeek: 0,
          openMissingMatches: [],
          nearestLockMs: Infinity
        });
      }
      const bucket = byWeek.get(m.week_num)!;
      bucket.totalInWeek += 1;

      const savedSc = predictionsMap[`${uid}-${m.week_num}-${m.id}`];
      const hasPred = Boolean(savedSc && savedSc.includes('-'));
      if (hasPred) {
        bucket.filledInWeek += 1;
        return;
      }

      const st = getMatchState(m);
      const lockAtMs = st.kMs > 0 ? st.kMs - lockBuf : 0;
      const isOpenForPred = !st.isLive && !st.isFin && lockAtMs > checkTs;

      if (isOpenForPred) {
        bucket.openMissingMatches.push(m);
        if (lockAtMs < bucket.nearestLockMs) {
          bucket.nearestLockMs = lockAtMs;
        }
        if (lockAtMs - checkTs <= TWO_HOURS_MS) {
          urgentMatches2h.push({ match: m, lockAtMs });
        }
      }
    });

    const weeksWithMissing = Array.from(byWeek.values())
      .filter((w) => w.openMissingMatches.length > 0)
      .sort((a, b) => a.nearestLockMs - b.nearestLockMs || a.weekNum - b.weekNum);

    if (weeksWithMissing.length === 0) return null;

    urgentMatches2h.sort((a, b) => a.lockAtMs - b.lockAtMs || a.match.id - b.match.id);
    const isTwoHourAlarm = urgentMatches2h.length > 0;
    const urgentSignature = urgentMatches2h
      .map((u) => `${u.match.week_num}-${u.match.id}`)
      .join(',');

    const primary = weeksWithMissing[0];
    const sortedMissing = [...primary.openMissingMatches].sort(
      (a, b) => getMatchTimeMs(a.date, a.time) - getMatchTimeMs(b.date, b.time) || a.id - b.id
    );

    const totalOpenMissing = weeksWithMissing.reduce(
      (sum, w) => sum + w.openMissingMatches.length,
      0
    );
    const isBrandNewBulletin = !isTwoHourAlarm && primary.filledInWeek === 0;

    const diffMs = Math.max(0, primary.nearestLockMs - checkTs);
    const totalMins = Math.floor(diffMs / 60_000);
    const days = Math.floor(totalMins / 1440);
    const hrs = Math.floor((totalMins % 1440) / 60);
    const mins = totalMins % 60;

    const remainLabel =
      days > 0
        ? `${days} gün ${hrs} sa ${mins} dk`
        : hrs > 0
        ? `${hrs} saat ${mins} dk`
        : `${Math.max(1, mins)} dakika`;

    const previewMatches = isTwoHourAlarm
      ? urgentMatches2h.map((u) => u.match)
      : sortedMissing;

    return {
      uid,
      isBrandNewBulletin,
      isTwoHourAlarm,
      urgentCount2h: urgentMatches2h.length,
      urgentSignature,
      isUrgent: isTwoHourAlarm,
      remainLabel,
      totalOpenMissing,
      previewMatches,
      primary: {
        ...primary,
        openMissingMatches: sortedMissing
      },
      extraWeeks: weeksWithMissing.slice(1)
    };
  }, [
    loading,
    session,
    bulletinMatches,
    predictionsMap,
    officialMatchMap,
    liveMap,
    nowMs
  ]);

  const acknowledgeMissingAlert = () => {
    if (missingPredSummary) {
      try {
        localStorage.setItem(
          `etml_pred_daily_rem_ts_${missingPredSummary.uid}`,
          String(Date.now())
        );
        if (missingPredSummary.isTwoHourAlarm && missingPredSummary.urgentSignature) {
          localStorage.setItem(
            `etml_pred_2h_alarm_ack_${missingPredSummary.uid}`,
            missingPredSummary.urgentSignature
          );
        }
      } catch {}
    }
    setIsMissingAlertOpen(false);
  };

  useEffect(() => {
    if (!missingPredSummary) {
      setIsMissingAlertOpen(false);
      return;
    }
    if (bottomTab === 'TAHMIN') return;

    const { uid, isTwoHourAlarm, urgentSignature } = missingPredSummary;
    const dailyKey = `etml_pred_daily_rem_ts_${uid}`;
    const urgentAckKey = `etml_pred_2h_alarm_ack_${uid}`;
    const ONE_DAY_MS = 24 * 3600_000;

    try {
      // 1) SON 2 SAAT KURALI: 2 saat içinde kapanacak oynanmamış maç varsa sinyal alarmı ver
      if (isTwoHourAlarm && urgentSignature) {
        const ackedSig = localStorage.getItem(urgentAckKey) || '';
        if (ackedSig !== urgentSignature) {
          setIsMissingAlertOpen(true);
          if (lastAlarmBeepSigRef.current !== urgentSignature) {
            lastAlarmBeepSigRef.current = urgentSignature;
            playUrgentTwoHourSignal();
          }
        }
        return;
      }

      // 2) GÜNLÜK KURAL: 24 saatte yalnızca 1 kez hatırlat
      const lastDailyTs = Number(localStorage.getItem(dailyKey) || '0');
      if (!lastDailyTs || Date.now() - lastDailyTs >= ONE_DAY_MS) {
        localStorage.setItem(dailyKey, String(Date.now()));
        setIsMissingAlertOpen(true);
      }
    } catch {}
  }, [missingPredSummary, bottomTab]);

  const jumpToMissingPredictions = (targetWeek?: number) => {
    acknowledgeMissingAlert();
    setActivePredWeek(targetWeek || missingPredSummary?.primary.weekNum || activePredWeek);
    setPredFilterMode('UNFILLED');
    setExpandedPredCards({});
    setBottomTab('TAHMIN');
  };

  useEffect(() => {
    try {
      if (localStorage.getItem('etml_corp_test_visual') === 'etml-classic') {
        setVisualMode('etml-classic');
      }
    } catch {}
  }, []);

  const isLight = visualMode === 'ebook-light';
  const isClassicEtml = visualMode === 'etml-classic';
  const ui = isLight
    ? {
        appBg: 'bg-[#f1f3f6] text-[#0f172a]',
        headerBg: 'bg-[#e6e9ef]/95 border-[#cbd1dc]',
        cardBg: 'bg-[#ffffff] border-[#d8dde6]',
        subBg: 'bg-[#e8ebf0]',
        divider: 'divide-[#e6e9ef] border-[#d8dde6]',
        rowHover: 'hover:bg-[#f5f7fa]',
        muted: 'text-[#525b6b]',
        navBg: 'bg-[#eceff4]/95 border-[#cfd5e0]',
        pillActive: 'bg-[#0f172a] text-[#ffffff] border-[#0f172a]',
        pillIdle: 'bg-[#f4f6f9] text-[#1e293b] border-[#cbd2de]',
        ptsCell: 'bg-[#eef0f4] text-[#000000]',
        inputBg: 'bg-[#e6e9ef] text-[#0f172a] placeholder-[#64748b]'
      }
    : isClassicEtml
    ? {
        appBg: 'bg-[#040917] text-[#f8fafc]',
        headerBg: 'bg-[#050c1d]/95 border-[#1e293b]',
        cardBg: 'bg-[#071126] border-[#1e293b] shadow-[0_6px_20px_rgba(0,0,0,0.4)]',
        subBg: 'bg-[#0c1a38]',
        divider: 'divide-[#1e293b]/80 border-[#1e293b]',
        rowHover: 'hover:bg-[#10224a]/70',
        muted: 'text-[#94a3b8]',
        navBg: 'bg-[#050c1d]/95 border-[#1e293b]',
        pillActive:
          'bg-[#15368a] text-[#ffffff] border-[#60a5fa]/80 shadow-[0_0_12px_rgba(37,99,235,0.45)]',
        pillIdle:
          'bg-[#040917] text-[#cbd5e1] border-[#1e293b] hover:border-[#38bdf8]/60 hover:text-white',
        ptsCell:
          'bg-[#102a6b]/85 border-l border-[#60a5fa]/35 text-[#ffffff] shadow-[inset_0_0_10px_rgba(29,78,216,0.35)]',
        inputBg: 'bg-[#040917] border border-[#1e293b] text-[#f8fafc] placeholder-[#64748b]'
      }
    : visualMode === 'ebook-dark'
    ? {
        appBg: 'bg-[#000000] text-[#f5f5f5]',
        headerBg: 'bg-[#080808] border-[#222222]',
        cardBg: 'bg-[#111111] border-[#242424]',
        subBg: 'bg-[#1c1c1c]',
        divider: 'divide-[#1f1f1f] border-[#242424]',
        rowHover: 'hover:bg-[#181818]',
        muted: 'text-[#9a9a9a]',
        navBg: 'bg-[#080808]/95 border-[#222222]',
        pillActive: 'bg-[#ffffff] text-[#000000] border-[#ffffff]',
        pillIdle: 'bg-[#181818] text-[#b8b8b8] border-[#2c2c2c]',
        ptsCell: 'bg-[#191919] text-[#ffffff]',
        inputBg: 'bg-[#1b1b1b] text-[#f5f5f5] placeholder-[#888888]'
      }
    : {
        appBg: 'bg-[#0f0f0f] text-[#f1f1f1]',
        headerBg: 'bg-[#161616] border-[#262626]',
        cardBg: 'bg-[#1d1d1d] border-[#2a2a2a]',
        subBg: 'bg-[#282828]',
        divider: 'divide-[#272727] border-[#2a2a2a]',
        rowHover: 'hover:bg-[#252525]',
        muted: 'text-[#9e9e9e]',
        navBg: 'bg-[#161616]/95 border-[#262626]',
        pillActive: 'bg-[#ffffff] text-[#0f0f0f] border-[#ffffff]',
        pillIdle: 'bg-[#252525] text-[#c4c4c4] border-[#333333]',
        ptsCell: 'bg-[#242424] text-[#ffffff]',
        inputBg: 'bg-[#282828] text-[#f1f1f1] placeholder-[#9e9e9e]'
      };

  const [corpLoginId, setCorpLoginId] = useState<string>('');
  const [corpLoginPass, setCorpLoginPass] = useState<string>('');
  const [corpLoginErr, setCorpLoginErr] = useState<string>('');
  const [corpLoggingIn, setCorpLoggingIn] = useState<boolean>(false);

  const handleCorporateLogout = () => {
    if (typeof window === 'undefined') return;
    if (!window.confirm('Oturumunuzu kapatmak (Çıkış Yapmak) istiyor musunuz?')) return;

    writePortalSession(null);
    setIsQuickMenuOpen(false);
    setSession(null);
  };

  const handleCorporateLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const uid = corpLoginId.trim();
    const pwd = corpLoginPass.trim();
    if (!uid || !pwd) {
      setCorpLoginErr('Lütfen yarışmacı ID ve şifrenizi girin.');
      return;
    }

    if (uid.toLowerCase() === 'mankoman' || uid === '600060') {
      setCorpLoginErr('Lütfen 6 haneli yarışmacı ID (262728) ile giriş yapın.');
      return;
    }

    setCorpLoggingIn(true);
    setCorpLoginErr('');
    try {
      const [legacyRes, officialRes] = await Promise.all([
        supabase.from('players').select('*').eq('username', uid).maybeSingle(),
        supabase.from('etml_official_players').select('*').eq('user_id', uid).maybeSingle()
      ]);

      const fallbackAcc: any = (TEST_ACCOUNTS as any)[uid];
      const legacyRow: any = legacyRes.data;
      const officialRow: any = officialRes.data;

      if (officialRow && officialRow.is_active === false) {
        setCorpLoginErr('Bu yarışmacı hesabı aktif değildir.');
        setCorpLoggingIn(false);
        return;
      }

      const validPass = String(
        legacyRow?.password ||
          officialRow?.password ||
          fallbackAcc?.pass ||
          fallbackAcc?.password ||
          ''
      ).trim();

      if (!validPass || pwd !== validPass) {
        setCorpLoginErr('Hatalı yarışmacı ID veya şifre.');
        setCorpLoggingIn(false);
        return;
      }

      const resolvedName = String(
        officialRow?.full_name ||
          legacyRow?.name ||
          legacyRow?.full_name ||
          fallbackAcc?.name ||
          uid
      ).trim();

      const rawFav = String(
        officialRow?.favorite_team || legacyRow?.favorite_team || ''
      ).trim();
      const safeFav = isNationalTeamName(rawFav) ? '' : rawFav;

      const newSess: PortalSession = {
        role: 'player',
        userId: uid,
        name: resolvedName,
        favoriteTeam: safeFav
      };

      writePortalSession(newSess);
      setCorpLoginId('');
      setCorpLoginPass('');
      setSession(newSess);
      setBottomTab('MACLAR');
    } catch {
      setCorpLoginErr('Giriş yapılırken bağlantı hatası oluştu.');
    } finally {
      setCorpLoggingIn(false);
    }
  };

      

      

      

  if (!authChecked) {
    return (
      <div className={`fixed inset-0 z-[120] ${ui.appBg} flex items-center justify-center text-sm font-sans`}>
        Yükleniyor...
      </div>
    );
  }

  if (!session || session.role !== 'player' || !isAuthorizedTester) {
    return (
      <div className={`fixed inset-0 z-[120] ${ui.appBg} flex flex-col items-center justify-center p-5 font-sans`}>
        <div className={`max-w-sm w-full rounded-2xl border ${ui.cardBg} p-6 shadow-2xl flex flex-col gap-4`}>
          <div className="flex items-center justify-center gap-0.5">
            <span className="text-2xl font-black tracking-tighter">ETML</span>
            <span className="text-xl font-black text-[#26d07c] -mt-1">+</span>
          </div>

          <div className="text-center">
            <div className="text-sm font-bold">Yarışmacı Girişi</div>
            <p className={`text-xs mt-1 ${ui.muted}`}>
              Klasik ekrana dönmeden doğrudan buradan giriş yapabilirsiniz.
            </p>
          </div>

          <form onSubmit={handleCorporateLogin} className="flex flex-col gap-2.5">
            <input
              type="text"
              value={corpLoginId}
              onChange={(e) => setCorpLoginId(e.target.value)}
              placeholder="6 Haneli Yarışmacı ID"
              className={`w-full px-4 py-2.5 rounded-xl text-xs font-bold outline-none border ${ui.divider} ${ui.inputBg}`}
            />
            <input
              type="password"
              value={corpLoginPass}
              onChange={(e) => setCorpLoginPass(e.target.value)}
              placeholder="Şifre"
              className={`w-full px-4 py-2.5 rounded-xl text-xs font-bold outline-none border ${ui.divider} ${ui.inputBg}`}
            />

            {corpLoginErr && (
              <div className="text-[11.5px] font-bold text-rose-500 text-center">
                {corpLoginErr}
              </div>
            )}

            <button
              type="submit"
              disabled={corpLoggingIn}
              className="mt-1 w-full py-2.5 rounded-xl bg-[#00985f] hover:bg-[#008553] disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
            >
              {corpLoggingIn ? 'Giriş Yapılıyor...' : 'Giriş Yap'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className={`fixed inset-0 z-[120] overflow-y-auto overflow-x-hidden overscroll-y-contain ${ui.appBg} font-sans select-none`}>
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @media (orientation: landscape) and (max-height: 540px) {
              .etml-ls-autohide { display: none !important; }
              .etml-ls-fullwrap { max-width: 100% !important; padding-left: 6px !important; padding-right: 6px !important; }
              .etml-ls-nopb { padding-bottom: 10px !important; }
              .etml-ls-tightmain { padding-top: 4px !important; gap: 6px !important; }
            }
          `
        }}
      />
      <div className="w-full max-w-[780px] mx-auto etml-ls-fullwrap">
        <div
          style={{ zoom: uiZoomValue } as React.CSSProperties}
          className="min-h-screen flex flex-col pb-24 etml-ls-nopb"
        >
        {/* ================================================================= */}
        {/* FOTMOB ÜST BAR (TELEFON YAN ÇEVRİLİNCE OTOMATİK GİZLENİR)         */}
        {/* ================================================================= */}
        <header className={`etml-ls-autohide sticky top-0 z-40 border-b ${ui.headerBg} backdrop-blur-md`}>
          <div className="px-3.5 h-[52px] flex items-center justify-between gap-2">
            {bottomTab === 'MACLAR' && (
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex items-center gap-1.5 shrink-0">
                  <img
                    src={(etmlLogo512 as any)?.src || '/icon.png'}
                    alt="ETML"
                    className="w-7 h-7 rounded-md object-contain shrink-0 drop-shadow-xs"
                  />
                  <span className="text-[18px] sm:text-[19px] font-black tracking-tight leading-none">
                    ETML
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(new CustomEvent('etml-open-duel-arena'))
                  }
                  title="ETML Düello Ligi"
                  className="shrink-0 px-2 py-1 rounded-lg text-[10.5px] sm:text-[11px] font-extrabold leading-none bg-[#00985f] hover:bg-[#00b06f] text-white shadow-xs inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-all"
                >
                  <span className="text-[10px] leading-none">⚔️</span>
                  <span>Düello</span>
                </button>
              </div>
            )}

            {bottomTab === 'TAHMIN' && (
              <div className="flex items-center gap-2">
                <h1 className="text-[19px] font-bold tracking-tight">Tahmin</h1>
                <select
                  value={activePredWeek}
                  onChange={(e) => setActivePredWeek(Number(e.target.value))}
                  className={`px-2.5 py-1 rounded-full text-xs font-bold outline-none cursor-pointer ${ui.subBg}`}
                >
                  {predWeekOptions.map((wk) => (
                    <option key={wk} value={wk} className="bg-[#1d1d1d] text-white">
                      {wk}. Hafta
                    </option>
                  ))}
                </select>
              </div>
            )}

            {bottomTab === 'PUANLAR' && (() => {
              const hdrWeeks = allSeasonWeeks.length > 0 ? allSeasonWeeks : [archiveWeek || 59];
              const minHdrWk = Math.min(...hdrWeeks);
              const maxHdrWk = Math.max(...hdrWeeks);

              const scoredWeeks = hdrWeeks.filter(
                (wk) =>
                  allFinOfficialRows.some((r: any) => Number(r.week_num) === wk) ||
                  bulletinMatches.some((m) => {
                    if (m.week_num !== wk) return false;
                    const st = getMatchState(m);
                    return st.isFin || st.isLive;
                  })
              );
              const latestActiveWk =
                scoredWeeks.length > 0 ? Math.max(...scoredWeeks) : liveBulletinWeek || maxHdrWk;

              const stepHeaderWeek = (nextWk: number) => {
                const clamped = Math.max(minHdrWk, Math.min(maxHdrWk, nextWk));
                setIsWeekJumpOpen(false);
                setArchiveWeek(clamped);
                if (standingsScope !== 'ARSIV') {
                  setStandingsScope('KUMULATIF');
                }
              };

              const pillWrapCls = isLight
                ? 'border-[#b8c2d1] bg-[#dfe4ed]'
                : `${ui.divider} ${ui.subBg}`;

              const weekFrameCls = isLight
                ? 'bg-[#ffffff] border-[#b4bfd0] text-[#0f172a] shadow-xs'
                : 'bg-black/35 border-white/15 text-white shadow-inner';

              const weekArrowCls = isLight
                ? 'bg-[#e6ebf2] hover:bg-[#d5dde9] text-[#0f172a]'
                : 'bg-white/10 hover:bg-white/20 text-white';

              const idleBtnTextCls = isLight
                ? 'text-[#1e293b] hover:text-[#000000]'
                : 'text-[#e2e8f0] hover:text-white';

              return (
                <div className="flex-1 flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                  <h1 className="hidden md:block text-[18px] font-black tracking-tight shrink-0">
                    Puanlar
                  </h1>

                  {/* SOL KAPSÜL: GENEL | ARŞİV */}
                  <div
                    className={`inline-flex items-center rounded-xl p-0.5 border shrink-0 shadow-xs ${pillWrapCls}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setIsWeekJumpOpen(false);
                        setArchiveWeek(latestActiveWk);
                        setStandingsScope('GENEL');
                      }}
                      className={`px-2.5 sm:px-3.5 py-1.5 rounded-[10px] text-[11.5px] sm:text-[13px] font-black tracking-tight whitespace-nowrap cursor-pointer transition-colors ${
                        standingsScope === 'GENEL'
                          ? 'bg-[#00985f] text-white shadow-xs'
                          : idleBtnTextCls
                      }`}
                    >
                      Genel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsWeekJumpOpen(false);
                        setStandingsScope('ARSIV');
                      }}
                      className={`px-2.5 sm:px-3.5 py-1.5 rounded-[10px] text-[11.5px] sm:text-[13px] font-black tracking-tight whitespace-nowrap cursor-pointer transition-colors ${
                        standingsScope === 'ARSIV'
                          ? 'bg-[#00985f] text-white shadow-xs'
                          : idleBtnTextCls
                      }`}
                    >
                      Arşiv
                    </button>
                  </div>

                  {/* ORTA GENİŞ & BELİRGİN ÇERÇEVELİ HAFTA KUMANDASI (İLK TIKTA AÇILIR KUTU GELMEZ, DİREKT KÜMÜLATİF AÇAR) */}
                  <div className="relative flex-1 max-w-[128px] sm:max-w-[168px] min-w-[92px]">
                    <div
                      className={`w-full h-[34px] sm:h-[38px] rounded-xl border ${weekFrameCls} px-1 flex items-center justify-between gap-1 tabular-nums select-none`}
                    >
                      <button
                        type="button"
                        disabled={archiveWeek <= minHdrWk}
                        onClick={() => stepHeaderWeek(archiveWeek - 1)}
                        className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg text-[10.5px] sm:text-xs font-black flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-30 active:scale-95 transition-transform ${weekArrowCls}`}
                        title="Önceki Hafta"
                      >
                        ◀
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (standingsScope !== 'KUMULATIF') {
                            setIsWeekJumpOpen(false);
                            setStandingsScope('KUMULATIF');
                          } else {
                            setIsWeekJumpOpen((prev) => !prev);
                          }
                        }}
                        title={
                          standingsScope !== 'KUMULATIF'
                            ? `${archiveWeek}. Hafta Kümülatif Genel Puan Durumu`
                            : 'Hafta Seçmek İçin Dokunun'
                        }
                        className={`flex-1 h-6 sm:h-7 px-1.5 rounded-lg text-[13px] sm:text-[14.5px] font-black flex items-center justify-center cursor-pointer transition-colors ${
                          standingsScope === 'KUMULATIF'
                            ? 'bg-[#00985f] text-white shadow-xs'
                            : isLight
                            ? 'hover:bg-[#eef2f7] text-[#0f172a]'
                            : 'hover:bg-white/10 text-white'
                        }`}
                      >
                        {archiveWeek}
                      </button>

                      <button
                        type="button"
                        disabled={archiveWeek >= maxHdrWk}
                        onClick={() => stepHeaderWeek(archiveWeek + 1)}
                        className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg text-[10.5px] sm:text-xs font-black flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-30 active:scale-95 transition-transform ${weekArrowCls}`}
                        title="Sonraki Hafta"
                      >
                        ▶
                      </button>
                    </div>

                    {/* YALNIZCA KÜMÜLATİFTEYKEN SAYIYA 2. KEZ BASILIRSA AÇILAN HIZLI HAFTA SEÇİCİ */}
                    {isWeekJumpOpen && standingsScope === 'KUMULATIF' && (
                      <div
                        className={`absolute left-0 top-full mt-1.5 w-56 max-h-60 overflow-y-auto rounded-2xl border ${ui.cardBg} shadow-2xl p-2 z-50 grid grid-cols-4 gap-1 tabular-nums`}
                      >
                        {hdrWeeks.map((wk) => (
                          <button
                            key={`jmp-wk-${wk}`}
                            type="button"
                            onClick={() => {
                              setArchiveWeek(wk);
                              setStandingsScope('KUMULATIF');
                              setIsWeekJumpOpen(false);
                            }}
                            className={`py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                              archiveWeek === wk ? 'bg-[#00985f] text-white border-[#00985f]' : ui.pillIdle
                            }`}
                          >
                            {wk}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* SAĞ TARAFTA MÜSTAKİL ÖZET BUTONU */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsWeekJumpOpen(false);
                      setStandingsScope('HAFTALIK');
                    }}
                    title={`${archiveWeek}. Haftanın Özeti ve Tek Haftalık Bülten Puanı`}
                    className={`ml-auto h-[34px] sm:h-[38px] px-3 sm:px-4 rounded-xl border text-[11.5px] sm:text-[13px] font-black tracking-tight whitespace-nowrap shrink-0 cursor-pointer transition-colors shadow-xs ${
                      standingsScope === 'HAFTALIK'
                        ? 'bg-[#00985f] text-white border-[#00985f]'
                        : `${pillWrapCls} ${idleBtnTextCls}`
                    }`}
                  >
                    Özet
                  </button>
                </div>
              );
            })()}

            {bottomTab === 'LIGLER' && (
              <div className="flex items-center gap-2">
                {openedWorldLeague ? (
                  <button
                    type="button"
                    onClick={() => setOpenedWorldLeague(null)}
                    className="flex items-center gap-2 text-sm font-bold cursor-pointer"
                  >
                    <span className="text-base">←</span>
                    <span>{openedWorldLeague.name}</span>
                  </button>
                ) : (
                  <h1 className="text-[20px] font-bold tracking-tight">Ligler</h1>
                )}
              </div>
            )}

            {bottomTab === 'DAHA_FAZLA' && (
              <h1 className="text-[19px] font-bold tracking-tight">Daha fazla</h1>
            )}

            <div className="flex items-center gap-1.5">
              {bottomTab === 'MACLAR' && (
                <button
                  type="button"
                  onClick={() => {
                    // Döngü: Kapalı (🔇) -> Tüm Maçlar (🔊) -> Sadece Favoriler (⭐) -> Kapalı
                    if (!soundEnabled) {
                      setSoundEnabled(true);
                      setSoundOnlyFavorites(false);
                      localStorage.setItem('etml_goal_sound_on', '1');
                      localStorage.setItem('etml_goal_sound_fav_only', '0');
                      playGoalSound(true);
                    } else if (!soundOnlyFavorites) {
                      setSoundEnabled(true);
                      setSoundOnlyFavorites(true);
                      localStorage.setItem('etml_goal_sound_on', '1');
                      localStorage.setItem('etml_goal_sound_fav_only', '1');
                      playGoalSound(true);
                    } else {
                      setSoundEnabled(false);
                      setSoundOnlyFavorites(false);
                      localStorage.setItem('etml_goal_sound_on', '0');
                      localStorage.setItem('etml_goal_sound_fav_only', '0');
                    }
                  }}
                  title={
                    !soundEnabled
                      ? 'Gol Sesi: Kapalı (Açmak için dokun)'
                      : soundOnlyFavorites
                      ? 'Gol Sesi: Sadece ⭐ Favori Maçlarda Çalar'
                      : 'Gol Sesi: Tüm Maçlarda Açık (Sadece ⭐ Favoriler için tekrar dokun)'
                  }
                  className={`h-8 px-2 min-w-[32px] rounded-full flex items-center justify-center gap-0.5 text-xs font-black shrink-0 cursor-pointer transition-colors ${
                    !soundEnabled
                      ? ui.subBg
                      : soundOnlyFavorites
                      ? 'bg-amber-400 text-slate-950 shadow-xs'
                      : 'bg-[#00985f] text-white'
                  }`}
                >
                  {!soundEnabled ? '🔇' : soundOnlyFavorites ? '⭐🔔' : '🔊'}
                </button>
              )}

              <div ref={quickMenuWrapRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsQuickMenuOpen((p) => !p)}
                  title="Görünüm ayarları"
                  className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                    isQuickMenuOpen ? 'bg-[#00985f] text-white' : ui.rowHover
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] fill-current">
                    <circle cx="12" cy="5" r="1.8" />
                    <circle cx="12" cy="12" r="1.8" />
                    <circle cx="12" cy="19" r="1.8" />
                  </svg>
                </button>

                {isQuickMenuOpen && (
                  <div
                    className={`absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl border ${ui.cardBg} shadow-2xl p-3.5 sm:p-4 z-50 flex flex-col gap-3 text-xs`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-extrabold ${ui.muted}`}>Zemin Teması</span>
                      <button
                        type="button"
                        onClick={() => setIsQuickMenuOpen(false)}
                        className="px-2.5 py-1 rounded-lg border border-rose-500/45 bg-rose-500/15 hover:bg-rose-600 text-rose-400 hover:text-white text-[11px] font-black cursor-pointer transition-colors"
                      >
                        ✕ Kapat
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          { id: 'etml-classic', label: 'Klasik' },
                          { id: 'fotmob', label: 'Gri' },
                          { id: 'ebook-light', label: 'Açık' },
                          { id: 'ebook-dark', label: 'Siyah' }
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setVisualMode(m.id);
                            localStorage.setItem('etml_corp_test_visual', m.id);
                          }}
                          className={`py-2 rounded-xl text-xs sm:text-[13px] font-extrabold border cursor-pointer transition-colors ${
                            visualMode === m.id ? ui.pillActive : ui.pillIdle
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    <div className={`text-xs font-extrabold ${ui.muted} pt-0.5`}>
                      Sayfa Boyutu (Çerçeve İçi)
                    </div>
                    <div className="grid grid-cols-[42px_1fr_42px] items-center gap-1.5">
                      <button
                        type="button"
                        disabled={uiScaleStep <= -2}
                        onClick={() => changeUiScaleStep(uiScaleStep - 1)}
                        className={`py-2 rounded-xl font-black text-base leading-none border cursor-pointer disabled:opacity-35 ${ui.pillIdle}`}
                      >
                        −
                      </button>
                      <button
                        type="button"
                        onClick={() => changeUiScaleStep(0)}
                        title="Standart boyuta sıfırla"
                        className={`py-2 rounded-xl text-xs sm:text-[13px] font-extrabold border text-center tabular-nums cursor-pointer ${
                          uiScaleStep === 0 ? ui.pillIdle : ui.pillActive
                        }`}
                      >
                        {uiScaleStep === 0
                          ? 'Standart'
                          : uiScaleStep > 0
                          ? `+${uiScaleStep} Büyük`
                          : `${uiScaleStep} Küçük`}
                      </button>
                      <button
                        type="button"
                        disabled={uiScaleStep >= 3}
                        onClick={() => changeUiScaleStep(uiScaleStep + 1)}
                        className={`py-2 rounded-xl font-black text-base leading-none border cursor-pointer disabled:opacity-35 ${ui.pillIdle}`}
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsQuickMenuOpen(false)}
                      className={`mt-0.5 w-full py-2 rounded-xl text-xs sm:text-[13px] font-black border cursor-pointer transition-colors ${ui.subBg} hover:bg-[#00985f] hover:text-white hover:border-[#00985f]`}
                    >
                      ✕ Menüyü Kapat
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {bottomTab === 'MACLAR' && isSearchOpen && (
            <div className="px-3.5 pb-2.5">
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Takım veya turnuva ara..."
                className={`w-full px-4 py-2 rounded-full text-xs outline-none ${ui.inputBg}`}
              />
            </div>
          )}
        </header>

        {/* ================================================================= */}
        {/* ANA İÇERİK GÖVDESİ (GENİŞLETİLMİŞ EKRAN ALANI)                    */}
        {/* ================================================================= */}
        <main className="etml-ls-tightmain flex-1 px-1 sm:px-3 pt-2.5 flex flex-col gap-2.5">
          {loading ? (
            <div className={`rounded-2xl border ${ui.cardBg} p-12 text-center text-xs ${ui.muted}`}>
              Yükleniyor...
            </div>
          ) : (
            <>
              

              {/* ----------------------------------------------------------- */}
              {/* ALT SEKME 1: MAÇLAR                                         */}
              {/* ----------------------------------------------------------- */}
              {bottomTab === 'MACLAR' && (
                <FotmobLiveHomeShell
                  visualMode={visualMode}
                  favoriteTeamName={
                    session?.userId ? accountsMap[String(session.userId).trim()]?.favTeam : ''
                  }
                  onNavigateLeague={(apiLeagueId) => {
                    try {
                      localStorage.setItem('etml_jump_world_league_id', String(apiLeagueId));
                      window.dispatchEvent(
                        new CustomEvent('etml-jump-world-league', {
                          detail: String(apiLeagueId)
                        })
                      );
                    } catch {}
                    setBottomTab('LIGLER');
                  }}
                  onOpenMatch={(fixtureId, catTitle) => {
                    setActiveFotmobFixtureId(Number(fixtureId));
                    setActiveFotmobCategory(catTitle || '');
                  }}
                  onOpenPlayer={openFootballPlayerProfile}
                >
                  {(() => {
                    const myUid =
                      session?.role === 'player' && session.userId
                        ? String(session.userId).trim()
                        : '';
                    const myRem = myUid
                      ? getEffectiveBarajRemaining(barajMetaMap[myUid], nowMs)
                      : 0;
                    if (myRem <= 0) return null;
                    return (
                      <div
                        onClick={() => setBottomTab('TAHMIN')}
                        className="rounded-xl border border-amber-400/60 bg-amber-500/10 px-3 py-2 flex items-center justify-between gap-2 text-[11.5px] cursor-pointer tabular-nums"
                      >
                        <span className="font-extrabold text-amber-400 truncate">
                          ⏳ 24 Maçlık Baraj Korumasındasınız ({24 - myRem}/24 Tamamlandı)
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-amber-400 text-slate-950 text-[10.5px] font-black shrink-0">
                          Kalan: {myRem} Maç →
                        </span>
                      </div>
                    );
                  })()}
                  {/* 1. ÜST SIRA: BUGÜNÜ TAM ORTALAYAN GÜN GÜN TARİH ŞERİDİ (SOL: CUMA | ORTA: CUMARTESİ | SAĞ: PAZAR) */}
                  {dateTabs.length > 0 && (
                    <div
                      ref={dateStripRef}
                      className={`relative rounded-2xl border ${ui.cardBg} p-1.5 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
                    >
                      {dateTabs.map((dt) => {
                        const isActive =
                          matchViewMode !== 'ONLY_LIVE' && dt.dateStr === activeDateStr;
                        const isEmptyDay = dt.count === 0;
                        return (
                          <button
                            key={dt.dateStr}
                            type="button"
                            data-date-pill={dt.dateStr}
                            onClick={() => {
                              setSelectedDateStr(dt.dateStr);
                              if (matchViewMode === 'ONLY_LIVE') {
                                const savedBase =
                                  localStorage.getItem('etml_corp_base_view_mode');
                                updateMatchViewMode(
                                  savedBase === 'LIVE_FIRST' ? 'LIVE_FIRST' : 'ALL'
                                );
                              }
                            }}
                            className={`shrink-0 px-2.5 sm:px-3 py-1.5 rounded-xl text-[10.5px] sm:text-xs font-extrabold tracking-tight flex items-center gap-1.5 cursor-pointer transition-colors ${
                              isActive
                                ? 'bg-[#00985f] text-white shadow-sm'
                                : isEmptyDay
                                ? `${ui.subBg} ${ui.muted} opacity-55 hover:opacity-85`
                                : `${ui.subBg} ${ui.muted} hover:opacity-95`
                            }`}
                          >
                            {dt.liveCount > 0 && (
                              <span
                                className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                                  isActive ? 'bg-white' : 'bg-[#26d07c]'
                                }`}
                              />
                            )}
                            <span>{dt.label}</span>
                            {dt.count > 0 && (
                              <span
                                className={`px-1.5 py-[1px] rounded-md text-[10px] font-black tabular-nums ${
                                  isActive ? 'bg-black/25 text-white' : ui.cardBg
                                }`}
                              >
                                {dt.count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* 2. ALT SIRA: DONDURULMUŞ (STICKY) HEPSİ | SAATE GÖRE | CANLI | DARALT-AÇ & DÜELLO */}
                  <div
                    className={`sticky ${
                      isSearchOpen ? 'top-[95px]' : 'top-[53px]'
                    } z-30 -mx-1 sm:-mx-3 px-2.5 sm:px-3.5 py-1.5 border-b ${
                      ui.headerBg
                    } backdrop-blur-md shadow-sm flex items-center justify-between gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
                  >
                    <div className="flex items-center gap-1.5 shrink-0">
                      {(
                        [
                          { id: 'ALL', label: 'Hepsi' },
                          { id: 'LIVE_FIRST', label: '🕒 Saate Göre' },
                          {
                            id: 'ONLY_LIVE',
                            label:
                              totalLiveCountNow > 0
                                ? `Canlı (${totalLiveCountNow})`
                                : 'Canlı'
                          }
                        ] as const
                      ).map((vm) => {
                        const active = matchViewMode === vm.id;
                        return (
                          <button
                            key={vm.id}
                            type="button"
                            onClick={() => updateMatchViewMode(vm.id)}
                            className={`shrink-0 px-3 py-1.5 rounded-full text-[11.5px] sm:text-xs font-bold border cursor-pointer transition-colors ${
                              active ? ui.pillActive : ui.pillIdle
                            }`}
                          >
                            {vm.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {groupedDayMatches.length > 1 && (
                        <button
                          type="button"
                          title="Tüm lig cetvellerini kapat / aç"
                          onClick={() => {
                            const activeKeys =
                              matchViewMode === 'LIVE_FIRST'
                                ? ['all-by-time']
                                : groupedDayMatches.map((g) => g.categoryKey);
                            const allClosed =
                              activeKeys.length > 0 &&
                              activeKeys.every((k) => Boolean(collapsedCategories[k]));
                            const nextState: Record<string, boolean> = { ...collapsedCategories };
                            activeKeys.forEach((k) => {
                              nextState[k] = !allClosed;
                            });
                            setCollapsedCategories(nextState);
                          }}
                          className={`w-7 h-7 rounded-full border text-[11px] font-black flex items-center justify-center cursor-pointer ${ui.pillIdle}`}
                        >
                          ⇅
                        </button>
                      )}
                    </div>
                  </div>

                  

                  {(() => {
                    const isByTimeMode = matchViewMode === 'LIVE_FIRST';
                    const rawGroups = isByTimeMode
                      ? (() => {
                          const flat = groupedDayMatches.flatMap((g) => g.matches);
                          flat.sort((a, b) => {
                            const stA = getMatchState(a);
                            const stB = getMatchState(b);
                            const isPstA =
                              stA.off?.status === 'POSTPONED' ||
                              ['POSTPONED', 'PST', 'CANC'].includes(String(stA.lv?.status || ''));
                            const isPstB =
                              stB.off?.status === 'POSTPONED' ||
                              ['POSTPONED', 'PST', 'CANC'].includes(String(stB.lv?.status || ''));

                            const tierA = stA.isLive ? 0 : !stA.isFin && !isPstA ? 1 : isPstA ? 2 : 3;
                            const tierB = stB.isLive ? 0 : !stB.isFin && !isPstB ? 1 : isPstB ? 2 : 3;
                            if (tierA !== tierB) return tierA - tierB;

                            if (stA.kMs !== stB.kMs) return stA.kMs - stB.kMs;
                            const tCmp = String(a.time || '').localeCompare(String(b.time || ''));
                            if (tCmp !== 0) return tCmp;
                            return a.week_num - b.week_num || a.id - b.id;
                          });

                          return flat.length > 0
                            ? [
                                {
                                  categoryKey: 'all-by-time',
                                  categoryTitle: 'Saat Sırasına Göre Maçlar',
                                  categoryLogo: '',
                                  matches: flat
                                }
                              ]
                            : [];
                        })()
                      : groupedDayMatches;

                    // YILDIZLANAN (FAVORİ) MAÇLARI LİSTENİN EN TEPESİNE SABİTLE
                    const effectiveGroups = (() => {
                      const favSeen = new Set<string>();
                      const favMatches: BulletinMatch[] = [];

                      rawGroups.forEach((g) => {
                        g.matches.forEach((m) => {
                          const uStr = String(getUniqueMatchId(m.week_num, m.id));
                          if (favoriteMatchUids[uStr] && !favSeen.has(uStr)) {
                            favSeen.add(uStr);
                            favMatches.push(m);
                          }
                        });
                      });

                      if (favMatches.length === 0) return rawGroups;

                      favMatches.sort((a, b) => {
                        const sA = getMatchState(a);
                        const sB = getMatchState(b);
                        const tA = sA.isLive ? 0 : !sA.isFin ? 1 : 2;
                        const tB = sB.isLive ? 0 : !sB.isFin ? 1 : 2;
                        return tA - tB || sA.kMs - sB.kMs || a.id - b.id;
                      });

                      const isFavBarCollapsed = Boolean(collapsedCategories['FAVORITE_PINNED']);

                      // Kutu açıkken aşağıda mükerrer olmasın diye süz; kutu kapatıldığı anda yıldızlı maçlar aşağıdaki doğal sırasına aksın
                      const restGroups = isFavBarCollapsed
                        ? rawGroups
                        : rawGroups
                            .map((g) => ({
                              ...g,
                              matches: g.matches.filter(
                                (m) => !favSeen.has(String(getUniqueMatchId(m.week_num, m.id)))
                              )
                            }))
                            .filter((g) => g.matches.length > 0);

                      return [
                        {
                          categoryKey: 'FAVORITE_PINNED',
                          categoryTitle: 'Favori Maçlarım',
                          categoryLogo: '',
                          matches: favMatches
                        },
                        ...restGroups
                      ];
                    })();

                    if (effectiveGroups.length === 0) {
                      return (
                        <div
                          className={`rounded-2xl border ${ui.cardBg} p-10 text-center text-xs ${ui.muted}`}
                        >
                          {matchViewMode === 'ONLY_LIVE'
                            ? 'Şu an oynanan aktif canlı müsabaka bulunmuyor.'
                            : 'Bu tarihte bülten müsabakası bulunmuyor.'}
                        </div>
                      );
                    }

                    return (
                      <div className="flex flex-col gap-1.5">
                        {effectiveGroups.map((grp) => {
                          const isFavPinnedGroup = grp.categoryKey === 'FAVORITE_PINNED';
                          const isCollapsed = Boolean(collapsedCategories[grp.categoryKey]);
                          const firstM = grp.matches[0];
                          const cUi = getTournamentCardTheme(
                            grp.categoryTitle,
                            firstM?.homeTeam || '',
                            firstM?.awayTeam || ''
                          );

                          return (
                            <div key={grp.categoryKey} className="flex flex-col gap-[3px]">
                              {/* İNCE CETVEL TURNUVA ÇUBUĞU (FAVORİLER ALTIN ŞERİTLİ, LİGLER ÖZEL TEMALI) */}
                              {isFavPinnedGroup ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCollapsedCategories((p) => ({
                                      ...p,
                                      [grp.categoryKey]: !p[grp.categoryKey]
                                    }))
                                  }
                                  className="relative w-full h-[28px] sm:h-[30px] px-7 rounded-lg border border-amber-400/65 bg-gradient-to-r from-amber-500/20 via-amber-400/15 to-amber-500/20 flex items-center justify-center text-center cursor-pointer shadow-xs"
                                >
                                  <div className="inline-flex items-center justify-center gap-1.5 min-w-0 max-w-full">
                                    <span className="text-amber-400 text-xs leading-none">★</span>
                                    <span className="text-[12px] sm:text-[12.5px] leading-none font-black tracking-tight truncate">
                                      Favori Maçlarım ({grp.matches.length})
                                    </span>
                                    {soundEnabled && soundOnlyFavorites && (
                                      <span className="px-1.5 py-[1px] rounded-full bg-amber-400 text-slate-950 text-[9px] font-black leading-none">
                                        🔔 Özel Zil
                                      </span>
                                    )}
                                  </div>
                                  <span
                                    className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold leading-none ${ui.muted}`}
                                  >
                                    {isCollapsed ? '▼' : '▲'}
                                  </span>
                                </button>
                              ) : isByTimeMode ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCollapsedCategories((p) => ({
                                      ...p,
                                      [grp.categoryKey]: !p[grp.categoryKey]
                                    }))
                                  }
                                  className={`relative w-full h-[27px] sm:h-[29px] px-7 rounded-lg border ${ui.cardBg} ${ui.subBg} flex items-center justify-center text-center cursor-pointer`}
                                >
                                  <div className="inline-flex items-center justify-center gap-1.5 min-w-0 max-w-full">
                                    <span className="text-[11px] leading-none">🕒</span>
                                    <span className="text-[12px] sm:text-[12.5px] leading-none font-extrabold tracking-tight tabular-nums truncate">
                                      {grp.categoryTitle}
                                    </span>
                                  </div>
                                  <span
                                    className={`absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-[10px] font-bold leading-none ${ui.muted}`}
                                  >
                                    <span className="px-1.5 py-[1px] rounded bg-black/10 text-[9.5px] font-extrabold tabular-nums">
                                      {grp.matches.length}
                                    </span>
                                    <span>{isCollapsed ? '▼' : '▲'}</span>
                                  </span>
                                </button>
                              ) : (
                                <div
                                  style={cUi.customWrapStyle}
                                  className={`${cUi.wrap} !rounded-lg`}
                                >
                                  {cUi.bgImage && (
                                    <div
                                      className="absolute inset-0 z-0 bg-cover bg-center pointer-events-none"
                                      style={{
                                        backgroundImage: cUi.bgImage,
                                        opacity: Math.min(0.92, (cUi.bgOpacity ?? 0.65) + 0.25)
                                      }}
                                    />
                                  )}
                                  <div
                                    className={`absolute inset-0 z-0 pointer-events-none ${cUi.overlay}`}
                                  />

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCollapsedCategories((p) => ({
                                        ...p,
                                        [grp.categoryKey]: !p[grp.categoryKey]
                                      }))
                                    }
                                    className="relative z-10 w-full h-[27px] sm:h-[29px] px-8 flex items-center justify-center text-center cursor-pointer"
                                  >
                                    <div className="inline-flex items-center justify-center gap-1.5 min-w-0 max-w-full">
                                      {resolveCategoryLogo(grp.categoryTitle, grp.categoryLogo, true) ? (
                                        <AdaptiveLeagueLogo
                                          category={grp.categoryTitle}
                                          fallbackLogo={grp.categoryLogo}
                                          forDarkBg={true}
                                          className="w-[19px] h-[19px] sm:w-[20px] sm:h-[20px] object-contain shrink-0 drop-shadow"
                                        />
                                      ) : (
                                        <span className="w-2 h-2 rounded-full bg-[#26d07c] shrink-0" />
                                      )}
                                      <span className="text-[12px] sm:text-[12.5px] leading-none font-extrabold tracking-tight truncate drop-shadow">
                                        {formatFootballEntityName(grp.categoryTitle, nameCaseMode)}
                                      </span>
                                    </div>
                                    <span
                                      className={`absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-[10px] font-bold leading-none ${cUi.muted}`}
                                    >
                                      {isCollapsed && (
                                        <span className="px-1.5 py-[1px] rounded bg-black/35 text-white/90 text-[9.5px] font-extrabold tabular-nums">
                                          {grp.matches.length}
                                        </span>
                                      )}
                                      <span>{isCollapsed ? '▼' : '▲'}</span>
                                    </span>
                                  </button>
                                </div>
                              )}

                              {/* ALTTAKİ TÜM MAÇ SATIRLARI SAYFANIN KENDİ TEMA RENGİNDE */}
                              {!isCollapsed && (
                                <div className="flex flex-col gap-[3px]">
                                  {grp.matches.map((m) => {
                                    const st = getMatchState(m);
                                    const th = getEliteTheme(m.category, m.homeTeam, m.awayTeam);
                                    const rowCatLogo = isByTimeMode
                                      ? resolveCategoryLogo(m.category, (th as any)?.leagueLogo)
                                      : '';
                                    const homeDisp = getCompactMatchTeamDisplay(
                                      m.homeTeam,
                                      nameCaseMode
                                    );
                                    const awayDisp = getCompactMatchTeamDisplay(
                                      m.awayTeam,
                                      nameCaseMode
                                    );
                                    const isExpanded = expandedMatchUid === st.uidStr;
                                    const isFlashing = Boolean(goalFlashMap[st.uidStr]);
                                    const isTff = isStrictTffMatch(
                                      m.category,
                                      m.homeTeam,
                                      m.awayTeam,
                                      st.off?.pool_type
                                    );

                                    const hasScore =
                                      (st.isLive || st.isFin) &&
                                      st.hScore !== '-' &&
                                      st.aScore !== '-';

                                    const activeUid =
                                      session?.role === 'player' && session.userId
                                        ? String(session.userId).trim()
                                        : '';
                                    const myPred = activeUid
                                      ? predictionsMap[`${activeUid}-${m.week_num}-${m.id}`] || ''
                                      : '';
                                    const isMyExactHit =
                                      hasScore && myPred === `${st.hScore}-${st.aScore}`;

                                    const curH = hasScore ? parseInt(st.hScore, 10) : -1;
                                    const curA = hasScore ? parseInt(st.aScore, 10) : -1;

                                    const startedPreds = hasScore
                                      ? Object.keys(accountsMap)
                                          .filter((pid) => !EXCLUDED_IDS.has(pid))
                                          .map((pid) => ({
                                            id: pid,
                                            rawName: accountsMap[pid].name,
                                            favTeam: accountsMap[pid].favTeam,
                                            pred:
                                              predictionsMap[`${pid}-${m.week_num}-${m.id}`] || ''
                                          }))
                                          .filter((x) => x.pred && x.pred !== '-')
                                          .sort((a, b) => a.rawName.localeCompare(b.rawName, 'tr'))
                                      : [];

                                    const exactHitMap = new Map<
                                      string,
                                      {
                                        id: string;
                                        rawName: string;
                                        favTeam: string;
                                        pred: string;
                                      }
                                    >();
                                    if (hasScore) {
                                      startedPreds
                                        .filter((x) => x.pred === `${st.hScore}-${st.aScore}`)
                                        .forEach((x) => exactHitMap.set(x.id, x));

                                      if (
                                        isMyExactHit &&
                                        activeUid &&
                                        !EXCLUDED_IDS.has(activeUid) &&
                                        !exactHitMap.has(activeUid)
                                      ) {
                                        exactHitMap.set(activeUid, {
                                          id: activeUid,
                                          rawName:
                                            accountsMap[activeUid]?.name ||
                                            session?.name ||
                                            activeUid,
                                          favTeam: accountsMap[activeUid]?.favTeam || '',
                                          pred: myPred
                                        });
                                      }

                                      if (Array.isArray(st.off?.winner_ids)) {
                                        st.off.winner_ids.forEach((wRaw: any) => {
                                          const wid = String(wRaw || '').trim();
                                          if (
                                            !wid ||
                                            EXCLUDED_IDS.has(wid) ||
                                            exactHitMap.has(wid)
                                          ) {
                                            return;
                                          }
                                          const sRow = summaryRows.find(
                                            (r) => String(r.user_id) === wid
                                          );
                                          exactHitMap.set(wid, {
                                            id: wid,
                                            rawName:
                                              accountsMap[wid]?.name || sRow?.oyuncu_adi || wid,
                                            favTeam: accountsMap[wid]?.favTeam || '',
                                            pred: `${st.hScore}-${st.aScore}`
                                          });
                                        });
                                      }
                                    }
                                    const exactHits = Array.from(exactHitMap.values()).sort(
                                      (a, b) => a.rawName.localeCompare(b.rawName, 'tr')
                                    );

                                    const comparePredByScoreOrder = (
                                      a: { rawName: string; pred: string },
                                      b: { rawName: string; pred: string }
                                    ) => {
                                      const [aH, aA] = a.pred
                                        .split('-')
                                        .map((n) => parseInt(n, 10));
                                      const [bH, bA] = b.pred
                                        .split('-')
                                        .map((n) => parseInt(n, 10));
                                      const sAH = isNaN(aH) ? 99 : aH;
                                      const sAA = isNaN(aA) ? 99 : aA;
                                      const sBH = isNaN(bH) ? 99 : bH;
                                      const sBA = isNaN(bA) ? 99 : bA;
                                      return (
                                        sAH - sBH ||
                                        sAA - sBA ||
                                        a.rawName.localeCompare(b.rawName, 'tr')
                                      );
                                    };

                                    const possibleHits =
                                      hasScore && !st.isFin
                                        ? startedPreds
                                            .filter((x) => {
                                              if (exactHitMap.has(x.id)) return false;
                                              const [pH, pA] = x.pred
                                                .split('-')
                                                .map((n) => parseInt(n, 10));
                                              return (
                                                !isNaN(pH) &&
                                                !isNaN(pA) &&
                                                pH >= curH &&
                                                pA >= curA
                                              );
                                            })
                                            .sort(comparePredByScoreOrder)
                                        : [];

                                    const eliminatedHits = hasScore
                                      ? startedPreds
                                          .filter((x) => {
                                            if (exactHitMap.has(x.id)) return false;
                                            if (st.isFin) return true;
                                            const [pH, pA] = x.pred
                                              .split('-')
                                              .map((n) => parseInt(n, 10));
                                            return (
                                              isNaN(pH) ||
                                              isNaN(pA) ||
                                              pH < curH ||
                                              pA < curA
                                            );
                                          })
                                          .sort(comparePredByScoreOrder)
                                      : [];

                                    const isOffSealed =
                                      st.isFin && st.off?.status === 'FINISHED';
                                    const splitLive = !isOffSealed
                                      ? computeSplitWinnerPtsMap(
                                          exactHits.map((x) => x.id),
                                          m.week_num,
                                          m.id,
                                          predBarajMap,
                                          barajMetaMap,
                                          nowMs
                                        )
                                      : null;

                                    const getRowWinnerPts = (uid: string) =>
                                      isOffSealed
                                        ? resolveOfficialWinnerPts(st.off, uid)
                                        : splitLive?.ptsByUid[uid] ?? calcMatchPts(exactHits.length);

                                    const getRowWinnerIsBaraj = (uid: string) =>
                                      isOffSealed
                                        ? isOfficialWinnerBaraj(st.off, uid)
                                        : Boolean(splitLive?.isBarajByUid[uid]);

                                    const finalMyPts =
                                      isMyExactHit && activeUid
                                        ? getRowWinnerPts(activeUid) || 12
                                        : 0;

                                    const rowTheme = isClassicEtml
                                      ? getTournamentCardTheme(m.category, m.homeTeam, m.awayTeam)
                                      : null;

                                    return (
                                      <div
                                        key={st.uidStr}
                                        style={rowTheme ? rowTheme.customWrapStyle : undefined}
                                        className={`${
                                          rowTheme
                                            ? rowTheme.wrap
                                            : `rounded-xl border ${ui.cardBg} overflow-hidden`
                                        } transition-colors ${
                                          isFlashing ? 'ring-2 ring-[#00985f] bg-[#00985f]/10' : ''
                                        }`}
                                      >
                                        {/* KLASİK MOD: ARKA PLAN TEMASI + YAN/ALT KUPA FİLİGRAN LOGOSU */}
                                        {rowTheme && (
                                          <>
                                            {rowTheme.bgImage && (
                                              <div
                                                className="pointer-events-none absolute inset-0 z-0 bg-cover bg-center"
                                                style={{
                                                  backgroundImage: rowTheme.bgImage,
                                                  opacity: rowTheme.bgOpacity ?? 0.36
                                                }}
                                              />
                                            )}
                                            <div
                                              className={`pointer-events-none absolute inset-0 z-0 ${rowTheme.overlay}`}
                                            />
                                            {rowTheme.showWatermark !== false && (
                                              <div className="pointer-events-none absolute right-9 -bottom-2.5 z-0 opacity-[0.13]">
                                                <AdaptiveLeagueLogo
                                                  category={m.category}
                                                  fallbackLogo={(th as any)?.leagueLogo}
                                                  forDarkBg={true}
                                                  className="w-14 h-14 sm:w-16 sm:h-16 object-contain"
                                                />
                                              </div>
                                            )}
                                          </>
                                        )}

                                        <div
                                          onClick={() =>
                                            setExpandedMatchUid(isExpanded ? null : st.uidStr)
                                          }
                                          className={`relative z-10 px-1.5 sm:px-3 py-2 grid grid-cols-[64px_minmax(0,1fr)_44px_minmax(0,1fr)_54px] sm:grid-cols-[88px_minmax(0,1fr)_56px_minmax(0,1fr)_76px] items-center gap-1 cursor-pointer transition-colors ${
                                            rowTheme ? rowTheme.rowHover : ui.rowHover
                                          }`}
                                        >
                                          {/* SOL KÖŞE: ⭐ FAVORİ SABİTLEME + LİG İKONU + CANLI DAKİKA / MS */}
                                          <div className="flex items-center justify-start gap-0.5 sm:gap-1 tabular-nums">
                                            <button
                                              type="button"
                                              onClick={(e) => toggleFavoriteMatch(st.uidStr, e)}
                                              title={
                                                favoriteMatchUids[st.uidStr]
                                                  ? 'Favorilerden çıkar'
                                                  : 'Favorilere sabitle (En üste al)'
                                              }
                                              className={`w-[19px] h-[19px] sm:w-[22px] sm:h-[22px] rounded-full flex items-center justify-center text-[12.5px] sm:text-[13.5px] leading-none shrink-0 cursor-pointer active:scale-90 transition-transform ${
                                                favoriteMatchUids[st.uidStr]
                                                  ? 'text-amber-400 drop-shadow-[0_0_5px_rgba(251,191,36,0.65)]'
                                                  : rowTheme
                                                  ? 'text-white/35 hover:text-amber-300'
                                                  : `${ui.muted} opacity-45 hover:opacity-100 hover:text-amber-400`
                                              }`}
                                            >
                                              {favoriteMatchUids[st.uidStr] ? '★' : '☆'}
                                            </button>
                                            {(isByTimeMode || isFavPinnedGroup) && (
                                              <AdaptiveLeagueLogo
                                                category={m.category}
                                                fallbackLogo={(th as any)?.leagueLogo}
                                                forDarkBg={Boolean(rowTheme) || !isLight}
                                                title={formatFootballEntityName(
                                                  m.category,
                                                  nameCaseMode
                                                )}
                                                className="w-[15px] h-[15px] sm:w-[18px] sm:h-[18px] object-contain shrink-0"
                                              />
                                            )}
                                            {st.isLive ? (
                                              <span
                                                className={`min-w-[23px] h-[22px] px-1 sm:px-1.5 rounded-full ${
                                                  st.isStoppageNow
                                                    ? 'bg-rose-600 text-white animate-pulse'
                                                    : 'bg-[#00985f] text-white'
                                                } text-[9px] sm:text-[10px] font-black inline-flex items-center justify-center leading-none whitespace-nowrap shadow-sm`}
                                              >
                                                {st.minuteText || '1'}
                                              </span>
                                            ) : st.isFin ? (
                                              <span
                                                className={`px-1 sm:px-1.5 h-[20px] rounded-md border ${ui.divider} ${ui.subBg} ${ui.muted} text-[9px] sm:text-[9.5px] font-extrabold inline-flex items-center justify-center leading-none`}
                                              >
                                                MS
                                              </span>
                                            ) : null}
                                          </div>

                                          {/* EV SAHİBİ TAKIM + TAM BOY LOGO */}
                                          <div className="flex items-center justify-end gap-1.5 sm:gap-2 min-w-0 overflow-hidden">
                                            <span
                                              className={`${homeDisp.sizeClass} font-semibold text-right leading-[1.15] min-w-0`}
                                            >
                                              {homeDisp.text}
                                            </span>
                                            <img
                                              src={th.homeLogo}
                                              alt=""
                                              className="w-[24px] h-[24px] sm:w-[27px] sm:h-[27px] object-contain shrink-0"
                                              loading="lazy"
                                            />
                                          </div>

                                          {/* TAM ORTA: SKOR (KIRMIZI KART DOĞRUDAN RAKAMIN TEPESİNDE) VEYA SAAT */}
                                          <div className="flex items-center justify-center text-center tabular-nums">
                                            {hasScore ? (
                                              <span
                                                className={`inline-flex items-center justify-center gap-1 text-[13.5px] sm:text-[15px] font-extrabold tracking-tight leading-none ${
                                                  st.homeRedCards > 0 || st.awayRedCards > 0
                                                    ? 'pt-2.5 pb-0.5'
                                                    : ''
                                                } ${isFlashing ? 'text-[#00985f] scale-110' : ''}`}
                                              >
                                                <ScoreDigitWithRed
                                                  score={st.hScore}
                                                  redCount={st.homeRedCards}
                                                  tooltip={st.homeRedTooltip}
                                                  badgeSize="sm"
                                                />
                                                <span>-</span>
                                                <ScoreDigitWithRed
                                                  score={st.aScore}
                                                  redCount={st.awayRedCards}
                                                  tooltip={st.awayRedTooltip}
                                                  badgeSize="sm"
                                                />
                                              </span>
                                            ) : (
                                              <span
                                                className={`text-[12px] sm:text-[12.5px] font-bold leading-none ${ui.muted}`}
                                              >
                                                {m.time}
                                              </span>
                                            )}
                                          </div>

                                          {/* TAM BOY LOGO + DEPLASMAN TAKIM */}
                                          <div className="flex items-center justify-start gap-1.5 sm:gap-2 min-w-0 overflow-hidden">
                                            <img
                                              src={th.awayLogo}
                                              alt=""
                                              className="w-[24px] h-[24px] sm:w-[27px] sm:h-[27px] object-contain shrink-0"
                                              loading="lazy"
                                            />
                                            <span
                                              className={`${awayDisp.sizeClass} font-semibold text-left leading-[1.15] min-w-0`}
                                            >
                                              {awayDisp.text}
                                            </span>
                                          </div>

                                          {/* SAĞ KÖŞE: KENDİ TAHMİNİN VEYA HIZLI TAHMİN + KISAYOLU */}
                                          <div className="flex items-center justify-end gap-0.5 sm:gap-1 tabular-nums whitespace-nowrap">
                                            {myPred ? (
                                              (() => {
                                                const [pH, pA] = myPred
                                                  .split('-')
                                                  .map((n) => parseInt(n, 10));
                                                const isMyEliminated =
                                                  hasScore &&
                                                  !isMyExactHit &&
                                                  (st.isFin ||
                                                    isNaN(pH) ||
                                                    isNaN(pA) ||
                                                    pH < curH ||
                                                    pA < curA);

                                                return (
                                                  <>
                                                    {hasScore && isMyExactHit && finalMyPts > 0 && (
                                                      <span
                                                        className={`text-[10px] sm:text-xs font-black leading-none ${
                                                          isLight
                                                            ? 'text-[#008a52]'
                                                            : 'text-[#26d07c]'
                                                        }`}
                                                      >
                                                        +{finalMyPts}
                                                      </span>
                                                    )}
                                                    <span
                                                      title="Oynadığınız Skor"
                                                      className={`px-1.5 h-[21px] rounded-md text-[10px] sm:text-[11px] font-extrabold inline-flex items-center justify-center leading-none ${
                                                        hasScore && isMyExactHit
                                                          ? 'bg-[#16a34a] text-white shadow-sm'
                                                          : isMyEliminated
                                                          ? 'bg-[#dc2626] text-white shadow-sm'
                                                          : `border ${ui.divider} ${ui.subBg} ${ui.muted}`
                                                      }`}
                                                    >
                                                      {myPred}
                                                    </span>
                                                  </>
                                                );
                                              })()
                                            ) : (
                                              activeUid &&
                                              !st.isLive &&
                                              !st.isFin &&
                                              st.kMs > 0 &&
                                              nowMs <
                                                st.kMs -
                                                  (isFrictionUser(activeUid) ? 90_000 : 60_000) && (
                                                <button
                                                  type="button"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    pendingJumpMatchUidRef.current = st.uidStr;
                                                    userPickedPredWeekRef.current = true;
                                                    try {
                                                      sessionStorage.setItem(
                                                        'etml_corp_pred_wk',
                                                        String(m.week_num)
                                                      );
                                                    } catch {}
                                                    setPredFilterMode('ALL');
                                                    setActivePredWeek(m.week_num);
                                                    setExpandedPredCards({ [st.uidStr]: true });
                                                    setBottomTab('TAHMIN');
                                                  }}
                                                  title="Bu maça hemen tahmin gir"
                                                  className="px-1.5 h-[21px] rounded-md bg-[#00985f]/20 hover:bg-[#00985f] border border-[#26d07c]/60 text-[#26d07c] hover:text-white text-[9.5px] sm:text-[10px] font-black inline-flex items-center justify-center leading-none cursor-pointer transition-colors"
                                                >
                                                  Tahmin +
                                                </button>
                                              )
                                            )}
                                          </div>
                                        </div>

                                        {/* TIKLAYINCA AÇILAN İNFO PANELİ (KLASİK MODDA AÇILIR PANEL DE AYNI TURNUVA TEMASINDA) */}
                                        {isExpanded && (
                                          <div
                                            style={rowTheme ? rowTheme.customSubStyle : undefined}
                                            className={`relative z-10 px-3.5 py-3 border-t ${
                                              rowTheme
                                                ? `${rowTheme.divider} ${rowTheme.subBg}`
                                                : `${ui.divider} ${ui.subBg}`
                                            } flex flex-col gap-2.5 text-xs`}
                                          >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                              <div className="flex items-center gap-2 flex-wrap">
                                                <span
                                                  className={`text-[11px] font-semibold ${
                                                    rowTheme ? rowTheme.muted : ui.muted
                                                  }`}
                                                >
                                                  {m.week_num}. Hafta #{m.id}
                                                </span>
                                                <span
                                                  className={`px-2 py-0.5 rounded text-[10px] font-black border inline-flex items-center gap-1 ${
                                                    rowTheme ? rowTheme.innerCard : ui.cardBg
                                                  }`}
                                                >
                                                  {isTff ? (
                                                    <>
                                                      <TffBadgeIcon className="w-3.5 h-4" />
                                                      <span>TFF MAÇI</span>
                                                    </>
                                                  ) : (
                                                    <>
                                                      <FifaBadgeIcon className="w-5 h-2.5" />
                                                      <span>FIFA MAÇI</span>
                                                    </>
                                                  )}
                                                </span>
                                                {isAdminUser && (
                                                  <button
                                                    type="button"
                                                    onClick={() => openLeagueThemeStudio(m.category)}
                                                    title="Bu ligin logosunu ve maç kartı arka plan temasını düzenle"
                                                    className="px-2 py-0.5 rounded border border-amber-400/55 bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 text-[10px] font-black cursor-pointer"
                                                  >
                                                    🎨 Tema Ata
                                                  </button>
                                                )}
                                                {st.isFin && (
                                                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/60 text-amber-400 text-[10px] font-black">
                                                    🏁 MAÇ BİTTİ
                                                  </span>
                                                )}
                                                {st.isHT && (
                                                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black">
                                                    ⏸ DEVRE ARASI
                                                  </span>
                                                )}
                                                {(st.extra1H > 0 || st.extra2H > 0) && (
                                                  <span
                                                    className={`px-2 py-0.5 rounded-full border ${
                                                      rowTheme ? rowTheme.innerCard : ui.cardBg
                                                    } text-[10px] font-extrabold tabular-nums`}
                                                  >
                                                    ⏱{st.extra1H > 0 ? ` 1.Y +${st.extra1H}'` : ''}
                                                    {st.extra2H > 0 ? ` 2.Y +${st.extra2H}'` : ''}
                                                  </span>
                                                )}
                                                {st.countdownText && (
                                                  <span
                                                    className={`text-[11px] font-mono font-bold tabular-nums ${
                                                      isLight ? 'text-[#008a52]' : 'text-[#4ade80]'
                                                    }`}
                                                  >
                                                    ⏱ {st.countdownText}
                                                  </span>
                                                )}
                                                {!hasScore && (
                                                  <span
                                                    className={`text-[11px] font-semibold ${
                                                      rowTheme ? rowTheme.muted : ui.muted
                                                    }`}
                                                  >
                                                    🔒 Tahminler santra ile açılır
                                                  </span>
                                                )}
                                              </div>

                                              {(st.apiMatchId > 0 || hasScore || Boolean(m.date)) && (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    openFotmobMatchModal(
                                                      st.apiMatchId,
                                                      st.isFin ? 'FT' : st.isLive ? 'LIVE' : 'NS',
                                                      m
                                                    )
                                                  }
                                                  style={
                                                    rowTheme ? rowTheme.customActionStyle : undefined
                                                  }
                                                  className={`px-3.5 py-1.5 rounded-full text-[11.5px] font-black border cursor-pointer shadow-sm inline-flex items-center gap-1.5 transition-transform active:scale-95 ${
                                                    rowTheme
                                                      ? `${rowTheme.innerCard} text-[#4ade80]`
                                                      : `${ui.cardBg} ${
                                                          isLight
                                                            ? 'text-[#008a52]'
                                                            : 'text-[#26d07c]'
                                                        }`
                                                  }`}
                                                >
                                                  <AdaptiveLeagueLogo
                                                    category={m.category}
                                                    fallbackLogo={(th as any)?.leagueLogo}
                                                    forDarkBg={!isLight}
                                                    className="w-3.5 h-3.5 object-contain shrink-0"
                                                  />
                                                  <span>Maç Olayları →</span>
                                                </button>
                                              )}
                                            </div>

                                            {hasScore && (
                                              <>
                                                {exactHits.length > 0 && (
                                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                                    {exactHits.map((w) => {
                                                      const cLogo = w.favTeam
                                                        ? getClubLogoUrl(w.favTeam)
                                                        : '';

                                                      return (
                                                        <div
                                                          key={w.id}
                                                          onClick={() => openPlayerDossier(w.id)}
                                                          className={`px-3 py-2 rounded-xl border border-[#16a34a]/70 ${ui.cardBg} flex items-center justify-between gap-2 cursor-pointer tabular-nums`}
                                                        >
                                                          <div className="flex items-center gap-2 min-w-0">
                                                            {cLogo ? (
                                                              <img
                                                                src={cLogo}
                                                                alt=""
                                                                className="w-[18px] h-[18px] object-contain shrink-0"
                                                              />
                                                            ) : (
                                                              <span
                                                                className={`w-[18px] h-[18px] rounded-full ${ui.subBg} inline-flex items-center justify-center text-[9px] font-bold ${ui.muted} shrink-0`}
                                                              >
                                                                {stripTrophies(w.rawName).slice(
                                                                  0,
                                                                  2
                                                                )}
                                                              </span>
                                                            )}
                                                            <span className="font-semibold truncate">
                                                              {formatNameByMode(
                                                                w.rawName,
                                                                nameCaseMode
                                                              )}
                                                            </span>
                                                            <CorporateChampionBadge
                                                              name={w.rawName}
                                                            />
                                                          </div>

                                                          <span className="px-1.5 py-0.5 rounded bg-[#16a34a] text-white text-[10.5px] font-bold shrink-0">
                                                            +{getRowWinnerPts(w.id)} P
                                                          </span>
                                                        </div>
                                                      );
                                                    })}
                                                  </div>
                                                )}

                                                {!st.isFin && possibleHits.length > 0 && (
                                                  <div className="flex flex-col gap-1.5">
                                                    <button
                                                      type="button"
                                                      onClick={() =>
                                                        setOpenPossibleMap((p) => ({
                                                          ...p,
                                                          [st.uidStr]: !p[st.uidStr]
                                                        }))
                                                      }
                                                      className={`self-start text-[11px] font-semibold cursor-pointer ${ui.muted}`}
                                                    >
                                                      {openPossibleMap[st.uidStr]
                                                        ? `▲ Şansı Devam Edenleri Gizle (${possibleHits.length})`
                                                        : `▼ Şansı Devam Edenleri Göster (${possibleHits.length})`}
                                                    </button>

                                                    {openPossibleMap[st.uidStr] && (
                                                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                                        {possibleHits.map((w) => {
                                                          const cLogo = w.favTeam
                                                            ? getClubLogoUrl(w.favTeam)
                                                            : '';
                                                          return (
                                                            <div
                                                              key={w.id}
                                                              onClick={() =>
                                                                openPlayerDossier(w.id)
                                                              }
                                                              className={`px-2.5 py-1.5 rounded-xl border ${ui.cardBg} flex items-center justify-between gap-1.5 text-[11.5px] tabular-nums cursor-pointer`}
                                                            >
                                                              <div className="flex items-center gap-1.5 min-w-0">
                                                                {cLogo && (
                                                                  <img
                                                                    src={cLogo}
                                                                    alt=""
                                                                    className="w-3.5 h-3.5 object-contain shrink-0"
                                                                  />
                                                                )}
                                                                <span className="truncate font-medium">
                                                                  {formatNameByMode(
                                                                    w.rawName,
                                                                    nameCaseMode
                                                                  )}
                                                                </span>
                                                              </div>
                                                              <span className="font-bold shrink-0">
                                                                {w.pred}
                                                              </span>
                                                            </div>
                                                          );
                                                        })}
                                                      </div>
                                                    )}
                                                  </div>
                                                )}

                                                {eliminatedHits.length > 0 && (
                                                  <div>
                                                    <button
                                                      type="button"
                                                      onClick={() =>
                                                        setShowEliminatedMap((p) => ({
                                                          ...p,
                                                          [st.uidStr]: !p[st.uidStr]
                                                        }))
                                                      }
                                                      className={`text-[11px] font-semibold cursor-pointer ${ui.muted}`}
                                                    >
                                                      {showEliminatedMap[st.uidStr]
                                                        ? `▲ Şansı Kalmayanları Gizle (${eliminatedHits.length})`
                                                        : `▼ Şansı Kalmayanları Göster (${eliminatedHits.length})`}
                                                    </button>
                                                    {showEliminatedMap[st.uidStr] && (
                                                      <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-3 gap-1.5 opacity-65">
                                                        {eliminatedHits.map((w) => (
                                                          <div
                                                            key={w.id}
                                                            className={`px-2 py-1 rounded-lg border ${ui.cardBg} flex items-center justify-between text-[11px] tabular-nums`}
                                                          >
                                                            <span className="truncate line-through">
                                                              {formatNameByMode(
                                                                w.rawName,
                                                                nameCaseMode
                                                              )}
                                                            </span>
                                                            <span>{w.pred}</span>
                                                          </div>
                                                        ))}
                                                      </div>
                                                    )}
                                                  </div>
                                                )}
                                              </>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {/* CANLI MAÇLAR İLE HAFTALIK PUAN ARASINDA AÇILIR-KAPANIR KİŞİSEL DÜELLO KARTI */}
                  <CorporateDuelArena
                    session={session}
                    isAdminUser={isAdminUser}
                    bulletinMatches={bulletinMatches}
                    accountsMap={accountsMap}
                    predictionsMap={predictionsMap}
                    liveMap={liveMap}
                    officialMatchMap={officialMatchMap}
                    ui={ui}
                    isLight={isLight}
                    nameCaseMode={nameCaseMode}
                  />

                  {/* ========================================================= */}
                  {/* CANLI BÜLTEN PUANI (57. HAFTA & TÜM HAFTALAR SEÇİCİLİ)     */}
                  {/* ========================================================= */}
                  <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden mt-1`}>
                    <div
                      className={`w-full px-2.5 sm:px-3 py-2.5 flex items-center justify-between gap-1.5 ${
                        isLiveWeekCardOpen ? `border-b ${ui.divider}` : ''
                      }`}
                    >
                      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            activeWeekLiveSummary.lvCount > 0
                              ? 'bg-[#26d07c] animate-pulse'
                              : 'bg-[#6b7280]'
                          }`}
                        />

                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              const wks =
                                allSeasonWeeks.length > 0 ? allSeasonWeeks : [liveBulletinWeek];
                              const minWk = Math.min(...wks);
                              if (liveBulletinWeek > minWk) {
                                userPickedLiveWeekRef.current = true;
                                setLiveBulletinWeek((w) => w - 1);
                              }
                            }}
                            className={`w-6 h-7 rounded-lg border ${ui.divider} ${ui.subBg} text-xs font-black flex items-center justify-center cursor-pointer`}
                          >
                            ◀
                          </button>

                          <select
                            value={liveBulletinWeek}
                            onChange={(e) => {
                              userPickedLiveWeekRef.current = true;
                              setLiveBulletinWeek(Number(e.target.value));
                            }}
                            className={`px-2.5 py-1 rounded-lg border ${ui.divider} ${ui.subBg} text-[12.5px] sm:text-[13.5px] font-black outline-none cursor-pointer`}
                          >
                            {(allSeasonWeeks.length > 0 ? allSeasonWeeks : [57, 56]).map((wk) => (
                              <option key={`lbw-${wk}`} value={wk} className="bg-[#1d1d1d] text-white">
                                {wk}. Hafta
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => {
                              const wks =
                                allSeasonWeeks.length > 0 ? allSeasonWeeks : [liveBulletinWeek];
                              const maxWk = Math.max(...wks);
                              if (liveBulletinWeek < maxWk) {
                                userPickedLiveWeekRef.current = true;
                                setLiveBulletinWeek((w) => w + 1);
                              }
                            }}
                            className={`w-6 h-7 rounded-lg border ${ui.divider} ${ui.subBg} text-xs font-black flex items-center justify-center cursor-pointer`}
                          >
                            ▶
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setIsLiveWeekCardOpen((p) => !p)}
                          className="inline-flex items-center gap-1 text-left cursor-pointer"
                        >
                          <span className="text-[12.5px] sm:text-[13.5px] font-extrabold">
                            Canlı Bülten Puanı
                          </span>
                          <span className={`text-[11px] font-bold ${ui.muted} tabular-nums`}>
                            ({activeWeekLiveSummary.finCount}/{activeWeekLiveSummary.total})
                          </span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setIsLiveWeekCardOpen((p) => !p)}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold cursor-pointer ${ui.rowHover}`}
                      >
                        {isLiveWeekCardOpen ? '▲' : '▼'}
                      </button>
                    </div>

                    {isLiveWeekCardOpen && (
                      <>
                        <div className={`px-2.5 py-2 border-b ${ui.divider} flex flex-wrap items-center justify-between gap-1.5`}>
                          <div className="flex items-center gap-1">
                            {(['MASTER', 'DFO', 'TFF', 'SKOR'] as const).map((ct) => (
                              <button
                                key={ct}
                                type="button"
                                onClick={() => setLiveCardCatTab(ct)}
                                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                                  liveCardCatTab === ct ? ui.pillActive : ui.muted
                                }`}
                              >
                                {ct}
                              </button>
                            ))}
                          </div>

                          
                        </div>

                        {activeWeekLiveSummary.rows.length === 0 ? (
                          <div className={`p-6 text-center text-xs ${ui.muted}`}>
                            Bu bültende henüz puan alan yarışmacı bulunmuyor.
                          </div>
                        ) : (
                          <table className="w-full table-fixed text-left border-collapse tabular-nums">
                            <thead>
                              <tr className={`border-b ${ui.divider} ${ui.muted}`}>
                                <th className="py-2 pl-1 pr-0.5 w-[24px] sm:w-[34px] text-center text-xs font-black">
                                  #
                                </th>
                                <th className="py-2 pl-1 pr-0.5 w-auto text-xs font-black">
                                  Yarışmacı
                                </th>

                                {activeWeekLiveSummary.lvCount > 0 && (
                                  <th className="py-2 px-0 w-[29px] sm:w-[38px] text-center text-[13.5px] sm:text-[15px] font-black text-[#26d07c]">
                                    <span className="inline-flex items-center justify-center gap-0.5">
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#26d07c] animate-pulse" />
                                      <span>C</span>
                                    </span>
                                  </th>
                                )}

                                {liveCardCatTab === 'MASTER' && (
                                  <>
                                    <th className="py-2 px-0 w-[30px] sm:w-[42px] text-center text-[13.5px] sm:text-[15px] font-black">
                                      D
                                    </th>
                                    <th className="py-2 px-0 w-[29px] sm:w-[40px] text-center text-[13.5px] sm:text-[15px] font-black">
                                      T
                                    </th>
                                    <th className="py-2 px-0 w-[29px] sm:w-[40px] text-center text-[13.5px] sm:text-[15px] font-black">
                                      S
                                    </th>
                                  </>
                                )}

                                {(liveCardCatTab === 'DFO' || liveCardCatTab === 'TFF') && (
                                  <th className="py-2 px-0 w-[32px] sm:w-[42px] text-center text-[13.5px] sm:text-[15px] font-black">
                                    S
                                  </th>
                                )}

                                {liveCardCatTab === 'SKOR' && (
                                  <>
                                    <th className="py-2 px-0 w-[30px] sm:w-[40px] text-center text-[13.5px] sm:text-[15px] font-black">
                                      D
                                    </th>
                                    <th className="py-2 px-0 w-[30px] sm:w-[40px] text-center text-[13.5px] sm:text-[15px] font-black">
                                      T
                                    </th>
                                  </>
                                )}

                                <th
                                  className={`py-2 px-0 w-[38px] sm:w-[52px] text-center text-[14px] sm:text-[15.5px] font-black ${ui.ptsCell}`}
                                >
                                  {liveCardCatTab === 'DFO'
                                    ? 'D'
                                    : liveCardCatTab === 'TFF'
                                    ? 'T'
                                    : liveCardCatTab === 'SKOR'
                                    ? 'S'
                                    : 'M'}
                                </th>
                              </tr>
                            </thead>
                            <tbody className={`divide-y ${ui.divider}`}>
                              {activeWeekLiveSummary.rows.map((r) => {
                                const logo = r.favTeam ? getClubLogoUrl(r.favTeam) : '';
                                const liveVal =
                                  liveCardCatTab === 'DFO'
                                    ? r.liveAddDfo
                                    : liveCardCatTab === 'TFF'
                                    ? r.liveAddTff
                                    : liveCardCatTab === 'SKOR'
                                    ? r.liveAddSkor
                                    : r.liveAdd;

                                const mainVal =
                                  liveCardCatTab === 'DFO'
                                    ? r.dfo
                                    : liveCardCatTab === 'TFF'
                                    ? r.tff
                                    : liveCardCatTab === 'SKOR'
                                    ? r.skor
                                    : r.master;

                                return (
                                  <tr
                                    key={r.id}
                                    onClick={() => openPlayerDossier(r.id)}
                                    className={`${ui.rowHover} cursor-pointer`}
                                  >
                                    <td className="py-2.5 pl-1 pr-0.5 text-center text-[12.5px] sm:text-[14px] font-bold">
                                      {r.rank}
                                    </td>

                                    <td className="py-2.5 pl-1 pr-0.5">
                                      <div className="flex items-center gap-1 min-w-0">
                                        {logo && (
                                          <img
                                            src={logo}
                                            alt=""
                                            className="w-[20px] h-[20px] sm:w-[22px] sm:h-[22px] object-contain shrink-0"
                                          />
                                        )}
                                        <span className="text-[13.5px] sm:text-[15px] font-bold tracking-[-0.015em] truncate leading-tight">
                                          {formatNameByMode(r.rawName, nameCaseMode)}
                                        </span>
                                        <CorporateChampionBadge name={r.rawName} />
                                      </div>
                                    </td>

                                    {activeWeekLiveSummary.lvCount > 0 && (
                                      <td className="py-2.5 px-0 text-center">
                                        {liveVal > 0 ? (
                                          <span className="inline-flex items-center justify-center min-w-[23px] px-1 py-[2.5px] rounded-md bg-[#00985f] text-white text-[10.5px] font-extrabold leading-none">
                                            +{liveVal}
                                          </span>
                                        ) : (
                                          <span className={`text-[11px] opacity-35 ${ui.muted}`}>
                                            -
                                          </span>
                                        )}
                                      </td>
                                    )}

                                    {liveCardCatTab === 'MASTER' && (
                                      <>
                                        <td className="py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] font-extrabold">
                                          {r.dfo}
                                        </td>
                                        <td className="py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] font-extrabold">
                                          {r.tff}
                                        </td>
                                        <td className="py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] font-black">
                                          {r.skor}
                                        </td>
                                      </>
                                    )}

                                    {liveCardCatTab === 'DFO' && (
                                      <td className="py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] font-semibold">
                                        {r.dfoSkor}
                                      </td>
                                    )}

                                    {liveCardCatTab === 'TFF' && (
                                      <td className="py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] font-semibold">
                                        {r.tffSkor}
                                      </td>
                                    )}

                                    {liveCardCatTab === 'SKOR' && (
                                      <>
                                        <td className={`py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] ${ui.muted}`}>
                                          {r.dfoSkor}
                                        </td>
                                        <td className={`py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] ${ui.muted}`}>
                                          {r.tffSkor}
                                        </td>
                                      </>
                                    )}

                                    <td
                                      className={`py-2.5 px-0 text-center text-[13.5px] sm:text-[15px] font-black ${ui.ptsCell}`}
                                    >
                                      {mainVal}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        )}
                      </>
                    )}
                  </div>

                  {/* CANLI GENEL PUAN DURUMU (BÜYÜK C · D · T · S · B · M BAŞLIKLI) */}
                  <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                    <button
                      type="button"
                      onClick={() => setIsLiveOverallCardOpen((p) => !p)}
                      className={`w-full px-3 py-3 flex items-center justify-between gap-2 text-left cursor-pointer ${
                        isLiveOverallCardOpen ? `border-b ${ui.divider}` : ''
                      } ${ui.rowHover}`}
                    >
                      <span className="text-[13.5px] font-bold">Canlı Genel Puan Durumu</span>
                      <span className={`text-xs ${ui.muted}`}>
                        {isLiveOverallCardOpen ? '▲' : '▼'}
                      </span>
                    </button>

                    {isLiveOverallCardOpen && (
                      <>
                        <div className={`px-2.5 py-2 border-b ${ui.divider} flex flex-wrap items-center justify-between gap-1.5`}>
                          <div className="flex items-center gap-1">
                            {(['MASTER', 'DFO', 'TFF', 'SKOR'] as const).map((ct) => (
                              <button
                                key={ct}
                                type="button"
                                onClick={() => setLiveOverallCatTab(ct)}
                                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                                  liveOverallCatTab === ct ? ui.pillActive : ui.muted
                                }`}
                              >
                                {ct}
                              </button>
                            ))}
                          </div>
                        </div>

                        <table className="w-full table-fixed text-left border-collapse tabular-nums">
                          <thead>
                            <tr className={`border-b ${ui.divider} ${ui.muted}`}>
                              <th className="py-2 pl-1 pr-0.5 w-[24px] sm:w-[36px] text-center text-xs font-black">
                                #
                              </th>
                              <th className="py-2 pl-1 pr-0.5 w-auto text-xs font-black">
                                Yarışmacı
                              </th>

                              {totalLiveCountNow > 0 && (
                                <th className="py-2 px-0 w-[27px] sm:w-[36px] text-center text-[13.5px] sm:text-[15px] font-black text-[#26d07c]">
                                  <span className="inline-flex items-center justify-center gap-0.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#26d07c] animate-pulse" />
                                    <span>C</span>
                                  </span>
                                </th>
                              )}

                              {liveOverallCatTab === 'MASTER' && (
                                <>
                                  <th className="py-2 px-0 w-[28px] sm:w-[40px] text-center text-[13.5px] sm:text-[15px] font-black">
                                    D
                                  </th>
                                  <th className="py-2 px-0 w-[26px] sm:w-[38px] text-center text-[13.5px] sm:text-[15px] font-black">
                                    T
                                  </th>
                                  <th className="py-2 px-0 w-[26px] sm:w-[38px] text-center text-[13.5px] sm:text-[15px] font-black">
                                    S
                                  </th>
                                  <th className="py-2 px-0 w-[26px] sm:w-[36px] text-center text-[13.5px] sm:text-[15px] font-black">
                                    B
                                  </th>
                                </>
                              )}

                              {(liveOverallCatTab === 'DFO' || liveOverallCatTab === 'TFF') && (
                                <th className="py-2 px-0 w-[30px] sm:w-[42px] text-center text-[13.5px] sm:text-[15px] font-black">
                                  S
                                </th>
                              )}

                              {liveOverallCatTab === 'SKOR' && (
                                <>
                                  <th className="py-2 px-0 w-[28px] sm:w-[40px] text-center text-[13.5px] sm:text-[15px] font-black">
                                    D
                                  </th>
                                  <th className="py-2 px-0 w-[28px] sm:w-[40px] text-center text-[13.5px] sm:text-[15px] font-black">
                                    T
                                  </th>
                                </>
                              )}

                              <th
                                className={`py-2 px-0 w-[35px] sm:w-[50px] text-center text-[14px] sm:text-[15.5px] font-black ${ui.ptsCell}`}
                              >
                                {liveOverallCatTab === 'DFO'
                                  ? 'D'
                                  : liveOverallCatTab === 'TFF'
                                  ? 'T'
                                  : liveOverallCatTab === 'SKOR'
                                  ? 'S'
                                  : 'M'}
                              </th>
                            </tr>
                          </thead>
                          <tbody className={`divide-y ${ui.divider}`}>
                            {[...overallStandings]
                              .sort((a, b) => {
                                if (liveOverallCatTab === 'DFO') {
                                  return (
                                    b.dfo - a.dfo ||
                                    b.dfoSkor - a.dfoSkor ||
                                    a.rawName.localeCompare(b.rawName, 'tr')
                                  );
                                }
                                if (liveOverallCatTab === 'TFF') {
                                  return (
                                    b.tff - a.tff ||
                                    b.tffSkor - a.tffSkor ||
                                    a.rawName.localeCompare(b.rawName, 'tr')
                                  );
                                }
                                if (liveOverallCatTab === 'SKOR') {
                                  return (
                                    b.skor - a.skor ||
                                    b.master - a.master ||
                                    a.rawName.localeCompare(b.rawName, 'tr')
                                  );
                                }
                                return (
                                  b.master - a.master ||
                                  b.skor - a.skor ||
                                  a.rawName.localeCompare(b.rawName, 'tr')
                                );
                              })
                              .map((r, idx) => {
                                const rankNum = idx + 1;
                                const logo = r.favTeam ? getClubLogoUrl(r.favTeam) : '';
                                const diff =
                                  liveOverallCatTab === 'MASTER' && r.baseRank < 90
                                    ? r.baseRank - rankNum
                                    : 0;

                                const liveAddVal =
                                  liveOverallCatTab === 'DFO'
                                    ? r.liveAddDfoPts
                                    : liveOverallCatTab === 'TFF'
                                    ? r.liveAddTffPts
                                    : liveOverallCatTab === 'SKOR'
                                    ? r.liveAddSkor
                                    : r.liveAddPts;

                                const mainScoreVal =
                                  liveOverallCatTab === 'DFO'
                                    ? r.dfo
                                    : liveOverallCatTab === 'TFF'
                                    ? r.tff
                                    : liveOverallCatTab === 'SKOR'
                                    ? r.skor
                                    : r.master;

                                return (
                                  <tr
                                    key={r.id}
                                    onClick={() => openPlayerDossier(r.id)}
                                    className={`${ui.rowHover} cursor-pointer`}
                                  >
                                    <td className="py-2.5 pl-1 pr-0.5 text-center font-bold whitespace-nowrap text-[12px] sm:text-[13.5px]">
                                      <span>{rankNum}</span>
                                      {diff > 0 && (
                                        <span className="ml-0.5 text-[8px] text-[#26d07c]">▲</span>
                                      )}
                                      {diff < 0 && (
                                        <span className="ml-0.5 text-[8px] text-rose-500">▼</span>
                                      )}
                                    </td>

                                    <td className="py-2.5 pl-1 pr-0.5">
                                      <div className="flex items-center gap-1 min-w-0">
                                        {logo && (
                                          <img
                                            src={logo}
                                            alt=""
                                            className="w-[20px] h-[20px] sm:w-[22px] sm:h-[22px] object-contain shrink-0"
                                          />
                                        )}
                                        <span className="text-[13.5px] sm:text-[15px] font-bold tracking-[-0.015em] truncate leading-tight">
                                          {formatNameByMode(r.rawName, nameCaseMode)}
                                        </span>
                                        <CorporateChampionBadge name={r.rawName} />
                                      </div>
                                    </td>

                                    {totalLiveCountNow > 0 && (
                                      <td className="py-2.5 px-0 text-center">
                                        {liveAddVal > 0 ? (
                                          <span className="inline-flex items-center justify-center min-w-[22px] px-1 py-[2.5px] rounded-md bg-[#00985f] text-white text-[10px] font-extrabold leading-none">
                                            +{liveAddVal}
                                          </span>
                                        ) : (
                                          <span className={`text-[11px] opacity-35 ${ui.muted}`}>
                                            -
                                          </span>
                                        )}
                                      </td>
                                    )}

                                    {liveOverallCatTab === 'MASTER' && (
                                      <>
                                        <td className={`py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] ${ui.muted}`}>
                                          {r.dfo}
                                        </td>
                                        <td className={`py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] ${ui.muted}`}>
                                          {r.tff}
                                        </td>
                                        <td className="py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] font-semibold">
                                          {r.skor}
                                        </td>
                                        <td className="py-2.5 px-0 text-center text-[12px] sm:text-[13.5px] text-[#26d07c] font-bold">
                                          {r.bonus > 0 ? `+${r.bonus}` : '0'}
                                        </td>
                                      </>
                                    )}

                                    {liveOverallCatTab === 'DFO' && (
                                      <td className="py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] font-semibold">
                                        {r.dfoSkor}
                                      </td>
                                    )}

                                    {liveOverallCatTab === 'TFF' && (
                                      <td className="py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] font-semibold">
                                        {r.tffSkor}
                                      </td>
                                    )}

                                    {liveOverallCatTab === 'SKOR' && (
                                      <>
                                        <td className={`py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] ${ui.muted}`}>
                                          {r.dfoSkor}
                                        </td>
                                        <td className={`py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] ${ui.muted}`}>
                                          {r.tffSkor}
                                        </td>
                                      </>
                                    )}

                                    <td
                                      className={`py-2.5 px-0 text-center text-[13.5px] sm:text-[15px] font-black ${ui.ptsCell}`}
                                    >
                                      {mainScoreVal}
                                    </td>
                                  </tr>
                                );
                              })}
                          </tbody>
                        </table>
                      </>
                    )}
                  </div>
                </FotmobLiveHomeShell>
              )}
                  

              {/* ----------------------------------------------------------- */}
              {/* ALT SEKME 2: TAHMİN (VARSAYILAN CETVEL • TIKLAYINCA AÇILIR)  */}
              {/* ----------------------------------------------------------- */}
              {bottomTab === 'TAHMIN' && (
                <div className="flex flex-col gap-2.5">
                  {/* ÜST HAFTA ÖZET, WHATSAPP TARZI YAPILMAYAN/YAPILAN FİLTRESİ VE TÜMÜNÜ AÇ/KAPAT */}
                  {(() => {
                    const uid = session?.role === 'player' ? String(session.userId || '') : '';
                    const isMatchPredicted = (m: BulletinMatch) => {
                      const sc = uid ? predictionsMap[`${uid}-${m.week_num}-${m.id}`] : '';
                      return Boolean(sc && sc.includes('-'));
                    };

                    const totalCount = activePredMatches.length;
                    const filledCount = uid ? activePredMatches.filter(isMatchPredicted).length : 0;
                    const unfilledCount = Math.max(0, totalCount - filledCount);

                    const visibleForHeader = activePredMatches.filter((m) => {
                      if (predFilterMode === 'ALL') return true;
                      const uStr = String(getUniqueMatchId(m.week_num, m.id));
                      if (expandedPredCards[uStr]) return true;
                      const hasPred = isMatchPredicted(m);
                      return predFilterMode === 'UNFILLED' ? !hasPred : hasPred;
                    });

                    const minWk = predWeekOptions[0] || activePredWeek;
                    const maxWk =
                      predWeekOptions[predWeekOptions.length - 1] || activePredWeek;

                    const allExpanded =
                      visibleForHeader.length > 0 &&
                      visibleForHeader.every((m) =>
                        Boolean(expandedPredCards[String(getUniqueMatchId(m.week_num, m.id))])
                      );

                    return (
                      <>
                        <div
                          className={`rounded-2xl border ${ui.cardBg} px-3 py-2.5 flex flex-col gap-2.5`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={activePredWeek <= minWk}
                                onClick={() =>
                                  setActivePredWeek((w) => Math.max(minWk, w - 1))
                                }
                                className={`w-7 h-8 rounded-xl border ${ui.divider} ${ui.subBg} text-xs font-black flex items-center justify-center cursor-pointer disabled:opacity-35`}
                              >
                                ◀
                              </button>
                              <select
                                value={activePredWeek}
                                onChange={(e) => setActivePredWeek(Number(e.target.value))}
                                className={`px-2.5 sm:px-3 py-1.5 rounded-xl border ${ui.divider} ${ui.subBg} text-xs sm:text-sm font-black outline-none cursor-pointer`}
                              >
                                {predWeekOptions.map((wk) => (
                                  <option
                                    key={`pwk-${wk}`}
                                    value={wk}
                                    className="bg-[#1d1d1d] text-white"
                                  >
                                    {wk}. Hafta Bülteni
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={activePredWeek >= maxWk}
                                onClick={() =>
                                  setActivePredWeek((w) => Math.min(maxWk, w + 1))
                                }
                                className={`w-7 h-8 rounded-xl border ${ui.divider} ${ui.subBg} text-xs font-black flex items-center justify-center cursor-pointer disabled:opacity-35`}
                              >
                                ▶
                              </button>
                            </div>

                            <div className="flex items-center gap-1.5 sm:gap-2 text-xs font-extrabold tabular-nums">
                              <span className={`hidden sm:inline ${ui.muted}`}>Kota: Maks. 6</span>
                              <span className="px-2.5 py-1 rounded-full bg-[#00985f]/15 text-[#26d07c] font-black">
                                {filledCount}/{totalCount} Maç
                              </span>
                              {visibleForHeader.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (allExpanded) {
                                      setExpandedPredCards({});
                                    } else {
                                      const next: Record<string, boolean> = {};
                                      visibleForHeader.forEach((m) => {
                                        next[String(getUniqueMatchId(m.week_num, m.id))] = true;
                                      });
                                      setExpandedPredCards(next);
                                    }
                                  }}
                                  className={`px-2.5 py-1 rounded-full border text-[11px] font-extrabold cursor-pointer ${ui.pillIdle}`}
                                >
                                  {allExpanded ? '⇅ Kapat' : '⇅ Tümünü Aç'}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* WHATSAPP OKUNMAMIŞ MESAJLAR TARZI FİLTRE ÇUBUĞU */}
                          <div
                            className={`pt-2 border-t ${ui.divider} flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden tabular-nums`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setExpandedPredCards({});
                                setPredFilterMode('ALL');
                              }}
                              className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                                predFilterMode === 'ALL' ? ui.pillActive : ui.pillIdle
                              }`}
                            >
                              <span>Tümü</span>
                              <span className="opacity-75">({totalCount})</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setExpandedPredCards({});
                                setPredFilterMode('UNFILLED');
                              }}
                              className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                                predFilterMode === 'UNFILLED'
                                  ? 'bg-[#00985f] text-white border-[#00985f] shadow-xs'
                                  : ui.pillIdle
                              }`}
                            >
                              <span>
                                <span className="hidden sm:inline">Tahmin </span>Yapılmayanlar
                              </span>
                              <span
                                className={`px-1.5 py-[1px] rounded-full text-[10px] font-black leading-tight ${
                                  predFilterMode === 'UNFILLED'
                                    ? 'bg-black/25 text-white'
                                    : unfilledCount > 0
                                    ? 'bg-[#00985f] text-white'
                                    : `${ui.subBg} ${ui.muted}`
                                }`}
                              >
                                {unfilledCount}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setExpandedPredCards({});
                                setPredFilterMode('FILLED');
                              }}
                              className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                                predFilterMode === 'FILLED' ? ui.pillActive : ui.pillIdle
                              }`}
                            >
                              <span>
                                <span className="hidden sm:inline">Tahmin </span>Yapılanlar
                              </span>
                              <span className="opacity-80">({filledCount})</span>
                            </button>
                          </div>
                        </div>

                        {totalCount > 0 && visibleForHeader.length === 0 && (
                          <div
                            className={`rounded-2xl border ${ui.cardBg} p-8 text-center flex flex-col items-center gap-3`}
                          >
                            <div className="text-xs sm:text-sm font-extrabold">
                              {predFilterMode === 'UNFILLED'
                                ? '✅ Bu bültende tahmin yapılmayan maç kalmadı! Tüm tahminleriniz mühürlü.'
                                : 'Bu bültende henüz tahmin girilmiş maç bulunmuyor.'}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setExpandedPredCards({});
                                setPredFilterMode(
                                  predFilterMode === 'UNFILLED' ? 'FILLED' : 'UNFILLED'
                                );
                              }}
                              className="px-4 py-2 rounded-full bg-[#00985f] text-white text-xs font-black cursor-pointer"
                            >
                              {predFilterMode === 'UNFILLED'
                                ? `Tahmin Yapılanları Gör (${filledCount}) →`
                                : `Tahmin Yapılmayanlara Geç (${unfilledCount}) →`}
                            </button>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {(() => {
                    const myUid =
                      session?.role === 'player' && session.userId
                        ? String(session.userId).trim()
                        : '';
                    const myRem = myUid
                      ? getEffectiveBarajRemaining(barajMetaMap[myUid], nowMs)
                      : 0;
                    if (myRem <= 0) return null;
                    const completedCnt = 24 - myRem;
                    return (
                      <div className="rounded-2xl border border-amber-400/65 bg-amber-500/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-base leading-none shrink-0">⏳</span>
                          <div className="min-w-0">
                            <div className="font-black text-amber-400">
                              24 Maçlık Baraj Koruması Aktif ({completedCnt}/24 Tamamlandı)
                            </div>
                            <div className={`text-[11px] font-semibold ${ui.muted}`}>
                              Baraj süresince aktif yarışmacıların puanını bölemezsiniz; {myRem} maç daha tahmin yaptığınızda (25. maçta) tam aktif havuza dönersiniz.
                            </div>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-xl bg-amber-400 text-slate-950 text-[11px] font-black shrink-0">
                          Kalan: {myRem} Maç
                        </span>
                      </div>
                    );
                  })()}

                  {/* VARSAYILAN KAPALI CETVEL MAÇ KARTLARI • TIKLAYINCA TAM TAHMİN KARTI AÇILIR */}
                  <div className="flex flex-col gap-2">
                    {activePredMatches
                      .filter((m) => {
                        if (predFilterMode === 'ALL') return true;
                        const uStr = String(getUniqueMatchId(m.week_num, m.id));
                        if (expandedPredCards[uStr]) return true;
                        const uid = session?.role === 'player' ? String(session.userId || '') : '';
                        const sc = uid ? predictionsMap[`${uid}-${m.week_num}-${m.id}`] : '';
                        const hasPred = Boolean(sc && sc.includes('-'));
                        return predFilterMode === 'UNFILLED' ? !hasPred : hasPred;
                      })
                      .map((m) => {
                      const st = getMatchState(m);
                      const isCardOpen = Boolean(expandedPredCards[st.uidStr]);

                      // Kulüp logolarını Arma Fabrikası + Kanonik İsim + Maç Kartı Teması zinciriyle kayıpsız çek
                      const resolveBestCrest = (rawTeam: string, thFallback?: string) => {
                        const clean = String(rawTeam || '').trim();
                        if (!clean) return thFallback || '';
                        const k = normKey(clean);
                        const canonical = CANONICAL_FOOTBALL_NAMES[k] || '';
                        const alias = COMPACT_TEAM_ALIASES[k] || '';
                        const stripped = clean
                          .replace(
                            /\b(S\.?K\.?|F\.?K\.?|F\.?C\.?|S\.?C\.?|C\.?F\.?|A\.?C\.?|A\.?S\.?|FSV|TSG|VfB|VfL)\b/gi,
                            ''
                          )
                          .replace(/\s+/g, ' ')
                          .trim();

                        const customHit =
                          getClubLogoUrl(clean) ||
                          (canonical ? getClubLogoUrl(canonical) : '') ||
                          (alias ? getClubLogoUrl(alias) : '') ||
                          (stripped.length >= 3 ? getClubLogoUrl(stripped) : '');

                        return customHit || thFallback || '';
                      };

                      const homeLookup =
                        CANONICAL_FOOTBALL_NAMES[normKey(m.homeTeam)] || m.homeTeam;
                      const awayLookup =
                        CANONICAL_FOOTBALL_NAMES[normKey(m.awayTeam)] || m.awayTeam;

                      const th = getEliteTheme(m.category, homeLookup, awayLookup);
                      const homeCrest = resolveBestCrest(m.homeTeam, th.homeLogo);
                      const awayCrest = resolveBestCrest(m.awayTeam, th.awayLogo);
                      const rulerTheme = getTournamentCardTheme(
                        m.category,
                        homeLookup,
                        awayLookup
                      );

                      const isTff = isStrictTffMatch(
                        m.category,
                        m.homeTeam,
                        m.awayTeam,
                        st.off?.pool_type
                      );

                      const uid =
                        session?.role === 'player' ? String(session.userId || '') : '';
                      const predKey = `${uid}-${m.week_num}-${m.id}`;
                      const mySaved = uid ? predictionsMap[predKey] || '' : '';
                      const [myH, myA] =
                        mySaved && mySaved.includes('-')
                          ? mySaved.split('-')
                          : ['-', '-'];

                      const lockBuffer = isFrictionUser(uid) ? 90_000 : 60_000;
                      const remainMs = st.kMs > nowMs ? st.kMs - nowMs : 0;
                      const canEdit =
                        Boolean(uid) &&
                        !st.isLive &&
                        !st.isFin &&
                        st.kMs > 0 &&
                        nowMs < st.kMs - lockBuffer;

                      const hasRealScore =
                        (st.isLive || st.isFin) &&
                        st.hScore !== '-' &&
                        st.aScore !== '-';
                      const isExactHit =
                        hasRealScore && mySaved === `${st.hScore}-${st.aScore}`;

                      const homeCompact = getCompactMatchTeamDisplay(
                        m.homeTeam,
                        nameCaseMode
                      );
                      const awayCompact = getCompactMatchTeamDisplay(
                        m.awayTeam,
                        nameCaseMode
                      );

                      const canOpenPredRealInfo =
                        Boolean(m.homeTeam && m.awayTeam) &&
                        (st.apiMatchId > 0 || Boolean(m.date));

                      const triggerPredRealInfo = (e?: React.MouseEvent) => {
                        if (e) e.stopPropagation();
                        if (!canOpenPredRealInfo) return;
                        openFotmobMatchModal(
                          st.apiMatchId,
                          st.isLive ? 'LIVE' : st.isFin ? 'FT' : 'NS',
                          m,
                          hasRealScore ? { h: st.hScore, a: st.aScore } : undefined
                        );
                      };

                      // =======================================================
                      // 1) VARSAYILAN KAPALI GÖRÜNÜM: ESKİ SİSTEM CETVEL MAÇ KARTI
                      // =======================================================
                      if (!isCardOpen) {
                        const rulerWrapCls = isTff
                          ? 'relative rounded-xl border border-rose-500/55 bg-gradient-to-r from-[#2c0712] via-[#19040b] to-[#2c0712] text-white overflow-hidden shadow-sm'
                          : rulerTheme.wrap;

                        return (
                          <div
                            key={`pred-ruler-${st.uidStr}`}
                            style={rulerTheme.customWrapStyle}
                            onClick={() =>
                              setExpandedPredCards((prev) => ({
                                ...prev,
                                [st.uidStr]: true
                              }))
                            }
                            className={`${rulerWrapCls} ${
                              mySaved ? 'ring-1 ring-[#26d07c]/70' : ''
                            } cursor-pointer group transition-all hover:brightness-110`}
                          >
                            {(rulerTheme.bgImage || (th as any)?.bgImg) && (
                              <div
                                className="absolute inset-0 z-0 bg-cover bg-center opacity-80 pointer-events-none"
                                style={{
                                  backgroundImage:
                                    rulerTheme.bgImage || (th as any)?.bgImg
                                }}
                              />
                            )}
                            <div
                              className={`absolute inset-0 z-0 pointer-events-none ${
                                isTff
                                  ? 'bg-gradient-to-r from-[#1a0309]/75 via-[#120206]/60 to-[#1a0309]/75'
                                  : 'bg-slate-950/65 group-hover:bg-slate-900/55'
                              } transition-colors`}
                            />

                            <div className="relative z-10 px-2.5 sm:px-4 py-2 flex flex-col gap-1.5">
                              {/* ÜST İNFO SATIRI: 62. HAFTA 1. MAÇ | LİG LOGOSU + LİG ADI | TARİH • SAAT */}
                              <div className="flex items-center justify-between gap-1.5 tabular-nums">
                                <span className="px-2 py-0.5 rounded-full bg-black/55 border border-white/15 text-[9.5px] sm:text-[10.5px] font-extrabold text-sky-200 whitespace-nowrap leading-none shrink-0">
                                  {m.week_num}. Hafta {m.id}. Maç
                                </span>

                                <div className="inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-full bg-black/55 border border-white/15 min-w-0 max-w-[145px] sm:max-w-[260px]">
                                  <AdaptiveLeagueLogo
                                    category={m.category}
                                    fallbackLogo={(th as any)?.leagueLogo}
                                    forDarkBg={true}
                                    className="w-3.5 h-3.5 sm:w-4 sm:h-4 object-contain shrink-0"
                                  />
                                  <span className="text-[9.5px] sm:text-[10.5px] font-extrabold text-amber-100 truncate leading-none">
                                    {formatFootballEntityName(m.category, nameCaseMode)}
                                  </span>
                                </div>

                                <span className="px-2 py-0.5 rounded-full bg-black/55 border border-white/15 text-[9.5px] sm:text-[10.5px] font-extrabold text-slate-200 whitespace-nowrap leading-none shrink-0">
                                  {m.date}
                                  {m.time ? ` • ${m.time}` : ''}
                                </span>
                              </div>

                              {/* ALT ANA CETVEL SATIRI: EV TAKIM + ARMA | TAHMİN / SKOR KUTUSU | ARMA + DEP TAKIM */}
                              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-3 pt-0.5">
                                {/* EV SAHİBİ İSİM + MAÇ KARTI KULÜP LOGOSU */}
                                <div className="flex items-center justify-end gap-2 min-w-0">
                                  <span
                                    className={`${homeCompact.sizeClass} font-extrabold text-white text-right leading-tight drop-shadow`}
                                  >
                                    {homeCompact.text}
                                  </span>
                                  <img
                                    src={homeCrest}
                                    alt={m.homeTeam}
                                    onError={(e) => {
                                      if (
                                        th.homeLogo &&
                                        e.currentTarget.src !== th.homeLogo
                                      ) {
                                        e.currentTarget.src = th.homeLogo;
                                      }
                                    }}
                                    className="w-[34px] h-[34px] sm:w-[40px] sm:h-[40px] object-contain shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.7)] group-hover:scale-105 transition-transform"
                                    loading="lazy"
                                  />
                                </div>

                                {/* ORTA TAHMİN / DURUM KUTUSU */}
                                <div className="flex flex-col items-center justify-center min-w-[64px] sm:min-w-[76px] tabular-nums">
                                  {st.isLive ? (
                                    <span
                                      className={`mb-0.5 inline-flex items-center text-[9px] font-black text-[#4ade80] leading-none ${
                                        st.homeRedCards > 0 || st.awayRedCards > 0 ? 'pt-2.5' : ''
                                      }`}
                                    >
                                      <span className="animate-pulse mr-0.5">
                                        ● {st.minuteText || '1'}&apos;
                                      </span>
                                      <span>(</span>
                                      <ScoreDigitWithRed
                                        score={st.hScore}
                                        redCount={st.homeRedCards}
                                        tooltip={st.homeRedTooltip}
                                        badgeSize="xs"
                                      />
                                      <span className="mx-[1px]">-</span>
                                      <ScoreDigitWithRed
                                        score={st.aScore}
                                        redCount={st.awayRedCards}
                                        tooltip={st.awayRedTooltip}
                                        badgeSize="xs"
                                      />
                                      <span>)</span>
                                    </span>
                                  ) : st.isFin ? (
                                    <span
                                      className={`mb-0.5 inline-flex items-center text-[9px] font-black text-slate-300 leading-none ${
                                        st.homeRedCards > 0 || st.awayRedCards > 0 ? 'pt-2.5' : ''
                                      }`}
                                    >
                                      <span className="mr-0.5">MS</span>
                                      <span>(</span>
                                      <ScoreDigitWithRed
                                        score={st.hScore}
                                        redCount={st.homeRedCards}
                                        tooltip={st.homeRedTooltip}
                                        badgeSize="xs"
                                      />
                                      <span className="mx-[1px]">-</span>
                                      <ScoreDigitWithRed
                                        score={st.aScore}
                                        redCount={st.awayRedCards}
                                        tooltip={st.awayRedTooltip}
                                        badgeSize="xs"
                                      />
                                      <span>)</span>
                                    </span>
                                  ) : !canEdit ? (
                                    <span className="mb-0.5 text-[8.5px] font-extrabold text-slate-400 leading-none">
                                      🔒 Kilitli
                                    </span>
                                  ) : mySaved ? (
                                    <span className="mb-0.5 text-[8.5px] font-black text-[#4ade80] leading-none">
                                      ✓ Mühürlü
                                    </span>
                                  ) : (
                                    <span className="mb-0.5 text-[8.5px] font-bold text-sky-300/90 leading-none">
                                      Tahmin Gir
                                    </span>
                                  )}

                                  <div
                                    className={`w-full px-2.5 py-1 rounded-lg border text-center shadow-inner backdrop-blur-md ${
                                      isExactHit
                                        ? 'bg-[#16a34a] border-[#4ade80] text-white'
                                        : mySaved
                                        ? 'bg-[#061224]/95 border-[#26d07c]/80 text-amber-300'
                                        : 'bg-[#080d1a]/85 border-white/20 text-slate-300'
                                    }`}
                                  >
                                    <span className="text-[13.5px] sm:text-[15px] font-black tracking-wider leading-none">
                                      {mySaved ? `${myH} - ${myA}` : '- : -'}
                                    </span>
                                  </div>

                                  {(st.isLive || st.isFin) && canOpenPredRealInfo && (
                                    <button
                                      type="button"
                                      onClick={triggerPredRealInfo}
                                      className="mt-1 px-2 py-0.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/55 text-[#4ade80] text-[8.5px] sm:text-[9.5px] font-black whitespace-nowrap cursor-pointer transition-colors"
                                    >
                                      📊 Maç İnfosu
                                    </button>
                                  )}
                                </div>

                                {/* MAÇ KARTI KULÜP LOGOSU + DEPLASMAN İSİM + AÇ OKU */}
                                <div className="flex items-center justify-between gap-1 min-w-0">
                                  <div className="flex items-center justify-start gap-2 min-w-0">
                                    <img
                                      src={awayCrest}
                                      alt={m.awayTeam}
                                      onError={(e) => {
                                        if (
                                          th.awayLogo &&
                                          e.currentTarget.src !== th.awayLogo
                                        ) {
                                          e.currentTarget.src = th.awayLogo;
                                        }
                                      }}
                                      className="w-[34px] h-[34px] sm:w-[40px] sm:h-[40px] object-contain shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.7)] group-hover:scale-105 transition-transform"
                                      loading="lazy"
                                    />
                                    <span
                                      className={`${awayCompact.sizeClass} font-extrabold text-white text-left leading-tight drop-shadow`}
                                    >
                                      {awayCompact.text}
                                    </span>
                                  </div>

                                  <span className="text-[10px] text-white/45 group-hover:text-white shrink-0 pl-0.5">
                                    ▼
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      }

                      // =======================================================
                      // 2) TIKLANDIĞINDA AÇILAN STADYUM TEMALI TAM TAHMİN KARTI
                      // =======================================================
                      let classicCountdown = '';
                      if (!st.isLive && !st.isFin && remainMs > 0) {
                        const totalSec = Math.floor(remainMs / 1000);
                        const days = Math.floor(totalSec / 86_400);
                        const hrs = Math.floor((totalSec % 86_400) / 3600);
                        const mins = Math.floor((totalSec % 3600) / 60);
                        const secs = totalSec % 60;
                        const hms = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(
                          2,
                          '0'
                        )}:${String(secs).padStart(2, '0')}`;
                        classicCountdown = days > 0 ? `${days}G ${hms}` : hms;
                      }

                      let quotaUsed = 0;
                      if (uid && mySaved) {
                        for (let i = 1; i <= 24; i++) {
                          if (predictionsMap[`${uid}-${m.week_num}-${i}`] === mySaved) {
                            quotaUsed += 1;
                          }
                        }
                      }

                      const detPredKey = classifyVipLeagueMatch(
                        m.category,
                        m.homeTeam,
                        m.awayTeam,
                        st.off?.pool_type
                      );
                      const catPredNorm = normKey(m.category);

                      const isPredUECL =
                        !isTff &&
                        (detPredKey === 'UECL' ||
                          catPredNorm.includes('KONFERANS') ||
                          catPredNorm.includes('CONFERENCE'));
                      const isPredUCL =
                        !isTff &&
                        !isPredUECL &&
                        (detPredKey === 'UCL' ||
                          catPredNorm.includes('SAMPIYONLAR') ||
                          catPredNorm.includes('CHAMPIONS'));
                      const isPredUEL =
                        !isTff &&
                        !isPredUECL &&
                        !isPredUCL &&
                        (detPredKey === 'UEL' ||
                          catPredNorm.includes('AVRUPA LIGI') ||
                          catPredNorm.includes('EUROPA'));
                      const isPredUNL =
                        !isTff &&
                        !isPredUECL &&
                        !isPredUCL &&
                        !isPredUEL &&
                        (detPredKey === 'UNL' ||
                          catPredNorm.includes('ULUSLAR') ||
                          catPredNorm.includes('NATIONS'));

                      const rawBgCss = String(
                        rulerTheme.bgImage || (th as any)?.bgImg || ''
                      ).trim();

                      let cardFrameCls =
                        'relative overflow-hidden rounded-[26px] border-2 border-sky-400/55 bg-gradient-to-b from-[#081730] via-[#061020] to-[#040914] shadow-[0_10px_28px_rgba(2,132,199,0.22)]';
                      let bannerFrameCls =
                        'bg-[#071d36]/90 border-sky-400/45 text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.22)] backdrop-blur-sm';
                      let consoleBorderCls =
                        'border-sky-400/45 bg-[#040a15]/90 backdrop-blur-md';
                      let poolPillCls =
                        'bg-sky-950/90 border-sky-400/55 text-sky-100';
                      let bgCssToRender = rawBgCss;
                      let bgFilterCls = 'opacity-40';
                      let watermarkUrl = '';
                      let watermarkFallback = '';

                      if (isTff) {
                        cardFrameCls =
                          'relative overflow-hidden rounded-[26px] border-2 border-rose-500/75 bg-gradient-to-b from-[#4c0714] via-[#2b050c] to-[#140206] shadow-[0_10px_28px_rgba(225,29,72,0.3)]';
                        bannerFrameCls =
                          'bg-rose-950/90 border-rose-400/65 text-rose-100 shadow-[0_0_18px_rgba(244,63,94,0.3)] backdrop-blur-sm';
                        consoleBorderCls =
                          'border-rose-400/50 bg-[#170308]/92 backdrop-blur-md';
                        poolPillCls =
                          'bg-rose-950/90 border-rose-400/65 text-rose-100';
                        bgFilterCls = 'opacity-35';
                      } else if (isPredUCL) {
                        cardFrameCls =
                          'relative overflow-hidden rounded-[26px] border-2 border-indigo-400/70 bg-gradient-to-br from-[#0e1f6b] via-[#07113b] to-[#030617] shadow-[0_12px_32px_rgba(49,46,129,0.52)]';
                        bannerFrameCls =
                          'bg-indigo-950/85 border-indigo-400/60 text-indigo-100 shadow-[0_0_16px_rgba(129,140,248,0.3)] backdrop-blur-sm';
                        consoleBorderCls =
                          'border-indigo-400/55 bg-[#04081c]/90 backdrop-blur-md';
                        poolPillCls =
                          'bg-indigo-950/90 border-indigo-400/60 text-indigo-100';
                        bgCssToRender = "url('/cl-bg.png')";
                        bgFilterCls = 'opacity-40 mix-blend-screen';
                        watermarkUrl = '/logos/ucl-dark.png?v=2';
                        watermarkFallback = '/champions-league.png';
                      } else if (isPredUEL) {
                        cardFrameCls =
                          'relative overflow-hidden rounded-[26px] border-2 border-orange-500/70 bg-gradient-to-br from-[#4d1d04] via-[#240d02] to-[#0d0501] shadow-[0_12px_32px_rgba(234,88,12,0.38)]';
                        bannerFrameCls =
                          'bg-[#2e1103]/85 border-orange-400/60 text-orange-100 shadow-[0_0_16px_rgba(251,146,60,0.3)] backdrop-blur-sm';
                        consoleBorderCls =
                          'border-orange-500/55 bg-[#170802]/90 backdrop-blur-md';
                        poolPillCls =
                          'bg-orange-950/90 border-orange-400/60 text-orange-100';
                        bgCssToRender = "url('/el-bg.png')";
                        bgFilterCls = 'opacity-40 mix-blend-screen';
                        watermarkUrl = '/logos/uel-dark.png?v=2';
                        watermarkFallback = '/europa-league.png';
                      } else if (isPredUECL) {
                        cardFrameCls =
                          'relative overflow-hidden rounded-[26px] border-2 border-[#00e65b]/65 bg-gradient-to-br from-[#0c2617] via-[#07140c] to-[#030805] shadow-[0_12px_32px_rgba(0,230,91,0.24)]';
                        bannerFrameCls =
                          'bg-[#081c11]/90 border-[#00e65b]/55 text-[#bbf7d0] shadow-[0_0_16px_rgba(0,230,91,0.24)] backdrop-blur-sm';
                        consoleBorderCls =
                          'border-[#00e65b]/50 bg-[#030a06]/92 backdrop-blur-md';
                        poolPillCls =
                          'bg-[#071a0f]/95 border-[#00e65b]/55 text-[#bbf7d0]';
                        bgCssToRender = "url('/el-bg.png')";
                        bgFilterCls =
                          'opacity-40 mix-blend-screen hue-rotate-[110deg] saturate-150';
                        watermarkUrl = '/logos/uecl-dark.png?v=2';
                        watermarkFallback = '/conference-league.png';
                      } else if (isPredUNL) {
                        cardFrameCls =
                          'relative overflow-hidden rounded-[26px] border-2 border-cyan-400/65 bg-gradient-to-br from-[#08304b] via-[#14173a] to-[#050c1a] shadow-[0_12px_32px_rgba(34,211,238,0.24)]';
                        bannerFrameCls =
                          'bg-cyan-950/85 border-cyan-400/55 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.25)] backdrop-blur-sm';
                        consoleBorderCls =
                          'border-cyan-400/50 bg-[#050e1f]/90 backdrop-blur-md';
                        poolPillCls =
                          'bg-cyan-950/90 border-cyan-400/60 text-cyan-100';
                        watermarkUrl = resolveCategoryLogo(
                          m.category,
                          (th as any)?.leagueLogo,
                          true
                        );
                      } else if (detPredKey === 'EPL') {
                        cardFrameCls =
                          'relative overflow-hidden rounded-[26px] border-2 border-purple-400/60 bg-gradient-to-br from-[#2b0938] via-[#180524] to-[#090312] shadow-[0_10px_28px_rgba(168,85,247,0.25)]';
                        bannerFrameCls =
                          'bg-purple-950/85 border-purple-400/50 text-purple-100 backdrop-blur-sm';
                        consoleBorderCls =
                          'border-purple-400/45 bg-[#12041c]/90 backdrop-blur-md';
                      } else if (detPredKey === 'LALIGA') {
                        cardFrameCls =
                          'relative overflow-hidden rounded-[26px] border-2 border-orange-500/60 bg-gradient-to-br from-[#3b0c12] via-[#21070d] to-[#0d0306] shadow-[0_10px_28px_rgba(249,115,22,0.22)]';
                        bannerFrameCls =
                          'bg-[#2b090e]/85 border-orange-400/50 text-orange-100 backdrop-blur-sm';
                        consoleBorderCls =
                          'border-orange-400/45 bg-[#140407]/90 backdrop-blur-md';
                      } else if (detPredKey === 'SERIEA') {
                        cardFrameCls =
                          'relative overflow-hidden rounded-[26px] border-2 border-sky-400/60 bg-gradient-to-br from-[#07264d] via-[#051630] to-[#030b1a] shadow-[0_10px_28px_rgba(56,189,248,0.22)]';
                        bannerFrameCls =
                          'bg-sky-950/85 border-sky-400/50 text-sky-100 backdrop-blur-sm';
                        consoleBorderCls =
                          'border-sky-400/45 bg-[#040e21]/90 backdrop-blur-md';
                      } else if (detPredKey === 'BUNDESLIGA') {
                        cardFrameCls =
                          'relative overflow-hidden rounded-[26px] border-2 border-red-500/60 bg-gradient-to-br from-[#3d070c] via-[#210408] to-[#0d0204] shadow-[0_10px_28px_rgba(239,68,68,0.24)]';
                        bannerFrameCls =
                          'bg-red-950/85 border-red-400/50 text-red-100 backdrop-blur-sm';
                        consoleBorderCls =
                          'border-red-400/45 bg-[#140305]/90 backdrop-blur-md';
                      } else if (detPredKey === 'LIGUE1') {
                        cardFrameCls =
                          'relative overflow-hidden rounded-[26px] border-2 border-blue-400/60 bg-gradient-to-br from-[#0c2052] via-[#071333] to-[#04091a] shadow-[0_10px_28px_rgba(96,165,250,0.22)]';
                        bannerFrameCls =
                          'bg-blue-950/85 border-lime-400/45 text-lime-100 backdrop-blur-sm';
                        consoleBorderCls =
                          'border-lime-400/45 bg-[#050d24]/90 backdrop-blur-md';
                      }

                      const customPredTh = getCustomLeagueTheme(m.category);
                      const customPredDyn = customPredTh
                        ? buildDynamicCardStylesFromHex(
                            customPredTh.accentHex,
                            customPredTh.bgBaseHex
                          )
                        : null;

                      if (customPredTh) {
                        if (customPredTh.bgImageUrl !== undefined) {
                          bgCssToRender = customPredTh.bgImageUrl
                            ? `url('${customPredTh.bgImageUrl}')`
                            : '';
                          bgFilterCls = '';
                        }
                        if (customPredTh.showWatermark === false) {
                          watermarkUrl = '';
                        } else if (customPredTh.logoUrl || !watermarkUrl) {
                          watermarkUrl =
                            customPredTh.logoUrl ||
                            resolveCategoryLogo(m.category, (th as any)?.leagueLogo, true);
                        }
                      }

                      const closeThisCard = () =>
                        setExpandedPredCards((prev) => ({
                          ...prev,
                          [st.uidStr]: false
                        }));

                      return (
                        <div
                          key={`pred-card-${st.uidStr}`}
                          id={`pred-card-anchor-${st.uidStr}`}
                          style={customPredDyn ? customPredDyn.wrapStyle : undefined}
                          className={`${cardFrameCls} p-4 sm:p-5 text-white flex flex-col gap-3`}
                        >
                          {/* ARKA PLAN STADYUM / UEFA DOKUSU VE FİLİGRANI */}
                          {bgCssToRender && (
                            <div
                              className={`pointer-events-none absolute inset-0 z-0 bg-cover bg-center ${bgFilterCls}`}
                              style={{ backgroundImage: bgCssToRender }}
                            />
                          )}
                          {watermarkUrl && (
                            <img
                              src={watermarkUrl}
                              alt=""
                              onError={(e) => {
                                if (
                                  watermarkFallback &&
                                  e.currentTarget.src !== watermarkFallback
                                ) {
                                  e.currentTarget.src = watermarkFallback;
                                }
                              }}
                              className="pointer-events-none absolute -right-5 -bottom-5 z-0 w-36 h-36 object-contain opacity-[0.10] brightness-125"
                            />
                          )}

                          {/* SAĞ ÜST CETVELE KÜÇÜLT (✕) BUTONU */}
                          <button
                            type="button"
                            onClick={closeThisCard}
                            title="Cetvel görünümüne küçült"
                            className="absolute top-3.5 right-3.5 z-20 w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 border border-white/20 text-slate-200 hover:text-white text-xs font-black flex items-center justify-center cursor-pointer transition-colors"
                          >
                            ✕
                          </button>

                          {/* 1) ÜST ORTA HAFTA • MAÇ • TARİH • SAAT SATIRI (TIKLAYINCA DA KAPANIR) */}
                          <div
                            onClick={closeThisCard}
                            className="relative z-10 text-center text-xs sm:text-[13px] font-extrabold tracking-wide text-slate-100 tabular-nums cursor-pointer px-8"
                          >
                            {m.week_num}. Hafta {m.id}. Maç • {m.date}
                            {m.time ? ` • ${m.time}` : ''}
                          </div>

                          {/* 2) TAM GENİŞLİK LİG / TURNUVA ŞERİDİ */}
                          <div
                            onClick={closeThisCard}
                            className={`relative z-10 w-full py-2 px-4 rounded-full border text-center text-xs sm:text-[13px] font-extrabold tracking-wide truncate cursor-pointer ${bannerFrameCls}`}
                          >
                            {formatFootballEntityName(m.category, nameCaseMode)}
                          </div>

                          {/* 3) ORTADA LİG LOGOSU + SAAT KAPSÜLÜ */}
                          <div className="relative z-10 flex flex-col items-center justify-center gap-2 pt-0.5">
                            <AdaptiveLeagueLogo
                              category={m.category}
                              fallbackLogo={(th as any)?.leagueLogo}
                              forDarkBg={true}
                              className="w-10 h-10 sm:w-11 sm:h-11 object-contain drop-shadow-[0_2px_10px_rgba(255,255,255,0.25)]"
                            />

                            {st.isLive ? (
                              <span
                                className={`inline-flex items-center px-3.5 ${
                                  st.homeRedCards > 0 || st.awayRedCards > 0
                                    ? 'pt-3.5 pb-1'
                                    : 'py-1'
                                } rounded-full bg-[#00985f] text-white text-xs font-black tabular-nums leading-none`}
                              >
                                <span className="animate-pulse mr-1">
                                  ● Canlı • {st.minuteText || '1'}&apos;
                                </span>
                                <span>(</span>
                                <ScoreDigitWithRed
                                  score={st.hScore}
                                  redCount={st.homeRedCards}
                                  tooltip={st.homeRedTooltip}
                                  badgeSize="sm"
                                />
                                <span className="mx-0.5">-</span>
                                <ScoreDigitWithRed
                                  score={st.aScore}
                                  redCount={st.awayRedCards}
                                  tooltip={st.awayRedTooltip}
                                  badgeSize="sm"
                                />
                                <span>)</span>
                              </span>
                            ) : st.isFin ? (
                              <span
                                className={`inline-flex items-center px-3.5 ${
                                  st.homeRedCards > 0 || st.awayRedCards > 0
                                    ? 'pt-3.5 pb-1'
                                    : 'py-1'
                                } rounded-full bg-slate-900/90 border border-slate-500/80 text-slate-100 text-xs font-black tabular-nums leading-none`}
                              >
                                <span className="mr-1.5">MS •</span>
                                <ScoreDigitWithRed
                                  score={st.hScore}
                                  redCount={st.homeRedCards}
                                  tooltip={st.homeRedTooltip}
                                  badgeSize="sm"
                                />
                                <span className="mx-1">-</span>
                                <ScoreDigitWithRed
                                  score={st.aScore}
                                  redCount={st.awayRedCards}
                                  tooltip={st.awayRedTooltip}
                                  badgeSize="sm"
                                />
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-black/50 border border-white/20 text-slate-100 text-xs font-extrabold tabular-nums">
                                <svg
                                  viewBox="0 0 24 24"
                                  className="w-3.5 h-3.5 fill-sky-300/90 shrink-0"
                                >
                                  <path d="M12 2a10 10 0 1 0 10 10A10.011 10.011 0 0 0 12 2zm1 10.414V7a1 1 0 0 0-2 0v6a1 1 0 0 0 .293.707l3 3a1 1 0 0 0 1.414-1.414z" />
                                </svg>
                                <span>{m.time}</span>
                              </span>
                            )}
                          </div>

                          {/* 4) SOL ARMA — ORTADA YUKARIDAN AŞAĞIYA (+ / SKOR / -) KONSOLU — SAĞ ARMA */}
                          <div className="relative z-10 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4 py-1">
                            {/* EV SAHİBİ ARMA & İSİM */}
                            <div className="flex flex-col items-center gap-2.5 min-w-0">
                              <img
                                src={homeCrest}
                                alt={m.homeTeam}
                                onError={(e) => {
                                  if (
                                    th.homeLogo &&
                                    e.currentTarget.src !== th.homeLogo
                                  ) {
                                    e.currentTarget.src = th.homeLogo;
                                  }
                                }}
                                className="w-[72px] h-[72px] sm:w-[88px] sm:h-[88px] object-contain shrink-0 drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
                                loading="lazy"
                              />
                              <span className="text-[13px] sm:text-[15px] font-extrabold text-white text-center leading-tight line-clamp-2 drop-shadow">
                                {formatFootballEntityName(m.homeTeam, nameCaseMode)}
                              </span>
                            </div>

                            {/* ORTA DİKEY (+ / 0 : 1 / -) TAHMİN KUTUSU */}
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className={`rounded-2xl border ${consoleBorderCls} px-2.5 sm:px-3.5 py-2.5 shadow-[inset_0_0_18px_rgba(0,0,0,0.75)] flex items-center justify-center gap-2 sm:gap-2.5 tabular-nums`}
                            >
                              {canEdit ? (
                                <>
                                  <div className="w-[46px] sm:w-[52px] rounded-xl overflow-hidden border border-white/10 bg-[#070f1f] flex flex-col items-stretch shadow">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleStepPrediction(m.week_num, m.id, 'home', 1)
                                      }
                                      className="h-9 sm:h-10 bg-[#10b981] hover:bg-[#059669] active:scale-95 text-[#031a10] text-xl font-black flex items-center justify-center cursor-pointer transition-colors"
                                    >
                                      +
                                    </button>
                                    <div className="h-10 sm:h-11 bg-[#050a14] text-amber-400 text-2xl font-black flex items-center justify-center select-none">
                                      {myH}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleStepPrediction(m.week_num, m.id, 'home', -1)
                                      }
                                      className="h-9 sm:h-10 bg-[#101c33] hover:bg-[#18294a] active:scale-95 border-t border-white/5 text-slate-200 text-xl font-black flex items-center justify-center cursor-pointer transition-colors"
                                    >
                                      −
                                    </button>
                                  </div>

                                  <span className="text-xl font-black text-slate-300 select-none">
                                    :
                                  </span>

                                  <div className="w-[46px] sm:w-[52px] rounded-xl overflow-hidden border border-white/10 bg-[#070f1f] flex flex-col items-stretch shadow">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleStepPrediction(m.week_num, m.id, 'away', 1)
                                      }
                                      className="h-9 sm:h-10 bg-[#10b981] hover:bg-[#059669] active:scale-95 text-[#031a10] text-xl font-black flex items-center justify-center cursor-pointer transition-colors"
                                    >
                                      +
                                    </button>
                                    <div className="h-10 sm:h-11 bg-[#050a14] text-amber-400 text-2xl font-black flex items-center justify-center select-none">
                                      {myA}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleStepPrediction(m.week_num, m.id, 'away', -1)
                                      }
                                      className="h-9 sm:h-10 bg-[#101c33] hover:bg-[#18294a] active:scale-95 border-t border-white/5 text-slate-200 text-xl font-black flex items-center justify-center cursor-pointer transition-colors"
                                    >
                                      −
                                    </button>
                                  </div>
                                </>
                              ) : (
                                <div className="px-2 py-3 flex items-center justify-center gap-2">
                                  <div
                                    className={`w-[42px] h-12 rounded-xl border ${
                                      isExactHit
                                        ? 'border-[#26d07c] bg-[#00985f]/25 text-[#4ade80]'
                                        : 'border-white/15 bg-[#050a14] text-amber-400'
                                    } text-2xl font-black flex items-center justify-center`}
                                  >
                                    {myH}
                                  </div>
                                  <span className="text-xl font-black text-slate-400">:</span>
                                  <div
                                    className={`w-[42px] h-12 rounded-xl border ${
                                      isExactHit
                                        ? 'border-[#26d07c] bg-[#00985f]/25 text-[#4ade80]'
                                        : 'border-white/15 bg-[#050a14] text-amber-400'
                                    } text-2xl font-black flex items-center justify-center`}
                                  >
                                    {myA}
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* DEPLASMAN ARMA & İSİM */}
                            <div className="flex flex-col items-center gap-2.5 min-w-0">
                              <img
                                src={awayCrest}
                                alt={m.awayTeam}
                                onError={(e) => {
                                  if (
                                    th.awayLogo &&
                                    e.currentTarget.src !== th.awayLogo
                                  ) {
                                    e.currentTarget.src = th.awayLogo;
                                  }
                                }}
                                className="w-[72px] h-[72px] sm:w-[88px] sm:h-[88px] object-contain shrink-0 drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
                                loading="lazy"
                              />
                              <span className="text-[13px] sm:text-[15px] font-extrabold text-white text-center leading-tight line-clamp-2 drop-shadow">
                                {formatFootballEntityName(m.awayTeam, nameCaseMode)}
                              </span>
                            </div>
                          </div>

                          {/* 4B) KAZANMA OLASILIĞI (%63-%21-%16) VE EN OLASI SKORLAR (2-0, 1-0...) */}
                          {(() => {
                            const bulInsightKey = `bul:${m.week_num}-${m.id}`;
                            const cardInsight =
                              (st.apiMatchId > 0
                                ? matchInsightsMap[`fix:${st.apiMatchId}`]
                                : null) ||
                              matchInsightsMap[bulInsightKey] ||
                              null;
                            const isInsightBusy = Boolean(
                              insightLoadingMap[bulInsightKey] ||
                                (st.apiMatchId > 0 &&
                                  insightLoadingMap[`fix:${st.apiMatchId}`])
                            );

                            if (!cardInsight && !isInsightBusy) return null;

                            if (!cardInsight && isInsightBusy) {
                              return (
                                <div className="relative z-10 rounded-2xl border border-white/10 bg-black/35 px-3 py-2 text-center text-[11px] font-bold text-slate-300/85">
                                  📊 Kazanma olasılıkları ve olası skorlar yükleniyor...
                                </div>
                              );
                            }

                            const hasPcts =
                              cardInsight.homePct +
                                cardInsight.drawPct +
                                cardInsight.awayPct >
                              0;
                            const topScores: {
                              score: string;
                              pct: number;
                              odd?: string;
                            }[] = Array.isArray(cardInsight.topScores)
                              ? cardInsight.topScores
                              : [];

                            return (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="relative z-10 rounded-2xl border border-white/15 bg-black/45 backdrop-blur-xs px-3 sm:px-3.5 py-2.5 flex flex-col gap-2 tabular-nums"
                              >
                                {hasPcts && (
                                  <div className="flex flex-col gap-1">
                                    <div className="flex items-center justify-between gap-1 text-[10.5px] sm:text-[11.5px] font-black">
                                      <span className="text-[#34d399] truncate max-w-[38%]">
                                        {homeCompact.text} %{cardInsight.homePct}
                                      </span>
                                      <span className="text-amber-300 shrink-0">
                                        Ber %{cardInsight.drawPct}
                                      </span>
                                      <span className="text-sky-300 truncate max-w-[38%] text-right">
                                        %{cardInsight.awayPct} {awayCompact.text}
                                      </span>
                                    </div>

                                    <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden flex gap-[2px]">
                                      <div
                                        style={{ width: `${cardInsight.homePct}%` }}
                                        className="h-full bg-[#10b981] rounded-l-full"
                                      />
                                      <div
                                        style={{ width: `${cardInsight.drawPct}%` }}
                                        className="h-full bg-amber-400"
                                      />
                                      <div
                                        style={{ width: `${cardInsight.awayPct}%` }}
                                        className="h-full bg-sky-400 rounded-r-full"
                                      />
                                    </div>
                                  </div>
                                )}

                                {topScores.length > 0 && (
                                  <div className="pt-1 border-t border-white/10 flex flex-wrap items-center justify-between gap-1.5">
                                    <span className="text-[10px] sm:text-[10.5px] font-extrabold text-slate-300">
                                      {canEdit
                                        ? '🎯 Olası Skorlar (Dokun → Seç):'
                                        : '🎯 En Olası Skorlar:'}
                                    </span>

                                    <div className="flex flex-wrap items-center gap-1">
                                      {topScores.map((sc) => {
                                        const isPicked = mySaved === sc.score;
                                        const isRealHit =
                                          hasRealScore &&
                                          `${st.hScore}-${st.aScore}` === sc.score;
                                        return (
                                          <button
                                            key={`cs-chip-${sc.score}`}
                                            type="button"
                                            disabled={!canEdit}
                                            onClick={() => {
                                              if (canEdit) {
                                                handleDirectScorePick(
                                                  m.week_num,
                                                  m.id,
                                                  sc.score
                                                );
                                              }
                                            }}
                                            className={`px-2 py-0.5 rounded-lg border text-[10.5px] sm:text-[11px] font-black inline-flex items-center gap-1 transition-all ${
                                              isRealHit
                                                ? 'bg-amber-400 text-slate-950 border-amber-200 shadow'
                                                : isPicked
                                                ? 'bg-[#00985f] text-white border-[#4ade80] shadow'
                                                : canEdit
                                                ? 'bg-white/10 hover:bg-white/20 text-white border-white/20 cursor-pointer active:scale-95'
                                                : 'bg-white/10 text-slate-200 border-white/15 cursor-default'
                                            }`}
                                          >
                                            <span>{sc.score}</span>
                                            <span className="text-[9.5px] opacity-80">
                                              %{sc.pct}
                                            </span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          {/* 5) ALTTA ORTALI GERİ SAYIM KUTUSU */}
                          <div className="relative z-10 flex justify-center">
                            {classicCountdown ? (
                              <div className="px-5 py-2 rounded-xl bg-black/55 border border-white/15 text-sky-300 text-xs sm:text-[13px] font-mono font-extrabold tracking-wider tabular-nums shadow-inner backdrop-blur-xs">
                                {classicCountdown}
                              </div>
                            ) : (
                              <div
                                className={`px-4 py-1.5 rounded-xl border text-xs font-extrabold tabular-nums backdrop-blur-xs ${
                                  isExactHit
                                    ? 'bg-[#00985f]/30 border-[#26d07c]/65 text-[#4ade80]'
                                    : 'bg-black/55 border-white/15 text-slate-200'
                                }`}
                              >
                                {isExactHit
                                  ? '🎯 Tam İsabet'
                                  : st.isFin
                                  ? 'Müsabaka Tamamlandı'
                                  : '🔒 Tahmin Girişi Kilitli'}
                              </div>
                            )}
                          </div>

                          {/* 6) EN ALT ÇİZGİ: OTOMATİK MÜHÜRLÜ • KOTA: X/6  |  MAÇ İNFOSU + FIFA / TFF MAÇI */}
                          <div className="relative z-10 pt-2.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold tabular-nums">
                            <div>
                              {savingPredKey === predKey ? (
                                <span className="text-amber-300">⏳ Kaydediliyor...</span>
                              ) : mySaved ? (
                                <span
                                  className={
                                    quotaUsed >= 6 ? 'text-amber-300' : 'text-[#34d399]'
                                  }
                                >
                                  ✓ Otomatik Mühürlü • Kota: {quotaUsed}/6
                                </span>
                              ) : (
                                <span className="text-slate-300/80">Skor girilmedi</span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 ml-auto">
                              {canOpenPredRealInfo && (
                                <button
                                  type="button"
                                  onClick={triggerPredRealInfo}
                                  className="px-3 py-1 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/55 text-[#4ade80] text-[10.5px] font-black cursor-pointer transition-colors"
                                >
                                  📊 Maç İnfosu
                                </button>
                              )}
                              <span
                                className={`px-2.5 py-1 rounded-full text-[10px] font-black tracking-wide border inline-flex items-center gap-1.5 ${poolPillCls}`}
                              >
                                {isTff ? (
                                  <>
                                    <TffBadgeIcon className="w-3.5 h-4" />
                                    <span>TFF MAÇI</span>
                                  </>
                                ) : (
                                  <>
                                    <FifaBadgeIcon className="w-4 h-2" />
                                    <span>FIFA MAÇI</span>
                                  </>
                                )}
                              </span>
                              <button
                                type="button"
                                onClick={closeThisCard}
                                className="px-2.5 py-1 rounded-full bg-black/45 hover:bg-black/70 border border-white/15 text-[10.5px] font-extrabold text-slate-100 cursor-pointer"
                              >
                                Küçült ▲
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ----------------------------------------------------------- */}
              {/* ALT SEKME 3: PUANLAR (GENEL / KÜMÜLATİF | ÖZET | ARŞİV)      */}
              {/* ----------------------------------------------------------- */}
              {bottomTab === 'PUANLAR' && (() => {
                const activeRows =
                  standingsScope === 'KUMULATIF'
                    ? cumulativeArchiveStandings
                    : standingsScope === 'HAFTALIK'
                    ? weeklyArchiveStandings
                    : overallStandings;

                const showPredRateCols =
                  standingsScope === 'GENEL' &&
                  categoryTab === 'SKOR' &&
                  skorSubTab === 'M';

                const isWaitingWeekData =
                  standingsScope === 'HAFTALIK' &&
                  archiveLoading &&
                  allFinOfficialRows.length === 0 &&
                  activeRows.length === 0;

                const rightColHeaderLabel =
                  categoryTab === 'DFO'
                    ? 'D'
                    : categoryTab === 'TFF'
                    ? 'T'
                    : categoryTab === 'SKOR'
                    ? skorSubTab === 'DFO'
                      ? 'D'
                      : skorSubTab === 'TFF'
                      ? 'T'
                      : 'S'
                    : 'M';

                const hasLiveInScope =
                  standingsScope === 'GENEL'
                    ? totalLiveCountNow > 0
                    : standingsScope === 'HAFTALIK'
                    ? bulletinMatches.some(
                        (m) => m.week_num === archiveWeek && getMatchState(m).isLive
                      )
                    : bulletinMatches.some(
                        (m) => m.week_num <= archiveWeek && getMatchState(m).isLive
                      );

                // MAÇ ARŞİVİ KARTLARINI HAZIRLA
                const archiveCardsComputed =
                  standingsScope === 'ARSIV'
                    ? archiveFullCards.map((raw: any) => {
                        const mIdx = Number(raw.match_index || 0);
                        const wNum = Number(raw.week_num || archiveWeek);
                        const uidStr = String(getUniqueMatchId(wNum, mIdx));
                        const lv = liveMap[uidStr];
                        const offMem = officialMatchMap[uidStr];

                        const homeTeam = String(raw.home_team || '').trim();
                        const awayTeam = String(raw.away_team || '').trim();
                        const cat = String(raw.category || '').trim();
                        const mDate = String(raw.match_date || '').trim();
                        const mTime = String(raw.match_time || '').trim();
                        const isTff = isStrictTffMatch(
                          cat,
                          homeTeam,
                          awayTeam,
                          raw.pool_type || offMem?.pool_type
                        );

                        const rawOffStatus = String(
                          offMem?.status || raw.status || ''
                        ).toUpperCase();
                        const liveStatus = String(lv?.status || '').toUpperCase();

                        let cardStatus: 'LIVE' | 'FINISHED' | 'POSTPONED' | 'UPCOMING' =
                          'UPCOMING';
                        let statusText = mTime || 'Başlamadı';
                        let hScore = '-';
                        let aScore = '-';

                        if (
                          rawOffStatus === 'POSTPONED' ||
                          ['POSTPONED', 'PST', 'ERT', 'CANC'].includes(liveStatus)
                        ) {
                          cardStatus = 'POSTPONED';
                          statusText = 'ERT';
                        } else if (
                          ['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'BT'].includes(liveStatus) &&
                          rawOffStatus !== 'FINISHED'
                        ) {
                          cardStatus = 'LIVE';
                          statusText =
                            liveStatus === 'HT'
                              ? 'DEVRE'
                              : lv?.elapsed
                              ? `CANLI • ${lv.elapsed}'`
                              : 'CANLI';
                          hScore = String(lv?.home_score ?? '0');
                          aScore = String(lv?.away_score ?? '0');
                        } else if (
                          rawOffStatus === 'FINISHED' ||
                          ['FT', 'FINISHED', 'AET', 'PEN', 'WAITING_APPROVAL'].includes(
                            liveStatus
                          )
                        ) {
                          cardStatus = 'FINISHED';
                          statusText = 'MS';
                          const candH = offMem?.home_score ?? raw.home_score ?? lv?.home_score;
                          const candA = offMem?.away_score ?? raw.away_score ?? lv?.away_score;
                          hScore =
                            candH !== null && candH !== undefined && String(candH) !== ''
                              ? String(candH)
                              : '-';
                          aScore =
                            candA !== null && candA !== undefined && String(candA) !== ''
                              ? String(candA)
                              : '-';
                        }

                        let winnerIds: string[] = [];
                        let pts = 0;
                        const sealedWinners = Array.isArray(offMem?.winner_ids)
                          ? offMem.winner_ids
                          : Array.isArray(raw.winner_ids)
                          ? raw.winner_ids
                          : null;

                        if (cardStatus === 'FINISHED' && sealedWinners && sealedWinners.length > 0) {
                          winnerIds = sealedWinners
                            .map((x: any) => String(x).trim())
                            .filter((id: string) => id && !EXCLUDED_IDS.has(id));
                          const rawPts = Number(
                            offMem?.points_awarded ?? raw.points_awarded ?? 0
                          );
                          pts = rawPts > 0 ? rawPts : calcMatchPts(winnerIds.length);
                        } else if (
                          (cardStatus === 'LIVE' || cardStatus === 'FINISHED') &&
                          hScore !== '-' &&
                          aScore !== '-'
                        ) {
                          const targetSc = `${hScore}-${aScore}`;
                          winnerIds = Object.keys(accountsMap).filter(
                            (pid) =>
                              !EXCLUDED_IDS.has(pid) &&
                              predictionsMap[`${pid}-${wNum}-${mIdx}`] === targetSc
                          );
                          pts = calcMatchPts(winnerIds.length);
                        }

                        const winners = winnerIds
                          .map((uid) => {
                            const sumFallback = summaryRows.find(
                              (s) => String(s.user_id) === uid
                            );
                            return {
                              id: uid,
                              rawName:
                                accountsMap[uid]?.name || sumFallback?.oyuncu_adi || uid,
                              favTeam: accountsMap[uid]?.favTeam || ''
                            };
                          })
                          .sort((a, b) => a.rawName.localeCompare(b.rawName, 'tr'));

                        const rawApiId = lv?.api_match_id ?? raw.api_match_id;
                        const apiMatchId =
                          rawApiId && !String(rawApiId).startsWith('manuel-')
                            ? Number(rawApiId)
                            : 0;

                        return {
                          uidStr,
                          week_num: wNum,
                          match_index: mIdx,
                          category: cat,
                          pool_type: isTff ? ('TFF' as const) : ('DFO' as const),
                          date: mDate,
                          time: mTime,
                          homeTeam,
                          awayTeam,
                          hScore,
                          aScore,
                          cardStatus,
                          statusText,
                          winners,
                          pts,
                          apiMatchId
                        };
                      })
                    : [];

                const filteredArchiveCards =
                  archivePoolFilter === 'ALL'
                    ? archiveCardsComputed
                    : archiveCardsComputed.filter((c) => c.pool_type === archivePoolFilter);

                // =========================================================================
                // ETML 13 TURNUVA & UEFA KLASMAN MOTORU (CANLI +C VE HAFTA KAPSAMI DAHİL)
                // =========================================================================
                const bulLookupByKey: Record<string, BulletinMatch> = {};
                bulletinMatches.forEach((bm) => {
                  bulLookupByKey[`${Number(bm.week_num)}-${Number(bm.id)}`] = bm;
                });

                const settledOfficialByKey = new Map<string, any>();
                allFinOfficialRows.forEach((r: any) => {
                  const wk = Number(r.week_num || 0);
                  const idx = Number(r.match_index || (Number(r.id || 0) % 100));
                  if (wk > 0 && idx > 0) {
                    settledOfficialByKey.set(`${wk}-${idx}`, {
                      ...r,
                      week_num: wk,
                      match_index: idx
                    });
                  }
                });
                Object.values(officialMatchMap).forEach((r: any) => {
                  if (r?.status === 'FINISHED') {
                    const wk = Number(r.week_num || Math.floor(Number(r.id || 0) / 100));
                    const idx = Number(r.match_index || (Number(r.id || 0) % 100));
                    if (wk > 0 && idx > 0) {
                      const prev = settledOfficialByKey.get(`${wk}-${idx}`) || {};
                      settledOfficialByKey.set(`${wk}-${idx}`, {
                        ...prev,
                        ...r,
                        week_num: wk,
                        match_index: idx
                      });
                    }
                  }
                });

                const matchInCurrentScope = (wk: number) => {
                  if (standingsScope === 'HAFTALIK') return wk === archiveWeek;
                  if (standingsScope === 'KUMULATIF') return wk <= archiveWeek;
                  return true;
                };

                const fullSeasonMatchCounts: Record<string, number> = {
                  UEFA_MASTER: 0,
                  UCL: 0,
                  UEL: 0,
                  UECL: 0,
                  UNL: 0,
                  SUPERLIG: 0,
                  TFF1LIG: 0,
                  ZTK: 0,
                  EPL: 0,
                  LALIGA: 0,
                  SERIEA: 0,
                  BUNDESLIGA: 0,
                  LIGUE1: 0
                };

                type MiniVipBucket = { pts: number; skor: number; solo12: number };
                const fullSeasonPerLeagueStats: Record<string, Record<string, MiniVipBucket>> = {};
                Object.keys(fullSeasonMatchCounts).forEach((k) => {
                  fullSeasonPerLeagueStats[k] = {};
                });

                interface VipStandingRow {
                  id: string;
                  rawName: string;
                  favTeam: string;
                  displayRank: number;
                  lgPts: number;
                  lgSkor: number;
                  solo12Count: number;
                  uclPts: number;
                  uelPts: number;
                  ueclPts: number;
                  unlPts: number;
                  liveAddPts: number;
                  liveAddSkor: number;
                }

                const isSingleTournamentActive = Boolean(
                  selectedVipLeague &&
                    selectedVipLeague !== 'ALL_LEADERS' &&
                    selectedVipLeague !== 'BONUS_ONLY'
                );
                const activeVipMeta = isSingleTournamentActive
                  ? VIP_LEAGUES_META.find((x) => x.key === selectedVipLeague) || VIP_LEAGUES_META[0]
                  : null;

                const vipStatsMap: Record<string, VipStandingRow> = {};
                Object.keys(accountsMap).forEach((uid) => {
                  if (EXCLUDED_IDS.has(uid)) return;
                  vipStatsMap[uid] = {
                    id: uid,
                    rawName: accountsMap[uid]?.name || uid,
                    favTeam: accountsMap[uid]?.favTeam || '',
                    displayRank: 0,
                    lgPts: 0,
                    lgSkor: 0,
                    solo12Count: 0,
                    uclPts: 0,
                    uelPts: 0,
                    ueclPts: 0,
                    unlPts: 0,
                    liveAddPts: 0,
                    liveAddSkor: 0
                  };
                });

                const ensureVipPlayer = (uid: string) => {
                  if (!uid || EXCLUDED_IDS.has(uid)) return null;
                  if (!vipStatsMap[uid]) {
                    const sumFb = summaryRows.find((s) => String(s.user_id) === uid);
                    vipStatsMap[uid] = {
                      id: uid,
                      rawName: accountsMap[uid]?.name || sumFb?.oyuncu_adi || uid,
                      favTeam: accountsMap[uid]?.favTeam || '',
                      displayRank: 0,
                      lgPts: 0,
                      lgSkor: 0,
                      solo12Count: 0,
                      uclPts: 0,
                      uelPts: 0,
                      ueclPts: 0,
                      unlPts: 0,
                      liveAddPts: 0,
                      liveAddSkor: 0
                    };
                  }
                  return vipStatsMap[uid];
                };

                const vipArchiveCards: Array<{
                  uidStr: string;
                  week_num: number;
                  match_index: number;
                  category: string;
                  detectedKey: BaseVipLeagueKey;
                  pool_type: 'TFF' | 'DFO';
                  date: string;
                  time: string;
                  homeTeam: string;
                  awayTeam: string;
                  hScore: string;
                  aScore: string;
                  cardStatus: 'LIVE' | 'FINISHED';
                  statusText: string;
                  winners: Array<{ id: string; rawName: string; favTeam: string }>;
                  pts: number;
                  apiMatchId: number;
                }> = [];

                let hasLiveInSelectedVip = false;

                // 1) TESCİLLİ BİTMİŞ RESMİ MAÇLARI TARA (ŞL + AL + KL + UL -> UEFA MASTER)
                settledOfficialByKey.forEach((m, mKey) => {
                  const wk = Number(m.week_num || 0);
                  const idx = Number(m.match_index || 0);
                  const bul = bulLookupByKey[mKey];

                  const homeTeam = String(m.home_team || bul?.homeTeam || '').trim();
                  const awayTeam = String(m.away_team || bul?.awayTeam || '').trim();
                  const effCat = String(
                    (m.category && m.category !== 'GENEL' ? m.category : '') ||
                      bul?.category ||
                      m.category ||
                      ''
                  ).trim();

                  const det = classifyVipLeagueMatch(effCat, homeTeam, awayTeam, m.pool_type);
                  if (!det) return;

                  const isUefaComp =
                    det === 'UCL' || det === 'UEL' || det === 'UECL' || det === 'UNL';
                  fullSeasonMatchCounts[det] = (fullSeasonMatchCounts[det] || 0) + 1;
                  if (isUefaComp) fullSeasonMatchCounts.UEFA_MASTER += 1;

                  const cleanWinners: string[] = (m.winner_ids || [])
                    .map((x: any) => String(x).trim())
                    .filter((id: string) => id && !EXCLUDED_IDS.has(id));
                  const pts =
                    m.points_awarded !== null &&
                    m.points_awarded !== undefined &&
                    Number(m.points_awarded) > 0
                      ? Number(m.points_awarded)
                      : calcMatchPts(cleanWinners.length);

                  // Tüm Liderler vitrini için tüm sezon birikimi
                  cleanWinners.forEach((uid) => {
                    const addFull = (bKey: string) => {
                      if (!fullSeasonPerLeagueStats[bKey][uid]) {
                        fullSeasonPerLeagueStats[bKey][uid] = { pts: 0, skor: 0, solo12: 0 };
                      }
                      fullSeasonPerLeagueStats[bKey][uid].pts += pts;
                      fullSeasonPerLeagueStats[bKey][uid].skor += 1;
                      if (pts === 12) fullSeasonPerLeagueStats[bKey][uid].solo12 += 1;
                    };
                    addFull(det);
                    if (isUefaComp) addFull('UEFA_MASTER');
                  });

                  if (!isSingleTournamentActive || !matchInCurrentScope(wk)) return;
                  const matchesActiveVip =
                    selectedVipLeague === 'UEFA_MASTER' ? isUefaComp : det === selectedVipLeague;
                  if (!matchesActiveVip) return;

                  cleanWinners.forEach((uid) => {
                    const row = ensureVipPlayer(uid);
                    if (!row) return;
                    row.lgPts += pts;
                    row.lgSkor += 1;
                    if (pts === 12) row.solo12Count += 1;
                    if (det === 'UCL') row.uclPts += pts;
                    if (det === 'UEL') row.uelPts += pts;
                    if (det === 'UECL') row.ueclPts += pts;
                    if (det === 'UNL') row.unlPts += pts;
                  });

                  const uidStr = String(getUniqueMatchId(wk, idx));
                  const lv = liveMap[uidStr];
                  const rawApi = lv?.api_match_id || bul?.apiMatchId || 0;
                  const apiMatchId =
                    rawApi && !String(rawApi).startsWith('manuel-') ? Number(rawApi) : 0;
                  const isTff = isStrictTffMatch(effCat, homeTeam, awayTeam, m.pool_type);

                  vipArchiveCards.push({
                    uidStr,
                    week_num: wk,
                    match_index: idx,
                    category: effCat || VIP_DEFAULT_LEAGUE_TITLE[det],
                    detectedKey: det,
                    pool_type: isTff ? 'TFF' : 'DFO',
                    date: String(m.match_date || bul?.date || '').trim(),
                    time: String(m.match_time || bul?.time || '').trim(),
                    homeTeam,
                    awayTeam,
                    hScore:
                      m.home_score !== null && m.home_score !== undefined
                        ? String(m.home_score)
                        : '-',
                    aScore:
                      m.away_score !== null && m.away_score !== undefined
                        ? String(m.away_score)
                        : '-',
                    cardStatus: 'FINISHED',
                    statusText: 'MS',
                    winners: cleanWinners
                      .map((uid) => {
                        const p = ensureVipPlayer(uid);
                        return {
                          id: uid,
                          rawName: p?.rawName || uid,
                          favTeam: p?.favTeam || ''
                        };
                      })
                      .sort((a, b) => a.rawName.localeCompare(b.rawName, 'tr')),
                    pts,
                    apiMatchId
                  });
                });

                // 2) CANLI OYNANAN (VEYA YENİ BİTMİŞ HENÜZ MÜHÜRLENMEMİŞ) MAÇLARI EKLE
                bulletinMatches.forEach((bm) => {
                  const mKey = `${Number(bm.week_num)}-${Number(bm.id)}`;
                  if (settledOfficialByKey.has(mKey)) return;

                  const st = getMatchState(bm);
                  if ((!st.isLive && !st.isFin) || st.hScore === '-' || st.aScore === '-') return;

                  const det = classifyVipLeagueMatch(
                    bm.category,
                    bm.homeTeam,
                    bm.awayTeam,
                    st.off?.pool_type
                  );
                  if (!det) return;
                  const isUefaComp =
                    det === 'UCL' || det === 'UEL' || det === 'UECL' || det === 'UNL';

                  const targetScore = `${st.hScore}-${st.aScore}`;
                  const liveWinnerIds = Object.keys(accountsMap).filter(
                    (uid) =>
                      !EXCLUDED_IDS.has(uid) &&
                      predictionsMap[`${uid}-${bm.week_num}-${bm.id}`] === targetScore
                  );
                  const pts = calcMatchPts(liveWinnerIds.length);

                  if (st.isFin) {
                    fullSeasonMatchCounts[det] = (fullSeasonMatchCounts[det] || 0) + 1;
                    if (isUefaComp) fullSeasonMatchCounts.UEFA_MASTER += 1;
                    liveWinnerIds.forEach((uid) => {
                      const addFull = (bKey: string) => {
                        if (!fullSeasonPerLeagueStats[bKey][uid]) {
                          fullSeasonPerLeagueStats[bKey][uid] = { pts: 0, skor: 0, solo12: 0 };
                        }
                        fullSeasonPerLeagueStats[bKey][uid].pts += pts;
                        fullSeasonPerLeagueStats[bKey][uid].skor += 1;
                      };
                      addFull(det);
                      if (isUefaComp) addFull('UEFA_MASTER');
                    });
                  }

                  if (!isSingleTournamentActive || !matchInCurrentScope(Number(bm.week_num))) return;
                  const matchesActiveVip =
                    selectedVipLeague === 'UEFA_MASTER' ? isUefaComp : det === selectedVipLeague;
                  if (!matchesActiveVip) return;

                  if (st.isLive) hasLiveInSelectedVip = true;

                  liveWinnerIds.forEach((uid) => {
                    const row = ensureVipPlayer(uid);
                    if (!row) return;
                    row.lgPts += pts;
                    row.lgSkor += 1;
                    if (pts === 12) row.solo12Count += 1;
                    if (det === 'UCL') row.uclPts += pts;
                    if (det === 'UEL') row.uelPts += pts;
                    if (det === 'UECL') row.ueclPts += pts;
                    if (det === 'UNL') row.unlPts += pts;
                    if (st.isLive) {
                      row.liveAddPts += pts;
                      row.liveAddSkor += 1;
                    }
                  });

                  const isTff = isStrictTffMatch(
                    bm.category,
                    bm.homeTeam,
                    bm.awayTeam,
                    st.off?.pool_type
                  );
                  vipArchiveCards.push({
                    uidStr: st.uidStr,
                    week_num: Number(bm.week_num),
                    match_index: Number(bm.id),
                    category: bm.category || VIP_DEFAULT_LEAGUE_TITLE[det],
                    detectedKey: det,
                    pool_type: isTff ? 'TFF' : 'DFO',
                    date: bm.date,
                    time: bm.time,
                    homeTeam: bm.homeTeam,
                    awayTeam: bm.awayTeam,
                    hScore: st.hScore,
                    aScore: st.aScore,
                    cardStatus: st.isLive ? 'LIVE' : 'FINISHED',
                    statusText: st.isLive
                      ? st.isHT
                        ? 'DEVRE'
                        : `CANLI • ${st.minuteText || '1'}'`
                      : 'MS',
                    winners: liveWinnerIds
                      .map((uid) => ({
                        id: uid,
                        rawName: accountsMap[uid]?.name || uid,
                        favTeam: accountsMap[uid]?.favTeam || ''
                      }))
                      .sort((a, b) => a.rawName.localeCompare(b.rawName, 'tr')),
                    pts,
                    apiMatchId: st.apiMatchId
                  });
                });

                vipArchiveCards.sort(
                  (a, b) => b.week_num - a.week_num || b.match_index - a.match_index
                );

                const sortedVipStandings: VipStandingRow[] = isSingleTournamentActive
                  ? Object.values(vipStatsMap)
                      .filter((r) =>
                        standingsScope === 'HAFTALIK' ? r.lgPts > 0 || r.lgSkor > 0 : true
                      )
                      .sort((a, b) => {
                        if (vipSortBy === 'SKOR') {
                          return (
                            b.lgSkor - a.lgSkor ||
                            b.lgPts - a.lgPts ||
                            b.solo12Count - a.solo12Count ||
                            a.rawName.localeCompare(b.rawName, 'tr')
                          );
                        }
                        return (
                          b.lgPts - a.lgPts ||
                          b.lgSkor - a.lgSkor ||
                          b.solo12Count - a.solo12Count ||
                          a.rawName.localeCompare(b.rawName, 'tr')
                        );
                      })
                      .map((r, idx) => ({ ...r, displayRank: idx + 1 }))
                  : [];

                const bonusOnlyStandings =
                  selectedVipLeague === 'BONUS_ONLY'
                    ? [...activeRows]
                        .filter((r: any) => Number(r.bonus || 0) > 0)
                        .sort(
                          (a: any, b: any) =>
                            Number(b.bonus || 0) - Number(a.bonus || 0) ||
                            Number(b.master || 0) - Number(a.master || 0) ||
                            String(a.rawName || '').localeCompare(String(b.rawName || ''), 'tr')
                        )
                        .map((r: any, i: number) => ({ ...r, displayRank: i + 1 }))
                    : [];

                const effectiveLiveColVisible = isSingleTournamentActive
                  ? hasLiveInSelectedVip
                  : selectedVipLeague === 'BONUS_ONLY'
                  ? false
                  : hasLiveInScope;

                // SABİT KİLİTLİ SÜTUN ŞABLONU: OKLARA BASILDIĞINDA HİÇBİR ELEMAN 1 PİKSEL BİLE KIPIRDAMAZ!
                const isUefaMasterSelected = selectedVipLeague === 'UEFA_MASTER';

                const renderTableColGroup = () => (
                  <colgroup>
                    <col className={isUefaMasterSelected ? 'w-[20px] sm:w-[34px]' : 'w-[22px] sm:w-[34px]'} />
                    <col className="w-auto" />
                    {effectiveLiveColVisible && (
                      <col className={isUefaMasterSelected ? 'w-[22px] sm:w-[32px]' : 'w-[24px] sm:w-[35px]'} />
                    )}
                    {isUefaMasterSelected && <col className="w-[21px] sm:w-[32px]" />}
                    <col className={isUefaMasterSelected ? 'w-[21px] sm:w-[32px]' : 'w-[27px] sm:w-[40px]'} />
                    <col className={isUefaMasterSelected ? 'w-[21px] sm:w-[32px]' : 'w-[24px] sm:w-[38px]'} />
                    <col className={isUefaMasterSelected ? 'w-[21px] sm:w-[32px]' : 'w-[26px] sm:w-[40px]'} />
                    <col className={isUefaMasterSelected ? 'w-[22px] sm:w-[34px]' : 'w-[25px] sm:w-[40px]'} />
                    <col className={isUefaMasterSelected ? 'w-[31px] sm:w-[42px]' : 'w-[35px] sm:w-[50px]'} />
                  </colgroup>
                );

                // SAĞ-SOL OKLA DÖNEN ANA KLASMAN SIRASI (DFO -> FIFA OLARAK ADLANDIRILIR)
                const carouselSteps: {
                  cat: ScoreCategoryTab;
                  sub: 'M' | 'DFO' | 'TFF';
                  label: string;
                }[] = [
                  { cat: 'MASTER', sub: 'M', label: 'MASTER' },
                  { cat: 'DFO', sub: 'M', label: 'FIFA' },
                  { cat: 'TFF', sub: 'M', label: 'TFF' },
                  { cat: 'SKOR', sub: 'M', label: 'SKOR' },
                  { cat: 'SKOR', sub: 'TFF', label: 'TFF SKOR' },
                  { cat: 'SKOR', sub: 'DFO', label: 'FIFA SKOR' }
                ];

                const activeStepIdx = Math.max(
                  0,
                  carouselSteps.findIndex((s) =>
                    s.cat === 'SKOR'
                      ? categoryTab === 'SKOR' && skorSubTab === s.sub
                      : categoryTab === s.cat
                  )
                );
                const currentStep = carouselSteps[activeStepIdx] || carouselSteps[0];

                const cycleStandingsCategory = (dir: -1 | 1) => {
                  if (isSingleTournamentActive) {
                    const curVIdx = Math.max(
                      0,
                      VIP_LEAGUES_META.findIndex((x) => x.key === selectedVipLeague)
                    );
                    const nextVIdx =
                      (curVIdx + dir + VIP_LEAGUES_META.length) % VIP_LEAGUES_META.length;
                    const nextMeta = VIP_LEAGUES_META[nextVIdx];
                    setSelectedVipLeague(nextMeta.key);
                    setUefaMasterCardFilter('ALL');
                    if (nextMeta.group === 'UEFA') triggerUefaAnthem(nextMeta.key);
                    else stopUefaAnthem();
                    return;
                  }
                  if (selectedVipLeague === 'BONUS_ONLY') {
                    setSelectedVipLeague(null);
                    setCategoryTab('MASTER');
                    return;
                  }
                  const nextIdx =
                    (activeStepIdx + dir + carouselSteps.length) % carouselSteps.length;
                  const target = carouselSteps[nextIdx];
                  setCategoryTab(target.cat);
                  setSkorSubTab(target.sub);
                };

                const renderVipMiniIcon = (
                  vKey: Exclude<VipLeagueKey, 'ALL_LEADERS' | 'BONUS_ONLY'>,
                  sizeCls = 'w-[18px] h-[18px] sm:w-[21px] sm:h-[21px]',
                  darkBg = !isLight
                ) => {
                  if (vKey === 'UEFA_MASTER') {
                    return <UefaOfficialLogo className={sizeCls} />;
                  }
                  const meta = VIP_LEAGUES_META.find((m) => m.key === vKey);
                  return (
                    <AdaptiveLeagueLogo
                      category={meta?.logoCategory || vKey}
                      forDarkBg={darkBg}
                      className={`${sizeCls} object-contain shrink-0`}
                    />
                  );
                };

                const tableHeaderBarCls = isLight
                  ? 'bg-[#e2e6ee] border-[#c3cad6] text-[#0f172a]'
                  : isClassicEtml
                  ? 'bg-[#050c1d] border-[#1e293b] text-[#e0f2fe] shadow-[0_4px_12px_rgba(0,0,0,0.45)]'
                  : visualMode === 'ebook-dark'
                  ? 'bg-[#1b1e24] border-[#2e333d] text-white'
                  : 'bg-[#262930] border-[#373b45] text-white';

                const activeRightHeaderCellCls = isLight
                  ? 'bg-[#d3dae6] text-[#0f172a]'
                  : isClassicEtml
                  ? 'bg-gradient-to-b from-[#15368a] to-[#0e2460] border-l border-[#60a5fa]/50 text-white shadow-[inset_0_0_12px_rgba(37,99,235,0.45)]'
                  : 'bg-white/10 text-white';

                const leftSelectorFrameCls = isLight
                  ? 'bg-[#ffffff] border-[#b8c2d1] text-[#0f172a] shadow-xs'
                  : isClassicEtml
                  ? 'bg-[#071126] border-[#60a5fa]/40 text-white shadow-[0_0_12px_rgba(37,99,235,0.25)]'
                  : 'bg-black/35 border-white/15 text-white shadow-inner';

                const arrowBtnCls = isLight
                  ? 'bg-[#e6ebf2] hover:bg-[#d5dde9] text-[#0f172a]'
                  : isClassicEtml
                  ? 'bg-[#102a6b] hover:bg-[#15368a] text-sky-200'
                  : 'bg-white/10 hover:bg-white/20 text-white';

                const stickyBackdropCls = isLight
                  ? 'bg-[#f1f3f6]'
                  : isClassicEtml
                  ? 'bg-[#040917]'
                  : visualMode === 'ebook-dark'
                  ? 'bg-[#000000]'
                  : 'bg-[#0f0f0f]';

                const uefaMetaList = VIP_LEAGUES_META.filter((x) => x.group === 'UEFA');
                const domesticMetaList = VIP_LEAGUES_META.filter((x) => x.group === 'DOMESTIC');

                return (
                  <>
                    {/* ===================================================================== */}
                    {/* KURUMSAL 3'LÜ ÜST KLASMAN BARI + SİYAH LAYER TAM EKRAN SEÇİM PERDESİ  */}
                    {/* ===================================================================== */}
                    {standingsScope !== 'ARSIV' && (
                      <>
                        <div
                          className={`rounded-2xl border ${ui.cardBg} p-1.5 sm:p-2 flex flex-col gap-2 shadow-xs`}
                        >
                          {/* 3 SABİT ANA SEKME: MASTER KLASMAN | TURNUVA & UEFA | TÜM LİDERLER */}
                          <div className="grid grid-cols-3 gap-1.5">
                            {/* 1) MASTER KLASMAN (HER YERDEN TEK TIKLA ANA TABLOYA DÖNER) */}
                            <button
                              type="button"
                              onClick={() => {
                                stopUefaAnthem();
                                setSelectedVipLeague(null);
                                setVipSubView('STANDINGS');
                                setCameFromAllLeaders(false);
                                setIsVipPickerOpen(false);
                              }}
                              className={`h-[36px] sm:h-[38px] px-2 rounded-xl border text-[11px] sm:text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                selectedVipLeague === null || selectedVipLeague === 'BONUS_ONLY'
                                  ? 'bg-[#00985f] text-white border-[#00985f] shadow-xs'
                                  : ui.pillIdle
                              }`}
                            >
                              <MasterLaurelIcon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                              <span className="truncate">Master</span>
                            </button>

                            {/* 2) TURNUVA & UEFA (SİYAH LAYER TAM EKRAN PERDEYİ AÇAR) */}
                            <button
                              type="button"
                              onClick={() => setIsVipPickerOpen(true)}
                              className={`h-[36px] sm:h-[38px] px-2 rounded-xl border text-[11px] sm:text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                isSingleTournamentActive && activeVipMeta
                                  ? activeVipMeta.activeChipCls
                                  : ui.pillIdle
                              }`}
                            >
                              {isSingleTournamentActive && activeVipMeta ? (
                                <>
                                  {renderVipMiniIcon(
                                    activeVipMeta.key,
                                    'w-4 h-4',
                                    !activeVipMeta.activeChipCls.includes('text-slate-950')
                                  )}
                                  <span className="truncate">{activeVipMeta.shortLabel}</span>
                                </>
                              ) : (
                                <>
                                  {renderVipMiniIcon('UEFA_MASTER', 'w-4 h-4', !isLight)}
                                  <span className="truncate">Ligler &amp; UEFA</span>
                                </>
                              )}
                              <span className="text-[9.5px] opacity-80 shrink-0">▼</span>
                            </button>

                            {/* 3) TÜM LİDERLER (20 KLASMAN & ÖDÜL FORMALARI) */}
                            <button
                              type="button"
                              onClick={() => {
                                stopUefaAnthem();
                                setIsVipPickerOpen(false);
                                setCameFromAllLeaders(false);
                                setSelectedVipLeague((prev) =>
                                  prev === 'ALL_LEADERS' ? null : 'ALL_LEADERS'
                                );
                              }}
                              className={`h-[36px] sm:h-[38px] px-2 rounded-xl border text-[11px] sm:text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                                selectedVipLeague === 'ALL_LEADERS'
                                  ? 'bg-[#00985f] text-white border-[#00985f] shadow-xs'
                                  : ui.pillIdle
                              }`}
                            >
                              <span className="shrink-0">🏆</span>
                              <span className="truncate">Tüm Liderler</span>
                            </button>
                          </div>

                          {/* BİR TURNUVA SEÇİLİYSE ALTINDA SADE TABLO | MAÇLAR ŞERİDİ */}
                          {isSingleTournamentActive && activeVipMeta && (
                            <div
                              className={`pt-1.5 border-t ${ui.divider} flex items-center justify-between gap-2`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                {cameFromAllLeaders ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      stopUefaAnthem();
                                      setCameFromAllLeaders(false);
                                      setSelectedVipLeague('ALL_LEADERS');
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[10.5px] font-black whitespace-nowrap cursor-pointer"
                                  >
                                    ← Tüm Liderler
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      stopUefaAnthem();
                                      setSelectedVipLeague(null);
                                      setVipSubView('STANDINGS');
                                    }}
                                    className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-black whitespace-nowrap cursor-pointer ${ui.pillIdle}`}
                                  >
                                    ← Master Tablo
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => setIsVipPickerOpen(true)}
                                  className="text-[11px] sm:text-xs font-extrabold truncate cursor-pointer hover:underline"
                                >
                                  {activeVipMeta.fullTitle}
                                </button>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <div
                                  className={`inline-flex items-center rounded-xl p-0.5 border ${ui.divider} ${ui.subBg}`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => setVipSubView('STANDINGS')}
                                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black cursor-pointer ${
                                      vipSubView === 'STANDINGS'
                                        ? 'bg-[#00985f] text-white'
                                        : ui.muted
                                    }`}
                                  >
                                    Tablo
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setVipSubView('MATCHES')}
                                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black cursor-pointer tabular-nums ${
                                      vipSubView === 'MATCHES'
                                        ? 'bg-[#00985f] text-white'
                                        : ui.muted
                                    }`}
                                  >
                                    Maçlar ({vipArchiveCards.length})
                                  </button>
                                </div>

                                {activeVipMeta.group === 'UEFA' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = !uefaSoundEnabled;
                                      setUefaSoundEnabled(next);
                                      if (!next) stopUefaAnthem();
                                      else triggerUefaAnthem(activeVipMeta.key);
                                    }}
                                    title="UEFA Turnuva Müziği Aç / Kapat"
                                    className={`w-7 h-7 rounded-xl border ${ui.divider} ${ui.subBg} text-xs flex items-center justify-center cursor-pointer`}
                                  >
                                    {uefaSoundEnabled ? '🔊' : '🔇'}
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* SİYAH LAYER TAM EKRAN KLASMAN & TURNUVA SEÇİM PERDESİ */}
                        {isVipPickerOpen && (
                          <div
                            onClick={() => setIsVipPickerOpen(false)}
                            className="fixed inset-0 z-[290] bg-black/85 backdrop-blur-xs flex flex-col items-center justify-start p-2 sm:p-5 overflow-y-auto"
                          >
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="w-full max-w-4xl rounded-2xl border border-white/15 bg-[#121316] text-white shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden my-1 sm:my-3"
                            >
                              {/* PERDE ÜST BAŞLIK VE KAPAT BUTONU */}
                              <div className="px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#181a1f] flex items-center justify-between gap-2">
                                <div>
                                  <h3 className="text-sm sm:text-base font-black tracking-tight">
                                    Klasman &amp; Turnuva Seçimi
                                  </h3>
                                  <p className="text-[11px] text-slate-400">
                                    Seçtiğiniz klasman anında yüklenir ve perde otomatik kapanır
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => setIsVipPickerOpen(false)}
                                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-rose-600 text-white text-xs font-black flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                                >
                                  <span>✕</span>
                                  <span>Kapat</span>
                                </button>
                              </div>

                              {/* PERDE GÖVDESİ: 3 KURUMSAL BÖLÜM */}
                              <div className="p-4 sm:p-6 max-h-[78vh] overflow-y-auto space-y-5">
                                {/* 1. BÖLÜM: ANA ETML KLASMANLARI */}
                                <div className="space-y-2.5">
                                  <div className="text-xs font-black uppercase tracking-wider text-slate-400">
                                    ⭐ Ana ETML Klasmanları
                                  </div>
                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    {(
                                      [
                                        {
                                          id: 'MAIN_MASTER',
                                          title: 'Master Puan',
                                          sub: 'Genel Klasman',
                                          isActive:
                                            selectedVipLeague === null && categoryTab === 'MASTER',
                                          icon: <MasterLaurelIcon className="w-6 h-6" />,
                                          onPick: () => {
                                            stopUefaAnthem();
                                            setSelectedVipLeague(null);
                                            setCategoryTab('MASTER');
                                          }
                                        },
                                        {
                                          id: 'MAIN_FIFA',
                                          title: 'FIFA Puan',
                                          sub: 'Avrupa & Dünya',
                                          isActive:
                                            selectedVipLeague === null && categoryTab === 'DFO',
                                          icon: <FifaBadgeIcon className="w-7 h-3.5" />,
                                          onPick: () => {
                                            stopUefaAnthem();
                                            setSelectedVipLeague(null);
                                            setCategoryTab('DFO');
                                          }
                                        },
                                        {
                                          id: 'MAIN_TFF',
                                          title: 'TFF Puan',
                                          sub: 'Türkiye Ligleri',
                                          isActive:
                                            selectedVipLeague === null && categoryTab === 'TFF',
                                          icon: <TffBadgeIcon className="w-5 h-6" />,
                                          onPick: () => {
                                            stopUefaAnthem();
                                            setSelectedVipLeague(null);
                                            setCategoryTab('TFF');
                                          }
                                        },
                                        {
                                          id: 'MAIN_SKOR_M',
                                          title: 'Master Skor',
                                          sub: 'Toplam Tam İsabet',
                                          isActive:
                                            selectedVipLeague === null &&
                                            categoryTab === 'SKOR' &&
                                            skorSubTab === 'M',
                                          icon: <FootballScoreIcon className="w-6 h-6" />,
                                          onPick: () => {
                                            stopUefaAnthem();
                                            setSelectedVipLeague(null);
                                            setCategoryTab('SKOR');
                                            setSkorSubTab('M');
                                          }
                                        },
                                        {
                                          id: 'MAIN_SKOR_TFF',
                                          title: 'TFF Skor',
                                          sub: 'TFF Tam İsabet',
                                          isActive:
                                            selectedVipLeague === null &&
                                            categoryTab === 'SKOR' &&
                                            skorSubTab === 'TFF',
                                          icon: <TffBadgeIcon className="w-5 h-6" />,
                                          onPick: () => {
                                            stopUefaAnthem();
                                            setSelectedVipLeague(null);
                                            setCategoryTab('SKOR');
                                            setSkorSubTab('TFF');
                                          }
                                        },
                                        {
                                          id: 'MAIN_SKOR_FIFA',
                                          title: 'FIFA Skor',
                                          sub: 'FIFA Tam İsabet',
                                          isActive:
                                            selectedVipLeague === null &&
                                            categoryTab === 'SKOR' &&
                                            skorSubTab === 'DFO',
                                          icon: <FifaBadgeIcon className="w-7 h-3.5" />,
                                          onPick: () => {
                                            stopUefaAnthem();
                                            setSelectedVipLeague(null);
                                            setCategoryTab('SKOR');
                                            setSkorSubTab('DFO');
                                          }
                                        },
                                        {
                                          id: 'MAIN_BONUS',
                                          title: 'Bonus Klasmanı',
                                          sub: 'Hafta Liderlikleri',
                                          isActive: selectedVipLeague === 'BONUS_ONLY',
                                          icon: <BonusCoinIcon className="w-6 h-6" />,
                                          onPick: () => {
                                            stopUefaAnthem();
                                            setSelectedVipLeague('BONUS_ONLY');
                                          }
                                        },
                                        {
                                          id: 'MAIN_LEADERS',
                                          title: 'Tüm Liderler',
                                          sub: '20 Klasman & Ödüller',
                                          isActive: selectedVipLeague === 'ALL_LEADERS',
                                          icon: <span className="text-lg">🏆</span>,
                                          onPick: () => {
                                            stopUefaAnthem();
                                            setSelectedVipLeague('ALL_LEADERS');
                                          }
                                        }
                                      ] as const
                                    ).map((item) => (
                                      <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => {
                                          setCameFromAllLeaders(false);
                                          item.onPick();
                                          setIsVipPickerOpen(false);
                                        }}
                                        className={`p-3 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer transition-all ${
                                          item.isActive
                                            ? 'bg-[#00985f]/20 border-[#00985f] ring-1 ring-[#00985f]'
                                            : 'bg-[#1b1e24] border-white/10 hover:bg-[#242830] hover:border-white/25'
                                        }`}
                                      >
                                        <div className="w-9 h-9 rounded-lg bg-black/40 border border-white/10 flex items-center justify-center shrink-0">
                                          {item.icon}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                          <div className="text-xs sm:text-[13px] font-extrabold text-white truncate">
                                            {item.title}
                                          </div>
                                          <div className="text-[10.5px] text-slate-400 truncate">
                                            {item.sub}
                                          </div>
                                        </div>
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                {/* 2. BÖLÜM: UEFA KUPALARI & AVRUPA ULUSLAR LİGİ */}
                                <div className="space-y-2.5">
                                  <div className="text-xs font-black uppercase tracking-wider text-slate-400">
                                    🏆 UEFA Kupaları &amp; Avrupa Uluslar Ligi
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                    {uefaMetaList.map((lg) => {
                                      const isSel = selectedVipLeague === lg.key;
                                      const cnt = fullSeasonMatchCounts[lg.key] || 0;
                                      return (
                                        <button
                                          key={lg.key}
                                          type="button"
                                          onClick={() => {
                                            setSelectedVipLeague(lg.key);
                                            setVipSubView('STANDINGS');
                                            setUefaMasterCardFilter('ALL');
                                            setCameFromAllLeaders(false);
                                            setIsVipPickerOpen(false);
                                            triggerUefaAnthem(lg.key);
                                          }}
                                          className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2.5 cursor-pointer transition-all ${
                                            isSel
                                              ? 'bg-[#00985f]/20 border-[#00985f] ring-1 ring-[#00985f]'
                                              : 'bg-[#1b1e24] border-white/10 hover:bg-[#242830] hover:border-white/25'
                                          }`}
                                        >
                                          <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="w-9 h-9 rounded-lg bg-black/40 border border-white/10 p-1.5 flex items-center justify-center shrink-0">
                                              {renderVipMiniIcon(lg.key, 'w-6 h-6', true)}
                                            </div>
                                            <div className="min-w-0">
                                              <div className="text-xs sm:text-[13px] font-extrabold text-white truncate">
                                                {lg.shortLabel}
                                              </div>
                                              <div className="text-[10.5px] text-slate-400 tabular-nums">
                                                {cnt} Sonuçlanan Maç
                                              </div>
                                            </div>
                                          </div>
                                          {isSel && (
                                            <span className="w-2.5 h-2.5 rounded-full bg-[#26d07c] shrink-0" />
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>

                                {/* 3. BÖLÜM: ULUSAL LİGLER & TÜRKİYE KUPASI */}
                                <div className="space-y-2.5">
                                  <div className="text-xs font-black uppercase tracking-wider text-slate-400">
                                    🌍 Ulusal Ligler &amp; Türkiye Kupası
                                  </div>
                                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                                    {domesticMetaList.map((lg) => {
                                      const isSel = selectedVipLeague === lg.key;
                                      const cnt = fullSeasonMatchCounts[lg.key] || 0;
                                      return (
                                        <button
                                          key={lg.key}
                                          type="button"
                                          onClick={() => {
                                            stopUefaAnthem();
                                            setSelectedVipLeague(lg.key);
                                            setVipSubView('STANDINGS');
                                            setUefaMasterCardFilter('ALL');
                                            setCameFromAllLeaders(false);
                                            setIsVipPickerOpen(false);
                                          }}
                                          className={`p-3 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer transition-all ${
                                            isSel
                                              ? 'bg-[#00985f]/20 border-[#00985f] ring-1 ring-[#00985f]'
                                              : 'bg-[#1b1e24] border-white/10 hover:bg-[#242830] hover:border-white/25'
                                          }`}
                                        >
                                          <div className="w-9 h-9 rounded-lg bg-black/40 border border-white/10 p-1.5 flex items-center justify-center shrink-0">
                                            {renderVipMiniIcon(lg.key, 'w-6 h-6', true)}
                                          </div>
                                          <div className="min-w-0 flex-1">
                                            <div className="text-xs sm:text-[13px] font-extrabold text-white truncate">
                                              {lg.shortLabel}
                                            </div>
                                            <div className="text-[10.5px] text-slate-400 tabular-nums">
                                              {cnt} Maç
                                            </div>
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {/* MİNİCİK AÇILIR-KAPANIR HAFTANIN ÖZETİ (YALNIZCA 'ÖZET' SEÇİLİYKEN GÖRÜNÜR) */}
                    {standingsScope === 'HAFTALIK' && selectedVipLeague !== 'ALL_LEADERS' && (
                      <div className={`rounded-xl border ${ui.cardBg} overflow-hidden shadow-sm`}>
                        <button
                          type="button"
                          onClick={() => setIsWeekDigestOpen((p) => !p)}
                          className={`w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${ui.rowHover}`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[11px] leading-none">📋</span>
                            <span className="text-[11.5px] font-black tracking-tight truncate">
                              {archiveWeek}. Haftanın Özeti
                            </span>
                            <span className={`text-[10.5px] font-bold tabular-nums ${ui.muted}`}>
                              ({archiveWeekDigest.finCount}/{archiveWeekDigest.totalCount})
                            </span>
                          </div>

                          <span className={`text-[10.5px] font-extrabold shrink-0 ${ui.muted}`}>
                            {isWeekDigestOpen ? 'Gizle ▲' : 'Puan & Skor Lideri ▼'}
                          </span>
                        </button>

                        {isWeekDigestOpen && (
                          <div
                            className={`px-2.5 pb-2.5 pt-1.5 border-t ${ui.divider} grid grid-cols-1 sm:grid-cols-2 gap-1.5`}
                          >
                            <div
                              className={`rounded-lg border ${ui.divider} ${ui.subBg} px-2.5 py-1.5 flex items-center justify-between gap-2`}
                            >
                              <div className="min-w-0">
                                <div className={`text-[9.5px] font-extrabold uppercase ${ui.muted}`}>
                                  🔥 Haftanın Puan Lideri
                                </div>
                                {archiveWeekDigest.puanLeaders.length === 0 ? (
                                  <div className={`text-[11px] font-bold ${ui.muted}`}>
                                    Henüz oluşmadı
                                  </div>
                                ) : (
                                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                    {archiveWeekDigest.puanLeaders.map((ldr) => {
                                      const lg = ldr.favTeam ? getClubLogoUrl(ldr.favTeam) : '';
                                      return (
                                        <span
                                          key={`pldr-${ldr.id}`}
                                          onClick={() => openPlayerDossier(ldr.id)}
                                          className="inline-flex items-center gap-1 text-[11.5px] font-extrabold cursor-pointer hover:underline"
                                        >
                                          {lg && (
                                            <img
                                              src={lg}
                                              alt=""
                                              className="w-3.5 h-3.5 object-contain shrink-0"
                                            />
                                          )}
                                          <span>
                                            {formatNameByMode(ldr.rawName, nameCaseMode)}
                                          </span>
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>

                              {archiveWeekDigest.puanLeaders.length > 0 && (
                                <div className="flex items-center gap-1 shrink-0 tabular-nums">
                                  <span className="text-[11.5px] font-black">
                                    {archiveWeekDigest.puanLeaders[0].val} P
                                  </span>
                                  {archiveWeekDigest.puanBonus > 0 && (
                                    <span className="px-1 py-0.5 rounded bg-[#00985f] text-white text-[9px] font-black leading-none">
                                      +{archiveWeekDigest.puanBonus}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            <div
                              className={`rounded-lg border ${ui.divider} ${ui.subBg} px-2.5 py-1.5 flex items-center justify-between gap-2`}
                            >
                              <div className="min-w-0">
                                <div className={`text-[9.5px] font-extrabold uppercase ${ui.muted}`}>
                                  ⚽ Haftanın Skor Kralı
                                </div>
                                {archiveWeekDigest.skorLeaders.length === 0 ? (
                                  <div className={`text-[11px] font-bold ${ui.muted}`}>
                                    Henüz oluşmadı
                                  </div>
                                ) : (
                                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                    {archiveWeekDigest.skorLeaders.map((ldr) => {
                                      const lg = ldr.favTeam ? getClubLogoUrl(ldr.favTeam) : '';
                                      return (
                                        <span
                                          key={`sldr-${ldr.id}`}
                                          onClick={() => openPlayerDossier(ldr.id)}
                                          className="inline-flex items-center gap-1 text-[11.5px] font-extrabold cursor-pointer hover:underline"
                                        >
                                          {lg && (
                                            <img
                                              src={lg}
                                              alt=""
                                              className="w-3.5 h-3.5 object-contain shrink-0"
                                            />
                                          )}
                                          <span>
                                            {formatNameByMode(ldr.rawName, nameCaseMode)}
                                          </span>
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>

                              {archiveWeekDigest.skorLeaders.length > 0 && (
                                <div className="flex items-center gap-1 shrink-0 tabular-nums">
                                  <span className="text-[11.5px] font-black">
                                    {archiveWeekDigest.skorLeaders[0].val} Skor
                                  </span>
                                  {archiveWeekDigest.skorBonus > 0 && (
                                    <span className="px-1 py-0.5 rounded bg-[#00985f] text-white text-[9px] font-black leading-none">
                                      +{archiveWeekDigest.skorBonus}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* ========================================================= */}
                    {/* MOD A: KLASİK ETML STADYUM MAÇ KARTLARI (HER TEMADA SABİT) */}
                    {/* ========================================================= */}
                    {standingsScope === 'ARSIV' ||
                    (isSingleTournamentActive && vipSubView === 'MATCHES') ? (
                      (() => {
                        const isVipMatchView =
                          standingsScope !== 'ARSIV' &&
                          isSingleTournamentActive &&
                          vipSubView === 'MATCHES';

                        const cardsToRender = isVipMatchView
                          ? selectedVipLeague === 'UEFA_MASTER' && uefaMasterCardFilter !== 'ALL'
                            ? vipArchiveCards.filter((c) => c.detectedKey === uefaMasterCardFilter)
                            : vipArchiveCards
                          : filteredArchiveCards;

                        const isLoadingCards = isVipMatchView ? false : archiveCardsLoading;

                        const getStadiumUefaSkin = (
                          detKey?: BaseVipLeagueKey | null,
                          catNormStr: string = ''
                        ) => {
                          const rawKey = String(detKey || '').toUpperCase();
                          const isUECL =
                            rawKey === 'UECL' ||
                            catNormStr.includes('KONFERANS') ||
                            catNormStr.includes('CONFERENCE');
                          const isUCL =
                            !isUECL &&
                            (rawKey === 'UCL' ||
                              catNormStr.includes('SAMPIYONLAR') ||
                              catNormStr.includes('CHAMPIONS'));
                          const isUEL =
                            !isUECL &&
                            !isUCL &&
                            (rawKey === 'UEL' ||
                              catNormStr.includes('AVRUPA LIGI') ||
                              catNormStr.includes('EUROPA'));

                          if (isUCL) {
                            return {
                              isUefa: true,
                              cardCls:
                                'relative overflow-hidden bg-gradient-to-br from-[#0e1f6b] via-[#07113b] to-[#030617] border-indigo-400/65 shadow-[0_10px_28px_rgba(49,46,129,0.5)] text-white',
                              bannerCls:
                                'bg-indigo-950/85 border-indigo-400/60 text-indigo-100 shadow-[0_0_16px_rgba(129,140,248,0.3)] backdrop-blur-sm',
                              poolPillCls: 'bg-indigo-950/90 border-indigo-400/60 text-indigo-200',
                              scoreBoxCls: 'bg-[#04081c]/90 border-indigo-400/50 text-white',
                              bgTextureUrl: '/cl-bg.png',
                              bgTextureFilterCls: 'opacity-35 mix-blend-screen',
                              logoUrl: '/logos/ucl-dark.png?v=2',
                              fallbackLogoUrl: '/champions-league.png'
                            };
                          }
                          if (isUEL) {
                            return {
                              isUefa: true,
                              cardCls:
                                'relative overflow-hidden bg-gradient-to-br from-[#4d1d04] via-[#240d02] to-[#0d0501] border-orange-500/65 shadow-[0_10px_28px_rgba(234,88,12,0.38)] text-white',
                              bannerCls:
                                'bg-[#2e1103]/85 border-orange-400/60 text-orange-100 shadow-[0_0_16px_rgba(251,146,60,0.3)] backdrop-blur-sm',
                              poolPillCls: 'bg-orange-950/90 border-orange-400/60 text-orange-200',
                              scoreBoxCls: 'bg-[#170802]/90 border-orange-500/50 text-white',
                              bgTextureUrl: '/el-bg.png',
                              bgTextureFilterCls: 'opacity-35 mix-blend-screen',
                              logoUrl: '/logos/uel-dark.png?v=2',
                              fallbackLogoUrl: '/europa-league.png'
                            };
                          }
                          if (isUECL) {
                            return {
                              isUefa: true,
                              cardCls:
                                'relative overflow-hidden bg-gradient-to-br from-[#0c1f14] via-[#07110b] to-[#030705] border-[#00e65b]/55 shadow-[0_10px_28px_rgba(0,230,91,0.22)] text-white',
                              bannerCls:
                                'bg-[#081a10]/90 border-[#00e65b]/55 text-[#bbf7d0] shadow-[0_0_16px_rgba(0,230,91,0.24)] backdrop-blur-sm',
                              poolPillCls: 'bg-[#071a0f]/95 border-[#00e65b]/55 text-[#86efac]',
                              scoreBoxCls: 'bg-[#030a06]/95 border-[#00e65b]/45 text-white',
                              bgTextureUrl: '/el-bg.png',
                              bgTextureFilterCls:
                                'opacity-35 mix-blend-screen hue-rotate-[110deg] saturate-150',
                              logoUrl: '/logos/uecl-dark.png?v=2',
                              fallbackLogoUrl: '/conference-league.png'
                            };
                          }
                          return {
                            isUefa: false,
                            cardCls: '',
                            bannerCls: '',
                            poolPillCls: '',
                            scoreBoxCls: '',
                            bgTextureUrl: '',
                            bgTextureFilterCls: '',
                            logoUrl: '',
                            fallbackLogoUrl: ''
                          };
                        };

                        return (
                          <>
                            <div className={`sticky top-[52px] z-30 -mt-2.5 pt-2 pb-1.5 ${stickyBackdropCls}`}>
                              <div
                                className={`rounded-2xl border ${tableHeaderBarCls} px-2.5 py-1.5 shadow-sm flex items-center justify-between gap-2`}
                              >
                                {isVipMatchView ? (
                                  selectedVipLeague === 'UEFA_MASTER' ? (
                                    <div className="flex items-center gap-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                                      {(
                                        [
                                          { id: 'ALL', label: `Tümü (${vipArchiveCards.length})` },
                                          {
                                            id: 'UCL',
                                            label: `ŞL (${
                                              vipArchiveCards.filter((c) => c.detectedKey === 'UCL')
                                                .length
                                            })`
                                          },
                                          {
                                            id: 'UEL',
                                            label: `AL (${
                                              vipArchiveCards.filter((c) => c.detectedKey === 'UEL')
                                                .length
                                            })`
                                          },
                                          {
                                            id: 'UECL',
                                            label: `KL (${
                                              vipArchiveCards.filter((c) => c.detectedKey === 'UECL')
                                                .length
                                            })`
                                          },
                                          {
                                            id: 'UNL',
                                            label: `UL (${
                                              vipArchiveCards.filter((c) => c.detectedKey === 'UNL')
                                                .length
                                            })`
                                          }
                                        ] as const
                                      ).map((uf) => (
                                        <button
                                          key={uf.id}
                                          type="button"
                                          onClick={() => setUefaMasterCardFilter(uf.id)}
                                          className={`px-2.5 py-1 rounded-full text-[11px] font-black cursor-pointer ${
                                            uefaMasterCardFilter === uf.id
                                              ? ui.pillActive
                                              : 'opacity-80 hover:opacity-100'
                                          }`}
                                        >
                                          {uf.label}
                                        </button>
                                      ))}
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      {activeVipMeta &&
                                        renderVipMiniIcon(activeVipMeta.key, 'w-4 h-4', !isLight)}
                                      <span className="text-xs font-black truncate">
                                        {activeVipMeta?.shortLabel} Maç Arşivi
                                      </span>
                                    </div>
                                  )
                                ) : (
                                  <div className="flex items-center gap-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                                    {(
                                      [
                                        {
                                          id: 'ALL',
                                          label: `Tümü (${archiveCardsComputed.length})`
                                        },
                                        {
                                          id: 'DFO',
                                          label: `FIFA (${
                                            archiveCardsComputed.filter(
                                              (x) => x.pool_type === 'DFO'
                                            ).length
                                          })`
                                        },
                                        {
                                          id: 'TFF',
                                          label: `TFF (${
                                            archiveCardsComputed.filter(
                                              (x) => x.pool_type === 'TFF'
                                            ).length
                                          })`
                                        }
                                      ] as const
                                    ).map((pf) => (
                                      <button
                                        key={pf.id}
                                        type="button"
                                        onClick={() => setArchivePoolFilter(pf.id)}
                                        className={`px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-black inline-flex items-center gap-1.5 cursor-pointer ${
                                          archivePoolFilter === pf.id
                                            ? ui.pillActive
                                            : 'opacity-85 hover:opacity-100'
                                        }`}
                                      >
                                        {pf.id === 'DFO' && (
                                          <FifaBadgeIcon className="w-[21px] h-[10px]" />
                                        )}
                                        {pf.id === 'TFF' && (
                                          <TffBadgeIcon className="w-3.5 h-4" />
                                        )}
                                        <span>{pf.label}</span>
                                      </button>
                                    ))}
                                  </div>
                                )}

                                <span className="text-[11px] font-black tabular-nums shrink-0 opacity-85">
                                  {isVipMatchView
                                    ? `${cardsToRender.length} Maç`
                                    : `${archiveWeek}.H Arşiv`}
                                </span>
                              </div>
                            </div>

                            {isLoadingCards ? (
                              <div
                                className={`rounded-2xl border ${ui.cardBg} p-10 text-center text-xs font-bold ${ui.muted}`}
                              >
                                {archiveWeek}. Hafta maç kartları yükleniyor...
                              </div>
                            ) : cardsToRender.length === 0 ? (
                              <div
                                className={`rounded-2xl border ${ui.cardBg} p-10 text-center text-xs font-bold ${ui.muted}`}
                              >
                                {isVipMatchView
                                  ? `Bu kapsamda sonuçlanmış ${activeVipMeta?.shortLabel || ''} maçı bulunamadı.`
                                  : `${archiveWeek}. Haftaya ait maç kartı kaydı bulunamadı.`}
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {cardsToRender.map((mc: any) => {
                                  const isTff = mc.pool_type === 'TFF';
                                  const hasTeams = Boolean(mc.homeTeam && mc.awayTeam);
                                  const detKey: BaseVipLeagueKey | null =
                                    mc.detectedKey ||
                                    classifyVipLeagueMatch(
                                      mc.category,
                                      mc.homeTeam,
                                      mc.awayTeam,
                                      mc.pool_type
                                    );

                                  const rawCat = String(
                                    (mc.category && mc.category !== 'GENEL' ? mc.category : '') ||
                                      (detKey ? VIP_DEFAULT_LEAGUE_TITLE[detKey] : '') ||
                                      (isTff ? 'TÜRKİYE SÜPER LİG' : 'AVRUPA FUTBOLU')
                                  ).trim();

                                  const th: any = getEliteTheme(
                                    isTff &&
                                      !normalizeVipTr(rawCat).includes('TURKIYE') &&
                                      !normalizeVipTr(rawCat).includes('TFF')
                                      ? `TÜRKİYE ${rawCat}`
                                      : rawCat,
                                    String(mc.homeTeam || 'EV').toUpperCase(),
                                    String(mc.awayTeam || 'DEP').toUpperCase()
                                  );

                                  const leagueTitleUpper = String(
                                    th?.leagueName ||
                                      th?.title ||
                                      rawCat ||
                                      (isTff ? 'TÜRKİYE SÜPER LİG' : 'AVRUPA FUTBOLU')
                                  ).toLocaleUpperCase('tr-TR');

                                  const catNorm = normalizeVipTr(leagueTitleUpper);
                                  const uefaSkin = !isTff
                                    ? getStadiumUefaSkin(detKey, catNorm)
                                    : getStadiumUefaSkin(null, '');

                                  const centerLeagueLogo = uefaSkin.isUefa
                                    ? uefaSkin.logoUrl
                                    : resolveCategoryLogo(
                                        rawCat,
                                        String(
                                          th?.leagueLogo || th?.catLogo || th?.tournamentLogo || ''
                                        ).trim(),
                                        true
                                      );

                                  let cardOuterCls = `relative overflow-hidden text-white ${
                                    th?.cardBg ||
                                    'bg-gradient-to-b from-[#081529] via-[#061020] to-[#040a15] border-sky-500/35 shadow-[0_8px_26px_rgba(2,132,199,0.14)]'
                                  }`;
                                  let bannerCls =
                                    'bg-[#071d36]/90 border-sky-400/45 text-sky-200 shadow-[0_0_16px_rgba(56,189,248,0.22)]';
                                  let poolPillCls =
                                    'bg-sky-950/90 border-sky-500/50 text-sky-200';
                                  let scoreBoxCls =
                                    'bg-[#040914] border-slate-700/80 text-white';

                                  if (isTff) {
                                    cardOuterCls =
                                      'relative overflow-hidden text-white bg-gradient-to-b from-[#4c0714] via-[#2f050d] to-[#170206] border-rose-500/75 shadow-[0_8px_28px_rgba(225,29,72,0.28)]';
                                    bannerCls =
                                      'bg-rose-950/90 border-rose-400/65 text-rose-100 shadow-[0_0_18px_rgba(244,63,94,0.32)]';
                                    poolPillCls =
                                      'bg-rose-950 border-rose-400/70 text-rose-100';
                                    scoreBoxCls =
                                      'bg-[#1c0308] border-rose-500/60 text-white';
                                  } else if (uefaSkin.isUefa) {
                                    cardOuterCls = uefaSkin.cardCls;
                                    bannerCls = uefaSkin.bannerCls;
                                    poolPillCls = uefaSkin.poolPillCls;
                                    scoreBoxCls = uefaSkin.scoreBoxCls;
                                  } else if (
                                    detKey === 'UNL' ||
                                    catNorm.includes('ULUSLAR') ||
                                    catNorm.includes('NATIONS')
                                  ) {
                                    cardOuterCls =
                                      'relative overflow-hidden text-white bg-gradient-to-b from-[#082c44] via-[#121636] to-[#050c1a] border-cyan-400/60 shadow-[0_8px_26px_rgba(34,211,238,0.2)]';
                                    bannerCls =
                                      'bg-cyan-950/90 border-cyan-400/55 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.25)]';
                                    poolPillCls =
                                      'bg-cyan-950/90 border-cyan-400/60 text-cyan-200';
                                  }

                                  const isWinnersOpen = !collapsedArchiveCards[mc.uidStr];
                                  const canOpenRealInfo =
                                    hasTeams && (mc.apiMatchId > 0 || Boolean(mc.date));
                                  const triggerRealInfo = () => {
                                    if (!canOpenRealInfo) return;
                                    openFotmobMatchModal(
                                      mc.apiMatchId,
                                      mc.cardStatus === 'LIVE' ? 'LIVE' : 'FT',
                                      {
                                        id: mc.match_index,
                                        week_num: mc.week_num,
                                        category: mc.category,
                                        date: mc.date,
                                        time: mc.time,
                                        homeTeam: mc.homeTeam,
                                        awayTeam: mc.awayTeam,
                                        apiMatchId: mc.apiMatchId
                                      },
                                      mc.hScore !== '-' && mc.aScore !== '-'
                                        ? { h: mc.hScore, a: mc.aScore }
                                        : undefined
                                    );
                                  };

                                  return (
                                    <div
                                      key={`arch-card-${mc.uidStr}`}
                                      className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col gap-3 transition-all ${cardOuterCls}`}
                                    >
                                      {uefaSkin.isUefa && (
                                        <>
                                          <div
                                            className={`pointer-events-none absolute inset-0 bg-cover bg-center ${uefaSkin.bgTextureFilterCls}`}
                                            style={{
                                              backgroundImage: `url('${uefaSkin.bgTextureUrl}')`
                                            }}
                                          />
                                          <img
                                            src={uefaSkin.logoUrl}
                                            alt=""
                                            onError={(e) => {
                                              if (
                                                uefaSkin.fallbackLogoUrl &&
                                                e.currentTarget.src !== uefaSkin.fallbackLogoUrl
                                              ) {
                                                e.currentTarget.src = uefaSkin.fallbackLogoUrl;
                                              }
                                            }}
                                            className="pointer-events-none absolute -right-5 -bottom-5 w-32 h-32 object-contain opacity-[0.09] brightness-125"
                                          />
                                        </>
                                      )}

                                      <div className="relative z-10 flex items-center justify-center text-[10px] sm:text-[10.5px] font-black tracking-wider text-slate-200 uppercase tabular-nums">
                                        <span>
                                          {mc.week_num}. HAFTA {mc.match_index}. MAÇ
                                          {mc.date ? ` • ${mc.date}` : ''}
                                          {mc.time ? ` ${mc.time}` : ''}
                                        </span>
                                      </div>

                                      <div
                                        className={`relative z-10 w-full py-1.5 px-3 rounded-xl border text-center text-[10px] sm:text-[11px] font-black uppercase tracking-widest truncate ${bannerCls}`}
                                      >
                                        {leagueTitleUpper}
                                      </div>

                                      {hasTeams ? (
                                        <div className="relative z-10 grid grid-cols-3 items-center gap-2 py-1.5">
                                          <div className="flex flex-col items-center gap-2 min-w-0">
                                            <img
                                              src={th.homeLogo}
                                              alt={mc.homeTeam}
                                              className="w-[66px] h-[66px] sm:w-[76px] sm:h-[76px] object-contain shrink-0 drop-shadow-[0_6px_12px_rgba(0,0,0,0.6)]"
                                              loading="lazy"
                                            />
                                            <span className="text-[10.5px] sm:text-xs font-black text-white uppercase text-center leading-tight line-clamp-2">
                                              {mc.homeTeam}
                                            </span>
                                          </div>

                                          <div className="flex flex-col items-center justify-center gap-1.5">
                                            {centerLeagueLogo && (
                                              <img
                                                src={centerLeagueLogo}
                                                alt={leagueTitleUpper}
                                                onError={(e) => {
                                                  if (
                                                    uefaSkin.fallbackLogoUrl &&
                                                    e.currentTarget.src !==
                                                      uefaSkin.fallbackLogoUrl
                                                  ) {
                                                    e.currentTarget.src =
                                                      uefaSkin.fallbackLogoUrl;
                                                  }
                                                }}
                                                className={`w-10 h-10 sm:w-11 sm:h-11 object-contain ${
                                                  uefaSkin.isUefa
                                                    ? 'brightness-110 drop-shadow-[0_2px_10px_rgba(255,255,255,0.35)]'
                                                    : 'drop-shadow'
                                                }`}
                                                loading="lazy"
                                              />
                                            )}

                                            <span
                                              className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border tabular-nums ${
                                                mc.cardStatus === 'LIVE'
                                                  ? 'bg-[#00985f] text-white border-[#4ade80] animate-pulse'
                                                  : mc.cardStatus === 'FINISHED'
                                                  ? 'bg-slate-900/90 text-slate-200 border-slate-600/80'
                                                  : mc.cardStatus === 'POSTPONED'
                                                  ? 'bg-amber-950/90 text-amber-300 border-amber-500/70'
                                                  : 'bg-sky-950/90 text-sky-300 border-sky-500/60'
                                              }`}
                                            >
                                              {mc.cardStatus === 'FINISHED'
                                                ? 'MS (BİTTİ)'
                                                : mc.statusText}
                                            </span>

                                            {(() => {
                                              const archSt = getMatchState({
                                                id: Number(mc.match_index),
                                                week_num: Number(mc.week_num),
                                                category: String(mc.category || ''),
                                                date: String(mc.date || ''),
                                                time: String(mc.time || ''),
                                                homeTeam: String(mc.homeTeam || ''),
                                                awayTeam: String(mc.awayTeam || ''),
                                                apiMatchId: Number(mc.apiMatchId || 0)
                                              });
                                              const hasArchRed =
                                                archSt.homeRedCards > 0 || archSt.awayRedCards > 0;
                                              return (
                                                <div
                                                  onClick={triggerRealInfo}
                                                  title={
                                                    canOpenRealInfo
                                                      ? 'Maç Olayları, VAR, Kadro ve İstatistikleri Gör'
                                                      : undefined
                                                  }
                                                  className={`px-3.5 ${
                                                    hasArchRed ? 'pt-4 pb-1.5' : 'py-1.5'
                                                  } rounded-xl border min-w-[84px] sm:min-w-[96px] text-center shadow-inner tabular-nums transition-transform ${
                                                    canOpenRealInfo
                                                      ? 'cursor-pointer hover:scale-105 hover:border-[#4ade80]'
                                                      : ''
                                                  } ${scoreBoxCls}`}
                                                >
                                                  {mc.hScore !== '-' && mc.aScore !== '-' ? (
                                                    <span className="inline-flex items-center justify-center gap-1.5 text-lg sm:text-xl font-black tracking-wider text-white leading-none">
                                                      <ScoreDigitWithRed
                                                        score={mc.hScore}
                                                        redCount={archSt.homeRedCards}
                                                        tooltip={archSt.homeRedTooltip}
                                                        badgeSize="sm"
                                                      />
                                                      <span className="text-slate-400">:</span>
                                                      <ScoreDigitWithRed
                                                        score={mc.aScore}
                                                        redCount={archSt.awayRedCards}
                                                        tooltip={archSt.awayRedTooltip}
                                                        badgeSize="sm"
                                                      />
                                                    </span>
                                                  ) : mc.cardStatus === 'POSTPONED' ? (
                                                    <span className="text-xs sm:text-sm font-black text-amber-400">
                                                      ERT
                                                    </span>
                                                  ) : (
                                                    <span className="text-sm sm:text-base font-black text-slate-400">
                                                      - : -
                                                    </span>
                                                  )}
                                                </div>
                                              );
                                            })()}
                                          </div>

                                          <div className="flex flex-col items-center gap-2 min-w-0">
                                            <img
                                              src={th.awayLogo}
                                              alt={mc.awayTeam}
                                              className="w-[66px] h-[66px] sm:w-[76px] sm:h-[76px] object-contain shrink-0 drop-shadow-[0_6px_12px_rgba(0,0,0,0.6)]"
                                              loading="lazy"
                                            />
                                            <span className="text-[10.5px] sm:text-xs font-black text-white uppercase text-center leading-tight line-clamp-2">
                                              {mc.awayTeam}
                                            </span>
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="relative z-10 py-2 text-center">
                                          <span className="px-3 py-1 rounded-xl bg-black/40 border border-white/15 text-xs font-black text-white tabular-nums">
                                            {mc.hScore !== '-' && mc.aScore !== '-'
                                              ? `Skor: ${mc.hScore} - ${mc.aScore}`
                                              : 'Resmi Arşiv Kaydı'}
                                          </span>
                                        </div>
                                      )}

                                      <div className="relative z-10 flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-white/10 text-[10px] font-black tabular-nums">
                                        <span
                                          className={
                                            mc.winners.length > 0
                                              ? 'text-emerald-400'
                                              : mc.cardStatus === 'POSTPONED'
                                              ? 'text-amber-400'
                                              : 'text-slate-300'
                                          }
                                        >
                                          {mc.cardStatus === 'POSTPONED'
                                            ? 'Maç ertelendi'
                                            : mc.cardStatus === 'UPCOMING'
                                            ? `Başlama: ${mc.time || '--:--'}`
                                            : `${mc.winners.length} kişi tam isabetli`}
                                        </span>

                                        <div className="flex items-center gap-1.5 ml-auto">
                                          {canOpenRealInfo && (
                                            <button
                                              type="button"
                                              onClick={triggerRealInfo}
                                              className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-[#4ade80] text-[9.5px] font-black cursor-pointer transition-colors"
                                            >
                                              📊 Maç İnfosu
                                            </button>
                                          )}

                                          <span
                                            className={`px-2 py-0.5 rounded-full border text-[9px] uppercase tracking-wider inline-flex items-center gap-1 ${poolPillCls}`}
                                          >
                                            {isTff ? (
                                              <>
                                                <TffBadgeIcon className="w-3 h-3.5" />
                                                <span>TFF MAÇI</span>
                                              </>
                                            ) : (
                                              <>
                                                <FifaBadgeIcon className="w-4 h-2" />
                                                <span>FIFA MAÇI</span>
                                              </>
                                            )}
                                          </span>

                                          {mc.winners.length > 0 ? (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setCollapsedArchiveCards((prev) => ({
                                                  ...prev,
                                                  [mc.uidStr]: !prev[mc.uidStr]
                                                }))
                                              }
                                              className="text-sky-300 hover:text-white text-[10px] font-black cursor-pointer"
                                            >
                                              {isWinnersOpen ? 'Radar Gizle ▲' : 'Radar Aç ▼'}
                                            </button>
                                          ) : (
                                            <span className="text-slate-500 text-[10px]">—</span>
                                          )}
                                        </div>
                                      </div>

                                      {mc.winners.length > 0 && isWinnersOpen && (
                                        <div className="relative z-10 rounded-xl border border-emerald-500/35 bg-[#031214]/90 p-2.5 flex flex-col gap-2">
                                          <div className="flex justify-center">
                                            <span className="px-3.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow">
                                              +{mc.pts}{' '}
                                              {mc.cardStatus === 'LIVE'
                                                ? 'PUAN YAZILIYOR'
                                                : 'PUAN YAZILDI'}
                                            </span>
                                          </div>

                                          <div className="flex flex-col gap-1.5">
                                            {mc.winners.map((w: any) => {
                                              const cLogo = w.favTeam
                                                ? getClubLogoUrl(w.favTeam)
                                                : '';
                                              return (
                                                <div
                                                  key={`aw-${mc.uidStr}-${w.id}`}
                                                  onClick={() => openPlayerDossier(w.id)}
                                                  className="w-full py-1.5 px-3 rounded-lg bg-[#050b18]/95 hover:bg-slate-800/80 border border-slate-800/90 flex items-center justify-center gap-1.5 text-white text-[11px] sm:text-xs font-black uppercase cursor-pointer transition-colors"
                                                >
                                                  {cLogo && (
                                                    <img
                                                      src={cLogo}
                                                      alt=""
                                                      className="w-[18px] h-[18px] object-contain shrink-0"
                                                      loading="lazy"
                                                    />
                                                  )}
                                                  <span className="truncate">
                                                    {formatNameByMode(w.rawName, nameCaseMode)}
                                                  </span>
                                                  <CorporateChampionBadge name={w.rawName} />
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
                          </>
                        );
                      })()
                    ) : selectedVipLeague === 'ALL_LEADERS' ? (
                      /* ========================================================= */
                      /* MOD C: 20 KLASMAN TÜM LİDERLER (FOTMOB GRİ / SİYAH-BEYAZ) */
                      /* ========================================================= */
                      (() => {
                        const pickGeneralLeader = (
                          sorter: (a: any, b: any) => number,
                          filterFn?: (r: any) => boolean
                        ) => {
                          const pool = filterFn
                            ? overallStandings.filter(filterFn)
                            : [...overallStandings];
                          pool.sort(sorter);
                          return pool[0] || null;
                        };

                        const pickVipFullLeader = (bKey: string) => {
                          const mapObj = fullSeasonPerLeagueStats[bKey] || {};
                          const entries = Object.entries(mapObj).filter(
                            ([, st]) => st.pts > 0 || st.skor > 0
                          );
                          if (entries.length === 0) return null;
                          entries.sort(([uA, a], [uB, b]) => {
                            const nA = accountsMap[uA]?.name || uA;
                            const nB = accountsMap[uB]?.name || uB;
                            return (
                              b.pts - a.pts ||
                              b.skor - a.skor ||
                              b.solo12 - a.solo12 ||
                              nA.localeCompare(nB, 'tr')
                            );
                          });
                          const [winUid, winSt] = entries[0];
                          const sumFb = summaryRows.find((s) => String(s.user_id) === winUid);
                          return {
                            id: winUid,
                            rawName: accountsMap[winUid]?.name || sumFb?.oyuncu_adi || winUid,
                            favTeam: accountsMap[winUid]?.favTeam || '',
                            pts: winSt.pts,
                            skor: winSt.skor
                          };
                        };

                        const masterL = pickGeneralLeader(
                          (a, b) =>
                            b.master - a.master ||
                            b.skor - a.skor ||
                            a.rawName.localeCompare(b.rawName, 'tr')
                        );
                        const tffL = pickGeneralLeader(
                          (a, b) =>
                            b.tff - a.tff ||
                            b.tffSkor - a.tffSkor ||
                            a.rawName.localeCompare(b.rawName, 'tr')
                        );
                        const dfoL = pickGeneralLeader(
                          (a, b) =>
                            b.dfo - a.dfo ||
                            b.dfoSkor - a.dfoSkor ||
                            a.rawName.localeCompare(b.rawName, 'tr')
                        );
                        const skorMasterL = pickGeneralLeader(
                          (a, b) =>
                            b.skor - a.skor ||
                            b.master - a.master ||
                            a.rawName.localeCompare(b.rawName, 'tr')
                        );
                        const skorTffL = pickGeneralLeader(
                          (a, b) =>
                            b.tffSkor - a.tffSkor ||
                            b.tff - a.tff ||
                            a.rawName.localeCompare(b.rawName, 'tr')
                        );
                        const skorDfoL = pickGeneralLeader(
                          (a, b) =>
                            b.dfoSkor - a.dfoSkor ||
                            b.dfo - a.dfo ||
                            a.rawName.localeCompare(b.rawName, 'tr')
                        );
                        const bonusL = pickGeneralLeader(
                          (a, b) =>
                            b.bonus - a.bonus ||
                            b.master - a.master ||
                            a.rawName.localeCompare(b.rawName, 'tr'),
                          (r) => Number(r.bonus || 0) > 0
                        );

                        type PrizeKitKind = 'GOZTEPE' | 'ESKISEHIRSPOR' | 'BAYERN' | 'PSG';

                        const leaderItems: Array<{
                          rowKey: string;
                          catTitle: string;
                          emblemNode: React.ReactNode;
                          prizeKit?: PrizeKitKind;
                          mode: 'PUAN' | 'SKOR' | 'BONUS';
                          player: {
                            id: string;
                            rawName: string;
                            favTeam: string;
                            pts: number;
                            skor: number;
                          } | null;
                          onJump: () => void;
                        }> = [
                          {
                            rowKey: 'GEN_MASTER',
                            catTitle: 'Master',
                            emblemNode: <MasterLaurelIcon className="w-[19px] h-[19px] sm:w-[22px] sm:h-[22px]" />,
                            prizeKit: 'GOZTEPE',
                            mode: 'PUAN',
                            player: masterL
                              ? {
                                  id: masterL.id,
                                  rawName: masterL.rawName,
                                  favTeam: masterL.favTeam,
                                  pts: masterL.master,
                                  skor: masterL.skor
                                }
                              : null,
                            onJump: () => {
                              setCameFromAllLeaders(true);
                              setSelectedVipLeague(null);
                              setStandingsScope('GENEL');
                              setCategoryTab('MASTER');
                            }
                          },
                          {
                            rowKey: 'GEN_TFF',
                            catTitle: 'TFF',
                            emblemNode: <TffBadgeIcon className="w-[18px] h-[21px] sm:w-[20px] sm:h-[23px]" />,
                            prizeKit: 'ESKISEHIRSPOR',
                            mode: 'PUAN',
                            player: tffL
                              ? {
                                  id: tffL.id,
                                  rawName: tffL.rawName,
                                  favTeam: tffL.favTeam,
                                  pts: tffL.tff,
                                  skor: tffL.tffSkor
                                }
                              : null,
                            onJump: () => {
                              setCameFromAllLeaders(true);
                              setSelectedVipLeague(null);
                              setStandingsScope('GENEL');
                              setCategoryTab('TFF');
                            }
                          },
                          {
                            rowKey: 'GEN_DFO',
                            catTitle: 'FIFA',
                            emblemNode: <FifaBadgeIcon className="w-[24px] h-[11px] sm:w-[28px] sm:h-[13px]" />,
                            prizeKit: 'BAYERN',
                            mode: 'PUAN',
                            player: dfoL
                              ? {
                                  id: dfoL.id,
                                  rawName: dfoL.rawName,
                                  favTeam: dfoL.favTeam,
                                  pts: dfoL.dfo,
                                  skor: dfoL.dfoSkor
                                }
                              : null,
                            onJump: () => {
                              setCameFromAllLeaders(true);
                              setSelectedVipLeague(null);
                              setStandingsScope('GENEL');
                              setCategoryTab('DFO');
                            }
                          },
                          {
                            rowKey: 'GEN_SKOR_MASTER',
                            catTitle: 'Skor Master',
                            emblemNode: <FootballScoreIcon className="w-[18px] h-[18px] sm:w-[20px] sm:h-[20px]" />,
                            prizeKit: 'PSG',
                            mode: 'SKOR',
                            player: skorMasterL
                              ? {
                                  id: skorMasterL.id,
                                  rawName: skorMasterL.rawName,
                                  favTeam: skorMasterL.favTeam,
                                  pts: skorMasterL.master,
                                  skor: skorMasterL.skor
                                }
                              : null,
                            onJump: () => {
                              setCameFromAllLeaders(true);
                              setSelectedVipLeague(null);
                              setStandingsScope('GENEL');
                              setCategoryTab('SKOR');
                              setSkorSubTab('M');
                            }
                          },
                          {
                            rowKey: 'GEN_SKOR_TFF',
                            catTitle: 'Skor TFF',
                            emblemNode: <TffBadgeIcon className="w-[18px] h-[21px] sm:w-[20px] sm:h-[23px]" />,
                            mode: 'SKOR',
                            player: skorTffL
                              ? {
                                  id: skorTffL.id,
                                  rawName: skorTffL.rawName,
                                  favTeam: skorTffL.favTeam,
                                  pts: skorTffL.tff,
                                  skor: skorTffL.tffSkor
                                }
                              : null,
                            onJump: () => {
                              setCameFromAllLeaders(true);
                              setSelectedVipLeague(null);
                              setStandingsScope('GENEL');
                              setCategoryTab('SKOR');
                              setSkorSubTab('TFF');
                            }
                          },
                          {
                            rowKey: 'GEN_SKOR_DFO',
                            catTitle: 'Skor FIFA',
                            emblemNode: <FifaBadgeIcon className="w-[24px] h-[11px] sm:w-[28px] sm:h-[13px]" />,
                            mode: 'SKOR',
                            player: skorDfoL
                              ? {
                                  id: skorDfoL.id,
                                  rawName: skorDfoL.rawName,
                                  favTeam: skorDfoL.favTeam,
                                  pts: skorDfoL.dfo,
                                  skor: skorDfoL.dfoSkor
                                }
                              : null,
                            onJump: () => {
                              setCameFromAllLeaders(true);
                              setSelectedVipLeague(null);
                              setStandingsScope('GENEL');
                              setCategoryTab('SKOR');
                              setSkorSubTab('DFO');
                            }
                          },
                          {
                            rowKey: 'GEN_BONUS',
                            catTitle: 'Bonus',
                            emblemNode: <BonusCoinIcon className="w-[19px] h-[19px] sm:w-[21px] sm:h-[21px]" />,
                            mode: 'BONUS',
                            player: bonusL
                              ? {
                                  id: bonusL.id,
                                  rawName: bonusL.rawName,
                                  favTeam: bonusL.favTeam,
                                  pts: bonusL.bonus,
                                  skor: bonusL.skor
                                }
                              : null,
                            onJump: () => {
                              setCameFromAllLeaders(true);
                              setStandingsScope('GENEL');
                              setSelectedVipLeague('BONUS_ONLY');
                            }
                          },
                          ...(
                            [
                              { key: 'UEFA_MASTER' as const, title: 'UEFA Master' },
                              { key: 'UCL' as const, title: 'Şamp. Ligi' },
                              { key: 'UEL' as const, title: 'Avrupa Ligi' },
                              { key: 'UECL' as const, title: 'Konferans' },
                              { key: 'UNL' as const, title: 'Uluslar Ligi' },
                              { key: 'SUPERLIG' as const, title: 'Süper Lig' },
                              { key: 'TFF1LIG' as const, title: 'TFF 1. Lig' },
                              { key: 'ZTK' as const, title: 'Türkiye Kup.' },
                              { key: 'EPL' as const, title: 'Premier Lig' },
                              { key: 'LALIGA' as const, title: 'LaLiga' },
                              { key: 'SERIEA' as const, title: 'Serie A' },
                              { key: 'BUNDESLIGA' as const, title: 'Bundesliga' },
                              { key: 'LIGUE1' as const, title: 'Ligue 1' }
                            ] as const
                          ).map((v) => ({
                            rowKey: v.key,
                            catTitle: v.title,
                            emblemNode: renderVipMiniIcon(
                              v.key,
                              'w-[18px] h-[18px] sm:w-[21px] sm:h-[21px]',
                              !isLight
                            ),
                            mode: 'PUAN' as const,
                            player: pickVipFullLeader(v.key),
                            onJump: () => {
                              setCameFromAllLeaders(true);
                              setStandingsScope('GENEL');
                              setSelectedVipLeague(v.key);
                              setVipSubView('STANDINGS');
                              const meta = VIP_LEAGUES_META.find((m) => m.key === v.key);
                              if (meta?.group === 'UEFA') triggerUefaAnthem(v.key);
                            }
                          }))
                        ];

                        const findSponsorUid = (
                          matcher: (normNm: string, uid: string) => boolean,
                          fb = ''
                        ) => {
                          const hit = Object.keys(accountsMap).find((uid) =>
                            matcher(normalizeVipTr(accountsMap[uid]?.name || ''), uid)
                          );
                          return hit || fb;
                        };

                        const renderPrizeJersey = (rowKey: string, kit?: PrizeKitKind) => {
                          if (!kit) {
                            return (
                              <span className={`text-[10px] select-none opacity-30 ${ui.muted}`}>
                                ·
                              </span>
                            );
                          }
                          const onderUid = findSponsorUid(
                            (nm, uid) => uid === '262728' || nm.includes('ONDER ASLAN'),
                            '262728'
                          );
                          const hudaverdiUid = findSponsorUid(
                            (nm) => nm.includes('TOPARDIC') || nm.includes('HUDAVER')
                          );
                          const osmanAliUid = findSponsorUid((nm) =>
                            nm.includes('OSMAN ALI AYDIN')
                          );

                          const kitMeta = {
                            GOZTEPE: {
                              label: 'Göztepe Ödül Forması • Önder Aslan',
                              sponsorUid: onderUid,
                              clubKey: 'GÖZTEPE',
                              base: '#FFE000',
                              stripe: '#DC2626',
                              sleeve: '#FACC15',
                              collar: '#DC2626',
                              mode: 'SOLID_GOZTEPE' as const
                            },
                            ESKISEHIRSPOR: {
                              label: 'Eskişehirspor Ödül Forması • Hüdaverdi Topardıç',
                              sponsorUid: hudaverdiUid,
                              clubKey: 'ESKİŞEHİRSPOR',
                              base: '#DC2626',
                              stripe: '#111827',
                              sleeve: '#111827',
                              collar: '#FACC15',
                              mode: 'STRIPES' as const
                            },
                            BAYERN: {
                              label: 'Bayern Münih Ödül Forması • Osman Ali Aydın',
                              sponsorUid: osmanAliUid,
                              clubKey: 'BAYERN MÜNİH',
                              base: '#DC052D',
                              stripe: '#FFFFFF',
                              sleeve: '#B91C1C',
                              collar: '#FFFFFF',
                              mode: 'SOLID_TRIM' as const
                            },
                            PSG: {
                              label: 'PSG Ödül Forması • Osman Ali Aydın',
                              sponsorUid: osmanAliUid,
                              clubKey: 'PSG',
                              base: '#0A1E46',
                              stripe: '#DA291C',
                              sleeve: '#071533',
                              collar: '#FFFFFF',
                              mode: 'HECHTER' as const
                            }
                          }[kit];

                          const crestUrl = getClubLogoUrl(kitMeta.clubKey);
                          const clipId = `corp-kit-${rowKey}`;
                          const isGoztepe = kit === 'GOZTEPE';

                          return (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (kitMeta.sponsorUid) openPlayerDossier(kitMeta.sponsorUid);
                              }}
                              title={kitMeta.label}
                              className="relative inline-flex items-center justify-center w-[23px] h-[23px] sm:w-[27px] sm:h-[27px] cursor-pointer hover:scale-110 transition-transform"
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
                                    <rect x="11" y="34.5" width="22" height="2.2" fill="#FFFFFF" opacity="0.85" />
                                  )}
                                  <rect x="0" y="5" width="11" height="16" fill={kitMeta.sleeve} opacity="0.95" />
                                  <rect x="33" y="5" width="11" height="16" fill={kitMeta.sleeve} opacity="0.95" />
                                  {kitMeta.mode === 'SOLID_GOZTEPE' && (
                                    <rect x="11" y="36" width="22" height="2" fill="#DC2626" opacity="0.95" />
                                  )}
                                </g>
                                <path
                                  d="M13 6 L17.5 9.2 Q22 11.5 26.5 9.2 L31 6 L41 12.5 L37.2 20.5 L33 18.2 L33 39 L11 39 L11 18.2 L6.8 20.5 L3 12.5 Z"
                                  fill="none"
                                  stroke={
                                    isGoztepe
                                      ? 'rgba(220,38,38,0.85)'
                                      : isLight
                                      ? 'rgba(15,23,42,0.45)'
                                      : 'rgba(255,255,255,0.65)'
                                  }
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
                              {crestUrl && (
                                <img
                                  src={crestUrl}
                                  alt=""
                                  className="pointer-events-none absolute left-1/2 top-[55%] -translate-x-1/2 -translate-y-1/2 w-[12px] h-[12px] sm:w-[14px] sm:h-[14px] object-contain drop-shadow"
                                />
                              )}
                            </button>
                          );
                        };

                        return (
                          <>
                            {/* SABİT KURUMSAL ÜST BAŞLIK BARI (FOTMOB GRİ / SİYAH-BEYAZ) */}
                            <div
                              className={`sticky top-[52px] z-30 -mt-2.5 pt-2 ${
                                isLight
                                  ? 'bg-[#f1f3f6]'
                                  : visualMode === 'ebook-dark'
                                  ? 'bg-[#000000]'
                                  : 'bg-[#0f0f0f]'
                              }`}
                            >
                              <div
                                className={`rounded-t-2xl border ${tableHeaderBarCls} h-[44px] sm:h-[48px] flex items-center w-full text-[10.5px] sm:text-xs font-black select-none shadow-sm overflow-hidden`}
                              >
                                <div className="w-[106px] sm:w-[162px] shrink-0 pl-2.5 sm:pl-3.5 text-left">
                                  Klasman
                                </div>
                                <div className="w-[30px] sm:w-[46px] shrink-0 text-center text-[9px] sm:text-[10.5px]">
                                  Ödül
                                </div>
                                <div className="flex-1 min-w-0 pl-2 sm:pl-3">
                                  Lider Yarışmacı
                                </div>
                                <div
                                  className="w-[32px] sm:w-14 shrink-0 flex items-center justify-center"
                                  title="Tam Skor"
                                >
                                  <FootballScoreIcon className="w-[18px] h-[18px] sm:w-[21px] sm:h-[21px]" />
                                </div>
                                <div
                                  className={`w-[40px] sm:w-16 shrink-0 self-stretch flex items-center justify-center ${activeRightHeaderCellCls}`}
                                >
                                  P
                                </div>
                              </div>
                            </div>

                            {/* TEK PARÇA KURUMSAL TABLO GÖVDESİ (RENKLİ MAÇ KARTI YOK, FOTMOB SATIR DÜZENİ) */}
                            <div
                              className={`-mt-2.5 rounded-b-2xl border-x border-b ${ui.cardBg} overflow-hidden tabular-nums`}
                            >
                              <div className={`divide-y ${ui.divider}`}>
                                {leaderItems.map((item) => {
                                  const cLogo = item.player?.favTeam
                                    ? getClubLogoUrl(item.player.favTeam)
                                    : '';
                                  return (
                                    <div
                                      key={item.rowKey}
                                      onClick={item.onJump}
                                      title={`${item.catTitle} tam puan tablosunu aç`}
                                      className={`flex items-center w-full min-h-[43px] sm:min-h-[47px] cursor-pointer transition-colors group ${ui.rowHover}`}
                                    >
                                      {/* 1. SÜTUN: LOGO + KLASMAN İSMİ */}
                                      <div className="w-[106px] sm:w-[162px] shrink-0 py-2 pl-2.5 pr-1 sm:pl-3.5 flex items-center gap-1.5 sm:gap-2 min-w-0">
                                        <span className="w-5 h-5 sm:w-6 sm:h-6 flex items-center justify-center shrink-0">
                                          {item.emblemNode}
                                        </span>
                                        <span className="text-[11px] sm:text-[13px] font-extrabold tracking-tight truncate group-hover:text-[#00985f] transition-colors">
                                          {formatNameByMode(item.catTitle, nameCaseMode)}
                                        </span>
                                      </div>

                                      {/* 2. SÜTUN: ÖDÜL FORMASI */}
                                      <div
                                        className={`w-[30px] sm:w-[46px] shrink-0 self-stretch border-x ${ui.divider} flex items-center justify-center`}
                                      >
                                        {renderPrizeJersey(item.rowKey, item.prizeKit)}
                                      </div>

                                      {/* 3. SÜTUN: LİDER YARIŞMACI (SATIRA TIKLAYINCA İLGİLİ LİGE GİDER) */}
                                      <div className="flex-1 min-w-0 py-2 pl-2 pr-1 sm:px-3">
                                        {item.player ? (
                                          <div className="flex items-center gap-1.5 min-w-0">
                                            {cLogo ? (
                                              <img
                                                src={cLogo}
                                                alt=""
                                                className="w-[18px] h-[18px] sm:w-[21px] sm:h-[21px] object-contain shrink-0"
                                                loading="lazy"
                                              />
                                            ) : (
                                              <span
                                                className={`w-[18px] h-[18px] rounded-full ${ui.subBg} inline-flex items-center justify-center text-[9px] font-bold ${ui.muted} shrink-0`}
                                              >
                                                {stripTrophies(item.player.rawName).slice(0, 2)}
                                              </span>
                                            )}
                                            <span className="text-[12.5px] sm:text-[14.5px] font-bold tracking-[-0.015em] truncate">
                                              {formatNameByMode(item.player.rawName, nameCaseMode)}
                                            </span>
                                            <CorporateChampionBadge name={item.player.rawName} />
                                          </div>
                                        ) : (
                                          <span className={`text-[11px] italic ${ui.muted}`}>
                                            Henüz maç yok
                                          </span>
                                        )}
                                      </div>

                                      {/* 4. SÜTUN: SKOR */}
                                      <div
                                        className={`w-[32px] sm:w-14 shrink-0 self-stretch flex items-center justify-center font-black text-[12px] sm:text-[14px] ${
                                          item.mode === 'SKOR' ? 'text-[#00985f]' : ''
                                        }`}
                                      >
                                        {item.player ? item.player.skor : '-'}
                                      </div>

                                      {/* 5. SÜTUN: PUAN (KURUMSAL GRİ PUAN SÜTUNU) */}
                                      <div
                                        className={`w-[40px] sm:w-16 shrink-0 self-stretch flex items-center justify-center font-black text-[13px] sm:text-[15px] ${
                                          item.mode === 'BONUS' ? 'text-[#00985f]' : ''
                                        } ${ui.ptsCell}`}
                                      >
                                        {item.player
                                          ? item.mode === 'BONUS'
                                            ? `+${item.player.pts}`
                                            : item.player.pts
                                          : '-'}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </>
                        );
                      })()
                    ) : (
                      /* ========================================================= */
                      /* MOD B: SOL ÇERÇEVELİ ◀ MASTER / TURNUVA ▶ KİLİTLİ TABLO   */
                      /* ========================================================= */
                      (() => {
                        const rowsForTable = isSingleTournamentActive
                          ? sortedVipStandings
                          : selectedVipLeague === 'BONUS_ONLY'
                          ? bonusOnlyStandings
                          : activeRows;

                        return (
                          <>
                            <div
                              className={`sticky top-[52px] z-30 -mt-2.5 pt-2 ${stickyBackdropCls}`}
                            >
                              <div
                                className={`rounded-t-2xl border ${tableHeaderBarCls} shadow-sm overflow-hidden`}
                              >
                                <table className="w-full table-fixed text-left border-collapse tabular-nums">
                                  {renderTableColGroup()}
                                  <thead>
                                    <tr className="h-[48px] sm:h-[52px]">
                                      {/* SOL ÇERÇEVELİ KATEGORİ / TURNUVA KUMANDASI (ORTAYA BASINCA PERDE AÇAR) */}
                                      <th
                                        colSpan={2}
                                        className="py-1.5 pl-1 pr-1 sm:pl-1.5 sm:pr-1.5 align-middle"
                                      >
                                        <div
                                          className={`w-full h-[36px] sm:h-[40px] rounded-xl border ${leftSelectorFrameCls} px-0.5 sm:px-1 flex items-center justify-between gap-0.5 sm:gap-1 select-none`}
                                        >
                                          <button
                                            type="button"
                                            onClick={() => cycleStandingsCategory(-1)}
                                            title="Önceki Klasman"
                                            className={`w-[23px] h-7 sm:w-8 sm:h-8 rounded-lg text-[10.5px] sm:text-xs font-black flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform ${arrowBtnCls}`}
                                          >
                                            ◀
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() => setIsVipPickerOpen(true)}
                                            title="Tüm Klasman & Turnuva Perdesini Açmak İçin Dokunun"
                                            className="flex-1 h-7 sm:h-8 rounded-lg flex items-center justify-center gap-1 sm:gap-1.5 min-w-0 px-0.5 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                                          >
                                            {isSingleTournamentActive && activeVipMeta ? (
                                              <>
                                                {renderVipMiniIcon(
                                                  activeVipMeta.key,
                                                  'w-[18px] h-[18px] sm:w-[22px] sm:h-[22px]',
                                                  !isLight
                                                )}
                                                <span
                                                  className={`${
                                                    activeVipMeta.frameLabel.length > 9
                                                      ? 'text-[10px] sm:text-[14px]'
                                                      : 'text-[11.5px] sm:text-[15px]'
                                                  } font-black tracking-tight whitespace-nowrap leading-none`}
                                                >
                                                  {activeVipMeta.frameLabel}
                                                </span>
                                              </>
                                            ) : selectedVipLeague === 'BONUS_ONLY' ? (
                                              <>
                                                <BonusCoinIcon className="w-[19px] h-[19px] sm:w-[23px] sm:h-[23px]" />
                                                <span className="text-[11.5px] sm:text-[15px] font-black tracking-tight whitespace-nowrap leading-none">
                                                  BONUS
                                                </span>
                                              </>
                                            ) : (
                                              <>
                                                {currentStep.cat === 'MASTER' && (
                                                  <MasterLaurelIcon className="w-[19px] h-[19px] sm:w-[25px] sm:h-[25px]" />
                                                )}
                                                {currentStep.cat === 'DFO' && (
                                                  <FifaBadgeIcon className="w-[24px] h-[11px] sm:w-[32px] sm:h-[15px]" />
                                                )}
                                                {currentStep.cat === 'TFF' && (
                                                  <TffBadgeIcon className="w-[17px] h-[20px] sm:w-[21px] sm:h-[24px]" />
                                                )}
                                                {currentStep.cat === 'SKOR' &&
                                                  currentStep.sub === 'M' && (
                                                    <FootballScoreIcon className="w-[18px] h-[18px] sm:w-[23px] sm:h-[23px]" />
                                                  )}
                                                {currentStep.cat === 'SKOR' &&
                                                  currentStep.sub === 'TFF' && (
                                                    <TffBadgeIcon className="w-[17px] h-[20px] sm:w-[21px] sm:h-[24px]" />
                                                  )}
                                                {currentStep.cat === 'SKOR' &&
                                                  currentStep.sub === 'DFO' && (
                                                    <FifaBadgeIcon className="w-[22px] h-[10.5px] sm:w-[30px] sm:h-[14px]" />
                                                  )}

                                                <span
                                                  className={`${
                                                    currentStep.label.length > 6
                                                      ? 'text-[10.5px] sm:text-[14.5px]'
                                                      : 'text-[12px] sm:text-[15.5px]'
                                                  } font-black tracking-tight whitespace-nowrap leading-none`}
                                                >
                                                  {currentStep.label}
                                                </span>
                                              </>
                                            )}
                                            <span className="text-[8.5px] sm:text-[9.5px] opacity-65 shrink-0">
                                              ▼
                                            </span>
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() => cycleStandingsCategory(1)}
                                            title="Sonraki Klasman"
                                            className={`w-[23px] h-7 sm:w-8 sm:h-8 rounded-lg text-[10.5px] sm:text-xs font-black flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform ${arrowBtnCls}`}
                                          >
                                            ▶
                                          </button>
                                        </div>
                                      </th>

                                      {/* YEŞİL CANLI SÜTUNU */}
                                      {effectiveLiveColVisible && (
                                        <th className="py-1.5 px-0 text-center align-middle text-[12.5px] sm:text-[14.5px] font-black text-[#00985f]">
                                          <span className="inline-flex items-center justify-center gap-0.5">
                                            <span className="w-1.5 h-1.5 rounded-full bg-[#00985f] animate-pulse shrink-0" />
                                            <span>C</span>
                                          </span>
                                        </th>
                                      )}

                                      {/* EK SÜTUN (YALNIZCA UEFA MASTER'DA ŞAMPİYONLAR LİGİ) */}
                                      {isUefaMasterSelected && (
                                        <th className="py-1.5 px-0 text-center align-middle">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setSelectedVipLeague('UCL');
                                              triggerUefaAnthem('UCL');
                                            }}
                                            title="Şampiyonlar Ligi Puanı"
                                            className="inline-flex items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                                          >
                                            {renderVipMiniIcon(
                                              'UCL',
                                              'w-[17px] h-[17px] sm:w-[21px] sm:h-[21px]',
                                              !isLight
                                            )}
                                          </button>
                                        </th>
                                      )}

                                      {/* SÜTUN 1 (MASTER'DA FIFA | UEFA MASTER'DA AVRUPA LİGİ) */}
                                      <th className="py-1.5 px-0 text-center align-middle">
                                        {isUefaMasterSelected ? (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setSelectedVipLeague('UEL');
                                              triggerUefaAnthem('UEL');
                                            }}
                                            title="Avrupa Ligi Puanı"
                                            className="inline-flex items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                                          >
                                            {renderVipMiniIcon(
                                              'UEL',
                                              'w-[17px] h-[17px] sm:w-[21px] sm:h-[21px]',
                                              !isLight
                                            )}
                                          </button>
                                        ) : selectedVipLeague === null && categoryTab === 'MASTER' ? (
                                          <button
                                            type="button"
                                            onClick={() => setCategoryTab('DFO')}
                                            title="FIFA Puan Sıralaması"
                                            className="inline-flex items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                                          >
                                            <FifaBadgeIcon className="w-[24px] h-[11px] sm:w-[33px] sm:h-[15px]" />
                                          </button>
                                        ) : null}
                                      </th>

                                      {/* SÜTUN 2 (MASTER'DA TFF | UEFA MASTER'DA KONFERANS LİGİ) */}
                                      <th className="py-1.5 px-0 text-center align-middle">
                                        {isUefaMasterSelected ? (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setSelectedVipLeague('UECL');
                                              triggerUefaAnthem('UECL');
                                            }}
                                            title="Konferans Ligi Puanı"
                                            className="inline-flex items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                                          >
                                            {renderVipMiniIcon(
                                              'UECL',
                                              'w-[17px] h-[17px] sm:w-[21px] sm:h-[21px]',
                                              !isLight
                                            )}
                                          </button>
                                        ) : selectedVipLeague === null && categoryTab === 'MASTER' ? (
                                          <button
                                            type="button"
                                            onClick={() => setCategoryTab('TFF')}
                                            title="TFF Puan Sıralaması"
                                            className="inline-flex items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                                          >
                                            <TffBadgeIcon className="w-[18px] h-[21px] sm:w-[22px] sm:h-[25px]" />
                                          </button>
                                        ) : null}
                                      </th>

                                      {/* SÜTUN 3 (MASTER'DA SKOR | MASTER SKOR'DA FIFA | UEFA MASTER'DA ULUSLAR LİGİ) */}
                                      <th className="py-1.5 px-0 text-center align-middle">
                                        {isUefaMasterSelected ? (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setSelectedVipLeague('UNL');
                                              triggerUefaAnthem('UNL');
                                            }}
                                            title="UEFA Uluslar Ligi Puanı"
                                            className="inline-flex items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                                          >
                                            {renderVipMiniIcon(
                                              'UNL',
                                              'w-[17px] h-[17px] sm:w-[21px] sm:h-[21px]',
                                              !isLight
                                            )}
                                          </button>
                                        ) : selectedVipLeague === null && categoryTab === 'MASTER' ? (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setCategoryTab('SKOR');
                                              setSkorSubTab('M');
                                            }}
                                            title="Skor Sıralaması"
                                            className="inline-flex items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                                          >
                                            <FootballScoreIcon className="w-[19px] h-[19px] sm:w-[23px] sm:h-[23px]" />
                                          </button>
                                        ) : selectedVipLeague === null &&
                                          categoryTab === 'SKOR' &&
                                          skorSubTab === 'M' ? (
                                          <button
                                            type="button"
                                            onClick={() => setSkorSubTab('DFO')}
                                            title="FIFA Skor Sıralaması"
                                            className="inline-flex items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                                          >
                                            <FifaBadgeIcon className="w-[23px] h-[11px] sm:w-[32px] sm:h-[15px]" />
                                          </button>
                                        ) : null}
                                      </th>

                                      {/* SÜTUN 4 (TURNUVALARDA SKOR TOPU | MASTER'DA BONUS | FIFA/TFF'DE SKOR TOPU) */}
                                      <th className="py-1.5 px-0 text-center align-middle">
                                        {isSingleTournamentActive ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setVipSortBy((prev) =>
                                                prev === 'SKOR' ? 'PUAN' : 'SKOR'
                                              )
                                            }
                                            title="Skor Adedine Göre Sırala"
                                            className={`inline-flex items-center justify-center hover:scale-110 transition-transform cursor-pointer ${
                                              vipSortBy === 'SKOR'
                                                ? 'ring-2 ring-[#00985f] rounded-full'
                                                : ''
                                            }`}
                                          >
                                            <FootballScoreIcon className="w-[19px] h-[19px] sm:w-[23px] sm:h-[23px]" />
                                          </button>
                                        ) : selectedVipLeague === 'BONUS_ONLY' ? (
                                          <span
                                            title="Toplam Skor"
                                            className="inline-flex items-center justify-center"
                                          >
                                            <FootballScoreIcon className="w-[19px] h-[19px] sm:w-[23px] sm:h-[23px]" />
                                          </span>
                                        ) : categoryTab === 'MASTER' ? (
                                          <span
                                            title="Bonus Puanı"
                                            className="inline-flex items-center justify-center"
                                          >
                                            <BonusCoinIcon className="w-[20px] h-[20px] sm:w-[24px] sm:h-[24px]" />
                                          </span>
                                        ) : categoryTab === 'DFO' || categoryTab === 'TFF' ? (
                                          <span
                                            title={
                                              categoryTab === 'DFO'
                                                ? 'FIFA Tam Skor'
                                                : 'TFF Tam Skor'
                                            }
                                            className="inline-flex items-center justify-center"
                                          >
                                            <FootballScoreIcon className="w-[19px] h-[19px] sm:w-[23px] sm:h-[23px]" />
                                          </span>
                                        ) : categoryTab === 'SKOR' && skorSubTab === 'M' ? (
                                          <button
                                            type="button"
                                            onClick={() => setSkorSubTab('TFF')}
                                            title="TFF Skor Sıralaması"
                                            className="inline-flex items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                                          >
                                            <TffBadgeIcon className="w-[18px] h-[21px] sm:w-[22px] sm:h-[25px]" />
                                          </button>
                                        ) : null}
                                      </th>

                                      {/* EN SAĞ ANA PUAN SÜTUNU */}
                                      <th
                                        className={`py-1.5 px-0 text-center align-middle ${activeRightHeaderCellCls}`}
                                      >
                                        {isSingleTournamentActive && activeVipMeta ? (
                                          <button
                                            type="button"
                                            onClick={() => setVipSortBy('PUAN')}
                                            title={`${activeVipMeta.shortLabel} Puanı`}
                                            className="inline-flex items-center justify-center cursor-pointer"
                                          >
                                            {renderVipMiniIcon(
                                              activeVipMeta.key,
                                              'w-[21px] h-[21px] sm:w-[25px] sm:h-[25px]',
                                              !isLight
                                            )}
                                          </button>
                                        ) : selectedVipLeague === 'BONUS_ONLY' ? (
                                          <span className="inline-flex items-center justify-center">
                                            <BonusCoinIcon className="w-[20px] h-[20px] sm:w-[24px] sm:h-[24px]" />
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center justify-center">
                                            {categoryTab === 'DFO' ? (
                                              <FifaBadgeIcon className="w-[26px] h-[12px] sm:w-[35px] sm:h-[16px]" />
                                            ) : categoryTab === 'TFF' ? (
                                              <TffBadgeIcon className="w-[19px] h-[22px] sm:w-[23px] sm:h-[26px]" />
                                            ) : categoryTab === 'SKOR' ? (
                                              <FootballScoreIcon className="w-[20px] h-[20px] sm:w-[24px] sm:h-[24px]" />
                                            ) : (
                                              <MasterLaurelIcon className="w-[22px] h-[22px] sm:w-[27px] sm:h-[27px]" />
                                            )}
                                          </span>
                                        )}
                                      </th>
                                    </tr>
                                  </thead>
                                </table>
                              </div>
                            </div>

                            {/* KAYAN TABLO GÖVDESİ */}
                            <div
                              className={`-mt-2.5 rounded-b-2xl border-x border-b ${ui.cardBg} overflow-hidden`}
                            >
                              {isWaitingWeekData && !isSingleTournamentActive ? (
                                <div className={`p-10 text-center text-xs font-bold ${ui.muted}`}>
                                  {archiveWeek}. Hafta verileri yükleniyor...
                                </div>
                              ) : rowsForTable.length === 0 ? (
                                <div className={`p-10 text-center text-xs font-bold ${ui.muted}`}>
                                  {isSingleTournamentActive
                                    ? `Bu kapsamda henüz ${activeVipMeta?.shortLabel || ''} puanı oluşmadı.`
                                    : `${archiveWeek}. Haftada bu kategoride henüz puan veya skor alan yarışmacı bulunmuyor.`}
                                </div>
                              ) : (
                                <table className="w-full table-fixed text-left border-collapse tabular-nums">
                                  {renderTableColGroup()}
                                  <tbody className={`divide-y ${ui.divider}`}>
                                    {rowsForTable.map((row: any) => {
                                      const logo = row.favTeam ? getClubLogoUrl(row.favTeam) : '';

                                      const liveVal = isSingleTournamentActive
                                        ? vipSortBy === 'SKOR'
                                          ? row.liveAddSkor
                                          : row.liveAddPts
                                        : categoryTab === 'DFO'
                                        ? row.liveAddDfoPts
                                        : categoryTab === 'TFF'
                                        ? row.liveAddTffPts
                                        : categoryTab === 'SKOR'
                                        ? skorSubTab === 'DFO'
                                          ? row.liveAddDfoSkor
                                          : skorSubTab === 'TFF'
                                          ? row.liveAddTffSkor
                                          : row.liveAddSkor
                                        : row.liveAddPts;

                                      const mainVal = isSingleTournamentActive
                                        ? row.lgPts
                                        : selectedVipLeague === 'BONUS_ONLY'
                                        ? `+${row.bonus}`
                                        : categoryTab === 'DFO'
                                        ? row.dfo
                                        : categoryTab === 'TFF'
                                        ? row.tff
                                        : categoryTab === 'SKOR'
                                        ? skorSubTab === 'DFO'
                                          ? row.dfoSkor
                                          : skorSubTab === 'TFF'
                                          ? row.tffSkor
                                          : row.skor
                                        : row.master;

                                      const isZeroVip =
                                        isSingleTournamentActive &&
                                        row.lgPts === 0 &&
                                        row.lgSkor === 0;

                                      return (
                                        <tr
                                          key={`${standingsScope}-${selectedVipLeague || categoryTab}-${skorSubTab}-${row.id}`}
                                          onClick={() => openPlayerDossier(row.id)}
                                          className={`${ui.rowHover} ${
                                            isZeroVip ? 'opacity-55 hover:opacity-100' : ''
                                          } cursor-pointer transition-colors`}
                                        >
                                          <td className="py-2.5 pl-1 pr-0.5 text-center text-[12px] sm:text-[14px] font-extrabold">
                                            {row.displayRank}
                                          </td>
                                          <td className="py-2.5 pl-1 pr-0.5">
                                            <div className="flex items-center gap-1 min-w-0">
                                              {logo ? (
                                                <img
                                                  src={logo}
                                                  alt=""
                                                  className="w-[19px] h-[19px] sm:w-[22px] sm:h-[22px] object-contain shrink-0"
                                                  loading="lazy"
                                                />
                                              ) : (
                                                <span
                                                  className={`w-[19px] h-[19px] rounded-full ${ui.subBg} inline-flex items-center justify-center text-[9px] font-bold ${ui.muted} shrink-0`}
                                                >
                                                  {stripTrophies(row.rawName).slice(0, 2)}
                                                </span>
                                              )}
                                              <span className="text-[13px] sm:text-[15px] font-bold tracking-[-0.015em] truncate leading-tight">
                                                {formatNameByMode(row.rawName, nameCaseMode)}
                                              </span>
                                              <CorporateChampionBadge name={row.rawName} />
                                            </div>
                                          </td>

                                          {effectiveLiveColVisible && (
                                            <td className="py-2.5 px-0 text-center">
                                              {liveVal > 0 ? (
                                                <span className="inline-flex items-center justify-center min-w-[20px] px-1 py-[2.5px] rounded-md bg-[#00985f] text-white text-[10px] font-black leading-none">
                                                  +{liveVal}
                                                </span>
                                              ) : (
                                                <span className={`text-[11px] opacity-35 ${ui.muted}`}>
                                                  -
                                                </span>
                                              )}
                                            </td>
                                          )}

                                          {/* EK SÜTUN VERİSİ (YALNIZCA UEFA MASTER'DA ŞAMPİYONLAR LİGİ) */}
                                          {isUefaMasterSelected && (
                                            <td className="py-2.5 px-0 text-center text-[11px] sm:text-[13.5px] font-extrabold">
                                              {row.uclPts}
                                            </td>
                                          )}

                                          {/* SÜTUN 1 VERİSİ */}
                                          <td className="py-2.5 px-0 text-center text-[11px] sm:text-[14px] font-extrabold">
                                            {isUefaMasterSelected
                                              ? row.uelPts
                                              : selectedVipLeague === null && categoryTab === 'MASTER'
                                              ? row.dfo
                                              : ''}
                                          </td>

                                          {/* SÜTUN 2 VERİSİ */}
                                          <td className="py-2.5 px-0 text-center text-[11px] sm:text-[14px] font-extrabold">
                                            {isUefaMasterSelected
                                              ? row.ueclPts
                                              : selectedVipLeague === null && categoryTab === 'MASTER'
                                              ? row.tff
                                              : ''}
                                          </td>

                                          {/* SÜTUN 3 VERİSİ */}
                                          <td className="py-2.5 px-0 text-center text-[11px] sm:text-[14px] font-black">
                                            {isUefaMasterSelected
                                              ? row.unlPts
                                              : selectedVipLeague === null && categoryTab === 'MASTER'
                                              ? row.skor
                                              : selectedVipLeague === null &&
                                                categoryTab === 'SKOR' &&
                                                skorSubTab === 'M'
                                              ? row.dfoSkor
                                              : ''}
                                          </td>

                                          {/* SÜTUN 4 VERİSİ */}
                                          <td className="py-2.5 px-0 text-center text-[11.5px] sm:text-[14px] font-black">
                                            {isSingleTournamentActive ? (
                                              row.lgSkor
                                            ) : selectedVipLeague === 'BONUS_ONLY' ? (
                                              row.skor
                                            ) : categoryTab === 'MASTER' ? (
                                              <span className="text-[#00985f]">
                                                {row.bonus > 0 ? `+${row.bonus}` : '0'}
                                              </span>
                                            ) : categoryTab === 'DFO' ? (
                                              row.dfoSkor
                                            ) : categoryTab === 'TFF' ? (
                                              row.tffSkor
                                            ) : categoryTab === 'SKOR' && skorSubTab === 'M' ? (
                                              row.tffSkor
                                            ) : (
                                              ''
                                            )}
                                          </td>

                                          {/* EN SAĞ ANA SÜTUN VERİSİ */}
                                          <td
                                            className={`py-2.5 px-0 text-center text-[13.5px] sm:text-[15.5px] font-black ${
                                              selectedVipLeague === 'BONUS_ONLY'
                                                ? 'text-[#00985f]'
                                                : ''
                                            } ${ui.ptsCell}`}
                                          >
                                            {mainVal}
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
                      })()
                    )}
                  </>
                );
              })()}

              {/* ----------------------------------------------------------- */}
              {/* ALT SEKME 4: LİGLER (MERKEZ PORTAL 1:1 PANO + VAR & OYUNCU) */}
              {/* ----------------------------------------------------------- */}
              {bottomTab === 'LIGLER' && (
                <CorporateWorldLeaguesPanel
                  visualMode={visualMode}
                  isAdminUser={isAdminUser}
                  onOpenMatch={(fixId, stShort) =>
                    openFotmobMatchModal(fixId, stShort || 'FT')
                  }
                  onOpenPlayer={(pid, pName, pPhoto, tName, tLogo) =>
                    openFootballPlayerProfile(pid, pName, pPhoto, tName, tLogo)
                  }
                />
              )}

              {/* ----------------------------------------------------------- */}
              {/* ALT SEKME 5: DAHA FAZLA (ARMAYA TIKLAYIP KULÜP DEĞİŞTİRME)  */}
              {/* ----------------------------------------------------------- */}
              {bottomTab === 'DAHA_FAZLA' && (
                <div className="flex flex-col gap-3">
                  {/* KULLANICI HESAP KARTI (KULÜP ARMASINA TIKLAYINCA ARMA SEÇİCİ AÇILIR) */}
                  <div className={`rounded-2xl border ${ui.cardBg} p-4 flex items-center justify-between gap-3`}>
                    <div className="flex items-center gap-3.5 min-w-0">
                      {(() => {
                        const uid = session?.userId ? String(session.userId) : '';
                        const fav = uid ? accountsMap[uid]?.favTeam || '' : '';
                        const logo = fav ? getClubLogoUrl(fav) : '';

                        return (
                          <button
                            type="button"
                            onClick={() => {
                              if (uid) {
                                setClubPickerSearch('');
                                setIsClubPickerOpen(true);
                              }
                            }}
                            title="Kulüp armanızı değiştirmek için dokunun"
                            className="relative group w-12 h-12 rounded-2xl border border-[#3a3a3a] bg-[#252525]/60 flex items-center justify-center shrink-0 cursor-pointer hover:border-[#26d07c] transition-colors"
                          >
                            {logo ? (
                              <img
                                src={logo}
                                alt={fav}
                                className="w-9 h-9 object-contain group-hover:scale-105 transition-transform"
                              />
                            ) : (
                              <span className="font-bold text-xs">Arma</span>
                            )}
                            <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#00985f] text-white text-[10px] flex items-center justify-center shadow">
                              ✎
                            </span>
                          </button>
                        );
                      })()}

                      <div className="min-w-0">
                        <div className="text-sm font-bold flex items-center gap-1.5 truncate">
                          <span>
                            {session?.name
                              ? formatNameByMode(session.name, nameCaseMode)
                              : 'Misafir Kullanıcı'}
                          </span>
                          {session?.name && <CorporateChampionBadge name={session.name} />}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (session?.userId) {
                              setClubPickerSearch('');
                              setIsClubPickerOpen(true);
                            }
                          }}
                          className="text-xs text-[#26d07c] font-semibold mt-0.5 cursor-pointer hover:underline text-left"
                        >
                          {(() => {
                            const uid = session?.userId ? String(session.userId) : '';
                            const fav = uid ? accountsMap[uid]?.favTeam || '' : '';
                            return fav
                              ? `${formatNameByMode(fav, nameCaseMode)} • Armayı Değiştir`
                              : 'Kulüp Arması Seç →';
                          })()}
                        </button>
                      </div>
                    </div>

                    {session?.userId && (
                      <button
                        type="button"
                        onClick={() => openPlayerDossier(String(session.userId))}
                        className="px-3 py-1.5 rounded-full text-xs font-bold bg-[#00985f] text-white cursor-pointer shrink-0"
                      >
                        Sezon Karnem
                      </button>
                    )}
                  </div>

                  {/* GÖRÜNÜM VE SES AYARLARI */}
                  <div className={`rounded-2xl border ${ui.cardBg} divide-y ${ui.divider} overflow-hidden text-sm`}>
                    <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-medium">Canlı Gol Sesi</div>
                        <div className={`text-[11px] ${ui.muted}`}>
                          Tüm maçlarda veya sadece ⭐ favori maçlarında çaldır
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            { id: 'OFF', label: '🔇 Kapalı' },
                            { id: 'ALL', label: '🔊 Tümü' },
                            { id: 'FAV', label: '⭐ Favoriler' }
                          ] as const
                        ).map((sm) => {
                          const curMode = !soundEnabled
                            ? 'OFF'
                            : soundOnlyFavorites
                            ? 'FAV'
                            : 'ALL';
                          const isAct = curMode === sm.id;
                          return (
                            <button
                              key={sm.id}
                              type="button"
                              onClick={() => {
                                if (sm.id === 'OFF') {
                                  setSoundEnabled(false);
                                  setSoundOnlyFavorites(false);
                                  localStorage.setItem('etml_goal_sound_on', '0');
                                  localStorage.setItem('etml_goal_sound_fav_only', '0');
                                } else if (sm.id === 'ALL') {
                                  setSoundEnabled(true);
                                  setSoundOnlyFavorites(false);
                                  localStorage.setItem('etml_goal_sound_on', '1');
                                  localStorage.setItem('etml_goal_sound_fav_only', '0');
                                  playGoalSound(true);
                                } else {
                                  setSoundEnabled(true);
                                  setSoundOnlyFavorites(true);
                                  localStorage.setItem('etml_goal_sound_on', '1');
                                  localStorage.setItem('etml_goal_sound_fav_only', '1');
                                  playGoalSound(true);
                                }
                              }}
                              className={`px-2.5 py-1 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                                isAct
                                  ? sm.id === 'FAV'
                                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                                    : 'bg-[#26d07c] text-[#0f0f0f] border-[#26d07c]'
                                  : ui.pillIdle
                              }`}
                            >
                              {sm.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">Tema Modu</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: 'etml-classic', label: 'Klasik ETML' },
                            { id: 'fotmob', label: 'FotMob Gri' },
                            { id: 'ebook-light', label: 'E-Kitap Açık' },
                            { id: 'ebook-dark', label: 'Tam Siyah' }
                          ] as const
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setVisualMode(m.id);
                              localStorage.setItem('etml_corp_test_visual', m.id);
                            }}
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                              visualMode === m.id ? ui.pillActive : ui.pillIdle
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="px-4 py-3.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-medium">Sayfa Boyutu</div>
                        <div className={`text-[11px] ${ui.muted}`}>
                          Çerçeveden taşmadan büyüt / küçült
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                        <button
                          type="button"
                          disabled={uiScaleStep <= -2}
                          onClick={() => changeUiScaleStep(uiScaleStep - 1)}
                          className={`w-8 h-8 rounded-full font-black text-sm border flex items-center justify-center cursor-pointer disabled:opacity-35 ${ui.pillIdle}`}
                        >
                          −
                        </button>

                        <button
                          type="button"
                          onClick={() => changeUiScaleStep(0)}
                          title="Standart boyuta sıfırlamak için dokunun"
                          className={`min-w-[78px] px-2.5 py-1.5 rounded-full text-xs font-extrabold border text-center cursor-pointer ${
                            uiScaleStep === 0 ? ui.pillIdle : ui.pillActive
                          }`}
                        >
                          {uiScaleStep === 0
                            ? 'Standart'
                            : uiScaleStep > 0
                            ? `+${uiScaleStep}`
                            : `${uiScaleStep}`}
                        </button>

                        <button
                          type="button"
                          disabled={uiScaleStep >= 3}
                          onClick={() => changeUiScaleStep(uiScaleStep + 1)}
                          className={`w-8 h-8 rounded-full font-black text-sm border flex items-center justify-center cursor-pointer disabled:opacity-35 ${ui.pillIdle}`}
                        >
                          +
                        </button>
                      </div>
                    </div>

                    </div>

                  {/* YÖNETİM, ARŞİV VE DOĞRUDAN ÇIKIŞ YAP */}
                  <div className={`rounded-2xl border ${ui.cardBg} divide-y ${ui.divider} overflow-hidden text-sm`}>
                    {isAdminUser && (
                      <>
                        <Link
                          href="/admin"
                          className={`px-4 py-3.5 flex items-center justify-between font-semibold text-[#26d07c] ${ui.rowHover}`}
                        >
                          <span>🛡️ Yönetim Paneli (Admin)</span>
                          <span>›</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              sessionStorage.setItem('etml_open_logo_admin_pending', '1');
                            } catch {}
                            setBottomTab('LIGLER');
                            setTimeout(() => {
                              window.dispatchEvent(new Event('etml-open-logo-admin'));
                            }, 60);
                          }}
                          className={`w-full px-4 py-3.5 flex items-center justify-between font-semibold text-amber-400 cursor-pointer text-left ${ui.rowHover}`}
                        >
                          <span>🎨 Kulüp Logoları Müdahale Paneli (Logo Admin)</span>
                          <span>›</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openLeagueThemeStudio('')}
                          className={`w-full px-4 py-3.5 flex items-center justify-between font-semibold text-sky-400 cursor-pointer text-left ${ui.rowHover}`}
                        >
                          <span>🖼️ Lig Logoları &amp; Maç Kartı Tema Stüdyosu</span>
                          <span>›</span>
                        </button>
                      </>
                    )}
                    <Link
                      href="/yeni-arsiv"
                      className={`px-4 py-3.5 flex items-center justify-between font-medium ${ui.rowHover}`}
                    >
                      <span>20 Lig & UEFA Klasman Arşivi</span>
                      <span className={ui.muted}>›</span>
                    </Link>
                    <Link
                      href="/canli"
                      onClick={() => {
                        try {
                          if (session?.userId) {
                            sessionStorage.setItem(
                              'etml_stay_legacy_uid',
                              String(session.userId).trim()
                            );
                          }
                        } catch {}
                      }}
                      className={`px-4 py-3.5 flex items-center justify-between font-medium ${ui.rowHover}`}
                    >
                      <span>← Mevcut Klasik ETML Görünümüne Dön</span>
                      <span className={ui.muted}>›</span>
                    </Link>
                    <button
                      type="button"
                      onClick={handleCorporateLogout}
                      className="w-full px-4 py-3.5 flex items-center justify-between font-bold text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer text-left"
                    >
                      <span>🚪 Oturumu Kapat (Çıkış Yap)</span>
                      <span>›</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
        </div>

        {/* ================================================================= */}
        {/* FOTMOB SABİT ALT 5'Lİ NAVİGASYON BARI (CANLI TAM ORTADA)          */}
        {/* ================================================================= */}
        <nav
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          className={`etml-ls-autohide fixed bottom-0 left-0 right-0 z-50 border-t ${ui.navBg} backdrop-blur-md`}
        >
          <div className="max-w-[780px] mx-auto px-2 py-1.5 grid grid-cols-5 items-center">
            <button
              type="button"
              onClick={() => setBottomTab('PUANLAR')}
              className={`py-1 flex flex-col items-center justify-center gap-1 cursor-pointer ${
                bottomTab === 'PUANLAR' ? 'text-[#26d07c]' : ui.muted
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-[21px] h-[21px] fill-none stroke-current" strokeWidth="2">
                <path d="M4 19h16M7 16v-5M12 16V7M17 16v-8" strokeLinecap="round" />
              </svg>
              <span className="text-[10.5px] font-semibold leading-none">Puanlar</span>
            </button>

            <button
              type="button"
              onClick={() => setBottomTab('TAHMIN')}
              className={`py-1 flex flex-col items-center justify-center gap-1 cursor-pointer ${
                bottomTab === 'TAHMIN' ? 'text-[#26d07c]' : ui.muted
              }`}
            >
              <div className="relative">
                <svg viewBox="0 0 24 24" className="w-[21px] h-[21px] fill-none stroke-current" strokeWidth="2">
                  <circle cx="12" cy="12" r="8.5" />
                  <circle cx="12" cy="12" r="4.5" />
                  <circle cx="12" cy="12" r="1.4" fill="currentColor" />
                </svg>
                {missingPredSummary && missingPredSummary.totalOpenMissing > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[9.5px] font-black flex items-center justify-center leading-none tabular-nums shadow">
                    {missingPredSummary.totalOpenMissing}
                  </span>
                )}
              </div>
              <span className="text-[10.5px] font-semibold leading-none">Tahmin</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setBottomTab('MACLAR');
                setSelectedDateStr('');
              }}
              className={`py-1 flex flex-col items-center justify-center gap-1 cursor-pointer ${
                bottomTab === 'MACLAR' ? 'text-[#26d07c]' : ui.muted
              }`}
            >
              <div className="relative">
                <svg viewBox="0 0 24 24" className="w-[22px] h-[22px] fill-none stroke-current" strokeWidth="2.1">
                  <rect x="2.5" y="5" width="19" height="14" rx="2" />
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <circle cx="12" cy="12" r="2.6" />
                </svg>
                {totalLiveCountNow > 0 && (
                  <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#26d07c] animate-pulse" />
                )}
              </div>
              <span className="text-[10.5px] font-bold leading-none">Canlı</span>
            </button>

            <button
              type="button"
              onClick={() => setBottomTab('LIGLER')}
              className={`py-1 flex flex-col items-center justify-center gap-1 cursor-pointer ${
                bottomTab === 'LIGLER' ? 'text-[#26d07c]' : ui.muted
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-[21px] h-[21px] fill-none stroke-current" strokeWidth="2">
                <path d="M7 4h10v4.5a5 5 0 0 1-10 0V4z" />
                <path d="M7 6H4.5a2 2 0 0 0 0 4H7M17 6h2.5a2 2 0 0 1 0 4H17" />
                <path d="M12 13.5V18M8.5 18h7" strokeLinecap="round" />
              </svg>
              <span className="text-[10.5px] font-semibold leading-none">Ligler</span>
            </button>

            <button
              type="button"
              onClick={() => setBottomTab('DAHA_FAZLA')}
              className={`py-1 flex flex-col items-center justify-center gap-1 cursor-pointer ${
                bottomTab === 'DAHA_FAZLA' ? 'text-[#26d07c]' : ui.muted
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-[21px] h-[21px] fill-none stroke-current" strokeWidth="2.2">
                <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
              </svg>
              <span className="text-[10.5px] font-semibold leading-none">Daha fazla</span>
            </button>
          </div>
        </nav>
      </div>

      {/* =================================================================== */}
      {/* SİTEYE GİRİŞ: GÜNDE 1 KEZ HATIRLATMA & SON 2 SAAT ALARM PENCERESİ   */}
      {/* =================================================================== */}
      {isMissingAlertOpen && missingPredSummary && (
        <div
          onClick={acknowledgeMissingAlert}
          className="fixed inset-0 z-[295] bg-black/80 backdrop-blur-xs flex items-center justify-center p-3.5 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-3xl border ${
              missingPredSummary.isTwoHourAlarm
                ? 'border-rose-500/80 ring-2 ring-rose-500/40'
                : 'border-white/15'
            } bg-[#12141a] text-white shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col`}
          >
            {/* ÜST RENKLİ BAŞLIK ŞERİDİ */}
            <div
              className={`px-5 py-4 border-b border-white/10 ${
                missingPredSummary.isTwoHourAlarm
                  ? 'bg-gradient-to-r from-[#5c061c] via-rose-600/45 to-[#2b040c]'
                  : missingPredSummary.isBrandNewBulletin
                  ? 'bg-gradient-to-r from-[#063b27] via-[#00985f]/40 to-[#0c1d36]'
                  : 'bg-gradient-to-r from-[#451a03] via-amber-600/30 to-[#3b0712]'
              } flex items-start justify-between gap-3`}
            >
              <div className="flex flex-col gap-1">
                <span
                  className={`self-start px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                    missingPredSummary.isTwoHourAlarm
                      ? 'bg-rose-600 text-white border-rose-300 animate-pulse'
                      : missingPredSummary.isBrandNewBulletin
                      ? 'bg-[#00985f] text-white border-[#4ade80]'
                      : 'bg-amber-400 text-slate-950 border-amber-200'
                  }`}
                >
                  {missingPredSummary.isTwoHourAlarm
                    ? '🚨 SON 2 SAAT ALARMI'
                    : missingPredSummary.isBrandNewBulletin
                    ? '📢 GÜNLÜK BÜLTEN HATIRLATMASI'
                    : '🔔 GÜNLÜK TAHMİN HATIRLATMASI'}
                </span>

                <h3 className="text-base sm:text-lg font-black tracking-tight mt-0.5">
                  {missingPredSummary.isTwoHourAlarm
                    ? `2 Saat İçinde Kapanacak ${missingPredSummary.urgentCount2h} Maçınız Boş!`
                    : missingPredSummary.isBrandNewBulletin
                    ? `${missingPredSummary.primary.weekNum}. Hafta Bülteni Açıldı!`
                    : `Tahmin Girilmeyen ${missingPredSummary.primary.openMissingMatches.length} Maçınız Var!`}
                </h3>

                <p className="text-xs text-slate-200 leading-snug">
                  {session?.name ? (
                    <strong className="text-white">
                      {formatNameByMode(session.name, nameCaseMode)},{' '}
                    </strong>
                  ) : null}
                  {missingPredSummary.isTwoHourAlarm
                    ? 'aşağıdaki müsabakaların kapanmasına 2 saatten az süre kaldı ve henüz skor tahmininiz bulunmuyor!'
                    : missingPredSummary.isBrandNewBulletin
                    ? `${missingPredSummary.primary.weekNum}. Hafta bülteninde henüz hiçbir müsabakaya skor girmediniz.`
                    : `${missingPredSummary.primary.weekNum}. Hafta bülteninde ${missingPredSummary.primary.filledInWeek}/${missingPredSummary.primary.totalInWeek} maçı doldurdunuz; açık olan ${missingPredSummary.primary.openMissingMatches.length} maçınız bekliyor.`}
                </p>
              </div>

              <button
                type="button"
                onClick={acknowledgeMissingAlert}
                className="w-8 h-8 rounded-full bg-black/40 hover:bg-rose-600 border border-white/15 text-xs font-black flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                title="Kapat"
              >
                ✕
              </button>
            </div>

            {/* ORTA GÖVDE: KAPANMA SAYACI + EKSİK MAÇ ÖNİZLEMESİ */}
            <div className="p-4 sm:p-5 flex flex-col gap-3.5">
              <div
                className={`rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2 tabular-nums ${
                  missingPredSummary.isTwoHourAlarm
                    ? 'border-rose-500/75 bg-rose-500/20 text-rose-100'
                    : 'border-white/10 bg-white/[0.04] text-slate-200'
                }`}
              >
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <span>{missingPredSummary.isTwoHourAlarm ? '🚨' : '⏱'}</span>
                  <span>İlk Maçın Kapanmasına:</span>
                </span>
                <span
                  className={`text-xs sm:text-[13px] font-black ${
                    missingPredSummary.isTwoHourAlarm
                      ? 'text-rose-300 animate-pulse'
                      : 'text-[#34d399]'
                  }`}
                >
                  {missingPredSummary.remainLabel}
                </span>
              </div>

              {/* OYNANMAYAN İLK 3 MAÇIN ARMALI LİSTESİ */}
              <div className="flex flex-col gap-1.5">
                <div className="text-[11px] font-extrabold text-slate-400 flex items-center justify-between">
                  <span>
                    {missingPredSummary.isTwoHourAlarm
                      ? 'Son 2 Saat İçindeki Boş Müsabakalar'
                      : 'Skor Bekleyen Açık Müsabakalar'}
                  </span>
                  <span
                    className={`tabular-nums ${
                      missingPredSummary.isTwoHourAlarm ? 'text-rose-400' : 'text-amber-300'
                    }`}
                  >
                    {missingPredSummary.isTwoHourAlarm
                      ? `${missingPredSummary.urgentCount2h} Acil Maç`
                      : `${missingPredSummary.primary.openMissingMatches.length} Maç`}
                  </span>
                </div>

                <div className="flex flex-col gap-1.5">
                  {missingPredSummary.previewMatches.slice(0, 3).map((m) => {
                    const th = getEliteTheme(m.category, m.homeTeam, m.awayTeam);
                    const hLogo = getClubLogoUrl(m.homeTeam) || th.homeLogo;
                    const aLogo = getClubLogoUrl(m.awayTeam) || th.awayLogo;

                    return (
                      <div
                        key={`alrt-m-${m.week_num}-${m.id}`}
                        onClick={() => jumpToMissingPredictions(m.week_num)}
                        className={`px-3 py-2 rounded-xl border ${
                          missingPredSummary.isTwoHourAlarm
                            ? 'border-rose-500/45 bg-rose-950/35 hover:bg-rose-950/55'
                            : 'border-white/10 bg-[#1a1d26] hover:bg-[#232734]'
                        } flex items-center justify-between gap-2 cursor-pointer transition-colors`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          {hLogo && (
                            <img
                              src={hLogo}
                              alt=""
                              className="w-5 h-5 object-contain shrink-0"
                            />
                          )}
                          <span className="text-xs font-bold truncate">
                            {formatFootballEntityName(m.homeTeam, nameCaseMode)} -{' '}
                            {formatFootballEntityName(m.awayTeam, nameCaseMode)}
                          </span>
                          {aLogo && (
                            <img
                              src={aLogo}
                              alt=""
                              className="w-5 h-5 object-contain shrink-0"
                            />
                          )}
                        </div>

                        <span className="text-[10.5px] font-extrabold text-sky-300 tabular-nums shrink-0">
                          {m.date.slice(0, 5)} • {m.time}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* AKSİYON BUTONLARI */}
              <div className="grid grid-cols-[1fr_1.6fr] gap-2 pt-1">
                <button
                  type="button"
                  onClick={acknowledgeMissingAlert}
                  className="py-2.5 px-3 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-extrabold cursor-pointer transition-colors"
                >
                  Daha Sonra
                </button>

                <button
                  type="button"
                  onClick={() =>
                    jumpToMissingPredictions(missingPredSummary.previewMatches[0]?.week_num)
                  }
                  className={`py-2.5 px-4 rounded-xl ${
                    missingPredSummary.isTwoHourAlarm
                      ? 'bg-rose-600 hover:bg-rose-500'
                      : 'bg-[#00985f] hover:bg-[#00b06f]'
                  } text-white text-xs sm:text-[13px] font-black shadow-lg cursor-pointer transition-colors`}
                >
                  {missingPredSummary.isTwoHourAlarm
                    ? '🚨 Hemen Tahmin Gir →'
                    : '🎯 Eksik Maçları Tamamla →'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* KULÜP ARMASI SEÇME VE DEĞİŞTİRME PENCERESİ                           */}
      {/* =================================================================== */}
      {isClubPickerOpen && (
        <div
          onClick={() => !savingClubCrest && setIsClubPickerOpen(false)}
          className="fixed inset-0 z-[220] bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md max-h-[82vh] rounded-t-3xl sm:rounded-2xl border ${ui.cardBg} flex flex-col overflow-hidden shadow-2xl`}
          >
            <div className={`px-4 py-3.5 border-b ${ui.divider} flex items-center justify-between`}>
              <div>
                <h3 className="text-sm font-bold">Kulüp Arması Seç</h3>
                <p className={`text-[11px] ${ui.muted}`}>
                  Seçtiğiniz kulüp arması tüm puan tablolarında isminizin yanında görünür.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsClubPickerOpen(false)}
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold cursor-pointer ${ui.subBg}`}
              >
                ✕
              </button>
            </div>

            <div className={`p-3 border-b ${ui.divider}`}>
              <input
                type="text"
                value={clubPickerSearch}
                onChange={(e) => setClubPickerSearch(e.target.value)}
                placeholder="Kulüp ara (Örn: Göztepe, Karşıyaka, Liverpool...)"
                className={`w-full px-4 py-2 rounded-full text-xs outline-none ${ui.inputBg}`}
              />
            </div>

            <div className="p-3 overflow-y-auto grid grid-cols-3 gap-2">
              {selectableClubs
                .filter(
                  (c) =>
                    !clubPickerSearch || normKey(c.name).includes(normKey(clubPickerSearch))
                )
                .map((club) => {
                  const currentUid = session?.userId ? String(session.userId) : '';
                  const currentFav = currentUid ? accountsMap[currentUid]?.favTeam || '' : '';
                  const isSelected = normKey(currentFav) === normKey(club.name);

                  return (
                    <button
                      key={club.name}
                      type="button"
                      disabled={savingClubCrest}
                      onClick={() => handleSelectNewClubCrest(club.name)}
                      className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition-all ${
                        isSelected
                          ? 'border-[#26d07c] bg-[#00985f]/15'
                          : `${ui.cardBg} ${ui.rowHover}`
                      }`}
                    >
                      <img
                        src={club.logo}
                        alt={club.name}
                        className="w-8 h-8 object-contain"
                        loading="lazy"
                      />
                      <span className="text-[11px] font-semibold leading-tight line-clamp-2">
                        {formatNameByMode(club.name, nameCaseMode)}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* TAM SAYFA FOTMOB MAÇ OLAYLARI (BEYAZDA SADE, KLASİK/KOYUDA TURNUVA ARKA PLAN TEMALI & FİLİGRAN LOGOLU) */}
      {activeFotmobFixtureId !== null && (() => {
        const effModalCat = activeFotmobCategory || fotmobModalData?.leagueName || '';
        const modalTheme =
          !isLight && effModalCat
            ? getTournamentCardTheme(
                effModalCat,
                fotmobModalData?.homeTeam?.name || '',
                fotmobModalData?.awayTeam?.name || ''
              )
            : null;

        return (
        <div className={`fixed inset-0 z-[230] ${ui.appBg} flex flex-col overflow-hidden`}>
          <div className="w-full max-w-[780px] mx-auto h-full flex flex-col overflow-hidden">
            <div
              style={isClassicEtml && modalTheme ? modalTheme.customWrapStyle : undefined}
              className={`px-4 py-3 border-b ${
                isClassicEtml && modalTheme
                  ? `${modalTheme.wrap} !rounded-none !border-x-0 !border-t-0`
                  : ui.headerBg
              } flex items-center justify-between gap-2`}
            >
              <button
                type="button"
                onClick={() => setActiveFotmobFixtureId(null)}
                className="relative z-10 inline-flex items-center gap-1.5 text-xs font-extrabold cursor-pointer"
              >
                <span className="text-base leading-none">←</span>
                <span>Geri</span>
              </button>
              <div className="relative z-10 inline-flex items-center gap-1.5 min-w-0">
                {effModalCat && (
                  <AdaptiveLeagueLogo
                    category={effModalCat}
                    forDarkBg={!isLight}
                    className="w-4 h-4 object-contain shrink-0"
                  />
                )}
                <span className="text-xs font-extrabold truncate">
                  {fotmobModalData
                    ? `${formatFootballEntityName(
                        effModalCat || fotmobModalData.leagueName,
                        nameCaseMode
                      )}${
                        fotmobModalData.roundLabel ? ` • ${fotmobModalData.roundLabel}` : ''
                      }`
                    : 'Maç Olayları'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveFotmobFixtureId(null)}
                className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold cursor-pointer ${
                  isClassicEtml && modalTheme ? 'bg-black/40 text-white' : ui.subBg
                }`}
              >
                ✕
              </button>
            </div>

            {fotmobModalLoading ? (
              <div className={`p-12 text-center text-xs font-bold ${ui.muted}`}>
                Maç olayları yükleniyor...
              </div>
            ) : !fotmobModalData ? (
              <div className={`p-12 text-center text-xs font-bold ${ui.muted}`}>
                Bu müsabaka için henüz canlı olay verisi oluşmadı.
              </div>
            ) : (
              <>
                <div
                  style={modalTheme ? modalTheme.customWrapStyle : undefined}
                  className={`relative overflow-hidden p-4 border-b ${
                    modalTheme
                      ? `${modalTheme.wrap} !rounded-none !border-x-0 !border-t-0`
                      : `${ui.divider} ${ui.cardBg}`
                  }`}
                >
                  {modalTheme && (
                    <>
                      {modalTheme.bgImage && (
                        <div
                          className="pointer-events-none absolute inset-0 z-0 bg-cover bg-center"
                          style={{
                            backgroundImage: modalTheme.bgImage,
                            opacity: modalTheme.bgOpacity ?? 0.42
                          }}
                        />
                      )}
                      <div
                        className={`pointer-events-none absolute inset-0 z-0 ${modalTheme.overlay}`}
                      />
                      {modalTheme.showWatermark !== false && effModalCat && (
                        <div className="pointer-events-none absolute -right-3 -bottom-3 z-0 opacity-[0.14]">
                          <AdaptiveLeagueLogo
                            category={effModalCat}
                            forDarkBg={true}
                            className="w-28 h-28 object-contain"
                          />
                        </div>
                      )}
                    </>
                  )}
                  <div className="flex items-center justify-between gap-2 tabular-nums">
                    <div className="flex-1 flex flex-col items-center gap-1.5 text-center">
                      {fotmobModalData.homeTeam?.logo && (
                        <img
                          src={fotmobModalData.homeTeam.logo}
                          alt=""
                          className="w-12 h-12 object-contain"
                        />
                      )}
                      <span className="text-xs sm:text-sm font-extrabold">
                        {fotmobModalData.homeTeam?.name}
                      </span>
                    </div>

                    <div className="px-3 flex flex-col items-center gap-1">
                      {(() => {
                        const mdlEvs: any[] = Array.isArray(fotmobModalData.events)
                          ? fotmobModalData.events
                          : [];
                        const mdlHomeRed = extractTeamRedCardInfo(
                          mdlEvs.filter((e: any) => Boolean(e.isHome))
                        );
                        const mdlAwayRed = extractTeamRedCardInfo(
                          mdlEvs.filter((e: any) => !e.isHome)
                        );
                        const hasMdlRed = mdlHomeRed.count > 0 || mdlAwayRed.count > 0;
                        return (
                          <div
                            className={`inline-flex items-center justify-center gap-2 text-2xl sm:text-3xl font-black leading-none ${
                              hasMdlRed ? 'pt-3.5' : ''
                            }`}
                          >
                            <ScoreDigitWithRed
                              score={fotmobModalData.goalsHome ?? '-'}
                              redCount={mdlHomeRed.count}
                              tooltip={mdlHomeRed.tooltip}
                              badgeSize="md"
                            />
                            <span>-</span>
                            <ScoreDigitWithRed
                              score={fotmobModalData.goalsAway ?? '-'}
                              redCount={mdlAwayRed.count}
                              tooltip={mdlAwayRed.tooltip}
                              badgeSize="md"
                            />
                          </div>
                        );
                      })()}

                      {/* CANLI UZATMA DAKİKASI / DEVRE ARASI / MAÇ BİTTİ ROZETİ */}
                      {(() => {
                        const stS = String(fotmobModalData.statusShort || '').toUpperCase();
                        const el = fotmobModalData.elapsed;
                        const ex = fotmobModalData.statusExtra;

                        if (['FT', 'AET', 'PEN', 'FINISHED'].includes(stS)) {
                          const suffix =
                            stS === 'AET' ? ' (UZT)' : stS === 'PEN' ? ' (PEN)' : '';
                          return (
                            <span className="mt-0.5 px-3 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/65 text-amber-500 text-[11px] font-black tracking-wide whitespace-nowrap">
                              🏁 MAÇ BİTTİ{suffix}
                            </span>
                          );
                        }
                        if (stS === 'HT') {
                          return (
                            <span className="mt-0.5 px-3 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-black tracking-wide whitespace-nowrap">
                              ⏸ DEVRE ARASI
                            </span>
                          );
                        }
                        if (['1H', '2H', 'ET', 'BT', 'P', 'LIVE'].includes(stS)) {
                          const minStr = el
                            ? ex
                              ? `${el}+${ex}'`
                              : `${el}'`
                            : 'CANLI';
                          return (
                            <span
                              className={`mt-0.5 px-3 py-0.5 rounded-full text-white text-[11.5px] font-black inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs ${
                                ex ? 'bg-rose-600 animate-pulse' : 'bg-[#00985f]'
                              }`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                              <span>{minStr}</span>
                            </span>
                          );
                        }
                        if (stS === 'PST' || stS === 'CANC') {
                          return (
                            <span className="mt-0.5 px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-400 text-[10.5px] font-black">
                              {stS === 'PST' ? 'ERTELENDİ' : 'İPTAL'}
                            </span>
                          );
                        }
                        return null;
                      })()}

                      {/* İY SKORU VE DEVRELERİN + UZATMA DAKİKALARI */}
                      <div
                        className={`flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-bold ${ui.muted}`}
                      >
                        {fotmobModalData.htHome !== null && fotmobModalData.htAway !== null && (
                          <span>
                            İY {fotmobModalData.htHome} - {fotmobModalData.htAway}
                          </span>
                        )}
                        {Number(fotmobModalData.added1H) > 0 && (
                          <span className="px-1.5 py-[1px] rounded bg-amber-500/15 text-amber-500 text-[10px] font-black">
                            1.Y +{fotmobModalData.added1H}&apos;
                          </span>
                        )}
                        {Number(fotmobModalData.added2H) > 0 && (
                          <span className="px-1.5 py-[1px] rounded bg-rose-500/15 text-rose-400 text-[10px] font-black">
                            2.Y +{fotmobModalData.added2H}&apos;
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex-1 flex flex-col items-center gap-1.5 text-center">
                      {fotmobModalData.awayTeam?.logo && (
                        <img
                          src={fotmobModalData.awayTeam.logo}
                          alt=""
                          className="w-12 h-12 object-contain"
                        />
                      )}
                      <span className="text-xs sm:text-sm font-extrabold">
                        {fotmobModalData.awayTeam?.name}
                      </span>
                    </div>
                  </div>

                  {(fotmobModalData.venueName || fotmobModalData.referee) && (
                    <div
                      className={`mt-3 pt-2.5 border-t ${ui.divider} flex flex-wrap items-center justify-center gap-3 text-[11px] font-semibold ${ui.muted}`}
                    >
                      {fotmobModalData.venueName && <span>📍 {fotmobModalData.venueName}</span>}
                      {fotmobModalData.referee && <span>⚖️ {fotmobModalData.referee}</span>}
                    </div>
                  )}

                  {(() => {
                    const topVarList = (fotmobModalData.events || []).filter(
                      (ev: any) =>
                        String(ev.type || '').toLowerCase() === 'var' ||
                        /disallow|cancel/i.test(String(ev.detail || ''))
                    );
                    if (topVarList.length === 0) return null;
                    return (
                      <div className="mt-2.5 pt-2 border-t border-rose-500/25 flex flex-wrap items-center justify-center gap-1.5">
                        {topVarList.map((vev: any, vIdx: number) => {
                          const vLow = `${vev.detail || ''} ${vev.comments || ''}`.toLowerCase();
                          const isCanc =
                            vLow.includes('cancel') ||
                            vLow.includes('disallow') ||
                            vLow.includes('overturn') ||
                            vLow.includes('upgrade');
                          const minTxt = `${vev.elapsed}${vev.extra ? `+${vev.extra}` : ''}'`;
                          return (
                            <button
                              key={`top-var-${vIdx}`}
                              type="button"
                              onClick={() => setFotmobModalTab('STATS')}
                              className={`px-2.5 py-1 rounded-full border text-[10.5px] font-black inline-flex items-center gap-1 cursor-pointer tabular-nums ${
                                isCanc
                                  ? 'bg-rose-500/15 border-rose-500/50 text-rose-400'
                                  : 'bg-amber-500/15 border-amber-400/50 text-amber-400'
                              }`}
                            >
                              <span>{isCanc ? '🚫' : '📺'}</span>
                              <span>
                                {minTxt} {vev.playerName ? `${vev.playerName} • ` : ''}
                                {vev.methodLabel || 'VAR Kararı'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                <div className={`px-3.5 py-2.5 border-b ${ui.divider} ${ui.headerBg} flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}>
                  {(
                    [
                      { id: 'EVENTS', label: 'Maç Olayları' },
                      { id: 'LINEUPS', label: 'Kadro & Diziliş' },
                      { id: 'STATS', label: 'İstatistik' },
                      ...(Array.isArray(fotmobModalData.standingsRows) &&
                      fotmobModalData.standingsRows.length > 0
                        ? [{ id: 'STANDINGS' as const, label: 'Sıralama' }]
                        : [])
                    ] as const
                  ).map((tb) => (
                    <button
                      key={tb.id}
                      type="button"
                      onClick={() => setFotmobModalTab(tb.id)}
                      className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer ${
                        fotmobModalTab === tb.id ? ui.pillActive : ui.pillIdle
                      }`}
                    >
                      {tb.label}
                    </button>
                  ))}
                </div>

                <div className="p-3 sm:p-4 overflow-y-auto flex-1 text-xs">
                  {/* 1. SEKME: MAÇ OLAYLARI + SANTRA İNFOSU + MAÇ ÖNÜ OLASILIK & SKOR ANALİZİ */}
                  {fotmobModalTab === 'EVENTS' && (() => {
                    const ins =
                      fotmobModalData.insight ||
                      (fotmobModalData.fixtureId
                        ? matchInsightsMap[`fix:${fotmobModalData.fixtureId}`]
                        : null) ||
                      null;

                    const hasStarted = Boolean(fotmobModalData.hasMatchStarted);
                    const has2HStarted = Boolean(fotmobModalData.hasSecondHalfStarted);
                    const stS = String(fotmobModalData.statusShort || '').toUpperCase();
                    const allEvs: any[] = Array.isArray(fotmobModalData.events)
                      ? fotmobModalData.events
                      : [];
                    const firstHalfEvs = allEvs.filter((e: any) => Number(e.elapsed || 0) <= 45);
                    const secondHalfEvs = allEvs.filter((e: any) => Number(e.elapsed || 0) > 45);

                    const renderInsightAnalysisBlock = () => {
                      if (!ins) return null;
                      const hasPcts = ins.homePct + ins.drawPct + ins.awayPct > 0;
                      const topScores: { score: string; pct: number; odd?: string }[] =
                        Array.isArray(ins.topScores) ? ins.topScores : [];
                      const comp = ins.comparison;
                      const h2h: any[] = Array.isArray(ins.h2h) ? ins.h2h : [];

                      return (
                        <div className="flex flex-col gap-2.5 tabular-nums">
                          {/* KAZANMA OLASILIĞI (%63 - %21 - %16) VE EN OLASI SKORLAR */}
                          {(hasPcts || topScores.length > 0) && (
                            <div
                              className={`rounded-2xl border ${ui.cardBg} p-3.5 flex flex-col gap-3`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-black flex items-center gap-1.5">
                                  <span>📊</span>
                                  <span>Kazanma Olasılığı &amp; Skor Tahmini</span>
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${ui.subBg} ${ui.muted}`}
                                >
                                  {ins.pctSource === 'ODDS'
                                    ? 'Saha Oran Analizi'
                                    : 'Form & Güç Analizi'}
                                </span>
                              </div>

                              {hasPcts && (
                                <div className="flex flex-col gap-1.5">
                                  <div className="grid grid-cols-3 items-center text-xs font-black">
                                    <div className="flex items-center gap-1.5 min-w-0 text-[#10b981]">
                                      {fotmobModalData.homeTeam?.logo && (
                                        <img
                                          src={fotmobModalData.homeTeam.logo}
                                          alt=""
                                          className="w-4 h-4 object-contain shrink-0"
                                        />
                                      )}
                                      <span className="truncate">%{ins.homePct}</span>
                                    </div>
                                    <div className="text-center text-amber-500">
                                      Beraberlik %{ins.drawPct}
                                    </div>
                                    <div className="flex items-center justify-end gap-1.5 min-w-0 text-sky-400">
                                      <span className="truncate">%{ins.awayPct}</span>
                                      {fotmobModalData.awayTeam?.logo && (
                                        <img
                                          src={fotmobModalData.awayTeam.logo}
                                          alt=""
                                          className="w-4 h-4 object-contain shrink-0"
                                        />
                                      )}
                                    </div>
                                  </div>

                                  <div
                                    className={`w-full h-2.5 rounded-full ${ui.subBg} overflow-hidden flex gap-[2px]`}
                                  >
                                    <div
                                      style={{ width: `${ins.homePct}%` }}
                                      className="h-full bg-[#10b981] rounded-l-full"
                                    />
                                    <div
                                      style={{ width: `${ins.drawPct}%` }}
                                      className="h-full bg-amber-400"
                                    />
                                    <div
                                      style={{ width: `${ins.awayPct}%` }}
                                      className="h-full bg-sky-400 rounded-r-full"
                                    />
                                  </div>
                                </div>
                              )}

                              {topScores.length > 0 && (
                                <div className={`pt-2.5 border-t ${ui.divider} flex flex-col gap-2`}>
                                  <div className={`text-[11px] font-extrabold ${ui.muted}`}>
                                    🎯 En Olası Maç Skorları
                                  </div>
                                  <div className="grid grid-cols-4 gap-2">
                                    {topScores.map((sc, sIdx) => {
                                      const isActualFinal =
                                        hasStarted &&
                                        fotmobModalData.goalsHome !== null &&
                                        fotmobModalData.goalsAway !== null &&
                                        `${fotmobModalData.goalsHome}-${fotmobModalData.goalsAway}` ===
                                          sc.score;
                                      return (
                                        <div
                                          key={`mdl-sc-${sIdx}`}
                                          className={`rounded-xl border py-2 px-2 flex flex-col items-center justify-center gap-0.5 ${
                                            isActualFinal
                                              ? 'border-[#16a34a] bg-[#00985f]/20'
                                              : `${ui.subBg} ${ui.divider}`
                                          }`}
                                        >
                                          <span className="text-sm font-black tracking-wide">
                                            {sc.score}
                                          </span>
                                          <span
                                            className={`text-[10.5px] font-extrabold ${
                                              isActualFinal ? 'text-[#26d07c]' : ui.muted
                                            }`}
                                          >
                                            %{sc.pct} ihtimal
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {/* TAKIM GÜÇ & FORM KARŞILAŞTIRMASI */}
                          {comp && (
                            <div
                              className={`rounded-2xl border ${ui.cardBg} p-3.5 flex flex-col gap-2.5`}
                            >
                              <div className="text-xs font-black">
                                ⚡ Takım Güç &amp; Form Karşılaştırması
                              </div>
                              {(
                                [
                                  { label: 'Form Durumu', h: comp.formH, a: comp.formA },
                                  { label: 'Hücum Gücü', h: comp.attH, a: comp.attA },
                                  { label: 'Savunma Gücü', h: comp.defH, a: comp.defA },
                                  { label: 'Genel Güç Dengesi', h: comp.totalH, a: comp.totalA }
                                ] as const
                              ).map((row) => (
                                <div key={row.label} className="flex flex-col gap-1">
                                  <div className="flex items-center justify-between text-[11px] font-extrabold">
                                    <span className="text-[#10b981]">%{row.h}</span>
                                    <span className={ui.muted}>{row.label}</span>
                                    <span className="text-sky-400">%{row.a}</span>
                                  </div>
                                  <div
                                    className={`w-full h-1.5 rounded-full ${ui.subBg} overflow-hidden flex`}
                                  >
                                    <div
                                      style={{ width: `${row.h}%` }}
                                      className="h-full bg-[#10b981]"
                                    />
                                    <div
                                      style={{ width: `${row.a}%` }}
                                      className="h-full bg-sky-400"
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* SON KARŞILAŞMALAR (H2H) */}
                          {h2h.length > 0 && (
                            <div
                              className={`rounded-2xl border ${ui.cardBg} p-3.5 flex flex-col gap-2`}
                            >
                              <div className="text-xs font-black">
                                🤝 Aralarındaki Son Maçlar
                              </div>
                              <div className={`divide-y ${ui.divider}`}>
                                {h2h.map((hx: any, hIdx: number) => (
                                  <div
                                    key={`h2h-${hIdx}`}
                                    className="py-1.5 flex items-center justify-between gap-2 text-[11.5px]"
                                  >
                                    <span className={`text-[10.5px] shrink-0 w-18 ${ui.muted}`}>
                                      {hx.date}
                                    </span>
                                    <span className="flex-1 text-right font-bold truncate">
                                      {hx.homeName}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded-md font-black shrink-0 ${ui.subBg}`}
                                    >
                                      {hx.homeGoals} - {hx.awayGoals}
                                    </span>
                                    <span className="flex-1 text-left font-bold truncate">
                                      {hx.awayName}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    };

                    const renderSingleEventCard = (ev: any, i: number) => {
                      const isH = Boolean(ev.isHome);
                      const isVar =
                        String(ev.type || '').toLowerCase() === 'var' ||
                        /disallow|cancel/i.test(String(ev.detail || ''));
                      const varLow = `${ev.detail || ''} ${ev.comments || ''}`.toLowerCase();
                      const isVarCancelled =
                        isVar &&
                        (varLow.includes('cancel') ||
                          varLow.includes('disallow') ||
                          varLow.includes('overturn') ||
                          varLow.includes('no goal') ||
                          varLow.includes('no penalty'));
                      const isVarCardUpgrade = isVar && varLow.includes('upgrade');

                      const isGoal = !isVar && ev.type === 'Goal';
                      const isMissedPen =
                        isGoal && String(ev.detail || '').toLowerCase().includes('missed');
                      const isOwnGoal =
                        isGoal && String(ev.detail || '').toLowerCase().includes('own');
                      const isSubst = !isVar && ev.type === 'subst';
                      const isCard = !isVar && ev.type === 'Card';
                      const isYellow =
                        isCard &&
                        String(ev.detail || '').toLowerCase().includes('yellow') &&
                        !String(ev.detail || '').toLowerCase().includes('second');

                      const badgeIcon = isVar
                        ? isVarCancelled
                          ? '🚫'
                          : isVarCardUpgrade
                          ? '🟥'
                          : '📺'
                        : isGoal
                        ? isMissedPen
                          ? '❌'
                          : String(ev.detail || '').toLowerCase().includes('penalty')
                          ? '🎯'
                          : '⚽'
                        : isCard
                        ? isYellow
                          ? '🟨'
                          : '🟥'
                        : isSubst
                        ? '⇄'
                        : '📺';

                      const evTeamName = isH
                        ? fotmobModalData.homeTeam?.name
                        : fotmobModalData.awayTeam?.name;
                      const evTeamLogo = isH
                        ? fotmobModalData.homeTeam?.logo
                        : fotmobModalData.awayTeam?.logo;

                      const primaryPhoto =
                        isSubst && ev.assistPhoto
                          ? ev.assistPhoto
                          : ev.playerPhoto || (isVar ? evTeamLogo : '');
                      const primaryName =
                        (isSubst && ev.assistName ? ev.assistName : ev.playerName) ||
                        (isVar ? evTeamName || 'VAR İncelemesi' : '');
                      const primaryId = Number(
                        isSubst && ev.assistId ? ev.assistId : ev.playerId || 0
                      );
                      const minLabel = `${ev.elapsed}${ev.extra ? `+${ev.extra}` : ''}'`;

                      return (
                        <div
                          key={`fm-ev-${i}`}
                          onClick={() =>
                            primaryId > 0 &&
                            openFootballPlayerProfile(
                              primaryId,
                              primaryName,
                              ev.playerPhoto,
                              evTeamName,
                              evTeamLogo
                            )
                          }
                          className={`${
                            primaryId > 0 ? 'cursor-pointer hover:brightness-105' : ''
                          } p-2.5 sm:p-3 rounded-2xl border ${
                            isVarCancelled || isVarCardUpgrade
                              ? 'border-rose-500/70 bg-rose-500/[0.10]'
                              : isVar
                              ? 'border-amber-400/70 bg-amber-500/[0.10]'
                              : isGoal && !isMissedPen
                              ? 'border-[#16a34a]/65 bg-[#00985f]/[0.08]'
                              : ui.cardBg
                          } flex items-center gap-2.5 ${
                            isH ? 'flex-row' : 'flex-row-reverse text-right'
                          }`}
                        >
                          <span
                            className={`min-w-[34px] px-1.5 py-1 rounded-lg text-[11px] font-black text-center tabular-nums shrink-0 ${
                              isVarCancelled || isVarCardUpgrade
                                ? 'bg-rose-600 text-white'
                                : isVar
                                ? 'bg-amber-500 text-slate-950'
                                : isGoal && !isMissedPen
                                ? 'bg-[#00985f] text-white'
                                : `${ui.subBg} ${ui.muted}`
                            }`}
                          >
                            {minLabel}
                          </span>

                          <div className="relative w-11 h-11 shrink-0">
                            {primaryPhoto ? (
                              <img
                                src={primaryPhoto}
                                alt={primaryName}
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                                className={`w-11 h-11 rounded-full ${
                                  !ev.playerPhoto && isVar
                                    ? 'object-contain p-1.5'
                                    : 'object-cover'
                                } border-2 ${
                                  isVarCancelled || isVarCardUpgrade
                                    ? 'border-rose-500'
                                    : isVar
                                    ? 'border-amber-400'
                                    : isGoal && !isMissedPen
                                    ? 'border-[#26d07c]'
                                    : 'border-white/20'
                                } bg-[#222]`}
                              />
                            ) : (
                              <div
                                className={`w-11 h-11 rounded-full ${ui.subBg} flex items-center justify-center text-xs font-black`}
                              >
                                {isVar
                                  ? 'VAR'
                                  : String(primaryName || '?')
                                      .slice(0, 2)
                                      .toUpperCase()}
                              </div>
                            )}
                            <span
                              className={`absolute -bottom-0.5 ${
                                isH ? '-right-0.5' : '-left-0.5'
                              } w-5 h-5 rounded-full ${
                                ui.cardBg
                              } border ${ui.divider} flex items-center justify-center text-[11px] shadow`}
                            >
                              {badgeIcon}
                            </span>
                          </div>

                          <div
                            className={`flex-1 min-w-0 flex flex-col gap-0.5 ${
                              isH ? 'items-start' : 'items-end'
                            }`}
                          >
                            <div
                              className={`flex items-center gap-1.5 flex-wrap ${
                                isH ? 'justify-start' : 'justify-end'
                              }`}
                            >
                              {isVar && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-black tracking-wider ${
                                    isVarCancelled || isVarCardUpgrade
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-amber-500 text-slate-950'
                                  }`}
                                >
                                  VAR
                                </span>
                              )}

                              <span
                                className={`text-[13px] sm:text-[14px] font-extrabold leading-tight ${
                                  isSubst
                                    ? 'text-[#26d07c]'
                                    : isVarCancelled
                                    ? 'line-through decoration-rose-500/80 opacity-90'
                                    : ''
                                }`}
                              >
                                {primaryName}
                              </span>

                              {isGoal && ev.runningScore && (
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[11px] font-black tabular-nums ${
                                    isOwnGoal
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-[#16a34a] text-white'
                                  }`}
                                >
                                  {ev.runningScore}
                                </span>
                              )}

                              {ev.methodLabel && (
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                                    isVarCancelled || isVarCardUpgrade
                                      ? 'bg-rose-500/20 border-rose-500/60 text-rose-400'
                                      : isVar
                                      ? 'bg-amber-500/20 border-amber-400/60 text-amber-400'
                                      : ui.subBg
                                  }`}
                                >
                                  {ev.methodLabel}
                                </span>
                              )}
                            </div>

                            {isVar && (
                              <div
                                className={`text-[11px] font-bold ${
                                  isVarCancelled || isVarCardUpgrade
                                    ? 'text-rose-400'
                                    : 'text-amber-400'
                                }`}
                              >
                                {isVarCancelled
                                  ? 'Karar VAR incelemesiyle iptal edildi'
                                  : 'VAR incelemesi sonucu karar kesinleşti'}
                              </div>
                            )}

                            {isGoal && !isMissedPen && ev.assistName && (
                              <div
                                className={`flex items-center gap-1.5 text-[11.5px] font-semibold ${ui.muted}`}
                              >
                                {ev.assistPhoto && (
                                  <img
                                    src={ev.assistPhoto}
                                    alt=""
                                    onError={(e) => {
                                      (e.currentTarget as HTMLImageElement).style.display =
                                        'none';
                                    }}
                                    className="w-4 h-4 rounded-full object-cover shrink-0"
                                  />
                                )}
                                <span>Asist: {ev.assistName}</span>
                              </div>
                            )}

                            {isSubst && ev.assistName && ev.playerName && (
                              <div className="text-[11px] font-semibold text-rose-400">
                                ↓ Çıkan: {ev.playerName}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    };

                    // DURUM A: MAÇ HENÜZ BAŞLAMADIYSA DOLU MAÇ ÖNÜ PAKETİ
                    if (!hasStarted) {
                      return (
                        <div className="flex flex-col gap-3">
                          <div
                            className={`rounded-2xl border ${ui.cardBg} p-3.5 flex items-center justify-between gap-2`}
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="w-9 h-9 rounded-xl bg-[#00985f]/15 text-[#26d07c] flex items-center justify-center text-base shrink-0">
                                ⏳
                              </span>
                              <div>
                                <div className="text-xs sm:text-[13px] font-black">
                                  Müsabaka Henüz Başlamadı
                                </div>
                                <div className={`text-[11px] font-semibold ${ui.muted}`}>
                                  Santra düdüğüyle birlikte dakika dakika olaylar burada akacak
                                </div>
                              </div>
                            </div>
                            {fotmobModalData.kickoffDateTimeText && (
                              <span
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-black shrink-0 tabular-nums ${ui.subBg}`}
                              >
                                {fotmobModalData.kickoffDateTimeText}
                              </span>
                            )}
                          </div>

                          {ins ? (
                            renderInsightAnalysisBlock()
                          ) : (
                            <div className={`py-8 text-center font-bold ${ui.muted}`}>
                              Bu müsabaka için henüz oran ve maç önü analizi yayınlanmadı.
                            </div>
                          )}
                        </div>
                      );
                    }

                    // DURUM B: MAÇ BAŞLADIYSA VEYA BİTTİYSE (1' SANTRA İNFOSU HER ZAMAN VAR, İLK 7-8 DK BOŞ KALMAZ)
                    const showHalftimeBlock =
                      stS === 'HT' || has2HStarted || secondHalfEvs.length > 0;
                    const htScoreH =
                      fotmobModalData.htHome ?? fotmobModalData.goalsHome ?? 0;
                    const htScoreA =
                      fotmobModalData.htAway ?? fotmobModalData.goalsAway ?? 0;

                    return (
                      <div className="flex flex-col gap-2">
                        {/* 1' SANTRA / MAÇ BAŞLADI KARTI */}
                        <div className="p-2.5 sm:p-3 rounded-2xl border border-[#16a34a]/55 bg-[#00985f]/[0.08] flex items-center justify-between gap-2.5 tabular-nums">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="min-w-[34px] px-1.5 py-1 rounded-lg bg-[#00985f] text-white text-[11px] font-black text-center shrink-0">
                              1&apos;
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs sm:text-[13px] font-black flex items-center gap-1.5">
                                <span>🟢</span>
                                <span>Maç Başladı • Santra</span>
                              </div>
                              <div className={`text-[11px] font-semibold truncate ${ui.muted}`}>
                                {fotmobModalData.kickoffStarterName
                                  ? `Maça ${fotmobModalData.kickoffStarterName} santra vuruşuyla başladı`
                                  : `${fotmobModalData.homeTeam?.name || 'Ev Sahibi'} - ${
                                      fotmobModalData.awayTeam?.name || 'Misafir'
                                    } müsabakasında santra yapıldı`}
                              </div>
                            </div>
                          </div>

                          {fotmobModalData.referee && (
                            <span
                              className={`hidden sm:inline-flex px-2.5 py-1 rounded-full text-[10.5px] font-bold shrink-0 ${ui.subBg} ${ui.muted}`}
                            >
                              ⚖️ {fotmobModalData.referee}
                            </span>
                          )}
                        </div>

                        {/* 1. DEVRE OLAYLARI */}
                        {firstHalfEvs.map((ev: any, idx: number) =>
                          renderSingleEventCard(ev, idx)
                        )}

                        {/* İLK 7-8 DAKİKADA HENÜZ GOL/KART YOKSA CANLI AKIŞ BİLGİSİ */}
                        {allEvs.length === 0 && !showHalftimeBlock && (
                          <div
                            className={`p-3 rounded-2xl border ${ui.cardBg} flex items-center justify-center gap-2 text-[11.5px] font-bold ${ui.muted}`}
                          >
                            <span className="w-2 h-2 rounded-full bg-[#26d07c] animate-ping shrink-0" />
                            <span>
                              Canlı oyun devam ediyor • Henüz gol, kart veya değişiklik kaydı oluşmadı
                            </span>
                          </div>
                        )}

                        {/* DEVRE ARASI ÇİZGİSİ VE 46' İKİNCİ YARI BAŞLADI İNFOSU */}
                        {showHalftimeBlock && (
                          <>
                            <div className="my-1.5 flex items-center gap-2">
                              <div className={`flex-1 h-px border-t ${ui.divider}`} />
                              <span
                                className={`px-3 py-1 rounded-full text-[11px] font-black border ${ui.cardBg} inline-flex items-center gap-1.5 tabular-nums`}
                              >
                                <span>
                                  ⏸ İLK YARI SONU • {htScoreH} - {htScoreA}
                                </span>
                                {Number(fotmobModalData.added1H) > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 text-[10px] font-black">
                                    +{fotmobModalData.added1H}&apos;
                                  </span>
                                )}
                              </span>
                              <div className={`flex-1 h-px border-t ${ui.divider}`} />
                            </div>

                            {has2HStarted && (
                              <div
                                className={`p-2.5 rounded-2xl border ${ui.cardBg} flex items-center gap-2.5 tabular-nums`}
                              >
                                <span className="min-w-[34px] px-1.5 py-1 rounded-lg bg-[#00985f]/20 text-[#26d07c] text-[11px] font-black text-center shrink-0">
                                  46&apos;
                                </span>
                                <div className="text-xs font-extrabold">
                                  🟢 İkinci Yarı Başladı • İkinci devre santrası yapıldı
                                </div>
                              </div>
                            )}
                          </>
                        )}

                        {/* 2. DEVRE VE UZATMA OLAYLARI */}
                        {secondHalfEvs.map((ev: any, idx: number) =>
                          renderSingleEventCard(ev, firstHalfEvs.length + idx)
                        )}

                        {/* CANLI UZATMA UYARISI VEYA 90' MAÇ BİTTİ BİTİŞ DÜDÜĞÜ KARTI */}
                        {['1H', '2H', 'ET', 'LIVE'].includes(stS) &&
                          Number(fotmobModalData.statusExtra) > 0 && (
                            <div className="mt-1 p-2.5 rounded-2xl border border-rose-500/60 bg-rose-500/10 flex items-center justify-center gap-2 text-rose-400 text-xs font-black tabular-nums animate-pulse">
                              <span>⏱</span>
                              <span>
                                {Number(fotmobModalData.elapsed) <= 45
                                  ? '1. Devre'
                                  : '2. Devre'}{' '}
                                Uzatma Oynanıyor (+{fotmobModalData.statusExtra}&apos;)
                              </span>
                            </div>
                          )}

                        {['FT', 'AET', 'PEN', 'FINISHED'].includes(stS) && (
                          <div className="mt-1.5 p-3 rounded-2xl border border-amber-400/65 bg-gradient-to-r from-amber-500/15 via-[#00985f]/15 to-amber-500/15 flex items-center justify-between gap-2 tabular-nums shadow-xs">
                            <div className="flex items-center gap-2">
                              <span className="text-base">🏁</span>
                              <span className="text-xs sm:text-[13px] font-black tracking-wide">
                                MAÇ BİTTİ • {fotmobModalData.goalsHome ?? 0} -{' '}
                                {fotmobModalData.goalsAway ?? 0}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {Number(fotmobModalData.added1H) > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-500 text-[10px] font-black">
                                  1.Y +{fotmobModalData.added1H}&apos;
                                </span>
                              )}
                              {Number(fotmobModalData.added2H) > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/50 text-rose-400 text-[10px] font-black">
                                  2.Y +{fotmobModalData.added2H}&apos;
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {fotmobModalData.manOfTheMatch && (
                          <div
                            onClick={() =>
                              openFootballPlayerProfile(
                                fotmobModalData.manOfTheMatch.id,
                                fotmobModalData.manOfTheMatch.name,
                                fotmobModalData.manOfTheMatch.photo,
                                fotmobModalData.manOfTheMatch.teamName,
                                fotmobModalData.manOfTheMatch.teamLogo
                              )
                            }
                            className="p-2.5 sm:p-3 rounded-2xl border border-amber-400/65 bg-gradient-to-r from-amber-500/15 via-amber-400/10 to-transparent flex items-center justify-between gap-2.5 cursor-pointer hover:brightness-105 tabular-nums"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={fotmobModalData.manOfTheMatch.photo}
                                alt={fotmobModalData.manOfTheMatch.name}
                                className="w-10 h-10 rounded-full object-cover border-2 border-amber-400 bg-[#222] shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="text-[10px] font-black uppercase tracking-wider text-amber-400">
                                  {['FT', 'AET', 'PEN', 'FINISHED'].includes(stS)
                                    ? '⭐ Maçın Adamı (MOTM)'
                                    : '⭐ Saha Lideri (En Yüksek Reyting)'}
                                </div>
                                <div className="text-xs sm:text-[13.5px] font-black truncate flex items-center gap-1.5">
                                  {fotmobModalData.manOfTheMatch.teamLogo && (
                                    <img
                                      src={fotmobModalData.manOfTheMatch.teamLogo}
                                      alt=""
                                      className="w-4 h-4 object-contain shrink-0"
                                    />
                                  )}
                                  <span className="truncate">
                                    {fotmobModalData.manOfTheMatch.name}
                                  </span>
                                </div>
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-xl bg-amber-400 text-slate-950 text-xs font-black shrink-0 shadow">
                              ★ {fotmobModalData.manOfTheMatch.rating}
                            </span>
                          </div>
                        )}

                        {/* MAÇ BAŞLADIKTAN SONRA DA ALTTA OLASILIK & OLASI SKOR ANALİZİ GÖRÜNÜR */}
                        {ins && <div className="mt-2">{renderInsightAnalysisBlock()}</div>}
                      </div>
                    );
                  })()}

                  {/* 2. SEKME: FOTMOB YEŞİL SAHA DİZİLİŞİ (4-4-2 / 4-2-3-1) + YEDEKLER + SAKAT/CEZALILAR */}
                  {fotmobModalTab === 'LINEUPS' && (
                    <div className="flex flex-col gap-4">
                      {(fotmobModalData.lineups || []).length === 0 ? (
                        <div className={`py-8 text-center font-bold ${ui.muted}`}>
                          İlk 11 ve saha dizilişi henüz açıklanmadı.
                        </div>
                      ) : (
                        <>
                          {/* ⭐ MAÇIN ADAMI (MOTM) ÜST VİTRİN KARTI */}
                          {fotmobModalData.manOfTheMatch && (() => {
                            const motm = fotmobModalData.manOfTheMatch;
                            const isFinSt = ['FT', 'AET', 'PEN', 'FINISHED'].includes(
                              String(fotmobModalData.statusShort || '').toUpperCase()
                            );
                            return (
                              <div
                                onClick={() =>
                                  openFootballPlayerProfile(
                                    motm.id,
                                    motm.name,
                                    motm.photo,
                                    motm.teamName,
                                    motm.teamLogo
                                  )
                                }
                                className="rounded-2xl border border-amber-400/70 bg-gradient-to-r from-amber-500/20 via-amber-400/10 to-emerald-500/10 p-3 flex items-center justify-between gap-3 cursor-pointer hover:brightness-105 shadow-sm tabular-nums"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="relative shrink-0">
                                    <img
                                      src={motm.photo}
                                      alt={motm.name}
                                      className="w-11 h-11 rounded-full object-cover border-2 border-amber-400 bg-[#222]"
                                    />
                                    <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black flex items-center justify-center shadow">
                                      ★
                                    </span>
                                  </div>
                                  <div className="min-w-0">
                                    <div className="text-[10px] font-black uppercase tracking-wider text-amber-400">
                                      {isFinSt ? '⭐ Maçın Adamı' : '⭐ Saha Lideri (Canlı)'}
                                    </div>
                                    <div className="text-xs sm:text-sm font-black truncate">
                                      {motm.name}
                                    </div>
                                    <div className={`text-[11px] font-bold flex items-center gap-1.5 ${ui.muted}`}>
                                      {motm.teamLogo && (
                                        <img
                                          src={motm.teamLogo}
                                          alt=""
                                          className="w-3.5 h-3.5 object-contain shrink-0"
                                        />
                                      )}
                                      <span className="truncate">{motm.teamName}</span>
                                      {motm.goals > 0 && <span>• ⚽ {motm.goals}</span>}
                                      {motm.assists > 0 && <span>• 🅰️ {motm.assists}</span>}
                                    </div>
                                  </div>
                                </div>

                                <span className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs sm:text-sm font-black shrink-0 shadow">
                                  ★ {motm.rating}
                                </span>
                              </div>
                            );
                          })()}

                          {/* FOTMOB YEŞİL SAHA GÖRÜNÜMÜ */}
                          {(() => {
                            const homeLn =
                              (fotmobModalData.lineups || []).find((l: any) => !l.isAway) ||
                              fotmobModalData.lineups[0];
                            const awayLn =
                              (fotmobModalData.lineups || []).find((l: any) => l.isAway) ||
                              fotmobModalData.lineups[1];
                            const motmId = Number(fotmobModalData.manOfTheMatch?.id || 0);

                            const renderPitchNode = (p: any, isAwaySide: boolean) => {
                              const isMotm = motmId > 0 && Number(p.id) === motmId;
                              const rtNum = parseFloat(p.rating || '0');
                              const rtBg = isMotm
                                ? 'bg-amber-400 text-slate-950 ring-1 ring-white'
                                : rtNum >= 7.5
                                ? 'bg-[#16a34a] text-white'
                                : rtNum >= 6.5
                                ? 'bg-amber-500 text-black'
                                : 'bg-slate-700 text-white';

                              return (
                                <div
                                  key={`pnode-${p.id || p.name}`}
                                  onClick={() =>
                                    p.id > 0 &&
                                    openFootballPlayerProfile(
                                      p.id,
                                      p.name,
                                      p.photo,
                                      isAwaySide ? awayLn?.teamName : homeLn?.teamName,
                                      isAwaySide ? awayLn?.teamLogo : homeLn?.teamLogo
                                    )
                                  }
                                  title={`${p.name}${isMotm ? ' • ⭐ Maçın Adamı' : ''} • Kariyer & İstatistik Kartını Aç`}
                                  className="flex flex-col items-center justify-start w-[58px] sm:w-[74px] text-center select-none cursor-pointer hover:scale-105 transition-transform"
                                >
                                  <div className="relative w-9 h-9 sm:w-11 sm:h-11">
                                    {p.photo ? (
                                      <img
                                        src={p.photo}
                                        alt={p.name}
                                        onError={(e) => {
                                          (e.currentTarget as HTMLImageElement).style.display =
                                            'none';
                                        }}
                                        className={`w-9 h-9 sm:w-11 sm:h-11 rounded-full object-cover border-2 ${
                                          isMotm
                                            ? 'border-amber-300 ring-2 ring-amber-400/80'
                                            : isAwaySide
                                            ? 'border-amber-300'
                                            : 'border-white'
                                        } bg-[#0e3a22] shadow`}
                                      />
                                    ) : (
                                      <div
                                        className={`w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center text-[11px] font-black border-2 ${
                                          isAwaySide
                                            ? 'bg-slate-900 border-amber-300 text-amber-200'
                                            : 'bg-white text-slate-900 border-white'
                                        } shadow`}
                                      >
                                        {p.number || '?'}
                                      </div>
                                    )}

                                    {p.rating && (
                                      <span
                                        className={`absolute -top-1 -right-2.5 px-1 py-[0.5px] rounded text-[8.5px] sm:text-[9px] font-black leading-tight shadow tabular-nums whitespace-nowrap ${rtBg}`}
                                      >
                                        {isMotm ? `★${p.rating}` : p.rating}
                                      </span>
                                    )}

                                    {(p.goals > 0 || p.red || p.yellow || p.subOutMin) && (
                                      <span className="absolute -top-1 -left-2 px-1 py-[0.5px] rounded-full bg-black/80 text-white text-[9px] font-black leading-none flex items-center gap-0.5 shadow">
                                        {p.goals > 0 && <span>⚽{p.goals > 1 ? p.goals : ''}</span>}
                                        {p.red ? <span>🟥</span> : p.yellow ? <span>🟨</span> : null}
                                        {p.subOutMin && <span className="text-rose-400">↓</span>}
                                      </span>
                                    )}
                                  </div>

                                  <span
                                    className={`mt-1 px-1 py-[1px] rounded ${
                                      isMotm
                                        ? 'bg-amber-400 text-slate-950 font-black'
                                        : 'bg-black/55 text-white font-bold'
                                    } text-[9.5px] sm:text-[10.5px] leading-tight max-w-full truncate tabular-nums`}
                                  >
                                    {p.number ? `${p.number} ` : ''}
                                    {p.shortName || p.name}
                                  </span>
                                </div>
                              );
                            };

                            return (
                              <div className="relative rounded-2xl border border-emerald-400/35 bg-gradient-to-b from-[#166038] via-[#1d7847] to-[#166038] text-white overflow-hidden shadow-lg">
                                {/* ÜST EV SAHİBİ DİZİLİŞ BARI */}
                                {homeLn && (
                                  <div className="relative z-10 px-3 py-2 bg-black/30 border-b border-white/15 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      {homeLn.teamLogo && (
                                        <img
                                          src={homeLn.teamLogo}
                                          alt=""
                                          className="w-5 h-5 object-contain shrink-0"
                                        />
                                      )}
                                      <span className="font-extrabold text-xs truncate">
                                        {homeLn.teamName}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      {homeLn.coachName && (
                                        <span className="text-[10.5px] text-emerald-100/80 hidden sm:inline">
                                          TD: {homeLn.coachName}
                                        </span>
                                      )}
                                      {homeLn.formation && (
                                        <span className="px-2.5 py-0.5 rounded-full bg-black/45 border border-white/20 text-[11px] font-black tabular-nums">
                                          {homeLn.formation}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {/* SAHA ÇİZGİLERİ VE OYUNCU DİZİLİŞİ */}
                                <div className="relative px-1.5 py-4 flex flex-col gap-4">
                                  {/* Üst Ceza Sahası Çizgisi */}
                                  <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-36 h-12 border-b-2 border-x-2 border-white/20 rounded-b-md" />
                                  {/* Orta Saha Çizgisi ve Santra Yuvarlağı */}
                                  <div className="pointer-events-none absolute top-1/2 left-0 right-0 -translate-y-1/2 border-t-2 border-white/20" />
                                  <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border-2 border-white/20" />
                                  {/* Alt Ceza Sahası Çizgisi */}
                                  <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-36 h-12 border-t-2 border-x-2 border-white/20 rounded-t-md" />

                                  {/* EV SAHİBİ SAHAYA DİZİLİŞ */}
                                  {homeLn && (
                                    <div className="relative z-10 flex flex-col gap-3 pb-2">
                                      {(homeLn.pitchRows || []).map((row: any[], rIdx: number) => (
                                        <div
                                          key={`h-prow-${rIdx}`}
                                          className="flex items-start justify-around gap-1"
                                        >
                                          {row.map((p: any) => renderPitchNode(p, false))}
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {/* DEPLASMAN SAHAYA DİZİLİŞ */}
                                  {awayLn && (
                                    <div className="relative z-10 flex flex-col gap-3 pt-2">
                                      {(awayLn.pitchRows || []).map((row: any[], rIdx: number) => (
                                        <div
                                          key={`a-prow-${rIdx}`}
                                          className="flex items-start justify-around gap-1"
                                        >
                                          {row.map((p: any) => renderPitchNode(p, true))}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                {/* ALT DEPLASMAN DİZİLİŞ BARI */}
                                {awayLn && (
                                  <div className="relative z-10 px-3 py-2 bg-black/30 border-t border-white/15 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      {awayLn.teamLogo && (
                                        <img
                                          src={awayLn.teamLogo}
                                          alt=""
                                          className="w-5 h-5 object-contain shrink-0"
                                        />
                                      )}
                                      <span className="font-extrabold text-xs truncate">
                                        {awayLn.teamName}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      {awayLn.coachName && (
                                        <span className="text-[10.5px] text-emerald-100/80 hidden sm:inline">
                                          TD: {awayLn.coachName}
                                        </span>
                                      )}
                                      {awayLn.formation && (
                                        <span className="px-2.5 py-0.5 rounded-full bg-black/45 border border-white/20 text-[11px] font-black tabular-nums">
                                          {awayLn.formation}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          {/* TEKNİK DİREKTÖRLER */}
                          {(fotmobModalData.lineups || []).some((l: any) => l.coachName) && (
                            <div className={`rounded-2xl border ${ui.cardBg} p-3`}>
                              <div className={`text-[11px] font-black uppercase mb-2 ${ui.muted}`}>
                                Teknik Direktörler
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                {(fotmobModalData.lineups || []).map((ln: any) => (
                                  <div key={`coach-${ln.teamId}`} className="flex items-center gap-2 min-w-0">
                                    {ln.coachPhoto && (
                                      <img
                                        src={ln.coachPhoto}
                                        alt=""
                                        onError={(e) => {
                                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                                        }}
                                        className="w-8 h-8 rounded-full object-cover shrink-0 bg-[#222]"
                                      />
                                    )}
                                    <div className="min-w-0">
                                      <div className="font-extrabold truncate">{ln.coachName || '-'}</div>
                                      <div className={`text-[10px] truncate ${ui.muted}`}>
                                        {ln.teamName}
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* YEDEK OYUNCULAR */}
                          {(fotmobModalData.lineups || []).some(
                            (l: any) => (l.substitutes || []).length > 0
                          ) && (
                            <div className="flex flex-col gap-2">
                              <div className="px-1 text-xs font-black uppercase tracking-wide">
                                Yedek Oyuncular
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {(fotmobModalData.lineups || []).map((ln: any) => (
                                  <div
                                    key={`subs-${ln.teamId}`}
                                    className={`rounded-2xl border ${ui.cardBg} p-3`}
                                  >
                                    <div
                                      className={`pb-2 mb-2 border-b ${ui.divider} flex items-center gap-2 font-extrabold text-xs`}
                                    >
                                      {ln.teamLogo && (
                                        <img
                                          src={ln.teamLogo}
                                          alt=""
                                          className="w-4 h-4 object-contain shrink-0"
                                        />
                                      )}
                                      <span className="truncate">{ln.teamName} Yedekleri</span>
                                    </div>

                                    <div className="flex flex-col gap-2 tabular-nums">
                                      {(ln.substitutes || []).map((p: any, idx: number) => (
                                        <div
                                          key={`subp-${idx}`}
                                          onClick={() =>
                                            p.id > 0 &&
                                            openFootballPlayerProfile(
                                              p.id,
                                              p.name,
                                              p.photo,
                                              ln.teamName,
                                              ln.teamLogo
                                            )
                                          }
                                          className="flex items-center justify-between gap-2 cursor-pointer rounded-lg px-1.5 py-1 -mx-1.5 hover:bg-black/10 dark:hover:bg-white/5 transition-colors"
                                        >
                                          <div className="flex items-center gap-2 min-w-0">
                                            {p.photo ? (
                                              <img
                                                src={p.photo}
                                                alt=""
                                                onError={(e) => {
                                                  (
                                                    e.currentTarget as HTMLImageElement
                                                  ).style.display = 'none';
                                                }}
                                                className="w-7 h-7 rounded-full object-cover shrink-0 bg-[#222]"
                                              />
                                            ) : (
                                              <span
                                                className={`w-7 h-7 rounded-full ${ui.subBg} inline-flex items-center justify-center text-[10px] font-black shrink-0`}
                                              >
                                                {p.number}
                                              </span>
                                            )}
                                            <div className="min-w-0">
                                              <div className="truncate font-bold">
                                                <span className={`mr-1 ${ui.muted}`}>
                                                  {p.number}
                                                </span>
                                                <span>{p.name}</span>
                                              </div>
                                              {p.subInMin && (
                                                <div className="text-[10px] font-bold text-[#26d07c] truncate">
                                                  ↑ {p.subInMin}&apos; oyuna girdi
                                                  {p.subPartner ? ` (${p.subPartner})` : ''}
                                                </div>
                                              )}
                                            </div>
                                          </div>

                                          <div className="flex items-center gap-1 shrink-0">
                                            {p.goals > 0 && <span>⚽</span>}
                                            {p.red ? (
                                              <span>🟥</span>
                                            ) : p.yellow ? (
                                              <span>🟨</span>
                                            ) : null}
                                            {p.rating && (
                                              <span
                                                className={`px-1.5 py-0.5 rounded text-[10.5px] font-black ${ui.subBg}`}
                                              >
                                                {p.rating}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* SAKAT VE CEZALI OYUNCULAR */}
                          {(fotmobModalData.injuries || []).length > 0 && (
                            <div className="flex flex-col gap-2">
                              <div className="px-1 text-xs font-black uppercase tracking-wide text-rose-400">
                                🚑 Sakat ve Cezalı Oyuncular ({fotmobModalData.injuries.length})
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {(fotmobModalData.injuries || []).map((inj: any, idx: number) => (
                                  <div
                                    key={`inj-${idx}`}
                                    onClick={() =>
                                      inj.playerId > 0 &&
                                      openFootballPlayerProfile(
                                        inj.playerId,
                                        inj.playerName,
                                        inj.playerPhoto,
                                        inj.teamName,
                                        inj.teamLogo
                                      )
                                    }
                                    className={`rounded-2xl border ${ui.cardBg} p-2.5 flex items-center justify-between gap-2 ${
                                      inj.playerId > 0 ? 'cursor-pointer hover:brightness-105' : ''
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      {inj.playerPhoto ? (
                                        <img
                                          src={inj.playerPhoto}
                                          alt=""
                                          onError={(e) => {
                                            (e.currentTarget as HTMLImageElement).style.display =
                                              'none';
                                          }}
                                          className="w-9 h-9 rounded-full object-cover shrink-0 bg-[#222]"
                                        />
                                      ) : (
                                        <span
                                          className={`w-9 h-9 rounded-full ${ui.subBg} inline-flex items-center justify-center text-xs font-black shrink-0`}
                                        >
                                          🚑
                                        </span>
                                      )}
                                      <div className="min-w-0">
                                        <div className="font-extrabold truncate">
                                          {inj.playerName}
                                        </div>
                                        <div className="text-[10.5px] font-bold text-rose-400 truncate">
                                          {inj.reasonTr}
                                        </div>
                                      </div>
                                    </div>

                                    {inj.teamLogo && (
                                      <img
                                        src={inj.teamLogo}
                                        alt={inj.teamName}
                                        title={inj.teamName}
                                        className="w-5 h-5 object-contain shrink-0 opacity-85"
                                      />
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* 3. SEKME: İSTATİSTİK + VAR KARARLARI & İPTALLER */}
                  {fotmobModalTab === 'STATS' && (() => {
                    const varEvents = (fotmobModalData.events || []).filter(
                      (ev: any) =>
                        String(ev.type || '').toLowerCase() === 'var' ||
                        /disallow|cancel/i.test(String(ev.detail || ''))
                    );

                    const isCancelledVarEv = (ev: any) => {
                      const low = `${ev.detail || ''} ${ev.comments || ''}`.toLowerCase();
                      return (
                        low.includes('cancel') ||
                        low.includes('disallow') ||
                        low.includes('overturn') ||
                        low.includes('no goal') ||
                        low.includes('no penalty')
                      );
                    };

                    const homeVarTotal = varEvents.filter((e: any) => Boolean(e.isHome)).length;
                    const awayVarTotal = varEvents.filter((e: any) => !e.isHome).length;
                    const homeVarCancelled = varEvents.filter(
                      (e: any) => Boolean(e.isHome) && isCancelledVarEv(e)
                    ).length;
                    const awayVarCancelled = varEvents.filter(
                      (e: any) => !e.isHome && isCancelledVarEv(e)
                    ).length;

                    const hasApiStats = (fotmobModalData.statistics || []).length >= 2;
                    const hItems = hasApiStats ? fotmobModalData.statistics[0]?.items || [] : [];
                    const aItems = hasApiStats ? fotmobModalData.statistics[1]?.items || [] : [];

                    const trLabels: Record<string, string> = {
                      expected_goals: 'Gol Beklentisi (xG)',
                      'Ball Possession': 'Topla Oynama',
                      'Total Shots': 'Toplam Şut',
                      'Shots on Goal': 'İsabetli Şut',
                      'Shots off Goal': 'İsabetsiz Şut',
                      'Blocked Shots': 'Engellenen Şut',
                      'Shots insidebox': 'Ceza Sahası İçi Şut',
                      'Shots outsidebox': 'Ceza Sahası Dışı Şut',
                      'Corner Kicks': 'Korner',
                      Offsides: 'Ofsayt',
                      'Goalkeeper Saves': 'Kaleci Kurtarışı',
                      Fouls: 'Faul',
                      'Yellow Cards': 'Sarı Kart',
                      'Red Cards': 'Kırmızı Kart',
                      'Total passes': 'Toplam Pas',
                      'Passes accurate': 'İsabetli Pas',
                      'Passes %': 'Pas İsabet %'
                    };

                    const renderStatBarRow = (
                      keyStr: string,
                      labelTxt: string,
                      hVal: string | number,
                      aVal: string | number,
                      accentHomeCls = 'bg-[#00985f]'
                    ) => {
                      const hN = parseFloat(String(hVal).replace('%', '')) || 0;
                      const aN = parseFloat(String(aVal).replace('%', '')) || 0;
                      const pct = hN + aN > 0 ? Math.round((hN / (hN + aN)) * 100) : 50;
                      return (
                        <div key={keyStr} className="flex flex-col gap-1">
                          <div className="flex items-center justify-between font-extrabold">
                            <span>{String(hVal)}</span>
                            <span className={ui.muted}>{labelTxt}</span>
                            <span>{String(aVal)}</span>
                          </div>
                          <div
                            className={`w-full h-1.5 rounded-full ${ui.subBg} overflow-hidden flex`}
                          >
                            <div style={{ width: `${pct}%` }} className={`h-full ${accentHomeCls}`} />
                            <div
                              style={{ width: `${100 - pct}%` }}
                              className="h-full bg-[#6b7280]"
                            />
                          </div>
                        </div>
                      );
                    };

                    return (
                      <div className="flex flex-col gap-3.5 tabular-nums">
                        {/* VAR KARARLARI & İPTALLER ÖZEL İSTATİSTİK KUTUSU */}
                        <div
                          className={`rounded-2xl border ${
                            varEvents.length > 0
                              ? 'border-rose-500/50 bg-rose-500/[0.06]'
                              : ui.cardBg
                          } p-3 flex flex-col gap-2.5`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black flex items-center gap-1.5">
                              <span>📺</span>
                              <span>VAR Raporu &amp; İptal Kararları</span>
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-black ${
                                varEvents.length > 0
                                  ? 'bg-rose-600 text-white'
                                  : `${ui.subBg} ${ui.muted}`
                              }`}
                            >
                              {varEvents.length > 0
                                ? `${varEvents.length} VAR Müdahalesi`
                                : 'VAR İptali Yok'}
                            </span>
                          </div>

                          {renderStatBarRow(
                            'var-cancelled-bar',
                            "VAR'dan İptal (Gol / Penaltı)",
                            homeVarCancelled,
                            awayVarCancelled,
                            'bg-rose-500'
                          )}
                          {renderStatBarRow(
                            'var-total-bar',
                            'Toplam VAR İncelemesi',
                            homeVarTotal,
                            awayVarTotal,
                            'bg-amber-500'
                          )}

                          {varEvents.length > 0 && (
                            <div className={`pt-2 border-t ${ui.divider} flex flex-col gap-1.5`}>
                              {varEvents.map((vev: any, idx: number) => {
                                const isH = Boolean(vev.isHome);
                                const tName = isH
                                  ? fotmobModalData.homeTeam?.name
                                  : fotmobModalData.awayTeam?.name;
                                const tLogo = isH
                                  ? fotmobModalData.homeTeam?.logo
                                  : fotmobModalData.awayTeam?.logo;
                                const cancelled = isCancelledVarEv(vev);
                                const minTxt = `${vev.elapsed}${vev.extra ? `+${vev.extra}` : ''}'`;

                                return (
                                  <div
                                    key={`st-var-item-${idx}`}
                                    onClick={() =>
                                      Number(vev.playerId) > 0 &&
                                      openFootballPlayerProfile(
                                        Number(vev.playerId),
                                        vev.playerName,
                                        vev.playerPhoto,
                                        tName,
                                        tLogo
                                      )
                                    }
                                    className={`px-2.5 py-2 rounded-xl border ${ui.cardBg} flex items-center justify-between gap-2 ${
                                      Number(vev.playerId) > 0 ? 'cursor-pointer hover:brightness-105' : ''
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[10.5px] font-black shrink-0 ${
                                          cancelled
                                            ? 'bg-rose-600 text-white'
                                            : 'bg-amber-500 text-slate-950'
                                        }`}
                                      >
                                        {minTxt}
                                      </span>
                                      {tLogo && (
                                        <img
                                          src={tLogo}
                                          alt={tName}
                                          className="w-4 h-4 object-contain shrink-0"
                                        />
                                      )}
                                      <span className="font-extrabold truncate">
                                        {vev.playerName || tName || 'VAR Kararı'}
                                      </span>
                                    </div>

                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-black shrink-0 border ${
                                        cancelled
                                          ? 'bg-rose-500/15 border-rose-500/50 text-rose-400'
                                          : 'bg-amber-500/15 border-amber-400/50 text-amber-400'
                                      }`}
                                    >
                                      {cancelled ? '🚫 ' : '📺 '}
                                      {vev.methodLabel || 'VAR İncelemesi'}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* STANDART MAÇ İSTATİSTİKLERİ BARLARI */}
                        {!hasApiStats ? (
                          <div className={`py-6 text-center font-bold ${ui.muted}`}>
                            Detaylı saha istatistikleri henüz oluşmadı.
                          </div>
                        ) : (
                          hItems.map((hs: any, idx: number) => {
                            const as = aItems.find((x: any) => x.type === hs.type);
                            return renderStatBarRow(
                              `st-bar-${idx}`,
                              trLabels[hs.type] || hs.type,
                              hs.value ?? 0,
                              as?.value ?? 0
                            );
                          })
                        )}
                      </div>
                    );
                  })()}

                  {/* 4. SEKME: CANLI PUAN HESAPLI LİG SIRALAMASI (▲/▼ SIRA DEĞİŞİMLİ) */}
                  {fotmobModalTab === 'STANDINGS' && (() => {
                    const stS = String(fotmobModalData.statusShort || '').toUpperCase();
                    const isModalLive = ['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE'].includes(stS);
                    const isModalFin = ['FT', 'AET', 'PEN', 'FINISHED'].includes(stS);
                    const hTeamId = Number(fotmobModalData.homeTeam?.id || 0);
                    const aTeamId = Number(fotmobModalData.awayTeam?.id || 0);
                    const hg = Number(fotmobModalData.goalsHome ?? 0);
                    const ag = Number(fotmobModalData.goalsAway ?? 0);
                    const hasModalScore =
                      (isModalLive || isModalFin) &&
                      fotmobModalData.goalsHome !== null &&
                      fotmobModalData.goalsAway !== null;

                    const computedModalStandings = (fotmobModalData.standingsRows || []).map(
                      (r: any) => {
                        const isH = Number(r.teamId) === hTeamId;
                        const isA = Number(r.teamId) === aTeamId;

                        let played = Number(r.played || 0);
                        let win = Number(r.win || 0);
                        let draw = Number(r.draw || 0);
                        let lose = Number(r.lose || 0);
                        let goalsDiff = Number(r.goalsDiff || 0);
                        let points = Number(r.points || 0);
                        let matchBadgeText = '';
                        let matchBadgeState: 'WIN' | 'DRAW' | 'LOSE' | '' = '';

                        if (hasModalScore && (isH || isA)) {
                          const myG = isH ? hg : ag;
                          const opG = isH ? ag : hg;
                          matchBadgeText = `${hg}-${ag}`;
                          matchBadgeState = myG > opG ? 'WIN' : myG < opG ? 'LOSE' : 'DRAW';

                          // Canlı oynanırken API tablosuna anlık puan ve averajı ekle (MS olduğunda API zaten işlemiş olur)
                          if (isModalLive) {
                            played += 1;
                            goalsDiff += myG - opG;
                            if (myG > opG) {
                              win += 1;
                              points += 3;
                            } else if (myG === opG) {
                              draw += 1;
                              points += 1;
                            } else {
                              lose += 1;
                            }
                          }
                        }

                        return {
                          ...r,
                          baseRank: Number(r.rank || 0),
                          played,
                          win,
                          draw,
                          lose,
                          goalsDiff,
                          points,
                          isPlayingNow: isH || isA,
                          matchBadgeText,
                          matchBadgeState
                        };
                      }
                    );

                    if (isModalLive && hasModalScore) {
                      computedModalStandings.sort(
                        (a: any, b: any) =>
                          b.points - a.points ||
                          b.goalsDiff - a.goalsDiff ||
                          a.baseRank - b.baseRank
                      );
                    }

                    return (
                      <div className="flex flex-col gap-2">
                        {isModalLive && hasModalScore && (
                          <div className="px-3 py-2 rounded-xl border border-[#00985f]/55 bg-[#00985f]/10 flex items-center justify-between gap-2 text-[11px] font-extrabold">
                            <span className="flex items-center gap-1.5 text-[#26d07c]">
                              <span className="w-2 h-2 rounded-full bg-[#26d07c] animate-ping shrink-0" />
                              <span>Canlı Skora Göre Anlık Puan Sıralaması</span>
                            </span>
                            <span className="tabular-nums opacity-85">
                              {hg} - {ag}
                            </span>
                          </div>
                        )}

                        <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                          <table className="w-full text-left border-collapse tabular-nums text-xs">
                            <thead>
                              <tr
                                className={`border-b ${ui.divider} text-[11px] font-extrabold ${ui.muted}`}
                              >
                                <th className="py-2 pl-2.5 pr-1 w-10 text-center">#</th>
                                <th className="py-2 px-2">Takım</th>
                                <th className="py-2 px-1 text-center w-7">O</th>
                                <th className="py-2 px-1 text-center w-7">G</th>
                                <th className="py-2 px-1 text-center w-7">B</th>
                                <th className="py-2 px-1 text-center w-7">M</th>
                                <th className="py-2 px-1 text-center w-9">AV</th>
                                <th className={`py-2 px-2 text-center w-10 font-black ${ui.ptsCell}`}>
                                  P
                                </th>
                              </tr>
                            </thead>
                            <tbody className={`divide-y ${ui.divider}`}>
                              {computedModalStandings.map((r: any, idx: number) => {
                                const displayRank =
                                  isModalLive && hasModalScore ? idx + 1 : r.baseRank;
                                const rankDelta =
                                  isModalLive && hasModalScore && r.baseRank > 0
                                    ? r.baseRank - displayRank
                                    : 0;

                                const badgeCls =
                                  r.matchBadgeState === 'WIN'
                                    ? 'bg-[#00985f] text-white'
                                    : r.matchBadgeState === 'LOSE'
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-slate-600 text-white';

                                return (
                                  <tr
                                    key={`st-row-${r.teamId}`}
                                    className={
                                      r.isPlayingNow
                                        ? 'bg-[#00985f]/20 font-extrabold'
                                        : ui.rowHover
                                    }
                                  >
                                    <td className="py-2.5 pl-2 pr-1 text-center font-bold whitespace-nowrap">
                                      <span>{displayRank}</span>
                                      {rankDelta > 0 && (
                                        <span className="ml-0.5 text-[9.5px] font-black text-[#26d07c]">
                                          ▲{rankDelta}
                                        </span>
                                      )}
                                      {rankDelta < 0 && (
                                        <span className="ml-0.5 text-[9.5px] font-black text-rose-500">
                                          ▼{Math.abs(rankDelta)}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-2">
                                      <div className="flex items-center justify-between gap-1.5 min-w-0">
                                        <div className="flex items-center gap-2 min-w-0">
                                          {r.teamLogo && (
                                            <img
                                              src={r.teamLogo}
                                              alt=""
                                              className="w-[18px] h-[18px] object-contain shrink-0"
                                            />
                                          )}
                                          <span className="font-bold truncate">{r.teamName}</span>
                                        </div>
                                        {r.isPlayingNow && r.matchBadgeText && (
                                          <span
                                            className={`px-1.5 py-0.5 rounded text-[10px] font-black leading-none shrink-0 ${badgeCls}`}
                                          >
                                            {r.matchBadgeText}
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-1 text-center">{r.played}</td>
                                    <td className="py-2.5 px-1 text-center">{r.win}</td>
                                    <td className="py-2.5 px-1 text-center">{r.draw}</td>
                                    <td className="py-2.5 px-1 text-center">{r.lose}</td>
                                    <td className="py-2.5 px-1 text-center font-semibold">
                                      {r.goalsDiff > 0 ? `+${r.goalsDiff}` : r.goalsDiff}
                                    </td>
                                    <td
                                      className={`py-2.5 px-2 text-center font-black ${ui.ptsCell}`}
                                    >
                                      {r.points}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </>
            )}
          </div>
        </div>
        );
      })()}

      <PlayerProfileModal
        playerId={selectedFootballPlayer?.playerId ?? null}
        initialName={selectedFootballPlayer?.playerName}
        initialPhoto={selectedFootballPlayer?.playerPhoto}
        initialTeamName={selectedFootballPlayer?.teamName}
        initialTeamLogo={selectedFootballPlayer?.teamLogo}
        visualMode={visualMode}
        onClose={() => setSelectedFootballPlayer(null)}
        onQuotaUpdate={(rem) => setApiQuotaRem(rem)}
      />

      {selectedWorldClub && (
        <div
          className="relative z-[245]"
          onClickCapture={(e) => {
            const target = e.target as HTMLElement | null;
            if (!target) return;
            let cur: HTMLElement | null = target;
            for (let depth = 0; depth < 6 && cur; depth++) {
              const pImgs = cur.querySelectorAll('img[src*="/football/players/"]');
              if (pImgs.length === 1 && cur.clientHeight > 0 && cur.clientHeight <= 190) {
                const imgEl = pImgs[0] as HTMLImageElement;
                const src = imgEl.getAttribute('src') || '';
                const idMatch = src.match(/\/football\/players\/(\d+)\./);
                if (idMatch && Number(idMatch[1]) > 0) {
                  e.stopPropagation();
                  openFootballPlayerProfile(
                    Number(idMatch[1]),
                    imgEl.getAttribute('alt') || undefined,
                    src,
                    selectedWorldClub.teamName,
                    selectedWorldClub.teamLogo
                  );
                  return;
                }
              }
              if (pImgs.length > 1) break;
              cur = cur.parentElement;
            }
          }}
        >
          <ClubOverviewModal
            teamId={selectedWorldClub.teamId}
            teamNameFallback={selectedWorldClub.teamName}
            teamLogoFallback={selectedWorldClub.teamLogo}
            leagueId={selectedWorldClub.leagueId}
            leagueTitle={selectedWorldClub.leagueTitle}
            leagueLogo={selectedWorldClub.leagueLogo}
            leagueLogoStyle={undefined}
            visualMode={visualMode === 'etml-classic' ? 'fotmob' : visualMode}
            standingsRows={selectedWorldClub.standingsRows}
            initialSection="SQUAD"
            onClose={() => setSelectedWorldClub(null)}
            onSelectTeam={(nextId: number) =>
              setSelectedWorldClub((prev) => {
                if (!prev) return null;
                const hit = (prev.standingsRows || []).find(
                  (r: any) => Number(r.teamId) === Number(nextId)
                );
                return {
                  ...prev,
                  teamId: Number(nextId),
                  teamName: hit?.teamName || prev.teamName,
                  teamLogo: hit?.teamLogo || prev.teamLogo
                };
              })
            }
            onOpenMatch={(fixId: number) => {
              setSelectedWorldClub(null);
              openFotmobMatchModal(Number(fixId), 'FT');
            }}
            renderCrest={(tName: string, tLogo: string, cls: string) => {
              const fav = tName ? getClubLogoUrl(tName) : '';
              const src = tLogo || fav || '';
              return src ? (
                <img src={src} alt={tName} className={cls} loading="lazy" />
              ) : (
                <span
                  className={`${cls} rounded-full ${ui.subBg} inline-flex items-center justify-center text-xs font-black`}
                >
                  {String(tName || '?').slice(0, 2).toUpperCase()}
                </span>
              );
            }}
          />
        </div>
      )}

      <PlayerSeasonDossierModal
        playerId={selectedDossierPlayerId}
        onClose={() => setSelectedDossierPlayerId(null)}
        playersDirectory={dossierDirectory}
        matches={dossierMatches.map((dm: any) =>
          selectedDossierPlayerId &&
          dm?.winner_points &&
          typeof dm.winner_points === 'object' &&
          dm.winner_points[selectedDossierPlayerId] !== undefined
            ? { ...dm, points_awarded: Number(dm.winner_points[selectedDossierPlayerId]) }
            : dm
        )}
        weeksBonus={dossierWeeks}
        seasonLabel="2026-2027 SEZONU"
      />

      {isAdminUser && (
        <LeagueThemeStudioModal
          isOpen={isLeagueThemeStudioOpen}
          onClose={() => setIsLeagueThemeStudioOpen(false)}
          initialCategory={studioInitialCategory}
          bulletinCategories={Array.from(
            new Set(bulletinMatches.map((m) => m.category).filter(Boolean))
          )}
          resolveDefaultLogo={(cat) => resolveCategoryLogo(cat, '', true)}
        />
      )}
    </div>
  );
}