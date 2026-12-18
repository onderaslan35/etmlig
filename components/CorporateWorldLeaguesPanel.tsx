'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import ClubOverviewModal from '@/components/ClubOverviewModal';
import { getCustomLeagueTheme } from '@/components/LeagueThemeStudioModal';
import { supabase } from '@/utils/supabase';

export type VisualMode = 'fotmob' | 'ebook-light' | 'ebook-dark' | 'etml-classic';
type LeagueCategoryGroup = 'ALL' | 'FOLLOWED' | 'TR' | 'BIG5' | 'UEFA' | 'CUPS' | 'EURO';
type LogoVisualEffect = 'none' | 'white-outline' | 'light-badge' | 'invert-fix';
type FotmobLeagueTab =
  | 'OVERVIEW'
  | 'STANDINGS'
  | 'BRACKET'
  | 'MATCHES'
  | 'PLAYERS'
  | 'LEAGUE_STATS'
  | 'SEASONS';

export interface CorporateWorldLeaguesPanelProps {
  visualMode: VisualMode;
  isAdminUser: boolean;
  onOpenMatch: (fixtureId: number, statusShort?: string) => void;
  onOpenPlayer: (
    playerId: number,
    playerName?: string,
    playerPhoto?: string,
    teamName?: string,
    teamLogo?: string
  ) => void;
}

interface ClubLogoOverride {
  teamName: string;
  url?: string;
  effect?: LogoVisualEffect;
  updatedAt?: string;
}

const FOLLOWED_LEAGUES_STORAGE_KEY = 'etml_world_followed_leagues_v1';

function normalizeClubKey(name: string): string {
  return String(name || '')
    .replace(/\./g, '')
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C')
    .replace(/\s+/g, ' ')
    .trim();
}

let GLOBAL_LOGO_OVERRIDES: Record<string, ClubLogoOverride> = {};
const LOGO_OVERRIDE_LISTENERS = new Set<() => void>();

function publishGlobalLogoOverrides(nextMap: Record<string, ClubLogoOverride>) {
  GLOBAL_LOGO_OVERRIDES = nextMap || {};
  LOGO_OVERRIDE_LISTENERS.forEach((fn) => fn());
}

function getLogoEffectStyle(effect?: LogoVisualEffect): React.CSSProperties | undefined {
  if (effect === 'white-outline') {
    return {
      filter:
        'drop-shadow(0 0 1.2px rgba(255,255,255,0.95)) drop-shadow(0 0 2px rgba(255,255,255,0.65)) brightness(1.18) contrast(1.08)'
    };
  }
  if (effect === 'invert-fix') {
    return {
      filter: 'invert(1) hue-rotate(180deg) brightness(1.12) contrast(1.08)'
    };
  }
  return undefined;
}

function ClubCrest({
  teamName,
  apiLogo,
  className,
  previewOverride
}: {
  teamName: string;
  apiLogo: string;
  className: string;
  previewOverride?: ClubLogoOverride | null;
}) {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (previewOverride !== undefined) return;
    const fn = () => setTick((v) => v + 1);
    LOGO_OVERRIDE_LISTENERS.add(fn);
    return () => {
      LOGO_OVERRIDE_LISTENERS.delete(fn);
    };
  }, [previewOverride]);

  const ov =
    previewOverride !== undefined
      ? previewOverride
      : GLOBAL_LOGO_OVERRIDES[normalizeClubKey(teamName)];

  const customUrl = String(ov?.url || '').trim();
  const primarySrc = customUrl || apiLogo || '';
  if (!primarySrc) return null;

  const effect = ov?.effect || 'none';
  const extraCls =
    effect === 'light-badge' ? 'bg-white rounded-full p-[2px] shadow-sm' : '';

  return (
    <img
      src={primarySrc}
      alt={teamName}
      style={getLogoEffectStyle(effect)}
      className={`${className} ${extraCls}`.trim()}
      loading="lazy"
      onError={(e) => {
        if (apiLogo && e.currentTarget.src !== apiLogo) {
          e.currentTarget.src = apiLogo;
        }
      }}
    />
  );
}

async function removeOuterWhiteSquareFromLogo(imageSrc: string): Promise<string> {
  let usableSrc = imageSrc;
  if (/^https?:\/\//i.test(imageSrc)) {
    const res = await fetch(`/api/lig-tablosu?proxyLogo=${encodeURIComponent(imageSrc)}`);
    const json = await res.json();
    if (!json?.dataUrl) throw new Error(json?.error || 'Görsel okunamadı');
    usableSrc = json.dataUrl;
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const maxDim = 140;
      const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * ratio));
      const h = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas açılamadı'));

      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      const visited = new Uint8Array(w * h);
      const queue: number[] = [];

      const isOuterWhite = (pIdx: number) => {
        const i = pIdx * 4;
        if (d[i + 3] < 18) return true;
        return d[i] >= 224 && d[i + 1] >= 224 && d[i + 2] >= 224;
      };

      for (let x = 0; x < w; x++) {
        const top = x;
        const bot = (h - 1) * w + x;
        if (isOuterWhite(top)) {
          visited[top] = 1;
          queue.push(top);
        }
        if (isOuterWhite(bot) && !visited[bot]) {
          visited[bot] = 1;
          queue.push(bot);
        }
      }
      for (let y = 0; y < h; y++) {
        const left = y * w;
        const right = y * w + (w - 1);
        if (isOuterWhite(left) && !visited[left]) {
          visited[left] = 1;
          queue.push(left);
        }
        if (isOuterWhite(right) && !visited[right]) {
          visited[right] = 1;
          queue.push(right);
        }
      }

      let head = 0;
      while (head < queue.length) {
        const cur = queue[head++];
        const cx = cur % w;
        const cy = Math.floor(cur / w);
        d[cur * 4 + 3] = 0;

        const neighbors = [
          cx > 0 ? cur - 1 : -1,
          cx < w - 1 ? cur + 1 : -1,
          cy > 0 ? cur - w : -1,
          cy < h - 1 ? cur + w : -1
        ];
        for (const nb of neighbors) {
          if (nb < 0 || visited[nb]) continue;
          if (isOuterWhite(nb)) {
            visited[nb] = 1;
            queue.push(nb);
          } else {
            const ni = nb * 4;
            const minRgb = Math.min(d[ni], d[ni + 1], d[ni + 2]);
            if (minRgb >= 198) {
              d[ni + 3] = Math.min(d[ni + 3], Math.round(((230 - minRgb) / 35) * 255));
            }
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Görsel yüklenemedi'));
    img.src = usableSrc;
  });
}

function fileToCompactPngDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const maxDim = 140;
        const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(rawUrl);
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.onerror = () => reject(new Error('Dosya okunamadı'));
    reader.readAsDataURL(file);
  });
}

interface LeagueMenuItem {
  menuKey: string;
  defaultApiId: string;
  name: string;
  country: string;
  group: Exclude<LeagueCategoryGroup, 'ALL' | 'FOLLOWED'>;
  subLeagues?: { id: string; label: string }[];
}

const SPONSOR_LEAGUE_TITLES: Record<string, string> = {
  '203': 'Trendyol Süper Lig',
  '204': 'Trendyol 1. Lig',
  '206': 'Ziraat Türkiye Kupası',
  '551': 'Turkcell Süper Kupa',
  '205': 'Nesine 2. Lig',
  '552': 'Nesine 3. Lig - 1. Grup',
  '553': 'Nesine 3. Lig - 2. Grup',
  '554': 'Nesine 3. Lig - 3. Grup',
  '1027': 'Nesine 3. Lig - 4. Grup',
  '40': 'Championship',
  '79': '2. Bundesliga',
  '2': 'UEFA Şampiyonlar Ligi',
  '3': 'UEFA Avrupa Ligi',
  '848': 'UEFA Konferans Ligi',
  '531': 'UEFA Süper Kupa',
  '5': 'Avrupa Uluslar Ligi',
  '1168': 'FIFA Intercontinental Cup',
  '15': 'FIFA Kulüpler Dünya Kupası',
  '32': 'Dünya Kupası Elemeleri (Avrupa)',
  '45': 'FA Cup',
  '48': 'Carabao Cup (EFL)',
  '143': 'Copa del Rey',
  '137': 'Coppa Italia',
  '81': 'DFB-Pokal',
  '66': 'Coupe de France',
  '96': 'Taça de Portugal'
};

const CUP_OR_UEFA_IDS = new Set([
  '2', '3', '848', '531', '5', '1168', '15',
  '206', '551', '45', '48', '143', '137', '81', '66', '96'
]);

function getDisplayLeagueTitle(leagueId: string, apiTitle: string): string {
  return SPONSOR_LEAGUE_TITLES[leagueId] || apiTitle;
}

function getLeagueLogoFilterStyle(
  leagueId: string,
  isLightMode: boolean
): React.CSSProperties | undefined {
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
  { menuKey: 'TR_206', defaultApiId: '206', name: 'Ziraat Türkiye Kupası', country: 'Türkiye', group: 'TR' },
  { menuKey: 'TR_551', defaultApiId: '551', name: 'Turkcell Süper Kupa', country: 'Türkiye', group: 'TR' },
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

  { menuKey: 'BIG_39', defaultApiId: '39', name: 'Premier League', country: 'İngiltere', group: 'BIG5' },
  { menuKey: 'BIG_40', defaultApiId: '40', name: 'Championship', country: 'İngiltere', group: 'BIG5' },
  { menuKey: 'BIG_140', defaultApiId: '140', name: 'La Liga', country: 'İspanya', group: 'BIG5' },
  { menuKey: 'BIG_135', defaultApiId: '135', name: 'Serie A', country: 'İtalya', group: 'BIG5' },
  { menuKey: 'BIG_78', defaultApiId: '78', name: 'Bundesliga', country: 'Almanya', group: 'BIG5' },
  { menuKey: 'BIG_79', defaultApiId: '79', name: '2. Bundesliga', country: 'Almanya', group: 'BIG5' },
  { menuKey: 'BIG_61', defaultApiId: '61', name: 'Ligue 1', country: 'Fransa', group: 'BIG5' },

  { menuKey: 'UEFA_2', defaultApiId: '2', name: 'UEFA Şampiyonlar Ligi', country: 'Uluslararası', group: 'UEFA' },
  { menuKey: 'UEFA_3', defaultApiId: '3', name: 'UEFA Avrupa Ligi', country: 'Uluslararası', group: 'UEFA' },
  { menuKey: 'UEFA_848', defaultApiId: '848', name: 'UEFA Konferans Ligi', country: 'Uluslararası', group: 'UEFA' },
  { menuKey: 'UEFA_531', defaultApiId: '531', name: 'UEFA Süper Kupa', country: 'Uluslararası', group: 'UEFA' },
  { menuKey: 'UEFA_5', defaultApiId: '5', name: 'Avrupa Uluslar Ligi', country: 'Uluslararası', group: 'UEFA' },
  { menuKey: 'FIFA_1168', defaultApiId: '1168', name: 'FIFA Intercontinental Cup', country: 'Uluslararası', group: 'UEFA' },
  { menuKey: 'FIFA_15', defaultApiId: '15', name: 'FIFA Kulüpler Dünya Kupası', country: 'Uluslararası', group: 'UEFA' },
  { menuKey: 'FIFA_32', defaultApiId: '32', name: 'Dünya Kupası Elemeleri', country: 'Uluslararası', group: 'UEFA' },

  { menuKey: 'CUP_45', defaultApiId: '45', name: 'FA Cup', country: 'İngiltere', group: 'CUPS' },
  { menuKey: 'CUP_48', defaultApiId: '48', name: 'Carabao Cup (EFL)', country: 'İngiltere', group: 'CUPS' },
  { menuKey: 'CUP_143', defaultApiId: '143', name: 'Copa del Rey', country: 'İspanya', group: 'CUPS' },
  { menuKey: 'CUP_137', defaultApiId: '137', name: 'Coppa Italia', country: 'İtalya', group: 'CUPS' },
  { menuKey: 'CUP_81', defaultApiId: '81', name: 'DFB-Pokal', country: 'Almanya', group: 'CUPS' },
  { menuKey: 'CUP_66', defaultApiId: '66', name: 'Coupe de France', country: 'Fransa', group: 'CUPS' },
  { menuKey: 'CUP_96', defaultApiId: '96', name: 'Taça de Portugal', country: 'Portekiz', group: 'CUPS' },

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

const EMPTY_PLAYER_STATS: PlayerStatsBundle = {
  topScorers: [],
  topAssists: [],
  topContributions: [],
  topYellowCards: [],
  topRedCards: []
};

function parseRatingNum(raw: string | null | undefined): number {
  if (!raw) return 0;
  const n = parseFloat(String(raw).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

function getRatingBadgeClass(ratingVal: number): string {
  if (ratingVal >= 8.2) return 'bg-[#0ea5e9] text-white';
  if (ratingVal >= 7.2) return 'bg-[#00985f] text-white';
  if (ratingVal >= 6.5) return 'bg-[#f59e0b] text-slate-950';
  return 'bg-[#64748b] text-white';
}

function getShortPlayerLastName(fullName: string): string {
  const clean = String(fullName || '').trim();
  if (!clean) return '';
  const parts = clean.split(/\s+/);
  const last = parts[parts.length - 1] || clean;
  return last.length > 11 ? `${last.slice(0, 10)}.` : last;
}

function translateRoundShortTr(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const regMatch = s.match(/(?:Regular Season|League Stage|Matchday|Group Stage)\s*-\s*(\d+)/i);
  if (regMatch) return `${regMatch[1]}. Hafta`;
  const numOnly = s.match(/^(\d+)\.\s*Hafta$/i);
  if (numOnly) return `${numOnly[1]}. Hafta`;
  return translateKnockoutRoundTr(s);
}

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
const TR_SHORT_WEEKDAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

function getTrDayBarInfo(isoOrDate: string) {
  if (!isoOrDate) return { dayKey: 'unknown', label: 'Tarih Belirsiz', shortDay: '' };
  const d = new Date(isoOrDate);
  if (isNaN(d.getTime())) return { dayKey: isoOrDate, label: isoOrDate, shortDay: isoOrDate };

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
    label: dayKey === todayKey ? 'Bugün' : fullLabel,
    shortDay:
      dayKey === todayKey
        ? 'Bugün'
        : `${day} ${TR_LONG_MONTHS[m].slice(0, 3)} ${TR_SHORT_WEEKDAYS[w]}`
  };
}

function groupFixturesByTrDay(list: SeasonFixture[]) {
  const groups: { dayKey: string; label: string; shortDay: string; matches: SeasonFixture[] }[] = [];
  list.forEach((m) => {
    const info = getTrDayBarInfo(m.date);
    const last = groups[groups.length - 1];
    if (last && last.dayKey === info.dayKey) {
      last.matches.push(m);
    } else {
      groups.push({
        dayKey: info.dayKey,
        label: info.label,
        shortDay: info.shortDay,
        matches: [m]
      });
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
  if (st === 'HT') return { text: 'İY', isLive: true, isFin: false, isStoppage: false };
  if (LIVE_SET.has(st)) {
    const hasExtra = Boolean(f.extra && f.extra > 0);
    const min = f.elapsed
      ? hasExtra
        ? `${f.elapsed}+${f.extra}'`
        : `${f.elapsed}'`
      : 'CANLI';
    return { text: min, isLive: true, isFin: false, isStoppage: hasExtra };
  }
  if (FINISHED_SET.has(st)) return { text: 'MS', isLive: false, isFin: true, isStoppage: false };
  if (st === 'PST') return { text: 'ERT', isLive: false, isFin: false, isStoppage: false };
  if (st === 'CANC') return { text: 'İPT', isLive: false, isFin: false, isStoppage: false };
  const { timeText } = formatTrDateTime(f.date);
  return { text: timeText || '-', isLive: false, isFin: false, isStoppage: false };
}

function resolveFotmobZone(
  description: string,
  rank: number,
  totalTeams: number,
  leagueId: string
): { barColor: string; label: string } {
  const d = String(description || '').toLowerCase();

  if (d.includes('relegation')) {
    return {
      barColor: '#e53935',
      label: leagueId === '203' ? 'Küme düşme: 1. Lig' : 'Küme düşme'
    };
  }
  if (d.includes('champions league')) {
    if (d.includes('qualif')) {
      return { barColor: '#8bc34a', label: 'Şampiyonlar Ligi Eleme' };
    }
    return { barColor: '#00985f', label: 'Şampiyonlar Ligi' };
  }
  if (d.includes('europa league')) {
    return {
      barColor: '#2196f3',
      label: d.includes('qualif') ? 'Avrupa Ligi Eleme' : 'Avrupa Ligi'
    };
  }
  if (d.includes('conference league')) {
    return {
      barColor: '#00bcd4',
      label: d.includes('qualif') ? 'Konferans Ligi Eleme' : 'Konferans Ligi'
    };
  }
  if (d.includes('next round') || d.includes('8th finals') || d.includes('round of 16')) {
    return { barColor: '#00985f', label: 'Son 16 Turu' };
  }
  if (d.includes('play-off')) {
    return { barColor: '#2196f3', label: 'Eleme Play-Off' };
  }
  if (d.includes('promotion')) {
    return { barColor: '#00985f', label: 'Üst Lige Yükselme' };
  }

  if (leagueId === '203') {
    if (rank === 1) return { barColor: '#00985f', label: 'Şampiyonlar Ligi' };
    if (rank === 2) return { barColor: '#8bc34a', label: 'Şampiyonlar Ligi Eleme' };
    if (rank === 3) return { barColor: '#2196f3', label: 'Avrupa Ligi Eleme' };
    if (rank === 4) return { barColor: '#00bcd4', label: 'Konferans Ligi Eleme' };
    if (totalTeams >= 16 && rank > totalTeams - 3) {
      return { barColor: '#e53935', label: 'Küme düşme: 1. Lig' };
    }
  } else if (['2', '3', '848'].includes(leagueId)) {
    if (rank <= 8) return { barColor: '#00985f', label: 'Son 16 Turu' };
    if (rank <= 24) return { barColor: '#2196f3', label: 'Eleme Play-Off' };
  } else if (['204', '205', '552', '553', '554', '1027'].includes(leagueId)) {
    if (rank <= 2 && leagueId === '204') {
      return { barColor: '#00985f', label: 'Süper Lig Yükselme' };
    }
    if (rank === 1) return { barColor: '#00985f', label: 'Üst Lige Yükselme' };
    if (rank <= 6) return { barColor: '#2196f3', label: 'Play-Off' };
    if (totalTeams >= 14 && rank > totalTeams - 3) {
      return { barColor: '#e53935', label: 'Küme düşme' };
    }
  }

  return { barColor: '', label: '' };
}

function toIcsUtcStamp(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
    d.getUTCHours()
  )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

function escapeIcsText(raw: string): string {
  return String(raw || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, ' ');
}

function buildFixturesIcsContent(
  leagueTitle: string,
  list: SeasonFixture[],
  withReminder15m: boolean
): string {
  const nowStamp = toIcsUtcStamp(Date.now());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ETML//FotMob Takvim Esitle//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(leagueTitle)} (2026/2027)`
  ];

  list.forEach((m) => {
    const startMs =
      m.timestamp > 0
        ? m.timestamp < 1e12
          ? m.timestamp * 1000
          : m.timestamp
        : Date.parse(m.date);
    if (!Number.isFinite(startMs) || startMs <= 0) return;
    const endMs = startMs + 2 * 3600_000;
    const hasScore = LIVE_SET.has(m.statusShort) || FINISHED_SET.has(m.statusShort);
    const scoreSuffix = hasScore ? ` (${m.homeGoals ?? 0}-${m.awayGoals ?? 0})` : '';
    const summary = `${m.homeName} - ${m.awayName}${scoreSuffix}`;
    const desc = `${leagueTitle} • ${translateRoundShortTr(m.roundLabel || m.roundKey)}`;
    const loc = [m.venueName, m.venueCity].filter(Boolean).join(', ');

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:etml-fix-${m.id}@etmlig.com.tr`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${toIcsUtcStamp(startMs)}`);
    lines.push(`DTEND:${toIcsUtcStamp(endMs)}`);
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(desc)}`);
    if (loc) lines.push(`LOCATION:${escapeIcsText(loc)}`);
    if (withReminder15m) {
      lines.push('BEGIN:VALARM');
      lines.push('TRIGGER:-PT15M');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${escapeIcsText(summary)} 15 dk sonra başlıyor`);
      lines.push('END:VALARM');
    }
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

function buildGoogleCalendarUrl(leagueTitle: string, m: SeasonFixture): string {
  const startMs =
    m.timestamp > 0
      ? m.timestamp < 1e12
        ? m.timestamp * 1000
        : m.timestamp
      : Date.parse(m.date);
  const validStart = Number.isFinite(startMs) && startMs > 0 ? startMs : Date.now() + 3600_000;
  const endMs = validStart + 2 * 3600_000;
  const datesParam = `${toIcsUtcStamp(validStart)}/${toIcsUtcStamp(endMs)}`;
  const text = encodeURIComponent(`${m.homeName} - ${m.awayName} (${leagueTitle})`);
  const details = encodeURIComponent(
    `${leagueTitle} 2026/2027 • ${translateRoundShortTr(m.roundLabel || m.roundKey)}`
  );
  const location = encodeURIComponent([m.venueName, m.venueCity].filter(Boolean).join(', '));
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${datesParam}&details=${details}&location=${location}`;
}

interface BracketTie {
  tieKey: string;
  teamAId: number;
  teamAName: string;
  teamALogo: string;
  teamBId: number;
  teamBName: string;
  teamBLogo: string;
  legs: SeasonFixture[];
  aggA: number | null;
  aggB: number | null;
  isLive: boolean;
  isFinished: boolean;
  winnerSide: 'A' | 'B' | null;
  primaryFixture: SeasonFixture;
}

function translateKnockoutRoundTr(rawLabel: string): string {
  const s = String(rawLabel || '').trim();
  const low = s.toLowerCase();
  if (
    /^final$/i.test(s) ||
    (low.includes('final') && !/semi|quarter|8th|16th|32nd|3rd|third|qualif|prelim|play/i.test(low))
  ) {
    return 'Final';
  }
  if (/3rd place|third place/i.test(low)) return '3.lük Maçı';
  if (/semi-final|semi final/i.test(low)) return 'Yarı Final';
  if (/quarter-final|quarter final/i.test(low)) return 'Çeyrek Final';
  if (/round of 16|8th finals|1\/8/i.test(low)) return 'Son 16';
  if (/round of 32|16th finals|1\/16/i.test(low)) return 'Son 32';
  if (/round of 64|32nd finals/i.test(low)) return 'Son 64';
  if (/knockout round play-offs|play-offs|play-off/i.test(low)) return 'Play-Off';
  if (/challenger cup/i.test(low)) return 'Yarı Final (Challenger)';
  if (/derby of the americas/i.test(low)) return '2. Tur (Amerika)';
  if (/african-asian-pacific/i.test(low)) return '2. Tur (Asya-Afrika)';
  const numMatch = s.match(/(\d+)\s*(st|nd|rd|th)\s*round/i);
  if (numMatch) return `${numMatch[1]}. Tur`;
  const qualMatch = s.match(/(\d+)\s*(st|nd|rd|th)\s*qualifying/i);
  if (qualMatch) return `${qualMatch[1]}. Eleme Turu`;
  if (/preliminary/i.test(low)) return 'Ön Eleme';
  return s;
}

function detectTreeStageSlot(rawLabel: string): 'R16' | 'QF' | 'SF' | 'FINAL' | null {
  const s = String(rawLabel || '').trim();
  const low = s.toLowerCase();
  if (/round of 16|8th finals|1\/8|son 16/i.test(low)) return 'R16';
  if (/quarter-final|quarter final|1\/4|ceyrek|çeyrek/i.test(low)) return 'QF';
  if (/semi-final|semi final|1\/2|yari final|yarı final|challenger cup/i.test(low)) return 'SF';
  if (
    /^final$/i.test(s) ||
    (low.includes('final') &&
      !/semi|quarter|8th|16th|32nd|3rd|third|qualif|prelim|play/i.test(low))
  ) {
    return 'FINAL';
  }
  return null;
}

function buildTiesFromRoundFixtures(roundMatches: SeasonFixture[]): BracketTie[] {
  const sorted = [...roundMatches].sort((a, b) => a.timestamp - b.timestamp || a.id - b.id);
  const byPair = new Map<string, SeasonFixture[]>();

  sorted.forEach((m) => {
    const idA = Number(m.homeId || 0);
    const idB = Number(m.awayId || 0);
    const pairKey =
      idA > 0 && idB > 0
        ? `${Math.min(idA, idB)}-${Math.max(idA, idB)}`
        : [normalizeClubKey(m.homeName), normalizeClubKey(m.awayName)].sort().join('::');
    const arr = byPair.get(pairKey) || [];
    arr.push(m);
    byPair.set(pairKey, arr);
  });

  const ties: BracketTie[] = [];
  byPair.forEach((legs, key) => {
    const leg1 = legs[0];
    const teamAId = leg1.homeId;
    const teamAName = leg1.homeName;
    const teamALogo = leg1.homeLogo;
    const teamBId = leg1.awayId;
    const teamBName = leg1.awayName;
    const teamBLogo = leg1.awayLogo;

    let sumA = 0;
    let sumB = 0;
    let hasScoredLeg = false;
    let anyLive = false;
    let allFinished = legs.length > 0;

    legs.forEach((lg) => {
      const isLv = LIVE_SET.has(lg.statusShort);
      const isFn = FINISHED_SET.has(lg.statusShort);
      if (isLv) anyLive = true;
      if (!isFn) allFinished = false;

      if (isLv || isFn) {
        hasScoredLeg = true;
        const hg = Number(lg.homeGoals ?? 0);
        const ag = Number(lg.awayGoals ?? 0);
        if (
          (teamAId > 0 && lg.homeId === teamAId) ||
          normalizeClubKey(lg.homeName) === normalizeClubKey(teamAName)
        ) {
          sumA += hg;
          sumB += ag;
        } else {
          sumA += ag;
          sumB += hg;
        }
      }
    });

    let winnerSide: 'A' | 'B' | null = null;
    if (allFinished && hasScoredLeg) {
      if (sumA > sumB) winnerSide = 'A';
      else if (sumB > sumA) winnerSide = 'B';
    }

    const liveLeg = legs.find((l) => LIVE_SET.has(l.statusShort));
    const primaryFixture = liveLeg || legs[legs.length - 1];

    ties.push({
      tieKey: key,
      teamAId,
      teamAName,
      teamALogo,
      teamBId,
      teamBName,
      teamBLogo,
      legs,
      aggA: hasScoredLeg ? sumA : null,
      aggB: hasScoredLeg ? sumB : null,
      isLive: anyLive,
      isFinished: allFinished,
      winnerSide,
      primaryFixture
    });
  });

  return ties;
}

function KnockoutBracketView({
  fixtures,
  hasStandings,
  leagueTitle,
  leagueLogo,
  leagueLogoStyle,
  ui,
  isLight,
  onTriggerMatch
}: {
  fixtures: SeasonFixture[];
  hasStandings: boolean;
  leagueTitle: string;
  leagueLogo: string;
  leagueLogoStyle?: React.CSSProperties;
  ui: any;
  isLight: boolean;
  onTriggerMatch: (f: { id: number; statusShort?: string }) => void;
}) {
  const knockoutRounds = useMemo(() => {
    const filtered = fixtures.filter((f) => {
      const rl = String(f.roundLabel || f.roundKey || '').toLowerCase();
      if (/regular season|league stage|group\s+[a-z0-9]|group stage|grup/i.test(rl)) {
        return false;
      }
      return true;
    });

    const source = filtered.length > 0 ? filtered : !hasStandings ? fixtures : [];
    const map = new Map<
      string,
      { roundKey: string; rawLabel: string; trLabel: string; firstTs: number; matches: SeasonFixture[] }
    >();

    source.forEach((m) => {
      const rk = m.roundKey || m.roundLabel || 'Tur';
      const existing = map.get(rk);
      if (existing) {
        existing.matches.push(m);
        if (m.timestamp > 0 && m.timestamp < existing.firstTs) existing.firstTs = m.timestamp;
      } else {
        map.set(rk, {
          roundKey: rk,
          rawLabel: m.roundLabel || rk,
          trLabel: translateKnockoutRoundTr(m.roundLabel || rk),
          firstTs: m.timestamp || Number.MAX_SAFE_INTEGER,
          matches: [m]
        });
      }
    });

    return Array.from(map.values())
      .sort((a, b) => a.firstTs - b.firstTs)
      .map((r) => ({
        ...r,
        slot: detectTreeStageSlot(r.rawLabel),
        ties: buildTiesFromRoundFixtures(r.matches)
      }));
  }, [fixtures, hasStandings]);

  const [selectedStageFilter, setSelectedStageFilter] = useState<string>('TREE');

  useEffect(() => {
    setSelectedStageFilter('TREE');
  }, [leagueTitle]);

  const treeColumns = useMemo(() => {
    const bySlot: Record<'R16' | 'QF' | 'SF' | 'FINAL', BracketTie[]> = {
      R16: [],
      QF: [],
      SF: [],
      FINAL: []
    };

    knockoutRounds.forEach((r) => {
      if (r.slot) {
        bySlot[r.slot].push(...r.ties);
      }
    });

    const hasStandardTree =
      bySlot.R16.length > 0 ||
      bySlot.QF.length > 0 ||
      bySlot.SF.length > 0 ||
      bySlot.FINAL.length > 0;

    if (!hasStandardTree && knockoutRounds.length > 0 && knockoutRounds.length <= 4) {
      return knockoutRounds.map((r, idx) => ({
        colKey: r.roundKey,
        title: r.trLabel,
        isFinalCol: idx === knockoutRounds.length - 1,
        ties: r.ties,
        placeholderCount: 0
      }));
    }

    const cols: Array<{
      colKey: string;
      title: string;
      isFinalCol: boolean;
      ties: BracketTie[];
      placeholderCount: number;
    }> = [];

    if (bySlot.R16.length > 0) {
      cols.push({
        colKey: 'R16',
        title: 'Son 16',
        isFinalCol: false,
        ties: bySlot.R16.slice(0, 8),
        placeholderCount: Math.max(0, 8 - bySlot.R16.length)
      });
    }

    cols.push({
      colKey: 'QF',
      title: 'Çeyrek Final',
      isFinalCol: false,
      ties: bySlot.QF.slice(0, 4),
      placeholderCount: bySlot.QF.length > 0 ? 0 : 4
    });

    cols.push({
      colKey: 'SF',
      title: 'Yarı Final',
      isFinalCol: false,
      ties: bySlot.SF.slice(0, 2),
      placeholderCount: bySlot.SF.length > 0 ? 0 : 2
    });

    cols.push({
      colKey: 'FINAL',
      title: 'Final',
      isFinalCol: true,
      ties: bySlot.FINAL.slice(0, 1),
      placeholderCount: bySlot.FINAL.length > 0 ? 0 : 1
    });

    return cols;
  }, [knockoutRounds]);

  const renderTieCard = (tie: BracketTie, isFinalCard = false) => {
    const st = getStatusDisplay(tie.primaryFixture);
    const { dayText, timeText } = formatTrDateTime(tie.primaryFixture.date);
    const championName =
      isFinalCard && tie.isFinished && tie.winnerSide
        ? tie.winnerSide === 'A'
          ? tie.teamAName
          : tie.teamBName
        : '';

    return (
      <div
        key={tie.tieKey}
        onClick={() => onTriggerMatch(tie.primaryFixture)}
        className={`relative rounded-xl border transition-all cursor-pointer p-2.5 flex flex-col gap-1.5 shadow-xs ${
          tie.isLive
            ? 'border-[#00985f] ring-1 ring-[#00985f]/40'
            : isFinalCard
            ? 'border-amber-400/60 ring-1 ring-amber-400/20'
            : ui.divider
        } ${isLight ? 'bg-[#f8fafc] hover:bg-[#eef2f7]' : 'bg-black/35 hover:bg-white/[0.06]'}`}
      >
        <div className="flex items-center justify-between gap-1.5 text-[10px] tabular-nums">
          {isFinalCard ? (
            <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-black tracking-wide leading-none">
              🏆 FİNAL
            </span>
          ) : (
            <span className={`font-bold truncate ${ui.muted}`}>
              {tie.legs.length > 1 ? 'Çift Maç' : dayText || 'Tek Maç'}
            </span>
          )}

          {tie.isLive ? (
            <span className="px-1.5 py-0.5 rounded-full bg-[#00985f] text-white font-black leading-none animate-pulse">
              ● {st.text}
            </span>
          ) : tie.isFinished ? (
            <span className={`px-1.5 py-0.5 rounded font-extrabold leading-none ${ui.subBg} ${ui.muted}`}>
              {tie.primaryFixture.statusShort === 'PEN'
                ? 'MS (PEN)'
                : tie.primaryFixture.statusShort === 'AET'
                ? 'MS (UZT)'
                : 'MS'}
            </span>
          ) : (
            <span className={`font-bold ${ui.muted}`}>{timeText || dayText}</span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 tabular-nums">
          <div className="flex items-center gap-2 min-w-0">
            <ClubCrest
              teamName={tie.teamAName}
              apiLogo={tie.teamALogo}
              className="w-[18px] h-[18px] object-contain shrink-0"
            />
            <span
              className={`text-[12px] truncate ${
                tie.winnerSide === 'A'
                  ? 'font-black text-[#26d07c]'
                  : tie.winnerSide === 'B'
                  ? 'font-medium opacity-65'
                  : 'font-bold'
              }`}
            >
              {tie.teamAName}
            </span>
          </div>
          <span
            className={`text-[12.5px] font-black shrink-0 ${
              tie.winnerSide === 'A' ? 'text-[#26d07c]' : ''
            }`}
          >
            {tie.aggA !== null ? tie.aggA : '-'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 tabular-nums">
          <div className="flex items-center gap-2 min-w-0">
            <ClubCrest
              teamName={tie.teamBName}
              apiLogo={tie.teamBLogo}
              className="w-[18px] h-[18px] object-contain shrink-0"
            />
            <span
              className={`text-[12px] truncate ${
                tie.winnerSide === 'B'
                  ? 'font-black text-[#26d07c]'
                  : tie.winnerSide === 'A'
                  ? 'font-medium opacity-65'
                  : 'font-bold'
              }`}
            >
              {tie.teamBName}
            </span>
          </div>
          <span
            className={`text-[12.5px] font-black shrink-0 ${
              tie.winnerSide === 'B' ? 'text-[#26d07c]' : ''
            }`}
          >
            {tie.aggB !== null ? tie.aggB : '-'}
          </span>
        </div>

        {tie.legs.length > 1 && (
          <div className={`pt-1 mt-0.5 border-t ${ui.divider} flex items-center gap-1 flex-wrap tabular-nums`}>
            {tie.legs.map((lg, lIdx) => {
              const lgHasSc = LIVE_SET.has(lg.statusShort) || FINISHED_SET.has(lg.statusShort);
              const isReversed =
                (tie.teamAId > 0 && lg.homeId !== tie.teamAId) ||
                normalizeClubKey(lg.homeName) !== normalizeClubKey(tie.teamAName);
              const scTxt = lgHasSc
                ? isReversed
                  ? `${lg.awayGoals ?? 0}-${lg.homeGoals ?? 0}`
                  : `${lg.homeGoals ?? 0}-${lg.awayGoals ?? 0}`
                : formatTrDateTime(lg.date).dayText;

              return (
                <button
                  key={lg.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onTriggerMatch(lg);
                  }}
                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold border cursor-pointer ${ui.subBg} ${ui.divider}`}
                >
                  {lIdx + 1}.M: {scTxt}
                </button>
              );
            })}
          </div>
        )}

        {championName && (
          <div className="mt-0.5 px-2 py-1 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-400 text-[10.5px] font-black text-center truncate">
            🏆 Şampiyon: {championName}
          </div>
        )}
      </div>
    );
  };

  const activeRoundObj =
    selectedStageFilter !== 'TREE'
      ? knockoutRounds.find((r) => r.roundKey === selectedStageFilter) || null
      : null;

  return (
    <div className="p-3 sm:p-4 flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedStageFilter('TREE')}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer transition-colors ${
              selectedStageFilter === 'TREE'
                ? 'bg-[#00985f] text-white border-[#00985f]'
                : ui.pillIdle
            }`}
          >
            🌳 Eleme Ağacı
          </button>

          {knockoutRounds.map((rd) => (
            <button
              key={rd.roundKey}
              type="button"
              onClick={() => setSelectedStageFilter(rd.roundKey)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-colors tabular-nums ${
                selectedStageFilter === rd.roundKey ? ui.pillActive : ui.pillIdle
              }`}
            >
              {rd.trLabel} ({rd.ties.length})
            </button>
          ))}
        </div>
      </div>

      {selectedStageFilter === 'TREE' ? (
        <div className="overflow-x-auto pb-2">
          <div className="min-w-[680px] grid grid-flow-col auto-cols-fr gap-3.5 items-stretch">
            {treeColumns.map((col, colIdx) => {
              const isLast = colIdx === treeColumns.length - 1;
              return (
                <div key={col.colKey} className="flex flex-col gap-2.5 min-w-[195px]">
                  <div
                    className={`px-3 py-1.5 rounded-xl border text-center text-xs font-black tracking-tight ${
                      col.isFinalCol
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-400'
                        : `${ui.subBg} ${ui.divider}`
                    }`}
                  >
                    {col.isFinalCol ? `🏆 ${col.title}` : col.title}
                  </div>

                  <div className="flex-1 flex flex-col justify-around gap-3 relative">
                    {col.isFinalCol && (
                      <div className="flex flex-col items-center justify-center gap-1.5 py-2">
                        {leagueLogo ? (
                          <img
                            src={leagueLogo}
                            alt={leagueTitle}
                            style={leagueLogoStyle}
                            className="w-11 h-11 object-contain drop-shadow"
                          />
                        ) : (
                          <span className="text-3xl">🏆</span>
                        )}
                        <span className={`text-[10px] font-black uppercase tracking-widest ${ui.muted}`}>
                          ŞAMPİYONLUK MAÇI
                        </span>
                      </div>
                    )}

                    {col.ties.map((tie) => (
                      <div key={tie.tieKey} className="relative">
                        {renderTieCard(tie, col.isFinalCol)}
                        {!isLast && (
                          <span
                            className={`hidden sm:block pointer-events-none absolute top-1/2 -right-3.5 w-3.5 border-t-2 ${
                              isLight ? 'border-slate-300' : 'border-white/15'
                            }`}
                          />
                        )}
                      </div>
                    ))}

                    {Array.from({ length: col.placeholderCount }).map((_, pIdx) => (
                      <div
                        key={`ph-${col.colKey}-${pIdx}`}
                        className={`relative rounded-xl border border-dashed ${ui.divider} p-2.5 opacity-60 flex flex-col gap-1.5`}
                      >
                        <div className={`text-[10px] font-extrabold ${ui.muted}`}>
                          {col.isFinalCol ? '🏆 Final Eşleşmesi' : `${col.title} #${pIdx + 1}`}
                        </div>
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span>Belirlenecek</span>
                          <span>-</span>
                        </div>
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span>Belirlenecek</span>
                          <span>-</span>
                        </div>
                        {!isLast && (
                          <span
                            className={`hidden sm:block pointer-events-none absolute top-1/2 -right-3.5 w-3.5 border-t-2 border-dashed ${
                              isLight ? 'border-slate-300' : 'border-white/15'
                            }`}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : activeRoundObj ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {activeRoundObj.ties.map((tie) =>
            renderTieCard(tie, activeRoundObj.slot === 'FINAL')
          )}
        </div>
      ) : null}
    </div>
  );
}

interface TotwNode {
  slotId: string;
  playerId: number;
  displayName: string;
  fullName: string;
  photoUrl: string;
  teamId: number;
  teamName: string;
  teamLogo: string;
  ratingText: string;
  ratingNum: number;
  isClubFallback?: boolean;
}

export default function CorporateWorldLeaguesPanel({
  visualMode,
  isAdminUser,
  onOpenMatch,
  onOpenPlayer
}: CorporateWorldLeaguesPanelProps) {
  const [isLeagueAccordionOpen, setIsLeagueAccordionOpen] = useState<boolean>(false);
  const [categoryFilter, setCategoryFilter] = useState<LeagueCategoryGroup>('ALL');
  const [selectedMenuKey, setSelectedMenuKey] = useState<string>('TR_203');
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>('203');

  // FOTMOB TAKİP EDİLEN LİGLER, GERÇEK TAKIMLAR, GERÇEK FUTBOLCULAR & TAKVİM STATE'LERİ
  const [followedMenuKeys, setFollowedMenuKeys] = useState<string[]>([]);
  const [followedTeamsList, setFollowedTeamsList] = useState<
    Array<{ teamId: number; name: string; leagueId: string; leagueTitle: string; logo: string }>
  >([]);
  const [followedPlayersList, setFollowedPlayersList] = useState<
    Array<{
      playerId: number;
      name: string;
      photo: string;
      teamId: number;
      teamName: string;
      teamLogo: string;
    }>
  >([]);

  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState<boolean>(false);
  const [calendarScope, setCalendarScope] = useState<'ROUND' | 'ALL_UPCOMING' | 'TEAM'>('ROUND');
  const [calendarTeamId, setCalendarTeamId] = useState<number>(0);
  const [calendarReminder15m, setCalendarReminder15m] = useState<boolean>(true);
  const [calendarToast, setCalendarToast] = useState<string>('');

  const [mainViewTab, setMainViewTab] = useState<FotmobLeagueTab>('OVERVIEW');
  const [playerLeaderTab, setPlayerLeaderTab] = useState<
    'RATING' | 'GOALS' | 'ASSISTS' | 'CONTRIB' | 'CARDS'
  >('RATING');

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [playersLoading, setPlayersLoading] = useState<boolean>(false);
  const [playersLoadedForLeague, setPlayersLoadedForLeague] = useState<string>('');
  const [cardsLoadedForLeague, setCardsLoadedForLeague] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [leagueTitle, setLeagueTitle] = useState<string>('Trendyol Süper Lig');
  const [leagueLogo, setLeagueLogo] = useState<string>('');
  const [standingsGroups, setStandingsGroups] = useState<StandingGroup[]>([]);
  const [selectedGroupKey, setSelectedGroupKey] = useState<string>('0');
  const [fixtures, setFixtures] = useState<SeasonFixture[]>([]);
  const [rounds, setRounds] = useState<RoundOption[]>([]);
  const [selectedRoundKey, setSelectedRoundKey] = useState<string>('');

  const [playerStats, setPlayerStats] = useState<PlayerStatsBundle>(EMPTY_PLAYER_STATS);
  const playersMemoryCacheRef = useRef<Record<string, PlayerStatsBundle>>({});
  const [hasLiveMatch, setHasLiveMatch] = useState<boolean>(false);
  const [lastUpdatedText, setLastUpdatedText] = useState<string>('');

  const [tableScope, setTableScope] = useState<'ALL' | 'HOME' | 'AWAY'>('ALL');
  const [spotlightFixtureId, setSpotlightFixtureId] = useState<number | null>(null);

  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [teamModalSection, setTeamModalSection] = useState<'FIXTURES' | 'SQUAD'>('FIXTURES');

  // ADMİN CANLI LOGO MÜDAHALE STATE'LERİ
  const [logoOverrides, setLogoOverrides] = useState<Record<string, ClubLogoOverride>>({});
  const [isLogoAdminOpen, setIsLogoAdminOpen] = useState<boolean>(false);
  const [logoAdminSearch, setLogoAdminSearch] = useState<string>('');
  const [logoAdminFilter, setLogoAdminFilter] = useState<'LEAGUE' | 'CUSTOM'>('LEAGUE');
  const [editingClubName, setEditingClubName] = useState<string>('');
  const [editingApiLogo, setEditingApiLogo] = useState<string>('');
  const [draftLogoUrl, setDraftLogoUrl] = useState<string>('');
  const [draftLogoEffect, setDraftLogoEffect] = useState<LogoVisualEffect>('none');
  const [logoSaving, setLogoSaving] = useState<boolean>(false);
  const [logoStatusMsg, setLogoStatusMsg] = useState<string>('');

  const syncAllFollowedFromLocal = () => {
    const defaultFavs = ['TR_203', 'TR_204', 'UEFA_2', 'UEFA_3', 'UEFA_848'];
    try {
      const rawFollowed = localStorage.getItem(FOLLOWED_LEAGUES_STORAGE_KEY);
      if (rawFollowed) {
        const parsed = JSON.parse(rawFollowed);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setFollowedMenuKeys(parsed.filter((x) => typeof x === 'string'));
        } else {
          setFollowedMenuKeys(defaultFavs);
        }
      } else {
        setFollowedMenuKeys(defaultFavs);
        localStorage.setItem(FOLLOWED_LEAGUES_STORAGE_KEY, JSON.stringify(defaultFavs));
      }
    } catch {}

    try {
      const rawTeams = localStorage.getItem('etml_world_followed_teams_v1');
      if (rawTeams) {
        const parsedT = JSON.parse(rawTeams);
        if (Array.isArray(parsedT)) setFollowedTeamsList(parsedT);
      }
    } catch {}

    try {
      const rawPlayers = localStorage.getItem('etml_world_followed_players_v1');
      if (rawPlayers) {
        const parsedP = JSON.parse(rawPlayers);
        if (Array.isArray(parsedP)) setFollowedPlayersList(parsedP);
      }
    } catch {}
  };

  useEffect(() => {
    syncAllFollowedFromLocal();

    const applyLeagueJump = (apiIdRaw?: string | null) => {
      const targetId = String(apiIdRaw || '').trim();
      if (!targetId) return;
      const direct = LEAGUES_MENU.find((m) => m.defaultApiId === targetId);
      if (direct) {
        setSelectedMenuKey(direct.menuKey);
        setSelectedLeagueId(direct.defaultApiId);
        return;
      }
      const subMatch = LEAGUES_MENU.find((m) =>
        m.subLeagues?.some((s) => s.id === targetId)
      );
      if (subMatch) {
        setSelectedMenuKey(subMatch.menuKey);
        setSelectedLeagueId(targetId);
      }
    };

    try {
      const pendingId = localStorage.getItem('etml_jump_world_league_id');
      if (pendingId) {
        localStorage.removeItem('etml_jump_world_league_id');
        applyLeagueJump(pendingId);
      }
    } catch {}

    const onJumpEvt = (ev: Event) => {
      applyLeagueJump((ev as CustomEvent<string>).detail);
    };
    window.addEventListener('etml-jump-world-league', onJumpEvt);
    window.addEventListener('etml-follow-sync', syncAllFollowedFromLocal);
    window.addEventListener('storage', syncAllFollowedFromLocal);
    return () => {
      window.removeEventListener('etml-jump-world-league', onJumpEvt);
      window.removeEventListener('etml-follow-sync', syncAllFollowedFromLocal);
      window.removeEventListener('storage', syncAllFollowedFromLocal);
    };
  }, []);

  const broadcastFollowSync = () => {
    try {
      window.dispatchEvent(new Event('etml-follow-sync'));
    } catch {}
  };

  const toggleFollowLeague = (menuKey: string) => {
    setFollowedMenuKeys((prev) => {
      const exists = prev.includes(menuKey);
      const next = exists ? prev.filter((k) => k !== menuKey) : [menuKey, ...prev];
      try {
        localStorage.setItem(FOLLOWED_LEAGUES_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      setTimeout(broadcastFollowSync, 0);
      return next;
    });
  };

  const toggleFollowClub = (club: {
    teamId: number;
    name: string;
    leagueId: string;
    leagueTitle: string;
    logo: string;
  }) => {
    if (!club.teamId) return;
    setFollowedTeamsList((prev) => {
      const exists = prev.some((t) => t.teamId === club.teamId);
      const next = exists ? prev.filter((t) => t.teamId !== club.teamId) : [club, ...prev];
      try {
        localStorage.setItem('etml_world_followed_teams_v1', JSON.stringify(next));
      } catch {}
      setTimeout(broadcastFollowSync, 0);
      return next;
    });
  };

  const toggleFollowFootballer = (pl: {
    playerId: number;
    name: string;
    photo: string;
    teamId: number;
    teamName: string;
    teamLogo: string;
  }) => {
    if (!pl.playerId) return;
    setFollowedPlayersList((prev) => {
      const exists = prev.some((p) => p.playerId === pl.playerId);
      const next = exists ? prev.filter((p) => p.playerId !== pl.playerId) : [pl, ...prev];
      try {
        localStorage.setItem('etml_world_followed_players_v1', JSON.stringify(next));
      } catch {}
      setTimeout(broadcastFollowSync, 0);
      return next;
    });
  };

  useEffect(() => {
    const incoming = [
      ...playerStats.topScorers,
      ...playerStats.topAssists,
      ...playerStats.topContributions
    ];
    if (incoming.length === 0) return;
    try {
      const rawPool = localStorage.getItem('etml_known_players_pool_v1');
      const prevPool: any[] = rawPool ? JSON.parse(rawPool) : [];
      const byId = new Map<number, any>();
      (Array.isArray(prevPool) ? prevPool : []).forEach((x) => {
        if (x?.playerId > 0) byId.set(Number(x.playerId), x);
      });
      incoming.forEach((p) => {
        if (p.playerId > 0 && !byId.has(p.playerId)) {
          byId.set(p.playerId, {
            playerId: p.playerId,
            name: p.playerName,
            photo: p.playerPhoto,
            teamId: p.teamId,
            teamName: p.teamName,
            teamLogo: p.teamLogo
          });
        }
      });
      localStorage.setItem(
        'etml_known_players_pool_v1',
        JSON.stringify(Array.from(byId.values()).slice(0, 260))
      );
    } catch {}
  }, [playerStats]);

  useEffect(() => {
    try {
      const localCached = localStorage.getItem('etml_ligler_logo_overrides_v1');
      if (localCached) {
        const parsed = JSON.parse(localCached);
        if (parsed && typeof parsed === 'object') {
          setLogoOverrides(parsed);
          publishGlobalLogoOverrides(parsed);
        }
      }
    } catch {}

    const syncFromCloud = async () => {
      try {
        const { data: files, error } = await supabase.storage
          .from('etml-siren')
          .list('ligler-logos', { limit: 30 });
        if (error || !files || files.length === 0) return;

        const latestCfg = files
          .filter((f) => f.name.startsWith('logos-cfg-') && f.name.endsWith('.json'))
          .sort((a, b) => b.name.localeCompare(a.name))[0];
        if (!latestCfg) return;

        const { data: pub } = supabase.storage
          .from('etml-siren')
          .getPublicUrl(`ligler-logos/${latestCfg.name}`);
        if (!pub?.publicUrl) return;

        const res = await fetch(`${pub.publicUrl}?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const cloudMap = await res.json();
        if (cloudMap && typeof cloudMap === 'object') {
          setLogoOverrides(cloudMap);
          publishGlobalLogoOverrides(cloudMap);
          localStorage.setItem('etml_ligler_logo_overrides_v1', JSON.stringify(cloudMap));
        }
      } catch {}
    };

    syncFromCloud();
  }, []);

  useEffect(() => {
    if (!isAdminUser) return;
    const handleOpenStudio = () => setIsLogoAdminOpen(true);
    try {
      if (sessionStorage.getItem('etml_open_logo_admin_pending') === '1') {
        sessionStorage.removeItem('etml_open_logo_admin_pending');
        setIsLogoAdminOpen(true);
      }
    } catch {}
    window.addEventListener('etml-open-logo-admin', handleOpenStudio);
    return () => window.removeEventListener('etml-open-logo-admin', handleOpenStudio);
  }, [isAdminUser]);

  const openClubInLogoEditor = (teamName: string, apiLogo: string) => {
    const key = normalizeClubKey(teamName);
    const existing = logoOverrides[key];
    setEditingClubName(teamName);
    setEditingApiLogo(apiLogo || '');
    setDraftLogoUrl(existing?.url || '');
    setDraftLogoEffect(existing?.effect || 'none');
    setLogoStatusMsg('');
    setIsLogoAdminOpen(true);
  };

  useEffect(() => {
    const firstRow = standingsGroups[0]?.rows?.[0];
    if (isLogoAdminOpen && !editingClubName && firstRow) {
      openClubInLogoEditor(firstRow.teamName, firstRow.teamLogo);
    }
  }, [isLogoAdminOpen, editingClubName, standingsGroups]);

  const persistLogoOverridesToCloud = async (
    nextMap: Record<string, ClubLogoOverride>,
    successText: string
  ) => {
    setLogoSaving(true);
    setLogoStatusMsg('');
    try {
      setLogoOverrides(nextMap);
      publishGlobalLogoOverrides(nextMap);
      localStorage.setItem('etml_ligler_logo_overrides_v1', JSON.stringify(nextMap));

      const newFileName = `logos-cfg-${Date.now()}.json`;
      const blob = new Blob([JSON.stringify(nextMap)], { type: 'application/json' });

      const { error: upErr } = await supabase.storage
        .from('etml-siren')
        .upload(`ligler-logos/${newFileName}`, blob, {
          contentType: 'application/json',
          upsert: true
        });

      if (upErr) {
        setLogoStatusMsg(`⚠️ Tarayıcıya kaydedildi ancak bulut hatası: ${upErr.message}`);
      } else {
        const { data: oldFiles } = await supabase.storage
          .from('etml-siren')
          .list('ligler-logos', { limit: 40 });
        const toDelete = (oldFiles || [])
          .filter((f) => f.name.startsWith('logos-cfg-') && f.name !== newFileName)
          .map((f) => `ligler-logos/${f.name}`);
        if (toDelete.length > 0) {
          await supabase.storage.from('etml-siren').remove(toDelete);
        }
        setLogoStatusMsg(successText);
      }
    } catch (e: any) {
      setLogoStatusMsg(`❌ Hata: ${e?.message || 'Kaydedilemedi'}`);
    } finally {
      setLogoSaving(false);
    }
  };

  const handleSaveClubLogoOverride = async () => {
    if (!editingClubName.trim()) return;
    const key = normalizeClubKey(editingClubName);
    const cleanUrl = draftLogoUrl.trim();
    const nextMap = { ...logoOverrides };

    if (!cleanUrl && draftLogoEffect === 'none') {
      delete nextMap[key];
    } else {
      nextMap[key] = {
        teamName: editingClubName.trim(),
        url: cleanUrl || undefined,
        effect: draftLogoEffect,
        updatedAt: new Date().toISOString()
      };
    }

    await persistLogoOverridesToCloud(
      nextMap,
      `✅ ${editingClubName} logosu güncellendi! Tüm yarışmacılarda aktif.`
    );
  };

  const handleResetClubLogoOverride = async () => {
    if (!editingClubName.trim()) return;
    const key = normalizeClubKey(editingClubName);
    const nextMap = { ...logoOverrides };
    delete nextMap[key];
    setDraftLogoUrl('');
    setDraftLogoEffect('none');
    await persistLogoOverridesToCloud(
      nextMap,
      `↺ ${editingClubName} orijinal API logosuna döndürüldü.`
    );
  };

  const fetchLeagueSeason = async (leagueIdToLoad: string, isInitialLoad = false, force = false) => {
    if (isInitialLoad) setLoading(true);
    else setRefreshing(true);

    try {
      const url = `/api/lig-tablosu?league=${leagueIdToLoad}&season=2026&t=${Date.now()}${
        force ? '&force=1' : ''
      }`;
      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json();

      if (data?.error) {
        setErrorMsg(data.error);
      } else {
        setErrorMsg('');
        setLeagueTitle(data.leagueName || 'Lig');
        setLeagueLogo(data.leagueLogo || '');
        const incomingGroups: StandingGroup[] = Array.isArray(data.standingsGroups)
          ? data.standingsGroups
          : [];
        setStandingsGroups(incomingGroups);
        const incomingFixtures: SeasonFixture[] = Array.isArray(data.fixtures)
          ? data.fixtures
          : [];
        if (isInitialLoad) {
          setSelectedGroupKey(incomingGroups[0]?.groupKey || '0');
          setMainViewTab('OVERVIEW');
        }
        setFixtures(incomingFixtures);
        const incomingRounds: RoundOption[] = Array.isArray(data.rounds) ? data.rounds : [];
        setRounds(incomingRounds);
        setHasLiveMatch(Boolean(data.hasLiveMatch));

        if (isInitialLoad && data.currentRoundKey) {
          setSelectedRoundKey(data.currentRoundKey);
        } else if (isInitialLoad && incomingRounds.length > 0) {
          setSelectedRoundKey(incomingRounds[incomingRounds.length - 1].key);
        }
        const nowTr = new Date().toLocaleTimeString('tr-TR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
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

  const fetchLeaguePlayers = async (leagueIdToLoad: string, force = false) => {
    if (!force && playersMemoryCacheRef.current[leagueIdToLoad]) {
      setPlayerStats((prev) => ({
        ...prev,
        ...playersMemoryCacheRef.current[leagueIdToLoad]
      }));
      setPlayersLoadedForLeague(leagueIdToLoad);
      return;
    }

    setPlayersLoading(true);
    try {
      const url = `/api/lig-tablosu?mode=players&league=${leagueIdToLoad}&season=2026${
        force ? '&force=1' : ''
      }`;
      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json();
      if (!data?.error && data?.playerStats) {
        const nextBundle: PlayerStatsBundle = {
          topScorers: data.playerStats.topScorers || [],
          topAssists: data.playerStats.topAssists || [],
          topContributions: data.playerStats.topContributions || [],
          topYellowCards: [],
          topRedCards: []
        };
        playersMemoryCacheRef.current[leagueIdToLoad] = nextBundle;
        setPlayerStats((prev) => ({
          ...prev,
          topScorers: nextBundle.topScorers,
          topAssists: nextBundle.topAssists,
          topContributions: nextBundle.topContributions
        }));
        setPlayersLoadedForLeague(leagueIdToLoad);
      }
    } catch {}
    setPlayersLoading(false);
  };

  const fetchLeagueCards = async (leagueIdToLoad: string) => {
    setPlayersLoading(true);
    try {
      const res = await fetch(`/api/lig-tablosu?mode=cards&league=${leagueIdToLoad}&season=2026`, {
        cache: 'no-store'
      });
      const data = await res.json();
      if (!data?.error) {
        setPlayerStats((prev) => ({
          ...prev,
          topYellowCards: data.topYellowCards || [],
          topRedCards: data.topRedCards || []
        }));
        setCardsLoadedForLeague(leagueIdToLoad);
      }
    } catch {}
    setPlayersLoading(false);
  };

  const shouldPollEvery30s = useMemo(() => {
    if (hasLiveMatch) return true;
    const nowMs = Date.now();
    return fixtures.some((f) => {
      if (FINISHED_SET.has(f.statusShort) || f.statusShort === 'PST' || f.statusShort === 'CANC') {
        return false;
      }
      if (LIVE_SET.has(f.statusShort)) return true;
      const ts = f.timestamp > 0 && f.timestamp < 1e12 ? f.timestamp * 1000 : f.timestamp;
      if (!ts) return false;
      return nowMs >= ts - 10 * 60_000 && nowMs <= ts + 3.5 * 3600_000;
    });
  }, [hasLiveMatch, fixtures]);

  useEffect(() => {
    setSelectedTeamId(null);
    setSpotlightFixtureId(null);
    const memPlayers = playersMemoryCacheRef.current[selectedLeagueId];
    setPlayerStats(memPlayers || EMPTY_PLAYER_STATS);
    setPlayersLoadedForLeague(memPlayers ? selectedLeagueId : '');
    setCardsLoadedForLeague('');
    fetchLeagueSeason(selectedLeagueId, true, false);
  }, [selectedLeagueId]);

  useEffect(() => {
    if (
      (mainViewTab === 'OVERVIEW' || mainViewTab === 'PLAYERS' || mainViewTab === 'SEASONS') &&
      playersLoadedForLeague !== selectedLeagueId
    ) {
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
    mainViewTab,
    playerLeaderTab,
    selectedLeagueId,
    playersLoadedForLeague,
    cardsLoadedForLeague
  ]);

  useEffect(() => {
    if (!shouldPollEvery30s) return;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const trNow = new Date(Date.now() + 3 * 3600_000);
      const h = trNow.getUTCHours();
      const m = trNow.getUTCMinutes();
      if (h >= 2 && (h < 12 || (h === 12 && m < 59))) return;
      fetchLeagueSeason(selectedLeagueId, false, false);
    }, 30_000);
    return () => clearInterval(timer);
  }, [selectedLeagueId, shouldPollEvery30s]);

  const nextOpponentByTeam = useMemo(() => {
    const map = new Map<
      number,
      { fixture: SeasonFixture; oppName: string; oppLogo: string; isHome: boolean }
    >();
    const nowCutoff = Date.now() - 4 * 3600_000;

    fixtures.forEach((f) => {
      if (FINISHED_SET.has(f.statusShort) || LIVE_SET.has(f.statusShort)) return;
      if (f.statusShort === 'PST' || f.statusShort === 'CANC') return;
      const tsMs = f.timestamp > 0 && f.timestamp < 1e12 ? f.timestamp * 1000 : f.timestamp;
      if (tsMs > 0 && tsMs < nowCutoff) return;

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

  const topRatedPlayers = useMemo(() => {
    const byId = new Map<string, PlayerStatRow>();
    [
      ...playerStats.topScorers,
      ...playerStats.topAssists,
      ...playerStats.topContributions
    ].forEach((p) => {
      const k = p.playerId > 0 ? String(p.playerId) : `${p.playerName}-${p.teamName}`;
      const existing = byId.get(k);
      if (!existing || parseRatingNum(p.rating) > parseRatingNum(existing.rating)) {
        byId.set(k, p);
      }
    });

    return Array.from(byId.values())
      .map((p) => {
        const rawR = parseRatingNum(p.rating);
        const derived =
          rawR > 0
            ? rawR
            : p.appearances > 0
            ? Math.min(
                8.95,
                6.85 + (p.goals * 0.22 + p.assists * 0.16) / Math.max(1, p.appearances / 3)
              )
            : 0;
        return {
          ...p,
          ratingNum: derived,
          ratingFormatted: derived > 0 ? derived.toFixed(2) : null
        };
      })
      .filter((p) => p.ratingNum > 0)
      .sort((a, b) => b.ratingNum - a.ratingNum || b.contributions - a.contributions);
  }, [playerStats]);

  const currentRoundIndex = useMemo(() => {
    const idx = rounds.findIndex((r) => r.key === selectedRoundKey);
    return idx >= 0 ? idx : 0;
  }, [rounds, selectedRoundKey]);

  const effectiveRoundKey = rounds[currentRoundIndex]?.key || selectedRoundKey;
  const effectiveRoundLabel = translateRoundShortTr(
    rounds[currentRoundIndex]?.label || effectiveRoundKey || ''
  );

  const roundFixtures = useMemo(
    () => fixtures.filter((f) => f.roundKey === effectiveRoundKey),
    [fixtures, effectiveRoundKey]
  );

  const teamOfTheWeekFormation = useMemo(() => {
    const roundTeamPerf = new Map<
      number,
      { gf: number; ga: number; won: boolean; cleanSheet: boolean; teamName: string; teamLogo: string }
    >();

    roundFixtures.forEach((m) => {
      if (!FINISHED_SET.has(m.statusShort) && !LIVE_SET.has(m.statusShort)) return;
      const hg = Number(m.homeGoals ?? 0);
      const ag = Number(m.awayGoals ?? 0);
      if (m.homeId) {
        roundTeamPerf.set(m.homeId, {
          gf: hg,
          ga: ag,
          won: hg > ag,
          cleanSheet: ag === 0,
          teamName: m.homeName,
          teamLogo: m.homeLogo
        });
      }
      if (m.awayId) {
        roundTeamPerf.set(m.awayId, {
          gf: ag,
          ga: hg,
          won: ag > hg,
          cleanSheet: hg === 0,
          teamName: m.awayName,
          teamLogo: m.awayLogo
        });
      }
    });

    const candidates = topRatedPlayers.map((p) => {
      const perf = roundTeamPerf.get(p.teamId);
      const boost = perf
        ? (perf.won ? 0.45 : 0) + (perf.cleanSheet ? 0.25 : 0) + Math.min(0.4, perf.gf * 0.1)
        : 0;
      const effRating = Math.min(9.6, p.ratingNum + boost * 0.35);
      return {
        ...p,
        weekScore: p.ratingNum + boost,
        displayRatingNum: effRating,
        displayRatingText: effRating.toFixed(1)
      };
    });

    candidates.sort((a, b) => b.weekScore - a.weekScore);

    const usedIds = new Set<string>();
    const toNode = (c: (typeof candidates)[0], slotId: string): TotwNode => {
      const uid = c.playerId > 0 ? String(c.playerId) : `${c.playerName}-${c.teamName}`;
      usedIds.add(uid);
      return {
        slotId,
        playerId: c.playerId,
        displayName: getShortPlayerLastName(c.playerName),
        fullName: c.playerName,
        photoUrl: c.playerPhoto,
        teamId: c.teamId,
        teamName: c.teamName,
        teamLogo: c.teamLogo,
        ratingText: c.displayRatingText,
        ratingNum: c.displayRatingNum
      };
    };

    const pickByRole = (roleMatcher: RegExp, count: number, prefix: string): TotwNode[] => {
      const picked: TotwNode[] = [];
      for (const c of candidates) {
        if (picked.length >= count) break;
        const uid = c.playerId > 0 ? String(c.playerId) : `${c.playerName}-${c.teamName}`;
        if (usedIds.has(uid)) continue;
        if (roleMatcher.test(String(c.position || ''))) {
          picked.push(toNode(c, `${prefix}-${picked.length}`));
        }
      }
      return picked;
    };

    const fwds = pickByRole(/attacker|forward|f/i, 3, 'FWD');
    const mids = pickByRole(/midfielder|m/i, 3, 'MID');
    const defs = pickByRole(/defender|d/i, 4, 'DEF');
    const gks = pickByRole(/goalkeeper|g/i, 1, 'GK');

    const fillRemainingFromPool = (arr: TotwNode[], target: number, prefix: string) => {
      for (const c of candidates) {
        if (arr.length >= target) break;
        const uid = c.playerId > 0 ? String(c.playerId) : `${c.playerName}-${c.teamName}`;
        if (usedIds.has(uid)) continue;
        arr.push(toNode(c, `${prefix}-fill-${arr.length}`));
      }
    };

    fillRemainingFromPool(fwds, 3, 'FWD');
    fillRemainingFromPool(mids, 3, 'MID');

    const cleanSheetTeams = Array.from(roundTeamPerf.entries())
      .sort(
        (a, b) =>
          Number(b[1].cleanSheet) - Number(a[1].cleanSheet) ||
          Number(b[1].won) - Number(a[1].won) ||
          b[1].gf - b[1].ga - (a[1].gf - a[1].ga)
      )
      .map(([tId, info]) => ({
        teamId: tId,
        teamName: info.teamName,
        teamLogo: info.teamLogo,
        ratingNum: info.cleanSheet && info.won ? 8.1 : info.cleanSheet ? 7.8 : 7.5
      }));

    const fallbackTeams =
      cleanSheetTeams.length > 0
        ? cleanSheetTeams
        : activeStandingsRows.slice(0, 6).map((r) => ({
            teamId: r.teamId,
            teamName: r.teamName,
            teamLogo: r.teamLogo,
            ratingNum: 7.6
          }));

    if (gks.length < 1 && fallbackTeams[0]) {
      const t0 = fallbackTeams[0];
      gks.push({
        slotId: 'GK-club',
        playerId: 0,
        displayName: getShortPlayerLastName(t0.teamName),
        fullName: `${t0.teamName} (GK)`,
        photoUrl: '',
        teamId: t0.teamId,
        teamName: t0.teamName,
        teamLogo: t0.teamLogo,
        ratingText: t0.ratingNum.toFixed(1),
        ratingNum: t0.ratingNum,
        isClubFallback: true
      });
    }

    fillRemainingFromPool(defs, 4, 'DEF');
    let fbIdx = 1;
    while (defs.length < 4 && fallbackTeams.length > 0) {
      const tf = fallbackTeams[fbIdx % fallbackTeams.length];
      fbIdx++;
      defs.push({
        slotId: `DEF-club-${defs.length}`,
        playerId: 0,
        displayName: getShortPlayerLastName(tf.teamName),
        fullName: tf.teamName,
        photoUrl: '',
        teamId: tf.teamId,
        teamName: tf.teamName,
        teamLogo: tf.teamLogo,
        ratingText: tf.ratingNum.toFixed(1),
        ratingNum: tf.ratingNum,
        isClubFallback: true
      });
    }

    const hasEnough = fwds.length + mids.length + defs.length + gks.length >= 7;
    return { hasEnough, fwds, mids, defs, gks };
  }, [topRatedPlayers, roundFixtures, activeStandingsRows]);

  const spotlightFixture = useMemo(() => {
    if (spotlightFixtureId) {
      const picked = fixtures.find((f) => f.id === spotlightFixtureId);
      if (picked) return picked;
    }
    const liveInRound = roundFixtures.find((f) => LIVE_SET.has(f.statusShort));
    if (liveInRound) return liveInRound;
    const anyLive = fixtures.find((f) => LIVE_SET.has(f.statusShort));
    if (anyLive) return anyLive;
    const upcoming = fixtures.find(
      (f) => !FINISHED_SET.has(f.statusShort) && f.statusShort !== 'PST' && f.statusShort !== 'CANC'
    );
    return upcoming || roundFixtures[0] || fixtures[0] || null;
  }, [spotlightFixtureId, fixtures, roundFixtures]);

  const leagueClubsForCalendar = useMemo(() => {
    const map = new Map<number, string>();
    allTeamsFlat.forEach((t) => {
      if (t.teamId && t.teamName) map.set(t.teamId, t.teamName);
    });
    fixtures.forEach((f) => {
      if (f.homeId && f.homeName && !map.has(f.homeId)) map.set(f.homeId, f.homeName);
      if (f.awayId && f.awayName && !map.has(f.awayId)) map.set(f.awayId, f.awayName);
    });
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  }, [allTeamsFlat, fixtures]);

  useEffect(() => {
    if (leagueClubsForCalendar.length > 0 && !calendarTeamId) {
      setCalendarTeamId(leagueClubsForCalendar[0].id);
    }
  }, [leagueClubsForCalendar, calendarTeamId]);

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
    setTeamModalSection(initialSection);
    setSelectedTeamId(teamId);
  };

  const triggerMatchModal = (f: { id: number; statusShort?: string }) => {
    if (!f?.id) return;
    setSpotlightFixtureId(f.id);
    const st = String(f.statusShort || '').toUpperCase();
    const mappedSt = LIVE_SET.has(st) ? 'LIVE' : FINISHED_SET.has(st) ? 'FT' : st || 'NS';
    onOpenMatch(f.id, mappedSt);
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
      teamLogo: fallbackLogo
    };
  }, [selectedTeamId, allTeamsFlat, fixtures]);

  const activeMenuObj =
    LEAGUES_MENU.find((m) => m.menuKey === selectedMenuKey) || LEAGUES_MENU[0];
  const isCurrentFollowed = followedMenuKeys.includes(activeMenuObj.menuKey);

  const isLight = visualMode === 'ebook-light';
  const displayLeagueTitle = getDisplayLeagueTitle(selectedLeagueId, leagueTitle);
  const resolvedHeaderLogo = getCustomLeagueTheme(displayLeagueTitle)?.logoUrl || leagueLogo;
  const leagueLogoStyle = getCustomLeagueTheme(displayLeagueTitle)?.logoUrl
    ? undefined
    : getLeagueLogoFilterStyle(selectedLeagueId, isLight);

  const ui = isLight
    ? {
        cardBg: 'bg-[#ffffff] border-[#d6d5d0]',
        subBg: 'bg-[#eef1f6]',
        divider: 'divide-[#e2e1dc] border-[#d6d5d0]',
        rowHover: 'hover:bg-[#f3f4f6]',
        muted: 'text-[#525b6b]',
        pillActive: 'bg-[#0f172a] text-[#ffffff] border-[#0f172a]',
        pillIdle: 'bg-[#ffffff] text-[#1e293b] border-[#cbd2de] hover:border-[#0f172a]',
        winBadge: 'bg-[#00985f] text-white',
        drawBadge: 'bg-[#6b7280] text-white',
        loseBadge: 'bg-[#d9383a] text-white',
        liveText: 'text-[#008f58] font-bold',
        ptsHeadBg: 'bg-[#e2e6ee] text-[#0f172a]',
        ptsCellBg: 'bg-[#eef0f4] text-[#000000]',
        tabActiveBorder: 'border-[#0f172a] text-[#0f172a]',
        tabIdleText: 'border-transparent text-[#64748b] hover:text-[#0f172a]'
      }
    : visualMode === 'etml-classic'
    ? {
        cardBg: 'bg-[#071126] border-[#1e293b]',
        subBg: 'bg-[#0c1a38]',
        divider: 'divide-[#1e293b]/80 border-[#1e293b]',
        rowHover: 'hover:bg-[#10224a]/70',
        muted: 'text-[#94a3b8]',
        pillActive: 'bg-[#15368a] text-[#ffffff] border-[#60a5fa]/80',
        pillIdle:
          'bg-[#040917] text-[#cbd5e1] border-[#1e293b] hover:border-[#38bdf8]/60 hover:text-white',
        winBadge: 'bg-[#00985f] text-white',
        drawBadge: 'bg-[#55585e] text-white',
        loseBadge: 'bg-[#d9383a] text-white',
        liveText: 'text-[#34d399] font-bold',
        ptsHeadBg: 'bg-[#15368a] text-[#ffffff]',
        ptsCellBg: 'bg-[#102a6b]/85 text-[#ffffff]',
        tabActiveBorder: 'border-[#38bdf8] text-white',
        tabIdleText: 'border-transparent text-[#94a3b8] hover:text-white'
      }
    : visualMode === 'ebook-dark'
    ? {
        cardBg: 'bg-[#121212] border-[#262626]',
        subBg: 'bg-[#1d1d1d]',
        divider: 'divide-[#222222] border-[#262626]',
        rowHover: 'hover:bg-[#1b1b1b]',
        muted: 'text-[#9a9a9a]',
        pillActive: 'bg-[#ffffff] text-[#000000] border-[#ffffff]',
        pillIdle: 'bg-[#161616] text-[#c4c4c4] border-[#2e2e2e] hover:border-[#ffffff]',
        winBadge: 'bg-[#00985f] text-white',
        drawBadge: 'bg-[#55585e] text-white',
        loseBadge: 'bg-[#d9383a] text-white',
        liveText: 'text-[#00c47c] font-bold',
        ptsHeadBg: 'bg-[#1d1d1d] text-[#ffffff]',
        ptsCellBg: 'bg-[#171717] text-[#ffffff]',
        tabActiveBorder: 'border-white text-white',
        tabIdleText: 'border-transparent text-[#9a9a9a] hover:text-white'
      }
    : {
        cardBg: 'bg-[#1a1a1a] border-[#2a2a2a]',
        subBg: 'bg-[#242424]',
        divider: 'divide-[#262626] border-[#2a2a2a]',
        rowHover: 'hover:bg-[#232323]',
        muted: 'text-[#9e9e9e]',
        pillActive: 'bg-[#ffffff] text-[#0f0f0f] border-[#ffffff]',
        pillIdle:
          'bg-[#1f1f1f] text-[#c4c4c4] border-[#303030] hover:bg-[#292929] hover:text-white',
        winBadge: 'bg-[#00985f] text-white',
        drawBadge: 'bg-[#55585e] text-white',
        loseBadge: 'bg-[#d9383a] text-white',
        liveText: 'text-[#00c47c] font-bold',
        ptsHeadBg: 'bg-[#262626] text-[#ffffff]',
        ptsCellBg: 'bg-[#222222] text-[#ffffff]',
        tabActiveBorder: 'border-white text-white',
        tabIdleText: 'border-transparent text-[#9e9e9e] hover:text-white'
      };

  const totalTeamsCount = activeStandingsRows.length || 18;
  const hasStandings = activeStandingsRows.length > 0;
  const showBracketTab = !hasStandings || CUP_OR_UEFA_IDS.has(selectedLeagueId);

  const activeLegendItems = useMemo(() => {
    const seen = new Map<string, string>();
    activeStandingsRows.forEach((r) => {
      const z = resolveFotmobZone(r.description, r.displayRank, totalTeamsCount, selectedLeagueId);
      if (z.label && z.barColor && !seen.has(z.label)) {
        seen.set(z.label, z.barColor);
      }
    });
    return Array.from(seen.entries()).map(([label, color]) => ({ label, color }));
  }, [activeStandingsRows, totalTeamsCount, selectedLeagueId]);

  const fotmobNavTabs: { key: FotmobLeagueTab; label: string }[] = [
    { key: 'OVERVIEW', label: 'Genel bakış' },
    ...(hasStandings ? [{ key: 'STANDINGS' as const, label: 'Tablo' }] : []),
    ...(showBracketTab ? [{ key: 'BRACKET' as const, label: 'Eleme Aşaması' }] : []),
    { key: 'MATCHES', label: 'Maçlar' },
    { key: 'PLAYERS', label: 'Oyuncu istatistikleri' },
    { key: 'LEAGUE_STATS', label: 'Takım istatistikleri' },
    { key: 'SEASONS', label: 'Sezonlar' }
  ];

  const handleDownloadCalendarIcs = () => {
    let targetList: SeasonFixture[] = [];
    let fileSuffix = 'hafta';

    if (calendarScope === 'ROUND') {
      targetList = roundFixtures.length > 0 ? roundFixtures : fixtures.slice(0, 18);
      fileSuffix = normalizeClubKey(effectiveRoundLabel || 'hafta')
        .toLowerCase()
        .replace(/\s+/g, '-');
    } else if (calendarScope === 'TEAM' && calendarTeamId > 0) {
      targetList = fixtures.filter(
        (f) => f.homeId === calendarTeamId || f.awayId === calendarTeamId
      );
      const tName =
        leagueClubsForCalendar.find((c) => c.id === calendarTeamId)?.name || 'kulup';
      fileSuffix = normalizeClubKey(tName).toLowerCase().replace(/\s+/g, '-');
    } else {
      const cutoff = Date.now() - 6 * 3600_000;
      const upcoming = fixtures.filter((f) => {
        if (FINISHED_SET.has(f.statusShort)) return false;
        const ms = f.timestamp > 0 && f.timestamp < 1e12 ? f.timestamp * 1000 : f.timestamp;
        return !ms || ms >= cutoff;
      });
      targetList = upcoming.length > 0 ? upcoming : fixtures;
      fileSuffix = '2026-2027-fikstur';
    }

    if (targetList.length === 0) {
      setCalendarToast('⚠️ Eşitlenecek maç bulunamadı.');
      return;
    }

    const icsText = buildFixturesIcsContent(
      displayLeagueTitle,
      targetList,
      calendarReminder15m
    );
    const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const cleanLg = normalizeClubKey(displayLeagueTitle).toLowerCase().replace(/\s+/g, '-');
    a.href = url;
    a.download = `etml-${cleanLg}-${fileSuffix}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setCalendarToast(`✅ ${targetList.length} maç takvim dosyası (.ics) olarak indirildi.`);
  };

  // ORTAK FOTMOB PUAN TABLOSU (TAKIM SATIRINDA ☆/★ TAKİP YILDIZIYLA BİRLİKTE)
  const renderFotmobStandingsCard = (showNextMatchCol: boolean) => (
    <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
      <div
        className={`px-3.5 sm:px-5 py-2.5 border-b ${ui.divider} flex flex-wrap items-center justify-between gap-2`}
      >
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
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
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
        <div className="w-full overflow-x-auto">
          <table className="etml-wlp-ls-table w-full table-fixed sm:table-auto text-left border-collapse tabular-nums">
            <thead>
              <tr
                className={`border-b ${ui.divider} text-[10.5px] sm:text-[11px] font-semibold ${ui.muted}`}
              >
                <th className="py-2.5 pl-2.5 pr-1 sm:pl-3.5 sm:pr-1.5 w-[24px] sm:w-8 text-center">
                  #
                </th>
                <th className="py-2.5 pl-1 pr-1 sm:px-2 w-auto">Takım</th>
                <th className="py-2.5 px-0.5 sm:px-1.5 text-center w-[23px] sm:w-8">O</th>
                <th className="py-2.5 px-0.5 sm:px-1.5 text-center w-[21px] sm:w-8">G</th>
                <th className="py-2.5 px-0.5 sm:px-1.5 text-center w-[21px] sm:w-8">B</th>
                <th className="py-2.5 px-0.5 sm:px-1.5 text-center w-[21px] sm:w-8">M</th>
                <th className="py-2.5 px-0.5 sm:px-2 text-center w-[36px] sm:w-12">+/-</th>
                <th className="py-2.5 px-0.5 sm:px-1.5 text-center w-[28px] sm:w-9">AV</th>
                <th
                  className={`py-2.5 px-1 sm:px-2 text-center w-[30px] sm:w-11 font-extrabold ${ui.ptsHeadBg}`}
                >
                  P
                </th>
                <th className="etml-wlp-ls-cell py-2.5 px-2.5 text-left w-[124px] hidden md:table-cell">
                  Son 5
                </th>
                {showNextMatchCol && (
                  <th className="etml-wlp-ls-cell py-2.5 pl-1.5 pr-3 text-left w-[144px] hidden xl:table-cell">
                    Sonraki
                  </th>
                )}
              </tr>
            </thead>
            <tbody className={`divide-y ${ui.divider} text-[12px] sm:text-[13px]`}>
              {activeStandingsRows.map((row) => {
                const zone = resolveFotmobZone(
                  row.description,
                  row.displayRank,
                  totalTeamsCount,
                  selectedLeagueId
                );

                const livePillCls =
                  row.liveMatch?.state === 'WIN'
                    ? ui.winBadge
                    : row.liveMatch?.state === 'LOSE'
                    ? ui.loseBadge
                    : ui.drawBadge;

                const isClubFav = followedTeamsList.some((t) => t.teamId === row.teamId);

                return (
                  <tr
                    key={row.teamId}
                    onClick={() => openTeamModal(row.teamId, 'FIXTURES')}
                    className={`${ui.rowHover} cursor-pointer transition-colors`}
                  >
                    <td className="py-2 pl-2.5 pr-1 sm:py-2.5 sm:pl-3.5 sm:pr-1.5 text-center relative font-semibold">
                      {zone.barColor && (
                        <span
                          style={{ backgroundColor: zone.barColor }}
                          className="absolute left-0 top-1 bottom-1 w-[3.5px] rounded-r"
                        />
                      )}
                      <span>{row.displayRank}</span>
                    </td>

                    <td className="py-1.5 pl-1 pr-1 sm:py-2.5 sm:px-2">
                      <div className="flex items-center justify-between gap-1 sm:gap-2">
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                          <ClubCrest
                            teamName={row.teamName}
                            apiLogo={row.teamLogo}
                            className="w-[18px] h-[18px] sm:w-[20px] sm:h-[20px] object-contain shrink-0"
                          />
                          <span className="font-semibold tracking-[-0.01em] leading-[1.15] truncate">
                            {row.teamName}
                          </span>
                          <button
                            type="button"
                            title="Takımı Takip Et / Çıkar"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFollowClub({
                                teamId: row.teamId,
                                name: row.teamName,
                                leagueId: selectedLeagueId,
                                leagueTitle: displayLeagueTitle,
                                logo: row.teamLogo
                              });
                            }}
                            className={`text-xs leading-none px-1 shrink-0 cursor-pointer transition-opacity ${
                              isClubFav
                                ? 'text-amber-400 opacity-100'
                                : `${ui.muted} opacity-45 hover:opacity-100`
                            }`}
                          >
                            {isClubFav ? '★' : '☆'}
                          </button>
                        </div>

                        {row.liveMatch && (
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              triggerMatchModal(row.liveMatch!.fixture);
                            }}
                            className={`shrink-0 px-1.5 py-[2px] rounded-[4px] text-[10px] sm:text-[11px] font-bold leading-none ${livePillCls}`}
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
                    <td
                      className={`py-2 px-0.5 sm:py-2.5 sm:px-2 text-center text-[11px] sm:text-[12px] font-medium ${ui.muted}`}
                    >
                      {row.goalsFor}-{row.goalsAgainst}
                    </td>
                    <td className="py-2 px-0.5 sm:py-2.5 sm:px-1.5 text-center font-semibold">
                      {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                    </td>

                    <td
                      className={`py-2 px-1 sm:py-2.5 sm:px-2 text-center font-extrabold ${ui.ptsCellBg}`}
                    >
                      {row.points}
                    </td>

                    <td className="etml-wlp-ls-cell py-2 px-2.5 hidden md:table-cell">
                      <div className="flex items-center gap-1">
                        {row.recentForm.map((ch: string, i: number) => {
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
                                className={`w-[19px] h-[19px] rounded-[4px] text-[10px] font-extrabold flex items-center justify-center ${cls}`}
                              >
                                {ch === 'W' ? 'G' : ch === 'D' ? 'B' : 'M'}
                              </span>
                              {isLatest && (
                                <span className="w-3 h-[2px] bg-current opacity-65 mt-0.5 rounded-full" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </td>

                    {showNextMatchCol && (
                      <td className="etml-wlp-ls-cell py-2 pl-1.5 pr-3 text-left hidden xl:table-cell">
                        {row.nextMatch ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              triggerMatchModal(row.nextMatch!.fixture);
                            }}
                            className="inline-flex items-center gap-1.5 max-w-[140px] rounded-lg px-1.5 py-0.5 -ml-1.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition-colors"
                          >
                            <ClubCrest
                              teamName={row.nextMatch.oppName}
                              apiLogo={row.nextMatch.oppLogo}
                              className="w-[18px] h-[18px] object-contain shrink-0"
                            />
                            <span className="text-[11.5px] font-semibold truncate">
                              {row.nextMatch.oppName}
                            </span>
                          </button>
                        ) : (
                          <span className={`text-[11px] ${ui.muted}`}>-</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {activeLegendItems.length > 0 && (
        <div
          className={`px-3.5 sm:px-5 py-2.5 border-t ${ui.divider} flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10.5px] sm:text-[11px] ${ui.muted}`}
        >
          {activeLegendItems.map((lg) => (
            <span key={lg.label} className="inline-flex items-center gap-1.5">
              <span
                style={{ backgroundColor: lg.color }}
                className="w-2 h-2 rounded-full inline-block shrink-0"
              />
              <span>{lg.label}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );

  // SAĞ SÜTUN 1: FOTMOB HAFTANIN TAKIMI (4-3-3 SAHA KARTI)
  const renderTeamOfTheWeekPitchCard = () => {
    const renderPitchNode = (node: TotwNode) => (
      <button
        key={node.slotId}
        type="button"
        onClick={() => {
          if (node.playerId > 0) {
            onOpenPlayer(
              node.playerId,
              node.fullName,
              node.photoUrl,
              node.teamName,
              node.teamLogo
            );
          } else if (node.teamId > 0) {
            openTeamModal(node.teamId, 'SQUAD');
          }
        }}
        title={`${node.fullName} (${node.teamName}) • ${node.ratingText}`}
        className="group flex flex-col items-center gap-1 min-w-0 max-w-[72px] cursor-pointer focus:outline-none"
      >
        <div className="relative w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center">
          <div className="w-full h-full rounded-full bg-[#1a221d] border border-white/25 overflow-hidden flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
            {node.photoUrl ? (
              <img
                src={node.photoUrl}
                alt={node.fullName}
                className="w-full h-full object-cover"
                loading="lazy"
              />
            ) : (
              <ClubCrest
                teamName={node.teamName}
                apiLogo={node.teamLogo}
                className="w-6 h-6 object-contain"
              />
            )}
          </div>

          {!node.isClubFallback && node.teamLogo && (
            <span className="absolute -bottom-0.5 -left-1 w-4 h-4 rounded-full bg-[#121614] p-[1.5px] border border-white/20 flex items-center justify-center shadow">
              <ClubCrest
                teamName={node.teamName}
                apiLogo={node.teamLogo}
                className="w-full h-full object-contain"
              />
            </span>
          )}

          <span
            className={`absolute -top-1 -right-2.5 px-1.5 py-[1px] rounded-full text-[9.5px] font-black leading-tight tabular-nums shadow ${getRatingBadgeClass(
              node.ratingNum
            )}`}
          >
            {node.ratingText}
          </span>
        </div>

        <span className="text-[10.5px] font-bold text-white/95 leading-tight truncate max-w-[70px] drop-shadow">
          {node.displayName}
        </span>
      </button>
    );

    return (
      <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
        <div className={`px-4 py-3 border-b ${ui.divider} flex items-center justify-between gap-2`}>
          <span className="text-[13px] font-extrabold tracking-tight">Haftanın takımı</span>
          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${ui.subBg} ${ui.muted}`}>
            4-3-3
          </span>
        </div>

        {rounds.length > 0 && (
          <div className={`px-3.5 py-2 border-b ${ui.divider} flex items-center justify-between gap-2`}>
            <span className="text-xs font-bold truncate">{effectiveRoundLabel || 'Hafta Seçimi'}</span>
            <select
              value={effectiveRoundKey}
              onChange={(e) => setSelectedRoundKey(e.target.value)}
              className={`rounded-lg px-2 py-1 text-[11px] font-bold outline-none border cursor-pointer ${ui.subBg}`}
            >
              {rounds.map((rd) => (
                <option key={rd.key} value={rd.key} className="bg-[#1c1c1c] text-white">
                  {translateRoundShortTr(rd.label)}
                </option>
              ))}
            </select>
          </div>
        )}

        {playersLoading && !teamOfTheWeekFormation.hasEnough ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Haftanın takımı hazırlanıyor...
          </div>
        ) : !teamOfTheWeekFormation.hasEnough ? (
          <div className={`p-6 text-center text-xs ${ui.muted}`}>
            Bu tur için henüz haftanın 11&apos;i verisi oluşmadı.
          </div>
        ) : (
          <div className="p-2.5">
            <div className="relative rounded-xl overflow-hidden bg-gradient-to-b from-[#1c2822] via-[#19241e] to-[#16201b] border border-white/10 px-2 py-4 flex flex-col justify-between gap-4 min-h-[330px] select-none">
              <div className="pointer-events-none absolute inset-x-16 top-0 h-11 border-b border-x border-white/[0.08] rounded-b-md" />
              <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-white/[0.08]" />
              <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border border-white/[0.08]" />
              <div className="pointer-events-none absolute inset-x-14 bottom-0 h-12 border-t border-x border-white/[0.08] rounded-t-md" />

              <div className="relative z-10 flex items-center justify-around px-2">
                {teamOfTheWeekFormation.fwds.map(renderPitchNode)}
              </div>

              <div className="relative z-10 flex items-center justify-around px-3">
                {teamOfTheWeekFormation.mids.map(renderPitchNode)}
              </div>

              <div className="relative z-10 flex items-center justify-between px-1">
                {teamOfTheWeekFormation.defs.map(renderPitchNode)}
              </div>

              <div className="relative z-10 flex items-center justify-center">
                {teamOfTheWeekFormation.gks.map(renderPitchNode)}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  // GENEL BAKIŞ SOL ALT: EN ÇOK PUAN ALAN • EN ÇOK GOL ATAN • EN ÇOK ASİST YAPAN 3'LÜ KART
  const renderOverviewThreeLeaderCards = () => {
    const cards: Array<{
      key: 'RATING' | 'GOALS' | 'ASSISTS';
      title: string;
      rows: Array<{
        player: PlayerStatRow;
        badgeText: string;
        isPill: boolean;
        pillCls: string;
      }>;
    }> = [
      {
        key: 'RATING',
        title: 'En çok puan alan',
        rows: topRatedPlayers.slice(0, 3).map((p) => ({
          player: p,
          badgeText: p.ratingFormatted || p.ratingNum.toFixed(2),
          isPill: true,
          pillCls: getRatingBadgeClass(p.ratingNum)
        }))
      },
      {
        key: 'GOALS',
        title: 'En çok gol atan',
        rows: playerStats.topScorers.slice(0, 3).map((p, idx) => ({
          player: p,
          badgeText: String(p.goals),
          isPill: idx === 0,
          pillCls: 'bg-[#e11d48] text-white'
        }))
      },
      {
        key: 'ASSISTS',
        title: 'En çok asist yapan',
        rows: playerStats.topAssists.slice(0, 3).map((p, idx) => ({
          player: p,
          badgeText: String(p.assists),
          isPill: idx === 0,
          pillCls: 'bg-[#e11d48] text-white'
        }))
      }
    ];

    if (!playersLoading && cards.every((c) => c.rows.length === 0)) {
      return null;
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {cards.map((card) => (
          <div
            key={card.key}
            className={`rounded-2xl border ${ui.cardBg} flex flex-col justify-between overflow-hidden`}
          >
            <div className="p-3.5">
              <div className="text-[12.5px] font-extrabold tracking-tight mb-3">
                {card.title}
              </div>

              {playersLoading && card.rows.length === 0 ? (
                <div className={`py-6 text-center text-[11px] ${ui.muted}`}>Yükleniyor...</div>
              ) : card.rows.length === 0 ? (
                <div className={`py-6 text-center text-[11px] ${ui.muted}`}>Veri yok</div>
              ) : (
                <div className="flex flex-col gap-3">
                  {card.rows.map(({ player, badgeText, isPill, pillCls }, idx) => {
                    const isPlFav = followedPlayersList.some(
                      (fp) => fp.playerId === player.playerId
                    );

                    return (
                      <div
                        key={`${card.key}-${player.playerId}-${idx}`}
                        onClick={() =>
                          player.playerId > 0 &&
                          onOpenPlayer(
                            player.playerId,
                            player.playerName,
                            player.playerPhoto,
                            player.teamName,
                            player.teamLogo
                          )
                        }
                        className="flex items-center justify-between gap-2 cursor-pointer group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {player.playerPhoto ? (
                            <img
                              src={player.playerPhoto}
                              alt={player.playerName}
                              className="w-8 h-8 rounded-full object-cover shrink-0 bg-black/30"
                              loading="lazy"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-black/25 flex items-center justify-center shrink-0 text-[11px] font-bold">
                              {idx + 1}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="text-[12.5px] font-bold truncate group-hover:text-[#00985f] transition-colors">
                                {player.playerName}
                              </span>
                              {player.playerId > 0 && (
                                <button
                                  type="button"
                                  title="Futbolcuyu Takip Et / Çıkar"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleFollowFootballer({
                                      playerId: player.playerId,
                                      name: player.playerName,
                                      photo: player.playerPhoto,
                                      teamId: player.teamId,
                                      teamName: player.teamName,
                                      teamLogo: player.teamLogo
                                    });
                                  }}
                                  className={`text-[11px] leading-none px-0.5 shrink-0 cursor-pointer ${
                                    isPlFav
                                      ? 'text-amber-400'
                                      : `${ui.muted} opacity-50 hover:opacity-100`
                                  }`}
                                >
                                  {isPlFav ? '★' : '☆'}
                                </button>
                              )}
                            </div>
                            <div className={`flex items-center gap-1 text-[11px] ${ui.muted}`}>
                              <ClubCrest
                                teamName={player.teamName}
                                apiLogo={player.teamLogo}
                                className="w-3.5 h-3.5 object-contain shrink-0"
                              />
                              <span className="truncate">{player.teamName}</span>
                            </div>
                          </div>
                        </div>

                        {isPill ? (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-black tabular-nums shrink-0 ${pillCls}`}
                          >
                            {badgeText}
                          </span>
                        ) : (
                          <span className="text-[13px] font-extrabold tabular-nums shrink-0 pr-1">
                            {badgeText}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setPlayerLeaderTab(card.key);
                setMainViewTab('PLAYERS');
              }}
              className={`w-full py-2.5 border-t ${ui.divider} text-[11.5px] font-bold ${ui.muted} ${ui.rowHover} text-center cursor-pointer transition-colors`}
            >
              Tümü
            </button>
          </div>
        ))}
      </div>
    );
  };

  // SAĞ SÜTUN 2: FOTMOB KOMPAKT HAFTALIK MAÇLAR KARTI
  const renderSidebarRoundFixturesCard = () => (
    <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
      <div className={`px-3.5 py-3 border-b ${ui.divider} flex items-center justify-between gap-2`}>
        <button
          type="button"
          onClick={() => {
            if (currentRoundIndex > 0) {
              setSelectedRoundKey(rounds[currentRoundIndex - 1].key);
            }
          }}
          disabled={currentRoundIndex <= 0}
          className={`w-7 h-7 rounded-full text-[11px] font-black border flex items-center justify-center disabled:opacity-30 cursor-pointer ${ui.pillIdle}`}
        >
          ◀
        </button>

        <select
          value={effectiveRoundKey}
          onChange={(e) => setSelectedRoundKey(e.target.value)}
          className="bg-transparent text-center text-[13px] font-extrabold outline-none cursor-pointer max-w-[180px] truncate"
        >
          {rounds.map((rd) => (
            <option key={rd.key} value={rd.key} className="bg-[#1c1c1c] text-white">
              {translateRoundShortTr(rd.label)}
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
          className={`w-7 h-7 rounded-full text-[11px] font-black border flex items-center justify-center disabled:opacity-30 cursor-pointer ${ui.pillIdle}`}
        >
          ▶
        </button>
      </div>

      <div className="pb-1.5">
        {roundFixtures.length === 0 ? (
          <div className={`py-8 text-center text-xs ${ui.muted}`}>
            Bu haftaya ait maç bulunamadı.
          </div>
        ) : (
          groupFixturesByTrDay(roundFixtures).map((grp) => (
            <div key={grp.dayKey} className="pt-2">
              <div className={`px-3.5 pb-1 text-[11px] font-bold ${ui.muted}`}>
                {grp.shortDay}
              </div>

              <div className={`divide-y ${ui.divider}`}>
                {grp.matches.map((m) => {
                  const st = getStatusDisplay(m);
                  const hasScore = st.isLive || st.isFin;

                  return (
                    <div
                      key={m.id}
                      onClick={() => triggerMatchModal(m)}
                      className={`px-3 py-2.5 flex items-center justify-between gap-1.5 cursor-pointer transition-colors tabular-nums ${ui.rowHover}`}
                    >
                      <div className="flex-1 min-w-0 flex items-center justify-end gap-1.5 text-right">
                        <span className="text-[11.5px] font-semibold truncate">
                          {m.homeName}
                        </span>
                        <ClubCrest
                          teamName={m.homeName}
                          apiLogo={m.homeLogo}
                          className="w-4 h-4 object-contain shrink-0"
                        />
                      </div>

                      <div className="w-[54px] shrink-0 flex flex-col items-center justify-center text-center">
                        {hasScore ? (
                          <>
                            <span
                              className={`text-[12px] font-extrabold leading-none ${
                                st.isLive ? 'text-[#26d07c]' : ''
                              }`}
                            >
                              {m.homeGoals ?? 0} - {m.awayGoals ?? 0}
                            </span>
                            <span
                              className={`text-[9.5px] font-bold mt-0.5 leading-none ${
                                st.isLive ? 'text-[#26d07c] animate-pulse' : ui.muted
                              }`}
                            >
                              {st.text}
                            </span>
                          </>
                        ) : (
                          <span className={`text-[11px] font-bold ${ui.muted}`}>{st.text}</span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 flex items-center justify-start gap-1.5 text-left">
                        <ClubCrest
                          teamName={m.awayName}
                          apiLogo={m.awayLogo}
                          className="w-4 h-4 object-contain shrink-0"
                        />
                        <span className="text-[11.5px] font-semibold truncate">
                          {m.awayName}
                        </span>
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
  );

  const curMenuIdx = Math.max(
    0,
    LEAGUES_MENU.findIndex((m) => m.menuKey === selectedMenuKey)
  );

  const stepLeague = (dir: -1 | 1) => {
    const nextIdx = (curMenuIdx + dir + LEAGUES_MENU.length) % LEAGUES_MENU.length;
    const nextItem = LEAGUES_MENU[nextIdx];
    setSelectedMenuKey(nextItem.menuKey);
    setSelectedLeagueId(nextItem.defaultApiId);
    setIsLeagueAccordionOpen(false);
  };

  const followedMenuObjects = useMemo(
    () =>
      followedMenuKeys
        .map((mk) => LEAGUES_MENU.find((m) => m.menuKey === mk))
        .filter((x): x is LeagueMenuItem => Boolean(x)),
    [followedMenuKeys]
  );

  const categoryTabsWithFollowed: { key: LeagueCategoryGroup; label: string }[] = [
    { key: 'ALL', label: `Tümü (${LEAGUES_MENU.length})` },
    ...(followedMenuObjects.length > 0
      ? [{ key: 'FOLLOWED' as const, label: `★ Takip (${followedMenuObjects.length})` }]
      : []),
    { key: 'TR', label: 'Türkiye' },
    { key: 'BIG5', label: 'Büyük Ligler' },
    { key: 'UEFA', label: 'UEFA & FIFA' },
    { key: 'CUPS', label: 'Ulusal Kupalar' },
    { key: 'EURO', label: 'Diğer Avrupa' }
  ];

  const allCurtainSections: {
    groupKey: Exclude<LeagueCategoryGroup, 'ALL'>;
    title: string;
    items: LeagueMenuItem[];
  }[] = [
    ...(followedMenuObjects.length > 0
      ? [
          {
            groupKey: 'FOLLOWED' as const,
            title: '★ Takip Edilen Ligler',
            items: followedMenuObjects
          }
        ]
      : []),
    {
      groupKey: 'TR',
      title: '🇹🇷 Türkiye Ligleri',
      items: LEAGUES_MENU.filter((m) => m.group === 'TR')
    },
    {
      groupKey: 'BIG5',
      title: "⭐ Avrupa'nın 5 Büyük Ligi",
      items: LEAGUES_MENU.filter((m) => m.group === 'BIG5')
    },
    {
      groupKey: 'UEFA',
      title: '🏆 UEFA & FIFA Küresel Kupaları',
      items: LEAGUES_MENU.filter((m) => m.group === 'UEFA')
    },
    {
      groupKey: 'CUPS',
      title: '🥇 Avrupa Ulusal Kupaları',
      items: LEAGUES_MENU.filter((m) => m.group === 'CUPS')
    },
    {
      groupKey: 'EURO',
      title: '🌍 Diğer Avrupa Ligleri',
      items: LEAGUES_MENU.filter((m) => m.group === 'EURO')
    }
  ];

  const sectionsForCurtain = allCurtainSections.filter(
    (sec) => categoryFilter === 'ALL' || sec.groupKey === categoryFilter
  );

  return (
    <div className="etml-wlp-wrap w-full lg:w-[min(1240px,calc(100vw-2.5rem))] lg:relative lg:left-1/2 lg:-translate-x-1/2 flex flex-col gap-3.5">
      <style
        dangerouslySetInnerHTML={{
          __html: `
            .etml-wlp-ls-only { display: none; }
            @media (orientation: landscape) and (max-height: 540px) {
              .etml-wlp-wrap { width: 100% !important; left: 0 !important; transform: none !important; gap: 5px !important; }
              .etml-wlp-ls-topbox { padding: 6px 10px !important; border-radius: 12px !important; }
              .etml-wlp-ls-hide { display: none !important; }
              .etml-wlp-ls-only { display: flex !important; }
              .etml-wlp-ls-table { table-layout: auto !important; }
              .etml-wlp-ls-cell { display: table-cell !important; }
            }
          `
        }}
      />

      {/* LİGLER SEKMESİ ÜST TAKİP VİTRİNİ: LİGLER + GERÇEK TAKIMLAR + GERÇEK FUTBOLCULAR */}
      {(followedMenuObjects.length > 0 ||
        followedTeamsList.length > 0 ||
        followedPlayersList.length > 0) && (
        <div className="etml-wlp-ls-hide flex flex-col gap-1.5">
          {followedMenuObjects.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <span className={`text-[11px] font-extrabold shrink-0 pr-1 ${ui.muted}`}>
                ★ Ligler:
              </span>
              {followedMenuObjects.map((fm) => {
                const isSel = fm.menuKey === selectedMenuKey;
                const cLogo =
                  getCustomLeagueTheme(fm.name)?.logoUrl ||
                  `https://media.api-sports.io/football/leagues/${fm.defaultApiId}.png`;
                const cFilter = getCustomLeagueTheme(fm.name)?.logoUrl
                  ? undefined
                  : getLeagueLogoFilterStyle(fm.defaultApiId, isLight);
                return (
                  <button
                    key={`fav-chip-${fm.menuKey}`}
                    type="button"
                    onClick={() => {
                      setSelectedMenuKey(fm.menuKey);
                      setSelectedLeagueId(fm.defaultApiId);
                    }}
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11.5px] font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isSel ? ui.pillActive : ui.pillIdle
                    }`}
                  >
                    <img
                      src={cLogo}
                      alt=""
                      style={cFilter}
                      className="w-3.5 h-3.5 object-contain shrink-0"
                    />
                    <span>{fm.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {(followedTeamsList.length > 0 || followedPlayersList.length > 0) && (
            <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <span className={`text-[11px] font-extrabold shrink-0 pr-1 ${ui.muted}`}>
                ★ Takım &amp; Oyuncu:
              </span>
              {followedTeamsList.map((tm) => (
                <button
                  key={`fav-tm-${tm.teamId}`}
                  type="button"
                  onClick={() => {
                    if (tm.leagueId && tm.leagueId !== selectedLeagueId) {
                      const foundLg = LEAGUES_MENU.find((m) => m.defaultApiId === tm.leagueId);
                      if (foundLg) {
                        setSelectedMenuKey(foundLg.menuKey);
                        setSelectedLeagueId(foundLg.defaultApiId);
                      }
                    }
                    openTeamModal(tm.teamId, 'FIXTURES');
                  }}
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[11.5px] font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${ui.pillIdle}`}
                >
                  <ClubCrest
                    teamName={tm.name}
                    apiLogo={tm.logo}
                    className="w-3.5 h-3.5 object-contain shrink-0"
                  />
                  <span>{tm.name}</span>
                </button>
              ))}
              {followedPlayersList.map((pl) => (
                <button
                  key={`fav-pl-${pl.playerId}`}
                  type="button"
                  onClick={() =>
                    onOpenPlayer(pl.playerId, pl.name, pl.photo, pl.teamName, pl.teamLogo)
                  }
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[11.5px] font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${ui.pillIdle}`}
                >
                  {pl.photo ? (
                    <img
                      src={pl.photo}
                      alt=""
                      className="w-4 h-4 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span>⚽</span>
                  )}
                  <span>{pl.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* FOTMOB LİG BAŞLIK KARTI */}
      <div className={`etml-wlp-ls-topbox rounded-2xl border ${ui.cardBg} px-3.5 sm:px-6 pt-3.5 sm:pt-4 flex flex-col gap-3`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <button
              type="button"
              onClick={() => stepLeague(-1)}
              title="Önceki Lig"
              className={`w-7 h-7 rounded-full border text-[10px] font-black flex items-center justify-center shrink-0 cursor-pointer ${ui.pillIdle}`}
            >
              ◀
            </button>

            <button
              type="button"
              onClick={() => {
                setCategoryFilter('ALL');
                setIsLeagueAccordionOpen(true);
              }}
              title="Lig Değiştirmek İçin Dokunun"
              className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
            >
              {resolvedHeaderLogo && (
                <img
                  src={resolvedHeaderLogo}
                  alt={displayLeagueTitle}
                  style={leagueLogoStyle}
                  className="w-9 h-9 sm:w-11 sm:h-11 object-contain shrink-0"
                />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-base sm:text-xl font-extrabold tracking-tight truncate group-hover:text-[#00985f] transition-colors">
                    {displayLeagueTitle}
                  </h1>
                  <span className={`text-[11px] ${ui.muted}`}>▼</span>
                </div>
                <div className={`text-[11.5px] sm:text-xs font-medium ${ui.muted}`}>
                  {activeMenuObj.country}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => stepLeague(1)}
              title="Sonraki Lig"
              className={`w-7 h-7 rounded-full border text-[10px] font-black flex items-center justify-center shrink-0 cursor-pointer ${ui.pillIdle}`}
            >
              ▶
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setCalendarToast('');
                setIsCalendarModalOpen(true);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${ui.pillIdle}`}
            >
              <span>📅</span>
              <span>Takvimi eşitle</span>
            </button>

            <span
              className={`px-3 py-1.5 rounded-full text-xs font-extrabold border select-none tabular-nums ${ui.subBg} ${ui.divider}`}
            >
              2026/2027
            </span>

            <button
              type="button"
              onClick={() => toggleFollowLeague(activeMenuObj.menuKey)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                isCurrentFollowed
                  ? 'bg-[#00985f] text-white border-[#00985f]'
                  : ui.pillIdle
              }`}
            >
              <span>{isCurrentFollowed ? '★' : '☆'}</span>
              <span>{isCurrentFollowed ? 'Takip Ediliyor' : 'Takip'}</span>
            </button>

            {isAdminUser && (
              <>
                <button
                  type="button"
                  onClick={() => setIsLogoAdminOpen(true)}
                  title="Admin Kulüp Logosu Müdahale Stüdyosu"
                  className={`w-8 h-8 rounded-full text-xs font-bold border flex items-center justify-center cursor-pointer ${ui.pillIdle}`}
                >
                  🎨
                </button>
                <button
                  type="button"
                  disabled={refreshing}
                  title={lastUpdatedText ? `Son güncelleme: ${lastUpdatedText}` : 'Verileri Yenile'}
                  onClick={() => {
                    fetchLeagueSeason(selectedLeagueId, false, true);
                    fetchLeaguePlayers(selectedLeagueId, true);
                  }}
                  className={`w-8 h-8 rounded-full text-xs font-bold border flex items-center justify-center cursor-pointer ${ui.pillIdle}`}
                >
                  <span className={refreshing ? 'animate-spin' : ''}>↻</span>
                </button>
              </>
            )}
          </div>
        </div>

        {activeMenuObj.subLeagues && (
          <div className="grid grid-cols-4 sm:flex sm:items-center gap-1.5">
            {activeMenuObj.subLeagues.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setSelectedLeagueId(sub.id)}
                className={`py-1 px-2.5 rounded-full text-[11px] font-extrabold border text-center cursor-pointer transition-colors ${
                  selectedLeagueId === sub.id ? ui.pillActive : ui.pillIdle
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-4 sm:gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mb-[1px]">
          {fotmobNavTabs.map((tb) => {
            const active = mainViewTab === tb.key;
            return (
              <button
                key={tb.key}
                type="button"
                onClick={() => setMainViewTab(tb.key)}
                className={`shrink-0 pb-2.5 pt-0.5 text-[12.5px] sm:text-[13.5px] font-bold border-b-[3px] cursor-pointer transition-colors ${
                  active ? ui.tabActiveBorder : ui.tabIdleText
                }`}
              >
                {tb.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* LİG & TURNUVA SEÇİM PERDESİ */}
      {isLeagueAccordionOpen && (
        <div
          onClick={() => setIsLeagueAccordionOpen(false)}
          className="fixed inset-0 z-[290] bg-black/85 backdrop-blur-xs flex flex-col items-center justify-start p-2 sm:p-5 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl rounded-2xl border border-white/15 bg-[#121316] text-white shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden my-1 sm:my-3"
          >
            <div className="px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#181a1f] flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <span className="text-base">🌍</span>
                <div>
                  <h3 className="text-sm sm:text-base font-black tracking-tight">
                    Lig &amp; Turnuva Seçimi (2026/2027)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Yıldıza basarak ligleri favorilerinize sabitleyebilirsiniz
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {categoryTabsWithFollowed.map((ct) => (
                  <button
                    key={ct.key}
                    type="button"
                    onClick={() => setCategoryFilter(ct.key)}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                      categoryFilter === ct.key
                        ? 'bg-[#00985f] text-white border-[#00985f]'
                        : 'bg-[#22252c] text-slate-300 border-white/10 hover:text-white hover:border-white/30'
                    }`}
                  >
                    {ct.label}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => setIsLeagueAccordionOpen(false)}
                  className="ml-1 w-8 h-8 rounded-full bg-white/10 hover:bg-rose-600 text-white text-xs font-black flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  title="Perdeyi Kapat"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 max-h-[78vh] overflow-y-auto space-y-5">
              {sectionsForCurtain.map((sec) => (
                <div key={sec.groupKey} className="space-y-2.5">
                  <div className="text-xs font-black uppercase tracking-wider text-slate-400 px-0.5">
                    {sec.title}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                    {sec.items.map((item) => {
                      const isActive = item.menuKey === selectedMenuKey;
                      const isFav = followedMenuKeys.includes(item.menuKey);
                      const customThemeLogo = getCustomLeagueTheme(item.name)?.logoUrl;
                      const itemLogoUrl =
                        customThemeLogo ||
                        `https://media.api-sports.io/football/leagues/${item.defaultApiId}.png`;
                      const itemLogoFilter = customThemeLogo
                        ? undefined
                        : getLeagueLogoFilterStyle(item.defaultApiId, false);

                      return (
                        <div
                          key={`${sec.groupKey}-${item.menuKey}`}
                          onClick={() => {
                            setSelectedMenuKey(item.menuKey);
                            setSelectedLeagueId(item.defaultApiId);
                            setIsLeagueAccordionOpen(false);
                          }}
                          className={`rounded-xl border p-3 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                            isActive
                              ? 'bg-[#00985f]/20 border-[#00985f] ring-1 ring-[#00985f]'
                              : 'bg-[#1b1e24] border-white/10 hover:bg-[#242830] hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-black/35 border border-white/10 p-1.5 flex items-center justify-center shrink-0">
                              <img
                                src={itemLogoUrl}
                                alt={item.name}
                                style={itemLogoFilter}
                                className="w-full h-full object-contain"
                                loading="lazy"
                              />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="text-[13px] font-extrabold leading-snug truncate text-white">
                                {item.name}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                {item.country}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFollowLeague(item.menuKey);
                              }}
                              title={isFav ? 'Takipten Çıkar' : 'Takip Et'}
                              className={`w-7 h-7 rounded-full flex items-center justify-center text-sm cursor-pointer ${
                                isFav
                                  ? 'text-amber-400 bg-amber-400/15'
                                  : 'text-slate-400 hover:text-white bg-white/5'
                              }`}
                            >
                              {isFav ? '★' : '☆'}
                            </button>
                          </div>

                          {item.subLeagues && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="pt-2 border-t border-white/10 grid grid-cols-4 gap-1"
                            >
                              {item.subLeagues.map((sub) => {
                                const isSubSel = isActive && selectedLeagueId === sub.id;
                                return (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    onClick={() => {
                                      setSelectedMenuKey(item.menuKey);
                                      setSelectedLeagueId(sub.id);
                                      setIsLeagueAccordionOpen(false);
                                    }}
                                    className={`py-1 rounded-md text-[10px] font-extrabold border cursor-pointer transition-colors ${
                                      isSubSel
                                        ? 'bg-[#00985f] text-white border-[#00985f]'
                                        : 'bg-black/35 text-slate-300 border-white/10 hover:text-white hover:border-white/30'
                                    }`}
                                  >
                                    {sub.label.replace('. Grup', '.G')}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAKVİMİ EŞİTLE MODALI */}
      {isCalendarModalOpen && (
        <div
          onClick={() => setIsCalendarModalOpen(false)}
          className="fixed inset-0 z-[295] bg-black/80 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#16181d] text-white p-4 sm:p-5 shadow-2xl flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-lg">📅</span>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold truncate">
                    Takvimi Eşitle • {displayLeagueTitle}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Samsung Takvim, Google Takvim ve iOS/iPad ile uyumlu
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCalendarModalOpen(false)}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-rose-600 text-xs font-black cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-2 text-xs">
              <button
                type="button"
                onClick={() => setCalendarScope('ROUND')}
                className={`p-3 rounded-xl border text-left flex items-center justify-between cursor-pointer ${
                  calendarScope === 'ROUND'
                    ? 'bg-[#00985f]/20 border-[#00985f]'
                    : 'bg-white/[0.03] border-white/10'
                }`}
              >
                <div>
                  <div className="font-bold">
                    Seçili Hafta ({effectiveRoundLabel || 'Güncel Hafta'})
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Bu haftadaki {roundFixtures.length} maçı takvime ekler
                  </div>
                </div>
                <span className="font-black">{calendarScope === 'ROUND' ? '●' : '○'}</span>
              </button>

              <button
                type="button"
                onClick={() => setCalendarScope('ALL_UPCOMING')}
                className={`p-3 rounded-xl border text-left flex items-center justify-between cursor-pointer ${
                  calendarScope === 'ALL_UPCOMING'
                    ? 'bg-[#00985f]/20 border-[#00985f]'
                    : 'bg-white/[0.03] border-white/10'
                }`}
              >
                <div>
                  <div className="font-bold">2026/2027 Kalan Tüm Fikstür</div>
                  <div className="text-[11px] text-slate-400">
                    Ligin oynanacak tüm maçlarını tek pakette indirir
                  </div>
                </div>
                <span className="font-black">{calendarScope === 'ALL_UPCOMING' ? '●' : '○'}</span>
              </button>

              {leagueClubsForCalendar.length > 0 && (
                <div
                  onClick={() => setCalendarScope('TEAM')}
                  className={`p-3 rounded-xl border text-left flex flex-col gap-2 cursor-pointer ${
                    calendarScope === 'TEAM'
                      ? 'bg-[#00985f]/20 border-[#00985f]'
                      : 'bg-white/[0.03] border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold">Sadece Seçili Kulübün Maçları</span>
                    <span className="font-black">{calendarScope === 'TEAM' ? '●' : '○'}</span>
                  </div>
                  <select
                    value={calendarTeamId}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      setCalendarScope('TEAM');
                      setCalendarTeamId(Number(e.target.value));
                    }}
                    className="w-full rounded-lg bg-black/50 border border-white/15 px-2.5 py-1.5 text-xs font-semibold outline-none"
                  >
                    {leagueClubsForCalendar.map((c) => (
                      <option key={c.id} value={c.id} className="bg-[#181818] text-white">
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={calendarReminder15m}
                onChange={(e) => setCalendarReminder15m(e.target.checked)}
                className="accent-[#00985f] w-4 h-4"
              />
              <span>Maç başlamadan 15 dakika önce hatırlatma bildirimi ekle</span>
            </label>

            {calendarToast && (
              <div className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-emerald-400">
                {calendarToast}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleDownloadCalendarIcs}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#00985f] hover:bg-[#00b06f] text-white text-xs font-extrabold cursor-pointer transition-colors"
              >
                📥 Takvime Eşitle (.ics İndir)
              </button>

              {spotlightFixture && (
                <a
                  href={buildGoogleCalendarUrl(displayLeagueTitle, spotlightFixture)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold text-center"
                >
                  📆 Google Takvim
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ANA İÇERİK GÖVDESİ */}
      {loading ? (
        <div className={`rounded-2xl border ${ui.cardBg} p-12 text-center text-xs ${ui.muted}`}>
          {activeMenuObj.name} verileri yükleniyor...
        </div>
      ) : errorMsg ? (
        <div className={`rounded-2xl border ${ui.cardBg} p-6 text-center text-xs`}>
          Hata: {errorMsg}
        </div>
      ) : mainViewTab === 'OVERVIEW' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8 flex flex-col gap-4">
            {hasStandings ? (
              renderFotmobStandingsCard(false)
            ) : (
              <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                <KnockoutBracketView
                  fixtures={fixtures}
                  hasStandings={false}
                  leagueTitle={displayLeagueTitle}
                  leagueLogo={resolvedHeaderLogo}
                  leagueLogoStyle={leagueLogoStyle}
                  ui={ui}
                  isLight={isLight}
                  onTriggerMatch={triggerMatchModal}
                />
              </div>
            )}

            {renderOverviewThreeLeaderCards()}
          </div>

          <div className="lg:col-span-4 flex flex-col gap-4">
            {renderTeamOfTheWeekPitchCard()}
            {renderSidebarRoundFixturesCard()}
          </div>
        </div>
      ) : mainViewTab === 'STANDINGS' ? (
        renderFotmobStandingsCard(true)
      ) : mainViewTab === 'BRACKET' ? (
        <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
          <KnockoutBracketView
            fixtures={fixtures}
            hasStandings={hasStandings}
            leagueTitle={displayLeagueTitle}
            leagueLogo={resolvedHeaderLogo}
            leagueLogoStyle={leagueLogoStyle}
            ui={ui}
            isLight={isLight}
            onTriggerMatch={triggerMatchModal}
          />
        </div>
      ) : mainViewTab === 'MATCHES' ? (
        <div className={`rounded-2xl border ${ui.cardBg} p-3.5 sm:p-5 flex flex-col gap-3.5`}>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                if (currentRoundIndex > 0) {
                  setSelectedRoundKey(rounds[currentRoundIndex - 1].key);
                }
              }}
              disabled={currentRoundIndex <= 0}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border disabled:opacity-35 cursor-pointer ${ui.pillIdle}`}
            >
              ◀ Önceki
            </button>

            <select
              value={effectiveRoundKey}
              onChange={(e) => setSelectedRoundKey(e.target.value)}
              className={`rounded-full px-4 py-1.5 text-xs font-extrabold outline-none border cursor-pointer ${ui.cardBg}`}
            >
              {rounds.map((rd) => (
                <option key={rd.key} value={rd.key} className="bg-[#1c1c1c] text-white">
                  {translateRoundShortTr(rd.label)}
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
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border disabled:opacity-35 cursor-pointer ${ui.pillIdle}`}
            >
              Sonraki ▶
            </button>
          </div>

          {roundFixtures.length === 0 ? (
            <div className={`py-10 text-center text-xs ${ui.muted}`}>
              Bu haftaya ait maç bulunamadı.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {groupFixturesByTrDay(roundFixtures).map((grp) => (
                <div key={grp.dayKey} className="flex flex-col">
                  <div
                    className={`px-3.5 py-2 rounded-lg ${ui.subBg} text-xs font-bold tracking-tight`}
                  >
                    {grp.label}
                  </div>

                  <div className={`divide-y ${ui.divider}`}>
                    {grp.matches.map((m) => {
                      const st = getStatusDisplay(m);
                      const hasScore = st.isLive || st.isFin;

                      return (
                        <div
                          key={m.id}
                          onClick={() => triggerMatchModal(m)}
                          className={`py-3 px-2 sm:px-3 flex items-center cursor-pointer transition-colors ${ui.rowHover}`}
                        >
                          <div className="w-12 sm:w-14 shrink-0 text-left tabular-nums">
                            {st.isLive ? (
                              <span
                                className={
                                  st.isStoppage
                                    ? 'px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black animate-pulse'
                                    : `text-[11px] ${ui.liveText}`
                                }
                              >
                                {st.text}
                              </span>
                            ) : st.isFin ? (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${ui.subBg} ${ui.muted}`}
                              >
                                MS
                              </span>
                            ) : null}
                          </div>

                          <div className="flex-1 flex items-center justify-center gap-2 sm:gap-3 min-w-0">
                            <div className="flex-1 flex items-center justify-end gap-2 min-w-0">
                              <span className="text-[12.5px] sm:text-[13.5px] font-semibold text-right leading-tight">
                                {m.homeName}
                              </span>
                              <ClubCrest
                                teamName={m.homeName}
                                apiLogo={m.homeLogo}
                                className="w-5 h-5 object-contain shrink-0"
                              />
                            </div>

                            <div className="w-12 sm:w-14 text-center shrink-0 tabular-nums">
                              {hasScore ? (
                                <span className="text-[13px] sm:text-sm font-extrabold">
                                  {m.homeGoals ?? 0} - {m.awayGoals ?? 0}
                                </span>
                              ) : (
                                <span className={`text-xs font-semibold ${ui.muted}`}>
                                  {st.text}
                                </span>
                              )}
                            </div>

                            <div className="flex-1 flex items-center justify-start gap-2 min-w-0">
                              <ClubCrest
                                teamName={m.awayName}
                                apiLogo={m.awayLogo}
                                className="w-5 h-5 object-contain shrink-0"
                              />
                              <span className="text-[12.5px] sm:text-[13.5px] font-semibold text-left leading-tight">
                                {m.awayName}
                              </span>
                            </div>
                          </div>

                          <div
                            className={`w-8 sm:w-10 shrink-0 text-right text-sm font-bold ${ui.muted}`}
                          >
                            ›
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : mainViewTab === 'PLAYERS' ? (
        <div className={`rounded-2xl border ${ui.cardBg} p-4 sm:p-5 flex flex-col gap-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'RATING', label: 'En Çok Puan Alan' },
                  { key: 'GOALS', label: 'En Çok Gol Atan' },
                  { key: 'ASSISTS', label: 'En Çok Asist Yapan' },
                  { key: 'CONTRIB', label: 'Gol + Asist' },
                  { key: 'CARDS', label: 'Kartlar' }
                ] as const
              ).map((pt) => (
                <button
                  key={pt.key}
                  type="button"
                  onClick={() => setPlayerLeaderTab(pt.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                    playerLeaderTab === pt.key ? ui.pillActive : ui.pillIdle
                  }`}
                >
                  {pt.label}
                </button>
              ))}
            </div>

            <span className={`text-[11px] font-semibold ${ui.muted}`}>
              ☆ yıldızla futbolcu takip edin • kariyer için isme dokunun
            </span>
          </div>

          {playersLoading ? (
            <div className={`py-10 text-center text-xs ${ui.muted}`}>
              Oyuncu istatistikleri yükleniyor...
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
                    <th className="py-2 px-2 text-center">FotMob Puanı</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${ui.divider}`}>
                  {(playerLeaderTab === 'RATING'
                    ? topRatedPlayers
                    : playerLeaderTab === 'GOALS'
                    ? playerStats.topScorers
                    : playerLeaderTab === 'ASSISTS'
                    ? playerStats.topAssists
                    : playerStats.topContributions
                  ).map((p, idx) => {
                    const rNum = Number((p as any).ratingNum || parseRatingNum(p.rating) || 0);
                    const isPlFav = followedPlayersList.some((fp) => fp.playerId === p.playerId);

                    return (
                      <tr
                        key={`${p.playerId}-${idx}`}
                        onClick={() =>
                          p.playerId > 0 &&
                          onOpenPlayer(
                            p.playerId,
                            p.playerName,
                            p.playerPhoto,
                            p.teamName,
                            p.teamLogo
                          )
                        }
                        className={`${ui.rowHover} cursor-pointer group transition-colors`}
                      >
                        <td className={`py-2.5 px-2 text-center ${ui.muted}`}>{idx + 1}</td>
                        <td className="py-2.5 px-2">
                          <div className="flex items-center gap-2.5">
                            {p.playerPhoto && (
                              <img
                                src={p.playerPhoto}
                                alt={p.playerName}
                                className="w-8 h-8 rounded-full object-cover shrink-0 bg-[#222]"
                                loading="lazy"
                              />
                            )}
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold group-hover:text-[#00985f] transition-colors">
                                  {p.playerName}
                                </span>
                                {p.playerId > 0 && (
                                  <button
                                    type="button"
                                    title="Futbolcuyu Takip Et / Çıkar"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleFollowFootballer({
                                        playerId: p.playerId,
                                        name: p.playerName,
                                        photo: p.playerPhoto,
                                        teamId: p.teamId,
                                        teamName: p.teamName,
                                        teamLogo: p.teamLogo
                                      });
                                    }}
                                    className={`text-xs leading-none px-1 cursor-pointer ${
                                      isPlFav
                                        ? 'text-amber-400'
                                        : `${ui.muted} opacity-55 hover:opacity-100`
                                    }`}
                                  >
                                    {isPlFav ? '★' : '☆'}
                                  </button>
                                )}
                              </div>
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
                            onClick={(e) => {
                              e.stopPropagation();
                              if (p.teamId) openTeamModal(p.teamId, 'SQUAD');
                            }}
                            className="flex items-center gap-1.5 hover:underline cursor-pointer"
                          >
                            <ClubCrest
                              teamName={p.teamName}
                              apiLogo={p.teamLogo}
                              className="w-4 h-4 object-contain"
                            />
                            <span className="truncate max-w-[140px]">{p.teamName}</span>
                          </button>
                        </td>
                        <td className={`py-2.5 px-2 text-center ${ui.muted}`}>{p.appearances}</td>
                        <td className="py-2.5 px-2 text-center font-bold">{p.goals}</td>
                        <td className="py-2.5 px-2 text-center font-semibold">{p.assists}</td>
                        <td className="py-2.5 px-2 text-center font-bold">{p.contributions}</td>
                        <td className="py-2.5 px-2 text-center">
                          {rNum > 0 ? (
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-black ${getRatingBadgeClass(
                                rNum
                              )}`}
                            >
                              {rNum.toFixed(2)}
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className={`rounded-xl border ${ui.cardBg} p-3.5`}>
                <div className="text-xs font-bold mb-2">🟨 Sarı Kartlar</div>
                <div className={`divide-y ${ui.divider} text-xs`}>
                  {playerStats.topYellowCards.slice(0, 10).map((p, idx) => (
                    <div
                      key={`yc-${p.playerId}-${idx}`}
                      onClick={() =>
                        p.playerId > 0 &&
                        onOpenPlayer(p.playerId, p.playerName, p.playerPhoto, p.teamName, p.teamLogo)
                      }
                      className={`py-2 px-1.5 -mx-1.5 rounded-lg flex items-center justify-between cursor-pointer group ${ui.rowHover}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-5 ${ui.muted}`}>{idx + 1}</span>
                        {p.playerPhoto && (
                          <img
                            src={p.playerPhoto}
                            alt={p.playerName}
                            className="w-6 h-6 rounded-full object-cover shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold truncate group-hover:text-[#00985f]">
                            {p.playerName}
                          </div>
                          {p.teamName && (
                            <div className={`text-[10px] truncate ${ui.muted}`}>{p.teamName}</div>
                          )}
                        </div>
                      </div>
                      <span className="font-bold tabular-nums">{p.yellowCards}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className={`rounded-xl border ${ui.cardBg} p-3.5`}>
                <div className="text-xs font-bold mb-2">🟥 Kırmızı Kartlar</div>
                <div className={`divide-y ${ui.divider} text-xs`}>
                  {playerStats.topRedCards.slice(0, 10).map((p, idx) => (
                    <div
                      key={`rc-${p.playerId}-${idx}`}
                      onClick={() =>
                        p.playerId > 0 &&
                        onOpenPlayer(p.playerId, p.playerName, p.playerPhoto, p.teamName, p.teamLogo)
                      }
                      className={`py-2 px-1.5 -mx-1.5 rounded-lg flex items-center justify-between cursor-pointer group ${ui.rowHover}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-5 ${ui.muted}`}>{idx + 1}</span>
                        {p.playerPhoto && (
                          <img
                            src={p.playerPhoto}
                            alt={p.playerName}
                            className="w-6 h-6 rounded-full object-cover shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold truncate group-hover:text-[#00985f]">
                            {p.playerName}
                          </div>
                          {p.teamName && (
                            <div className={`text-[10px] truncate ${ui.muted}`}>{p.teamName}</div>
                          )}
                        </div>
                      </div>
                      <span className="font-bold tabular-nums">{p.redCards}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : mainViewTab === 'LEAGUE_STATS' ? (
        <div className={`rounded-2xl border ${ui.cardBg} p-4 sm:p-5 flex flex-col gap-4`}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className={`rounded-xl p-3.5 ${ui.subBg}`}>
              <div className={`text-[11px] ${ui.muted}`}>Oynanan Maç</div>
              <div className="text-lg font-extrabold mt-0.5 tabular-nums">
                {leagueAnalytics.playedCount} / {leagueAnalytics.totalScheduled}
              </div>
            </div>
            <div className={`rounded-xl p-3.5 ${ui.subBg}`}>
              <div className={`text-[11px] ${ui.muted}`}>Toplam Gol</div>
              <div className="text-lg font-extrabold mt-0.5 tabular-nums">
                {leagueAnalytics.totalGoals}
              </div>
            </div>
            <div className={`rounded-xl p-3.5 ${ui.subBg}`}>
              <div className={`text-[11px] ${ui.muted}`}>Maç Başı Gol</div>
              <div className="text-lg font-extrabold mt-0.5 tabular-nums">
                {leagueAnalytics.avgGoals}
              </div>
            </div>
            <div className={`rounded-xl p-3.5 ${ui.subBg}`}>
              <div className={`text-[11px] ${ui.muted}`}>Ev / Ber / Dep</div>
              <div className="text-xs font-extrabold mt-1.5 tabular-nums">
                %{leagueAnalytics.homeWinPct} / %{leagueAnalytics.drawPct} / %
                {leagueAnalytics.awayWinPct}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className={`rounded-xl border ${ui.cardBg} p-3.5`}>
              <div className="text-xs font-extrabold mb-2.5">En Çok Gol Atan Takımlar</div>
              <div className={`divide-y ${ui.divider} text-xs`}>
                {leagueAnalytics.bestAttack.map((t, i) => (
                  <div
                    key={t.teamId}
                    onClick={() => openTeamModal(t.teamId, 'SQUAD')}
                    className={`py-2.5 px-1.5 -mx-1.5 rounded-lg flex items-center justify-between cursor-pointer ${ui.rowHover}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`w-4 font-bold ${ui.muted}`}>{i + 1}</span>
                      <ClubCrest
                        teamName={t.teamName}
                        apiLogo={t.teamLogo}
                        className="w-5 h-5 object-contain"
                      />
                      <span className="font-semibold">{t.teamName}</span>
                    </div>
                    <span className="font-extrabold tabular-nums">{t.goalsFor}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className={`rounded-xl border ${ui.cardBg} p-3.5`}>
              <div className="text-xs font-extrabold mb-2.5">En Az Gol Yiyen Takımlar</div>
              <div className={`divide-y ${ui.divider} text-xs`}>
                {leagueAnalytics.bestDefense.map((t, i) => (
                  <div
                    key={t.teamId}
                    onClick={() => openTeamModal(t.teamId, 'SQUAD')}
                    className={`py-2.5 px-1.5 -mx-1.5 rounded-lg flex items-center justify-between cursor-pointer ${ui.rowHover}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`w-4 font-bold ${ui.muted}`}>{i + 1}</span>
                      <ClubCrest
                        teamName={t.teamName}
                        apiLogo={t.teamLogo}
                        className="w-5 h-5 object-contain"
                      />
                      <span className="font-semibold">{t.teamName}</span>
                    </div>
                    <span className="font-extrabold tabular-nums">{t.goalsAgainst}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className={`rounded-2xl border ${ui.cardBg} p-4 sm:p-6 flex flex-col gap-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {resolvedHeaderLogo && (
                <img
                  src={resolvedHeaderLogo}
                  alt={displayLeagueTitle}
                  style={leagueLogoStyle}
                  className="w-9 h-9 object-contain"
                />
              )}
              <div>
                <h3 className="text-sm sm:text-base font-extrabold">
                  {displayLeagueTitle} • 2026/2027 Sezonu
                </h3>
                <p className={`text-xs ${ui.muted}`}>
                  Aktif Sezon İlerlemesi: {leagueAnalytics.playedCount} /{' '}
                  {leagueAnalytics.totalScheduled} Maç Tamamlandı
                </p>
              </div>
            </div>

            <span className="px-3 py-1 rounded-full bg-[#00985f]/20 text-[#26d07c] border border-[#00985f]/50 text-xs font-black">
              ● AKTİF SEZON (2026/2027)
            </span>
          </div>

          <div className={`w-full h-2.5 rounded-full overflow-hidden ${ui.subBg}`}>
            <div
              style={{
                width: `${
                  leagueAnalytics.totalScheduled > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (leagueAnalytics.playedCount / leagueAnalytics.totalScheduled) * 100
                        )
                      )
                    : 0
                }%`
              }}
              className="h-full bg-[#00985f] rounded-full transition-all"
            />
          </div>

          {activeStandingsRows.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {activeStandingsRows.slice(0, 3).map((team, idx) => (
                <div
                  key={team.teamId}
                  onClick={() => openTeamModal(team.teamId, 'FIXTURES')}
                  className={`rounded-xl border ${ui.divider} ${ui.subBg} p-3.5 flex items-center justify-between gap-2 cursor-pointer`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-sm font-black text-amber-400">#{idx + 1}</span>
                    <ClubCrest
                      teamName={team.teamName}
                      apiLogo={team.teamLogo}
                      className="w-6 h-6 object-contain shrink-0"
                    />
                    <span className="text-xs font-extrabold truncate">{team.teamName}</span>
                  </div>
                  <span className="text-xs font-black tabular-nums shrink-0">
                    {team.points} P
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* KULÜP FİKSTÜR & KADRO MODALI */}
      {selectedTeamInfo && (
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
                  const fallbackTxt =
                    imgEl.getAttribute('alt') ||
                    cur.innerText
                      ?.split('\n')
                      .map((s) => s.trim())
                      .find((s) => s.length > 2 && !/^#?\d+$/.test(s)) ||
                    undefined;
                  onOpenPlayer(
                    Number(idMatch[1]),
                    fallbackTxt,
                    src,
                    selectedTeamInfo.teamName,
                    selectedTeamInfo.teamLogo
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
            teamId={selectedTeamInfo.teamId}
            teamNameFallback={selectedTeamInfo.teamName}
            teamLogoFallback={selectedTeamInfo.teamLogo}
            leagueId={selectedLeagueId}
            leagueTitle={displayLeagueTitle}
            leagueLogo={leagueLogo}
            leagueLogoStyle={leagueLogoStyle}
            visualMode={visualMode === 'etml-classic' ? 'fotmob' : visualMode}
            standingsRows={activeStandingsRows}
            initialSection={teamModalSection}
            onClose={() => setSelectedTeamId(null)}
            onSelectTeam={(nextTeamId) => openTeamModal(nextTeamId, 'FIXTURES')}
            onOpenMatch={(fixId) => {
              setSelectedTeamId(null);
              const foundFix = fixtures.find((f) => f.id === Number(fixId));
              triggerMatchModal({
                id: Number(fixId),
                statusShort: foundFix?.statusShort || 'FT'
              });
            }}
            renderCrest={(tName, tLogo, cls) => (
              <ClubCrest teamName={tName} apiLogo={tLogo} className={cls} />
            )}
          />
        </div>
      )}

      {/* ADMİNE AÇIK: KULÜP LOGOLARI CANLI MÜDAHALE STÜDYOSU */}
      {isAdminUser && isLogoAdminOpen && (
        <div
          onClick={() => setIsLogoAdminOpen(false)}
          className="fixed inset-0 z-[300] bg-black/85 flex items-center justify-center p-2.5 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[92vh] rounded-2xl border border-[#333] bg-[#161616] text-[#f1f1f1] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-3 border-b border-[#2b2b2b] flex items-center justify-between gap-2 bg-[#111111]">
              <div>
                <h3 className="text-sm font-bold text-amber-400">
                  🎨 Admin Kulüp Logosu Müdahale Paneli ({displayLeagueTitle})
                </h3>
                <p className="text-[11px] text-[#9e9e9e]">
                  Soldan takımı seç → URL yapıştır, PNG yükle, beyaz kareyi sil veya koyu armayı
                  parlat → Kaydet.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsLogoAdminOpen(false)}
                className="w-8 h-8 rounded-full border border-[#333] bg-[#1c1c1c] hover:bg-rose-600 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-hidden">
              <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-[#2b2b2b] flex flex-col max-h-[36vh] md:max-h-none overflow-hidden">
                <div className="p-2.5 border-b border-[#2b2b2b] flex flex-col gap-2 bg-[#1a1a1a]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setLogoAdminFilter('LEAGUE')}
                      className={`flex-1 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        logoAdminFilter === 'LEAGUE'
                          ? 'bg-white text-black border-white'
                          : 'bg-[#141414] text-[#aaa] border-[#2e2e2e]'
                      }`}
                    >
                      Bu Ligdeki Takımlar
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogoAdminFilter('CUSTOM')}
                      className={`flex-1 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        logoAdminFilter === 'CUSTOM'
                          ? 'bg-amber-400 text-black border-amber-300'
                          : 'bg-[#141414] text-[#aaa] border-[#2e2e2e]'
                      }`}
                    >
                      Düzenlenenler ({Object.keys(logoOverrides).length})
                    </button>
                  </div>

                  <input
                    type="text"
                    value={logoAdminSearch}
                    onChange={(e) => setLogoAdminSearch(e.target.value)}
                    placeholder="Takım ara (Örn: Eyüpspor, Manisa, Gaziantep...)"
                    className="w-full px-3 py-1.5 rounded-lg bg-[#0f0f0f] border border-[#2e2e2e] text-xs outline-none focus:border-amber-400"
                  />
                </div>

                <div className="overflow-y-auto flex-1 divide-y divide-[#242424]">
                  {(() => {
                    const clubPool = new Map<string, { name: string; apiLogo: string }>();
                    if (logoAdminFilter === 'LEAGUE') {
                      allTeamsFlat.forEach((r) => {
                        const k = normalizeClubKey(r.teamName);
                        if (k && !clubPool.has(k)) {
                          clubPool.set(k, { name: r.teamName, apiLogo: r.teamLogo });
                        }
                      });
                      fixtures.forEach((f) => {
                        const hk = normalizeClubKey(f.homeName);
                        if (hk && !clubPool.has(hk)) {
                          clubPool.set(hk, { name: f.homeName, apiLogo: f.homeLogo });
                        }
                        const ak = normalizeClubKey(f.awayName);
                        if (ak && !clubPool.has(ak)) {
                          clubPool.set(ak, { name: f.awayName, apiLogo: f.awayLogo });
                        }
                      });
                    } else {
                      Object.values(logoOverrides).forEach((ov) => {
                        const k = normalizeClubKey(ov.teamName);
                        const matchInLeague = allTeamsFlat.find(
                          (r) => normalizeClubKey(r.teamName) === k
                        );
                        clubPool.set(k, {
                          name: ov.teamName,
                          apiLogo: matchInLeague?.teamLogo || ''
                        });
                      });
                    }

                    const q = normalizeClubKey(logoAdminSearch);
                    const list = Array.from(clubPool.values()).filter(
                      (c) => !q || normalizeClubKey(c.name).includes(q)
                    );

                    if (list.length === 0) {
                      return (
                        <div className="p-6 text-center text-xs text-[#888]">
                          Takım bulunamadı. Sağ taraftan takım adını elle de yazabilirsin.
                        </div>
                      );
                    }

                    return list.map((club) => {
                      const k = normalizeClubKey(club.name);
                      const isEdited = Boolean(logoOverrides[k]);
                      const isSelected = normalizeClubKey(editingClubName) === k;

                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => openClubInLogoEditor(club.name, club.apiLogo)}
                          className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#2a2a2a]' : 'hover:bg-[#202020]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ClubCrest
                              teamName={club.name}
                              apiLogo={club.apiLogo}
                              className="w-6 h-6 object-contain shrink-0"
                            />
                            <span className="text-xs font-semibold truncate">{club.name}</span>
                          </div>
                          {isEdited && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[10px] font-bold shrink-0">
                              Özel
                            </span>
                          )}
                        </button>
                      );
                    });
                  })()}
                </div>
              </div>

              <div className="md:col-span-7 p-4 overflow-y-auto flex flex-col gap-3.5">
                <div>
                  <label className="text-[11px] font-semibold text-[#aaa] block mb-1">
                    Müdahale Edilen Takım Adı
                  </label>
                  <input
                    type="text"
                    value={editingClubName}
                    onChange={(e) => setEditingClubName(e.target.value)}
                    placeholder="Örn: Eyüpspor, Manisa F.K., Gaziantep FK..."
                    className="w-full px-3 py-2 rounded-xl bg-[#0f0f0f] border border-[#2e2e2e] text-xs font-bold outline-none focus:border-amber-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#2e2e2e] bg-[#1c1c1c] p-3 flex items-center gap-3">
                    <ClubCrest
                      teamName={editingClubName || 'Takım'}
                      apiLogo={editingApiLogo}
                      previewOverride={{
                        teamName: editingClubName,
                        url: draftLogoUrl.trim() || undefined,
                        effect: draftLogoEffect
                      }}
                      className="w-9 h-9 object-contain shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-[10px] text-[#9e9e9e]">Gri / Koyu Önizleme</div>
                      <div className="text-xs font-semibold truncate text-white">
                        {editingClubName || 'Takım Seç'}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#d6d5d0] bg-[#ffffff] p-3 flex items-center gap-3">
                    <ClubCrest
                      teamName={editingClubName || 'Takım'}
                      apiLogo={editingApiLogo}
                      previewOverride={{
                        teamName: editingClubName,
                        url: draftLogoUrl.trim() || undefined,
                        effect: draftLogoEffect
                      }}
                      className="w-9 h-9 object-contain shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-[10px] text-[#5c5c58]">E-Kitap Beyaz Önizleme</div>
                      <div className="text-xs font-semibold truncate text-[#111111]">
                        {editingClubName || 'Takım Seç'}
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#aaa] block mb-1">
                    1) Özel Logo Linki (URL veya /logos/dosya.png — Boş bırakırsan orijinal logoyu
                    kullanır)
                  </label>
                  <input
                    type="text"
                    value={draftLogoUrl}
                    onChange={(e) => setDraftLogoUrl(e.target.value)}
                    placeholder="https://... veya /logos/... yapıştır"
                    className="w-full px-3 py-2 rounded-xl bg-[#0f0f0f] border border-[#2e2e2e] text-xs outline-none focus:border-amber-400"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="px-3 py-2 rounded-xl bg-[#252525] hover:bg-[#303030] border border-[#3a3a3a] text-xs font-semibold cursor-pointer">
                    📁 Bilgisayardan / Telefondan PNG-SVG Seç
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          setLogoStatusMsg('⏳ Görsel hazırlanıyor...');
                          const compact = await fileToCompactPngDataUrl(file);
                          setDraftLogoUrl(compact);
                          setLogoStatusMsg('✅ Görsel yüklendi! Şimdi alttan Kaydet tuşuna bas.');
                        } catch (err: any) {
                          setLogoStatusMsg(`❌ ${err?.message || 'Dosya okunamadı'}`);
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={async () => {
                      const srcToClean = draftLogoUrl.trim() || editingApiLogo;
                      if (!srcToClean) {
                        setLogoStatusMsg('⚠️ Temizlenecek logo bulunamadı.');
                        return;
                      }
                      try {
                        setLogoStatusMsg('🪄 Dış beyaz kare temizleniyor...');
                        const cleanedDataUrl = await removeOuterWhiteSquareFromLogo(srcToClean);
                        setDraftLogoUrl(cleanedDataUrl);
                        setLogoStatusMsg(
                          '✅ Dış beyaz çerçeve şeffaf yapıldı! Alttan Kaydet tuşuna bas.'
                        );
                      } catch (err: any) {
                        setLogoStatusMsg(`❌ ${err?.message || 'Temizlenemedi'}`);
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                  >
                    🪄 Dış Beyaz Kareyi Sil (Transparan Yap)
                  </button>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#aaa] block mb-1.5">
                    2) Koyu / Negatif Duran Logolar İçin Görünüm Düzeltici
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'none', label: 'Normal' },
                        { id: 'white-outline', label: '✨ Beyaz Kontur' },
                        { id: 'light-badge', label: '⚪ Beyaz Rozet' },
                        { id: 'invert-fix', label: '🔄 Negatif Çevir' }
                      ] as const
                    ).map((ef) => (
                      <button
                        key={ef.id}
                        type="button"
                        onClick={() => setDraftLogoEffect(ef.id)}
                        className={`py-2 px-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                          draftLogoEffect === ef.id
                            ? 'bg-amber-400 text-black border-amber-200'
                            : 'bg-[#0f0f0f] text-[#ccc] border-[#2e2e2e] hover:border-white'
                        }`}
                      >
                        {ef.label}
                      </button>
                    ))}
                  </div>
                </div>

                {logoStatusMsg && (
                  <div className="px-3 py-2 rounded-xl bg-[#0f0f0f] border border-[#2e2e2e] text-xs font-semibold text-amber-300">
                    {logoStatusMsg}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1 mt-auto">
                  <button
                    type="button"
                    disabled={logoSaving || !editingClubName.trim()}
                    onClick={handleSaveClubLogoOverride}
                    className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black font-extrabold text-xs uppercase tracking-wider cursor-pointer"
                  >
                    {logoSaving ? 'KAYDEDİLİYOR...' : '💾 KAYDET (HERKESTE GÜNCELLE)'}
                  </button>

                  <button
                    type="button"
                    disabled={logoSaving || !editingClubName.trim()}
                    onClick={handleResetClubLogoOverride}
                    className="px-3.5 py-2.5 rounded-xl bg-[#252525] hover:bg-rose-700 text-white font-bold text-xs cursor-pointer"
                  >
                    ↺ Orijinale Dön
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}