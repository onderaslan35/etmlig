'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import LiveMatchCard from '@/components/LiveMatchCard';
import ClubOverviewModal from '@/components/ClubOverviewModal';
import { supabase } from '@/utils/supabase';

type LogoVisualEffect = 'none' | 'white-outline' | 'light-badge' | 'invert-fix';
type MatchModalTabKey = 'EVENTS' | 'LINEUPS' | 'STARS' | 'STATS';

interface ClubLogoOverride {
  teamName: string;
  url?: string;
  effect?: LogoVisualEffect;
  updatedAt?: string;
}

interface BulletinMatchRow {
  week_num: number;
  match_index: number;
  match_date: string;
  match_time: string;
  category: string;
  home_team: string;
  away_team: string;
  api_match_id: number | string | null;
}

interface LiveMatchRow {
  id: number;
  api_match_id: number | null;
  status: string;
  home_score: string;
  away_score: string;
  elapsed: number | null;
  events?: string | any[] | null;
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

interface SelectedClubState {
  teamId: number;
  teamName: string;
  teamLogo: string;
  leagueTitle: string;
  leagueLogo: string;
}

const LIVE_SET = new Set(['1H', '2H', 'HT', 'ET', 'BT', 'P', 'LIVE']);
const FINISHED_SET = new Set(['FT', 'AET', 'PEN']);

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

const STOP_SIBLING_KEYWORDS = ['TAM ISABET', 'ISABETLILER', 'RADAR', 'TAHMIN', 'BILEN'];

const EMPTY_STANDINGS: never[] = [];

const CANLI_CARD_ENHANCE_CSS = `
  [data-etml-flat-events='hidden'] {
    display: none !important;
  }
  [data-etml-events-trigger='1'] {
    cursor: pointer !important;
    display: flex !important;
    align-items: center !important;
    justify-content: space-between !important;
    gap: 8px !important;
    padding: 7px 11px !important;
    border-radius: 10px !important;
    background: rgba(255, 255, 255, 0.045) !important;
    border: 1px solid rgba(255, 255, 255, 0.12) !important;
    transition: all 0.16s ease !important;
    user-select: none !important;
  }
  [data-etml-events-trigger='1']:hover {
    background: rgba(16, 185, 129, 0.12) !important;
    border-color: rgba(16, 185, 129, 0.45) !important;
  }
  [data-etml-events-trigger='1']::after {
    content: 'İlk 11 • Reyting • İstatistik ›';
    font-size: 10.5px;
    font-weight: 700;
    color: #34d399;
    margin-left: auto;
    white-space: nowrap;
    letter-spacing: 0.01em;
  }
  [data-etml-score-trigger='1'] {
    cursor: pointer !important;
    transition: transform 0.12s ease, opacity 0.12s ease !important;
  }
  [data-etml-score-trigger='1']:hover {
    opacity: 0.88;
  }
`;

function normTr(s: string): string {
  return String(s || '')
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

function normCompact(s: string): string {
  return normTr(s).replace(/[^A-Z0-9]/g, '');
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
  overrides
}: {
  teamName: string;
  apiLogo: string;
  className: string;
  overrides: Record<string, ClubLogoOverride>;
}) {
  const ov = overrides[normalizeClubKey(teamName)];
  const customUrl = String(ov?.url || '').trim();
  const primarySrc = customUrl || apiLogo || '';
  if (!primarySrc) {
    return (
      <div
        className={`${className} rounded-full bg-[#252525] border border-[#363636] flex items-center justify-center text-xs font-bold text-[#bdbdbd]`}
      >
        {String(teamName || '?').trim().slice(0, 2).toLocaleUpperCase('tr-TR')}
      </div>
    );
  }

  const effect = ov?.effect || 'none';
  const extraCls = effect === 'light-badge' ? 'bg-white rounded-full p-[2px] shadow-sm' : '';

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

function formatTrTime(isoOrDate: string): string {
  if (!isoOrDate) return '-';
  const d = new Date(isoOrDate);
  if (isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul'
  });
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
  return { text: formatTrTime(f.date), isLive: false, isFin: false };
}

function parseValidApiId(raw: any): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const s = String(raw).trim();
  if (!s || s.startsWith('manuel-')) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function mapEtmlStatusToApiShort(etmlStatus?: string): string {
  const st = String(etmlStatus || '').toUpperCase();
  if (st === 'LIVE') return 'LIVE';
  if (st === 'HT') return 'HT';
  if (st === 'FINISHED' || st === 'WAITING_APPROVAL') return 'FT';
  if (st === 'POSTPONED') return 'PST';
  return 'NS';
}

function buildFallbackMatchDetail(
  bm: BulletinMatchRow,
  lm?: LiveMatchRow | null
): MatchDetailData {
  let rawEvents: any[] = [];
  if (lm?.events) {
    if (Array.isArray(lm.events)) {
      rawEvents = lm.events;
    } else if (typeof lm.events === 'string') {
      try {
        const parsed = JSON.parse(lm.events);
        if (Array.isArray(parsed)) rawEvents = parsed;
      } catch {}
    }
  }

  const homeNorm = normCompact(bm.home_team);
  const mappedEvents = rawEvents.map((ev: any) => {
    const evTeamName = String(ev?.team?.name || '');
    const isHome =
      evTeamName &&
      (normCompact(evTeamName) === homeNorm ||
        normCompact(evTeamName).includes(homeNorm) ||
        homeNorm.includes(normCompact(evTeamName)));

    return {
      elapsed: Number(ev?.time?.elapsed || 0),
      extra: ev?.time?.extra ? Number(ev.time.extra) : null,
      teamId: isHome ? 1 : 2,
      teamName: evTeamName || (isHome ? bm.home_team : bm.away_team),
      playerId: 0,
      playerName: String(ev?.player?.name || ''),
      playerPhoto: '',
      assistName: String(ev?.assist?.name || ''),
      type: String(ev?.type || ''),
      detail: String(ev?.detail || ''),
      comments: ''
    };
  });

  const gh =
    lm && lm.home_score !== '-' && lm.home_score !== '' && lm.home_score !== null
      ? Number(lm.home_score)
      : null;
  const ga =
    lm && lm.away_score !== '-' && lm.away_score !== '' && lm.away_score !== null
      ? Number(lm.away_score)
      : null;

  return {
    id: bm.week_num * 100 + bm.match_index,
    date: `${bm.match_date} ${bm.match_time || ''}`.trim(),
    timestamp: 0,
    referee: '',
    venueName: '',
    venueCity: '',
    statusShort: mapEtmlStatusToApiShort(lm?.status),
    statusLong: '',
    elapsed: lm?.elapsed ?? null,
    extraTime: null,
    round: `${bm.week_num}. Bülten`,
    roundLabel: `${bm.week_num}. Bülten • Maç #${bm.match_index}`,
    leagueName: bm.category || 'Elit Tahmin Master Ligi',
    leagueLogo: '',
    homeTeam: { id: 1, name: bm.home_team, logo: '' },
    awayTeam: { id: 2, name: bm.away_team, logo: '' },
    goalsHome: Number.isFinite(gh as number) ? gh : null,
    goalsAway: Number.isFinite(ga as number) ? ga : null,
    htHome: null,
    htAway: null,
    events: mappedEvents,
    statistics: [],
    lineups: [],
    topPerformers: []
  };
}

export default function CanliSayfasi() {
  const wrapperRef = useRef(null as HTMLDivElement | null);
  const bulletinRef = useRef([] as BulletinMatchRow[]);
  const liveMapRef = useRef({} as Record<number, LiveMatchRow>);

  const [logoOverrides, setLogoOverrides] = useState({} as Record<string, ClubLogoOverride>);
  const [modalOpen, setModalOpen] = useState(false);
  const [activeApiFixtureId, setActiveApiFixtureId] = useState(null as number | null);
  const [activeStatusHint, setActiveStatusHint] = useState('');
  const [matchDetail, setMatchDetail] = useState(null as MatchDetailData | null);
  const [matchDetailLoading, setMatchDetailLoading] = useState(false);
  const [matchModalTab, setMatchModalTab] = useState('EVENTS' as MatchModalTabKey);
  const [selectedClub, setSelectedClub] = useState(null as SelectedClubState | null);

  // 1) Dünya Ligleri ile ortak özel kulüp logolarını yükle
  useEffect(() => {
    try {
      const localCached = localStorage.getItem('etml_ligler_logo_overrides_v1');
      if (localCached) {
        const parsed = JSON.parse(localCached);
        if (parsed && typeof parsed === 'object') setLogoOverrides(parsed);
      }
    } catch {}

    const syncLogos = async () => {
      try {
        const { data: files } = await supabase.storage
          .from('etml-siren')
          .list('ligler-logos', { limit: 30 });
        if (!files || files.length === 0) return;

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
          localStorage.setItem('etml_ligler_logo_overrides_v1', JSON.stringify(cloudMap));
        }
      } catch {}
    };

    syncLogos();
  }, []);

  // 2) Bülten ve canlı maç api_match_id eşleşmelerini Supabase'den hazır tut (0 API kontörü)
  const syncBulletinAndLiveMap = useCallback(async () => {
    try {
      const [bRes, lRes] = await Promise.all([
        supabase
          .from('matches_bulletin')
          .select(
            'week_num, match_index, match_date, match_time, category, home_team, away_team, api_match_id'
          )
          .order('week_num', { ascending: false })
          .limit(360),
        supabase
          .from('live_matches')
          .select('id, api_match_id, status, home_score, away_score, elapsed, events')
          .order('id', { ascending: false })
          .limit(360)
      ]);

      if (Array.isArray(bRes.data)) {
        bulletinRef.current = bRes.data as BulletinMatchRow[];
      }
      if (Array.isArray(lRes.data)) {
        const nextMap: Record<number, LiveMatchRow> = {};
        (lRes.data as LiveMatchRow[]).forEach((row) => {
          nextMap[Number(row.id)] = row;
        });
        liveMapRef.current = nextMap;
      }
    } catch {}
  }, []);

  useEffect(() => {
    syncBulletinAndLiveMap();
    const timer = setInterval(syncBulletinAndLiveMap, 45_000);
    return () => clearInterval(timer);
  }, [syncBulletinAndLiveMap]);

  // 3) Kartlardaki düz "Maç Olayları" listesini kapat, "Tam İsabetliler Radarı"na hiç dokunma
  const enhanceLiveCardsDom = useCallback(() => {
    const root = wrapperRef.current;
    if (!root) return;

    const allElements = root.querySelectorAll('div, span, p, h3, h4, button, summary');

    allElements.forEach((node) => {
      const el = node as HTMLElement;
      if (el.closest('[data-etml-detail-modal="1"]')) return;

      const txt = normTr(el.textContent || '');

      // A) "Maç Olayları" başlığını yakala
      if (
        txt.length >= 10 &&
        txt.length <= 52 &&
        (txt.includes('MAC OLAY') || txt.includes('MACIN OLAY')) &&
        !txt.includes('TAM ISABET')
      ) {
        const hasDeeperMatch = Array.from(el.children).some((ch) => {
          const ct = normTr(ch.textContent || '');
          return ct.includes('MAC OLAY') || ct.includes('MACIN OLAY');
        });
        if (hasDeeperMatch) return;

        let headerEl: HTMLElement = el;
        const btnAncestor = el.closest('button') as HTMLElement | null;
        if (btnAncestor && root.contains(btnAncestor)) {
          const bTxt = normTr(btnAncestor.textContent || '');
          if (bTxt.length <= 75 && !STOP_SIBLING_KEYWORDS.some((kw) => bTxt.includes(kw))) {
            headerEl = btnAncestor;
          }
        } else {
          const parent = el.parentElement;
          if (parent && parent !== root) {
            const pTxt = normTr(parent.textContent || '');
            const hasMinuteInsideParent = /\b\d{1,3}\s*'/.test(pTxt);
            if (
              pTxt.length <= 68 &&
              !hasMinuteInsideParent &&
              !STOP_SIBLING_KEYWORDS.some((kw) => pTxt.includes(kw)) &&
              parent.nextElementSibling
            ) {
              headerEl = parent;
            }
          }
        }

        headerEl.setAttribute('data-etml-events-trigger', '1');
        headerEl.setAttribute('title', 'Maç Olayları, İlk 11, Reytingler ve İstatistikleri Aç');

        const detailsParent = headerEl.closest('details');
        if (detailsParent && !normTr(detailsParent.textContent || '').includes('TAM ISABET')) {
          detailsParent.open = false;
        }

        let sib = headerEl.nextElementSibling as HTMLElement | null;
        if (!sib && headerEl.parentElement && headerEl.parentElement !== root) {
          const pTxt = normTr(headerEl.parentElement.textContent || '');
          if (pTxt.length <= 75 && !STOP_SIBLING_KEYWORDS.some((kw) => pTxt.includes(kw))) {
            sib = headerEl.parentElement.nextElementSibling as HTMLElement | null;
          }
        }

        while (sib) {
          const sibTxt = normTr(sib.textContent || '');
          if (STOP_SIBLING_KEYWORDS.some((kw) => sibTxt.includes(kw))) {
            break;
          }
          sib.setAttribute('data-etml-flat-events', 'hidden');
          sib = sib.nextElementSibling as HTMLElement | null;
        }
        return;
      }

      // B) Ana maç skoru (örn. "3 - 2") üzerine tıklayınca da detay kartı açılsın
      if (/^\d{1,2}\s*[-:]\s*\d{1,2}$/.test(txt)) {
        if (el.closest('button, input, select, textarea, a, form')) return;
        const hasDeeperScore = Array.from(el.children).some((ch) =>
          /^\d{1,2}\s*[-:]\s*\d{1,2}$/.test(normTr(ch.textContent || ''))
        );
        if (hasDeeperScore) return;

        const ownFont = parseFloat(window.getComputedStyle(el).fontSize || '0');
        const firstChild = el.firstElementChild as HTMLElement | null;
        const childFont = firstChild
          ? parseFloat(window.getComputedStyle(firstChild).fontSize || '0')
          : 0;

        if (Math.max(ownFont, childFont) >= 16) {
          el.setAttribute('data-etml-score-trigger', '1');
          el.setAttribute('title', 'Maç Olayları, İlk 11 ve İstatistikleri Gör');
        }
      }
    });
  }, []);

  useEffect(() => {
    const root = wrapperRef.current;
    if (!root) return;

    enhanceLiveCardsDom();
    const observer = new MutationObserver(() => {
      enhanceLiveCardsDom();
    });
    observer.observe(root, { childList: true, subtree: true });

    return () => observer.disconnect();
  }, [enhanceLiveCardsDom]);

  // 4) Tıklanan kartın hangi bülten maçına ait olduğunu bul
  const resolveClickedMatchFromDom = useCallback(
    (startNode: HTMLElement): BulletinMatchRow | null => {
      const root = wrapperRef.current;
      const list = bulletinRef.current;
      if (!root || list.length === 0) return null;

      const pageTxt = normTr(root.textContent || '');
      const weekMatch = pageTxt.match(/(\d{1,2})\s*\.\s*(HAFTA|BULTEN)/);
      const hintedWeek = weekMatch ? Number(weekMatch[1]) : null;

      const pairMap: Record<string, BulletinMatchRow> = {};
      list.forEach((bm) => {
        const hk = normCompact(bm.home_team);
        const ak = normCompact(bm.away_team);
        if (!hk || !ak) return;
        const key = `${hk}__${ak}`;
        const existing = pairMap[key];
        if (!existing) {
          pairMap[key] = bm;
        } else if (hintedWeek && bm.week_num === hintedWeek && existing.week_num !== hintedWeek) {
          pairMap[key] = bm;
        } else if (bm.week_num > existing.week_num) {
          pairMap[key] = bm;
        }
      });

      const uniqueMatches = Object.values(pairMap);

      let cur: HTMLElement | null = startNode;
      while (cur && cur !== root) {
        const cardCompact = normCompact(cur.textContent || '');
        if (cardCompact.length >= 6 && cardCompact.length <= 4500) {
          const hits = uniqueMatches.filter((bm) => {
            const hk = normCompact(bm.home_team);
            const ak = normCompact(bm.away_team);
            return (
              hk.length >= 2 &&
              ak.length >= 2 &&
              cardCompact.includes(hk) &&
              cardCompact.includes(ak)
            );
          });

          if (hits.length === 1) {
            return hits[0];
          }
          if (hits.length > 1) {
            hits.sort(
              (a, b) =>
                normCompact(b.home_team).length +
                normCompact(b.away_team).length -
                (normCompact(a.home_team).length + normCompact(a.away_team).length)
            );
            return hits[0];
          }
        }
        cur = cur.parentElement;
      }

      return null;
    },
    []
  );

  // 5) Dünya Ligleri ile birebir aynı API detay yükleyicisi
  const openModalForBulletinMatch = useCallback(async (bm: BulletinMatchRow) => {
    const rowId = bm.week_num * 100 + bm.match_index;
    let lm: LiveMatchRow | null = liveMapRef.current[rowId] || null;
    let apiId = parseValidApiId(lm?.api_match_id) || parseValidApiId(bm.api_match_id);

    const fallback = buildFallbackMatchDetail(bm, lm);
    setMatchModalTab('EVENTS');
    setMatchDetail(fallback);
    setModalOpen(true);

    if (!apiId) {
      setMatchDetailLoading(true);
      try {
        const [freshLive, freshBul] = await Promise.all([
          supabase
            .from('live_matches')
            .select('id, api_match_id, status, home_score, away_score, elapsed, events')
            .eq('id', rowId)
            .maybeSingle(),
          supabase
            .from('matches_bulletin')
            .select('api_match_id')
            .eq('week_num', bm.week_num)
            .eq('match_index', bm.match_index)
            .maybeSingle()
        ]);

        if (freshLive.data) {
          lm = freshLive.data as LiveMatchRow;
          liveMapRef.current[rowId] = lm;
          setMatchDetail(buildFallbackMatchDetail(bm, lm));
        }
        apiId =
          parseValidApiId(freshLive.data?.api_match_id) ||
          parseValidApiId(freshBul.data?.api_match_id);
      } catch {}
    }

    const stHint = mapEtmlStatusToApiShort(lm?.status);
    setActiveStatusHint(stHint);
    setActiveApiFixtureId(apiId);

    if (!apiId) {
      setMatchDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!modalOpen || !activeApiFixtureId) return;

    let cancelled = false;
    const isLiveNow = LIVE_SET.has(activeStatusHint);

    const loadFullDetail = async (showSpinner: boolean) => {
      if (showSpinner) setMatchDetailLoading(true);
      try {
        const res = await fetch(
          `/api/lig-tablosu?fixtureId=${activeApiFixtureId}&status=${encodeURIComponent(
            activeStatusHint
          )}`
        );
        const data = await res.json();
        if (!cancelled && data && !data.error && data.homeTeam) {
          setMatchDetail(data as MatchDetailData);
        }
      } catch {}
      if (!cancelled) setMatchDetailLoading(false);
    };

    loadFullDetail(true);
    const timer = isLiveNow ? setInterval(() => loadFullDetail(false), 60_000) : null;

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [modalOpen, activeApiFixtureId, activeStatusHint]);

  // 6) Tıklama yakalayıcı
  const handleWrapperClickCapture = useCallback(
    (e: React.MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-etml-detail-modal="1"]')) return;

      const eventsTrigger = target.closest('[data-etml-events-trigger="1"]') as HTMLElement | null;
      const scoreTrigger = !eventsTrigger
        ? (target.closest('[data-etml-score-trigger="1"]') as HTMLElement | null)
        : null;

      if (!eventsTrigger && !scoreTrigger) return;

      if (scoreTrigger && target.closest('button, input, select, textarea, a, form')) {
        return;
      }

      const anchorEl = eventsTrigger || scoreTrigger;
      if (!anchorEl) return;

      const matched = resolveClickedMatchFromDom(anchorEl);
      if (!matched) return;

      e.preventDefault();
      e.stopPropagation();
      openModalForBulletinMatch(matched);
    },
    [resolveClickedMatchFromDom, openModalForBulletinMatch]
  );

  const closeDetailModal = () => {
    setModalOpen(false);
    setActiveApiFixtureId(null);
  };

  const ui = {
    pageBg: 'bg-[#0f0f0f] text-[#f1f1f1]',
    cardBg: 'bg-[#1c1c1c] border-[#2b2b2b]',
    subBg: 'bg-[#252525]',
    divider: 'divide-[#262626] border-[#2b2b2b]',
    muted: 'text-[#9e9e9e]',
    pillActive: 'bg-[#ffffff] text-[#0f0f0f] border-[#ffffff]',
    pillIdle:
      'bg-[#1c1c1c] text-[#b8b8b8] border-[#2e2e2e] hover:bg-[#262626] hover:text-white',
    winBadge: 'bg-[#00985f] text-white',
    liveText: 'text-[#00c47c] font-bold'
  };

  return (
    <div ref={wrapperRef} onClickCapture={handleWrapperClickCapture} className="relative">
      <style dangerouslySetInnerHTML={{ __html: CANLI_CARD_ENHANCE_CSS }} />

      {/* MEVCUT CANLI MAÇ EKRANI (GOL SİRENİ + TAM İSABETLİLER RADARI %100 KORUNUR) */}
      <LiveMatchCard />

      {/* DÜNYA LİGLERİ BİREBİR MAÇ DETAY PENCERESİ */}
      {modalOpen && matchDetail && (
        <div
          data-etml-detail-modal="1"
          onClick={closeDetailModal}
          className="fixed inset-0 z-[250] bg-black/80 flex items-center justify-center p-3 sm:p-5 font-sans"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-2xl max-h-[90vh] rounded-2xl border ${ui.cardBg} ${ui.pageBg} flex flex-col overflow-hidden shadow-2xl`}
          >
            {/* ÜST BAŞLIK */}
            <div className={`px-4 py-3 border-b ${ui.divider} flex items-center justify-between`}>
              <span className={`text-xs font-semibold ${ui.muted} truncate pr-2`}>
                {matchDetail.leagueName}
                {matchDetail.roundLabel ? ` • ${matchDetail.roundLabel}` : ''}
              </span>
              <button
                type="button"
                onClick={closeDetailModal}
                className={`w-8 h-8 rounded-full border text-xs font-bold cursor-pointer shrink-0 ${ui.pillIdle}`}
              >
                ✕
              </button>
            </div>

            {/* SKOR + İY + STADYUM + HAKEM */}
            <div className={`p-5 border-b ${ui.divider}`}>
              <div className="flex items-center justify-between gap-3">
                <div
                  onClick={() => {
                    if (matchDetail.homeTeam.id > 2) {
                      setSelectedClub({
                        teamId: matchDetail.homeTeam.id,
                        teamName: matchDetail.homeTeam.name,
                        teamLogo: matchDetail.homeTeam.logo,
                        leagueTitle: matchDetail.leagueName,
                        leagueLogo: matchDetail.leagueLogo
                      });
                    }
                  }}
                  className={`flex-1 flex flex-col items-center gap-2 ${
                    matchDetail.homeTeam.id > 2 ? 'cursor-pointer hover:opacity-90' : ''
                  }`}
                >
                  <ClubCrest
                    teamName={matchDetail.homeTeam.name}
                    apiLogo={matchDetail.homeTeam.logo}
                    overrides={logoOverrides}
                    className="w-12 h-12 sm:w-14 sm:h-14 object-contain"
                  />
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
                      <span className={`text-xs mt-1 ${st.isLive ? ui.liveText : ui.muted}`}>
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
                    if (matchDetail.awayTeam.id > 2) {
                      setSelectedClub({
                        teamId: matchDetail.awayTeam.id,
                        teamName: matchDetail.awayTeam.name,
                        teamLogo: matchDetail.awayTeam.logo,
                        leagueTitle: matchDetail.leagueName,
                        leagueLogo: matchDetail.leagueLogo
                      });
                    }
                  }}
                  className={`flex-1 flex flex-col items-center gap-2 ${
                    matchDetail.awayTeam.id > 2 ? 'cursor-pointer hover:opacity-90' : ''
                  }`}
                >
                  <ClubCrest
                    teamName={matchDetail.awayTeam.name}
                    apiLogo={matchDetail.awayTeam.logo}
                    overrides={logoOverrides}
                    className="w-12 h-12 sm:w-14 sm:h-14 object-contain"
                  />
                  <span className="text-xs sm:text-sm font-semibold text-center">
                    {matchDetail.awayTeam.name}
                  </span>
                </div>
              </div>

              {(matchDetail.venueName || matchDetail.referee) && (
                <div
                  className={`mt-4 pt-3 border-t ${ui.divider} flex flex-wrap items-center justify-center gap-4 text-[11px] ${ui.muted}`}
                >
                  {matchDetail.venueName && <span>📍 {matchDetail.venueName}</span>}
                  {matchDetail.referee && <span>⚖️ {matchDetail.referee}</span>}
                </div>
              )}
            </div>

            {/* SEKMELER: OLAYLAR • İLK 11 • REYTİNGLER • İSTATİSTİK */}
            <div className={`px-4 py-2 border-b ${ui.divider} flex items-center gap-1.5 overflow-x-auto`}>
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
                  className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer shrink-0 ${
                    matchModalTab === tb.key ? ui.pillActive : ui.pillIdle
                  }`}
                >
                  {tb.label}
                </button>
              ))}
              {matchDetailLoading && (
                <span className={`ml-auto text-[11px] ${ui.muted}`}>Yükleniyor...</span>
              )}
            </div>

            {/* SEKME İÇERİKLERİ */}
            <div className="p-4 overflow-y-auto flex-1">
              {matchModalTab === 'EVENTS' && (
                <div className={`divide-y ${ui.divider} text-xs`}>
                  {matchDetail.events.length === 0 ? (
                    <div className={`py-8 text-center ${ui.muted}`}>
                      {matchDetailLoading
                        ? 'Maç olayları yükleniyor...'
                        : 'Henüz maç olayı kaydedilmedi.'}
                    </div>
                  ) : (
                    matchDetail.events.map((ev, i) => {
                      const isHomeEv =
                        ev.teamId === matchDetail.homeTeam.id ||
                        normCompact(ev.teamName) === normCompact(matchDetail.homeTeam.name);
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
                                  className="w-7 h-7 rounded-full object-cover shrink-0"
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
                                  className="w-7 h-7 rounded-full object-cover shrink-0"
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
                      {matchDetailLoading
                        ? 'Kadrolar yükleniyor...'
                        : 'Kadrolar henüz açıklanmadı.'}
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
                                    className="w-6 h-6 rounded-full object-cover shrink-0"
                                  />
                                )}
                                <span className={`w-5 tabular-nums ${ui.muted}`}>{p.number}</span>
                                <span className="font-medium truncate">{p.name}</span>
                              </div>
                              {p.rating && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10.5px] font-bold ${ui.subBg}`}
                                >
                                  {p.rating}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>

                        {ln.substitutes && ln.substitutes.length > 0 && (
                          <div className={`mt-3 pt-2.5 border-t ${ui.divider}`}>
                            <div className={`text-[11px] font-semibold mb-1.5 ${ui.muted}`}>
                              Yedekler
                            </div>
                            <div className="flex flex-col gap-1">
                              {ln.substitutes.map((sp) => (
                                <div
                                  key={sp.id || sp.name}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className={`w-5 tabular-nums ${ui.muted}`}>
                                      {sp.number}
                                    </span>
                                    <span className="truncate text-[#cfcfcf]">{sp.name}</span>
                                  </div>
                                  {sp.rating && (
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${ui.subBg}`}
                                    >
                                      {sp.rating}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {matchModalTab === 'STARS' && (
                <div className={`divide-y ${ui.divider} text-xs`}>
                  {matchDetail.topPerformers.length === 0 ? (
                    <div className={`py-8 text-center ${ui.muted}`}>
                      {matchDetailLoading
                        ? 'Oyuncu puanları yükleniyor...'
                        : 'Oyuncu puanları henüz oluşmadı.'}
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
                              className="w-8 h-8 rounded-full object-cover shrink-0"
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
                        <span
                          className={`px-2 py-0.5 rounded-[5px] font-bold tabular-nums ${ui.winBadge}`}
                        >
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
                      {matchDetailLoading
                        ? 'İstatistikler yükleniyor...'
                        : 'İstatistik verisi henüz oluşmadı.'}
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
                            <div
                              className={`w-full h-1.5 rounded-full ${ui.subBg} overflow-hidden flex`}
                            >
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
          </div>
        </div>
      )}

      {/* KULÜP LOGOSUNA TIKLANDIĞINDA AÇILAN KADRO & FİKSTÜR MODALI */}
      {selectedClub && (
        <div data-etml-detail-modal="1">
          <ClubOverviewModal
            teamId={selectedClub.teamId}
            teamNameFallback={selectedClub.teamName}
            teamLogoFallback={selectedClub.teamLogo}
            leagueId="203"
            leagueTitle={selectedClub.leagueTitle}
            leagueLogo={selectedClub.leagueLogo}
            leagueLogoStyle={undefined}
            visualMode="fotmob"
            standingsRows={EMPTY_STANDINGS}
            initialSection="SQUAD"
            onClose={() => setSelectedClub(null)}
            onSelectTeam={(nextId: number) =>
              setSelectedClub((prev) => (prev ? { ...prev, teamId: nextId } : null))
            }
            onOpenMatch={(fixId: number) => {
              setSelectedClub(null);
              setMatchModalTab('EVENTS');
              setActiveStatusHint('');
              setActiveApiFixtureId(fixId);
              setModalOpen(true);
            }}
            renderCrest={(tName: string, tLogo: string, cls: string) => (
              <ClubCrest
                teamName={tName}
                apiLogo={tLogo}
                overrides={logoOverrides}
                className={cls}
              />
            )}
          />
        </div>
      )}
    </div>
  );
}