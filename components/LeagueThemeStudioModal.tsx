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
  updatedAt?: number;
}

export const LEAGUE_THEME_UPDATED_EVENT = 'etml-league-themes-updated';
const LOCAL_STORAGE_KEY = 'etml_league_themes_v1';
const STORAGE_BUCKET = 'etml-arsiv';
const CONFIG_FOLDER = 'league-themes';
const ASSETS_FOLDER = 'league-assets';

let CUSTOM_LEAGUE_THEMES_MAP: Record<string, LeagueThemeOverride> = {};
let LOCAL_HYDRATED = false;

export function normalizeLeagueThemeKey(raw?: string | null): string {
  return String(raw || '')
    .replace(/(🏆|🇹🇷|\*)+/g, '')
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/İ/g, 'I')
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
  'ZIRAAT TURKIYE KUPASI': ['TURKIYE KUPASI', 'ZTK'],
  'TURKIYE KUPASI': ['ZIRAAT TURKIYE KUPASI', 'ZTK'],
  'FIFA INTERCONTINENTAL CUP': ['INTERCONTINENTAL CUP', 'KITALARARASI KUPA', 'FIFA KITALARARASI KUPA'],
  'TACA DE PORTUGAL': ['PORTUGAL CUP', 'PORTEKIZ KUPASI']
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

export function getCustomLeagueTheme(rawCategory?: string | null): LeagueThemeOverride | null {
  ensureHydratedFromLocal();
  const key = normalizeLeagueThemeKey(rawCategory);
  if (!key) return null;

  if (CUSTOM_LEAGUE_THEMES_MAP[key]) {
    return CUSTOM_LEAGUE_THEMES_MAP[key];
  }

  const aliases = EQUIVALENT_LEAGUE_ALIASES[key] || [];
  for (const al of aliases) {
    if (CUSTOM_LEAGUE_THEMES_MAP[al]) {
      return CUSTOM_LEAGUE_THEMES_MAP[al];
    }
  }

  return null;
}

export async function refreshLeagueThemesCache(): Promise<Record<string, LeagueThemeOverride>> {
  ensureHydratedFromLocal();
  try {
    const { data: files, error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .list(CONFIG_FOLDER, {
        limit: 20,
        sortBy: { column: 'name', order: 'desc' }
      });

    if (!error && Array.isArray(files) && files.length > 0) {
      const jsonFiles = files
        .filter((f) => f.name && f.name.endsWith('.json'))
        .sort((a, b) => b.name.localeCompare(a.name));

      if (jsonFiles[0]) {
        const { data: pub } = supabase.storage
          .from(STORAGE_BUCKET)
          .getPublicUrl(`${CONFIG_FOLDER}/${jsonFiles[0].name}`);

        if (pub?.publicUrl) {
          const res = await fetch(`${pub.publicUrl}?t=${Date.now()}`, { cache: 'no-store' });
          if (res.ok) {
            const cloudMap = await res.json();
            if (cloudMap && typeof cloudMap === 'object') {
              CUSTOM_LEAGUE_THEMES_MAP = cloudMap;
              if (typeof window !== 'undefined') {
                localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(cloudMap));
              }
              broadcastThemesUpdated();
            }
          }
        }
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

async function optimizeImageBlob(file: File, mode: 'logo' | 'bg'): Promise<{ blob: Blob; ext: string; mime: string }> {
  return new Promise((resolve) => {
    if (file.type === 'image/svg+xml') {
      resolve({ blob: file, ext: 'svg', mime: 'image/svg+xml' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = mode === 'logo' ? 512 : 1280;
        const maxH = mode === 'logo' ? 512 : 760;
        let w = img.width || maxW;
        let h = img.height || maxH;
        if (w > maxW || h > maxH) {
          const ratio = Math.min(maxW / w, maxH / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ blob: file, ext: 'png', mime: file.type || 'image/png' });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const outMime = mode === 'logo' ? 'image/png' : 'image/webp';
        const outExt = mode === 'logo' ? 'png' : 'webp';
        canvas.toBlob(
          (b) => {
            if (b) resolve({ blob: b, ext: outExt, mime: outMime });
            else resolve({ blob: file, ext: 'png', mime: file.type || 'image/png' });
          },
          outMime,
          mode === 'logo' ? 0.92 : 0.85
        );
      };
      img.onerror = () => resolve({ blob: file, ext: 'png', mime: file.type || 'image/png' });
      img.src = String(reader.result || '');
    };
    reader.onerror = () => resolve({ blob: file, ext: 'png', mime: file.type || 'image/png' });
    reader.readAsDataURL(file);
  });
}

async function extractPaletteFromImageSrc(src: string): Promise<{ accentHex: string; bgBaseHex: string } | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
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
          .padStart(2, '0')}${baseB.toString(16).padStart(2, '0')}`;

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

  const [uploadingKind, setUploadingKind] = useState<'logo' | 'bg' | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>('');

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);

  const allKnownCategories = useMemo(() => {
    const defaults = [
      'FIFA Intercontinental Cup',
      'Taça De Portugal',
      'UEFA Champions League',
      'UEFA Europa League',
      'UEFA Conference League',
      'UEFA Nations League',
      'Trendyol Süper Lig',
      'Trendyol 1. Lig',
      'Ziraat Türkiye Kupası',
      'Nesine 2. Lig',
      'Nesine 3. Lig',
      'Premier League',
      'FA Cup',
      'EFL Cup',
      'LaLiga',
      'Copa del Rey',
      'Serie A',
      'Coppa Italia',
      'Bundesliga',
      'DFB-Pokal',
      'Ligue 1',
      'Coupe de France',
      'Eredivisie',
      'Liga Portugal',
      'Scottish Premiership',
      'Belgian Pro League',
      'FIFA Club World Cup',
      'Dünya Kupası Elemeleri'
    ];

    const byNorm = new Map<string, string>();
    [...bulletinCategories, ...Object.values(themesMap).map((x) => x.categoryName), ...defaults].forEach(
      (raw) => {
        const clean = String(raw || '').trim();
        const k = normalizeLeagueThemeKey(clean);
        if (clean && k && !byNorm.has(k)) {
          byNorm.set(k, clean);
        }
      }
    );

    const arr = Array.from(byNorm.values());
    arr.sort((a, b) => {
      const kA = normalizeLeagueThemeKey(a);
      const kB = normalizeLeagueThemeKey(b);
      const hasLogoA = Boolean(themesMap[kA]?.logoUrl || resolveDefaultLogo(a));
      const hasLogoB = Boolean(themesMap[kB]?.logoUrl || resolveDefaultLogo(b));
      // Logosu eksik olanları en üstte göster ki hemen tamamlansın
      if (hasLogoA !== hasLogoB) return hasLogoA ? 1 : -1;
      const hasCustomA = Boolean(themesMap[kA]);
      const hasCustomB = Boolean(themesMap[kB]);
      if (hasCustomA !== hasCustomB) return hasCustomA ? -1 : 1;
      return a.localeCompare(b, 'tr');
    });

    return arr;
  }, [bulletinCategories, themesMap, resolveDefaultLogo]);

  const loadCategoryIntoDraft = (catName: string, sourceMap = themesMap) => {
    const clean = String(catName || '').trim();
    if (!clean) return;
    setSelectedCategory(clean);
    const k = normalizeLeagueThemeKey(clean);
    const ex = sourceMap[k];
    setDraftLogoUrl(ex?.logoUrl || '');
    setDraftLightLogoUrl(ex?.lightLogoUrl || '');
    setDraftBgImageUrl(ex?.bgImageUrl || '');
    setDraftAccentHex(ex?.accentHex || '#22c55e');
    setDraftBgBaseHex(ex?.bgBaseHex || '#072b14');
    setDraftBgOpacity(typeof ex?.bgOpacity === 'number' ? ex.bgOpacity : 0.42);
    setDraftShowWatermark(ex?.showWatermark !== false);
    setStatusMsg('');
  };

  useEffect(() => {
    if (!isOpen) return;
    ensureHydratedFromLocal();
    setThemesMap({ ...CUSTOM_LEAGUE_THEMES_MAP });
    refreshLeagueThemesCache().then((fresh) => {
      setThemesMap({ ...fresh });
      const startCat = initialCategory || allKnownCategories[0] || 'FIFA Intercontinental Cup';
      loadCategoryIntoDraft(startCat, fresh);
    });
  }, [isOpen, initialCategory]);

  if (!isOpen) return null;

  const handleUploadAssetFile = async (file: File, kind: 'logo' | 'bg') => {
    if (!selectedCategory) return;
    setUploadingKind(kind);
    setStatusMsg('');
    try {
      const { blob, ext, mime } = await optimizeImageBlob(file, kind);
      const slug = normalizeLeagueThemeKey(selectedCategory)
        .toLowerCase()
        .replace(/\s+/g, '-')
        .slice(0, 36);
      const fileName = `${slug || 'league'}-${kind}-${Date.now()}.${ext}`;
      const fullPath = `${ASSETS_FOLDER}/${fileName}`;

      const { error: upErr } = await supabase.storage.from(STORAGE_BUCKET).upload(fullPath, blob, {
        contentType: mime,
        upsert: true
      });

      if (upErr) {
        setStatusMsg(`⚠️ Dosya yükleme hatası: ${upErr.message}`);
        return;
      }

      const { data: pub } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(fullPath);
      const publicUrl = pub?.publicUrl || '';
      if (!publicUrl) {
        setStatusMsg('⚠️ Görsel yüklendi ancak açık URL alınamadı.');
        return;
      }

      const localObjUrl = URL.createObjectURL(blob);
      const autoPal = await extractPaletteFromImageSrc(localObjUrl);
      URL.revokeObjectURL(localObjUrl);

      if (kind === 'logo') {
        setDraftLogoUrl(publicUrl);
        if (autoPal && !draftBgImageUrl) {
          setDraftAccentHex(autoPal.accentHex);
          setDraftBgBaseHex(autoPal.bgBaseHex);
        }
        setStatusMsg('✅ Lig logosu yüklendi ve renk tonu algılandı. Kaydet tuşuna basarak mühürleyin.');
      } else {
        setDraftBgImageUrl(publicUrl);
        if (autoPal) {
          setDraftAccentHex(autoPal.accentHex);
          setDraftBgBaseHex(autoPal.bgBaseHex);
        }
        setStatusMsg('✅ Maç kartı arka planı yüklendi ve otomatik tema üretildi. Kaydet ile yayınlayın.');
      }
    } finally {
      setUploadingKind(null);
    }
  };

  const handleAutoExtractFromCurrentUrls = async () => {
    const targetSrc = draftBgImageUrl || draftLogoUrl || resolveDefaultLogo(selectedCategory);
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
      setStatusMsg('ℹ️ Dış link güvenlik (CORS) kısıtlı; alttaki hazır renk şablonlarından birini seçebilirsiniz.');
    }
  };

  const persistNextMap = async (nextMap: Record<string, LeagueThemeOverride>, okText: string) => {
    setSaving(true);
    setStatusMsg('');
    try {
      CUSTOM_LEAGUE_THEMES_MAP = nextMap;
      setThemesMap(nextMap);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextMap));
      broadcastThemesUpdated();

      const cfgName = `themes-cfg-${Date.now()}.json`;
      const blob = new Blob([JSON.stringify(nextMap)], { type: 'application/json' });
      const { error: upErr } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(`${CONFIG_FOLDER}/${cfgName}`, blob, {
          contentType: 'application/json',
          upsert: true
        });

      if (upErr) {
        setStatusMsg(`⚠️ Tarayıcıya kaydedildi ancak bulut hatası: ${upErr.message}`);
      } else {
        setStatusMsg(okText);
      }
    } finally {
      setSaving(false);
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
      updatedAt: Date.now()
    };

    const nextMap = { ...themesMap, [key]: entry };
    // Eşdeğer Türkçe/İngilizce turnuva adlarına da aynı anda bağla
    (EQUIVALENT_LEAGUE_ALIASES[key] || []).forEach((alKey) => {
      nextMap[alKey] = { ...entry };
    });

    await persistNextMap(
      nextMap,
      `✅ "${cleanCat}" logosu ve maç kartı arka plan teması tüm yarışmacılar için yayına alındı!`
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

  const previewLogo = draftLogoUrl.trim() || resolveDefaultLogo(selectedCategory);
  const dynStyles = buildDynamicCardStylesFromHex(draftAccentHex, draftBgBaseHex);
  const filteredCats = allKnownCategories.filter(
    (c) => !searchText.trim() || normalizeLeagueThemeKey(c).includes(normalizeLeagueThemeKey(searchText))
  );

  return (
    <div
      onClick={onClose}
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
              Atadığınız logo ve arka planlar Klasik Canlı Maç Kartlarına, Maç Olaylarına, Tahmin ve Arşiv Kartlarına otomatik uygulanır.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-rose-600 text-white text-xs font-black cursor-pointer transition-colors shrink-0"
          >
            ✕ Kapat
          </button>
        </div>

        {/* ANA GÖVDE: SOL LİG LİSTESİ | SAĞ TEMA & CANLI ÖNİZLEME */}
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] divide-y lg:divide-y-0 lg:divide-x divide-white/10">
          {/* SOL SÜTUN: LİG / TURNUVA SEÇİCİ VE SIFIRDAN EKLEME */}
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
                placeholder="Sıfırdan turnuva adı ekle..."
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-[#181c26] border border-white/10 text-[11px] font-semibold text-white outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = newLeagueInput.trim();
                  if (!clean) return;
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
                const lgUrl = custom?.logoUrl || resolveDefaultLogo(cat);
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
                    ) : custom ? (
                      <span className="px-1.5 py-0.5 rounded bg-[#00985f]/30 text-[#4ade80] text-[9px] font-black shrink-0">
                        Özel
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* SAĞ SÜTUN: LOGO YÜKLEME + ARKA PLAN YÜKLEME + OTOMATİK RENK & CANLI KART ÖNİZLEME */}
          <div className="p-4 sm:p-5 flex flex-col gap-4 overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                {previewLogo ? (
                  <img src={previewLogo} alt="" className="w-8 h-8 object-contain" />
                ) : (
                  <span className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center text-xs font-black">
                    ?
                  </span>
                )}
                <div>
                  <div className="text-sm sm:text-base font-black">{selectedCategory || 'Turnuva Seçin'}</div>
                  <div className="text-[10.5px] text-slate-400">
                    Anahtar: {normalizeLeagueThemeKey(selectedCategory)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleAutoExtractFromCurrentUrls}
                className="px-3 py-1.5 rounded-xl bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-400/50 text-indigo-100 text-xs font-black cursor-pointer transition-colors"
              >
                🪄 Görselden Otomatik Tema Üret
              </button>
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
                    {uploadingKind === 'logo' ? '⏳ Yükleniyor...' : '📁 Logo Yükle'}
                  </button>
                </div>

                <input
                  type="text"
                  value={draftLogoUrl}
                  onChange={(e) => setDraftLogoUrl(e.target.value)}
                  placeholder="Logo URL yapıştırın veya dosyadan yükleyin..."
                  className="w-full px-3 py-2 rounded-xl bg-[#0e1118] border border-white/10 text-xs text-white outline-none"
                />

                <input
                  type="text"
                  value={draftLightLogoUrl}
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
                    {uploadingKind === 'bg' ? '⏳ Yükleniyor...' : '🖼️ Arka Plan Yükle'}
                  </button>
                </div>

                <input
                  type="text"
                  value={draftBgImageUrl}
                  onChange={(e) => setDraftBgImageUrl(e.target.value)}
                  placeholder="Arka plan görsel URL (Örn: /cl-bg.png) veya yükleyin..."
                  className="w-full px-3 py-2 rounded-xl bg-[#0e1118] border border-white/10 text-xs text-white outline-none"
                />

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

            {/* 4) CANLI SİMÜLASYON ÖNİZLEMESİ (KAPALI + AÇILIR MAÇ OLAYLARI ÇEKMECESİ + FİLİGRAN) */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-extrabold text-slate-400">
                Canlı Klasik Mod &amp; Maç Olayları Kartı Önizlemesi:
              </span>

              {/* Üst Lig Çubuğu */}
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

              {/* Kapalı + Açılır Maç Kartı ve Alt Filigran Önizlemesi */}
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
                disabled={saving || !themesMap[normalizeLeagueThemeKey(selectedCategory)]}
                onClick={handleResetSelectedLeague}
                className="px-3.5 py-2.5 rounded-xl border border-rose-500/45 bg-rose-500/10 hover:bg-rose-600 text-rose-200 hover:text-white text-xs font-extrabold cursor-pointer disabled:opacity-35 transition-colors"
              >
                🗑️ Varsayılana Sıfırla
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