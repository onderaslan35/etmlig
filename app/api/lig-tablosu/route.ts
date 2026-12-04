import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const API_KEY = process.env.API_FOOTBALL_KEY || '933e5ccc09194d0db30171e2bca20ca9';
const ALLOWED_LEAGUES = new Set(['203', '204', '39', '140', '135', '78', '61']);
const LIVE_SHORTS = new Set(['1H', '2H', 'HT', 'ET', 'BT', 'P', 'LIVE']);
const FINISHED_SHORTS = new Set(['FT', 'AET', 'PEN']);

interface CacheEntry {
  ts: number;
  ttl: number;
  payload: any;
}

const seasonCache = new Map<string, CacheEntry>();
const playerStatsCache = new Map<string, CacheEntry>();
const fixtureDetailCache = new Map<string, CacheEntry>();
let cachedQuota: number | null = null;

function parseRoundNumber(roundStr: string): number {
  const m = String(roundStr || '').match(/(\d+)\s*$/);
  return m ? parseInt(m[1], 10) : 1;
}

function mapPlayerStatRow(item: any, idx: number) {
  const p = item?.player || {};
  const st = item?.statistics?.[0] || {};
  const goals = Number(st.goals?.total ?? 0);
  const assists = Number(st.goals?.assists ?? 0);
  const penalties = Number(st.penalty?.scored ?? 0);
  const appearances = Number(st.games?.appearences ?? 0);
  const minutes = Number(st.games?.minutes ?? 0);
  const yellow = Number(st.cards?.yellow ?? 0);
  const red = Number(st.cards?.red ?? 0);
  const rawRating = st.games?.rating ? parseFloat(String(st.games.rating)) : null;

  return {
    rank: idx + 1,
    playerId: Number(p.id || idx),
    playerName: p.name || `${p.firstname || ''} ${p.lastname || ''}`.trim() || 'Oyuncu',
    playerPhoto: p.photo || '',
    nationality: p.nationality || '',
    age: p.age ?? null,
    position: st.games?.position || '',
    teamId: Number(st.team?.id || 0),
    teamName: st.team?.name || '',
    teamLogo: st.team?.logo || '',
    appearances,
    minutes,
    goals,
    assists,
    contributions: goals + assists,
    penalties,
    yellowCards: yellow,
    redCards: red,
    rating: rawRating && !isNaN(rawRating) ? rawRating.toFixed(2) : null
  };
}

async function apiFetchJson(url: string) {
  const res = await fetch(url, {
    headers: {
      'x-apisports-key': API_KEY,
      'x-rapidapi-host': 'v3.football.api-sports.io'
    },
    cache: 'no-store'
  });
  const rem = res.headers.get('x-ratelimit-requests-remaining');
  if (rem !== null) cachedQuota = Number(rem);
  return res.json();
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const fixtureId = searchParams.get('fixtureId');
  const forceRefresh = searchParams.get('force') === '1';
  const now = Date.now();

  // MOD 1: TEKİL CANLI MAÇ KARTI DETAYI (OLAYLAR + İSTATİSTİKLER + KADROLAR + HAKEM)
  if (fixtureId) {
    const cached = fixtureDetailCache.get(fixtureId);
    if (cached && !forceRefresh && now - cached.ts < cached.ttl) {
      return NextResponse.json({ ...cached.payload, cached: true, remainingQuota: cachedQuota });
    }

    try {
      const json = await apiFetchJson(
        `https://v3.football.api-sports.io/fixtures?id=${encodeURIComponent(fixtureId)}`
      );
      const item = json?.response?.[0];

      if (!item) {
        return NextResponse.json({ error: 'Maç detayı bulunamadı.' }, { status: 404 });
      }

      const stShort = String(item.fixture?.status?.short || 'NS');
      const isLive = LIVE_SHORTS.has(stShort);
      const isFin = FINISHED_SHORTS.has(stShort);

      const detailPayload = {
        id: item.fixture?.id,
        date: item.fixture?.date,
        timestamp: item.fixture?.timestamp ? item.fixture.timestamp * 1000 : 0,
        referee: item.fixture?.referee || 'Belirtilmedi',
        venueName: item.fixture?.venue?.name || 'Stadyum Bilgisi Yok',
        venueCity: item.fixture?.venue?.city || '',
        statusShort: stShort,
        statusLong: item.fixture?.status?.long || '',
        elapsed: item.fixture?.status?.elapsed ?? null,
        extraTime: item.fixture?.status?.extra ?? null,
        round: item.league?.round || '',
        week: parseRoundNumber(item.league?.round || ''),
        leagueName: item.league?.name || '',
        leagueLogo: item.league?.logo || '',
        homeTeam: {
          id: item.teams?.home?.id,
          name: item.teams?.home?.name || '',
          logo: item.teams?.home?.logo || ''
        },
        awayTeam: {
          id: item.teams?.away?.id,
          name: item.teams?.away?.name || '',
          logo: item.teams?.away?.logo || ''
        },
        goalsHome: item.goals?.home ?? null,
        goalsAway: item.goals?.away ?? null,
        htHome: item.score?.halftime?.home ?? null,
        htAway: item.score?.halftime?.away ?? null,
        ftHome: item.score?.fulltime?.home ?? null,
        ftAway: item.score?.fulltime?.away ?? null,
        events: (item.events || []).map((ev: any) => ({
          elapsed: ev.time?.elapsed ?? 0,
          extra: ev.time?.extra ?? null,
          teamId: ev.team?.id,
          teamName: ev.team?.name || '',
          playerName: ev.player?.name || '',
          assistName: ev.assist?.name || '',
          type: ev.type || '',
          detail: ev.detail || '',
          comments: ev.comments || ''
        })),
        statistics: (item.statistics || []).map((st: any) => ({
          teamId: st.team?.id,
          teamName: st.team?.name || '',
          items: (st.statistics || []).map((s: any) => ({
            type: s.type,
            value: s.value
          }))
        })),
        lineups: (item.lineups || []).map((ln: any) => ({
          teamId: ln.team?.id,
          teamName: ln.team?.name || '',
          teamLogo: ln.team?.logo || '',
          formation: ln.formation || '',
          coachName: ln.coach?.name || '',
          startXI: (ln.startXI || []).map((p: any) => ({
            id: p.player?.id,
            name: p.player?.name || '',
            number: p.player?.number ?? '',
            pos: p.player?.pos || ''
          })),
          substitutes: (ln.substitutes || []).map((p: any) => ({
            id: p.player?.id,
            name: p.player?.name || '',
            number: p.player?.number ?? '',
            pos: p.player?.pos || ''
          }))
        }))
      };

      const ttl = isLive ? 45_000 : isFin ? 30 * 60_000 : 5 * 60_000;
      fixtureDetailCache.set(fixtureId, { ts: now, ttl, payload: detailPayload });

      return NextResponse.json({ ...detailPayload, cached: false, remainingQuota: cachedQuota });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'Maç detayı alınamadı' }, { status: 500 });
    }
  }

  // MOD 2: SEÇİLİ LİGİN TAM SEZONU + GOL/ASİST/KART KRALLIĞI
  const rawLeague = searchParams.get('league') || '203';
  const leagueId = ALLOWED_LEAGUES.has(rawLeague) ? rawLeague : '203';
  const season = searchParams.get('season') || '2026';
  const cacheKey = `${leagueId}-${season}`;

  // 2A. OYUNCU KRALLIKLARI ÖNBELLEĞİ (10 DAKİKA TTL - GEREKSİZ KOTA YAKMAZ)
  let playerStatsPayload = playerStatsCache.get(cacheKey)?.payload || null;
  const statsCacheEntry = playerStatsCache.get(cacheKey);
  const needStatsFetch =
    !statsCacheEntry ||
    now - statsCacheEntry.ts >= statsCacheEntry.ttl ||
    (forceRefresh && now - statsCacheEntry.ts >= 60_000);

  if (needStatsFetch) {
    try {
      const [scorersJson, assistsJson, yellowJson, redJson] = await Promise.all([
        apiFetchJson(
          `https://v3.football.api-sports.io/players/topscorers?league=${leagueId}&season=${season}`
        ),
        apiFetchJson(
          `https://v3.football.api-sports.io/players/topassists?league=${leagueId}&season=${season}`
        ),
        apiFetchJson(
          `https://v3.football.api-sports.io/players/topyellowcards?league=${leagueId}&season=${season}`
        ),
        apiFetchJson(
          `https://v3.football.api-sports.io/players/topredcards?league=${leagueId}&season=${season}`
        )
      ]);

      const topScorers = (scorersJson?.response || []).map(mapPlayerStatRow);
      const topAssists = (assistsJson?.response || []).map(mapPlayerStatRow);
      const topYellowCards = (yellowJson?.response || []).map(mapPlayerStatRow);
      const topRedCards = (redJson?.response || []).map(mapPlayerStatRow);

      // Gol + Asist Toplam Skor Katkısı Sıralaması
      const contribMap = new Map<number, ReturnType<typeof mapPlayerStatRow>>();
      [...topScorers, ...topAssists].forEach((row) => {
        const existingP = contribMap.get(row.playerId);
        if (!existingP || row.contributions > existingP.contributions) {
          contribMap.set(row.playerId, { ...row });
        }
      });

      const topContributions = Array.from(contribMap.values())
        .sort(
          (a, b) =>
            b.contributions - a.contributions ||
            b.goals - a.goals ||
            a.minutes - b.minutes
        )
        .slice(0, 20)
        .map((r, i) => ({ ...r, rank: i + 1 }));

      playerStatsPayload = {
        topScorers,
        topAssists,
        topContributions,
        topYellowCards,
        topRedCards
      };

      playerStatsCache.set(cacheKey, {
        ts: now,
        ttl: 10 * 60_000,
        payload: playerStatsPayload
      });
    } catch {
      if (!playerStatsPayload) {
        playerStatsPayload = {
          topScorers: [],
          topAssists: [],
          topContributions: [],
          topYellowCards: [],
          topRedCards: []
        };
      }
    }
  }

  // 2B. PUAN DURUMU VE 1-34/38 HAFTA FİKSTÜR ÖNBELLEĞİ
  const existingSeason = seasonCache.get(cacheKey);
  if (existingSeason) {
    const age = now - existingSeason.ts;
    if ((!forceRefresh && age < existingSeason.ttl) || (forceRefresh && age < 25_000)) {
      return NextResponse.json({
        ...existingSeason.payload,
        playerStats: playerStatsPayload,
        cached: true,
        remainingQuota: cachedQuota
      });
    }
  }

  try {
    const [standingsJson, fixturesJson] = await Promise.all([
      apiFetchJson(`https://v3.football.api-sports.io/standings?league=${leagueId}&season=${season}`),
      apiFetchJson(`https://v3.football.api-sports.io/fixtures?league=${leagueId}&season=${season}`)
    ]);

    if (standingsJson?.errors && Object.keys(standingsJson.errors).length > 0) {
      return NextResponse.json({ error: JSON.stringify(standingsJson.errors) }, { status: 400 });
    }

    const leagueObj = standingsJson?.response?.[0]?.league || null;
    const rawStandings = leagueObj?.standings?.[0] || [];

    const table = rawStandings.map((row: any) => ({
      rank: row.rank,
      teamId: row.team?.id,
      teamName: row.team?.name || '',
      teamLogo: row.team?.logo || '',
      description: row.description || '',
      played: row.all?.played ?? 0,
      win: row.all?.win ?? 0,
      draw: row.all?.draw ?? 0,
      lose: row.all?.lose ?? 0,
      goalsFor: row.all?.goals?.for ?? 0,
      goalsAgainst: row.all?.goals?.against ?? 0,
      goalDiff: row.goalsDiff ?? 0,
      points: row.points ?? 0,
      form: row.form || '',
      homeStats: {
        played: row.home?.played ?? 0,
        win: row.home?.win ?? 0,
        draw: row.home?.draw ?? 0,
        lose: row.home?.lose ?? 0,
        goalsFor: row.home?.goals?.for ?? 0,
        goalsAgainst: row.home?.goals?.against ?? 0
      },
      awayStats: {
        played: row.away?.played ?? 0,
        win: row.away?.win ?? 0,
        draw: row.away?.draw ?? 0,
        lose: row.away?.lose ?? 0,
        goalsFor: row.away?.goals?.for ?? 0,
        goalsAgainst: row.away?.goals?.against ?? 0
      }
    }));

    let hasActiveOrImminentMatch = false;

    const fixtures = (fixturesJson?.response || [])
      .map((f: any) => {
        const stShort = String(f.fixture?.status?.short || 'NS');
        const kickMs = f.fixture?.timestamp
          ? f.fixture.timestamp * 1000
          : Date.parse(f.fixture?.date || '') || 0;

        if (
          LIVE_SHORTS.has(stShort) ||
          (!FINISHED_SHORTS.has(stShort) &&
            stShort !== 'PST' &&
            stShort !== 'CANC' &&
            kickMs > 0 &&
            now >= kickMs - 10 * 60_000 &&
            now <= kickMs + 3 * 3600_000)
        ) {
          hasActiveOrImminentMatch = true;
        }

        return {
          id: f.fixture?.id,
          date: f.fixture?.date || '',
          timestamp: kickMs,
          venueName: f.fixture?.venue?.name || '',
          venueCity: f.fixture?.venue?.city || '',
          referee: f.fixture?.referee || '',
          statusShort: stShort,
          elapsed: f.fixture?.status?.elapsed ?? null,
          extra: f.fixture?.status?.extra ?? null,
          week: parseRoundNumber(f.league?.round || ''),
          roundLabel: f.league?.round || '',
          homeId: f.teams?.home?.id,
          homeName: f.teams?.home?.name || '',
          homeLogo: f.teams?.home?.logo || '',
          homeGoals: f.goals?.home ?? null,
          awayId: f.teams?.away?.id,
          awayName: f.teams?.away?.name || '',
          awayLogo: f.teams?.away?.logo || '',
          awayGoals: f.goals?.away ?? null,
          htHome: f.score?.halftime?.home ?? null,
          htAway: f.score?.halftime?.away ?? null
        };
      })
      .sort((a: any, b: any) => a.week - b.week || a.timestamp - b.timestamp);

    let currentWeek = 1;
    const liveFix = fixtures.find((f: any) => LIVE_SHORTS.has(f.statusShort));
    if (liveFix) {
      currentWeek = liveFix.week;
    } else {
      const upcoming = fixtures.find(
        (f: any) =>
          !FINISHED_SHORTS.has(f.statusShort) &&
          f.statusShort !== 'PST' &&
          f.statusShort !== 'CANC' &&
          f.timestamp >= now - 12 * 3600_000
      );
      if (upcoming) {
        currentWeek = upcoming.week;
      } else if (fixtures.length > 0) {
        currentWeek = fixtures[fixtures.length - 1].week;
      }
    }

    const totalWeeks = fixtures.reduce((mx: number, f: any) => (f.week > mx ? f.week : mx), 34);

    const seasonPayload = {
      leagueId,
      leagueName: leagueObj?.name || 'Süper Lig',
      country: leagueObj?.country || '',
      leagueLogo: leagueObj?.logo || '',
      season,
      currentWeek,
      totalWeeks,
      hasLiveMatch: hasActiveOrImminentMatch,
      updatedAt: new Date().toISOString(),
      table,
      fixtures
    };

    const ttl = hasActiveOrImminentMatch ? 55_000 : 300_000;
    seasonCache.set(cacheKey, { ts: now, ttl, payload: seasonPayload });

    return NextResponse.json({
      ...seasonPayload,
      playerStats: playerStatsPayload,
      cached: false,
      remainingQuota: cachedQuota
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Sezon verisi alınamadı' }, { status: 500 });
  }
}