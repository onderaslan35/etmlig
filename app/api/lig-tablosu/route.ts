import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const API_KEY = process.env.API_FOOTBALL_KEY || '933e5ccc09194d0db30171e2bca20ca9';

// Milli takımlar hariç: Türkiye (Süper, 1., 2., 3. Lig 4 Grup) + UEFA (ŞL, AL, KL) + 5 Büyük Lig + Tüm Avrupa Ligleri
const ALLOWED_LEAGUES = new Set([
  // Türkiye
  '203', '204', '205', '552', '553', '554', '1027',
  // UEFA Kulüp Kupaları
  '2', '3', '848',
  // 5 Büyük Lig
  '39', '140', '135', '78', '61',
  // Diğer Avrupa Ligleri
  '88', '94', '144', '218', '197', '172', '179', '119',
  '207', '106', '345', '210', '286', '333', '103', '113'
]);

const LIVE_SHORTS = new Set(['1H', '2H', 'HT', 'ET', 'BT', 'P', 'LIVE']);
const FINISHED_SHORTS = new Set(['FT', 'AET', 'PEN']);

interface CacheEntry {
  ts: number;
  ttl: number;
  payload: any;
}

const seasonCache = new Map<string, CacheEntry>();
const playerStatsCache = new Map<string, CacheEntry>();
const squadCache = new Map<string, CacheEntry>();
const fixtureDetailCache = new Map<string, CacheEntry>();
let cachedQuota: number | null = null;

function formatRoundLabelTr(rawRound: string): string {
  const r = String(rawRound || '').trim();
  if (!r) return '1. Hafta';

  const regMatch = r.match(/Regular Season\s*-\s*(\d+)/i);
  if (regMatch) return `${regMatch[1]}. Hafta`;

  const leagueStageMatch = r.match(/League Stage\s*-\s*(\d+)/i);
  if (leagueStageMatch) return `Lig Aşaması - ${leagueStageMatch[1]}. Hafta`;

  const groupMatch = r.match(/Group.*?-\s*(\d+)/i);
  if (groupMatch) return `Grup - ${groupMatch[1]}. Hafta`;

  if (/Knockout Round Play-offs/i.test(r)) return 'Eleme Play-Off Turu';
  if (/Play-offs/i.test(r)) return 'Play-Off Turu';
  if (/1st Qualifying Round/i.test(r)) return '1. Eleme Turu';
  if (/2nd Qualifying Round/i.test(r)) return '2. Eleme Turu';
  if (/3rd Qualifying Round/i.test(r)) return '3. Eleme Turu';
  if (/Preliminary Round/i.test(r)) return 'Ön Eleme Turu';
  if (/Round of 32/i.test(r)) return 'Son 32 Turu';
  if (/Round of 16/i.test(r)) return 'Son 16 Turu';
  if (/8th Finals/i.test(r)) return 'Son 16 Turu';
  if (/Quarter-finals/i.test(r)) return 'Çeyrek Final';
  if (/Semi-finals/i.test(r)) return 'Yarı Final';
  if (/^Final$/i.test(r)) return 'Final';

  const trailingNum = r.match(/-\s*(\d+)\s*$/);
  if (trailingNum) {
    const prefix = r.replace(/-\s*\d+\s*$/, '').trim();
    return `${prefix} (${trailingNum[1]}. Maç)`;
  }

  return r;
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
  const squadTeamId = searchParams.get('squadTeamId');
  const mode = searchParams.get('mode') || 'season';
  const forceRefresh = searchParams.get('force') === '1';
  const now = Date.now();

  // =========================================================================
  // MOD 1: KULÜP FOTOĞRAFLI TAM KADROSU (/players/squads?team=ID -> 24 SAAT TTL)
  // =========================================================================
  if (squadTeamId) {
    const cleanTeamId = squadTeamId.replace(/[^0-9]/g, '');
    if (!cleanTeamId) {
      return NextResponse.json({ error: 'Geçersiz takım ID' }, { status: 400 });
    }

    const cachedSquad = squadCache.get(cleanTeamId);
    if (cachedSquad && !forceRefresh && now - cachedSquad.ts < cachedSquad.ttl) {
      return NextResponse.json({ ...cachedSquad.payload, cached: true, remainingQuota: cachedQuota });
    }

    try {
      const json = await apiFetchJson(
        `https://v3.football.api-sports.io/players/squads?team=${cleanTeamId}`
      );
      const sqObj = json?.response?.[0] || null;
      const players = (sqObj?.players || []).map((p: any) => ({
        id: Number(p.id || 0),
        name: p.name || '',
        age: p.age ?? null,
        number: p.number ?? null,
        position: p.position || 'Midfielder',
        photo: p.photo || `https://media.api-sports.io/football/players/${p.id}.png`
      }));

      const payload = {
        teamId: Number(cleanTeamId),
        teamName: sqObj?.team?.name || '',
        teamLogo: sqObj?.team?.logo || '',
        players
      };

      // Kadrolar 24 saat boyunca önbellekte tutulur (neredeyse 0 kontör)
      squadCache.set(cleanTeamId, { ts: now, ttl: 24 * 3600_000, payload });
      return NextResponse.json({ ...payload, cached: false, remainingQuota: cachedQuota });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'Kadro alınamadı' }, { status: 500 });
    }
  }

  // =========================================================================
  // MOD 2: TEKİL CANLI MAÇ KARTI DETAYI + OYUNCU FOTOĞRAFLARI VE REYTİNGLERİ
  // =========================================================================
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

      // Aynı yanıtın içindeki item.players dizisinden 0 ek kontörle fotoğraf ve reyting haritası çıkar
      const photoById: Record<number, string> = {};
      const ratingById: Record<number, string> = {};
      const matchStarPlayers: any[] = [];

      (item.players || []).forEach((teamBlock: any) => {
        const tId = Number(teamBlock?.team?.id || 0);
        const tName = teamBlock?.team?.name || '';
        const tLogo = teamBlock?.team?.logo || '';

        (teamBlock?.players || []).forEach((plObj: any) => {
          const pid = Number(plObj?.player?.id || 0);
          const photo =
            plObj?.player?.photo ||
            (pid ? `https://media.api-sports.io/football/players/${pid}.png` : '');
          const st0 = plObj?.statistics?.[0] || {};
          const rawRt = st0?.games?.rating ? parseFloat(String(st0.games.rating)) : null;
          const formattedRt = rawRt && !isNaN(rawRt) ? rawRt.toFixed(1) : '';

          if (pid && photo) photoById[pid] = photo;
          if (pid && formattedRt) ratingById[pid] = formattedRt;

          if (rawRt && !isNaN(rawRt) && rawRt > 0) {
            matchStarPlayers.push({
              id: pid,
              name: plObj?.player?.name || '',
              photo,
              teamId: tId,
              teamName: tName,
              teamLogo: tLogo,
              ratingNum: rawRt,
              rating: formattedRt,
              minutes: st0?.games?.minutes ?? 0,
              position: st0?.games?.position || '',
              goals: Number(st0?.goals?.total ?? 0),
              assists: Number(st0?.goals?.assists ?? 0),
              shotsOn: Number(st0?.shots?.on ?? 0),
              keyPasses: Number(st0?.passes?.key ?? 0)
            });
          }
        });
      });

      matchStarPlayers.sort(
        (a, b) => b.ratingNum - a.ratingNum || b.goals - a.goals || b.assists - a.assists
      );

      const getPlayerPhotoFallback = (pid: any) => {
        const n = Number(pid || 0);
        if (!n) return '';
        return photoById[n] || `https://media.api-sports.io/football/players/${n}.png`;
      };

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
        roundLabel: formatRoundLabelTr(item.league?.round || ''),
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
        events: (item.events || []).map((ev: any) => {
          const pId = Number(ev.player?.id || 0);
          return {
            elapsed: ev.time?.elapsed ?? 0,
            extra: ev.time?.extra ?? null,
            teamId: ev.team?.id,
            teamName: ev.team?.name || '',
            playerId: pId,
            playerName: ev.player?.name || '',
            playerPhoto: getPlayerPhotoFallback(pId),
            assistName: ev.assist?.name || '',
            type: ev.type || '',
            detail: ev.detail || '',
            comments: ev.comments || ''
          };
        }),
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
          coachPhoto: ln.coach?.photo || '',
          startXI: (ln.startXI || []).map((p: any) => {
            const pid = Number(p.player?.id || 0);
            return {
              id: pid,
              name: p.player?.name || '',
              number: p.player?.number ?? '',
              pos: p.player?.pos || '',
              photo: getPlayerPhotoFallback(pid),
              rating: ratingById[pid] || null
            };
          }),
          substitutes: (ln.substitutes || []).map((p: any) => {
            const pid = Number(p.player?.id || 0);
            return {
              id: pid,
              name: p.player?.name || '',
              number: p.player?.number ?? '',
              pos: p.player?.pos || '',
              photo: getPlayerPhotoFallback(pid),
              rating: ratingById[pid] || null
            };
          })
        })),
        topPerformers: matchStarPlayers.slice(0, 10)
      };

      const ttl = isLive ? 45_000 : isFin ? 60 * 60_000 : 5 * 60_000;
      fixtureDetailCache.set(fixtureId, { ts: now, ttl, payload: detailPayload });

      return NextResponse.json({ ...detailPayload, cached: false, remainingQuota: cachedQuota });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'Maç detayı alınamadı' }, { status: 500 });
    }
  }

  const rawLeague = searchParams.get('league') || '203';
  const leagueId = ALLOWED_LEAGUES.has(rawLeague) ? rawLeague : '203';
  const season = searchParams.get('season') || '2026';
  const cacheKey = `${leagueId}-${season}`;

  // =========================================================================
  // MOD 3: GOL / ASİST / KART KRALLIKLARI (İSTEK ÜZERİNE ÇEKİLİR • 30 DK TTL)
  // =========================================================================
  if (mode === 'players') {
    const statsEntry = playerStatsCache.get(cacheKey);
    if (statsEntry && (!forceRefresh || now - statsEntry.ts < 60_000) && now - statsEntry.ts < statsEntry.ttl) {
      return NextResponse.json({
        playerStats: statsEntry.payload,
        cached: true,
        remainingQuota: cachedQuota
      });
    }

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

      const playerStatsPayload = {
        topScorers,
        topAssists,
        topContributions,
        topYellowCards,
        topRedCards
      };

      playerStatsCache.set(cacheKey, {
        ts: now,
        ttl: 30 * 60_000,
        payload: playerStatsPayload
      });

      return NextResponse.json({
        playerStats: playerStatsPayload,
        cached: false,
        remainingQuota: cachedQuota
      });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'Krallık verisi alınamadı' }, { status: 500 });
    }
  }

  // =========================================================================
  // MOD 4: LİG PUAN CETVELİ (ÇOKLU GRUP DESTEKLİ) + TÜM SEZON FİKSTÜRÜ (2 İSTEK)
  // =========================================================================
  const existingSeason = seasonCache.get(cacheKey);
  if (existingSeason) {
    const age = now - existingSeason.ts;
    if ((!forceRefresh && age < existingSeason.ttl) || (forceRefresh && age < 25_000)) {
      return NextResponse.json({
        ...existingSeason.payload,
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
    const rawGroups: any[][] = Array.isArray(leagueObj?.standings) ? leagueObj.standings : [];

    const mapStandingRow = (row: any) => ({
      rank: row.rank,
      teamId: row.team?.id,
      teamName: row.team?.name || '',
      teamLogo: row.team?.logo || '',
      groupName: row.group || '',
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
    });

    const standingsGroups = rawGroups
      .filter((grp) => Array.isArray(grp) && grp.length > 0)
      .map((grp, idx) => ({
        groupKey: String(idx),
        groupName: grp[0]?.group || leagueObj?.name || `Grup ${idx + 1}`,
        rows: grp.map(mapStandingRow)
      }));

    let hasActiveOrImminentMatch = false;

    const rawFixtures = (fixturesJson?.response || []).map((f: any) => {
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

      const roundKey = String(f.league?.round || 'Regular Season - 1').trim();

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
        roundKey,
        roundLabel: formatRoundLabelTr(roundKey),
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
    });

    rawFixtures.sort((a: any, b: any) => a.timestamp - b.timestamp);

    // Tur / Hafta listesini kronolojik sırayla oluştur (Hem lig haftaları hem ŞL eleme/lig/son 16 turları için kusursuz)
    const roundMetaMap = new Map<string, { key: string; label: string; firstTs: number }>();
    rawFixtures.forEach((f: any) => {
      const ex = roundMetaMap.get(f.roundKey);
      if (!ex) {
        roundMetaMap.set(f.roundKey, {
          key: f.roundKey,
          label: f.roundLabel,
          firstTs: f.timestamp || 0
        });
      } else if (f.timestamp > 0 && (ex.firstTs === 0 || f.timestamp < ex.firstTs)) {
        ex.firstTs = f.timestamp;
      }
    });

    const rounds = Array.from(roundMetaMap.values()).sort((a, b) => a.firstTs - b.firstTs);

    let currentRoundKey = rounds[0]?.key || '';
    const liveFix = rawFixtures.find((f: any) => LIVE_SHORTS.has(f.statusShort));
    if (liveFix) {
      currentRoundKey = liveFix.roundKey;
    } else {
      const upcoming = rawFixtures.find(
        (f: any) =>
          !FINISHED_SHORTS.has(f.statusShort) &&
          f.statusShort !== 'PST' &&
          f.statusShort !== 'CANC' &&
          f.timestamp >= now - 18 * 3600_000
      );
      if (upcoming) {
        currentRoundKey = upcoming.roundKey;
      } else if (rounds.length > 0) {
        currentRoundKey = rounds[rounds.length - 1].key;
      }
    }

    const firstFixLeague = fixturesJson?.response?.[0]?.league;

    const seasonPayload = {
      leagueId,
      leagueName: leagueObj?.name || firstFixLeague?.name || 'Lig',
      country: leagueObj?.country || firstFixLeague?.country || '',
      leagueLogo: leagueObj?.logo || firstFixLeague?.logo || '',
      season,
      rounds,
      currentRoundKey,
      hasLiveMatch: hasActiveOrImminentMatch,
      updatedAt: new Date().toISOString(),
      standingsGroups,
      table: standingsGroups[0]?.rows || [],
      fixtures: rawFixtures
    };

    const ttl = hasActiveOrImminentMatch ? 55_000 : 10 * 60_000;
    seasonCache.set(cacheKey, { ts: now, ttl, payload: seasonPayload });

    return NextResponse.json({
      ...seasonPayload,
      cached: false,
      remainingQuota: cachedQuota
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Sezon verisi alınamadı' }, { status: 500 });
  }
}