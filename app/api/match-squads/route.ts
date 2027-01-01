import { NextResponse } from "next/server";

const API_HOST = "https://v3.football.api-sports.io";

// Projendeki mevcut değişken adına göre otomatik okur
const API_KEY =
  process.env.API_SPORTS_KEY ||
  process.env.FOOTBALL_API_KEY ||
  process.env.NEXT_PUBLIC_API_SPORTS_KEY ||
  "";

// Basit bellek içi önbellek (54 yarışmacı tıkladığında tek istek atması için)
const memoryCache = new Map<string, { expires: number; data: any }>();

async function apiSportsFetch(endpoint: string, ttlSeconds: number) {
  const cached = memoryCache.get(endpoint);
  if (cached && cached.expires > Date.now()) {
    return cached.data;
  }

  const res = await fetch(`${API_HOST}${endpoint}`, {
    headers: { "x-apisports-key": API_KEY },
    cache: "no-store",
  });

  if (!res.ok) return [];
  const json = await res.json();
  const data = json?.response ?? [];

  memoryCache.set(endpoint, {
    expires: Date.now() + ttlSeconds * 1000,
    data,
  });

  return data;
}

function translateReason(reason?: string, type?: string): {
  label: string;
  category: "injury" | "suspended" | "doubtful";
} {
  const r = (reason || "").toLowerCase();
  const t = (type || "").toLowerCase();

  if (r.includes("red card")) return { label: "Kırmızı Kart Cezalısı", category: "suspended" };
  if (r.includes("yellow card")) return { label: "Sarı Kart Cezalısı", category: "suspended" };
  if (r.includes("suspended") || r.includes("suspension"))
    return { label: "Cezalı", category: "suspended" };

  const isDoubtful = t.includes("questionable") || r.includes("doubtful");

  let trReason = reason || "Belirtilmedi";
  if (r.includes("knee")) trReason = "Diz Sakatlığı";
  else if (r.includes("hamstring")) trReason = "Arka Adale Sakatlığı";
  else if (r.includes("ankle")) trReason = "Ayak Bileği Sakatlığı";
  else if (r.includes("muscle") || r.includes("muscular")) trReason = "Kas Sakatlığı";
  else if (r.includes("groin")) trReason = "Kasık Sakatlığı";
  else if (r.includes("calf")) trReason = "Baldır Sakatlığı";
  else if (r.includes("thigh")) trReason = "Uyluk Sakatlığı";
  else if (r.includes("back")) trReason = "Bel / Sırt Sakatlığı";
  else if (r.includes("shoulder")) trReason = "Omuz Sakatlığı";
  else if (r.includes("foot")) trReason = "Ayak Sakatlığı";
  else if (r.includes("achilles")) trReason = "Aşil Tendonu Sakatlığı";
  else if (r.includes("illness") || r.includes("virus")) trReason = "Hastalık";
  else if (r.includes("knock")) trReason = "Darbe / Ağrı";
  else if (r.includes("inactive") || r.includes("unfit")) trReason = "Maç Eksiği / Hazır Değil";
  else if (r.includes("national") || r.includes("international")) trReason = "Milli Takımda";
  else if (r.includes("injury")) trReason = "Sakat";

  return {
    label: isDoubtful ? `${trReason} (Şüpheli)` : trReason,
    category: isDoubtful ? "doubtful" : "injury",
  };
}

async function getLastFinishedLineup(teamId: number) {
  // Son biten resmi maçı bul (1 saat önbellek)
  const lastFixtures = await apiSportsFetch(`/fixtures?team=${teamId}&last=1&status=FT`, 3600);
  const lastMatch = lastFixtures?.[0];
  const lastFixtureId = lastMatch?.fixture?.id;
  if (!lastFixtureId) return null;

  // O maçın kadrosunu çek (24 saat önbellek)
  const lineups = await apiSportsFetch(`/fixtures/lineups?fixture=${lastFixtureId}`, 86400);
  const found = lineups?.find((item: any) => Number(item?.team?.id) === Number(teamId));
  if (!found) return null;

  const opponent =
    Number(lastMatch.teams?.home?.id) === Number(teamId)
      ? lastMatch.teams?.away?.name
      : lastMatch.teams?.home?.name;

  return {
    ...found,
    isOfficial: false,
    lastMatchInfo: opponent
      ? `Son maç: ${opponent} (${(lastMatch.fixture?.date || "").slice(0, 10)})`
      : "Son resmi maç kadrosu",
  };
}

export async function GET(req: Request) {
  if (!API_KEY) {
    return NextResponse.json(
      { error: "API_SPORTS_KEY ortam değişkeni tanımlı değil." },
      { status: 500 }
    );
  }

  const { searchParams } = new URL(req.url);
  const fixtureId = searchParams.get("fixtureId");
  let homeId = Number(searchParams.get("homeId") || 0);
  let awayId = Number(searchParams.get("awayId") || 0);
  let homeTeamMeta: any = null;
  let awayTeamMeta: any = null;

  if (!fixtureId) {
    return NextResponse.json({ error: "fixtureId gerekli." }, { status: 400 });
  }

  // Eğer homeId veya awayId gönderilmediyse doğrudan maçtan bul
  if (!homeId || !awayId) {
    const fixtureData = await apiSportsFetch(`/fixtures?id=${fixtureId}`, 1800);
    const match = fixtureData?.[0];
    if (!match) {
      return NextResponse.json({ error: "Maç bulunamadı." }, { status: 404 });
    }
    homeId = match.teams?.home?.id;
    awayId = match.teams?.away?.id;
    homeTeamMeta = match.teams?.home;
    awayTeamMeta = match.teams?.away;
  }

  // Kadrolar (5 dk), Sakat/Cezalılar (30 dk), Tam Kadrolar (24 saat) paralel çekilir
  const [officialLineups, rawInjuries, homeSquadRes, awaySquadRes] = await Promise.all([
    apiSportsFetch(`/fixtures/lineups?fixture=${fixtureId}`, 300),
    apiSportsFetch(`/injuries?fixture=${fixtureId}`, 1800),
    apiSportsFetch(`/players/squads?team=${homeId}`, 86400),
    apiSportsFetch(`/players/squads?team=${awayId}`, 86400),
  ]);

  let homeLineup = officialLineups?.find((l: any) => Number(l?.team?.id) === homeId) || null;
  let awayLineup = officialLineups?.find((l: any) => Number(l?.team?.id) === awayId) || null;

  if (homeLineup) {
    homeLineup = { ...homeLineup, isOfficial: true, lastMatchInfo: "Resmi Maç Kadrosu" };
  } else {
    homeLineup = await getLastFinishedLineup(homeId);
  }

  if (awayLineup) {
    awayLineup = { ...awayLineup, isOfficial: true, lastMatchInfo: "Resmi Maç Kadrosu" };
  } else {
    awayLineup = await getLastFinishedLineup(awayId);
  }

  // Sakat ve cezalıları tekilleştirip Türkçeleştir
  const seenPlayers = new Set<string>();
  const formattedInjuries = (rawInjuries || [])
    .filter((item: any) => {
      const key = `${item?.team?.id}-${item?.player?.id}`;
      if (!item?.player?.id || seenPlayers.has(key)) return false;
      seenPlayers.add(key);
      return true;
    })
    .map((item: any) => {
      const tr = translateReason(item?.player?.reason, item?.player?.type);
      return {
        playerId: item.player.id,
        name: item.player.name,
        photo: item.player.photo,
        teamId: Number(item.team?.id),
        reasonLabel: tr.label,
        category: tr.category,
      };
    });

  const homeInjuries = formattedInjuries.filter((i: any) => i.teamId === homeId);
  const awayInjuries = formattedInjuries.filter((i: any) => i.teamId === awayId);

  // Tam kadro oyuncularının yanına sakat/cezalı durumunu işle
  const injuryByPlayerId = new Map<number, any>();
  formattedInjuries.forEach((inj: any) => injuryByPlayerId.set(Number(inj.playerId), inj));

  const mapSquad = (squadArr: any[]) =>
    (squadArr?.[0]?.players || []).map((p: any) => {
      const absence = injuryByPlayerId.get(Number(p.id));
      return {
        id: p.id,
        name: p.name,
        age: p.age,
        number: p.number,
        position: p.position, // Goalkeeper, Defender, Midfielder, Attacker
        photo: p.photo,
        absence: absence ? { label: absence.reasonLabel, category: absence.category } : null,
      };
    });

  return NextResponse.json({
    teams: {
      home: homeTeamMeta || homeSquadRes?.[0]?.team || homeLineup?.team || { id: homeId, name: "Ev Sahibi" },
      away: awayTeamMeta || awaySquadRes?.[0]?.team || awayLineup?.team || { id: awayId, name: "Deplasman" },
    },
    lineups: {
      home: homeLineup,
      away: awayLineup,
    },
    injuries: {
      home: homeInjuries,
      away: awayInjuries,
    },
    squads: {
      home: mapSquad(homeSquadRes),
      away: mapSquad(awaySquadRes),
    },
  });
}