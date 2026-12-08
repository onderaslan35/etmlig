'use client';
import { PORTAL_SESSION_EVENT, PortalSession, readPortalSession, isFrictionUser, canTriggerLiveApi } from '@/components/PortalAuthGate';
import { isStrictTffMatch } from '@/utils/tffDetector';
import PlayerSeasonDossierModal, { DossierMatchItem, DossierWeekBonusItem } from '@/components/PlayerSeasonDossierModal';
import React, { useState, useEffect, useRef, useMemo, useId } from 'react';
import { supabase } from '@/utils/supabase';
import {
  TEST_ACCOUNTS,
  getEliteTheme,
  getMatchTimeMs,
  parseDateLocal,
  getUniqueMatchId,
  getTodayDateString
} from '@/utils/themeEngine';
import {
  getClubLogoUrl,
  isNationalTeamName,
  refreshCustomClubsCache
} from '@/components/FavoriteTeamSelector';

const EXCLUDED_IDS = new Set(['mankoman']);

const stripTrophies = (rawName: string) =>
  (rawName || '')
    .replace(/(🏆|🇹🇷)+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const normLiveKey = (s: string) =>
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

// YILDIZLI ALTIN KUPA + KALKAN TÜRK BAYRAĞI (PUAN DURUMU İLE BİREBİR AYNI TASARIM)
const ChampionTrophyCrest = ({
  name,
  size = 'md'
}: {
  name: string;
  size?: 'xs' | 'sm' | 'md';
}) => {
  const gradId = useId().replace(/:/g, '');
  const info = OFFICIAL_CHAMPIONS[normLiveKey(name)];

  if (!info || info.stars <= 0) return null;

  const { stars, reigning } = info;
  const sizeClass =
    size === 'xs'
      ? 'w-4 h-4 sm:w-[18px] sm:h-[18px]'
      : size === 'sm'
      ? 'w-5 h-5 sm:w-6 sm:h-6'
      : 'w-6 h-6 sm:w-7 sm:h-7';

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
      title={reigning ? `${stars} Şampiyonluk • Son Şampiyon` : `${stars} Şampiyonluk`}
    >
      <svg viewBox="0 0 64 68" className="w-full h-full overflow-visible block">
        <defs>
          <linearGradient id={`liveGoldCup-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="45%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#CA8A04" />
          </linearGradient>
          <linearGradient id={`liveGoldStar-${gradId}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="55%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>

        {stars === 1 ? (
          <polygon
            points={makeStarPoints(32, 9, 8.3, 3.6)}
            fill={`url(#liveGoldStar-${gradId})`}
            stroke="#92400E"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        ) : (
          <>
            <polygon
              points={makeStarPoints(22, 9.5, 7.6, 3.3)}
              fill={`url(#liveGoldStar-${gradId})`}
              stroke="#92400E"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <polygon
              points={makeStarPoints(42, 9.5, 7.6, 3.3)}
              fill={`url(#liveGoldStar-${gradId})`}
              stroke="#92400E"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </>
        )}

        <path
          d="M17 24 H8.5 C6.5 24 5.5 25.5 6 28 C7.2 35.5 11.5 40.5 19.5 42"
          fill="none"
          stroke={`url(#liveGoldCup-${gradId})`}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M47 24 H55.5 C57.5 24 58.5 25.5 58 28 C56.8 35.5 52.5 40.5 44.5 42"
          fill="none"
          stroke={`url(#liveGoldCup-${gradId})`}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <path
          d="M15 20 H49 L46 39 C44.5 48.5 38.8 53 32 53 C25.2 53 19.5 48.5 18 39 Z"
          fill={`url(#liveGoldCup-${gradId})`}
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
          fill={`url(#liveGoldCup-${gradId})`}
          stroke="#854D0E"
          strokeWidth="1.4"
        />
        <rect
          x="20"
          y="59.5"
          width="24"
          height="5.5"
          rx="2.5"
          fill={`url(#liveGoldCup-${gradId})`}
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

const LIVE_FAV_TEAMS: Record<string, string> = {};

let OPEN_LIVE_DOSSIER_TRIGGER: ((uidOrName: string, explicitId?: string) => void) | null = null;

const renderLiveNameWithFlag = (
  rawOrFormattedName: string,
  userId?: string,
  iconPx: number = 22
) => {
  const cleanName = stripTrophies(rawOrFormattedName);
  const norm = normLiveKey(cleanName);
  const rawFavTeam =
    (userId ? LIVE_FAV_TEAMS[`id:${String(userId).trim()}`] : '') ||
    LIVE_FAV_TEAMS[norm] ||
    '';
  const favTeam = isNationalTeamName(rawFavTeam) ? '' : rawFavTeam;
  const clubLogo = getClubLogoUrl(favTeam);
  const trophySize: 'xs' | 'sm' | 'md' = iconPx <= 15 ? 'xs' : iconPx <= 19 ? 'sm' : 'md';

  return (
    <span
      role="button"
      tabIndex={0}
      onClick={(e) => {
        if (OPEN_LIVE_DOSSIER_TRIGGER) {
          e.stopPropagation();
          OPEN_LIVE_DOSSIER_TRIGGER(cleanName, userId);
        }
      }}
      title={`${cleanName} • Sezon İstatistikleri ve Bildiği Maç Kartları`}
      className="inline-flex items-center gap-1.5 sm:gap-2 min-w-0 truncate cursor-pointer hover:text-sky-300 transition-colors"
    >
      {clubLogo && (
        <img
          src={clubLogo}
          alt={favTeam}
          title={favTeam}
          width={iconPx}
          height={iconPx}
          style={{
            width: `${iconPx}px`,
            height: `${iconPx}px`,
            minWidth: `${iconPx}px`,
            maxWidth: `${iconPx}px`
          }}
          className="object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]"
          loading="lazy"
        />
      )}
      <span className="truncate uppercase">{cleanName}</span>
      <ChampionTrophyCrest name={cleanName} size={trophySize} />
    </span>
  );
};

const TR_MONTHS = [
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
const TR_DAYS_SUN_FIRST = ['PAZAR', 'PAZARTESİ', 'SALI', 'ÇARŞAMBA', 'PERŞEMBE', 'CUMA', 'CUMARTESİ'];

const formatTrDateLabel = (dateStr: string) => {
  if (!dateStr) return '';
  const parts = dateStr.trim().split('.');
  if (parts.length === 3) {
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const year = parseInt(parts[2], 10);
    const d = new Date(year, month - 1, day);
    if (!isNaN(d.getTime())) {
      return `${day} ${TR_MONTHS[month] || ''} ${TR_DAYS_SUN_FIRST[d.getDay()] || ''}`.trim();
    }
  }
  return dateStr;
};

const engToTr: Record<string, string> = {
  SERBIA: 'SIRBİSTAN',
  GERMANY: 'ALMANYA',
  NETHERLANDS: 'HOLLANDA',
  HOLLAND: 'HOLLANDA',
  TURKEY: 'TÜRKİYE',
  TURKIYE: 'TÜRKİYE',
  FRANCE: 'FRANSA',
  ITALY: 'İTALYA',
  SPAIN: 'İSPANYA',
  ENGLAND: 'İNGİLTERE',
  BELGIUM: 'BELÇİKA',
  PORTUGAL: 'PORTEKİZ',
  GREECE: 'YUNANİSTAN',
  NORWAY: 'NORVEÇ',
  DENMARK: 'DANİMARKA',
  WALES: 'GALLER',
  IRELAND: 'İRLANDA',
  'REPUBLIC OF IRELAND': 'İRLANDA',
  SWITZERLAND: 'İSVİÇRE',
  SWEDEN: 'İSVEÇ',
  CROATIA: 'HIRVATİSTAN',
  'CZECH REPUBLIC': 'ÇEKYA',
  CZECHIA: 'ÇEKYA',
  POLAND: 'POLONYA',
  SCOTLAND: 'İSKOÇYA',
  HUNGARY: 'MACARİSTAN',
  AUSTRIA: 'AVUSTURYA',
  ROMANIA: 'ROMANYA',
  ALBANIA: 'ARNAVUTLUK',
  GEORGIA: 'GÜRCİSTAN',
  ICELAND: 'İZLANDA',
  SLOVAKIA: 'SLOVAKYA',
  SLOVENIA: 'SLOVENYA',
  MONTENEGRO: 'KARADAĞ',
  'NORTH MACEDONIA': 'KUZEY MAKEDONYA',
  MACEDONIA: 'KUZEY MAKEDONYA',
  BOSNIA: 'BOSNA-HERSEK',
  'BOSNIA AND HERZEGOVINA': 'BOSNA-HERSEK',
  CYPRUS: 'KIBRIS',
  LITHUANIA: 'LİTVANYA',
  LATVIA: 'LETONYA',
  ESTONIA: 'ESTONYA',
  FINLAND: 'FİNLANDİYA',
  BULGARIA: 'BULGARİSTAN',
  UKRAINE: 'UKRAYNA',
  RUSSIA: 'RUSYA',
  ARMENIA: 'ERMENİSTAN',
  'FAROE ISLANDS': 'FAROE ADALARI',
  KAZAKHSTAN: 'KAZAKİSTAN',
  MOLDOVA: 'MOLDOVA',
  LUXEMBOURG: 'LÜKSEMBURG',
  LIECHTENSTEIN: 'LİHTENŞTAYN',
  'SAN MARINO': 'SAN MARİNO',
  MALTA: 'MALTA',
  ANDORRA: 'ANDORRA',
  KOSOVO: 'KOSOVA',
  BELARUS: 'BELARUS'
};

const sanitizeStr = (s: string) => {
  if (!s) return '';
  let res = s.toUpperCase().trim();
  res = engToTr[res] || res;
  return res
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C')
    .replace(/[^A-Z0-9]/g, '');
};

const advancedTffCheck = (category: string, home: string, away: string) => {
  const cat = (category || '')
    .toUpperCase()
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C');
  const h = (home || '').toUpperCase().replace(/İ/g, 'I');
  const a = (away || '').toUpperCase().replace(/İ/g, 'I');

  if (
    cat.includes('UEFA') ||
    cat.includes('SAMPIYONLAR') ||
    cat.includes('CHAMPIONS') ||
    cat.includes('S.L.') ||
    cat.includes('AVRUPA LIGI') ||
    cat.includes('EUROPA') ||
    cat.includes('A.L.') ||
    cat.includes('KONFERANS') ||
    cat.includes('CONFERENCE') ||
    cat.includes('K.L.') ||
    cat.includes('ULUSLAR') ||
    cat.includes('NATIONS') ||
    cat.includes('MILLI') ||
    cat.includes('DUNYA KUPASI') ||
    cat.includes('WORLD CUP') ||
    cat.includes('EURO 20') ||
    cat.includes('INGILTERE') ||
    cat.includes('PREMIER') ||
    cat.includes('ISPANYA') ||
    cat.includes('LA LIGA') ||
    cat.includes('ITALYA') ||
    cat.includes('SERIE A') ||
    cat.includes('ALMANYA') ||
    cat.includes('BUNDESLIGA') ||
    cat.includes('FRANSA') ||
    cat.includes('LIGUE 1') ||
    cat.includes('HOLLANDA') ||
    cat.includes('PORTEKIZ') ||
    cat.includes('BELCIKA') ||
    cat.includes('ISKOCYA') ||
    cat.includes('DANIMARKA')
  ) {
    return false;
  }

  const isTffCat =
    cat.includes('TURKIYE') ||
    cat.includes('TFF') ||
    cat.includes('TRENDYOL') ||
    cat.includes('NESINE') ||
    cat.includes('AMATOR') ||
    cat.includes('SUPER LIG') ||
    cat.includes('1. LIG') ||
    cat.includes('1.LIG') ||
    cat.includes('2. LIG') ||
    cat.includes('2.LIG') ||
    cat.includes('3. LIG') ||
    cat.includes('3.LIG') ||
    cat.includes('BAL') ||
    cat.includes('ZIRAAT') ||
    cat.includes('KUPASI') ||
    cat.includes('KUPA') ||
    cat.includes('SUPER KUPA') ||
    cat.includes('PTT');

  if (isTffCat) return true;

  const teamRegex =
    /(SPOR|GUCU|YURDU|BLD|BELEDIYE|DEMIR|GENCLER|BIRLIGI|KARS|ANKARA|IZMIR|ISTANBUL|BURSA|TRABZON|ANTALYA|ESKISEHIR|KARSIYAKA|ALTAY|KASIMPASA|GAZIANTEP|SARIYER|IGDIR|GALATASARAY|FENERBAHCE|BESIKTAS|GOZTEPE|KAYSERI|SIVAS|ADANA|HATAY|ALANYA|RIZE|KONYA|SAMSUN|BODRUM|PENDIK|KARAGUMRUK|EYUP|AMED|ERZURUM|KOCAELI|BANDIRMA|UMRANIYE|MARDIN|MUGLA|BATMAN|CORUM|MANISA|BOLU|EROK)/;

  return teamRegex.test(h) && teamRegex.test(a);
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

interface OfficialSummaryRow {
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

interface WeekLiveBucket {
  totalMatches: number;
  finishedCount: number;
  liveCount: number;
  inPlayCount: number;
  MASTER: {
    id: string;
    name: string;
    rank: number;
    toplamDfo: number;
    toplamTff: number;
    toplamMaster: number;
    toplamSkor: number;
    canliMaster: number;
  }[];
  DFO: { id: string; name: string; rank: number; pts: number; liveAdd: number }[];
  TFF: { id: string; name: string; rank: number; pts: number; liveAdd: number }[];
  SKOR_MASTER: {
    id: string;
    name: string;
    rank: number;
    toplamDfoSkor: number;
    toplamTffSkor: number;
    toplamSkor: number;
    canliSkor: number;
  }[];
  SKOR_DFO: { id: string; name: string; rank: number; pts: number; liveAdd: number }[];
  SKOR_TFF: { id: string; name: string; rank: number; pts: number; liveAdd: number }[];
}

export default function LiveMatchCard() {
  const [, setFavoriteTeamsMap] = useState<Record<string, string>>({});
  const [isWeekLoaded, setIsWeekLoaded] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const soundEnabledRef = useRef(false);
  const prevScoresRef = useRef<Record<string, string>>({});
  const [goalFlashes, setGoalFlashes] = useState<Record<string, boolean>>({});

  const [allRecentBulletinMatches, setAllRecentBulletinMatches] = useState<any[]>([]);
  const [liveMatchesData, setLiveMatchesData] = useState<Record<string, any>>({});
  const [officialWeekMatchesMap, setOfficialWeekMatchesMap] = useState<Record<string, any>>({});
  const [officialSummaryRows, setOfficialSummaryRows] = useState<OfficialSummaryRow[]>([]);
  const [predictionsData, setPredictionsData] = useState<Record<string, string>>({});
  const [now, setNow] = useState<number>(() => Date.now());

  const [selectedMatchDate, setSelectedMatchDate] = useState<string>('');

  const [isLiveAccordionOpen, setIsLiveAccordionOpen] = useState<boolean>(true);
  const [isFinishedAccordionOpen, setIsFinishedAccordionOpen] = useState<boolean>(false);
  const [isLiveStandingsOpen, setIsLiveStandingsOpen] = useState<boolean>(false);
  const [isWeekLiveOpen, setIsWeekLiveOpen] = useState<boolean>(true);
  const [isLiveFocusMode, setIsLiveFocusMode] = useState<boolean>(false);
  const [onlyLiveCardsFilter, setOnlyLiveCardsFilter] = useState<boolean>(false);

  const [liveTableTab, setLiveTableTab] = useState<'MASTER' | 'DFO' | 'TFF' | 'SKOR'>('MASTER');
  const [selectedBulletinWeek, setSelectedBulletinWeek] = useState<number>(0);

  const [weekSubTab, setWeekSubTab] = useState<'MASTER' | 'DFO' | 'TFF' | 'SKOR'>('MASTER');
  const [weekMasterMode, setWeekMasterMode] = useState<'DUZ' | 'DETAYLI'>('DETAYLI');
  const [weekSkorMode, setWeekSkorMode] = useState<'DUZ' | 'DETAYLI' | 'DFO' | 'TFF'>('DUZ');

  const [masterSubTab, setMasterSubTab] = useState<'DUZ' | 'DETAYLI'>('DETAYLI');
  const [skorSubTab, setSkorSubTab] = useState<'DUZ' | 'DETAYLI' | 'DFO' | 'TFF'>('DUZ');

  const [openEventsMap, setOpenEventsMap] = useState<{ [key: string]: boolean }>({});
  const [openWinnersMap, setOpenWinnersMap] = useState<{ [key: string]: boolean }>({});
  const [openPossibleMap, setOpenPossibleMap] = useState<{ [key: string]: boolean }>({});
  const [openEliminatedMap, setOpenEliminatedMap] = useState<{ [key: string]: boolean }>({});
  const [openPlayerRanks, setOpenPlayerRanks] = useState<{ [key: string]: boolean }>({});
  const [expandedMatches, setExpandedMatches] = useState<Record<string, boolean>>({});

  const [mergedAccounts, setMergedAccounts] = useState<Record<string, { pass: string; name: string }>>(() => {
    const clean: Record<string, { pass: string; name: string }> = {};
    Object.keys(TEST_ACCOUNTS).forEach((k) => {
      if (!EXCLUDED_IDS.has(k)) clean[k] = TEST_ACCOUNTS[k];
    });
    clean['600060'] = { pass: '606060', name: 'METE BÜYÜKGÖL' };
    return clean;
  });

  const [isMankoman, setIsMankoman] = useState<boolean>(false);
  const [selectedDossierPlayerId, setSelectedDossierPlayerId] = useState<string | null>(null);
  const [dossierAllMatches, setDossierAllMatches] = useState<DossierMatchItem[]>([]);
  const [dossierAllWeeks, setDossierAllWeeks] = useState<DossierWeekBonusItem[]>([]);
  const dossierLoadedRef = useRef<boolean>(false);

  const ensureDossierDataLoaded = async () => {
    if (dossierLoadedRef.current) return;
    dossierLoadedRef.current = true;

    const matchCols =
      'id, week_num, match_index, category, pool_type, match_date, match_time, home_team, away_team, home_score, away_score, status, winner_ids, points_awarded';
    const weekCols =
      'week_num, is_completed, bonus_enabled, puan_lideri_ids, puan_bonus, skor_krali_ids, skor_bonus';

    try {
      const ts = Number(localStorage.getItem('etml_sealed_cache_ts_v2') || '0');
      const rawM = localStorage.getItem('etml_sealed_matches_w1_40_v2');
      const rawW = localStorage.getItem('etml_sealed_weeks_v2');

      if (Date.now() - ts < 12 * 60 * 60 * 1000 && rawM && rawW) {
        const parsedM = JSON.parse(rawM);
        const parsedW = JSON.parse(rawW);
        if (Array.isArray(parsedM) && parsedM.length >= 500 && Array.isArray(parsedW)) {
          const [recM, recW] = await Promise.all([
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
          setDossierAllMatches([...parsedM, ...((recM.data || []) as DossierMatchItem[])]);
          setDossierAllWeeks([...parsedW, ...((recW.data || []) as DossierWeekBonusItem[])]);
          return;
        }
      }
    } catch {}

    let allRows: DossierMatchItem[] = [];
    let from = 0;
    const step = 1000;
    let more = true;
    while (more) {
      const { data, error } = await supabase
        .from('etml_official_matches')
        .select(matchCols)
        .order('week_num', { ascending: true })
        .order('match_index', { ascending: true })
        .range(from, from + step - 1);
      if (error || !data || data.length === 0) {
        more = false;
      } else {
        allRows = [...allRows, ...(data as DossierMatchItem[])];
        if (data.length < step) more = false;
        else from += step;
      }
    }

    const { data: wData } = await supabase
      .from('etml_official_weeks')
      .select(weekCols)
      .order('week_num', { ascending: true });

    setDossierAllMatches(allRows);
    setDossierAllWeeks((wData || []) as DossierWeekBonusItem[]);
  };

  const dossierPlayersDirectory = useMemo(() => {
    const dir: Record<string, { name: string; favoriteTeam?: string }> = {};
    Object.keys(mergedAccounts).forEach((uid) => {
      if (EXCLUDED_IDS.has(uid)) return;
      const nm = mergedAccounts[uid]?.name || uid;
      const fav = LIVE_FAV_TEAMS[`id:${uid}`] || LIVE_FAV_TEAMS[normLiveKey(nm)] || '';
      dir[uid] = { name: nm, favoriteTeam: fav };
    });
    officialSummaryRows.forEach((r) => {
      const uid = String(r.user_id || '').trim();
      if (!uid || EXCLUDED_IDS.has(uid) || dir[uid]) return;
      const nm = r.oyuncu_adi || uid;
      const fav = LIVE_FAV_TEAMS[`id:${uid}`] || LIVE_FAV_TEAMS[normLiveKey(nm)] || '';
      dir[uid] = { name: nm, favoriteTeam: fav };
    });
    return dir;
  }, [mergedAccounts, officialSummaryRows]);

  OPEN_LIVE_DOSSIER_TRIGGER = (rawName: string, explicitId?: string) => {
    let targetId = explicitId ? String(explicitId).trim() : '';
    if (!targetId) {
      const targetNorm = normLiveKey(rawName);
      targetId =
        Object.keys(dossierPlayersDirectory).find(
          (uid) => normLiveKey(dossierPlayersDirectory[uid]?.name || '') === targetNorm
        ) || '';
    }
    if (targetId) {
      ensureDossierDataLoaded();
      setSelectedDossierPlayerId(targetId);
    }
  };
  const [isManualFetching, setIsManualFetching] = useState<boolean>(false);
  const [apiLimitRemaining, setApiLimitRemaining] = useState<number | string>('...');
  const [isScorerManualMode, setIsScorerManualMode] = useState<boolean>(false);
  const [manualDrafts, setManualDrafts] = useState<Record<string, { h: string; a: string }>>({});
  const [savingManualUid, setSavingManualUid] = useState<string | null>(null);

  const handleScorerManualSave = async (
    match: any,
    nextStatus: 'LIVE' | 'HT' | 'FINISHED' | 'NOT_STARTED',
    curH: string,
    curA: string
  ) => {
    const sess = readPortalSession();
    if (!sess || sess.role !== 'player' || !canTriggerLiveApi(sess.userId)) {
      return;
    }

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
      nextStatus === 'LIVE' ? null : nextStatus === 'HT' ? 45 : nextStatus === 'FINISHED' ? 90 : null;

    const nowTime = new Date();
    const timeString = `${String(nowTime.getHours()).padStart(2, '0')}:${String( nowTime.getMinutes() ).padStart(2, '0')}:${String(nowTime.getSeconds()).padStart(2, '0')}`;

    setSavingManualUid(uidStr);
    try {
      // 1) Önce eğer bu maç daha önce resmi kasaya (FINISHED) işlendiyse, eski puanları kasadan düş (mükerrer puan olmasın)
      const prevOff = officialWeekMatchesMap[uidStr];
      const homeUpper = String(match.homeTeam || match.home_team || '').toUpperCase();
      const awayUpper = String(match.awayTeam || match.away_team || '').toUpperCase();
      const poolType: 'TFF' | 'DFO' = isStrictTffMatch(
        match.category,
        homeUpper,
        awayUpper,
        prevOff?.pool_type
      )
        ? 'TFF'
        : 'DFO';

      if (prevOff && prevOff.status === 'FINISHED' && Array.isArray(prevOff.winner_ids) && prevOff.winner_ids.length > 0) {
        const oldPts = Number(prevOff.points_awarded || 0);
        const oldPool = prevOff.pool_type === 'TFF' ? 'TFF' : 'DFO';
        const { data: oldRows } = await supabase
          .from('etml_standings_summary')
          .select('*')
          .in('user_id', prevOff.winner_ids);

        if (oldRows && oldRows.length > 0) {
          const revertedRows = oldRows.map((r: any) => {
            const nextDfo = oldPool === 'DFO' ? Math.max(0, Number(r.dfo_puan || 0) - oldPts) : Number(r.dfo_puan || 0);
            const nextTff = oldPool === 'TFF' ? Math.max(0, Number(r.tff_puan || 0) - oldPts) : Number(r.tff_puan || 0);
            const bonus = Number(r.bonus_puan || 0);
            return {
              ...r,
              dfo_puan: nextDfo,
              tff_puan: nextTff,
              master_puan: nextDfo + nextTff + bonus,
              tam_isabet: Math.max(0, Number(r.tam_isabet || 0) - 1)
            };
          });
          await supabase.from('etml_standings_summary').upsert(revertedRows, { onConflict: 'user_id' });
        }
      }

      // 2) live_matches tablosunu güncelle
      const livePayload = {
        id: uniqueId,
        home_score: finalH,
        away_score: finalA,
        status: nextStatus,
        elapsed: finalElapsed,
        updated_by: sess.name || sess.userId,
        updated_at: timeString
      };

      const { error: liveErr } = await supabase.from('live_matches').upsert([livePayload], { onConflict: 'id' });
      if (liveErr) {
        alert('❌ Canlı skor yazılamadı: ' + liveErr.message);
        return;
      }

      setLiveMatchesData((prev) => ({
        ...prev,
        [uidStr]: { ...(prev[uidStr] || {}), ...livePayload }
      }));

      // 3) Eğer "MAÇI BİTİR & ONAYLA" (FINISHED) seçildiyse resmi kasaya ve genel puan özetine de mühürle!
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
          home_team: match.homeTeam || match.home_team || '',
          away_team: match.awayTeam || match.away_team || '',
          home_score: numH,
          away_score: numA,
          status: 'FINISHED',
          winner_ids: winnerIds,
          points_awarded: awardedPts
        };

        const { error: offErr } = await supabase
          .from('etml_official_matches')
          .upsert([offPayload], { onConflict: 'id' });

        if (offErr) {
          alert('⚠️ Canlı skor bitti olarak işlendi ancak resmi kasa kaydında uyarı oluştu: ' + offErr.message);
        } else {
          if (winnerIds.length > 0) {
            const { data: sumRows } = await supabase
              .from('etml_standings_summary')
              .select('*')
              .in('user_id', winnerIds);

            const existingMap: Record<string, any> = {};
            (sumRows || []).forEach((r: any) => {
              existingMap[String(r.user_id)] = r;
            });

            const updatedSummaryRows = winnerIds.map((wId) => {
              const ex = existingMap[wId] || {
                master_sira: 99,
                user_id: wId,
                oyuncu_adi: mergedAccounts[wId]?.name || wId,
                dfo_puan: 0,
                tff_puan: 0,
                bonus_puan: 0,
                master_puan: 0,
                tam_isabet: 0
              };
              const nextDfo = poolType === 'DFO' ? Number(ex.dfo_puan || 0) + awardedPts : Number(ex.dfo_puan || 0);
              const nextTff = poolType === 'TFF' ? Number(ex.tff_puan || 0) + awardedPts : Number(ex.tff_puan || 0);
              const bonus = Number(ex.bonus_puan || 0);
              return {
                ...ex,
                dfo_puan: nextDfo,
                tff_puan: nextTff,
                master_puan: nextDfo + nextTff + bonus,
                tam_isabet: Number(ex.tam_isabet || 0) + 1
              };
            });

            await supabase.from('etml_standings_summary').upsert(updatedSummaryRows, { onConflict: 'user_id' });
          }

          // Sıralamayı yeniden numaralandır ve ekran state'ini tazele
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
            setOfficialSummaryRows(ranked as OfficialSummaryRow[]);
          }

          setOfficialWeekMatchesMap((prev) => ({ ...prev, [uidStr]: offPayload }));
        }
      } else if (prevOff && prevOff.status === 'FINISHED') {
        // Biten maçı tekrar CANLI / DEVRE / SIFIRLA yaparlarsa resmi kasadan da açık duruma çek
        const resetOffPayload = {
          ...prevOff,
          status: nextStatus === 'NOT_STARTED' ? 'NOT_STARTED' : 'LIVE',
          winner_ids: [],
          points_awarded: 0
        };
        await supabase.from('etml_official_matches').upsert([resetOffPayload], { onConflict: 'id' });
        setOfficialWeekMatchesMap((prev) => ({ ...prev, [uidStr]: resetOffPayload }));

        const { data: allSum } = await supabase
          .from('etml_standings_summary')
          .select('*')
          .order('master_puan', { ascending: false });
        if (allSum) setOfficialSummaryRows(allSum as OfficialSummaryRow[]);
      }
    } finally {
      setSavingManualUid(null);
    }
  };

  const checkMasterApiLimit = async () => {
    try {
      const res = await fetch('https://v3.football.api-sports.io/status', {
        headers: {
          'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
          'x-rapidapi-host': 'v3.football.api-sports.io'
        }
      });
      const data = await res.json();
      if (data?.errors && String(JSON.stringify(data.errors)).toLowerCase().includes('limit')) {
        setApiLimitRemaining(0);
        return;
      }
      if (data?.response && (data.response.subscription || data.response.requests)) {
        const current = data.response.requests?.current ?? data.response.subscription?.current ?? 0;
        const limit = data.response.requests?.limit_day ?? data.response.subscription?.limit_day ?? 100;
        setApiLimitRemaining(Math.max(0, limit - current));
      } else {
        setApiLimitRemaining('?');
      }
    } catch {
      setApiLimitRemaining('?');
    }
  };

  const [isAutoRadarMode, setIsAutoRadarMode] = useState<boolean>(true);
  const isOnderRef = useRef<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    // Kota sayacı (7399) YALNIZCA Önder Aslan oturumunda sorgulanır ve gösterilir
    const syncApiAuth = () => {
      const s = readPortalSession();
      const onlyOnder = Boolean(
        s && s.role === 'player' && normLiveKey(s.name || '') === 'ONDER ASLAN'
      );
      setIsMankoman(onlyOnder);
      isOnderRef.current = onlyOnder;
      if (onlyOnder) {
        checkMasterApiLimit();
      }
    };
    syncApiAuth();

    // Admin'deki Otonom / Manuel şalter durumunu oku ve anlık dinle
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

    const modeCh = supabase
      .channel('etml-oto-radar-mode')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'skorcu_auth' },
        (payload: any) => {
          const r = payload.new;
          if (r && r.username === 'SISTEM_OTO_RADAR' && typeof r.is_active === 'boolean') {
            setIsAutoRadarMode(r.is_active);
          }
        }
      )
      .subscribe();

    window.addEventListener(PORTAL_SESSION_EVENT, syncApiAuth);
    window.addEventListener('storage', syncApiAuth);
    return () => {
      supabase.removeChannel(modeCh);
      window.removeEventListener(PORTAL_SESSION_EVENT, syncApiAuth);
      window.removeEventListener('storage', syncApiAuth);
    };
  }, []);

  const autoRadarStateRef = useRef({
    matches: allRecentBulletinMatches,
    offMap: officialWeekMatchesMap,
    liveMap: liveMatchesData
  });
  autoRadarStateRef.current = {
    matches: allRecentBulletinMatches,
    offMap: officialWeekMatchesMap,
    liveMap: liveMatchesData
  };

  // OTONOM TURBO KALP ATIŞI: Otonom mod açıkken ve canlı pencerede maç varken 30 sn'de bir kesintisiz tetikler
  useEffect(() => {
    if (!isAutoRadarMode || allRecentBulletinMatches.length === 0) return;

    const triggerAutoRadar = async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const nowCheck = Date.now();
      const { matches, offMap, liveMap } = autoRadarStateRef.current;

      const hasInWindowMatch = matches.some((m: any) => {
        const uid = String(getUniqueMatchId(m.week_num, m.id));
        const offSt = offMap[uid]?.status;
        const lvSt = liveMap[uid]?.status;
        if (
          offSt === 'FINISHED' ||
          offSt === 'POSTPONED' ||
          ['FINISHED', 'POSTPONED'].includes(String(lvSt || ''))
        ) {
          return false;
        }
        const kMs = getMatchTimeMs(m.date, m.time);
        return kMs > 0 && nowCheck >= kMs - 5 * 60 * 1000 && nowCheck <= kMs + 12 * 60 * 60 * 1000;
      });

      if (!hasInWindowMatch) return;

      try {
        const res = await fetch(`/api/canli-skor?t=${Date.now()}`, { cache: 'no-store' });
        const json = await res.json();
        if (isOnderRef.current && json?.remainingQuota !== null && json?.remainingQuota !== undefined) {
          setApiLimitRemaining(json.remainingQuota);
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('etml-force-live-sync', {
              detail: {
                updated: Number(json?.updatedMatches || 0) > 0,
                sealed: Number(json?.sealedMatches || 0) > 0
              }
            })
          );
        }
      } catch {}
    };

    triggerAutoRadar();
    const intervalId = setInterval(triggerAutoRadar, 30000);
    const onTabWake = () => {
      if (document.visibilityState === 'visible') triggerAutoRadar();
    };
    document.addEventListener('visibilitychange', onTabWake);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onTabWake);
    };
  }, [isAutoRadarMode, allRecentBulletinMatches.length]);

  const goalAudioRef = useRef<HTMLAudioElement | null>(null);

  const playGoalSoundSafe = (isPreview = false) => {
    try {
      if (!goalAudioRef.current) {
        goalAudioRef.current = new Audio('/sounds/goal.mp3');
        goalAudioRef.current.preload = 'auto';
      }
      const el = goalAudioRef.current;
      el.muted = false;
      el.volume = isPreview ? 0.65 : 1.0;
      el.currentTime = 0;
      const playPromise = el.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            if (isPreview) {
              setTimeout(() => {
                if (el && !el.paused) {
                  el.pause();
                  el.currentTime = 0;
                }
              }, 1300);
            }
          })
          .catch(() => {
            // MP3 tarayıcı engeline takılırsa veya dosya gecikirse yedek stadyum gol sireni çal
            const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
            if (!AudioCtx) return;
            const ctx = new AudioCtx();
            const nowT = ctx.currentTime;
            [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.type = 'triangle';
              osc.frequency.setValueAtTime(freq, nowT + idx * 0.14);
              gain.gain.setValueAtTime(0.22, nowT + idx * 0.14);
              gain.gain.exponentialRampToValueAtTime(0.001, nowT + idx * 0.14 + 0.35);
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.start(nowT + idx * 0.14);
              osc.stop(nowT + idx * 0.14 + 0.36);
            });
          });
      }
    } catch {}
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    goalAudioRef.current = new Audio('/sounds/goal.mp3');
    goalAudioRef.current.preload = 'auto';

    if (localStorage.getItem('etml_goal_sound_on') === '1') {
      setSoundEnabled(true);
      soundEnabledRef.current = true;
    }

    // Mobil ve masaüstünde ilk dokunuşta ses motorunu sessizce hazırla
    const unlockAudioOnFirstTap = () => {
      if (!soundEnabledRef.current || !goalAudioRef.current) return;
      const el = goalAudioRef.current;
      el.muted = true;
      el.play()
        .then(() => {
          el.pause();
          el.currentTime = 0;
          el.muted = false;
        })
        .catch(() => {});
    };

    window.addEventListener('pointerdown', unlockAudioOnFirstTap, { once: true });
    window.addEventListener('keydown', unlockAudioOnFirstTap, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudioOnFirstTap);
      window.removeEventListener('keydown', unlockAudioOnFirstTap);
    };
  }, []);

  // Gol sesi veya Canlı Mod açıkken telefon/tablet ekranının kararmasını önle
  useEffect(() => {
    if (typeof navigator === 'undefined' || !(navigator as any).wakeLock) return;
    if (!soundEnabled && !isLiveFocusMode) return;

    let wakeSentinel: any = null;
    const reqLock = async () => {
      try {
        if (document.visibilityState === 'visible') {
          wakeSentinel = await (navigator as any).wakeLock.request('screen');
        }
      } catch {}
    };
    reqLock();
    document.addEventListener('visibilitychange', reqLock);
    return () => {
      document.removeEventListener('visibilitychange', reqLock);
      if (wakeSentinel) {
        wakeSentinel.release().catch(() => {});
      }
    };
  }, [soundEnabled, isLiveFocusMode]);

  const toggleSound = () => {
    const newState = !soundEnabled;
    setSoundEnabled(newState);
    soundEnabledRef.current = newState;
    if (typeof window !== 'undefined') {
      localStorage.setItem('etml_goal_sound_on', newState ? '1' : '0');
      window.dispatchEvent(new Event('etml-goal-sound-sync'));
    }
    if (newState) {
      playGoalSoundSafe(true);
    } else if (goalAudioRef.current) {
      goalAudioRef.current.pause();
      goalAudioRef.current.currentTime = 0;
    }
  };

  const [livePortalSession, setLivePortalSession] = useState<PortalSession | null>(null);
  const [activeIntroVideoSrc, setActiveIntroVideoSrc] = useState<string | null>(null);
  const [introMuted, setIntroMuted] = useState<boolean>(false);
  const [isLocalhostEnv, setIsLocalhostEnv] = useState<boolean>(false);
  const introVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const h = window.location.hostname;
      setIsLocalhostEnv(h === 'localhost' || h === '127.0.0.1');
    }
  }, []);

  const startTournamentIntro = (videoPath: string, markSeenKey?: string) => {
    setIntroMuted(false);
    setActiveIntroVideoSrc(videoPath);
    if (markSeenKey && typeof window !== 'undefined') {
      try {
        localStorage.setItem(markSeenKey, '1');
      } catch {}
    }
    setTimeout(() => {
      const v = introVideoRef.current;
      if (v) {
        v.muted = false;
        v.play().catch(() => {
          // Tarayıcı sesli otomatik oynatmayı kilitlerse sessiz başlatıp 'SESİ AÇ' butonu gösterir
          v.muted = true;
          setIntroMuted(true);
          v.play().catch(() => {});
        });
      }
    }, 60);
  };
  const liveSessionRef = useRef<PortalSession | null>(null);
  const predictionsDataRef = useRef<Record<string, string>>({});
  const [personalGoalBanner, setPersonalGoalBanner] = useState<{
    mood: 'JOY' | 'HOPE' | 'SAD';
    title: string;
    subtitle: string;
    score: string;
  } | null>(null);
  const [savingCardKey, setSavingCardKey] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      const s = readPortalSession();
      setLivePortalSession(s);
      liveSessionRef.current = s;
    };
    sync();
    window.addEventListener(PORTAL_SESSION_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PORTAL_SESSION_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    predictionsDataRef.current = predictionsData;
  }, [predictionsData]);

  // Canlı sayfasında başlamamış maç kartının üstünden [ - ] / [ + ] ile anında tahmin yapma (Maksimum 3 aynı skor kuralıyla!)
  const handleLiveCardDirectSelect = async (
    weekNum: number,
    matchIdx: number,
    side: 'home' | 'away',
    valStr: string
  ) => {
    const sess = liveSessionRef.current;
    if (!sess || sess.role !== 'player' || !sess.userId) return;
    const uid = String(sess.userId).trim();
    const predKey = `${uid}-${weekNum}-${matchIdx}`;
    const curRaw = predictionsDataRef.current[predKey] || '';
    const [curH, curA] = curRaw && curRaw.includes('-') ? curRaw.split('-') : ['-', '-'];

    const nextH = side === 'home' ? valStr : curH === '-' ? '0' : curH;
    const nextA = side === 'away' ? valStr : curA === '-' ? '0' : curA;

    if (nextH === '-' || nextA === '-') {
      setSavingCardKey(predKey);
      await supabase
        .from('player_predictions')
        .delete()
        .eq('user_id', uid)
        .eq('week_num', weekNum)
        .eq('match_index', matchIdx);
      setPredictionsData((prev) => {
        const next = { ...prev };
        delete next[predKey];
        return next;
      });
      setSavingCardKey(null);
      return;
    }

    const nextScore = `${nextH}-${nextA}`;
    let sameWeekCount = 0;
    for (let i = 1; i <= 24; i++) {
      if (i === matchIdx) continue;
      if (predictionsDataRef.current[`${uid}-${weekNum}-${i}`] === nextScore) { sameWeekCount++; } }  if (sameWeekCount >= 6) { alert( `⚠️ DİKKAT ${sess.name}!\nBir bültende aynı skoru (${nextScore}) en fazla 6 kez kullanabilirsiniz! (%25 Kuralı)`
      );
      return;
    }

    setPredictionsData((prev) => ({ ...prev, [predKey]: nextScore }));
    setSavingCardKey(predKey);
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
    setSavingCardKey(null);
  };

  const handleLiveCardStepScore = async (
    weekNum: number,
    matchIdx: number,
    side: 'home' | 'away',
    delta: 1 | -1
  ) => {
    const sess = liveSessionRef.current;
    if (!sess || sess.role !== 'player' || !sess.userId) return;
    const uid = String(sess.userId).trim();
    const predKey = `${uid}-${weekNum}-${matchIdx}`;
    if (isFrictionUser(uid)) {
      if (savingCardKey) return;
      setSavingCardKey(predKey);
      await new Promise((r) => setTimeout(r, 4500));
    }
    const curRaw = predictionsDataRef.current[predKey] || '';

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
      // 0-0 iken eksiye basılırsa tahmini sıfırla
      setSavingCardKey(predKey);
      await supabase
        .from('player_predictions')
        .delete()
        .eq('user_id', uid)
        .eq('week_num', weekNum)
        .eq('match_index', matchIdx);
      setPredictionsData((prev) => {
        const next = { ...prev };
        delete next[predKey];
        return next;
      });
      setSavingCardKey(null);
      return;
    } else {
      if (side === 'home') h = Math.min(15, Math.max(0, h + delta));
      else a = Math.min(15, Math.max(0, a + delta));
    }

    const nextScore = `${h}-${a}`;

    // 3 SKOR SINIRI KONTROLÜ: Aynı bültende hiçbir skor 3'ten fazla kullanılamaz!
    let sameWeekCount = 0;
    for (let i = 1; i <= 24; i++) {
      if (i === matchIdx) continue;
      if (predictionsDataRef.current[`${uid}-${weekNum}-${i}`] === nextScore) {
        sameWeekCount++;
      }
    }

    if (sameWeekCount >= 6) {
      alert(
        `⚠️ DİKKAT ${sess.name}!\nBir bültende aynı skoru (${nextScore}) en fazla 6 kez kullanabilirsiniz! (%25 Kuralı)`
      );
      return;
    }

    setPredictionsData((prev) => ({ ...prev, [predKey]: nextScore }));
    setSavingCardKey(predKey);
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
    setSavingCardKey(null);
  };

  const lastLiveGoalMsRef = useRef<number>(0);

  const triggerGoalAlert = (matchKey: string, _newScoreOpt?: string) => {
    if (isFrictionUser(liveSessionRef.current?.userId)) return;
    lastLiveGoalMsRef.current = Date.now();
    setGoalFlashes((prev) => ({ ...prev, [matchKey]: true }));
    setTimeout(() => {
      setGoalFlashes((prev) => {
        const next = { ...prev };
        delete next[matchKey];
        return next;
      });
    }, 12000);
  };

  useEffect(() => {
    const fetchDbPlayers = async () => {
      const [playersRes, officialPlayersRes] = await Promise.all([
        supabase.from('players').select('*'),
        supabase.from('etml_official_players').select('*'),
        refreshCustomClubsCache()
      ]);

      const disabledSet = new Set<string>(EXCLUDED_IDS);
      const newAccounts: Record<string, { pass: string; name: string }> = {};

      Object.keys(TEST_ACCOUNTS).forEach((k) => {
        if (!disabledSet.has(k)) newAccounts[k] = { ...TEST_ACCOUNTS[k] };
      });
      newAccounts['600060'] = { pass: '606060', name: 'METE BÜYÜKGÖL' };

      if (officialPlayersRes.data) {
        officialPlayersRes.data.forEach((op: any) => {
          const uid = String(op.user_id || '').trim();
          if (!uid) return;
          if (op.is_active === false) {
            disabledSet.add(uid);
            delete newAccounts[uid];
          } else if (!disabledSet.has(uid)) {
            if (op.full_name) {
              newAccounts[uid] = { pass: newAccounts[uid]?.pass || '', name: op.full_name };
            }
            if (op.favorite_team) {
              const rawFav = String(op.favorite_team).trim();
              const fav = isNationalTeamName(rawFav) ? '' : rawFav;
              if (fav) {
                LIVE_FAV_TEAMS[`id:${uid}`] = fav;
                const tName1 = op.full_name || '';
                const tName2 = newAccounts[uid]?.name || '';
                if (tName1) LIVE_FAV_TEAMS[normLiveKey(tName1)] = fav;
                if (tName2) LIVE_FAV_TEAMS[normLiveKey(tName2)] = fav;
              }
            }
          }
        });
      }

      if (playersRes.data) {
        playersRes.data.forEach((p: any) => {
          const pid = String(p.username || p.user_id || p.id || '').trim();
          if (pid && !disabledSet.has(pid)) {
            const pName = p.name || p.full_name || newAccounts[pid]?.name || pid;
            newAccounts[pid] = {
              pass: p.password || newAccounts[pid]?.pass || '',
              name: pName
            };
            if (p.favorite_team && !LIVE_FAV_TEAMS[`id:${pid}`]) {
              const rawFav = String(p.favorite_team).trim();
              const fav = isNationalTeamName(rawFav) ? '' : rawFav;
              if (fav) {
                LIVE_FAV_TEAMS[`id:${pid}`] = fav;
                LIVE_FAV_TEAMS[normLiveKey(pName)] = fav;
              }
            }
          }
        });
      }

      setMergedAccounts(newAccounts);
      setFavoriteTeamsMap({ ...LIVE_FAV_TEAMS });
    };

    fetchDbPlayers();

    const onCustomClubsUpdated = () => setFavoriteTeamsMap((prev) => ({ ...prev }));
    if (typeof window !== 'undefined') {
      window.addEventListener('etml-custom-clubs-updated', onCustomClubsUpdated);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('etml-custom-clubs-updated', onCustomClubsUpdated);
      }
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const getDynamicElapsed = (logInfo: any) => {
    if (!logInfo || logInfo.status !== 'LIVE' || !logInfo.updated_at || !logInfo.elapsed) {
      return logInfo?.elapsed ? `${logInfo.elapsed}'` : 'Canlı';
    }
    const parts = String(logInfo.updated_at).split(':');
    if (parts.length >= 2) {
      const upDate = new Date(now);
      upDate.setHours(parseInt(parts[0], 10), parseInt(parts[1], 10), parseInt(parts[2] || '0', 10), 0);
      let diffMs = now - upDate.getTime();
      if (diffMs < -43200000) diffMs += 86400000;
      const diffMins = Math.floor(Math.max(0, diffMs) / 60000);
      return `${parseInt(String(logInfo.elapsed), 10) + diffMins}'`;
    }
    return `${logInfo.elapsed}'`;
  };

  useEffect(() => {
    let candidateWeeksSnapshot: number[] = [];
    let trackedIdsSet = new Set<string>();
    let cachedHistoricalSplit: Record<string, { dfo: number; tff: number }> | null = null;

    const refreshOfficialKasa = async (weeksToLoad: number[]) => {
      const [summaryRes, offMatchesRes] = await Promise.all([
        supabase
          .from('etml_standings_summary')
          .select('master_sira, user_id, oyuncu_adi, dfo_puan, tff_puan, bonus_puan, master_puan, tam_isabet')
          .order('master_sira', { ascending: true }),
        weeksToLoad.length > 0
          ? supabase
              .from('etml_official_matches')
              .select('id, week_num, match_index, status, pool_type, home_score, away_score, points_awarded, winner_ids')
              .in('week_num', weeksToLoad)
              .limit(500)
          : Promise.resolve({ data: [] as any[] })
      ]);

      let rows = (summaryRes.data || []) as OfficialSummaryRow[];

      if (rows.length > 0 && !cachedHistoricalSplit) {
        let allFinMatches: any[] = [];
        let from = 0;
        const step = 1000;
        let more = true;
        while (more) {
          const { data: mChunk } = await supabase
            .from('etml_official_matches')
            .select('pool_type, winner_ids')
            .eq('status', 'FINISHED')
            .range(from, from + step - 1);
          if (mChunk && mChunk.length > 0) {
            allFinMatches = [...allFinMatches, ...mChunk];
            if (mChunk.length < step) more = false;
            else from += step;
          } else {
            more = false;
          }
        }

        const scoreSplitMap: Record<string, { dfo: number; tff: number }> = {};
        allFinMatches.forEach((m: any) => {
          (m.winner_ids || []).forEach((uid: string) => {
            if (!scoreSplitMap[uid]) scoreSplitMap[uid] = { dfo: 0, tff: 0 };
            if (m.pool_type === 'TFF') scoreSplitMap[uid].tff += 1;
            else scoreSplitMap[uid].dfo += 1;
          });
        });
        cachedHistoricalSplit = scoreSplitMap;
      }

      if (cachedHistoricalSplit) {
        const splitRef = cachedHistoricalSplit;
        rows = rows.map((r) => ({
          ...r,
          dfo_skor: splitRef[r.user_id]?.dfo || 0,
          tff_skor: splitRef[r.user_id]?.tff || 0
        }));
      }

      setOfficialSummaryRows(rows);

      if (offMatchesRes.data) {
        const offMap: Record<string, any> = {};
        offMatchesRes.data.forEach((m: any) => {
          offMap[String(m.id)] = m;
        });
        setOfficialWeekMatchesMap(offMap);
      }
    };

    const fetchInitialData = async () => {
      let { data: recentBultenData } = await supabase
        .from('matches_bulletin')
        .select('week_num, match_index, category, match_date, match_time, home_team, away_team')
        .gte('week_num', 41)
        .order('week_num', { ascending: true })
        .order('match_index', { ascending: true })
        .limit(500);

      if (!recentBultenData || recentBultenData.length === 0) {
        const fallbackRes = await supabase
          .from('matches_bulletin')
          .select('week_num, match_index, category, match_date, match_time, home_team, away_team')
          .gte('week_num', 40)
          .order('week_num', { ascending: true })
          .order('match_index', { ascending: true })
          .limit(500);
        recentBultenData = fallbackRes.data || [];
      }

      const mappedBulten = (recentBultenData || []).map((m: any) => ({
        id: Number(m.match_index),
        week_num: Number(m.week_num),
        weekLabel: `${m.week_num}. HAFTA ${m.match_index}. MAÇ`,
        category: m.category || '',
        date: String(m.match_date || '').trim(),
        time: String(m.match_time || '').trim(),
        homeTeam: m.home_team || '',
        awayTeam: m.away_team || ''
      }));

      setAllRecentBulletinMatches(mappedBulten);

      const distinctWeeks = Array.from(new Set<number>(mappedBulten.map((m) => m.week_num))).sort((a, b) => a - b);
      candidateWeeksSnapshot = distinctWeeks;

      const nowMs = Date.now();
      const predictionWeeks = distinctWeeks.filter((w) => {
        const wMatches = mappedBulten.filter((m) => m.week_num === w);
        return wMatches.some((m) => {
          const kMs = getMatchTimeMs(m.date, m.time);
          return kMs > 0 && kMs <= nowMs + 7 * 24 * 60 * 60 * 1000 && nowMs - kMs <= 7 * 24 * 60 * 60 * 1000;
        });
      });
      const targetPredWeeks = predictionWeeks.length > 0 ? predictionWeeks : distinctWeeks.slice(-3);

      const targetMatchIds = mappedBulten
        .filter((m) => targetPredWeeks.includes(m.week_num))
        .map((m) => getUniqueMatchId(m.week_num, m.id));
      trackedIdsSet = new Set(mappedBulten.map((m) => String(getUniqueMatchId(m.week_num, m.id))));

      const fetchPredictionsPromise = (async () => {
        if (targetPredWeeks.length === 0) return [];
        const perWeekChunks = await Promise.all(
          targetPredWeeks.map(async (w) => {
            let weekPreds: any[] = [];
            let from = 0;
            const step = 1000;
            let keepFetching = true;
            while (keepFetching) {
              const { data, error } = await supabase
                .from('player_predictions')
                .select('user_id, week_num, match_index, predicted_score')
                .eq('week_num', w)
                .range(from, from + step - 1);
              if (error || !data || data.length === 0) {
                keepFetching = false;
              } else {
                weekPreds = [...weekPreds, ...data];
                if (data.length < step) keepFetching = false;
                else from += step;
              }
            }
            return weekPreds;
          })
        );
        return perWeekChunks.flat();
      })();

      const [allPredictions, dbLiveMatchesRes] = await Promise.all([
        fetchPredictionsPromise,
        targetMatchIds.length > 0
          ? supabase
              .from('live_matches')
              .select('id, home_score, away_score, status, updated_at, elapsed, events')
              .in('id', targetMatchIds)
          : Promise.resolve({ data: [] as any[] }),
        refreshOfficialKasa(targetPredWeeks)
      ]);

      const pDict: Record<string, string> = {};
      allPredictions.forEach((pred: any) => {
        const uid = String(pred.user_id || '').trim();
        if (!uid || EXCLUDED_IDS.has(uid)) return;
        const cleanScore = String(pred.predicted_score || '')
          .replace(/\s+/g, '')
          .replace(':', '-');
        if (cleanScore) {
          pDict[`${uid}-${pred.week_num}-${pred.match_index}`] = cleanScore;
        }
      });
      setPredictionsData(pDict);

      const dbLiveMatches = dbLiveMatchesRes.data || [];
      const liveMap: Record<string, any> = {};
      mappedBulten.forEach((m: any) => {
        const k = String(getUniqueMatchId(m.week_num, m.id));
        kickoffLookup[k] = getMatchTimeMs(m.date, m.time);
        prevScoresRef.current[k] = '0-0';
      });
      dbLiveMatches.forEach((row: any) => {
        const key = String(row.id);
        liveMap[key] = row;
        if (row.home_score !== '-' && row.away_score !== '-' && row.home_score !== null && row.away_score !== null) {
          prevScoresRef.current[key] = `${row.home_score}-${row.away_score}`;
        } else {
          prevScoresRef.current[key] = '0-0';
        }
      });
      pollIdsSnapshot = targetMatchIds;
      setLiveMatchesData(liveMap);
      setIsWeekLoaded(true);
    };

    let pollIdsSnapshot: number[] = [];
    const kickoffLookup: Record<string, number> = {};

    const applyIncomingLiveRow = (row: any) => {
      if (!row || row.id === undefined) return;
      const key = String(row.id);
      if (trackedIdsSet.size > 0 && !trackedIdsSet.has(key)) return;

      if (row.status === 'NOT_STARTED') {
        prevScoresRef.current[key] = '0-0';
      } else {
        const isActiveOrFin = [
          'FINISHED',
          'FT',
          'AET',
          'PEN',
          'LIVE',
          '1H',
          '2H',
          'HT',
          'ET',
          'P',
          'WAITING_APPROVAL'
        ].includes(String(row.status || ''));

        if (
          isActiveOrFin &&
          row.home_score !== '-' &&
          row.away_score !== '-' &&
          row.home_score !== null &&
          row.away_score !== null &&
          row.home_score !== undefined &&
          row.away_score !== undefined
        ) {
          const newH = parseInt(String(row.home_score), 10);
          const newA = parseInt(String(row.away_score), 10);
          if (!isNaN(newH) && !isNaN(newA)) {
            const newScore = `${newH}-${newA}`;
            const prevRaw = prevScoresRef.current[key] || '0-0';
            const [pH, pA] = prevRaw.split('-').map((n) => parseInt(n, 10) || 0);
            const prevTotal = pH + pA;
            const newTotal = newH + newA;

            const kMs = kickoffLookup[key] || 0;
            const isRecentMatch = !kMs || Date.now() <= kMs + 6 * 60 * 60 * 1000;

            // Yalnızca gerçek gol artışında (1-0 dahil) sireni patlat; VAR iptalinde çalma
            if (newTotal > prevTotal && isRecentMatch) {
              triggerGoalAlert(key, newScore);
            }
            prevScoresRef.current[key] = newScore;
          }
        }
      }

      setLiveMatchesData((prev) => ({ ...prev, [key]: row }));
    };

    // Realtime soketi gecikse bile F5 gerektirmeden skoru ve sireni anında yakalayan hızlı nabız (0 API kontörü)
    const syncLatestLiveRows = async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (pollIdsSnapshot.length === 0) return;

      const nowCheck = Date.now();
      const activeIdsNow = pollIdsSnapshot.filter((numId) => {
        const kMs = kickoffLookup[String(numId)] || 0;
        return kMs > 0 && nowCheck >= kMs - 5 * 60 * 1000 && nowCheck <= kMs + 12 * 60 * 60 * 1000;
      });
      if (activeIdsNow.length === 0) return;

      const { data } = await supabase
        .from('live_matches')
        .select('id, home_score, away_score, status, updated_at, elapsed, events')
        .in('id', activeIdsNow);

      if (data && data.length > 0) {
        data.forEach((r: any) => applyIncomingLiveRow(r));
      }
    };

    fetchInitialData();

    const channel = supabase
      .channel('etml-live-card-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_matches' }, (payload: any) => {
        const row = payload.new;
        if (!row || row.id === undefined) return;
        applyIncomingLiveRow(row);

        if (['FINISHED', 'FT', 'AET', 'PEN', 'NOT_STARTED'].includes(row.status) && candidateWeeksSnapshot.length > 0) {
          refreshOfficialKasa(candidateWeeksSnapshot);
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'etml_official_matches' }, () => {
        if (candidateWeeksSnapshot.length > 0) {
          refreshOfficialKasa(candidateWeeksSnapshot);
        }
      })
      .subscribe();

    const onVisibilityWake = () => {
      if (document.visibilityState === 'visible') {
        syncLatestLiveRows();
        if (candidateWeeksSnapshot.length > 0) {
          refreshOfficialKasa(candidateWeeksSnapshot);
        }
      }
    };

    const onForceLiveSync = (ev: Event) => {
      syncLatestLiveRows();
      const customEv = ev as CustomEvent;
      if (customEv?.detail?.sealed && candidateWeeksSnapshot.length > 0) {
        refreshOfficialKasa(candidateWeeksSnapshot);
      }
    };

    const backupSyncInterval = setInterval(syncLatestLiveRows, 15000);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityWake);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('etml-force-live-sync', onForceLiveSync);
    }

    return () => {
      clearInterval(backupSyncInterval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityWake);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('etml-force-live-sync', onForceLiveSync);
      }
      supabase.removeChannel(channel);
    };
  }, []);

  const liveWindowTick = Math.floor(now / 15000);

  const {
    activeBulletinWeeks,
    availableDateTabs,
    weeklyLiveTables,
    globalLiveRanks,
    liveStandingsTable
  } = useMemo(() => {
    const todayDateStr = getTodayDateString();
    const todayZeroDate = parseDateLocal(todayDateStr);
    todayZeroDate.setHours(0, 0, 0, 0);
    const recentHistoryCutoffMs = todayZeroDate.getTime() - 48 * 60 * 60 * 1000;

    const accountIds = Object.keys(mergedAccounts).filter((id) => !EXCLUDED_IDS.has(id));
    const currentCheckMs = liveWindowTick * 15000;

    const allDistinctWeeks = Array.from(new Set<number>(allRecentBulletinMatches.map((m) => m.week_num))).sort((a, b) => a - b);

    let latestStartedWeek = allDistinctWeeks[0] || 41;
    allDistinctWeeks.forEach((w) => {
      const wMatches = allRecentBulletinMatches.filter((m) => m.week_num === w);
      const hasStarted = wMatches.some((m) => {
        const uid = String(getUniqueMatchId(w, m.id));
        const offM = officialWeekMatchesMap[uid];
        const dbM = liveMatchesData[uid];
        if (offM?.status === 'FINISHED' || (dbM && dbM.status && dbM.status !== 'NOT_STARTED')) return true;
        const kMs = getMatchTimeMs(m.date, m.time);
        return kMs > 0 && currentCheckMs >= kMs;
      });
      if (hasStarted) latestStartedWeek = w;
    });

    const openWeeks: number[] = [];
    allDistinctWeeks.forEach((w) => {
      const wMatches = allRecentBulletinMatches.filter((m) => m.week_num === w);
      if (wMatches.length === 0) return;

      const hasUnfinishedMatch = wMatches.some((m) => {
        const uid = String(getUniqueMatchId(w, m.id));
        const offM = officialWeekMatchesMap[uid];
        const dbM = liveMatchesData[uid];
        const isSettled =
          offM?.status === 'FINISHED' ||
          offM?.status === 'POSTPONED' ||
          ['FINISHED', 'FT', 'AET', 'PEN', 'POSTPONED', 'PST'].includes(dbM?.status);
        return !isSettled;
      });

      const playedRecently = wMatches.some((m) => {
        const kMs = getMatchTimeMs(m.date, m.time);
        return kMs > 0 && currentCheckMs >= kMs && currentCheckMs - kMs <= 48 * 60 * 60 * 1000;
      });

      if (hasUnfinishedMatch || w >= latestStartedWeek || playedRecently) {
        openWeeks.push(w);
      }
    });

    if (openWeeks.length === 0 && allDistinctWeeks.length > 0) {
      openWeeks.push(...allDistinctWeeks);
    }

    const activeMatchesPool = allRecentBulletinMatches.filter((m) => openWeeks.includes(m.week_num));

    const checkIsMatchActivelyLive = (m: any) => {
      const uid = String(getUniqueMatchId(m.week_num, m.id));
      const offM = officialWeekMatchesMap[uid];
      if (offM && (offM.status === 'FINISHED' || offM.status === 'POSTPONED')) return false;

      const dbM = liveMatchesData[uid];
      if (!dbM || ['FINISHED', 'FT', 'AET', 'PEN', 'POSTPONED', 'PST'].includes(dbM.status)) return false;
      if (!['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'WAITING_APPROVAL'].includes(dbM.status)) return false;
      if (dbM.home_score === undefined || dbM.home_score === null || String(dbM.home_score) === '-' || String(dbM.away_score) === '-') {
        return false;
      }

      const kickoffMs = getMatchTimeMs(m.date, m.time);
      return kickoffMs > 0 && currentCheckMs >= kickoffMs && currentCheckMs <= kickoffMs + 16 * 60 * 60 * 1000;
    };

    const checkIsMatchInPlayOrWaiting = (m: any) => {
      const uid = String(getUniqueMatchId(m.week_num, m.id));
      const offM = officialWeekMatchesMap[uid];
      if (offM && (offM.status === 'FINISHED' || offM.status === 'POSTPONED')) return false;

      const dbM = liveMatchesData[uid];
      if (dbM && ['FINISHED', 'FT', 'AET', 'PEN', 'POSTPONED', 'PST'].includes(dbM.status)) return false;
      if (dbM && ['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'WAITING_APPROVAL'].includes(dbM.status)) return true;

      const kickoffMs = getMatchTimeMs(m.date, m.time);
      return kickoffMs > 0 && currentCheckMs >= kickoffMs && currentCheckMs <= kickoffMs + 18 * 60 * 60 * 1000;
    };

    const dateGroupMap: Record<
      string,
      {
        dateStr: string;
        sortMs: number;
        label: string;
        totalCount: number;
        liveCount: number;
        inPlayCount: number;
        unfinishedCount: number;
        matches: any[];
      }
    > = {};

    activeMatchesPool.forEach((m) => {
      if (!m.date) return;
      const dObj = parseDateLocal(m.date);
      dObj.setHours(0, 0, 0, 0);
      const dMs = dObj.getTime();

      const uid = String(getUniqueMatchId(m.week_num, m.id));
      const offM = officialWeekMatchesMap[uid];
      const dbM = liveMatchesData[uid];
      const isFin =
        offM?.status === 'FINISHED' ||
        offM?.status === 'POSTPONED' ||
        ['FINISHED', 'FT', 'AET', 'PEN', 'POSTPONED', 'PST'].includes(dbM?.status);
      const isActLive = checkIsMatchActivelyLive(m);
      const isInPlay = checkIsMatchInPlayOrWaiting(m);

      if (dMs < recentHistoryCutoffMs && isFin && !isInPlay) {
        return;
      }

      if (!dateGroupMap[m.date]) {
        dateGroupMap[m.date] = {
          dateStr: m.date,
          sortMs: dMs,
          label: formatTrDateLabel(m.date),
          totalCount: 0,
          liveCount: 0,
          inPlayCount: 0,
          unfinishedCount: 0,
          matches: []
        };
      }

      dateGroupMap[m.date].totalCount += 1;
      if (!isFin) dateGroupMap[m.date].unfinishedCount += 1;
      if (isActLive) dateGroupMap[m.date].liveCount += 1;
      if (isInPlay) dateGroupMap[m.date].inPlayCount += 1;
      dateGroupMap[m.date].matches.push(m);
    });

    const sortedDateTabs = Object.values(dateGroupMap)
      .sort((a, b) => a.sortMs - b.sortMs)
      .map((grp) => ({
        ...grp,
        matches: grp.matches.sort(
          (a, b) => getMatchTimeMs(a.date, a.time) - getMatchTimeMs(b.date, b.time) || a.week_num - b.week_num || a.id - b.id
        )
      }));

    const perWeekTables: Record<number, WeekLiveBucket> = {};

    openWeeks.forEach((week) => {
      const wMatches = allRecentBulletinMatches.filter((m) => m.week_num === week);
      let finCount = 0;
      let lvCount = 0;
      let ipCount = 0;

      const wMap: Record<
        string,
        {
          id: string;
          name: string;
          kesinDfo: number;
          kesinTff: number;
          canliDfo: number;
          canliTff: number;
          kesinDfoSkor: number;
          kesinTffSkor: number;
          canliDfoSkor: number;
          canliTffSkor: number;
        }
      > = {};

      accountIds.forEach((uid) => {
        wMap[uid] = {
          id: uid,
          name: mergedAccounts[uid]?.name || uid,
          kesinDfo: 0,
          kesinTff: 0,
          canliDfo: 0,
          canliTff: 0,
          kesinDfoSkor: 0,
          kesinTffSkor: 0,
          canliDfoSkor: 0,
          canliTffSkor: 0
        };
      });

      wMatches.forEach((m) => {
        const uniqueId = String(getUniqueMatchId(week, m.id));
        const offMatch = officialWeekMatchesMap[uniqueId];
        const dbMatch = liveMatchesData[uniqueId];

        if (checkIsMatchInPlayOrWaiting(m)) ipCount += 1;

        const isOffFin = Boolean(offMatch && offMatch.status === 'FINISHED');
        const isDbFin =
          !isOffFin &&
          offMatch?.status !== 'POSTPONED' &&
          Boolean(dbMatch && ['FINISHED', 'FT', 'AET', 'PEN'].includes(dbMatch.status)) &&
          String(dbMatch?.home_score ?? '-') !== '-' &&
          String(dbMatch?.away_score ?? '-') !== '-';

        if (isOffFin) {
          finCount += 1;
          const pts = Number(offMatch.points_awarded || 0);
          const isTff = isStrictTffMatch(m.category, m.homeTeam, m.awayTeam, offMatch?.pool_type);
          (offMatch.winner_ids || []).forEach((wId: string) => {
            if (EXCLUDED_IDS.has(wId) || !wMap[wId]) return;
            if (isTff) {
              wMap[wId].kesinTff += pts;
              wMap[wId].kesinTffSkor += 1;
            } else {
              wMap[wId].kesinDfo += pts;
              wMap[wId].kesinDfoSkor += 1;
            }
          });
        } else if (isDbFin) {
          finCount += 1;
          const targetScore = `${dbMatch.home_score}-${dbMatch.away_score}`.replace(/\s+/g, '');
          const winnerIds = accountIds.filter((id) => predictionsData[`${id}-${week}-${m.id}`] === targetScore);
          const pts = calcMatchPts(winnerIds.length);
          const isTff = isStrictTffMatch(m.category, m.home_team, m.away_team, offMatch?.pool_type);
          winnerIds.forEach((wId) => {
            if (!wMap[wId]) return;
            if (isTff) {
              wMap[wId].kesinTff += pts;
              wMap[wId].kesinTffSkor += 1;
            } else {
              wMap[wId].kesinDfo += pts;
              wMap[wId].kesinDfoSkor += 1;
            }
          });
        } else if (checkIsMatchActivelyLive(m)) {
          lvCount += 1;
          const targetScore = `${dbMatch.home_score}-${dbMatch.away_score}`.replace(/\s+/g, '');
          const winnerIds = accountIds.filter((id) => predictionsData[`${id}-${week}-${m.id}`] === targetScore);
          const pts = calcMatchPts(winnerIds.length);
          const isTff = offMatch?.pool_type ? offMatch.pool_type === 'TFF' : advancedTffCheck(m.category, m.homeTeam, m.awayTeam);
          winnerIds.forEach((wId) => {
            if (!wMap[wId]) return;
            if (isTff) {
              wMap[wId].canliTff += pts;
              wMap[wId].canliTffSkor += 1;
            } else {
              wMap[wId].canliDfo += pts;
              wMap[wId].canliDfoSkor += 1;
            }
          });
        }
      });

      const wRows = Object.values(wMap).map((r) => {
        const toplamDfo = r.kesinDfo + r.canliDfo;
        const toplamTff = r.kesinTff + r.canliTff;
        const canliMaster = r.canliDfo + r.canliTff;
        const toplamMaster = toplamDfo + toplamTff;
        const toplamDfoSkor = r.kesinDfoSkor + r.canliDfoSkor;
        const toplamTffSkor = r.kesinTffSkor + r.canliTffSkor;
        const canliSkor = r.canliDfoSkor + r.canliTffSkor;
        const toplamSkor = toplamDfoSkor + toplamTffSkor;
        return {
          ...r,
          toplamDfo,
          toplamTff,
          canliMaster,
          toplamMaster,
          toplamDfoSkor,
          toplamTffSkor,
          canliSkor,
          toplamSkor
        };
      });

      perWeekTables[week] = {
        totalMatches: wMatches.length,
        finishedCount: finCount,
        liveCount: lvCount,
        inPlayCount: ipCount,
        MASTER: wRows
          .filter((r) => r.toplamMaster > 0)
          .sort((a, b) => b.toplamMaster - a.toplamMaster || b.toplamSkor - a.toplamSkor || a.name.localeCompare(b.name, 'tr'))
          .map((r, i) => ({
            id: r.id,
            name: r.name,
            rank: i + 1,
            toplamDfo: r.toplamDfo,
            toplamTff: r.toplamTff,
            toplamMaster: r.toplamMaster,
            toplamSkor: r.toplamSkor,
            canliMaster: r.canliMaster
          })),
        DFO: wRows
          .filter((r) => r.toplamDfo > 0)
          .sort((a, b) => b.toplamDfo - a.toplamDfo || b.toplamDfoSkor - a.toplamDfoSkor || a.name.localeCompare(b.name, 'tr'))
          .map((r, i) => ({ id: r.id, name: r.name, rank: i + 1, pts: r.toplamDfo, liveAdd: r.canliDfo })),
        TFF: wRows
          .filter((r) => r.toplamTff > 0)
          .sort((a, b) => b.toplamTff - a.toplamTff || b.toplamTffSkor - a.toplamTffSkor || a.name.localeCompare(b.name, 'tr'))
          .map((r, i) => ({ id: r.id, name: r.name, rank: i + 1, pts: r.toplamTff, liveAdd: r.canliTff })),
        SKOR_MASTER: wRows
          .filter((r) => r.toplamSkor > 0)
          .sort((a, b) => b.toplamSkor - a.toplamSkor || b.toplamMaster - a.toplamMaster || a.name.localeCompare(b.name, 'tr'))
          .map((r, i) => ({
            id: r.id,
            name: r.name,
            rank: i + 1,
            toplamDfoSkor: r.toplamDfoSkor,
            toplamTffSkor: r.toplamTffSkor,
            toplamSkor: r.toplamSkor,
            canliSkor: r.canliSkor
          })),
        SKOR_DFO: wRows
          .filter((r) => r.toplamDfoSkor > 0)
          .sort((a, b) => b.toplamDfoSkor - a.toplamDfoSkor || b.toplamDfo - a.toplamDfo || a.name.localeCompare(b.name, 'tr'))
          .map((r, i) => ({ id: r.id, name: r.name, rank: i + 1, pts: r.toplamDfoSkor, liveAdd: r.canliDfoSkor })),
        SKOR_TFF: wRows
          .filter((r) => r.toplamTffSkor > 0)
          .sort((a, b) => b.toplamTffSkor - a.toplamTffSkor || b.toplamTff - a.toplamTff || a.name.localeCompare(b.name, 'tr'))
          .map((r, i) => ({ id: r.id, name: r.name, rank: i + 1, pts: r.toplamTffSkor, liveAdd: r.canliTffSkor }))
      };
    });

    const baseMap: Record<
      string,
      {
        id: string;
        name: string;
        kesinDfo: number;
        kesinTff: number;
        bonus: number;
        kesinMaster: number;
        kesinDfoSkor: number;
        kesinTffSkor: number;
        kesinSkor: number;
        canliDfo: number;
        canliTff: number;
        canliMaster: number;
        canliDfoSkor: number;
        canliTffSkor: number;
        canliSkor: number;
      }
    > = {};

    officialSummaryRows.forEach((r) => {
      if (EXCLUDED_IDS.has(r.user_id)) return;
      baseMap[r.user_id] = {
        id: r.user_id,
        name: mergedAccounts[r.user_id]?.name || r.oyuncu_adi || r.user_id,
        kesinDfo: Number(r.dfo_puan || 0),
        kesinTff: Number(r.tff_puan || 0),
        bonus: Number(r.bonus_puan || 0),
        kesinMaster: Number(r.master_puan || 0),
        kesinDfoSkor: Number(r.dfo_skor || 0),
        kesinTffSkor: Number(r.tff_skor || 0),
        kesinSkor: Number(r.tam_isabet || 0),
        canliDfo: 0,
        canliTff: 0,
        canliMaster: 0,
        canliDfoSkor: 0,
        canliTffSkor: 0,
        canliSkor: 0
      };
    });

    accountIds.forEach((uid) => {
      if (!baseMap[uid]) {
        baseMap[uid] = {
          id: uid,
          name: mergedAccounts[uid]?.name || uid,
          kesinDfo: 0,
          kesinTff: 0,
          bonus: 0,
          kesinMaster: 0,
          kesinDfoSkor: 0,
          kesinTffSkor: 0,
          kesinSkor: 0,
          canliDfo: 0,
          canliTff: 0,
          canliMaster: 0,
          canliDfoSkor: 0,
          canliTffSkor: 0,
          canliSkor: 0
        };
      }
    });

    activeMatchesPool.forEach((m) => {
      const uniqueId = String(getUniqueMatchId(m.week_num, m.id));
      const offMatch = officialWeekMatchesMap[uniqueId];
      if (offMatch && (offMatch.status === 'FINISHED' || offMatch.status === 'POSTPONED')) {
        return;
      }

      const dbMatch = liveMatchesData[uniqueId];
      const isDbFinNotSynced =
        Boolean(dbMatch && ['FINISHED', 'FT', 'AET', 'PEN'].includes(dbMatch.status)) &&
        String(dbMatch?.home_score ?? '-') !== '-' &&
        String(dbMatch?.away_score ?? '-') !== '-';

      if (isDbFinNotSynced) {
        const targetScore = `${dbMatch.home_score}-${dbMatch.away_score}`.replace(/\s+/g, '');
        const winnerIds = accountIds.filter((id) => predictionsData[`${id}-${m.week_num}-${m.id}`] === targetScore);
        const pts = calcMatchPts(winnerIds.length);
        const isTff = offMatch?.pool_type ? offMatch.pool_type === 'TFF' : advancedTffCheck(m.category, m.homeTeam, m.awayTeam);
        winnerIds.forEach((wId) => {
          if (!baseMap[wId]) return;
          if (isTff) {
            baseMap[wId].kesinTff += pts;
            baseMap[wId].kesinTffSkor += 1;
          } else {
            baseMap[wId].kesinDfo += pts;
            baseMap[wId].kesinDfoSkor += 1;
          }
          baseMap[wId].kesinMaster += pts;
          baseMap[wId].kesinSkor += 1;
        });
      } else if (checkIsMatchActivelyLive(m)) {
        const targetScore = `${dbMatch.home_score}-${dbMatch.away_score}`.replace(/\s+/g, '');
        const winnerIds = accountIds.filter((id) => predictionsData[`${id}-${m.week_num}-${m.id}`] === targetScore);
        const pts = calcMatchPts(winnerIds.length);
        const isTff = offMatch?.pool_type ? offMatch.pool_type === 'TFF' : advancedTffCheck(m.category, m.homeTeam, m.awayTeam);

        winnerIds.forEach((wId) => {
          if (!baseMap[wId]) return;
          if (isTff) {
            baseMap[wId].canliTff += pts;
            baseMap[wId].canliTffSkor += 1;
          } else {
            baseMap[wId].canliDfo += pts;
            baseMap[wId].canliDfoSkor += 1;
          }
          baseMap[wId].canliMaster += pts;
          baseMap[wId].canliSkor += 1;
        });
      }
    });

    const baseList = Object.values(baseMap);

    const kesinMasterRankMap: Record<string, number> = {};
    [...baseList]
      .sort((a, b) => b.kesinMaster - a.kesinMaster || b.kesinSkor - a.kesinSkor || a.name.localeCompare(b.name, 'tr'))
      .forEach((r, i) => {
        kesinMasterRankMap[r.id] = i + 1;
      });

    const kesinDfoRankMap: Record<string, number> = {};
    [...baseList]
      .sort((a, b) => b.kesinDfo - a.kesinDfo || b.kesinDfoSkor - a.kesinDfoSkor || a.name.localeCompare(b.name, 'tr'))
      .forEach((r, i) => {
        kesinDfoRankMap[r.id] = i + 1;
      });

    const kesinTffRankMap: Record<string, number> = {};
    [...baseList]
      .sort((a, b) => b.kesinTff - a.kesinTff || b.kesinTffSkor - a.kesinTffSkor || a.name.localeCompare(b.name, 'tr'))
      .forEach((r, i) => {
        kesinTffRankMap[r.id] = i + 1;
      });

    const kesinSkorRankMap: Record<string, number> = {};
    [...baseList]
      .sort((a, b) => b.kesinSkor - a.kesinSkor || b.kesinMaster - a.kesinMaster || a.name.localeCompare(b.name, 'tr'))
      .forEach((r, i) => {
        kesinSkorRankMap[r.id] = i + 1;
      });

    const kesinDfoSkorRankMap: Record<string, number> = {};
    [...baseList]
      .sort((a, b) => b.kesinDfoSkor - a.kesinDfoSkor || b.kesinDfo - a.kesinDfo || a.name.localeCompare(b.name, 'tr'))
      .forEach((r, i) => {
        kesinDfoSkorRankMap[r.id] = i + 1;
      });

    const kesinTffSkorRankMap: Record<string, number> = {};
    [...baseList]
      .sort((a, b) => b.kesinTffSkor - a.kesinTffSkor || b.kesinTff - a.kesinTff || a.name.localeCompare(b.name, 'tr'))
      .forEach((r, i) => {
        kesinTffSkorRankMap[r.id] = i + 1;
      });

    const combinedList = baseList.map((row) => ({
      ...row,
      kesinSira: kesinMasterRankMap[row.id] || 99,
      toplamDfo: row.kesinDfo + row.canliDfo,
      toplamTff: row.kesinTff + row.canliTff,
      toplamMaster: row.kesinMaster + row.canliMaster,
      toplamDfoSkor: row.kesinDfoSkor + row.canliDfoSkor,
      toplamTffSkor: row.kesinTffSkor + row.canliTffSkor,
      toplamSkor: row.kesinSkor + row.canliSkor
    }));

    const sortedMaster = [...combinedList]
      .sort((a, b) => b.toplamMaster - a.toplamMaster || b.toplamSkor - a.toplamSkor || a.name.localeCompare(b.name, 'tr'))
      .map((r, i) => ({ ...r, rankMaster: i + 1 }));

    const sortedDfo = [...combinedList]
      .sort((a, b) => b.toplamDfo - a.toplamDfo || b.toplamDfoSkor - a.toplamDfoSkor || a.name.localeCompare(b.name, 'tr'))
      .map((r, i) => ({
        id: r.id,
        name: r.name,
        pts: r.toplamDfo,
        liveAdd: r.canliDfo,
        rank: i + 1,
        prevRank: kesinDfoRankMap[r.id] || i + 1
      }));

    const sortedTff = [...combinedList]
      .sort((a, b) => b.toplamTff - a.toplamTff || b.toplamTffSkor - a.toplamTffSkor || a.name.localeCompare(b.name, 'tr'))
      .map((r, i) => ({
        id: r.id,
        name: r.name,
        pts: r.toplamTff,
        liveAdd: r.canliTff,
        rank: i + 1,
        prevRank: kesinTffRankMap[r.id] || i + 1
      }));

    const sortedSkorMaster = [...combinedList]
      .sort((a, b) => b.toplamSkor - a.toplamSkor || b.toplamMaster - a.toplamMaster || a.name.localeCompare(b.name, 'tr'))
      .map((r, i) => ({ ...r, rankSkor: i + 1, prevSkorRank: kesinSkorRankMap[r.id] || i + 1 }));

    const sortedSkorDfo = [...combinedList]
      .sort((a, b) => b.toplamDfoSkor - a.toplamDfoSkor || b.toplamDfo - a.toplamDfo || a.name.localeCompare(b.name, 'tr'))
      .map((r, i) => ({
        id: r.id,
        name: r.name,
        pts: r.toplamDfoSkor,
        liveAdd: r.canliDfoSkor,
        rank: i + 1,
        prevRank: kesinDfoSkorRankMap[r.id] || i + 1
      }));

    const sortedSkorTff = [...combinedList]
      .sort((a, b) => b.toplamTffSkor - a.toplamTffSkor || b.toplamTff - a.toplamTff || a.name.localeCompare(b.name, 'tr'))
      .map((r, i) => ({
        id: r.id,
        name: r.name,
        pts: r.toplamTffSkor,
        liveAdd: r.canliTffSkor,
        rank: i + 1,
        prevRank: kesinTffSkorRankMap[r.id] || i + 1
      }));

    return {
      activeBulletinWeeks: openWeeks,
      availableDateTabs: sortedDateTabs,
      weeklyLiveTables: perWeekTables,
      globalLiveRanks: {
        MASTER: sortedMaster.map((r) => ({ id: r.id, name: r.name, pts: r.toplamMaster, rank: r.rankMaster })),
        DFO: sortedDfo,
        TFF: sortedTff,
        SKOR: sortedSkorMaster.map((r) => ({ id: r.id, name: r.name, pts: r.toplamSkor, rank: r.rankSkor }))
      },
      liveStandingsTable: {
        MASTER: sortedMaster,
        DFO: sortedDfo,
        TFF: sortedTff,
        SKOR_MASTER: sortedSkorMaster,
        SKOR_DFO: sortedSkorDfo,
        SKOR_TFF: sortedSkorTff
      }
    };
  }, [allRecentBulletinMatches, liveMatchesData, officialWeekMatchesMap, officialSummaryRows, predictionsData, mergedAccounts, liveWindowTick]);

  const effectiveMatchDate = useMemo(() => {
    if (selectedMatchDate && availableDateTabs.some((t) => t.dateStr === selectedMatchDate)) {
      return selectedMatchDate;
    }
    const inPlayTab = availableDateTabs.find((t) => t.inPlayCount > 0 || t.liveCount > 0);
    if (inPlayTab) return inPlayTab.dateStr;

    const todayStr = getTodayDateString();
    const todayTab = availableDateTabs.find((t) => t.dateStr === todayStr);
    if (todayTab) return todayTab.dateStr;

    const todayZero = parseDateLocal(todayStr);
    todayZero.setHours(0, 0, 0, 0);
    const nextUpcoming = availableDateTabs.find((t) => t.sortMs >= todayZero.getTime());
    if (nextUpcoming) return nextUpcoming.dateStr;

    return availableDateTabs[availableDateTabs.length - 1]?.dateStr || todayStr;
  }, [selectedMatchDate, availableDateTabs]);

  const currentDayTabObj = useMemo(() => {
    return availableDateTabs.find((t) => t.dateStr === effectiveMatchDate) || null;
  }, [availableDateTabs, effectiveMatchDate]);

  const selectedDayMatches = currentDayTabObj ? currentDayTabObj.matches : [];
  const selectedDayLabel = currentDayTabObj ? currentDayTabObj.label : formatTrDateLabel(effectiveMatchDate);
  const isSelectedDayToday = effectiveMatchDate === getTodayDateString();

  const effectiveBulletinWeek = useMemo(() => {
    if (selectedBulletinWeek && activeBulletinWeeks.includes(selectedBulletinWeek)) {
      return selectedBulletinWeek;
    }
    const weekInPlay = activeBulletinWeeks.find(
      (w) => (weeklyLiveTables[w]?.liveCount || 0) > 0 || (weeklyLiveTables[w]?.inPlayCount || 0) > 0
    );
    if (weekInPlay) return weekInPlay;

    const latestScoredWeek = [...activeBulletinWeeks].reverse().find((w) => (weeklyLiveTables[w]?.finishedCount || 0) > 0);
    return latestScoredWeek || activeBulletinWeeks[0] || 41;
  }, [selectedBulletinWeek, activeBulletinWeeks, weeklyLiveTables]);

  const currentWeekBucket = weeklyLiveTables[effectiveBulletinWeek];
  const totalActiveLiveMatches = activeBulletinWeeks.reduce((acc, w) => acc + (weeklyLiveTables[w]?.liveCount || 0), 0);
  const prevSoloOverallRef = useRef<{ id: string; name: string } | null | undefined>(undefined);
  const prevSoloWeekRef = useRef<{ week: number; leader: { id: string; name: string } | null } | undefined>(undefined);

  useEffect(() => {
    if (!isWeekLoaded) return;

    const mList = liveStandingsTable.MASTER;
    const curOverallSolo =
      mList.length >= 2 && mList[0].toplamMaster > mList[1].toplamMaster
        ? { id: mList[0].id, name: mList[0].name }
        : mList.length === 1 && mList[0].toplamMaster > 0
        ? { id: mList[0].id, name: mList[0].name }
        : null;

    const wList = currentWeekBucket?.MASTER || [];
    const curWeekSolo =
      wList.length >= 2 && wList[0].toplamMaster > wList[1].toplamMaster
        ? { id: wList[0].id, name: wList[0].name }
        : wList.length === 1 && wList[0].toplamMaster > 0
        ? { id: wList[0].id, name: wList[0].name }
        : null;

    const goalJustHappened = Date.now() - lastLiveGoalMsRef.current < 10000;

    if (
      prevSoloOverallRef.current &&
      goalJustHappened &&
      curOverallSolo?.id !== prevSoloOverallRef.current.id
    ) {
      window.dispatchEvent(
        new CustomEvent('etml-leader-dethroned', {
          detail: {
            userId: prevSoloOverallRef.current.id,
            userName: prevSoloOverallRef.current.name,
            scopeLabel: 'GENEL MASTER LİDERLİĞİ EL DEĞİŞTİRDİ!'
          }
        })
      );
    } else if (
      prevSoloWeekRef.current &&
      prevSoloWeekRef.current.week === effectiveBulletinWeek &&
      prevSoloWeekRef.current.leader &&
      goalJustHappened &&
      curWeekSolo?.id !== prevSoloWeekRef.current.leader.id
    ) {
      window.dispatchEvent(
        new CustomEvent('etml-leader-dethroned', {
          detail: {
            userId: prevSoloWeekRef.current.leader.id,
            userName: prevSoloWeekRef.current.leader.name,
            scopeLabel: `${effectiveBulletinWeek}. HAFTA TEK BAŞINA LİDERLİĞİ GİTTİ!`
          }
        })
      );
    }

    prevSoloOverallRef.current = curOverallSolo;
    prevSoloWeekRef.current = { week: effectiveBulletinWeek, leader: curWeekSolo };
  }, [isWeekLoaded, liveStandingsTable, currentWeekBucket, effectiveBulletinWeek]);

  // SADECE ŞAMPİYONLAR LİGİ GÜNÜ: YARIŞMACI BAŞINA GÜNDE 1 İNTRO HAKKI + O GÜNE ÖZEL ARKA PLAN TEMASI
  const [showUclIntroOverlay, setShowUclIntroOverlay] = useState<boolean>(false);
  const [isUclIntroMuted, setIsUclIntroMuted] = useState<boolean>(false);
  const [uclVideoMissingOnLocal, setUclVideoMissingOnLocal] = useState<boolean>(false);
  const uclIntroVideoRef = useRef<HTMLVideoElement | null>(null);
  const uclAutoTriggeredRef = useRef<boolean>(false);
  const isLocalhostUclTest = false;

  const toCanonicalDayKey = (rawDate: string) => {
    const clean = String(rawDate || '').trim();
    const parts = clean.split(/[./-]/).map((x) => parseInt(x, 10));
    if (parts.length === 3 && parts.every((n) => !isNaN(n))) {
      // YYYY-MM-DD veya DD.MM.YYYY fark etmeksizin standart GG-AA-YYYY üretir
      if (parts[0] > 1900) {
        return `${String(parts[2]).padStart(2, '0')}-${String(parts[1]).padStart(2, '0')}-${parts[0]}`;
      }
      return `${String(parts[0]).padStart(2, '0')}-${String(parts[1]).padStart(2, '0')}-${parts[2]}`;
    }
    return clean;
  };

  const isSameCalendarDay = (d1: string, d2: string) => {
    const k1 = toCanonicalDayKey(d1);
    const k2 = toCanonicalDayKey(d2);
    return Boolean(k1 && k2 && k1 === k2);
  };

  const todayDateForUcl = getTodayDateString();
  const canonicalTodayKey = toCanonicalDayKey(todayDateForUcl);

  // Bültende TAM BUGÜN (Salı veya Çarşamba) Şampiyonlar Ligi maçı var mı?
  const isRealUclToday = useMemo(() => {
    return allRecentBulletinMatches.some((m) => {
      if (!isSameCalendarDay(m.date, todayDateForUcl)) return false;
      const c = normLiveKey(String(m.category || ''));
      return c.includes('SAMPIYONLAR') || c.includes('CHAMPIONS') || c === 'UCL';
    });
  }, [allRecentBulletinMatches, todayDateForUcl]);

  const isSelectedTabUclDay = useMemo(() => {
    return selectedDayMatches.some((m) => {
      const c = normLiveKey(String(m.category || ''));
      return c.includes('SAMPIYONLAR') || c.includes('CHAMPIONS') || c === 'UCL';
    });
  }, [selectedDayMatches]);

  // Arka plan teması yalnızca gerçek Şampiyonlar Ligi günü geldiğinde o güne ait olarak çalışır (erken açılmaz, gün boyu kalır)
  const isUclThemeActive = isRealUclToday && (isSelectedDayToday || isSelectedTabUclDay);

  useEffect(() => {
    if (!isWeekLoaded || uclAutoTriggeredRef.current) return;
    if (!isRealUclToday) return;
    if (typeof window === 'undefined') return;

    const activeSess = livePortalSession || readPortalSession();
    const playerKey =
      activeSess?.role === 'player' && activeSess.userId
        ? String(activeSess.userId).trim()
        : 'guest';

    // Her yarışmacının o gün (Salı 1 hak, Çarşamba 1 hak) sadece 1 kere video izleme hakkı vardır
    const playerDailyQuotaKey = `etml_ucl_daily_once_${canonicalTodayKey}_${playerKey}`;
    if (localStorage.getItem(playerDailyQuotaKey)) {
      uclAutoTriggeredRef.current = true;
      return;
    }

    uclAutoTriggeredRef.current = true;
    try {
      localStorage.setItem(playerDailyQuotaKey, '1');
    } catch {}

    setUclVideoMissingOnLocal(false);
    setIsUclIntroMuted(false);
    setShowUclIntroOverlay(true);
  }, [isWeekLoaded, isRealUclToday, canonicalTodayKey, livePortalSession]);

  useEffect(() => {
    if (!showUclIntroOverlay) return;
    const timer = setTimeout(() => {
      const v = uclIntroVideoRef.current;
      if (!v) return;
      v.muted = false;
      v.play().catch(() => {
        v.muted = true;
        setIsUclIntroMuted(true);
        v.play().catch(() => {});
      });
    }, 50);
    return () => clearTimeout(timer);
  }, [showUclIntroOverlay]);

  const handleLiveUltraFetch = async () => {
    const activeUid = String(readPortalSession()?.userId || '').trim();
    if (!canTriggerLiveApi(activeUid)) {
      return;
    }
    setIsManualFetching(true);
    try {
      const todayStr = getTodayDateString();
      const targetFetchDate =
        effectiveMatchDate && allRecentBulletinMatches.some((m: any) => m.date === effectiveMatchDate)
          ? effectiveMatchDate
          : todayStr;

      const dayBulletinMatches = allRecentBulletinMatches.filter((m: any) => m.date === targetFetchDate);

      if (dayBulletinMatches.length === 0) {
        alert(`⚠️ Bültende ${targetFetchDate} tarihinde oynanacak maç bulunamadı! Kontör harcanmadı.`);
        setIsManualFetching(false);
        return;
      }

      // 1) Ortak 90 saniye bekleme kilidi (farklı cihazlardan peş peşe basılmasını engeller)
      const nowMs = Date.now();
      const localLastMs = Number(localStorage.getItem('etml_ultra_last_fetch_ms') || '0');
      let latestRadarAgeSec = 9999;

      dayBulletinMatches.forEach((m: any) => {
        const uid = String(getUniqueMatchId(m.week_num, m.id));
        const row = liveMatchesData[uid];
        if (row?.updated_by === 'MASTER_RADAR' && row?.updated_at) {
          const p = String(row.updated_at).split(':');
          if (p.length >= 2) {
            const d = new Date();
            d.setHours(parseInt(p[0], 10), parseInt(p[1], 10), parseInt(p[2] || '0', 10), 0);
            const diffSec = Math.floor((nowMs - d.getTime()) / 1000);
            if (diffSec >= 0 && diffSec < latestRadarAgeSec) latestRadarAgeSec = diffSec;
          }
        }
      });

      const localAgeSec = Math.floor((nowMs - localLastMs) / 1000);
      const minAgeSec = Math.min(latestRadarAgeSec, localAgeSec >= 0 ? localAgeSec : 9999);
      if (minAgeSec < 30) {
        alert(`⏱ Uydu ${minAgeSec} sn önce zaten çekildi! Kontörünüzü korumak için ${30 - minAgeSec} sn sonra tekrar deneyin.`);
        setIsManualFetching(false);
        return;
      }

      // 2) Henüz başlamış bitmemiş maç yoksa boşuna kontör yakmamak için sor
      const hasStartedUnfinished = dayBulletinMatches.some((m: any) => {
        const uid = String(getUniqueMatchId(m.week_num, m.id));
        if (officialWeekMatchesMap[uid]?.status === 'FINISHED' || liveMatchesData[uid]?.status === 'FINISHED') {
          return false;
        }
        const kMs = getMatchTimeMs(m.date, m.time);
        return kMs > 0 && nowMs >= kMs - 5 * 60 * 1000;
      });

      if (!hasStartedUnfinished) {
        const ok = window.confirm(
          `⚠️ ${targetFetchDate} bülteninde henüz başlamış (veya başlamasına 5 dk kalmış) bitmemiş maç görünmüyor!\n\nYine de 1 API kontörü harcamak istiyor musunuz?`
        );
        if (!ok) {
          setIsManualFetching(false);
          return;
        }
      }

      let formattedDate = targetFetchDate;
      if (formattedDate.includes('.')) {
        const parts = formattedDate.split('.');
        formattedDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
      }

      localStorage.setItem('etml_ultra_last_fetch_ms', String(nowMs));

      const res = await fetch(`https://v3.football.api-sports.io/fixtures?date=${formattedDate}`, {
        headers: {
          'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
          'x-rapidapi-host': 'v3.football.api-sports.io'
        }
      });

      const hdrRem = res.headers.get('x-ratelimit-requests-remaining');
      if (hdrRem !== null) setApiLimitRemaining(hdrRem);

      const data = await res.json();

      if (data.errors && Object.keys(data.errors).length > 0) {
        if (String(JSON.stringify(data.errors)).toLowerCase().includes('limit')) {
          setApiLimitRemaining(0);
        }
        alert('❌ API UYARISI: ' + JSON.stringify(data.errors));
        setIsManualFetching(false);
        return;
      }

      if (!data.response || data.response.length === 0) {
        alert(`⚠️ Uydu ${targetFetchDate} tarihi için boş yanıt verdi.`);
        setIsManualFetching(false);
        return;
      }

      const allFixtures = data.response;
      const nowTime = new Date();
      const timeString = `${String(nowTime.getHours()).padStart(2, '0')}:${String(nowTime.getMinutes()).padStart(2, '0')}:${String(nowTime.getSeconds()).padStart(2, '0')}`;

      const targetWeeks = Array.from(new Set(dayBulletinMatches.map((m: any) => m.week_num)));
      const { data: dbBulletinWithApi } = await supabase
        .from('matches_bulletin')
        .select('week_num, match_index, home_team, away_team, api_match_id')
        .in('week_num', targetWeeks);

      const apiIdLookup: Record<string, any> = {};
      (dbBulletinWithApi || []).forEach((b: any) => {
        apiIdLookup[`${b.week_num}-${b.match_index}`] = b.api_match_id;
      });

      const idsToFetch = dayBulletinMatches.map((m: any) => getUniqueMatchId(m.week_num, m.id));
      const { data: latestLiveDb } = await supabase.from('live_matches').select('id, status').in('id', idsToFetch);
      const dbStatusMap: Record<string, string> = {};
      (latestLiveDb || []).forEach((l: any) => {
        dbStatusMap[String(l.id)] = l.status;
      });

      const updates: any[] = [];
      const bulletinUpdates: any[] = [];

      for (const bMac of dayBulletinMatches) {
        const uniqueId = getUniqueMatchId(bMac.week_num, bMac.id);
        const uidStr = String(uniqueId);

        if (dbStatusMap[uidStr] === 'FINISHED' || officialWeekMatchesMap[uidStr]?.status === 'FINISHED') {
          continue;
        }

        let fixtureId = apiIdLookup[`${bMac.week_num}-${bMac.id}`];
        let fix = null;

        if (fixtureId && !String(fixtureId).startsWith('manuel-')) {
          fix = allFixtures.find((f: any) => f.fixture.id == fixtureId);
        } else {
          const hClean = sanitizeStr(bMac.homeTeam);
          const aClean = sanitizeStr(bMac.awayTeam);
          fix = allFixtures.find((f: any) => {
            const apiHome = sanitizeStr(f.teams.home.name);
            const apiAway = sanitizeStr(f.teams.away.name);
            const homeOk = apiHome === hClean || apiHome.includes(hClean) || hClean.includes(apiHome);
            const awayOk = apiAway === aClean || apiAway.includes(aClean) || aClean.includes(apiAway);
            return homeOk && awayOk;
          });

          if (fix) {
            fixtureId = fix.fixture.id;
            bulletinUpdates.push({
              week_num: bMac.week_num,
              match_index: bMac.id,
              api_match_id: fixtureId
            });
          }
        }

        if (fix) {
          const homeScore = fix.goals.home !== null ? String(fix.goals.home) : '-';
          const awayScore = fix.goals.away !== null ? String(fix.goals.away) : '-';
          let status = fix.fixture.status.short;

          if (['1H', '2H', 'ET', 'P', 'LIVE'].includes(status)) status = 'LIVE';
          else if (status === 'HT') status = 'HT';
          else if (['FT', 'AET', 'PEN', 'FINISHED'].includes(status)) status = 'WAITING_APPROVAL';

          updates.push({
            id: uniqueId,
            api_match_id: fixtureId,
            home_score: homeScore,
            away_score: awayScore,
            status,
            updated_by: 'MASTER_RADAR',
            updated_at: timeString,
            events: JSON.stringify(
              (fix.events || []).map((ev: any) => ({
                type: ev.type,
                detail: ev.detail,
                time: { elapsed: ev.time?.elapsed },
                team: { id: ev.team?.id, name: ev.team?.name },
                player: { name: ev.player?.name },
                assist: ev.assist?.name ? { name: ev.assist.name } : undefined
              }))
            ),
            elapsed: fix.fixture.status.elapsed
          });
        }
      }

      for (const bu of bulletinUpdates) {
        await supabase
          .from('matches_bulletin')
          .update({ api_match_id: bu.api_match_id })
          .eq('week_num', bu.week_num)
          .eq('match_index', bu.match_index);
      }

      if (updates.length > 0) {
        const { error } = await supabase.from('live_matches').upsert(updates, { onConflict: 'id' });
        if (error) {
          alert('❌ Güncelleme hatası: ' + error.message);
        } else {
          const nextMap: Record<string, any> = {};
          updates.forEach((u) => {
            nextMap[String(u.id)] = u;
          });
          setLiveMatchesData((prev) => ({ ...prev, ...nextMap }));
          setTimeout(() => checkMasterApiLimit(), 1200);
          alert(`✅ Ultra Ateşleme Başarılı! (${targetFetchDate}) ${updates.length} maç anında canlı ekrana işlendi.`);
        }
      } else {
        setTimeout(() => checkMasterApiLimit(), 1200);
        alert(`⚠️ Uydu tarandı ancak ${targetFetchDate} için güncellenecek aktif/bitmemiş maç bulunamadı.`);
      }
    } catch (e: any) {
      alert('❌ Uydu bağlantı hatası: ' + (e?.message || ''));
    } finally {
      setIsManualFetching(false);
    }
  };

  const toggleEvents = (uniqueId: string) => setOpenEventsMap((prev) => ({ ...prev, [uniqueId]: !prev[uniqueId] }));
  const toggleWinners = (uniqueId: string) => setOpenWinnersMap((prev) => ({ ...prev, [uniqueId]: !prev[uniqueId] }));
  const togglePossible = (uniqueId: string) => setOpenPossibleMap((prev) => ({ ...prev, [uniqueId]: !prev[uniqueId] }));
  const toggleEliminated = (uniqueId: string) => setOpenEliminatedMap((prev) => ({ ...prev, [uniqueId]: !prev[uniqueId] }));
  const toggleMatchExpansion = (uniqueId: string) => setExpandedMatches((prev) => ({ ...prev, [uniqueId]: !prev[uniqueId] }));
  const togglePlayerRank = (uniqueKey: string) => setOpenPlayerRanks((prev) => ({ ...prev, [uniqueKey]: !prev[uniqueKey] }));

  if (!isWeekLoaded) {
    return (
      <div className="w-full max-w-6xl mx-auto mb-8 flex justify-center py-10">
        <span className="text-sky-300 text-sm font-bold animate-pulse tracking-widest">📡 Radar Ayarlanıyor...</span>
      </div>
    );
  }

  const isCardActivelyPlayingNow = (match: any) => {
    const uniqueId = String(getUniqueMatchId(match.week_num, match.id));
    const dbMatch = liveMatchesData[uniqueId] || {};
    const offMatch = officialWeekMatchesMap[uniqueId];
    if (offMatch?.status === 'FINISHED' || offMatch?.status === 'POSTPONED') return false;
    if (['FINISHED', 'FT', 'AET', 'PEN', 'POSTPONED', 'PST'].includes(dbMatch.status)) return false;
    if (['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'WAITING_APPROVAL'].includes(dbMatch.status)) return true;
    const matchTimeMs = getMatchTimeMs(match.date, match.time);
    return matchTimeMs > 0 && now >= matchTimeMs && now < matchTimeMs + 8 * 60 * 60 * 1000;
  };

  const activeMatches = selectedDayMatches.filter((match) => {
    const uniqueId = String(getUniqueMatchId(match.week_num, match.id));
    const dbMatch = liveMatchesData[uniqueId] || {};
    const offMatch = officialWeekMatchesMap[uniqueId];
    return offMatch?.status !== 'FINISHED' && !['FINISHED', 'FT', 'AET', 'PEN'].includes(dbMatch.status);
  });

  const currentlyPlayingMatches = activeMatches.filter((match) => isCardActivelyPlayingNow(match));
  const displayedActiveMatches = onlyLiveCardsFilter ? currentlyPlayingMatches : activeMatches;

  const finishedMatches = selectedDayMatches.filter((match) => {
    const uniqueId = String(getUniqueMatchId(match.week_num, match.id));
    const dbMatch = liveMatchesData[uniqueId] || {};
    const offMatch = officialWeekMatchesMap[uniqueId];
    return offMatch?.status === 'FINISHED' || ['FINISHED', 'FT', 'AET', 'PEN'].includes(dbMatch.status);
  });

  const renderMatchCard = (match: any, isFinishedGroup: boolean = false) => {
    const homeTeamUpper = match.homeTeam?.toUpperCase() || match.home_team?.toUpperCase();
    const awayTeamUpper = match.awayTeam?.toUpperCase() || match.away_team?.toUpperCase();

    const uniqueId = String(getUniqueMatchId(match.week_num, match.id));
    const isEventsOpen = Boolean(openEventsMap[uniqueId]);
    const isWinnersOpen = openWinnersMap[uniqueId] !== false;
    const isPossibleOpen = openPossibleMap[uniqueId] || false;
    const isEliminatedOpen = openEliminatedMap[uniqueId] || false;
    const isExpanded = expandedMatches[uniqueId] !== undefined ? expandedMatches[uniqueId] : isFinishedGroup;

    const dbMatch = liveMatchesData[uniqueId] || {};
    const offMatch = officialWeekMatchesMap[uniqueId];
    const isGoalFlashing = goalFlashes[uniqueId];

    let safeEvents: any[] = [];
    if (Array.isArray(dbMatch.events)) {
      safeEvents = dbMatch.events;
    } else if (typeof dbMatch.events === 'string') {
      try {
        const parsed = JSON.parse(dbMatch.events);
        safeEvents = Array.isArray(parsed) ? parsed : [];
      } catch {
        safeEvents = [];
      }
    }

    let matchStatus = dbMatch.status || 'NOT_STARTED';
    let homeScore = dbMatch.home_score ?? '-';
    let awayScore = dbMatch.away_score ?? '-';

    const matchTimeMs = getMatchTimeMs(match.date, match.time);
    const liveDurationMs = 8 * 60 * 60 * 1000;
    if (!['FINISHED', 'FT', 'AET', 'PEN', 'HT', '1H', '2H', 'ET', 'P', 'WAITING_APPROVAL', 'POSTPONED', 'PST'].includes(matchStatus)) {
      if (matchStatus === 'NOT_STARTED' || matchStatus === 'NS' || matchStatus === 'TBD') {
        if (now >= matchTimeMs && now < matchTimeMs + liveDurationMs) {
          matchStatus = 'LIVE';
        } else if (now >= matchTimeMs + liveDurationMs) {
          matchStatus = 'WAITING_APPROVAL';
        }
      }
    }

    const isFinishedStatus = offMatch?.status === 'FINISHED' || ['FINISHED', 'FT', 'AET', 'PEN'].includes(matchStatus);
    const isLiveStatus = !isFinishedStatus && ['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'WAITING_APPROVAL'].includes(matchStatus);
    const isHT = !isFinishedStatus && matchStatus === 'HT';
    const isWaitingApproval = !isFinishedStatus && matchStatus === 'WAITING_APPROVAL';

    if (isFinishedStatus && offMatch?.status === 'FINISHED' && (homeScore === '-' || awayScore === '-')) {
      homeScore = offMatch.home_score ?? '0';
      awayScore = offMatch.away_score ?? '0';
    } else if (isLiveStatus || isFinishedStatus || isHT || isWaitingApproval) {
      if (homeScore === '-') homeScore = '0';
      if (awayScore === '-') awayScore = '0';
    }

    const rawElapsed = dbMatch.elapsed;
    const safeElapsed = typeof rawElapsed === 'object' && rawElapsed !== null ? rawElapsed.elapsed : rawElapsed;

    const systemTimeEvent = safeEvents.find((e: any) => e.type === 'SystemTime');
    const safeExtra = systemTimeEvent ? systemTimeEvent.detail : null;

    let displayMinute = '';
    if (isLiveStatus && !isWaitingApproval) {
      displayMinute = getDynamicElapsed(dbMatch);
    } else if (safeElapsed !== null && safeElapsed !== undefined && safeElapsed !== '') {
      if (safeExtra) displayMinute = `${safeElapsed}+${safeExtra}'`;
      else displayMinute = `${safeElapsed}'`;
    } else {
      displayMinute = `1'`;
    }

    const isChampionsLeague =
      match.category.toUpperCase().includes('ŞAMPİYONLAR') ||
      match.category.toUpperCase().includes('CHAMPIONS');

    const isTffMatch = offMatch?.pool_type
      ? offMatch.pool_type === 'TFF'
      : advancedTffCheck(match.category, homeTeamUpper, awayTeamUpper);

    const themeCategory =
      isTffMatch && !match.category.toUpperCase().includes('TÜRKİYE') && !match.category.toUpperCase().includes('TFF')
        ? `TÜRKİYE ${match.category}`
        : match.category;

    const theme = getEliteTheme(themeCategory, homeTeamUpper, awayTeamUpper);

    const hName = sanitizeStr(homeTeamUpper);
    const aName = sanitizeStr(awayTeamUpper);

    let homeTeamId: number | null = null;
    let awayTeamId: number | null = null;

    safeEvents.forEach((e: any) => {
      if (e.team && e.team.id) {
        const eName = sanitizeStr(e.team.name);
        if (eName === hName || hName.includes(eName) || eName.includes(hName)) {
          homeTeamId = e.team.id;
        } else if (eName === aName || aName.includes(eName) || eName.includes(aName)) {
          awayTeamId = e.team.id;
        }
      }
    });

    if (homeTeamId && !awayTeamId) {
      const otherEvent = safeEvents.find((e: any) => e.team?.id && e.team.id !== homeTeamId);
      if (otherEvent) awayTeamId = otherEvent.team.id;
    } else if (awayTeamId && !homeTeamId) {
      const otherEvent = safeEvents.find((e: any) => e.team?.id && e.team.id !== awayTeamId);
      if (otherEvent) homeTeamId = otherEvent.team.id;
    }

    const homeEvents = safeEvents.filter(
      (e: any) =>
        e.type !== 'SystemTime' &&
        (e.isHome === true || (homeTeamId && e.team?.id === homeTeamId) || (!homeTeamId && sanitizeStr(e.team?.name) === hName))
    );
    const awayEvents = safeEvents.filter(
      (e: any) =>
        e.type !== 'SystemTime' &&
        (e.isHome === false || (awayTeamId && e.team?.id === awayTeamId) || (!awayTeamId && sanitizeStr(e.team?.name) === aName))
    );

    const exactWinners: { id: string; name: string; score: string }[] = [];
    const possibleWinners: { id: string; name: string; score: string }[] = [];
    const eliminatedPlayers: { id: string; name: string; score: string }[] = [];

    if ((isLiveStatus || isFinishedStatus || isHT || isWaitingApproval) && homeScore !== '-' && awayScore !== '-') {
      const currentH = parseInt(String(homeScore), 10);
      const currentA = parseInt(String(awayScore), 10);

      const playerNameLookup: Record<string, string> = {};
      Object.keys(mergedAccounts).forEach((id) => {
        if (!EXCLUDED_IDS.has(id) && mergedAccounts[id]?.name) {
          playerNameLookup[id] = mergedAccounts[id].name;
        }
      });
      officialSummaryRows.forEach((r) => {
        const uid = String(r.user_id || '').trim();
        if (uid && !EXCLUDED_IDS.has(uid) && !playerNameLookup[uid] && r.oyuncu_adi) {
          playerNameLookup[uid] = r.oyuncu_adi;
        }
      });

      const seenExactIds = new Set<string>();

      Object.keys(playerNameLookup).forEach((id) => {
        const predStr = predictionsData[`${id}-${match.week_num}-${match.id}`];
        if (!predStr || predStr === '-' || predStr === 'PAS') return;
        const name = playerNameLookup[id];
        if (!name) return;

        const parts = predStr.split(/[-:]/);
        if (parts.length < 2) return;
        const pH = parseInt(parts[0], 10);
        const pA = parseInt(parts[1], 10);
        if (isNaN(pH) || isNaN(pA)) return;

        if (pH === currentH && pA === currentA) {
          seenExactIds.add(id);
          exactWinners.push({ id, name, score: `${currentH}-${currentA}` });
        } else if (pH >= currentH && pA >= currentA && !isFinishedStatus) {
          possibleWinners.push({ id, name, score: predStr });
        } else {
          eliminatedPlayers.push({ id, name, score: predStr });
        }
      });

      if (isFinishedStatus && offMatch?.status === 'FINISHED' && Array.isArray(offMatch.winner_ids)) {
        offMatch.winner_ids.forEach((wIdRaw: any) => {
          const wId = String(wIdRaw || '').trim();
          if (!wId || EXCLUDED_IDS.has(wId) || seenExactIds.has(wId)) return;
          const wName = playerNameLookup[wId] || wId;
          seenExactIds.add(wId);
          exactWinners.push({ id: wId, name: wName, score: `${currentH}-${currentA}` });
        });
      }

      exactWinners.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
      possibleWinners.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
      eliminatedPlayers.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    }

    const displayPoints =
      isFinishedStatus && offMatch?.status === 'FINISHED' && Number(offMatch.points_awarded) > 0
        ? Number(offMatch.points_awarded)
        : calcMatchPts(exactWinners.length);

    let countdownText = '';
    if (now < matchTimeMs && (matchStatus === 'NOT_STARTED' || matchStatus === 'NS' || matchStatus === 'TBD')) {
      const distance = matchTimeMs - now;
      if (distance > 0) {
        const totalHours = Math.floor(distance / (1000 * 60 * 60));
        const m = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
        const s = Math.floor((distance % (1000 * 60)) / 1000);
        countdownText = `${totalHours.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
      }
    }

    return (
      <div
        key={uniqueId}
        className={`w-full max-w-2xl mx-auto border rounded-xl overflow-hidden transition-all duration-300 flex flex-col relative ${
          isGoalFlashing
            ? 'police-siren'
            : isExpanded
            ? theme.containerBorder + ' ' + theme.containerShadow + ' ' + theme.containerBg
            : theme.containerBorder + ' shadow-md hover:shadow-[0_0_15px_currentColor] ' + theme.badgeText + ' ' + (theme.bgImg ? '' : 'bg-slate-950')
        }`}
      >
        {theme.bgImg && (
          <>
            <div
              className="absolute inset-0 z-0 opacity-100"
              style={{ backgroundImage: theme.bgImg, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}
            />
            <div
              className={`absolute inset-0 z-0 transition-colors duration-300 ${
                isExpanded || isGoalFlashing ? 'bg-slate-900/60' : 'bg-slate-950/70 hover:bg-slate-900/60'
              }`}
            />
          </>
        )}

        {!isExpanded && (
          <div
            onClick={() => toggleMatchExpansion(uniqueId)}
            className="cursor-pointer px-2 sm:px-4 py-2 sm:py-2.5 flex flex-col border-b border-black/50 relative z-20 group transition-all duration-300"
          >
            {(() => {
              const rawTitle = String(
                (theme as any)?.leagueName || (theme as any)?.title || match.category || 'TURNUVA'
              )
                .trim()
                .toLocaleUpperCase('tr-TR');

              const catNorm = rawTitle
                .replace(/İ/g, 'I')
                .replace(/Ş/g, 'S')
                .replace(/Ğ/g, 'G')
                .replace(/Ü/g, 'U')
                .replace(/Ö/g, 'O')
                .replace(/Ç/g, 'C');

              const isZtk =
                catNorm.includes('ZIRAAT') || catNorm.includes('TURKIYE KUPASI') || catNorm === 'ZTK';

              let compactLogo = String(
                (theme as any)?.leagueLogo || (theme as any)?.catLogo || (theme as any)?.tournamentLogo || ''
              ).trim();

              if (isZtk) {
                compactLogo = '/logos/ztk-dark.png?v=1';
              } else if (catNorm.includes('COPA DEL REY') || catNorm.includes('KRAL KUPASI')) {
                compactLogo = '/logos/copa-del-rey-dark.png?v=1';
              } else if (catNorm.includes('DFB') || catNorm.includes('POKAL')) {
                compactLogo = '/logos/dfb-pokal-dark.png?v=1';
              } else if (catNorm.includes('COPPA ITALIA') || catNorm.includes('ITALYA KUPASI')) {
                compactLogo = '/logos/coppa-italia-dark.png?v=1';
              } else if (catNorm.includes('KONFERANS') || catNorm.includes('CONFERENCE')) {
                compactLogo = '/logos/uecl-dark.png?v=2';
              } else if (catNorm.includes('SAMPIYONLAR') || catNorm.includes('CHAMPIONS')) {
                compactLogo = '/logos/ucl-dark.png?v=2';
              } else if (catNorm.includes('AVRUPA LIGI') || catNorm.includes('EUROPA')) {
                compactLogo = '/logos/uel-dark.png?v=2';
              } else if (catNorm.includes('ULUSLAR') || catNorm.includes('NATIONS')) {
                compactLogo = compactLogo || 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/9806.png';
              } else if (catNorm.includes('PREMIER')) {
                compactLogo = compactLogo || 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/47.png';
              } else if (catNorm.includes('LA LIGA') || catNorm.includes('LALIGA')) {
                compactLogo = compactLogo || 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/87.png';
              } else if (catNorm.includes('SERIE A')) {
                compactLogo = compactLogo || 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/55.png';
              } else if (catNorm.includes('BUNDESLIGA')) {
                compactLogo = compactLogo || 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/54.png';
              } else if (catNorm.includes('LIGUE 1')) {
                compactLogo = compactLogo || 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/53.png';
              } else if (catNorm.includes('SUPER LIG')) {
                compactLogo = compactLogo || 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/71.png';
              } else if (catNorm.includes('1. LIG') || catNorm.includes('1.LIG') || catNorm.includes('TFF 1')) {
                compactLogo = compactLogo || 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/130.png';
              }

              if (
                compactLogo.includes('images.fotmob.com/image_resources/logo/leaguelogo/') &&
                !compactLogo.includes('/dark/')
              ) {
                compactLogo = compactLogo.replace('/leaguelogo/', '/leaguelogo/dark/');
              }

              return (
                <div className="relative w-full flex flex-col items-center justify-center mb-1">
                  <span className="absolute left-0 top-0 text-[7px] sm:text-[8.5px] font-black tracking-tight sm:tracking-wider uppercase text-sky-200/85 bg-black/50 px-1.5 sm:px-2 py-0.5 rounded-full border border-slate-700/60 whitespace-nowrap leading-none">
                    {match.weekLabel}
                  </span>

                  <div className="flex flex-col items-center justify-center mx-auto min-w-0">
                    <span className="text-[7.5px] sm:text-[9px] font-black tracking-wide sm:tracking-widest uppercase text-amber-100/95 bg-black/50 px-2 py-0.5 rounded-full border border-white/15 truncate max-w-[156px] sm:max-w-[240px] text-center leading-none">
                      {rawTitle}
                    </span>
                    {compactLogo && (
                      <img
                        src={compactLogo}
                        alt={rawTitle}
                        className={`w-4 h-4 sm:w-[18px] sm:h-[18px] object-contain mt-0.5 brightness-110 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] ${
                          isZtk ? '-translate-x-[1px]' : ''
                        }`}
                        loading="lazy"
                      />
                    )}
                  </div>

                  <span className="absolute right-0 top-0 text-[7px] sm:text-[8.5px] font-black tracking-tight sm:tracking-wider uppercase text-slate-200/85 bg-black/50 px-1.5 sm:px-2 py-0.5 rounded-full border border-slate-700/60 whitespace-nowrap tabular-nums leading-none">
                    {match.date || getTodayDateString()}
                  </span>
                </div>
              );
            })()}

            <div className="flex items-center justify-between w-full">
              <div className="flex-1 min-w-0 flex items-center justify-end overflow-hidden pr-1.5 sm:pr-3">
                <span className="text-[10px] sm:text-[13px] text-slate-200 font-bold uppercase tracking-wide truncate group-hover:text-white transition-colors text-right">
                  {homeTeamUpper}
                </span>
              </div>
              <div className="flex items-center justify-center shrink-0">
                <img
                  src={theme.homeLogo}
                  alt={homeTeamUpper}
                  className="w-[33px] h-[33px] sm:w-9 sm:h-9 object-contain drop-shadow-md group-hover:scale-110 transition-transform z-10"
                />
                <div className="flex flex-col items-center justify-center mx-1 sm:mx-1.5 min-w-[42px] sm:min-w-[52px]">
                  <div className="mb-0.5 flex items-center justify-center">
                    {isWaitingApproval ? (
                      <span className="text-[9px] sm:text-[10px] font-black text-sky-400 drop-shadow-md tracking-wider animate-pulse">ONAY BEKLİYOR</span>
                    ) : isHT ? (
                      <span className="text-[10px] sm:text-[11px] font-black text-cyan-300 tracking-wider drop-shadow-md">İLK YARI</span>
                    ) : isLiveStatus ? (
                      <span className="text-[10px] sm:text-[11px] font-black text-emerald-400 drop-shadow-[0_0_5px_rgba(52,211,153,0.8)] animate-pulse tracking-wider">
                        {displayMinute}
                      </span>
                    ) : isFinishedStatus ? (
                      <span className="text-[8.5px] sm:text-[9.5px] font-black text-slate-400 tracking-wider">MS</span>
                    ) : (
                      <span className="text-[9.5px] sm:text-[10.5px] font-bold text-sky-300 tracking-wider tabular-nums">{match.time}</span>
                    )}
                  </div>
                  <div
                    className={`flex items-center justify-center px-1.5 py-0.5 sm:py-1 rounded border shadow-inner backdrop-blur-md transition-all w-full ${
                      isGoalFlashing
                        ? 'bg-blue-900/80 border-rose-500 shadow-[0_0_25px_rgba(225,29,72,0.9)] scale-110'
                        : isLiveStatus || isHT || isWaitingApproval
                        ? 'bg-emerald-950/60 border-emerald-500/40'
                        : 'bg-[#080d1a]/80 border-slate-700/60'
                    }`}
                  >
                    <span className="font-black text-[13px] sm:text-[15px] tracking-widest leading-none text-white">
                      {!isLiveStatus && !isFinishedStatus && !isHT && !isWaitingApproval ? 'v' : `${homeScore}-${awayScore}`}
                    </span>
                  </div>
                </div>
                <img
                  src={theme.awayLogo}
                  alt={awayTeamUpper}
                  className="w-[33px] h-[33px] sm:w-9 sm:h-9 object-contain drop-shadow-md group-hover:scale-110 transition-transform z-10"
                />
              </div>
              <div className="flex-1 min-w-0 flex items-center justify-start overflow-hidden pl-1.5 sm:pl-3">
                <span className="text-[10px] sm:text-[13px] text-slate-200 font-bold uppercase tracking-wide truncate group-hover:text-white transition-colors text-left">
                  {awayTeamUpper}
                </span>
              </div>
            </div>
            <div className="absolute right-1 sm:right-2 bottom-2 opacity-30 text-[8px] text-white group-hover:opacity-100 transition-opacity">▼</div>
          </div>
        )}

        {isExpanded && (
          <div className="relative flex-grow overflow-hidden animate-fadeIn z-10">
            <button
              onClick={() => toggleMatchExpansion(uniqueId)}
              className="absolute top-2 right-2 sm:top-3 sm:right-3 z-50 bg-slate-950/50 text-slate-300 hover:text-white border border-slate-700/50 rounded-full w-6 h-6 sm:w-8 sm:h-8 flex items-center justify-center shadow-lg backdrop-blur-md transition-colors"
              title="Küçült"
            >
              ✕
            </button>
            <div className="relative z-10 flex flex-col h-full">
              <div className="w-full text-center pt-3 pb-1">
                <span className="text-[9px] sm:text-[10px] font-bold text-slate-300 tracking-widest uppercase bg-slate-950/60 px-3 py-1 rounded-full shadow-inner">
                  {match.weekLabel} • {match.date}
                </span>
              </div>
              <div className="w-full text-center px-2 mt-2 relative z-30">
                <span
                  className={`inline-block w-[95%] sm:w-[85%] mx-auto px-3 py-1.5 rounded-lg border shadow-[0_0_15px_currentColor] text-[9px] sm:text-[10px] font-black uppercase tracking-widest leading-snug whitespace-nowrap ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}
                >
                  {match.category}
                </span>
              </div>

              <div className="flex items-center justify-between px-2 sm:px-6 pt-3 pb-4">
                <div className="flex flex-col items-center justify-center flex-1 gap-3">
                  <div className="w-16 h-16 sm:w-24 sm:h-24 flex items-center justify-center relative z-20">
                    <img src={theme.homeLogo} alt={homeTeamUpper} className="w-full h-full object-contain drop-shadow-[0_10px_15px_rgba(0,0,0,0.6)]" />
                  </div>
                  <span className="text-white font-extrabold text-[9px] sm:text-[11px] text-center uppercase tracking-wide drop-shadow-md">{homeTeamUpper}</span>
                </div>

                <div className="flex flex-col items-center justify-center gap-2 mx-1 sm:mx-4 w-36 sm:w-44 z-30 relative">
                  {theme.leagueLogo && (
                    <div className="w-10 h-10 sm:w-14 sm:h-14 mb-1 flex items-center justify-center z-40">
                      <img src={theme.leagueLogo} alt="League Logo" className="w-full h-full object-contain" />
                    </div>
                  )}
                  {!isLiveStatus && !isFinishedStatus && !isHT && !isWaitingApproval && (
                    <div className="bg-slate-900/80 border border-blue-500/40 px-3 py-0.5 rounded-full shadow-sm">
                      <span className="text-sky-300 text-[10px] sm:text-xs font-bold tracking-widest">⏱ {match.time}</span>
                    </div>
                  )}
                  {isWaitingApproval && (
                    <div className="flex flex-col items-center justify-center mb-1.5 z-40 relative animate-pulse">
                      <span className="text-sky-300 font-black text-[10px] sm:text-xs border border-sky-500/50 bg-blue-950/80 px-3 py-1 rounded-full tracking-widest">
                        ONAY BEKLİYOR
                      </span>
                    </div>
                  )}
                  {isHT && (
                    <div className="flex flex-col items-center justify-center mb-1.5 z-40 relative">
                      <span className="text-cyan-300 font-black text-2xl sm:text-3xl leading-none">İLK YARI</span>
                    </div>
                  )}
                  {isLiveStatus && !isWaitingApproval && (
                    <div className="flex flex-col items-center justify-center mb-1.5 z-40 relative animate-pulse">
                      <span className="text-emerald-400 font-black text-3xl sm:text-4xl leading-none">{displayMinute}</span>
                      <span className="text-emerald-300 text-[9px] sm:text-[10px] font-black tracking-widest mt-1 bg-emerald-950/80 px-3 py-0.5 rounded-full border border-emerald-500">
                        CANLI
                      </span>
                    </div>
                  )}
                  {isFinishedStatus && (
                    <div className="bg-slate-900/80 border border-slate-600/80 px-3 py-0.5 rounded-full">
                      <span className="text-slate-300 text-[10px] font-black tracking-widest">MS (BİTTİ)</span>
                    </div>
                  )}
                  {/* ORTA GERÇEK SKOR KUTUSU: MAÇ BAŞLAMADIYSA DİKEY (+ ÜSTTE / BÜYÜK SKOR / - ALTTA), BAŞLAYINCA CANLI SKOR */}
                  {(() => {
                    const liveLockBufferMs = isFrictionUser(livePortalSession?.userId) ? 90000 : 60000;
                    const isMatchOpenForPred =
                      !isLiveStatus &&
                      !isFinishedStatus &&
                      !isHT &&
                      !isWaitingApproval &&
                      matchTimeMs > 0 &&
                      now < matchTimeMs - liveLockBufferMs;

                    const activeUid =
                      livePortalSession?.role === 'player' && livePortalSession.userId
                        ? String(livePortalSession.userId).trim()
                        : '';

                    const canEditHere = isMatchOpenForPred && Boolean(activeUid);
                    const myPredKey = activeUid ? `${activeUid}-${match.week_num}-${match.id}` : '';
                    const rawSaved = myPredKey ? predictionsData[myPredKey] || '' : '';
                    const mySavedPred =
                      rawSaved &&
                      rawSaved !== '-' &&
                      rawSaved !== 'PAS' &&
                      rawSaved.includes('-') &&
                      !rawSaved.includes('--')
                        ? rawSaved
                        : '';

                    const [myH, myA] = mySavedPred ? mySavedPred.split('-') : ['-', '-'];

                    let myQuotaCount = 0;
                    if (activeUid && mySavedPred) {
                      for (let i = 1; i <= 24; i++) {
                        if (predictionsData[`${activeUid}-${match.week_num}-${i}`] === mySavedPred) {
                          myQuotaCount += 1;
                        }
                      }
                    }

                    const quotaCls =
                      myQuotaCount >= 6
                        ? 'bg-rose-950/95 border-rose-400 text-rose-200 shadow-[0_0_10px_rgba(244,63,94,0.35)]'
                        : myQuotaCount === 5
                        ? 'bg-amber-950/95 border-amber-400 text-amber-200'
                        : 'bg-emerald-950/90 border-emerald-400/80 text-emerald-200';

                    if (canEditHere) {
                      return (
                        <div className="w-full flex flex-col items-center gap-1.5">
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`w-full bg-[#080d1a]/90 border ${
                              savingCardKey === myPredKey
                                ? 'border-amber-400 animate-pulse'
                                : mySavedPred
                                ? 'border-emerald-400/80 shadow-[0_0_18px_rgba(16,185,129,0.25)]'
                                : theme.scoreBorder
                            } py-2 px-2 rounded-xl flex items-center justify-center gap-2.5 sm:gap-3.5 backdrop-blur-md`}
                          >
                            <div className="flex flex-col items-center bg-black/75 border border-slate-700/80 rounded-xl overflow-hidden w-11 sm:w-[54px] shadow-inner">
                              <button
                                type="button"
                                onClick={() => handleLiveCardStepScore(match.week_num, match.id, 'home', 1)}
                                className="w-full h-6 sm:h-7 bg-emerald-700/90 hover:bg-emerald-600 active:scale-95 text-white font-black text-sm sm:text-base leading-none flex items-center justify-center cursor-pointer transition-colors"
                              >
                                +
                              </button>
                              <select
                                value={myH}
                                onChange={(e) =>
                                  handleLiveCardDirectSelect(match.week_num, match.id, 'home', e.target.value)
                                }
                                className={`w-full h-9 sm:h-11 bg-transparent text-center font-black text-xl sm:text-3xl outline-none appearance-none cursor-pointer ${
                                  myH !== '-' ? 'text-amber-300' : 'text-white'
                                }`}
                                style={{ textAlignLast: 'center' }}
                              >
                                {['-', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15'].map(
                                  (opt) => (
                                    <option key={`lh-${opt}`} value={opt} className="bg-slate-950 text-white text-base">
                                      {opt}
                                    </option>
                                  )
                                )}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleLiveCardStepScore(match.week_num, match.id, 'home', -1)}
                                className="w-full h-6 sm:h-7 bg-slate-900 hover:bg-rose-700 active:scale-95 text-slate-200 font-black text-sm sm:text-base leading-none flex items-center justify-center cursor-pointer transition-colors border-t border-slate-800"
                              >
                                −
                              </button>
                            </div>

                            <span className="text-xl sm:text-2xl font-black text-slate-300">:</span>

                            <div className="flex flex-col items-center bg-black/75 border border-slate-700/80 rounded-xl overflow-hidden w-11 sm:w-[54px] shadow-inner">
                              <button
                                type="button"
                                onClick={() => handleLiveCardStepScore(match.week_num, match.id, 'away', 1)}
                                className="w-full h-6 sm:h-7 bg-emerald-700/90 hover:bg-emerald-600 active:scale-95 text-white font-black text-sm sm:text-base leading-none flex items-center justify-center cursor-pointer transition-colors"
                              >
                                +
                              </button>
                              <select
                                value={myA}
                                onChange={(e) =>
                                  handleLiveCardDirectSelect(match.week_num, match.id, 'away', e.target.value)
                                }
                                className={`w-full h-9 sm:h-11 bg-transparent text-center font-black text-xl sm:text-3xl outline-none appearance-none cursor-pointer ${
                                  myA !== '-' ? 'text-amber-300' : 'text-white'
                                }`}
                                style={{ textAlignLast: 'center' }}
                              >
                                {['-', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15'].map(
                                  (opt) => (
                                    <option key={`la-${opt}`} value={opt} className="bg-slate-950 text-white text-base">
                                      {opt}
                                    </option>
                                  )
                                )}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleLiveCardStepScore(match.week_num, match.id, 'away', -1)}
                                className="w-full h-6 sm:h-7 bg-slate-900 hover:bg-rose-700 active:scale-95 text-slate-200 font-black text-sm sm:text-base leading-none flex items-center justify-center cursor-pointer transition-colors border-t border-slate-800"
                              >
                                −
                              </button>
                            </div>
                          </div>

                          {savingCardKey === myPredKey ? (
                            <div className="w-full py-1 px-2 rounded-lg bg-amber-950/90 border border-amber-400 text-amber-200 text-[9px] sm:text-[10px] font-black tracking-wider text-center animate-pulse">
                              ⏳ MÜHÜRLENİYOR...
                            </div>
                          ) : mySavedPred ? (
                            <div
                              className={`w-full py-1 px-2 rounded-lg border text-[9px] sm:text-[10px] font-black tracking-wider text-center tabular-nums ${quotaCls}`}
                            >
                              🔒 MÜHÜRLÜ ({mySavedPred}) • {myQuotaCount}/6
                              {myQuotaCount >= 6 ? ' DOLU' : ''}
                            </div>
                          ) : (
                            <div className="w-full py-1 px-2 rounded-lg bg-slate-950/80 border border-slate-700/80 text-slate-400 text-[8.5px] sm:text-[9.5px] font-bold tracking-wider text-center">
                              Skor seçilmedi (Kota: 6)
                            </div>
                          )}
                        </div>
                      );
                    }

                    let playedBadgeCls = 'bg-slate-950/90 border-slate-700 text-slate-200';
                    let playedIcon = '🎯';
                    if (mySavedPred && homeScore !== '-' && awayScore !== '-') {
                      const [pH, pA] = mySavedPred.split('-').map(Number);
                      const cH = parseInt(String(homeScore), 10);
                      const cA = parseInt(String(awayScore), 10);
                      if (!isNaN(pH) && !isNaN(pA) && !isNaN(cH) && !isNaN(cA)) {
                        if (pH === cH && pA === cA) {
                          playedBadgeCls = 'bg-emerald-950/95 border-emerald-400 text-emerald-300';
                          playedIcon = '✅';
                        } else if (!isFinishedStatus && pH >= cH && pA >= cA) {
                          playedBadgeCls = 'bg-sky-950/90 border-sky-400/70 text-sky-200';
                          playedIcon = '⏳';
                        } else {
                          playedBadgeCls = 'bg-rose-950/85 border-rose-500/60 text-rose-300';
                          playedIcon = '✕';
                        }
                      }
                    }

                    return (
                      <div className="w-full flex flex-col items-center gap-1.5">
                        <div
                          className={`w-full bg-[#080d1a]/80 border ${
                            isGoalFlashing ? 'border-rose-500 shadow-[0_0_40px_rgba(225,29,72,0.9)]' : theme.scoreBorder
                          } py-2 sm:py-3 rounded-xl flex items-center justify-center gap-2 sm:gap-3 backdrop-blur-md`}
                        >
                          <span className="text-xl sm:text-3xl font-black text-white">{homeScore}</span>
                          <span className={`text-base sm:text-xl font-bold ${isChampionsLeague ? 'text-white/50' : 'text-blue-400/50'}`}>:</span>
                          <span className="text-xl sm:text-3xl font-black text-white">{awayScore}</span>
                        </div>

                        {activeUid && mySavedPred && (
                          <div
                            className={`w-full py-1 px-2 rounded-lg border text-[8.5px] sm:text-[9.5px] font-black tracking-wider text-center tabular-nums ${playedBadgeCls}`}
                          >
                            {playedIcon} [{mySavedPred}] • KOTA: {myQuotaCount}/6
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {!isLiveStatus && !isFinishedStatus && !isHT && !isWaitingApproval && countdownText && (
                    <div className="w-full bg-[#0c2a3b]/50 border border-[#164e63]/50 py-1 rounded-lg text-center mt-1">
                      <span className="text-[#38bdf8] text-[9px] sm:text-[10px] font-mono font-bold tracking-widest">{countdownText}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-center justify-center flex-1 gap-3">
                  <div className="w-16 h-16 sm:w-24 sm:h-24 flex items-center justify-center relative z-20">
                    <img src={theme.awayLogo} alt={awayTeamUpper} className="w-full h-full object-contain drop-shadow-[0_10px_15px_rgba(0,0,0,0.6)]" />
                  </div>
                  <span className="text-white font-extrabold text-[9px] sm:text-[11px] text-center uppercase tracking-wide drop-shadow-md">{awayTeamUpper}</span>
                </div>
              </div>

              {(isLiveStatus || isFinishedStatus || isHT || isWaitingApproval || safeEvents.length > 0) && (
                <div className="w-full mb-3 flex flex-col gap-2 px-1.5 sm:px-6 relative z-30">
                  <button
                    onClick={() => toggleEvents(uniqueId)}
                    className="w-full flex justify-between items-center px-3 py-1.5 bg-slate-900/60 hover:bg-slate-800/80 border border-slate-700/50 rounded-lg"
                  >
                    <span className="text-slate-300 font-bold text-[9px] sm:text-[10px] tracking-widest">📊 MAÇ OLAYLARI</span>
                    <span className="text-slate-400 text-[10px]">{isEventsOpen ? '▲' : '▼'}</span>
                  </button>
                  {isEventsOpen && (
                    <div className="flex justify-between w-full text-xs text-slate-300 bg-slate-900/40 rounded-lg p-1.5 sm:p-3 border border-slate-800/80">
                      <div className="flex-1 flex flex-col gap-1 items-start pr-1 sm:pr-3 border-r border-slate-700/50 overflow-hidden">
                        {homeEvents.map((e: any, i: number) => {
                          let icon = '';
                          let text = '';
                          if (e.type === 'Goal') {
                            icon = e.detail === 'Penalty' ? '🎯' : e.detail === 'Own Goal' ? '🤦‍♂️' : '⚽';
                            text = String(e.player?.name || 'Oyuncu');
                          } else if (e.type === 'Card') {
                            icon = e.detail === 'Yellow Card' ? '🟨' : '🟥';
                            text = String(e.player?.name || 'Oyuncu');
                          } else if (e.type === 'subst') {
                            icon = '🔄';
                            text = `${String(e.assist?.name || 'Giren')} / ${String(e.player?.name || 'Çıkan')}`;
                          } else return null;
                          return (
                            <span key={`h-e-${i}`} className="flex items-center gap-1 bg-slate-800/40 px-1.5 py-0.5 rounded w-full">
                              <span className="text-[9px] sm:text-xs shrink-0">{icon}</span>
                              <span className="font-medium text-slate-200 flex-1 text-left text-[8.5px] sm:text-[10px] break-words">{text}</span>
                              <span className="text-emerald-400 font-bold text-[8px] sm:text-[9px] shrink-0">({String(e.time?.elapsed || 0)}&apos;)</span>
                            </span>
                          );
                        })}
                      </div>
                      <div className="flex-1 flex flex-col gap-1 items-end pl-1 sm:pl-3 overflow-hidden">
                        {awayEvents.map((e: any, i: number) => {
                          let icon = '';
                          let text = '';
                          if (e.type === 'Goal') {
                            icon = e.detail === 'Penalty' ? '🎯' : e.detail === 'Own Goal' ? '🤦‍♂️' : '⚽';
                            text = String(e.player?.name || 'Oyuncu');
                          } else if (e.type === 'Card') {
                            icon = e.detail === 'Yellow Card' ? '🟨' : '🟥';
                            text = String(e.player?.name || 'Oyuncu');
                          } else if (e.type === 'subst') {
                            icon = '🔄';
                            text = `${String(e.assist?.name || 'Giren')} / ${String(e.player?.name || 'Çıkan')}`;
                          } else return null;
                          return (
                            <span key={`a-e-${i}`} className="flex items-center gap-1 bg-slate-800/40 px-1.5 py-0.5 rounded w-full justify-end">
                              <span className="text-emerald-400 font-bold text-[8px] sm:text-[9px] shrink-0">({String(e.time?.elapsed || 0)}&apos;)</span>
                              <span className="font-medium text-slate-200 flex-1 text-right text-[8.5px] sm:text-[10px] break-words">{text}</span>
                              <span className="text-[9px] sm:text-xs shrink-0">{icon}</span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {(isScorerManualMode || isWaitingApproval) &&
                livePortalSession?.role === 'player' &&
                canTriggerLiveApi(livePortalSession.userId) && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mx-2 sm:mx-6 mb-3 p-2.5 rounded-xl bg-amber-950/45 border border-amber-400/65 flex flex-col gap-2.5 z-30 relative backdrop-blur-md"
                  >
                    <div className="flex items-center justify-between text-[9.5px] font-black text-amber-300 uppercase tracking-wider">
                      <span>✍️ SKOR & ONAY YETKİSİ ({livePortalSession.name})</span>
                      {savingManualUid === uniqueId ? (
                        <span className="text-emerald-300 animate-pulse">İŞLENİYOR...</span>
                      ) : isFinishedStatus ? (
                        <span className="text-emerald-400">✓ ONAYLANDI</span>
                      ) : isWaitingApproval ? (
                        <span className="text-sky-300 animate-pulse">ONAY BEKLİYOR</span>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-center gap-2.5">
                      {/* EV SKOR */}
                      <div className="flex items-center bg-slate-950 border border-amber-500/50 rounded-lg overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            const curVal =
                              parseInt(
                                manualDrafts[uniqueId]?.h ?? (homeScore === '-' ? '0' : String(homeScore)),
                                10
                              ) || 0;
                            setManualDrafts((p) => ({
                              ...p,
                              [uniqueId]: {
                                h: String(Math.max(0, curVal - 1)),
                                a: p[uniqueId]?.a ?? (awayScore === '-' ? '0' : String(awayScore))
                              }
                            }));
                          }}
                          className="w-8 h-8 bg-slate-900 hover:bg-rose-700 text-white font-black text-base cursor-pointer"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={25}
                          value={manualDrafts[uniqueId]?.h ?? (homeScore === '-' ? '0' : String(homeScore))}
                          onChange={(e) =>
                            setManualDrafts((p) => ({
                              ...p,
                              [uniqueId]: {
                                h: e.target.value,
                                a: p[uniqueId]?.a ?? (awayScore === '-' ? '0' : String(awayScore))
                              }
                            }))
                          }
                          className="w-10 h-8 bg-transparent text-center font-black text-amber-300 text-lg outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const curVal =
                              parseInt(
                                manualDrafts[uniqueId]?.h ?? (homeScore === '-' ? '0' : String(homeScore)),
                                10
                              ) || 0;
                            setManualDrafts((p) => ({
                              ...p,
                              [uniqueId]: {
                                h: String(curVal + 1),
                                a: p[uniqueId]?.a ?? (awayScore === '-' ? '0' : String(awayScore))
                              }
                            }));
                          }}
                          className="w-8 h-8 bg-emerald-700 hover:bg-emerald-600 text-white font-black text-base cursor-pointer"
                        >
                          +
                        </button>
                      </div>

                      <span className="font-black text-white text-base">:</span>

                      {/* DEPLASMAN SKOR */}
                      <div className="flex items-center bg-slate-950 border border-amber-500/50 rounded-lg overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            const curVal =
                              parseInt(
                                manualDrafts[uniqueId]?.a ?? (awayScore === '-' ? '0' : String(awayScore)),
                                10
                              ) || 0;
                            setManualDrafts((p) => ({
                              ...p,
                              [uniqueId]: {
                                h: p[uniqueId]?.h ?? (homeScore === '-' ? '0' : String(homeScore)),
                                a: String(Math.max(0, curVal - 1))
                              }
                            }));
                          }}
                          className="w-8 h-8 bg-slate-900 hover:bg-rose-700 text-white font-black text-base cursor-pointer"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={25}
                          value={manualDrafts[uniqueId]?.a ?? (awayScore === '-' ? '0' : String(awayScore))}
                          onChange={(e) =>
                            setManualDrafts((p) => ({
                              ...p,
                              [uniqueId]: {
                                h: p[uniqueId]?.h ?? (homeScore === '-' ? '0' : String(homeScore)),
                                a: e.target.value
                              }
                            }))
                          }
                          className="w-10 h-8 bg-transparent text-center font-black text-amber-300 text-lg outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const curVal =
                              parseInt(
                                manualDrafts[uniqueId]?.a ?? (awayScore === '-' ? '0' : String(awayScore)),
                                10
                              ) || 0;
                            setManualDrafts((p) => ({
                              ...p,
                              [uniqueId]: {
                                h: p[uniqueId]?.h ?? (homeScore === '-' ? '0' : String(homeScore)),
                                a: String(curVal + 1)
                              }
                            }));
                          }}
                          className="w-8 h-8 bg-emerald-700 hover:bg-emerald-600 text-white font-black text-base cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* DURUM VE ONAYLAMA TUŞLARI (DAKİKASIZ, SINIRSIZ YETKİ) */}
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        disabled={savingManualUid === uniqueId}
                        onClick={() =>
                          handleScorerManualSave(match, 'LIVE', String(homeScore), String(awayScore))
                        }
                        className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-black text-[9.5px] sm:text-[10px] uppercase cursor-pointer"
                      >
                        🟢 CANLI YAZ
                      </button>
                      <button
                        type="button"
                        disabled={savingManualUid === uniqueId}
                        onClick={() =>
                          handleScorerManualSave(match, 'HT', String(homeScore), String(awayScore))
                        }
                        className="py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-black text-[9.5px] sm:text-[10px] uppercase cursor-pointer"
                      >
                        ⏸ DEVRE
                      </button>
                      <button
                        type="button"
                        disabled={savingManualUid === uniqueId}
                        onClick={() =>
                          handleScorerManualSave(match, 'NOT_STARTED', String(homeScore), String(awayScore))
                        }
                        className="py-2 rounded-lg bg-slate-800 hover:bg-rose-800 text-slate-200 font-black text-[9.5px] sm:text-[10px] uppercase cursor-pointer"
                      >
                        ↺ SIFIRLA
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={savingManualUid === uniqueId}
                      onClick={() =>
                        handleScorerManualSave(match, 'FINISHED', String(homeScore), String(awayScore))
                      }
                      className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-400 text-slate-950 font-black text-[10.5px] sm:text-xs uppercase tracking-wider shadow-[0_0_16px_rgba(245,158,11,0.45)] cursor-pointer"
                    >
                      ✅ MAÇI BİTİR & ONAYLA
                    </button>
                  </div>
                )}

              <div className={`${theme.bottomBar} border-t px-3 py-2.5 w-full backdrop-blur-md z-10 relative mt-auto`}>
                <div className="flex justify-between items-center w-full">
                  <div className="text-left flex-1">
                    {!isLiveStatus && !isFinishedStatus && !isHT && !isWaitingApproval ? (
                      <span className="text-[9px] sm:text-[10px] font-medium text-slate-400 italic">Maç saatini bekliyor...</span>
                    ) : exactWinners.length === 0 ? (
                      !isFinishedStatus && possibleWinners.length > 0 ? (
                        <span className="text-[9px] sm:text-[10px] font-medium text-sky-300 italic">
                          Tam isabet yok, {possibleWinners.length} kişi pusuda!
                        </span>
                      ) : (
                        <span className="text-[9px] sm:text-[10px] font-medium text-slate-400 italic">Skoru bilen kalmadı.</span>
                      )
                    ) : (
                      <span className="text-[9px] sm:text-[10px] font-medium text-emerald-300">
                        <strong className="text-emerald-400">{exactWinners.length} kişi</strong> tam isabetli
                      </span>
                    )}
                  </div>
                  <div className="flex-0 text-center px-1">
                    <span className={`text-[8px] font-black tracking-widest whitespace-nowrap px-2 py-0.5 rounded block border ${theme.tagText} ${theme.tagBg} ${theme.tagBorder}`}>
                      {isTffMatch ? 'TFF MAÇI' : 'DFO MAÇI'}
                    </span>
                  </div>
                  <div className="text-right flex-1">
                    {(exactWinners.length > 0 || possibleWinners.length > 0 || eliminatedPlayers.length > 0) &&
                      (isLiveStatus || isFinishedStatus || isHT || isWaitingApproval) && (
                        <button
                          onClick={() => toggleWinners(uniqueId)}
                          className="text-sky-400 hover:text-sky-300 font-medium text-[9px] sm:text-[10px] whitespace-nowrap"
                        >
                          {isWinnersOpen ? 'Radarı Gizle ▲' : 'Tüm Tahmin Radarı →'}
                        </button>
                      )}
                  </div>
                </div>

                {isWinnersOpen && (isLiveStatus || isFinishedStatus || isHT || isWaitingApproval) && (
                  <div className="w-full mt-2 flex flex-col gap-2 pb-1">
                    {exactWinners.length > 0 && (
                      <div className="w-full bg-slate-950/80 rounded-xl border border-emerald-500/50 overflow-hidden mt-1 mb-2">
                        <div className="bg-emerald-950/80 p-2 border-b border-emerald-500/50 flex justify-center items-center">
                          <span className="bg-emerald-500 text-slate-950 font-black px-4 py-1 rounded-full text-[10px] sm:text-xs border border-emerald-300 tracking-widest">
                            +{displayPoints} PUAN YAZILIYOR
                          </span>
                        </div>
                        <div className="block p-2 max-h-[350px] overflow-y-auto bg-slate-900/50">
                          {exactWinners.map((winner, idx) => {
                            const uniquePlayerKey = `${uniqueId}-${winner.id}`;
                            const isRankOpen = openPlayerRanks[uniquePlayerKey] || false;
                            const tffData = globalLiveRanks.TFF.find((x) => x.id === winner.id);
                            const dfoData = globalLiveRanks.DFO.find((x) => x.id === winner.id);
                            const masterData = globalLiveRanks.MASTER.find((x) => x.id === winner.id);
                            const skorData = globalLiveRanks.SKOR.find((x) => x.id === winner.id);
                            return (
                              <div key={idx} className="mb-2 bg-slate-950 border border-slate-700/80 rounded-lg overflow-hidden">
                                <button
                                  onClick={() => togglePlayerRank(uniquePlayerKey)}
                                  className="w-full flex items-center justify-center py-2.5 px-4 bg-slate-950 hover:bg-slate-900/50"
                                >
                                  <span className="text-slate-100 font-black text-xs sm:text-sm uppercase tracking-widest flex items-center gap-2">
                                    {renderLiveNameWithFlag(winner.name, winner.id, 18)}{' '}
                                    <span className="text-slate-500 text-[10px]">{isRankOpen ? '▲' : '▼'}</span>
                                  </span>
                                </button>
                                {isRankOpen && (
                                  <div className="flex flex-wrap justify-center gap-1.5 w-full pb-2.5 pt-1 px-2 bg-slate-900/40 border-t border-slate-800/50">
                                    <span className="border px-2 py-0.5 rounded text-[9px] sm:text-[10px] bg-blue-950/60 text-sky-300 border-sky-500/40">
                                      MASTER #{masterData?.rank || '-'} / {masterData?.pts || 0} P
                                    </span>
                                    {isTffMatch ? (
                                      <span className="border px-2 py-0.5 rounded text-[9px] sm:text-[10px] bg-indigo-950/60 text-indigo-300 border-indigo-500/40">
                                        TFF #{tffData?.rank || '-'} / {tffData?.pts || 0} P
                                      </span>
                                    ) : (
                                      <span className="border px-2 py-0.5 rounded text-[9px] sm:text-[10px] bg-cyan-950/60 text-cyan-300 border-cyan-500/40">
                                        DFO #{dfoData?.rank || '-'} / {dfoData?.pts || 0} P
                                      </span>
                                    )}
                                    <span className="border px-2 py-0.5 rounded text-[9px] sm:text-[10px] bg-emerald-950/60 text-emerald-300 border-emerald-500/40">
                                      SKOR #{skorData?.rank || '-'} / {skorData?.pts || 0} İSABET
                                    </span>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {!isFinishedStatus && possibleWinners.length > 0 && (
                      <div className="w-full bg-blue-950/30 rounded-lg border border-blue-800/50 overflow-hidden">
                        <button
                          onClick={() => togglePossible(uniqueId)}
                          className="w-full flex justify-between items-center p-2.5 bg-blue-900/30 hover:bg-blue-800/40"
                        >
                          <span className="text-sky-300 font-bold text-[9px] sm:text-[10px]">⏳ ŞANSI DEVAM EDENLER ({possibleWinners.length})</span>
                          <span className="text-sky-300 text-[10px]">{isPossibleOpen ? '▲' : '▼'}</span>
                        </button>
                        {isPossibleOpen && (
                          <div className="p-2.5 flex flex-wrap gap-1.5 max-h-[140px] overflow-y-auto border-t border-blue-900/50">
                            {possibleWinners.map((winner, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 border px-1.5 py-0.5 rounded text-[8.5px] sm:text-[9.5px] bg-blue-900/30 text-slate-200 border-blue-700/50 font-bold uppercase"
                              >
                                {renderLiveNameWithFlag(winner.name, winner.id, 14)}
                                <strong className="text-cyan-300 shrink-0">[{winner.score}]</strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {eliminatedPlayers.length > 0 && (
                      <div className="w-full bg-red-950/20 rounded-lg border border-red-900/30 overflow-hidden">
                        <button
                          onClick={() => toggleEliminated(uniqueId)}
                          className="w-full flex justify-between items-center p-2.5 bg-red-900/20 hover:bg-red-800/30"
                        >
                          <span className="text-red-400 font-bold text-[9px] sm:text-[10px]">❌ ŞANSI KALMAYANLAR ({eliminatedPlayers.length})</span>
                          <span className="text-red-400 text-[10px]">{isEliminatedOpen ? '▲' : '▼'}</span>
                        </button>
                        {isEliminatedOpen && (
                          <div className="p-2.5 flex flex-wrap gap-1.5 max-h-[140px] overflow-y-auto border-t border-red-900/30">
                            {eliminatedPlayers.map((winner, idx) => {
                              const rawElimFav =
                                LIVE_FAV_TEAMS[`id:${winner.id}`] || LIVE_FAV_TEAMS[normLiveKey(winner.name)] || '';
                              const elimLogo = isNationalTeamName(rawElimFav) ? '' : getClubLogoUrl(rawElimFav);
                              const cleanElimName = stripTrophies(winner.name);
                              return (
                                <span
                                  key={idx}
                                  className="inline-flex items-center gap-1 border px-1.5 py-0.5 rounded text-[8.5px] sm:text-[9.5px] bg-red-950/40 text-slate-400 border-red-900/50 opacity-75 uppercase"
                                >
                                  {elimLogo && (
                                    <img
                                      src={elimLogo}
                                      alt=""
                                      width={13}
                                      height={13}
                                      style={{ width: '13px', height: '13px', minWidth: '13px', maxWidth: '13px' }}
                                      className="object-contain shrink-0"
                                      loading="lazy"
                                    />
                                  )}
                                  <span className="line-through">{cleanElimName}</span>
                                  <ChampionTrophyCrest name={cleanElimName} size="xs" />
                                  <strong className="text-red-500 shrink-0">[{winner.score}]</strong>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`w-full max-w-6xl mx-auto mb-8 px-2 sm:px-4 flex flex-col gap-2 ${
        isUclThemeActive ? 'ucl-live-theme' : ''
      }`}
    >
      <style
        dangerouslySetInnerHTML={{
          __html: `
        @keyframes siren { 0% { box-shadow: 0 0 28px #2563eb, inset 0 0 22px rgba(37,99,235,0.55); border-color: #60a5fa; } 50% { box-shadow: 0 0 32px #e11d48, inset 0 0 24px rgba(225,29,72,0.6); border-color: #fb7185; } 100% { box-shadow: 0 0 28px #2563eb, inset 0 0 22px rgba(37,99,235,0.55); border-color: #60a5fa; } }
        .police-siren { animation: siren 0.35s ease-in-out infinite; z-index: 50; transform: scale(1.02); }
        ${
          isUclThemeActive
            ? `
        html { background-color: #020515 !important; }
        body { background-color: transparent !important; }
        .ucl-live-theme > div.rounded-2xl,
        .ucl-live-theme > div.flex.flex-col.gap-2 > div.rounded-2xl {
          background: linear-gradient(165deg, rgba(14, 31, 107, 0.88) 0%, rgba(7, 16, 56, 0.92) 55%, rgba(3, 7, 26, 0.96) 100%) !important;
          border-color: rgba(129, 140, 248, 0.55) !important;
          box-shadow: 0 12px 36px rgba(30, 27, 75, 0.65), inset 0 1px 0 rgba(199, 210, 254, 0.2) !important;
        }
        .ucl-live-theme > div.rounded-2xl > div.border-b {
          background: linear-gradient(90deg, rgba(18, 38, 122, 0.88) 0%, rgba(30, 27, 96, 0.78) 50%, rgba(10, 20, 72, 0.88) 100%) !important;
          border-bottom-color: rgba(129, 140, 248, 0.45) !important;
        }
        .ucl-live-theme > div.rounded-2xl > div.border-b h2 {
          color: #e0e7ff !important;
          text-shadow: 0 0 14px rgba(129, 140, 248, 0.65);
        }
        .ucl-live-theme > div.rounded-2xl > div.grid {
          background: rgba(4, 9, 32, 0.62) !important;
        }
        .ucl-live-theme > div.flex.flex-col.gap-2 > div.rounded-2xl > div:first-child {
          background: rgba(8, 17, 62, 0.94) !important;
          border-bottom-color: rgba(129, 140, 248, 0.35) !important;
        }
        `
            : ''
        }
      `
        }}
      />

      {/* ŞAMPİYONLAR LİGİ GÜNÜ KOMPLE TAM SAYFA ARKA PLAN ATMOSFERİ */}
      {isUclThemeActive && (
        <div className="fixed inset-0 -z-10 pointer-events-none overflow-hidden bg-[#020515]">
          <div
            className="absolute inset-0 bg-cover bg-center opacity-45 mix-blend-screen"
            style={{ backgroundImage: `url('/cl-bg.png')` }}
          />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(67,56,202,0.45),_rgba(9,18,68,0.72)_52%,_rgba(2,5,21,0.96)_100%)]" />
          <img
            src="/logos/ucl-dark.png?v=2"
            alt=""
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] h-[420px] sm:w-[620px] sm:h-[620px] object-contain opacity-[0.05] brightness-125"
          />
        </div>
      )}

      {/* ŞAMPİYONLAR LİGİ GÜNÜ İLK AÇILIŞTA OTOMATİK KOMPLE TAM EKRAN VİDEO */}
      {showUclIntroOverlay && (
        <div className="fixed inset-0 z-[9999] w-screen h-screen bg-black flex items-center justify-center overflow-hidden">
          {!uclVideoMissingOnLocal ? (
            <video
              ref={uclIntroVideoRef}
              src="/videos/ucl-intro.mp4"
              playsInline
              autoPlay
              onEnded={() => setShowUclIntroOverlay(false)}
              onError={() => {
                if (isLocalhostUclTest) {
                  setUclVideoMissingOnLocal(true);
                } else {
                  setShowUclIntroOverlay(false);
                }
              }}
              className="w-full h-full object-contain lg:object-cover bg-black"
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-4 px-6 text-center max-w-lg">
              <img
                src="/logos/ucl-dark.png?v=2"
                alt="UCL"
                className="w-20 h-20 object-contain brightness-125 drop-shadow-[0_0_25px_rgba(129,140,248,0.7)]"
              />
              <div className="text-base sm:text-lg font-black text-white uppercase tracking-wider">
                ŞAMPİYONLAR LİGİ TAM EKRAN İNTRO HAZIR!
              </div>
              <p className="text-xs sm:text-sm text-indigo-200/90 font-semibold leading-relaxed">
                İntro videonu <code className="px-2 py-0.5 rounded bg-indigo-950 border border-indigo-400/50 text-white">public/videos/ucl-intro.mp4</code> olarak bıraktığın an bu ekran açılır açılmaz tam ekran video oynayacak.
              </p>
              <button
                type="button"
                onClick={() => setShowUclIntroOverlay(false)}
                className="px-5 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black uppercase tracking-widest border border-indigo-300 cursor-pointer"
              >
                ŞL TEMALI CANLI EKRANINI GÖR →
              </button>
            </div>
          )}

          {!uclVideoMissingOnLocal && isUclIntroMuted && (
            <button
              type="button"
              onClick={() => {
                if (uclIntroVideoRef.current) {
                  uclIntroVideoRef.current.muted = false;
                  setIsUclIntroMuted(false);
                }
              }}
              className="absolute top-6 left-1/2 -translate-x-1/2 z-20 px-5 py-2.5 rounded-full bg-indigo-600/95 hover:bg-indigo-500 text-white text-xs sm:text-sm font-black uppercase tracking-widest border border-indigo-200 shadow-[0_0_30px_rgba(99,102,241,0.8)] animate-pulse cursor-pointer"
            >
              🔊 SESİ AÇ
            </button>
          )}

          {!uclVideoMissingOnLocal && (
            <button
              type="button"
              onClick={() => setShowUclIntroOverlay(false)}
              className="absolute bottom-6 right-6 z-20 px-4 py-2 rounded-full bg-black/65 hover:bg-rose-600/90 text-white/90 hover:text-white text-[10px] sm:text-xs font-black uppercase tracking-widest border border-white/25 backdrop-blur-md transition-colors cursor-pointer"
            >
              İNTROYU GEÇ ⏭
            </button>
          )}
        </div>
      )}

      {/* ŞAMPİYONLAR LİGİ GÜNÜ ÜST ÖZEL YAYIN ŞERİDİ */}
      {isUclThemeActive && (
        <div className="mt-2 rounded-2xl border border-indigo-300/50 bg-gradient-to-r from-[#0d1f6e]/95 via-[#18319c]/95 to-[#081245]/95 px-3.5 py-2.5 sm:px-5 sm:py-3 flex items-center justify-between gap-3 shadow-[0_0_32px_rgba(79,70,229,0.45)]">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img
              src="/logos/ucl-dark.png?v=2"
              alt="UEFA Champions League"
              className="w-7 h-7 sm:w-9 sm:h-9 object-contain shrink-0 brightness-125 drop-shadow-[0_0_12px_rgba(255,255,255,0.5)]"
            />
            <div className="min-w-0">
              <div className="text-[9px] sm:text-[10px] font-black uppercase tracking-[0.2em] text-indigo-200">
                UEFA CHAMPIONS LEAGUE • MATCHDAY LIVE
              </div>
              <div className="text-xs sm:text-sm font-black uppercase tracking-wider text-white truncate">
                ŞAMPİYONLAR LİGİ ÖZEL CANLI MERKEZİ
              </div>
            </div>
          </div>
          <img
            src="/logos/ucl-dark.png?v=2"
            alt=""
            className="hidden sm:block w-8 h-8 object-contain shrink-0 opacity-80 brightness-125"
          />
        </div>
      )}

      <div className="w-full flex flex-wrap items-center justify-center sm:justify-end gap-2 pt-3">
        {/* HERKESE AÇIK GLOBAL DÜNYA LİGLERİ KISAYOLU (ALTTAKİ KOTA SADECE ÖNDER ASLAN'DA GÖRÜNÜR) */}
        <a
          href="/ligler"
          title="Gerçek Dünya Puan Cetvelleri, Fikstür, Kadro ve Krallıklar"
          className="flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-[10px] sm:text-xs font-black tracking-wider shadow-md border bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 border-amber-200 cursor-pointer"
        >
          <span>🌍</span>
          <span>DÜNYA LİGLERİ</span>
        </a>

        {isMankoman && (
          <button
            type="button"
            onClick={handleLiveUltraFetch}
            disabled={isManualFetching}
            title="Yalnızca Önder Aslan görebilir • Anlık manuel çekim için tıklayın"
            className={`flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-[10px] sm:text-xs font-black tracking-wider shadow-md border disabled:opacity-50 cursor-pointer ${
              isAutoRadarMode
                ? 'bg-gradient-to-r from-emerald-800 to-teal-800 hover:from-emerald-700 hover:to-teal-700 text-emerald-100 border-emerald-400/70'
                : 'bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-600 hover:to-indigo-600 text-white border-sky-400/70'
            }`}
          >
            <span className={isManualFetching ? 'animate-spin' : ''}>{isAutoRadarMode ? '🟢' : '📡'}</span>
            <span>
              {isManualFetching
                ? 'ÇEKİLİYOR...'
                : isAutoRadarMode
                ? `OTO-RADAR AKTİF (KOTA: ${apiLimitRemaining})`
                : `ULTRA ATEŞLE (KOTA: ${apiLimitRemaining})`}
            </span>
          </button>
        )}

        {/* ÜCRETSİZ MANUEL AYLARDA GAZİ, ULAŞ VE LEVENT KOTA SAYISINI GÖRMEDEN ÇEKİM TETİKLEYEBİLİR */}
        {!isMankoman &&
          !isAutoRadarMode &&
          livePortalSession?.role === 'player' &&
          canTriggerLiveApi(livePortalSession.userId) && (
            <button
              type="button"
              onClick={handleLiveUltraFetch}
              disabled={isManualFetching}
              className="flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-[10px] sm:text-xs font-black tracking-wider shadow-md border bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-600 hover:to-indigo-600 text-white border-sky-400/70 disabled:opacity-50 cursor-pointer"
            >
              <span className={isManualFetching ? 'animate-spin' : ''}>📡</span>
              <span>{isManualFetching ? 'ÇEKİLİYOR...' : 'ULTRA ATEŞLE'}</span>
            </button>
          )}

        {/* 4 KOMUTANIN (ÖNDER, GAZİ, ULAŞ, LEVENT) MANUEL SKOR & ONAY YETKİSİ */}
        {livePortalSession?.role === 'player' && canTriggerLiveApi(livePortalSession.userId) && (
          <button
            type="button"
            onClick={() => {
              setIsScorerManualMode((prev) => !prev);
              setIsLiveAccordionOpen(true);
            }}
            className={`flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-[10px] sm:text-xs font-black tracking-wider shadow-md border transition-all cursor-pointer ${
              isScorerManualMode
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 border-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.5)]'
                : 'bg-[#071126] text-amber-300 border-amber-500/50 hover:border-amber-400 hover:text-white'
            }`}
          >
            <span>✍️</span>
            <span>{isScorerManualMode ? 'MANUEL MOD: AÇIK' : 'MANUEL SKOR GİR'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            const nextMode = !isLiveFocusMode;
            setIsLiveFocusMode(nextMode);
            setOnlyLiveCardsFilter(nextMode);
            if (nextMode) {
              setIsLiveStandingsOpen(false);
              setIsWeekLiveOpen(true);
              setIsLiveAccordionOpen(true);
            }
          }}
          className={`flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-[10px] sm:text-xs font-black tracking-wider shadow-md border transition-all ${
            isLiveFocusMode
              ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.4)]'
              : 'bg-[#071126] text-emerald-300 border-emerald-500/50 hover:border-emerald-400 hover:text-white'
          }`}
        >
          <span>⚡</span>
          <span>{isLiveFocusMode ? 'CANLI MODU: AKTİF' : 'CANLIYA GÖRE AYARLA'}</span>
        </button>

        <button
          onClick={toggleSound}
          className={`flex items-center gap-2 px-4 py-2 rounded-full text-[10px] sm:text-xs font-black tracking-widest shadow-md border cursor-pointer ${
            soundEnabled ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/60' : 'bg-[#071126] text-slate-300 border-blue-900/60'
          }`}
        >
          {soundEnabled ? '🔊 CANLI GOL SESİ: AÇIK' : '🔇 GOL SESİNİ AÇ'}
        </button>

        {(() => {
          const dayCats = selectedDayMatches.map((m) =>
            normLiveKey(String(m.category || ''))
          );
          const hasUclToday = dayCats.some(
            (c) => c.includes('SAMPIYONLAR') || c.includes('CHAMPIONS')
          );
          const hasUelOrUeclToday = dayCats.some(
            (c) =>
              c.includes('AVRUPA LIGI') ||
              c.includes('EUROPA') ||
              c.includes('KONFERANS') ||
              c.includes('CONFERENCE')
          );
          const hasUnlToday = dayCats.some(
            (c) => c.includes('ULUSLAR') || c.includes('NATIONS')
          );

          const detectedIntroSrc = hasUclToday
            ? '/videos/ucl-intro.mp4'
            : hasUelOrUeclToday
            ? '/videos/uel-intro.mp4'
            : hasUnlToday
            ? '/videos/unl-intro.mp4'
            : null;

          // Avrupa/Konferans/Uluslar Ligi gününde günde 1 kez otomatik açılış (ŞL gününü üstteki ana tam ekran intro yönetir, çift ses yapmaz)
          if (detectedIntroSrc && !hasUclToday && isSelectedDayToday && typeof window !== 'undefined') {
            const seenKey = `etml_intro_seen_${effectiveMatchDate}_${detectedIntroSrc}`;
            if (!localStorage.getItem(seenKey) && !activeIntroVideoSrc) {
              setTimeout(() => startTournamentIntro(detectedIntroSrc, seenKey), 250);
            }
          }

          return (
            <>
              {detectedIntroSrc && (
                <button
                  type="button"
                  onClick={() => startTournamentIntro(detectedIntroSrc)}
                  className="flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-[10px] sm:text-xs font-black tracking-wider shadow-md border bg-gradient-to-r from-[#0e1f6b] via-[#162d94] to-[#081240] hover:brightness-110 text-white border-indigo-400/75 cursor-pointer"
                >
                  <span>🎬</span>
                  <span>MAÇ GÜNÜ İNTROSU</span>
                </button>
              )}

              {isLocalhostEnv && (
                <button
                  type="button"
                  onClick={() => startTournamentIntro('/videos/ucl-intro.mp4')}
                  className="flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-[10px] sm:text-xs font-black tracking-wider shadow-[0_0_16px_rgba(99,102,241,0.5)] border bg-gradient-to-r from-indigo-600 via-blue-700 to-purple-700 hover:brightness-110 text-white border-indigo-300 cursor-pointer"
                  title="Sadece localhost:3000 üzerinde görünür"
                >
                  <span>🎬</span>
                  <span>ŞL İNTRO TEST (LOCAL)</span>
                </button>
              )}
            </>
          );
        })()}
      </div>

      {/* TAM EKRAN SİNEMATİK ŞAMPİYONLAR LİGİ / UEFA TV JENERİK KATMANI */}
      {activeIntroVideoSrc && (
        <div className="fixed inset-0 z-[200] bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-3 sm:p-6">
          <div className="relative w-full max-w-4xl rounded-2xl overflow-hidden border-2 border-indigo-400/60 shadow-[0_0_60px_rgba(59,130,246,0.55)] bg-black">
            <div className="absolute top-3 left-3 z-20 flex items-center gap-2 bg-black/70 border border-white/15 px-3 py-1 rounded-full backdrop-blur-md">
              <img
                src="/logos/ucl-dark.png?v=2"
                alt="UCL"
                className="w-5 h-5 object-contain brightness-125"
              />
              <span className="text-[10px] sm:text-xs font-black tracking-widest text-white uppercase">
                ETM LİGİ • ŞAMPİYONLAR LİGİ ÖZEL YAYINI
              </span>
            </div>

            <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
              {introMuted && (
                <button
                  type="button"
                  onClick={() => {
                    if (introVideoRef.current) {
                      introVideoRef.current.muted = false;
                      setIntroMuted(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] sm:text-xs font-black uppercase tracking-wider border border-emerald-300 shadow-lg animate-pulse cursor-pointer"
                >
                  🔊 SESİ AÇ
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveIntroVideoSrc(null)}
                className="px-3.5 py-1.5 rounded-full bg-rose-600/90 hover:bg-rose-500 text-white text-[10px] sm:text-xs font-black uppercase tracking-wider border border-rose-300/80 shadow-lg cursor-pointer"
              >
                ✕ VİDEOYU KAPAT
              </button>
            </div>

            <video
              ref={introVideoRef}
              src={activeIntroVideoSrc}
              playsInline
              autoPlay
              onEnded={() => setActiveIntroVideoSrc(null)}
              onError={() => {
                alert(
                  '⚠️ public/videos/ucl-intro.mp4 dosyası henüz klasöre konulmamış! Dosyayı public/videos/ içine attığında anında oynayacak.'
                );
                setActiveIntroVideoSrc(null);
              }}
              className="w-full aspect-video object-cover bg-black"
            />
          </div>
        </div>
      )}

      {(() => {
        // SADECE GEÇMİŞ HAFTALARIN ESKİ TARİHLERİNİ (15-24 KASIM VB.) GİZLE; DÜN + BUGÜN + YARIN + GELECEK TÜM BÜLTENLERİ TUT
        const parseTabDayMs = (dateStr: string, labelStr: string): number => {
          const s1 = String(dateStr || '').trim();
          const dmy = s1.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
          if (dmy) {
            return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]), 0, 0, 0, 0).getTime();
          }
          const ymd = s1.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
          if (ymd) {
            return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]), 0, 0, 0, 0).getTime();
          }
          const trMonths = [
            'OCAK', 'ŞUBAT', 'MART', 'NİSAN', 'MAYIS', 'HAZİRAN',
            'TEMMUZ', 'AĞUSTOS', 'EYLÜL', 'EKİM', 'KASIM', 'ARALIK'
          ];
          const upper = `${s1} ${String(labelStr || '')}`.toLocaleUpperCase('tr-TR');
          const mMatch = upper.match(
            /(\d{1,2})\s+(OCAK|ŞUBAT|MART|NİSAN|MAYIS|HAZİRAN|TEMMUZ|AĞUSTOS|EYLÜL|EKİM|KASIM|ARALIK)/
          );
          if (mMatch) {
            const mIdx = trMonths.indexOf(mMatch[2]);
            if (mIdx !== -1) {
              const curY = new Date().getFullYear();
              return new Date(curY, mIdx, Number(mMatch[1]), 0, 0, 0, 0).getTime();
            }
          }
          return 0;
        };

        const nowDt = new Date();
        const todayStartMs = new Date(nowDt.getFullYear(), nowDt.getMonth(), nowDt.getDate(), 0, 0, 0, 0).getTime();

        const filteredDateTabs = availableDateTabs.filter((dTab) => {
          const tMs = parseTabDayMs(dTab.dateStr, dTab.label);
          if (!tMs) return true;
          return tMs >= todayStartMs - 86400000 || dTab.liveCount > 0;
        });

        const tabsToRender = filteredDateTabs.length > 0 ? filteredDateTabs : availableDateTabs;

        // Seçili tarih gizlenen eski bir günde kaldıysa otomatik olarak BUGÜNE (yoksa ilk aktif güne) odakla
        if (
          tabsToRender.length > 0 &&
          !tabsToRender.some((t) => t.dateStr === effectiveMatchDate)
        ) {
          const todayTab = tabsToRender.find((t) => parseTabDayMs(t.dateStr, t.label) === todayStartMs);
          const fallbackTab = todayTab || tabsToRender.find((t) => t.liveCount > 0) || tabsToRender[0];
          if (fallbackTab && fallbackTab.dateStr !== selectedMatchDate) {
            setTimeout(() => setSelectedMatchDate(fallbackTab.dateStr), 0);
          }
        }

        return (
          <>
            {tabsToRender.length > 0 && (
              <div className="bg-[#071126]/90 border border-blue-500/30 rounded-2xl p-2 sm:p-2.5 shadow-lg">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {tabsToRender.map((dTab) => {
                    const isSelected = dTab.dateStr === effectiveMatchDate;
                    const hasLive = dTab.liveCount > 0;
                    return (
                      <button
                        key={dTab.dateStr}
                        onClick={() => {
                          setSelectedMatchDate(dTab.dateStr);
                          setIsLiveAccordionOpen(true);
                          setOnlyLiveCardsFilter(false);
                          setIsLiveFocusMode(false);
                        }}
                        className={`shrink-0 flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-wider border cursor-pointer ${
                          isSelected
                            ? hasLive
                              ? 'bg-emerald-600 text-white border-emerald-300'
                              : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-sky-300'
                            : hasLive
                            ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/60'
                            : 'bg-[#040917] text-slate-300 border-blue-900/60 hover:text-white'
                        }`}
                      >
                        <span>{dTab.label}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[9px] font-black ${
                            isSelected ? 'bg-black/35 text-white' : 'bg-blue-950/80 text-sky-300'
                          }`}
                        >
                          {dTab.totalCount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedDayMatches.length === 0 ? (
              <div className="w-full text-center py-10 bg-[#071126]/70 border border-blue-900/40 rounded-2xl">
                <p className="text-slate-300 text-sm font-bold tracking-widest uppercase">
                  {selectedDayLabel} İÇİN PLANLANAN MAÇ BULUNMUYOR
                </p>
              </div>
            ) : (
              <>
                {finishedMatches.length > 0 && (
                  <div className="bg-[#071126]/80 rounded-2xl border border-blue-900/50 shadow-xl overflow-hidden">
                    <button
                      onClick={() => setIsFinishedAccordionOpen(!isFinishedAccordionOpen)}
                      className="w-full flex items-center justify-between px-4 py-3 bg-[#040a18]/80 border-b border-blue-900/40 cursor-pointer"
                    >
                      <div className="flex-1" />
                      <h2 className="text-[10px] sm:text-xs font-black text-sky-200 uppercase tracking-widest text-center">
                        📅 {isSelectedDayToday ? 'GÜNÜN BİTEN MAÇLARI' : `${selectedDayLabel} BİTEN MAÇLAR`} ({finishedMatches.length})
                      </h2>
                      <div className="flex-1 flex justify-end text-sky-300 text-xs">
                        {isFinishedAccordionOpen ? '▲' : '▼'}
                      </div>
                    </button>
                    {isFinishedAccordionOpen && (
                      <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4 items-start bg-[#050b18]/60">
                        {finishedMatches.map((match) => renderMatchCard(match, true))}
                      </div>
                    )}
                  </div>
                )}

                {activeMatches.length > 0 && (
                  <div className="bg-[#071126]/90 rounded-2xl border border-emerald-500/40 shadow-2xl overflow-hidden">
                    <div className="w-full flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-3 bg-emerald-950/30 border-b border-emerald-500/30">
                      <button
                        type="button"
                        onClick={() => setIsLiveAccordionOpen(!isLiveAccordionOpen)}
                        className="flex items-center gap-2 text-left cursor-pointer"
                      >
                        <h2 className="text-xs sm:text-sm font-black text-emerald-400 uppercase tracking-widest">
                          {onlyLiveCardsFilter
                            ? `🟢 SADECE CANLI OYNANANLAR (${currentlyPlayingMatches.length})`
                            : isSelectedDayToday
                            ? `GÜNÜN CANLI MAÇLARI (${activeMatches.length})`
                            : `${selectedDayLabel} MAÇLARI (${activeMatches.length})`}
                        </h2>
                        <span className="text-emerald-300 text-xs">{isLiveAccordionOpen ? '▲' : '▼'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setOnlyLiveCardsFilter((prev) => {
                            const next = !prev;
                            if (!next) setIsLiveFocusMode(false);
                            return next;
                          });
                          setIsLiveAccordionOpen(true);
                        }}
                        className={`px-2.5 py-1 rounded-xl text-[9.5px] sm:text-[10.5px] font-black uppercase tracking-wider border cursor-pointer ${
                          onlyLiveCardsFilter
                            ? 'bg-emerald-600 text-white border-emerald-300'
                            : 'bg-[#040917] text-emerald-300 border-emerald-500/50 hover:text-white'
                        }`}
                      >
                        {onlyLiveCardsFilter
                          ? `TÜMÜNÜ GÖSTER (${activeMatches.length})`
                          : `🟢 SADECE CANLILARI GÖSTER (${currentlyPlayingMatches.length})`}
                      </button>
                    </div>

                    {isLiveAccordionOpen && (
                      <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4 items-start bg-[#050b18]/60">
                        {displayedActiveMatches.length === 0 ? (
                          <div className="col-span-full py-6 text-center text-xs font-black text-slate-300 uppercase">
                            ŞU AN OYNANAN AKTİF CANLI MAÇ YOK (BAŞLAYACAK MAÇLAR İÇİN SAĞ ÜSTTEN TÜMÜNÜ GÖSTER&apos;E BASIN)
                          </div>
                        ) : (
                          displayedActiveMatches.map((match) => renderMatchCard(match, false))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </>
        );
      })()}

      {/* İKİ MÜSTAKİL PUAN BLOĞU SARMALAYICISI (TEKRARLAYAN ÇİFT BAŞLIK TEMİZLENDİ) */}
      <div className="flex flex-col gap-2">
        {/* MÜSTAKİL BLOK 2 (ALTTA - AKTİF HAFTA BÜLTENİ & CANLI PUAN ALANLAR) */}
        {currentWeekBucket && (
          <div className="order-2 bg-gradient-to-b from-[#0a1838] via-[#071126] to-[#050b18] border border-emerald-500/40 rounded-2xl shadow-xl">
            <div
              className={`${
                isWeekLiveOpen
                  ? 'sticky top-16 sm:top-20 z-30 rounded-t-2xl border-b border-slate-800'
                  : 'rounded-2xl'
              } bg-[#071126]/95 backdrop-blur-md px-2.5 py-2.5 sm:px-5 shadow-md`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsWeekLiveOpen(!isWeekLiveOpen)}
                    className="flex flex-wrap items-center gap-1.5 text-left cursor-pointer"
                  >
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span
                        className={`absolute inline-flex h-full w-full rounded-full ${
                          currentWeekBucket.liveCount > 0 ? 'animate-ping bg-emerald-400 opacity-75' : ''
                        }`}
                      />
                      <span
                        className={`relative inline-flex rounded-full h-2 w-2 ${
                          currentWeekBucket.liveCount > 0 ? 'bg-emerald-500' : 'bg-sky-400'
                        }`}
                      />
                    </span>
                    <span className="text-[10.5px] sm:text-xs font-bold text-sky-200/95">
                      <span className="text-emerald-400 font-black">{effectiveBulletinWeek}. HAFTA BÜLTENİ:</span>{' '}
                      <span>
                        {currentWeekBucket.finishedCount} / {currentWeekBucket.totalMatches} maç tamamlandı
                      </span>
                      {currentWeekBucket.liveCount > 0 && (
                        <span className="ml-1.5 text-emerald-400 font-black">• {currentWeekBucket.liveCount} maç canlı</span>
                      )}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#040917] border border-slate-700 text-[9px] font-black text-slate-300">
                      {isWeekLiveOpen ? '▲' : '▼'}
                    </span>
                  </button>

                  {(() => {
                    // Kapanmış bültenin (örn. 44) altındaki eski 0/24 haftaları (41, 42, 43) listeden temizle; sadece 45, 46, 47 gibi kesintisiz aktif/gelecek haftaları tut
                    const sortedAsc = [...activeBulletinWeeks].map(Number).sort((a, b) => a - b);
                    let cleanStartIdx = 0;
                    for (let i = sortedAsc.length - 1; i > 0; i--) {
                      if (sortedAsc[i] - sortedAsc[i - 1] > 1) {
                        cleanStartIdx = i;
                        break;
                      }
                    }
                    const cleanActiveWeeks = sortedAsc.slice(cleanStartIdx);

                    if (
                      cleanActiveWeeks.length > 0 &&
                      !cleanActiveWeeks.includes(Number(effectiveBulletinWeek))
                    ) {
                      setTimeout(() => setSelectedBulletinWeek(cleanActiveWeeks[0]), 0);
                    }

                    if (cleanActiveWeeks.length <= 1) return null;

                    return (
                      <select
                        value={effectiveBulletinWeek}
                        onChange={(e) => {
                          setSelectedBulletinWeek(Number(e.target.value));
                          setIsWeekLiveOpen(true);
                        }}
                        className="bg-[#040917] border border-emerald-500/40 text-emerald-300 text-[9.5px] sm:text-[10.5px] font-black rounded-lg px-1.5 py-0.5 outline-none cursor-pointer"
                      >
                        {cleanActiveWeeks.map((w) => (
                          <option key={w} value={w} className="bg-[#071126] text-white">
                            {w}. Hafta
                          </option>
                        ))}
                      </select>
                    );
                  })()}
                </div>

                {isWeekLiveOpen && (
                  <div className="flex flex-wrap items-center gap-1">
                    {(['MASTER', 'DFO', 'TFF', 'SKOR'] as const).map((wTab) => (
                      <button
                        key={`wsub-${wTab}`}
                        type="button"
                        onClick={() => {
                          setWeekSubTab(wTab);
                          if (wTab === 'MASTER') setWeekMasterMode('DETAYLI');
                          if (wTab === 'SKOR') setWeekSkorMode('DUZ');
                        }}
                        className={`px-2 sm:px-2.5 py-0.5 rounded text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider border transition-colors ${
                          weekSubTab === wTab
                            ? 'bg-emerald-950/80 text-emerald-300 border-emerald-400/80'
                            : 'bg-[#040917] text-slate-400 border-slate-800 hover:text-white'
                        }`}
                      >
                        {wTab}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {isWeekLiveOpen && weekSubTab === 'MASTER' && (
                <div className="flex items-center justify-center gap-1.5 pt-2 mt-1.5 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setWeekMasterMode('DUZ')}
                    className={`px-2.5 py-0.5 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-wider border ${
                      weekMasterMode === 'DUZ'
                        ? 'bg-sky-900/50 text-sky-200 border-sky-400/70'
                        : 'bg-[#040917] text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    MASTER PUAN
                  </button>
                  <button
                    type="button"
                    onClick={() => setWeekMasterMode('DETAYLI')}
                    className={`px-2.5 py-0.5 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-wider border ${
                      weekMasterMode === 'DETAYLI'
                        ? 'bg-sky-900/50 text-white border-sky-300/70'
                        : 'bg-[#040917] text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    DETAYLI MASTER
                  </button>
                </div>
              )}

              {isWeekLiveOpen && weekSubTab === 'SKOR' && (
                <div className="flex flex-wrap items-center justify-center gap-1 pt-2 mt-1.5 border-t border-slate-800/80">
                  {(
                    [
                      { key: 'DUZ', label: 'MASTER SKOR' },
                      { key: 'DETAYLI', label: 'DETAYLI' },
                      { key: 'DFO', label: 'DFO SKOR' },
                      { key: 'TFF', label: 'TFF SKOR' }
                    ] as const
                  ).map((sm) => (
                    <button
                      key={`wskor-${sm.key}`}
                      type="button"
                      onClick={() => setWeekSkorMode(sm.key)}
                      className={`px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-wider border ${
                        weekSkorMode === sm.key
                          ? 'bg-orange-950/60 text-orange-300 border-orange-400/70'
                          : 'bg-[#040917] text-slate-400 border-slate-800 hover:text-white'
                      }`}
                    >
                      {sm.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {isWeekLiveOpen && (
              <div className="px-1 pb-3 sm:px-6 sm:pb-5 pt-1.5">
                {weekSubTab === 'MASTER' && weekMasterMode === 'DUZ' ? (
                  currentWeekBucket.MASTER.length === 0 ? (
                    <div className="text-center py-8 text-slate-400 text-xs font-bold tracking-widest uppercase">
                      {effectiveBulletinWeek}. HAFTADA HENÜZ PUAN ALAN YARIŞMACI BULUNMUYOR
                    </div>
                  ) : (
                    <table className="w-full table-fixed text-left tabular-nums">
                      <thead>
                        <tr className="bg-[#040a18]/90 text-sky-200 border-b border-slate-800 text-[10px] sm:text-xs uppercase tracking-wider font-black">
                          <th className="py-2 px-1.5 sm:px-2 w-[28px] sm:w-14">#</th>
                          <th className="py-2 px-1.5 sm:px-2 text-white">Yarışmacı</th>
                          <th className="py-2 px-2 sm:px-3 w-[88px] sm:w-44 text-right text-sky-300">{effectiveBulletinWeek}.H Puan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {currentWeekBucket.MASTER.map((row) => (
                          <tr key={row.id} className={row.canliMaster > 0 ? 'bg-emerald-950/30 hover:bg-emerald-950/45' : 'hover:bg-blue-900/20'}>
                            <td className="py-2 px-1.5 sm:px-2 font-black text-slate-400 text-[11.5px] sm:text-sm">{row.rank}</td>
                            <td className="py-2 px-1.5 sm:px-2 font-black text-white text-[12px] sm:text-base">
                              <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                                {renderLiveNameWithFlag(row.name, row.id, 24)}
                                {row.canliMaster > 0 && (
                                  <span className="shrink-0 bg-emerald-500/20 border border-emerald-400 text-emerald-300 text-[8.5px] font-black px-1 py-0.5 rounded leading-none">
                                    +{row.canliMaster}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-2 sm:px-3 text-right font-black text-xs sm:text-base text-sky-300">{row.toplamMaster}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )
                ) : weekSubTab === 'MASTER' && weekMasterMode === 'DETAYLI' ? (
                  currentWeekBucket.MASTER.length === 0 ? (
                    <div className="text-center py-8 text-slate-400 text-xs font-bold tracking-widest uppercase">
                      {effectiveBulletinWeek}. HAFTADA HENÜZ PUAN ALAN YARIŞMACI BULUNMUYOR
                    </div>
                  ) : (
                    <table className="w-full table-fixed text-left tabular-nums">
                      <thead>
                        <tr className="bg-[#040a18]/90 text-slate-200 border-b border-slate-800 text-[9px] sm:text-xs uppercase tracking-tight sm:tracking-wider font-black">
                          <th className="py-2 px-1 sm:px-2 w-[22px] sm:w-10 align-bottom">#</th>
                          <th className="py-2 px-1 sm:px-2 text-white align-bottom">Yarışmacı</th>
                          <th className="py-1.5 px-0 w-[24px] sm:w-16 text-center text-sky-400 align-bottom">
                            <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">DFO</span>
                          </th>
                          <th className="py-1.5 px-0 w-[24px] sm:w-16 text-center text-rose-500 align-bottom">
                            <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">TFF</span>
                          </th>
                          <th className="py-1.5 px-0 w-[24px] sm:w-16 text-center text-orange-400 align-bottom">
                            <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">SKOR</span>
                          </th>
                          <th className="py-1.5 px-0 w-[26px] sm:w-20 text-center text-emerald-400 align-bottom">
                            <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">CANLI</span>
                          </th>
                          <th className="py-1.5 px-0.5 sm:px-2 w-[32px] sm:w-24 text-center text-sky-200 bg-sky-500/15 rounded-t align-bottom">
                            <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">MASTER</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {currentWeekBucket.MASTER.map((row) => (
                          <tr key={row.id} className={row.canliMaster > 0 ? 'bg-emerald-950/30 hover:bg-emerald-950/45' : 'hover:bg-blue-900/20'}>
                            <td className="py-2 px-1 sm:px-2 font-black text-slate-400 text-[11px] sm:text-sm">{row.rank}</td>
                            <td className="py-2 px-1 sm:px-2 font-black text-white text-[11px] sm:text-[15px]" title={row.name}>
                              <div className="flex items-center min-w-0 overflow-hidden">
                                {renderLiveNameWithFlag(row.name, row.id, 22)}
                              </div>
                            </td>
                            <td className="py-2 px-0 text-center text-sky-400 font-bold text-[11px] sm:text-sm">{row.toplamDfo}</td>
                            <td className="py-2 px-0 text-center text-rose-500 font-bold text-[11px] sm:text-sm">{row.toplamTff}</td>
                            <td className="py-2 px-0 text-center text-orange-400 font-black text-[11px] sm:text-sm">{row.toplamSkor}</td>
                            <td className="py-2 px-0 text-center font-black text-[9.5px] sm:text-xs">
                              {row.canliMaster > 0 ? (
                                <span className="bg-emerald-500/20 border border-emerald-400 text-emerald-300 px-1 py-0.5 rounded">
                                  +{row.canliMaster}
                                </span>
                              ) : (
                                <span className="text-slate-600">-</span>
                              )}
                            </td>
                            <td className="py-2 px-0.5 sm:px-2 text-center text-sky-200 font-black text-[12px] sm:text-base bg-sky-500/10">
                              {row.toplamMaster}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )
                ) : weekSubTab === 'SKOR' && weekSkorMode === 'DETAYLI' ? (
                  currentWeekBucket.SKOR_MASTER.length === 0 ? (
                    <div className="text-center py-8 text-slate-400 text-xs font-bold tracking-widest uppercase">
                      {effectiveBulletinWeek}. HAFTADA HENÜZ TAM İSABET YAPAN BULUNMUYOR
                    </div>
                  ) : (
                    <table className="w-full table-fixed text-left tabular-nums">
                      <thead>
                        <tr className="bg-[#040a18]/90 text-slate-200 border-b border-slate-800 text-[9px] sm:text-xs uppercase tracking-tight sm:tracking-wider font-black">
                          <th className="py-2 px-1 sm:px-2 w-[22px] sm:w-12 align-bottom">#</th>
                          <th className="py-2 px-1 sm:px-2 text-white align-bottom">Yarışmacı</th>
                          <th className="py-1.5 px-0 w-[25px] sm:w-20 text-center text-sky-400 align-bottom">
                            <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">DFO</span>
                          </th>
                          <th className="py-1.5 px-0 w-[25px] sm:w-20 text-center text-rose-500 align-bottom">
                            <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">TFF</span>
                          </th>
                          <th className="py-1.5 px-0 w-[26px] sm:w-20 text-center text-emerald-400 align-bottom">
                            <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">CANLI</span>
                          </th>
                          <th className="py-1.5 px-0.5 sm:px-2 w-[32px] sm:w-24 text-center text-orange-400 bg-orange-500/15 rounded-t align-bottom">
                            <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">SKOR</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {currentWeekBucket.SKOR_MASTER.map((row) => (
                          <tr key={row.id} className={row.canliSkor > 0 ? 'bg-emerald-950/30 hover:bg-emerald-950/45' : 'hover:bg-blue-900/20'}>
                            <td className="py-2 px-1 sm:px-2 font-black text-slate-400 text-[11px] sm:text-sm">{row.rank}</td>
                            <td className="py-2 px-1 sm:px-2 font-black text-white text-[11px] sm:text-[15px]" title={row.name}>
                              <div className="flex items-center min-w-0 overflow-hidden">
                                {renderLiveNameWithFlag(row.name, row.id, 22)}
                              </div>
                            </td>
                            <td className="py-2 px-0 text-center text-sky-400 font-bold text-[11px] sm:text-sm">{row.toplamDfoSkor}</td>
                            <td className="py-2 px-0 text-center text-rose-500 font-bold text-[11px] sm:text-sm">{row.toplamTffSkor}</td>
                            <td className="py-2 px-0 text-center font-black text-[9.5px] sm:text-xs">
                              {row.canliSkor > 0 ? (
                                <span className="bg-emerald-500/20 border border-emerald-400 text-emerald-300 px-1 py-0.5 rounded">
                                  +{row.canliSkor}
                                </span>
                              ) : (
                                <span className="text-slate-600">-</span>
                              )}
                            </td>
                            <td className="py-2 px-0.5 sm:px-2 text-center text-orange-400 font-black text-[12px] sm:text-base bg-orange-500/10">
                              {row.toplamSkor}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )
                ) : (
                  (() => {
                    const list =
                      weekSubTab === 'DFO'
                        ? currentWeekBucket.DFO
                        : weekSubTab === 'TFF'
                        ? currentWeekBucket.TFF
                        : weekSkorMode === 'DFO'
                        ? currentWeekBucket.SKOR_DFO
                        : weekSkorMode === 'TFF'
                        ? currentWeekBucket.SKOR_TFF
                        : currentWeekBucket.SKOR_MASTER.map((r) => ({
                            id: r.id,
                            name: r.name,
                            rank: r.rank,
                            pts: r.toplamSkor,
                            liveAdd: r.canliSkor
                          }));

                    if (list.length === 0) {
                      return (
                        <div className="text-center py-8 text-slate-400 text-xs font-bold tracking-widest uppercase">
                          {effectiveBulletinWeek}. HAFTADA BU KATEGORİDE HENÜZ PUAN / İSABET BULUNMUYOR
                        </div>
                      );
                    }

                    return (
                      <table className="w-full table-fixed text-left tabular-nums">
                        <thead>
                          <tr className="bg-[#040a18]/90 text-slate-200 border-b border-slate-800 text-[10px] sm:text-xs uppercase tracking-wider font-black">
                            <th className="py-2 px-1.5 sm:px-2 w-[28px] sm:w-14">#</th>
                            <th className="py-2 px-1.5 sm:px-2 text-white">Yarışmacı</th>
                            <th className="py-2 px-2 sm:px-3 w-[88px] sm:w-44 text-right">
                              {weekSubTab === 'DFO' && <span className="text-sky-400">DFO Puan</span>}
                              {weekSubTab === 'TFF' && <span className="text-rose-500">TFF Puan</span>}
                              {weekSubTab === 'SKOR' && weekSkorMode === 'DUZ' && <span className="text-orange-400">Skor</span>}
                              {weekSubTab === 'SKOR' && weekSkorMode === 'DFO' && <span className="text-sky-400">DFO Skor</span>}
                              {weekSubTab === 'SKOR' && weekSkorMode === 'TFF' && <span className="text-rose-500">TFF Skor</span>}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {list.map((row) => (
                            <tr key={row.id} className={row.liveAdd > 0 ? 'bg-emerald-950/30 hover:bg-emerald-950/45' : 'hover:bg-blue-900/20'}>
                              <td className="py-2 px-1.5 sm:px-2 font-black text-slate-400 text-[11.5px] sm:text-sm">{row.rank}</td>
                              <td className="py-2 px-1.5 sm:px-2 font-black text-white text-[12px] sm:text-base">
                                <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                                  {renderLiveNameWithFlag(row.name, row.id, 24)}
                                  {row.liveAdd > 0 && (
                                    <span className="shrink-0 bg-emerald-500/20 border border-emerald-400 text-emerald-300 text-[8.5px] font-black px-1 py-0.5 rounded leading-none">
                                      +{row.liveAdd}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 px-2 sm:px-3 text-right font-black text-xs sm:text-base">
                                {weekSubTab === 'DFO' && <span className="text-sky-400">{row.pts}</span>}
                                {weekSubTab === 'TFF' && <span className="text-rose-500">{row.pts}</span>}
                                {weekSubTab === 'SKOR' && weekSkorMode === 'DUZ' && <span className="text-orange-400">{row.pts}</span>}
                                {weekSubTab === 'SKOR' && weekSkorMode === 'DFO' && <span className="text-sky-400">{row.pts}</span>}
                                {weekSubTab === 'SKOR' && weekSkorMode === 'TFF' && <span className="text-rose-500">{row.pts}</span>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    );
                  })())}
              </div>
            )}
          </div>
        )}

        {/* MÜSTAKİL BLOK 1 (ÜSTTE - CANLI GENEL PUAN DURUMU) */}
        <div className="order-1 bg-gradient-to-b from-[#0a1838] via-[#071126] to-[#050b18] border border-slate-800 rounded-2xl shadow-xl">
          <div
            className={`${
              isLiveStandingsOpen
                ? 'sticky top-16 sm:top-20 z-30 rounded-t-2xl border-b border-slate-800'
                : 'rounded-2xl'
            } bg-[#071126]/95 backdrop-blur-md px-2.5 py-2.5 sm:px-5 shadow-md`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsLiveStandingsOpen(!isLiveStandingsOpen)}
                className="flex items-center gap-2 text-left cursor-pointer"
              >
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span
                    className={`absolute inline-flex h-full w-full rounded-full ${
                      totalActiveLiveMatches > 0 ? 'animate-ping bg-emerald-400 opacity-75' : ''
                    }`}
                  />
                  <span
                    className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                      totalActiveLiveMatches > 0 ? 'bg-emerald-500' : 'bg-sky-400'
                    }`}
                  />
                </span>
                <h2 className="text-xs sm:text-sm font-black text-sky-200 uppercase tracking-wider">
                  CANLI GENEL PUAN DURUMU
                </h2>
                <span className="px-2 py-0.5 rounded bg-[#040917] border border-slate-700 text-[9px] font-black text-slate-300">
                  {isLiveStandingsOpen ? '▲' : '▼'}
                </span>
              </button>

              {isLiveStandingsOpen && (
                <div className="flex flex-wrap gap-1 sm:gap-1.5">
                  {(['MASTER', 'DFO', 'TFF', 'SKOR'] as const).map((tab) => {
                    const isTabActive = liveTableTab === tab;
                    let btnCls = 'bg-[#040917] text-slate-300 border-slate-800 hover:border-slate-600 hover:text-white';
                    if (isTabActive) {
                      if (tab === 'TFF') btnCls = 'bg-rose-700 text-white border-rose-400/80';
                      else if (tab === 'DFO') btnCls = 'bg-blue-700 text-white border-sky-400/80';
                      else if (tab === 'SKOR') btnCls = 'bg-orange-600 text-white border-orange-300/80';
                      else btnCls = 'bg-sky-700 text-white border-sky-300/80';
                    } else if (tab === 'TFF') {
                      btnCls = 'bg-[#040917] text-rose-400 border-slate-800 hover:border-rose-700';
                    } else if (tab === 'DFO') {
                      btnCls = 'bg-[#040917] text-sky-400 border-slate-800 hover:border-sky-700';
                    } else if (tab === 'SKOR') {
                      btnCls = 'bg-[#040917] text-orange-400 border-slate-800 hover:border-orange-700';
                    }
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => {
                          setLiveTableTab(tab);
                          if (tab === 'MASTER') setMasterSubTab('DETAYLI');
                          if (tab === 'SKOR') setSkorSubTab('DUZ');
                        }}
                        className={`px-2.5 sm:px-3 py-1 rounded-lg text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider transition-colors border ${btnCls}`}
                      >
                        {tab}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {isLiveStandingsOpen && liveTableTab === 'MASTER' && (
              <div className="flex items-center justify-center gap-1.5 pt-2 mt-2 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={() => setMasterSubTab('DUZ')}
                  className={`px-2.5 py-0.5 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-wider border ${
                    masterSubTab === 'DUZ'
                      ? 'bg-sky-900/50 text-sky-200 border-sky-400/70'
                      : 'bg-[#040917] text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  MASTER PUAN
                </button>
                <button
                  type="button"
                  onClick={() => setMasterSubTab('DETAYLI')}
                  className={`px-2.5 py-0.5 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-wider border ${
                    masterSubTab === 'DETAYLI'
                      ? 'bg-sky-900/50 text-white border-sky-300/70'
                      : 'bg-[#040917] text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  DETAYLI MASTER
                </button>
              </div>
            )}

            {isLiveStandingsOpen && liveTableTab === 'SKOR' && (
              <div className="flex flex-wrap items-center justify-center gap-1 pt-2 mt-2 border-t border-slate-800/80">
                {(
                  [
                    { key: 'DUZ', label: 'MASTER SKOR' },
                    { key: 'DETAYLI', label: 'DETAYLI' },
                    { key: 'DFO', label: 'DFO SKOR' },
                    { key: 'TFF', label: 'TFF SKOR' }
                  ] as const
                ).map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setSkorSubTab(st.key)}
                    className={`px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-wider border ${
                      skorSubTab === st.key
                        ? 'bg-orange-950/60 text-orange-300 border-orange-400/70'
                        : 'bg-[#040917] text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {isLiveStandingsOpen && (
            <div className="px-1 pb-4 sm:px-6 sm:pb-6 pt-2">
              {liveTableTab === 'MASTER' && masterSubTab === 'DUZ' ? (
                <table className="w-full table-fixed text-left tabular-nums">
                  <thead>
                    <tr className="bg-[#040a18]/90 text-sky-200 border-b border-slate-800 text-[10px] sm:text-xs uppercase tracking-wider font-black">
                      <th className="py-2 px-1.5 sm:px-2 w-[30px] sm:w-14">#</th>
                      <th className="py-2 px-1.5 sm:px-2 text-white">Yarışmacı</th>
                      <th className="py-2 px-2 sm:px-3 w-[88px] sm:w-40 text-right text-sky-300">Master</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {liveStandingsTable.MASTER.map((row) => {
                      const diff = row.kesinSira - row.rankMaster;
                      return (
                        <tr key={row.id} className={row.canliMaster > 0 ? 'bg-emerald-950/30 hover:bg-emerald-950/45' : 'hover:bg-blue-900/20'}>
                          <td className="py-2 px-1.5 sm:px-2 font-black text-slate-400 text-[11.5px] sm:text-sm">
                            <span>{row.rankMaster}</span>
                            {diff > 0 && <span className="ml-0.5 text-[8.5px] text-emerald-400">▲</span>}
                            {diff < 0 && <span className="ml-0.5 text-[8.5px] text-rose-400">▼</span>}
                          </td>
                          <td className="py-2 px-1.5 sm:px-2 font-black text-white text-[12px] sm:text-base">
                            <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                              {renderLiveNameWithFlag(row.name, row.id, 24)}
                              {row.canliMaster > 0 && (
                                <span className="shrink-0 bg-emerald-500/20 border border-emerald-400 text-emerald-300 text-[8.5px] font-black px-1 py-0.5 rounded leading-none">
                                  +{row.canliMaster}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-2 sm:px-3 text-right font-black text-xs sm:text-base text-sky-300">{row.toplamMaster}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : liveTableTab === 'MASTER' && masterSubTab === 'DETAYLI' ? (
                <table className="w-full table-fixed text-left tabular-nums">
                  <thead>
                    <tr className="bg-[#040a18]/90 text-slate-200 border-b border-slate-800 text-[9px] sm:text-xs uppercase tracking-tight sm:tracking-wider font-black">
                      <th className="py-2 px-0.5 sm:px-2 w-[24px] sm:w-10 align-bottom">#</th>
                      <th className="py-2 px-1 sm:px-2 text-white align-bottom">Yarışmacı</th>
                      <th className="py-1.5 px-0 w-[23px] sm:w-14 text-center text-sky-400 align-bottom">
                        <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">DFO</span>
                      </th>
                      <th className="py-1.5 px-0 w-[23px] sm:w-14 text-center text-rose-500 align-bottom">
                        <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">TFF</span>
                      </th>
                      <th className="py-1.5 px-0 w-[22px] sm:w-16 text-center text-emerald-400 align-bottom">
                        <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">BNS</span>
                      </th>
                      <th className="py-1.5 px-0 w-[23px] sm:w-16 text-center text-orange-400 align-bottom">
                        <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">SKOR</span>
                      </th>
                      <th className="py-1.5 px-0 w-[25px] sm:w-20 text-center text-emerald-300 align-bottom">
                        <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">CANLI</span>
                      </th>
                      <th className="py-1.5 px-0.5 sm:px-2 w-[32px] sm:w-24 text-center text-sky-200 bg-sky-500/15 rounded-t align-bottom">
                        <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">MASTER</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {liveStandingsTable.MASTER.map((row) => {
                      const diff = row.kesinSira - row.rankMaster;
                      return (
                        <tr key={row.id} className={row.canliMaster > 0 ? 'bg-emerald-950/30 hover:bg-emerald-950/45' : 'hover:bg-blue-900/20'}>
                          <td className="py-2 px-0.5 sm:px-2 font-black text-slate-400 text-[10.5px] sm:text-sm whitespace-nowrap">
                            <span>{row.rankMaster}</span>
                            {diff > 0 && <span className="text-[7.5px] text-emerald-400">▲</span>}
                            {diff < 0 && <span className="text-[7.5px] text-rose-400">▼</span>}
                          </td>
                          <td className="py-2 px-1 sm:px-2 font-black text-white text-[11px] sm:text-[15px]" title={row.name}>
                            <div className="flex items-center min-w-0 overflow-hidden">
                              {renderLiveNameWithFlag(row.name, row.id, 22)}
                            </div>
                          </td>
                          <td className="py-2 px-0 text-center text-sky-400 font-bold text-[11px] sm:text-sm">{row.toplamDfo}</td>
                          <td className="py-2 px-0 text-center text-rose-500 font-bold text-[11px] sm:text-sm">{row.toplamTff}</td>
                          <td className="py-2 px-0 text-center text-emerald-400 font-bold text-[11px] sm:text-sm">
                            {row.bonus > 0 ? `+${row.bonus}` : '0'}
                          </td>
                          <td className="py-2 px-0 text-center text-orange-400 font-black text-[11px] sm:text-sm">{row.toplamSkor}</td>
                          <td className="py-2 px-0 text-center font-black text-[9.5px] sm:text-xs">
                            {row.canliMaster > 0 ? (
                              <span className="bg-emerald-500/20 border border-emerald-400 text-emerald-300 px-1 py-0.5 rounded">
                                +{row.canliMaster}
                              </span>
                            ) : (
                              <span className="text-slate-600">-</span>
                            )}
                          </td>
                          <td className="py-2 px-0.5 sm:px-2 text-center text-sky-200 font-black text-[12px] sm:text-base bg-sky-500/10">
                            {row.toplamMaster}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : liveTableTab === 'SKOR' && skorSubTab === 'DUZ' ? (
                <table className="w-full table-fixed text-left tabular-nums">
                  <thead>
                    <tr className="bg-[#040a18]/90 text-slate-200 border-b border-slate-800 text-[10px] sm:text-xs uppercase tracking-wider font-black">
                      <th className="py-2 px-1.5 sm:px-2 w-[30px] sm:w-14">#</th>
                      <th className="py-2 px-1.5 sm:px-2 text-white">Yarışmacı</th>
                      <th className="py-2 px-2 sm:px-3 w-[88px] sm:w-40 text-right text-orange-400">Skor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {liveStandingsTable.SKOR_MASTER.map((row) => {
                      const diff = row.prevSkorRank - row.rankSkor;
                      return (
                        <tr key={row.id} className={row.canliSkor > 0 ? 'bg-emerald-950/30 hover:bg-emerald-950/45' : 'hover:bg-blue-900/20'}>
                          <td className="py-2 px-1.5 sm:px-2 font-black text-slate-400 text-[11.5px] sm:text-sm">
                            <span>{row.rankSkor}</span>
                            {diff > 0 && <span className="ml-0.5 text-[8.5px] text-emerald-400">▲</span>}
                            {diff < 0 && <span className="ml-0.5 text-[8.5px] text-rose-400">▼</span>}
                          </td>
                          <td className="py-2 px-1.5 sm:px-2 font-black text-white text-[12px] sm:text-base">
                            <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                              {renderLiveNameWithFlag(row.name, row.id, 24)}
                              {row.canliSkor > 0 && (
                                <span className="shrink-0 bg-emerald-500/20 border border-emerald-400 text-emerald-300 text-[8.5px] font-black px-1 py-0.5 rounded leading-none">
                                  +{row.canliSkor}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-2 sm:px-3 text-right font-black text-xs sm:text-base text-orange-400">{row.toplamSkor}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : liveTableTab === 'SKOR' && skorSubTab === 'DETAYLI' ? (
                <table className="w-full table-fixed text-left tabular-nums">
                  <thead>
                    <tr className="bg-[#040a18]/90 text-slate-200 border-b border-slate-800 text-[9px] sm:text-xs uppercase tracking-tight sm:tracking-wider font-black">
                      <th className="py-2 px-1 sm:px-2 w-[24px] sm:w-12 align-bottom">#</th>
                      <th className="py-2 px-1 sm:px-2 text-white align-bottom">Yarışmacı</th>
                      <th className="py-1.5 px-0 w-[25px] sm:w-20 text-center text-sky-400 align-bottom">
                        <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">DFO</span>
                      </th>
                      <th className="py-1.5 px-0 w-[25px] sm:w-20 text-center text-rose-500 align-bottom">
                        <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">TFF</span>
                      </th>
                      <th className="py-1.5 px-0 w-[26px] sm:w-20 text-center text-emerald-400 align-bottom">
                        <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">CANLI</span>
                      </th>
                      <th className="py-1.5 px-0.5 sm:px-2 w-[32px] sm:w-24 text-center text-orange-400 bg-orange-500/15 rounded-t align-bottom">
                        <span className="inline-block max-sm:[writing-mode:vertical-rl] max-sm:rotate-180 leading-none">SKOR</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {liveStandingsTable.SKOR_MASTER.map((row) => {
                      const diff = row.prevSkorRank - row.rankSkor;
                      return (
                        <tr key={row.id} className={row.canliSkor > 0 ? 'bg-emerald-950/30 hover:bg-emerald-950/45' : 'hover:bg-blue-900/20'}>
                          <td className="py-2 px-1 sm:px-2 font-black text-slate-400 text-[10.5px] sm:text-sm whitespace-nowrap">
                            <span>{row.rankSkor}</span>
                            {diff > 0 && <span className="text-[7.5px] text-emerald-400">▲</span>}
                            {diff < 0 && <span className="text-[7.5px] text-rose-400">▼</span>}
                          </td>
                          <td className="py-2 px-1 sm:px-2 font-black text-white text-[11px] sm:text-[15px]" title={row.name}>
                            <div className="flex items-center min-w-0 overflow-hidden">
                              {renderLiveNameWithFlag(row.name, row.id, 22)}
                            </div>
                          </td>
                          <td className="py-2 px-0 text-center text-sky-400 font-bold text-[11px] sm:text-sm">{row.toplamDfoSkor}</td>
                          <td className="py-2 px-0 text-center text-rose-500 font-bold text-[11px] sm:text-sm">{row.toplamTffSkor}</td>
                          <td className="py-2 px-0 text-center font-black text-[9.5px] sm:text-xs">
                            {row.canliSkor > 0 ? (
                              <span className="bg-emerald-500/20 border border-emerald-400 text-emerald-300 px-1 py-0.5 rounded">
                                +{row.canliSkor}
                              </span>
                            ) : (
                              <span className="text-slate-600">-</span>
                            )}
                          </td>
                          <td className="py-2 px-0.5 sm:px-2 text-center text-orange-400 font-black text-[12px] sm:text-base bg-orange-500/10">
                            {row.toplamSkor}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full table-fixed text-left tabular-nums">
                  <thead>
                    <tr className="bg-[#040a18]/90 text-slate-200 border-b border-slate-800 text-[10px] sm:text-xs uppercase tracking-wider font-black">
                      <th className="py-2 px-1.5 sm:px-2 w-[30px] sm:w-14">#</th>
                      <th className="py-2 px-1.5 sm:px-2 text-white">Yarışmacı</th>
                      <th className="py-2 px-2 sm:px-3 w-[88px] sm:w-40 text-right">
                        {liveTableTab === 'DFO' && <span className="text-sky-400">DFO Puan</span>}
                        {liveTableTab === 'TFF' && <span className="text-rose-500">TFF Puan</span>}
                        {liveTableTab === 'SKOR' && skorSubTab === 'DFO' && <span className="text-sky-400">DFO Skor</span>}
                        {liveTableTab === 'SKOR' && skorSubTab === 'TFF' && <span className="text-rose-500">TFF Skor</span>}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {(liveTableTab === 'DFO'
                      ? liveStandingsTable.DFO
                      : liveTableTab === 'TFF'
                      ? liveStandingsTable.TFF
                      : skorSubTab === 'DFO'
                      ? liveStandingsTable.SKOR_DFO
                      : liveStandingsTable.SKOR_TFF
                    ).map((row) => {
                      const diff = row.prevRank - row.rank;
                      return (
                        <tr key={row.id} className={row.liveAdd > 0 ? 'bg-emerald-950/30 hover:bg-emerald-950/45' : 'hover:bg-blue-900/20'}>
                          <td className="py-2 px-1.5 sm:px-2 font-black text-slate-400 text-[11.5px] sm:text-sm">
                            <span>{row.rank}</span>
                            {diff > 0 && <span className="ml-0.5 text-[8.5px] text-emerald-400">▲</span>}
                            {diff < 0 && <span className="ml-0.5 text-[8.5px] text-rose-400">▼</span>}
                          </td>
                          <td className="py-2 px-1.5 sm:px-2 font-black text-white text-[12px] sm:text-base">
                            <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                              {renderLiveNameWithFlag(row.name, row.id, 24)}
                              {row.liveAdd > 0 && (
                                <span className="shrink-0 bg-emerald-500/20 border border-emerald-400 text-emerald-300 text-[8.5px] font-black px-1 py-0.5 rounded leading-none">
                                  +{row.liveAdd}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-2 sm:px-3 text-right font-black text-xs sm:text-base">
                            {liveTableTab === 'DFO' && <span className="text-sky-400">{row.pts}</span>}
                            {liveTableTab === 'TFF' && <span className="text-rose-500">{row.pts}</span>}
                            {liveTableTab === 'SKOR' && skorSubTab === 'DFO' && <span className="text-sky-400">{row.pts}</span>}
                            {liveTableTab === 'SKOR' && skorSubTab === 'TFF' && <span className="text-rose-500">{row.pts}</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>

      {/* KİŞİYE ÖZEL CANLI GOL SEVİNCİ 🎉 / HÜZÜN 💔 ANİMASYON AFİŞİ */}
      {personalGoalBanner && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[130] w-[92%] max-w-md pointer-events-auto animate-bounce">
          <div
            className={`rounded-3xl border-2 p-4 sm:p-5 text-center shadow-[0_15px_50px_rgba(0,0,0,0.9)] backdrop-blur-md ${
              personalGoalBanner.mood === 'JOY'
                ? 'bg-gradient-to-r from-emerald-900/95 via-green-800/95 to-teal-900/95 border-emerald-300 text-white'
                : personalGoalBanner.mood === 'SAD'
                ? 'bg-gradient-to-r from-rose-950/95 via-red-900/95 to-slate-950/95 border-rose-400 text-rose-100'
                : 'bg-gradient-to-r from-sky-950/95 via-blue-900/95 to-indigo-950/95 border-sky-400 text-sky-100'
            }`}
          >
            <div className="text-3xl sm:text-4xl mb-1">
              {personalGoalBanner.mood === 'JOY'
                ? '🎉⚽🏆🥳'
                : personalGoalBanner.mood === 'SAD'
                ? '💔😢🌧️'
                : '🔥⏳⚽'}
            </div>
            <div className="text-sm sm:text-base font-black uppercase tracking-wider">
              {personalGoalBanner.title}
            </div>
            <div className="text-xs font-bold mt-1 opacity-95">{personalGoalBanner.subtitle}</div>
          </div>
        </div>
      )}

      <PlayerSeasonDossierModal
        playerId={selectedDossierPlayerId}
        onClose={() => setSelectedDossierPlayerId(null)}
        playersDirectory={dossierPlayersDirectory}
        matches={dossierAllMatches}
        weeksBonus={dossierAllWeeks}
        seasonLabel="2026-2027 SEZONU"
      />
    </div>
  );
}