'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getClubLogoUrl } from '@/components/FavoriteTeamSelector';
import { getEliteTheme } from '@/utils/themeEngine';
import { isStrictTffMatch } from '@/utils/tffDetector';
import MatchSquadModal from '@/components/MatchSquadModal';

type VisualMode = 'fotmob' | 'ebook-light' | 'ebook-dark' | 'etml-classic';
type SheetTabId = 'PREVIEW' | 'DETAILS' | 'STATS' | 'LINEUPS' | 'STANDINGS';

export interface SheetBulletinMatch {
  id: number;
  week_num: number;
  category: string;
  date: string;
  time: string;
  homeTeam: string;
  awayTeam: string;
  apiMatchId?: number;
}

interface PlayerBarajMeta {
  barajRemaining: number;
  lastPredAtMs: number;
  barajExempt: boolean;
}

interface H2HMatchItem {
  fixtureId: number;
  timestamp: number;
  date: string;
  leagueName: string;
  homeId: number;
  homeName: string;
  homeLogo: string;
  awayId: number;
  awayName: string;
  awayLogo: string;
  homeGoals: number;
  awayGoals: number;
}

interface SupplementFixturePack {
  fixtureId: number;
  statusShort: string;
  elapsed: number | null;
  roundLabel: string;
  venueName: string;
  referee: string;
  homeTeamId: number;
  awayTeamId: number;
  htHome: number | null;
  htAway: number | null;
  events: any[];
  statistics: any[];
  lineups: any[];
  manOfTheMatch: any | null;
}

interface PlayerEventBadges {
  goals: number;
  assists: number;
  yellow: boolean;
  red: boolean;
  subOutMin: number | null;
  subInMin: number | null;
}

const TR_MONTH_NAMES = [
  '',
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık'
];

const GENERIC_SHARED_CLUB_WORDS = new Set([
  'REAL', 'CLUB', 'UNITED', 'CITY', 'ATHLETIC', 'ATLETICO', 'SPORTING',
  'BORUSSIA', 'EINTRACHT', 'DINAMO', 'DYNAMO', 'UNION', 'RACING', 'INTER',
  'OLYMPIQUE', 'SAINT', 'SANTA', 'RAPID', 'YOUNG', 'LOKOMOTIV', 'CSKA',
  'SPARTA', 'SLAVIA', 'VITORIA', 'MADRID', 'MILAN', 'MILANO', 'MANCHESTER',
  'LONDON', 'ISTANBUL', 'ANKARA', 'IZMIR', 'GLASGOW', 'LISBON', 'SEVILLA',
  'SEVILLE', 'BERLIN', 'PARIS', 'ROMA', 'ROME', 'VIENNA', 'WIEN', 'PRAHA',
  'PRAGUE', 'SOFIA', 'ATHENS', 'BELGRADE', 'SPOR', 'SPORT', 'SPORTS',
  'BELEDIYE', 'BELEDIYESPOR', 'FUTBOL', 'KULUBU'
]);

const CLUB_AFFIXES = new Set([
  'FC', 'FK', 'SK', 'SC', 'CF', 'AC', 'AS', 'CD', 'UD', 'RCD', 'SSC',
  'SV', 'VFB', 'VFL', 'FSV', 'TSG', 'BSC', 'RB', 'KV', 'KRC', 'GNK',
  'HNK', 'NK', 'PFC', 'BALOMPIE', '04', '05', '24', '1461', '1922', '1899', '1903', '1905', '1907', '1928', '1969'
]);

const CLUB_CANONICAL_ALIASES: Record<string, string> = {
  'ATHLETIC BILBAO': 'ATHLETIC CLUB',
  'ATH BILBAO': 'ATHLETIC CLUB',
  'MAN UNITED': 'MANCHESTER UNITED',
  'MAN UTD': 'MANCHESTER UNITED',
  'MAN CITY': 'MANCHESTER CITY',
  'PSG': 'PARIS SAINT GERMAIN',
  'INTER MILAN': 'INTER',
  'INTERNAZIONALE': 'INTER',
  'BAYERN MUNIH': 'BAYERN MUNICH',
  'BAYERN MUNCHEN': 'BAYERN MUNICH',
  'ATL MADRID': 'ATLETICO MADRID',
  'WOLVES': 'WOLVERHAMPTON',
  'WOLVERHAMPTON WANDERERS': 'WOLVERHAMPTON',
  'SPURS': 'TOTTENHAM',
  'TOTTENHAM HOTSPUR': 'TOTTENHAM',
  'NOTTM FOREST': 'NOTTINGHAM FOREST',
  'GLASGOW RANGERS': 'RANGERS',
  'SPORTING LIZBON': 'SPORTING CP'
};

const BARAJ_INACTIVITY_MS = 14 * 86_400_000;

function PlayerAvatarCircle({
  src,
  alt,
  sizeClass = 'w-10 h-10 sm:w-11 sm:h-11',
  borderClass = 'border-2 border-white'
}: {
  src?: string | null;
  alt?: string;
  sizeClass?: string;
  borderClass?: string;
}) {
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${sizeClass} rounded-full bg-white ${borderClass} flex items-end justify-center overflow-hidden shadow-sm shrink-0`}
      >
        <svg viewBox="0 0 24 24" className="w-[82%] h-[82%] text-[#cbd5e1]" fill="currentColor">
          <circle cx="12" cy="8" r="4.2" />
          <path d="M4.5 21c0-4.1 3.3-7.2 7.5-7.2s7.5 3.1 7.5 7.2H4.5z" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt || ''}
      onError={() => setFailed(true)}
      className={`${sizeClass} rounded-full object-cover ${borderClass} bg-white shadow-sm shrink-0`}
    />
  );
}

function translateCardCommentTr(rawComment?: string): string {
  const c = String(rawComment || '').trim().toLowerCase();
  if (!c) return '';
  if (c.includes('foul')) return 'Faul';
  if (c.includes('argument') || c.includes('dissent')) return 'İtiraz';
  if (c.includes('time wasting')) return 'Zaman Geçirme';
  if (c.includes('handball') || c.includes('handling')) return 'Elle Oynama';
  if (c.includes('simulation') || c.includes('diving')) return 'Aldatma';
  if (c.includes('unsportsmanlike')) return 'Sportmenlik Dışı';
  if (c.includes('holding')) return 'Tutma / Çekme';
  if (c.includes('dangerous') || c.includes('rough')) return 'Sert Müdahale';
  if (c.includes('off the ball')) return 'Topsuz Alan';
  if (c.includes('entering') || c.includes('leaving')) return 'İzinsiz Giriş/Çıkış';
  if (c.includes('professional')) return 'Umut Vaat Eden Atak';
  return rawComment || '';
}

function formatPositionLabelTr(rawPos?: string): string {
  const p = String(rawPos || '').trim().toUpperCase();
  if (p.startsWith('G') || p === 'KL') return 'Kaleci';
  if (p.startsWith('D') || p === 'DF') return 'Defans';
  if (p.startsWith('F') || p.startsWith('A') || p === 'FV') return 'Forvet';
  if (p.startsWith('M') || p === 'OS') return 'Orta Saha';
  return 'Yedek';
}

function extractShortPlayerName(fullName: string): string {
  const clean = String(fullName || '').trim();
  if (!clean) return '';
  const parts = clean.split(/\s+/);
  if (parts.length <= 1) return clean;
  const last = parts[parts.length - 1];
  if (last.length <= 2 && parts.length >= 2) {
    return `${parts[parts.length - 2]} ${last}`;
  }
  return last;
}

function posOrderWeight(rawPos?: string): number {
  const p = String(rawPos || '').trim().toUpperCase();
  if (p.startsWith('G') || p === 'KL') return 0;
  if (p.startsWith('D')) return 1;
  if (p.startsWith('M') || p === 'OS') return 2;
  return 3;
}

function buildResilientPitchRows(
  startXI: any[],
  formation: string,
  isAway: boolean,
  photoById: Record<number, string>,
  ratingById: Record<number, string>
): any[][] {
  if (!Array.isArray(startXI) || startXI.length === 0) return [];

  const mappedPlayers = startXI.map((entry: any) => {
    const p = entry?.player || entry || {};
    const pid = Number(p.id || 0);
    const fullName = String(p.name || '');
    return {
      id: pid,
      name: fullName,
      shortName: p.shortName || extractShortPlayerName(fullName),
      number: p.number ?? '',
      pos: String(p.pos || 'M').toUpperCase(),
      grid: String(p.grid || '').trim(),
      photo:
        p.photo ||
        photoById[pid] ||
        (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : ''),
      rating: p.rating || ratingById[pid] || null
    };
  });

  const withValidGrid = mappedPlayers.filter((p) => /^\d+:\d+$/.test(p.grid));
  let rows: any[][] = [];

  if (withValidGrid.length >= 8) {
    const byRow = new Map<number, Array<{ col: number; player: any }>>();
    mappedPlayers.forEach((pl, idx) => {
      const parts = pl.grid.split(':');
      const rNum = parseInt(parts[0], 10) || (idx === 0 ? 1 : 3);
      const cNum = parseInt(parts[1], 10) || idx + 1;
      const arr = byRow.get(rNum) || [];
      arr.push({ col: cNum, player: pl });
      byRow.set(rNum, arr);
    });

    rows = Array.from(byRow.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, list]) =>
        list.sort((x, y) => x.col - y.col).map((item) => item.player)
      );
  } else {
    const sortedByPos = [...mappedPlayers].sort(
      (a, b) => posOrderWeight(a.pos) - posOrderWeight(b.pos)
    );
    const gk = sortedByPos[0];
    const outfield = sortedByPos.slice(1);
    const fmtParts = String(formation || '')
      .split('-')
      .map((n) => parseInt(n.trim(), 10))
      .filter((n) => !isNaN(n) && n > 0);
    const fmtSum = fmtParts.reduce((s, x) => s + x, 0);

    if (gk && fmtParts.length >= 2 && fmtSum === outfield.length) {
      rows.push([gk]);
      let cursor = 0;
      fmtParts.forEach((cnt) => {
        rows.push(outfield.slice(cursor, cursor + cnt));
        cursor += cnt;
      });
    } else {
      const gkList = mappedPlayers.filter((p) => posOrderWeight(p.pos) === 0);
      const dfList = mappedPlayers.filter((p) => posOrderWeight(p.pos) === 1);
      const mfList = mappedPlayers.filter((p) => posOrderWeight(p.pos) === 2);
      const fwList = mappedPlayers.filter((p) => posOrderWeight(p.pos) === 3);
      if (gkList.length > 0) rows.push(gkList);
      if (dfList.length > 0) rows.push(dfList);
      if (mfList.length > 0) rows.push(mfList);
      if (fwList.length > 0) rows.push(fwList);
      if (rows.length <= 1 && mappedPlayers.length >= 11) {
        rows = [
          [mappedPlayers[0]],
          mappedPlayers.slice(1, 5),
          mappedPlayers.slice(5, 9),
          mappedPlayers.slice(9, 11)
        ];
      }
    }
  }

  if (isAway) {
    return [...rows].reverse().map((r) => [...r].reverse());
  }
  return rows;
}

function normalizeRowsForVerticalPitch(rawRows: any[][], isAway: boolean): any[][] {
  if (!Array.isArray(rawRows) || rawRows.length === 0) return [];
  const rows = rawRows.filter((r) => Array.isArray(r) && r.length > 0);
  if (rows.length <= 1) return rows;

  const firstIsGk =
    rows[0].length === 1 &&
    (posOrderWeight(rows[0][0]?.pos) === 0 ||
      rows[rows.length - 1].length > 1 ||
      posOrderWeight(rows[rows.length - 1][0]?.pos) > 0);

  const lastIsGk =
    rows[rows.length - 1].length === 1 &&
    (posOrderWeight(rows[rows.length - 1][0]?.pos) === 0 || rows[0].length > 1);

  if (!isAway) {
    if (!firstIsGk && lastIsGk) {
      return [...rows].reverse();
    }
    return rows;
  }

  if (firstIsGk && !lastIsGk) {
    return [...rows].reverse().map((r) => [...r].reverse());
  }
  return rows;
}

function parseRawFixtureToSupplement(
  raw: any,
  homeNameFallback: string,
  awayNameFallback: string
): SupplementFixturePack | null {
  if (!raw || !raw.fixture?.id) return null;

  const apiHomeId = Number(raw.teams?.home?.id || 0);
  const apiAwayId = Number(raw.teams?.away?.id || 0);
  const apiHomeName = String(raw.teams?.home?.name || homeNameFallback);
  const apiAwayName = String(raw.teams?.away?.name || awayNameFallback);

  const photoById: Record<number, string> = {};
  const ratingById: Record<number, string> = {};
  let bestStar: any | null = null;

  (Array.isArray(raw.players) ? raw.players : []).forEach((teamBlock: any) => {
    const tName = String(teamBlock?.team?.name || '');
    const tLogo = String(teamBlock?.team?.logo || '');
    (Array.isArray(teamBlock?.players) ? teamBlock.players : []).forEach((plObj: any) => {
      const pid = Number(plObj?.player?.id || 0);
      if (!pid) return;
      const photo =
        String(plObj?.player?.photo || '') ||
        `https://media.api-sports.io/football/players/${pid}.png`;
      const st0 = plObj?.statistics?.[0] || {};
      const rtNum = st0?.games?.rating ? parseFloat(String(st0.games.rating)) : 0;
      photoById[pid] = photo;
      if (!isNaN(rtNum) && rtNum > 0) {
        const rtFixed = rtNum.toFixed(1);
        ratingById[pid] = rtFixed;
        if (!bestStar || rtNum > bestStar.ratingNum) {
          bestStar = {
            id: pid,
            name: String(plObj?.player?.name || ''),
            photo,
            teamName: tName,
            teamLogo: tLogo,
            ratingNum: rtNum,
            rating: rtFixed
          };
        }
      }
    });
  });

  const startXiIds = new Set<number>();
  (Array.isArray(raw.lineups) ? raw.lineups : []).forEach((ln: any) => {
    (Array.isArray(ln?.startXI) ? ln.startXI : []).forEach((s: any) => {
      const pid = Number(s?.player?.id || 0);
      if (pid > 0) startXiIds.add(pid);
    });
  });

  const subInMinByPid: Record<number, number> = {};
  let runH = 0;
  let runA = 0;

  const parsedEvents = (Array.isArray(raw.events) ? raw.events : []).map((ev: any) => {
    const evTeamId = Number(ev?.team?.id || 0);
    const isHome =
      (apiHomeId > 0 && evTeamId === apiHomeId) ||
      strictClubsMatch(ev?.team?.name, apiHomeName) ||
      strictClubsMatch(ev?.team?.name, homeNameFallback);

    const elapsed = Number(ev?.time?.elapsed ?? 0);
    const extra = ev?.time?.extra ?? null;
    const type = String(ev?.type || '');
    const detail = String(ev?.detail || '');
    const rawComments = String(ev?.comments || '');
    const lowType = type.toLowerCase();
    const lowDet = detail.toLowerCase();
    const lowComm = rawComments.toLowerCase();

    const pId = Number(ev?.player?.id || 0);
    const aId = Number(ev?.assist?.id || 0);

    if (lowType === 'subst') {
      if (pId > 0 && !startXiIds.has(pId)) subInMinByPid[pId] = elapsed;
      if (aId > 0 && !startXiIds.has(aId)) subInMinByPid[aId] = elapsed;
    }

    let runningScore = '';
    let methodLabel = '';
    if (lowType === 'goal') {
      if (lowDet.includes('missed')) {
        methodLabel = 'Penaltı Kaçırdı';
      } else if (!lowComm.includes('shootout')) {
        if (isHome) runH += 1;
        else runA += 1;
        runningScore = `${runH} - ${runA}`;
        if (lowDet.includes('penalty')) methodLabel = 'Penaltı';
        else if (lowDet.includes('own')) methodLabel = 'Kendi Kalesine';
      } else {
        methodLabel = 'Seri Penaltı';
      }
    } else if (lowType === 'card') {
      methodLabel = translateCardCommentTr(rawComments);
    } else if (lowType === 'var') {
      methodLabel = detail;
    }

    return {
      isHome,
      elapsed,
      extra,
      type,
      detail,
      playerId: pId,
      playerName: String(ev?.player?.name || ''),
      playerPhoto:
        photoById[pId] ||
        (pId > 0 ? `https://media.api-sports.io/football/players/${pId}.png` : ''),
      assistId: aId,
      assistName: String(ev?.assist?.name || ''),
      assistPhoto:
        photoById[aId] ||
        (aId > 0 ? `https://media.api-sports.io/football/players/${aId}.png` : ''),
      runningScore,
      methodLabel
    };
  });

  const rawStatsArr: any[] = Array.isArray(raw.statistics) ? raw.statistics : [];
  let parsedStats: any[] = [];
  if (rawStatsArr.length >= 2) {
    const hStatBlock =
      rawStatsArr.find(
        (s) =>
          (apiHomeId > 0 && Number(s?.team?.id) === apiHomeId) ||
          strictClubsMatch(s?.team?.name, apiHomeName)
      ) || rawStatsArr[0];
    const aStatBlock = rawStatsArr.find((s) => s !== hStatBlock) || rawStatsArr[1];

    const hItems = (Array.isArray(hStatBlock?.statistics) ? hStatBlock.statistics : []).filter(
      (x: any) => x?.value !== null && x?.value !== undefined
    );
    const aItems = Array.isArray(aStatBlock?.statistics) ? aStatBlock.statistics : [];

    if (hItems.length > 0) {
      parsedStats = [
        {
          teamId: Number(hStatBlock?.team?.id || apiHomeId),
          teamName: String(hStatBlock?.team?.name || apiHomeName),
          items: hItems
        },
        {
          teamId: Number(aStatBlock?.team?.id || apiAwayId),
          teamName: String(aStatBlock?.team?.name || apiAwayName),
          items: aItems
        }
      ];
    }
  }

  const rawLineups: any[] = Array.isArray(raw.lineups) ? raw.lineups : [];
  const parsedLineups = rawLineups
    .map((ln: any, idx: number) => {
      const lnTeamId = Number(ln?.team?.id || 0);
      const isAway =
        apiAwayId > 0
          ? lnTeamId === apiAwayId
          : idx === 1 || strictClubsMatch(ln?.team?.name, awayNameFallback);
      const formation = String(ln?.formation || '');
      const startXI = Array.isArray(ln?.startXI) ? ln.startXI : [];
      const pitchRows = buildResilientPitchRows(
        startXI,
        formation,
        isAway,
        photoById,
        ratingById
      );

      const substitutes = (Array.isArray(ln?.substitutes) ? ln.substitutes : []).map(
        (sub: any) => {
          const p = sub?.player || {};
          const pid = Number(p.id || 0);
          return {
            id: pid,
            name: String(p.name || ''),
            number: p.number ?? '',
            pos: String(p.pos || ''),
            photo:
              photoById[pid] ||
              (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : ''),
            rating: ratingById[pid] || null,
            subInMin: subInMinByPid[pid] || null
          };
        }
      );

      return {
        teamId: lnTeamId,
        teamName: String(ln?.team?.name || (isAway ? apiAwayName : apiHomeName)),
        teamLogo: String(ln?.team?.logo || ''),
        formation,
        coachName: String(ln?.coach?.name || ''),
        coachPhoto:
          String(ln?.coach?.photo || '') ||
          (Number(ln?.coach?.id || 0) > 0
            ? `https://media.api-sports.io/football/coachs/${Number(ln.coach.id)}.png`
            : ''),
        isAway,
        pitchRows,
        substitutes
      };
    })
    .filter((ln) => ln.pitchRows.length > 0 || ln.substitutes.length > 0);

  return {
    fixtureId: Number(raw.fixture.id),
    statusShort: String(raw.fixture?.status?.short || 'NS').toUpperCase(),
    elapsed:
      raw.fixture?.status?.elapsed !== null && raw.fixture?.status?.elapsed !== undefined
        ? Number(raw.fixture.status.elapsed)
        : null,
    roundLabel: String(raw.league?.round || ''),
    venueName: String(raw.fixture?.venue?.name || ''),
    referee: String(raw.fixture?.referee || ''),
    homeTeamId: apiHomeId,
    awayTeamId: apiAwayId,
    htHome: raw.score?.halftime?.home ?? null,
    htAway: raw.score?.halftime?.away ?? null,
    events: parsedEvents,
    statistics: parsedStats,
    lineups: parsedLineups,
    manOfTheMatch: bestStar
  };
}

function translateInjuryReasonTr(rawReason: string, rawType: string): string {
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
}

function calcPts(winnerCount: number): number {
  if (winnerCount === 1) return 12;
  if (winnerCount === 2) return 6;
  if (winnerCount === 3) return 5;
  if (winnerCount === 4) return 4;
  if (winnerCount === 5) return 3;
  if (winnerCount === 6) return 2;
  if (winnerCount >= 7) return 1;
  return 0;
}

function getEffBarajRem(meta: PlayerBarajMeta | undefined, refNowMs: number): number {
  if (!meta) return 0;
  if (meta.barajRemaining > 0) return meta.barajRemaining;
  if (meta.barajExempt && !meta.lastPredAtMs) return 0;
  if (!meta.lastPredAtMs || refNowMs - meta.lastPredAtMs > BARAJ_INACTIVITY_MS) {
    return 24;
  }
  return 0;
}

function normSimple(raw?: string | null): string {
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

function cleanCanonicalClub(raw?: string | null): string {
  const base = normSimple(raw);
  if (!base) return '';
  if (CLUB_CANONICAL_ALIASES[base]) return CLUB_CANONICAL_ALIASES[base];
  const tokens = base.split(' ').filter((t) => t && !CLUB_AFFIXES.has(t));
  const joined = tokens.join(' ').trim() || base;
  return CLUB_CANONICAL_ALIASES[joined] || joined;
}

function strictClubsMatch(a?: string | null, b?: string | null): boolean {
  const ca = cleanCanonicalClub(a);
  const cb = cleanCanonicalClub(b);
  if (!ca || !cb) return false;
  if (ca === cb) return true;

  if ((ca === 'MILAN' && cb.includes('INTER')) || (cb === 'MILAN' && ca.includes('INTER'))) {
    return false;
  }
  if ((ca === 'PARIS' && cb.includes('GERMAIN')) || (cb === 'PARIS' && ca.includes('GERMAIN'))) {
    return false;
  }

  const wordsA = ca.split(' ');
  const wordsB = cb.split(' ');
  if (
    wordsA.length === 1 &&
    ca.length >= 5 &&
    !GENERIC_SHARED_CLUB_WORDS.has(ca) &&
    wordsB.includes(ca)
  ) {
    return true;
  }
  if (
    wordsB.length === 1 &&
    cb.length >= 5 &&
    !GENERIC_SHARED_CLUB_WORDS.has(cb) &&
    wordsA.includes(cb)
  ) {
    return true;
  }

  const distinctA = wordsA.filter((w) => w.length >= 5 && !GENERIC_SHARED_CLUB_WORDS.has(w));
  const distinctB = wordsB.filter((w) => w.length >= 5 && !GENERIC_SHARED_CLUB_WORDS.has(w));
  if (distinctA.length > 0 && distinctB.length > 0) {
    return distinctA.every((w) => distinctB.includes(w)) || distinctB.every((w) => distinctA.includes(w));
  }

  return false;
}

function findStandingRowForClub(
  rows: any[],
  targetTeamId?: number | null,
  targetTeamName?: string | null
): any | null {
  if (!Array.isArray(rows) || rows.length === 0) return null;

  const numId = Number(targetTeamId || 0);
  if (numId > 0) {
    const exactIdHit = rows.find((r) => Number(r?.teamId) === numId);
    if (exactIdHit) return exactIdHit;
  }

  const targetCanon = cleanCanonicalClub(targetTeamName);
  if (!targetCanon) return null;

  const exactNameHit = rows.find((r) => cleanCanonicalClub(r?.teamName) === targetCanon);
  if (exactNameHit) return exactNameHit;

  return rows.find((r) => strictClubsMatch(r?.teamName, targetTeamName)) || null;
}

function formatDatePillTr(dateStr?: string, fallbackText?: string): string {
  const clean = String(dateStr || '').trim();
  const parts = clean.split('.');
  if (parts.length === 3) {
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const year = parseInt(parts[2], 10);
    const nowYear = new Date().getFullYear();
    if (day > 0 && month >= 1 && month <= 12) {
      return year && year !== nowYear
        ? `${day} ${TR_MONTH_NAMES[month]} ${year}`
        : `${day} ${TR_MONTH_NAMES[month]}`;
    }
  }
  if (fallbackText) {
    return fallbackText.split(' ')[0]
      ? fallbackText.replace(/,\s*\d{2}:\d{2}$/, '').trim()
      : fallbackText;
  }
  return clean || 'Maç Günü';
}

function formatRemainingShortTr(kickoffMs: number, nowMs: number): string {
  if (!kickoffMs || kickoffMs <= nowMs) return 'Başlamak üzere';
  const totalMins = Math.max(1, Math.floor((kickoffMs - nowMs) / 60_000));
  const days = Math.floor(totalMins / 1440);
  const hrs = Math.floor((totalMins % 1440) / 60);
  const mins = totalMins % 60;

  if (days > 0) {
    return hrs > 0 ? `${days} gün ${hrs} sa` : `${days} gün`;
  }
  if (hrs > 0) {
    return mins > 0 ? `${hrs} sa ${mins} dk` : `${hrs} sa`;
  }
  return `${mins} dk`;
}

function translateApiRoundTr(rawRound?: string, fallbackWeek?: number): string {
  const r = String(rawRound || '').trim();
  if (!r) return fallbackWeek ? `${fallbackWeek}. Hafta` : '';

  const nthRound = r.match(/^(\d+)(?:st|nd|rd|th)\s+Round$/i);
  if (nthRound) return `${nthRound[1]}. Tur`;

  const numMatch = r.match(/(\d+)\s*$/);
  const low = r.toLowerCase();

  if (
    low.includes('regular season') ||
    low.includes('1st phase') ||
    low.includes('2nd phase') ||
    low.includes('league stage') ||
    low.includes('matchday') ||
    low.includes('round -')
  ) {
    if (numMatch) return `${numMatch[1]}. Hafta`;
  }
  if (low.includes('group') && numMatch) return `Grup · ${numMatch[1]}. Maç`;
  if (low.includes('round of 16') || low.includes('8th finals')) return 'Son 16 Turu';
  if (low.includes('round of 32') || low.includes('16th finals')) return 'Son 32 Turu';
  if (low.includes('quarter')) return 'Çeyrek Final';
  if (low.includes('semi')) return 'Yarı Final';
  if (low === 'final') return 'Final';
  if (low.includes('play-off') || low.includes('playoffs')) return 'Play-Off';
  if (low.includes('qualifying') || low.includes('qualification')) {
    return numMatch ? `${numMatch[1]}. Eleme Turu` : 'Eleme Turu';
  }
  return r;
}

function extractRedCountFromEvents(evList: any[]): number {
  if (!Array.isArray(evList) || evList.length === 0) return 0;
  const seen = new Set<string>();
  evList.forEach((ev: any) => {
    if (!ev || String(ev.type || '').toLowerCase() !== 'card') return;
    const det = String(ev.detail || '').toLowerCase();
    if (det.includes('red') || det.includes('second yellow')) {
      const pName = normSimple(ev.player?.name || ev.playerName || '');
      const el = Number(ev.time?.elapsed ?? ev.elapsed ?? 0);
      seen.add(pName || `m:${el}`);
    }
  });
  return seen.size;
}

export interface FotmobMatchCenterSheetProps {
  isOpen: boolean;
  onClose: () => void;
  visualMode: VisualMode;
  nowMs: number;

  bulletinMatch: SheetBulletinMatch | null;
  siblingMatches: SheetBulletinMatch[];
  onSelectSiblingMatch: (nextMatch: SheetBulletinMatch) => void;
  getMatchState: (m: SheetBulletinMatch) => any;

  modalData: any;
  modalLoading: boolean;
  fallbackCategory: string;

  sessionUserId: string;
  sessionUserName: string;
  isAdminUser: boolean;
  isFrictionUser: boolean;
  excludedIds: Set<string>;
  accountsMap: Record<string, { name: string; favTeam: string }>;
  summaryRows: Array<{ user_id: string; oyuncu_adi: string }>;
  predictionsMap: Record<string, string>;
  predBarajMap: Record<string, boolean>;
  barajMetaMap: Record<string, PlayerBarajMeta>;
  matchInsightsMap: Record<string, any>;

  isFavorite: boolean;
  onToggleFavorite: () => void;
  savingPredKey: string | null;
  onStepPrediction: (
    weekNum: number,
    matchIdx: number,
    side: 'home' | 'away',
    delta: 1 | -1
  ) => void;
  onDirectScorePick: (weekNum: number, matchIdx: number, scoreStr: string) => void;
  onJumpToPredictionTab: (match: SheetBulletinMatch) => void;
  onOpenContestantDossier: (uid: string) => void;
  onOpenPlayerProfile: (
    playerId: number,
    playerName?: string,
    playerPhoto?: string,
    teamName?: string,
    teamLogo?: string
  ) => void;
  onOpenThemeStudio: (categoryName: string) => void;

  formatEntityName: (rawName: string) => string;
  formatPersonName: (rawName: string) => string;
  renderLeagueLogo: (category: string, forDarkBg: boolean, className: string) => React.ReactNode;
  renderChampionBadge: (rawName: string) => React.ReactNode;
}

export default function FotmobMatchCenterSheet({
  isOpen,
  onClose,
  visualMode,
  nowMs,
  bulletinMatch,
  siblingMatches,
  onSelectSiblingMatch,
  getMatchState,
  modalData,
  modalLoading,
  fallbackCategory,
  sessionUserId,
  isAdminUser,
  isFrictionUser,
  excludedIds,
  accountsMap,
  summaryRows,
  predictionsMap,
  predBarajMap,
  barajMetaMap,
  matchInsightsMap,
  isFavorite,
  onToggleFavorite,
  savingPredKey,
  onStepPrediction,
  onDirectScorePick,
  onJumpToPredictionTab,
  onOpenContestantDossier,
  onOpenPlayerProfile,
  onOpenThemeStudio,
  formatEntityName,
  formatPersonName,
  renderLeagueLogo,
  renderChampionBadge
}: FotmobMatchCenterSheetProps) {
  const [activeTab, setActiveTab] = useState<SheetTabId>('PREVIEW');
  const [showPossible, setShowPossible] = useState<boolean>(true);
  const [showEliminated, setShowEliminated] = useState<boolean>(false);
  const [showInlinePredEditor, setShowInlinePredEditor] = useState<boolean>(false);

  const [directH2hList, setDirectH2hList] = useState<H2HMatchItem[]>([]);
  const [h2hLoading, setH2hLoading] = useState<boolean>(false);

  const [supplementPack, setSupplementPack] = useState<SupplementFixturePack | null>(null);
  const [supplementLoading, setSupplementLoading] = useState<boolean>(false);
  const lastManualCheckMsRef = useRef<number>(0);

  const [lazyInjuries, setLazyInjuries] = useState<any[]>([]);
  const [injuriesFetchedForId, setInjuriesFetchedForId] = useState<number>(0);
  const [probableLineups, setProbableLineups] = useState<any[]>([]);
  const [probableLoading, setProbableLoading] = useState<boolean>(false);
  const [probableFetchedKey, setProbableFetchedKey] = useState<string>('');

  const matchIdentityKey = bulletinMatch
    ? `${bulletinMatch.week_num}-${bulletinMatch.id}`
    : String(modalData?.fixtureId || modalData?.id || 'none');

  useEffect(() => {
    setActiveTab('PREVIEW');
    setShowPossible(true);
    setShowEliminated(false);
    setShowInlinePredEditor(false);
    setDirectH2hList([]);
    setSupplementPack(null);
    setSupplementLoading(false);
    setLazyInjuries([]);
    setInjuriesFetchedForId(0);
    setProbableLineups([]);
    setProbableLoading(false);
    setProbableFetchedKey('');
  }, [matchIdentityKey]);

  const homeNameRaw = bulletinMatch?.homeTeam || modalData?.homeTeam?.name || 'Ev Sahibi';
  const awayNameRaw = bulletinMatch?.awayTeam || modalData?.awayTeam?.name || 'Deplasman';

  const st = useMemo(
    () => (bulletinMatch ? getMatchState(bulletinMatch) : null),
    [bulletinMatch, getMatchState, nowMs]
  );

  const modalStShort = String(
    supplementPack?.statusShort || modalData?.statusShort || ''
  ).toUpperCase();
  const isLiveNow = st
    ? Boolean(st.isLive)
    : ['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE'].includes(modalStShort);
  const isFinNow = st
    ? Boolean(st.isFin)
    : ['FT', 'AET', 'PEN', 'FINISHED'].includes(modalStShort);

  const dispHScore = st
    ? st.hScore
    : modalData?.goalsHome !== null && modalData?.goalsHome !== undefined
    ? String(modalData.goalsHome)
    : '-';
  const dispAScore = st
    ? st.aScore
    : modalData?.goalsAway !== null && modalData?.goalsAway !== undefined
    ? String(modalData.goalsAway)
    : '-';
  const showScoreCenter = (isLiveNow || isFinNow) && dispHScore !== '-' && dispAScore !== '-';

  const candidateFixtureId = useMemo(() => {
    const candidates = [
      supplementPack?.fixtureId,
      modalData?.fixtureId,
      bulletinMatch?.apiMatchId,
      st?.lv?.api_match_id,
      st?.off?.api_match_id,
      modalData?.id
    ];
    for (const c of candidates) {
      const num = Number(c || 0);
      if (num >= 100_000) return num;
    }
    return 0;
  }, [
    supplementPack?.fixtureId,
    modalData?.fixtureId,
    modalData?.id,
    bulletinMatch?.apiMatchId,
    st?.lv?.api_match_id,
    st?.off?.api_match_id
  ]);

  const parentHasLineups =
    Array.isArray(modalData?.lineups) &&
    modalData.lineups.length > 0 &&
    Array.isArray(modalData.lineups[0]?.pitchRows) &&
    modalData.lineups[0].pitchRows.length > 0;

  const parentHasStats =
    Array.isArray(modalData?.statistics) &&
    modalData.statistics.length >= 2 &&
    ((modalData.statistics[0]?.items?.length || 0) > 0 ||
      (modalData.statistics[0]?.statistics?.length || 0) > 0);

  const fetchSupplementFixture = useCallback(
    async (isManualTap = false) => {
      if (!isOpen) return;
      if (isManualTap) {
        if (Date.now() - lastManualCheckMsRef.current < 35_000) return;
        lastManualCheckMsRef.current = Date.now();
      }

      const statusHint = isFinNow ? 'FT' : isLiveNow ? 'LIVE' : 'NS';
      const bucketSec = isLiveNow ? 180 : 90;
      const sharedBucket = Math.floor(Date.now() / (bucketSec * 1000));

      let reqUrl = '';
      if (candidateFixtureId >= 100_000) {
        reqUrl = `/api/lig-tablosu?proxyFixture=${candidateFixtureId}&status=${statusHint}&cb=${sharedBucket}`;
      } else if (bulletinMatch?.date && homeNameRaw && awayNameRaw) {
        reqUrl = `/api/lig-tablosu?proxyFixture=resolve&resolveDate=${encodeURIComponent(
          bulletinMatch.date
        )}&home=${encodeURIComponent(homeNameRaw)}&away=${encodeURIComponent(
          awayNameRaw
        )}&status=${statusHint}&cb=${sharedBucket}`;
      }

      if (!reqUrl) return;

      setSupplementLoading(true);
      try {
        const res = await fetch(reqUrl);
        if (!res.ok) return;
        const json = await res.json();
        const rawFix = json?.response?.[0];
        const parsed = parseRawFixtureToSupplement(rawFix, homeNameRaw, awayNameRaw);
        if (parsed) {
          setSupplementPack(parsed);
        }
      } catch {
      } finally {
        setSupplementLoading(false);
      }
    },
    [
      isOpen,
      isFinNow,
      isLiveNow,
      candidateFixtureId,
      bulletinMatch?.date,
      homeNameRaw,
      awayNameRaw
    ]
  );

  useEffect(() => {
    if (!isOpen) return;

    const withinLineupWindow =
      isLiveNow ||
      isFinNow ||
      (st?.kMs > 0 && st.kMs - Date.now() <= 65 * 60_000) ||
      activeTab === 'LINEUPS' ||
      activeTab === 'STATS' ||
      activeTab === 'DETAILS';

    const needsMissingData =
      !parentHasLineups || ((isLiveNow || isFinNow) && !parentHasStats);

    if (withinLineupWindow && (needsMissingData || isLiveNow)) {
      fetchSupplementFixture(false);
    }

    if (!isLiveNow) return;
    const liveTimer = setInterval(() => {
      fetchSupplementFixture(false);
    }, 180_000);
    return () => clearInterval(liveTimer);
  }, [
    isOpen,
    matchIdentityKey,
    isLiveNow,
    isFinNow,
    st?.kMs,
    activeTab,
    parentHasLineups,
    parentHasStats,
    fetchSupplementFixture
  ]);

  const effectiveLineups = useMemo(() => {
    if (supplementPack && supplementPack.lineups.length > 0) {
      return supplementPack.lineups;
    }
    if (parentHasLineups) {
      return modalData.lineups;
    }
    if (Array.isArray(modalData?.lineups) && modalData.lineups.length > 0) {
      return modalData.lineups
        .map((ln: any, idx: number) => {
          if (Array.isArray(ln.pitchRows) && ln.pitchRows.length > 0) return ln;
          const isAway = ln.isAway !== undefined ? Boolean(ln.isAway) : idx === 1;
          const rows = buildResilientPitchRows(
            ln.startXI || [],
            ln.formation || '',
            isAway,
            {},
            {}
          );
          return { ...ln, isAway, pitchRows: rows };
        })
        .filter((ln: any) => (ln.pitchRows || []).length > 0);
    }
    return [];
  }, [supplementPack, parentHasLineups, modalData?.lineups]);

  // 0 API KOTASI İLE KADRO HAVUZUNDAN OYUNCU FOTOĞRAFI VE ID EŞLEŞTİRİCİ
  // Maç Olaylarında hem kart/gol görenlerin hem de giren/çıkan oyuncuların fotoğraflarını eksiksiz bulur
  const lineupPlayerDirectory = useMemo(() => {
    const byId = new Map<number, { id: number; name: string; photo: string; isHome: boolean }>();
    const list: Array<{
      id: number;
      normFull: string;
      normSurname: string;
      photo: string;
      isHome: boolean;
    }> = [];

    const registerPlayer = (rawP: any, isHome: boolean) => {
      if (!rawP) return;
      const pid = Number(rawP.id || rawP.player?.id || 0);
      const name = String(rawP.name || rawP.player?.name || '').trim();
      const photo =
        String(rawP.photo || rawP.player?.photo || '').trim() ||
        (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : '');
      if (!pid && !name) return;

      if (pid > 0 && !byId.has(pid)) {
        byId.set(pid, { id: pid, name, photo, isHome });
      }
      const normFull = normSimple(name);
      const normSurname = normSimple(extractShortPlayerName(name));
      if (normFull) {
        list.push({ id: pid, normFull, normSurname, photo, isHome });
      }
    };

    effectiveLineups.forEach((ln: any, idx: number) => {
      const isHome = ln?.isAway !== undefined ? !ln.isAway : idx === 0;
      (Array.isArray(ln?.pitchRows) ? ln.pitchRows : []).forEach((row: any[]) => {
        (Array.isArray(row) ? row : []).forEach((p) => registerPlayer(p, isHome));
      });
      (Array.isArray(ln?.startXI) ? ln.startXI : []).forEach((p: any) =>
        registerPlayer(p, isHome)
      );
      (Array.isArray(ln?.substitutes) ? ln.substitutes : []).forEach((p: any) =>
        registerPlayer(p, isHome)
      );
    });

    return { byId, list };
  }, [effectiveLineups]);

  const resolveEventPlayerMedia = useCallback(
    (
      rawId?: number | null,
      rawName?: string | null,
      rawPhoto?: string | null,
      preferHome?: boolean
    ): { id: number; photo: string } => {
      const numId = Number(rawId || 0);
      if (rawPhoto && String(rawPhoto).startsWith('http')) {
        return { id: numId, photo: String(rawPhoto) };
      }
      if (numId > 0) {
        const hit = lineupPlayerDirectory.byId.get(numId);
        return {
          id: numId,
          photo: hit?.photo || `https://media.api-sports.io/football/players/${numId}.png`
        };
      }

      const targetFull = normSimple(rawName);
      if (!targetFull) return { id: 0, photo: '' };
      const targetSurname = normSimple(extractShortPlayerName(String(rawName || '')));

      const pool =
        preferHome !== undefined
          ? [
              ...lineupPlayerDirectory.list.filter((x) => x.isHome === preferHome),
              ...lineupPlayerDirectory.list.filter((x) => x.isHome !== preferHome)
            ]
          : lineupPlayerDirectory.list;

      const exact = pool.find((x) => x.normFull === targetFull);
      if (exact) return { id: exact.id, photo: exact.photo };

      const surnameHit = pool.find(
        (x) =>
          (targetSurname.length >= 3 && x.normSurname === targetSurname) ||
          x.normFull.endsWith(` ${targetSurname}`) ||
          targetFull.endsWith(` ${x.normSurname}`)
      );
      if (surnameHit) return { id: surnameHit.id, photo: surnameHit.photo };

      return { id: 0, photo: '' };
    },
    [lineupPlayerDirectory]
  );

  const effectiveStatistics = useMemo(() => {
    if (supplementPack && supplementPack.statistics.length >= 2) {
      return supplementPack.statistics;
    }
    if (Array.isArray(modalData?.statistics) && modalData.statistics.length >= 2) {
      return modalData.statistics.map((s: any) => ({
        ...s,
        items: Array.isArray(s?.items)
          ? s.items
          : Array.isArray(s?.statistics)
          ? s.statistics
          : []
      }));
    }
    return [];
  }, [supplementPack, modalData?.statistics]);

  const mdlEvents: any[] = useMemo(() => {
    const parentEv = Array.isArray(modalData?.events) ? modalData.events : [];
    const supEv = supplementPack?.events || [];
    return supEv.length >= parentEv.length && supEv.length > 0 ? supEv : parentEv;
  }, [modalData?.events, supplementPack?.events]);

  const playerEventBadgesMap = useMemo(() => {
    const byId = new Map<number, PlayerEventBadges>();
    const bySurname = new Map<string, PlayerEventBadges>();

    const ensure = (pid: number, name: string): PlayerEventBadges => {
      if (pid > 0 && byId.has(pid)) return byId.get(pid)!;
      const sKey = normSimple(extractShortPlayerName(name));
      if (pid <= 0 && sKey && bySurname.has(sKey)) return bySurname.get(sKey)!;

      const fresh: PlayerEventBadges = {
        goals: 0,
        assists: 0,
        yellow: false,
        red: false,
        subOutMin: null,
        subInMin: null
      };
      if (pid > 0) byId.set(pid, fresh);
      if (sKey) bySurname.set(sKey, fresh);
      return fresh;
    };

    mdlEvents.forEach((ev: any) => {
      const type = String(ev?.type || '').toLowerCase();
      const det = String(ev?.detail || '').toLowerCase();
      const pId = Number(ev?.playerId || 0);
      const pName = String(ev?.playerName || '');
      const aId = Number(ev?.assistId || 0);
      const aName = String(ev?.assistName || '');
      const min = Number(ev?.elapsed || 0);

      if (type === 'goal' && !det.includes('missed') && !det.includes('own')) {
        if (pId > 0 || pName) ensure(pId, pName).goals += 1;
        if (aId > 0 || aName) ensure(aId, aName).assists += 1;
      } else if (type === 'card') {
        if (pId > 0 || pName) {
          const item = ensure(pId, pName);
          if (det.includes('red') || det.includes('second')) item.red = true;
          else if (det.includes('yellow')) item.yellow = true;
        }
      } else if (type === 'subst') {
        if (pId > 0 || pName) ensure(pId, pName).subOutMin = min;
        if (aId > 0 || aName) ensure(aId, aName).subInMin = min;
      }
    });

    return { byId, bySurname };
  }, [mdlEvents]);

  const getBadgesForPlayer = useCallback(
    (p: any): PlayerEventBadges | null => {
      const pid = Number(p?.id || 0);
      if (pid > 0 && playerEventBadgesMap.byId.has(pid)) {
        return playerEventBadgesMap.byId.get(pid)!;
      }
      const sKey = normSimple(p?.shortName || extractShortPlayerName(p?.name || ''));
      if (sKey && playerEventBadgesMap.bySurname.has(sKey)) {
        return playerEventBadgesMap.bySurname.get(sKey)!;
      }
      return null;
    },
    [playerEventBadgesMap]
  );

  const effectiveVenueName = modalData?.venueName || supplementPack?.venueName || '';
  const effectiveReferee = modalData?.referee || supplementPack?.referee || '';
  const effectiveManOfTheMatch =
    modalData?.manOfTheMatch || supplementPack?.manOfTheMatch || null;

  const rawStandingsRows: any[] = Array.isArray(modalData?.standingsRows)
    ? modalData.standingsRows
    : [];

  const baseHomeRow = useMemo(
    () =>
      findStandingRowForClub(
        rawStandingsRows,
        modalData?.homeTeam?.id || supplementPack?.homeTeamId,
        homeNameRaw
      ),
    [rawStandingsRows, modalData?.homeTeam?.id, supplementPack?.homeTeamId, homeNameRaw]
  );

  const baseAwayRow = useMemo(
    () =>
      findStandingRowForClub(
        rawStandingsRows,
        modalData?.awayTeam?.id || supplementPack?.awayTeamId,
        awayNameRaw
      ),
    [rawStandingsRows, modalData?.awayTeam?.id, supplementPack?.awayTeamId, awayNameRaw]
  );

  const computedStandingsRows = useMemo(() => {
    if (rawStandingsRows.length === 0) return [];

    const hTeamId = Number(
      baseHomeRow?.teamId || modalData?.homeTeam?.id || supplementPack?.homeTeamId || 0
    );
    const aTeamId = Number(
      baseAwayRow?.teamId || modalData?.awayTeam?.id || supplementPack?.awayTeamId || 0
    );
    const hg = parseInt(String(dispHScore), 10);
    const ag = parseInt(String(dispAScore), 10);
    const validGoals = showScoreCenter && !isNaN(hg) && !isNaN(ag);

    let shouldProjectFinished = false;
    if (validGoals && isFinNow && !isLiveNow && baseHomeRow && baseAwayRow) {
      const roundMatch = String(
        modalData?.roundLabel || supplementPack?.roundLabel || ''
      ).match(/(\d+)\s*$/);
      const roundNum = roundMatch ? parseInt(roundMatch[1], 10) : 0;
      const maxPlayedInTable = rawStandingsRows.reduce(
        (mx, r) => Math.max(mx, Number(r?.played || 0)),
        0
      );
      const hPlayed = Number(baseHomeRow.played || 0);
      const aPlayed = Number(baseAwayRow.played || 0);

      if (
        (maxPlayedInTable > hPlayed && maxPlayedInTable > aPlayed) ||
        (roundNum > 0 && hPlayed === roundNum - 1 && aPlayed === roundNum - 1)
      ) {
        shouldProjectFinished = true;
      }
    }

    const shouldApplyDelta = validGoals && (isLiveNow || shouldProjectFinished);

    const updated = rawStandingsRows.map((r: any, idx: number) => {
      const rId = Number(r?.teamId || 0);
      const isH = hTeamId > 0 && rId === hTeamId;
      const isA = aTeamId > 0 && rId === aTeamId;
      const baseRank = Number(r?.rank || idx + 1);

      let played = Number(r?.played ?? 0);
      let win = Number(r?.win ?? 0);
      let draw = Number(r?.draw ?? 0);
      let lose = Number(r?.lose ?? 0);
      let goalsDiff = Number(r?.goalsDiff ?? 0);
      let points = Number(r?.points ?? 0);
      let form = String(r?.form || '');
      let liveBadgeText = '';
      let liveBadgeState: 'WIN' | 'DRAW' | 'LOSE' | '' = '';

      if (validGoals && (isH || isA)) {
        const myG = isH ? hg : ag;
        const opG = isH ? ag : hg;
        liveBadgeText = `${hg}-${ag}`;
        liveBadgeState = myG > opG ? 'WIN' : myG < opG ? 'LOSE' : 'DRAW';

        if (shouldApplyDelta) {
          played += 1;
          goalsDiff += myG - opG;
          if (myG > opG) {
            win += 1;
            points += 3;
            form = `${form}W`.slice(-5);
          } else if (myG === opG) {
            draw += 1;
            points += 1;
            form = `${form}D`.slice(-5);
          } else {
            lose += 1;
            form = `${form}L`.slice(-5);
          }
        }
      }

      return {
        ...r,
        baseRank,
        rank: baseRank,
        rankDelta: 0,
        played,
        win,
        draw,
        lose,
        goalsDiff,
        points,
        form,
        isPlayingTeam: isH || isA,
        liveBadgeText: shouldApplyDelta || isLiveNow ? liveBadgeText : '',
        liveBadgeState
      };
    });

    if (shouldApplyDelta) {
      updated.sort(
        (a, b) =>
          b.points - a.points ||
          b.goalsDiff - a.goalsDiff ||
          b.win - a.win ||
          a.baseRank - b.baseRank
      );
      updated.forEach((item, idx) => {
        item.rank = idx + 1;
        item.rankDelta = item.baseRank - item.rank;
      });
    }

    return updated;
  }, [
    rawStandingsRows,
    baseHomeRow,
    baseAwayRow,
    modalData?.homeTeam?.id,
    modalData?.awayTeam?.id,
    modalData?.roundLabel,
    supplementPack?.homeTeamId,
    supplementPack?.awayTeamId,
    supplementPack?.roundLabel,
    dispHScore,
    dispAScore,
    showScoreCenter,
    isLiveNow,
    isFinNow
  ]);

  const homeStandingRow = useMemo(
    () =>
      findStandingRowForClub(
        computedStandingsRows,
        baseHomeRow?.teamId || modalData?.homeTeam?.id || supplementPack?.homeTeamId,
        homeNameRaw
      ),
    [
      computedStandingsRows,
      baseHomeRow?.teamId,
      modalData?.homeTeam?.id,
      supplementPack?.homeTeamId,
      homeNameRaw
    ]
  );

  const awayStandingRow = useMemo(
    () =>
      findStandingRowForClub(
        computedStandingsRows,
        baseAwayRow?.teamId || modalData?.awayTeam?.id || supplementPack?.awayTeamId,
        awayNameRaw
      ),
    [
      computedStandingsRows,
      baseAwayRow?.teamId,
      modalData?.awayTeam?.id,
      supplementPack?.awayTeamId,
      awayNameRaw
    ]
  );

  const resolvedHomeApiId = Number(
    modalData?.homeTeam?.id || supplementPack?.homeTeamId || homeStandingRow?.teamId || 0
  );
  const resolvedAwayApiId = Number(
    modalData?.awayTeam?.id || supplementPack?.awayTeamId || awayStandingRow?.teamId || 0
  );
  const currentFixtureId = candidateFixtureId;

  const bulInsightKey = bulletinMatch
    ? `bul:${bulletinMatch.week_num}-${bulletinMatch.id}`
    : '';
  const activeInsight =
    modalData?.insight ||
    (currentFixtureId ? matchInsightsMap[`fix:${currentFixtureId}`] : null) ||
    (bulInsightKey ? matchInsightsMap[bulInsightKey] : null) ||
    null;

  const insightH2hLength = Array.isArray(activeInsight?.h2h) ? activeInsight.h2h.length : 0;

  useEffect(() => {
    if (!isOpen || activeTab !== 'PREVIEW' || modalLoading) return;
    if (insightH2hLength >= 3) return;
    if (resolvedHomeApiId <= 0 || resolvedAwayApiId <= 0) return;

    const minId = Math.min(resolvedHomeApiId, resolvedAwayApiId);
    const maxId = Math.max(resolvedHomeApiId, resolvedAwayApiId);
    const cacheKey = `etml_direct_h2h_v2_${minId}_${maxId}`;

    try {
      const cachedRaw = sessionStorage.getItem(cacheKey);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        if (parsed?.ts && Date.now() - parsed.ts < 12 * 3600_000 && Array.isArray(parsed.items)) {
          setDirectH2hList(parsed.items);
          setH2hLoading(false);
          return;
        }
      }
    } catch {}

    let cancelled = false;
    setH2hLoading(true);

    fetch(`/api/lig-tablosu?proxyH2h=${minId}-${maxId}`)
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        const rawArr: any[] = Array.isArray(json?.response) ? json.response : [];
        const FIN_SET = new Set(['FT', 'AET', 'PEN']);

        const cleaned: H2HMatchItem[] = rawArr
          .filter((fx: any) => {
            const stShort = String(fx?.fixture?.status?.short || '').toUpperCase();
            if (!FIN_SET.has(stShort)) return false;
            if (currentFixtureId > 0 && Number(fx?.fixture?.id) === currentFixtureId) {
              return false;
            }
            return (
              fx?.goals?.home !== null &&
              fx?.goals?.home !== undefined &&
              fx?.goals?.away !== null &&
              fx?.goals?.away !== undefined
            );
          })
          .map((fx: any) => {
            const ts = Number(fx?.fixture?.timestamp || 0);
            const dt = fx?.fixture?.date ? new Date(fx.fixture.date) : null;
            const dateStr =
              dt && !isNaN(dt.getTime())
                ? dt.toLocaleDateString('tr-TR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric'
                  })
                : '';

            return {
              fixtureId: Number(fx?.fixture?.id || 0),
              timestamp: ts,
              date: dateStr,
              leagueName: String(fx?.league?.name || ''),
              homeId: Number(fx?.teams?.home?.id || 0),
              homeName: String(fx?.teams?.home?.name || ''),
              homeLogo: String(fx?.teams?.home?.logo || ''),
              awayId: Number(fx?.teams?.away?.id || 0),
              awayName: String(fx?.teams?.away?.name || ''),
              awayLogo: String(fx?.teams?.away?.logo || ''),
              homeGoals: Number(fx.goals.home),
              awayGoals: Number(fx.goals.away)
            };
          })
          .sort((a, b) => b.timestamp - a.timestamp)
          .slice(0, 5);

        setDirectH2hList(cleaned);
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), items: cleaned }));
        } catch {}
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setH2hLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    activeTab,
    modalLoading,
    insightH2hLength,
    resolvedHomeApiId,
    resolvedAwayApiId,
    currentFixtureId
  ]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'LINEUPS') return;

    const mapApiInjuries = (rawInj: any[]) => {
      const seen = new Set<string>();
      const out: any[] = [];
      rawInj.forEach((inj: any) => {
        const pid = Number(inj?.player?.id || 0);
        const tid = Number(inj?.team?.id || 0);
        const pName = String(inj?.player?.name || '').trim();
        const dedupKey = `${tid}:${pid || normSimple(pName)}`;
        if (seen.has(dedupKey)) return;
        seen.add(dedupKey);
        const isQuestionable = String(inj?.player?.type || '')
          .toLowerCase()
          .includes('questionable');
        out.push({
          playerId: pid,
          playerName: pName,
          playerPhoto:
            inj?.player?.photo ||
            (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : ''),
          teamId: tid,
          teamName: inj?.team?.name || '',
          teamLogo: inj?.team?.logo || '',
          isQuestionable,
          reasonTr: translateInjuryReasonTr(inj?.player?.reason || '', inj?.player?.type || '')
        });
      });
      return out;
    };

    // 1) RESMİ KADRO HENÜZ AÇIKLANMADIYSA: MUHTEMEL 11 + SAKAT & CEZALILARI TEK PAKETTE ÇEK
    if (effectiveLineups.length === 0 && !isLiveNow && !isFinNow) {
      const pKey = `${currentFixtureId}-${resolvedHomeApiId}-${resolvedAwayApiId}-${bulletinMatch?.date || ''}`;
      if (probableFetchedKey === pKey) return;

      let cancelled = false;
      setProbableFetchedKey(pKey);
      setProbableLoading(true);

      const qs = new URLSearchParams({
        proxyProbable: '1',
        fixture: currentFixtureId > 0 ? String(currentFixtureId) : '',
        homeId: resolvedHomeApiId > 0 ? String(resolvedHomeApiId) : '',
        awayId: resolvedAwayApiId > 0 ? String(resolvedAwayApiId) : '',
        resolveDate: bulletinMatch?.date || '',
        home: homeNameRaw,
        away: awayNameRaw
      });

      fetch(`/api/lig-tablosu?${qs.toString()}`)
        .then((r) => r.json())
        .then((json) => {
          if (cancelled) return;
          if (Array.isArray(json?.injuries) && json.injuries.length > 0) {
            setLazyInjuries(mapApiInjuries(json.injuries));
          }
          if (json?.isOfficial && json?.officialFixture) {
            const parsedOff = parseRawFixtureToSupplement(
              json.officialFixture,
              homeNameRaw,
              awayNameRaw
            );
            if (parsedOff) setSupplementPack(parsedOff);
            return;
          }
          if (Array.isArray(json?.probableLineups) && json.probableLineups.length > 0) {
            const builtProb = json.probableLineups.map((ln: any, idx: number) => {
              const isAway = ln.isAway !== undefined ? Boolean(ln.isAway) : idx === 1;
              const rows = buildResilientPitchRows(
                ln.startXI || [],
                ln.formation || '4-3-3',
                isAway,
                {},
                {}
              );
              return {
                ...ln,
                isAway,
                pitchRows: rows,
                substitutes: []
              };
            });
            setProbableLineups(builtProb);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setProbableLoading(false);
        });

      return () => {
        cancelled = true;
      };
    }

    // 2) RESMİ KADRO AÇIKLANDIYSA: SAKAT VE CEZALILARI ÇEK
    if (currentFixtureId <= 0) return;
    if (Array.isArray(modalData?.injuries) && modalData.injuries.length > 0) return;
    if (injuriesFetchedForId === currentFixtureId) return;

    let cancelled = false;
    setInjuriesFetchedForId(currentFixtureId);

    fetch(`/api/lig-tablosu?proxyInjuries=${currentFixtureId}`)
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        const rawInj: any[] = Array.isArray(json?.response) ? json.response : [];
        if (rawInj.length > 0) {
          setLazyInjuries(mapApiInjuries(rawInj));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    activeTab,
    effectiveLineups.length,
    isLiveNow,
    isFinNow,
    currentFixtureId,
    resolvedHomeApiId,
    resolvedAwayApiId,
    bulletinMatch?.date,
    homeNameRaw,
    awayNameRaw,
    probableFetchedKey,
    modalData?.injuries,
    injuriesFetchedForId
  ]);

  const isLight = visualMode === 'ebook-light';

  const palette = isLight
    ? {
        canvasBg: 'bg-[#f2f4f7] text-[#0f172a]',
        stickyTopBg: 'bg-[#ffffff]/95 border-[#e2e6ee]',
        heroBg: 'bg-[#ffffff] border-[#e2e6ee]',
        cardBg: 'bg-[#ffffff] border-[#e5e8ef] shadow-[0_1px_3px_rgba(15,23,42,0.04)]',
        subBg: 'bg-[#f3f5f8]',
        divider: 'border-[#e8ebf0] divide-[#e8ebf0]',
        muted: 'text-[#64748b]',
        pillBg: 'bg-[#f1f3f6] text-[#334155]',
        hoverRow: 'hover:bg-[#f8fafc]',
        tabIdle: 'text-[#64748b] hover:text-[#0f172a]',
        tabActive: 'text-[#0f172a]'
      }
    : visualMode === 'etml-classic'
    ? {
        canvasBg: 'bg-[#040917] text-[#f8fafc]',
        stickyTopBg: 'bg-[#071126]/95 border-[#1e293b]',
        heroBg: 'bg-[#071126] border-[#1e293b]',
        cardBg: 'bg-[#08132b] border-[#1e293b] shadow-md',
        subBg: 'bg-[#0d1d40]',
        divider: 'border-[#1e293b] divide-[#1e293b]/80',
        muted: 'text-[#94a3b8]',
        pillBg: 'bg-[#0f2147] text-[#cbd5e1]',
        hoverRow: 'hover:bg-[#10244d]',
        tabIdle: 'text-[#94a3b8] hover:text-white',
        tabActive: 'text-white'
      }
    : visualMode === 'ebook-dark'
    ? {
        canvasBg: 'bg-[#000000] text-[#f5f5f5]',
        stickyTopBg: 'bg-[#0d0d0f]/95 border-[#222226]',
        heroBg: 'bg-[#0d0d0f] border-[#222226]',
        cardBg: 'bg-[#121215] border-[#232329]',
        subBg: 'bg-[#1b1b20]',
        divider: 'border-[#232329] divide-[#232329]',
        muted: 'text-[#9ca3af]',
        pillBg: 'bg-[#1b1b20] text-[#d1d5db]',
        hoverRow: 'hover:bg-[#19191e]',
        tabIdle: 'text-[#9ca3af] hover:text-white',
        tabActive: 'text-white'
      }
    : {
        canvasBg: 'bg-[#0f1013] text-[#f3f4f6]',
        stickyTopBg: 'bg-[#18191e]/95 border-[#282a32]',
        heroBg: 'bg-[#18191e] border-[#282a32]',
        cardBg: 'bg-[#18191e] border-[#282a32]',
        subBg: 'bg-[#22242c]',
        divider: 'border-[#282a32] divide-[#282a32]',
        muted: 'text-[#9ca3af]',
        pillBg: 'bg-[#23252e] text-[#d1d5db]',
        hoverRow: 'hover:bg-[#20222a]',
        tabIdle: 'text-[#9ca3af] hover:text-white',
        tabActive: 'text-white'
      };

  const stepperInfo = useMemo(() => {
    if (!bulletinMatch || siblingMatches.length <= 1) return null;
    const idx = siblingMatches.findIndex(
      (x) => x.week_num === bulletinMatch.week_num && x.id === bulletinMatch.id
    );
    if (idx === -1) return null;
    return {
      currentIndex: idx,
      total: siblingMatches.length,
      prevMatch: idx > 0 ? siblingMatches[idx - 1] : null,
      nextMatch: idx < siblingMatches.length - 1 ? siblingMatches[idx + 1] : null
    };
  }, [bulletinMatch, siblingMatches]);

  const etmlPredRadar = useMemo(() => {
    if (!bulletinMatch || !st) return null;

    const uid = String(sessionUserId || '').trim();
    const predKey = uid ? `${uid}-${bulletinMatch.week_num}-${bulletinMatch.id}` : '';
    const myPred = predKey ? predictionsMap[predKey] || '' : '';
    const [myH, myA] = myPred && myPred.includes('-') ? myPred.split('-') : ['-', '-'];

    const lockBuffer = isFrictionUser ? 90_000 : 60_000;
    const canEdit =
      Boolean(uid) &&
      !st.isLive &&
      !st.isFin &&
      st.kMs > 0 &&
      nowMs < st.kMs - lockBuffer;

    let quotaUsed = 0;
    if (uid && myPred) {
      for (let i = 1; i <= 24; i++) {
        if (predictionsMap[`${uid}-${bulletinMatch.week_num}-${i}`] === myPred) {
          quotaUsed += 1;
        }
      }
    }

    const hasScore =
      (st.isLive || st.isFin) && st.hScore !== '-' && st.aScore !== '-';
    const curH = hasScore ? parseInt(st.hScore, 10) : -1;
    const curA = hasScore ? parseInt(st.aScore, 10) : -1;
    const targetScore = hasScore ? `${st.hScore}-${st.aScore}` : '';
    const isMyExactHit = hasScore && myPred === targetScore;

    const startedPreds = hasScore
      ? Object.keys(accountsMap)
          .filter((pid) => !excludedIds.has(pid))
          .map((pid) => ({
            id: pid,
            rawName: accountsMap[pid].name,
            favTeam: accountsMap[pid].favTeam,
            pred: predictionsMap[`${pid}-${bulletinMatch.week_num}-${bulletinMatch.id}`] || ''
          }))
          .filter((x) => x.pred && x.pred !== '-')
          .sort((a, b) => a.rawName.localeCompare(b.rawName, 'tr'))
      : [];

    const exactHitMap = new Map<
      string,
      { id: string; rawName: string; favTeam: string; pred: string }
    >();

    if (hasScore) {
      startedPreds
        .filter((x) => x.pred === targetScore)
        .forEach((x) => exactHitMap.set(x.id, x));

      if (isMyExactHit && uid && !excludedIds.has(uid) && !exactHitMap.has(uid)) {
        exactHitMap.set(uid, {
          id: uid,
          rawName: accountsMap[uid]?.name || uid,
          favTeam: accountsMap[uid]?.favTeam || '',
          pred: myPred
        });
      }

      if (Array.isArray(st.off?.winner_ids)) {
        st.off.winner_ids.forEach((wRaw: any) => {
          const wid = String(wRaw || '').trim();
          if (!wid || excludedIds.has(wid) || exactHitMap.has(wid)) return;
          const sRow = summaryRows.find((r) => String(r.user_id) === wid);
          exactHitMap.set(wid, {
            id: wid,
            rawName: accountsMap[wid]?.name || sRow?.oyuncu_adi || wid,
            favTeam: accountsMap[wid]?.favTeam || '',
            pred: targetScore
          });
        });
      }
    }

    const exactHits = Array.from(exactHitMap.values()).sort((a, b) =>
      a.rawName.localeCompare(b.rawName, 'tr')
    );

    const compareByScore = (
      a: { rawName: string; pred: string },
      b: { rawName: string; pred: string }
    ) => {
      const [aH, aA] = a.pred.split('-').map((n) => parseInt(n, 10));
      const [bH, bA] = b.pred.split('-').map((n) => parseInt(n, 10));
      return (
        (isNaN(aH) ? 99 : aH) - (isNaN(bH) ? 99 : bH) ||
        (isNaN(aA) ? 99 : aA) - (isNaN(bA) ? 99 : bA) ||
        a.rawName.localeCompare(b.rawName, 'tr')
      );
    };

    const possibleHits =
      hasScore && !st.isFin
        ? startedPreds
            .filter((x) => {
              if (exactHitMap.has(x.id)) return false;
              const [pH, pA] = x.pred.split('-').map((n) => parseInt(n, 10));
              return !isNaN(pH) && !isNaN(pA) && pH >= curH && pA >= curA;
            })
            .sort(compareByScore)
        : [];

    const eliminatedHits = hasScore
      ? startedPreds
          .filter((x) => {
            if (exactHitMap.has(x.id)) return false;
            if (st.isFin) return true;
            const [pH, pA] = x.pred.split('-').map((n) => parseInt(n, 10));
            return isNaN(pH) || isNaN(pA) || pH < curH || pA < curA;
          })
          .sort(compareByScore)
      : [];

    const isOffSealed = st.isFin && st.off?.status === 'FINISHED';
    const winnerUids = exactHits.map((x) => x.id);
    const ptsByUid: Record<string, number> = {};

    if (isOffSealed) {
      winnerUids.forEach((wId) => {
        if (
          st.off?.winner_points &&
          typeof st.off.winner_points === 'object' &&
          st.off.winner_points[wId] !== undefined
        ) {
          ptsByUid[wId] = Number(st.off.winner_points[wId] || 0);
        } else {
          ptsByUid[wId] = Number(st.off?.points_awarded || calcPts(winnerUids.length));
        }
      });
    } else if (winnerUids.length > 0) {
      const isBarajByUid: Record<string, boolean> = {};
      winnerUids.forEach((wId) => {
        const pk = `${wId}-${bulletinMatch.week_num}-${bulletinMatch.id}`;
        isBarajByUid[wId] = Object.prototype.hasOwnProperty.call(predBarajMap, pk)
          ? Boolean(predBarajMap[pk])
          : getEffBarajRem(barajMetaMap[wId], nowMs) > 0;
      });
      const activeCnt = winnerUids.filter((wId) => !isBarajByUid[wId]).length;
      const activePts = calcPts(activeCnt);
      const barajPts = calcPts(winnerUids.length);
      winnerUids.forEach((wId) => {
        ptsByUid[wId] = isBarajByUid[wId] ? barajPts : activePts;
      });
    }

    let isMyEliminated = false;
    if (hasScore && myPred && !isMyExactHit) {
      const [pH, pA] = myPred.split('-').map((n) => parseInt(n, 10));
      isMyEliminated = st.isFin || isNaN(pH) || isNaN(pA) || pH < curH || pA < curA;
    }

    return {
      predKey,
      myPred,
      myH,
      myA,
      canEdit,
      quotaUsed,
      hasScore,
      isMyExactHit,
      isMyEliminated,
      myPts: isMyExactHit && uid ? ptsByUid[uid] || 12 : 0,
      exactHits,
      possibleHits,
      eliminatedHits,
      ptsByUid
    };
  }, [
    bulletinMatch,
    st,
    sessionUserId,
    isFrictionUser,
    nowMs,
    accountsMap,
    excludedIds,
    predictionsMap,
    summaryRows,
    predBarajMap,
    barajMetaMap
  ]);

  if (!isOpen) return null;

  const rawCategory =
    bulletinMatch?.category || fallbackCategory || modalData?.leagueName || 'Müsabaka';

  const th = getEliteTheme(rawCategory, homeNameRaw, awayNameRaw);
  const homeLogo =
    getClubLogoUrl(homeNameRaw) || modalData?.homeTeam?.logo || th.homeLogo || '';
  const awayLogo =
    getClubLogoUrl(awayNameRaw) || modalData?.awayTeam?.logo || th.awayLogo || '';

  const roundText = translateApiRoundTr(
    supplementPack?.roundLabel || modalData?.roundLabel,
    bulletinMatch?.week_num
  );
  const datePillText = formatDatePillTr(bulletinMatch?.date, modalData?.kickoffDateTimeText);

  const homeReds = st
    ? Number(st.homeRedCards || 0)
    : extractRedCountFromEvents(mdlEvents.filter((e) => Boolean(e.isHome)));
  const awayReds = st
    ? Number(st.awayRedCards || 0)
    : extractRedCountFromEvents(mdlEvents.filter((e) => !e.isHome));

  const kickoffTimeStr =
    bulletinMatch?.time ||
    (modalData?.kickoffDateTimeText
      ? String(modalData.kickoffDateTimeText).slice(-5)
      : '--:--');

  const remainingShortStr =
    !isLiveNow && !isFinNow && st?.kMs > nowMs
      ? formatRemainingShortTr(st.kMs, nowMs)
      : '';

  const isTffPool = bulletinMatch
    ? isStrictTffMatch(
        bulletinMatch.category,
        bulletinMatch.homeTeam,
        bulletinMatch.awayTeam,
        st?.off?.pool_type
      )
    : false;

  const effectiveH2hMatches: H2HMatchItem[] =
    directH2hList.length > 0
      ? directH2hList
      : Array.isArray(activeInsight?.h2h)
      ? activeInsight.h2h.slice(0, 5).map((hx: any, idx: number) => ({
          fixtureId: Number(hx.fixtureId || idx + 1),
          timestamp: Number(hx.timestamp || 0),
          date: String(hx.date || ''),
          leagueName: String(hx.leagueName || ''),
          homeId: Number(hx.homeId || 0),
          homeName: String(hx.homeName || ''),
          homeLogo: String(hx.homeLogo || ''),
          awayId: Number(hx.awayId || 0),
          awayName: String(hx.awayName || ''),
          awayLogo: String(hx.awayLogo || ''),
          homeGoals: Number(hx.homeGoals ?? 0),
          awayGoals: Number(hx.awayGoals ?? 0)
        }))
      : [];

  let h2hHomeClubWins = 0;
  let h2hDraws = 0;
  let h2hAwayClubWins = 0;

  effectiveH2hMatches.forEach((m) => {
    if (m.homeGoals === m.awayGoals) {
      h2hDraws += 1;
      return;
    }
    const homeRowIsCurrentHome =
      (resolvedHomeApiId > 0 && m.homeId === resolvedHomeApiId) ||
      strictClubsMatch(m.homeName, homeNameRaw);
    const awayRowIsCurrentHome =
      (resolvedHomeApiId > 0 && m.awayId === resolvedHomeApiId) ||
      strictClubsMatch(m.awayName, homeNameRaw);

    if (m.homeGoals > m.awayGoals) {
      if (homeRowIsCurrentHome) h2hHomeClubWins += 1;
      else h2hAwayClubWins += 1;
    } else {
      if (awayRowIsCurrentHome) h2hHomeClubWins += 1;
      else h2hAwayClubWins += 1;
    }
  });

  const renderFormBadges = (formStr?: string) => {
    const chars = String(formStr || '')
      .toUpperCase()
      .replace(/[^WDL]/g, '')
      .slice(-5)
      .split('');
    if (chars.length === 0) {
      return <span className={`text-[11px] ${palette.muted}`}>—</span>;
    }
    return (
      <div className="inline-flex items-center gap-1">
        {chars.map((ch, idx) => {
          const trChar = ch === 'W' ? 'G' : ch === 'D' ? 'B' : 'M';
          const cls =
            ch === 'W'
              ? 'bg-[#00985f] text-white'
              : ch === 'L'
              ? 'bg-[#dc2626] text-white'
              : 'bg-[#64748b] text-white';
          return (
            <span
              key={idx}
              className={`w-[19px] h-[19px] rounded-[5px] text-[10px] font-black inline-flex items-center justify-center leading-none ${cls}`}
            >
              {trChar}
            </span>
          );
        })}
      </div>
    );
  };

  const tabs: Array<{ id: SheetTabId; label: string }> = [
    { id: 'PREVIEW', label: 'Önizleme' },
    { id: 'DETAILS', label: 'Ayrıntılar' },
    { id: 'STATS', label: 'İstatistik' },
    { id: 'LINEUPS', label: 'Kadrolar' },
    ...(computedStandingsRows.length > 0
      ? [{ id: 'STANDINGS' as const, label: 'Puan Durumu' }]
      : [])
  ];

  const htH = supplementPack?.htHome ?? modalData?.htHome ?? null;
  const htA = supplementPack?.htAway ?? modalData?.htAway ?? null;

  return (
    <div
      className={`fixed inset-0 z-[230] h-[100dvh] max-h-[100dvh] overflow-y-auto overflow-x-hidden overscroll-y-contain ${palette.canvasBg} select-none`}
    >
      <div className="w-full max-w-[920px] mx-auto min-h-full pb-24">
        {/* 1. SABİT ÜST GERİ (<) VE FAVORİ ZİLİ (🔔) ÇUBUĞU */}
        <div
          className={`sticky top-0 z-30 px-3.5 h-[48px] border-b backdrop-blur-md ${palette.stickyTopBg} flex items-center justify-between gap-2`}
        >
          <button
            type="button"
            onClick={onClose}
            className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${palette.hoverRow}`}
            title="Geri"
          >
            <svg
              viewBox="0 0 24 24"
              className="w-[21px] h-[21px] fill-none stroke-current"
              strokeWidth="2.3"
            >
              <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          <div className="inline-flex items-center gap-1.5 text-[12.5px] sm:text-[13.5px] font-bold tracking-tight min-w-0">
            {renderLeagueLogo(
              rawCategory,
              !isLight,
              'w-[17px] h-[17px] object-contain shrink-0'
            )}
            <span className="truncate">{formatEntityName(rawCategory)}</span>
            {roundText && (
              <>
                <span className={palette.muted}>·</span>
                <span className="whitespace-nowrap">{roundText}</span>
              </>
            )}
            <span className={`text-xs ${palette.muted}`}>›</span>
          </div>

          <div className="w-9 flex items-center justify-end">
            {bulletinMatch && (
              <button
                type="button"
                onClick={onToggleFavorite}
                title={isFavorite ? 'Favorilerden çıkar' : 'Maçı favorilere ekle'}
                className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                  isFavorite
                    ? 'bg-amber-400/20 text-amber-500'
                    : `${palette.hoverRow} ${palette.muted}`
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-[19px] h-[19px]"
                  fill={isFavorite ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            )}
          </div>
        </div>

        {/* 2. FOTMOB HERO BÖLÜMÜ */}
        <div className={`${palette.heroBg} pt-2.5 pb-3`}>
          <div className="px-4 pb-2.5 flex items-center justify-between gap-2 tabular-nums">
            <div className="w-16 flex items-center justify-start">
              {stepperInfo && (
                <button
                  type="button"
                  disabled={!stepperInfo.prevMatch}
                  onClick={() =>
                    stepperInfo.prevMatch && onSelectSiblingMatch(stepperInfo.prevMatch)
                  }
                  className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer disabled:opacity-25 ${palette.hoverRow}`}
                  title="Önceki Maç"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-4 h-4 fill-none stroke-current"
                    strokeWidth="2.3"
                  >
                    <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              )}
            </div>

            <span
              className={`px-3.5 py-1 rounded-full text-[11.5px] font-bold tracking-tight ${palette.pillBg}`}
            >
              {datePillText}
            </span>

            <div className="w-16 flex items-center justify-end">
              {stepperInfo && (
                <button
                  type="button"
                  disabled={!stepperInfo.nextMatch}
                  onClick={() =>
                    stepperInfo.nextMatch && onSelectSiblingMatch(stepperInfo.nextMatch)
                  }
                  className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-full text-[11.5px] font-bold cursor-pointer disabled:opacity-30 ${palette.muted} ${palette.hoverRow}`}
                  title="Sonraki Maç"
                >
                  <span>
                    {stepperInfo.currentIndex + 1}/{stepperInfo.total}
                  </span>
                  <svg
                    viewBox="0 0 24 24"
                    className="w-3.5 h-3.5 fill-none stroke-current"
                    strokeWidth="2.4"
                  >
                    <path d="M9 18l6-6-6-6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              )}
            </div>
          </div>

          <div className="px-4 sm:px-8 pt-1 pb-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-5">
            <div className="flex flex-col items-center gap-2 min-w-0 text-center">
              <div className="w-[62px] h-[62px] sm:w-[72px] sm:h-[72px] flex items-center justify-center">
                {homeLogo ? (
                  <img
                    src={homeLogo}
                    alt={homeNameRaw}
                    onError={(e) => {
                      if (th.homeLogo && e.currentTarget.src !== th.homeLogo) {
                        e.currentTarget.src = th.homeLogo;
                      }
                    }}
                    className="w-full h-full object-contain drop-shadow-xs"
                  />
                ) : (
                  <div
                    className={`w-14 h-14 rounded-full ${palette.subBg} flex items-center justify-center text-sm font-black`}
                  >
                    {homeNameRaw.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>
              <span className="text-[13px] sm:text-[14.5px] font-bold leading-tight line-clamp-2">
                {formatEntityName(homeNameRaw)}
              </span>
            </div>

            <div className="flex flex-col items-center justify-center min-w-[108px] sm:min-w-[132px] tabular-nums">
              {showScoreCenter ? (
                <>
                  <div className="inline-flex items-center justify-center gap-2 text-[30px] sm:text-[36px] font-black tracking-tight leading-none">
                    <span className="relative inline-flex items-center">
                      {homeReds > 0 && (
                        <span
                          title={`${homeReds} Kırmızı Kart`}
                          className="absolute right-full mr-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-[2px]"
                        >
                          {Array.from({ length: Math.min(3, homeReds) }).map((_, rIdx) => (
                            <span
                              key={`hr-${rIdx}`}
                              className="w-[7px] h-[11px] sm:w-[8px] sm:h-[12px] rounded-[1.5px] bg-[#dc2626] shadow-xs"
                            />
                          ))}
                        </span>
                      )}
                      <span>{dispHScore}</span>
                    </span>
                    <span className={palette.muted}>-</span>
                    <span className="relative inline-flex items-center">
                      <span>{dispAScore}</span>
                      {awayReds > 0 && (
                        <span
                          title={`${awayReds} Kırmızı Kart`}
                          className="absolute left-full ml-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-[2px]"
                        >
                          {Array.from({ length: Math.min(3, awayReds) }).map((_, rIdx) => (
                            <span
                              key={`ar-${rIdx}`}
                              className="w-[7px] h-[11px] sm:w-[8px] sm:h-[12px] rounded-[1.5px] bg-[#dc2626] shadow-xs"
                            />
                          ))}
                        </span>
                      )}
                    </span>
                  </div>

                  {isLiveNow ? (
                    <span
                      className={`mt-2 px-2.5 py-0.5 rounded-full text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 ${
                        st?.isHT ? 'bg-amber-500 text-slate-950' : 'bg-[#00985f]'
                      }`}
                    >
                      {!st?.isHT && (
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                      )}
                      <span>
                        {st?.isHT
                          ? 'Devre Arası'
                          : st?.minuteText
                          ? `${st.minuteText}${String(st.minuteText).includes("'") || String(st.minuteText).includes(':') ? '' : "'"}`
                          : supplementPack?.elapsed
                          ? `${supplementPack.elapsed}'`
                          : modalData?.elapsed
                          ? `${modalData.elapsed}'`
                          : 'Canlı'}
                      </span>
                    </span>
                  ) : (
                    <span className={`mt-1.5 text-[11.5px] font-bold ${palette.muted}`}>
                      Maç Sonucu
                      {htH !== null && htA !== null ? ` (İY ${htH}-${htA})` : ''}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <div className="text-[29px] sm:text-[34px] font-black tracking-tight leading-none">
                    {kickoffTimeStr}
                  </div>
                  {remainingShortStr && (
                    <div
                      className={`mt-2 inline-flex items-center gap-1 text-[11.5px] font-semibold ${palette.muted}`}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="w-3.5 h-3.5 fill-none stroke-current shrink-0"
                        strokeWidth="2"
                      >
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <span>{remainingShortStr}</span>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex flex-col items-center gap-2 min-w-0 text-center">
              <div className="w-[62px] h-[62px] sm:w-[72px] sm:h-[72px] flex items-center justify-center">
                {awayLogo ? (
                  <img
                    src={awayLogo}
                    alt={awayNameRaw}
                    onError={(e) => {
                      if (th.awayLogo && e.currentTarget.src !== th.awayLogo) {
                        e.currentTarget.src = th.awayLogo;
                      }
                    }}
                    className="w-full h-full object-contain drop-shadow-xs"
                  />
                ) : (
                  <div
                    className={`w-14 h-14 rounded-full ${palette.subBg} flex items-center justify-center text-sm font-black`}
                  >
                    {awayNameRaw.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>
              <span className="text-[13px] sm:text-[14.5px] font-bold leading-tight line-clamp-2">
                {formatEntityName(awayNameRaw)}
              </span>
            </div>
          </div>
        </div>

        {/* 3. SABİT (STICKY) YATAY SEKME ÇUBUĞU */}
        <div
          className={`sticky top-[48px] z-20 px-3.5 border-b backdrop-blur-md ${palette.stickyTopBg} flex items-center gap-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
        >
          {tabs.map((tb) => {
            const isAct = activeTab === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => setActiveTab(tb.id)}
                className={`relative py-2.5 text-[13px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  isAct ? palette.tabActive : palette.tabIdle
                }`}
              >
                <span>{tb.label}</span>
                {isAct && (
                  <span className="absolute left-0 right-0 bottom-0 h-[3px] rounded-t-full bg-[#00985f]" />
                )}
              </button>
            );
          })}
        </div>

        {/* 4. TAM KAYDIRILABİLİR SEKME İÇERİĞİ */}
        <div className="p-3 sm:p-4 space-y-3 text-xs">
          {/* SEKME 1: ÖNİZLEME */}
          {activeTab === 'PREVIEW' && (
            <div className="space-y-3">
              {bulletinMatch && etmlPredRadar && (
                <div className={`rounded-2xl border ${palette.cardBg} p-3.5 sm:p-4 space-y-3`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#00985f]" />
                      <span className="text-[13.5px] font-extrabold tracking-tight">
                        ETML Tahmin Radarı
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums ${palette.pillBg}`}
                      >
                        {bulletinMatch.week_num}. Hafta #{bulletinMatch.id}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 tabular-nums">
                      {etmlPredRadar.myPred ? (
                        <>
                          {etmlPredRadar.isMyExactHit && etmlPredRadar.myPts > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-[#00985f] text-white text-[11px] font-black">
                              +{etmlPredRadar.myPts} P
                            </span>
                          )}
                          <span
                            className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                              etmlPredRadar.isMyExactHit
                                ? 'bg-[#16a34a] text-white'
                                : etmlPredRadar.isMyEliminated
                                ? 'bg-[#dc2626] text-white'
                                : palette.pillBg
                            }`}
                          >
                            Tahminim: {etmlPredRadar.myPred}
                          </span>
                          {etmlPredRadar.canEdit && (
                            <button
                              type="button"
                              onClick={() => setShowInlinePredEditor((v) => !v)}
                              className="px-2.5 py-1 rounded-lg bg-[#00985f]/15 text-[#00985f] text-[11px] font-extrabold cursor-pointer"
                            >
                              {showInlinePredEditor ? 'Kapat' : 'Değiştir'}
                            </button>
                          )}
                        </>
                      ) : etmlPredRadar.canEdit ? (
                        <button
                          type="button"
                          onClick={() => setShowInlinePredEditor((v) => !v)}
                          className="px-3 py-1 rounded-lg bg-[#00985f] text-white text-[11.5px] font-extrabold cursor-pointer shadow-xs"
                        >
                          {showInlinePredEditor ? 'Kapat ▲' : 'Tahmin Gir +'}
                        </button>
                      ) : (
                        <span className={`text-[11px] font-semibold ${palette.muted}`}>
                          Tahmin girilmedi
                        </span>
                      )}
                    </div>
                  </div>

                  {etmlPredRadar.canEdit && showInlinePredEditor && (
                    <div
                      className={`rounded-xl border ${palette.divider} ${palette.subBg} p-3 flex flex-col items-center gap-2.5 tabular-nums`}
                    >
                      <div className="flex items-center justify-center gap-4">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onStepPrediction(bulletinMatch.week_num, bulletinMatch.id, 'home', -1)
                            }
                            className={`w-8 h-8 rounded-lg border ${palette.cardBg} text-base font-black cursor-pointer`}
                          >
                            −
                          </button>
                          <span className="w-9 text-center text-lg font-black">
                            {etmlPredRadar.myH}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onStepPrediction(bulletinMatch.week_num, bulletinMatch.id, 'home', 1)
                            }
                            className="w-8 h-8 rounded-lg bg-[#00985f] text-white text-base font-black cursor-pointer"
                          >
                            +
                          </button>
                        </div>

                        <span className="text-base font-black">:</span>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onStepPrediction(bulletinMatch.week_num, bulletinMatch.id, 'away', -1)
                            }
                            className={`w-8 h-8 rounded-lg border ${palette.cardBg} text-base font-black cursor-pointer`}
                          >
                            −
                          </button>
                          <span className="w-9 text-center text-lg font-black">
                            {etmlPredRadar.myA}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onStepPrediction(bulletinMatch.week_num, bulletinMatch.id, 'away', 1)
                            }
                            className="w-8 h-8 rounded-lg bg-[#00985f] text-white text-base font-black cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div className="w-full flex items-center justify-between text-[11px] font-bold">
                        <span className={palette.muted}>
                          {savingPredKey === etmlPredRadar.predKey
                            ? '⏳ Kaydediliyor...'
                            : etmlPredRadar.myPred
                            ? `✓ Otomatik Mühürlü (Kota: ${etmlPredRadar.quotaUsed}/6)`
                            : 'Artı (+) tuşuyla skor belirleyin'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onJumpToPredictionTab(bulletinMatch);
                          }}
                          className="text-[#00985f] font-extrabold hover:underline cursor-pointer"
                        >
                          Bültene Git →
                        </button>
                      </div>
                    </div>
                  )}

                  {!etmlPredRadar.hasScore ? (
                    <div
                      className={`rounded-xl ${palette.subBg} px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11.5px]`}
                    >
                      <span className={`font-semibold ${palette.muted}`}>
                        🔒 Diğer yarışmacıların tahminleri santra düdüğüyle birlikte burada açılır.
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11.5px] font-extrabold">
                          <span className="text-[#00985f]">
                            🎯 Tam İsabet ({etmlPredRadar.exactHits.length})
                          </span>
                          <span className={`tabular-nums ${palette.muted}`}>
                            Skor: {dispHScore}-{dispAScore}
                          </span>
                        </div>

                        {etmlPredRadar.exactHits.length === 0 ? (
                          <div
                            className={`rounded-xl ${palette.subBg} px-3 py-2 text-[11.5px] font-semibold ${palette.muted}`}
                          >
                            Şu anki {dispHScore}-{dispAScore} skorunu bilen yarışmacı bulunmuyor.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {etmlPredRadar.exactHits.map((w) => {
                              const cLogo = w.favTeam ? getClubLogoUrl(w.favTeam) : '';
                              const pts =
                                etmlPredRadar.ptsByUid[w.id] ??
                                calcPts(etmlPredRadar.exactHits.length);
                              return (
                                <div
                                  key={w.id}
                                  onClick={() => onOpenContestantDossier(w.id)}
                                  className="px-3 py-2 rounded-xl border border-[#16a34a]/65 bg-[#00985f]/[0.08] flex items-center justify-between gap-2 cursor-pointer hover:brightness-105 tabular-nums"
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
                                        className={`w-[18px] h-[18px] rounded-full ${palette.subBg} inline-flex items-center justify-center text-[9px] font-bold shrink-0`}
                                      >
                                        {w.rawName.slice(0, 2)}
                                      </span>
                                    )}
                                    <span className="font-bold truncate">
                                      {formatPersonName(w.rawName)}
                                    </span>
                                    {renderChampionBadge(w.rawName)}
                                  </div>
                                  <span className="px-2 py-0.5 rounded-md bg-[#16a34a] text-white text-[10.5px] font-black shrink-0">
                                    +{pts} P
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {!isFinNow && etmlPredRadar.possibleHits.length > 0 && (
                        <div className={`pt-2.5 border-t ${palette.divider} space-y-2`}>
                          <button
                            type="button"
                            onClick={() => setShowPossible((v) => !v)}
                            className="w-full flex items-center justify-between text-[11.5px] font-extrabold cursor-pointer"
                          >
                            <span className="text-amber-500">
                              ⏳ Şansı Devam Edenler ({etmlPredRadar.possibleHits.length})
                            </span>
                            <span className={`text-[11px] ${palette.muted}`}>
                              {showPossible ? 'Gizle ▲' : 'Göster ▼'}
                            </span>
                          </button>

                          {showPossible && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                              {etmlPredRadar.possibleHits.map((w) => {
                                const cLogo = w.favTeam ? getClubLogoUrl(w.favTeam) : '';
                                return (
                                  <div
                                    key={w.id}
                                    onClick={() => onOpenContestantDossier(w.id)}
                                    className={`px-2.5 py-1.5 rounded-xl border ${palette.divider} ${palette.subBg} flex items-center justify-between gap-1.5 text-[11.5px] tabular-nums cursor-pointer`}
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      {cLogo && (
                                        <img
                                          src={cLogo}
                                          alt=""
                                          className="w-3.5 h-3.5 object-contain shrink-0"
                                        />
                                      )}
                                      <span className="truncate font-semibold">
                                        {formatPersonName(w.rawName)}
                                      </span>
                                    </div>
                                    <span className="font-extrabold shrink-0">{w.pred}</span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      {etmlPredRadar.eliminatedHits.length > 0 && (
                        <div className={`pt-2 border-t ${palette.divider} space-y-2`}>
                          <button
                            type="button"
                            onClick={() => setShowEliminated((v) => !v)}
                            className={`w-full flex items-center justify-between text-[11.5px] font-bold cursor-pointer ${palette.muted}`}
                          >
                            <span>
                              Şansı Kalmayanlar ({etmlPredRadar.eliminatedHits.length})
                            </span>
                            <span>{showEliminated ? 'Gizle ▲' : 'Göster ▼'}</span>
                          </button>

                          {showEliminated && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 opacity-65">
                              {etmlPredRadar.eliminatedHits.map((w) => (
                                <div
                                  key={w.id}
                                  onClick={() => onOpenContestantDossier(w.id)}
                                  className={`px-2.5 py-1.5 rounded-lg border ${palette.divider} ${palette.subBg} flex items-center justify-between gap-1.5 text-[11px] tabular-nums cursor-pointer`}
                                >
                                  <span className="truncate line-through">
                                    {formatPersonName(w.rawName)}
                                  </span>
                                  <span className="font-bold shrink-0">{w.pred}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* 2. KART: MAÇ ÖNİZLEMESİ */}
              <div className={`rounded-2xl border ${palette.cardBg} p-3.5 sm:p-4 space-y-4`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-extrabold tracking-tight">Maç önizlemesi</span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {homeLogo && (
                      <img src={homeLogo} alt="" className="w-6 h-6 object-contain shrink-0" />
                    )}
                    <span className="text-[12.5px] font-bold truncate">
                      {formatEntityName(homeNameRaw)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[12.5px] font-bold truncate text-right">
                      {formatEntityName(awayNameRaw)}
                    </span>
                    {awayLogo && (
                      <img src={awayLogo} alt="" className="w-6 h-6 object-contain shrink-0" />
                    )}
                  </div>
                </div>

                <div className={`pt-3 border-t ${palette.divider} space-y-2.5`}>
                  <div className={`text-[12px] font-extrabold ${palette.muted}`}>
                    Sıralama ve form
                  </div>

                  {modalLoading && !homeStandingRow && !awayStandingRow ? (
                    <div className={`py-4 text-center text-xs font-semibold ${palette.muted}`}>
                      Sıralama ve form durumu yükleniyor...
                    </div>
                  ) : homeStandingRow || awayStandingRow ? (
                    <div className={`rounded-xl border ${palette.divider} overflow-x-auto tabular-nums`}>
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className={`border-b ${palette.divider} ${palette.subBg} text-[10.5px] font-bold ${palette.muted}`}>
                            <th className="py-2 pl-2.5 pr-1 w-10 text-center">#</th>
                            <th className="py-2 px-2">Takım</th>
                            <th className="py-2 px-1 text-center w-8">O</th>
                            <th className="py-2 px-1 text-center w-9">AV</th>
                            <th className="py-2 px-1.5 text-center w-9">P</th>
                            <th className="py-2 pl-1 pr-2.5 text-right">Son 5</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${palette.divider}`}>
                          {[
                            { row: homeStandingRow, fallbackName: homeNameRaw, logo: homeLogo },
                            { row: awayStandingRow, fallbackName: awayNameRaw, logo: awayLogo }
                          ].map((item, idx) => {
                            const r = item.row;
                            return (
                              <tr key={idx}>
                                <td className="py-2.5 pl-2.5 pr-1 text-center font-extrabold whitespace-nowrap">
                                  <span>{r?.rank ?? '-'}</span>
                                  {r?.rankDelta > 0 && (
                                    <span className="ml-0.5 text-[9.5px] text-[#00985f]">
                                      ▲{r.rankDelta}
                                    </span>
                                  )}
                                  {r?.rankDelta < 0 && (
                                    <span className="ml-0.5 text-[9.5px] text-rose-500">
                                      ▼{Math.abs(r.rankDelta)}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    {item.logo && (
                                      <img
                                        src={item.logo}
                                        alt=""
                                        className="w-4 h-4 object-contain shrink-0"
                                      />
                                    )}
                                    <span className="font-bold truncate">
                                      {formatEntityName(item.fallbackName)}
                                    </span>
                                  </div>
                                </td>
                                <td className={`py-2.5 px-1 text-center ${palette.muted}`}>
                                  {r?.played ?? '-'}
                                </td>
                                <td className="py-2.5 px-1 text-center font-semibold">
                                  {r
                                    ? r.goalsDiff > 0
                                      ? `+${r.goalsDiff}`
                                      : r.goalsDiff
                                    : '-'}
                                </td>
                                <td className="py-2.5 px-1.5 text-center font-black">
                                  {r?.points ?? '-'}
                                </td>
                                <td className="py-2.5 pl-1 pr-2.5 text-right">
                                  {renderFormBadges(r?.form)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className={`text-[11.5px] ${palette.muted}`}>
                      Bu turnuva aşaması için lig puan sıralaması bulunmuyor.
                    </div>
                  )}
                </div>

                <div className={`pt-3 border-t ${palette.divider} space-y-2.5 tabular-nums`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[12px] font-extrabold ${palette.muted}`}>
                      Kendi aralarındaki son {effectiveH2hMatches.length > 0 ? effectiveH2hMatches.length : 5} maç
                    </span>
                    {effectiveH2hMatches.length > 0 && (
                      <span className={`text-[10.5px] font-bold ${palette.muted}`}>
                        Geçmiş Karşılaşmalar
                      </span>
                    )}
                  </div>

                  {(modalLoading || h2hLoading) && effectiveH2hMatches.length === 0 ? (
                    <div className={`py-4 text-center text-xs font-semibold ${palette.muted}`}>
                      Aralarındaki geçmiş maçlar yükleniyor...
                    </div>
                  ) : effectiveH2hMatches.length === 0 ? (
                    <div className={`rounded-xl ${palette.subBg} px-3.5 py-2.5 text-[11.5px] ${palette.muted}`}>
                      İki takım arasında kayıtlı yakın dönem resmi karşılaşma bulunamadı.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className={`rounded-xl ${palette.subBg} p-2.5 grid grid-cols-3 items-center text-center gap-2`}>
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="text-sm font-black text-[#00985f]">
                            {h2hHomeClubWins}
                          </span>
                          <span className="text-[10.5px] font-bold truncate max-w-full">
                            {formatEntityName(homeNameRaw)}
                          </span>
                        </div>

                        <div className={`flex flex-col items-center gap-0.5 border-x ${palette.divider}`}>
                          <span className="text-sm font-black">{h2hDraws}</span>
                          <span className={`text-[10.5px] font-bold ${palette.muted}`}>
                            Beraberlik
                          </span>
                        </div>

                        <div className="flex flex-col items-center gap-0.5">
                          <span className="text-sm font-black text-sky-500">
                            {h2hAwayClubWins}
                          </span>
                          <span className="text-[10.5px] font-bold truncate max-w-full">
                            {formatEntityName(awayNameRaw)}
                          </span>
                        </div>
                      </div>

                      <div className={`rounded-xl border ${palette.divider} divide-y`}>
                        {effectiveH2hMatches.map((hx, idx) => {
                          const hWin = hx.homeGoals > hx.awayGoals;
                          const aWin = hx.awayGoals > hx.homeGoals;
                          const hCrest = getClubLogoUrl(hx.homeName) || hx.homeLogo;
                          const aCrest = getClubLogoUrl(hx.awayName) || hx.awayLogo;

                          return (
                            <div
                              key={`${hx.fixtureId}-${idx}`}
                              className="px-2.5 sm:px-3 py-2 grid grid-cols-[68px_minmax(0,1fr)_52px_minmax(0,1fr)] items-center gap-1.5 text-[11.5px]"
                            >
                              <div className="flex flex-col min-w-0">
                                <span className={`text-[10.5px] font-semibold ${palette.muted}`}>
                                  {hx.date}
                                </span>
                                {hx.leagueName && (
                                  <span className={`text-[9.5px] truncate opacity-75 ${palette.muted}`}>
                                    {hx.leagueName}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-end gap-1.5 min-w-0">
                                <span
                                  className={`truncate text-right ${
                                    hWin ? 'font-extrabold' : 'font-medium opacity-85'
                                  }`}
                                >
                                  {formatEntityName(hx.homeName)}
                                </span>
                                {hCrest && (
                                  <img
                                    src={hCrest}
                                    alt=""
                                    className="w-4 h-4 object-contain shrink-0"
                                  />
                                )}
                              </div>

                              <div className="flex items-center justify-center">
                                <span
                                  className={`px-2 py-0.5 rounded-md font-black text-[11.5px] ${palette.subBg}`}
                                >
                                  {hx.homeGoals} - {hx.awayGoals}
                                </span>
                              </div>

                              <div className="flex items-center justify-start gap-1.5 min-w-0">
                                {aCrest && (
                                  <img
                                    src={aCrest}
                                    alt=""
                                    className="w-4 h-4 object-contain shrink-0"
                                  />
                                )}
                                <span
                                  className={`truncate text-left ${
                                    aWin ? 'font-extrabold' : 'font-medium opacity-85'
                                  }`}
                                >
                                  {formatEntityName(hx.awayName)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {activeInsight &&
                  (activeInsight.homePct + activeInsight.drawPct + activeInsight.awayPct > 0 ||
                    (activeInsight.topScores || []).length > 0) && (
                    <div className={`pt-3 border-t ${palette.divider} space-y-2.5 tabular-nums`}>
                      <div className={`text-[12px] font-extrabold ${palette.muted}`}>
                        Kazanma olasılığı &amp; olası skorlar
                      </div>

                      {activeInsight.homePct + activeInsight.drawPct + activeInsight.awayPct > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-extrabold">
                            <span className="text-[#00985f]">%{activeInsight.homePct}</span>
                            <span className={palette.muted}>
                              Beraberlik %{activeInsight.drawPct}
                            </span>
                            <span className="text-sky-500">%{activeInsight.awayPct}</span>
                          </div>
                          <div className={`w-full h-2 rounded-full ${palette.subBg} overflow-hidden flex gap-[2px]`}>
                            <div
                              style={{ width: `${activeInsight.homePct}%` }}
                              className="h-full bg-[#00985f] rounded-l-full"
                            />
                            <div
                              style={{ width: `${activeInsight.drawPct}%` }}
                              className="h-full bg-amber-400"
                            />
                            <div
                              style={{ width: `${activeInsight.awayPct}%` }}
                              className="h-full bg-sky-500 rounded-r-full"
                            />
                          </div>
                        </div>
                      )}

                      {Array.isArray(activeInsight.topScores) &&
                        activeInsight.topScores.length > 0 && (
                          <div className="grid grid-cols-4 gap-2 pt-1">
                            {activeInsight.topScores.map((sc: any, sIdx: number) => {
                              const canTapPick = Boolean(
                                bulletinMatch && etmlPredRadar?.canEdit
                              );
                              const isMyPick = etmlPredRadar?.myPred === sc.score;
                              return (
                                <button
                                  key={sIdx}
                                  type="button"
                                  disabled={!canTapPick}
                                  onClick={() => {
                                    if (bulletinMatch && canTapPick) {
                                      onDirectScorePick(
                                        bulletinMatch.week_num,
                                        bulletinMatch.id,
                                        sc.score
                                      );
                                    }
                                  }}
                                  className={`rounded-xl border py-2 px-2 flex flex-col items-center justify-center gap-0.5 transition-all ${
                                    isMyPick
                                      ? 'border-[#00985f] bg-[#00985f]/15'
                                      : `${palette.divider} ${palette.subBg}`
                                  } ${canTapPick ? 'cursor-pointer active:scale-95' : 'cursor-default'}`}
                                >
                                  <span className="text-sm font-black">{sc.score}</span>
                                  <span className={`text-[10.5px] font-bold ${palette.muted}`}>
                                    %{sc.pct}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                    </div>
                  )}
              </div>
            </div>
          )}

          {/* SEKME 2: AYRINTILAR (KARŞI BOŞLUKTA FOTOĞRAFLI & YEŞİL/KIRMIZI DEĞİŞİKLİKLİ MAÇ OLAYLARI) */}
          {activeTab === 'DETAILS' && (
            <div className="space-y-3">
              <div className={`rounded-2xl border ${palette.cardBg} p-3.5 sm:p-4 space-y-2.5`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-extrabold tracking-tight">Maç İnfosu</span>
                  {isAdminUser && (
                    <button
                      type="button"
                      onClick={() => onOpenThemeStudio(rawCategory)}
                      className="px-2.5 py-1 rounded-lg border border-amber-400/50 bg-amber-500/15 text-amber-500 text-[10.5px] font-black cursor-pointer"
                    >
                      🎨 Lig Teması Ata
                    </button>
                  )}
                </div>

                <div className={`divide-y ${palette.divider} text-xs`}>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className={palette.muted}>Turnuva</span>
                    <span className="font-bold inline-flex items-center gap-1.5">
                      {renderLeagueLogo(rawCategory, !isLight, 'w-4 h-4 object-contain')}
                      <span>
                        {formatEntityName(rawCategory)}
                        {roundText ? ` · ${roundText}` : ''}
                      </span>
                    </span>
                  </div>

                  <div className="py-2 flex items-center justify-between gap-2 tabular-nums">
                    <span className={palette.muted}>Tarih &amp; Başlama Saati</span>
                    <span className="font-bold">
                      {bulletinMatch?.date || datePillText} · {kickoffTimeStr}
                    </span>
                  </div>

                  {effectiveVenueName && (
                    <div className="py-2 flex items-center justify-between gap-2">
                      <span className={palette.muted}>Stadyum</span>
                      <span className="font-bold text-right">📍 {effectiveVenueName}</span>
                    </div>
                  )}

                  {effectiveReferee && (
                    <div className="py-2 flex items-center justify-between gap-2">
                      <span className={palette.muted}>Hakem</span>
                      <span className="font-bold text-right">⚖️ {effectiveReferee}</span>
                    </div>
                  )}

                  {bulletinMatch && (
                    <div className="py-2 flex items-center justify-between gap-2 tabular-nums">
                      <span className={palette.muted}>ETML Bülten Kaydı</span>
                      <span className="font-extrabold">
                        {bulletinMatch.week_num}. Hafta · {bulletinMatch.id}. Maç (
                        {isTffPool ? 'TFF Havuzu' : 'FIFA Havuzu'})
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {effectiveManOfTheMatch && (
                <div
                  onClick={() =>
                    onOpenPlayerProfile(
                      effectiveManOfTheMatch.id,
                      effectiveManOfTheMatch.name,
                      effectiveManOfTheMatch.photo,
                      effectiveManOfTheMatch.teamName,
                      effectiveManOfTheMatch.teamLogo
                    )
                  }
                  className={`rounded-2xl border ${palette.cardBg} p-3.5 flex items-center justify-between gap-3 cursor-pointer tabular-nums`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatarCircle
                      src={effectiveManOfTheMatch.photo}
                      alt={effectiveManOfTheMatch.name}
                      sizeClass="w-11 h-11"
                      borderClass="border-2 border-amber-400"
                    />
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-black text-amber-500 uppercase">
                        ⭐ Maçın Oyuncusu
                      </div>
                      <div className="text-[13.5px] font-extrabold truncate">
                        {effectiveManOfTheMatch.name}
                      </div>
                      <div className={`text-[11px] truncate ${palette.muted}`}>
                        {effectiveManOfTheMatch.teamName}
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-amber-400 text-slate-950 text-xs font-black shrink-0">
                    ★ {effectiveManOfTheMatch.rating}
                  </span>
                </div>
              )}

              <div className={`rounded-2xl border ${palette.cardBg} p-3.5 sm:p-4 space-y-2.5`}>
                <div className="text-[14px] font-extrabold tracking-tight">Maç Olayları</div>

                {(modalLoading || supplementLoading) && mdlEvents.length === 0 ? (
                  <div className={`py-6 text-center font-semibold ${palette.muted}`}>
                    Maç olayları yükleniyor...
                  </div>
                ) : mdlEvents.length === 0 ? (
                  <div className={`py-6 text-center font-semibold ${palette.muted}`}>
                    {isLiveNow
                      ? 'Müsabaka oynanıyor; henüz gol, kart veya değişiklik kaydı oluşmadı.'
                      : isFinNow
                      ? 'Bu müsabaka için detaylı olay kaydı bulunmuyor.'
                      : 'Maç başladığında goller, kartlar, değişiklikler ve VAR kararları burada yer alacak.'}
                  </div>
                ) : (
                  <div className="space-y-2 tabular-nums">
                    {mdlEvents.map((ev: any, idx: number) => {
                      const isH = Boolean(ev.isHome);
                      const isVar =
                        String(ev.type || '').toLowerCase() === 'var' ||
                        /disallow|cancel/i.test(String(ev.detail || ''));
                      const isGoal = !isVar && ev.type === 'Goal';
                      const isMissedPen =
                        isGoal && String(ev.detail || '').toLowerCase().includes('missed');
                      const isSubst = !isVar && ev.type === 'subst';
                      const isCard = !isVar && ev.type === 'Card';
                      const isYellow =
                        isCard &&
                        String(ev.detail || '').toLowerCase().includes('yellow') &&
                        !String(ev.detail || '').toLowerCase().includes('second');

                      const icon = isVar
                        ? '📺'
                        : isGoal
                        ? isMissedPen
                          ? '❌'
                          : '⚽'
                        : isCard
                        ? isYellow
                          ? '🟨'
                          : '🟥'
                        : isSubst
                        ? '⇄'
                        : '•';

                      const minLabel = `${ev.elapsed}${ev.extra ? `+${ev.extra}` : ''}'`;
                      const tName = isH ? homeNameRaw : awayNameRaw;
                      const tLogo = isH ? homeLogo : awayLogo;

                      // Giren / Çıkan veya Tekil Aksiyon Oyuncusu Fotoğraf ve Profil Bilgileri
                      const subInName = isSubst
                        ? String(ev.assistName || ev.playerName || '').trim()
                        : '';
                      const subOutName =
                        isSubst && ev.assistName && ev.playerName
                          ? String(ev.playerName || '').trim()
                          : '';

                      const subInMedia = isSubst
                        ? resolveEventPlayerMedia(
                            ev.assistName ? ev.assistId : ev.playerId,
                            subInName,
                            ev.assistPhoto,
                            isH
                          )
                        : { id: 0, photo: '' };

                      const subOutMedia =
                        isSubst && subOutName
                          ? resolveEventPlayerMedia(
                              ev.playerId,
                              subOutName,
                              ev.playerPhoto,
                              isH
                            )
                          : { id: 0, photo: '' };

                      const primaryName = isSubst
                        ? subInName
                        : String(ev.playerName || (isVar ? 'VAR İncelemesi' : '')).trim();

                      const singleMedia = !isSubst
                        ? resolveEventPlayerMedia(
                            ev.playerId,
                            primaryName,
                            ev.playerPhoto,
                            isH
                          )
                        : { id: 0, photo: '' };

                      const primaryClickId = isSubst ? subInMedia.id : singleMedia.id;
                      const primaryClickPhoto = isSubst ? subInMedia.photo : singleMedia.photo;

                      const singleRingCls =
                        isGoal && !isMissedPen
                          ? 'border-2 border-[#16a34a] ring-2 ring-[#16a34a]/20'
                          : isCard && isYellow
                          ? 'border-2 border-amber-400 ring-2 ring-amber-400/20'
                          : isCard && !isYellow
                          ? 'border-2 border-[#dc2626] ring-2 ring-[#dc2626]/20'
                          : `border-2 ${isLight ? 'border-white' : 'border-slate-700'}`;

                      return (
                        <div
                          key={idx}
                          onClick={() =>
                            primaryClickId > 0 &&
                            onOpenPlayerProfile(
                              primaryClickId,
                              primaryName,
                              primaryClickPhoto,
                              tName,
                              tLogo
                            )
                          }
                          className={`px-2.5 sm:px-3 py-2 rounded-xl border ${palette.divider} ${palette.subBg} flex items-center gap-2 sm:gap-2.5 ${
                            isH ? 'flex-row' : 'flex-row-reverse text-right'
                          } ${primaryClickId > 0 ? 'cursor-pointer' : ''}`}
                        >
                          {/* 1) DAKİKA */}
                          <span className="min-w-[33px] px-1.5 py-1 rounded-lg bg-black/10 dark:bg-white/10 text-[11px] font-black text-center shrink-0">
                            {minLabel}
                          </span>

                          {/* 2) OLAY İKONU */}
                          <span className="text-sm shrink-0">{icon}</span>

                          {/* 3) OYUNCU İSMİ & DETAY METNİ */}
                          <div className="min-w-0 flex-1">
                            {isSubst ? (
                              <div className="space-y-0.5">
                                <div
                                  className={`flex items-center gap-1 flex-wrap ${
                                    isH ? 'justify-start' : 'justify-end'
                                  }`}
                                >
                                  <span className="font-extrabold text-[12.5px] text-[#00985f] dark:text-[#34d399]">
                                    ↑ {subInName}
                                  </span>
                                </div>
                                {subOutName && (
                                  <div className="text-[11px] text-rose-500 font-semibold">
                                    ↓ Çıkan: {subOutName}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <>
                                <div
                                  className={`flex items-center gap-1.5 flex-wrap ${
                                    isH ? 'justify-start' : 'justify-end'
                                  }`}
                                >
                                  <span className="font-extrabold text-[12.5px]">
                                    {primaryName}
                                  </span>
                                  {isGoal && ev.runningScore && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#00985f] text-white text-[10.5px] font-black">
                                      {ev.runningScore}
                                    </span>
                                  )}
                                  {ev.methodLabel && (
                                    <span
                                      className={`text-[10.5px] font-semibold ${palette.muted}`}
                                    >
                                      ({ev.methodLabel})
                                    </span>
                                  )}
                                </div>
                                {isGoal && !isMissedPen && ev.assistName && (
                                  <div className={`text-[11px] ${palette.muted}`}>
                                    Asist: {ev.assistName}
                                  </div>
                                )}
                              </>
                            )}
                          </div>

                          {/* 4) KARŞI BOŞLUKTAKİ OYUNCU FOTOĞRAFI (Ev Sahibinde Sağda • Deplasmanda Solda) */}
                          {isSubst ? (
                            <div
                              className={`shrink-0 flex items-center gap-1.5 px-1.5 py-1 rounded-full ${
                                isLight ? 'bg-white/80' : 'bg-black/20'
                              }`}
                            >
                              {/* Giren Oyuncu (Yeşil Halka + ↑) */}
                              <div
                                title={subInName ? `Giren: ${subInName}` : undefined}
                                onClick={(e) => {
                                  if (subInMedia.id > 0) {
                                    e.stopPropagation();
                                    onOpenPlayerProfile(
                                      subInMedia.id,
                                      subInName,
                                      subInMedia.photo,
                                      tName,
                                      tLogo
                                    );
                                  }
                                }}
                                className="relative shrink-0"
                              >
                                <PlayerAvatarCircle
                                  src={subInMedia.photo}
                                  alt={subInName}
                                  sizeClass="w-8 h-8 sm:w-9 sm:h-9"
                                  borderClass="border-2 border-[#00985f] ring-2 ring-[#00985f]/20"
                                />
                                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#00985f] text-white text-[8.5px] font-black inline-flex items-center justify-center shadow leading-none">
                                  ↑
                                </span>
                              </div>

                              {/* Çıkan Oyuncu (Kırmızı Halka + ↓) */}
                              {subOutName && (
                                <div
                                  title={`Çıkan: ${subOutName}`}
                                  onClick={(e) => {
                                    if (subOutMedia.id > 0) {
                                      e.stopPropagation();
                                      onOpenPlayerProfile(
                                        subOutMedia.id,
                                        subOutName,
                                        subOutMedia.photo,
                                        tName,
                                        tLogo
                                      );
                                    }
                                  }}
                                  className="relative shrink-0"
                                >
                                  <PlayerAvatarCircle
                                    src={subOutMedia.photo}
                                    alt={subOutName}
                                    sizeClass="w-8 h-8 sm:w-9 sm:h-9"
                                    borderClass="border-2 border-rose-500 ring-2 ring-rose-500/20"
                                  />
                                  <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-rose-500 text-white text-[8.5px] font-black inline-flex items-center justify-center shadow leading-none">
                                    ↓
                                  </span>
                                </div>
                              )}
                            </div>
                          ) : (
                            primaryName &&
                            !isVar && (
                              <div className="shrink-0">
                                <PlayerAvatarCircle
                                  src={singleMedia.photo}
                                  alt={primaryName}
                                  sizeClass="w-9 h-9 sm:w-10 sm:h-10"
                                  borderClass={singleRingCls}
                                />
                              </div>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SEKME 3: İSTATİSTİK */}
          {activeTab === 'STATS' && (() => {
            const hasApiStats =
              effectiveStatistics.length >= 2 &&
              (effectiveStatistics[0]?.items?.length || 0) > 0;
            const hItems = hasApiStats ? effectiveStatistics[0]?.items || [] : [];
            const aItems = hasApiStats ? effectiveStatistics[1]?.items || [] : [];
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

            return (
              <div className={`rounded-2xl border ${palette.cardBg} p-4 space-y-3.5 tabular-nums`}>
                {!hasApiStats ? (
                  <div className="py-7 text-center space-y-3">
                    <div className={`font-semibold ${palette.muted}`}>
                      {supplementLoading || modalLoading
                        ? 'Saha istatistikleri kontrol ediliyor...'
                        : 'Bu kupa/tur müsabakası için API-Sports saha istatistiği yayınlamadı (yalnızca skor ve olaylar aktif).'}
                    </div>
                    {!supplementLoading && !modalLoading && (isLiveNow || isFinNow) && (
                      <button
                        type="button"
                        onClick={() => fetchSupplementFixture(true)}
                        className={`px-3.5 py-1.5 rounded-xl border ${palette.divider} ${palette.subBg} text-xs font-extrabold cursor-pointer`}
                      >
                        🔄 Tekrar Kontrol Et
                      </button>
                    )}
                  </div>
                ) : (
                  hItems.map((hs: any, idx: number) => {
                    const as = aItems.find((x: any) => x.type === hs.type);
                    const hVal = hs.value ?? 0;
                    const aVal = as?.value ?? 0;
                    const hN = parseFloat(String(hVal).replace('%', '')) || 0;
                    const aN = parseFloat(String(aVal).replace('%', '')) || 0;
                    const pct = hN + aN > 0 ? Math.round((hN / (hN + aN)) * 100) : 50;

                    return (
                      <div key={idx} className="space-y-1.5">
                        <div className="flex items-center justify-between font-extrabold text-xs">
                          <span>{String(hVal)}</span>
                          <span className={palette.muted}>{trLabels[hs.type] || hs.type}</span>
                          <span>{String(aVal)}</span>
                        </div>
                        <div className={`w-full h-1.5 rounded-full ${palette.subBg} overflow-hidden flex`}>
                          <div style={{ width: `${pct}%` }} className="h-full bg-[#00985f]" />
                          <div
                            style={{ width: `${100 - pct}%` }}
                            className="h-full bg-[#64748b]"
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            );
          })()}

          {/* SEKME 4: KADROLAR — FOTMOB MUHTEMEL (GRİ SAHA) & RESMİ İLK 11 (YEŞİL SAHA) */}
          {activeTab === 'LINEUPS' && (
            <MatchSquadModal
              fixtureId={currentFixtureId}
              homeId={resolvedHomeApiId}
              awayId={resolvedAwayApiId}
              homeName={homeNameRaw}
              awayName={awayNameRaw}
              homeLogo={homeLogo}
              awayLogo={awayLogo}
              matchDate={bulletinMatch?.date || ''}
              visualMode={visualMode}
              existingLineups={effectiveLineups}
              existingInjuries={
                Array.isArray(modalData?.injuries) && modalData.injuries.length > 0
                  ? modalData.injuries
                  : lazyInjuries
              }
              onOpenPlayerProfile={onOpenPlayerProfile}
            />
          )}
          {(false as boolean) && activeTab === 'LINEUPS' && (() => {
            const hasOfficialLineups = effectiveLineups.length > 0;
            const isProbableMode = !hasOfficialLineups && probableLineups.length > 0;
            const lineups: any[] = hasOfficialLineups ? effectiveLineups : probableLineups;

            const injuries: any[] =
              Array.isArray(modalData?.injuries) && modalData.injuries.length > 0
                ? modalData.injuries
                : lazyInjuries;

            if (lineups.length === 0 && injuries.length === 0) {
              return (
                <div className={`rounded-2xl border ${palette.cardBg} p-8 text-center space-y-3`}>
                  <div className={`font-semibold ${palette.muted}`}>
                    {probableLoading || supplementLoading || modalLoading
                      ? 'Kadrolar, saha dizilişi ve sakat/cezalı listesi yükleniyor...'
                      : isLiveNow || isFinNow
                      ? 'Bu müsabaka turunda saha dizilişi verisi paylaşılmadı.'
                      : 'Bu müsabaka için tahmini veya resmi kadro verisi henüz oluşmadı.'}
                  </div>
                  {!probableLoading && !supplementLoading && !modalLoading && (
                    <button
                      type="button"
                      onClick={() => {
                        setProbableFetchedKey('');
                        fetchSupplementFixture(true);
                      }}
                      className={`px-3.5 py-1.5 rounded-xl border ${palette.divider} ${palette.subBg} text-xs font-extrabold cursor-pointer`}
                    >
                      🔄 Kadroları Kontrol Et
                    </button>
                  )}
                </div>
              );
            }

            const homeLn = lineups.find((l) => !l.isAway) || lineups[0];
            const awayLn = lineups.find((l) => l.isAway) || lineups[1];

            const homeRows = homeLn
              ? normalizeRowsForVerticalPitch(homeLn.pitchRows || [], false)
              : [];
            const awayRows = awayLn
              ? normalizeRowsForVerticalPitch(awayLn.pitchRows || [], true)
              : [];

            const hDisplayCrest = homeLogo || homeLn?.teamLogo || '';
            const aDisplayCrest = awayLogo || awayLn?.teamLogo || '';

            const homeTid = Number(homeLn?.teamId || resolvedHomeApiId || 0);
            const awayTid = Number(awayLn?.teamId || resolvedAwayApiId || 0);
            const homeRefName = homeLn?.teamName || homeNameRaw;
            const awayRefName = awayLn?.teamName || awayNameRaw;

            const homeInjuries: any[] = [];
            const awayInjuries: any[] = [];

            injuries.forEach((inj: any) => {
              const injTid = Number(inj?.teamId || 0);
              if (typeof inj?.isHome === 'boolean') {
                if (inj.isHome) homeInjuries.push(inj);
                else awayInjuries.push(inj);
              } else if (homeTid > 0 && injTid === homeTid) {
                homeInjuries.push(inj);
              } else if (awayTid > 0 && injTid === awayTid) {
                awayInjuries.push(inj);
              } else if (strictClubsMatch(inj?.teamName, homeRefName)) {
                homeInjuries.push(inj);
              } else {
                awayInjuries.push(inj);
              }
            });

            const homeSubs: any[] = !isProbableMode && Array.isArray(homeLn?.substitutes)
              ? homeLn.substitutes
              : [];
            const awaySubs: any[] = !isProbableMode && Array.isArray(awayLn?.substitutes)
              ? awayLn.substitutes
              : [];

            const pitchSurfaceBg = isProbableMode ? 'bg-[#566270]' : 'bg-[#0e8e51]';
            const pitchBarBg = isProbableMode ? 'bg-[#485360]' : 'bg-[#0a7542]';
            const pitchBorderCls = isProbableMode
              ? 'border-[#667382]/60'
              : 'border-[#199e5f]/55';

            const renderVerticalPitchPlayer = (p: any, teamObj: any) => {
              const badges = !isProbableMode ? getBadgesForPlayer(p) : null;
              const rtNum = p.rating ? parseFloat(String(p.rating)) : 0;
              const ratingBg =
                rtNum >= 8.0
                  ? 'bg-[#2563eb]'
                  : rtNum >= 7.0
                  ? 'bg-[#16a34a]'
                  : rtNum > 0 && rtNum < 6.0
                  ? 'bg-[#dc2626]'
                  : 'bg-[#d97706]';

              return (
                <div
                  key={`vpn-${p.id || p.name}`}
                  onClick={() =>
                    p.id > 0 &&
                    onOpenPlayerProfile(
                      p.id,
                      p.name,
                      p.photo,
                      teamObj?.teamName,
                      teamObj?.teamLogo
                    )
                  }
                  className="flex flex-col items-center justify-center w-[62px] sm:w-[78px] text-center cursor-pointer group"
                >
                  <div className="relative">
                    <PlayerAvatarCircle
                      src={p.photo}
                      alt={p.name}
                      sizeClass="w-10 h-10 sm:w-12 sm:h-12"
                      borderClass="border-2 border-white group-hover:scale-105 transition-transform"
                    />

                    {!isProbableMode && p.rating && (
                      <span
                        className={`absolute -top-1 -right-2.5 px-1.5 py-[0.5px] rounded-full ${ratingBg} text-white text-[8.5px] sm:text-[9px] font-black tabular-nums shadow`}
                      >
                        {p.rating}
                      </span>
                    )}

                    {(badges?.red || badges?.yellow || badges?.subOutMin) && (
                      <span className="absolute -top-1 -left-2 flex items-center gap-0.5">
                        {badges.red ? (
                          <span className="w-2.5 h-3.5 rounded-[2px] bg-[#dc2626] border border-white shadow" />
                        ) : badges.yellow ? (
                          <span className="w-2.5 h-3.5 rounded-[2px] bg-[#facc15] border border-slate-900/30 shadow" />
                        ) : null}
                        {badges.subOutMin && (
                          <span
                            title={`${badges.subOutMin}' oyundan çıktı`}
                            className="w-3.5 h-3.5 rounded-full bg-[#dc2626] text-white text-[8.5px] font-black inline-flex items-center justify-center shadow leading-none"
                          >
                            ↓
                          </span>
                        )}
                      </span>
                    )}

                    {badges && (badges.goals > 0 || badges.assists > 0) && (
                      <span className="absolute -bottom-1 -right-2 inline-flex items-center gap-0.5">
                        {badges.goals > 0 && (
                          <span className="w-4 h-4 rounded-full bg-white text-[10px] inline-flex items-center justify-center shadow border border-slate-300 leading-none">
                            ⚽
                          </span>
                        )}
                        {badges.assists > 0 && (
                          <span className="w-4 h-4 rounded-full bg-white text-[9px] inline-flex items-center justify-center shadow border border-slate-300 leading-none">
                            👟
                          </span>
                        )}
                      </span>
                    )}
                  </div>

                  <span className="mt-1 text-white text-[10px] sm:text-[11px] font-extrabold leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)] max-w-[66px] sm:max-w-[84px] truncate">
                    {p.number ? `${p.number} ` : ''}
                    {p.shortName || extractShortPlayerName(p.name)}
                  </span>
                </div>
              );
            };

            const renderCenteredSubItem = (p: any, teamLn: any, crestUrl: string, fallbackName: string, idx: number) => {
              const b = getBadgesForPlayer(p);
              const subMin = p.subInMin || b?.subInMin;
              const goalsCnt = Math.max(Number(p.goals || 0), Number(b?.goals || 0));
              const assistsCnt = Number(b?.assists || 0);
              const hasRed = Boolean(p.red || b?.red);
              const hasYellow = Boolean(p.yellow || b?.yellow);

              return (
                <div
                  key={`sub-c-${fallbackName}-${p.id || idx}`}
                  onClick={() =>
                    p.id > 0 &&
                    onOpenPlayerProfile(
                      p.id,
                      p.name,
                      p.photo,
                      teamLn?.teamName || fallbackName,
                      crestUrl
                    )
                  }
                  className={`py-1.5 px-2 rounded-xl flex flex-col items-center text-center cursor-pointer transition-colors ${palette.hoverRow}`}
                >
                  <div className="relative">
                    <PlayerAvatarCircle
                      src={p.photo}
                      alt={p.name}
                      sizeClass="w-11 h-11 sm:w-12 sm:h-12"
                      borderClass={`border-2 ${subMin ? 'border-[#00985f]' : palette.divider}`}
                    />

                    {p.rating && (
                      <span className="absolute -top-1 -right-2.5 px-1.5 py-[0.5px] rounded-full bg-[#16a34a] text-white text-[8.5px] font-black tabular-nums shadow">
                        {p.rating}
                      </span>
                    )}

                    {(hasRed || hasYellow) && (
                      <span
                        className={`absolute -top-1 -left-1.5 w-2.5 h-3.5 rounded-[2px] border border-white shadow ${
                          hasRed ? 'bg-[#dc2626]' : 'bg-[#facc15]'
                        }`}
                      />
                    )}

                    {subMin && (
                      <span className="absolute -bottom-1 -left-2 px-1.5 py-[0.5px] rounded-full bg-[#00985f] text-white text-[8.5px] font-black shadow leading-tight">
                        ↑ {subMin}&apos;
                      </span>
                    )}

                    {(goalsCnt > 0 || assistsCnt > 0) && (
                      <span className="absolute -bottom-1 -right-2 inline-flex items-center gap-0.5">
                        {goalsCnt > 0 && (
                          <span className="w-4 h-4 rounded-full bg-white text-[10px] inline-flex items-center justify-center shadow border border-slate-200 leading-none">
                            ⚽
                          </span>
                        )}
                        {assistsCnt > 0 && (
                          <span className="w-4 h-4 rounded-full bg-white text-[9px] inline-flex items-center justify-center shadow border border-slate-200 leading-none">
                            👟
                          </span>
                        )}
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 text-[11.5px] sm:text-xs font-extrabold leading-tight line-clamp-1">
                    {p.number ? `${p.number} ` : ''}
                    {p.name}
                  </div>
                  <div className={`text-[10.5px] font-medium ${palette.muted}`}>
                    {formatPositionLabelTr(p.pos)}
                  </div>
                </div>
              );
            };

            const renderCenteredInjuryItem = (inj: any, crestUrl: string, fallbackName: string, idx: number) => {
              const reasonText = String(inj.reasonTr || 'Kadroda Yok');
              const lowR = reasonText.toLowerCase();
              const isCardSusp = lowR.includes('kart') || lowR.includes('cezalı');
              const isNational = lowR.includes('milli');
              const isDoubt = Boolean(inj.isQuestionable) || lowR.includes('şüpheli');

              return (
                <div
                  key={`inj-c-${fallbackName}-${inj.playerId || idx}`}
                  onClick={() =>
                    Number(inj.playerId) > 0 &&
                    onOpenPlayerProfile(
                      Number(inj.playerId),
                      inj.playerName,
                      inj.playerPhoto,
                      inj.teamName || fallbackName,
                      inj.teamLogo || crestUrl
                    )
                  }
                  className={`py-1.5 px-2 rounded-xl flex flex-col items-center text-center transition-colors ${
                    Number(inj.playerId) > 0 ? `cursor-pointer ${palette.hoverRow}` : ''
                  }`}
                >
                  <div className="relative">
                    <PlayerAvatarCircle
                      src={inj.playerPhoto}
                      alt={inj.playerName}
                      sizeClass="w-11 h-11 sm:w-12 sm:h-12"
                      borderClass={`border-2 ${
                        isDoubt ? 'border-amber-400' : palette.divider
                      }`}
                    />
                    {isCardSusp ? (
                      <span
                        className={`absolute -bottom-0.5 -right-1 w-3.5 h-4 rounded-[2px] border border-white shadow ${
                          lowR.includes('sarı') ? 'bg-[#facc15]' : 'bg-[#dc2626]'
                        }`}
                      />
                    ) : isNational ? (
                      <span className="absolute -bottom-1 -right-1.5 w-4 h-4 rounded-full bg-white text-[10px] inline-flex items-center justify-center shadow">
                        🌍
                      </span>
                    ) : (
                      <span className="absolute -bottom-1 -right-1.5 w-[18px] h-[18px] rounded-full bg-white border border-slate-200 text-[#dc2626] text-[11px] font-black inline-flex items-center justify-center shadow leading-none">
                        ✚
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 text-[11.5px] sm:text-xs font-extrabold leading-tight line-clamp-1">
                    {inj.playerName}
                  </div>
                  <div className={`text-[10.5px] font-semibold leading-snug ${palette.muted}`}>
                    {reasonText}
                  </div>
                  <div
                    className={`text-[10px] font-bold ${
                      isDoubt ? 'text-amber-500' : palette.muted
                    }`}
                  >
                    {isDoubt ? 'Durumu Şüpheli' : 'Kadroda Yok'}
                  </div>
                </div>
              );
            };

            return (
              <div className="max-w-[650px] mx-auto w-full space-y-3 tabular-nums">
                {/* 1. DİKEY TAM SAHA (MUHTEMEL İSE GRİ + ÜST ŞERİT • RESMİ İSE YEŞİL SAHA) */}
                {lineups.length > 0 ? (
                  <div className={`rounded-2xl overflow-hidden border ${pitchBorderCls} shadow-md`}>
                    {isProbableMode && (
                      <div className="bg-[#232b36] px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-3 py-1 rounded-full bg-white text-slate-900 text-[11.5px] font-extrabold shadow-xs">
                            Tahmini kadrolar
                          </span>
                          <span className="text-[10.5px] font-semibold text-slate-300 hidden sm:inline">
                            Eksikler düşülerek oluşturuldu
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => fetchSupplementFixture(true)}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10.5px] font-extrabold cursor-pointer transition-colors"
                        >
                          🔄 Resmi 11 Kontrol
                        </button>
                      </div>
                    )}

                    {/* ÜST EV SAHİBİ TAKIM ŞERİDİ */}
                    <div
                      className={`${pitchBarBg} px-3.5 py-2 border-b border-white/15 text-white flex items-center justify-between gap-2 text-xs`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {hDisplayCrest && (
                          <img
                            src={hDisplayCrest}
                            alt=""
                            className="w-5 h-5 object-contain shrink-0"
                          />
                        )}
                        <span className="font-black uppercase tracking-wide truncate">
                          {formatEntityName(homeLn?.teamName || homeNameRaw)}
                        </span>
                        {homeLn?.formation && (
                          <span className="text-white/80 font-extrabold">
                            · {homeLn.formation}
                          </span>
                        )}
                      </div>
                      <span className="text-[10.5px] font-extrabold text-white/80 shrink-0">
                        {isProbableMode ? 'Muhtemel 11' : 'Resmi İlk 11'}
                      </span>
                    </div>

                    {/* DİKEY SAHA ZEMİNİ */}
                    <div
                      style={{
                        backgroundImage:
                          'repeating-linear-gradient(180deg, rgba(255,255,255,0.035) 0px, rgba(255,255,255,0.035) 46px, transparent 46px, transparent 92px)'
                      }}
                      className={`relative w-full ${pitchSurfaceBg} text-white select-none`}
                    >
                      {/* SAHA ÇİZGİLERİ */}
                      <div className="pointer-events-none absolute inset-2.5 sm:inset-3.5 border-[1.5px] border-white/25 rounded-[3px]">
                        {/* Üst Ceza Sahası */}
                        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[54%] h-[13%] border-b-[1.5px] border-x-[1.5px] border-white/25" />
                        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[26%] h-[5.5%] border-b-[1.5px] border-x-[1.5px] border-white/25" />
                        {/* Orta Çizgi ve Santra Yuvarlağı */}
                        <div className="absolute top-1/2 left-0 right-0 -translate-y-1/2 border-t-[1.5px] border-white/25" />
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 sm:w-24 sm:h-24 rounded-full border-[1.5px] border-white/25" />
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-white/40" />
                        {/* Alt Ceza Sahası */}
                        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[54%] h-[13%] border-t-[1.5px] border-x-[1.5px] border-white/25" />
                        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[26%] h-[5.5%] border-t-[1.5px] border-x-[1.5px] border-white/25" />
                      </div>

                      {/* ÜST YARI SAHA: EV SAHİBİ (KALECİ ÜSTTE -> FORVET ORTA ÇİZGİDE) */}
                      <div className="relative z-10 min-h-[320px] sm:min-h-[360px] flex flex-col justify-between py-4 px-2 sm:px-6 gap-3">
                        {homeRows.map((row, rIdx) => (
                          <div
                            key={`vh-row-${rIdx}`}
                            className="w-full flex items-center justify-around gap-1"
                          >
                            {row.map((pl: any) => renderVerticalPitchPlayer(pl, homeLn))}
                          </div>
                        ))}
                      </div>

                      {/* ALT YARI SAHA: DEPLASMAN (FORVET ORTA ÇİZGİDE -> KALECİ ALTTA) */}
                      <div className="relative z-10 min-h-[320px] sm:min-h-[360px] flex flex-col justify-between py-4 px-2 sm:px-6 gap-3">
                        {awayRows.map((row, rIdx) => (
                          <div
                            key={`va-row-${rIdx}`}
                            className="w-full flex items-center justify-around gap-1"
                          >
                            {row.map((pl: any) => renderVerticalPitchPlayer(pl, awayLn))}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* ALT DEPLASMAN TAKIM ŞERİDİ */}
                    <div
                      className={`${pitchBarBg} px-3.5 py-2 border-t border-white/15 text-white flex items-center justify-between gap-2 text-xs`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {aDisplayCrest && (
                          <img
                            src={aDisplayCrest}
                            alt=""
                            className="w-5 h-5 object-contain shrink-0"
                          />
                        )}
                        <span className="font-black uppercase tracking-wide truncate">
                          {formatEntityName(awayLn?.teamName || awayNameRaw)}
                        </span>
                        {awayLn?.formation && (
                          <span className="text-white/80 font-extrabold">
                            · {awayLn.formation}
                          </span>
                        )}
                      </div>
                      <span className="text-[10.5px] font-extrabold text-white/80 shrink-0">
                        {isProbableMode ? 'Muhtemel 11' : 'Resmi İlk 11'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div
                    className={`rounded-2xl border ${palette.cardBg} p-4 text-center text-xs font-semibold ${palette.muted}`}
                  >
                    {probableLoading
                      ? 'Tahmini kadrolar hazırlanıyor...'
                      : 'İlk 11 dizilişi henüz açıklanmadı; sakat ve cezalı listesi aşağıdadır.'}
                  </div>
                )}

                {/* 2. ANTRENÖR KARTI (SOL: EV SAHİBİ • SAĞ: DEPLASMAN) */}
                {(homeLn?.coachName || awayLn?.coachName) && (
                  <div className={`rounded-2xl border ${palette.cardBg} p-3.5 sm:p-4`}>
                    <div className="text-[13px] font-extrabold mb-3">Antrenör</div>
                    <div className="grid grid-cols-2 gap-3 items-start">
                      <div className="flex flex-col items-center text-center gap-1.5">
                        <PlayerAvatarCircle
                          src={homeLn?.coachPhoto}
                          alt={homeLn?.coachName}
                          sizeClass="w-11 h-11 sm:w-12 sm:h-12"
                          borderClass={`border-2 ${palette.divider}`}
                        />
                        <span className="text-xs font-extrabold leading-tight">
                          {homeLn?.coachName || '—'}
                        </span>
                      </div>

                      <div className="flex flex-col items-center text-center gap-1.5">
                        <PlayerAvatarCircle
                          src={awayLn?.coachPhoto}
                          alt={awayLn?.coachName}
                          sizeClass="w-11 h-11 sm:w-12 sm:h-12"
                          borderClass={`border-2 ${palette.divider}`}
                        />
                        <span className="text-xs font-extrabold leading-tight">
                          {awayLn?.coachName || '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. YEDEKLER KARTI (YALNIZCA RESMİ KADRO AÇIKLANDIĞINDA GÖRÜNÜR) */}
                {!isProbableMode && (homeSubs.length > 0 || awaySubs.length > 0) && (
                  <div className={`rounded-2xl border ${palette.cardBg} p-3.5 sm:p-4`}>
                    <div className="text-[13px] font-extrabold mb-3">Yedekler</div>
                    <div className="grid grid-cols-2 gap-2.5 sm:gap-4 items-start">
                      <div className="space-y-2.5">
                        {homeSubs.map((p, idx) =>
                          renderCenteredSubItem(p, homeLn, hDisplayCrest, homeNameRaw, idx)
                        )}
                      </div>
                      <div className="space-y-2.5">
                        {awaySubs.map((p, idx) =>
                          renderCenteredSubItem(p, awayLn, aDisplayCrest, awayNameRaw, idx)
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. SAKAT VE CEZALI OYUNCULAR KARTI (HEM MUHTEMEL HEM RESMİ MODDA GÖRÜNÜR) */}
                {(homeInjuries.length > 0 || awayInjuries.length > 0) && (
                  <div className={`rounded-2xl border ${palette.cardBg} p-3.5 sm:p-4`}>
                    <div className="text-[13px] font-extrabold mb-3">
                      Sakat ve cezalı oyuncular
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:gap-4 items-start">
                      <div className="space-y-2.5">
                        {homeInjuries.length === 0 ? (
                          <div className={`py-3 text-center text-[11px] font-semibold ${palette.muted}`}>
                            Eksik oyuncu yok
                          </div>
                        ) : (
                          homeInjuries.map((inj, idx) =>
                            renderCenteredInjuryItem(inj, hDisplayCrest, homeNameRaw, idx)
                          )
                        )}
                      </div>

                      <div className="space-y-2.5">
                        {awayInjuries.length === 0 ? (
                          <div className={`py-3 text-center text-[11px] font-semibold ${palette.muted}`}>
                            Eksik oyuncu yok
                          </div>
                        ) : (
                          awayInjuries.map((inj, idx) =>
                            renderCenteredInjuryItem(inj, aDisplayCrest, awayNameRaw, idx)
                          )
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* 5. FOTMOB ALT İKON AÇIKLAMALARI */}
                <div
                  className={`rounded-2xl border ${palette.cardBg} p-3.5 sm:p-4 grid grid-cols-2 gap-x-4 gap-y-2 text-[11px] font-semibold ${palette.muted}`}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-4 text-center">⚽</span>
                    <span>Gol</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3.5 rounded-[2px] bg-[#facc15] inline-block ml-0.5 mr-0.5" />
                    <span>Sarı kart</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 text-center">👟</span>
                    <span>Asist</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3.5 rounded-[2px] bg-[#dc2626] inline-block ml-0.5 mr-0.5" />
                    <span>Kırmızı kart</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-[#00985f] text-white text-[9px] font-black inline-flex items-center justify-center">
                      ↑
                    </span>
                    <span>Oyuna girdi</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-white border border-slate-300 text-[#dc2626] text-[10px] font-black inline-flex items-center justify-center">
                      ✚
                    </span>
                    <span>Sakatlık</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-[#dc2626] text-white text-[9px] font-black inline-flex items-center justify-center">
                      ↓
                    </span>
                    <span>Oyundan çıktı</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 text-center">🌍</span>
                    <span>Milli takım</span>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* SEKME 5: PUAN DURUMU */}
          {activeTab === 'STANDINGS' && computedStandingsRows.length > 0 && (
            <div className={`rounded-2xl border ${palette.cardBg} overflow-x-auto tabular-nums`}>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className={`border-b ${palette.divider} ${palette.subBg} text-[11px] font-bold ${palette.muted}`}>
                    <th className="py-2.5 pl-2.5 pr-1 w-10 text-center">#</th>
                    <th className="py-2.5 px-2">Takım</th>
                    <th className="py-2.5 px-1 text-center w-7">O</th>
                    <th className="py-2.5 px-1 text-center w-7">G</th>
                    <th className="py-2.5 px-1 text-center w-7">B</th>
                    <th className="py-2.5 px-1 text-center w-7">M</th>
                    <th className="py-2.5 px-1 text-center w-9">AV</th>
                    <th className="py-2.5 pl-1 pr-3 text-right w-10 font-black">P</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${palette.divider}`}>
                  {computedStandingsRows.map((r: any) => {
                    const badgeCls =
                      r.liveBadgeState === 'WIN'
                        ? 'bg-[#00985f] text-white'
                        : r.liveBadgeState === 'LOSE'
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-600 text-white';

                    return (
                      <tr
                        key={r.teamId}
                        className={r.isPlayingTeam ? 'bg-[#00985f]/15 font-extrabold' : palette.hoverRow}
                      >
                        <td className="py-2.5 pl-2 pr-1 text-center font-bold whitespace-nowrap">
                          <span>{r.rank}</span>
                          {r.rankDelta > 0 && (
                            <span className="ml-0.5 text-[9.5px] font-black text-[#00985f]">
                              ▲{r.rankDelta}
                            </span>
                          )}
                          {r.rankDelta < 0 && (
                            <span className="ml-0.5 text-[9.5px] font-black text-rose-500">
                              ▼{Math.abs(r.rankDelta)}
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
                            {r.liveBadgeText && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-black leading-none shrink-0 ${badgeCls}`}
                              >
                                {r.liveBadgeText}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-1 text-center">{r.played}</td>
                        <td className="py-2.5 px-1 text-center">{r.win}</td>
                        <td className="py-2.5 px-1 text-center">{r.draw}</td>
                        <td className="py-2.5 px-1 text-center">{r.lose}</td>
                        <td className="py-2.5 px-1 text-center">
                          {r.goalsDiff > 0 ? `+${r.goalsDiff}` : r.goalsDiff}
                        </td>
                        <td className="py-2.5 pl-1 pr-3 text-right font-black">{r.points}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}