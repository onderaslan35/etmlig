'use client';

import React, { useEffect, useMemo, useState } from 'react';
import ClubOverviewModal from '@/components/ClubOverviewModal';
import { getCustomLeagueTheme } from '@/components/LeagueThemeStudioModal';
import { supabase } from '@/utils/supabase';

export type VisualMode = 'fotmob' | 'ebook-light' | 'ebook-dark' | 'etml-classic';
type LeagueCategoryGroup = 'ALL' | 'TR' | 'BIG5' | 'UEFA' | 'CUPS' | 'EURO';
type LogoVisualEffect = 'none' | 'white-outline' | 'light-badge' | 'invert-fix';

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
  group: Exclude<LeagueCategoryGroup, 'ALL'>;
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
  // 1) TÜRKİYE LİGLERİ VE KUPALARI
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

  // 2) AVRUPA'NIN 5 BÜYÜK LİGİ + CHAMPIONSHIP & 2. BUNDESLIGA
  { menuKey: 'BIG_39', defaultApiId: '39', name: 'Premier League', country: 'İngiltere', group: 'BIG5' },
  { menuKey: 'BIG_40', defaultApiId: '40', name: 'Championship', country: 'İngiltere', group: 'BIG5' },
  { menuKey: 'BIG_140', defaultApiId: '140', name: 'La Liga', country: 'İspanya', group: 'BIG5' },
  { menuKey: 'BIG_135', defaultApiId: '135', name: 'Serie A', country: 'İtalya', group: 'BIG5' },
  { menuKey: 'BIG_78', defaultApiId: '78', name: 'Bundesliga', country: 'Almanya', group: 'BIG5' },
  { menuKey: 'BIG_79', defaultApiId: '79', name: '2. Bundesliga', country: 'Almanya', group: 'BIG5' },
  { menuKey: 'BIG_61', defaultApiId: '61', name: 'Ligue 1', country: 'Fransa', group: 'BIG5' },

  // 3) UEFA & FIFA KÜRESEL KUPALARI
  { menuKey: 'UEFA_2', defaultApiId: '2', name: 'UEFA Şampiyonlar Ligi', country: 'UEFA', group: 'UEFA' },
  { menuKey: 'UEFA_3', defaultApiId: '3', name: 'UEFA Avrupa Ligi', country: 'UEFA', group: 'UEFA' },
  { menuKey: 'UEFA_848', defaultApiId: '848', name: 'UEFA Konferans Ligi', country: 'UEFA', group: 'UEFA' },
  { menuKey: 'UEFA_531', defaultApiId: '531', name: 'UEFA Süper Kupa', country: 'UEFA', group: 'UEFA' },
  { menuKey: 'UEFA_5', defaultApiId: '5', name: 'Avrupa Uluslar Ligi', country: 'UEFA', group: 'UEFA' },
  { menuKey: 'FIFA_1168', defaultApiId: '1168', name: 'FIFA Intercontinental Cup', country: 'FIFA', group: 'UEFA' },
  { menuKey: 'FIFA_15', defaultApiId: '15', name: 'FIFA Kulüpler Dünya Kupası', country: 'FIFA', group: 'UEFA' },
  { menuKey: 'FIFA_32', defaultApiId: '32', name: 'Dünya Kupası Elemeleri', country: 'UEFA / FIFA', group: 'UEFA' },

  // 4) AVRUPA ULUSAL KUPALARI
  { menuKey: 'CUP_45', defaultApiId: '45', name: 'FA Cup', country: 'İngiltere', group: 'CUPS' },
  { menuKey: 'CUP_48', defaultApiId: '48', name: 'Carabao Cup (EFL)', country: 'İngiltere', group: 'CUPS' },
  { menuKey: 'CUP_143', defaultApiId: '143', name: 'Copa del Rey', country: 'İspanya', group: 'CUPS' },
  { menuKey: 'CUP_137', defaultApiId: '137', name: 'Coppa Italia', country: 'İtalya', group: 'CUPS' },
  { menuKey: 'CUP_81', defaultApiId: '81', name: 'DFB-Pokal', country: 'Almanya', group: 'CUPS' },
  { menuKey: 'CUP_66', defaultApiId: '66', name: 'Coupe de France', country: 'Fransa', group: 'CUPS' },
  { menuKey: 'CUP_96', defaultApiId: '96', name: 'Taça de Portugal', country: 'Portekiz', group: 'CUPS' },

  // 5) DİĞER AVRUPA LİGLERİ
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
  { key: 'ALL', label: `Tümü (${LEAGUES_MENU.length})` },
  { key: 'TR', label: 'Türkiye' },
  { key: 'BIG5', label: 'Büyük Ligler' },
  { key: 'UEFA', label: 'UEFA & FIFA' },
  { key: 'CUPS', label: 'Ulusal Kupalar' },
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

const EMPTY_PLAYER_STATS: PlayerStatsBundle = {
  topScorers: [],
  topAssists: [],
  topContributions: [],
  topYellowCards: [],
  topRedCards: []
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
    return { barColor: '#2196f3', label: 'Play-Off Turu' };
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
  if (/^final$/i.test(s) || (low.includes('final') && !/semi|quarter|8th|16th|32nd|3rd|third|qualif|prelim|play/i.test(low))) {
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

    // FIFA Kıtalararası Kupa gibi az turlu özel kupalarda son turları doğrudan ağaç sütunlarına diz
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
        {/* ÜST DURUM & FİNAL ROZETİ */}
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

        {/* TAKIM A */}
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
                  ? `font-medium opacity-65`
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

        {/* TAKIM B */}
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
                  ? `font-medium opacity-65`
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

        {/* 2 AYAKLI TURLARDA 1. MAÇ & 2. MAÇ KISAYOLLARI */}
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
      {/* ÜST TUR SEÇİCİ: AĞAÇ ŞEMASI + TÜM ELEME TURLARI */}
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
            🌳 Ağaç Şeması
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

      {/* GÖRÜNÜM A: FOTMOB ÇOK SÜTUNLU ELEME AĞACI (TURNUVA ŞEMASI) */}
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
        /* GÖRÜNÜM B: SEÇİLİ TURUN TÜM EŞLEŞMELERİ (1. TUR / PLAY-OFF / SON 32 VB.) */
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {activeRoundObj.ties.map((tie) =>
            renderTieCard(tie, activeRoundObj.slot === 'FINAL')
          )}
        </div>
      ) : null}
    </div>
  );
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

  const [mainViewTab, setMainViewTab] = useState<
    'STANDINGS' | 'BRACKET' | 'MATCHES' | 'PLAYERS' | 'LEAGUE_STATS'
  >('STANDINGS');
  const [playerLeaderTab, setPlayerLeaderTab] = useState<
    'GOALS' | 'ASSISTS' | 'CONTRIB' | 'CARDS'
  >('GOALS');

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
          const hasTableRows = incomingGroups.some(
            (g) => Array.isArray(g.rows) && g.rows.length > 0
          );
          setMainViewTab(hasTableRows ? 'STANDINGS' : 'BRACKET');
        }
        setFixtures(incomingFixtures);
        const incomingRounds: RoundOption[] = Array.isArray(data.rounds) ? data.rounds : [];
        setRounds(incomingRounds);
        setHasLiveMatch(Boolean(data.hasLiveMatch));

        if (isInitialLoad && data.currentRoundKey) {
          setSelectedRoundKey(data.currentRoundKey);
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
    setPlayersLoading(true);
    try {
      const url = `/api/lig-tablosu?mode=players&league=${leagueIdToLoad}&season=2026${
        force ? '&force=1' : ''
      }`;
      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json();
      if (!data?.error && data?.playerStats) {
        setPlayerStats((prev) => ({
          ...prev,
          topScorers: data.playerStats.topScorers || [],
          topAssists: data.playerStats.topAssists || [],
          topContributions: data.playerStats.topContributions || []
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
    setPlayerStats(EMPTY_PLAYER_STATS);
    setPlayersLoadedForLeague('');
    setCardsLoadedForLeague('');
    fetchLeagueSeason(selectedLeagueId, true, false);
  }, [selectedLeagueId]);

  useEffect(() => {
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

  const visibleMenuItems = useMemo(
    () =>
      categoryFilter === 'ALL'
        ? LEAGUES_MENU
        : LEAGUES_MENU.filter((m) => m.group === categoryFilter),
    [categoryFilter]
  );

  const isLight = visualMode === 'ebook-light';
  const displayLeagueTitle = getDisplayLeagueTitle(selectedLeagueId, leagueTitle);
  const leagueLogoStyle = getLeagueLogoFilterStyle(selectedLeagueId, isLight);

  const ui = isLight
    ? {
        cardBg: 'bg-[#ffffff] border-[#d6d5d0]',
        subBg: 'bg-[#e6e9ef]',
        divider: 'divide-[#e2e1dc] border-[#d6d5d0]',
        rowHover: 'hover:bg-[#f0efe9]',
        muted: 'text-[#525b6b]',
        pillActive: 'bg-[#0f172a] text-[#ffffff] border-[#0f172a]',
        pillIdle: 'bg-[#ffffff] text-[#1e293b] border-[#cbd2de] hover:border-[#0f172a]',
        winBadge: 'bg-[#00985f] text-white',
        drawBadge: 'bg-[#6b7280] text-white',
        loseBadge: 'bg-[#d9383a] text-white',
        liveText: 'text-[#008f58] font-bold',
        ptsHeadBg: 'bg-[#e2e6ee] text-[#0f172a]',
        ptsCellBg: 'bg-[#eef0f4] text-[#000000]'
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
        ptsCellBg: 'bg-[#102a6b]/85 text-[#ffffff]'
      }
    : visualMode === 'ebook-dark'
    ? {
        cardBg: 'bg-[#0d0d0d] border-[#292929]',
        subBg: 'bg-[#1a1a1a]',
        divider: 'divide-[#222222] border-[#292929]',
        rowHover: 'hover:bg-[#181818]',
        muted: 'text-[#9a9a9a]',
        pillActive: 'bg-[#ffffff] text-[#000000] border-[#ffffff]',
        pillIdle: 'bg-[#111111] text-[#c4c4c4] border-[#2e2e2e] hover:border-[#ffffff]',
        winBadge: 'bg-[#00985f] text-white',
        drawBadge: 'bg-[#55585e] text-white',
        loseBadge: 'bg-[#d9383a] text-white',
        liveText: 'text-[#00c47c] font-bold',
        ptsHeadBg: 'bg-[#1d1d1d] text-[#ffffff]',
        ptsCellBg: 'bg-[#171717] text-[#ffffff]'
      }
    : {
        cardBg: 'bg-[#1c1c1c] border-[#2b2b2b]',
        subBg: 'bg-[#252525]',
        divider: 'divide-[#262626] border-[#2b2b2b]',
        rowHover: 'hover:bg-[#252525]',
        muted: 'text-[#9e9e9e]',
        pillActive: 'bg-[#ffffff] text-[#0f0f0f] border-[#ffffff]',
        pillIdle:
          'bg-[#1c1c1c] text-[#b8b8b8] border-[#2e2e2e] hover:bg-[#262626] hover:text-white',
        winBadge: 'bg-[#00985f] text-white',
        drawBadge: 'bg-[#55585e] text-white',
        loseBadge: 'bg-[#d9383a] text-white',
        liveText: 'text-[#00c47c] font-bold',
        ptsHeadBg: 'bg-[#272727] text-[#ffffff]',
        ptsCellBg: 'bg-[#242424] text-[#ffffff]'
      };

  const totalTeamsCount = activeStandingsRows.length || 18;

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

  return (
    <div className="etml-wlp-wrap w-full lg:w-[min(1240px,calc(100vw-2.5rem))] lg:relative lg:left-1/2 lg:-translate-x-1/2 flex flex-col gap-3">
      <style
        dangerouslySetInnerHTML={{
          __html: `
            .etml-wlp-ls-only { display: none; }
            @media (orientation: landscape) and (max-height: 540px) {
              .etml-wlp-wrap { width: 100% !important; left: 0 !important; transform: none !important; gap: 5px !important; }
              .etml-wlp-ls-topbox { padding: 4px 8px !important; border-radius: 12px !important; }
              .etml-wlp-ls-frame { height: 32px !important; min-width: 220px !important; max-width: 280px !important; }
              .etml-wlp-ls-btn { height: 26px !important; width: 26px !important; }
              .etml-wlp-ls-hide { display: none !important; }
              .etml-wlp-ls-only { display: flex !important; }
              .etml-wlp-ls-table { table-layout: auto !important; }
              .etml-wlp-ls-cell { display: table-cell !important; }
            }
          `
        }}
      />

      {/* ÜST KOMUTA: SAĞ-SOL OKLU LİG KUMANDASI + YAN MODDA TEK SATIR SEKME ÇUBUĞU */}
      {(() => {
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

        const frameCls = isLight
          ? 'bg-[#f4f6f9] border-[#b8c2d1] text-[#0f172a]'
          : 'bg-black/40 border-white/15 text-white';

        const arrowBtnCls = isLight
          ? 'bg-[#e2e7f0] hover:bg-[#d0d8e6] text-[#0f172a]'
          : 'bg-white/10 hover:bg-white/20 text-white';

        const allCurtainSections: {
          groupKey: Exclude<LeagueCategoryGroup, 'ALL'>;
          title: string;
          items: LeagueMenuItem[];
        }[] = [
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
          <>
            <div className={`etml-wlp-ls-topbox rounded-2xl border ${ui.cardBg} px-2.5 sm:px-4 py-2.5 flex flex-col gap-2`}>
              <div className="flex items-center justify-between gap-2">
                {/* SOL: LİG SEÇİCİ */}
                <div
                  className={`etml-wlp-ls-frame h-[42px] flex-1 sm:flex-initial sm:min-w-[340px] rounded-xl border ${frameCls} px-1 flex items-center justify-between gap-1 shadow-xs select-none min-w-0`}
                >
                  <button
                    type="button"
                    onClick={() => stepLeague(-1)}
                    title="Önceki Lig"
                    className={`etml-wlp-ls-btn w-8 h-8 rounded-lg text-xs font-black flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform ${arrowBtnCls}`}
                  >
                    ◀
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('ALL');
                      setIsLeagueAccordionOpen(true);
                    }}
                    title="Tüm Ligler Perdesini Açmak İçin Dokunun"
                    className="flex-1 min-w-0 h-7 px-2 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                  >
                    {leagueLogo && (
                      <img
                        src={leagueLogo}
                        alt=""
                        style={leagueLogoStyle}
                        className="w-4 h-4 sm:w-5 sm:h-5 object-contain shrink-0"
                      />
                    )}
                    <span className="text-[12.5px] sm:text-[14px] font-extrabold tracking-tight truncate">
                      {displayLeagueTitle}
                    </span>
                    <span className="text-[10px] opacity-70 shrink-0">▼</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => stepLeague(1)}
                    title="Sonraki Lig"
                    className={`etml-wlp-ls-btn w-8 h-8 rounded-lg text-xs font-black flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform ${arrowBtnCls}`}
                  >
                    ▶
                  </button>
                </div>

                {/* YALNIZCA TELEFON YAN ÇEVRİLDİĞİNDE AYNI İNCE SATIRA GELEN HIZLI SEKME ÇUBUĞU */}
                <div className="etml-wlp-ls-only items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {(
                    [
                      ...(activeStandingsRows.length > 0
                        ? [{ key: 'STANDINGS' as const, label: 'Tablo' }]
                        : []),
                      ...(activeStandingsRows.length === 0 ||
                      [
                        '2', '3', '848', '531', '5', '1168', '15',
                        '206', '551', '45', '48', '143', '137', '81', '66', '96'
                      ].includes(selectedLeagueId)
                        ? [{ key: 'BRACKET' as const, label: '🏆 Ağaç' }]
                        : []),
                      { key: 'MATCHES' as const, label: 'Maçlar' },
                      { key: 'PLAYERS' as const, label: 'Futbolcular' },
                      { key: 'LEAGUE_STATS' as const, label: 'İstatistik' }
                    ]
                  ).map((vt) => (
                    <button
                      key={`ls-vt-${vt.key}`}
                      type="button"
                      onClick={() => setMainViewTab(vt.key)}
                      className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                        mainViewTab === vt.key ? ui.pillActive : ui.pillIdle
                      }`}
                    >
                      {vt.label}
                    </button>
                  ))}
                </div>

                {/* SAĞ: YENİLE TUŞU YALNIZCA ADMİNDE GÖRÜNÜR */}
                {isAdminUser && (
                  <button
                    type="button"
                    disabled={refreshing}
                    title={lastUpdatedText ? `Son güncelleme: ${lastUpdatedText}` : 'Verileri Yenile'}
                    onClick={() => {
                      fetchLeagueSeason(selectedLeagueId, false, true);
                      if (mainViewTab === 'PLAYERS') fetchLeaguePlayers(selectedLeagueId, true);
                    }}
                    className={`etml-wlp-ls-btn h-[42px] w-[42px] sm:w-auto sm:px-3.5 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors ${ui.pillIdle}`}
                  >
                    <span className={`text-sm leading-none ${refreshing ? 'animate-spin' : ''}`}>
                      ↻
                    </span>
                    <span className="etml-wlp-ls-hide hidden sm:inline">
                      {refreshing ? 'Yenileniyor...' : `Yenile ${lastUpdatedText ? `(${lastUpdatedText})` : ''}`}
                    </span>
                  </button>
                )}
              </div>

              {/* NESİNE 3. LİG SEÇİLİYSE LİG İSMİNİ SIKIŞTIRMADAN ALTTA 1-4. GRUP ŞERİDİ */}
              {activeMenuObj.subLeagues && (
                <div className="grid grid-cols-4 sm:flex sm:items-center gap-1.5">
                  {activeMenuObj.subLeagues.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSelectedLeagueId(sub.id)}
                      className={`py-1.5 px-2.5 rounded-xl text-[11px] font-extrabold border text-center cursor-pointer transition-colors ${
                        selectedLeagueId === sub.id ? ui.pillActive : ui.pillIdle
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* SİYAH LAYER TAM EKRAN AŞAĞI AÇILIR AKORDİYON LİG PERDESİ */}
            {isLeagueAccordionOpen && (
              <div
                onClick={() => setIsLeagueAccordionOpen(false)}
                className="fixed inset-0 z-[290] bg-black/85 backdrop-blur-xs flex flex-col items-center justify-start p-2 sm:p-5 overflow-y-auto"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-5xl rounded-2xl border border-white/15 bg-[#121316] text-white shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden my-1 sm:my-3"
                >
                  {/* PERDE ÜST BAŞLIK & KATEGORİ FİLTRESİ */}
                  <div className="px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#181a1f] flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="text-base">🌍</span>
                      <div>
                        <h3 className="text-sm sm:text-base font-black tracking-tight">
                          Lig &amp; Turnuva Seçimi
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Bir lig seçtiğinizde perde otomatik kapanır ve tablo yüklenir
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {CATEGORY_TABS.map((ct) => (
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

                  {/* PERDE GÖVDESİ: BÖLÜM BÖLÜM BÜYÜK LOGOLU LİG KARTLARI */}
                  <div className="p-4 sm:p-6 max-h-[78vh] overflow-y-auto space-y-5">
                    {sectionsForCurtain.map((sec) => (
                      <div key={sec.groupKey} className="space-y-2.5">
                        <div className="text-xs font-black uppercase tracking-wider text-slate-400 px-0.5">
                          {sec.title}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                          {sec.items.map((item) => {
                            const isActive = item.menuKey === selectedMenuKey;
                            const customThemeLogo = getCustomLeagueTheme(item.name)?.logoUrl;
                            const itemLogoUrl =
                              customThemeLogo ||
                              `https://media.api-sports.io/football/leagues/${item.defaultApiId}.png`;
                            const itemLogoFilter = customThemeLogo
                              ? undefined
                              : getLeagueLogoFilterStyle(item.defaultApiId, false);

                            return (
                              <div
                                key={item.menuKey}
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

                                  {isActive && (
                                    <span className="w-2.5 h-2.5 rounded-full bg-[#26d07c] shrink-0" />
                                  )}
                                </div>

                                {/* NESİNE 3. LİG İÇİN PERDE İÇİNDE DOĞRUDAN GRUP SEÇİMİ */}
                                {item.subLeagues && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="pt-2 border-t border-white/10 grid grid-cols-4 gap-1"
                                  >
                                    {item.subLeagues.map((sub) => {
                                      const isSubSel =
                                        isActive && selectedLeagueId === sub.id;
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
          </>
        );
      })()}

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
          {/* SOL PANEL: TABLO | ELEME AĞACI | MAÇLAR | FUTBOLCULAR | İSTATİSTİKLER */}
          <div
            className={`lg:col-span-8 xl:col-span-9 rounded-2xl border ${ui.cardBg} overflow-hidden`}
          >
            <div
              className={`etml-wlp-ls-hide px-3 sm:px-5 py-3 border-b ${ui.divider} flex flex-wrap items-center justify-between gap-2`}
            >
              <div className="flex items-center gap-2">
                {(getCustomLeagueTheme(displayLeagueTitle)?.logoUrl || leagueLogo) && (
                  <img
                    src={getCustomLeagueTheme(displayLeagueTitle)?.logoUrl || leagueLogo}
                    alt={displayLeagueTitle}
                    style={
                      getCustomLeagueTheme(displayLeagueTitle)?.logoUrl
                        ? undefined
                        : leagueLogoStyle
                    }
                    className="w-5 h-5 sm:w-6 sm:h-6 object-contain shrink-0"
                  />
                )}
                <h2 className="text-sm sm:text-[15px] font-bold tracking-tight">
                  {displayLeagueTitle}
                </h2>
              </div>

              <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {(
                  [
                    ...(activeStandingsRows.length > 0
                      ? [{ key: 'STANDINGS' as const, label: 'Tablo' }]
                      : []),
                    ...(activeStandingsRows.length === 0 ||
                    [
                      '2', '3', '848', '531', '5', '1168', '15',
                      '206', '551', '45', '48', '143', '137', '81', '66', '96'
                    ].includes(selectedLeagueId)
                      ? [{ key: 'BRACKET' as const, label: '🏆 Eleme Ağacı' }]
                      : []),
                    { key: 'MATCHES' as const, label: 'Maçlar' },
                    { key: 'PLAYERS' as const, label: 'Futbolcular' },
                    { key: 'LEAGUE_STATS' as const, label: 'İstatistikler' }
                  ]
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

            {/* SEKME 0: FOTMOB KUPA ELEME AĞACI (TURNUVA ŞEMASI) */}
            {mainViewTab === 'BRACKET' && (
              <KnockoutBracketView
                fixtures={fixtures}
                hasStandings={activeStandingsRows.length > 0}
                leagueTitle={displayLeagueTitle}
                leagueLogo={getCustomLeagueTheme(displayLeagueTitle)?.logoUrl || leagueLogo}
                leagueLogoStyle={
                  getCustomLeagueTheme(displayLeagueTitle)?.logoUrl ? undefined : leagueLogoStyle
                }
                ui={ui}
                isLight={isLight}
                onTriggerMatch={triggerMatchModal}
              />
            )}

            {/* SEKME 1: PUAN TABLOSU */}
            {mainViewTab === 'STANDINGS' && (
              <>
                <div
                  className={`px-3 sm:px-5 py-2 border-b ${ui.divider} flex flex-wrap items-center justify-between gap-2`}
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
                    <table className="etml-wlp-ls-table w-full table-fixed sm:table-auto text-left border-collapse tabular-nums">
                      <thead>
                        <tr
                          className={`border-b ${ui.divider} text-[10.5px] sm:text-[11px] font-semibold ${ui.muted}`}
                        >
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
                          <th
                            className={`py-2 px-1 sm:px-2 text-center w-[30px] sm:w-11 font-bold ${ui.ptsHeadBg}`}
                          >
                            <span className="sm:hidden">P</span>
                            <span className="hidden sm:inline">PUAN</span>
                          </th>
                          <th className="etml-wlp-ls-cell py-2 px-2 text-left w-[124px] hidden md:table-cell">
                            Son 5 Maç
                          </th>
                          <th className="etml-wlp-ls-cell py-2 pl-1.5 pr-3 text-left w-[148px] hidden md:table-cell">
                            Sonraki Maç
                          </th>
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

                          return (
                            <tr
                              key={row.teamId}
                              onClick={() => openTeamModal(row.teamId, 'FIXTURES')}
                              className={`${ui.rowHover} cursor-pointer transition-colors`}
                            >
                              <td className="py-2 pl-2 pr-0.5 sm:py-2.5 sm:pl-3 sm:pr-1.5 text-center relative font-semibold">
                                {zone.barColor && (
                                  <span
                                    style={{ backgroundColor: zone.barColor }}
                                    className="absolute left-0 top-1 bottom-1 w-[3.5px] rounded-r"
                                  />
                                )}
                                <span>{row.displayRank}</span>
                              </td>

                              <td className="py-1.5 pl-1 pr-0.5 sm:py-2.5 sm:px-2">
                                <div className="flex items-center justify-between gap-1 sm:gap-2">
                                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                                    <ClubCrest
                                      teamName={row.teamName}
                                      apiLogo={row.teamLogo}
                                      className="w-[18px] h-[18px] sm:w-[20px] sm:h-[20px] object-contain shrink-0"
                                    />
                                    <span className="font-semibold tracking-[-0.01em] leading-[1.15] whitespace-normal break-words">
                                      {row.teamName}
                                    </span>
                                  </div>

                                  {row.liveMatch && (
                                    <span
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        triggerMatchModal(row.liveMatch!.fixture);
                                      }}
                                      className={`shrink-0 px-1 sm:px-2 py-[2px] rounded-[4px] text-[10px] sm:text-[11px] font-bold leading-none ${livePillCls}`}
                                      title="Canlı maç detayını (VAR & Uzatmalar) aç"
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
                                className={`py-2 px-0.5 sm:py-2.5 sm:px-1.5 text-center font-medium ${ui.muted}`}
                              >
                                {row.goalsFor}
                              </td>
                              <td
                                className={`py-2 px-0.5 sm:py-2.5 sm:px-1.5 text-center font-medium ${ui.muted}`}
                              >
                                {row.goalsAgainst}
                              </td>
                              <td className="py-2 px-0.5 sm:py-2.5 sm:px-1.5 text-center font-semibold">
                                {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                              </td>

                              <td
                                className={`py-2 px-1 sm:py-2.5 sm:px-2 text-center font-extrabold ${ui.ptsCellBg}`}
                              >
                                {row.points}
                              </td>

                              <td className="etml-wlp-ls-cell py-2 px-2 hidden md:table-cell">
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
                                          className={`w-[20px] h-[20px] rounded-[5px] text-[10.5px] font-bold flex items-center justify-center ${cls}`}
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

                              <td className="etml-wlp-ls-cell py-2 pl-1.5 pr-3 text-left hidden md:table-cell">
                                {row.nextMatch ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      triggerMatchModal(row.nextMatch!.fixture);
                                    }}
                                    title={`Sonraki: ${
                                      row.nextMatch.isHome ? '(İç Saha)' : '(Deplasman)'
                                    } ${row.nextMatch.oppName} • ${
                                      getTrDayBarInfo(row.nextMatch.fixture.date).label
                                    } ${formatTrDateTime(row.nextMatch.fixture.date).timeText}`}
                                    className="inline-flex items-center gap-1.5 max-w-[144px] rounded-lg px-1.5 py-0.5 -ml-1.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition-colors"
                                  >
                                    <ClubCrest
                                      teamName={row.nextMatch.oppName}
                                      apiLogo={row.nextMatch.oppLogo}
                                      className="w-[19px] h-[19px] object-contain shrink-0"
                                    />
                                    <span className="text-[11.5px] font-semibold truncate">
                                      {row.nextMatch.oppName}
                                    </span>
                                    <span className={`text-[10px] font-bold shrink-0 ${ui.muted}`}>
                                      {row.nextMatch.isHome ? '(İ)' : '(D)'}
                                    </span>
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

                {activeLegendItems.length > 0 && (
                  <div
                    className={`px-3 sm:px-5 py-2.5 border-t ${ui.divider} flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[10.5px] sm:text-[11px] ${ui.muted}`}
                  >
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

            {/* SEKME 2: GÜN ÇUBUKLU MAÇLAR */}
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
                        <div
                          className={`px-3.5 py-2 rounded-lg ${ui.subBg} text-xs font-semibold tracking-tight`}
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
                                title="Maç Olayları, VAR İptalleri, Uzatmalar, Kadro & İstatistikleri Aç"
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
            )}

            {/* SEKME 3: FUTBOLCULAR (TRANSFERMARKT OYUNCU KARTINA DOĞRUDAN BAĞLI) */}
            {mainViewTab === 'PLAYERS' && (
              <div className="p-4 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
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

                  <span className={`text-[11px] font-semibold ${ui.muted}`}>
                    Transfer geçmişi &amp; kariyer için oyuncuya dokunun
                  </span>
                </div>

                {playersLoading ? (
                  <div className={`py-10 text-center text-xs ${ui.muted}`}>
                    Futbolcu istatistikleri yükleniyor...
                  </div>
                ) : playerLeaderTab !== 'CARDS' ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse tabular-nums text-[13px]">
                      <thead>
                        <tr
                          className={`border-b ${ui.divider} text-[11px] font-semibold ${ui.muted}`}
                        >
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
                            title={`${p.playerName} • İstatistik, Transfer Geçmişi ve Kupaları Aç`}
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
                                  <div className="font-semibold group-hover:text-[#00985f] transition-colors">
                                    {p.playerName}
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
                      <div className="text-xs font-bold mb-2">🟨 Sarı Kartlar</div>
                      <div className={`divide-y ${ui.divider} text-xs`}>
                        {playerStats.topYellowCards.slice(0, 10).map((p, idx) => (
                          <div
                            key={`yc-${p.playerId}-${idx}`}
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
                            title={`${p.playerName} • Kariyer & Transfer Geçmişini Aç`}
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
                                  <div className={`text-[10px] truncate ${ui.muted}`}>
                                    {p.teamName}
                                  </div>
                                )}
                              </div>
                            </div>
                            <span className="font-bold tabular-nums">{p.yellowCards}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className={`rounded-xl border ${ui.cardBg} p-3`}>
                      <div className="text-xs font-bold mb-2">🟥 Kırmızı Kartlar</div>
                      <div className={`divide-y ${ui.divider} text-xs`}>
                        {playerStats.topRedCards.slice(0, 10).map((p, idx) => (
                          <div
                            key={`rc-${p.playerId}-${idx}`}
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
                            title={`${p.playerName} • Kariyer & Transfer Geçmişini Aç`}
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
                                  <div className={`text-[10px] truncate ${ui.muted}`}>
                                    {p.teamName}
                                  </div>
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
            )}

            {/* SEKME 4: İSTATİSTİKLER */}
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
                          className={`py-2 px-1 -mx-1 rounded flex items-center justify-between cursor-pointer ${ui.rowHover}`}
                        >
                          <div className="flex items-center gap-2">
                            <span className={`w-4 ${ui.muted}`}>{i + 1}</span>
                            <ClubCrest
                              teamName={t.teamName}
                              apiLogo={t.teamLogo}
                              className="w-4 h-4 object-contain"
                            />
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
                          className={`py-2 px-1 -mx-1 rounded flex items-center justify-between cursor-pointer ${ui.rowHover}`}
                        >
                          <div className="flex items-center gap-2">
                            <span className={`w-4 ${ui.muted}`}>{i + 1}</span>
                            <ClubCrest
                              teamName={t.teamName}
                              apiLogo={t.teamLogo}
                              className="w-4 h-4 object-contain"
                            />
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

          {/* SAĞ PANEL: TEK BLOK GÜN ÇUBUKLU HAFTALIK FİKSTÜR (İÇE GÖMÜLME YOK) */}
          <div className="lg:col-span-4 xl:col-span-3 flex flex-col gap-3.5">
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

              <div className="pb-2">
                {roundFixtures.length === 0 ? (
                  <div className={`py-8 text-center text-xs ${ui.muted}`}>
                    Bu haftaya ait maç bulunamadı.
                  </div>
                ) : (
                  groupFixturesByTrDay(roundFixtures).map((grp) => (
                    <div key={grp.dayKey} className="pt-2.5">
                      <div
                        className={`mx-2.5 mb-1 px-3 py-1.5 rounded-lg ${ui.subBg} text-[11.5px] font-semibold tracking-tight`}
                      >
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
                              onClick={() => triggerMatchModal(m)}
                              className={`px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                                isSpotlight && st.isLive ? ui.subBg : ui.rowHover
                              }`}
                            >
                              <div className="flex flex-col gap-1.5 min-w-0 flex-1 text-[12.5px] tabular-nums">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <ClubCrest
                                      teamName={m.homeName}
                                      apiLogo={m.homeLogo}
                                      className="w-4 h-4 object-contain shrink-0"
                                    />
                                    <span className="font-semibold truncate">{m.homeName}</span>
                                  </div>
                                  {hasScore && (
                                    <span className="font-bold shrink-0">{m.homeGoals ?? 0}</span>
                                  )}
                                </div>

                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <ClubCrest
                                      teamName={m.awayName}
                                      apiLogo={m.awayLogo}
                                      className="w-4 h-4 object-contain shrink-0"
                                    />
                                    <span className="font-semibold truncate">{m.awayName}</span>
                                  </div>
                                  {hasScore && (
                                    <span className="font-bold shrink-0">{m.awayGoals ?? 0}</span>
                                  )}
                                </div>
                              </div>

                              <div className="w-12 text-right shrink-0 tabular-nums">
                                {st.isLive ? (
                                  <span
                                    className={
                                      st.isStoppage
                                        ? 'px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black animate-pulse'
                                        : `text-[11.5px] ${ui.liveText}`
                                    }
                                  >
                                    {st.text}
                                  </span>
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

      {/* KULÜP FİKSTÜR & KADRO MODALI (KADRODAKİ FUTBOLCULAR TRANSFERMARKT KARTINA BAĞLI) */}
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