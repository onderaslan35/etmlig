import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const API_HOST = 'https://v3.football.api-sports.io';
const API_KEY =
  process.env.API_SPORTS_KEY ||
  process.env.FOOTBALL_API_KEY ||
  process.env.NEXT_PUBLIC_API_SPORTS_KEY ||
  '';

const LIVE_STATUSES = new Set(['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE']);
const FINISHED_STATUSES = new Set(['FT', 'AET', 'PEN']);

// DS224+ üzerinde kalıcı RAM önbelleği
const memoryCache = new Map<string, { expires: number; data: any }>();

async function apiSportsFetch(endpoint: string, ttlSeconds: number): Promise<any[]> {
  const cached = memoryCache.get(endpoint);
  if (cached && cached.expires > Date.now()) {
    return cached.data;
  }

  const res = await fetch(`${API_HOST}${endpoint}`, {
    headers: { 'x-apisports-key': API_KEY },
    cache: 'no-store'
  });

  if (!res.ok) return [];
  const json = await res.json();
  const data = Array.isArray(json?.response) ? json.response : [];

  memoryCache.set(endpoint, {
    expires: Date.now() + ttlSeconds * 1000,
    data
  });

  return data;
}

// Tek sorguda kadro + canlı oyuncu reytingleri + gol/asist/kart olaylarını çeker
async function fetchFixtureFull(fixtureId: number): Promise<any | null> {
  if (fixtureId <= 0) return null;
  const endpoint = `/fixtures?id=${fixtureId}`;
  const cached = memoryCache.get(endpoint);
  if (cached && cached.expires > Date.now()) {
    return cached.data?.[0] || null;
  }

  const res = await fetch(`${API_HOST}${endpoint}`, {
    headers: { 'x-apisports-key': API_KEY },
    cache: 'no-store'
  });

  if (!res.ok) return null;
  const json = await res.json();
  const data = Array.isArray(json?.response) ? json.response : [];
  const fx = data[0] || null;

  const st = String(fx?.fixture?.status?.short || 'NS').toUpperCase();
  const ttlSeconds = LIVE_STATUSES.has(st) ? 45 : FINISHED_STATUSES.has(st) ? 21600 : 180;

  memoryCache.set(endpoint, {
    expires: Date.now() + ttlSeconds * 1000,
    data
  });

  return fx;
}

function normClub(raw?: string | null): string {
  return String(raw || '')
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
    .replace(/\b(FC|FK|SK|SC|CF|AC|AS|CD|UD|AFC|SV|VFB|VFL|TSG|RB)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function clubsMatch(a?: string | null, b?: string | null): boolean {
  const ca = normClub(a);
  const cb = normClub(b);
  if (!ca || !cb) return false;
  if (ca === cb) return true;
  if (ca.includes(cb) || cb.includes(ca)) return true;

  const wa = ca.split(' ').filter((w) => w.length >= 4 && w !== 'UNITED' && w !== 'CITY');
  const wb = cb.split(' ').filter((w) => w.length >= 4 && w !== 'UNITED' && w !== 'CITY');
  return wa.length > 0 && wb.length > 0 && wa.some((w) => wb.includes(w));
}

function toIsoDate(rawDate?: string | null): string {
  const clean = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  const parts = clean.split('.');
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
  }
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
}

function formatTrDotDate(isoOrDate?: string | null): string {
  if (!isoOrDate) return '';
  const dt = new Date(isoOrDate);
  if (isNaN(dt.getTime())) return '';
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const y = dt.getFullYear();
  return `${d}.${m}.${y}`;
}

function translateReason(reason?: string, type?: string): {
  label: string;
  category: 'injury' | 'suspended' | 'doubtful';
  isSuspensionOrNational: boolean;
} {
  const r = String(reason || '').toLowerCase();
  const t = String(type || '').toLowerCase();

  if (r.includes('red card')) {
    return { label: 'Kırmızı kart cezalısı', category: 'suspended', isSuspensionOrNational: true };
  }
  if (r.includes('yellow card')) {
    return { label: 'Sarı kart cezalısı', category: 'suspended', isSuspensionOrNational: true };
  }
  if (r.includes('suspended') || r.includes('suspension')) {
    return { label: 'Disiplin cezalısı', category: 'suspended', isSuspensionOrNational: true };
  }
  if (r.includes('national') || r.includes('international')) {
    return { label: 'Milli takımda', category: 'doubtful', isSuspensionOrNational: true };
  }

  const isDoubtful = t.includes('questionable') || r.includes('doubtful');

  let trReason = reason || 'Sakatlık';
  if (r.includes('cruciate') || r.includes('acl')) trReason = 'Çapraz bağ sakatlığı';
  else if (r.includes('knee')) trReason = 'Diz sakatlığı';
  else if (r.includes('hamstring')) trReason = 'Arka adale sakatlığı';
  else if (r.includes('ankle')) trReason = 'Ayak bileği sakatlığı';
  else if (r.includes('hip')) trReason = 'Kalça sakatlığı';
  else if (r.includes('groin')) trReason = 'Kasık sakatlığı';
  else if (r.includes('muscle') || r.includes('muscular')) trReason = 'Kas sakatlığı';
  else if (r.includes('calf')) trReason = 'Baldır sakatlığı';
  else if (r.includes('thigh')) trReason = 'Uyluk sakatlığı';
  else if (r.includes('back') || r.includes('spine')) trReason = 'Bel / sırt sakatlığı';
  else if (r.includes('shoulder') || r.includes('arm')) trReason = 'Omuz sakatlığı';
  else if (r.includes('foot') || r.includes('toe')) trReason = 'Ayak sakatlığı';
  else if (r.includes('achilles')) trReason = 'Aşil tendonu sakatlığı';
  else if (r.includes('head') || r.includes('concussion')) trReason = 'Kafa travması';
  else if (r.includes('broken') || r.includes('fracture')) trReason = 'Kırık';
  else if (r.includes('illness') || r.includes('virus') || r.includes('flu')) trReason = 'Hastalık';
  else if (r.includes('knock')) trReason = 'Darbe / ağrı';
  else if (r.includes('fitness') || r.includes('unfit') || r.includes('inactive')) {
    trReason = 'Kondisyon eksiği';
  } else if (r.includes('injury')) trReason = 'Sakatlık';

  return {
    label: trReason,
    category: isDoubtful ? 'doubtful' : 'injury',
    isSuspensionOrNational: false
  };
}

interface PlayerLiveStat {
  photo: string;
  rating: string;
  ratingNum: number;
  isMotm: boolean;
  goals: number;
  ownGoals: number;
  assists: number;
  yellow: boolean;
  red: boolean;
  subInMin: number | null;
  subOutMin: number | null;
}

function buildLivePlayerStats(
  fxFull: any,
  offHome: any,
  offAway: any
): Map<number, PlayerLiveStat> {
  const statsMap = new Map<number, PlayerLiveStat>();
  if (!fxFull) return statsMap;

  const startXIPids = new Set<number>();
  const subPids = new Set<number>();

  [offHome, offAway].forEach((ln: any) => {
    (ln?.startXI || []).forEach((x: any) => {
      const pid = Number(x?.player?.id || 0);
      if (pid > 0) startXIPids.add(pid);
    });
    (ln?.substitutes || []).forEach((x: any) => {
      const pid = Number(x?.player?.id || 0);
      if (pid > 0) subPids.add(pid);
    });
  });

  const ensure = (pid: number): PlayerLiveStat => {
    let cur = statsMap.get(pid);
    if (!cur) {
      cur = {
        photo: pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : '',
        rating: '',
        ratingNum: 0,
        isMotm: false,
        goals: 0,
        ownGoals: 0,
        assists: 0,
        yellow: false,
        red: false,
        subInMin: null,
        subOutMin: null
      };
      statsMap.set(pid, cur);
    }
    return cur;
  };

  // 1) Oyuncu reytinglerini ve istatistiklerini oku
  (fxFull?.players || []).forEach((teamBlock: any) => {
    (teamBlock?.players || []).forEach((pItem: any) => {
      const pid = Number(pItem?.player?.id || 0);
      if (pid <= 0) return;
      const entry = ensure(pid);
      if (pItem?.player?.photo) entry.photo = String(pItem.player.photo);

      const st0 = pItem?.statistics?.[0] || {};
      const rtRaw = parseFloat(String(st0?.games?.rating || '0').replace(',', '.'));
      if (rtRaw > 0 && !isNaN(rtRaw)) {
        entry.ratingNum = rtRaw;
        entry.rating = rtRaw.toFixed(1);
      }

      const gTot = Number(st0?.goals?.total || 0);
      const aTot = Number(st0?.goals?.assists || 0);
      if (gTot > entry.goals) entry.goals = gTot;
      if (aTot > entry.assists) entry.assists = aTot;
      if (Number(st0?.cards?.yellow || 0) > 0) entry.yellow = true;
      if (Number(st0?.cards?.red || 0) > 0) entry.red = true;
    });
  });

  // 2) Anlık maç olaylarıyla (gol, asist, kart, oyuncu değişikliği) senkronla
  const evGoals = new Map<number, number>();
  const evAssists = new Map<number, number>();

  (fxFull?.events || []).forEach((ev: any) => {
    const type = String(ev?.type || '').toLowerCase();
    const detail = String(ev?.detail || '').toLowerCase();
    const comments = String(ev?.comments || '').toLowerCase();
    const pId = Number(ev?.player?.id || 0);
    const aId = Number(ev?.assist?.id || 0);
    const elMin = Number(ev?.time?.elapsed || 0) || null;

    if (type === 'goal') {
      if (detail.includes('missed penalty') || comments.includes('shootout')) return;
      if (detail.includes('own goal')) {
        if (pId > 0) ensure(pId).ownGoals += 1;
      } else {
        if (pId > 0) evGoals.set(pId, (evGoals.get(pId) || 0) + 1);
        if (aId > 0) evAssists.set(aId, (evAssists.get(aId) || 0) + 1);
      }
    } else if (type === 'card') {
      if (pId > 0) {
        const entry = ensure(pId);
        if (detail.includes('red') || detail.includes('second yellow')) entry.red = true;
        else if (detail.includes('yellow')) entry.yellow = true;
      }
    } else if (type === 'subst') {
      if (pId > 0 && aId > 0) {
        if (startXIPids.has(pId) || subPids.has(aId)) {
          ensure(pId).subOutMin = elMin;
          ensure(aId).subInMin = elMin;
        } else if (subPids.has(pId) || startXIPids.has(aId)) {
          ensure(pId).subInMin = elMin;
          ensure(aId).subOutMin = elMin;
        } else {
          ensure(pId).subOutMin = elMin;
          ensure(aId).subInMin = elMin;
        }
      }
    }
  });

  evGoals.forEach((cnt, pid) => {
    const entry = ensure(pid);
    if (cnt > entry.goals) entry.goals = cnt;
  });
  evAssists.forEach((cnt, pid) => {
    const entry = ensure(pid);
    if (cnt > entry.assists) entry.assists = cnt;
  });

  // 3) Sahadaki en yüksek reytingli oyuncuyu (Maçın Adamı ★) işaretle
  const ratedEntries = Array.from(statsMap.values()).filter((x) => x.ratingNum > 0);
  if (ratedEntries.length >= 4) {
    ratedEntries.sort(
      (a, b) => b.ratingNum - a.ratingNum || b.goals - a.goals || b.assists - a.assists
    );
    if (ratedEntries[0].ratingNum >= 6.8) {
      ratedEntries[0].isMotm = true;
    }
  }

  return statsMap;
}

function enrichTeamLineup(
  lineup: any,
  liveStats: Map<number, PlayerLiveStat>,
  isOfficial: boolean
): any {
  if (!lineup) return null;

  const ratingValues: number[] = [];

  const decoratePlayerEntry = (entry: any) => {
    const p = entry?.player || entry || {};
    const pid = Number(p.id || 0);
    const st = pid > 0 ? liveStats.get(pid) : undefined;
    if (st && st.ratingNum > 0) {
      ratingValues.push(st.ratingNum);
    }

    return {
      ...entry,
      player: {
        ...p,
        id: pid,
        photo:
          p.photo ||
          st?.photo ||
          (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : ''),
        rating: st?.rating || p.rating || '',
        ratingNum: st?.ratingNum || 0,
        isMotm: Boolean(st?.isMotm),
        goals: st?.goals ?? p.goals ?? 0,
        ownGoals: st?.ownGoals ?? 0,
        assists: st?.assists ?? p.assists ?? 0,
        yellow: Boolean(st?.yellow || p.yellow),
        red: Boolean(st?.red || p.red),
        subInMin: st?.subInMin ?? p.subInMin ?? null,
        subOutMin: st?.subOutMin ?? p.subOutMin ?? null
      }
    };
  };

  const startXI = Array.isArray(lineup.startXI) ? lineup.startXI.map(decoratePlayerEntry) : [];
  const substitutes = Array.isArray(lineup.substitutes)
    ? lineup.substitutes.map(decoratePlayerEntry)
    : [];

  const avgRating =
    ratingValues.length >= 4
      ? (ratingValues.reduce((s, v) => s + v, 0) / ratingValues.length).toFixed(2)
      : '';

  return {
    ...lineup,
    startXI,
    substitutes,
    avgRating,
    isOfficial,
    lastMatchInfo: isOfficial ? 'Resmi İlk 11' : lineup.lastMatchInfo || 'Son Resmi Maç 11’i'
  };
}

interface PlayerStreakStats {
  sinceDate: string;
  missedMatches: number;
}

function buildSeasonInjuryStreaks(
  seasonInjuries: any[],
  refTimestampSec: number
): Map<number, PlayerStreakStats> {
  const byPlayer = new Map<
    number,
    Array<{ fixtureId: number; ts: number; date: string; isSusp: boolean }>
  >();

  seasonInjuries.forEach((row: any) => {
    const pid = Number(row?.player?.id || 0);
    const fid = Number(row?.fixture?.id || 0);
    const dateStr = String(row?.fixture?.date || '');
    const ts =
      Number(row?.fixture?.timestamp || 0) ||
      (dateStr ? Math.floor(new Date(dateStr).getTime() / 1000) : 0);

    if (!pid || !fid || !ts) return;
    if (ts > refTimestampSec) return;

    const tr = translateReason(row?.player?.reason, row?.player?.type);
    const list = byPlayer.get(pid) || [];
    if (!list.some((x) => x.fixtureId === fid)) {
      list.push({ fixtureId: fid, ts, date: dateStr, isSusp: tr.isSuspensionOrNational });
      byPlayer.set(pid, list);
    }
  });

  const result = new Map<number, PlayerStreakStats>();
  const MAX_STREAK_GAP_SEC = 42 * 86400;

  byPlayer.forEach((entries, pid) => {
    entries.sort((a, b) => a.ts - b.ts);
    const last = entries[entries.length - 1];
    if (!last) return;
    if (refTimestampSec - last.ts > MAX_STREAK_GAP_SEC) return;

    let startIdx = entries.length - 1;
    for (let i = entries.length - 1; i > 0; i--) {
      const curr = entries[i];
      const prev = entries[i - 1];
      if (curr.ts - prev.ts > MAX_STREAK_GAP_SEC || curr.isSusp !== prev.isSusp) {
        break;
      }
      startIdx = i - 1;
    }

    const streakSlice = entries.slice(startIdx);
    result.set(pid, {
      sinceDate: formatTrDotDate(streakSlice[0].date),
      missedMatches: streakSlice.length
    });
  });

  return result;
}

async function getTeamHistoryAndStreaks(
  teamId: number,
  fallbackSeason: number,
  needCarriedInjuries: boolean,
  refTimestampSec: number
) {
  if (teamId <= 0) {
    return {
      lastLineup: null,
      carriedAbsences: [] as any[],
      streakMap: new Map<number, PlayerStreakStats>()
    };
  }

  const lastFixtures = await apiSportsFetch(`/fixtures?team=${teamId}&last=3&status=FT`, 3600);
  const mostRecent = lastFixtures?.[0];
  const detectedSeason = Number(mostRecent?.league?.season || fallbackSeason);
  const mostRecentId = Number(mostRecent?.fixture?.id || 0);
  const mrIsHome = Number(mostRecent?.teams?.home?.id) === Number(teamId);
  const mrOpponent = mrIsHome ? mostRecent?.teams?.away?.name : mostRecent?.teams?.home?.name;

  const [seasonInjuries, recentEvents] = await Promise.all([
    apiSportsFetch(`/injuries?team=${teamId}&season=${detectedSeason}`, 21600),
    mostRecentId > 0
      ? apiSportsFetch(`/fixtures/events?fixture=${mostRecentId}&team=${teamId}`, 43200)
      : Promise.resolve([])
  ]);

  const streakMap = buildSeasonInjuryStreaks(seasonInjuries, refTimestampSec);
  const carriedAbsences: any[] = [];
  const seenCarried = new Set<string>();

  recentEvents.forEach((ev: any) => {
    const type = String(ev?.type || '').toLowerCase();
    const detail = String(ev?.detail || '').toLowerCase();
    if (type !== 'card') return;
    if (!detail.includes('red') && !detail.includes('second yellow')) return;

    const pid = Number(ev?.player?.id || 0);
    const pName = String(ev?.player?.name || '').trim();
    if (!pid && !pName) return;

    const key = `${pid || pName}`;
    if (seenCarried.has(key)) return;
    seenCarried.add(key);

    carriedAbsences.push({
      playerId: pid,
      name: pName,
      photo: pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : '',
      teamId,
      teamName: '',
      reasonLabel: 'Kırmızı kart cezalısı',
      subNote: mrOpponent ? `Son maçta kırmızı kart (${mrOpponent})` : 'Son maçta kırmızı kart gördü',
      category: 'suspended',
      isCarriedOver: true
    });
  });

  if (needCarriedInjuries && mostRecentId > 0) {
    seasonInjuries
      .filter((item: any) => Number(item?.fixture?.id) === mostRecentId)
      .forEach((item: any) => {
        const tr = translateReason(item?.player?.reason, item?.player?.type);
        if (tr.isSuspensionOrNational) return;

        const pid = Number(item?.player?.id || 0);
        const pName = String(item?.player?.name || '').trim();
        const key = `${pid || pName}`;
        if ((!pid && !pName) || seenCarried.has(key)) return;
        seenCarried.add(key);

        carriedAbsences.push({
          playerId: pid,
          name: pName,
          photo:
            item?.player?.photo ||
            (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : ''),
          teamId,
          teamName: String(item?.team?.name || ''),
          reasonLabel: tr.label,
          category: 'doubtful',
          isCarriedOver: true
        });
      });
  }

  let lastLineup: any = null;
  for (const match of lastFixtures || []) {
    const fId = match?.fixture?.id;
    if (!fId) continue;
    const lineups = await apiSportsFetch(`/fixtures/lineups?fixture=${fId}`, 43200);
    const found = lineups.find((item: any) => Number(item?.team?.id) === Number(teamId));
    if (found && Array.isArray(found.startXI) && found.startXI.length > 0) {
      const isHome = Number(match?.teams?.home?.id) === Number(teamId);
      const opponent = isHome ? match?.teams?.away?.name : match?.teams?.home?.name;
      const score =
        match?.goals?.home !== null && match?.goals?.away !== null
          ? `${match.goals.home}-${match.goals.away}`
          : '';
      const dt = match?.fixture?.date
        ? new Date(match.fixture.date).toLocaleDateString('tr-TR', {
            day: '2-digit',
            month: '2-digit'
          })
        : '';

      lastLineup = {
        ...found,
        isOfficial: false,
        lastMatchInfo: opponent
          ? `Son Maç: ${opponent}${score ? ` (${score})` : ''}${dt ? ` · ${dt}` : ''}`
          : 'Son Resmi Maç 11’i'
      };
      break;
    }
  }

  return { lastLineup, carriedAbsences, streakMap };
}

export async function GET(req: Request) {
  if (!API_KEY) {
    return NextResponse.json(
      { error: 'API_SPORTS_KEY ortam değişkeni tanımlı değil.' },
      { status: 500 }
    );
  }

  const { searchParams } = new URL(req.url);
  let fixtureId = Number(searchParams.get('fixtureId') || 0);
  let homeId = Number(searchParams.get('homeId') || 0);
  let awayId = Number(searchParams.get('awayId') || 0);
  const homeQuery = searchParams.get('home') || '';
  const awayQuery = searchParams.get('away') || '';
  const dateQuery = searchParams.get('date') || '';

  const now = new Date();
  let currentSeason = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  let homeMeta: any = null;
  let awayMeta: any = null;
  let fixtureStatusShort = 'NS';

  if (fixtureId <= 0 && homeQuery && awayQuery) {
    const isoDate = toIsoDate(dateQuery);
    const dayFixtures = await apiSportsFetch(`/fixtures?date=${isoDate}`, 300);
    const matched = dayFixtures.find(
      (fx: any) =>
        clubsMatch(fx?.teams?.home?.name, homeQuery) &&
        clubsMatch(fx?.teams?.away?.name, awayQuery)
    );
    if (matched) {
      fixtureId = Number(matched?.fixture?.id || 0);
      homeId = homeId || Number(matched?.teams?.home?.id || 0);
      awayId = awayId || Number(matched?.teams?.away?.id || 0);
      homeMeta = matched?.teams?.home;
      awayMeta = matched?.teams?.away;
      currentSeason = Number(matched?.league?.season || currentSeason);
      fixtureStatusShort = String(matched?.fixture?.status?.short || 'NS').toUpperCase();
    }
  }

  const fxFull = fixtureId > 0 ? await fetchFixtureFull(fixtureId) : null;
  if (fxFull) {
    homeId = homeId || Number(fxFull?.teams?.home?.id || 0);
    awayId = awayId || Number(fxFull?.teams?.away?.id || 0);
    homeMeta = homeMeta || fxFull?.teams?.home;
    awayMeta = awayMeta || fxFull?.teams?.away;
    currentSeason = Number(fxFull?.league?.season || currentSeason);
    fixtureStatusShort = String(fxFull?.fixture?.status?.short || fixtureStatusShort).toUpperCase();
  }

  if (!homeId && homeQuery) {
    const resH = await apiSportsFetch(`/teams?search=${encodeURIComponent(homeQuery)}`, 86400);
    if (resH[0]?.team?.id) {
      homeId = Number(resH[0].team.id);
      homeMeta = resH[0].team;
    }
  }
  if (!awayId && awayQuery) {
    const resA = await apiSportsFetch(`/teams?search=${encodeURIComponent(awayQuery)}`, 86400);
    if (resA[0]?.team?.id) {
      awayId = Number(resA[0].team.id);
      awayMeta = resA[0].team;
    }
  }

  const hasLineupsInFull = Array.isArray(fxFull?.lineups) && fxFull.lineups.length > 0;

  const [fallbackLineups, rawInjuries, homeSquadRes, awaySquadRes] = await Promise.all([
    fixtureId > 0 && !hasLineupsInFull
      ? apiSportsFetch(`/fixtures/lineups?fixture=${fixtureId}`, 120)
      : Promise.resolve([]),
    fixtureId > 0 ? apiSportsFetch(`/injuries?fixture=${fixtureId}`, 1800) : Promise.resolve([]),
    homeId > 0 ? apiSportsFetch(`/players/squads?team=${homeId}`, 86400) : Promise.resolve([]),
    awayId > 0 ? apiSportsFetch(`/players/squads?team=${awayId}`, 86400) : Promise.resolve([])
  ]);

  const officialLineups = hasLineupsInFull ? fxFull.lineups : fallbackLineups;

  const fullNameByPid = new Map<number, string>();
  [...(homeSquadRes?.[0]?.players || []), ...(awaySquadRes?.[0]?.players || [])].forEach(
    (p: any) => {
      const pid = Number(p?.id || 0);
      const nm = String(p?.name || '').trim();
      if (pid > 0 && nm) fullNameByPid.set(pid, nm);
    }
  );

  const rawOffHome =
    officialLineups.find((l: any) => Number(l?.team?.id) === homeId) || officialLineups[0] || null;
  const rawOffAway =
    officialLineups.find((l: any) => Number(l?.team?.id) === awayId) || officialLineups[1] || null;
  const hasOfficial = Boolean(rawOffHome?.startXI?.length > 0 || rawOffAway?.startXI?.length > 0);

  const livePlayerStats = buildLivePlayerStats(fxFull, rawOffHome, rawOffAway);
  const offHome = enrichTeamLineup(rawOffHome, livePlayerStats, true);
  const offAway = enrichTeamLineup(rawOffAway, livePlayerStats, true);

  const activeMatchRosterPids = new Set<number>();
  [rawOffHome, rawOffAway].forEach((ln: any) => {
    (ln?.startXI || []).forEach((x: any) => {
      const pid = Number(x?.player?.id || 0);
      if (pid > 0) activeMatchRosterPids.add(pid);
    });
    (ln?.substitutes || []).forEach((x: any) => {
      const pid = Number(x?.player?.id || 0);
      if (pid > 0) activeMatchRosterPids.add(pid);
    });
  });

  const seenInj = new Set<string>();
  const officialInjuries = rawInjuries
    .filter((item: any) => {
      const pid = item?.player?.id;
      const tid = item?.team?.id;
      const key = `${tid}-${pid || item?.player?.name}`;
      if ((!pid && !item?.player?.name) || seenInj.has(key)) return false;
      seenInj.add(key);
      return true;
    })
    .map((item: any) => {
      const pid = Number(item?.player?.id || 0);
      const tr = translateReason(item?.player?.reason, item?.player?.type);
      const rawName = String(item?.player?.name || '').trim();
      const squadName = fullNameByPid.get(pid) || '';
      const bestName = squadName.length > rawName.length ? squadName : rawName;

      return {
        playerId: pid,
        name: bestName,
        photo:
          item?.player?.photo ||
          (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : ''),
        teamId: Number(item?.team?.id || 0),
        teamName: String(item?.team?.name || ''),
        reasonLabel: tr.label,
        category: tr.category,
        isCarriedOver: false
      };
    });

  const homeOfficialInj = officialInjuries.filter(
    (i: any) => (homeId > 0 && i.teamId === homeId) || clubsMatch(i.teamName, homeQuery)
  );
  const awayOfficialInj = officialInjuries.filter((i: any) => !homeOfficialInj.includes(i));

  const isFinishedMatch = FINISHED_STATUSES.has(fixtureStatusShort);
  const isLiveMatch = LIVE_STATUSES.has(fixtureStatusShort);
  const nowSec = Math.floor(Date.now() / 1000);

  const [homeIntel, awayIntel] = await Promise.all([
    getTeamHistoryAndStreaks(
      homeId,
      currentSeason,
      !isFinishedMatch && homeOfficialInj.length === 0,
      nowSec
    ),
    getTeamHistoryAndStreaks(
      awayId,
      currentSeason,
      !isFinishedMatch && awayOfficialInj.length === 0,
      nowSec
    )
  ]);

  const enrichAndMerge = (
    officialList: any[],
    carriedList: any[],
    streakMap: Map<number, PlayerStreakStats>
  ) => {
    const merged = [...officialList];
    if (!isFinishedMatch) {
      const existingKeys = new Set(
        officialList.map((x) => (x.playerId > 0 ? `id:${x.playerId}` : `nm:${x.name}`))
      );
      carriedList.forEach((c) => {
        if (c.playerId > 0 && activeMatchRosterPids.has(c.playerId)) return;
        const k = c.playerId > 0 ? `id:${c.playerId}` : `nm:${c.name}`;
        if (!existingKeys.has(k)) {
          existingKeys.add(k);
          const sqName = fullNameByPid.get(c.playerId) || '';
          merged.push({
            ...c,
            name: sqName.length > String(c.name).length ? sqName : c.name
          });
        }
      });
    }

    return merged
      .map((item) => {
        const st = item.playerId > 0 ? streakMap.get(Number(item.playerId)) : undefined;
        return {
          ...item,
          sinceDate: st?.sinceDate || '',
          missedMatches: st?.missedMatches || 0
        };
      })
      .sort((a, b) => (b.missedMatches || 0) - (a.missedMatches || 0));
  };

  const homeInjuries = enrichAndMerge(
    homeOfficialInj,
    homeIntel.carriedAbsences,
    homeIntel.streakMap
  );
  const awayInjuries = enrichAndMerge(
    awayOfficialInj,
    awayIntel.carriedAbsences,
    awayIntel.streakMap
  );

  const injuryByPid = new Map<number, any>();
  [...homeInjuries, ...awayInjuries].forEach((inj: any) => {
    if (inj.playerId > 0) injuryByPid.set(inj.playerId, inj);
  });

  const mapSquad = (squadArr: any[]) =>
    (squadArr?.[0]?.players || []).map((p: any) => {
      const pid = Number(p?.id || 0);
      const absence = injuryByPid.get(pid);
      return {
        id: pid,
        name: String(p?.name || ''),
        age: p?.age ?? null,
        number: p?.number ?? null,
        position: String(p?.position || 'Midfielder'),
        photo:
          p?.photo ||
          (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : ''),
        absence: absence
          ? {
              label: absence.reasonLabel,
              category: absence.category,
              sinceDate: absence.sinceDate,
              missedMatches: absence.missedMatches
            }
          : null
      };
    });

  return NextResponse.json({
    fixtureId,
    hasOfficial,
    isLiveMatch,
    fixtureStatusShort,
    teams: {
      home:
        homeMeta ||
        homeSquadRes?.[0]?.team ||
        offHome?.team ||
        { id: homeId, name: homeQuery || 'Ev Sahibi' },
      away:
        awayMeta ||
        awaySquadRes?.[0]?.team ||
        offAway?.team ||
        { id: awayId, name: awayQuery || 'Deplasman' }
    },
    officialLineups: {
      home: offHome,
      away: offAway
    },
    lastLineups: {
      home: homeIntel.lastLineup,
      away: awayIntel.lastLineup
    },
    injuries: {
      home: homeInjuries,
      away: awayInjuries
    },
    squads: {
      home: mapSquad(homeSquadRes),
      away: mapSquad(awaySquadRes)
    }
  });
}