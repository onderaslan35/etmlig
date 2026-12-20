'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/utils/supabase';

export interface LeagueThemeOverride {
  categoryName: string;
  logoUrl?: string;
  lightLogoUrl?: string;
  bgImageUrl?: string;
  accentHex?: string;
  bgBaseHex?: string;
  bgOpacity?: number;
  showWatermark?: boolean;
  redirectTo?: string;
  redirectName?: string;
  hiddenInStudio?: boolean;
  updatedAt?: number;
}

interface CategoryBulletinMatchRow {
  week_num: number;
  match_index: number;
  home_team: string;
  away_team: string;
  match_date?: string;
  category: string;
}

export const LEAGUE_THEME_UPDATED_EVENT = 'etml-league-themes-updated';
const LOCAL_STORAGE_KEY = 'etml_league_themes_v1';
// Mevcut veritabanı üzerinde hiçbir maçla çakışmayan özel bulut konfigürasyon satırı
const CLOUD_THEME_CONFIG_ROW_ID = 999901;

let CUSTOM_LEAGUE_THEMES_MAP: Record<string, LeagueThemeOverride> = {};
let LOCAL_HYDRATED = false;

export function normalizeLeagueThemeKey(raw?: string | null): string {
  return String(raw || '')
    .replace(/(🏆|🇹🇷|\*)+/g, '')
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
    .replace(/\s+/g, ' ')
    .trim();
}

const EQUIVALENT_LEAGUE_ALIASES: Record<string, string[]> = {
  'UEFA CHAMPIONS LEAGUE': ['SAMPIYONLAR LIGI', 'UEFA SAMPIYONLAR LIGI', 'UCL'],
  'SAMPIYONLAR LIGI': ['UEFA CHAMPIONS LEAGUE', 'UEFA SAMPIYONLAR LIGI', 'UCL'],
  'UEFA EUROPA LEAGUE': ['AVRUPA LIGI', 'UEFA AVRUPA LIGI', 'UEL'],
  'AVRUPA LIGI': ['UEFA EUROPA LEAGUE', 'UEFA AVRUPA LIGI', 'UEL'],
  'UEFA CONFERENCE LEAGUE': [
    'KONFERANS LIGI',
    'UEFA KONFERANS LIGI',
    'UEFA EUROPA CONFERENCE LEAGUE',
    'UECL'
  ],
  'KONFERANS LIGI': ['UEFA CONFERENCE LEAGUE', 'UEFA KONFERANS LIGI', 'UECL'],
  'TRENDYOL SUPER LIG': ['SUPER LIG', 'TURKIYE SUPER LIG'],
  'SUPER LIG': ['TRENDYOL SUPER LIG', 'TURKIYE SUPER LIG'],
  'TRENDYOL 1 LIG': ['1 LIG', 'TFF 1 LIG'],
  '1 LIG': ['TRENDYOL 1 LIG', 'TFF 1 LIG'],
  'NESINE 2 LIG': ['2 LIG', 'TFF 2 LIG'],
  '2 LIG': ['NESINE 2 LIG', 'TFF 2 LIG'],
  'NESINE 3 LIG': ['3 LIG', 'TFF 3 LIG'],
  '3 LIG': ['NESINE 3 LIG', 'TFF 3 LIG'],
  'ZIRAAT TURKIYE KUPASI': ['TURKIYE KUPASI', 'ZTK'],
  'TURKIYE KUPASI': ['ZIRAAT TURKIYE KUPASI', 'ZTK'],
  'SUPER LEAGUE GREECE': ['SUPER LEAGUE 1', 'GREECE SUPER LEAGUE', 'YUNANISTAN SUPER LIGI'],
  'SUPER LEAGUE 1': ['SUPER LEAGUE GREECE', 'GREECE SUPER LEAGUE', 'YUNANISTAN SUPER LIGI'],
  'FIFA INTERCONTINENTAL CUP': [
    'INTERCONTINENTAL CUP',
    'KITALARARASI KUPA',
    'FIFA KITALARARASI KUPA'
  ],
  'TACA DE PORTUGAL': ['PORTUGAL CUP', 'PORTEKIZ KUPASI']
};

const BUILTIN_MISSING_LEAGUE_LOGOS: Record<string, string> = {
  'KNVB BEKER': 'https://media.api-sports.io/football/leagues/90.png',
  'NETHERLANDS CUP': 'https://media.api-sports.io/football/leagues/90.png',
  'JOHAN CRUYFF SHIELD': 'https://media.api-sports.io/football/leagues/543.png',
  'TACA DA LIGA': 'https://media.api-sports.io/football/leagues/97.png',
  'SUPERTACA PORTUGAL': 'https://media.api-sports.io/football/leagues/550.png',
  'BELGIAN CUP': 'https://media.api-sports.io/football/leagues/147.png',
  'CROKY CUP': 'https://media.api-sports.io/football/leagues/147.png',
  'BEKER VAN BELGIE': 'https://media.api-sports.io/football/leagues/147.png',
  'GREEK CUP': 'https://media.api-sports.io/football/leagues/199.png',
  'GREECE CUP': 'https://media.api-sports.io/football/leagues/199.png',
  'BULGARIA FIRST LEAGUE': 'https://media.api-sports.io/football/leagues/172.png',
  'FIRST LEAGUE': 'https://media.api-sports.io/football/leagues/172.png',
  'PARVA LIGA': 'https://media.api-sports.io/football/leagues/172.png',
  'BULGARIAN CUP': 'https://media.api-sports.io/football/leagues/174.png',
  'BULGARIA CUP': 'https://media.api-sports.io/football/leagues/174.png',
  'SCOTTISH FA CUP': 'https://media.api-sports.io/football/leagues/181.png',
  'SCOTTISH CUP': 'https://media.api-sports.io/football/leagues/181.png',
  'SCOTTISH LEAGUE CUP': 'https://media.api-sports.io/football/leagues/185.png',
  'AUSTRIAN CUP': 'https://media.api-sports.io/football/leagues/220.png',
  'OFB CUP': 'https://media.api-sports.io/football/leagues/220.png',
  'SCHWEIZER POKAL': 'https://media.api-sports.io/football/leagues/209.png',
  'SWISS CUP': 'https://media.api-sports.io/football/leagues/209.png',
  'DBU POKALEN': 'https://media.api-sports.io/football/leagues/121.png',
  'SVENSKA CUPEN': 'https://media.api-sports.io/football/leagues/115.png',
  'NM CUPEN': 'https://media.api-sports.io/football/leagues/105.png',
  'SUPERCOPA DE ESPANA': 'https://media.api-sports.io/football/leagues/556.png',
  'ISPANYA SUPER KUPASI': 'https://media.api-sports.io/football/leagues/556.png',
  'SUPERCOPPA ITALIANA': 'https://media.api-sports.io/football/leagues/547.png',
  'ITALYA SUPER KUPASI': 'https://media.api-sports.io/football/leagues/547.png',
  'DFL SUPERCUP': 'https://media.api-sports.io/football/leagues/529.png',
  'ALMANYA SUPER KUPASI': 'https://media.api-sports.io/football/leagues/529.png',
  'TROPHEE DES CHAMPIONS': 'https://media.api-sports.io/football/leagues/526.png',
  'FRANSA SUPER KUPASI': 'https://media.api-sports.io/football/leagues/526.png',
  'COMMUNITY SHIELD': 'https://media.api-sports.io/football/leagues/528.png',
  'EKSTRAKLASA': 'https://media.api-sports.io/football/leagues/106.png',
  'POLISH CUP': 'https://media.api-sports.io/football/leagues/108.png',
  'CZECH LIGA': 'https://media.api-sports.io/football/leagues/345.png',
  'CZECH CUP': 'https://media.api-sports.io/football/leagues/347.png',
  'HNL': 'https://media.api-sports.io/football/leagues/210.png',
  'CROATIAN CUP': 'https://media.api-sports.io/football/leagues/212.png',
  'SERBIA SUPER LIGA': 'https://media.api-sports.io/football/leagues/286.png',
  'SERBIAN CUP': 'https://media.api-sports.io/football/leagues/288.png',
  'UKRAINE PREMIER LEAGUE': 'https://media.api-sports.io/football/leagues/333.png',
  'UKRAINIAN CUP': 'https://media.api-sports.io/football/leagues/335.png',
  'ROMANIA LIGA I': 'https://media.api-sports.io/football/leagues/283.png',
  'HUNGARY NB I': 'https://media.api-sports.io/football/leagues/271.png'
};

function ensureHydratedFromLocal() {
  if (LOCAL_HYDRATED || typeof window === 'undefined') return;
  LOCAL_HYDRATED = true;
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        CUSTOM_LEAGUE_THEMES_MAP = parsed;
      }
    }
  } catch {}
}

function broadcastThemesUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(LEAGUE_THEME_UPDATED_EVENT));
  }
}

function clearLocalMatchCaches() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('etml_fotmob_boot_v1');
    localStorage.removeItem('etml_fin_off_cache_v4');
  } catch {}
}

function extractThemesFromEventsField(raw: any): Record<string, LeagueThemeOverride> | null {
  let parsed = raw;
  for (let i = 0; i < 2; i++) {
    if (typeof parsed === 'string' && parsed.trim()) {
      try {
        parsed = JSON.parse(parsed);
      } catch {
        break;
      }
    }
  }
  if (Array.isArray(parsed)) {
    const hit = parsed.find((x: any) => x && x.type === 'ETML_LEAGUE_THEMES_V1' && x.themes);
    if (hit && typeof hit.themes === 'object') {
      return hit.themes as Record<string, LeagueThemeOverride>;
    }
  } else if (parsed && typeof parsed === 'object' && parsed.themes) {
    return parsed.themes as Record<string, LeagueThemeOverride>;
  }
  return null;
}

function lookupThemeInternal(key: string, depth = 0): LeagueThemeOverride | null {
  if (!key || depth > 4) return null;

  const direct = CUSTOM_LEAGUE_THEMES_MAP[key];
  if (direct) {
    if (direct.redirectTo && direct.redirectTo !== key) {
      const target = lookupThemeInternal(direct.redirectTo, depth + 1);
      if (target) return target;
      const fbTargetLogo = BUILTIN_MISSING_LEAGUE_LOGOS[direct.redirectTo];
      if (fbTargetLogo) {
        return {
          categoryName: direct.redirectName || direct.categoryName,
          logoUrl: fbTargetLogo
        };
      }
    }
    if (!direct.hiddenInStudio) {
      if (!direct.logoUrl && BUILTIN_MISSING_LEAGUE_LOGOS[key]) {
        return { ...direct, logoUrl: BUILTIN_MISSING_LEAGUE_LOGOS[key] };
      }
      return direct;
    }
  }

  const aliases = EQUIVALENT_LEAGUE_ALIASES[key] || [];
  for (const al of aliases) {
    const alHit = CUSTOM_LEAGUE_THEMES_MAP[al];
    if (alHit && !alHit.hiddenInStudio) {
      return alHit;
    }
  }

  const builtinLogo = BUILTIN_MISSING_LEAGUE_LOGOS[key];
  if (builtinLogo) {
    return {
      categoryName: key,
      logoUrl: builtinLogo
    };
  }

  return null;
}

export function getCustomLeagueTheme(rawCategory?: string | null): LeagueThemeOverride | null {
  ensureHydratedFromLocal();
  const key = normalizeLeagueThemeKey(rawCategory);
  return lookupThemeInternal(key, 0);
}

export async function refreshLeagueThemesCache(): Promise<Record<string, LeagueThemeOverride>> {
  ensureHydratedFromLocal();
  try {
    const { data, error } = await supabase
      .from('live_matches')
      .select('events')
      .eq('id', CLOUD_THEME_CONFIG_ROW_ID)
      .maybeSingle();

    if (!error && data?.events) {
      const cloudMap = extractThemesFromEventsField(data.events);
      if (cloudMap && typeof cloudMap === 'object') {
        // Buluttaki kayıtlarla yerel kayıtları en güncel tarihe göre birleştir
        const merged: Record<string, LeagueThemeOverride> = { ...CUSTOM_LEAGUE_THEMES_MAP };
        Object.keys(cloudMap).forEach((k) => {
          const cloudItem = cloudMap[k];
          const localItem = merged[k];
          if (
            !localItem ||
            Number(cloudItem?.updatedAt || 0) >= Number(localItem?.updatedAt || 0)
          ) {
            merged[k] = cloudItem;
          }
        });

        CUSTOM_LEAGUE_THEMES_MAP = merged;
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(merged));
          } catch {}
        }
        broadcastThemesUpdated();
      }
    }
  } catch {}
  return CUSTOM_LEAGUE_THEMES_MAP;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = String(hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `rgba(56, 189, 248, ${alpha})`;
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function darkenHex(hex: string, factor = 0.55): string {
  const clean = String(hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#050b16';
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
    .toString(16)
    .padStart(2, '0')}`;
}

export function buildDynamicCardStylesFromHex(accentHex?: string, bgBaseHex?: string) {
  const acc = accentHex && /^#[0-9a-fA-F]{6}$/.test(accentHex) ? accentHex : '#38bdf8';
  const base = bgBaseHex && /^#[0-9a-fA-F]{6}$/.test(bgBaseHex) ? bgBaseHex : '#08182e';
  const deep = darkenHex(base, 0.48);
  const deeper = darkenHex(base, 0.28);

  return {
    accentHex: acc,
    bgBaseHex: base,
    wrapStyle: {
      background: `linear-gradient(135deg, ${base} 0%, ${deep} 55%, ${deeper} 100%)`,
      borderColor: hexToRgba(acc, 0.55),
      boxShadow: `0 6px 22px ${hexToRgba(acc, 0.18)}`
    } as React.CSSProperties,
    subStyle: {
      backgroundColor: hexToRgba(deeper, 0.92),
      borderColor: hexToRgba(acc, 0.28)
    } as React.CSSProperties,
    bannerStyle: {
      backgroundColor: hexToRgba(base, 0.88),
      borderColor: hexToRgba(acc, 0.58),
      boxShadow: `0 0 16px ${hexToRgba(acc, 0.25)}`
    } as React.CSSProperties,
    consoleStyle: {
      backgroundColor: hexToRgba(deeper, 0.92),
      borderColor: hexToRgba(acc, 0.5)
    } as React.CSSProperties,
    actionStyle: {
      backgroundColor: hexToRgba(acc, 0.18),
      borderColor: hexToRgba(acc, 0.58),
      color: '#ffffff'
    } as React.CSSProperties
  };
}

const THEME_PRESETS: Array<{
  id: string;
  label: string;
  accentHex: string;
  bgBaseHex: string;
  sampleBg?: string;
}> = [
  { id: 'ucl', label: 'Şampiyonlar Ligi', accentHex: '#818cf8', bgBaseHex: '#0b1b5c', sampleBg: '/cl-bg.png' },
  { id: 'uecl', label: 'Konferans Yeşili', accentHex: '#22c55e', bgBaseHex: '#072b14', sampleBg: '/el-bg.png' },
  { id: 'uel', label: 'Avrupa Turuncusu', accentHex: '#fb923c', bgBaseHex: '#3d1704', sampleBg: '/el-bg.png' },
  { id: 'gold', label: 'FIFA Altın Kupa', accentHex: '#eab308', bgBaseHex: '#261c05' },
  { id: 'tff', label: 'TFF Kırmızı', accentHex: '#f43f5e', bgBaseHex: '#3b0712' },
  { id: 'epl', label: 'Kraliyet Moru', accentHex: '#c084fc', bgBaseHex: '#270936' },
  { id: 'ocean', label: 'Okyanus Mavisi', accentHex: '#38bdf8', bgBaseHex: '#07223d' },
  { id: 'crimson', label: 'Kupa Bordo', accentHex: '#ef4444', bgBaseHex: '#2e080b' }
];

const STANDARD_TARGET_LEAGUES: string[] = [
  'Trendyol Süper Lig',
  'Trendyol 1. Lig',
  'Nesine 2. Lig',
  'Nesine 3. Lig',
  'Ziraat Türkiye Kupası',
  'Türkiye Süper Kupa',
  'UEFA Champions League',
  'UEFA Europa League',
  'UEFA Conference League',
  'UEFA Super Cup',
  'UEFA Nations League',
  'Premier League',
  'FA Cup',
  'EFL Cup',
  'Community Shield',
  'Championship',
  'LaLiga',
  'Copa del Rey',
  'Supercopa de Espana',
  'Serie A',
  'Coppa Italia',
  'Supercoppa Italiana',
  'Bundesliga',
  '2. Bundesliga',
  'DFB-Pokal',
  'DFL-Supercup',
  'Ligue 1',
  'Coupe de France',
  'Trophee des Champions',
  'Eredivisie',
  'KNVB Beker',
  'Liga Portugal',
  'Taça De Portugal',
  'Taca da Liga',
  'Belgian Pro League',
  'Belgian Cup',
  'Super League Greece',
  'Greek Cup',
  'Bulgaria First League',
  'Bulgarian Cup',
  'Scottish Premiership',
  'Scottish FA Cup',
  'Austrian Bundesliga',
  'Austrian Cup',
  'Swiss Super League',
  'Schweizer Pokal',
  'Danish Superliga',
  'DBU Pokalen',
  'Allsvenskan',
  'Svenska Cupen',
  'Eliteserien',
  'NM Cupen',
  'Ekstraklasa',
  'Czech Liga',
  'HNL',
  'Serbia Super Liga',
  'Ukraine Premier League',
  'FIFA Intercontinental Cup',
  'FIFA Club World Cup',
  'Dünya Kupası Elemeleri'
];

// Storage Bucket gerekmeden PC ve cep telefonunda görseli optimize edip doğrudan bulut verisine gömer
async function optimizeImageToDataUrl(file: File, mode: 'logo' | 'bg'): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Dosya okunamadı'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      if (!rawDataUrl) return reject(new Error('Boş görsel verisi'));

      if (file.type === 'image/svg+xml' && rawDataUrl.length < 120_000) {
        resolve(rawDataUrl);
        return;
      }

      const img = new Image();
      img.onload = () => {
        const maxW = mode === 'logo' ? 220 : 820;
        const maxH = mode === 'logo' ? 220 : 360;
        let w = img.width || maxW;
        let h = img.height || maxH;
        if (w > maxW || h > maxH) {
          const ratio = Math.min(maxW / w, maxH / h);
          w = Math.max(16, Math.round(w * ratio));
          h = Math.max(16, Math.round(h * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        let compressed = canvas.toDataURL(
          'image/webp',
          mode === 'logo' ? 0.88 : 0.74
        );

        // Safari / iPadOS WebP desteklemezse arka plan PNG yerine hafif JPEG'e düşsün
        if (mode === 'bg' && compressed.length > 160_000) {
          compressed = canvas.toDataURL('image/jpeg', 0.74);
        }

        resolve(compressed);
      };
      img.onerror = () => reject(new Error('Görsel biçimi çözümlenemedi'));
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

async function extractPaletteFromImageSrc(
  src: string
): Promise<{ accentHex: string; bgBaseHex: string } | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 48;
        canvas.height = 48;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, 48, 48);
        const data = ctx.getImageData(0, 0, 48, 48).data;

        let bestR = 56;
        let bestG = 189;
        let bestB = 248;
        let bestScore = -1;

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 110) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const mx = Math.max(r, g, b);
          const mn = Math.min(r, g, b);
          const sat = mx === 0 ? 0 : (mx - mn) / mx;
          const lum = (r + g + b) / 3;
          if (lum < 28 || lum > 242) continue;
          const score = sat * 1.6 + (lum / 255) * 0.4;
          if (score > bestScore) {
            bestScore = score;
            bestR = r;
            bestG = g;
            bestB = b;
          }
        }

        const boost = (c: number) => Math.min(255, Math.max(65, Math.round(c * 1.12)));
        const accR = boost(bestR);
        const accG = boost(bestG);
        const accB = boost(bestB);

        const accentHex = `#${accR.toString(16).padStart(2, '0')}${accG
          .toString(16)
          .padStart(2, '0')}${accB.toString(16).padStart(2, '0')}`;

        const baseR = Math.max(6, Math.round(bestR * 0.24));
        const baseG = Math.max(6, Math.round(bestG * 0.24));
        const baseB = Math.max(10, Math.round(bestB * 0.26));
        const bgBaseHex = `#${baseR.toString(16).padStart(2, '0')}${baseG
          .toString(16)
          .padStart(2, '0')}${baseB.toString(16).padStart(16).padStart(2, '0')}`;

        resolve({ accentHex, bgBaseHex });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

interface LeagueThemeStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCategory?: string;
  bulletinCategories: string[];
  resolveDefaultLogo: (category: string) => string;
}

export default function LeagueThemeStudioModal({
  isOpen,
  onClose,
  initialCategory = '',
  bulletinCategories,
  resolveDefaultLogo
}: LeagueThemeStudioModalProps) {
  const [themesMap, setThemesMap] = useState<Record<string, LeagueThemeOverride>>({});
  const [removedSessionKeys, setRemovedSessionKeys] = useState<Record<string, boolean>>({});
  const [extraSessionCats, setExtraSessionCats] = useState<string[]>([]);
  const [dbMutated, setDbMutated] = useState<boolean>(false);

  const [searchText, setSearchText] = useState<string>('');
  const [newLeagueInput, setNewLeagueInput] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');

  const [draftLogoUrl, setDraftLogoUrl] = useState<string>('');
  const [draftLightLogoUrl, setDraftLightLogoUrl] = useState<string>('');
  const [draftBgImageUrl, setDraftBgImageUrl] = useState<string>('');
  const [draftAccentHex, setDraftAccentHex] = useState<string>('#22c55e');
  const [draftBgBaseHex, setDraftBgBaseHex] = useState<string>('#072b14');
  const [draftBgOpacity, setDraftBgOpacity] = useState<number>(0.42);
  const [draftShowWatermark, setDraftShowWatermark] = useState<boolean>(true);

  const [mergeTargetCategory, setMergeTargetCategory] = useState<string>('');
  const [categoryMatches, setCategoryMatches] = useState<CategoryBulletinMatchRow[]>([]);
  const [loadingCatMatches, setLoadingCatMatches] = useState<boolean>(false);
  const [showCatMatchesList, setShowCatMatchesList] = useState<boolean>(false);

  const [uploadingKind, setUploadingKind] = useState<'logo' | 'bg' | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>('');

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);

  const resolveAnyLogo = (catName: string, mapRef = themesMap): string => {
    const k = normalizeLeagueThemeKey(catName);
    const ex = mapRef[k];
    if (ex && !ex.hiddenInStudio && ex.logoUrl) return ex.logoUrl;
    const def = resolveDefaultLogo(catName);
    if (def) return def;
    return BUILTIN_MISSING_LEAGUE_LOGOS[k] || '';
  };

  const allKnownCategories = useMemo(() => {
    const byNorm = new Map<string, string>();

    [
      ...extraSessionCats,
      ...bulletinCategories,
      ...Object.values(themesMap)
        .filter((x) => !x.hiddenInStudio && !x.redirectTo)
        .map((x) => x.categoryName),
      ...STANDARD_TARGET_LEAGUES
    ].forEach((raw) => {
      const clean = String(raw || '').trim();
      const k = normalizeLeagueThemeKey(clean);
      if (!clean || !k) return;
      if (removedSessionKeys[k]) return;
      if (themesMap[k]?.hiddenInStudio) return;
      if (!byNorm.has(k)) {
        byNorm.set(k, clean);
      }
    });

    const arr = Array.from(byNorm.values());
    arr.sort((a, b) => {
      const kA = normalizeLeagueThemeKey(a);
      const kB = normalizeLeagueThemeKey(b);
      const hasLogoA = Boolean(resolveAnyLogo(a, themesMap));
      const hasLogoB = Boolean(resolveAnyLogo(b, themesMap));
      if (hasLogoA !== hasLogoB) return hasLogoA ? 1 : -1;

      const hasCustomA = Boolean(themesMap[kA] && !themesMap[kA].hiddenInStudio);
      const hasCustomB = Boolean(themesMap[kB] && !themesMap[kB].hiddenInStudio);
      if (hasCustomA !== hasCustomB) return hasCustomA ? -1 : 1;
      return a.localeCompare(b, 'tr');
    });

    return arr;
  }, [bulletinCategories, themesMap, removedSessionKeys, extraSessionCats, resolveDefaultLogo]);

  const mergeTargetOptions = useMemo(() => {
    const selKey = normalizeLeagueThemeKey(selectedCategory);
    const byNorm = new Map<string, string>();
    [...STANDARD_TARGET_LEAGUES, ...allKnownCategories].forEach((c) => {
      const clean = String(c || '').trim();
      const k = normalizeLeagueThemeKey(clean);
      if (clean && k && k !== selKey && !byNorm.has(k)) {
        byNorm.set(k, clean);
      }
    });
    return Array.from(byNorm.values()).sort((a, b) => a.localeCompare(b, 'tr'));
  }, [allKnownCategories, selectedCategory]);

  const loadCategoryIntoDraft = (catName: string, sourceMap = themesMap) => {
    const clean = String(catName || '').trim();
    if (!clean) return;
    setSelectedCategory(clean);
    setMergeTargetCategory('');
    const k = normalizeLeagueThemeKey(clean);
    const ex = sourceMap[k];
    setDraftLogoUrl(ex?.logoUrl || '');
    setDraftLightLogoUrl(ex?.lightLogoUrl || '');
    setDraftBgImageUrl(ex?.bgImageUrl || '');
    setDraftAccentHex(ex?.accentHex || '#22c55e');
    setDraftBgBaseHex(ex?.bgBaseHex || '#072b14');
    setDraftBgOpacity(typeof ex?.bgOpacity === 'number' ? ex.bgOpacity : 0.42);
    setDraftShowWatermark(ex?.showWatermark !== false);
    setShowCatMatchesList(false);
    setStatusMsg('');
  };

  useEffect(() => {
    if (!isOpen) return;
    setDbMutated(false);
    ensureHydratedFromLocal();
    setThemesMap({ ...CUSTOM_LEAGUE_THEMES_MAP });
    refreshLeagueThemesCache().then((fresh) => {
      setThemesMap({ ...fresh });
      const visibleList = allKnownCategories.filter(
        (c) => !fresh[normalizeLeagueThemeKey(c)]?.hiddenInStudio
      );
      const startCat =
        (initialCategory && !fresh[normalizeLeagueThemeKey(initialCategory)]?.hiddenInStudio
          ? initialCategory
          : '') ||
        visibleList[0] ||
        'Super League Greece';
      loadCategoryIntoDraft(startCat, fresh);
    });
  }, [isOpen, initialCategory]);

  useEffect(() => {
    if (!isOpen || !selectedCategory) {
      setCategoryMatches([]);
      return;
    }

    const selKey = normalizeLeagueThemeKey(selectedCategory);
    const rawVariants = Array.from(
      new Set([
        selectedCategory,
        selectedCategory.trim(),
        ...bulletinCategories.filter((bc) => normalizeLeagueThemeKey(bc) === selKey)
      ])
    ).filter(Boolean);

    let cancelled = false;
    setLoadingCatMatches(true);

    supabase
      .from('matches_bulletin')
      .select('week_num, match_index, home_team, away_team, match_date, category')
      .in('category', rawVariants)
      .order('week_num', { ascending: false })
      .order('match_index', { ascending: true })
      .limit(40)
      .then(({ data }) => {
        if (cancelled) return;
        setCategoryMatches((data || []) as CategoryBulletinMatchRow[]);
        setLoadingCatMatches(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedCategory, bulletinCategories]);

  if (!isOpen) return null;

  const handleCloseModal = () => {
    onClose();
    if (dbMutated && typeof window !== 'undefined') {
      clearLocalMatchCaches();
      window.location.reload();
    }
  };

  // Storage Bucket gerektirmeden doğrudan mevcut Supabase tablosuna bulut kaydı yazar (PC + Mobil uyumlu)
  const persistNextMap = async (
    nextMap: Record<string, LeagueThemeOverride>,
    okText: string
  ) => {
    setSaving(true);
    setStatusMsg('');
    try {
      CUSTOM_LEAGUE_THEMES_MAP = nextMap;
      setThemesMap(nextMap);
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextMap));
      } catch {}
      broadcastThemesUpdated();

      const nowDt = new Date();
      const timeStr = `${String(nowDt.getHours()).padStart(2, '0')}:${String(
        nowDt.getMinutes()
      ).padStart(2, '0')}:${String(nowDt.getSeconds()).padStart(2, '0')}`;

      const payloadJson = JSON.stringify([
        {
          type: 'ETML_LEAGUE_THEMES_V1',
          themes: nextMap,
          updatedAt: Date.now()
        }
      ]);

      const { error: dbErr } = await supabase.from('live_matches').upsert(
        [
          {
            id: CLOUD_THEME_CONFIG_ROW_ID,
            api_match_id: null,
            home_score: '-',
            away_score: '-',
            status: 'NOT_STARTED',
            elapsed: null,
            events: payloadJson,
            updated_by: 'THEME_STUDIO',
            updated_at: timeStr
          }
        ],
        { onConflict: 'id' }
      );

      if (dbErr) {
        setStatusMsg(`⚠️ Cihaza kaydedildi ancak veritabanı senkron hatası: ${dbErr.message}`);
      } else {
        setStatusMsg(okText);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleMergeChangeCategory = async () => {
    const oldCat = selectedCategory.trim();
    const targetCat = mergeTargetCategory.trim();
    const oldKey = normalizeLeagueThemeKey(oldCat);
    const targetKey = normalizeLeagueThemeKey(targetCat);

    if (!oldKey || !targetKey || oldKey === targetKey) {
      alert('Lütfen önce aktarılacak hedef ligi kutudan seçin.');
      return;
    }

    const matchInfo =
      categoryMatches.length > 0
        ? `Bültendeki ${categoryMatches.length} maç "${targetCat}" kategorisine aktarılacak ve `
        : '';

    const ok = window.confirm(
      `⇄ LİG DEĞİŞTİR & BİRLEŞTİR (CHANGE)\n\n${matchInfo}"${oldCat}" başlığı "${targetCat}" ile birleştirilip listeden kaldırılacak.\n\nOnaylıyor musunuz?`
    );
    if (!ok) return;

    setSaving(true);
    setStatusMsg('');
    try {
      const rawVariants = Array.from(
        new Set([
          oldCat,
          ...bulletinCategories.filter((bc) => normalizeLeagueThemeKey(bc) === oldKey)
        ])
      ).filter(Boolean);

      await Promise.all([
        supabase
          .from('matches_bulletin')
          .update({ category: targetCat })
          .in('category', rawVariants),
        supabase
          .from('etml_official_matches')
          .update({ category: targetCat })
          .in('category', rawVariants)
      ]);

      clearLocalMatchCaches();
      setDbMutated(true);
      setRemovedSessionKeys((prev) => ({ ...prev, [oldKey]: true }));
      setExtraSessionCats((prev) => (prev.includes(targetCat) ? prev : [targetCat, ...prev]));

      const nextMap: Record<string, LeagueThemeOverride> = {
        ...themesMap,
        [oldKey]: {
          categoryName: oldCat,
          redirectTo: targetKey,
          redirectName: targetCat,
          hiddenInStudio: true,
          updatedAt: Date.now()
        }
      };

      if (nextMap[targetKey]?.hiddenInStudio) {
        nextMap[targetKey] = {
          ...nextMap[targetKey],
          hiddenInStudio: false,
          redirectTo: undefined,
          updatedAt: Date.now()
        };
      }

      await persistNextMap(
        nextMap,
        `✅ "${oldCat}" tüm maçlarıyla birlikte "${targetCat}" ligine aktarıldı ve buluta kaydedildi!`
      );

      loadCategoryIntoDraft(targetCat, nextMap);
    } catch (err: any) {
      setStatusMsg(`⚠️ Aktarım hatası: ${err?.message || 'Bilinmeyen hata'}`);
      setSaving(false);
    }
  };

  const handleMoveSingleMatchToTarget = async (row: CategoryBulletinMatchRow) => {
    const targetCat = mergeTargetCategory.trim();
    if (!targetCat) {
      alert('Lütfen önce yukarıdaki kutudan hedef ligi seçin.');
      return;
    }

    setSaving(true);
    try {
      await Promise.all([
        supabase
          .from('matches_bulletin')
          .update({ category: targetCat })
          .eq('week_num', row.week_num)
          .eq('match_index', row.match_index),
        supabase
          .from('etml_official_matches')
          .update({ category: targetCat })
          .eq('week_num', row.week_num)
          .eq('match_index', row.match_index)
      ]);

      clearLocalMatchCaches();
      setDbMutated(true);
      setCategoryMatches((prev) =>
        prev.filter(
          (m) => !(m.week_num === row.week_num && m.match_index === row.match_index)
        )
      );
      setStatusMsg(
        `✅ ${row.week_num}. Hafta #${row.match_index} (${row.home_team} - ${row.away_team}) → "${targetCat}" ligine taşındı!`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRenameCategory = async () => {
    const oldCat = selectedCategory.trim();
    const oldKey = normalizeLeagueThemeKey(oldCat);
    if (!oldKey) return;

    const input = window.prompt(
      `"${oldCat}" kategori adını yeni haliyle yazın (Bültendeki tüm maçları da bu isme güncellenir):`,
      oldCat
    );
    if (!input) return;

    const newCat = input.trim();
    const newKey = normalizeLeagueThemeKey(newCat);
    if (!newCat || !newKey || newCat === oldCat) return;

    setSaving(true);
    try {
      const rawVariants = Array.from(
        new Set([
          oldCat,
          ...bulletinCategories.filter((bc) => normalizeLeagueThemeKey(bc) === oldKey)
        ])
      ).filter(Boolean);

      await Promise.all([
        supabase
          .from('matches_bulletin')
          .update({ category: newCat })
          .in('category', rawVariants),
        supabase
          .from('etml_official_matches')
          .update({ category: newCat })
          .in('category', rawVariants)
      ]);

      clearLocalMatchCaches();
      setDbMutated(true);
      setRemovedSessionKeys((prev) => ({ ...prev, [oldKey]: true }));
      setExtraSessionCats((prev) => [newCat, ...prev]);

      const prevOverride = themesMap[oldKey];
      const nextMap: Record<string, LeagueThemeOverride> = { ...themesMap };

      if (prevOverride && !prevOverride.hiddenInStudio) {
        nextMap[newKey] = {
          ...prevOverride,
          categoryName: newCat,
          hiddenInStudio: false,
          redirectTo: undefined,
          updatedAt: Date.now()
        };
      }

      if (oldKey !== newKey) {
        nextMap[oldKey] = {
          categoryName: oldCat,
          redirectTo: newKey,
          redirectName: newCat,
          hiddenInStudio: true,
          updatedAt: Date.now()
        };
      }

      await persistNextMap(
        nextMap,
        `✅ "${oldCat}" adı tüm maç kartlarında "${newCat}" olarak değiştirildi ve buluta kaydedildi!`
      );
      loadCategoryIntoDraft(newCat, nextMap);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCategoryFromList = async () => {
    const cleanCat = selectedCategory.trim();
    const key = normalizeLeagueThemeKey(cleanCat);
    if (!key) return;

    const warnExtra =
      categoryMatches.length > 0
        ? `\n\nNot: Bültende bu isimle kayıtlı ${categoryMatches.length} maç var. Maçları başka lige taşımak istiyorsanız iptal edip yukarıdaki "⇄ Tümünü Aktar (Change)" kutusunu kullanabilirsiniz.`
        : '';

    const ok = window.confirm(
      `🗑️ "${cleanCat}" satırını stüdyo listesinden kaldırmak istiyor musunuz?${warnExtra}`
    );
    if (!ok) return;

    setRemovedSessionKeys((prev) => ({ ...prev, [key]: true }));
    const nextMap: Record<string, LeagueThemeOverride> = {
      ...themesMap,
      [key]: {
        categoryName: cleanCat,
        hiddenInStudio: true,
        updatedAt: Date.now()
      }
    };

    const remaining = allKnownCategories.filter((c) => normalizeLeagueThemeKey(c) !== key);
    await persistNextMap(nextMap, `🗑️ "${cleanCat}" listeden kaldırıldı ve buluta kaydedildi.`);
    if (remaining[0]) {
      loadCategoryIntoDraft(remaining[0], nextMap);
    }
  };

  const handleUploadAssetFile = async (file: File, kind: 'logo' | 'bg') => {
    if (!selectedCategory) return;
    setUploadingKind(kind);
    setStatusMsg('');
    try {
      const dataUrl = await optimizeImageToDataUrl(file, kind);
      const autoPal = await extractPaletteFromImageSrc(dataUrl);

      if (kind === 'logo') {
        setDraftLogoUrl(dataUrl);
        if (autoPal && !draftBgImageUrl) {
          setDraftAccentHex(autoPal.accentHex);
          setDraftBgBaseHex(autoPal.bgBaseHex);
        }
        setStatusMsg(
          '✅ Lig logosu hazırlandı ve renk tonu algılandı. Alttaki "Kaydet" butonuna basarak tüm cihazlara yayınlayın.'
        );
      } else {
        setDraftBgImageUrl(dataUrl);
        if (autoPal) {
          setDraftAccentHex(autoPal.accentHex);
          setDraftBgBaseHex(autoPal.bgBaseHex);
        }
        setStatusMsg(
          '✅ Maç kartı arka planı hazırlandı ve otomatik tema üretildi. Alttaki "Kaydet" butonuna basarak yayınlayın.'
        );
      }
    } catch (err: any) {
      setStatusMsg(`⚠️ Görsel işlenemedi: ${err?.message || 'Bilinmeyen hata'}`);
    } finally {
      setUploadingKind(null);
    }
  };

  const handleAutoExtractFromCurrentUrls = async () => {
    const targetSrc = draftBgImageUrl || draftLogoUrl || resolveAnyLogo(selectedCategory);
    if (!targetSrc) {
      setStatusMsg('⚠️ Renk çıkarmak için önce bir logo veya arka plan görseli ekleyin.');
      return;
    }
    const pal = await extractPaletteFromImageSrc(targetSrc);
    if (pal) {
      setDraftAccentHex(pal.accentHex);
      setDraftBgBaseHex(pal.bgBaseHex);
      setStatusMsg('🪄 Görselden otomatik çerçeve ve stadyum rengi üretildi!');
    } else {
      setStatusMsg(
        'ℹ️ Dış link güvenlik (CORS) kısıtlı; alttaki hazır renk şablonlarından birini seçebilirsiniz.'
      );
    }
  };

  const handleSaveLeagueTheme = async () => {
    const cleanCat = selectedCategory.trim();
    const key = normalizeLeagueThemeKey(cleanCat);
    if (!key) return;

    const entry: LeagueThemeOverride = {
      categoryName: cleanCat,
      logoUrl: draftLogoUrl.trim() || undefined,
      lightLogoUrl: draftLightLogoUrl.trim() || undefined,
      bgImageUrl: draftBgImageUrl.trim() || undefined,
      accentHex: draftAccentHex,
      bgBaseHex: draftBgBaseHex,
      bgOpacity: draftBgOpacity,
      showWatermark: draftShowWatermark,
      hiddenInStudio: false,
      redirectTo: undefined,
      updatedAt: Date.now()
    };

    const nextMap = { ...themesMap, [key]: entry };
    (EQUIVALENT_LEAGUE_ALIASES[key] || []).forEach((alKey) => {
      nextMap[alKey] = { ...entry };
    });

    await persistNextMap(
      nextMap,
      `✅ "${cleanCat}" logosu ve maç kartı teması buluta kaydedildi (PC ve mobil tüm cihazlarda aktif)!`
    );
  };

  const handleResetSelectedLeague = async () => {
    const key = normalizeLeagueThemeKey(selectedCategory);
    if (!key || !themesMap[key]) return;
    const nextMap = { ...themesMap };
    delete nextMap[key];
    (EQUIVALENT_LEAGUE_ALIASES[key] || []).forEach((alKey) => {
      delete nextMap[alKey];
    });
    setDraftLogoUrl('');
    setDraftLightLogoUrl('');
    setDraftBgImageUrl('');
    await persistNextMap(nextMap, `🗑️ "${selectedCategory}" özel teması varsayılana sıfırlandı.`);
  };

  const previewLogo = draftLogoUrl.trim() || resolveAnyLogo(selectedCategory);
  const dynStyles = buildDynamicCardStylesFromHex(draftAccentHex, draftBgBaseHex);
  const filteredCats = allKnownCategories.filter(
    (c) => !searchText.trim() || normalizeLeagueThemeKey(c).includes(normalizeLeagueThemeKey(searchText))
  );

  const isInlineLogo = draftLogoUrl.startsWith('data:');
  const isInlineBg = draftBgImageUrl.startsWith('data:');

  return (
    <div
      onClick={handleCloseModal}
      className="fixed inset-0 z-[310] bg-black/85 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl rounded-3xl border border-white/15 bg-[#10131a] text-white shadow-[0_24px_70px_rgba(0,0,0,0.9)] overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* ÜST BAŞLIK */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#161a24] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-sm sm:text-base font-black tracking-tight flex items-center gap-2">
              <span>🖼️</span>
              <span>Lig Logoları &amp; Maç Kartı Arka Plan Tema Stüdyosu</span>
            </h2>
            <p className="text-[11px] text-slate-400">
              Yanlış gelen lig başlıklarını başka ligle birleştirebilir (Change), adını düzeltebilir, silebilir ve logo/tema atayabilirsiniz.
            </p>
          </div>

          <button
            type="button"
            onClick={handleCloseModal}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-rose-600 text-white text-xs font-black cursor-pointer transition-colors shrink-0"
          >
            {dbMutated ? '✓ Kapat & Uygula' : '✕ Kapat'}
          </button>
        </div>

        {/* ANA GÖVDE */}
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] divide-y lg:divide-y-0 lg:divide-x divide-white/10">
          {/* SOL SÜTUN: LİG / TURNUVA SEÇİCİ */}
          <div className="p-3.5 flex flex-col gap-2.5 bg-[#0d1016]">
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Lig veya kupa ara..."
              className="w-full px-3 py-2 rounded-xl bg-[#181c26] border border-white/10 text-xs font-bold text-white outline-none"
            />

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newLeagueInput}
                onChange={(e) => setNewLeagueInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const clean = newLeagueInput.trim();
                    if (!clean) return;
                    const k = normalizeLeagueThemeKey(clean);
                    setRemovedSessionKeys((prev) => {
                      const copy = { ...prev };
                      delete copy[k];
                      return copy;
                    });
                    setExtraSessionCats((prev) => [clean, ...prev]);
                    if (themesMap[k]?.hiddenInStudio) {
                      const nextMap = { ...themesMap };
                      delete nextMap[k];
                      setThemesMap(nextMap);
                    }
                    loadCategoryIntoDraft(clean);
                    setNewLeagueInput('');
                  }
                }}
                placeholder="Sıfırdan turnuva adı ekle..."
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-[#181c26] border border-white/10 text-[11px] font-semibold text-white outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = newLeagueInput.trim();
                  if (!clean) return;
                  const k = normalizeLeagueThemeKey(clean);
                  setRemovedSessionKeys((prev) => {
                    const copy = { ...prev };
                    delete copy[k];
                    return copy;
                  });
                  setExtraSessionCats((prev) => [clean, ...prev]);
                  if (themesMap[k]?.hiddenInStudio) {
                    const nextMap = { ...themesMap };
                    delete nextMap[k];
                    setThemesMap(nextMap);
                  }
                  loadCategoryIntoDraft(clean);
                  setNewLeagueInput('');
                }}
                className="px-2.5 py-1.5 rounded-xl bg-[#00985f] hover:bg-[#00b06f] text-white text-[11px] font-black shrink-0 cursor-pointer"
              >
                + Seç
              </button>
            </div>

            <div className="max-h-[220px] lg:max-h-[62vh] overflow-y-auto flex flex-col gap-1 pr-0.5">
              {filteredCats.map((cat) => {
                const k = normalizeLeagueThemeKey(cat);
                const custom = themesMap[k];
                const hasCustom = Boolean(custom && !custom.hiddenInStudio);
                const lgUrl = resolveAnyLogo(cat, themesMap);
                const isSel = normalizeLeagueThemeKey(selectedCategory) === k;

                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => loadCategoryIntoDraft(cat)}
                    className={`px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                      isSel
                        ? 'bg-[#00985f]/25 border-[#26d07c] text-white'
                        : 'bg-[#151922] border-white/5 hover:bg-[#1c222e] text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {lgUrl ? (
                        <img src={lgUrl} alt="" className="w-5 h-5 object-contain shrink-0" />
                      ) : (
                        <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-black flex items-center justify-center shrink-0">
                          ?
                        </span>
                      )}
                      <span className="text-xs font-bold truncate">{cat}</span>
                    </div>

                    {!lgUrl ? (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-black shrink-0">
                        Logo Yok
                      </span>
                    ) : hasCustom ? (
                      <span className="px-1.5 py-0.5 rounded bg-[#00985f]/30 text-[#4ade80] text-[9px] font-black shrink-0">
                        Özel
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* SAĞ SÜTUN */}
          <div className="p-4 sm:p-5 flex flex-col gap-3.5 overflow-y-auto">
            {/* BAŞLIK + ADINI DÜZELT / SİL / OTOMATİK TEMA */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                {previewLogo ? (
                  <img src={previewLogo} alt="" className="w-8 h-8 object-contain shrink-0" />
                ) : (
                  <span className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center text-xs font-black shrink-0">
                    ?
                  </span>
                )}
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-black truncate">
                    {selectedCategory || 'Turnuva Seçin'}
                  </div>
                  <div className="text-[10.5px] text-slate-400 flex items-center gap-2">
                    <span>Anahtar: {normalizeLeagueThemeKey(selectedCategory)}</span>
                    <span className="text-amber-300 font-bold">
                      {loadingCatMatches
                        ? '• Maçlar kontrol ediliyor...'
                        : `• Bültende ${categoryMatches.length} maç`}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={saving || !selectedCategory}
                  onClick={handleRenameCategory}
                  className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500 text-amber-200 hover:text-slate-950 border border-amber-400/50 text-[11px] font-black cursor-pointer transition-colors"
                  title="Bu kategorinin adını tüm maçlarda değiştir"
                >
                  ✏️ Adını Düzelt
                </button>

                <button
                  type="button"
                  disabled={saving || !selectedCategory}
                  onClick={handleDeleteCategoryFromList}
                  className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/45 text-[11px] font-black cursor-pointer transition-colors"
                  title="Bu satırı listeden kaldır"
                >
                  🗑️ Listeden Sil
                </button>

                <button
                  type="button"
                  onClick={handleAutoExtractFromCurrentUrls}
                  className="px-2.5 py-1.5 rounded-xl bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-400/50 text-indigo-100 text-[11px] font-black cursor-pointer transition-colors"
                >
                  🪄 Otomatik Tema
                </button>
              </div>
            </div>

            {/* BAŞKA LİGLE DEĞİŞTİR / BİRLEŞTİR (CHANGE) KUTUSU */}
            <div className="rounded-2xl border border-amber-400/40 bg-amber-500/[0.07] p-3 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-amber-300">
                  ⇄ Başka Ligle Değiştir / Birleştir (Change)
                </span>
                {categoryMatches.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowCatMatchesList((v) => !v)}
                    className="text-[11px] font-extrabold text-cyan-300 hover:underline cursor-pointer"
                  >
                    {showCatMatchesList
                      ? `Maçları Gizle (${categoryMatches.length}) ▲`
                      : `İçindeki ${categoryMatches.length} Maçı Gör ▼`}
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <select
                  value={mergeTargetCategory}
                  onChange={(e) => setMergeTargetCategory(e.target.value)}
                  className="flex-1 bg-[#0e1118] border border-amber-400/45 rounded-xl px-3 py-2 text-xs font-extrabold text-white outline-none cursor-pointer"
                >
                  <option value="">-- Aktarılacak Hedef Ligi Seçin --</option>
                  {mergeTargetOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      Hedef Lig: {opt}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={saving || !selectedCategory || !mergeTargetCategory}
                  onClick={handleMergeChangeCategory}
                  className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black uppercase tracking-wide shrink-0 cursor-pointer disabled:opacity-40 shadow"
                >
                  ⇄ Tümünü Aktar &amp; Kaldır
                </button>
              </div>

              {showCatMatchesList && categoryMatches.length > 0 && (
                <div className="max-h-36 overflow-y-auto border-t border-white/10 pt-2 flex flex-col gap-1">
                  {categoryMatches.map((m) => (
                    <div
                      key={`${m.week_num}-${m.match_index}`}
                      className="px-2.5 py-1.5 rounded-lg bg-[#0d1017] border border-white/10 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="truncate font-bold text-slate-200">
                        <strong className="text-amber-300">
                          {m.week_num}.H #{m.match_index}
                        </strong>{' '}
                        • {m.home_team} - {m.away_team}
                      </span>
                      <button
                        type="button"
                        disabled={saving || !mergeTargetCategory}
                        onClick={() => handleMoveSingleMatchToTarget(m)}
                        className="px-2 py-0.5 rounded bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-[10px] font-black shrink-0 cursor-pointer"
                      >
                        Sadece Bunu Aktar →
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 1) LİG / KUPA LOGOSU YÜKLEME & URL */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-2xl border border-white/10 bg-[#161a24] p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-emerald-300">1. Turnuva / Lig Logosu</span>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadAssetFile(f, 'logo');
                      e.currentTarget.value = '';
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingKind === 'logo'}
                    onClick={() => logoInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg bg-[#00985f] hover:bg-[#00b06f] text-white text-[11px] font-black cursor-pointer disabled:opacity-50"
                  >
                    {uploadingKind === 'logo' ? '⏳ İşleniyor...' : '📁 Logo Yükle'}
                  </button>
                </div>

                {isInlineLogo ? (
                  <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/45 flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-emerald-300 truncate">
                      ✅ Cihazdan logo yüklendi
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftLogoUrl('')}
                      className="text-rose-300 hover:text-white font-black text-[11px] shrink-0 cursor-pointer"
                    >
                      ✕ Kaldır
                    </button>
                  </div>
                ) : (
                  <input
                    type="text"
                    value={draftLogoUrl}
                    onChange={(e) => setDraftLogoUrl(e.target.value)}
                    placeholder="Logo URL yapıştırın veya dosyadan yükleyin..."
                    className="w-full px-3 py-2 rounded-xl bg-[#0e1118] border border-white/10 text-xs text-white outline-none"
                  />
                )}

                <input
                  type="text"
                  value={draftLightLogoUrl.startsWith('data:') ? '' : draftLightLogoUrl}
                  onChange={(e) => setDraftLightLogoUrl(e.target.value)}
                  placeholder="Açık (Beyaz) tema için ayrı logo URL (isteğe bağlı)"
                  className="w-full px-3 py-1.5 rounded-xl bg-[#0e1118] border border-white/10 text-[11px] text-slate-300 outline-none"
                />
              </div>

              {/* 2) MAÇ KARTI ARKA PLAN GÖRSELİ YÜKLEME & URL */}
              <div className="rounded-2xl border border-white/10 bg-[#161a24] p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-sky-300">2. Maç Kartı Arka Plan Deseni</span>
                  <input
                    ref={bgInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadAssetFile(f, 'bg');
                      e.currentTarget.value = '';
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingKind === 'bg'}
                    onClick={() => bgInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-black cursor-pointer disabled:opacity-50"
                  >
                    {uploadingKind === 'bg' ? '⏳ İşleniyor...' : '🖼️ Arka Plan Yükle'}
                  </button>
                </div>

                {isInlineBg ? (
                  <div className="px-3 py-2 rounded-xl bg-sky-500/15 border border-sky-400/45 flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-sky-300 truncate">
                      ✅ Cihazdan arka plan yüklendi
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftBgImageUrl('')}
                      className="text-rose-300 hover:text-white font-black text-[11px] shrink-0 cursor-pointer"
                    >
                      ✕ Kaldır
                    </button>
                  </div>
                ) : (
                  <input
                    type="text"
                    value={draftBgImageUrl}
                    onChange={(e) => setDraftBgImageUrl(e.target.value)}
                    placeholder="Arka plan görsel URL (Örn: /cl-bg.png) veya yükleyin..."
                    className="w-full px-3 py-2 rounded-xl bg-[#0e1118] border border-white/10 text-xs text-white outline-none"
                  />
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[10px] font-bold text-slate-400">Hazır Doku:</span>
                  {[
                    { lbl: 'ŞL Yıldız', url: '/cl-bg.png' },
                    { lbl: 'UEFA Dalga', url: '/el-bg.png' },
                    { lbl: 'Sade Degrade', url: '' }
                  ].map((tx) => (
                    <button
                      key={tx.lbl}
                      type="button"
                      onClick={() => setDraftBgImageUrl(tx.url)}
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold cursor-pointer ${
                        draftBgImageUrl === tx.url
                          ? 'bg-sky-500/25 border-sky-400 text-white'
                          : 'bg-black/35 border-white/10 text-slate-300'
                      }`}
                    >
                      {tx.lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 3) HAZIR RENK ŞABLONLARI VE İNCE AYARLAR */}
            <div className="rounded-2xl border border-white/10 bg-[#161a24] p-3.5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-amber-300">
                  3. Tek Tık Hazır Renk Temaları &amp; Filigran Ayarı
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftShowWatermark}
                    onChange={(e) => setDraftShowWatermark(e.target.checked)}
                    className="accent-[#00985f]"
                  />
                  <span>Kartların Altında Filigran Kupa Logosu Göster</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {THEME_PRESETS.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => {
                      setDraftAccentHex(pr.accentHex);
                      setDraftBgBaseHex(pr.bgBaseHex);
                      if (!draftBgImageUrl && pr.sampleBg) {
                        setDraftBgImageUrl(pr.sampleBg);
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-xl border border-white/15 bg-black/35 hover:bg-white/10 text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-white/40 shrink-0"
                      style={{ backgroundColor: pr.accentHex }}
                    />
                    <span>{pr.label}</span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#0e1118] border border-white/10 text-xs font-bold">
                  <span>Çerçeve / Vurgu:</span>
                  <input
                    type="color"
                    value={draftAccentHex}
                    onChange={(e) => setDraftAccentHex(e.target.value)}
                    className="w-8 h-6 bg-transparent cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#0e1118] border border-white/10 text-xs font-bold">
                  <span>Kart Zemin Tonu:</span>
                  <input
                    type="color"
                    value={draftBgBaseHex}
                    onChange={(e) => setDraftBgBaseHex(e.target.value)}
                    className="w-8 h-6 bg-transparent cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#0e1118] border border-white/10 text-xs font-bold tabular-nums">
                  <span>Doku Gücü: %{Math.round(draftBgOpacity * 100)}</span>
                  <input
                    type="range"
                    min={0.15}
                    max={0.85}
                    step={0.05}
                    value={draftBgOpacity}
                    onChange={(e) => setDraftBgOpacity(parseFloat(e.target.value))}
                    className="w-20 accent-[#00985f]"
                  />
                </label>
              </div>
            </div>

            {/* 4) CANLI SİMÜLASYON ÖNİZLEMESİ */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-extrabold text-slate-400">
                Canlı Klasik Mod &amp; Maç Olayları Kartı Önizlemesi:
              </span>

              <div
                style={dynStyles.wrapStyle}
                className="relative rounded-lg border h-[29px] px-4 flex items-center justify-center overflow-hidden text-white"
              >
                {draftBgImageUrl && (
                  <div
                    className="pointer-events-none absolute inset-0 bg-cover bg-center"
                    style={{
                      backgroundImage: `url('${draftBgImageUrl}')`,
                      opacity: Math.min(0.9, draftBgOpacity + 0.25)
                    }}
                  />
                )}
                <div className="relative z-10 inline-flex items-center gap-1.5 text-xs font-black drop-shadow">
                  {previewLogo && <img src={previewLogo} alt="" className="w-4 h-4 object-contain" />}
                  <span>{selectedCategory}</span>
                </div>
              </div>

              <div
                style={dynStyles.wrapStyle}
                className="relative rounded-xl border overflow-hidden text-white"
              >
                {draftBgImageUrl && (
                  <div
                    className="pointer-events-none absolute inset-0 bg-cover bg-center"
                    style={{
                      backgroundImage: `url('${draftBgImageUrl}')`,
                      opacity: draftBgOpacity
                    }}
                  />
                )}
                {draftShowWatermark && previewLogo && (
                  <img
                    src={previewLogo}
                    alt=""
                    className="pointer-events-none absolute right-8 -bottom-2 w-16 h-16 object-contain opacity-[0.14]"
                  />
                )}

                <div className="relative z-10 px-3 py-2.5 flex items-center justify-between text-xs font-extrabold">
                  <span className="px-2 py-0.5 rounded-full bg-[#00985f] text-[10px] font-black">
                    64&apos;
                  </span>
                  <div className="flex items-center gap-3">
                    <span>Ajax</span>
                    <span className="text-sm font-black">2 - 1</span>
                    <span>Getafe</span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-black/40 border border-white/15 text-[10.5px]">
                    2-1
                  </span>
                </div>

                <div
                  style={dynStyles.subStyle}
                  className="relative z-10 px-3.5 py-2.5 border-t flex items-center justify-between gap-2 text-[11px]"
                >
                  <span className="text-slate-200/90 font-semibold">
                    62. Hafta #4 • Tahminler ve Maç İnfosu
                  </span>
                  <span
                    style={dynStyles.actionStyle}
                    className="px-3 py-1 rounded-full border text-[11px] font-black"
                  >
                    ⚽ Maç Olayları →
                  </span>
                </div>
              </div>
            </div>

            {statusMsg && (
              <div className="px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-xs font-bold text-amber-200">
                {statusMsg}
              </div>
            )}

            {/* KAYDET VE SIFIRLA BUTONLARI */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={
                  saving ||
                  !themesMap[normalizeLeagueThemeKey(selectedCategory)] ||
                  Boolean(themesMap[normalizeLeagueThemeKey(selectedCategory)]?.hiddenInStudio)
                }
                onClick={handleResetSelectedLeague}
                className="px-3.5 py-2.5 rounded-xl border border-rose-500/45 bg-rose-500/10 hover:bg-rose-600 text-rose-200 hover:text-white text-xs font-extrabold cursor-pointer disabled:opacity-35 transition-colors"
              >
                ↺ Temayı Varsayılana Sıfırla
              </button>

              <button
                type="button"
                disabled={saving || !selectedCategory}
                onClick={handleSaveLeagueTheme}
                className="px-5 py-2.5 rounded-xl bg-[#00985f] hover:bg-[#00b06f] text-white text-xs sm:text-sm font-black shadow-lg cursor-pointer disabled:opacity-50 transition-colors"
              >
                {saving ? '⏳ Buluta Kaydediliyor...' : '💾 Kaydet ve Tüm Maç Kartlarına Uygula'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}