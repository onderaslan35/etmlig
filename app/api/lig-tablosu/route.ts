import { NextRequest, NextResponse } from 'next/server';

const API_KEY = process.env.API_FOOTBALL_KEY || '933e5ccc09194d0db30171e2bca20ca9';

const LIVE_SHORTS = new Set(['1H', '2H', 'HT', 'ET', 'BT', 'P', 'LIVE']);
const FINISHED_SHORTS = new Set(['FT', 'AET', 'PEN']);
const TABLE_COUNTED_FINISHED_SHORTS = new Set(['FT', 'AET', 'PEN', 'AWD', 'WO']);

const KNOCKOUT_ROUND_REGEX =
  /\b(final|finals|semi-?finals?|quarter-?finals?|8th finals|round of \d+|knockout|qualifying|qualification|preliminary|play-?offs?|relegation round)\b/i;

let cachedQuota: number | null = null;

function normClubKey(raw: string): string {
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
    .replace(/[^A-Z0-9]/g, '');
}

function toIsoDateStr(rawDate: string): string {
  const s = String(rawDate || '').trim();
  const dmy = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const ymd = s.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }
  return '';
}

function getTurkeyClockInfo(nowMs = Date.now()) {
  const trMs = nowMs + 3 * 3600_000;
  const trDate = new Date(trMs);
  const hour = trDate.getUTCHours();
  const minute = trDate.getUTCMinutes();

  const isSleepWindow = hour >= 2 && (hour < 12 || (hour === 12 && minute < 59));

  const cycleDate = new Date(trMs - (12 * 60 + 59) * 60_000);
  const cycleKey = `${cycleDate.getUTCFullYear()}-${String(cycleDate.getUTCMonth() + 1).padStart(
    2,
    '0'
  )}-${String(cycleDate.getUTCDate()).padStart(2, '0')}`;

  return { hour, minute, isSleepWindow, cycleKey };
}

function formatRoundLabelTr(rawRound: string): string {
  const r = String(rawRound || '').trim();
  if (!r) return '1. Hafta';

  const regMatch = r.match(/Regular Season\s*-\s*(\d+)/i);
  if (regMatch) return `${regMatch[1]}. Hafta`;

  const leagueStageMatch = r.match(/League Stage\s*-\s*(\d+)/i);
  if (leagueStageMatch) return `Lig Aşaması - ${leagueStageMatch[1]}. Hafta`;

  const groupMatch = r.match(/Group.*?-\s*(\d+)/i);
  if (groupMatch) return `Grup - ${groupMatch[1]}. Hafta`;

  const nthRound = r.match(/^(\d+)(?:st|nd|rd|th)\s+Round$/i);
  if (nthRound) return `${nthRound[1]}. Tur`;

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

const apiMemoryCache = new Map<string, { ts: number; exp: number; data: any }>();
const inFlightRequests = new Map<string, Promise<any>>();
const leagueResolvedSeasonCache = new Map<string, string>();
const leagueBundleCache = new Map<string, { exp: number; payload: any }>();

async function apiFetchCached(
  url: string,
  revalidateSec = 0,
  force = false,
  allowPersistentDataCache = true
) {
  const nowTs = Date.now();
  if (!force && revalidateSec > 0) {
    const hit = apiMemoryCache.get(url);
    if (hit && hit.exp > nowTs && nowTs - hit.ts < revalidateSec * 1000) {
      return hit.data;
    }
  }

  const existingFlight = !force ? inFlightRequests.get(url) : null;
  if (existingFlight) {
    return existingFlight;
  }

  const usePersistentDataCache =
    allowPersistentDataCache && !force && revalidateSec >= 300;

  const fetchPromise = (async () => {
    try {
      const res = await fetch(
        url,
        usePersistentDataCache
          ? {
              headers: {
                'x-apisports-key': API_KEY,
                'x-rapidapi-host': 'v3.football.api-sports.io'
              },
              next: { revalidate: revalidateSec }
            }
          : {
              headers: {
                'x-apisports-key': API_KEY,
                'x-rapidapi-host': 'v3.football.api-sports.io'
              },
              cache: 'no-store'
            }
      );

      const rem = res.headers.get('x-ratelimit-requests-remaining');
      if (rem !== null && (!usePersistentDataCache || cachedQuota === null)) {
        cachedQuota = Number(rem);
      }

      const json = await res.json();
      const hasErrors = json?.errors && Object.keys(json.errors).length > 0;
      if (!hasErrors && revalidateSec > 0) {
        if (apiMemoryCache.size > 600) {
          for (const [k, v] of apiMemoryCache.entries()) {
            if (v.exp <= nowTs) apiMemoryCache.delete(k);
          }
        }
        const doneTs = Date.now();
        apiMemoryCache.set(url, {
          ts: doneTs,
          exp: doneTs + revalidateSec * 1000,
          data: json
        });
      }
      return json;
    } finally {
      inFlightRequests.delete(url);
    }
  })();

  inFlightRequests.set(url, fetchPromise);
  return fetchPromise;
}

// Ortak 3 Dakika (180 sn) Canlı Kalkanı — Kadro veya İstatistik boşsa kilitlemez (45 sn'de bir kontrol eder)
function computeSmartFixtureTtlSec(fix: any, nowMs: number): {
  ttlSec: number;
  shouldRefetchNow: boolean;
} {
  if (!fix) return { ttlSec: 30, shouldRefetchNow: false };

  const realSt = String(fix.fixture?.status?.short || '').toUpperCase();
  const kickMs = Number(fix.fixture?.timestamp || 0) * 1000;
  const hasLineups =
    Array.isArray(fix.lineups) &&
    fix.lineups.length > 0 &&
    Array.isArray(fix.lineups[0]?.startXI) &&
    fix.lineups[0].startXI.length > 0;
  const hasStats =
    Array.isArray(fix.statistics) &&
    fix.statistics.length > 0 &&
    Array.isArray(fix.statistics[0]?.statistics) &&
    fix.statistics[0].statistics.length > 0;

  if (FINISHED_SHORTS.has(realSt)) {
    if (hasLineups && hasStats) {
      return { ttlSec: 43200, shouldRefetchNow: false };
    }
    if (kickMs > 0 && nowMs - kickMs < 4 * 3600_000) {
      return { ttlSec: 180, shouldRefetchNow: false };
    }
    return { ttlSec: 43200, shouldRefetchNow: false };
  }

  const kickoffPassed = kickMs > 0 && nowMs >= kickMs - 2 * 60_000;
  if (LIVE_SHORTS.has(realSt) || (kickoffPassed && realSt === 'NS')) {
    return {
      ttlSec: hasLineups && hasStats ? 180 : 45,
      shouldRefetchNow: !hasLineups || !hasStats || realSt === 'NS'
    };
  }

  // Maça 65 dakika ve daha az kaldıysa (İlk 11 açıklanma aralığı): Kadro geldiyse 5 dk, gelmediyse 60 sn
  if (kickMs > 0 && kickMs - nowMs <= 65 * 60_000) {
    return {
      ttlSec: hasLineups ? 300 : 60,
      shouldRefetchNow: !hasLineups
    };
  }

  // Maça 1 saatten fazla varsa 10 dakika ortak önbellek
  return { ttlSec: 600, shouldRefetchNow: false };
}

function projectFinishedMatchesIntoStandings(
  standingsGroups: any[],
  rawFixtures: any[],
  nowMs: number
) {
  if (!Array.isArray(standingsGroups) || standingsGroups.length === 0) return;
  if (!Array.isArray(rawFixtures) || rawFixtures.length === 0) return;

  const hasRegularSeasonFixtures = rawFixtures.some((f) =>
    /Regular Season/i.test(String(f.roundKey || ''))
  );
  const hasLeagueStageFixtures = rawFixtures.some((f) =>
    /League Stage/i.test(String(f.roundKey || ''))
  );

  for (const grp of standingsGroups) {
    const rows: any[] = Array.isArray(grp?.rows) ? grp.rows : [];
    if (rows.length === 0) continue;

    const grpTeamIds = new Set<number>(
      rows.map((r) => Number(r?.teamId || 0)).filter((id) => id > 0)
    );
    const grpName = String(grp?.groupName || '');
    const grpIsSpecialStage = /\b(play-?offs?|relegation|championship)\b/i.test(grpName);

    const eligibleFinished = rawFixtures.filter((f) => {
      if (!TABLE_COUNTED_FINISHED_SHORTS.has(String(f.statusShort || '').toUpperCase())) {
        return false;
      }
      if (f.homeGoals === null || f.homeGoals === undefined) return false;
      if (f.awayGoals === null || f.awayGoals === undefined) return false;

      const hId = Number(f.homeId || 0);
      const aId = Number(f.awayId || 0);
      if (!grpTeamIds.has(hId) || !grpTeamIds.has(aId)) return false;

      const rk = String(f.roundKey || '');
      if (hasRegularSeasonFixtures && !grpIsSpecialStage) {
        return /Regular Season/i.test(rk);
      }
      if (hasLeagueStageFixtures && !grpIsSpecialStage) {
        return /League Stage/i.test(rk);
      }
      if (!grpIsSpecialStage) {
        return !KNOCKOUT_ROUND_REGEX.test(rk);
      }
      return (
        (grpName && rk.toLowerCase().includes(grpName.toLowerCase())) ||
        /\b(championship|relegation|play-?offs?)\b/i.test(rk)
      );
    });

    if (eligibleFinished.length === 0) continue;

    const descByRank = new Map<number, string>();
    rows.forEach((r, idx) => {
      descByRank.set(Number(r.rank || idx + 1), String(r.description || ''));
    });

    let anyProjected = false;

    for (const row of rows) {
      const tId = Number(row.teamId || 0);
      if (!tId) continue;

      const teamFin = eligibleFinished
        .filter((f) => Number(f.homeId) === tId || Number(f.awayId) === tId)
        .sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0));

      const apiPlayed = Number(row.played ?? 0);
      const missingCount = teamFin.length - apiPlayed;

      if (missingCount > 0 && missingCount <= 3) {
        const recentCandidates = teamFin.slice(-missingCount);
        const toApply = recentCandidates.filter(
          (m) =>
            Number(m.timestamp || 0) > 0 &&
            nowMs >= Number(m.timestamp) &&
            nowMs - Number(m.timestamp) <= 96 * 3600_000
        );

        for (const m of toApply) {
          const isHome = Number(m.homeId) === tId;
          const myG = Number(isHome ? m.homeGoals : m.awayGoals);
          const opG = Number(isHome ? m.awayGoals : m.homeGoals);
          if (isNaN(myG) || isNaN(opG)) continue;

          anyProjected = true;
          row.played = Number(row.played ?? 0) + 1;
          row.goalsFor = Number(row.goalsFor ?? 0) + myG;
          row.goalsAgainst = Number(row.goalsAgainst ?? 0) + opG;
          row.goalDiff = Number(row.goalDiff ?? 0) + (myG - opG);
          row.goalsDiff = row.goalDiff;

          const sideStats = isHome ? row.homeStats : row.awayStats;
          if (sideStats) {
            sideStats.played = Number(sideStats.played ?? 0) + 1;
            sideStats.goalsFor = Number(sideStats.goalsFor ?? 0) + myG;
            sideStats.goalsAgainst = Number(sideStats.goalsAgainst ?? 0) + opG;
          }

          if (myG > opG) {
            row.win = Number(row.win ?? 0) + 1;
            row.points = Number(row.points ?? 0) + 3;
            row.form = `${String(row.form || '')}W`.slice(-5);
            if (sideStats) sideStats.win = Number(sideStats.win ?? 0) + 1;
          } else if (myG === opG) {
            row.draw = Number(row.draw ?? 0) + 1;
            row.points = Number(row.points ?? 0) + 1;
            row.form = `${String(row.form || '')}D`.slice(-5);
            if (sideStats) {
              sideStats.draw = Number(sideStats.draw ?? 0) + 1;
              if ('baseD' in sideStats) sideStats.baseD = sideStats.draw;
            }
          } else {
            row.lose = Number(row.lose ?? 0) + 1;
            row.form = `${String(row.form || '')}L`.slice(-5);
            if (sideStats) sideStats.lose = Number(sideStats.lose ?? 0) + 1;
          }
        }
      }
    }

    if (anyProjected) {
      rows.sort(
        (a, b) =>
          Number(b.points ?? 0) - Number(a.points ?? 0) ||
          Number(b.goalDiff ?? 0) - Number(a.goalDiff ?? 0) ||
          Number(b.goalsFor ?? 0) - Number(a.goalsFor ?? 0) ||
          Number(a.rank ?? 99) - Number(b.rank ?? 99)
      );

      rows.forEach((r, idx) => {
        const newRank = idx + 1;
        r.rank = newRank;
        if (descByRank.has(newRank)) {
          r.description = descByRank.get(newRank) || '';
        }
      });
    }
  }
}

async function resolveFallbackLeagueSeason(
  leagueId: string,
  requestedSeason: string
): Promise<string> {
  const cachedSeason = leagueResolvedSeasonCache.get(leagueId);
  if (cachedSeason) return cachedSeason;

  try {
    const metaJson = await apiFetchCached(
      `https://v3.football.api-sports.io/leagues?id=${leagueId}`,
      43200
    );
    const seasons: any[] = Array.isArray(metaJson?.response?.[0]?.seasons)
      ? metaJson.response[0].seasons
      : [];
    if (seasons.length === 0) return requestedSeason;

    const currentObj = seasons.find((s) => s?.current === true);
    const sortedDesc = [...seasons]
      .map((s) => Number(s?.year || 0))
      .filter((y) => y > 2000)
      .sort((a, b) => b - a);

    let picked = currentObj?.year
      ? String(currentObj.year)
      : String(sortedDesc[0] || requestedSeason);
    if (picked === requestedSeason && sortedDesc.length > 1) {
      const alt = sortedDesc.find((y) => String(y) !== requestedSeason);
      if (alt) picked = String(alt);
    }

    leagueResolvedSeasonCache.set(leagueId, picked);
    return picked;
  } catch {
    return requestedSeason;
  }
}

const clubVenueCache = new Map<string, { ts: number; data: any }>();
const clubFinishedLineupCache = new Map<number, { ts: number; data: any }>();
const clubOverviewBundleCache = new Map<string, { ts: number; data: any }>();

function formatCompetitionNameTr(lId: any, rawName: string, country?: string): string {
  const idStr = String(lId || '');
  if (idStr === '203') return 'Trendyol Süper Lig';
  if (idStr === '204') return 'Trendyol 1. Lig';
  if (idStr === '205') return 'Nesine 2. Lig';
  if (['552', '553', '554', '1027'].includes(idStr)) return 'Nesine 3. Lig';
  if (idStr === '206') return 'Ziraat Türkiye Kupası';
  if (idStr === '551') return 'Turkcell Süper Kupa';
  if (idStr === '40') return 'Championship';
  if (idStr === '79') return '2. Bundesliga';
  if (idStr === '2') return 'UEFA Şampiyonlar Ligi';
  if (idStr === '3') return 'UEFA Avrupa Ligi';
  if (idStr === '848') return 'UEFA Konferans Ligi';
  if (idStr === '531') return 'UEFA Süper Kupa';
  if (idStr === '5') return 'Avrupa Uluslar Ligi';
  if (idStr === '1168') return 'FIFA Intercontinental Cup';
  if (idStr === '15') return 'FIFA Kulüpler Dünya Kupası';
  if (idStr === '32') return 'Dünya Kupası Elemeleri';
  if (idStr === '45') return 'FA Cup';
  if (idStr === '48') return 'Carabao Cup (EFL)';
  if (idStr === '143') return 'Copa del Rey';
  if (idStr === '137') return 'Coppa Italia';
  if (idStr === '81') return 'DFB-Pokal';
  if (idStr === '66') return 'Coupe de France';
  if (idStr === '96') return 'Taça de Portugal';
  const nm = String(rawName || '').trim();
  if (/Friendlies/i.test(nm)) return 'Hazırlık Maçı';
  if (country === 'Turkey' && /^Cup$/i.test(nm)) return 'Ziraat Türkiye Kupası';
  return nm || 'Resmi Maç';
}

function extractPlayerSurname(fullName: string): string {
  const clean = String(fullName || '').trim();
  if (!clean) return '';
  const parts = clean.split(/\s+/);
  if (parts.length <= 1) return clean;
  const last = parts[parts.length - 1];
  if (/^(Jr\.?|Junior|II|III)$/i.test(last) && parts.length >= 2) {
    return `${parts[parts.length - 2]} ${last}`;
  }
  return last;
}

async function handleClubOverviewRequest(
  rawTeamId: string,
  leagueId: string,
  season: string,
  force: boolean
) {
  const teamId = rawTeamId.replace(/[^0-9]/g, '');
  if (!teamId) {
    return NextResponse.json({ error: 'Geçersiz kulüp ID' }, { status: 400 });
  }

  const now = Date.now();
  const bundleKey = `${teamId}-${leagueId}-${season}`;
  const cachedBundle = clubOverviewBundleCache.get(bundleKey);
  if (cachedBundle && !force && now - cachedBundle.ts < 15 * 60_000) {
    return NextResponse.json({ ...cachedBundle.data, cached: true, remainingQuota: cachedQuota });
  }

  try {
    let venueResp = clubVenueCache.get(teamId)?.data || null;
    const [freshVenueJson, allFixJson, squadJson, playersP1Json, playersP2Json] =
      await Promise.all([
        venueResp
          ? Promise.resolve(null)
          : apiFetchCached(`https://v3.football.api-sports.io/teams?id=${teamId}`, 86400),
        apiFetchCached(
          `https://v3.football.api-sports.io/fixtures?team=${teamId}&season=${season}`,
          900,
          force
        ),
        apiFetchCached(`https://v3.football.api-sports.io/players/squads?team=${teamId}`, 43200),
        apiFetchCached(
          `https://v3.football.api-sports.io/players?team=${teamId}&season=${season}&page=1`,
          3600,
          force
        ),
        apiFetchCached(
          `https://v3.football.api-sports.io/players?team=${teamId}&season=${season}&page=2`,
          3600,
          force
        )
      ]);

    if (freshVenueJson?.response?.[0]) {
      venueResp = freshVenueJson.response[0];
      clubVenueCache.set(teamId, { ts: now, data: venueResp });
    }

    const teamInfo = venueResp?.team || squadJson?.response?.[0]?.team || {};
    const venueInfo = venueResp?.venue || {};
    const surfLower = String(venueInfo.surface || '').toLowerCase();
    const surfaceTr = surfLower.includes('artificial')
      ? 'Suni Çim'
      : surfLower.includes('hybrid')
      ? 'Hibrit Çim'
      : 'Çim';

    const numTeamId = Number(teamId);

    const allFixtures = (allFixJson?.response || [])
      .map((f: any) => {
        const kickMs = f.fixture?.timestamp
          ? f.fixture.timestamp * 1000
          : Date.parse(f.fixture?.date || '') || 0;
        return {
          id: Number(f.fixture?.id || 0),
          date: f.fixture?.date || '',
          timestamp: kickMs,
          statusShort: String(f.fixture?.status?.short || 'NS'),
          elapsed: f.fixture?.status?.elapsed ?? null,
          extra: f.fixture?.status?.extra ?? null,
          leagueId: String(f.league?.id || ''),
          leagueName: formatCompetitionNameTr(f.league?.id, f.league?.name, f.league?.country),
          leagueLogo: f.league?.logo || '',
          roundLabel: formatRoundLabelTr(f.league?.round || ''),
          venueName: f.fixture?.venue?.name || '',
          homeId: Number(f.teams?.home?.id || 0),
          homeName: f.teams?.home?.name || '',
          homeLogo: f.teams?.home?.logo || '',
          homeGoals: f.goals?.home ?? null,
          awayId: Number(f.teams?.away?.id || 0),
          awayName: f.teams?.away?.name || '',
          awayLogo: f.teams?.away?.logo || '',
          awayGoals: f.goals?.away ?? null
        };
      })
      .filter((f: any) => f.leagueName !== 'Hazırlık Maçı')
      .sort((a: any, b: any) => a.timestamp - b.timestamp);

    const finishedMatches = allFixtures.filter((f: any) => FINISHED_SHORTS.has(f.statusShort));
    const liveMatch = allFixtures.find((f: any) => LIVE_SHORTS.has(f.statusShort)) || null;
    const upcomingFixtures = allFixtures.filter(
      (f: any) =>
        !FINISHED_SHORTS.has(f.statusShort) &&
        !LIVE_SHORTS.has(f.statusShort) &&
        f.statusShort !== 'PST' &&
        f.statusShort !== 'CANC' &&
        f.timestamp >= now - 4 * 3600_000
    );

    const recentForm5 = finishedMatches.slice(-5).map((m: any) => {
      const isHome = m.homeId === numTeamId;
      const hg = Number(m.homeGoals ?? 0);
      const ag = Number(m.awayGoals ?? 0);
      const myG = isHome ? hg : ag;
      const opG = isHome ? ag : hg;
      const result: 'W' | 'D' | 'L' = myG > opG ? 'W' : myG < opG ? 'L' : 'D';
      return {
        fixtureId: m.id,
        scoreLabel: `${hg}-${ag}`,
        result,
        oppId: isHome ? m.awayId : m.homeId,
        oppName: isHome ? m.awayName : m.homeName,
        oppLogo: isHome ? m.awayLogo : m.homeLogo,
        isHome,
        leagueName: m.leagueName,
        date: m.date
      };
    });

    let wins = 0;
    let draws = 0;
    let losses = 0;
    let gf = 0;
    let ga = 0;
    let cleanSheets = 0;

    finishedMatches.forEach((m: any) => {
      const isHome = m.homeId === numTeamId;
      const myG = Number(isHome ? m.homeGoals ?? 0 : m.awayGoals ?? 0);
      const opG = Number(isHome ? m.awayGoals ?? 0 : m.homeGoals ?? 0);
      gf += myG;
      ga += opG;
      if (opG === 0) cleanSheets += 1;
      if (myG > opG) wins += 1;
      else if (myG === opG) draws += 1;
      else losses += 1;
    });

    const pCount = finishedMatches.length;
    const seasonSummary = {
      played: pCount,
      wins,
      draws,
      losses,
      goalsFor: gf,
      goalsAgainst: ga,
      cleanSheets,
      winPct: pCount > 0 ? Math.round((wins / pCount) * 100) : 0,
      ppg: pCount > 0 ? ((wins * 3 + draws) / pCount).toFixed(2) : '0.00',
      gpg: pCount > 0 ? (gf / pCount).toFixed(2) : '0.00'
    };

    let lastStartingXI: any = null;
    const candidateMatches = [
      ...(liveMatch ? [liveMatch] : []),
      ...finishedMatches.slice(-2).reverse()
    ];

    for (const cand of candidateMatches) {
      if (!cand?.id) continue;
      const isCandFin = FINISHED_SHORTS.has(cand.statusShort);
      let fixItem = isCandFin ? clubFinishedLineupCache.get(cand.id)?.data : null;

      if (!fixItem) {
        const fixJson = await apiFetchCached(
          `https://v3.football.api-sports.io/fixtures?id=${cand.id}`,
          isCandFin ? 43200 : 60,
          false,
          isCandFin
        );
        fixItem = fixJson?.response?.[0] || null;
        if (fixItem && isCandFin) {
          clubFinishedLineupCache.set(cand.id, { ts: now, data: fixItem });
        }
      }

      const myLineup = (fixItem?.lineups || []).find(
        (ln: any) => Number(ln?.team?.id) === numTeamId
      );

      if (myLineup && Array.isArray(myLineup.startXI) && myLineup.startXI.length >= 11) {
        const pStatMap = new Map<
          number,
          {
            photo: string;
            rating: string | null;
            goals: number;
            assists: number;
            yellow: number;
            red: number;
          }
        >();

        const myPlayerBlock = (fixItem?.players || []).find(
          (b: any) => Number(b?.team?.id) === numTeamId
        );
        (myPlayerBlock?.players || []).forEach((plObj: any) => {
          const pid = Number(plObj?.player?.id || 0);
          const st0 = plObj?.statistics?.[0] || {};
          const rawRt = st0?.games?.rating ? parseFloat(String(st0.games.rating)) : null;
          pStatMap.set(pid, {
            photo:
              plObj?.player?.photo ||
              (pid ? `https://media.api-sports.io/football/players/${pid}.png` : ''),
            rating: rawRt && !isNaN(rawRt) ? rawRt.toFixed(1) : null,
            goals: Number(st0?.goals?.total ?? 0),
            assists: Number(st0?.goals?.assists ?? 0),
            yellow: Number(st0?.cards?.yellow ?? 0),
            red: Number(st0?.cards?.red ?? 0)
          });
        });

        lastStartingXI = {
          fixtureId: cand.id,
          formation: myLineup.formation || '',
          coachName: myLineup.coach?.name || '',
          coachPhoto: myLineup.coach?.photo || '',
          matchLabel: `${cand.homeName} ${cand.homeGoals ?? 0}-${cand.awayGoals ?? 0} ${cand.awayName}`,
          leagueName: cand.leagueName,
          date: cand.date,
          players: myLineup.startXI.map((entry: any) => {
            const p = entry?.player || {};
            const pid = Number(p.id || 0);
            const extra = pStatMap.get(pid);
            return {
              id: pid,
              name: p.name || '',
              shortName: extractPlayerSurname(p.name || ''),
              number: p.number ?? '',
              pos: p.pos || 'M',
              grid: p.grid || '',
              photo:
                extra?.photo ||
                (pid ? `https://media.api-sports.io/football/players/${pid}.png` : ''),
              rating: extra?.rating || null,
              goals: extra?.goals || 0,
              assists: extra?.assists || 0,
              yellow: extra?.yellow || 0,
              red: extra?.red || 0
            };
          })
        };
        break;
      }
    }

    const rawPlayersCombined = [
      ...(playersP1Json?.response || []),
      ...(playersP2Json?.response || [])
    ];
    const dedupPlayers = new Map<number, any>();
    rawPlayersCombined.forEach((item: any) => {
      const pid = Number(item?.player?.id || 0);
      if (pid && !dedupPlayers.has(pid)) dedupPlayers.set(pid, item);
    });

    const hasLeagueSpecificStats = Array.from(dedupPlayers.values()).some((item: any) =>
      (item?.statistics || []).some(
        (s: any) =>
          String(s?.league?.id || '') === String(leagueId) &&
          Number(s?.games?.appearences ?? 0) > 0
      )
    );

    const parsedPlayers = Array.from(dedupPlayers.values())
      .map((item: any) => {
        const p = item?.player || {};
        const pid = Number(p.id || 0);
        const statsArr: any[] = Array.isArray(item?.statistics) ? item.statistics : [];

        const relevantStats = hasLeagueSpecificStats
          ? statsArr.filter((s) => String(s?.league?.id || '') === String(leagueId))
          : statsArr.filter((s) => Number(s?.team?.id || 0) === numTeamId);

        let apps = 0;
        let mins = 0;
        let goals = 0;
        let assists = 0;
        let yc = 0;
        let rc = 0;
        let weightedRatingSum = 0;
        let ratingWeight = 0;
        let pos = '';

        relevantStats.forEach((s) => {
          const a = Number(s?.games?.appearences ?? 0);
          const m = Number(s?.games?.minutes ?? 0);
          apps += a;
          mins += m;
          goals += Number(s?.goals?.total ?? 0);
          assists += Number(s?.goals?.assists ?? 0);
          yc += Number(s?.cards?.yellow ?? 0);
          rc += Number(s?.cards?.red ?? 0);
          if (!pos && s?.games?.position) pos = s.games.position;
          const rt = s?.games?.rating ? parseFloat(String(s.games.rating)) : 0;
          if (rt > 0 && a > 0) {
            weightedRatingSum += rt * a;
            ratingWeight += a;
          }
        });

        const avgRt = ratingWeight > 0 ? weightedRatingSum / ratingWeight : 0;

        return {
          id: pid,
          name: p.name || `${p.firstname || ''} ${p.lastname || ''}`.trim(),
          photo:
            p.photo || (pid ? `https://media.api-sports.io/football/players/${pid}.png` : ''),
          position: pos,
          age: p.age ?? null,
          appearances: apps,
          minutes: mins,
          goals,
          assists,
          yellowCards: yc,
          redCards: rc,
          ratingNum: avgRt,
          rating: avgRt > 0 ? avgRt.toFixed(2) : null
        };
      })
      .filter((p) => p.appearances > 0 || p.goals > 0 || p.assists > 0);

    const topRated = [...parsedPlayers]
      .filter((p) => p.ratingNum > 0)
      .sort((a, b) => b.ratingNum - a.ratingNum || b.minutes - a.minutes)
      .slice(0, 3);

    const topScorers = [...parsedPlayers]
      .filter((p) => p.goals > 0)
      .sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.minutes - b.minutes)
      .slice(0, 3);

    const topAssists = [...parsedPlayers]
      .filter((p) => p.assists > 0)
      .sort((a, b) => b.assists - a.assists || b.goals - a.goals || a.minutes - b.minutes)
      .slice(0, 3);

    const squad = (squadJson?.response?.[0]?.players || []).map((p: any) => ({
      id: Number(p.id || 0),
      name: p.name || '',
      age: p.age ?? null,
      number: p.number ?? null,
      position: p.position || 'Midfielder',
      photo: p.photo || `https://media.api-sports.io/football/players/${p.id}.png`
    }));

    const overviewPayload = {
      team: {
        id: numTeamId,
        name: teamInfo.name || '',
        country: teamInfo.country || '',
        founded: teamInfo.founded ?? null,
        logo: teamInfo.logo || ''
      },
      venue: {
        name: venueInfo.name || '',
        city: venueInfo.city || '',
        capacity: venueInfo.capacity ?? null,
        surfaceTr,
        image: venueInfo.image || ''
      },
      recentForm5,
      nextMatch: liveMatch || upcomingFixtures[0] || null,
      allFixtures,
      upcomingFixtures,
      seasonSummary,
      lastStartingXI,
      leaders: {
        scopeLabel: hasLeagueSpecificStats
          ? formatCompetitionNameTr(leagueId, '')
          : 'Tüm Kulvarlar',
        topRated,
        topScorers,
        topAssists,
        allPlayers: parsedPlayers
      },
      squad
    };

    clubOverviewBundleCache.set(bundleKey, { ts: now, data: overviewPayload });

    return NextResponse.json({
      ...overviewPayload,
      cached: false,
      remainingQuota: cachedQuota
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Kulüp genel bakışı alınamadı' },
      { status: 500 }
    );
  }
}

const probableTeamBaseCache = new Map<
  string,
  {
    ts: number;
    data: {
      teamId: number;
      teamName: string;
      teamLogo: string;
      formation: string;
      coachName: string;
      coachPhoto: string;
      rawStartXI: any[];
      rawSubs: any[];
      squadList: any[];
    };
  }
>();

function normProbablePos(rawPos?: string): 'G' | 'D' | 'M' | 'F' {
  const p = String(rawPos || '').trim().toUpperCase();
  if (p.startsWith('G') || p === 'KL') return 'G';
  if (p.startsWith('D')) return 'D';
  if (p.startsWith('A') || p.startsWith('F')) return 'F';
  return 'M';
}

async function buildProbableLineupForTeam(
  teamId: number,
  season: string,
  fallbackTeamName: string,
  fallbackTeamLogo: string,
  unavailableIds: Set<number>,
  unavailableNormNames: Set<string>,
  force = false
) {
  if (!teamId || teamId <= 0) return null;

  const nowTs = Date.now();
  const baseKey = `${teamId}-${season}`;
  let basePack = !force ? probableTeamBaseCache.get(baseKey)?.data || null : null;

  if (
    basePack &&
    nowTs - (probableTeamBaseCache.get(baseKey)?.ts || 0) > 2 * 3600_000
  ) {
    basePack = null;
  }

  if (!basePack) {
    const [teamFixJson, squadJson] = await Promise.all([
      apiFetchCached(
        `https://v3.football.api-sports.io/fixtures?team=${teamId}&season=${season}`,
        3600,
        force
      ),
      apiFetchCached(
        `https://v3.football.api-sports.io/players/squads?team=${teamId}`,
        43200,
        force
      )
    ]);

    const sqTeam = squadJson?.response?.[0]?.team || {};
    const squadList: any[] = Array.isArray(squadJson?.response?.[0]?.players)
      ? squadJson.response[0].players
      : [];

    const finishedOfficial = (Array.isArray(teamFixJson?.response) ? teamFixJson.response : [])
      .filter((f: any) => {
        const st = String(f?.fixture?.status?.short || '').toUpperCase();
        const lgName = String(f?.league?.name || '');
        return FINISHED_SHORTS.has(st) && !/Friendlies/i.test(lgName);
      })
      .sort(
        (a: any, b: any) =>
          Number(b?.fixture?.timestamp || 0) - Number(a?.fixture?.timestamp || 0)
      )
      .slice(0, 3);

    let foundLineup: any = null;
    for (const cand of finishedOfficial) {
      const candId = Number(cand?.fixture?.id || 0);
      if (!candId) continue;

      let fixObj = clubFinishedLineupCache.get(candId)?.data || null;
      if (!fixObj) {
        const fixJson = await apiFetchCached(
          `https://v3.football.api-sports.io/fixtures?id=${candId}`,
          43200,
          false,
          true
        );
        fixObj = fixJson?.response?.[0] || null;
        if (fixObj) {
          clubFinishedLineupCache.set(candId, { ts: nowTs, data: fixObj });
        }
      }

      const myLn = (Array.isArray(fixObj?.lineups) ? fixObj.lineups : []).find(
        (ln: any) => Number(ln?.team?.id) === teamId
      );
      if (myLn && Array.isArray(myLn.startXI) && myLn.startXI.length >= 11) {
        foundLineup = myLn;
        break;
      }
    }

    const coachId = Number(foundLineup?.coach?.id || 0);
    const coachPhoto =
      String(foundLineup?.coach?.photo || '') ||
      (coachId > 0 ? `https://media.api-sports.io/football/coachs/${coachId}.png` : '');

    basePack = {
      teamId,
      teamName: String(foundLineup?.team?.name || sqTeam?.name || fallbackTeamName || ''),
      teamLogo: String(foundLineup?.team?.logo || sqTeam?.logo || fallbackTeamLogo || ''),
      formation: String(foundLineup?.formation || '4-3-3'),
      coachName: String(foundLineup?.coach?.name || ''),
      coachPhoto,
      rawStartXI: Array.isArray(foundLineup?.startXI) ? foundLineup.startXI : [],
      rawSubs: Array.isArray(foundLineup?.substitutes) ? foundLineup.substitutes : [],
      squadList
    };

    probableTeamBaseCache.set(baseKey, { ts: nowTs, data: basePack });
  }

  const squadPhotoById = new Map<number, string>();
  const squadPosById = new Map<number, 'G' | 'D' | 'M' | 'F'>();
  const squadNumById = new Map<number, any>();

  basePack.squadList.forEach((sp: any) => {
    const pid = Number(sp?.id || 0);
    if (!pid) return;
    if (sp?.photo) squadPhotoById.set(pid, String(sp.photo));
    squadPosById.set(pid, normProbablePos(sp?.position));
    if (sp?.number !== null && sp?.number !== undefined) {
      squadNumById.set(pid, sp.number);
    }
  });

  const isPlayerOut = (pid: number, name: string) =>
    (pid > 0 && unavailableIds.has(pid)) ||
    (Boolean(name) && unavailableNormNames.has(normClubKey(name)));

  const replacementPool: Array<{
    id: number;
    name: string;
    number: any;
    pos: 'G' | 'D' | 'M' | 'F';
    photo: string;
  }> = [];
  const seenPoolIds = new Set<number>();

  basePack.rawSubs.forEach((s: any) => {
    const p = s?.player || {};
    const pid = Number(p.id || 0);
    const nm = String(p.name || '');
    if (!pid || seenPoolIds.has(pid) || isPlayerOut(pid, nm)) return;
    seenPoolIds.add(pid);
    replacementPool.push({
      id: pid,
      name: nm,
      number: p.number ?? squadNumById.get(pid) ?? '',
      pos: normProbablePos(p.pos || squadPosById.get(pid)),
      photo:
        squadPhotoById.get(pid) || `https://media.api-sports.io/football/players/${pid}.png`
    });
  });

  basePack.squadList.forEach((sp: any) => {
    const pid = Number(sp?.id || 0);
    const nm = String(sp?.name || '');
    if (!pid || seenPoolIds.has(pid) || isPlayerOut(pid, nm)) return;
    seenPoolIds.add(pid);
    replacementPool.push({
      id: pid,
      name: nm,
      number: sp?.number ?? '',
      pos: normProbablePos(sp?.position),
      photo:
        String(sp?.photo || '') || `https://media.api-sports.io/football/players/${pid}.png`
    });
  });

  let finalStartXI: any[] = [];

  if (basePack.rawStartXI.length >= 11) {
    const usedIds = new Set<number>();
    basePack.rawStartXI.forEach((entry: any) => {
      const pid = Number(entry?.player?.id || 0);
      const nm = String(entry?.player?.name || '');
      if (pid > 0 && !isPlayerOut(pid, nm)) usedIds.add(pid);
    });

    finalStartXI = basePack.rawStartXI.slice(0, 11).map((entry: any) => {
      const p = entry?.player || {};
      const pid = Number(p.id || 0);
      const nm = String(p.name || '');
      const pos = normProbablePos(p.pos || squadPosById.get(pid));
      const grid = String(p.grid || '');

      if (!isPlayerOut(pid, nm)) {
        return {
          id: pid,
          name: nm,
          shortName: extractPlayerSurname(nm),
          number: p.number ?? squadNumById.get(pid) ?? '',
          pos,
          grid,
          photo:
            squadPhotoById.get(pid) ||
            (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : '')
        };
      }

      const replacement =
        replacementPool.find((c) => !usedIds.has(c.id) && c.pos === pos) ||
        (pos !== 'G'
          ? replacementPool.find((c) => !usedIds.has(c.id) && c.pos !== 'G')
          : null);

      if (replacement) {
        usedIds.add(replacement.id);
        return {
          id: replacement.id,
          name: replacement.name,
          shortName: extractPlayerSurname(replacement.name),
          number: replacement.number ?? '',
          pos,
          grid,
          photo: replacement.photo
        };
      }

      return {
        id: pid,
        name: nm,
        shortName: extractPlayerSurname(nm),
        number: p.number ?? '',
        pos,
        grid,
        photo:
          squadPhotoById.get(pid) ||
          (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : '')
      };
    });
  } else if (replacementPool.length >= 11) {
    const pickByPos = (targetPos: 'G' | 'D' | 'M' | 'F', count: number, picked: Set<number>) => {
      const out: typeof replacementPool = [];
      for (const c of replacementPool) {
        if (out.length >= count) break;
        if (!picked.has(c.id) && c.pos === targetPos) {
          picked.add(c.id);
          out.push(c);
        }
      }
      for (const c of replacementPool) {
        if (out.length >= count) break;
        if (!picked.has(c.id)) {
          picked.add(c.id);
          out.push(c);
        }
      }
      return out;
    };

    const pickedSet = new Set<number>();
    const gk = pickByPos('G', 1, pickedSet);
    const df = pickByPos('D', 4, pickedSet);
    const mf = pickByPos('M', 3, pickedSet);
    const fw = pickByPos('F', 3, pickedSet);

    const rowsWithGrid = [
      ...gk.map((p, i) => ({ ...p, grid: `1:${i + 1}` })),
      ...df.map((p, i) => ({ ...p, grid: `2:${i + 1}` })),
      ...mf.map((p, i) => ({ ...p, grid: `3:${i + 1}` })),
      ...fw.map((p, i) => ({ ...p, grid: `4:${i + 1}` }))
    ];

    finalStartXI = rowsWithGrid.map((p) => ({
      id: p.id,
      name: p.name,
      shortName: extractPlayerSurname(p.name),
      number: p.number ?? '',
      pos: p.pos,
      grid: p.grid,
      photo: p.photo
    }));
  }

  if (finalStartXI.length === 0) return null;

  return {
    teamId: basePack.teamId,
    teamName: basePack.teamName,
    teamLogo: basePack.teamLogo,
    formation: basePack.formation || '4-3-3',
    coachName: basePack.coachName,
    coachPhoto: basePack.coachPhoto,
    startXI: finalStartXI
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const now = Date.now();
  const { isSleepWindow, cycleKey } = getTurkeyClockInfo(now);
  const forceRefresh = searchParams.get('force') === '1';

  // =========================================================================
  // ORTAK SUNUCU & EDGE CDN KOTA KALKANI KÖPRÜLERİ (BOŞ KADRO/İSTATİSTİK KİLİTLEMEZ)
  // =========================================================================
  const proxyFixture = searchParams.get('proxyFixture');
  if (proxyFixture) {
    let cleanId = proxyFixture === 'resolve' ? '' : proxyFixture.replace(/[^0-9]/g, '');

    // Bültende henüz api_match_id bağlanmamışsa günün ortak fikstür önbelleğinden (120 sn) otomatik bul
    if (!cleanId) {
      const isoDate = toIsoDateStr(searchParams.get('resolveDate') || '');
      const hTarget = normClubKey(searchParams.get('home') || '');
      const aTarget = normClubKey(searchParams.get('away') || '');
      if (isoDate && hTarget && aTarget) {
        const dayJson = await apiFetchCached(
          `https://v3.football.api-sports.io/fixtures?date=${isoDate}&timezone=Europe/Istanbul`,
          120,
          false,
          false
        );
        const dayList: any[] = Array.isArray(dayJson?.response) ? dayJson.response : [];
        const found = dayList.find((fx: any) => {
          const ah = normClubKey(fx?.teams?.home?.name || '');
          const aa = normClubKey(fx?.teams?.away?.name || '');
          if (!ah || !aa) return false;
          const hOk = ah === hTarget || ah.includes(hTarget) || hTarget.includes(ah);
          const aOk = aa === aTarget || aa.includes(aTarget) || aTarget.includes(aa);
          return hOk && aOk;
        });
        if (found?.fixture?.id) {
          cleanId = String(found.fixture.id);
        }
      }
    }

    if (!cleanId) return NextResponse.json({ response: [] });

    const hint = String(searchParams.get('status') || '').toUpperCase();
    const url = `https://v3.football.api-sports.io/fixtures?id=${cleanId}&timezone=Europe/Istanbul`;

    const initialTtl = FINISHED_SHORTS.has(hint)
      ? 43200
      : LIVE_SHORTS.has(hint)
      ? 180
      : 90;

    let json = await apiFetchCached(url, initialTtl, forceRefresh, false);
    let fix = json?.response?.[0];

    const memEntry = apiMemoryCache.get(url);
    const firstCheck = computeSmartFixtureTtlSec(fix, now);
    if (
      !forceRefresh &&
      firstCheck.shouldRefetchNow &&
      memEntry &&
      now - memEntry.ts >= 45_000
    ) {
      json = await apiFetchCached(url, 45, true, false);
      fix = json?.response?.[0];
    }

    const { ttlSec: smartTtlSec } = computeSmartFixtureTtlSec(fix, now);
    if (fix) {
      const baseTs = apiMemoryCache.get(url)?.ts || now;
      apiMemoryCache.set(url, {
        ts: baseTs,
        exp: baseTs + smartTtlSec * 1000,
        data: json
      });
    }

    return NextResponse.json(
      { ...json, remainingQuota: cachedQuota },
      {
        headers: {
          'Cache-Control': `public, max-age=0, s-maxage=${smartTtlSec}, stale-while-revalidate=15`
        }
      }
    );
  }

  const proxyProbable = searchParams.get('proxyProbable');
  if (proxyProbable) {
    let cleanId = (searchParams.get('fixture') || '').replace(/[^0-9]/g, '');

    if (!cleanId) {
      const isoDate = toIsoDateStr(searchParams.get('resolveDate') || '');
      const hTarget = normClubKey(searchParams.get('home') || '');
      const aTarget = normClubKey(searchParams.get('away') || '');
      if (isoDate && hTarget && aTarget) {
        const dayJson = await apiFetchCached(
          `https://v3.football.api-sports.io/fixtures?date=${isoDate}&timezone=Europe/Istanbul`,
          180,
          false,
          false
        );
        const dayList: any[] = Array.isArray(dayJson?.response) ? dayJson.response : [];
        const found = dayList.find((fx: any) => {
          const ah = normClubKey(fx?.teams?.home?.name || '');
          const aa = normClubKey(fx?.teams?.away?.name || '');
          if (!ah || !aa) return false;
          const hOk = ah === hTarget || ah.includes(hTarget) || hTarget.includes(ah);
          const aOk = aa === aTarget || aa.includes(aTarget) || aTarget.includes(aa);
          return hOk && aOk;
        });
        if (found?.fixture?.id) {
          cleanId = String(found.fixture.id);
        }
      }
    }

    let fixObj: any = null;
    if (cleanId) {
      const fixJson = await apiFetchCached(
        `https://v3.football.api-sports.io/fixtures?id=${cleanId}&timezone=Europe/Istanbul`,
        120,
        forceRefresh,
        false
      );
      fixObj = fixJson?.response?.[0] || null;
    }

    const injJson = cleanId
      ? await apiFetchCached(
          `https://v3.football.api-sports.io/injuries?fixture=${cleanId}`,
          3600,
          forceRefresh
        )
      : { response: [] };

    const rawInjList: any[] = Array.isArray(injJson?.response) ? injJson.response : [];
    const seenInjKeys = new Set<string>();
    const dedupInjuries = rawInjList.filter((inj: any) => {
      const pid = Number(inj?.player?.id || 0);
      const tid = Number(inj?.team?.id || 0);
      const key = `${tid}:${pid || normClubKey(inj?.player?.name || '')}`;
      if (seenInjKeys.has(key)) return false;
      seenInjKeys.add(key);
      return true;
    });

    const hasOfficialLineups =
      Array.isArray(fixObj?.lineups) &&
      fixObj.lineups.length >= 2 &&
      Array.isArray(fixObj.lineups[0]?.startXI) &&
      fixObj.lineups[0].startXI.length >= 11;

    if (hasOfficialLineups) {
      return NextResponse.json({
        isOfficial: true,
        officialFixture: fixObj,
        injuries: dedupInjuries,
        remainingQuota: cachedQuota
      });
    }

    const homeId = Number(
      fixObj?.teams?.home?.id || (searchParams.get('homeId') || '').replace(/[^0-9]/g, '') || 0
    );
    const awayId = Number(
      fixObj?.teams?.away?.id || (searchParams.get('awayId') || '').replace(/[^0-9]/g, '') || 0
    );
    const effSeason = String(
      fixObj?.league?.season || (searchParams.get('season') || '2026').replace(/[^0-9]/g, '') || '2026'
    );

    const homeOutIds = new Set<number>();
    const homeOutNames = new Set<string>();
    const awayOutIds = new Set<number>();
    const awayOutNames = new Set<string>();

    dedupInjuries.forEach((inj: any) => {
      const isQuestionable = String(inj?.player?.type || '')
        .toLowerCase()
        .includes('questionable');
      if (isQuestionable) return;

      const pid = Number(inj?.player?.id || 0);
      const pNorm = normClubKey(inj?.player?.name || '');
      const tid = Number(inj?.team?.id || 0);

      if (homeId > 0 && tid === homeId) {
        if (pid > 0) homeOutIds.add(pid);
        if (pNorm) homeOutNames.add(pNorm);
      } else if (awayId > 0 && tid === awayId) {
        if (pid > 0) awayOutIds.add(pid);
        if (pNorm) awayOutNames.add(pNorm);
      }
    });

    const [probHome, probAway] = await Promise.all([
      buildProbableLineupForTeam(
        homeId,
        effSeason,
        fixObj?.teams?.home?.name || searchParams.get('home') || '',
        fixObj?.teams?.home?.logo || '',
        homeOutIds,
        homeOutNames,
        forceRefresh
      ),
      buildProbableLineupForTeam(
        awayId,
        effSeason,
        fixObj?.teams?.away?.name || searchParams.get('away') || '',
        fixObj?.teams?.away?.logo || '',
        awayOutIds,
        awayOutNames,
        forceRefresh
      )
    ]);

    const probableLineups = [
      ...(probHome ? [{ ...probHome, isAway: false }] : []),
      ...(probAway ? [{ ...probAway, isAway: true }] : [])
    ];

    return NextResponse.json(
      {
        isOfficial: false,
        fixtureId: Number(cleanId || 0),
        probableLineups,
        injuries: dedupInjuries,
        remainingQuota: cachedQuota
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=60'
        }
      }
    );
  }

  const proxyInjuries = searchParams.get('proxyInjuries');
  if (proxyInjuries) {
    const cleanId = proxyInjuries.replace(/[^0-9]/g, '');
    if (!cleanId) return NextResponse.json({ response: [] });
    const json = await apiFetchCached(
      `https://v3.football.api-sports.io/injuries?fixture=${cleanId}`,
      3600,
      forceRefresh
    );
    return NextResponse.json(json, {
      headers: { 'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=600' }
    });
  }

  const proxyPred = searchParams.get('proxyPred');
  if (proxyPred) {
    const cleanId = proxyPred.replace(/[^0-9]/g, '');
    if (!cleanId) return NextResponse.json({ response: [] });
    const json = await apiFetchCached(
      `https://v3.football.api-sports.io/predictions?fixture=${cleanId}`,
      7200,
      forceRefresh
    );
    return NextResponse.json(json, {
      headers: { 'Cache-Control': 'public, max-age=0, s-maxage=7200, stale-while-revalidate=600' }
    });
  }

  const proxyOdds = searchParams.get('proxyOdds');
  if (proxyOdds) {
    const cleanId = proxyOdds.replace(/[^0-9]/g, '');
    if (!cleanId) return NextResponse.json({ response: [] });
    const json = await apiFetchCached(
      `https://v3.football.api-sports.io/odds?fixture=${cleanId}`,
      3600,
      forceRefresh
    );
    return NextResponse.json(json, {
      headers: { 'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=600' }
    });
  }

  const proxyH2h = searchParams.get('proxyH2h');
  if (proxyH2h) {
    const parts = proxyH2h
      .split('-')
      .map((x) => x.replace(/[^0-9]/g, ''))
      .filter(Boolean);
    if (parts.length !== 2) return NextResponse.json({ response: [] });
    const sortedPair = [Number(parts[0]), Number(parts[1])].sort((a, b) => a - b).join('-');
    const json = await apiFetchCached(
      `https://v3.football.api-sports.io/fixtures/headtohead?h2h=${sortedPair}`,
      43200,
      forceRefresh
    );
    return NextResponse.json(json, {
      headers: { 'Cache-Control': 'public, max-age=0, s-maxage=43200, stale-while-revalidate=3600' }
    });
  }

  const clubOverviewId = searchParams.get('clubOverviewId');
  if (clubOverviewId) {
    return handleClubOverviewRequest(
      clubOverviewId,
      searchParams.get('league') || '203',
      searchParams.get('season') || '2026',
      forceRefresh
    );
  }

  const proxyLogo = searchParams.get('proxyLogo');
  if (proxyLogo && /^https?:\/\//i.test(proxyLogo)) {
    try {
      const imgRes = await fetch(proxyLogo, { cache: 'no-store' });
      if (!imgRes.ok) {
        return NextResponse.json({ error: 'Görsel alınamadı' }, { status: 400 });
      }
      const ct = imgRes.headers.get('content-type') || 'image/png';
      const buf = Buffer.from(await imgRes.arrayBuffer());
      return NextResponse.json({ dataUrl: `data:${ct};base64,${buf.toString('base64')}` });
    } catch (e: any) {
      return NextResponse.json({ error: e?.message || 'Görsel köprü hatası' }, { status: 500 });
    }
  }

  const fixtureId = searchParams.get('fixtureId');
  const hintStatus = String(searchParams.get('status') || '').toUpperCase();
  const squadTeamId = searchParams.get('squadTeamId');
  const mode = searchParams.get('mode') || 'season';

  if (squadTeamId) {
    const cleanTeamId = squadTeamId.replace(/[^0-9]/g, '');
    if (!cleanTeamId) {
      return NextResponse.json({ error: 'Geçersiz takım ID' }, { status: 400 });
    }

    try {
      const json = await apiFetchCached(
        `https://v3.football.api-sports.io/players/squads?team=${cleanTeamId}`,
        86400,
        forceRefresh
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

      return NextResponse.json({
        teamId: Number(cleanTeamId),
        teamName: sqObj?.team?.name || '',
        teamLogo: sqObj?.team?.logo || '',
        players,
        cycleKey,
        remainingQuota: cachedQuota
      });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'Kadro alınamadı' }, { status: 500 });
    }
  }

  if (fixtureId) {
    const cleanFixId = fixtureId.replace(/[^0-9]/g, '');
    const fixUrl = `https://v3.football.api-sports.io/fixtures?id=${cleanFixId}&timezone=Europe/Istanbul`;
    const initialTtlSec = FINISHED_SHORTS.has(hintStatus)
      ? 43200
      : LIVE_SHORTS.has(hintStatus)
      ? 180
      : 90;

    try {
      let json = await apiFetchCached(fixUrl, initialTtlSec, forceRefresh, false);
      let item = json?.response?.[0];

      const memEntry = apiMemoryCache.get(fixUrl);
      const firstCheck = computeSmartFixtureTtlSec(item, now);
      if (
        !forceRefresh &&
        firstCheck.shouldRefetchNow &&
        memEntry &&
        now - memEntry.ts >= 45_000
      ) {
        json = await apiFetchCached(fixUrl, 45, true, false);
        item = json?.response?.[0];
      }

      if (!item) {
        return NextResponse.json({ error: 'Maç detayı bulunamadı.' }, { status: 404 });
      }

      const { ttlSec: smartTtlSec } = computeSmartFixtureTtlSec(item, now);
      const baseTs = apiMemoryCache.get(fixUrl)?.ts || now;
      apiMemoryCache.set(fixUrl, {
        ts: baseTs,
        exp: baseTs + smartTtlSec * 1000,
        data: json
      });

      const stShort = String(item.fixture?.status?.short || 'NS');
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

      return NextResponse.json(
        {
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
                grid: p.player?.grid || '',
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
          topPerformers: matchStarPlayers.slice(0, 10),
          remainingQuota: cachedQuota
        },
        {
          headers: {
            'Cache-Control': `public, max-age=0, s-maxage=${smartTtlSec}, stale-while-revalidate=15`
          }
        }
      );
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'Maç detayı alınamadı' }, { status: 500 });
    }
  }

  const rawLeague = (searchParams.get('league') || '203').replace(/[^0-9]/g, '');
  const leagueId = rawLeague || '203';
  const requestedSeason = (searchParams.get('season') || '2026').replace(/[^0-9]/g, '') || '2026';
  let season = leagueResolvedSeasonCache.get(leagueId) || requestedSeason;

  if (mode === 'players') {
    const statsTtl = isSleepWindow ? 39600 : 3600;
    try {
      const [scorersJson, assistsJson] = await Promise.all([
        apiFetchCached(
          `https://v3.football.api-sports.io/players/topscorers?league=${leagueId}&season=${season}`,
          statsTtl,
          forceRefresh
        ),
        apiFetchCached(
          `https://v3.football.api-sports.io/players/topassists?league=${leagueId}&season=${season}`,
          statsTtl,
          forceRefresh
        )
      ]);

      const topScorers = (scorersJson?.response || []).map(mapPlayerStatRow);
      const topAssists = (assistsJson?.response || []).map(mapPlayerStatRow);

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

      return NextResponse.json({
        playerStats: {
          topScorers,
          topAssists,
          topContributions
        },
        cycleKey,
        remainingQuota: cachedQuota
      });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'Krallık verisi alınamadı' }, { status: 500 });
    }
  }

  if (mode === 'cards') {
    const cardsTtl = isSleepWindow ? 39600 : 7200;
    try {
      const [yellowJson, redJson] = await Promise.all([
        apiFetchCached(
          `https://v3.football.api-sports.io/players/topyellowcards?league=${leagueId}&season=${season}`,
          cardsTtl,
          forceRefresh
        ),
        apiFetchCached(
          `https://v3.football.api-sports.io/players/topredcards?league=${leagueId}&season=${season}`,
          cardsTtl,
          forceRefresh
        )
      ]);

      return NextResponse.json({
        topYellowCards: (yellowJson?.response || []).map(mapPlayerStatRow),
        topRedCards: (redJson?.response || []).map(mapPlayerStatRow),
        remainingQuota: cachedQuota
      });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'Kart verisi alınamadı' }, { status: 500 });
    }
  }

  const bundleCacheKey = `${leagueId}-${season}`;
  if (!forceRefresh) {
    const cachedLeague = leagueBundleCache.get(bundleCacheKey);
    if (cachedLeague && cachedLeague.exp > now) {
      return NextResponse.json({
        ...cachedLeague.payload,
        cached: true,
        remainingQuota: cachedQuota
      });
    }
  }

  const baseFetchTtl = isSleepWindow ? 39600 : 55;

  try {
    let [standingsJson, fixturesJson] = await Promise.all([
      apiFetchCached(
        `https://v3.football.api-sports.io/standings?league=${leagueId}&season=${season}`,
        baseFetchTtl,
        forceRefresh
      ),
      apiFetchCached(
        `https://v3.football.api-sports.io/fixtures?league=${leagueId}&season=${season}`,
        baseFetchTtl,
        forceRefresh
      )
    ]);

    if (
      (standingsJson?.response?.length || 0) === 0 &&
      (fixturesJson?.response?.length || 0) === 0
    ) {
      const altSeason = await resolveFallbackLeagueSeason(leagueId, season);
      if (altSeason && altSeason !== season) {
        season = altSeason;
        [standingsJson, fixturesJson] = await Promise.all([
          apiFetchCached(
            `https://v3.football.api-sports.io/standings?league=${leagueId}&season=${season}`,
            baseFetchTtl,
            forceRefresh
          ),
          apiFetchCached(
            `https://v3.football.api-sports.io/fixtures?league=${leagueId}&season=${season}`,
            baseFetchTtl,
            forceRefresh
          )
        ]);
      }
    }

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
      goalsDiff: row.goalsDiff ?? 0,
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
        baseD: row.away?.draw ?? 0,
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
    let hasMatchToday = false;

    const rawFixtures = (fixturesJson?.response || []).map((f: any) => {
      const stShort = String(f.fixture?.status?.short || 'NS');
      const kickMs = f.fixture?.timestamp
        ? f.fixture.timestamp * 1000
        : Date.parse(f.fixture?.date || '') || 0;

      if (kickMs > 0 && Math.abs(now - kickMs) <= 14 * 3600_000) {
        hasMatchToday = true;
      }

      if (
        LIVE_SHORTS.has(stShort) ||
        (kickMs > 0 && now >= kickMs - 10 * 60_000 && now <= kickMs + 2.75 * 3600_000)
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

    projectFinishedMatchesIntoStandings(standingsGroups, rawFixtures, now);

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

    const responsePayload = {
      leagueId,
      leagueName: leagueObj?.name || firstFixLeague?.name || 'Lig',
      country: leagueObj?.country || firstFixLeague?.country || '',
      leagueLogo: leagueObj?.logo || firstFixLeague?.logo || '',
      season,
      cycleKey,
      isSleepWindow,
      rounds,
      currentRoundKey,
      hasLiveMatch: hasActiveOrImminentMatch,
      updatedAt: new Date().toISOString(),
      standingsGroups,
      table: standingsGroups[0]?.rows || [],
      fixtures: rawFixtures
    };

    const dynamicTtlMs = isSleepWindow
      ? 11 * 3600_000
      : hasActiveOrImminentMatch
      ? 60_000
      : hasMatchToday
      ? 10 * 60_000
      : 45 * 60_000;

    leagueBundleCache.set(bundleCacheKey, {
      exp: now + dynamicTtlMs,
      payload: responsePayload
    });

    return NextResponse.json({
      ...responsePayload,
      remainingQuota: cachedQuota
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Sezon verisi alınamadı' }, { status: 500 });
  }
}