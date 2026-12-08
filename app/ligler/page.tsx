'use client';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  PORTAL_SESSION_EVENT,
  readPortalSession,
  PortalSession
} from '@/components/PortalAuthGate';
import { getClubLogoUrl, refreshCustomClubsCache } from '@/components/FavoriteTeamSelector';
import { getEliteTheme } from '@/utils/themeEngine';

// TÜM YARIŞMACILARA AÇIK
const HERKESE_ACIK = true;

type VisualMode = 'fotmob' | 'ebook-light' | 'ebook-dark';
type LeagueCategoryGroup = 'ALL' | 'TR' | 'UEFA' | 'BIG5' | 'EURO';

interface LeagueMenuItem {
  menuKey: string;
  defaultApiId: string;
  name: string;
  country: string;
  group: Exclude<LeagueCategoryGroup, 'ALL'>;
  subLeagues?: { id: string; label: string }[];
}

const SPONSOR_LEAGUE_TITLES: Record<string, string> = {
  '203': 'Trendyol Süper Lig',
  '204': 'Trendyol 1. Lig',
  '205': 'Nesine 2. Lig',
  '552': 'Nesine 3. Lig - 1. Grup',
  '553': 'Nesine 3. Lig - 2. Grup',
  '554': 'Nesine 3. Lig - 3. Grup',
  '1027': 'Nesine 3. Lig - 4. Grup',
  '2': 'UEFA Şampiyonlar Ligi',
  '3': 'UEFA Avrupa Ligi',
  '848': 'UEFA Konferans Ligi'
};

function getDisplayLeagueTitle(leagueId: string, apiTitle: string): string {
  return SPONSOR_LEAGUE_TITLES[leagueId] || apiTitle;
}

// ETML KENDİ KULÜP LOGO VERİTABANI ÖNCELİKLİ ÇÖZÜCÜ (MANİSA FK, GAZİANTEP FK, ANTALYASPOR, BATMAN PETROL VB.)
const UNKNOWN_THEME_LOGO = (() => {
  try {
    return getEliteTheme('', '__ETML_UNKNOWN_CLUB_PROBE__', '')?.homeLogo || '';
  } catch {
    return '';
  }
})();

const API_CLUB_ALIASES: Record<string, string[]> = {
  'MANISA FK': ['MANİSA FK', 'MANİSA FUTBOL KULÜBÜ', 'MANİSA'],
  'GAZIANTEP FK': ['GAZİANTEP FK', 'GAZİANTEP'],
  'GAZISEHIR GAZIANTEP': ['GAZİANTEP FK', 'GAZİANTEP'],
  'ANTALYASPOR': ['ANTALYASPOR'],
  'ALANYASPOR': ['ALANYASPOR', 'CORENDON ALANYASPOR'],
  'BATMAN PETROLSPOR': ['BATMAN PETROLSPOR', 'BATMAN PETROL'],
  'MARDIN 1969': ['MARDİN 1969 SPOR', 'MARDİN 1969', 'MARDİNSPOR'],
  'MUGLASPOR': ['MUĞLASPOR', 'MUĞLA'],
  'FATIH KARAGUMRUK': ['FATİH KARAGÜMRÜK', 'KARAGÜMRÜK'],
  'ISTANBUL BASAKSEHIR': ['BAŞAKŞEHİR', 'İSTANBUL BAŞAKŞEHİR', 'BAŞAKŞEHİR FK'],
  'BASAKSEHIR': ['BAŞAKŞEHİR', 'İSTANBUL BAŞAKŞEHİR'],
  'RIZESPOR': ['ÇAYKUR RİZESPOR', 'RİZESPOR'],
  'CAYKUR RIZESPOR': ['ÇAYKUR RİZESPOR', 'RİZESPOR'],
  'AMED': ['AMED SPORTİF', 'AMEDSPOR', 'AMED FK'],
  'AMED SPORTIF': ['AMED SPORTİF', 'AMEDSPOR'],
  'ISTANBULSPOR': ['İSTANBULSPOR'],
  'IGDIR FK': ['IĞDIR FK'],
  'CORUM FK': ['ÇORUM FK', 'ÇORUM'],
  'ERZURUMSPOR FK': ['ERZURUMSPOR FK', 'ERZURUMSPOR'],
  'VANSPOR FK': ['VANSPOR FK', 'VANSPOR'],
  'BODRUM FK': ['BODRUM FK', 'BODRUMSPOR'],
  'ESENLER EROKSPOR': ['ESENLER EROKSPOR', 'EROKSPOR'],
  'KECIORENGUCU': ['KEÇİÖRENGÜCÜ', 'ANKARA KEÇİÖRENGÜCÜ'],
  'UMRANIYESPOR': ['ÜMRANİYESPOR'],
  'BANDIRMASPOR': ['BANDIRMASPOR'],
  'PENDIKSPOR': ['PENDİKSPOR'],
  'SIVASSPOR': ['SİVASSPOR'],
  'GENCLERBIRLIGI': ['GENÇLERBİRLİĞİ'],
  'KASIMPASA': ['KASIMPAŞA'],
  'GOZTEPE': ['GÖZTEPE'],
  'BESIKTAS': ['BEŞİKTAŞ'],
  'FENERBAHCE': ['FENERBAHÇE'],
  'EYUPSPOR': ['EYÜPSPOR'],
  'SANLIURFASPOR': ['ŞANLIURFASPOR'],
  'ANKARAGUCU': ['MKE ANKARAGÜCÜ', 'ANKARAGÜCÜ']
};

function resolveTeamLogo(apiTeamName: string, apiFallbackLogo: string): string {
  const raw = String(apiTeamName || '').trim();
  if (!raw) return apiFallbackLogo || '';

  const noDots = raw.replace(/\./g, '').replace(/\s+/g, ' ').trim();
  const trUpper = noDots.toLocaleUpperCase('tr-TR');
  const asciiKey = trUpper
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C');

  const strippedTr = trUpper
    .replace(/\b(FK|SK|AS|AŞ|SPOR|FUTBOL KULUBU|FUTBOL KULÜBÜ)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const candidates = Array.from(
    new Set(
      [
        ...(API_CLUB_ALIASES[asciiKey] || []),
        trUpper,
        noDots,
        raw,
        strippedTr,
        strippedTr ? `${strippedTr}SPOR` : '',
        strippedTr ? `${strippedTr} FK` : ''
      ].filter(Boolean)
    )
  );

  for (const cand of candidates) {
    const customOrFav = getClubLogoUrl(cand);
    if (customOrFav && !customOrFav.includes('default')) {
      return customOrFav;
    }
  }

  for (const cand of candidates) {
    try {
      const thLogo = getEliteTheme('', cand, '')?.homeLogo || '';
      if (thLogo && thLogo !== UNKNOWN_THEME_LOGO && !thLogo.includes('default')) {
        return thLogo;
      }
    } catch {}
  }

  return apiFallbackLogo || '';
}

function getLeagueLogoFilterStyle(leagueId: string, isLightMode: boolean): React.CSSProperties | undefined {
  if (leagueId === '3') {
    return {
      filter:
        'brightness(0) saturate(100%) invert(52%) sepia(95%) saturate(2350%) hue-rotate(359%) brightness(103%) contrast(106%)'
    };
  }
  if (leagueId === '848') {
    return {
      filter:
        'brightness(0) saturate(100%) invert(68%) sepia(86%) saturate(1350%) hue-rotate(103%) brightness(99%) contrast(104%)'
    };
  }
  if (!isLightMode && (leagueId === '2' || leagueId === '39' || leagueId === '61')) {
    return { filter: 'brightness(0) invert(1)' };
  }
  return undefined;
}

const LEAGUES_MENU: LeagueMenuItem[] = [
  { menuKey: 'TR_203', defaultApiId: '203', name: 'Trendyol Süper Lig', country: 'Türkiye', group: 'TR' },
  { menuKey: 'TR_204', defaultApiId: '204', name: 'Trendyol 1. Lig', country: 'Türkiye', group: 'TR' },
  { menuKey: 'TR_205', defaultApiId: '205', name: 'Nesine 2. Lig', country: 'Türkiye', group: 'TR' },
  {
    menuKey: 'TR_3LIG',
    defaultApiId: '552',
    name: 'Nesine 3. Lig',
    country: 'Türkiye',
    group: 'TR',
    subLeagues: [
      { id: '552', label: '1. Grup' },
      { id: '553', label: '2. Grup' },
      { id: '554', label: '3. Grup' },
      { id: '1027', label: '4. Grup' }
    ]
  },
  { menuKey: 'UEFA_2', defaultApiId: '2', name: 'UEFA Şampiyonlar Ligi', country: 'UEFA', group: 'UEFA' },
  { menuKey: 'UEFA_3', defaultApiId: '3', name: 'UEFA Avrupa Ligi', country: 'UEFA', group: 'UEFA' },
  { menuKey: 'UEFA_848', defaultApiId: '848', name: 'UEFA Konferans Ligi', country: 'UEFA', group: 'UEFA' },
  { menuKey: 'BIG_39', defaultApiId: '39', name: 'Premier League', country: 'İngiltere', group: 'BIG5' },
  { menuKey: 'BIG_140', defaultApiId: '140', name: 'La Liga', country: 'İspanya', group: 'BIG5' },
  { menuKey: 'BIG_135', defaultApiId: '135', name: 'Serie A', country: 'İtalya', group: 'BIG5' },
  { menuKey: 'BIG_78', defaultApiId: '78', name: 'Bundesliga', country: 'Almanya', group: 'BIG5' },
  { menuKey: 'BIG_61', defaultApiId: '61', name: 'Ligue 1', country: 'Fransa', group: 'BIG5' },
  { menuKey: 'EU_88', defaultApiId: '88', name: 'Eredivisie', country: 'Hollanda', group: 'EURO' },
  { menuKey: 'EU_94', defaultApiId: '94', name: 'Primeira Liga', country: 'Portekiz', group: 'EURO' },
  { menuKey: 'EU_144', defaultApiId: '144', name: 'Jupiler Pro League', country: 'Belçika', group: 'EURO' },
  { menuKey: 'EU_218', defaultApiId: '218', name: 'Bundesliga', country: 'Avusturya', group: 'EURO' },
  { menuKey: 'EU_197', defaultApiId: '197', name: 'Super League 1', country: 'Yunanistan', group: 'EURO' },
  { menuKey: 'EU_172', defaultApiId: '172', name: 'First League', country: 'Bulgaristan', group: 'EURO' },
  { menuKey: 'EU_179', defaultApiId: '179', name: 'Premiership', country: 'İskoçya', group: 'EURO' },
  { menuKey: 'EU_119', defaultApiId: '119', name: 'Superliga', country: 'Danimarka', group: 'EURO' },
  { menuKey: 'EU_207', defaultApiId: '207', name: 'Super League', country: 'İsviçre', group: 'EURO' },
  { menuKey: 'EU_106', defaultApiId: '106', name: 'Ekstraklasa', country: 'Polonya', group: 'EURO' },
  { menuKey: 'EU_345', defaultApiId: '345', name: 'Czech Liga', country: 'Çekya', group: 'EURO' },
  { menuKey: 'EU_210', defaultApiId: '210', name: 'HNL', country: 'Hırvatistan', group: 'EURO' },
  { menuKey: 'EU_286', defaultApiId: '286', name: 'Super Liga', country: 'Sırbistan', group: 'EURO' },
  { menuKey: 'EU_333', defaultApiId: '333', name: 'Premier League', country: 'Ukrayna', group: 'EURO' },
  { menuKey: 'EU_103', defaultApiId: '103', name: 'Eliteserien', country: 'Norveç', group: 'EURO' },
  { menuKey: 'EU_113', defaultApiId: '113', name: 'Allsvenskan', country: 'İsveç', group: 'EURO' }
];

const CATEGORY_TABS: { key: LeagueCategoryGroup; label: string }[] = [
  { key: 'ALL', label: 'Tümü (24)' },
  { key: 'TR', label: 'Türkiye' },
  { key: 'UEFA', label: 'UEFA Kupaları' },
  { key: 'BIG5', label: '5 Büyük Lig' },
  { key: 'EURO', label: 'Diğer Avrupa' }
];

const LIVE_SET = new Set(['1H', '2H', 'HT', 'ET', 'BT', 'P', 'LIVE']);
const FINISHED_SET = new Set(['FT', 'AET', 'PEN']);

interface SubStats {
  played: number;
  win: number;
  draw: number;
  lose: number;
  goalsFor: number;
  goalsAgainst: number;
}

interface StandingRow {
  rank: number;
  teamId: number;
  teamName: string;
  teamLogo: string;
  groupName: string;
  description: string;
  played: number;
  win: number;
  draw: number;
  lose: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  form: string;
  homeStats: SubStats;
  awayStats: SubStats;
}

interface StandingGroup {
  groupKey: string;
  groupName: string;
  rows: StandingRow[];
}

interface RoundOption {
  key: string;
  label: string;
  firstTs: number;
}

interface SeasonFixture {
  id: number;
  date: string;
  timestamp: number;
  venueName: string;
  venueCity: string;
  referee: string;
  statusShort: string;
  elapsed: number | null;
  extra: number | null;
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
  htHome: number | null;
  htAway: number | null;
}

interface PlayerStatRow {
  rank: number;
  playerId: number;
  playerName: string;
  playerPhoto: string;
  nationality: string;
  age: number | null;
  position: string;
  teamId: number;
  teamName: string;
  teamLogo: string;
  appearances: number;
  minutes: number;
  goals: number;
  assists: number;
  contributions: number;
  penalties: number;
  yellowCards: number;
  redCards: number;
  rating: string | null;
}

interface PlayerStatsBundle {
  topScorers: PlayerStatRow[];
  topAssists: PlayerStatRow[];
  topContributions: PlayerStatRow[];
  topYellowCards: PlayerStatRow[];
  topRedCards: PlayerStatRow[];
}

interface SquadPlayerItem {
  id: number;
  name: string;
  age: number | null;
  number: number | null;
  position: string;
  photo: string;
}

interface MatchDetailData {
  id: number;
  date: string;
  timestamp: number;
  referee: string;
  venueName: string;
  venueCity: string;
  statusShort: string;
  statusLong: string;
  elapsed: number | null;
  extraTime: number | null;
  round: string;
  roundLabel: string;
  leagueName: string;
  leagueLogo: string;
  homeTeam: { id: number; name: string; logo: string };
  awayTeam: { id: number; name: string; logo: string };
  goalsHome: number | null;
  goalsAway: number | null;
  htHome: number | null;
  htAway: number | null;
  events: {
    elapsed: number;
    extra: number | null;
    teamId: number;
    teamName: string;
    playerId: number;
    playerName: string;
    playerPhoto: string;
    assistName: string;
    type: string;
    detail: string;
    comments: string;
  }[];
  statistics: {
    teamId: number;
    teamName: string;
    items: { type: string; value: any }[];
  }[];
  lineups: {
    teamId: number;
    teamName: string;
    teamLogo: string;
    formation: string;
    coachName: string;
    coachPhoto: string;
    startXI: {
      id: number;
      name: string;
      number: number | string;
      pos: string;
      photo: string;
      rating: string | null;
    }[];
    substitutes: {
      id: number;
      name: string;
      number: number | string;
      pos: string;
      photo: string;
      rating: string | null;
    }[];
  }[];
  topPerformers: {
    id: number;
    name: string;
    photo: string;
    teamId: number;
    teamName: string;
    teamLogo: string;
    rating: string;
    minutes: number;
    position: string;
    goals: number;
    assists: number;
    shotsOn: number;
    keyPasses: number;
  }[];
}

const EMPTY_PLAYER_STATS: PlayerStatsBundle = {
  topScorers: [],
  topAssists: [],
  topContributions: [],
  topYellowCards: [],
  topRedCards: []
};

const STAT_TR_MAP: Record<string, string> = {
  'Ball Possession': 'Topla Oynama',
  'Shots on Goal': 'İsabetli Şut',
  'Shots off Goal': 'İsabetsiz Şut',
  'Total Shots': 'Toplam Şut',
  'Blocked Shots': 'Engellenen Şut',
  'Shots insidebox': 'Ceza Sahası İçi Şut',
  'Shots outsidebox': 'Ceza Sahası Dışı Şut',
  'Corner Kicks': 'Korner',
  Offsides: 'Ofsayt',
  Fouls: 'Faul',
  'Yellow Cards': 'Sarı Kart',
  'Red Cards': 'Kırmızı Kart',
  'Goalkeeper Saves': 'Kaleci Kurtarışı',
  'Total passes': 'Toplam Pas',
  'Passes accurate': 'İsabetli Pas',
  'Passes %': 'Pas İsabeti (%)',
  expected_goals: 'Gol Beklentisi (xG)'
};

const POS_TR_LABELS: Record<string, string> = {
  Goalkeeper: 'Kaleciler',
  Defender: 'Defans',
  Midfielder: 'Orta Saha',
  Attacker: 'Forvet'
};

function formatTrDateTime(isoOrDate: string) {
  if (!isoOrDate) return { dayText: '', timeText: '' };
  const d = new Date(isoOrDate);
  if (isNaN(d.getTime())) return { dayText: isoOrDate, timeText: '' };
  const dayText = d.toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: 'short',
    weekday: 'short',
    timeZone: 'Europe/Istanbul'
  });
  const timeText = d.toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul'
  });
  return { dayText, timeText };
}

const TR_LONG_MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
];
const TR_LONG_WEEKDAYS = [
  'Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'
];

function getTrDayBarInfo(isoOrDate: string) {
  if (!isoOrDate) return { dayKey: 'unknown', label: 'Tarih Belirsiz' };
  const d = new Date(isoOrDate);
  if (isNaN(d.getTime())) return { dayKey: isoOrDate, label: isoOrDate };

  const trDate = new Date(d.getTime() + 3 * 3600_000);
  const y = trDate.getUTCFullYear();
  const m = trDate.getUTCMonth();
  const day = trDate.getUTCDate();
  const w = trDate.getUTCDay();
  const dayKey = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  const nowTr = new Date(Date.now() + 3 * 3600_000);
  const todayKey = `${nowTr.getUTCFullYear()}-${String(nowTr.getUTCMonth() + 1).padStart(
    2,
    '0'
  )}-${String(nowTr.getUTCDate()).padStart(2, '0')}`;

  const fullLabel = `${day} ${TR_LONG_MONTHS[m]} ${TR_LONG_WEEKDAYS[w]}`;
  return {
    dayKey,
    label: dayKey === todayKey ? 'Bugün' : fullLabel
  };
}

function groupFixturesByTrDay(list: SeasonFixture[]) {
  const groups: { dayKey: string; label: string; matches: SeasonFixture[] }[] = [];
  list.forEach((m) => {
    const info = getTrDayBarInfo(m.date);
    const last = groups[groups.length - 1];
    if (last && last.dayKey === info.dayKey) {
      last.matches.push(m);
    } else {
      groups.push({ dayKey: info.dayKey, label: info.label, matches: [m] });
    }
  });
  return groups;
}

function getStatusDisplay(f: {
  statusShort: string;
  elapsed: number | null;
  extra?: number | null;
  date: string;
}) {
  const st = f.statusShort;
  if (st === 'HT') return { text: 'İY', isLive: true, isFin: false };
  if (LIVE_SET.has(st)) {
    const min = f.elapsed ? (f.extra ? `${f.elapsed}+${f.extra}` : `${f.elapsed}`) : 'CANLI';
    return { text: min, isLive: true, isFin: false };
  }
  if (FINISHED_SET.has(st)) return { text: 'MS', isLive: false, isFin: true };
  if (st === 'PST') return { text: 'ERT', isLive: false, isFin: false };
  if (st === 'CANC') return { text: 'İPT', isLive: false, isFin: false };
  const { timeText } = formatTrDateTime(f.date);
  return { text: timeText || '-', isLive: false, isFin: false };
}

// FOTMOB SOL İNCE BÖLGE ÇİZGİSİ VE ALT AÇIKLAMA NOKTALARI
function resolveFotmobZone(
  description: string,
  rank: number,
  totalTeams: number,
  leagueId: string,
  _isEbook: boolean
): { barColor: string; label: string } {
  const d = String(description || '').toLowerCase();

  // Tüm temalarda (Gri, E-Kitap B/S, E-Kitap S/B) Avrupa ve düşme renkleri orijinal renginde kalır
  const colorize = (realHex: string, _ebookTone?: string) => realHex;

  if (d.includes('relegation')) {
    return {
      barColor: colorize('#e53935', '#737373'),
      label: leagueId === '203' ? 'Küme düşme: 1. Lig' : 'Küme düşme'
    };
  }
  if (d.includes('champions league')) {
    if (d.includes('qualif')) {
      return { barColor: colorize('#8bc34a', '#404040'), label: 'Şampiyonlar Ligi Eleme' };
    }
    return { barColor: colorize('#00985f', '#171717'), label: 'Şampiyonlar Ligi' };
  }
  if (d.includes('europa league')) {
    return {
      barColor: colorize('#2196f3', '#525252'),
      label: d.includes('qualif') ? 'Avrupa Ligi Eleme' : 'Avrupa Ligi'
    };
  }
  if (d.includes('conference league')) {
    return {
      barColor: colorize('#00bcd4', '#737373'),
      label: d.includes('qualif') ? 'Konferans Ligi Eleme' : 'Konferans Ligi'
    };
  }
  if (d.includes('next round') || d.includes('8th finals') || d.includes('round of 16')) {
    return { barColor: colorize('#00985f', '#171717'), label: 'Son 16 Turu' };
  }
  if (d.includes('play-off')) {
    return { barColor: colorize('#2196f3', '#525252'), label: 'Play-Off Turu' };
  }
  if (d.includes('promotion')) {
    return { barColor: colorize('#00985f', '#171717'), label: 'Üst Lige Yükselme' };
  }

  if (leagueId === '203') {
    if (rank === 1) return { barColor: colorize('#00985f', '#171717'), label: 'Şampiyonlar Ligi' };
    if (rank === 2) return { barColor: colorize('#8bc34a', '#404040'), label: 'Şampiyonlar Ligi Eleme' };
    if (rank === 3) return { barColor: colorize('#2196f3', '#525252'), label: 'Avrupa Ligi Eleme' };
    if (rank === 4) return { barColor: colorize('#00bcd4', '#737373'), label: 'Konferans Ligi Eleme' };
    if (totalTeams >= 16 && rank > totalTeams - 3) {
      return { barColor: colorize('#e53935', '#737373'), label: 'Küme düşme: 1. Lig' };
    }
  } else if (['2', '3', '848'].includes(leagueId)) {
    if (rank <= 8) return { barColor: colorize('#00985f', '#171717'), label: 'Son 16 Turu' };
    if (rank <= 24) return { barColor: colorize('#2196f3', '#525252'), label: 'Eleme Play-Off' };
  } else if (['204', '205', '552', '553', '554', '1027'].includes(leagueId)) {
    if (rank <= 2 && leagueId === '204') {
      return { barColor: colorize('#00985f', '#171717'), label: 'Süper Lig Yükselme' };
    }
    if (rank === 1) return { barColor: colorize('#00985f', '#171717'), label: 'Üst Lige Yükselme' };
    if (rank <= 6) return { barColor: colorize('#2196f3', '#525252'), label: 'Play-Off' };
    if (totalTeams >= 14 && rank > totalTeams - 3) {
      return { barColor: colorize('#e53935', '#737373'), label: 'Küme düşme' };
    }
  }

  return { barColor: '', label: '' };
}

export default function LiglerMerkeziPage() {
  const [session, setSession] = useState<PortalSession | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [visualMode, setVisualMode] = useState<VisualMode>('fotmob');
  const [isLeagueAccordionOpen, setIsLeagueAccordionOpen] = useState<boolean>(false);

  const [categoryFilter, setCategoryFilter] = useState<LeagueCategoryGroup>('ALL');
  const [selectedMenuKey, setSelectedMenuKey] = useState<string>('TR_203');
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>('203');

  const [mainViewTab, setMainViewTab] = useState<'STANDINGS' | 'MATCHES' | 'PLAYERS' | 'LEAGUE_STATS'>('STANDINGS');
  const [playerLeaderTab, setPlayerLeaderTab] = useState<'GOALS' | 'ASSISTS' | 'CONTRIB' | 'CARDS'>('GOALS');

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [playersLoading, setPlayersLoading] = useState<boolean>(false);
  const [playersLoadedForLeague, setPlayersLoadedForLeague] = useState<string>('');
  const [cardsLoadedForLeague, setCardsLoadedForLeague] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [leagueTitle, setLeagueTitle] = useState<string>('Süper Lig');
  const [leagueLogo, setLeagueLogo] = useState<string>('');
  const [standingsGroups, setStandingsGroups] = useState<StandingGroup[]>([]);
  const [selectedGroupKey, setSelectedGroupKey] = useState<string>('0');
  const [fixtures, setFixtures] = useState<SeasonFixture[]>([]);
  const [rounds, setRounds] = useState<RoundOption[]>([]);
  const [selectedRoundKey, setSelectedRoundKey] = useState<string>('');

  const [playerStats, setPlayerStats] = useState<PlayerStatsBundle>(EMPTY_PLAYER_STATS);
  const [hasLiveMatch, setHasLiveMatch] = useState<boolean>(false);
  const [lastUpdatedText, setLastUpdatedText] = useState<string>('');
  const [remainingQuota, setRemainingQuota] = useState<number | null>(null);

  const [tableScope, setTableScope] = useState<'ALL' | 'HOME' | 'AWAY'>('ALL');
  const [spotlightFixtureId, setSpotlightFixtureId] = useState<number | null>(null);

  // Kulüp Modalı
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [teamModalSection, setTeamModalSection] = useState<'FIXTURES' | 'SQUAD'>('FIXTURES');
  const [teamFilterMode, setTeamFilterMode] = useState<'ALL' | 'PLAYED' | 'UPCOMING'>('ALL');
  const [squadPlayers, setSquadPlayers] = useState<SquadPlayerItem[]>([]);
  const [squadLoading, setSquadLoading] = useState<boolean>(false);
  const [squadLoadedTeamId, setSquadLoadedTeamId] = useState<number | null>(null);

  // Maç Detay Modalı
  const [activeMatchId, setActiveMatchId] = useState<number | null>(null);
  const [matchDetail, setMatchDetail] = useState<MatchDetailData | null>(null);
  const [matchDetailLoading, setMatchDetailLoading] = useState<boolean>(false);
  const [matchModalTab, setMatchModalTab] = useState<'EVENTS' | 'LINEUPS' | 'STARS' | 'STATS'>('EVENTS');

  useEffect(() => {
    const syncSession = () => {
      setSession(readPortalSession());
      setAuthChecked(true);
    };
    syncSession();
    const savedMode = localStorage.getItem('etml_ligler_visual_mode') as VisualMode | null;
    if (savedMode && ['fotmob', 'ebook-light', 'ebook-dark'].includes(savedMode)) {
      setVisualMode(savedMode);
    }
    window.addEventListener(PORTAL_SESSION_EVENT, syncSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener(PORTAL_SESSION_EVENT, syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  const changeVisualMode = (m: VisualMode) => {
    setVisualMode(m);
    localStorage.setItem('etml_ligler_visual_mode', m);
  };

  const isOnderAslan = Boolean(
    session &&
      session.role === 'player' &&
      String(session.name || '')
        .toLocaleUpperCase('tr-TR')
        .includes('ÖNDER ASLAN')
  );

  const canViewPage = HERKESE_ACIK || isOnderAslan;

  const fetchLeagueSeason = async (leagueIdToLoad: string, isInitialLoad = false, force = false) => {
    if (isInitialLoad) setLoading(true);
    else setRefreshing(true);

    try {
      const url = `/api/lig-tablosu?league=${leagueIdToLoad}&season=2026&t=${Date.now()}${force ? '&force=1' : ''}`;
      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json();

      if (data?.error) {
        setErrorMsg(data.error);
      } else {
        setErrorMsg('');
        await refreshCustomClubsCache(false);
        setLeagueTitle(data.leagueName || 'Lig');
        setLeagueLogo(data.leagueLogo || '');
        const incomingGroups: StandingGroup[] = (
          Array.isArray(data.standingsGroups) ? data.standingsGroups : []
        ).map((grp: StandingGroup) => ({
          ...grp,
          rows: (grp.rows || []).map((r: StandingRow) => ({
            ...r,
            teamLogo: resolveTeamLogo(r.teamName, r.teamLogo)
          }))
        }));
        setStandingsGroups(incomingGroups);
        if (isInitialLoad) {
          setSelectedGroupKey(incomingGroups[0]?.groupKey || '0');
        }
        const incomingFixtures: SeasonFixture[] = (
          Array.isArray(data.fixtures) ? data.fixtures : []
        ).map((f: SeasonFixture) => ({
          ...f,
          homeLogo: resolveTeamLogo(f.homeName, f.homeLogo),
          awayLogo: resolveTeamLogo(f.awayName, f.awayLogo)
        }));
        setFixtures(incomingFixtures);
        const incomingRounds: RoundOption[] = Array.isArray(data.rounds) ? data.rounds : [];
        setRounds(incomingRounds);
        setHasLiveMatch(Boolean(data.hasLiveMatch));

        if (data.remainingQuota !== undefined && data.remainingQuota !== null) {
          setRemainingQuota(Number(data.remainingQuota));
        }
        if (isInitialLoad && data.currentRoundKey) {
          setSelectedRoundKey(data.currentRoundKey);
        }
        const nowTr = new Date().toLocaleTimeString('tr-TR', {
          hour: '2-digit',
          minute: '2-digit'
        });
        setLastUpdatedText(nowTr);
      }
    } catch (e: any) {
      if (isInitialLoad) setErrorMsg(e?.message || 'Bağlantı hatası');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const mapPlayerLogos = (rows: PlayerStatRow[]) =>
    (rows || []).map((p) => ({
      ...p,
      teamLogo: resolveTeamLogo(p.teamName, p.teamLogo)
    }));

  const fetchLeaguePlayers = async (leagueIdToLoad: string, force = false) => {
    setPlayersLoading(true);
    try {
      const url = `/api/lig-tablosu?mode=players&league=${leagueIdToLoad}&season=2026${
        force ? '&force=1' : ''
      }`;
      const res = await fetch(url);
      const data = await res.json();
      if (!data?.error && data?.playerStats) {
        await refreshCustomClubsCache(false);
        setPlayerStats((prev) => ({
          ...prev,
          topScorers: mapPlayerLogos(data.playerStats.topScorers),
          topAssists: mapPlayerLogos(data.playerStats.topAssists),
          topContributions: mapPlayerLogos(data.playerStats.topContributions)
        }));
        setPlayersLoadedForLeague(leagueIdToLoad);
        if (data.remainingQuota !== undefined && data.remainingQuota !== null) {
          setRemainingQuota(Number(data.remainingQuota));
        }
      }
    } catch {}
    setPlayersLoading(false);
  };

  const fetchLeagueCards = async (leagueIdToLoad: string) => {
    setPlayersLoading(true);
    try {
      const res = await fetch(`/api/lig-tablosu?mode=cards&league=${leagueIdToLoad}&season=2026`);
      const data = await res.json();
      if (!data?.error) {
        await refreshCustomClubsCache(false);
        setPlayerStats((prev) => ({
          ...prev,
          topYellowCards: mapPlayerLogos(data.topYellowCards),
          topRedCards: mapPlayerLogos(data.topRedCards)
        }));
        setCardsLoadedForLeague(leagueIdToLoad);
        if (data.remainingQuota !== undefined && data.remainingQuota !== null) {
          setRemainingQuota(Number(data.remainingQuota));
        }
      }
    } catch {}
    setPlayersLoading(false);
  };

  useEffect(() => {
    if (!authChecked || !canViewPage) {
      setLoading(false);
      return;
    }
    setSelectedTeamId(null);
    setActiveMatchId(null);
    setSpotlightFixtureId(null);
    setPlayerStats(EMPTY_PLAYER_STATS);
    setPlayersLoadedForLeague('');
    setCardsLoadedForLeague('');
    fetchLeagueSeason(selectedLeagueId, true, false);
  }, [authChecked, canViewPage, selectedLeagueId]);

  useEffect(() => {
    if (!authChecked || !canViewPage) return;
    if (mainViewTab === 'PLAYERS' && playersLoadedForLeague !== selectedLeagueId) {
      fetchLeaguePlayers(selectedLeagueId, false);
    }
    if (
      mainViewTab === 'PLAYERS' &&
      playerLeaderTab === 'CARDS' &&
      cardsLoadedForLeague !== selectedLeagueId
    ) {
      fetchLeagueCards(selectedLeagueId);
    }
  }, [
    authChecked,
    canViewPage,
    mainViewTab,
    playerLeaderTab,
    selectedLeagueId,
    playersLoadedForLeague,
    cardsLoadedForLeague
  ]);

  useEffect(() => {
    if (!selectedTeamId || teamModalSection !== 'SQUAD') return;
    if (squadLoadedTeamId === selectedTeamId && squadPlayers.length > 0) return;

    let cancelled = false;
    setSquadLoading(true);
    fetch(`/api/lig-tablosu?squadTeamId=${selectedTeamId}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (Array.isArray(data?.players)) {
          setSquadPlayers(data.players);
          setSquadLoadedTeamId(selectedTeamId);
        } else {
          setSquadPlayers([]);
        }
        if (data?.remainingQuota !== undefined && data?.remainingQuota !== null) {
          setRemainingQuota(Number(data.remainingQuota));
        }
      })
      .catch(() => {
        if (!cancelled) setSquadPlayers([]);
      })
      .finally(() => {
        if (!cancelled) setSquadLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedTeamId, teamModalSection, squadLoadedTeamId, squadPlayers.length]);

  useEffect(() => {
    if (!authChecked || !canViewPage || !hasLiveMatch) return;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const trNow = new Date(Date.now() + 3 * 3600_000);
      const h = trNow.getUTCHours();
      const m = trNow.getUTCMinutes();
      if (h >= 2 && (h < 12 || (h === 12 && m < 59))) return;
      fetchLeagueSeason(selectedLeagueId, false, false);
    }, 90_000);
    return () => clearInterval(timer);
  }, [authChecked, canViewPage, selectedLeagueId, hasLiveMatch]);

  useEffect(() => {
    if (!activeMatchId) {
      setMatchDetail(null);
      return;
    }

    const targetFix = fixtures.find((f) => f.id === activeMatchId);
    const stParam = targetFix?.statusShort || '';
    const isTargetLive = targetFix ? LIVE_SET.has(targetFix.statusShort) : false;

    let cancelled = false;
    const loadDetail = async (showSpinner: boolean) => {
      if (showSpinner) setMatchDetailLoading(true);
      try {
        const res = await fetch(
          `/api/lig-tablosu?fixtureId=${activeMatchId}&status=${encodeURIComponent(stParam)}`
        );
        const data = await res.json();
        if (!cancelled && !data?.error) {
          setMatchDetail({
            ...data,
            homeTeam: {
              ...data.homeTeam,
              logo: resolveTeamLogo(data.homeTeam?.name, data.homeTeam?.logo)
            },
            awayTeam: {
              ...data.awayTeam,
              logo: resolveTeamLogo(data.awayTeam?.name, data.awayTeam?.logo)
            }
          });
          if (data.remainingQuota !== undefined && data.remainingQuota !== null) {
            setRemainingQuota(Number(data.remainingQuota));
          }
        }
      } catch {}
      if (!cancelled && showSpinner) setMatchDetailLoading(false);
    };

    loadDetail(true);
    const detailTimer = isTargetLive ? setInterval(() => loadDetail(false), 60_000) : null;

    return () => {
      cancelled = true;
      if (detailTimer) clearInterval(detailTimer);
    };
  }, [activeMatchId, fixtures]);

  // HER TAKIMIN "SONRAKİ" RAKİBİNİ 0 EK KONTÖRLE FİKSTÜRDEN BULUR
  const nextOpponentByTeam = useMemo(() => {
    const map = new Map<
      number,
      { fixture: SeasonFixture; oppName: string; oppLogo: string; isHome: boolean }
    >();
    const nowCutoff = Date.now() - 4 * 3600_000;

    fixtures.forEach((f) => {
      if (FINISHED_SET.has(f.statusShort) || LIVE_SET.has(f.statusShort)) return;
      if (f.statusShort === 'PST' || f.statusShort === 'CANC') return;
      if (f.timestamp > 0 && f.timestamp < nowCutoff) return;

      if (f.homeId && !map.has(f.homeId)) {
        map.set(f.homeId, {
          fixture: f,
          oppName: f.awayName,
          oppLogo: f.awayLogo,
          isHome: true
        });
      }
      if (f.awayId && !map.has(f.awayId)) {
        map.set(f.awayId, {
          fixture: f,
          oppName: f.homeName,
          oppLogo: f.homeLogo,
          isHome: false
        });
      }
    });

    return map;
  }, [fixtures]);

  // CANLI PUAN VE FOTMOB SKOR HAPI HESAPLAYICI
  const computedGroups = useMemo(() => {
    const liveByTeam = new Map<
      number,
      {
        fixture: SeasonFixture;
        gf: number;
        ga: number;
        isHome: boolean;
        scoreText: string;
        state: 'WIN' | 'DRAW' | 'LOSE';
      }
    >();

    fixtures.forEach((f) => {
      if (!LIVE_SET.has(f.statusShort)) return;
      const hg = Number(f.homeGoals ?? 0);
      const ag = Number(f.awayGoals ?? 0);
      const scoreText = `${hg}-${ag}`;

      liveByTeam.set(f.homeId, {
        fixture: f,
        gf: hg,
        ga: ag,
        isHome: true,
        scoreText,
        state: hg > ag ? 'WIN' : hg < ag ? 'LOSE' : 'DRAW'
      });
      liveByTeam.set(f.awayId, {
        fixture: f,
        gf: ag,
        ga: hg,
        isHome: false,
        scoreText,
        state: ag > hg ? 'WIN' : ag < hg ? 'LOSE' : 'DRAW'
      });
    });

    return standingsGroups.map((grp) => {
      const rows = grp.rows.map((r) => {
        const teamFinished = fixtures.filter(
          (f) => FINISHED_SET.has(f.statusShort) && (f.homeId === r.teamId || f.awayId === r.teamId)
        );

        let basePlayed = r.played;
        let baseW = r.win;
        let baseD = r.draw;
        let baseL = r.lose;
        let baseGF = r.goalsFor;
        let baseGA = r.goalsAgainst;

        if (tableScope === 'HOME') {
          basePlayed = r.homeStats.played;
          baseW = r.homeStats.win;
          baseD = r.homeStats.draw;
          baseL = r.homeStats.lose;
          baseGF = r.homeStats.goalsFor;
          baseGA = r.homeStats.goalsAgainst;
        } else if (tableScope === 'AWAY') {
          basePlayed = r.awayStats.played;
          baseW = r.awayStats.win;
          baseD = r.awayStats.draw;
          baseL = r.awayStats.lose;
          baseGF = r.awayStats.goalsFor;
          baseGA = r.awayStats.goalsAgainst;
        }

        const recent5 = teamFinished.slice(-5).map((m) => {
          const isH = m.homeId === r.teamId;
          const gf = Number(isH ? m.homeGoals ?? 0 : m.awayGoals ?? 0);
          const ga = Number(isH ? m.awayGoals ?? 0 : m.homeGoals ?? 0);
          return gf > ga ? 'W' : gf === ga ? 'D' : 'L';
        });

        const liveInfo = liveByTeam.get(r.teamId);
        const applyLive =
          liveInfo &&
          (tableScope === 'ALL' ||
            (tableScope === 'HOME' && liveInfo.isHome) ||
            (tableScope === 'AWAY' && !liveInfo.isHome));

        let played = basePlayed;
        let win = baseW;
        let draw = baseD;
        let lose = baseL;
        let gf = baseGF;
        let ga = baseGA;

        if (applyLive && liveInfo) {
          played += 1;
          gf += liveInfo.gf;
          ga += liveInfo.ga;
          if (liveInfo.gf > liveInfo.ga) win += 1;
          else if (liveInfo.gf === liveInfo.ga) draw += 1;
          else lose += 1;
        }

        const gd = gf - ga;
        const pts = tableScope === 'ALL' && !applyLive ? r.points : win * 3 + draw;

        return {
          ...r,
          officialRank: r.rank,
          played,
          win,
          draw,
          lose,
          goalsFor: gf,
          goalsAgainst: ga,
          goalDiff: gd,
          points: pts,
          recentForm: recent5.length > 0 ? recent5 : (r.form || '').split('').slice(-5),
          liveMatch: applyLive ? liveInfo : null,
          nextMatch: nextOpponentByTeam.get(r.teamId) || null
        };
      });

      rows.sort(
        (a, b) =>
          b.points - a.points ||
          b.goalDiff - a.goalDiff ||
          b.goalsFor - a.goalsFor ||
          a.officialRank - b.officialRank
      );

      return {
        ...grp,
        rows: rows.map((item, idx) => ({
          ...item,
          displayRank: idx + 1
        }))
      };
    });
  }, [standingsGroups, fixtures, tableScope, nextOpponentByTeam]);

  const activeGroupObj =
    computedGroups.find((g) => g.groupKey === selectedGroupKey) || computedGroups[0] || null;
  const activeStandingsRows = activeGroupObj ? activeGroupObj.rows : [];
  const allTeamsFlat = useMemo(() => computedGroups.flatMap((g) => g.rows), [computedGroups]);

  const currentRoundIndex = useMemo(() => {
    const idx = rounds.findIndex((r) => r.key === selectedRoundKey);
    return idx >= 0 ? idx : 0;
  }, [rounds, selectedRoundKey]);

  const effectiveRoundKey = rounds[currentRoundIndex]?.key || selectedRoundKey;
  const effectiveRoundLabel = rounds[currentRoundIndex]?.label || '';

  const roundFixtures = useMemo(
    () => fixtures.filter((f) => f.roundKey === effectiveRoundKey),
    [fixtures, effectiveRoundKey]
  );

  // SAĞ ÜST STADYUM & HAKEM KARTI İÇİN AKTİF MAÇ (ÖNCE CANLI MAÇ, YOKSA HAFTANIN SEÇİLİ MAÇI)
  const spotlightFixture = useMemo(() => {
    if (spotlightFixtureId) {
      const picked = fixtures.find((f) => f.id === spotlightFixtureId);
      if (picked) return picked;
    }
    const liveInRound = roundFixtures.find((f) => LIVE_SET.has(f.statusShort));
    if (liveInRound) return liveInRound;
    const anyLive = fixtures.find((f) => LIVE_SET.has(f.statusShort));
    if (anyLive) return anyLive;
    const withVenueOrRef = roundFixtures.find((f) => f.venueName || f.referee);
    return withVenueOrRef || roundFixtures[0] || null;
  }, [spotlightFixtureId, fixtures, roundFixtures]);

  const leagueAnalytics = useMemo(() => {
    const completed = fixtures.filter((f) => FINISHED_SET.has(f.statusShort));
    const playedCount = completed.length;
    let totalGoals = 0;
    let homeWins = 0;
    let draws = 0;
    let awayWins = 0;

    completed.forEach((m) => {
      const hg = Number(m.homeGoals ?? 0);
      const ag = Number(m.awayGoals ?? 0);
      totalGoals += hg + ag;
      if (hg > ag) homeWins += 1;
      else if (hg === ag) draws += 1;
      else awayWins += 1;
    });

    const avgGoals = playedCount > 0 ? (totalGoals / playedCount).toFixed(2) : '0.00';
    const homeWinPct = playedCount > 0 ? Math.round((homeWins / playedCount) * 100) : 0;
    const drawPct = playedCount > 0 ? Math.round((draws / playedCount) * 100) : 0;
    const awayWinPct = playedCount > 0 ? Math.round((awayWins / playedCount) * 100) : 0;

    const uniqueByTeam = new Map<number, (typeof allTeamsFlat)[0]>();
    allTeamsFlat.forEach((t) => {
      if (!uniqueByTeam.has(t.teamId)) uniqueByTeam.set(t.teamId, t);
    });
    const uniqueTeams = Array.from(uniqueByTeam.values());

    return {
      totalScheduled: fixtures.length,
      playedCount,
      totalGoals,
      avgGoals,
      homeWinPct,
      drawPct,
      awayWinPct,
      bestAttack: [...uniqueTeams].sort((a, b) => b.goalsFor - a.goalsFor).slice(0, 6),
      bestDefense: [...uniqueTeams]
        .filter((t) => t.played > 0)
        .sort((a, b) => a.goalsAgainst - b.goalsAgainst)
        .slice(0, 6)
    };
  }, [fixtures, allTeamsFlat]);

  const openTeamModal = (teamId: number, initialSection: 'FIXTURES' | 'SQUAD' = 'FIXTURES') => {
    if (!teamId) return;
    if (teamId !== squadLoadedTeamId) setSquadPlayers([]);
    setTeamFilterMode('ALL');
    setTeamModalSection(initialSection);
    setSelectedTeamId(teamId);
  };

  const selectedTeamInfo = useMemo(() => {
    if (!selectedTeamId) return null;
    const rowFromTable = allTeamsFlat.find((r) => r.teamId === selectedTeamId) || null;
    const allTeamMatches = fixtures
      .filter((f) => f.homeId === selectedTeamId || f.awayId === selectedTeamId)
      .sort((a, b) => a.timestamp - b.timestamp);

    let fallbackName = rowFromTable?.teamName || '';
    let fallbackLogo = rowFromTable?.teamLogo || '';
    if (!fallbackName && allTeamMatches.length > 0) {
      const m0 = allTeamMatches[0];
      fallbackName = m0.homeId === selectedTeamId ? m0.homeName : m0.awayName;
      fallbackLogo = m0.homeId === selectedTeamId ? m0.homeLogo : m0.awayLogo;
    }

    return {
      teamId: selectedTeamId,
      teamName: fallbackName || 'Kulüp',
      teamLogo: fallbackLogo,
      row: rowFromTable,
      allTeamMatches,
      playedMatches: allTeamMatches.filter(
        (f) => FINISHED_SET.has(f.statusShort) || LIVE_SET.has(f.statusShort)
      ),
      upcomingMatches: allTeamMatches.filter(
        (f) => !FINISHED_SET.has(f.statusShort) && !LIVE_SET.has(f.statusShort)
      )
    };
  }, [selectedTeamId, allTeamsFlat, fixtures]);

  const activeMenuObj =
    LEAGUES_MENU.find((m) => m.menuKey === selectedMenuKey) || LEAGUES_MENU[0];

  const visibleMenuItems = useMemo(
    () =>
      categoryFilter === 'ALL'
        ? LEAGUES_MENU
        : LEAGUES_MENU.filter((m) => m.group === categoryFilter),
    [categoryFilter]
  );

  // TEMA RENK SÖZLÜĞÜ (GRİ + E-KİTAP BEYAZ/SİYAH + E-KİTAP SİYAH/BEYAZ — TÜM LOGOLAR VE FOTOĞRAFLAR GERÇEK RENKLİ)
  const isEbook = visualMode !== 'fotmob';
  const isLight = visualMode === 'ebook-light';
  const displayLeagueTitle = getDisplayLeagueTitle(selectedLeagueId, leagueTitle);
  const leagueLogoStyle = getLeagueLogoFilterStyle(selectedLeagueId, isLight);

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
        logoFilter: '',
        winBadge: 'bg-[#00985f] text-white',
        drawBadge: 'bg-[#6b7280] text-white',
        loseBadge: 'bg-[#d9383a] text-white',
        liveText: 'text-[#008f58] font-bold',
        ptsHeadBg: 'bg-[#e8e7e0] text-[#111111]',
        ptsCellBg: 'bg-[#f0efe9] text-[#000000]'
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
        logoFilter: '',
        winBadge: 'bg-[#00985f] text-white',
        drawBadge: 'bg-[#55585e] text-white',
        loseBadge: 'bg-[#d9383a] text-white',
        liveText: 'text-[#00c47c] font-bold',
        ptsHeadBg: 'bg-[#1d1d1d] text-[#ffffff]',
        ptsCellBg: 'bg-[#171717] text-[#ffffff]'
      }
    : {
        pageBg: 'bg-[#0f0f0f] text-[#f1f1f1]',
        cardBg: 'bg-[#1c1c1c] border-[#2b2b2b]',
        subBg: 'bg-[#252525]',
        divider: 'divide-[#262626] border-[#2b2b2b]',
        rowHover: 'hover:bg-[#252525]',
        muted: 'text-[#9e9e9e]',
        pillActive: 'bg-[#ffffff] text-[#0f0f0f] border-[#ffffff]',
        pillIdle: 'bg-[#1c1c1c] text-[#b8b8b8] border-[#2e2e2e] hover:bg-[#262626] hover:text-white',
        logoFilter: '',
        winBadge: 'bg-[#00985f] text-white',
        drawBadge: 'bg-[#55585e] text-white',
        loseBadge: 'bg-[#d9383a] text-white',
        liveText: 'text-[#00c47c] font-bold',
        ptsHeadBg: 'bg-[#272727] text-[#ffffff]',
        ptsCellBg: 'bg-[#242424] text-[#ffffff]'
      };

  const totalTeamsCount = activeStandingsRows.length || 18;

  // Alt açıklama (Legend) listesini tablodaki aktif bölgelerden tekilleştirerek çıkar
  const activeLegendItems = useMemo(() => {
    const seen = new Map<string, string>();
    activeStandingsRows.forEach((r) => {
      const z = resolveFotmobZone(
        r.description,
        r.displayRank,
        totalTeamsCount,
        selectedLeagueId,
        isEbook
      );
      if (z.label && z.barColor && !seen.has(z.label)) {
        seen.set(z.label, z.barColor);
      }
    });
    return Array.from(seen.entries()).map(([label, color]) => ({ label, color }));
  }, [activeStandingsRows, totalTeamsCount, selectedLeagueId, isEbook]);

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#0f0f0f] text-[#9e9e9e] flex items-center justify-center p-6 text-sm">
        Yükleniyor...
      </div>
    );
  }

  if (!canViewPage) {
    return (
      <div className="min-h-screen bg-[#0f0f0f] text-[#f1f1f1] flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full rounded-2xl border border-[#2b2b2b] bg-[#1c1c1c] p-6">
          <h1 className="text-base font-bold">Ligler Merkezi (Özel Test)</h1>
          <p className="mt-2 text-xs text-[#9e9e9e] leading-relaxed">
            Bu sayfa şu an yalnızca Önder Aslan oturumuna açıktır.
          </p>
          <Link
            href="/"
            className="mt-5 inline-block px-4 py-2 rounded-full bg-white text-black text-xs font-semibold"
          >
            ← Canlı Ekrana Dön
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={`etml-ligler-crest-guard min-h-screen ${ui.pageBg} px-1.5 sm:px-6 py-3.5 pb-20 font-sans transition-colors`}>
      {!isLight && (
        <style
          dangerouslySetInnerHTML={{
            __html: `
              .etml-ligler-crest-guard img:not(.rounded-full) {
                filter: drop-shadow(0 0 1.15px rgba(255, 255, 255, 0.45));
              }
            `
          }}
        />
      )}
      <div className="max-w-[1260px] mx-auto flex flex-col gap-3">
        {/* ÜST KOMUTA VE AÇILIR-KAPANIR AKORDİYON LİG PENCERESİ (SAĞA SÜRÜKLEME YOK) */}
        <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
          <div className="px-2.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* AKTİF LİG & AKORDİYON AÇMA/KAPATMA BUTONU */}
              <button
                type="button"
                onClick={() => setIsLeagueAccordionOpen((prev) => !prev)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border flex items-center gap-2 cursor-pointer transition-colors ${
                  isLeagueAccordionOpen ? ui.pillActive : ui.subBg
                }`}
              >
                {leagueLogo && (
                  <img
                    src={leagueLogo}
                    alt=""
                    style={leagueLogoStyle}
                    className="w-4 h-4 object-contain shrink-0"
                  />
                )}
                <span>{displayLeagueTitle}</span>
                <span className="text-[10px] opacity-80">
                  {isLeagueAccordionOpen ? '▲ Kapat' : '▼ Lig Seç'}
                </span>
              </button>

              {/* BÖLGE FİLTRELERİ: TIKLANDIĞINDA AKORDİYON PENCEREYİ AÇAR */}
              {CATEGORY_TABS.map((ct) => {
                const isCatSelected = categoryFilter === ct.key && isLeagueAccordionOpen;
                return (
                  <button
                    key={ct.key}
                    type="button"
                    onClick={() => {
                      if (isLeagueAccordionOpen && categoryFilter === ct.key) {
                        setIsLeagueAccordionOpen(false);
                      } else {
                        setCategoryFilter(ct.key);
                        setIsLeagueAccordionOpen(true);
                      }
                    }}
                    className={`px-2.5 sm:px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      isCatSelected ? ui.pillActive : ui.pillIdle
                    }`}
                  >
                    {ct.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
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
                    onClick={() => changeVisualMode(m.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                      visualMode === m.id ? ui.pillActive : ui.muted
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={refreshing}
                onClick={() => {
                  fetchLeagueSeason(selectedLeagueId, false, true);
                  if (mainViewTab === 'PLAYERS') fetchLeaguePlayers(selectedLeagueId, true);
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${ui.pillIdle}`}
              >
                {refreshing ? '...' : `Yenile ${lastUpdatedText ? `(${lastUpdatedText})` : ''}`}
              </button>

              <Link
                href="/"
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${ui.pillIdle}`}
              >
                ← ETML
              </Link>
            </div>
          </div>

          {/* AÇILIR-KAPANIR AKORDİYON LİG IZGARASI (TÜM LİGLER ALT ALTA TEK PENCEREDE) */}
          {isLeagueAccordionOpen && (
            <div className={`px-3 sm:px-4 py-3 border-t ${ui.divider} ${ui.subBg}`}>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
                {visibleMenuItems.map((item) => {
                  const isActive = item.menuKey === selectedMenuKey;
                  return (
                    <button
                      key={item.menuKey}
                      type="button"
                      onClick={() => {
                        setSelectedMenuKey(item.menuKey);
                        setSelectedLeagueId(item.defaultApiId);
                        if (!item.subLeagues) {
                          setIsLeagueAccordionOpen(false);
                        }
                      }}
                      className={`px-3 py-2 rounded-xl text-left border transition-all cursor-pointer flex flex-col justify-center ${
                        isActive ? ui.pillActive : `${ui.cardBg} ${ui.rowHover}`
                      }`}
                    >
                      <span className="text-xs font-bold leading-snug">{item.name}</span>
                      <span className={`text-[10px] mt-0.5 ${isActive ? 'opacity-75' : ui.muted}`}>
                        {item.country}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* NESİNE 3. LİG SEÇİLİYKEN ALT GRUP SEÇİCİSİ */}
          {activeMenuObj.subLeagues && (
            <div className={`px-3 sm:px-4 py-2 border-t ${ui.divider} flex flex-wrap items-center gap-1.5`}>
              {activeMenuObj.subLeagues.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    setSelectedLeagueId(sub.id);
                    setIsLeagueAccordionOpen(false);
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                    selectedLeagueId === sub.id ? ui.pillActive : ui.pillIdle
                  }`}
                >
                  Nesine 3. Lig {sub.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className={`rounded-2xl border ${ui.cardBg} p-12 text-center text-xs ${ui.muted}`}>
            {activeMenuObj.name} tablosu yükleniyor...
          </div>
        ) : errorMsg ? (
          <div className={`rounded-2xl border ${ui.cardBg} p-6 text-center text-xs`}>
            Hata: {errorMsg}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* SOL PANEL: S25 FE TAM EKRAN SIĞMALI PUAN TABLOSU */}
            <div className={`lg:col-span-8 xl:col-span-9 rounded-2xl border ${ui.cardBg} overflow-hidden`}>
              {/* ÜST LİG BAŞLIĞI VE ALT SEKMELER (TABLO • MAÇLAR • FUTBOLCULAR • İSTATİSTİKLER) */}
              <div className={`px-3 sm:px-5 py-3 border-b ${ui.divider} flex flex-wrap items-center justify-between gap-2`}>
                <div className="flex items-center gap-2">
                  {leagueLogo && (
                    <img
                      src={leagueLogo}
                      alt={displayLeagueTitle}
                      style={leagueLogoStyle}
                      className="w-5 h-5 sm:w-6 sm:h-6 object-contain shrink-0"
                    />
                  )}
                  <h1 className="text-sm sm:text-[15px] font-bold tracking-tight">
                    {displayLeagueTitle}
                  </h1>
                </div>

                <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {(
                    [
                      { key: 'STANDINGS', label: 'Tablo' },
                      { key: 'MATCHES', label: 'Maçlar' },
                      { key: 'PLAYERS', label: 'Futbolcular' },
                      { key: 'LEAGUE_STATS', label: 'İstatistikler' }
                    ] as const
                  ).map((vt) => (
                    <button
                      key={vt.key}
                      type="button"
                      onClick={() => setMainViewTab(vt.key)}
                      className={`shrink-0 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold border cursor-pointer transition-colors ${
                        mainViewTab === vt.key ? ui.pillActive : ui.pillIdle
                      }`}
                    >
                      {vt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* SEKME 1: DEPORTIVO LA CORUNA HİZALI VE BİR TIK KALINLAŞTIRILMIŞ PUAN TABLOSU */}
              {mainViewTab === 'STANDINGS' && (
                <>
                  <div className={`px-3 sm:px-5 py-2 border-b ${ui.divider} flex flex-wrap items-center justify-between gap-2`}>
                    <div className="flex items-center gap-1">
                      {(
                        [
                          { key: 'ALL', label: 'Tümü' },
                          { key: 'HOME', label: 'İç Saha' },
                          { key: 'AWAY', label: 'Deplasman' }
                        ] as const
                      ).map((sc) => (
                        <button
                          key={sc.key}
                          type="button"
                          onClick={() => setTableScope(sc.key)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                            tableScope === sc.key ? ui.subBg : ui.muted
                          }`}
                        >
                          {sc.label}
                        </button>
                      ))}
                    </div>

                    {computedGroups.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1">
                        {computedGroups.map((grp) => (
                          <button
                            key={grp.groupKey}
                            type="button"
                            onClick={() => setSelectedGroupKey(grp.groupKey)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                              activeGroupObj?.groupKey === grp.groupKey ? ui.pillActive : ui.pillIdle
                            }`}
                          >
                            {grp.groupName}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {activeStandingsRows.length === 0 ? (
                    <div className={`p-10 text-center text-xs ${ui.muted}`}>
                      Bu turnuva aşaması için lig puan tablosu bulunmuyor.
                    </div>
                  ) : (
                    <div className="w-full">
                      <table className="w-full table-fixed sm:table-auto text-left border-collapse tabular-nums">
                        <thead>
                          <tr className={`border-b ${ui.divider} text-[10.5px] sm:text-[11px] font-semibold ${ui.muted}`}>
                            <th className="py-2 pl-2 pr-0.5 sm:pl-3.5 sm:pr-1.5 w-[21px] sm:w-8 text-center">
                              #
                            </th>
                            <th className="py-2 pl-1 pr-0.5 sm:px-2 w-auto">Takım</th>
                            <th className="py-2 px-0.5 sm:px-1.5 text-center w-[23px] sm:w-8">O</th>
                            <th className="py-2 px-0.5 sm:px-1.5 text-center w-[21px] sm:w-8">G</th>
                            <th className="py-2 px-0.5 sm:px-1.5 text-center w-[21px] sm:w-8">B</th>
                            <th className="py-2 px-0.5 sm:px-1.5 text-center w-[21px] sm:w-8">M</th>
                            <th className="py-2 px-0.5 sm:px-1.5 text-center w-[23px] sm:w-8">A</th>
                            <th className="py-2 px-0.5 sm:px-1.5 text-center w-[23px] sm:w-8">Y</th>
                            <th className="py-2 px-0.5 sm:px-1.5 text-center w-[29px] sm:w-9">AV</th>
                            <th className={`py-2 px-1 sm:px-2 text-center w-[30px] sm:w-11 font-bold ${ui.ptsHeadBg}`}>
                              <span className="sm:hidden">P</span>
                              <span className="hidden sm:inline">PUAN</span>
                            </th>
                            <th className="py-2 px-2 text-left w-[136px] hidden md:table-cell">
                              Form
                            </th>
                            <th className="py-2 pl-1.5 pr-3.5 text-center w-12 hidden md:table-cell">
                              Sonraki
                            </th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${ui.divider} text-[12px] sm:text-[13px]`}>
                          {activeStandingsRows.map((row) => {
                            const zone = resolveFotmobZone(
                              row.description,
                              row.displayRank,
                              totalTeamsCount,
                              selectedLeagueId,
                              isEbook
                            );

                            const livePillCls =
                              row.liveMatch?.state === 'WIN'
                                ? ui.winBadge
                                : row.liveMatch?.state === 'LOSE'
                                ? ui.loseBadge
                                : ui.drawBadge;

                            return (
                              <tr
                                key={row.teamId}
                                onClick={() => openTeamModal(row.teamId, 'FIXTURES')}
                                className={`${ui.rowHover} cursor-pointer transition-colors`}
                              >
                                {/* SOL AVRUPA / DÜŞME RENK ÇİZGİSİ + SIRA NO (BİR TIK KALIN) */}
                                <td className="py-2 pl-2 pr-0.5 sm:py-2.5 sm:pl-3 sm:pr-1.5 text-center relative font-semibold">
                                  {zone.barColor && (
                                    <span
                                      style={{ backgroundColor: zone.barColor }}
                                      className="absolute left-0 top-1 bottom-1 w-[3.5px] rounded-r"
                                    />
                                  )}
                                  <span>{row.displayRank}</span>
                                </td>

                                {/* KULÜP ARMASI + BİR TIK KALIN TAM TAKIM ADI + DEPORTIVO HİZALI CANLI SKOR */}
                                <td className="py-1.5 pl-1 pr-0.5 sm:py-2.5 sm:px-2">
                                  <div className="flex items-center justify-between gap-1 sm:gap-2">
                                    <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                                      {row.teamLogo && (
                                        <img
                                          src={row.teamLogo}
                                          alt={row.teamName}
                                          className="w-[18px] h-[18px] sm:w-[20px] sm:h-[20px] object-contain shrink-0"
                                          loading="lazy"
                                        />
                                      )}
                                      <span className="font-semibold tracking-[-0.01em] leading-[1.15] whitespace-normal break-words">
                                        {row.teamName}
                                      </span>
                                    </div>

                                    {row.liveMatch && (
                                      <span
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSpotlightFixtureId(row.liveMatch!.fixture.id);
                                          setMatchModalTab('EVENTS');
                                          setActiveMatchId(row.liveMatch!.fixture.id);
                                        }}
                                        className={`shrink-0 px-1 sm:px-2 py-[2px] rounded-[4px] text-[10px] sm:text-[11px] font-bold leading-none ${livePillCls}`}
                                        title="Canlı maç detayını aç"
                                      >
                                        {row.liveMatch.scoreText}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                <td className="py-2 px-0.5 sm:py-2.5 sm:px-1.5 text-center font-medium">
                                  {row.played}
                                </td>
                                <td className="py-2 px-0.5 sm:py-2.5 sm:px-1.5 text-center font-medium">
                                  {row.win}
                                </td>
                                <td className="py-2 px-0.5 sm:py-2.5 sm:px-1.5 text-center font-medium">
                                  {row.draw}
                                </td>
                                <td className="py-2 px-0.5 sm:py-2.5 sm:px-1.5 text-center font-medium">
                                  {row.lose}
                                </td>
                                <td className={`py-2 px-0.5 sm:py-2.5 sm:px-1.5 text-center font-medium ${ui.muted}`}>
                                  {row.goalsFor}
                                </td>
                                <td className={`py-2 px-0.5 sm:py-2.5 sm:px-1.5 text-center font-medium ${ui.muted}`}>
                                  {row.goalsAgainst}
                                </td>
                                <td className="py-2 px-0.5 sm:py-2.5 sm:px-1.5 text-center font-semibold">
                                  {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                                </td>

                                {/* HAFİF VURGULU PUAN SÜTUNU */}
                                <td className={`py-2 px-1 sm:py-2.5 sm:px-2 text-center font-extrabold ${ui.ptsCellBg}`}>
                                  {row.points}
                                </td>

                                {/* 5'Lİ FORM KUTULARI */}
                                <td className="py-2.5 px-2 hidden md:table-cell">
                                  <div className="flex items-center gap-1.5">
                                    {row.recentForm.map((ch, i) => {
                                      const isLatest = i === row.recentForm.length - 1;
                                      const cls =
                                        ch === 'W'
                                          ? ui.winBadge
                                          : ch === 'D'
                                          ? ui.drawBadge
                                          : ui.loseBadge;
                                      return (
                                        <div key={i} className="flex flex-col items-center">
                                          <span
                                            className={`w-[21px] h-[21px] rounded-[5px] text-[11px] font-bold flex items-center justify-center ${cls}`}
                                          >
                                            {ch === 'W' ? 'G' : ch === 'D' ? 'B' : 'M'}
                                          </span>
                                          {isLatest && (
                                            <span className="w-3 h-[2px] bg-current opacity-60 mt-0.5 rounded-full" />
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </td>

                                {/* SONRAKİ RAKİP LOGOSU */}
                                <td className="py-2.5 pl-1.5 pr-3.5 text-center hidden md:table-cell">
                                  {row.nextMatch ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSpotlightFixtureId(row.nextMatch!.fixture.id);
                                        setMatchModalTab('EVENTS');
                                        setActiveMatchId(row.nextMatch!.fixture.id);
                                      }}
                                      title={`Sonraki: ${
                                        row.nextMatch.isHome ? '(İç)' : '(Dep)'
                                      } ${row.nextMatch.oppName} • ${
                                        getTrDayBarInfo(row.nextMatch.fixture.date).label
                                      } ${formatTrDateTime(row.nextMatch.fixture.date).timeText}`}
                                      className="inline-flex items-center justify-center w-6 h-6 rounded hover:opacity-80 cursor-pointer"
                                    >
                                      {row.nextMatch.oppLogo ? (
                                        <img
                                          src={row.nextMatch.oppLogo}
                                          alt={row.nextMatch.oppName}
                                          className="w-[20px] h-[20px] object-contain"
                                          loading="lazy"
                                        />
                                      ) : (
                                        <span className={`text-[10px] ${ui.muted}`}>-</span>
                                      )}
                                    </button>
                                  ) : (
                                    <span className={`text-[11px] ${ui.muted}`}>-</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* ALT RENKLİ AVRUPA VE KÜME DÜŞME AÇIKLAMASI */}
                  {activeLegendItems.length > 0 && (
                    <div className={`px-3 sm:px-5 py-2.5 border-t ${ui.divider} flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[10.5px] sm:text-[11px] ${ui.muted}`}>
                      {activeLegendItems.map((lg) => (
                        <span key={lg.label} className="inline-flex items-center gap-1.5">
                          <span
                            style={{ backgroundColor: lg.color }}
                            className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                          />
                          <span>{lg.label}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* SEKME 1B: FOTMOB TAM GENİŞLİK "MAÇLAR" GÖRÜNÜMÜ (GÜN ÇUBUKLU) */}
              {mainViewTab === 'MATCHES' && (
                <div className="p-3 sm:p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (currentRoundIndex > 0) {
                          setSelectedRoundKey(rounds[currentRoundIndex - 1].key);
                        }
                      }}
                      disabled={currentRoundIndex <= 0}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border disabled:opacity-35 cursor-pointer ${ui.pillIdle}`}
                    >
                      ◀ Önceki
                    </button>

                    <select
                      value={effectiveRoundKey}
                      onChange={(e) => setSelectedRoundKey(e.target.value)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold outline-none border cursor-pointer ${ui.cardBg}`}
                    >
                      {rounds.map((rd) => (
                        <option key={rd.key} value={rd.key} className="bg-[#1c1c1c] text-white">
                          {rd.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        if (currentRoundIndex < rounds.length - 1) {
                          setSelectedRoundKey(rounds[currentRoundIndex + 1].key);
                        }
                      }}
                      disabled={currentRoundIndex >= rounds.length - 1}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border disabled:opacity-35 cursor-pointer ${ui.pillIdle}`}
                    >
                      Sonraki ▶
                    </button>
                  </div>

                  {roundFixtures.length === 0 ? (
                    <div className={`py-10 text-center text-xs ${ui.muted}`}>
                      Bu haftaya ait maç bulunamadı.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {groupFixturesByTrDay(roundFixtures).map((grp) => (
                        <div key={grp.dayKey} className="flex flex-col">
                          {/* FOTMOB STİLİ GÜN ÇUBUĞU (11 Aralık Cuma / 13 Aralık Pazar / Bugün) */}
                          <div className={`px-3.5 py-2 rounded-lg ${ui.subBg} text-xs font-semibold tracking-tight`}>
                            {grp.label}
                          </div>

                          <div className={`divide-y ${ui.divider}`}>
                            {grp.matches.map((m) => {
                              const st = getStatusDisplay(m);
                              const hasScore = st.isLive || st.isFin;

                              return (
                                <div
                                  key={m.id}
                                  onClick={() => {
                                    setSpotlightFixtureId(m.id);
                                    setMatchModalTab('EVENTS');
                                    setActiveMatchId(m.id);
                                  }}
                                  className={`py-3 px-2 sm:px-3 flex items-center cursor-pointer transition-colors ${ui.rowHover}`}
                                >
                                  <div className="w-9 sm:w-12 shrink-0 text-left">
                                    {st.isLive ? (
                                      <span className={`text-[11px] ${ui.liveText}`}>{st.text}&apos;</span>
                                    ) : st.isFin ? (
                                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${ui.subBg} ${ui.muted}`}>
                                        MS
                                      </span>
                                    ) : null}
                                  </div>

                                  <div className="flex-1 flex items-center justify-center gap-2 sm:gap-3 min-w-0">
                                    <div className="flex-1 flex items-center justify-end gap-2 min-w-0">
                                      <span className="text-[12.5px] sm:text-[13.5px] font-semibold text-right leading-tight">
                                        {m.homeName}
                                      </span>
                                      {m.homeLogo && (
                                        <img
                                          src={m.homeLogo}
                                          alt=""
                                          className="w-5 h-5 object-contain shrink-0"
                                          loading="lazy"
                                        />
                                      )}
                                    </div>

                                    <div className="w-12 sm:w-14 text-center shrink-0 tabular-nums">
                                      {hasScore ? (
                                        <span className="text-[13px] sm:text-sm font-bold">
                                          {m.homeGoals ?? 0} - {m.awayGoals ?? 0}
                                        </span>
                                      ) : (
                                        <span className={`text-xs font-semibold ${ui.muted}`}>
                                          {st.text}
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex-1 flex items-center justify-start gap-2 min-w-0">
                                      {m.awayLogo && (
                                        <img
                                          src={m.awayLogo}
                                          alt=""
                                          className="w-5 h-5 object-contain shrink-0"
                                          loading="lazy"
                                        />
                                      )}
                                      <span className="text-[12.5px] sm:text-[13.5px] font-semibold text-left leading-tight">
                                        {m.awayName}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="w-9 sm:w-12 shrink-0" />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* SEKME 2: FUTBOLCULAR (GOL / ASİST / G+A / KART KRALLIĞI) */}
              {mainViewTab === 'PLAYERS' && (
                <div className="p-4 flex flex-col gap-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { key: 'GOALS', label: 'Gol Krallığı' },
                        { key: 'ASSISTS', label: 'Asist Krallığı' },
                        { key: 'CONTRIB', label: 'Gol + Asist' },
                        { key: 'CARDS', label: 'Kartlar' }
                      ] as const
                    ).map((pt) => (
                      <button
                        key={pt.key}
                        type="button"
                        onClick={() => setPlayerLeaderTab(pt.key)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                          playerLeaderTab === pt.key ? ui.pillActive : ui.pillIdle
                        }`}
                      >
                        {pt.label}
                      </button>
                    ))}
                  </div>

                  {playersLoading ? (
                    <div className={`py-10 text-center text-xs ${ui.muted}`}>
                      Futbolcu istatistikleri yükleniyor...
                    </div>
                  ) : playerLeaderTab !== 'CARDS' ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse tabular-nums text-[13px]">
                        <thead>
                          <tr className={`border-b ${ui.divider} text-[11px] font-semibold ${ui.muted}`}>
                            <th className="py-2 px-2 w-8 text-center">#</th>
                            <th className="py-2 px-2">Oyuncu</th>
                            <th className="py-2 px-2">Takım</th>
                            <th className="py-2 px-2 text-center">Maç</th>
                            <th className="py-2 px-2 text-center">Gol</th>
                            <th className="py-2 px-2 text-center">Asist</th>
                            <th className="py-2 px-2 text-center">G+A</th>
                            <th className="py-2 px-2 text-center hidden sm:table-cell">Reyting</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${ui.divider}`}>
                          {(playerLeaderTab === 'GOALS'
                            ? playerStats.topScorers
                            : playerLeaderTab === 'ASSISTS'
                            ? playerStats.topAssists
                            : playerStats.topContributions
                          ).map((p, idx) => (
                            <tr key={`${p.playerId}-${idx}`} className={ui.rowHover}>
                              <td className={`py-2.5 px-2 text-center ${ui.muted}`}>{idx + 1}</td>
                              <td className="py-2.5 px-2">
                                <div className="flex items-center gap-2.5">
                                  {p.playerPhoto && (
                                    <img
                                      src={p.playerPhoto}
                                      alt=""
                                      className={`w-8 h-8 rounded-full object-cover shrink-0 ${ui.logoFilter}`}
                                      loading="lazy"
                                    />
                                  )}
                                  <div>
                                    <div className="font-semibold">{p.playerName}</div>
                                    <div className={`text-[11px] ${ui.muted}`}>
                                      {p.nationality}
                                      {p.age ? ` • ${p.age}` : ''}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-2">
                                <button
                                  type="button"
                                  onClick={() => p.teamId && openTeamModal(p.teamId, 'SQUAD')}
                                  className="flex items-center gap-1.5 hover:underline cursor-pointer"
                                >
                                  {p.teamLogo && (
                                    <img
                                      src={p.teamLogo}
                                      alt=""
                                      className={`w-4 h-4 object-contain ${ui.logoFilter}`}
                                    />
                                  )}
                                  <span className="truncate max-w-[130px]">{p.teamName}</span>
                                </button>
                              </td>
                              <td className={`py-2.5 px-2 text-center ${ui.muted}`}>
                                {p.appearances}
                              </td>
                              <td className="py-2.5 px-2 text-center font-bold">{p.goals}</td>
                              <td className="py-2.5 px-2 text-center font-semibold">{p.assists}</td>
                              <td className="py-2.5 px-2 text-center font-bold">
                                {p.contributions}
                              </td>
                              <td className="py-2.5 px-2 text-center hidden sm:table-cell">
                                {p.rating || '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className={`rounded-xl border ${ui.cardBg} p-3`}>
                        <div className="text-xs font-bold mb-2">Sarı Kartlar</div>
                        <div className={`divide-y ${ui.divider} text-xs`}>
                          {playerStats.topYellowCards.slice(0, 10).map((p, idx) => (
                            <div key={idx} className="py-2 flex items-center justify-between">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className={`w-5 ${ui.muted}`}>{idx + 1}</span>
                                {p.playerPhoto && (
                                  <img
                                    src={p.playerPhoto}
                                    alt=""
                                    className={`w-6 h-6 rounded-full object-cover ${ui.logoFilter}`}
                                  />
                                )}
                                <span className="font-medium truncate">{p.playerName}</span>
                              </div>
                              <span className="font-bold tabular-nums">{p.yellowCards}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className={`rounded-xl border ${ui.cardBg} p-3`}>
                        <div className="text-xs font-bold mb-2">Kırmızı Kartlar</div>
                        <div className={`divide-y ${ui.divider} text-xs`}>
                          {playerStats.topRedCards.slice(0, 10).map((p, idx) => (
                            <div key={idx} className="py-2 flex items-center justify-between">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className={`w-5 ${ui.muted}`}>{idx + 1}</span>
                                {p.playerPhoto && (
                                  <img
                                    src={p.playerPhoto}
                                    alt=""
                                    className={`w-6 h-6 rounded-full object-cover ${ui.logoFilter}`}
                                  />
                                )}
                                <span className="font-medium truncate">{p.playerName}</span>
                              </div>
                              <span className="font-bold tabular-nums">{p.redCards}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* SEKME 3: LİG GENEL İSTATİSTİKLERİ */}
              {mainViewTab === 'LEAGUE_STATS' && (
                <div className="p-4 flex flex-col gap-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className={`rounded-xl p-3 ${ui.subBg}`}>
                      <div className={`text-[11px] ${ui.muted}`}>Oynanan Maç</div>
                      <div className="text-lg font-bold mt-0.5 tabular-nums">
                        {leagueAnalytics.playedCount} / {leagueAnalytics.totalScheduled}
                      </div>
                    </div>
                    <div className={`rounded-xl p-3 ${ui.subBg}`}>
                      <div className={`text-[11px] ${ui.muted}`}>Toplam Gol</div>
                      <div className="text-lg font-bold mt-0.5 tabular-nums">
                        {leagueAnalytics.totalGoals}
                      </div>
                    </div>
                    <div className={`rounded-xl p-3 ${ui.subBg}`}>
                      <div className={`text-[11px] ${ui.muted}`}>Maç Başı Gol</div>
                      <div className="text-lg font-bold mt-0.5 tabular-nums">
                        {leagueAnalytics.avgGoals}
                      </div>
                    </div>
                    <div className={`rounded-xl p-3 ${ui.subBg}`}>
                      <div className={`text-[11px] ${ui.muted}`}>Ev / Ber / Dep</div>
                      <div className="text-xs font-bold mt-1.5 tabular-nums">
                        %{leagueAnalytics.homeWinPct} / %{leagueAnalytics.drawPct} / %
                        {leagueAnalytics.awayWinPct}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className={`rounded-xl border ${ui.cardBg} p-3.5`}>
                      <div className="text-xs font-bold mb-2">En Çok Gol Atan Takımlar</div>
                      <div className={`divide-y ${ui.divider} text-xs`}>
                        {leagueAnalytics.bestAttack.map((t, i) => (
                          <div
                            key={t.teamId}
                            onClick={() => openTeamModal(t.teamId, 'SQUAD')}
                            className="py-2 flex items-center justify-between cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <span className={`w-4 ${ui.muted}`}>{i + 1}</span>
                              {t.teamLogo && (
                                <img
                                  src={t.teamLogo}
                                  alt=""
                                  className={`w-4 h-4 object-contain ${ui.logoFilter}`}
                                />
                              )}
                              <span className="font-medium">{t.teamName}</span>
                            </div>
                            <span className="font-bold tabular-nums">{t.goalsFor}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className={`rounded-xl border ${ui.cardBg} p-3.5`}>
                      <div className="text-xs font-bold mb-2">En Az Gol Yiyen Takımlar</div>
                      <div className={`divide-y ${ui.divider} text-xs`}>
                        {leagueAnalytics.bestDefense.map((t, i) => (
                          <div
                            key={t.teamId}
                            onClick={() => openTeamModal(t.teamId, 'SQUAD')}
                            className="py-2 flex items-center justify-between cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <span className={`w-4 ${ui.muted}`}>{i + 1}</span>
                              {t.teamLogo && (
                                <img
                                  src={t.teamLogo}
                                  alt=""
                                  className={`w-4 h-4 object-contain ${ui.logoFilter}`}
                                />
                              )}
                              <span className="font-medium">{t.teamName}</span>
                            </div>
                            <span className="font-bold tabular-nums">{t.goalsAgainst}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* =============================================================== */}
            {/* SAĞ PANEL: STADYUM + HAKEM KÜNYE KARTLARI VE 2 SATIRLI FİKSTÜR  */}
            {/* =============================================================== */}
            <div className="lg:col-span-4 xl:col-span-3 flex flex-col gap-3.5">
              {/* 1. STADYUM BİLGİ KARTI (FOTMOB SAĞ ÜST) */}
              {spotlightFixture && spotlightFixture.venueName && (
                <div
                  onClick={() => {
                    setMatchModalTab('EVENTS');
                    setActiveMatchId(spotlightFixture.id);
                  }}
                  className={`rounded-2xl border ${ui.cardBg} p-4 cursor-pointer ${ui.rowHover} transition-colors`}
                >
                  <div className="flex items-start gap-2.5">
                    <span className={`text-sm mt-0.5 ${ui.muted}`}>📍</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold leading-snug">
                        {spotlightFixture.venueName}
                      </div>
                      <div className={`text-[11px] ${ui.muted} mt-0.5`}>
                        {spotlightFixture.venueCity || activeMenuObj.country}
                      </div>
                    </div>
                  </div>
                  <div className={`mt-3 pt-2.5 border-t ${ui.divider} flex items-center justify-between text-[11px] ${ui.muted}`}>
                    <span className="truncate">
                      {spotlightFixture.homeName} - {spotlightFixture.awayName}
                    </span>
                    <span className="shrink-0 ml-2">Zemin: Çim</span>
                  </div>
                </div>
              )}

              {/* 2. HAKEM KARTI (FOTMOB SAĞ ORTA) */}
              {spotlightFixture && spotlightFixture.referee && (
                <div
                  onClick={() => {
                    setMatchModalTab('EVENTS');
                    setActiveMatchId(spotlightFixture.id);
                  }}
                  className={`rounded-2xl border ${ui.cardBg} p-4 cursor-pointer ${ui.rowHover} transition-colors`}
                >
                  <div className={`text-[11px] font-semibold ${ui.muted} mb-2`}>Hakem</div>
                  <div className="flex items-center gap-2.5">
                    <div className={`w-8 h-8 rounded-full ${ui.subBg} flex items-center justify-center text-xs font-bold shrink-0`}>
                      ⚖️
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{spotlightFixture.referee}</div>
                      <div className={`text-[11px] ${ui.muted}`}>{activeMenuObj.country}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. HAFTALIK MAÇ LİSTESİ KARTI */}
              <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                <div className={`px-4 py-3.5 border-b ${ui.divider}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold">{displayLeagueTitle}</div>
                      <div className={`text-[11px] ${ui.muted} mt-0.5`}>{effectiveRoundLabel}</div>
                    </div>
                    {leagueLogo && (
                      <img
                        src={leagueLogo}
                        alt=""
                        style={leagueLogoStyle}
                        className="w-5 h-5 object-contain shrink-0"
                      />
                    )}
                  </div>

                  {/* HAFTA İLERİ / GERİ SEÇİCİ */}
                  <div className="flex items-center gap-1.5 mt-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (currentRoundIndex > 0) {
                          setSelectedRoundKey(rounds[currentRoundIndex - 1].key);
                        }
                      }}
                      disabled={currentRoundIndex <= 0}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border disabled:opacity-35 cursor-pointer ${ui.pillIdle}`}
                    >
                      ◀
                    </button>

                    <select
                      value={effectiveRoundKey}
                      onChange={(e) => setSelectedRoundKey(e.target.value)}
                      className={`flex-1 min-w-0 rounded-lg px-2.5 py-1 text-xs font-semibold outline-none border cursor-pointer ${ui.cardBg}`}
                    >
                      {rounds.map((rd) => (
                        <option key={rd.key} value={rd.key} className="bg-[#1c1c1c] text-white">
                          {rd.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        if (currentRoundIndex < rounds.length - 1) {
                          setSelectedRoundKey(rounds[currentRoundIndex + 1].key);
                        }
                      }}
                      disabled={currentRoundIndex >= rounds.length - 1}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border disabled:opacity-35 cursor-pointer ${ui.pillIdle}`}
                    >
                      ▶
                    </button>
                  </div>
                </div>

                <div className="max-h-[640px] overflow-y-auto pb-2">
                  {roundFixtures.length === 0 ? (
                    <div className={`py-8 text-center text-xs ${ui.muted}`}>
                      Bu haftaya ait maç bulunamadı.
                    </div>
                  ) : (
                    groupFixturesByTrDay(roundFixtures).map((grp) => (
                      <div key={grp.dayKey} className="pt-2.5">
                        {/* FOTMOB GÜN ÇUBUĞU (Örn: Bugün, 11 Aralık Cuma, 13 Aralık Pazar) */}
                        <div className={`mx-2.5 mb-1 px-3 py-1.5 rounded-lg ${ui.subBg} text-[11.5px] font-semibold tracking-tight`}>
                          {grp.label}
                        </div>

                        <div className={`divide-y ${ui.divider}`}>
                          {grp.matches.map((m) => {
                            const st = getStatusDisplay(m);
                            const hasScore = st.isLive || st.isFin;
                            const isSpotlight = spotlightFixture?.id === m.id;

                            return (
                              <div
                                key={m.id}
                                onClick={() => {
                                  setSpotlightFixtureId(m.id);
                                  setMatchModalTab('EVENTS');
                                  setActiveMatchId(m.id);
                                }}
                                className={`px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                                  isSpotlight && st.isLive ? ui.subBg : ui.rowHover
                                }`}
                              >
                                <div className="flex flex-col gap-1.5 min-w-0 flex-1 text-[12.5px] tabular-nums">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      {m.homeLogo && (
                                        <img
                                          src={m.homeLogo}
                                          alt=""
                                          className="w-4 h-4 object-contain shrink-0"
                                          loading="lazy"
                                        />
                                      )}
                                      <span className="font-semibold truncate">{m.homeName}</span>
                                    </div>
                                    {hasScore && (
                                      <span className="font-bold shrink-0">{m.homeGoals ?? 0}</span>
                                    )}
                                  </div>

                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      {m.awayLogo && (
                                        <img
                                          src={m.awayLogo}
                                          alt=""
                                          className="w-4 h-4 object-contain shrink-0"
                                          loading="lazy"
                                        />
                                      )}
                                      <span className="font-semibold truncate">{m.awayName}</span>
                                    </div>
                                    {hasScore && (
                                      <span className="font-bold shrink-0">{m.awayGoals ?? 0}</span>
                                    )}
                                  </div>
                                </div>

                                <div className="w-11 text-right shrink-0 tabular-nums">
                                  {st.isLive ? (
                                    <span className={`text-[11.5px] ${ui.liveText}`}>{st.text}</span>
                                  ) : (
                                    <span className={`text-[11px] font-semibold ${ui.muted}`}>
                                      {st.text}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* MODAL 1: KULÜP SEZON FİKSTÜRÜ VE FOTOĞRAFLI KADROSU                   */}
      {/* ===================================================================== */}
      {selectedTeamInfo && (
        <div
          onClick={() => setSelectedTeamId(null)}
          className="fixed inset-0 z-[220] bg-black/75 flex items-center justify-center p-3 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-3xl max-h-[88vh] rounded-2xl border ${ui.cardBg} ${ui.pageBg} flex flex-col overflow-hidden shadow-2xl`}
          >
            <div className={`p-4 border-b ${ui.divider} flex items-center justify-between gap-3`}>
              <div className="flex items-center gap-3 min-w-0">
                {selectedTeamInfo.teamLogo && (
                  <img
                    src={selectedTeamInfo.teamLogo}
                    alt=""
                    className={`w-10 h-10 object-contain shrink-0 ${ui.logoFilter}`}
                  />
                )}
                <div className="min-w-0">
                  <h3 className="text-base font-bold truncate">{selectedTeamInfo.teamName}</h3>
                  {selectedTeamInfo.row && (
                    <div className={`text-xs ${ui.muted} mt-0.5 tabular-nums`}>
                      Sıra #{selectedTeamInfo.row.displayRank} • {selectedTeamInfo.row.played} Maç •{' '}
                      {selectedTeamInfo.row.points} Puan ({selectedTeamInfo.row.goalsFor}-
                      {selectedTeamInfo.row.goalsAgainst})
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTeamId(null)}
                className={`w-8 h-8 rounded-full border text-xs font-bold cursor-pointer ${ui.pillIdle}`}
              >
                ✕
              </button>
            </div>

            <div className={`px-4 py-2.5 border-b ${ui.divider} flex flex-wrap items-center justify-between gap-2`}>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTeamModalSection('FIXTURES')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                    teamModalSection === 'FIXTURES' ? ui.pillActive : ui.pillIdle
                  }`}
                >
                  Maçlar ({selectedTeamInfo.allTeamMatches.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTeamModalSection('SQUAD')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                    teamModalSection === 'SQUAD' ? ui.pillActive : ui.pillIdle
                  }`}
                >
                  Kadro
                </button>
              </div>

              {teamModalSection === 'FIXTURES' && (
                <div className="flex items-center gap-1">
                  {(
                    [
                      { key: 'ALL', label: 'Tümü' },
                      { key: 'PLAYED', label: 'Oynanan' },
                      { key: 'UPCOMING', label: 'Kalan' }
                    ] as const
                  ).map((tf) => (
                    <button
                      key={tf.key}
                      type="button"
                      onClick={() => setTeamFilterMode(tf.key)}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold cursor-pointer ${
                        teamFilterMode === tf.key ? ui.subBg : ui.muted
                      }`}
                    >
                      {tf.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {teamModalSection === 'FIXTURES' ? (
              <div className={`divide-y ${ui.divider} overflow-y-auto flex-1`}>
                {(teamFilterMode === 'PLAYED'
                  ? selectedTeamInfo.playedMatches
                  : teamFilterMode === 'UPCOMING'
                  ? selectedTeamInfo.upcomingMatches
                  : selectedTeamInfo.allTeamMatches
                ).map((m) => {
                  const isHome = m.homeId === selectedTeamInfo.teamId;
                  const oppName = isHome ? m.awayName : m.homeName;
                  const oppLogo = isHome ? m.awayLogo : m.homeLogo;
                  const st = getStatusDisplay(m);
                  const { dayText, timeText } = formatTrDateTime(m.date);

                  let badge = null;
                  if (st.isFin || st.isLive) {
                    const myG = Number(isHome ? m.homeGoals ?? 0 : m.awayGoals ?? 0);
                    const opG = Number(isHome ? m.awayGoals ?? 0 : m.homeGoals ?? 0);
                    const cls = myG > opG ? ui.winBadge : myG === opG ? ui.drawBadge : ui.loseBadge;
                    badge = (
                      <span
                        className={`px-2 py-0.5 rounded-[5px] text-xs font-bold tabular-nums min-w-[44px] text-center ${cls}`}
                      >
                        {m.homeGoals ?? 0} - {m.awayGoals ?? 0}
                      </span>
                    );
                  }

                  return (
                    <div
                      key={m.id}
                      onClick={() => {
                        setMatchModalTab('EVENTS');
                        setActiveMatchId(m.id);
                      }}
                      className={`px-4 py-2.5 flex items-center justify-between gap-2 cursor-pointer ${ui.rowHover} text-xs`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-16 shrink-0 text-[11px] ${ui.muted}`}>
                          {dayText}
                        </span>
                        <span className={`w-7 shrink-0 text-[10px] font-semibold ${ui.muted}`}>
                          {isHome ? 'İÇ' : 'DEP'}
                        </span>
                        {oppLogo && (
                          <img
                            src={oppLogo}
                            alt=""
                            className={`w-5 h-5 object-contain shrink-0 ${ui.logoFilter}`}
                          />
                        )}
                        <span className="font-medium truncate">{oppName}</span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        {badge || <span className={ui.muted}>{timeText}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 overflow-y-auto flex-1">
                {squadLoading ? (
                  <div className={`py-10 text-center text-xs ${ui.muted}`}>
                    Kadro yükleniyor...
                  </div>
                ) : squadPlayers.length === 0 ? (
                  <div className={`py-10 text-center text-xs ${ui.muted}`}>
                    Kadro verisi bulunamadı.
                  </div>
                ) : (
                  <div className="flex flex-col gap-5">
                    {(['Goalkeeper', 'Defender', 'Midfielder', 'Attacker'] as const).map((posKey) => {
                      const posList = squadPlayers.filter((pl) => pl.position === posKey);
                      if (posList.length === 0) return null;
                      return (
                        <div key={posKey}>
                          <div className={`text-xs font-bold mb-2 ${ui.muted}`}>
                            {POS_TR_LABELS[posKey]} ({posList.length})
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                            {posList.map((pl) => (
                              <div
                                key={pl.id || pl.name}
                                className={`flex items-center gap-2.5 rounded-xl border ${ui.cardBg} p-2`}
                              >
                                <img
                                  src={pl.photo}
                                  alt={pl.name}
                                  className={`w-10 h-10 rounded-full object-cover shrink-0 ${ui.logoFilter}`}
                                  loading="lazy"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold truncate">{pl.name}</div>
                                  <div className={`text-[11px] ${ui.muted} tabular-nums`}>
                                    {pl.number ? `#${pl.number} • ` : ''}
                                    {pl.age ? `${pl.age} yaş` : ''}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: FOTMOB STİLİ MAÇ DETAY KARTI (OLAYLAR • İLK 11 • İSTATİSTİK) */}
      {/* ===================================================================== */}
      {activeMatchId !== null && (
        <div
          onClick={() => setActiveMatchId(null)}
          className="fixed inset-0 z-[250] bg-black/80 flex items-center justify-center p-3 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-2xl max-h-[90vh] rounded-2xl border ${ui.cardBg} ${ui.pageBg} flex flex-col overflow-hidden shadow-2xl`}
          >
            <div className={`px-4 py-3 border-b ${ui.divider} flex items-center justify-between`}>
              <span className={`text-xs font-semibold ${ui.muted}`}>
                {matchDetail
                  ? `${matchDetail.leagueName} • ${matchDetail.roundLabel}`
                  : 'Maç Detayı'}
              </span>
              <button
                type="button"
                onClick={() => setActiveMatchId(null)}
                className={`w-8 h-8 rounded-full border text-xs font-bold cursor-pointer ${ui.pillIdle}`}
              >
                ✕
              </button>
            </div>

            {matchDetailLoading || !matchDetail ? (
              <div className={`p-12 text-center text-xs ${ui.muted}`}>
                Maç bilgileri yükleniyor...
              </div>
            ) : (
              <>
                <div className={`p-5 border-b ${ui.divider}`}>
                  <div className="flex items-center justify-between gap-3">
                    <div
                      onClick={() => {
                        const tid = matchDetail.homeTeam.id;
                        setActiveMatchId(null);
                        openTeamModal(tid, 'SQUAD');
                      }}
                      className="flex-1 flex flex-col items-center gap-2 cursor-pointer"
                    >
                      {matchDetail.homeTeam.logo && (
                        <img
                          src={matchDetail.homeTeam.logo}
                          alt=""
                          className={`w-12 h-12 sm:w-14 sm:h-14 object-contain ${ui.logoFilter}`}
                        />
                      )}
                      <span className="text-xs sm:text-sm font-semibold text-center">
                        {matchDetail.homeTeam.name}
                      </span>
                    </div>

                    <div className="flex flex-col items-center shrink-0 px-3 tabular-nums">
                      <div className="text-2xl sm:text-3xl font-bold tracking-tight">
                        {matchDetail.goalsHome ?? '-'} - {matchDetail.goalsAway ?? '-'}
                      </div>
                      {(() => {
                        const st = getStatusDisplay({
                          statusShort: matchDetail.statusShort,
                          elapsed: matchDetail.elapsed,
                          extra: matchDetail.extraTime,
                          date: matchDetail.date
                        });
                        return (
                          <span
                            className={`text-xs mt-1 ${st.isLive ? ui.liveText : ui.muted}`}
                          >
                            {st.isLive ? `${st.text}'` : st.isFin ? 'Maç Sonucu' : st.text}
                          </span>
                        );
                      })()}
                      {matchDetail.htHome !== null && matchDetail.htAway !== null && (
                        <span className={`text-[11px] ${ui.muted} mt-0.5`}>
                          İY {matchDetail.htHome}-{matchDetail.htAway}
                        </span>
                      )}
                    </div>

                    <div
                      onClick={() => {
                        const tid = matchDetail.awayTeam.id;
                        setActiveMatchId(null);
                        openTeamModal(tid, 'SQUAD');
                      }}
                      className="flex-1 flex flex-col items-center gap-2 cursor-pointer"
                    >
                      {matchDetail.awayTeam.logo && (
                        <img
                          src={matchDetail.awayTeam.logo}
                          alt=""
                          className={`w-12 h-12 sm:w-14 sm:h-14 object-contain ${ui.logoFilter}`}
                        />
                      )}
                      <span className="text-xs sm:text-sm font-semibold text-center">
                        {matchDetail.awayTeam.name}
                      </span>
                    </div>
                  </div>

                  <div className={`mt-4 pt-3 border-t ${ui.divider} flex flex-wrap items-center justify-center gap-4 text-[11px] ${ui.muted}`}>
                    <span>📍 {matchDetail.venueName}</span>
                    <span>⚖️ {matchDetail.referee}</span>
                  </div>
                </div>

                <div className={`px-4 py-2 border-b ${ui.divider} flex items-center gap-1.5`}>
                  {(
                    [
                      { key: 'EVENTS', label: 'Olaylar' },
                      { key: 'LINEUPS', label: 'İlk 11' },
                      { key: 'STARS', label: 'Reytingler' },
                      { key: 'STATS', label: 'İstatistik' }
                    ] as const
                  ).map((tb) => (
                    <button
                      key={tb.key}
                      type="button"
                      onClick={() => setMatchModalTab(tb.key)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                        matchModalTab === tb.key ? ui.pillActive : ui.pillIdle
                      }`}
                    >
                      {tb.label}
                    </button>
                  ))}
                </div>

                <div className="p-4 overflow-y-auto flex-1">
                  {matchModalTab === 'EVENTS' && (
                    <div className={`divide-y ${ui.divider} text-xs`}>
                      {matchDetail.events.length === 0 ? (
                        <div className={`py-8 text-center ${ui.muted}`}>
                          Henüz maç olayı kaydedilmedi.
                        </div>
                      ) : (
                        matchDetail.events.map((ev, i) => {
                          const isHomeEv = ev.teamId === matchDetail.homeTeam.id;
                          const tag =
                            ev.type === 'Goal'
                              ? '⚽'
                              : ev.type === 'Card'
                              ? ev.detail === 'Yellow Card'
                                ? '🟨'
                                : '🟥'
                              : ev.type === 'subst'
                              ? '⇄'
                              : 'VAR';
                          const minStr = ev.extra ? `${ev.elapsed}+${ev.extra}'` : `${ev.elapsed}'`;

                          return (
                            <div
                              key={i}
                              className={`py-2.5 flex items-center gap-2.5 ${
                                isHomeEv ? 'justify-start' : 'justify-end text-right'
                              }`}
                            >
                              {isHomeEv && (
                                <>
                                  <span className={`w-9 tabular-nums font-semibold ${ui.muted}`}>
                                    {minStr}
                                  </span>
                                  <span>{tag}</span>
                                  {ev.playerPhoto && (
                                    <img
                                      src={ev.playerPhoto}
                                      alt=""
                                      className={`w-7 h-7 rounded-full object-cover ${ui.logoFilter}`}
                                    />
                                  )}
                                </>
                              )}
                              <div>
                                <div className="font-semibold">
                                  {ev.type === 'subst'
                                    ? `${ev.assistName || '-'} (Çıkan: ${ev.playerName || '-'})`
                                    : ev.playerName}
                                </div>
                                {ev.type === 'Goal' && ev.assistName && (
                                  <div className={`text-[11px] ${ui.muted}`}>
                                    Asist: {ev.assistName}
                                  </div>
                                )}
                              </div>
                              {!isHomeEv && (
                                <>
                                  {ev.playerPhoto && (
                                    <img
                                      src={ev.playerPhoto}
                                      alt=""
                                      className={`w-7 h-7 rounded-full object-cover ${ui.logoFilter}`}
                                    />
                                  )}
                                  <span>{tag}</span>
                                  <span className={`w-9 tabular-nums font-semibold ${ui.muted}`}>
                                    {minStr}
                                  </span>
                                </>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {matchModalTab === 'LINEUPS' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      {matchDetail.lineups.length === 0 ? (
                        <div className={`col-span-full py-8 text-center ${ui.muted}`}>
                          Kadrolar henüz açıklanmadı.
                        </div>
                      ) : (
                        matchDetail.lineups.map((ln) => (
                          <div key={ln.teamId} className={`rounded-xl border ${ui.cardBg} p-3`}>
                            <div className={`pb-2 mb-2 border-b ${ui.divider} font-bold`}>
                              {ln.teamName} {ln.formation ? `(${ln.formation})` : ''}
                              {ln.coachName && (
                                <div className={`text-[11px] font-normal ${ui.muted}`}>
                                  T.D: {ln.coachName}
                                </div>
                              )}
                            </div>
                            <div className="flex flex-col gap-1.5">
                              {ln.startXI.map((p) => (
                                <div
                                  key={p.id || p.name}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    {p.photo && (
                                      <img
                                        src={p.photo}
                                        alt=""
                                        className={`w-6 h-6 rounded-full object-cover shrink-0 ${ui.logoFilter}`}
                                      />
                                    )}
                                    <span className={`w-5 tabular-nums ${ui.muted}`}>
                                      {p.number}
                                    </span>
                                    <span className="font-medium truncate">{p.name}</span>
                                  </div>
                                  {p.rating && (
                                    <span className={`px-1.5 py-0.5 rounded text-[10.5px] font-bold ${ui.subBg}`}>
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

                  {matchModalTab === 'STARS' && (
                    <div className={`divide-y ${ui.divider} text-xs`}>
                      {matchDetail.topPerformers.length === 0 ? (
                        <div className={`py-8 text-center ${ui.muted}`}>
                          Oyuncu puanları henüz oluşmadı.
                        </div>
                      ) : (
                        matchDetail.topPerformers.map((sp, idx) => (
                          <div key={sp.id || idx} className="py-2.5 flex items-center justify-between">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className={`w-5 tabular-nums ${ui.muted}`}>{idx + 1}</span>
                              {sp.photo && (
                                <img
                                  src={sp.photo}
                                  alt=""
                                  className={`w-8 h-8 rounded-full object-cover ${ui.logoFilter}`}
                                />
                              )}
                              <div className="min-w-0">
                                <div className="font-semibold truncate">{sp.name}</div>
                                <div className={`text-[11px] ${ui.muted}`}>
                                  {sp.teamName} • {sp.minutes}&apos;
                                  {sp.goals > 0 ? ` • ${sp.goals} Gol` : ''}
                                  {sp.assists > 0 ? ` • ${sp.assists} Asist` : ''}
                                </div>
                              </div>
                            </div>
                            <span className={`px-2 py-0.5 rounded-[5px] font-bold tabular-nums ${ui.winBadge}`}>
                              {sp.rating}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {matchModalTab === 'STATS' && (
                    <div className="flex flex-col gap-3 text-xs">
                      {matchDetail.statistics.length < 2 ? (
                        <div className={`py-8 text-center ${ui.muted}`}>
                          İstatistik verisi henüz oluşmadı.
                        </div>
                      ) : (
                        (() => {
                          const homeStats =
                            matchDetail.statistics.find(
                              (s) => s.teamId === matchDetail.homeTeam.id
                            )?.items || matchDetail.statistics[0].items;
                          const awayStats =
                            matchDetail.statistics.find(
                              (s) => s.teamId === matchDetail.awayTeam.id
                            )?.items || matchDetail.statistics[1].items;

                          return homeStats.map((hs, idx) => {
                            const as = awayStats.find((x) => x.type === hs.type);
                            const hValRaw = hs.value ?? 0;
                            const aValRaw = as?.value ?? 0;
                            const hNum = parseFloat(String(hValRaw).replace('%', '')) || 0;
                            const aNum = parseFloat(String(aValRaw).replace('%', '')) || 0;
                            const sum = hNum + aNum;
                            const hPct = sum > 0 ? Math.round((hNum / sum) * 100) : 50;
                            const label = STAT_TR_MAP[hs.type] || hs.type;

                            return (
                              <div key={idx} className="flex flex-col gap-1">
                                <div className="flex items-center justify-between tabular-nums">
                                  <span className="font-bold">{String(hValRaw)}</span>
                                  <span className={ui.muted}>{label}</span>
                                  <span className="font-bold">{String(aValRaw)}</span>
                                </div>
                                <div className={`w-full h-1.5 rounded-full ${ui.subBg} overflow-hidden flex`}>
                                  <div
                                    style={{ width: `${hPct}%` }}
                                    className="h-full bg-[#00985f]"
                                  />
                                  <div
                                    style={{ width: `${100 - hPct}%` }}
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
    </div>
  );
}