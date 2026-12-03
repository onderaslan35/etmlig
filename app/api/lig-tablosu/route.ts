import { NextRequest, NextResponse } from 'next/server';

export const revalidate = 900; // 15 dakika sunucu önbelleği (0 gereksiz API isteği)

const API_KEY = process.env.API_FOOTBALL_KEY || '933e5ccc09194d0db30171e2bca20ca9';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const leagueId = searchParams.get('league') || '203'; // 203 = Trendyol Süper Lig
  const season = searchParams.get('season') || '2026';

  try {
    const [standingsRes, fixturesRes] = await Promise.all([
      fetch(`https://v3.football.api-sports.io/standings?league=${leagueId}&season=${season}`, {
        headers: {
          'x-apisports-key': API_KEY,
          'x-rapidapi-host': 'v3.football.api-sports.io'
        },
        next: { revalidate: 900 }
      }),
      fetch(
        `https://v3.football.api-sports.io/fixtures?league=${leagueId}&season=${season}&last=10`,
        {
          headers: {
            'x-apisports-key': API_KEY,
            'x-rapidapi-host': 'v3.football.api-sports.io'
          },
          next: { revalidate: 900 }
        }
      )
    ]);

    const standingsJson = await standingsRes.json();
    const fixturesJson = await fixturesRes.json();

    if (standingsJson?.errors && Object.keys(standingsJson.errors).length > 0) {
      return NextResponse.json({ error: JSON.stringify(standingsJson.errors) }, { status: 400 });
    }

    const leagueObj = standingsJson?.response?.[0]?.league || null;
    const rawStandings = leagueObj?.standings?.[0] || [];

    const table = rawStandings.map((row: any) => ({
      rank: row.rank,
      teamId: row.team?.id,
      teamName: row.team?.name,
      teamLogo: row.team?.logo,
      played: row.all?.played ?? 0,
      win: row.all?.win ?? 0,
      draw: row.all?.draw ?? 0,
      lose: row.all?.lose ?? 0,
      goalsFor: row.all?.goals?.for ?? 0,
      goalsAgainst: row.all?.goals?.against ?? 0,
      goalDiff: row.goalsDiff ?? 0,
      points: row.points ?? 0,
      form: row.form || ''
    }));

    const recentMatches = (fixturesJson?.response || []).map((f: any) => ({
      id: f.fixture?.id,
      date: f.fixture?.date,
      statusShort: f.fixture?.status?.short || 'FT',
      homeName: f.teams?.home?.name,
      homeLogo: f.teams?.home?.logo,
      homeGoals: f.goals?.home ?? '-',
      awayName: f.teams?.away?.name,
      awayLogo: f.teams?.away?.logo,
      awayGoals: f.goals?.away ?? '-'
    }));

    return NextResponse.json({
      leagueName: leagueObj?.name || 'Süper Lig',
      leagueLogo: leagueObj?.logo || '',
      season,
      table,
      recentMatches
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Veri alınamadı' }, { status: 500 });
  }
}