import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const revalidate = 0;
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// KİLİT: false olduğu sürece arka planda hiçbir otomatik sorgu API kontörü harcayamaz.
// Sadece Admin ve Canlı ekrandaki manuel "ULTRA ATEŞLE / BUGÜNÜ ÇEK" butonları kontör kullanır.
const OTONOM_RADAR_AKTIF = false;

const API_KEY = '933e5ccc09194d0db30171e2bca20ca9';
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

const teamDict: Record<string, string> = {
  'TÜRKİYE': 'Turkey', 'ALMANYA': 'Germany', 'İNGİLTERE': 'England',
  'FRANSA': 'France', 'İSPANYA': 'Spain', 'İTALYA': 'Italy',
  'GÜRCİSTAN': 'Georgia', 'KUZEY İRLANDA': 'Northern Ireland', 'HOLLANDA': 'Netherlands',
  'BELÇİKA': 'Belgium', 'İSVEÇ': 'Sweden', 'UKRAYNA': 'Ukraine',
  'POLONYA': 'Poland', 'MACARİSTAN': 'Hungary', 'GALLER': 'Wales',
  'İZLANDA': 'Iceland', 'KARADAĞ': 'Montenegro', 'ÇEKYA': 'Czech Republic',
  'HIRVATİSTAN': 'Croatia', 'İSVİÇRE': 'Switzerland', 'DANİMARKA': 'Denmark',
  'SIRBİSTAN': 'Serbia', 'PORTEKİZ': 'Portugal', 'İSKOÇYA': 'Scotland',
  'ANDORRA': 'Andorra', 'MALTA': 'Malta', 'NORVEÇ': 'Norway', 'KOSOVA': 'Kosovo',
  'İRLANDA': 'Republic of Ireland', 'LİHTENŞTAYN': 'Liechtenstein', 'LİTVANYA': 'Lithuania',
  'BOSNA-HERSEK': 'Bosnia & Herzegovina', 'ROMANYA': 'Romania', 'KIBRIS': 'Cyprus',
  'SLOVENYA': 'Slovenia', 'SAN MARİNO': 'San Marino', 'FİNLANDİYA': 'Finland',
  'FAROE ADALARI': 'Faroe Islands', 'KAZAKİSTAN': 'Kazakhstan', 'BULGARİSTAN': 'Bulgaria',
  'AVUSTURYA': 'Austria', 'LETONYA': 'Latvia', 'CEBELİTARIK': 'Gibraltar',
  'LÜKSEMBURG': 'Luxembourg', 'ESTONYA': 'Estonia', 'KUZEY MAKEDONYA': 'North Macedonia',
  'ARNAVUTLUK': 'Albania', 'BELARUS': 'Belarus', 'SLOVAKYA': 'Slovakia', 'MOLDOVA': 'Moldova'
};

function normCompare(s: string): string {
  return String(s || '')
    .trim()
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C')
    .replace(/[^A-Z0-9]/g, '');
}

function parseTurkeyKickoffMs(dateStr: string, timeStr: string): number {
  const dParts = String(dateStr || '').trim().split('.');
  const tParts = String(timeStr || '20:00').trim().split(':');
  if (dParts.length !== 3) return 0;
  const day = parseInt(dParts[0], 10);
  const month = parseInt(dParts[1], 10);
  const year = parseInt(dParts[2], 10);
  const hour = parseInt(tParts[0] || '20', 10);
  const minute = parseInt(tParts[1] || '0', 10);
  if (isNaN(day) || isNaN(month) || isNaN(year)) return 0;
  return Date.UTC(year, month - 1, day, hour - 3, minute, 0);
}

export async function GET() {
  if (!OTONOM_RADAR_AKTIF) {
    return NextResponse.json({
      message: 'Otonom radar kapali (Manuel Mod aktif). Sifir API kontoru harcandi.',
      quotaSaved: true
    });
  }

  const nowUTC = new Date();
  const nowMs = nowUTC.getTime();
  const todayTurkey = new Date(nowMs + 3 * 60 * 60 * 1000);
  const trHour = todayTurkey.getUTCHours();

  // Gece 03:00 - 11:00 arası yeni gün kotasını korumak için uyku kalkanı
  if (trHour >= 3 && trHour < 11) {
    return NextResponse.json({ message: 'Gece koruma kalkani aktif (03:00-11:00), kota korundu.' });
  }

  const d = String(todayTurkey.getUTCDate()).padStart(2, '0');
  const m = String(todayTurkey.getUTCMonth() + 1).padStart(2, '0');
  const y = todayTurkey.getUTCFullYear();
  const todayStr = `${d}.${m}.${y}`;
  const apiDateStr = `${y}-${m}-${d}`;

  const hh = String(trHour).padStart(2, '0');
  const mm = String(todayTurkey.getUTCMinutes()).padStart(2, '0');
  const ss = String(todayTurkey.getUTCSeconds()).padStart(2, '0');
  const timeString = `${hh}:${mm}:${ss}`;

  const { data: dayBulten } = await supabase
    .from('matches_bulletin')
    .select('match_index, week_num, match_date, match_time, category, home_team, away_team, api_match_id')
    .eq('match_date', todayStr);

  if (!dayBulten || dayBulten.length === 0) {
    return NextResponse.json({ message: 'Bugun bultende mac yok, kota korundu.' });
  }

  const candidateMatches = dayBulten.filter((bm: any) => {
    const kMs = parseTurkeyKickoffMs(bm.match_date, bm.match_time);
    if (!kMs) return false;
    return nowMs >= kMs - 5 * 60 * 1000 && nowMs <= kMs + 3 * 60 * 60 * 1000;
  });

  if (candidateMatches.length === 0) {
    return NextResponse.json({ message: 'Aktif pencerede mac yok, kota korundu.' });
  }

  const candidateIds = candidateMatches.map((bm: any) => bm.week_num * 100 + bm.match_index);
  const { data: existingLive } = await supabase
    .from('live_matches')
    .select('id, api_match_id, status, home_score, away_score, elapsed, updated_at, updated_by')
    .in('id', candidateIds);

  // 15 dakikalık bekleme kilidi
  const recentlyPolled = (existingLive || []).some((l: any) => {
    if (l.updated_by !== 'OTONOM_RADAR' || !l.updated_at) return false;
    const parts = String(l.updated_at).split(':');
    if (parts.length < 2) return false;
    const lastMins = parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
    const curMins = trHour * 60 + todayTurkey.getUTCMinutes();
    const diff = curMins - lastMins;
    return diff >= 0 && diff < 15;
  });

  if (recentlyPolled) {
    return NextResponse.json({ message: 'Son 15 dk icinde sorgulandi, kota korundu.' });
  }

  const res = await fetch(`https://v3.football.api-sports.io/fixtures?date=${apiDateStr}`, {
    method: 'GET',
    headers: { 'x-apisports-key': API_KEY, 'x-rapidapi-host': 'v3.football.api-sports.io' },
    cache: 'no-store'
  });
  const json = await res.json();
  const apiFixtures = json.response || [];
  let updatedMatchCount = 0;

  for (const bm of candidateMatches) {
    const id = bm.week_num * 100 + bm.match_index;
    const prev = (existingLive || []).find((x: any) => Number(x.id) === id);
    if (prev && ['FINISHED', 'WAITING_APPROVAL', 'POSTPONED'].includes(String(prev.status || ''))) {
      continue;
    }

    const homeRaw = String(bm.home_team || '').toUpperCase().trim();
    const homeNorm = normCompare(teamDict[homeRaw] || homeRaw);
    const awayRaw = String(bm.away_team || '').toUpperCase().trim();
    const awayNorm = normCompare(teamDict[awayRaw] || awayRaw);

    const found = bm.api_match_id
      ? apiFixtures.find((f: any) => Number(f.fixture?.id) === Number(bm.api_match_id))
      : apiFixtures.find((f: any) => {
          const ah = normCompare(f.teams?.home?.name || '');
          const aa = normCompare(f.teams?.away?.name || '');
          return (ah === homeNorm || ah.includes(homeNorm) || homeNorm.includes(ah)) &&
                 (aa === awayNorm || aa.includes(awayNorm) || awayNorm.includes(aa));
        });

    if (!found) continue;

    const durum = String(found.fixture?.status?.short || '');
    let statu = 'NOT_STARTED';
    if (['FT', 'AET', 'PEN'].includes(durum)) statu = 'WAITING_APPROVAL';
    else if (durum === 'HT') statu = 'HT';
    else if (['1H', '2H', 'ET', 'P', 'LIVE'].includes(durum)) statu = 'LIVE';

    if (statu === 'NOT_STARTED') continue;

    await supabase.from('live_matches').upsert({
      id,
      api_match_id: found.fixture.id,
      home_score: String(found.goals?.home ?? 0),
      away_score: String(found.goals?.away ?? 0),
      status: statu,
      elapsed: found.fixture?.status?.elapsed ?? null,
      updated_at: timeString,
      updated_by: 'OTONOM_RADAR'
    }, { onConflict: 'id' });

    updatedMatchCount++;
  }

  return NextResponse.json({ message: 'Tamamlandi', updatedMatches: updatedMatchCount });
}