'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/utils/supabase';
import {
  PORTAL_SESSION_EVENT,
  PortalSession,
  readPortalSession,
  isSuperAdminUser,
  isFrictionUser,
  canTriggerLiveApi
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

function smartTeamMatch(bulletinTeam: string, apiTeam: string): boolean {
  const bRaw = String(bulletinTeam || '').toUpperCase();
  const aRaw = String(apiTeam || '').toUpperCase();

  // Bültende U19/U21/Kadın maçı değilse API'deki altyapı veya kadın takımını eşleştirme
  const youthOrWomen = /\b(U17|U18|U19|U20|U21|U23|WOMEN|FEMENINO|II)\b/;
  if (!youthOrWomen.test(bRaw) && youthOrWomen.test(aRaw)) return false;

  const b = cleanTeamToken(bulletinTeam);
  const a = cleanTeamToken(apiTeam);
  if (!b || !a) return false;
  if (b === a) return true;
  if (b.length >= 4 && a.includes(b)) return true;
  if (a.length >= 4 && b.includes(a)) return true;
  return false;
}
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
  getEliteTheme,
  getMatchTimeMs,
  parseDateLocal,
  getUniqueMatchId,
  getTodayDateString
} from '@/utils/themeEngine';
import { isStrictTffMatch } from '@/utils/tffDetector';

type BottomNavTab = 'MACLAR' | 'TAHMIN' | 'PUANLAR' | 'LIGLER' | 'DAHA_FAZLA';
type VisualMode = 'fotmob' | 'ebook-light' | 'ebook-dark';
type NameCaseMode = 'corporate' | 'upper';
type StandingsScope = 'GENEL' | 'HAFTALIK';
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
    logo: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/130.png'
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
  'UEFA CHAMPIONS LEAGUE': 'UEFA Champions League',
  'UEFA EUROPA LEAGUE': 'UEFA Europa League',
  'UEFA CONFERENCE LEAGUE': 'UEFA Conference League',
  'UEFA EUROPA CONFERENCE LEAGUE': 'UEFA Conference League',
  'LA LIGA': 'LaLiga',
  'LALIGA': 'LaLiga',
  'PREMIER LEAGUE': 'Premier League',
  'SERIE A': 'Serie A',
  'BUNDESLIGA': 'Bundesliga',
  'LIGUE 1': 'Ligue 1',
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
  'FC', 'CF', 'AC', 'AS', 'SC', 'SK', 'FK', 'SV', 'RB', 'PSV', 'LASK',
  'PSG', 'PAOK', 'AEK', 'AZ', 'CSKA', 'UEFA', 'TFF', 'DFB', 'FA', 'EFL',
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
  const chars = Array.from(text.toLocaleUpperCase('tr-TR'));
  return (
    <span
      className={`inline-flex flex-col items-center justify-end text-[8.5px] sm:text-[9.5px] font-extrabold select-none mx-auto ${className}`}
    >
      {liveDot && (
        <span className="w-1.5 h-1.5 rounded-full bg-[#26d07c] animate-pulse mb-0.5 shrink-0" />
      )}
      {chars.map((ch, idx) => (
        <span key={idx} className="block leading-[1.05]">
          {ch === ' ' ? '\u00A0' : ch}
        </span>
      ))}
    </span>
  );
}

function resolveCategoryLogo(category: string, fallbackLogo?: string): string {
  const c = normKey(category);
  if (c.includes('ZIRAAT') || c.includes('TURKIYE KUPASI') || c === 'ZTK') {
    return '/logos/ztk-dark.png?v=1';
  }
  if (c.includes('SAMPIYONLAR') || c.includes('CHAMPIONS')) {
    return '/logos/ucl-dark.png?v=2';
  }
  // ÖNCE KONFERANS LİGİ ("UEFA EUROPA CONFERENCE LEAGUE" içindeki EUROPA kelimesine takılmaması için)
  if (c.includes('KONFERANS') || c.includes('CONFERENCE') || c.includes('UECL')) {
    return '/logos/uecl-dark.png?v=2';
  }
  if (c.includes('AVRUPA LIGI') || c.includes('EUROPA')) {
    return '/logos/uel-dark.png?v=2';
  }
  if (c.includes('ULUSLAR') || c.includes('NATIONS')) {
    return 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/9806.png';
  }
  if (c.includes('PREMIER')) {
    return 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/47.png';
  }
  if (c.includes('LA LIGA') || c.includes('LALIGA')) {
    return 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/87.png';
  }
  if (c.includes('SERIE A')) {
    return 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/55.png';
  }
  if (c.includes('BUNDESLIGA')) {
    return 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/54.png';
  }
  if (c.includes('LIGUE 1')) {
    return 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/53.png';
  }
  if (c.includes('SUPER LIG')) {
    return 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/71.png';
  }
  if (c.includes('1 LIG') || c.includes('TFF 1')) {
    return 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/130.png';
  }
  return fallbackLogo || '';
}

function getTournamentCardTheme(
  categoryTitle: string,
  sampleHome: string,
  sampleAway: string
) {
  const c = normKey(categoryTitle);

  if (c.includes('SAMPIYONLAR') || c.includes('CHAMPIONS')) {
    const elite = getEliteTheme('UEFA ŞAMPİYONLAR LİGİ', sampleHome, sampleAway) as any;
    const bgImage = elite?.bgImg || "url('/cl-bg.png')";
    return {
      bgImage,
      wrap: 'relative rounded-2xl border border-indigo-400/40 bg-[#050c2a] text-white overflow-hidden shadow-lg',
      overlay: 'bg-gradient-to-b from-[#0a1958]/78 via-[#050d30]/84 to-[#03071c]/92',
      divider: 'divide-indigo-200/15 border-indigo-300/20',
      rowHover: 'hover:bg-white/[0.06]',
      subBg: 'bg-[#03081c]/85',
      innerCard: 'bg-[#0a153d]/85 border-indigo-300/25 text-white',
      muted: 'text-indigo-200/75'
    };
  }

  // UEFA KONFERANS LİGİ: FOSFORLU YEŞİL-SARIMSI ÖZEL KART (EUROPA KONTROLÜNDEN ÖNCE GELİR)
  if (c.includes('KONFERANS') || c.includes('CONFERENCE') || c.includes('UECL')) {
    const elite = getEliteTheme('UEFA KONFERANS LİGİ', sampleHome, sampleAway) as any;
    const rawBg = String(elite?.bgImg || '');
    const safeUeclBg =
      rawBg && !rawBg.toLowerCase().includes('uel') && !rawBg.toLowerCase().includes('europa')
        ? rawBg
        : '';
    return {
      bgImage: safeUeclBg,
      wrap: 'relative rounded-2xl border border-[#84cc16]/55 bg-[#07210d] text-white overflow-hidden shadow-[0_8px_24px_rgba(34,197,94,0.18)]',
      overlay:
        'bg-[radial-gradient(ellipse_at_top_right,_rgba(190,242,100,0.34)_0%,_rgba(22,163,74,0.32)_42%,_rgba(5,24,11,0.92)_100%)]',
      divider: 'divide-[#a3e635]/20 border-[#84cc16]/30',
      rowHover: 'hover:bg-[#a3e635]/[0.08]',
      subBg: 'bg-[#041508]/85',
      innerCard: 'bg-[#0b2e13]/85 border-[#84cc16]/35 text-white',
      muted: 'text-[#d9f99d]/80'
    };
  }

  // UEFA AVRUPA LİGİ (DOĞRU KART - AYNEN KORUNDU)
  if (c.includes('AVRUPA LIGI') || c.includes('EUROPA')) {
    const elite = getEliteTheme('UEFA AVRUPA LİGİ', sampleHome, sampleAway) as any;
    return {
      bgImage: elite?.bgImg || '',
      wrap: 'relative rounded-2xl border border-amber-500/35 bg-[#1a0c04] text-white overflow-hidden shadow-lg',
      overlay: 'bg-gradient-to-b from-[#3d1c06]/84 via-[#1f0e04]/90 to-[#0f0804]/95',
      divider: 'divide-amber-200/15 border-amber-400/20',
      rowHover: 'hover:bg-white/[0.06]',
      subBg: 'bg-[#120803]/85',
      innerCard: 'bg-[#261206]/85 border-amber-400/25 text-white',
      muted: 'text-amber-100/70'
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
      wrap: 'relative rounded-2xl border border-rose-500/35 bg-[#1f080b] text-white overflow-hidden shadow-lg',
      overlay: 'bg-gradient-to-b from-[#3d0e14]/84 via-[#21080c]/90 to-[#120507]/95',
      divider: 'divide-rose-200/15 border-rose-400/20',
      rowHover: 'hover:bg-white/[0.06]',
      subBg: 'bg-[#140507]/85',
      innerCard: 'bg-[#2b0b10]/85 border-rose-400/25 text-white',
      muted: 'text-rose-100/70'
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
      wrap: 'relative rounded-2xl border border-purple-400/35 bg-[#1b0724] text-white overflow-hidden shadow-lg',
      overlay: 'bg-gradient-to-b from-[#310c40]/84 via-[#1c0726]/90 to-[#0f0414]/95',
      divider: 'divide-purple-200/15 border-purple-400/20',
      rowHover: 'hover:bg-white/[0.06]',
      subBg: 'bg-[#120418]/85',
      innerCard: 'bg-[#260a33]/85 border-purple-400/25 text-white',
      muted: 'text-purple-100/70'
    };
  }

  if (c.includes('SERIE A') || c.includes('ITALYA') || c.includes('COPPA ITALIA')) {
    return {
      bgImage,
      wrap: 'relative rounded-2xl border border-sky-400/35 bg-[#06182e] text-white overflow-hidden shadow-lg',
      overlay: 'bg-gradient-to-b from-[#092b52]/84 via-[#061930]/90 to-[#040e1c]/95',
      divider: 'divide-sky-200/15 border-sky-400/20',
      rowHover: 'hover:bg-white/[0.06]',
      subBg: 'bg-[#040f1e]/85',
      innerCard: 'bg-[#082240]/85 border-sky-400/25 text-white',
      muted: 'text-sky-100/70'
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
      wrap: 'relative rounded-2xl border border-red-500/35 bg-[#1c0708] text-white overflow-hidden shadow-lg',
      overlay: 'bg-gradient-to-b from-[#380a0d]/84 via-[#1f0709]/90 to-[#110405]/95',
      divider: 'divide-red-200/15 border-red-400/20',
      rowHover: 'hover:bg-white/[0.06]',
      subBg: 'bg-[#120405]/85',
      innerCard: 'bg-[#29090b]/85 border-red-400/25 text-white',
      muted: 'text-red-100/70'
    };
  }

  if (c.includes('LIGUE 1') || c.includes('FRANSA')) {
    return {
      bgImage,
      wrap: 'relative rounded-2xl border border-blue-400/30 bg-[#071326] text-white overflow-hidden shadow-lg',
      overlay: 'bg-gradient-to-b from-[#0c2242]/84 via-[#071529]/90 to-[#040b17]/95',
      divider: 'divide-blue-200/15 border-blue-300/20',
      rowHover: 'hover:bg-white/[0.06]',
      subBg: 'bg-[#050d1a]/85',
      innerCard: 'bg-[#0b1d38]/85 border-blue-300/25 text-white',
      muted: 'text-blue-100/70'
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
      wrap: 'relative rounded-2xl border border-red-500/35 bg-[#1f070b] text-white overflow-hidden shadow-lg',
      overlay: 'bg-gradient-to-b from-[#3b0b13]/84 via-[#20070c]/90 to-[#120407]/95',
      divider: 'divide-red-200/15 border-red-400/20',
      rowHover: 'hover:bg-white/[0.06]',
      subBg: 'bg-[#140508]/85',
      innerCard: 'bg-[#2b0910]/85 border-red-400/25 text-white',
      muted: 'text-red-100/70'
    };
  }

  return {
    bgImage,
    wrap: 'relative rounded-2xl border border-slate-500/30 bg-[#151a22] text-white overflow-hidden shadow-lg',
    overlay: 'bg-gradient-to-b from-[#1e2633]/86 via-[#161b24]/92 to-[#10141b]/96',
    divider: 'divide-white/10 border-white/15',
    rowHover: 'hover:bg-white/[0.05]',
    subBg: 'bg-[#0e1218]/85',
    innerCard: 'bg-[#1b222e]/85 border-white/15 text-white',
    muted: 'text-slate-300/75'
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

  // Görünüm ve Yazı Modları
  const [visualMode, setVisualMode] = useState<VisualMode>('fotmob');
  const [nameCaseMode, setNameCaseMode] = useState<NameCaseMode>('corporate');
  const [isQuickMenuOpen, setIsQuickMenuOpen] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [globalSearch, setGlobalSearch] = useState<string>('');
  const [matchViewMode, setMatchViewMode] = useState<'ALL' | 'LIVE_FIRST' | 'ONLY_LIVE'>('ALL');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);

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
  const [activePredWeek, setActivePredWeek] = useState<number>(56);
  const [savingPredKey, setSavingPredKey] = useState<string | null>(null);

  // Puanlar & Arşiv Sekmesi Durumları
  const [standingsScope, setStandingsScope] = useState<StandingsScope>('GENEL');
  const [categoryTab, setCategoryTab] = useState<ScoreCategoryTab>('MASTER');
  const [archiveWeek, setArchiveWeek] = useState<number>(56);
  const [archiveWeekMatches, setArchiveWeekMatches] = useState<any[]>([]);
  const [archiveLoading, setArchiveLoading] = useState<boolean>(false);
  const [standingsSearch, setStandingsSearch] = useState<string>('');

  // Dünya Ligleri Sekmesi Durumları
  const [leagueSearchQuery, setLeagueSearchQuery] = useState<string>('');
  const [openedWorldLeague, setOpenedWorldLeague] = useState<FotmobLeagueDirectoryItem | null>(
    null
  );
  const [worldLeagueData, setWorldLeagueData] = useState<any>(null);
  const [worldLeagueLoading, setWorldLeagueLoading] = useState<boolean>(false);
  const [worldLeagueSubTab, setWorldLeagueSubTab] = useState<'TABLO' | 'MACLAR'>('TABLO');

  // Kulüp Arması Değiştirme Modalı ("Daha fazla" sekmesinden açılır)
  const [isClubPickerOpen, setIsClubPickerOpen] = useState<boolean>(false);
  const [clubPickerSearch, setClubPickerSearch] = useState<string>('');
  const [savingClubCrest, setSavingClubCrest] = useState<boolean>(false);

  // Yarışmacı Sezon Karnesi Modalı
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

    const savedVisual = localStorage.getItem('etml_corp_test_visual') as VisualMode | null;
    if (savedVisual && ['fotmob', 'ebook-light', 'ebook-dark'].includes(savedVisual)) {
      setVisualMode(savedVisual);
    }
    const savedCase = localStorage.getItem('etml_corp_test_case') as NameCaseMode | null;
    if (savedCase && ['corporate', 'upper'].includes(savedCase)) {
      setNameCaseMode(savedCase);
    }
    setSoundEnabled(localStorage.getItem('etml_goal_sound_on') === '1');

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

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 10_000);
    return () => clearInterval(t);
  }, []);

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
    return isAdminUser;
  }, [isAdminUser]);

  // Ana Verileri Yükle
  useEffect(() => {
    if (!authChecked || !isAuthorizedTester) {
      setLoading(false);
      return;
    }

    const loadInitial = async () => {
      setLoading(true);
      try {
        await refreshCustomClubsCache();
        const [playersRes, offPlayersRes, sumRes, bultenRes, weeksRes] = await Promise.all([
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
            .limit(1000),
          supabase
            .from('etml_official_weeks')
            .select('week_num')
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

        playerTableLookupRef.current = pLookup;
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

        const bulWeeks = Array.from(new Set(mappedBul.map((m) => m.week_num))).sort(
          (a, b) => a - b
        );
        const offWeekNums = (weeksRes.data || []).map((w: any) => Number(w.week_num));
        const mergedWeeks = Array.from(new Set([...bulWeeks, ...offWeekNums]))
          .filter((w) => w > 0)
          .sort((a, b) => b - a);
        setAllSeasonWeeks(mergedWeeks);

        const checkNow = Date.now();
        const todayDateKey = getTodayDateString();
        let currentWk =
          mappedBul.find((m) => m.date === todayDateKey)?.week_num || 0;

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
        if (!currentWk) currentWk = bulWeeks[bulWeeks.length - 1] || 56;

        setActivePredWeek(currentWk);
        setArchiveWeek(currentWk);

        // Bugün ±10 gün içindeki tüm aktif bülten haftalarını (56. Hafta dahil) kesin olarak yakala
        const recentWeeks = bulWeeks.filter((wk) => {
          if (Math.abs(wk - currentWk) <= 2) return true;
          return mappedBul
            .filter((m) => m.week_num === wk)
            .some((m) => {
              const kMs = getMatchTimeMs(m.date, m.time);
              return kMs > 0 && Math.abs(kMs - checkNow) <= 10 * 86_400_000;
            });
        });

        if (recentWeeks.length > 0) {
          const allBulMatchIds = mappedBul.map((m) => getUniqueMatchId(m.week_num, m.id));
          trackedMatchIdsRef.current = mappedBul
            .filter((m) => recentWeeks.includes(m.week_num))
            .map((m) => getUniqueMatchId(m.week_num, m.id));

          const [liveRes, offMatchRes] = await Promise.all([
            supabase
              .from('live_matches')
              .select('id, home_score, away_score, status, elapsed, updated_at, events')
              .in('id', allBulMatchIds),
            supabase
              .from('etml_official_matches')
              .select(
                'id, week_num, match_index, status, pool_type, home_score, away_score, points_awarded, winner_ids'
              )
              .gte('week_num', 41)
              .limit(1000)
          ]);

          // Supabase 1000 satır sınırına takılmadan haftalık tüm 1296+ tahmini eksiksiz çek
          const predLists = await Promise.all(
            recentWeeks.map(async (wk) => {
              let wkRows: any[] = [];
              let from = 0;
              const step = 1000;
              let keepGoing = true;
              while (keepGoing) {
                const { data, error } = await supabase
                  .from('player_predictions')
                  .select('user_id, week_num, match_index, predicted_score')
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
              return wkRows;
            })
          );

          (sumRes.data || []).forEach((sr: any) => {
            const uid = String(sr.user_id || '').trim();
            if (uid && !EXCLUDED_IDS.has(uid) && !nextAcc[uid] && sr.oyuncu_adi) {
              nextAcc[uid] = { name: sr.oyuncu_adi, favTeam: '' };
            }
          });
          setAccountsMap({ ...nextAcc });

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
          predLists.flat().forEach((pr: any) => {
            const uid = String(pr.user_id || '').trim();
            if (!uid || EXCLUDED_IDS.has(uid)) return;
            const sc = String(pr.predicted_score || '')
              .replace(/\s+/g, '')
              .replace(':', '-');
            if (sc) pMap[`${uid}-${pr.week_num}-${pr.match_index}`] = sc;
          });
          setPredictionsMap(pMap);
        }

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

  // FotMob Tam Maç Detay Penceresi (İlk 11, İstatistik, Hakem & Stadyum)
  const [activeFotmobFixtureId, setActiveFotmobFixtureId] = useState<number | null>(null);
  const [fotmobModalData, setFotmobModalData] = useState<any>(null);
  const [fotmobModalLoading, setFotmobModalLoading] = useState<boolean>(false);
  const [fotmobModalTab, setFotmobModalTab] = useState<'EVENTS' | 'LINEUPS' | 'STATS'>('EVENTS');

  const prevLiveScoresRef = useRef<Record<string, string>>({});
  const scoresSeededRef = useRef<boolean>(false);
  const goalAudioRef = useRef<HTMLAudioElement | null>(null);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;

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

  const applyLiveRowsWithGoalCheck = (rows: any[]) => {
    if (!rows || rows.length === 0) return;
    setLiveMap((prev) => {
      const next = { ...prev };
      rows.forEach((row: any) => {
        if (!row || row.id === undefined) return;
        const k = String(row.id);
        const h = parseInt(String(row.home_score ?? ''), 10);
        const a = parseInt(String(row.away_score ?? ''), 10);
        if (!isNaN(h) && !isNaN(a)) {
          const newSc = `${h}-${a}`;
          const prevSc = prevLiveScoresRef.current[k];
          if (scoresSeededRef.current && prevSc && prevSc !== newSc) {
            const [pH, pA] = prevSc.split('-').map((n) => parseInt(n, 10) || 0);
            if (h + a > pH + pA) {
              setGoalFlashMap((gf) => ({ ...gf, [k]: true }));
              if (soundEnabledRef.current) playGoalSound(false);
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
        next[k] = { ...(prev[k] || {}), ...row };
      });
      scoresSeededRef.current = true;
      return next;
    });
  };

  const radarContextRef = useRef({
    matches: bulletinMatches,
    offMap: officialMatchMap,
    liveMap: liveMap,
    activeDate: selectedDateStr
  });
  radarContextRef.current = {
    matches: bulletinMatches,
    offMap: officialMatchMap,
    liveMap: liveMap,
    activeDate: selectedDateStr
  };

  // GERÇEK REAL-TIME UYDU MOTORU (live=all + Europe/Istanbul Tarih Senkronu -> Dakika, Skor ve Olayları Bağlar)
  const syncLiveTimingFromSatellite = async (forceManual = false) => {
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
      const targetWeeks = Array.from(new Set(activeWindowMatches.map((m) => m.week_num)));
      const apiIdLookup: Record<string, any> = {};
      if (targetWeeks.length > 0) {
        const { data: bulRows } = await supabase
          .from('matches_bulletin')
          .select('week_num, match_index, api_match_id')
          .in('week_num', targetWeeks);
        (bulRows || []).forEach((b: any) => {
          if (b.api_match_id && !String(b.api_match_id).startsWith('manuel-')) {
            apiIdLookup[`${b.week_num}-${b.match_index}`] = Number(b.api_match_id);
          }
        });
      }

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
          if (byId) return byId;
        }
        const kMs = getMatchTimeMs(bMac.date, bMac.time);
        return pool.find((f: any) => {
          const fTs = Number(f?.fixture?.timestamp || 0) * 1000;
          if (kMs > 0 && fTs > 0 && Math.abs(fTs - kMs) > 4 * 3600_000) return false;
          return (
            smartTeamMatch(bMac.homeTeam, f?.teams?.home?.name) &&
            smartTeamMatch(bMac.awayTeam, f?.teams?.away?.name)
          );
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

        const fix =
          findMatchingFixture(bMac, liveFixtures) || findMatchingFixture(bMac, dateFixtures);
        if (!fix) continue;

        const fixtureId = Number(fix.fixture.id);
        if (!apiIdLookup[`${bMac.week_num}-${bMac.id}`] && fixtureId) {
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
        let finalEventsJson = lvMap[uidStr]?.events || '[]';
        if (incomingEvents.length > 0 || fix.fixture?.status?.extra) {
          const evList = incomingEvents.map((ev: any) => ({
            type: ev.type,
            detail: ev.detail,
            time: { elapsed: ev.time?.elapsed, extra: ev.time?.extra },
            team: { id: ev.team?.id, name: ev.team?.name },
            player: { name: ev.player?.name },
            assist: ev.assist?.name ? { name: ev.assist.name } : undefined
          }));
          if (fix.fixture?.status?.extra) {
            evList.push({ type: 'SystemTime', detail: fix.fixture.status.extra });
          }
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
        await supabase.from('live_matches').upsert(upserts, { onConflict: 'id' });
        applyLiveRowsWithGoalCheck(upserts);
      }

      // Sunucu tarafı otomatik mühürleme varsa onu da sessizce tetikle
      fetch(`/api/canli-skor?t=${Date.now()}`, { cache: 'no-store' }).catch(() => {});
    } catch {
    } finally {
      if (forceManual) setIsSatelliteSyncing(false);
    }
  };

  useEffect(() => {
    if (!authChecked || !isAuthorizedTester || bulletinMatches.length === 0) return;

    const pullLatestFromSupabase = async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const ids = trackedMatchIdsRef.current;
      if (!ids || ids.length === 0) return;

      const [liveDbRes, offDbRes] = await Promise.all([
        supabase
          .from('live_matches')
          .select('id, home_score, away_score, status, elapsed, updated_at, events')
          .in('id', ids),
        supabase
          .from('etml_official_matches')
          .select(
            'id, week_num, match_index, status, pool_type, home_score, away_score, points_awarded, winner_ids'
          )
          .in('id', ids)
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

    pullLatestFromSupabase().then(() => {
      syncLiveTimingFromSatellite(false);
    });

    const satTimer = setInterval(() => syncLiveTimingFromSatellite(false), 30_000);
    const dbTimer = setInterval(pullLatestFromSupabase, 15_000);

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
  const openFotmobMatchModal = async (apiFixtureId: number, statusShort = 'LIVE') => {
    if (!apiFixtureId) return;
    setActiveFotmobFixtureId(apiFixtureId);
    setFotmobModalTab('EVENTS');
    setFotmobModalLoading(true);
    try {
      const res = await fetch(
        `/api/lig-tablosu?fixtureId=${apiFixtureId}&status=${encodeURIComponent(
          statusShort
        )}&force=1&t=${Date.now()}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!data?.error) setFotmobModalData(data);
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
        'id, week_num, match_index, category, pool_type, home_team, away_team, home_score, away_score, status, winner_ids, points_awarded'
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

  // Dünya Ligleri Sekmesinde Bir Lig Seçildiğinde Canlı Tablosunu Çek
  useEffect(() => {
    if (!openedWorldLeague) {
      setWorldLeagueData(null);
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
          setWorldLeagueData(json);
          setWorldLeagueLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setWorldLeagueLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [openedWorldLeague]);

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
    let h = -1;
    let a = -1;
    if (curRaw && curRaw.includes('-')) {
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
    setSavingPredKey(predKey);
    await supabase.from('player_predictions').upsert(
      [
        {
          user_id: uid,
          week_num: weekNum,
          match_index: matchIdx,
          predicted_score: nextScore
        }
      ],
      { onConflict: 'user_id,week_num,match_index' }
    );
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

    const sysExtra = safeEvents.find((e: any) => e.type === 'SystemTime')?.detail || null;

    let minuteText = '';
    if (isLive) {
      if (isHT) {
        minuteText = 'İY';
      } else if (lv?.elapsed) {
        const dyn = getDynamicMinuteText(lv, nowMs);
        minuteText =
          sysExtra && (dyn === '45' || dyn === '90' || dyn === '90+')
            ? `${lv.elapsed}+${sysExtra}`
            : dyn;
      } else {
        minuteText = '1';
      }
    }

    const homeEvents: any[] = [];
    const awayEvents: any[] = [];
    safeEvents.forEach((ev: any) => {
      if (!ev || ev.type === 'SystemTime') return;
      if (ev.isHome === true || smartTeamMatch(m.homeTeam, ev.team?.name || '')) {
        homeEvents.push(ev);
      } else if (ev.isHome === false || smartTeamMatch(m.awayTeam, ev.team?.name || '')) {
        awayEvents.push(ev);
      }
    });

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

    const apiMatchId =
      lv?.api_match_id && !String(lv.api_match_id).startsWith('manuel-')
        ? Number(lv.api_match_id)
        : 0;

    return {
      uidStr,
      off,
      lv,
      kMs,
      isFin,
      isLive,
      isHT,
      isWaitingApproval,
      hScore,
      aScore,
      minuteText,
      homeEvents,
      awayEvents,
      countdownText,
      apiMatchId
    };
  };

  // Aktif Haftanın (Örn: 56. Hafta) Canlı Sayfası Altındaki Anlık Puan Tablosu
  const activeWeekLiveSummary = useMemo(() => {
    const wMatches = bulletinMatches.filter((m) => m.week_num === activePredWeek);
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

    wMatches.forEach((m) => {
      const st = getMatchState(m);
      const isTff = isStrictTffMatch(m.category, m.homeTeam, m.awayTeam, st.off?.pool_type);
      if (st.isFin) finCount += 1;
      else if (st.isLive) lvCount += 1;

      if (st.off && st.off.status === 'FINISHED') {
        const pts = Number(st.off.points_awarded || 0);
        (st.off.winner_ids || []).forEach((pid: string) => {
          if (!wMap[pid]) return;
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
        const pts = calcMatchPts(winners.length);
        winners.forEach((pid) => {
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

    return { total: wMatches.length, finCount, lvCount, rows };
  }, [
    bulletinMatches,
    activePredWeek,
    accountsMap,
    officialMatchMap,
    liveMap,
    predictionsMap,
    liveCardCatTab,
    nowMs
  ]);

  // FotMob Üst Tarih Şeridi
  const todayStr = getTodayDateString();
  const dateTabs = useMemo(() => {
    const todayDate = parseDateLocal(todayStr);
    todayDate.setHours(0, 0, 0, 0);
    const cutoffMs = todayDate.getTime() - 2 * 86_400_000;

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

    bulletinMatches.forEach((m) => {
      if (!m.date) return;
      const d = parseDateLocal(m.date);
      d.setHours(0, 0, 0, 0);
      const dMs = d.getTime();
      const st = getMatchState(m);
      if (dMs < cutoffMs && !st.isLive && m.week_num !== activePredWeek) return;

      if (!map[m.date]) {
        map[m.date] = {
          dateStr: m.date,
          sortMs: dMs,
          label: formatClassicDatePill(m.date),
          count: 0,
          liveCount: 0,
          unfinishedCount: 0
        };
      }
      map[m.date].count += 1;
      if (st.isLive) map[m.date].liveCount += 1;
      if (!st.isFin) map[m.date].unfinishedCount += 1;
    });

    return Object.values(map).sort((a, b) => a.sortMs - b.sortMs);
  }, [bulletinMatches, officialMatchMap, liveMap, todayStr, activePredWeek, nowMs]);

  const activeDateStr = useMemo(() => {
    if (selectedDateStr && dateTabs.some((t) => t.dateStr === selectedDateStr)) {
      return selectedDateStr;
    }

    // 1. ÖNCELİK: Hangi günde oynanan CANLI maç varsa (saat 00:00'ı geçse bile!) o gün açık kalır
    const liveDay = dateTabs.find((t) => t.liveCount > 0);
    if (liveDay) return liveDay.dateStr;

    const todayDate = parseDateLocal(todayStr);
    todayDate.setHours(0, 0, 0, 0);
    const todayMs = todayDate.getTime();

    // 2. ÖNCELİK: Türkiye saatiyle gece 00:00 - 04:30 arasıysa akşam seansı gününde (örn. 9 Aralık Çarşamba) kal
    const trNow = new Date(Date.now() + 3 * 3600_000);
    const trHour = trNow.getUTCHours();
    const trMin = trNow.getUTCMinutes();
    if (trHour < 4 || (trHour === 4 && trMin <= 30)) {
      const yesterdayMs = todayMs - 86_400_000;
      const yesterdayTab = dateTabs.find((t) => t.sortMs === yesterdayMs);
      if (yesterdayTab) return yesterdayTab.dateStr;
    }

    // 3. ÖNCELİK: Bugünün maçları varsa bugün, yoksa sıradaki ilk maç günü
    const todayMatch = dateTabs.find((t) => t.dateStr === todayStr);
    if (todayMatch) return todayMatch.dateStr;

    const nextUpcoming = dateTabs.find((t) => t.sortMs >= todayMs);
    if (nextUpcoming) return nextUpcoming.dateStr;

    return dateTabs[dateTabs.length - 1]?.dateStr || todayStr;
  }, [selectedDateStr, dateTabs, todayStr]);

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

    // 2) CANLIYA GÖRE AYARLA MODU: Canlılar kendi kategorisinde en üstte (başlamamışlar kesilir), kalanlar altta kendi kategorisinde
    if (matchViewMode === 'LIVE_FIRST') {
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
    }

    // 3) HEPSİ MODU: Her turnuva kendi tek kartında (canlı + başlamamış bir arada normal yerinde)
    return buildGroups(dayList, 'ALL');
  }, [
    bulletinMatches,
    activeDateStr,
    matchViewMode,
    globalSearch,
    officialMatchMap,
    liveMap,
    nowMs
  ]);

  const totalLiveCountNow = useMemo(() => {
    return bulletinMatches.filter((m) => getMatchState(m).isLive).length;
  }, [bulletinMatches, officialMatchMap, liveMap, nowMs]);

  // Genel Puan Tablosu ve Anlık Sıralama Haritası (Kazananlar akordiyonunda sıra göstermek için)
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
      const pts = calcMatchPts(winners.length);
      const isTff = isStrictTffMatch(m.category, m.homeTeam, m.awayTeam, st.off?.pool_type);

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

    const allRows = Object.values(tableMap);
    const rankLookup: Record<string, { rank: number; master: number; skor: number }> = {};
    [...allRows]
      .sort((a, b) => b.master - a.master || b.skor - a.skor || a.rawName.localeCompare(b.rawName, 'tr'))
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
        return b.skor - a.skor || b.master - a.master || a.rawName.localeCompare(b.rawName, 'tr');
      }
      return b.master - a.master || b.skor - a.skor || a.rawName.localeCompare(b.rawName, 'tr');
    });

    const q = normKey(standingsSearch);
    const filteredStandings = allRows
      .map((item, idx) => ({ ...item, displayRank: idx + 1 }))
      .filter((item) => !q || normKey(item.rawName).includes(q));

    return {
      overallStandings: filteredStandings,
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
    standingsSearch,
    nowMs
  ]);

  // Seçili Hafta Arşiv Puan Tablosu
  const weeklyArchiveStandings = useMemo(() => {
    const wMap: Record<
      string,
      {
        id: string;
        rawName: string;
        favTeam: string;
        dfo: number;
        tff: number;
        master: number;
        dfoSkor: number;
        tffSkor: number;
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
        dfoSkor: 0,
        tffSkor: 0,
        skor: 0,
        liveAdd: 0
      };
    });

    const memMatches = bulletinMatches.filter((m) => m.week_num === archiveWeek);
    if (memMatches.length > 0) {
      memMatches.forEach((m) => {
        const st = getMatchState(m);
        const isTff = isStrictTffMatch(m.category, m.homeTeam, m.awayTeam, st.off?.pool_type);

        if (st.off && st.off.status === 'FINISHED') {
          const pts = Number(st.off.points_awarded || 0);
          (st.off.winner_ids || []).forEach((pid: string) => {
            if (!wMap[pid]) return;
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
          const pts = calcMatchPts(winners.length);
          winners.forEach((pid) => {
            wMap[pid].master += pts;
            wMap[pid].skor += 1;
            if (st.isLive) wMap[pid].liveAdd += pts;
            if (isTff) {
              wMap[pid].tff += pts;
              wMap[pid].tffSkor += 1;
            } else {
              wMap[pid].dfo += pts;
              wMap[pid].dfoSkor += 1;
            }
          });
        }
      });
    } else {
      archiveWeekMatches.forEach((m: any) => {
        if (m.status !== 'FINISHED') return;
        const pts = Number(m.points_awarded || 0);
        const isTff = m.pool_type === 'TFF';
        (m.winner_ids || []).forEach((pid: string) => {
          if (!wMap[pid]) return;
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

    const q = normKey(standingsSearch);
    return Object.values(wMap)
      .filter((r) => {
        if (categoryTab === 'DFO') return r.dfo > 0 || r.dfoSkor > 0;
        if (categoryTab === 'TFF') return r.tff > 0 || r.tffSkor > 0;
        if (categoryTab === 'SKOR') return r.skor > 0;
        return r.master > 0 || r.skor > 0;
      })
      .sort((a, b) => {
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
      })
      .map((item, idx) => ({ ...item, displayRank: idx + 1 }))
      .filter((item) => !q || normKey(item.rawName).includes(q));
  }, [
    accountsMap,
    bulletinMatches,
    archiveWeek,
    archiveWeekMatches,
    officialMatchMap,
    liveMap,
    predictionsMap,
    categoryTab,
    standingsSearch,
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

  const isLight = visualMode === 'ebook-light';
  const ui = isLight
    ? {
        appBg: 'bg-[#f2f2f2] text-[#111111]',
        headerBg: 'bg-[#ffffff] border-[#e0e0e0]',
        cardBg: 'bg-[#ffffff] border-[#e2e2e2]',
        subBg: 'bg-[#ededed]',
        divider: 'divide-[#ebebeb] border-[#e2e2e2]',
        rowHover: 'hover:bg-[#f7f7f7]',
        muted: 'text-[#6e6e6e]',
        navBg: 'bg-[#ffffff]/95 border-[#e0e0e0]',
        pillActive: 'bg-[#111111] text-[#ffffff] border-[#111111]',
        pillIdle: 'bg-[#f2f2f2] text-[#333333] border-[#d6d6d6]',
        ptsCell: 'bg-[#f0efe9] text-[#000000]',
        inputBg: 'bg-[#ededed] text-[#111111] placeholder-[#777777]'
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

  if (!authChecked) {
    return (
      <div className="fixed inset-0 z-[120] bg-[#0f0f0f] text-[#9e9e9e] flex items-center justify-center text-sm font-sans">
        Yükleniyor...
      </div>
    );
  }

  if (!isAuthorizedTester) {
    return (
      <div className="fixed inset-0 z-[120] bg-[#0f0f0f] text-[#f1f1f1] flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="max-w-sm w-full rounded-2xl border border-[#2a2a2a] bg-[#1d1d1d] p-6">
          <div className="text-base font-bold">ETML FotMob Test Alanı</div>
          <p className="text-xs text-[#9e9e9e] mt-2">
            Bu ekran şu an yalnızca yönetici önizlemesi için aktiftir.
          </p>
          <Link
            href="/canli"
            className="mt-5 inline-block px-4 py-2 rounded-full bg-white text-black text-xs font-semibold"
          >
            ← Ana Ekrana Dön
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={`fixed inset-0 z-[120] overflow-y-auto ${ui.appBg} font-sans select-none`}>
      <div className="max-w-[780px] mx-auto min-h-screen flex flex-col pb-24">
        {/* ================================================================= */}
        {/* FOTMOB ÜST BAR                                                    */}
        {/* ================================================================= */}
        

        {/* ================================================================= */}
        {/* FOTMOB ÜST BAR                                                    */}
        {/* ================================================================= */}
        <header className={`sticky top-0 z-40 border-b ${ui.headerBg} backdrop-blur-md`}>
          <div className="px-3.5 pt-3 pb-2.5 flex items-center justify-between gap-2">
            {bottomTab === 'MACLAR' && (
              <div className="flex items-center gap-0.5">
                <span className="text-[20px] font-black tracking-tighter">ETML</span>
                <span className="text-[18px] font-black text-[#26d07c] -mt-1">+</span>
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

            {bottomTab === 'PUANLAR' && (
              <h1 className="text-[19px] font-bold tracking-tight">Puanlar & Arşiv</h1>
            )}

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
                <>
                  {isAdminUser && (
                    <button
                      type="button"
                      disabled={isSatelliteSyncing}
                      onClick={() => syncLiveTimingFromSatellite(true)}
                      title="Yalnızca Önder Aslan görür • Kalan API Kotası"
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer ${ui.subBg} text-[#26d07c]`}
                    >
                      <span className={isSatelliteSyncing ? 'animate-spin' : ''}>📡</span>
                      <span className="tabular-nums">{apiQuotaRem}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const next = !soundEnabled;
                      setSoundEnabled(next);
                      localStorage.setItem('etml_goal_sound_on', next ? '1' : '0');
                      if (next) playGoalSound(true);
                    }}
                    title="Canlı Gol Sesi"
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs cursor-pointer ${
                      soundEnabled ? 'bg-[#00985f] text-white' : ui.subBg
                    }`}
                  >
                    {soundEnabled ? '🔊' : '🔇'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setMatchViewMode((prev) => (prev === 'ONLY_LIVE' ? 'ALL' : 'ONLY_LIVE'))
                    }
                    className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      matchViewMode === 'ONLY_LIVE'
                        ? 'bg-[#00985f] text-white'
                        : `${ui.subBg} ${totalLiveCountNow > 0 ? 'text-[#26d07c]' : ui.muted}`
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        matchViewMode === 'ONLY_LIVE'
                          ? 'bg-white'
                          : totalLiveCountNow > 0
                          ? 'bg-[#26d07c] animate-pulse'
                          : 'bg-current opacity-60'
                      }`}
                    />
                    <span>{totalLiveCountNow > 0 ? `Canlı (${totalLiveCountNow})` : 'Canlı'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsSearchOpen((p) => !p)}
                    title="Maç veya takım ara"
                    className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${ui.rowHover}`}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="w-[18px] h-[18px] fill-none stroke-current"
                      strokeWidth="2.2"
                    >
                      <circle cx="11" cy="11" r="7" />
                      <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
                    </svg>
                  </button>
                </>
              )}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsQuickMenuOpen((p) => !p)}
                  title="Görünüm ayarları"
                  className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${ui.rowHover}`}
                >
                  <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] fill-current">
                    <circle cx="12" cy="5" r="1.8" />
                    <circle cx="12" cy="12" r="1.8" />
                    <circle cx="12" cy="19" r="1.8" />
                  </svg>
                </button>

                {isQuickMenuOpen && (
                  <div
                    className={`absolute right-0 mt-2 w-56 rounded-2xl border ${ui.cardBg} shadow-2xl p-3 z-50 flex flex-col gap-2.5 text-xs`}
                  >
                    <div className={`text-[11px] font-semibold ${ui.muted}`}>Zemin Teması</div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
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
                          className={`py-1.5 rounded-lg font-semibold border cursor-pointer ${
                            visualMode === m.id ? ui.pillActive : ui.pillIdle
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    <div className={`text-[11px] font-semibold ${ui.muted} pt-1`}>Yazı Tipi</div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setNameCaseMode('corporate');
                          localStorage.setItem('etml_corp_test_case', 'corporate');
                        }}
                        className={`py-1.5 rounded-lg font-semibold border cursor-pointer ${
                          nameCaseMode === 'corporate' ? ui.pillActive : ui.pillIdle
                        }`}
                      >
                        Normal (FotMob)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNameCaseMode('upper');
                          localStorage.setItem('etml_corp_test_case', 'upper');
                        }}
                        className={`py-1.5 rounded-lg font-semibold border cursor-pointer ${
                          nameCaseMode === 'upper' ? ui.pillActive : ui.pillIdle
                        }`}
                      >
                        BÜYÜK HARF
                      </button>
                    </div>

                    <Link
                      href="/canli"
                      className={`mt-1 py-2 rounded-xl text-center font-semibold border ${ui.pillIdle}`}
                    >
                      ← Klasik ETML Ekranı
                    </Link>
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
        <main className="flex-1 px-1 sm:px-3 pt-2.5 flex flex-col gap-2.5">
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
                <>
                  {/* 1. ÜST SIRA: GÜN GÜN TARİH ŞERİDİ (9 ARALIK ÇARŞAMBA 10 | 10 ARALIK PERŞEMBE 29 ...) */}
                  {dateTabs.length > 0 && (
                    <div
                      className={`rounded-2xl border ${ui.cardBg} p-1.5 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
                    >
                      {dateTabs.map((dt) => {
                        const isActive =
                          matchViewMode !== 'ONLY_LIVE' && dt.dateStr === activeDateStr;
                        return (
                          <button
                            key={dt.dateStr}
                            type="button"
                            onClick={() => {
                              setSelectedDateStr(dt.dateStr);
                              if (matchViewMode === 'ONLY_LIVE') {
                                setMatchViewMode('ALL');
                              }
                            }}
                            className={`shrink-0 px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold tracking-tight flex items-center gap-1.5 cursor-pointer transition-colors ${
                              isActive
                                ? 'bg-[#00985f] text-white shadow-sm'
                                : `${ui.subBg} ${ui.muted} hover:opacity-90`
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
                            <span
                              className={`px-1.5 py-[1px] rounded-md text-[10px] font-black tabular-nums ${
                                isActive ? 'bg-black/25 text-white' : ui.cardBg
                              }`}
                            >
                              {dt.count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* 2. ALT SIRA: HEPSİ | CANLIYA GÖRE AYARLA | CANLI */}
                  <div className="px-0.5 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {(
                      [
                        { id: 'ALL', label: 'Hepsi' },
                        { id: 'LIVE_FIRST', label: 'Canlıya Göre Ayarla' },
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
                          onClick={() => setMatchViewMode(vm.id)}
                          className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                            active ? ui.pillActive : ui.pillIdle
                          }`}
                        >
                          {vm.label}
                        </button>
                      );
                    })}
                  </div>

                  {groupedDayMatches.length === 0 ? (
                    <div className={`rounded-2xl border ${ui.cardBg} p-10 text-center text-xs ${ui.muted}`}>
                      {matchViewMode === 'ONLY_LIVE'
                        ? 'Şu an oynanan aktif canlı müsabaka bulunmuyor.'
                        : 'Bu tarihte bülten müsabakası bulunmuyor.'}
                    </div>
                  ) : (
                    groupedDayMatches.map((grp) => {
                      const isCollapsed = Boolean(collapsedCategories[grp.categoryKey]);
                      const firstM = grp.matches[0];
                      const cUi = getTournamentCardTheme(
                        grp.categoryTitle,
                        firstM?.homeTeam || '',
                        firstM?.awayTeam || ''
                      );

                      return (
                        <div key={grp.categoryKey} className={cUi.wrap}>
                          {/* TÜM LİGLER & KUPALAR İÇİN ÖZEL ARKA PLAN KATMANI */}
                          {cUi.bgImage && (
                            <div
                              className="absolute inset-0 z-0 bg-cover bg-center opacity-50 pointer-events-none"
                              style={{ backgroundImage: cUi.bgImage }}
                            />
                          )}
                          <div
                            className={`absolute inset-0 z-0 pointer-events-none ${cUi.overlay}`}
                          />

                          <div className="relative z-10">
                            {/* LİG KART BAŞLIĞI: TAM ORTADA (SOL/SAĞ SİMETRİK) */}
                            <button
                              type="button"
                              onClick={() =>
                                setCollapsedCategories((p) => ({
                                  ...p,
                                  [grp.categoryKey]: !p[grp.categoryKey]
                                }))
                              }
                              className={`relative w-full px-9 py-3 flex items-center justify-center text-center cursor-pointer ${
                                !isCollapsed ? `border-b ${cUi.divider}` : ''
                              } ${cUi.rowHover}`}
                            >
                              <div className="inline-flex items-center justify-center gap-2 min-w-0 max-w-full">
                                {grp.categoryLogo ? (
                                  <img
                                    src={grp.categoryLogo}
                                    alt=""
                                    className="w-[18px] h-[18px] object-contain shrink-0"
                                  />
                                ) : (
                                  <span className="w-2 h-2 rounded-full bg-[#26d07c] shrink-0" />
                                )}
                                <span className="text-[13px] font-bold tracking-tight truncate">
                                  {formatFootballEntityName(grp.categoryTitle, nameCaseMode)}
                                </span>
                              </div>
                              <span
                                className={`absolute right-3.5 top-1/2 -translate-y-1/2 text-xs ${cUi.muted}`}
                              >
                                {isCollapsed ? '▼' : '▲'}
                              </span>
                            </button>

                            {/* LİGİN ALTINDAKİ MAÇ SATIRLARI */}
                            {!isCollapsed && (
                              <div className={`divide-y ${cUi.divider}`}>
                                {grp.matches.map((m) => {
                                  const st = getMatchState(m);
                                  const th = getEliteTheme(m.category, m.homeTeam, m.awayTeam);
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
                                  const predKey = activeUid
                                    ? `${activeUid}-${m.week_num}-${m.id}`
                                    : '';
                                  const myPred = predKey ? predictionsMap[predKey] || '' : '';
                                  const [myH, myA] =
                                    myPred && myPred.includes('-') ? myPred.split('-') : ['-', '-'];

                                  const curH = hasScore ? parseInt(st.hScore, 10) : -1;
                                  const curA = hasScore ? parseInt(st.aScore, 10) : -1;
                                  const myPH = myH !== '-' ? parseInt(myH, 10) : -1;
                                  const myPA = myA !== '-' ? parseInt(myA, 10) : -1;

                                  const isMyExactHit =
                                    hasScore && myPred === `${st.hScore}-${st.aScore}`;
                                  const isMyPossibleHit =
                                    hasScore &&
                                    !st.isFin &&
                                    !isMyExactHit &&
                                    myPH >= curH &&
                                    myPA >= curA;

                                  const lockBuf = isFrictionUser(activeUid) ? 90_000 : 60_000;
                                  const canEditPredHere =
                                    Boolean(activeUid) &&
                                    !st.isLive &&
                                    !st.isFin &&
                                    st.kMs > 0 &&
                                    nowMs < st.kMs - lockBuf;

                                  let myQuotaUsed = 0;
                                  if (activeUid && myPred) {
                                    for (let i = 1; i <= 24; i++) {
                                      if (
                                        predictionsMap[`${activeUid}-${m.week_num}-${i}`] === myPred
                                      ) {
                                        myQuotaUsed += 1;
                                      }
                                    }
                                  }

                                  const allPreds = Object.keys(accountsMap)
                                    .filter((pid) => !EXCLUDED_IDS.has(pid))
                                    .map((pid) => ({
                                      id: pid,
                                      rawName: accountsMap[pid].name,
                                      favTeam: accountsMap[pid].favTeam,
                                      pred: predictionsMap[`${pid}-${m.week_num}-${m.id}`] || ''
                                    }))
                                    .filter((x) => x.pred && x.pred !== '-')
                                    .sort((a, b) => a.rawName.localeCompare(b.rawName, 'tr'));

                                  const exactHitMap = new Map<
                                    string,
                                    { id: string; rawName: string; favTeam: string; pred: string }
                                  >();
                                  if (hasScore) {
                                    allPreds
                                      .filter((x) => x.pred === `${st.hScore}-${st.aScore}`)
                                      .forEach((x) => exactHitMap.set(x.id, x));

                                    if (Array.isArray(st.off?.winner_ids)) {
                                      st.off.winner_ids.forEach((wRaw: any) => {
                                        const wid = String(wRaw || '').trim();
                                        if (!wid || EXCLUDED_IDS.has(wid) || exactHitMap.has(wid)) {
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
                                  const exactHits = Array.from(exactHitMap.values()).sort((a, b) =>
                                    a.rawName.localeCompare(b.rawName, 'tr')
                                  );

                                  const possibleHits = hasScore
                                    ? allPreds.filter((x) => {
                                        if (st.isFin || exactHitMap.has(x.id)) return false;
                                        const [pH, pA] = x.pred
                                          .split('-')
                                          .map((n) => parseInt(n, 10));
                                        return !isNaN(pH) && !isNaN(pA) && pH >= curH && pA >= curA;
                                      })
                                    : allPreds;

                                  const eliminatedHits = hasScore
                                    ? allPreds.filter((x) => {
                                        if (exactHitMap.has(x.id)) return false;
                                        if (st.isFin) return true;
                                        const [pH, pA] = x.pred
                                          .split('-')
                                          .map((n) => parseInt(n, 10));
                                        return isNaN(pH) || isNaN(pA) || pH < curH || pA < curA;
                                      })
                                    : [];

                                  const awardedPts =
                                    st.isFin &&
                                    st.off?.status === 'FINISHED' &&
                                    Number(st.off?.points_awarded) > 0
                                      ? Number(st.off.points_awarded)
                                      : calcMatchPts(exactHits.length);

                                  const hasAnyEvents =
                                    st.homeEvents.length > 0 || st.awayEvents.length > 0;
                                  const isEventsVisible = openEventsMap[st.uidStr] ?? true;

                                  return (
                                    <div
                                      key={st.uidStr}
                                      className={`flex flex-col transition-colors ${
                                        isFlashing ? 'bg-[#00985f]/25' : ''
                                      }`}
                                    >
                                      {/* MAÇ SATIRI: SOLDA YEŞİL DAKİKA, SKOR VE LOGOLAR KARTIN TAM %50 ORTA EKSENİNDE */}
                                      <div
                                        onClick={() =>
                                          setExpandedMatchUid(isExpanded ? null : st.uidStr)
                                        }
                                        className={`relative px-9 py-3.5 cursor-pointer transition-colors ${cUi.rowHover}`}
                                      >
                                        {/* SOL SABİT DAKİKA DAİRESİ */}
                                        <div className="absolute left-2.5 top-1/2 -translate-y-1/2 flex items-center justify-center tabular-nums">
                                          {st.isLive ? (
                                            <span className="min-w-[24px] h-[24px] px-1 rounded-full bg-[#00985f] text-white text-[10px] font-bold inline-flex items-center justify-center leading-none shadow-sm">
                                              {st.minuteText || '1'}
                                            </span>
                                          ) : st.isFin ? (
                                            <span
                                              className={`w-[24px] h-[24px] rounded-full ${cUi.subBg} ${cUi.muted} text-[9.5px] font-bold inline-flex items-center justify-center leading-none`}
                                            >
                                              MS
                                            </span>
                                          ) : null}
                                        </div>

                                        {/* 1fr | 52px SKOR | 1fr SİMETRİK IZGARA -> SKOR TAM MERKEZDE */}
                                        <div className="w-full grid grid-cols-[1fr_52px_1fr] items-center gap-1.5">
                                          <div className="flex items-center justify-end gap-2 min-w-0">
                                            <span className="text-[12.5px] sm:text-[13.5px] font-medium text-right leading-[1.2] break-normal">
                                              {formatFootballEntityName(m.homeTeam, nameCaseMode)}
                                            </span>
                                            <img
                                              src={th.homeLogo}
                                              alt=""
                                              className="w-[21px] h-[21px] object-contain shrink-0"
                                              loading="lazy"
                                            />
                                          </div>

                                          <div className="flex items-center justify-center text-center tabular-nums">
                                            {hasScore ? (
                                              <span
                                                className={`text-[13.5px] sm:text-[14.5px] font-bold tracking-tight leading-none ${
                                                  isFlashing ? 'text-[#26d07c] scale-110' : ''
                                                }`}
                                              >
                                                {st.hScore} - {st.aScore}
                                              </span>
                                            ) : (
                                              <span
                                                className={`text-[12.5px] font-semibold leading-none ${cUi.muted}`}
                                              >
                                                {m.time}
                                              </span>
                                            )}
                                          </div>

                                          <div className="flex items-center justify-start gap-2 min-w-0">
                                            <img
                                              src={th.awayLogo}
                                              alt=""
                                              className="w-[21px] h-[21px] object-contain shrink-0"
                                              loading="lazy"
                                            />
                                            <span className="text-[12.5px] sm:text-[13.5px] font-medium text-left leading-[1.2] break-normal">
                                              {formatFootballEntityName(m.awayTeam, nameCaseMode)}
                                            </span>
                                          </div>
                                        </div>
                                      </div>

                                      {/* TIKLAYINCA AÇILAN İNFO PANELİ */}
                                      {isExpanded && (
                                        <div
                                          className={`px-3.5 py-3.5 border-t ${cUi.divider} ${cUi.subBg} flex flex-col gap-3 text-xs`}
                                        >
                                          <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                              <span className={`text-[11px] font-semibold ${cUi.muted}`}>
                                                {m.week_num}. Hafta #{m.id}
                                              </span>
                                              <span
                                                className={`px-2 py-0.5 rounded text-[10px] font-bold border ${cUi.innerCard}`}
                                              >
                                                {isTff ? 'TFF MAÇI' : 'DFO MAÇI'}
                                              </span>
                                              {st.countdownText && (
                                                <span className="text-[11px] font-mono font-bold text-[#26d07c] tabular-nums">
                                                  ⏱ {st.countdownText}
                                                </span>
                                              )}
                                            </div>

                                            {st.apiMatchId > 0 && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  openFotmobMatchModal(
                                                    st.apiMatchId,
                                                    st.isFin ? 'FT' : 'LIVE'
                                                  )
                                                }
                                                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${cUi.innerCard} text-[#26d07c]`}
                                              >
                                                📋 İlk 11 & İstatistik →
                                              </button>
                                            )}
                                          </div>

                                          {canEditPredHere ? (
                                            <div
                                              className={`p-3 rounded-xl border ${cUi.innerCard} flex flex-wrap items-center justify-between gap-2 tabular-nums`}
                                            >
                                              <span className="text-[11.5px] font-semibold">
                                                Senin Tahminin{' '}
                                                {myPred && (
                                                  <span className="text-[#26d07c] font-bold">
                                                    (Kota: {myQuotaUsed}/6)
                                                  </span>
                                                )}
                                              </span>

                                              <div className="flex items-center gap-1.5">
                                                <div className={`flex items-center rounded-lg border ${cUi.divider} overflow-hidden`}>
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      handleStepPrediction(m.week_num, m.id, 'home', -1)
                                                    }
                                                    className={`w-7 h-7 font-bold cursor-pointer ${cUi.subBg}`}
                                                  >
                                                    −
                                                  </button>
                                                  <span className="w-7 text-center font-bold">
                                                    {myH}
                                                  </span>
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      handleStepPrediction(m.week_num, m.id, 'home', 1)
                                                    }
                                                    className="w-7 h-7 font-bold bg-[#00985f] text-white cursor-pointer"
                                                  >
                                                    +
                                                  </button>
                                                </div>
                                                <span className="font-bold">:</span>
                                                <div className={`flex items-center rounded-lg border ${cUi.divider} overflow-hidden`}>
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      handleStepPrediction(m.week_num, m.id, 'away', -1)
                                                    }
                                                    className={`w-7 h-7 font-bold cursor-pointer ${cUi.subBg}`}
                                                  >
                                                    −
                                                  </button>
                                                  <span className="w-7 text-center font-bold">
                                                    {myA}
                                                  </span>
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      handleStepPrediction(m.week_num, m.id, 'away', 1)
                                                    }
                                                    className="w-7 h-7 font-bold bg-[#00985f] text-white cursor-pointer"
                                                  >
                                                    +
                                                  </button>
                                                </div>
                                              </div>
                                            </div>
                                          ) : (
                                            activeUid && (
                                              <div
                                                className={`px-3 py-2.5 rounded-xl border ${
                                                  isMyExactHit
                                                    ? 'border-[#00985f] bg-[#00985f]/15'
                                                    : cUi.innerCard
                                                } flex items-center justify-between gap-2 tabular-nums`}
                                              >
                                                <div className="flex items-center gap-2 flex-wrap">
                                                  <span className="text-xs font-bold">
                                                    Senin Tahminin
                                                  </span>
                                                  {myPred && hasScore && (
                                                    <span
                                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                        isMyExactHit
                                                          ? 'bg-[#00985f] text-white'
                                                          : isMyPossibleHit
                                                          ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                                                          : 'bg-rose-500/15 text-rose-400'
                                                      }`}
                                                    >
                                                      {isMyExactHit
                                                        ? `✓ Tam İsabet (+${awardedPts} P)`
                                                        : isMyPossibleHit
                                                        ? '⏳ Şansın Devam Ediyor'
                                                        : '✕ Şans Kalmadı'}
                                                    </span>
                                                  )}
                                                </div>

                                                <span
                                                  className={`px-2.5 py-1 rounded-lg text-[13px] font-extrabold ${
                                                    isMyExactHit
                                                      ? 'bg-[#00985f] text-white'
                                                      : myPred
                                                      ? cUi.subBg
                                                      : cUi.muted
                                                  }`}
                                                >
                                                  {myPred ? myPred.replace('-', ' - ') : 'Tahmin Yok'}
                                                </span>
                                              </div>
                                            )
                                          )}

                                          {hasAnyEvents && (
                                            <div className={`rounded-xl border ${cUi.innerCard} overflow-hidden`}>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setOpenEventsMap((p) => ({
                                                    ...p,
                                                    [st.uidStr]: !(p[st.uidStr] ?? true)
                                                  }))
                                                }
                                                className={`w-full px-3 py-2 flex items-center justify-between text-[11px] font-bold cursor-pointer ${cUi.rowHover}`}
                                              >
                                                <span>⚽ Maç Olayları</span>
                                                <span className={cUi.muted}>
                                                  {isEventsVisible ? '▲' : '▼'}
                                                </span>
                                              </button>

                                              {isEventsVisible && (
                                                <div className={`p-2.5 border-t ${cUi.divider} grid grid-cols-2 gap-2 text-[11px]`}>
                                                  <div className={`flex flex-col gap-1 pr-2 border-r ${cUi.divider}`}>
                                                    {st.homeEvents.map((ev: any, idx: number) => {
                                                      const icon =
                                                        ev.type === 'Goal'
                                                          ? ev.detail === 'Penalty'
                                                            ? '🎯'
                                                            : ev.detail === 'Own Goal'
                                                            ? '⚽(KK)'
                                                            : '⚽'
                                                          : ev.type === 'Card'
                                                          ? ev.detail === 'Yellow Card'
                                                            ? '🟨'
                                                            : '🟥'
                                                          : ev.type === 'subst'
                                                          ? '⇄'
                                                          : '';
                                                      if (!icon) return null;
                                                      const label =
                                                        ev.type === 'subst'
                                                          ? `${ev.assist?.name || ''} (${ev.player?.name || ''})`
                                                          : ev.player?.name || '';
                                                      return (
                                                        <div
                                                          key={idx}
                                                          className="flex items-center gap-1.5 leading-snug"
                                                        >
                                                          <span>{icon}</span>
                                                          <span className="font-medium truncate flex-1">
                                                            {label}
                                                          </span>
                                                          <span className="text-[#26d07c] font-bold tabular-nums shrink-0">
                                                            {ev.time?.elapsed}&apos;
                                                          </span>
                                                        </div>
                                                      );
                                                    })}
                                                  </div>

                                                  <div className="flex flex-col gap-1 pl-1">
                                                    {st.awayEvents.map((ev: any, idx: number) => {
                                                      const icon =
                                                        ev.type === 'Goal'
                                                          ? ev.detail === 'Penalty'
                                                            ? '🎯'
                                                            : ev.detail === 'Own Goal'
                                                            ? '⚽(KK)'
                                                            : '⚽'
                                                          : ev.type === 'Card'
                                                          ? ev.detail === 'Yellow Card'
                                                            ? '🟨'
                                                            : '🟥'
                                                          : ev.type === 'subst'
                                                          ? '⇄'
                                                          : '';
                                                      if (!icon) return null;
                                                      const label =
                                                        ev.type === 'subst'
                                                          ? `${ev.assist?.name || ''} (${ev.player?.name || ''})`
                                                          : ev.player?.name || '';
                                                      return (
                                                        <div
                                                          key={idx}
                                                          className="flex items-center justify-end gap-1.5 leading-snug text-right"
                                                        >
                                                          <span className="text-[#26d07c] font-bold tabular-nums shrink-0">
                                                            {ev.time?.elapsed}&apos;
                                                          </span>
                                                          <span className="font-medium truncate flex-1">
                                                            {label}
                                                          </span>
                                                          <span>{icon}</span>
                                                        </div>
                                                      );
                                                    })}
                                                  </div>
                                                </div>
                                              )}
                                            </div>
                                          )}

                                          {hasScore && (
                                            <div className="flex items-center justify-between">
                                              <span className={`text-[11px] font-semibold ${cUi.muted}`}>
                                                Tahmin Radarı
                                              </span>
                                              <span
                                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                                  exactHits.length > 0
                                                    ? 'bg-[#00985f] text-white'
                                                    : `border ${cUi.innerCard} ${cUi.muted}`
                                                }`}
                                              >
                                                {exactHits.length > 0
                                                  ? `${
                                                      st.isFin ? 'Kazananlar' : 'O An Kazananlar'
                                                    }: ${exactHits.length} Kişi (+${awardedPts} Puan)`
                                                  : !st.isFin && possibleHits.length > 0
                                                  ? `Tam isabet yok • ${possibleHits.length} kişi pusuda`
                                                  : 'Skoru bilen kalmadı'}
                                              </span>
                                            </div>
                                          )}

                                          {hasScore && exactHits.length > 0 && (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                              {exactHits.map((w) => {
                                                const cLogo = w.favTeam
                                                  ? getClubLogoUrl(w.favTeam)
                                                  : '';
                                                const rInfo = liveMasterRankByPlayer[w.id];

                                                return (
                                                  <div
                                                    key={w.id}
                                                    onClick={() => openPlayerDossier(w.id)}
                                                    className={`px-3 py-2 rounded-xl border border-[#00985f]/75 ${cUi.innerCard} flex items-center justify-between gap-2 cursor-pointer tabular-nums`}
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
                                                          className={`w-[18px] h-[18px] rounded-full ${cUi.subBg} inline-flex items-center justify-center text-[9px] font-bold ${cUi.muted} shrink-0`}
                                                        >
                                                          {stripTrophies(w.rawName).slice(0, 2)}
                                                        </span>
                                                      )}
                                                      <span className="font-semibold truncate">
                                                        {formatNameByMode(w.rawName, nameCaseMode)}
                                                      </span>
                                                      <CorporateChampionBadge name={w.rawName} />
                                                    </div>

                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                      {rInfo && (
                                                        <span className={`text-[10.5px] font-semibold ${cUi.muted}`}>
                                                          Master {rInfo.rank}. Sıra
                                                        </span>
                                                      )}
                                                      <span className="px-1.5 py-0.5 rounded bg-[#00985f] text-white text-[10.5px] font-bold">
                                                        +{awardedPts} P
                                                      </span>
                                                    </div>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          )}

                                          {possibleHits.length > 0 && (
                                            <div className="flex flex-col gap-1.5">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setOpenPossibleMap((p) => ({
                                                    ...p,
                                                    [st.uidStr]: !p[st.uidStr]
                                                  }))
                                                }
                                                className={`self-start text-[11px] font-semibold cursor-pointer ${cUi.muted}`}
                                              >
                                                {openPossibleMap[st.uidStr] || !hasScore
                                                  ? `▲ ${
                                                      hasScore
                                                        ? `Şansı Devam Edenler (${possibleHits.length})`
                                                        : `Yapılan Tahminler (${possibleHits.length})`
                                                    }`
                                                  : `▼ Şansı Devam Edenleri Göster (${possibleHits.length})`}
                                              </button>

                                              {(openPossibleMap[st.uidStr] || !hasScore) && (
                                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                                  {possibleHits.map((w) => {
                                                    const cLogo = w.favTeam
                                                      ? getClubLogoUrl(w.favTeam)
                                                      : '';
                                                    return (
                                                      <div
                                                        key={w.id}
                                                        onClick={() => openPlayerDossier(w.id)}
                                                        className={`px-2.5 py-1.5 rounded-xl border ${cUi.innerCard} flex items-center justify-between gap-1.5 text-[11.5px] tabular-nums cursor-pointer`}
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

                                          {hasScore && eliminatedHits.length > 0 && (
                                            <div>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setShowEliminatedMap((p) => ({
                                                    ...p,
                                                    [st.uidStr]: !p[st.uidStr]
                                                  }))
                                                }
                                                className={`text-[11px] font-semibold cursor-pointer ${cUi.muted}`}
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
                                                      className={`px-2 py-1 rounded-lg border ${cUi.innerCard} flex items-center justify-between text-[11px] tabular-nums`}
                                                    >
                                                      <span className="truncate line-through">
                                                        {formatNameByMode(w.rawName, nameCaseMode)}
                                                      </span>
                                                      <span>{w.pred}</span>
                                                    </div>
                                                  ))}
                                                </div>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}

                  {/* ========================================================= */}
                  {/* 56. HAFTA CANLI BÜLTEN PUANI (BÜYÜK SATIR & TAM HİZA)     */}
                  {/* ========================================================= */}
                  <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden mt-1`}>
                    <button
                      type="button"
                      onClick={() => setIsLiveWeekCardOpen((p) => !p)}
                      className={`w-full px-3 py-3 flex items-center justify-between gap-2 text-left cursor-pointer ${
                        isLiveWeekCardOpen ? `border-b ${ui.divider}` : ''
                      } ${ui.rowHover}`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            activeWeekLiveSummary.lvCount > 0
                              ? 'bg-[#26d07c] animate-pulse'
                              : 'bg-[#6b7280]'
                          }`}
                        />
                        <span className="text-[13.5px] font-bold">
                          {activePredWeek}. Hafta Canlı Bülten Puanı
                        </span>
                        <span className={`text-[11.5px] ${ui.muted} tabular-nums`}>
                          ({activeWeekLiveSummary.finCount}/{activeWeekLiveSummary.total})
                        </span>
                      </div>
                      <span className={`text-xs ${ui.muted}`}>
                        {isLiveWeekCardOpen ? '▲' : '▼'}
                      </span>
                    </button>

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

                          {liveCardCatTab === 'MASTER' && (
                            <div className={`inline-flex items-center rounded-full p-0.5 border ${ui.divider}`}>
                              <button
                                type="button"
                                onClick={() => setLiveWeekMasterMode('DUZ')}
                                className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold cursor-pointer ${
                                  liveWeekMasterMode === 'DUZ' ? ui.subBg : ui.muted
                                }`}
                              >
                                Master
                              </button>
                              <button
                                type="button"
                                onClick={() => setLiveWeekMasterMode('DETAYLI')}
                                className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold cursor-pointer ${
                                  liveWeekMasterMode === 'DETAYLI' ? ui.subBg : ui.muted
                                }`}
                              >
                                Detaylı Master
                              </button>
                            </div>
                          )}
                        </div>

                        {activeWeekLiveSummary.rows.length === 0 ? (
                          <div className={`p-6 text-center text-xs ${ui.muted}`}>
                            Bu bültende henüz puan alan yarışmacı bulunmuyor.
                          </div>
                        ) : (
                          <table className="w-full table-fixed text-left border-collapse tabular-nums">
                            <thead>
                              <tr className={`border-b ${ui.divider} ${ui.muted}`}>
                                <th className="py-2 pl-1 pr-0.5 w-[24px] sm:w-[34px] text-center align-bottom text-[10.5px] font-extrabold">
                                  #
                                </th>
                                <th className="py-2 pl-1 pr-0.5 w-auto align-bottom text-[11px] font-bold">
                                  Yarışmacı
                                </th>

                                <th className="py-1.5 px-0 w-[29px] sm:w-[38px] text-center align-bottom">
                                  <VerticalStackLabel
                                    text="CANLI"
                                    liveDot
                                    className="text-[#26d07c]"
                                  />
                                </th>

                                {liveCardCatTab === 'MASTER' &&
                                  liveWeekMasterMode === 'DETAYLI' && (
                                    <>
                                      <th className="py-1.5 px-0 w-[31px] sm:w-[42px] text-center align-bottom">
                                        <VerticalStackLabel text="DFO" />
                                      </th>
                                      <th className="py-1.5 px-0 w-[29px] sm:w-[40px] text-center align-bottom">
                                        <VerticalStackLabel text="TFF" />
                                      </th>
                                      <th className="py-1.5 px-0 w-[29px] sm:w-[40px] text-center align-bottom">
                                        <VerticalStackLabel text="SKOR" />
                                      </th>
                                    </>
                                  )}

                                {liveCardCatTab === 'DFO' && (
                                  <th className="py-1.5 px-0 w-[32px] sm:w-[42px] text-center align-bottom">
                                    <VerticalStackLabel text="SKOR" />
                                  </th>
                                )}

                                {liveCardCatTab === 'TFF' && (
                                  <th className="py-1.5 px-0 w-[32px] sm:w-[42px] text-center align-bottom">
                                    <VerticalStackLabel text="SKOR" />
                                  </th>
                                )}

                                {liveCardCatTab === 'SKOR' && (
                                  <>
                                    <th className="py-1.5 px-0 w-[30px] sm:w-[40px] text-center align-bottom">
                                      <VerticalStackLabel text="DFO" />
                                    </th>
                                    <th className="py-1.5 px-0 w-[30px] sm:w-[40px] text-center align-bottom">
                                      <VerticalStackLabel text="TFF" />
                                    </th>
                                  </>
                                )}

                                <th
                                  className={`py-1.5 px-0 w-[38px] sm:w-[52px] text-center align-bottom ${ui.ptsCell}`}
                                >
                                  <VerticalStackLabel
                                    text={
                                      liveCardCatTab === 'DFO'
                                        ? 'DFO'
                                        : liveCardCatTab === 'TFF'
                                        ? 'TFF'
                                        : liveCardCatTab === 'SKOR'
                                        ? 'SKOR'
                                        : 'MASTER'
                                    }
                                  />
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

                                    {liveCardCatTab === 'MASTER' &&
                                      liveWeekMasterMode === 'DETAYLI' && (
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

                  {/* ========================================================= */}
                  {/* CANLI GENEL PUAN DURUMU (BÜYÜK SATIR & TAM HİZA)          */}
                  {/* ========================================================= */}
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

                          {liveOverallCatTab === 'MASTER' && (
                            <div className={`inline-flex items-center rounded-full p-0.5 border ${ui.divider}`}>
                              <button
                                type="button"
                                onClick={() => setLiveOverallMasterMode('DUZ')}
                                className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold cursor-pointer ${
                                  liveOverallMasterMode === 'DUZ' ? ui.subBg : ui.muted
                                }`}
                              >
                                Master
                              </button>
                              <button
                                type="button"
                                onClick={() => setLiveOverallMasterMode('DETAYLI')}
                                className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold cursor-pointer ${
                                  liveOverallMasterMode === 'DETAYLI' ? ui.subBg : ui.muted
                                }`}
                              >
                                Detaylı Master
                              </button>
                            </div>
                          )}
                        </div>

                        <table className="w-full table-fixed text-left border-collapse tabular-nums">
                          <thead>
                            <tr className={`border-b ${ui.divider} ${ui.muted}`}>
                              <th className="py-2 pl-1 pr-0.5 w-[24px] sm:w-[36px] text-center align-bottom text-[10.5px] font-extrabold">
                                #
                              </th>
                              <th className="py-2 pl-1 pr-0.5 w-auto align-bottom text-[11px] font-bold">
                                Yarışmacı
                              </th>

                              <th className="py-1.5 px-0 w-[26px] sm:w-[36px] text-center align-bottom">
                                <VerticalStackLabel
                                  text="CANLI"
                                  liveDot
                                  className="text-[#26d07c]"
                                />
                              </th>

                              {liveOverallCatTab === 'MASTER' &&
                                liveOverallMasterMode === 'DETAYLI' && (
                                  <>
                                    <th className="py-1.5 px-0 w-[28px] sm:w-[40px] text-center align-bottom">
                                      <VerticalStackLabel text="DFO" />
                                    </th>
                                    <th className="py-1.5 px-0 w-[26px] sm:w-[38px] text-center align-bottom">
                                      <VerticalStackLabel text="TFF" />
                                    </th>
                                    <th className="py-1.5 px-0 w-[26px] sm:w-[38px] text-center align-bottom">
                                      <VerticalStackLabel text="SKOR" />
                                    </th>
                                    <th className="py-1.5 px-0 w-[26px] sm:w-[36px] text-center align-bottom">
                                      <VerticalStackLabel text="BNS" />
                                    </th>
                                  </>
                                )}

                              {liveOverallCatTab === 'DFO' && (
                                <th className="py-1.5 px-0 w-[30px] sm:w-[42px] text-center align-bottom">
                                  <VerticalStackLabel text="SKOR" />
                                </th>
                              )}

                              {liveOverallCatTab === 'TFF' && (
                                <th className="py-1.5 px-0 w-[30px] sm:w-[42px] text-center align-bottom">
                                  <VerticalStackLabel text="SKOR" />
                                </th>
                              )}

                              {liveOverallCatTab === 'SKOR' && (
                                <>
                                  <th className="py-1.5 px-0 w-[28px] sm:w-[40px] text-center align-bottom">
                                    <VerticalStackLabel text="DFO" />
                                  </th>
                                  <th className="py-1.5 px-0 w-[28px] sm:w-[40px] text-center align-bottom">
                                    <VerticalStackLabel text="TFF" />
                                  </th>
                                </>
                              )}

                              <th
                                className={`py-1.5 px-0 w-[35px] sm:w-[50px] text-center align-bottom ${ui.ptsCell}`}
                              >
                                <VerticalStackLabel
                                  text={
                                    liveOverallCatTab === 'DFO'
                                      ? 'DFO'
                                      : liveOverallCatTab === 'TFF'
                                      ? 'TFF'
                                      : liveOverallCatTab === 'SKOR'
                                      ? 'SKOR'
                                      : 'MASTER'
                                  }
                                />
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

                                    {liveOverallCatTab === 'MASTER' &&
                                      liveOverallMasterMode === 'DETAYLI' && (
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
                </>
              )}
                  

              {/* ----------------------------------------------------------- */}
              {/* ALT SEKME 2: TAHMİN                                         */}
              {/* ----------------------------------------------------------- */}
              {bottomTab === 'TAHMIN' && (
                <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                  <div className={`px-4 py-3 border-b ${ui.divider} flex items-center justify-between text-xs`}>
                    <span className="font-bold">{activePredWeek}. Hafta Bülteni (24 Maç)</span>
                    <span className={ui.muted}>Aynı skor kotası: Maks. 6</span>
                  </div>

                  <div className={`divide-y ${ui.divider}`}>
                    {activePredMatches.map((m) => {
                      const st = getMatchState(m);
                      const th = getEliteTheme(m.category, m.homeTeam, m.awayTeam);
                      const uid = session?.role === 'player' ? String(session.userId || '') : '';
                      const predKey = `${uid}-${m.week_num}-${m.id}`;
                      const mySaved = uid ? predictionsMap[predKey] || '' : '';
                      const [myH, myA] =
                        mySaved && mySaved.includes('-') ? mySaved.split('-') : ['-', '-'];

                      const lockBuffer = isFrictionUser(uid) ? 90_000 : 60_000;
                      const canEdit =
                        Boolean(uid) &&
                        !st.isLive &&
                        !st.isFin &&
                        st.kMs > 0 &&
                        nowMs < st.kMs - lockBuffer;

                      let quotaUsed = 0;
                      if (uid && mySaved) {
                        for (let i = 1; i <= 24; i++) {
                          if (predictionsMap[`${uid}-${m.week_num}-${i}`] === mySaved) {
                            quotaUsed += 1;
                          }
                        }
                      }

                      return (
                        <div key={st.uidStr} className="px-3.5 py-3 flex flex-col gap-2">
                          <div className={`flex items-center justify-between text-[11px] ${ui.muted}`}>
                            <span className="truncate">
                              #{m.id} • {m.category}
                            </span>
                            <span className="tabular-nums shrink-0">
                              {m.date} • {m.time}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <div className="flex-1 flex items-center justify-end gap-2 min-w-0">
                              <span className="text-[13px] font-semibold text-right leading-tight line-clamp-2">
                                {formatNameByMode(m.homeTeam, nameCaseMode)}
                              </span>
                              <img
                                src={th.homeLogo}
                                alt=""
                                className="w-5 h-5 object-contain shrink-0"
                              />
                            </div>

                            {canEdit ? (
                              <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                                <div className={`flex items-center rounded-lg border ${ui.cardBg} overflow-hidden`}>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleStepPrediction(m.week_num, m.id, 'home', -1)
                                    }
                                    className={`w-6 h-7 font-bold text-xs cursor-pointer ${ui.subBg}`}
                                  >
                                    −
                                  </button>
                                  <span className="w-7 text-center text-xs font-bold">{myH}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleStepPrediction(m.week_num, m.id, 'home', 1)
                                    }
                                    className="w-6 h-7 font-bold text-xs bg-[#00985f] text-white cursor-pointer"
                                  >
                                    +
                                  </button>
                                </div>

                                <span className={`text-xs font-bold ${ui.muted}`}>:</span>

                                <div className={`flex items-center rounded-lg border ${ui.cardBg} overflow-hidden`}>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleStepPrediction(m.week_num, m.id, 'away', -1)
                                    }
                                    className={`w-6 h-7 font-bold text-xs cursor-pointer ${ui.subBg}`}
                                  >
                                    −
                                  </button>
                                  <span className="w-7 text-center text-xs font-bold">{myA}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleStepPrediction(m.week_num, m.id, 'away', 1)
                                    }
                                    className="w-6 h-7 font-bold text-xs bg-[#00985f] text-white cursor-pointer"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className={`px-3 py-1 rounded-lg text-xs font-bold tabular-nums ${ui.subBg}`}>
                                {mySaved || 'Kilitli'}
                              </div>
                            )}

                            <div className="flex-1 flex items-center justify-start gap-2 min-w-0">
                              <img
                                src={th.awayLogo}
                                alt=""
                                className="w-5 h-5 object-contain shrink-0"
                              />
                              <span className="text-[13px] font-semibold text-left leading-tight line-clamp-2">
                                {formatNameByMode(m.awayTeam, nameCaseMode)}
                              </span>
                            </div>
                          </div>

                          {mySaved && (
                            <div className="flex items-center justify-center text-[10.5px] tabular-nums">
                              <span
                                className={
                                  savingPredKey === predKey
                                    ? 'text-amber-400'
                                    : 'text-[#26d07c] font-semibold'
                                }
                              >
                                {savingPredKey === predKey
                                  ? 'Kaydediliyor...'
                                  : `Mühürlü (${mySaved}) • Kota: ${quotaUsed}/6`}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ----------------------------------------------------------- */}
              {/* ALT SEKME 3: PUANLAR & ARŞİV                                */}
              {/* ----------------------------------------------------------- */}
              {bottomTab === 'PUANLAR' && (
                <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                  <div className={`px-3.5 py-3 border-b ${ui.divider} flex flex-wrap items-center justify-between gap-2`}>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setStandingsScope('GENEL')}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                          standingsScope === 'GENEL' ? ui.pillActive : ui.pillIdle
                        }`}
                      >
                        Genel Klasman
                      </button>
                      <button
                        type="button"
                        onClick={() => setStandingsScope('HAFTALIK')}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                          standingsScope === 'HAFTALIK' ? ui.pillActive : ui.pillIdle
                        }`}
                      >
                        Haftalık & Arşiv
                      </button>

                      {standingsScope === 'HAFTALIK' && (
                        <select
                          value={archiveWeek}
                          onChange={(e) => setArchiveWeek(Number(e.target.value))}
                          className={`px-2.5 py-1.5 rounded-full text-xs font-bold outline-none cursor-pointer ${ui.subBg}`}
                        >
                          {(allSeasonWeeks.length > 0 ? allSeasonWeeks : [56]).map((wk) => (
                            <option key={wk} value={wk} className="bg-[#1d1d1d] text-white">
                              {wk}. Hafta
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <input
                      type="text"
                      value={standingsSearch}
                      onChange={(e) => setStandingsSearch(e.target.value)}
                      placeholder="Yarışmacı ara..."
                      className={`w-full sm:w-44 px-3.5 py-1.5 rounded-full text-xs outline-none ${ui.inputBg}`}
                    />
                  </div>

                  <div className={`px-3 py-2 border-b ${ui.divider} flex flex-wrap items-center justify-between gap-1.5`}>
                    <div className="flex items-center gap-1 overflow-x-auto">
                      {(
                        [
                          { id: 'MASTER', label: 'MASTER' },
                          { id: 'DFO', label: 'DFO' },
                          { id: 'TFF', label: 'TFF' },
                          { id: 'SKOR', label: 'SKOR' }
                        ] as const
                      ).map((ct) => (
                        <button
                          key={ct.id}
                          type="button"
                          onClick={() => setCategoryTab(ct.id)}
                          className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                            categoryTab === ct.id ? ui.pillActive : ui.muted
                          }`}
                        >
                          {ct.label}
                        </button>
                      ))}
                    </div>

                    {categoryTab === 'MASTER' && (
                      <div className={`inline-flex items-center rounded-full p-0.5 border ${ui.divider}`}>
                        <button
                          type="button"
                          onClick={() => setLiveOverallMasterMode('DUZ')}
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold cursor-pointer ${
                            liveOverallMasterMode === 'DUZ' ? ui.subBg : ui.muted
                          }`}
                        >
                          Master
                        </button>
                        <button
                          type="button"
                          onClick={() => setLiveOverallMasterMode('DETAYLI')}
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold cursor-pointer ${
                            liveOverallMasterMode === 'DETAYLI' ? ui.subBg : ui.muted
                          }`}
                        >
                          Detaylı Master
                        </button>
                      </div>
                    )}
                  </div>

                  {standingsScope === 'GENEL' ? (
                    <table className="w-full table-fixed text-left border-collapse tabular-nums">
                      <thead>
                        <tr className={`border-b ${ui.divider} ${ui.muted}`}>
                          <th className="py-2 pl-1 pr-0.5 w-[24px] sm:w-[36px] text-center align-bottom text-[10.5px] font-extrabold">
                            #
                          </th>
                          <th className="py-2 pl-1 pr-0.5 w-auto align-bottom text-[11px] font-bold">
                            Yarışmacı
                          </th>

                          <th className="py-1.5 px-0 w-[26px] sm:w-[36px] text-center align-bottom">
                            <VerticalStackLabel
                              text="CANLI"
                              liveDot
                              className="text-[#26d07c]"
                            />
                          </th>

                          {categoryTab === 'MASTER' && liveOverallMasterMode === 'DETAYLI' && (
                            <>
                              <th className="py-1.5 px-0 w-[28px] sm:w-[40px] text-center align-bottom">
                                <VerticalStackLabel text="DFO" />
                              </th>
                              <th className="py-1.5 px-0 w-[26px] sm:w-[38px] text-center align-bottom">
                                <VerticalStackLabel text="TFF" />
                              </th>
                              <th className="py-1.5 px-0 w-[26px] sm:w-[38px] text-center align-bottom">
                                <VerticalStackLabel text="SKOR" />
                              </th>
                              <th className="py-1.5 px-0 w-[26px] sm:w-[36px] text-center align-bottom">
                                <VerticalStackLabel text="BNS" />
                              </th>
                            </>
                          )}

                          {categoryTab === 'DFO' && (
                            <th className="py-1.5 px-0 w-[30px] sm:w-[42px] text-center align-bottom">
                              <VerticalStackLabel text="SKOR" />
                            </th>
                          )}

                          {categoryTab === 'TFF' && (
                            <th className="py-1.5 px-0 w-[30px] sm:w-[42px] text-center align-bottom">
                              <VerticalStackLabel text="SKOR" />
                            </th>
                          )}

                          {categoryTab === 'SKOR' && (
                            <>
                              <th className="py-1.5 px-0 w-[32px] sm:w-[46px] text-center align-bottom">
                                <VerticalStackLabel text="TAHMİN" />
                              </th>
                              <th className="py-1.5 px-0 w-[42px] sm:w-[56px] text-center align-bottom">
                                <VerticalStackLabel text="İSABET" />
                              </th>
                            </>
                          )}

                          <th
                            className={`py-1.5 px-0 w-[35px] sm:w-[50px] text-center align-bottom ${ui.ptsCell}`}
                          >
                            <VerticalStackLabel
                              text={
                                categoryTab === 'DFO'
                                  ? 'DFO'
                                  : categoryTab === 'TFF'
                                  ? 'TFF'
                                  : categoryTab === 'SKOR'
                                  ? 'SKOR'
                                  : 'MASTER'
                              }
                            />
                          </th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${ui.divider}`}>
                        {overallStandings.map((row) => {
                          const logo = row.favTeam ? getClubLogoUrl(row.favTeam) : '';
                          const liveVal =
                            categoryTab === 'DFO'
                              ? row.liveAddDfoPts
                              : categoryTab === 'TFF'
                              ? row.liveAddTffPts
                              : categoryTab === 'SKOR'
                              ? row.liveAddSkor
                              : row.liveAddPts;

                          const pct =
                            row.totalPreds > 0
                              ? `%${((row.skor / row.totalPreds) * 100).toFixed(2)}`
                              : '%0.00';

                          const mainVal =
                            categoryTab === 'DFO'
                              ? row.dfo
                              : categoryTab === 'TFF'
                              ? row.tff
                              : categoryTab === 'SKOR'
                              ? row.skor
                              : row.master;

                          return (
                            <tr
                              key={row.id}
                              onClick={() => openPlayerDossier(row.id)}
                              className={`${ui.rowHover} cursor-pointer transition-colors`}
                            >
                              <td className="py-2.5 pl-1 pr-0.5 text-center text-[12.5px] sm:text-[14px] font-bold">
                                {row.displayRank}
                              </td>
                              <td className="py-2.5 pl-1 pr-0.5">
                                <div className="flex items-center gap-1 min-w-0">
                                  {logo ? (
                                    <img
                                      src={logo}
                                      alt=""
                                      className="w-[20px] h-[20px] sm:w-[22px] sm:h-[22px] object-contain shrink-0"
                                      loading="lazy"
                                    />
                                  ) : (
                                    <span
                                      className={`w-[20px] h-[20px] rounded-full ${ui.subBg} inline-flex items-center justify-center text-[9px] font-bold ${ui.muted} shrink-0`}
                                    >
                                      {stripTrophies(row.rawName).slice(0, 2)}
                                    </span>
                                  )}
                                  <span className="text-[13.5px] sm:text-[15px] font-bold tracking-[-0.015em] truncate leading-tight">
                                    {formatNameByMode(row.rawName, nameCaseMode)}
                                  </span>
                                  <CorporateChampionBadge name={row.rawName} />
                                </div>
                              </td>

                              <td className="py-2.5 px-0 text-center">
                                {liveVal > 0 ? (
                                  <span className="inline-flex items-center justify-center min-w-[22px] px-1 py-[2.5px] rounded-md bg-[#00985f] text-white text-[10px] font-extrabold leading-none">
                                    +{liveVal}
                                  </span>
                                ) : (
                                  <span className={`text-[11px] opacity-35 ${ui.muted}`}>-</span>
                                )}
                              </td>

                              {categoryTab === 'MASTER' && liveOverallMasterMode === 'DETAYLI' && (
                                <>
                                  <td className={`py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] ${ui.muted}`}>
                                    {row.dfo}
                                  </td>
                                  <td className={`py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] ${ui.muted}`}>
                                    {row.tff}
                                  </td>
                                  <td className="py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] font-semibold">
                                    {row.skor}
                                  </td>
                                  <td className="py-2.5 px-0 text-center text-[12px] sm:text-[13.5px] text-[#26d07c] font-bold">
                                    {row.bonus > 0 ? `+${row.bonus}` : '0'}
                                  </td>
                                </>
                              )}

                              {categoryTab === 'DFO' && (
                                <td className="py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] font-semibold">
                                  {row.dfoSkor}
                                </td>
                              )}

                              {categoryTab === 'TFF' && (
                                <td className="py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] font-semibold">
                                  {row.tffSkor}
                                </td>
                              )}

                              {categoryTab === 'SKOR' && (
                                <>
                                  <td className={`py-2.5 px-0 text-center text-[12px] sm:text-[13.5px] ${ui.muted}`}>
                                    {predStatsReady ? row.totalPreds : '..'}
                                  </td>
                                  <td className="py-2.5 px-0 text-center font-bold text-[#26d07c] text-[11px] sm:text-xs">
                                    {predStatsReady ? pct : '..'}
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
                  ) : archiveLoading ? (
                    <div className={`p-10 text-center text-xs ${ui.muted}`}>
                      {archiveWeek}. Hafta verileri yükleniyor...
                    </div>
                  ) : weeklyArchiveStandings.length === 0 ? (
                    <div className={`p-10 text-center text-xs ${ui.muted}`}>
                      {archiveWeek}. Haftada bu kategoride henüz puan alan yarışmacı bulunmuyor.
                    </div>
                  ) : (
                    <table className="w-full table-fixed text-left border-collapse tabular-nums">
                      <thead>
                        <tr className={`border-b ${ui.divider} ${ui.muted}`}>
                          <th className="py-2 pl-1 pr-0.5 w-[24px] sm:w-[34px] text-center align-bottom text-[10.5px] font-extrabold">
                            #
                          </th>
                          <th className="py-2 pl-1 pr-0.5 w-auto align-bottom text-[11px] font-bold">
                            Yarışmacı
                          </th>
                          <th className="py-1.5 px-0 w-[29px] sm:w-[38px] text-center align-bottom">
                            <VerticalStackLabel
                              text="CANLI"
                              liveDot
                              className="text-[#26d07c]"
                            />
                          </th>
                          {(categoryTab !== 'MASTER' || liveOverallMasterMode === 'DETAYLI') && (
                            <>
                              <th className="py-1.5 px-0 w-[31px] sm:w-[42px] text-center align-bottom">
                                <VerticalStackLabel text="DFO" />
                              </th>
                              <th className="py-1.5 px-0 w-[29px] sm:w-[40px] text-center align-bottom">
                                <VerticalStackLabel text="TFF" />
                              </th>
                              <th className="py-1.5 px-0 w-[29px] sm:w-[40px] text-center align-bottom">
                                <VerticalStackLabel text="SKOR" />
                              </th>
                            </>
                          )}
                          <th
                            className={`py-1.5 px-0 w-[38px] sm:w-[52px] text-center align-bottom ${ui.ptsCell}`}
                          >
                            <VerticalStackLabel
                              text={
                                categoryTab === 'DFO'
                                  ? 'DFO'
                                  : categoryTab === 'TFF'
                                  ? 'TFF'
                                  : categoryTab === 'SKOR'
                                  ? 'SKOR'
                                  : 'MASTER'
                              }
                            />
                          </th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${ui.divider}`}>
                        {weeklyArchiveStandings.map((row) => {
                          const logo = row.favTeam ? getClubLogoUrl(row.favTeam) : '';
                          const val =
                            categoryTab === 'DFO'
                              ? row.dfo
                              : categoryTab === 'TFF'
                              ? row.tff
                              : categoryTab === 'SKOR'
                              ? row.skor
                              : row.master;

                          return (
                            <tr
                              key={row.id}
                              onClick={() => openPlayerDossier(row.id)}
                              className={`${ui.rowHover} cursor-pointer transition-colors`}
                            >
                              <td className="py-2.5 pl-1 pr-0.5 text-center text-[12.5px] sm:text-[14px] font-bold">
                                {row.displayRank}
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
                                    {formatNameByMode(row.rawName, nameCaseMode)}
                                  </span>
                                  <CorporateChampionBadge name={row.rawName} />
                                </div>
                              </td>
                              <td className="py-2.5 px-0 text-center">
                                {row.liveAdd > 0 ? (
                                  <span className="inline-flex items-center justify-center min-w-[23px] px-1 py-[2.5px] rounded-md bg-[#00985f] text-white text-[10.5px] font-extrabold leading-none">
                                    +{row.liveAdd}
                                  </span>
                                ) : (
                                  <span className={`text-[11px] opacity-35 ${ui.muted}`}>-</span>
                                )}
                              </td>
                              {(categoryTab !== 'MASTER' ||
                                liveOverallMasterMode === 'DETAYLI') && (
                                <>
                                  <td className={`py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] ${ui.muted}`}>
                                    {row.dfo}
                                  </td>
                                  <td className={`py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] ${ui.muted}`}>
                                    {row.tff}
                                  </td>
                                  <td className="py-2.5 px-0 text-center text-[12.5px] sm:text-[14px] font-semibold">
                                    {row.skor}
                                  </td>
                                </>
                              )}
                              <td
                                className={`py-2.5 px-0 text-center text-[13.5px] sm:text-[15px] font-black ${ui.ptsCell}`}
                              >
                                {val}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* ----------------------------------------------------------- */}
              {/* ALT SEKME 4: LİGLER                                         */}
              {/* ----------------------------------------------------------- */}
              {bottomTab === 'LIGLER' && (
                <>
                  {!openedWorldLeague ? (
                    <div className="flex flex-col gap-3">
                      <div className={`flex items-center gap-2.5 px-4 py-2.5 rounded-full ${ui.inputBg}`}>
                        <svg
                          viewBox="0 0 24 24"
                          className={`w-4 h-4 fill-none stroke-current shrink-0 ${ui.muted}`}
                          strokeWidth="2.2"
                        >
                          <circle cx="11" cy="11" r="7" />
                          <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
                        </svg>
                        <input
                          type="text"
                          value={leagueSearchQuery}
                          onChange={(e) => setLeagueSearchQuery(e.target.value)}
                          placeholder="Ligleri bul"
                          className="w-full bg-transparent text-sm outline-none"
                        />
                      </div>

                      <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                        <div className="px-4 pt-3.5 pb-2 flex items-center justify-between">
                          <span className="text-xs font-bold">Tüm Dünya Ligleri</span>
                          <Link href="/ligler" className="text-xs font-semibold text-[#26d07c]">
                            Tam Ekran Merkeze Git →
                          </Link>
                        </div>

                        <div className={`divide-y ${ui.divider}`}>
                          {FOTMOB_LEAGUES_LIST.filter(
                            (lg) =>
                              !leagueSearchQuery ||
                              normKey(`${lg.name} ${lg.country}`).includes(
                                normKey(leagueSearchQuery)
                              )
                          ).map((lg) => (
                            <button
                              key={lg.apiId}
                              type="button"
                              onClick={() => {
                                setWorldLeagueSubTab('TABLO');
                                setOpenedWorldLeague(lg);
                              }}
                              className={`w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${ui.rowHover}`}
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                <img
                                  src={lg.logo}
                                  alt=""
                                  className="w-6 h-6 object-contain shrink-0"
                                  loading="lazy"
                                />
                                <div className="min-w-0">
                                  <div className="text-[14px] font-semibold truncate">
                                    {lg.name}
                                  </div>
                                  <div className={`text-[11px] ${ui.muted}`}>{lg.country}</div>
                                </div>
                              </div>
                              <span className={`text-xs ${ui.muted}`}>›</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                      <div className={`px-4 py-2.5 border-b ${ui.divider} flex items-center gap-2`}>
                        <button
                          type="button"
                          onClick={() => setWorldLeagueSubTab('TABLO')}
                          className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                            worldLeagueSubTab === 'TABLO' ? ui.pillActive : ui.pillIdle
                          }`}
                        >
                          Tablo
                        </button>
                        <button
                          type="button"
                          onClick={() => setWorldLeagueSubTab('MACLAR')}
                          className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                            worldLeagueSubTab === 'MACLAR' ? ui.pillActive : ui.pillIdle
                          }`}
                        >
                          Maçlar
                        </button>
                      </div>

                      {worldLeagueLoading ? (
                        <div className={`p-10 text-center text-xs ${ui.muted}`}>
                          {openedWorldLeague.name} yükleniyor...
                        </div>
                      ) : worldLeagueSubTab === 'TABLO' ? (
                        (() => {
                          const rows = worldLeagueData?.standingsGroups?.[0]?.rows || [];
                          if (rows.length === 0) {
                            return (
                              <div className={`p-10 text-center text-xs ${ui.muted}`}>
                                Bu turnuva aşaması için lig puan tablosu bulunmuyor.
                              </div>
                            );
                          }
                          return (
                            <table className="w-full text-left border-collapse tabular-nums text-[12.5px]">
                              <thead>
                                <tr className={`border-b ${ui.divider} text-[11px] ${ui.muted}`}>
                                  <th className="py-2 pl-3 pr-1 w-8 text-center">#</th>
                                  <th className="py-2 px-2">Takım</th>
                                  <th className="py-2 px-1 text-center w-7">O</th>
                                  <th className="py-2 px-1 text-center w-7">G</th>
                                  <th className="py-2 px-1 text-center w-7">B</th>
                                  <th className="py-2 px-1 text-center w-7">M</th>
                                  <th className="py-2 px-1 text-center w-9">AV</th>
                                  <th className={`py-2 px-2 text-center w-10 font-bold ${ui.ptsCell}`}>
                                    P
                                  </th>
                                </tr>
                              </thead>
                              <tbody className={`divide-y ${ui.divider}`}>
                                {rows.map((r: any) => (
                                  <tr key={r.teamId} className={ui.rowHover}>
                                    <td className="py-2.5 pl-3 pr-1 text-center font-semibold">
                                      {r.rank}
                                    </td>
                                    <td className="py-2.5 px-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        {r.teamLogo && (
                                          <img
                                            src={r.teamLogo}
                                            alt=""
                                            className="w-[18px] h-[18px] object-contain shrink-0"
                                          />
                                        )}
                                        <span className="font-semibold truncate">{r.teamName}</span>
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-1 text-center">{r.played}</td>
                                    <td className="py-2.5 px-1 text-center">{r.win}</td>
                                    <td className="py-2.5 px-1 text-center">{r.draw}</td>
                                    <td className="py-2.5 px-1 text-center">{r.lose}</td>
                                    <td className="py-2.5 px-1 text-center font-medium">
                                      {r.goalDiff > 0 ? `+${r.goalDiff}` : r.goalDiff}
                                    </td>
                                    <td className={`py-2.5 px-2 text-center font-extrabold ${ui.ptsCell}`}>
                                      {r.points}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          );
                        })()
                      ) : (
                        <div className={`divide-y ${ui.divider}`}>
                          {((worldLeagueData?.fixtures || []) as any[])
                            .filter(
                              (f) =>
                                !worldLeagueData?.currentRoundKey ||
                                f.roundKey === worldLeagueData.currentRoundKey
                            )
                            .map((f) => (
                              <div
                                key={f.id}
                                className="px-3.5 py-3 flex items-center justify-center gap-2 text-xs tabular-nums"
                              >
                                <div className="flex-1 flex items-center justify-end gap-2 min-w-0">
                                  <span className="font-semibold truncate text-right">
                                    {f.homeName}
                                  </span>
                                  {f.homeLogo && (
                                    <img
                                      src={f.homeLogo}
                                      alt=""
                                      className="w-4 h-4 object-contain shrink-0"
                                    />
                                  )}
                                </div>
                                <div className="w-14 text-center font-bold shrink-0">
                                  {f.homeGoals !== null && f.awayGoals !== null
                                    ? `${f.homeGoals} - ${f.awayGoals}`
                                    : '-'}
                                </div>
                                <div className="flex-1 flex items-center justify-start gap-2 min-w-0">
                                  {f.awayLogo && (
                                    <img
                                      src={f.awayLogo}
                                      alt=""
                                      className="w-4 h-4 object-contain shrink-0"
                                    />
                                  )}
                                  <span className="font-semibold truncate text-left">
                                    {f.awayName}
                                  </span>
                                </div>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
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
                    <div className="px-4 py-3.5 flex items-center justify-between gap-2">
                      <span className="font-medium">Canlı Gol Sesi</span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !soundEnabled;
                          setSoundEnabled(next);
                          localStorage.setItem('etml_goal_sound_on', next ? '1' : '0');
                        }}
                        className={`px-3.5 py-1 rounded-full text-xs font-bold cursor-pointer ${
                          soundEnabled ? 'bg-[#26d07c] text-[#0f0f0f]' : ui.subBg
                        }`}
                      >
                        {soundEnabled ? 'Açık' : 'Kapalı'}
                      </button>
                    </div>

                    <div className="px-4 py-3.5 flex items-center justify-between gap-2">
                      <span className="font-medium">Tema Modu</span>
                      <div className="flex items-center gap-1">
                        {(
                          [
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
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                              visualMode === m.id ? ui.pillActive : ui.pillIdle
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="px-4 py-3.5 flex items-center justify-between gap-2">
                      <span className="font-medium">İsim Yazımı</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setNameCaseMode('corporate');
                            localStorage.setItem('etml_corp_test_case', 'corporate');
                          }}
                          className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                            nameCaseMode === 'corporate' ? ui.pillActive : ui.pillIdle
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
                          className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                            nameCaseMode === 'upper' ? ui.pillActive : ui.pillIdle
                          }`}
                        >
                          BÜYÜK HARF
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* YÖNETİM VE KLASİK ETML GEÇİŞLERİ (HİÇ DOKUNULMADI) */}
                  <div className={`rounded-2xl border ${ui.cardBg} divide-y ${ui.divider} overflow-hidden text-sm`}>
                    {isAdminUser && (
                      <Link
                        href="/admin"
                        className={`px-4 py-3.5 flex items-center justify-between font-semibold text-[#26d07c] ${ui.rowHover}`}
                      >
                        <span>🛡️ Yönetim Paneli (Admin)</span>
                        <span>›</span>
                      </Link>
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
                      className={`px-4 py-3.5 flex items-center justify-between font-medium ${ui.rowHover}`}
                    >
                      <span>← Mevcut Klasik ETML Görünümüne Dön</span>
                      <span className={ui.muted}>›</span>
                    </Link>
                  </div>
                </div>
              )}
            </>
          )}
        </main>

        {/* ================================================================= */}
        {/* FOTMOB SABİT ALT 5'Lİ NAVİGASYON BARI                             */}
        {/* ================================================================= */}
        <nav
          className={`fixed bottom-0 left-0 right-0 z-50 border-t ${ui.navBg} backdrop-blur-md`}
        >
          <div className="max-w-[780px] mx-auto px-2 py-1.5 grid grid-cols-5 items-center">
            <button
              type="button"
              onClick={() => setBottomTab('MACLAR')}
              className={`py-1 flex flex-col items-center justify-center gap-1 cursor-pointer ${
                bottomTab === 'MACLAR' ? 'text-[#26d07c]' : ui.muted
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-[21px] h-[21px] fill-none stroke-current" strokeWidth="2">
                <rect x="2.5" y="5" width="19" height="14" rx="2" />
                <line x1="12" y1="5" x2="12" y2="19" />
                <circle cx="12" cy="12" r="2.6" />
              </svg>
              <span className="text-[10.5px] font-semibold leading-none">Canlı</span>
            </button>

            <button
              type="button"
              onClick={() => setBottomTab('TAHMIN')}
              className={`py-1 flex flex-col items-center justify-center gap-1 cursor-pointer ${
                bottomTab === 'TAHMIN' ? 'text-[#26d07c]' : ui.muted
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-[21px] h-[21px] fill-none stroke-current" strokeWidth="2">
                <circle cx="12" cy="12" r="8.5" />
                <circle cx="12" cy="12" r="4.5" />
                <circle cx="12" cy="12" r="1.4" fill="currentColor" />
              </svg>
              <span className="text-[10.5px] font-semibold leading-none">Tahmin</span>
            </button>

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

      {/* FOTMOB İLK 11, İSTATİSTİK, HAKEM VE STADYUM DETAY PENCERESİ */}
      {activeFotmobFixtureId !== null && (
        <div
          onClick={() => setActiveFotmobFixtureId(null)}
          className="fixed inset-0 z-[230] bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg max-h-[86vh] rounded-t-3xl sm:rounded-2xl border ${ui.cardBg} flex flex-col overflow-hidden shadow-2xl`}
          >
            <div className={`px-4 py-3 border-b ${ui.divider} flex items-center justify-between`}>
              <span className="text-xs font-bold truncate">
                {fotmobModalData
                  ? `${fotmobModalData.leagueName} • ${fotmobModalData.roundLabel || ''}`
                  : 'Maç Merkezi'}
              </span>
              <button
                type="button"
                onClick={() => setActiveFotmobFixtureId(null)}
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold cursor-pointer ${ui.subBg}`}
              >
                ✕
              </button>
            </div>

            {fotmobModalLoading || !fotmobModalData ? (
              <div className={`p-10 text-center text-xs ${ui.muted}`}>
                Maç detayları yükleniyor...
              </div>
            ) : (
              <>
                <div className={`p-4 border-b ${ui.divider}`}>
                  <div className="flex items-center justify-between gap-2 tabular-nums">
                    <div className="flex-1 flex flex-col items-center gap-1.5 text-center">
                      {fotmobModalData.homeTeam?.logo && (
                        <img
                          src={fotmobModalData.homeTeam.logo}
                          alt=""
                          className="w-11 h-11 object-contain"
                        />
                      )}
                      <span className="text-xs font-bold">
                        {fotmobModalData.homeTeam?.name}
                      </span>
                    </div>

                    <div className="px-3 flex flex-col items-center">
                      <span className="text-2xl font-extrabold">
                        {fotmobModalData.goalsHome ?? '-'} - {fotmobModalData.goalsAway ?? '-'}
                      </span>
                      {fotmobModalData.htHome !== null && fotmobModalData.htAway !== null && (
                        <span className={`text-[11px] ${ui.muted}`}>
                          İY {fotmobModalData.htHome}-{fotmobModalData.htAway}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 flex flex-col items-center gap-1.5 text-center">
                      {fotmobModalData.awayTeam?.logo && (
                        <img
                          src={fotmobModalData.awayTeam.logo}
                          alt=""
                          className="w-11 h-11 object-contain"
                        />
                      )}
                      <span className="text-xs font-bold">
                        {fotmobModalData.awayTeam?.name}
                      </span>
                    </div>
                  </div>

                  {(fotmobModalData.venueName || fotmobModalData.referee) && (
                    <div className={`mt-3 pt-2.5 border-t ${ui.divider} flex flex-wrap items-center justify-center gap-3 text-[11px] ${ui.muted}`}>
                      {fotmobModalData.venueName && <span>📍 {fotmobModalData.venueName}</span>}
                      {fotmobModalData.referee && <span>⚖️ {fotmobModalData.referee}</span>}
                    </div>
                  )}
                </div>

                <div className={`px-4 py-2 border-b ${ui.divider} flex items-center gap-1.5`}>
                  {(
                    [
                      { id: 'EVENTS', label: 'Olaylar' },
                      { id: 'LINEUPS', label: 'İlk 11' },
                      { id: 'STATS', label: 'İstatistik' }
                    ] as const
                  ).map((tb) => (
                    <button
                      key={tb.id}
                      type="button"
                      onClick={() => setFotmobModalTab(tb.id)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                        fotmobModalTab === tb.id ? ui.pillActive : ui.pillIdle
                      }`}
                    >
                      {tb.label}
                    </button>
                  ))}
                </div>

                <div className="p-4 overflow-y-auto flex-1 text-xs">
                  {fotmobModalTab === 'EVENTS' && (
                    <div className={`divide-y ${ui.divider}`}>
                      {(fotmobModalData.events || []).length === 0 ? (
                        <div className={`py-6 text-center ${ui.muted}`}>
                          Henüz maç olayı kaydedilmedi.
                        </div>
                      ) : (
                        (fotmobModalData.events || []).map((ev: any, i: number) => {
                          const isH = ev.teamId === fotmobModalData.homeTeam?.id;
                          const icon =
                            ev.type === 'Goal'
                              ? '⚽'
                              : ev.type === 'Card'
                              ? ev.detail === 'Yellow Card'
                                ? '🟨'
                                : '🟥'
                              : '⇄';
                          return (
                            <div
                              key={i}
                              className={`py-2 flex items-center gap-2 ${
                                isH ? 'justify-start' : 'justify-end text-right'
                              }`}
                            >
                              <span className={`tabular-nums font-bold ${ui.muted}`}>
                                {ev.elapsed}
                                {ev.extra ? `+${ev.extra}` : ''}&apos;
                              </span>
                              <span>{icon}</span>
                              <span className="font-semibold">{ev.playerName}</span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {fotmobModalTab === 'LINEUPS' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(fotmobModalData.lineups || []).length === 0 ? (
                        <div className={`col-span-full py-6 text-center ${ui.muted}`}>
                          Kadrolar henüz açıklanmadı.
                        </div>
                      ) : (
                        (fotmobModalData.lineups || []).map((ln: any) => (
                          <div key={ln.teamId} className={`rounded-xl border ${ui.cardBg} p-3`}>
                            <div className={`pb-2 mb-2 border-b ${ui.divider} font-bold`}>
                              {ln.teamName} {ln.formation ? `(${ln.formation})` : ''}
                            </div>
                            <div className="flex flex-col gap-1.5 tabular-nums">
                              {(ln.startXI || []).map((p: any, idx: number) => (
                                <div key={idx} className="flex items-center justify-between gap-2">
                                  <span className="truncate">
                                    <strong className={ui.muted}>{p.number}</strong> {p.name}
                                  </span>
                                  {p.rating && (
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${ui.subBg}`}>
                                      {p.rating}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {fotmobModalTab === 'STATS' && (
                    <div className="flex flex-col gap-2.5 tabular-nums">
                      {(fotmobModalData.statistics || []).length < 2 ? (
                        <div className={`py-6 text-center ${ui.muted}`}>
                          İstatistik verisi henüz oluşmadı.
                        </div>
                      ) : (
                        (() => {
                          const hItems = fotmobModalData.statistics[0]?.items || [];
                          const aItems = fotmobModalData.statistics[1]?.items || [];
                          const trLabels: Record<string, string> = {
                            'Ball Possession': 'Topla Oynama',
                            'Shots on Goal': 'İsabetli Şut',
                            'Total Shots': 'Toplam Şut',
                            'Corner Kicks': 'Korner',
                            Fouls: 'Faul',
                            'Yellow Cards': 'Sarı Kart',
                            'Red Cards': 'Kırmızı Kart',
                            'Total passes': 'Toplam Pas',
                            expected_goals: 'Gol Beklentisi (xG)'
                          };
                          return hItems.map((hs: any, idx: number) => {
                            const as = aItems.find((x: any) => x.type === hs.type);
                            const hVal = hs.value ?? 0;
                            const aVal = as?.value ?? 0;
                            const hN = parseFloat(String(hVal).replace('%', '')) || 0;
                            const aN = parseFloat(String(aVal).replace('%', '')) || 0;
                            const pct = hN + aN > 0 ? Math.round((hN / (hN + aN)) * 100) : 50;
                            return (
                              <div key={idx} className="flex flex-col gap-1">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold">{String(hVal)}</span>
                                  <span className={ui.muted}>{trLabels[hs.type] || hs.type}</span>
                                  <span className="font-bold">{String(aVal)}</span>
                                </div>
                                <div className={`w-full h-1.5 rounded-full ${ui.subBg} overflow-hidden flex`}>
                                  <div style={{ width: `${pct}%` }} className="h-full bg-[#00985f]" />
                                  <div
                                    style={{ width: `${100 - pct}%` }}
                                    className="h-full bg-[#6b7280]"
                                  />
                                </div>
                              </div>
                            );
                          });
                        })()
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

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