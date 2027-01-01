'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/utils/supabase';
import { getUniqueMatchId } from '@/utils/themeEngine';

type VisualMode = 'fotmob' | 'ebook-light' | 'ebook-dark' | 'etml-classic';
type RegionTab = 'CURATED' | 'TR' | 'BIG5' | 'UEFA' | 'OTHER_EU' | 'ALL_WORLD';

interface CuratedLeagueMeta {
  apiId: number;
  displayTr: string;
  dbCategory: string;
  region: 'TR' | 'BIG5' | 'UEFA' | 'OTHER_EU';
  priority: number;
  isTff: boolean;
}

interface CustomPinnedLeague {
  apiId: number;
  displayTr: string;
  dbCategory: string;
  isTff: boolean;
}

interface ProgramFixtureItem {
  fixtureId: number;
  kickoffMs: number;
  matchDateTr: string;
  matchTimeTr: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string;
  awayLogo: string;
  leagueId: number;
  leagueDisplay: string;
  leagueLogo: string;
  country: string;
  dbCategory: string;
  isTff: boolean;
  statusShort: string;
}

const API_SPORTS_KEY = '933e5ccc09194d0db30171e2bca20ca9';
const PORTAL_SESSION_KEY = 'etml_portal_session_v1';
const UNLIMITED_POOL_STORAGE_KEY = 'etml_onder_unlimited_pool_v2';
const LEGACY_DRAFT_MIGRATED_KEY = 'etml_onder_legacy_draft_migrated_v2';
const DAY_FIXTURES_CACHE_PREFIX = 'etml_onder_day_program_v3_';
const CUSTOM_PINNED_LEAGUES_KEY = 'etml_onder_pinned_leagues_v1';

const EXCLUDED_LOWER_TIER_IDS = new Set<number>([141, 136, 62, 41, 42, 80, 89, 95, 180]);

const TR_SHORT_DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const TR_SHORT_MONTHS = [
  'Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz',
  'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'
];

const CURATED_LEAGUES: CuratedLeagueMeta[] = [
  // TÜRKİYE LİGLERİ VE KUPALARI
  { apiId: 203, displayTr: 'Trendyol Süper Lig', dbCategory: 'Süper Lig', region: 'TR', priority: 1, isTff: true },
  { apiId: 204, displayTr: 'Trendyol 1. Lig', dbCategory: '1. Lig', region: 'TR', priority: 2, isTff: true },
  { apiId: 205, displayTr: 'Nesine 2. Lig', dbCategory: '2. Lig', region: 'TR', priority: 3, isTff: true },
  { apiId: 552, displayTr: 'Nesine 3. Lig (1. Grup)', dbCategory: '3. Lig', region: 'TR', priority: 4, isTff: true },
  { apiId: 553, displayTr: 'Nesine 3. Lig (2. Grup)', dbCategory: '3. Lig', region: 'TR', priority: 5, isTff: true },
  { apiId: 554, displayTr: 'Nesine 3. Lig (3. Grup)', dbCategory: '3. Lig', region: 'TR', priority: 6, isTff: true },
  { apiId: 1027, displayTr: 'Nesine 3. Lig (4. Grup)', dbCategory: '3. Lig', region: 'TR', priority: 7, isTff: true },
  { apiId: 206, displayTr: 'Ziraat Türkiye Kupası', dbCategory: 'Türkiye Kupası', region: 'TR', priority: 8, isTff: true },
  { apiId: 551, displayTr: 'Turkcell Süper Kupa', dbCategory: 'Türkiye Süper Kupa', region: 'TR', priority: 9, isTff: true },

  // UEFA & FIFA TURNUVALARI
  { apiId: 2, displayTr: 'UEFA Şampiyonlar Ligi', dbCategory: 'UEFA Champions League', region: 'UEFA', priority: 10, isTff: false },
  { apiId: 3, displayTr: 'UEFA Avrupa Ligi', dbCategory: 'UEFA Europa League', region: 'UEFA', priority: 11, isTff: false },
  { apiId: 848, displayTr: 'UEFA Konferans Ligi', dbCategory: 'UEFA Conference League', region: 'UEFA', priority: 12, isTff: false },
  { apiId: 531, displayTr: 'UEFA Süper Kupa', dbCategory: 'UEFA Super Cup', region: 'UEFA', priority: 13, isTff: false },
  { apiId: 5, displayTr: 'UEFA Uluslar Ligi', dbCategory: 'UEFA Nations League', region: 'UEFA', priority: 14, isTff: false },
  { apiId: 32, displayTr: 'Dünya Kupası Elemeleri', dbCategory: 'World Cup Qualification', region: 'UEFA', priority: 15, isTff: false },
  { apiId: 960, displayTr: 'EURO Elemeleri', dbCategory: 'EURO Qualification', region: 'UEFA', priority: 16, isTff: false },
  { apiId: 4, displayTr: 'EURO', dbCategory: 'EURO', region: 'UEFA', priority: 17, isTff: false },
  { apiId: 1, displayTr: 'FIFA Dünya Kupası', dbCategory: 'World Cup', region: 'UEFA', priority: 18, isTff: false },
  { apiId: 15, displayTr: 'FIFA Kulüpler Dünya Kupası', dbCategory: 'FIFA Club World Cup', region: 'UEFA', priority: 19, isTff: false },
  { apiId: 1168, displayTr: 'FIFA Kıtalararası Kupa', dbCategory: 'FIFA Intercontinental Cup', region: 'UEFA', priority: 20, isTff: false },

  // 5 BÜYÜK LİG + ULUSAL KUPALAR + SÜPER KUPALAR
  { apiId: 39, displayTr: 'İngiltere • Premier League', dbCategory: 'Premier League', region: 'BIG5', priority: 21, isTff: false },
  { apiId: 45, displayTr: 'İngiltere • FA Cup', dbCategory: 'FA Cup', region: 'BIG5', priority: 22, isTff: false },
  { apiId: 48, displayTr: 'İngiltere • EFL Carabao Cup', dbCategory: 'EFL Cup', region: 'BIG5', priority: 23, isTff: false },
  { apiId: 528, displayTr: 'İngiltere • Community Shield (Süper Kupa)', dbCategory: 'Community Shield', region: 'BIG5', priority: 24, isTff: false },

  { apiId: 140, displayTr: 'İspanya • LaLiga', dbCategory: 'LaLiga', region: 'BIG5', priority: 26, isTff: false },
  { apiId: 143, displayTr: 'İspanya • Copa del Rey (Kral Kupası)', dbCategory: 'Copa del Rey', region: 'BIG5', priority: 27, isTff: false },
  { apiId: 556, displayTr: 'İspanya • Supercopa (İspanya Süper Kupası)', dbCategory: 'Supercopa de Espana', region: 'BIG5', priority: 28, isTff: false },

  { apiId: 135, displayTr: 'İtalya • Serie A', dbCategory: 'Serie A', region: 'BIG5', priority: 30, isTff: false },
  { apiId: 137, displayTr: 'İtalya • Coppa Italia (İtalya Kupası)', dbCategory: 'Coppa Italia', region: 'BIG5', priority: 31, isTff: false },
  { apiId: 547, displayTr: 'İtalya • Supercoppa (İtalya Süper Kupası)', dbCategory: 'Supercoppa Italiana', region: 'BIG5', priority: 32, isTff: false },

  { apiId: 78, displayTr: 'Almanya • Bundesliga', dbCategory: 'Bundesliga', region: 'BIG5', priority: 34, isTff: false },
  { apiId: 81, displayTr: 'Almanya • DFB-Pokal (Almanya Kupası)', dbCategory: 'DFB-Pokal', region: 'BIG5', priority: 35, isTff: false },
  { apiId: 529, displayTr: 'Almanya • DFL-Supercup (Almanya Süper Kupası)', dbCategory: 'DFL-Supercup', region: 'BIG5', priority: 36, isTff: false },

  { apiId: 61, displayTr: 'Fransa • Ligue 1', dbCategory: 'Ligue 1', region: 'BIG5', priority: 38, isTff: false },
  { apiId: 66, displayTr: 'Fransa • Coupe de France (Fransa Kupası)', dbCategory: 'Coupe de France', region: 'BIG5', priority: 39, isTff: false },
  { apiId: 526, displayTr: 'Fransa • Trophée des Champions (Süper Kupa)', dbCategory: 'Trophee des Champions', region: 'BIG5', priority: 40, isTff: false },

  // DİĞER AVRUPA 1. LİGLERİ VE KUPALARI
  { apiId: 88, displayTr: 'Hollanda • Eredivisie', dbCategory: 'Eredivisie', region: 'OTHER_EU', priority: 50, isTff: false },
  { apiId: 90, displayTr: 'Hollanda • KNVB Beker', dbCategory: 'KNVB Beker', region: 'OTHER_EU', priority: 51, isTff: false },
  { apiId: 543, displayTr: 'Hollanda • Johan Cruyff Shield', dbCategory: 'Johan Cruyff Shield', region: 'OTHER_EU', priority: 52, isTff: false },

  { apiId: 94, displayTr: 'Portekiz • Liga Portugal', dbCategory: 'Liga Portugal', region: 'OTHER_EU', priority: 53, isTff: false },
  { apiId: 96, displayTr: 'Portekiz • Taça de Portugal', dbCategory: 'Taça de Portugal', region: 'OTHER_EU', priority: 54, isTff: false },
  { apiId: 97, displayTr: 'Portekiz • Taça da Liga (Lig Kupası)', dbCategory: 'Taca da Liga', region: 'OTHER_EU', priority: 55, isTff: false },
  { apiId: 550, displayTr: 'Portekiz • Supertaça', dbCategory: 'Supertaca Portugal', region: 'OTHER_EU', priority: 56, isTff: false },

  { apiId: 144, displayTr: 'Belçika • Pro League', dbCategory: 'Belgian Pro League', region: 'OTHER_EU', priority: 57, isTff: false },
  { apiId: 147, displayTr: 'Belçika • Croky Cup', dbCategory: 'Belgian Cup', region: 'OTHER_EU', priority: 58, isTff: false },

  { apiId: 197, displayTr: 'Yunanistan • Super League 1', dbCategory: 'Super League Greece', region: 'OTHER_EU', priority: 59, isTff: false },
  { apiId: 199, displayTr: 'Yunanistan • Greek Cup', dbCategory: 'Greek Cup', region: 'OTHER_EU', priority: 60, isTff: false },

  { apiId: 172, displayTr: 'Bulgaristan • First League', dbCategory: 'Bulgaria First League', region: 'OTHER_EU', priority: 61, isTff: false },
  { apiId: 174, displayTr: 'Bulgaristan • Bulgarian Cup', dbCategory: 'Bulgarian Cup', region: 'OTHER_EU', priority: 62, isTff: false },

  { apiId: 179, displayTr: 'İskoçya • Premiership', dbCategory: 'Scottish Premiership', region: 'OTHER_EU', priority: 63, isTff: false },
  { apiId: 181, displayTr: 'İskoçya • Scottish Cup', dbCategory: 'Scottish FA Cup', region: 'OTHER_EU', priority: 64, isTff: false },
  { apiId: 185, displayTr: 'İskoçya • League Cup', dbCategory: 'Scottish League Cup', region: 'OTHER_EU', priority: 65, isTff: false },

  { apiId: 218, displayTr: 'Avusturya • Bundesliga', dbCategory: 'Austrian Bundesliga', region: 'OTHER_EU', priority: 66, isTff: false },
  { apiId: 220, displayTr: 'Avusturya • ÖFB-Cup', dbCategory: 'Austrian Cup', region: 'OTHER_EU', priority: 67, isTff: false },

  { apiId: 207, displayTr: 'İsviçre • Super League', dbCategory: 'Swiss Super League', region: 'OTHER_EU', priority: 68, isTff: false },
  { apiId: 209, displayTr: 'İsviçre • Schweizer Pokal', dbCategory: 'Schweizer Pokal', region: 'OTHER_EU', priority: 69, isTff: false },

  { apiId: 119, displayTr: 'Danimarka • Superliga', dbCategory: 'Danish Superliga', region: 'OTHER_EU', priority: 70, isTff: false },
  { apiId: 121, displayTr: 'Danimarka • DBU Pokalen', dbCategory: 'DBU Pokalen', region: 'OTHER_EU', priority: 71, isTff: false },

  { apiId: 113, displayTr: 'İsveç • Allsvenskan', dbCategory: 'Allsvenskan', region: 'OTHER_EU', priority: 72, isTff: false },
  { apiId: 115, displayTr: 'İsveç • Svenska Cupen', dbCategory: 'Svenska Cupen', region: 'OTHER_EU', priority: 73, isTff: false },

  { apiId: 103, displayTr: 'Norveç • Eliteserien', dbCategory: 'Eliteserien', region: 'OTHER_EU', priority: 74, isTff: false },
  { apiId: 105, displayTr: 'Norveç • NM Cupen', dbCategory: 'NM Cupen', region: 'OTHER_EU', priority: 75, isTff: false },

  { apiId: 106, displayTr: 'Polonya • Ekstraklasa', dbCategory: 'Ekstraklasa', region: 'OTHER_EU', priority: 76, isTff: false },
  { apiId: 108, displayTr: 'Polonya • Polish Cup', dbCategory: 'Polish Cup', region: 'OTHER_EU', priority: 77, isTff: false },

  { apiId: 345, displayTr: 'Çekya • Czech Liga', dbCategory: 'Czech Liga', region: 'OTHER_EU', priority: 78, isTff: false },
  { apiId: 347, displayTr: 'Çekya • Czech Cup', dbCategory: 'Czech Cup', region: 'OTHER_EU', priority: 79, isTff: false },

  { apiId: 210, displayTr: 'Hırvatistan • HNL', dbCategory: 'HNL', region: 'OTHER_EU', priority: 80, isTff: false },
  { apiId: 212, displayTr: 'Hırvatistan • Croatian Cup', dbCategory: 'Croatian Cup', region: 'OTHER_EU', priority: 81, isTff: false },

  { apiId: 286, displayTr: 'Sırbistan • Super Liga', dbCategory: 'Serbia Super Liga', region: 'OTHER_EU', priority: 82, isTff: false },
  { apiId: 288, displayTr: 'Sırbistan • Serbian Cup', dbCategory: 'Serbian Cup', region: 'OTHER_EU', priority: 83, isTff: false },

  { apiId: 333, displayTr: 'Ukrayna • Premier League', dbCategory: 'Ukraine Premier League', region: 'OTHER_EU', priority: 84, isTff: false },
  { apiId: 335, displayTr: 'Ukrayna • Ukrainian Cup', dbCategory: 'Ukrainian Cup', region: 'OTHER_EU', priority: 85, isTff: false },

  { apiId: 283, displayTr: 'Romanya • SuperLiga', dbCategory: 'Romania Liga I', region: 'OTHER_EU', priority: 86, isTff: false },
  { apiId: 271, displayTr: 'Macaristan • NB I', dbCategory: 'Hungary NB I', region: 'OTHER_EU', priority: 87, isTff: false },

  { apiId: 40, displayTr: 'İngiltere • Championship', dbCategory: 'Championship', region: 'OTHER_EU', priority: 88, isTff: false },
  { apiId: 79, displayTr: 'Almanya • 2. Bundesliga', dbCategory: '2. Bundesliga', region: 'OTHER_EU', priority: 89, isTff: false }
];

const CURATED_BY_ID = new Map<number, CuratedLeagueMeta>(
  CURATED_LEAGUES.map((l) => [l.apiId, l])
);

function checkIsStrictlyOnderAslan(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw =
      localStorage.getItem(PORTAL_SESSION_KEY) ||
      sessionStorage.getItem(PORTAL_SESSION_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return parsed?.role === 'player' && String(parsed?.userId || '').trim() === '262728';
  } catch {
    return false;
  }
}

function getIstanbulIsoToday(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Istanbul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {}
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function buildUpcomingDaysStrip(baseIso: string, count = 21) {
  const [y, m, d] = baseIso.split('-').map(Number);
  const list: Array<{ iso: string; shortLabel: string; dayName: string; isToday: boolean }> = [];
  for (let i = 0; i < count; i++) {
    const dt = new Date(y, (m || 1) - 1, (d || 1) + i, 12, 0, 0);
    const yy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    const iso = `${yy}-${mm}-${dd}`;
    const dayName = TR_SHORT_DAYS[dt.getDay()];
    const shortLabel = `${dt.getDate()} ${TR_SHORT_MONTHS[dt.getMonth()]}`;
    list.push({
      iso,
      shortLabel,
      dayName: i === 0 ? `Bugün (${dayName})` : i === 1 ? `Yarın (${dayName})` : dayName,
      isToday: i === 0
    });
  }
  return list;
}

function formatIstanbulDateAndTime(timestampSec: number, fallbackIso: string) {
  const ms = timestampSec > 1e11 ? timestampSec : timestampSec * 1000;
  try {
    const dt = new Date(ms);
    const dParts = new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'Europe/Istanbul',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(dt);

    const day = dParts.find((p) => p.type === 'day')?.value || '01';
    const month = dParts.find((p) => p.type === 'month')?.value || '01';
    const year = dParts.find((p) => p.type === 'year')?.value || '2027';
    const hourRaw = dParts.find((p) => p.type === 'hour')?.value || '20';
    const hour = hourRaw === '24' ? '00' : hourRaw;
    const minute = dParts.find((p) => p.type === 'minute')?.value || '00';

    return {
      matchDateTr: `${day}.${month}.${year}`,
      matchTimeTr: `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`
    };
  } catch {
    const [yy, mm, dd] = fallbackIso.split('-');
    return {
      matchDateTr: `${dd}.${mm}.${yy}`,
      matchTimeTr: '20:00'
    };
  }
}

function parseIstanbulKickoffMs(dateTr: string, timeTr: string, fallbackOffset = 0): number {
  const dParts = String(dateTr || '').trim().split('.').map(Number);
  const tParts = String(timeTr || '20:00').trim().split(':').map(Number);
  if (dParts.length === 3 && dParts[2] > 2000) {
    return Date.UTC(
      dParts[2],
      (dParts[1] || 1) - 1,
      dParts[0] || 1,
      (tParts[0] || 20) - 3,
      tParts[1] || 0,
      0
    );
  }
  return Date.now() + fallbackOffset * 60_000;
}

function sortChronologically(items: ProgramFixtureItem[]): ProgramFixtureItem[] {
  return [...items].sort((a, b) => {
    if (a.kickoffMs !== b.kickoffMs) return a.kickoffMs - b.kickoffMs;
    const prioA = CURATED_BY_ID.get(a.leagueId)?.priority ?? 999;
    const prioB = CURATED_BY_ID.get(b.leagueId)?.priority ?? 999;
    if (prioA !== prioB) return prioA - prioB;
    return a.fixtureId - b.fixtureId;
  });
}

function normSearch(s: string): string {
  return String(s || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .trim();
}

export default function OnderQuickBulletinProgram({
  visualMode = 'fotmob'
}: {
  visualMode?: VisualMode;
}) {
  const [isOnder, setIsOnder] = useState<boolean>(false);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isPoolDrawerOpen, setIsPoolDrawerOpen] = useState<boolean>(false);

  // İKİ AŞAMA: 'SELECT' (Sadece SEÇ / SEÇİLİ, hafta yok) | 'APPROVE' (Sırayla 71, 72... Evet/Hayır)
  const [mode, setMode] = useState<'SELECT' | 'APPROVE'>('SELECT');
  const [currentApprovalWeek, setCurrentApprovalWeek] = useState<number>(71);
  const [approvedSessionWeeks, setApprovedSessionWeeks] = useState<number[]>([]);
  const [approvalFeedback, setApprovalFeedback] = useState<string>('');
  const [isCheckingNextWeek, setIsCheckingNextWeek] = useState<boolean>(false);

  // YAYINDAKİ HAFTAYI SEÇEREK İPTAL ETME / YAYINDAN KALDIRMA HAFIZASI
  const [publishedWeekCounts, setPublishedWeekCounts] = useState<Record<number, number>>({});
  const [completedWeeksSet, setCompletedWeeksSet] = useState<Set<number>>(new Set());
  const [retractWeek, setRetractWeek] = useState<number>(0);
  const [isRetracting, setIsRetracting] = useState<boolean>(false);

  const todayIso = useMemo(() => getIstanbulIsoToday(), []);
  const daysStrip = useMemo(() => buildUpcomingDaysStrip(todayIso, 21), [todayIso]);

  const [selectedIsoDate, setSelectedIsoDate] = useState<string>(todayIso);
  const [regionTab, setRegionTab] = useState<RegionTab>('CURATED');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyNotStarted, setOnlyNotStarted] = useState<boolean>(true);

  const [customPinnedMap, setCustomPinnedMap] = useState<Record<number, CustomPinnedLeague>>({});
  const [usedFixtureWeekMap, setUsedFixtureWeekMap] = useState<Record<number, number>>({});

  const [dayFixtures, setDayFixtures] = useState<ProgramFixtureItem[]>([]);
  const [loadingDay, setLoadingDay] = useState<boolean>(false);
  const [dayError, setDayError] = useState<string>('');
  const [quotaRemaining, setQuotaRemaining] = useState<string>('');

  // SINIRSIZ SEÇİM HAVUZU (24 KİLİDİ YOK)
  const [poolMatches, setPoolMatches] = useState<ProgramFixtureItem[]>([]);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);

  useEffect(() => {
    const syncAuth = () => setIsOnder(checkIsStrictlyOnderAslan());
    syncAuth();

    try {
      const rawPins = localStorage.getItem(CUSTOM_PINNED_LEAGUES_KEY);
      if (rawPins) {
        const parsed = JSON.parse(rawPins);
        if (parsed && typeof parsed === 'object') setCustomPinnedMap(parsed);
      }
    } catch {}

    window.addEventListener('etml-portal-session-changed', syncAuth);
    window.addEventListener('etml-identity-updated', syncAuth);
    window.addEventListener('storage', syncAuth);
    return () => {
      window.removeEventListener('etml-portal-session-changed', syncAuth);
      window.removeEventListener('etml-identity-updated', syncAuth);
      window.removeEventListener('storage', syncAuth);
    };
  }, []);

  const persistPoolLocal = (items: ProgramFixtureItem[]) => {
    try {
      if (items.length === 0) {
        localStorage.removeItem(UNLIMITED_POOL_STORAGE_KEY);
      } else {
        localStorage.setItem(UNLIMITED_POOL_STORAGE_KEY, JSON.stringify(items));
      }
    } catch {}
  };

  // AÇILIŞTA YAYINDAKİ HAFTALARI VE KALICI SEÇİM HAVUZUNU YÜKLE
  useEffect(() => {
    if (!isOnder) return;
    let cancelled = false;

    const loadInitialPoolAndPublished = async () => {
      try {
        const [recentBulRes, weeksMetaRes, finOffRes, dbDraftRes] = await Promise.all([
          supabase
            .from('matches_bulletin')
            .select('week_num, api_match_id')
            .gte('week_num', 55),
          supabase
            .from('etml_official_weeks')
            .select('week_num, is_completed')
            .gte('week_num', 55),
          supabase
            .from('etml_official_matches')
            .select('week_num')
            .gte('week_num', 65)
            .eq('status', 'FINISHED'),
          supabase
            .from('etml_bulletin_draft_pool')
            .select('pool_key, extra_meta')
            .like('pool_key', 'qbp-%')
        ]);

        if (cancelled) return;

        const lockedWeeks = new Set<number>();
        (weeksMetaRes.data || []).forEach((w: any) => {
          if (w?.is_completed) lockedWeeks.add(Number(w.week_num));
        });
        (finOffRes.data || []).forEach((m: any) => {
          if (m?.week_num) lockedWeeks.add(Number(m.week_num));
        });
        setCompletedWeeksSet(lockedWeeks);

        const usedMap: Record<number, number> = {};
        const countsMap: Record<number, number> = {};
        let maxRemovableWk = 0;

        (recentBulRes.data || []).forEach((row: any) => {
          const wk = Number(row.week_num || 0);
          if (wk > 0) {
            countsMap[wk] = (countsMap[wk] || 0) + 1;
            if (!lockedWeeks.has(wk) && wk > maxRemovableWk) {
              maxRemovableWk = wk;
            }
          }
          const fId = Number(row.api_match_id || 0);
          if (fId > 0 && wk > 0) {
            usedMap[fId] = wk;
          }
        });

        setPublishedWeekCounts(countsMap);
        setUsedFixtureWeekMap(usedMap);
        if (maxRemovableWk > 0) {
          setRetractWeek(maxRemovableWk);
        }

        const mergedById = new Map<number, ProgramFixtureItem>();

        try {
          const rawLocal = localStorage.getItem(UNLIMITED_POOL_STORAGE_KEY);
          if (rawLocal) {
            const parsed = JSON.parse(rawLocal);
            if (Array.isArray(parsed)) {
              parsed.forEach((it: ProgramFixtureItem) => {
                if (it?.fixtureId && !usedMap[it.fixtureId]) {
                  mergedById.set(Number(it.fixtureId), it);
                }
              });
            }
          }
        } catch {}

        if (!dbDraftRes.error && Array.isArray(dbDraftRes.data)) {
          dbDraftRes.data.forEach((row: any) => {
            const item = row?.extra_meta?.item as ProgramFixtureItem | undefined;
            if (item?.fixtureId && !usedMap[item.fixtureId]) {
              mergedById.set(Number(item.fixtureId), item);
            }
          });
        }

        try {
          if (!localStorage.getItem(LEGACY_DRAFT_MIGRATED_KEY)) {
            for (let wk = 71; wk <= 80; wk++) {
              const legacyRaw = localStorage.getItem(
                `etml_onder_quick_bulletin_draft_v1_wk_${wk}`
              );
              if (legacyRaw) {
                const legacyArr = JSON.parse(legacyRaw);
                if (Array.isArray(legacyArr)) {
                  legacyArr.forEach((it: ProgramFixtureItem) => {
                    if (it?.fixtureId && !usedMap[it.fixtureId]) {
                      mergedById.set(Number(it.fixtureId), it);
                    }
                  });
                }
                localStorage.removeItem(`etml_onder_quick_bulletin_draft_v1_wk_${wk}`);
              }
            }
            localStorage.setItem(LEGACY_DRAFT_MIGRATED_KEY, '1');
          }
        } catch {}

        const initialPool = sortChronologically(Array.from(mergedById.values()));
        setPoolMatches(initialPool);
        persistPoolLocal(initialPool);
      } catch {}
    };

    void loadInitialPoolAndPublished();
    return () => {
      cancelled = true;
    };
  }, [isOnder]);

  // YAYINDAN KALDIRILABİLİR AKTİF HAFTALAR (ÖRN: 72, 71... EN SON YAYINLANAN EN ÜSTTE)
  const retractableWeekOptions = useMemo(() => {
    return Object.keys(publishedWeekCounts)
      .map(Number)
      .filter((wk) => wk >= 65 && publishedWeekCounts[wk] > 0 && !completedWeeksSet.has(wk))
      .sort((a, b) => b - a);
  }, [publishedWeekCounts, completedWeeksSet]);

  useEffect(() => {
    if (retractableWeekOptions.length === 0) {
      setRetractWeek(0);
    } else if (!retractableWeekOptions.includes(retractWeek)) {
      setRetractWeek(retractableWeekOptions[0]);
    }
  }, [retractableWeekOptions, retractWeek]);

  // HAFTA SEÇEREK YAYINDAN KALDIRMA (İSTER TAMAMEN SİL, İSTER HAVUZA GERİ AL)
  const handleRetractSelectedWeek = async (restoreMatchesToPool: boolean) => {
    const targetWk = Number(retractWeek || 0);
    const matchCount = publishedWeekCounts[targetWk] || 0;
    if (!targetWk || matchCount === 0 || isRetracting) return;

    if (targetWk <= 64 || completedWeeksSet.has(targetWk)) {
      alert(`🔒 ${targetWk}. Hafta tamamlanmış/puanlanmış olduğu için yayından kaldırılamaz!`);
      return;
    }

    setIsRetracting(true);
    try {
      const [{ data: finCheck }, { count: predCount }] = await Promise.all([
        supabase
          .from('etml_official_matches')
          .select('match_index')
          .eq('week_num', targetWk)
          .eq('status', 'FINISHED')
          .limit(1),
        supabase
          .from('player_predictions')
          .select('match_index', { count: 'exact', head: true })
          .eq('week_num', targetWk)
      ]);

      if (finCheck && finCheck.length > 0) {
        alert(`🔒 ${targetWk}. Haftada bitmiş ve puanlanmış resmi maç bulunduğu için yayından kaldırılamaz!`);
        setIsRetracting(false);
        return;
      }

      const predWarning =
        predCount && predCount > 0
          ? `\n(Bu haftaya girilmiş ${predCount} adet erken tahmin kaydı da temizlenecek.)`
          : '';

      const confirmText = restoreMatchesToPool
        ? `↩️ ${targetWk}. HAFTAYI YAYINDAN KALDIR & HAVUZA GERİ AL\n\n${targetWk}. Haftadaki ${matchCount} maç Tahmin/Canlı ekranlarından kaldırılacak ve seçili havuzunuza geri aktarılacak (böylece sadece 1. Lig maçlarının tikini kaldırabilirsiniz).${predWarning}\n\nOnaylıyor musunuz?`
        : `🗑️ ${targetWk}. HAFTAYI YAYINDAN TAMAMEN KALDIR\n\n${targetWk}. Haftadaki ${matchCount} maç yarışmacıların Tahmin ve Canlı ekranlarından tamamen silinecek.${predWarning}\n\nOnaylıyor musunuz?`;

      if (!window.confirm(confirmText)) {
        setIsRetracting(false);
        return;
      }

      if (restoreMatchesToPool) {
        const { data: wkRows } = await supabase
          .from('matches_bulletin')
          .select('match_index, category, match_date, match_time, home_team, away_team, api_match_id')
          .eq('week_num', targetWk)
          .order('match_index', { ascending: true });

        if (wkRows && wkRows.length > 0) {
          const restoredItems: ProgramFixtureItem[] = wkRows.map((row: any, idx: number) => {
            const cat = String(row.category || 'Süper Lig');
            const isTr =
              cat === 'Süper Lig' ||
              cat.includes('1. Lig') ||
              cat.includes('2. Lig') ||
              cat.includes('3. Lig') ||
              cat.includes('Türkiye');
            const fId = Number(
              row.api_match_id || 900000000 + targetWk * 100 + Number(row.match_index || idx + 1)
            );
            const matchedCurated = CURATED_LEAGUES.find((c) => c.dbCategory === cat);

            return {
              fixtureId: fId,
              kickoffMs: parseIstanbulKickoffMs(row.match_date, row.match_time, idx),
              matchDateTr: String(row.match_date || ''),
              matchTimeTr: String(row.match_time || '20:00'),
              homeTeam: String(row.home_team || ''),
              awayTeam: String(row.away_team || ''),
              homeLogo: '',
              awayLogo: '',
              leagueId: matchedCurated?.apiId || 0,
              leagueDisplay: matchedCurated?.displayTr || cat,
              leagueLogo: matchedCurated?.apiId
                ? `https://media.api-sports.io/football/leagues/${matchedCurated.apiId}.png`
                : '',
              country: isTr ? 'Turkey' : '',
              dbCategory: cat,
              isTff: isTr,
              statusShort: 'NS'
            };
          });

          const mergedMap = new Map<number, ProgramFixtureItem>();
          poolMatches.forEach((p) => mergedMap.set(p.fixtureId, p));
          restoredItems.forEach((r) => mergedMap.set(r.fixtureId, r));
          const nextPool = sortChronologically(Array.from(mergedMap.values()));
          persistPoolLocal(nextPool);

          const draftRows = restoredItems.map((item) => ({
            pool_key: `qbp-${item.fixtureId}`,
            api_match_id: String(item.fixtureId),
            category: item.dbCategory,
            match_date: item.matchDateTr,
            match_time: item.matchTimeTr,
            kickoff_ms: item.kickoffMs,
            home_team: item.homeTeam,
            away_team: item.awayTeam,
            pool_type: item.isTff ? 'TFF' : 'FIFA',
            extra_meta: { item }
          }));
          await supabase
            .from('etml_bulletin_draft_pool')
            .upsert(draftRows, { onConflict: 'pool_key' });
        }
      }

      // İLGİLİ HAFTAYI TÜM YAYIN VE ÖNBELLEK TABLOLARINDAN TEMİZLE
      await Promise.all([
        supabase.from('matches_bulletin').delete().eq('week_num', targetWk),
        supabase
          .from('live_matches')
          .delete()
          .gte('id', targetWk * 100)
          .lt('id', (targetWk + 1) * 100),
        supabase
          .from('etml_official_matches')
          .delete()
          .eq('week_num', targetWk)
          .neq('status', 'FINISHED'),
        supabase
          .from('etml_official_weeks')
          .delete()
          .eq('week_num', targetWk)
          .eq('is_completed', false),
        supabase.from('player_predictions').delete().eq('week_num', targetWk),
        supabase.from('etml_open_predictions').delete().eq('week_num', targetWk)
      ]);

      try {
        localStorage.removeItem('etml_fotmob_boot_v1');
        localStorage.removeItem(`etml_sealed_wk_preds_v3_${targetWk}`);
        if (Number(sessionStorage.getItem('etml_corp_pred_wk') || '0') === targetWk) {
          sessionStorage.removeItem('etml_corp_pred_wk');
        }
        if (Number(sessionStorage.getItem('etml_corp_arch_wk') || '0') === targetWk) {
          sessionStorage.removeItem('etml_corp_arch_wk');
        }
      } catch {}

      alert(
        restoreMatchesToPool
          ? `✅ ${targetWk}. Hafta yayından kaldırıldı ve ${matchCount} maç seçili havuza geri alındı!`
          : `✅ ${targetWk}. Hafta yayından tamamen kaldırıldı!`
      );
      window.location.reload();
    } catch (err: any) {
      alert('❌ Yayından kaldırma hatası: ' + (err?.message || 'Bilinmeyen hata'));
    } finally {
      setIsRetracting(false);
    }
  };

  const togglePinCustomLeague = (sample: ProgramFixtureItem) => {
    setCustomPinnedMap((prev) => {
      const next = { ...prev };
      if (next[sample.leagueId]) {
        delete next[sample.leagueId];
      } else {
        next[sample.leagueId] = {
          apiId: sample.leagueId,
          displayTr: sample.leagueDisplay,
          dbCategory: sample.dbCategory,
          isTff: sample.isTff
        };
      }
      try {
        localStorage.setItem(CUSTOM_PINNED_LEAGUES_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const fetchDayProgram = async (isoDate: string, forceRefresh = false) => {
    if (!isOnder || !isoDate) return;
    setDayError('');

    const cacheKey = `${DAY_FIXTURES_CACHE_PREFIX}${isoDate}`;
    if (!forceRefresh) {
      try {
        const cachedRaw = sessionStorage.getItem(cacheKey);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (parsed?.ts && Array.isArray(parsed?.items) && Date.now() - parsed.ts < 20 * 60_000) {
            setDayFixtures(parsed.items);
            return;
          }
        }
      } catch {}
    }

    setLoadingDay(true);
    try {
      const res = await fetch(
        `https://v3.football.api-sports.io/fixtures?date=${isoDate}&timezone=Europe/Istanbul`,
        {
          headers: {
            'x-apisports-key': API_SPORTS_KEY,
            'x-rapidapi-host': 'v3.football.api-sports.io'
          }
        }
      );

      const rem = res.headers.get('x-ratelimit-requests-remaining');
      if (rem !== null) setQuotaRemaining(rem);

      const json = await res.json();
      if (json?.errors && Object.keys(json.errors).length > 0) {
        setDayError(`API Uyarısı: ${JSON.stringify(json.errors)}`);
        setDayFixtures([]);
        setLoadingDay(false);
        return;
      }

      const rawList = Array.isArray(json?.response) ? json.response : [];
      const mapped: ProgramFixtureItem[] = rawList.map((fix: any) => {
        const lgId = Number(fix?.league?.id || 0);
        const curated = CURATED_BY_ID.get(lgId);
        const country = String(fix?.league?.country || '').trim();
        const apiLeagueName = String(fix?.league?.name || '').trim();
        const tsSec = Number(fix?.fixture?.timestamp || 0);
        const { matchDateTr, matchTimeTr } = formatIstanbulDateAndTime(tsSec, isoDate);

        const isTurkey =
          curated?.isTff ||
          country.toLowerCase() === 'turkey' ||
          country.toLowerCase() === 'türkiye';

        let dbCategory = curated?.dbCategory || '';
        if (!dbCategory) {
          if (isTurkey) {
            const lowLg = apiLeagueName.toLowerCase();
            if (lowLg.includes('super cup')) dbCategory = 'Türkiye Süper Kupa';
            else if (lowLg.includes('cup')) dbCategory = 'Türkiye Kupası';
            else dbCategory = apiLeagueName || 'Süper Lig';
          } else {
            dbCategory = `${country && country !== 'World' ? `${country} ` : ''}${apiLeagueName}`.trim();
          }
        }

        const leagueDisplay = curated
          ? curated.displayTr
          : `${country || 'Dünya'} • ${apiLeagueName}`;

        return {
          fixtureId: Number(fix?.fixture?.id || 0),
          kickoffMs: tsSec > 1e11 ? tsSec : tsSec * 1000,
          matchDateTr,
          matchTimeTr,
          homeTeam: String(fix?.teams?.home?.name || '').trim(),
          awayTeam: String(fix?.teams?.away?.name || '').trim(),
          homeLogo: String(fix?.teams?.home?.logo || ''),
          awayLogo: String(fix?.teams?.away?.logo || ''),
          leagueId: lgId,
          leagueDisplay,
          leagueLogo: String(fix?.league?.logo || ''),
          country,
          dbCategory,
          isTff: Boolean(isTurkey),
          statusShort: String(fix?.fixture?.status?.short || 'NS')
        };
      });

      try {
        sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), items: mapped }));
      } catch {}

      setDayFixtures(mapped);
    } catch (err: any) {
      setDayError(err?.message || 'Günlük program çekilirken bağlantı hatası oluştu.');
    } finally {
      setLoadingDay(false);
    }
  };

  useEffect(() => {
    if (isOnder && isOpen && mode === 'SELECT') {
      void fetchDayProgram(selectedIsoDate, false);
    }
  }, [isOnder, isOpen, mode, selectedIsoDate]);

  // SINIRSIZ MAÇ SEÇ / SEÇİMİ KALDIR (24 KOTASI YOK, HAFTA SORMAZ)
  const togglePickFixture = (item: ProgramFixtureItem) => {
    if (usedFixtureWeekMap[item.fixtureId]) return;

    const exists = poolMatches.some((d) => d.fixtureId === item.fixtureId);
    if (exists) {
      const next = sortChronologically(
        poolMatches.filter((d) => d.fixtureId !== item.fixtureId)
      );
      setPoolMatches(next);
      persistPoolLocal(next);
      void supabase
        .from('etml_bulletin_draft_pool')
        .delete()
        .eq('pool_key', `qbp-${item.fixtureId}`)
        .then(() => {});
      return;
    }

    const next = sortChronologically([...poolMatches, item]);
    setPoolMatches(next);
    persistPoolLocal(next);
    void supabase
      .from('etml_bulletin_draft_pool')
      .upsert(
        {
          pool_key: `qbp-${item.fixtureId}`,
          api_match_id: String(item.fixtureId),
          category: item.dbCategory || 'Süper Lig',
          match_date: item.matchDateTr,
          match_time: item.matchTimeTr,
          kickoff_ms: item.kickoffMs,
          home_team: item.homeTeam,
          away_team: item.awayTeam,
          pool_type: item.isTff ? 'TFF' : 'FIFA',
          extra_meta: { item }
        },
        { onConflict: 'pool_key' }
      )
      .then(() => {});
  };

  const clearEntirePool = () => {
    if (poolMatches.length === 0) return;
    if (!window.confirm(`Seçili ${poolMatches.length} maçın tamamı sıfırlansın mı?`)) return;
    const keys = poolMatches.map((m) => `qbp-${m.fixtureId}`);
    setPoolMatches([]);
    persistPoolLocal([]);
    setIsPoolDrawerOpen(false);
    setMode('SELECT');
    if (keys.length > 0) {
      void supabase
        .from('etml_bulletin_draft_pool')
        .delete()
        .in('pool_key', keys)
        .then(() => {});
    }
  };

  // KRONOLOJİK SIRALAMA VE SIRADAKİ HAFTAYI BULUP ONAY EKRANINI AÇMA
  const startChronologicalApprovalFlow = async () => {
    if (poolMatches.length < 24) return;
    setIsCheckingNextWeek(true);
    setApprovalFeedback('');
    setIsOpen(true);

    try {
      const { data: latestRow } = await supabase
        .from('matches_bulletin')
        .select('week_num')
        .order('week_num', { ascending: false })
        .limit(1);

      const lastPublishedWk = Number(latestRow?.[0]?.week_num || 70);
      const nextWk = Math.max(71, lastPublishedWk + 1);

      setCurrentApprovalWeek(nextWk);
      setMode('APPROVE');
    } catch {
      setCurrentApprovalWeek(71);
      setMode('APPROVE');
    } finally {
      setIsCheckingNextWeek(false);
    }
  };

  const sortedPool = useMemo(() => sortChronologically(poolMatches), [poolMatches]);
  const currentSlice24 = useMemo(() => sortedPool.slice(0, 24), [sortedPool]);
  const totalFullBulletinsReady = Math.floor(sortedPool.length / 24);
  const leftoverCountAfterAll = sortedPool.length % 24;

  // "EVET, ONAYLA" DENİLDİĞİNDE 24 MAÇI KAYDEDİP ANINDA SIRADAKİ HAFTAYI GETİRİR
  const handleConfirmCurrentWeekSlice = async () => {
    if (currentSlice24.length !== 24 || isPublishing) return;

    const weekToPublish = currentApprovalWeek;
    setIsPublishing(true);

    try {
      const bulletinPayload = currentSlice24.map((m, idx) => ({
        week_num: weekToPublish,
        match_index: idx + 1,
        category: m.dbCategory || 'Süper Lig',
        match_date: m.matchDateTr,
        match_time: m.matchTimeTr,
        home_team: m.homeTeam,
        away_team: m.awayTeam,
        api_match_id: m.fixtureId < 900000000 ? m.fixtureId : null
      }));

      const { error: bulErr } = await supabase
        .from('matches_bulletin')
        .upsert(bulletinPayload, { onConflict: 'week_num,match_index' });
      if (bulErr) throw bulErr;

      const livePayload = currentSlice24
        .map((m, idx) => ({
          id: getUniqueMatchId(weekToPublish, idx + 1),
          api_match_id: m.fixtureId < 900000000 ? m.fixtureId : null
        }))
        .filter((r) => r.api_match_id !== null);

      if (livePayload.length > 0) {
        await supabase.from('live_matches').upsert(livePayload, { onConflict: 'id' });
      }

      await supabase.rpc('sync_etml_weeks', {
        p_from_week: weekToPublish,
        p_to_week: weekToPublish,
        p_force: false
      });

      try {
        localStorage.removeItem('etml_fotmob_boot_v1');
      } catch {}

      const approvedIds = new Set<number>(currentSlice24.map((m) => m.fixtureId));
      const approvedPoolKeys = currentSlice24.map((m) => `qbp-${m.fixtureId}`);

      void supabase
        .from('etml_bulletin_draft_pool')
        .delete()
        .in('pool_key', approvedPoolKeys)
        .then(() => {});

      const remainingMatches = sortChronologically(
        sortedPool.filter((m) => !approvedIds.has(m.fixtureId))
      );
      setPoolMatches(remainingMatches);
      persistPoolLocal(remainingMatches);

      setUsedFixtureWeekMap((prev) => {
        const next = { ...prev };
        currentSlice24.forEach((m) => {
          next[m.fixtureId] = weekToPublish;
        });
        return next;
      });
      setPublishedWeekCounts((prev) => ({ ...prev, [weekToPublish]: 24 }));
      setRetractWeek(weekToPublish);

      const updatedApprovedList = [...approvedSessionWeeks, weekToPublish];
      setApprovedSessionWeeks(updatedApprovedList);

      const nextWeekNum = weekToPublish + 1;
      setCurrentApprovalWeek(nextWeekNum);

      if (remainingMatches.length >= 24) {
        setApprovalFeedback(
          `✅ ${weekToPublish}. Hafta onaylandı ve yayına alındı! Sıradaki ${nextWeekNum}. Haftanın 24 maçı aşağıda hazır.`
        );
      } else {
        setApprovalFeedback(
          remainingMatches.length > 0
            ? `✅ ${updatedApprovedList.map((w) => `${w}. Hafta`).join(', ')} yayına alındı! Geriye kalan ${remainingMatches.length} maç yarım kalmaması için havuzda SEÇİLİ bırakıldı.`
            : `✅ ${updatedApprovedList.map((w) => `${w}. Hafta`).join(', ')} eksiksiz yayına alındı!`
        );
      }
    } catch (err: any) {
      alert('❌ Bülten kaydedilirken hata oluştu: ' + (err?.message || 'Bilinmeyen hata'));
    } finally {
      setIsPublishing(false);
    }
  };

  const finishAndReloadIfPublished = () => {
    if (approvedSessionWeeks.length > 0) {
      window.location.reload();
      return;
    }
    setMode('SELECT');
    setApprovalFeedback('');
  };

  const selectedIdsSet = useMemo(
    () => new Set<number>(poolMatches.map((m) => m.fixtureId)),
    [poolMatches]
  );

  const groupedLeagueBlocks = useMemo(() => {
    const q = normSearch(searchQuery);
    const NOT_STARTED_SET = new Set(['NS', 'TBD']);

    const filtered = dayFixtures.filter((f) => {
      if (onlyNotStarted && !NOT_STARTED_SET.has(f.statusShort)) return false;

      const curated = CURATED_BY_ID.get(f.leagueId);
      const isCustomPinned = Boolean(customPinnedMap[f.leagueId]);

      if (!q) {
        if (regionTab !== 'ALL_WORLD' && EXCLUDED_LOWER_TIER_IDS.has(f.leagueId) && !isCustomPinned) {
          return false;
        }
        if (regionTab === 'CURATED' && !curated && !isCustomPinned) return false;
        if (regionTab === 'TR' && curated?.region !== 'TR' && !f.isTff) return false;
        if (regionTab === 'BIG5' && curated?.region !== 'BIG5') return false;
        if (regionTab === 'UEFA' && curated?.region !== 'UEFA') return false;
        if (regionTab === 'OTHER_EU' && curated?.region !== 'OTHER_EU' && !isCustomPinned) return false;
      } else {
        const hay = normSearch(`${f.homeTeam} ${f.awayTeam} ${f.leagueDisplay} ${f.country}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const groupsMap = new Map<
      number,
      {
        leagueId: number;
        title: string;
        logo: string;
        priority: number;
        isTff: boolean;
        isBuiltInCurated: boolean;
        isCustomPinned: boolean;
        sampleFixture: ProgramFixtureItem;
        matches: ProgramFixtureItem[];
      }
    >();

    filtered.forEach((f) => {
      const curated = CURATED_BY_ID.get(f.leagueId);
      const isCustomPinned = Boolean(customPinnedMap[f.leagueId]);
      const prio = curated ? curated.priority : isCustomPinned ? 90 : 999;

      const existing = groupsMap.get(f.leagueId);
      if (!existing) {
        groupsMap.set(f.leagueId, {
          leagueId: f.leagueId,
          title: f.leagueDisplay,
          logo: f.leagueLogo,
          priority: prio,
          isTff: f.isTff,
          isBuiltInCurated: Boolean(curated),
          isCustomPinned,
          sampleFixture: f,
          matches: [f]
        });
      } else {
        existing.matches.push(f);
      }
    });

    const blocks = Array.from(groupsMap.values()).sort(
      (a, b) => a.priority - b.priority || a.title.localeCompare(b.title, 'tr')
    );

    blocks.forEach((b) => {
      b.matches.sort((x, y) => x.kickoffMs - y.kickoffMs || x.fixtureId - y.fixtureId);
    });

    return blocks;
  }, [dayFixtures, regionTab, searchQuery, onlyNotStarted, customPinnedMap]);

  if (!isOnder) return null;

  const isLight = visualMode === 'ebook-light';
  const tffCount = sortedPool.filter((m) => m.isTff).length;
  const dfoCount = sortedPool.length - tffCount;
  const customPinCount = Object.keys(customPinnedMap).length;

  return (
    <div className="w-full mb-2 select-none">
      <div
        className={`rounded-2xl border transition-all overflow-hidden shadow-lg ${
          isLight
            ? 'bg-slate-900 border-emerald-600/70 text-white'
            : 'bg-gradient-to-r from-[#071921] via-[#0b1f2e] to-[#081524] border-[#00985f]/70 text-white'
        }`}
      >
        {/* EN ÜST ÇATI */}
        <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-[#26d07c] animate-pulse shrink-0" />
            <span className="text-[11.5px] sm:text-xs font-black tracking-wide uppercase truncate">
              🎯 HIZLI BÜLTEN PROGRAMI (SADECE ÖNDER ASLAN)
            </span>
            {sortedPool.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black tabular-nums bg-emerald-500 text-slate-950">
                SEÇİLİ: {sortedPool.length} MAÇ
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {!isOpen && retractWeek >= 71 && (
              <button
                type="button"
                onClick={() => setIsOpen(true)}
                className="px-2.5 py-1 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[10.5px] font-black uppercase cursor-pointer"
              >
                🗑️ {retractWeek}.H Yayından Kaldır
              </button>
            )}

            {sortedPool.length >= 24 && mode === 'SELECT' && (
              <button
                type="button"
                onClick={startChronologicalApprovalFlow}
                disabled={isCheckingNextWeek}
                className="px-3 py-1 rounded-xl text-[11px] font-black uppercase cursor-pointer transition-all bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-[0_0_14px_rgba(16,185,129,0.5)]"
              >
                {isCheckingNextWeek
                  ? 'SIRALANIYOR...'
                  : `⚡ BÜLTENLERİ OLUŞTUR (${sortedPool.length})`}
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsOpen((v) => !v)}
              className="px-3 py-1 rounded-xl bg-[#00985f] hover:bg-[#05b372] text-white text-[11px] font-black uppercase tracking-wider cursor-pointer transition-colors"
            >
              {isOpen ? 'Programı Gizle ▲' : '📋 Maç Seç ▼'}
            </button>
          </div>
        </div>

        {isOpen && (
          <div className="border-t border-white/10 bg-[#0b1018] p-3 flex flex-col gap-3">
            {/* HAFTA SEÇEREK YAYINDAN KALDIRMA / İPTAL BARI */}
            {retractableWeekOptions.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-rose-950/35 border border-rose-500/45 rounded-xl px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-black text-rose-300 uppercase">
                    🚨 Yayındaki Haftayı İptal Et / Kaldır:
                  </span>
                  <select
                    value={retractWeek}
                    onChange={(e) => setRetractWeek(Number(e.target.value))}
                    disabled={isRetracting}
                    className="bg-rose-600 text-white font-black text-xs px-2.5 py-1 rounded-lg outline-none cursor-pointer border border-rose-300/40"
                  >
                    {retractableWeekOptions.map((wk) => (
                      <option key={`ret-${wk}`} value={wk} className="bg-slate-900 text-white">
                        {wk}. HAFTA ({publishedWeekCounts[wk]} Maç Yayında)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isRetracting}
                    onClick={() => handleRetractSelectedWeek(true)}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-[10.5px] font-black uppercase cursor-pointer"
                    title="Haftayı yayından çeker, seçtiğin maçları havuza geri koyar (sadece 1. Lig maçlarını çıkarabilirsin)"
                  >
                    {isRetracting ? 'İŞLENİYOR...' : `↩️ ${retractWeek}.H Kaldır & Havuza Geri Al`}
                  </button>

                  <button
                    type="button"
                    disabled={isRetracting}
                    onClick={() => handleRetractSelectedWeek(false)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-[10.5px] font-black uppercase cursor-pointer"
                    title="Seçili haftayı yayından tamamen siler"
                  >
                    {isRetracting ? 'SİLİNİYOR...' : `🗑️ ${retractWeek}.H Yayından Kaldır`}
                  </button>
                </div>
              </div>
            )}

            {mode === 'APPROVE' ? (
              /* =============================================================== */
              /* AŞAMA 2: KRONOLOJİK 24'LÜK DİLİM ONAY EKRANI (EVET / HAYIR)     */
              /* =============================================================== */
              <div className="flex flex-col gap-3">
                {approvalFeedback && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-emerald-950/70 border border-emerald-400/50 text-emerald-200 text-xs font-extrabold">
                    {approvalFeedback}
                  </div>
                )}

                {currentSlice24.length === 24 ? (
                  <>
                    <div className="rounded-2xl bg-[#111926] border-2 border-emerald-500/60 p-3.5 flex flex-col gap-3 shadow-xl">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-black text-emerald-400 uppercase tracking-wider">
                            KRONOLOJİK SIRAYA GÖRE HAZIRLANAN BÜLTEN
                          </div>
                          <div className="text-sm sm:text-base font-black text-white mt-0.5">
                            {currentApprovalWeek}. Haftanın 24 maçı bu oldu — Onaylıyor musun?
                          </div>
                          <div className="text-[11px] font-bold text-slate-300 mt-0.5">
                            İlk Maç: {currentSlice24[0].matchDateTr} {currentSlice24[0].matchTimeTr} •{' '}
                            Son Maç: {currentSlice24[23].matchDateTr} {currentSlice24[23].matchTimeTr}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black">
                          <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300">
                            🇹🇷 TFF: {currentSlice24.filter((m) => m.isTff).length}
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-500/40 text-sky-300">
                            🌍 DFO: {currentSlice24.filter((m) => !m.isTff).length}
                          </span>
                          {totalFullBulletinsReady > 1 && (
                            <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300">
                              Sırada +{totalFullBulletinsReady - 1} Bülten Daha Var
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={isPublishing}
                          onClick={handleConfirmCurrentWeekSlice}
                          className="py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-black uppercase tracking-wide shadow-[0_0_20px_rgba(16,185,129,0.5)] cursor-pointer"
                        >
                          {isPublishing
                            ? '⏳ KAYDEDİLİYOR...'
                            : `✅ EVET, ${currentApprovalWeek}. HAFTAYI ONAYLA`}
                        </button>

                        <button
                          type="button"
                          disabled={isPublishing}
                          onClick={finishAndReloadIfPublished}
                          className="py-3 px-4 rounded-xl bg-[#1a2639] hover:bg-[#24344d] border border-white/15 text-slate-200 text-xs sm:text-sm font-black uppercase cursor-pointer"
                        >
                          {approvedSessionWeeks.length > 0
                            ? '✋ DURDUR VE YAYINLANANLARI YÜKLE'
                            : '✋ HAYIR, MAÇ SEÇİMİNE DÖN'}
                        </button>
                      </div>
                    </div>

                    <div className="max-h-[440px] overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {currentSlice24.map((m, idx) => (
                        <div
                          key={m.fixtureId}
                          className="px-3 py-2 rounded-xl bg-[#121a27] border border-white/10 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-[10px] font-bold">
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-black">
                                {idx + 1}
                              </span>
                              <span className="text-cyan-300">{m.matchDateTr}</span>
                              <span className="text-amber-300 font-black">{m.matchTimeTr}</span>
                              <span className="text-slate-400 truncate">• {m.dbCategory}</span>
                            </div>

                            <div className="flex items-center gap-1.5 mt-1 min-w-0">
                              {m.homeLogo && (
                                <img
                                  src={m.homeLogo}
                                  alt=""
                                  className="w-4 h-4 object-contain shrink-0"
                                />
                              )}
                              <span className="text-xs font-extrabold text-white truncate">
                                {m.homeTeam} - {m.awayTeam}
                              </span>
                              {m.awayLogo && (
                                <img
                                  src={m.awayLogo}
                                  alt=""
                                  className="w-4 h-4 object-contain shrink-0"
                                />
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isPublishing}
                            onClick={() => togglePickFixture(m)}
                            title="Bu maçı çıkar (Sıradaki maç otomatik yukarı kayar)"
                            className="w-6 h-6 rounded-full bg-rose-950 hover:bg-rose-600 text-rose-300 hover:text-white text-[10px] font-black shrink-0 cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>

                    {leftoverCountAfterAll > 0 && (
                      <div className="px-3 py-2 rounded-xl bg-amber-950/30 border border-amber-500/30 text-[11px] font-bold text-amber-200">
                        ⏳ Not: Tam 24&apos;lük bültenler dışında artan <strong>{leftoverCountAfterAll} maç</strong> yarım bülten yapılmayacak, yeni haftaya başlamak üzere seçili havuzda beklemeye devam edecektir.
                      </div>
                    )}
                  </>
                ) : (
                  <div className="rounded-2xl bg-[#111926] border border-emerald-500/50 p-5 text-center flex flex-col items-center gap-3">
                    <div className="text-sm sm:text-base font-black text-emerald-300">
                      {approvedSessionWeeks.length > 0
                        ? `✅ ${approvedSessionWeeks.map((w) => `${w}. Hafta`).join(', ')} Resmi Bültene İşlendi!`
                        : 'Şu an 24 maçlık tam dilim kalmadı.'}
                    </div>
                    {sortedPool.length > 0 && (
                      <p className="text-xs font-bold text-amber-300">
                        Geriye kalan {sortedPool.length} maç yarım kalmaması için havuzda ✓ SEÇİLİ olarak korundu.
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={finishAndReloadIfPublished}
                        className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase cursor-pointer"
                      >
                        {approvedSessionWeeks.length > 0
                          ? '🚀 Tamamla ve Bültenleri Ekrana Yükle'
                          : '← Maç Seçimine Dön'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* =============================================================== */
              /* AŞAMA 1: SAF MAÇ SEÇİM EKRANI (HEDEF BÜLTEN YOK, SIRA NO YOK)   */
              /* =============================================================== */
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#111926] border border-white/10 rounded-xl px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-black">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 tabular-nums">
                      ✓ Seçili: {sortedPool.length} Maç
                    </span>
                    <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 tabular-nums">
                      🇹🇷 TFF: {tffCount}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-500/40 text-sky-300 tabular-nums">
                      🌍 DFO: {dfoCount}
                    </span>
                    {customPinCount > 0 && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10.5px]">
                        ⭐ +{customPinCount} Özel Lig
                      </span>
                    )}
                    {quotaRemaining && (
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 text-[10.5px]">
                        Kota: {quotaRemaining}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {sortedPool.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setIsPoolDrawerOpen((v) => !v)}
                          className="px-2.5 py-1 rounded-lg bg-[#1a2639] hover:bg-[#22324a] text-cyan-300 text-[10.5px] font-black cursor-pointer"
                        >
                          {isPoolDrawerOpen
                            ? 'Seçilenleri Gizle ▲'
                            : `Seçilenleri Gör (${sortedPool.length}) ▼`}
                        </button>
                        <button
                          type="button"
                          onClick={clearEntirePool}
                          className="px-2.5 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-700 text-rose-200 text-[10.5px] font-black cursor-pointer"
                        >
                          Temizle
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isPoolDrawerOpen && sortedPool.length > 0 && (
                  <div className="max-h-56 overflow-y-auto rounded-xl bg-[#111926] border border-cyan-500/30 p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {sortedPool.map((dm) => (
                      <div
                        key={dm.fixtureId}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0b1018] border border-white/10 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-cyan-300 font-bold text-[10px]">
                              {dm.matchDateTr} • {dm.matchTimeTr}
                            </span>
                            <span className="text-slate-400 text-[9.5px] truncate">
                              ({dm.dbCategory})
                            </span>
                          </div>
                          <div className="font-bold text-white truncate mt-0.5">
                            {dm.homeTeam} - {dm.awayTeam}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => togglePickFixture(dm)}
                          className="w-6 h-6 rounded-full bg-rose-950 hover:bg-rose-600 text-rose-300 hover:text-white text-[10px] font-black shrink-0 cursor-pointer"
                          title="Seçimi kaldır"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {daysStrip.map((d) => {
                    const active = d.iso === selectedIsoDate;
                    return (
                      <button
                        key={d.iso}
                        type="button"
                        onClick={() => setSelectedIsoDate(d.iso)}
                        className={`shrink-0 px-3 py-1.5 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-[#00985f] border-emerald-300 text-white shadow'
                            : 'bg-[#141d2b] border-white/10 text-slate-300 hover:bg-[#1b273a]'
                        }`}
                      >
                        <div className="text-[10px] font-bold opacity-90 leading-tight">
                          {d.dayName}
                        </div>
                        <div className="text-[11.5px] font-black leading-tight">{d.shortLabel}</div>
                      </button>
                    );
                  })}

                  <input
                    type="date"
                    value={selectedIsoDate}
                    onChange={(e) => e.target.value && setSelectedIsoDate(e.target.value)}
                    className="shrink-0 bg-[#141d2b] border border-white/15 text-amber-300 text-xs font-bold px-2.5 py-2 rounded-xl outline-none cursor-pointer"
                    title="Daha ileri bir tarih seç"
                  />

                  <button
                    type="button"
                    onClick={() => fetchDayProgram(selectedIsoDate, true)}
                    disabled={loadingDay}
                    className="shrink-0 px-2.5 py-2 rounded-xl bg-[#141d2b] hover:bg-slate-700 border border-white/15 text-xs font-black text-cyan-300 cursor-pointer"
                    title="Bu günün programını API'den tazele"
                  >
                    🔄
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {(
                      [
                        { id: 'CURATED', label: '⭐ Tüm Bülten Ligleri & Kupalar' },
                        { id: 'TR', label: '🇹🇷 Türkiye (Lig+Kupa)' },
                        { id: 'BIG5', label: '🔥 5 Büyük + Süper Kupalar' },
                        { id: 'UEFA', label: '🏆 UEFA' },
                        { id: 'OTHER_EU', label: '🌍 Avrupa (BEL•YUN•BUL•AVU•İSV...)' },
                        { id: 'ALL_WORLD', label: '🌐 Tüm Dünya (+ Kıstas Ekle)' }
                      ] as Array<{ id: RegionTab; label: string }>
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setRegionTab(tab.id)}
                        className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                          regionTab === tab.id
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-[#141d2b] text-slate-300 hover:bg-[#1c283b]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="🔍 Tüm dünyada takım/lig ara..."
                      className="flex-1 sm:w-52 bg-[#141d2b] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-slate-400 outline-none focus:border-emerald-400"
                    />
                    <label className="shrink-0 inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={onlyNotStarted}
                        onChange={(e) => setOnlyNotStarted(e.target.checked)}
                        className="accent-[#00985f] cursor-pointer"
                      />
                      <span>Başlamamış</span>
                    </label>
                  </div>
                </div>

                <div className="max-h-[470px] overflow-y-auto pr-1 space-y-2.5">
                  {loadingDay ? (
                    <div className="py-12 text-center text-xs font-black text-emerald-300 animate-pulse">
                      📡 Günün lig ve kupa programı yükleniyor...
                    </div>
                  ) : dayError ? (
                    <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-500/50 text-xs font-bold text-rose-200 text-center">
                      {dayError}
                    </div>
                  ) : groupedLeagueBlocks.length === 0 ? (
                    <div className="py-10 text-center text-xs font-bold text-slate-400 bg-[#111926] rounded-xl border border-white/5">
                      Seçili gün ve filtrede başlamamış maç bulunamadı. Üstten başka güne geçebilir veya &quot;🌐 Tüm Dünya (+ Kıstas Ekle)&quot; sekmesine bakabilirsiniz.
                    </div>
                  ) : (
                    groupedLeagueBlocks.map((block) => (
                      <div
                        key={block.leagueId}
                        className="rounded-xl border border-white/10 bg-[#121a27] overflow-hidden"
                      >
                        <div
                          className={`px-3 py-1.5 flex items-center justify-between gap-2 text-[11.5px] font-black ${
                            block.isTff
                              ? 'bg-rose-950/70 text-rose-200 border-b border-rose-500/30'
                              : 'bg-[#182334] text-slate-100 border-b border-white/10'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {block.logo && (
                              <img
                                src={block.logo}
                                alt=""
                                className="w-4 h-4 object-contain shrink-0 bg-white/90 rounded-full p-[1px]"
                                loading="lazy"
                              />
                            )}
                            <span className="truncate">{block.title}</span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {!block.isBuiltInCurated && (
                              <button
                                type="button"
                                onClick={() => togglePinCustomLeague(block.sampleFixture)}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-black cursor-pointer transition-colors ${
                                  block.isCustomPinned
                                    ? 'bg-amber-400 text-slate-950'
                                    : 'bg-white/10 hover:bg-amber-400 hover:text-slate-950 text-amber-300'
                                }`}
                                title="Bu ligi kalıcı olarak Bülten Ligleri sekmesine sabitle / çıkar"
                              >
                                {block.isCustomPinned ? '★ Kıstasta Ekli' : '+ ⭐ Kıstasa Ekle'}
                              </button>
                            )}
                            <span className="text-[10px] font-bold opacity-75">
                              {block.matches.length} Maç
                            </span>
                          </div>
                        </div>

                        <div className="divide-y divide-white/5">
                          {block.matches.map((m) => {
                            const isPicked = selectedIdsSet.has(m.fixtureId);
                            const prevUsedWeek = usedFixtureWeekMap[m.fixtureId];

                            return (
                              <div
                                key={m.fixtureId}
                                onClick={() => {
                                  if (!prevUsedWeek) togglePickFixture(m);
                                }}
                                className={`px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                                  prevUsedWeek
                                    ? 'opacity-45 cursor-not-allowed'
                                    : isPicked
                                    ? 'bg-emerald-950/60 hover:bg-emerald-950/80 cursor-pointer'
                                    : 'hover:bg-white/5 cursor-pointer'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <span className="text-[11.5px] font-black text-amber-300 tabular-nums w-11 shrink-0">
                                    {m.matchTimeTr}
                                  </span>

                                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                    {m.homeLogo && (
                                      <img
                                        src={m.homeLogo}
                                        alt=""
                                        className="w-4 h-4 object-contain shrink-0"
                                        loading="lazy"
                                      />
                                    )}
                                    <span
                                      className={`text-[12px] font-bold truncate ${
                                        isPicked ? 'text-emerald-200' : 'text-white'
                                      }`}
                                    >
                                      {m.homeTeam}
                                    </span>

                                    <span className="text-slate-500 font-black text-xs mx-0.5">-</span>

                                    {m.awayLogo && (
                                      <img
                                        src={m.awayLogo}
                                        alt=""
                                        className="w-4 h-4 object-contain shrink-0"
                                        loading="lazy"
                                      />
                                    )}
                                    <span
                                      className={`text-[12px] font-bold truncate ${
                                        isPicked ? 'text-emerald-200' : 'text-white'
                                      }`}
                                    >
                                      {m.awayTeam}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {prevUsedWeek ? (
                                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-white/10 text-slate-400 text-[10px] font-black">
                                      🔒 Yayında ({prevUsedWeek}.H)
                                    </span>
                                  ) : (
                                    <span
                                      className={`px-3 py-1 rounded-lg text-[10.5px] font-black transition-all ${
                                        isPicked
                                          ? 'bg-emerald-500 text-slate-950 shadow-[0_0_10px_rgba(16,185,129,0.6)]'
                                          : 'bg-[#1d2a3f] text-slate-200 border border-white/10'
                                      }`}
                                    >
                                      {isPicked ? '✓ SEÇİLİ' : '+ SEÇ'}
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

                <div className="rounded-xl bg-[#111926] border border-emerald-500/40 p-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-300">
                    {sortedPool.length < 24
                      ? `Bülten dilimlemek için en az 24 maç seçin (Şu an: ${sortedPool.length} seçili)`
                      : `${sortedPool.length} maç seçili (${totalFullBulletinsReady} tam bülten${
                          leftoverCountAfterAll > 0 ? ` + ${leftoverCountAfterAll} artan maç` : ''
                        })`}
                  </span>

                  <button
                    type="button"
                    disabled={sortedPool.length < 24 || isCheckingNextWeek}
                    onClick={startChronologicalApprovalFlow}
                    className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wide cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                      sortedPool.length >= 24
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.55)]'
                        : 'bg-slate-800 text-slate-400 border border-white/10'
                    }`}
                  >
                    {isCheckingNextWeek
                      ? '⏳ KRONOLOJİK SIRALANIYOR...'
                      : `⚡ BÜLTENLERİ OLUŞTUR VE ONAYA GEÇ (${sortedPool.length} SEÇİLİ)`}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}