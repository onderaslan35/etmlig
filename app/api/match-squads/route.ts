import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const API_HOST = 'https://v3.football.api-sports.io';
const API_KEY =
  process.env.API_SPORTS_KEY ||
  process.env.FOOTBALL_API_KEY ||
  process.env.NEXT_PUBLIC_API_SPORTS_KEY ||
  '';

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

function translateReason(reason?: string, type?: string): {
  label: string;
  category: 'injury' | 'suspended' | 'doubtful';
} {
  const r = String(reason || '').toLowerCase();
  const t = String(type || '').toLowerCase();

  if (r.includes('red card')) return { label: 'Kırmızı Kart Cezalısı', category: 'suspended' };
  if (r.includes('yellow card')) return { label: 'Sarı Kart Cezalısı', category: 'suspended' };
  if (r.includes('suspended') || r.includes('suspension')) {
    return { label: 'Kart / Disiplin Cezalısı', category: 'suspended' };
  }

  const isDoubtful = t.includes('questionable') || r.includes('doubtful');

  let trReason = reason || 'Kadroda Yok';
  if (r.includes('cruciate') || r.includes('acl')) trReason = 'Çapraz Bağ Sakatlığı';
  else if (r.includes('knee')) trReason = 'Diz Sakatlığı';
  else if (r.includes('hamstring')) trReason = 'Arka Adale Sakatlığı';
  else if (r.includes('ankle')) trReason = 'Ayak Bileği Sakatlığı';
  else if (r.includes('muscle') || r.includes('muscular')) trReason = 'Kas Sakatlığı';
  else if (r.includes('groin') || r.includes('hip')) trReason = 'Kasık / Kalça Sakatlığı';
  else if (r.includes('calf')) trReason = 'Baldır Sakatlığı';
  else if (r.includes('thigh')) trReason = 'Uyluk Sakatlığı';
  else if (r.includes('back') || r.includes('spine')) trReason = 'Bel / Sırt Sakatlığı';
  else if (r.includes('shoulder') || r.includes('arm')) trReason = 'Omuz / Kol Sakatlığı';
  else if (r.includes('foot') || r.includes('toe')) trReason = 'Ayak Sakatlığı';
  else if (r.includes('achilles')) trReason = 'Aşil Tendonu Sakatlığı';
  else if (r.includes('head') || r.includes('concussion')) trReason = 'Kafa Travması';
  else if (r.includes('illness') || r.includes('virus') || r.includes('flu')) trReason = 'Hastalık';
  else if (r.includes('knock')) trReason = 'Darbe / Ağrı';
  else if (r.includes('fitness') || r.includes('unfit') || r.includes('inactive')) {
    trReason = 'Maç / Kondisyon Eksiği';
  } else if (r.includes('national') || r.includes('international')) trReason = 'Milli Takımda';
  else if (r.includes('injury')) trReason = 'Sakatlık';

  return {
    label: isDoubtful ? `${trReason} (Şüpheli)` : trReason,
    category: isDoubtful ? 'doubtful' : 'injury'
  };
}

async function getLastFinishedLineup(teamId: number) {
  if (teamId <= 0) return null;
  const lastFixtures = await apiSportsFetch(`/fixtures?team=${teamId}&last=3&status=FT`, 3600);

  for (const match of lastFixtures) {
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

      return {
        ...found,
        isOfficial: false,
        lastMatchInfo: opponent
          ? `Son Maç: ${opponent}${score ? ` (${score})` : ''}${dt ? ` · ${dt}` : ''}`
          : 'Son Resmi Maç 11’i'
      };
    }
  }
  return null;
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

  let homeMeta: any = null;
  let awayMeta: any = null;

  // 1) fixtureId yoksa tarih ve takım isimlerinden maçı otomatik bul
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
    }
  }

  // 2) fixtureId varsa ama takım ID'leri eksikse maç detayından tamamla
  if (fixtureId > 0 && (!homeId || !awayId)) {
    const fxArr = await apiSportsFetch(`/fixtures?id=${fixtureId}`, 600);
    const fx = fxArr[0];
    if (fx) {
      homeId = homeId || Number(fx?.teams?.home?.id || 0);
      awayId = awayId || Number(fx?.teams?.away?.id || 0);
      homeMeta = homeMeta || fx?.teams?.home;
      awayMeta = awayMeta || fx?.teams?.away;
    }
  }

  // 3) Hâlâ takım ID yoksa isim aramasıyla bul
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

  const [officialLineups, rawInjuries, homeLastLineup, awayLastLineup, homeSquadRes, awaySquadRes] =
    await Promise.all([
      fixtureId > 0 ? apiSportsFetch(`/fixtures/lineups?fixture=${fixtureId}`, 180) : Promise.resolve([]),
      fixtureId > 0 ? apiSportsFetch(`/injuries?fixture=${fixtureId}`, 1800) : Promise.resolve([]),
      homeId > 0 ? getLastFinishedLineup(homeId) : Promise.resolve(null),
      awayId > 0 ? getLastFinishedLineup(awayId) : Promise.resolve(null),
      homeId > 0 ? apiSportsFetch(`/players/squads?team=${homeId}`, 86400) : Promise.resolve([]),
      awayId > 0 ? apiSportsFetch(`/players/squads?team=${awayId}`, 86400) : Promise.resolve([])
    ]);

  const offHome = officialLineups.find((l: any) => Number(l?.team?.id) === homeId) || officialLineups[0] || null;
  const offAway = officialLineups.find((l: any) => Number(l?.team?.id) === awayId) || officialLineups[1] || null;

  const hasOfficial = Boolean(
    offHome?.startXI?.length > 0 || offAway?.startXI?.length > 0
  );

  // Sakat ve cezalıları tekilleştir
  const seenInj = new Set<string>();
  const formattedInjuries = rawInjuries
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
      return {
        playerId: pid,
        name: String(item?.player?.name || ''),
        photo:
          item?.player?.photo ||
          (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : ''),
        teamId: Number(item?.team?.id || 0),
        teamName: String(item?.team?.name || ''),
        reasonLabel: tr.label,
        category: tr.category
      };
    });

  const homeInjuries = formattedInjuries.filter(
    (i: any) => (homeId > 0 && i.teamId === homeId) || clubsMatch(i.teamName, homeQuery)
  );
  const awayInjuries = formattedInjuries.filter(
    (i: any) => !homeInjuries.includes(i)
  );

  const injuryByPid = new Map<number, any>();
  formattedInjuries.forEach((inj: any) => {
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
        absence: absence ? { label: absence.reasonLabel, category: absence.category } : null
      };
    });

  return NextResponse.json({
    fixtureId,
    hasOfficial,
    teams: {
      home: homeMeta || homeSquadRes?.[0]?.team || offHome?.team || { id: homeId, name: homeQuery || 'Ev Sahibi' },
      away: awayMeta || awaySquadRes?.[0]?.team || offAway?.team || { id: awayId, name: awayQuery || 'Deplasman' }
    },
    officialLineups: {
      home: offHome ? { ...offHome, isOfficial: true, lastMatchInfo: 'Resmi İlk 11' } : null,
      away: offAway ? { ...offAway, isOfficial: true, lastMatchInfo: 'Resmi İlk 11' } : null
    },
    lastLineups: {
      home: homeLastLineup,
      away: awayLastLineup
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