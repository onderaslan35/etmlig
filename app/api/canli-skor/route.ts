import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const revalidate = 0;
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// OTONOM KASA AYARLARI
const OTOMATIK_KASA_MUHURLE = true; // true: FT olduktan ~2 dk sonra Resmi Kasaya otomatik mühürler
const KUPA_90_DAKIKA_KURALI = true; // true: Uzatmaya giden maçlarda 90 dk (normal süre) skorunu baz alır

const API_KEY = process.env.API_FOOTBALL_KEY || '933e5ccc09194d0db30171e2bca20ca9';
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

let lastAutoPollMs = 0;
let cachedRemainingQuota: number | null = null;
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
    c.includes('TÜRKİYE') || c.includes('TURKIYE') || c.includes('TFF') ||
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

function diffSecondsTrClock(prevHms: string, curHms: string): number {
  const p = String(prevHms || '').split(':').map(Number);
  const c = String(curHms || '').split(':').map(Number);
  if (p.length < 2 || c.length < 2 || isNaN(p[0]) || isNaN(p[1]) || isNaN(c[0]) || isNaN(c[1])) {
    return 0;
  }
  const prevSec = p[0] * 3600 + p[1] * 60 + (p[2] || 0);
  const curSec = c[0] * 3600 + c[1] * 60 + (c[2] || 0);
  let diff = curSec - prevSec;
  if (diff < -43200) diff += 86400;
  return diff;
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
  // 1. ADMİN ŞALTER KONTROLÜ
  const { data: modeRow } = await supabase
    .from('skorcu_auth')
    .select('is_active')
    .eq('username', 'SISTEM_OTO_RADAR')
    .maybeSingle();

  if (modeRow && modeRow.is_active === false) {
    return NextResponse.json({
      active: false,
      mode: 'MANUAL',
      message: 'Manuel mod aktif (Ucretsiz kota koruma modu). Otonom cekim kapali.',
      quotaSaved: true
    });
  }

  const nowMs = Date.now();

  // 2. 52 SANİYE KORUMA KALKANI
  if (nowMs - lastAutoPollMs < 52000) {
    return NextResponse.json({
      active: true,
      mode: 'AUTO_PRO',
      throttled: true,
      remainingQuota: cachedRemainingQuota,
      message: 'Son 1 dk icinde zaten guncellendi.'
    });
  }

  const todayTurkey = new Date(nowMs + 3 * 60 * 60 * 1000);
  const yesterdayTurkey = new Date(todayTurkey.getTime() - 24 * 60 * 60 * 1000);

  const todayStr = `${String(todayTurkey.getUTCDate()).padStart(2, '0')}.${String(todayTurkey.getUTCMonth() + 1).padStart(2, '0')}.${todayTurkey.getUTCFullYear()}`;
  const yesterdayStr = `${String(yesterdayTurkey.getUTCDate()).padStart(2, '0')}.${String(yesterdayTurkey.getUTCMonth() + 1).padStart(2, '0')}.${yesterdayTurkey.getUTCFullYear()}`;
  const timeString = `${String(todayTurkey.getUTCHours()).padStart(2, '0')}:${String(todayTurkey.getUTCMinutes()).padStart(2, '0')}:${String(todayTurkey.getUTCSeconds()).padStart(2, '0')}`;

  // 3. DÜN VE BUGÜNÜN AKTİF PENCERESİNDEKİ MAÇLARI BUL (Gece maçlarının sabah mühürlenmesi için 10 saat penceresi)
  const { data: dayBulten } = await supabase
    .from('matches_bulletin')
    .select('match_index, week_num, match_date, match_time, category, home_team, away_team, api_match_id')
    .in('match_date', [yesterdayStr, todayStr]);

  if (!dayBulten || dayBulten.length === 0) {
    return NextResponse.json({ active: true, mode: 'AUTO_PRO', message: 'Bugun bultende mac yok.', remainingQuota: cachedRemainingQuota });
  }

  const candidateMatches = dayBulten.filter((bm: any) => {
    const kMs = parseTurkeyKickoffMs(bm.match_date, bm.match_time);
    if (!kMs) return false;
    return nowMs >= kMs - 5 * 60 * 1000 && nowMs <= kMs + 10 * 60 * 60 * 1000;
  });

  if (candidateMatches.length === 0) {
    return NextResponse.json({ active: true, mode: 'AUTO_PRO', message: 'Su an canli pencerede mac yok.', remainingQuota: cachedRemainingQuota });
  }

  const candidateIds = candidateMatches.map((bm: any) => bm.week_num * 100 + bm.match_index);

  const [existingLiveRes, officialFinRes] = await Promise.all([
    supabase
      .from('live_matches')
      .select('id, api_match_id, status, home_score, away_score, elapsed, updated_at, updated_by')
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
    if (st === 'WAITING_APPROVAL' && (!OTOMATIK_KASA_MUHURLE || !l.api_match_id)) return false;
    return true;
  });

  if (activeToPoll.length === 0) {
    return NextResponse.json({ active: true, mode: 'AUTO_PRO', message: 'Aktif penceredeki tum maclar muhurlendi.', remainingQuota: cachedRemainingQuota });
  }

  lastAutoPollMs = nowMs;

  // 4. API_MATCH_ID EKSİK OLAN MAÇLARI EŞLEŞTİR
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
          cache: 'no-store'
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

  // 5. CANLI MAÇLARI ÇEK VE BİTENLERİ VAR TAMPONUYLA RESMİ KASAYA MÜHÜRLE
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
          const durum = String(mac.fixture.status.short || '');
          const dakika = mac.fixture.status.elapsed ?? null;
          const rawEvents = Array.isArray(mac.events) ? mac.events : [];

          const ftHome = mac.score?.fulltime?.home;
          const ftAway = mac.score?.fulltime?.away;
          const has90MinFulltimeScore = ftHome !== null && ftHome !== undefined && ftAway !== null && ftAway !== undefined;

          const is90MinOverInCupET =
            KUPA_90_DAKIKA_KURALI &&
            ['BT', 'ET', 'P', 'AET', 'PEN'].includes(durum) &&
            has90MinFulltimeScore;

          const isApiMatchEnded =
            ['FT', 'AET', 'PEN', 'Match Finished', 'Finished'].includes(durum) || is90MinOverInCupET;

          const matchingRows = chunk.filter((l: any) => Number(l.api_match_id) === Number(macId));

          for (const prevInfo of matchingRows) {
            const rowId = Number(prevInfo.id);
            const wk = Math.floor(rowId / 100);
            const idx = rowId % 100;
            const bm = candidateMatches.find((m: any) => m.week_num === wk && m.match_index === idx);
            const kMs = bm ? parseTurkeyKickoffMs(bm.match_date, bm.match_time) : 0;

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
              if (!OTOMATIK_KASA_MUHURLE || wk <= 40) {
                statu = 'WAITING_APPROVAL';
              } else {
                const endedLongAgo = kMs > 0 && nowMs >= kMs + 3 * 60 * 60 * 1000;
                const passedVarBuffer =
                  prevInfo.status === 'WAITING_APPROVAL' &&
                  String(prevInfo.home_score) === evSkorStr &&
                  String(prevInfo.away_score) === depSkorStr &&
                  Boolean(prevInfo.updated_at) &&
                  diffSecondsTrClock(prevInfo.updated_at, timeString) >= 110;

                if (endedLongAgo || passedVarBuffer) {
                  statu = 'FINISHED';
                } else {
                  statu = 'WAITING_APPROVAL';
                }
              }
            } else if (['HT', 'Halftime'].includes(durum)) {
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

            const isUnchanged =
              Boolean(prevInfo.updated_at) &&
              String(prevInfo.status) === statu &&
              String(prevInfo.home_score) === evSkorStr &&
              String(prevInfo.away_score) === depSkorStr &&
              Number(prevInfo.elapsed || 0) === Number(dakika || 0);

            if (isUnchanged) continue;

            const slimEvents = rawEvents.map((ev: any) => ({
              type: ev.type,
              detail: ev.detail,
              time: { elapsed: ev.time?.elapsed },
              team: { id: ev.team?.id, name: ev.team?.name },
              player: { name: ev.player?.name },
              assist: ev.assist?.name ? { name: ev.assist.name } : undefined
            }));

            await supabase
              .from('live_matches')
              .update({
                home_score: evSkorStr,
                away_score: depSkorStr,
                status: statu,
                elapsed: statu === 'FINISHED' ? 90 : dakika,
                updated_at: timeString,
                updated_by: statu === 'FINISHED' ? 'OTONOM_KASA' : 'OTONOM_RADAR',
                events: JSON.stringify(slimEvents)
              })
              .eq('id', rowId);

            prevInfo.status = statu;
            prevInfo.home_score = evSkorStr;
            prevInfo.away_score = depSkorStr;
            prevInfo.updated_at = timeString;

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

  // 6. BİTEN MAÇ VARSA RESMİ KASAYI VE GENEL PUAN DURUMUNU OTOMATİK MÜHÜRLE
  for (const wk of Array.from(weeksToSyncSet)) {
    try {
      await supabase.rpc('sync_etml_weeks', {
        p_from_week: wk,
        p_to_week: wk,
        p_force: false
      });
    } catch {}
  }

  // 7. CANLI SIRALAMA ÖZETİNİ TAZELE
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

        const pDict: Record<string, string> = {};
        if (liveNowRows && liveNowRows.length > 0 && activeWeeks.length > 0) {
          for (const wk of activeWeeks) {
            const { data: preds } = await supabase
              .from('player_predictions')
              .select('user_id, week_num, match_index, predicted_score')
              .eq('week_num', wk)
              .limit(1500);
            (preds || []).forEach((pr: any) => {
              pDict[`${pr.user_id}-${pr.week_num}-${pr.match_index}`] = String(pr.predicted_score || '').replace(/\s+/g, '');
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

          const winners = playerIds.filter((uid: string) => pDict[`${uid}-${wk}-${idx}`] === targetSc);
          const pts = calcMatchPts(winners.length);
          winners.forEach((uid: string) => {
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
    updatedMatches: updatedMatchCount,
    sealedMatches: sealedMatchCount,
    remainingQuota: cachedRemainingQuota
  });
}