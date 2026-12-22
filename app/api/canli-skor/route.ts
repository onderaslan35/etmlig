import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const KUPA_90_DAKIKA_KURALI = true; // Uzatmaya giden kupa maçlarında 90 dk normal süre skorunu baz alır

const API_KEY = process.env.API_FOOTBALL_KEY || '933e5ccc09194d0db30171e2bca20ca9';
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

let lastAutoPollMs = 0;
let cachedRemainingQuota: number | null = null;
let cachedSysFlags: { ts: number; radar: boolean; approve: boolean } | null = null;
const unmatchedSkipUntil = new Map<number, number>();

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
  const raw = String(s || '').trim().toLocaleUpperCase('tr-TR');
  const mapped = teamDict[raw] || raw;
  return mapped
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C')
    .replace(/[^A-Z0-9]/g, '');
}

function isTffMatchCheck(category: string) {
  if (!category) return false;
  const c = category.toLocaleUpperCase('tr-TR');
  return (
    c === 'CUP' || c.includes('TÜRKİYE') || c.includes('TURKIYE') || c.includes('TFF') ||
    c.includes('SÜPER LİG') || c.includes('SUPER LIG') || c.includes('1. LİG') ||
    c.includes('1. LIG') || c.includes('1.LİG') || c.includes('2. LİG') ||
    c.includes('2.LİG') || c.includes('3. LİG') || c.includes('3.LİG') ||
    c.includes('KUPA') || c.includes('ZİRAAT') || c.includes('AMATÖR')
  );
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

function toIsoDate(dotDate: string): string {
  const parts = String(dotDate || '').trim().split('.');
  if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`;
  return dotDate;
}

function calcMatchPts(winnerCount: number): number {
  if (winnerCount === 1) return 12;
  if (winnerCount === 2) return 6;
  if (winnerCount === 3) return 5;
  if (winnerCount === 4) return 4;
  if (winnerCount === 5) return 3;
  if (winnerCount === 6) return 2;
  if (winnerCount >= 7) return 1;
  return 0;
}

export async function GET() {
  const nowMs = Date.now();
  const todayTurkey = new Date(nowMs + 3 * 60 * 60 * 1000);
  const trHour = todayTurkey.getUTCHours();
  const trMinute = todayTurkey.getUTCMinutes();

  // 0. 02:00 - 12:58 TR ARASI TAM UYKU KİLİDİ (VERİTABANINA 0 SORGU & 0 LOG)
  if (trHour >= 2 && (trHour < 12 || (trHour === 12 && trMinute < 59))) {
    return NextResponse.json({
      active: true,
      sleeping: true,
      mode: 'SLEEP_UNTIL_1259',
      message: 'Gece-sabah koruma kalkani aktif (02:00 - 12:58 TR arasi 0 sorgu & 0 kontor).',
      remainingQuota: cachedRemainingQuota
    });
  }

  if (nowMs - lastAutoPollMs < 52000) {
    return NextResponse.json({
      active: true,
      mode: 'AUTO_PRO',
      autoApprove: cachedSysFlags?.approve ?? true,
      throttled: true,
      remainingQuota: cachedRemainingQuota
    });
  }

  // 1. ADMİN ŞALTER KONTROLLERİ (2 DAKİKA BELLEK ÖNBELLEKLİ)
  let isOtoRadarActive = true;
  let isOtoApproveActive = true;

  if (cachedSysFlags && nowMs - cachedSysFlags.ts < 120_000) {
    isOtoRadarActive = cachedSysFlags.radar;
    isOtoApproveActive = cachedSysFlags.approve;
  } else {
    const { data: sysRows } = await supabase
      .from('skorcu_auth')
      .select('username, is_active')
      .in('username', ['SISTEM_OTO_RADAR', 'SISTEM_OTO_ONAY']);

    (sysRows || []).forEach((r: any) => {
      if (r.username === 'SISTEM_OTO_RADAR' && r.is_active === false) isOtoRadarActive = false;
      if (r.username === 'SISTEM_OTO_ONAY' && r.is_active === false) isOtoApproveActive = false;
    });
    cachedSysFlags = { ts: nowMs, radar: isOtoRadarActive, approve: isOtoApproveActive };
  }

  if (!isOtoRadarActive) {
    return NextResponse.json({
      active: false,
      mode: 'MANUAL',
      message: 'Manuel mod aktif. Otonom cekim kapali.',
      quotaSaved: true
    });
  }

  const yesterdayTurkey = new Date(todayTurkey.getTime() - 24 * 60 * 60 * 1000);

  const todayStr = `${String(todayTurkey.getUTCDate()).padStart(2, '0')}.${String(todayTurkey.getUTCMonth() + 1).padStart(2, '0')}.${todayTurkey.getUTCFullYear()}`;
  const yesterdayStr = `${String(yesterdayTurkey.getUTCDate()).padStart(2, '0')}.${String(yesterdayTurkey.getUTCMonth() + 1).padStart(2, '0')}.${yesterdayTurkey.getUTCFullYear()}`;
  const timeString = `${String(todayTurkey.getUTCHours()).padStart(2, '0')}:${String(todayTurkey.getUTCMinutes()).padStart(2, '0')}:${String(todayTurkey.getUTCSeconds()).padStart(2, '0')}`;

  const { data: dayBulten } = await supabase
    .from('matches_bulletin')
    .select('match_index, week_num, match_date, match_time, category, home_team, away_team, api_match_id')
    .in('match_date', [yesterdayStr, todayStr]);

  if (!dayBulten || dayBulten.length === 0) {
    lastAutoPollMs = nowMs;
    return NextResponse.json({ active: true, autoApprove: isOtoApproveActive, remainingQuota: cachedRemainingQuota });
  }

  const candidateMatches = dayBulten.filter((bm: any) => {
    const kMs = parseTurkeyKickoffMs(bm.match_date, bm.match_time);
    if (!kMs) return false;
    return nowMs >= kMs - 5 * 60 * 1000 && nowMs <= kMs + 12 * 60 * 60 * 1000;
  });

  if (candidateMatches.length === 0) {
    lastAutoPollMs = nowMs;
    return NextResponse.json({ active: true, autoApprove: isOtoApproveActive, remainingQuota: cachedRemainingQuota });
  }

  const candidateIds = candidateMatches.map((bm: any) => bm.week_num * 100 + bm.match_index);

  const [existingLiveRes, officialFinRes] = await Promise.all([
    supabase
      .from('live_matches')
      .select('id, api_match_id, status, home_score, away_score, elapsed, updated_at, updated_by, events')
      .in('id', candidateIds),
    supabase.from('etml_official_matches').select('id, status').in('id', candidateIds)
  ]);

  const officialFinSet = new Set<number>();
  (officialFinRes.data || []).forEach((o: any) => {
    if (o.status === 'FINISHED' || o.status === 'POSTPONED') officialFinSet.add(Number(o.id));
  });

  const existingMap = new Map<number, any>();
  (existingLiveRes.data || []).forEach((l: any) => existingMap.set(Number(l.id), l));

  const missingRows = candidateMatches
    .filter((bm: any) => !existingMap.has(bm.week_num * 100 + bm.match_index) && !officialFinSet.has(bm.week_num * 100 + bm.match_index))
    .map((bm: any) => {
      const id = bm.week_num * 100 + bm.match_index;
      const validApiId = bm.api_match_id && !String(bm.api_match_id).startsWith('manuel-') ? Number(bm.api_match_id) : null;
      const row = { id, api_match_id: validApiId, status: 'NOT_STARTED', home_score: '-', away_score: '-', elapsed: 0, updated_at: '' };
      existingMap.set(id, row);
      return row;
    });

  if (missingRows.length > 0) {
    await supabase.from('live_matches').insert(missingRows);
  }

  const activeToPoll = Array.from(existingMap.values()).filter((l: any) => {
    if (officialFinSet.has(Number(l.id))) return false;
    const st = String(l.status || '');
    if (st === 'FINISHED' || st === 'POSTPONED') return false;
    if (st === 'WAITING_APPROVAL' && !isOtoApproveActive) return false;
    return true;
  });

  if (activeToPoll.length === 0) {
    lastAutoPollMs = nowMs;
    return NextResponse.json({ active: true, autoApprove: isOtoApproveActive, remainingQuota: cachedRemainingQuota });
  }

  lastAutoPollMs = nowMs;

  // EKSİK API_MATCH_ID EŞLEŞTİRME
  const missingApiMatches = activeToPoll.filter((l: any) => {
    if (l.api_match_id) return false;
    const skipUntil = unmatchedSkipUntil.get(Number(l.id)) || 0;
    return nowMs >= skipUntil;
  });

  if (missingApiMatches.length > 0) {
    const datesNeeded = Array.from(
      new Set(
        missingApiMatches
          .map((m: any) => candidateMatches.find((c: any) => c.week_num * 100 + c.match_index === Number(m.id))?.match_date)
          .filter(Boolean)
      )
    );

    for (const dotDate of datesNeeded) {
      try {
        const isoDate = toIsoDate(String(dotDate));
        const res = await fetch(`https://v3.football.api-sports.io/fixtures?date=${isoDate}`, {
          method: 'GET',
          headers: { 'x-apisports-key': API_KEY, 'x-rapidapi-host': 'v3.football.api-sports.io' },
          next: { revalidate: 55 }
        });
        const hdrRem = res.headers.get('x-ratelimit-requests-remaining');
        if (hdrRem !== null) cachedRemainingQuota = Number(hdrRem);

        const json = await res.json();
        const apiFixtures = json.response || [];

        for (const missing of missingApiMatches) {
          const bm = candidateMatches.find((m: any) => m.week_num * 100 + m.match_index === Number(missing.id));
          if (!bm || bm.match_date !== dotDate) continue;

          const hNorm = normCompare(bm.home_team);
          const aNorm = normCompare(bm.away_team);

          const found = apiFixtures.find((f: any) => {
            const apiH = normCompare(f.teams?.home?.name || '');
            const apiA = normCompare(f.teams?.away?.name || '');
            if (hNorm.length < 3 || aNorm.length < 3) return false;
            const hOk = apiH === hNorm || apiH.includes(hNorm) || hNorm.includes(apiH);
            const aOk = apiA === aNorm || apiA.includes(aNorm) || aNorm.includes(apiA);
            return hOk && aOk;
          });

          if (found) {
            const fixId = found.fixture.id;
            missing.api_match_id = fixId;
            await supabase.from('live_matches').update({ api_match_id: fixId }).eq('id', missing.id);
            await supabase.from('matches_bulletin').update({ api_match_id: fixId }).eq('week_num', bm.week_num).eq('match_index', bm.match_index);
          } else {
            unmatchedSkipUntil.set(Number(missing.id), nowMs + 30 * 60 * 1000);
          }
        }
      } catch {}
    }
  }

  // CANLI ÇEKİM VE MAÇ BİTİNCE DOĞRUDAN OTOMATİK ONAY (FINISHED)
  const validPollList = activeToPoll.filter((l: any) => l.api_match_id);
  let updatedMatchCount = 0;
  let sealedMatchCount = 0;
  const weeksToSyncSet = new Set<number>();

  for (let i = 0; i < validPollList.length; i += 20) {
    const chunk = validPollList.slice(i, i + 20);
    const apiIds = Array.from(new Set(chunk.map((l: any) => l.api_match_id))).join('-');
    try {
      const res = await fetch(`https://v3.football.api-sports.io/fixtures?ids=${apiIds}`, {
        method: 'GET',
        headers: { 'x-apisports-key': API_KEY, 'x-rapidapi-host': 'v3.football.api-sports.io' },
        cache: 'no-store'
      });
      const hdrRem = res.headers.get('x-ratelimit-requests-remaining');
      if (hdrRem !== null) cachedRemainingQuota = Number(hdrRem);

      if (res.ok) {
        const sonuc = await res.json();
        const maclar = sonuc.response || [];

        for (const mac of maclar) {
          const macId = mac.fixture.id;
          const durum = String(mac.fixture.status.short || '').toUpperCase();
          const dakika = mac.fixture.status.elapsed ?? null;
          const uzatmaDakika = mac.fixture.status.extra ?? null;
          const rawP1Ms = mac.fixture?.periods?.first ? Number(mac.fixture.periods.first) * 1000 : 0;
          const rawP2Ms = mac.fixture?.periods?.second ? Number(mac.fixture.periods.second) * 1000 : 0;
          const rawEvents = Array.isArray(mac.events) ? mac.events : [];

          const ftHome = mac.score?.fulltime?.home;
          const ftAway = mac.score?.fulltime?.away;
          const has90MinFulltimeScore = ftHome !== null && ftHome !== undefined && ftAway !== null && ftAway !== undefined;

          const is90MinOverInCupET =
            KUPA_90_DAKIKA_KURALI &&
            ['BT', 'ET', 'P', 'AET', 'PEN'].includes(durum) &&
            has90MinFulltimeScore;

          const isApiMatchEnded =
            ['FT', 'AET', 'PEN', 'MATCH FINISHED', 'FINISHED'].includes(durum) || is90MinOverInCupET;

          const matchingRows = chunk.filter((l: any) => Number(l.api_match_id) === Number(macId));

          for (const prevInfo of matchingRows) {
            const rowId = Number(prevInfo.id);
            const wk = Math.floor(rowId / 100);

            let prevSys: any = null;
            try {
              const parsedPrevEv =
                typeof prevInfo.events === 'string'
                  ? JSON.parse(prevInfo.events)
                  : Array.isArray(prevInfo.events)
                  ? prevInfo.events
                  : [];
              prevSys = parsedPrevEv.find((e: any) => e?.type === 'SystemTime') || null;
            } catch {}

            let evSkorStr = '-';
            let depSkorStr = '-';

            if (KUPA_90_DAKIKA_KURALI && ['BT', 'ET', 'P', 'AET', 'PEN'].includes(durum) && has90MinFulltimeScore) {
              evSkorStr = String(ftHome);
              depSkorStr = String(ftAway);
            } else if (!['NS', 'TBD', 'PST', 'CANC', 'ABD'].includes(durum)) {
              evSkorStr = String(mac.goals.home ?? 0);
              depSkorStr = String(mac.goals.away ?? 0);
            }

            let statu = 'NOT_STARTED';

            if (isApiMatchEnded) {
              statu = isOtoApproveActive && wk > 40 ? 'FINISHED' : 'WAITING_APPROVAL';
            } else if (['HT', 'HALFTIME'].includes(durum)) {
              statu = 'HT';
            } else if (['1H', '2H', 'ET', 'P', 'BT', 'LIVE', 'IN PLAY'].includes(durum)) {
              statu = 'LIVE';
            } else if (['PST', 'CANC', 'ABD'].includes(durum)) {
              statu = 'POSTPONED';
            }

            if ((prevInfo.status === 'LIVE' || prevInfo.status === 'HT') && statu === 'NOT_STARTED') {
              statu = prevInfo.status;
              evSkorStr = String(prevInfo.home_score ?? '0');
              depSkorStr = String(prevInfo.away_score ?? '0');
            }

            // HAKEM DÜDÜĞÜ SANİYELİ KRONOMETRE ÇAPASI (Bülten saatini değil gerçek santra anını baz alır)
            const phaseCode =
              statu === 'HT'
                ? 'HT'
                : ['1H', '2H', 'ET', 'BT', 'P'].includes(durum)
                ? durum
                : Number(dakika || 0) > 45
                ? '2H'
                : '1H';

            let anchorMs = 0;
            let baseOffsetSec = 0;

            if (statu === 'LIVE') {
              if (phaseCode === '2H') {
                baseOffsetSec = 45 * 60;
                const api2HSec = Math.max(0, (Math.max(46, Number(dakika || 46)) - 46) * 60);
                const p2Diff = rawP2Ms > 0 ? Math.floor((nowMs - rawP2Ms) / 1000) : -9999;
                if (rawP2Ms > 0 && p2Diff >= 0 && (dakika === null || Math.abs(p2Diff - api2HSec) <= 95)) {
                  anchorMs = rawP2Ms;
                } else if (
                  prevSys?.phase === '2H' &&
                  Number(prevSys?.anchorMs) > 0 &&
                  Math.abs(Math.floor((nowMs - Number(prevSys.anchorMs)) / 1000) - api2HSec) <= 95
                ) {
                  anchorMs = Number(prevSys.anchorMs);
                } else {
                  anchorMs = nowMs - api2HSec * 1000;
                }
              } else if (phaseCode === 'ET') {
                baseOffsetSec = 90 * 60;
                const apiEtSec = Math.max(0, (Math.max(91, Number(dakika || 91)) - 91) * 60);
                if (
                  prevSys?.phase === 'ET' &&
                  Number(prevSys?.anchorMs) > 0 &&
                  Math.abs(Math.floor((nowMs - Number(prevSys.anchorMs)) / 1000) - apiEtSec) <= 95
                ) {
                  anchorMs = Number(prevSys.anchorMs);
                } else {
                  anchorMs = nowMs - apiEtSec * 1000;
                }
              } else {
                // 1H (İlk Yarı): Geç başlayan maçta API periods.first içine bülten saatini koyduysa 95 sn filtresi yakalar, sahte 8'-9' üretmez!
                baseOffsetSec = 0;
                const api1HSec = Math.max(0, (Math.max(1, Number(dakika || 1)) - 1) * 60);
                const p1Diff = rawP1Ms > 0 ? Math.floor((nowMs - rawP1Ms) / 1000) : -9999;
                if (rawP1Ms > 0 && p1Diff >= 0 && (dakika === null || Math.abs(p1Diff - api1HSec) <= 95)) {
                  anchorMs = rawP1Ms;
                } else if (
                  prevSys?.phase === '1H' &&
                  Number(prevSys?.anchorMs) > 0 &&
                  Math.abs(Math.floor((nowMs - Number(prevSys.anchorMs)) / 1000) - api1HSec) <= 95
                ) {
                  anchorMs = Number(prevSys.anchorMs);
                } else {
                  anchorMs = nowMs - api1HSec * 1000;
                }
              }
            }

            let safeDakika = dakika !== null ? Number(dakika) : null;
            if (statu === 'LIVE' && anchorMs > 0) {
              const calcMin = Math.floor((baseOffsetSec + Math.max(0, (nowMs - anchorMs) / 1000)) / 60) + 1;
              const capMin = phaseCode === '1H' ? 45 : phaseCode === '2H' ? 90 : 120;
              safeDakika = Math.min(capMin, Math.max(1, calcMin));
              // Aynı devrede 1-2 dakikalık geri vites yapmasını engelle
              if (
                prevSys?.phase === phaseCode &&
                Number(prevInfo.elapsed || 0) > safeDakika &&
                Number(prevInfo.elapsed || 0) - safeDakika <= 2
              ) {
                safeDakika = Number(prevInfo.elapsed);
              }
            }

            const hasClockAnchor = Boolean(prevSys?.anchorMs) || statu !== 'LIVE';
            const isUnchanged =
              hasClockAnchor &&
              Boolean(prevInfo.updated_at) &&
              String(prevInfo.status) === statu &&
              String(prevInfo.home_score) === evSkorStr &&
              String(prevInfo.away_score) === depSkorStr &&
              Number(prevInfo.elapsed || 0) === Number(safeDakika || 0) &&
              String(prevSys?.detail ?? '') === String(uzatmaDakika ?? '');

            if (isUnchanged) continue;

            const slimEvents: any[] = rawEvents.map((ev: any) => ({
              type: ev.type,
              detail: ev.detail,
              time: { elapsed: ev.time?.elapsed, extra: ev.time?.extra },
              team: { id: ev.team?.id, name: ev.team?.name },
              player: { id: ev.player?.id, name: ev.player?.name },
              assist: ev.assist?.name ? { name: ev.assist.name } : undefined
            }));

            slimEvents.push({
              type: 'SystemTime',
              detail: uzatmaDakika,
              phase: phaseCode,
              anchorMs,
              baseOffsetSec,
              apiElapsed: safeDakika,
              syncMs: nowMs
            });

            await supabase
              .from('live_matches')
              .update({
                home_score: evSkorStr,
                away_score: depSkorStr,
                status: statu,
                elapsed: statu === 'FINISHED' ? 90 : safeDakika,
                updated_at: timeString,
                updated_by: statu === 'FINISHED' ? 'OTONOM_ONAY' : 'OTONOM_RADAR',
                events: JSON.stringify(slimEvents)
              })
              .eq('id', rowId);

            if (statu === 'FINISHED' && wk > 40) {
              weeksToSyncSet.add(wk);
              sealedMatchCount++;
            }
            updatedMatchCount++;
          }
        }
      }
    } catch {}
  }

  // BİTEN MAÇLARI RESMİ KASAYA VE GENEL PUAN ÖZETİNE MÜHÜRLE (BARAJ MATEMATİĞİ DAHİL)
  for (const wk of Array.from(weeksToSyncSet)) {
    try {
      await supabase.rpc('sync_etml_weeks', {
        p_from_week: wk,
        p_to_week: wk,
        p_force: false
      });
    } catch {}
  }

  // CANLI LİDERLİK TABLOSUNU TAZELE (AKTİF HAVUZ vs BARAJ HAVUZU AYRIMLI)
  if (updatedMatchCount > 0) {
    try {
      const { data: summaryRows } = await supabase
        .from('etml_standings_summary')
        .select('master_sira, user_id, oyuncu_adi, dfo_puan, tff_puan, master_puan, tam_isabet')
        .order('master_sira', { ascending: true });

      if (summaryRows && summaryRows.length > 0) {
        const activeWeeks = Array.from(new Set<number>(candidateMatches.map((m: any) => Number(m.week_num))));
        const { data: liveNowRows } = await supabase
          .from('live_matches')
          .select('id, status, home_score, away_score')
          .in('id', candidateIds)
          .in('status', ['LIVE', 'HT', 'WAITING_APPROVAL']);

        const pDict: Record<string, { sc: string; baraj: boolean }> = {};
        if (liveNowRows && liveNowRows.length > 0 && activeWeeks.length > 0) {
          for (const wk of activeWeeks) {
            const { data: preds } = await supabase
              .from('player_predictions')
              .select('user_id, week_num, match_index, predicted_score, is_baraj')
              .eq('week_num', wk)
              .limit(1500);
            (preds || []).forEach((pr: any) => {
              pDict[`${pr.user_id}-${pr.week_num}-${pr.match_index}`] = {
                sc: String(pr.predicted_score || '').replace(/\s+/g, '').replace(':', '-'),
                baraj: Boolean(pr.is_baraj)
              };
            });
          }
        }

        const liveAddMap: Record<string, { m: number; dfo: number; tff: number; sk: number }> = {};
        const playerIds = summaryRows.map((r: any) => String(r.user_id));
        playerIds.forEach((uid: string) => {
          liveAddMap[uid] = { m: 0, dfo: 0, tff: 0, sk: 0 };
        });

        (liveNowRows || []).forEach((lm: any) => {
          if (!lm.home_score || lm.home_score === '-' || !lm.away_score || lm.away_score === '-') return;
          const wk = Math.floor(Number(lm.id) / 100);
          const idx = Number(lm.id) % 100;
          const bm = candidateMatches.find((m: any) => m.week_num === wk && m.match_index === idx);
          const isTff = isTffMatchCheck(bm?.category || '');
          const targetSc = `${lm.home_score}-${lm.away_score}`.replace(/\s+/g, '');

          const winners = playerIds.filter((uid: string) => pDict[`${uid}-${wk}-${idx}`]?.sc === targetSc);
          if (winners.length === 0) return;

          const activeWinners = winners.filter((uid: string) => !pDict[`${uid}-${wk}-${idx}`]?.baraj);
          const activePts = calcMatchPts(activeWinners.length);
          const barajPts = calcMatchPts(winners.length);

          winners.forEach((uid: string) => {
            const isB = Boolean(pDict[`${uid}-${wk}-${idx}`]?.baraj);
            const pts = isB ? barajPts : activePts;
            liveAddMap[uid].m += pts;
            liveAddMap[uid].sk += 1;
            if (isTff) liveAddMap[uid].tff += pts;
            else liveAddMap[uid].dfo += pts;
          });
        });

        const enriched = summaryRows.map((r: any) => {
          const uid = String(r.user_id);
          const add = liveAddMap[uid] || { m: 0, dfo: 0, tff: 0, sk: 0 };
          return {
            id: uid,
            name: String(r.oyuncu_adi || uid),
            prevRank: Number(r.master_sira || 99),
            master_pts: Number(r.master_puan || 0) + add.m,
            dfo_pts: Number(r.dfo_puan || 0) + add.dfo,
            tff_pts: Number(r.tff_puan || 0) + add.tff,
            skor_pts: Number(r.tam_isabet || 0) + add.sk
          };
        });

        enriched.sort((a: any, b: any) => b.master_pts - a.master_pts || b.skor_pts - a.skor_pts || a.name.localeCompare(b.name, 'tr'));

        const upsertData = enriched.map((p: any, idx: number) => {
          const newRank = idx + 1;
          const diff = p.prevRank - newRank;
          return {
            id: p.id,
            name: p.name,
            master_pts: p.master_pts,
            master_rank: newRank,
            trend_direction: diff > 0 ? 'up' : diff < 0 ? 'down' : 'same',
            trend_diff: Math.abs(diff),
            dfo_pts: p.dfo_pts,
            dfo_trend_direction: 'same',
            dfo_trend_diff: 0,
            tff_pts: p.tff_pts,
            tff_trend_direction: 'same',
            tff_trend_diff: 0,
            skor_pts: p.skor_pts,
            skor_trend_direction: 'same',
            skor_trend_diff: 0,
            dfo_skor_pts: 0,
            dfo_skor_trend_direction: 'same',
            dfo_skor_trend_diff: 0,
            tff_skor_pts: 0,
            tff_skor_trend_direction: 'same',
            tff_skor_trend_diff: 0,
            updated_at: new Date().toISOString()
          };
        });

        await supabase.from('live_leaderboard').upsert(upsertData, { onConflict: 'id' });
      }
    } catch {}
  }

  return NextResponse.json({
    active: true,
    mode: 'AUTO_PRO',
    autoApprove: isOtoApproveActive,
    updatedMatches: updatedMatchCount,
    sealedMatches: sealedMatchCount,
    remainingQuota: cachedRemainingQuota
  });
}