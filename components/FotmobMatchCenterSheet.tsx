import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const API_HOST = 'https://v3.football.api-sports.io';
const API_KEY =
  process.env.API_SPORTS_KEY ||
  process.env.FOOTBALL_API_KEY ||
  process.env.NEXT_PUBLIC_API_SPORTS_KEY ||
  '';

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

    // Henüz oynanmamış maçları "kaçırdığı maç" sayısına dahil etme
    if (ts > refTimestampSec) return;

    const tr = translateReason(row?.player?.reason, row?.player?.type);
    const list = byPlayer.get(pid) || [];
    if (!list.some((x) => x.fixtureId === fid)) {
      list.push({ fixtureId: fid, ts, date: dateStr, isSusp: tr.isSuspensionOrNational });
      byPlayer.set(pid, list);
    }
  });

  const result = new Map<number, PlayerStreakStats>();
  const MAX_STREAK_GAP_SEC = 42 * 86400; // Milli ara / devre arası dahil kesintisiz seri sınırı

  byPlayer.forEach((entries, pid) => {
    entries.sort((a, b) => a.ts - b.ts);
    const last = entries[entries.length - 1];
    if (!last) return;

    // Son sakatlık kaydı 42 günden eskiyse oyuncu iyileşmiş ve yeni sakatlanmıştır
    if (refTimestampSec - last.ts > MAX_STREAK_GAP_SEC) {
      return;
    }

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

  // Sezonluk sakatlık geçmişini (6 saat önbellekli) ve son maç kartlarını paralel çek
  const [seasonInjuries, recentEvents] = await Promise.all([
    apiSportsFetch(`/injuries?team=${teamId}&season=${detectedSeason}`, 21600),
    mostRecentId > 0
      ? apiSportsFetch(`/fixtures/events?fixture=${mostRecentId}&team=${teamId}`, 43200)
      : Promise.resolve([])
  ]);

  const streakMap = buildSeasonInjuryStreaks(seasonInjuries, refTimestampSec);
  const carriedAbsences: any[] = [];
  const seenCarried = new Set<string>();

  // 1) Son maçta kırmızı kart gören oyuncuları yakala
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

  // 2) Yaklaşan maçın raporu henüz boşsa, son maçtaki sakatları sezonluk geçmişten taşı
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

  // 3) Son maçın saha dizilişini bul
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

  if (fixtureId > 0 && (!homeId || !awayId)) {
    const fxArr = await apiSportsFetch(`/fixtures?id=${fixtureId}`, 600);
    const fx = fxArr[0];
    if (fx) {
      homeId = homeId || Number(fx?.teams?.home?.id || 0);
      awayId = awayId || Number(fx?.teams?.away?.id || 0);
      homeMeta = homeMeta || fx?.teams?.home;
      awayMeta = awayMeta || fx?.teams?.away;
      currentSeason = Number(fx?.league?.season || currentSeason);
      fixtureStatusShort = String(fx?.fixture?.status?.short || 'NS').toUpperCase();
    }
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

  const [officialLineups, rawInjuries, homeSquadRes, awaySquadRes] = await Promise.all([
    fixtureId > 0 ? apiSportsFetch(`/fixtures/lineups?fixture=${fixtureId}`, 180) : Promise.resolve([]),
    fixtureId > 0 ? apiSportsFetch(`/injuries?fixture=${fixtureId}`, 1800) : Promise.resolve([]),
    homeId > 0 ? apiSportsFetch(`/players/squads?team=${homeId}`, 86400) : Promise.resolve([]),
    awayId > 0 ? apiSportsFetch(`/players/squads?team=${awayId}`, 86400) : Promise.resolve([])
  ]);

  // Tam kadrodan oyuncuların tam isim haritası ("K. Mitoma" yerine "Kaoru Mitoma" göstermek için)
  const fullNameByPid = new Map<number, string>();
  [...(homeSquadRes?.[0]?.players || []), ...(awaySquadRes?.[0]?.players || [])].forEach(
    (p: any) => {
      const pid = Number(p?.id || 0);
      const nm = String(p?.name || '').trim();
      if (pid > 0 && nm) fullNameByPid.set(pid, nm);
    }
  );

  const offHome =
    officialLineups.find((l: any) => Number(l?.team?.id) === homeId) || officialLineups[0] || null;
  const offAway =
    officialLineups.find((l: any) => Number(l?.team?.id) === awayId) || officialLineups[1] || null;
  const hasOfficial = Boolean(offHome?.startXI?.length > 0 || offAway?.startXI?.length > 0);

  const activeMatchRosterPids = new Set<number>();
  [offHome, offAway].forEach((ln: any) => {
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

  const isFinishedMatch = ['FT', 'AET', 'PEN'].includes(fixtureStatusShort);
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
      home: offHome ? { ...offHome, isOfficial: true, lastMatchInfo: 'Resmi İlk 11' } : null,
      away: offAway ? { ...offAway, isOfficial: true, lastMatchInfo: 'Resmi İlk 11' } : null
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