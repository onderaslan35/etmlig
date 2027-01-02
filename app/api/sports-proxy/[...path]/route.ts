import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const API_HOST = 'https://v3.football.api-sports.io';
const API_KEY =
  process.env.API_SPORTS_KEY ||
  process.env.FOOTBALL_API_KEY ||
  process.env.NEXT_PUBLIC_API_SPORTS_KEY ||
  '';

const memoryCache = new Map<
  string,
  { expires: number; payload: any; remainingQuota: string | null }
>();
let lastKnownQuota: string | null = null;

function resolveTtlSeconds(subPath: string, search: string): number {
  if (subPath.includes('topscorers') || subPath.includes('topassists')) {
    return 21600; // Gol ve asist krallığı: 6 saat RAM önbelleği
  }
  if (search.includes('live=all')) {
    return 25; // Canlı skor taraması: 25 sn ortak RAM önbelleği
  }
  if (search.includes('ids=')) {
    return 600; // Bitmiş maç olay paketi: 10 dk RAM önbelleği
  }
  if (search.includes('date=')) {
    return 120; // Günlük fikstür eşleştirme: 2 dk RAM önbelleği
  }
  return 60;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  if (!API_KEY) {
    return NextResponse.json(
      { error: 'API_SPORTS_KEY tanimli degil', response: [] },
      { status: 500 }
    );
  }

  const { path } = await context.params;
  const subPath = Array.isArray(path) ? path.join('/') : '';
  const urlObj = new URL(req.url);
  const cacheKey = `/${subPath}${urlObj.search}`;
  const now = Date.now();

  const cached = memoryCache.get(cacheKey);
  if (cached && cached.expires > now) {
    const headers: Record<string, string> = { 'x-etml-cache': 'HIT' };
    const quota = cached.remainingQuota || lastKnownQuota;
    if (quota !== null) {
      headers['x-ratelimit-requests-remaining'] = quota;
    }
    return NextResponse.json(cached.payload, { headers });
  }

  try {
    const upstreamRes = await fetch(`${API_HOST}${cacheKey}`, {
      headers: { 'x-apisports-key': API_KEY },
      cache: 'no-store'
    });

    const rem = upstreamRes.headers.get('x-ratelimit-requests-remaining');
    if (rem !== null) {
      lastKnownQuota = rem;
    }

    if (!upstreamRes.ok) {
      return NextResponse.json({ response: [] }, { status: upstreamRes.status });
    }

    const payload = await upstreamRes.json();
    const ttlSec = resolveTtlSeconds(subPath, urlObj.search);

    if (memoryCache.size > 400) {
      for (const [k, v] of memoryCache.entries()) {
        if (v.expires <= now) memoryCache.delete(k);
      }
    }

    memoryCache.set(cacheKey, {
      expires: now + ttlSec * 1000,
      payload,
      remainingQuota: rem
    });

    const headers: Record<string, string> = { 'x-etml-cache': 'MISS' };
    if (rem !== null || lastKnownQuota !== null) {
      headers['x-ratelimit-requests-remaining'] = (rem ?? lastKnownQuota)!;
    }

    return NextResponse.json(payload, { headers });
  } catch {
    return NextResponse.json({ response: [] }, { status: 502 });
  }
}