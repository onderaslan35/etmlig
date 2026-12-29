'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/utils/supabase';
import { getClubLogoUrl } from '@/components/FavoriteTeamSelector';
import {
  getEliteTheme,
  getMatchTimeMs,
  parseDateLocal,
  getUniqueMatchId
} from '@/utils/themeEngine';
import { isStrictTffMatch } from '@/utils/tffDetector';

interface OpenLeagueSession {
  username: string;
  displayName: string;
  favoriteTeam: string;
}

interface OpenPlayerRow {
  username: string;
  display_name: string;
  favorite_team: string;
}

interface BulletinMatchItem {
  id: number;
  week_num: number;
  category: string;
  date: string;
  time: string;
  homeTeam: string;
  awayTeam: string;
}

const OPEN_SESSION_KEY = 'etml_open_league_session_v1';

const CLUB_CHOICES = [
  'GÖZTEPE',
  'GALATASARAY',
  'FENERBAHÇE',
  'BEŞİKTAŞ',
  'TRABZONSPOR',
  'KARŞIYAKA',
  'ALTAY',
  'ESKİŞEHİRSPOR',
  'BURSASPOR',
  'SAMSUNSPOR',
  'KOCAELİSPOR',
  'SAKARYASPOR',
  'BAŞAKŞEHİR',
  'KONYASPOR',
  'ANTALYASPOR',
  'REAL MADRID',
  'BARCELONA',
  'LIVERPOOL',
  'ARSENAL',
  'MANCHESTER CITY',
  'BAYERN MÜNİH',
  'INTER',
  'AC MILAN',
  'PSG'
];

function calcOpenPts(winnerCount: number): number {
  if (winnerCount === 1) return 12;
  if (winnerCount === 2) return 6;
  if (winnerCount === 3) return 5;
  if (winnerCount === 4) return 4;
  if (winnerCount === 5) return 3;
  if (winnerCount === 6) return 2;
  if (winnerCount >= 7) return 1;
  return 0;
}

async function hashPassword(raw: string): Promise<string> {
  const clean = raw.trim();
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const buf = new TextEncoder().encode(`etml_open_salt_v1:${clean}`);
    const digest = await window.crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `plain:${clean}`;
}

function formatShortDate(dt: Date): string {
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}`;
}

function formatCountdown(remainMs: number): string {
  if (remainMs <= 0) return '';
  const totalSec = Math.floor(remainMs / 1000);
  const days = Math.floor(totalSec / 86_400);
  const hrs = Math.floor((totalSec % 86_400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const hms = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(
    secs
  ).padStart(2, '0')}`;
  return days > 0 ? `${days}G ${hms}` : hms;
}

function getStadiumCardSkin(category: string, isTff: boolean) {
  const c = String(category || '')
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C');

  if (isTff) {
    return {
      cardCls:
        'border-rose-500/75 bg-gradient-to-b from-[#4c0714] via-[#2b050c] to-[#140206] shadow-[0_10px_28px_rgba(225,29,72,0.28)]',
      bannerCls:
        'bg-rose-950/90 border-rose-400/65 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.28)]',
      consoleCls: 'border-rose-400/50 bg-[#170308]/92',
      poolCls: 'bg-rose-950/90 border-rose-400/65 text-rose-100'
    };
  }
  if (c.includes('SAMPIYONLAR') || c.includes('CHAMPIONS')) {
    return {
      cardCls:
        'border-indigo-400/70 bg-gradient-to-br from-[#0e1f6b] via-[#07113b] to-[#030617] shadow-[0_12px_30px_rgba(49,46,129,0.45)]',
      bannerCls: 'bg-indigo-950/85 border-indigo-400/60 text-indigo-100',
      consoleCls: 'border-indigo-400/55 bg-[#04081c]/90',
      poolCls: 'bg-indigo-950/90 border-indigo-400/60 text-indigo-100'
    };
  }
  if (c.includes('KONFERANS') || c.includes('CONFERENCE')) {
    return {
      cardCls:
        'border-[#00e65b]/65 bg-gradient-to-br from-[#0c2617] via-[#07140c] to-[#030805] shadow-[0_12px_30px_rgba(0,230,91,0.22)]',
      bannerCls: 'bg-[#081c11]/90 border-[#00e65b]/55 text-[#bbf7d0]',
      consoleCls: 'border-[#00e65b]/50 bg-[#030a06]/92',
      poolCls: 'bg-[#071a0f]/95 border-[#00e65b]/55 text-[#bbf7d0]'
    };
  }
  if (c.includes('AVRUPA LIGI') || c.includes('EUROPA')) {
    return {
      cardCls:
        'border-orange-500/70 bg-gradient-to-br from-[#4d1d04] via-[#240d02] to-[#0d0501] shadow-[0_12px_30px_rgba(234,88,12,0.35)]',
      bannerCls: 'bg-[#2e1103]/85 border-orange-400/60 text-orange-100',
      consoleCls: 'border-orange-500/55 bg-[#170802]/90',
      poolCls: 'bg-orange-950/90 border-orange-400/60 text-orange-100'
    };
  }
  if (c.includes('PREMIER') || c.includes('CHAMPIONSHIP') || c.includes('INGILTERE')) {
    return {
      cardCls:
        'border-purple-400/60 bg-gradient-to-br from-[#2b0938] via-[#180524] to-[#090312] shadow-[0_10px_28px_rgba(168,85,247,0.24)]',
      bannerCls: 'bg-purple-950/85 border-purple-400/50 text-purple-100',
      consoleCls: 'border-purple-400/45 bg-[#12041c]/90',
      poolCls: 'bg-purple-950/90 border-purple-400/55 text-purple-100'
    };
  }
  if (c.includes('LALIGA') || c.includes('LA LIGA') || c.includes('ISPANYA')) {
    return {
      cardCls:
        'border-orange-500/60 bg-gradient-to-br from-[#3b0c12] via-[#21070d] to-[#0d0306] shadow-[0_10px_28px_rgba(249,115,22,0.22)]',
      bannerCls: 'bg-[#2b090e]/85 border-orange-400/50 text-orange-100',
      consoleCls: 'border-orange-400/45 bg-[#140407]/90',
      poolCls: 'bg-orange-950/90 border-orange-400/55 text-orange-100'
    };
  }
  if (c.includes('BUNDESLIGA') || c.includes('ALMANYA')) {
    return {
      cardCls:
        'border-red-500/60 bg-gradient-to-br from-[#3d070c] via-[#210408] to-[#0d0204] shadow-[0_10px_28px_rgba(239,68,68,0.24)]',
      bannerCls: 'bg-red-950/85 border-red-400/50 text-red-100',
      consoleCls: 'border-red-400/45 bg-[#140305]/90',
      poolCls: 'bg-red-950/90 border-red-400/55 text-red-100'
    };
  }
  return {
    cardCls:
      'border-sky-400/55 bg-gradient-to-b from-[#081730] via-[#061020] to-[#040914] shadow-[0_10px_28px_rgba(2,132,199,0.22)]',
    bannerCls: 'bg-[#071d36]/90 border-sky-400/45 text-sky-100',
    consoleCls: 'border-sky-400/45 bg-[#040a15]/90',
    poolCls: 'bg-sky-950/90 border-sky-400/55 text-sky-100'
  };
}

export default function EtmlOpenWeeklyArena({
  isOpen,
  onClose,
  bulletinMatches,
  liveMap,
  officialMatchMap,
  nowMs
}: {
  isOpen: boolean;
  onClose: () => void;
  bulletinMatches: BulletinMatchItem[];
  liveMap: Record<string, any>;
  officialMatchMap: Record<string, any>;
  nowMs: number;
}) {
  const [openUser, setOpenUser] = useState<OpenLeagueSession | null>(null);
  const [arenaTab, setArenaTab] = useState<'TABLO' | 'TAHMIN' | 'HESAP'>('TABLO');
  const [predFilter, setPredFilter] = useState<'OPEN_ALL' | 'OPEN_EMPTY' | 'FILLED' | 'CLOSED'>(
    'OPEN_ALL'
  );
  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');

  // Form alanları
  const [formUsername, setFormUsername] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formFavTeam, setFormFavTeam] = useState('GÖZTEPE');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Veritabanı verileri
  const [playersMap, setPlayersMap] = useState<Record<string, OpenPlayerRow>>({});
  const [openPredsMap, setOpenPredsMap] = useState<Record<string, string>>({});
  const [loadingData, setLoadingData] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [selectedCycleKey, setSelectedCycleKey] = useState<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(OPEN_SESSION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.username) setOpenUser(parsed);
      }
    } catch {}
  }, []);

  // Maçın durumunu, skorunu ve tahmine açık olup olmadığını net hesapla
  const resolveMatchResult = (m: BulletinMatchItem) => {
    const uidStr = String(getUniqueMatchId(m.week_num, m.id));
    const off = officialMatchMap[uidStr];
    const lv = liveMap[uidStr];
    const kMs = getMatchTimeMs(m.date, m.time || '20:00');

    const isFin =
      off?.status === 'FINISHED' ||
      ['FINISHED', 'FT', 'AET', 'PEN', 'WAITING_APPROVAL'].includes(String(lv?.status || ''));
    const isLive =
      !isFin && ['LIVE', '1H', '2H', 'HT', 'ET', 'P'].includes(String(lv?.status || ''));

    // Santraya 1 dakikadan az kaldıysa veya maç saati geçtiyse tahmine kesin kapat
    const isTimePassed = kMs > 0 ? nowMs >= kMs - 60_000 : true;
    const isOpenForPred = !isLive && !isFin && !isTimePassed;

    let hScore = '-';
    let aScore = '-';
    if (isFin && off?.status === 'FINISHED' && off?.home_score !== undefined) {
      hScore = String(off.home_score);
      aScore = String(off.away_score);
    } else if (lv?.home_score !== undefined && lv?.home_score !== null && lv?.home_score !== '-') {
      hScore = String(lv.home_score);
      aScore = String(lv.away_score);
    } else if (isLive) {
      hScore = '0';
      aScore = '0';
    }

    const remainMs = isOpenForPred && kMs > nowMs ? kMs - nowMs : 0;
    const isTff = isStrictTffMatch(m.category, m.homeTeam, m.awayTeam, off?.pool_type);

    return {
      uidStr,
      kMs,
      remainMs,
      isFin,
      isLive,
      isTimePassed,
      isOpenForPred,
      canEdit: Boolean(openUser) && isOpenForPred,
      hScore,
      aScore,
      isTff
    };
  };

  // Bültendeki maçları Salı (00:00) – Pazartesi (23:59) haftalık döngülerine ayır
  // (Sorgu kuyruğundan kalan 1-2 maçlık geçmiş kırpıntı haftaları temizler)
  const weeklyCycles = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        startMs: number;
        endMs: number;
        dateRangeText: string;
        matches: BulletinMatchItem[];
      }
    >();

    bulletinMatches.forEach((m) => {
      if (!m.date) return;
      const dt = parseDateLocal(m.date);
      if (isNaN(dt.getTime())) return;
      dt.setHours(0, 0, 0, 0);

      const day = dt.getDay();
      const diffToTuesday = (day - 2 + 7) % 7;
      const tue = new Date(dt);
      tue.setDate(dt.getDate() - diffToTuesday);
      tue.setHours(0, 0, 0, 0);

      const mon = new Date(tue);
      mon.setDate(tue.getDate() + 6);
      mon.setHours(23, 59, 59, 999);

      const key = `${tue.getFullYear()}-${String(tue.getMonth() + 1).padStart(2, '0')}-${String(
        tue.getDate()
      ).padStart(2, '0')}`;

      if (!map.has(key)) {
        map.set(key, {
          key,
          startMs: tue.getTime(),
          endMs: mon.getTime(),
          dateRangeText: `${formatShortDate(tue)} Salı – ${formatShortDate(mon)} Pzt`,
          matches: []
        });
      }
      map.get(key)!.matches.push(m);
    });

    const rawList = Array.from(map.values()).sort((a, b) => b.startMs - a.startMs);

    return rawList
      .map((c) => {
        c.matches.sort(
          (a, b) =>
            getMatchTimeMs(a.date, a.time || '20:00') -
              getMatchTimeMs(b.date, b.time || '20:00') ||
            a.week_num - b.week_num ||
            a.id - b.id
        );
        const openCount = c.matches.filter((m) => {
          const uidStr = String(getUniqueMatchId(m.week_num, m.id));
          const off = officialMatchMap[uidStr];
          const lv = liveMap[uidStr];
          const kMs = getMatchTimeMs(m.date, m.time || '20:00');
          const fin =
            off?.status === 'FINISHED' ||
            ['FINISHED', 'FT', 'AET', 'PEN', 'WAITING_APPROVAL'].includes(
              String(lv?.status || '')
            );
          const live =
            !fin && ['LIVE', '1H', '2H', 'HT', 'ET', 'P'].includes(String(lv?.status || ''));
          return !fin && !live && kMs > nowMs + 60_000;
        }).length;

        return { ...c, openCount };
      })
      .filter((c) => !(c.endMs < nowMs && c.matches.length < 6 && c.openCount === 0));
  }, [bulletinMatches, officialMatchMap, liveMap, nowMs]);

  useEffect(() => {
    if (weeklyCycles.length === 0) return;
    if (selectedCycleKey && weeklyCycles.some((c) => c.key === selectedCycleKey)) return;

    const currentWithOpen =
      weeklyCycles.find((c) => nowMs >= c.startMs && nowMs <= c.endMs && c.openCount > 0) ||
      weeklyCycles.find((c) => c.openCount > 0) ||
      weeklyCycles.find((c) => nowMs >= c.startMs && nowMs <= c.endMs) ||
      weeklyCycles[0];

    if (currentWithOpen) setSelectedCycleKey(currentWithOpen.key);
  }, [weeklyCycles, selectedCycleKey, nowMs]);

  const activeCycle = useMemo(
    () => weeklyCycles.find((c) => c.key === selectedCycleKey) || weeklyCycles[0] || null,
    [weeklyCycles, selectedCycleKey]
  );

  // Açık Lig oyuncu ve tahmin verilerini yükle
  const fetchOpenArenaData = async () => {
    if (!activeCycle) return;
    setLoadingData(true);
    try {
      const weekNums = Array.from(new Set(activeCycle.matches.map((m) => m.week_num)));
      const [pRes, prRes] = await Promise.all([
        supabase
          .from('etml_open_players')
          .select('username, display_name, favorite_team')
          .eq('is_active', true),
        weekNums.length > 0
          ? supabase
              .from('etml_open_predictions')
              .select('username, week_num, match_index, predicted_score')
              .in('week_num', weekNums)
          : Promise.resolve({ data: [] as any[] })
      ]);

      const nextPlayers: Record<string, OpenPlayerRow> = {};
      (pRes.data || []).forEach((p: any) => {
        const u = String(p.username || '').trim().toLowerCase();
        if (u) nextPlayers[u] = p;
      });
      setPlayersMap(nextPlayers);

      const nextPreds: Record<string, string> = {};
      (prRes.data || []).forEach((pr: any) => {
        const u = String(pr.username || '').trim().toLowerCase();
        const sc = String(pr.predicted_score || '').trim();
        if (u && sc) {
          nextPreds[`${u}-${pr.week_num}-${pr.match_index}`] = sc;
        }
      });
      setOpenPredsMap(nextPreds);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (isOpen && activeCycle) {
      void fetchOpenArenaData();
    }
  }, [isOpen, activeCycle?.key]);

  // Kayıt Ol / Giriş Yap İşlemi
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = formUsername
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_.-]/g, '');
    const cleanPass = formPassword.trim();

    if (cleanUser.length < 3) {
      setAuthError('Kullanıcı adı en az 3 karakter (harf/rakam) olmalıdır.');
      return;
    }
    if (cleanPass.length < 4) {
      setAuthError('Şifre en az 4 karakter olmalıdır.');
      return;
    }

    setAuthBusy(true);
    setAuthError('');
    try {
      const hashed = await hashPassword(cleanPass);

      if (authMode === 'REGISTER') {
        const disp = formDisplayName.trim() || cleanUser;
        const { data: existing } = await supabase
          .from('etml_open_players')
          .select('username')
          .eq('username', cleanUser)
          .maybeSingle();

        if (existing) {
          setAuthError('Bu kullanıcı adı alınmış, başka bir kullanıcı adı seçin.');
          setAuthBusy(false);
          return;
        }

        const { error: insErr } = await supabase.from('etml_open_players').insert([
          {
            username: cleanUser,
            password_hash: hashed,
            display_name: disp,
            favorite_team: formFavTeam
          }
        ]);

        if (insErr) {
          setAuthError('Kayıt sırasında hata oluştu: ' + insErr.message);
          setAuthBusy(false);
          return;
        }

        const sess: OpenLeagueSession = {
          username: cleanUser,
          displayName: disp,
          favoriteTeam: formFavTeam
        };
        localStorage.setItem(OPEN_SESSION_KEY, JSON.stringify(sess));
        setOpenUser(sess);
        setPlayersMap((prev) => ({
          ...prev,
          [cleanUser]: {
            username: cleanUser,
            display_name: disp,
            favorite_team: formFavTeam
          }
        }));
        setFormPassword('');
        setPredFilter('OPEN_ALL');
        setArenaTab('TAHMIN');
      } else {
        const { data: row, error: selErr } = await supabase
          .from('etml_open_players')
          .select('username, password_hash, display_name, favorite_team, is_active')
          .eq('username', cleanUser)
          .maybeSingle();

        if (selErr || !row || row.is_active === false || row.password_hash !== hashed) {
          setAuthError('Kullanıcı adı veya şifre hatalı.');
          setAuthBusy(false);
          return;
        }

        const sess: OpenLeagueSession = {
          username: row.username,
          displayName: row.display_name,
          favoriteTeam: row.favorite_team || 'GÖZTEPE'
        };
        localStorage.setItem(OPEN_SESSION_KEY, JSON.stringify(sess));
        setOpenUser(sess);
        setFormPassword('');
        setPredFilter('OPEN_ALL');
        setArenaTab('TAHMIN');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOpenLogout = () => {
    localStorage.removeItem(OPEN_SESSION_KEY);
    setOpenUser(null);
    setArenaTab('HESAP');
  };

  // Tahmin +/- Kaydetme (24 maçlık bültende en fazla 6 aynı skor kuralı dahil)
  const handleStepOpenPred = async (
    m: BulletinMatchItem,
    side: 'home' | 'away',
    delta: 1 | -1
  ) => {
    if (!openUser) {
      setArenaTab('HESAP');
      return;
    }
    const u = openUser.username;
    const pKey = `${u}-${m.week_num}-${m.id}`;
    const cur = openPredsMap[pKey] || '';

    let h = -1;
    let a = -1;
    if (cur.includes('-')) {
      const parts = cur.split('-');
      h = parseInt(parts[0], 10);
      a = parseInt(parts[1], 10);
    }

    if (isNaN(h) || isNaN(a) || h < 0 || a < 0) {
      if (delta === -1) return;
      h = 0;
      a = 0;
    } else if (delta === -1 && h === 0 && a === 0) {
      setSavingKey(pKey);
      await supabase
        .from('etml_open_predictions')
        .delete()
        .eq('username', u)
        .eq('week_num', m.week_num)
        .eq('match_index', m.id);
      setOpenPredsMap((prev) => {
        const copy = { ...prev };
        delete copy[pKey];
        return copy;
      });
      setSavingKey(null);
      return;
    } else {
      if (side === 'home') h = Math.min(15, Math.max(0, h + delta));
      else a = Math.min(15, Math.max(0, a + delta));
    }

    const nextScore = `${h}-${a}`;
    let sameBulletinCount = 0;
    for (let i = 1; i <= 24; i++) {
      if (i === m.id) continue;
      if (openPredsMap[`${u}-${m.week_num}-${i}`] === nextScore) {
        sameBulletinCount += 1;
      }
    }
    if (sameBulletinCount >= 6) {
      alert(
        `⚠️ DİKKAT ${openUser.displayName}!\nBir bültende aynı skoru (${nextScore}) en fazla 6 kez kullanabilirsiniz! (%25 Kuralı)`
      );
      return;
    }

    setOpenPredsMap((prev) => ({ ...prev, [pKey]: nextScore }));
    setSavingKey(pKey);
    await supabase.from('etml_open_predictions').upsert(
      [
        {
          username: u,
          week_num: m.week_num,
          match_index: m.id,
          predicted_score: nextScore,
          updated_at: new Date().toISOString()
        }
      ],
      { onConflict: 'username,week_num,match_index' }
    );
    setSavingKey(null);
  };

  // Maçları Açık / Girilen / Kapanan olarak ayır (Geçmiş maçlar tahmin ekranına karışmaz)
  const matchBuckets = useMemo(() => {
    const all = activeCycle?.matches || [];
    const u = openUser?.username || '';

    const openAll: BulletinMatchItem[] = [];
    const openEmpty: BulletinMatchItem[] = [];
    const filled: BulletinMatchItem[] = [];
    const closed: BulletinMatchItem[] = [];

    all.forEach((m) => {
      const res = resolveMatchResult(m);
      const hasPred = Boolean(u && openPredsMap[`${u}-${m.week_num}-${m.id}`]?.includes('-'));

      if (hasPred) filled.push(m);

      if (res.isOpenForPred) {
        openAll.push(m);
        if (!hasPred) openEmpty.push(m);
      } else {
        closed.push(m);
      }
    });

    return { openAll, openEmpty, filled, closed };
  }, [activeCycle, openUser, openPredsMap, liveMap, officialMatchMap, nowMs]);

  // Haftalık Sıralama ve Sadece 2 Şampiyonun Hesabı
  const { standings, masterChamp, skorChamp, finishedOrLiveCount } = useMemo(() => {
    const stats: Record<
      string,
      {
        username: string;
        displayName: string;
        favTeam: string;
        puan: number;
        skor: number;
        predCount: number;
      }
    > = {};

    Object.values(playersMap).forEach((p) => {
      const u = p.username.toLowerCase();
      stats[u] = {
        username: u,
        displayName: p.display_name || u,
        favTeam: p.favorite_team || '',
        puan: 0,
        skor: 0,
        predCount: 0
      };
    });

    let playedCount = 0;
    const allUsers = Object.keys(stats);

    (activeCycle?.matches || []).forEach((m) => {
      allUsers.forEach((u) => {
        if (openPredsMap[`${u}-${m.week_num}-${m.id}`]) {
          stats[u].predCount += 1;
        }
      });

      const res = resolveMatchResult(m);
      if ((!res.isFin && !res.isLive) || res.hScore === '-' || res.aScore === '-') return;
      playedCount += 1;

      const target = `${res.hScore}-${res.aScore}`;
      const winners = allUsers.filter(
        (u) => openPredsMap[`${u}-${m.week_num}-${m.id}`] === target
      );
      const pts = calcOpenPts(winners.length);

      winners.forEach((u) => {
        stats[u].puan += pts;
        stats[u].skor += 1;
      });
    });

    const rows = Object.values(stats).sort(
      (a, b) =>
        b.puan - a.puan ||
        b.skor - a.skor ||
        a.displayName.localeCompare(b.displayName, 'tr')
    );

    const bySkor = [...rows].sort(
      (a, b) =>
        b.skor - a.skor ||
        b.puan - a.puan ||
        a.displayName.localeCompare(b.displayName, 'tr')
    );

    return {
      standings: rows,
      masterChamp: rows[0] && rows[0].puan > 0 ? rows[0] : null,
      skorChamp: bySkor[0] && bySkor[0].skor > 0 ? bySkor[0] : null,
      finishedOrLiveCount: playedCount
    };
  }, [playersMap, openPredsMap, activeCycle, liveMap, officialMatchMap, nowMs]);

  if (!isOpen) return null;

  const visiblePredMatches =
    predFilter === 'OPEN_EMPTY'
      ? matchBuckets.openEmpty
      : predFilter === 'FILLED'
      ? matchBuckets.filled
      : predFilter === 'CLOSED'
      ? matchBuckets.closed
      : matchBuckets.openAll;

  return (
    <div className="fixed inset-0 z-[340] overflow-y-auto overflow-x-hidden bg-[#040917] text-slate-100 font-sans select-none">
      <div className="w-full max-w-[780px] mx-auto min-h-screen flex flex-col pb-16">
        {/* SABİT ÜST BAR */}
        <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#050c1d]/95 backdrop-blur-md">
          <div className="px-3.5 py-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10.5px] font-black uppercase shrink-0">
                  Admin Test
                </span>
                <h2 className="text-base sm:text-lg font-black tracking-tight truncate">
                  ETML Haftalık Açık Lig
                </h2>
              </div>
              <p className="text-xs text-slate-400 mt-0.5 truncate">
                Salı Başlar – Pazartesi Biter • Master Puan ve Skor Şampiyonluğu
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-rose-600 text-white text-xs sm:text-sm font-black flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <span>← Ana Lige Dön</span>
            </button>
          </div>

          {/* HAFTA DÖNGÜSÜ SEÇİCİ + AKTİF KULLANICI */}
          <div className="px-3.5 pb-2.5 flex flex-wrap items-center justify-between gap-2">
            <select
              value={selectedCycleKey}
              onChange={(e) => {
                setSelectedCycleKey(e.target.value);
                setPredFilter('OPEN_ALL');
              }}
              className="px-3 py-2 rounded-xl bg-[#0c1a38] border border-slate-700 text-xs sm:text-sm font-extrabold text-white outline-none cursor-pointer"
            >
              {weeklyCycles.map((c) => (
                <option key={c.key} value={c.key} className="bg-[#09142e] text-white">
                  {c.openCount > 0
                    ? `🟢 ${c.dateRangeText} (${c.openCount} Açık / ${c.matches.length} Maç)`
                    : `🏁 [Geçmiş] ${c.dateRangeText} (${c.matches.length} Maç Tamamlandı)`}
                </option>
              ))}
            </select>

            {openUser ? (
              <button
                type="button"
                onClick={() => setArenaTab('HESAP')}
                className="px-3.5 py-2 rounded-xl bg-[#00985f]/20 border border-[#26d07c]/60 text-[#4ade80] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>👤 {openUser.displayName}</span>
                <span className="text-xs text-slate-300">(@{openUser.username})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setArenaTab('HESAP')}
                className="px-3.5 py-2 rounded-xl bg-[#00985f] hover:bg-[#00b06f] text-white text-xs sm:text-sm font-black cursor-pointer"
              >
                🔑 Kayıt Ol / Giriş Yap
              </button>
            )}
          </div>

          {/* 3 BÜYÜK ANA SEKME */}
          <div className="px-3.5 pb-2.5 grid grid-cols-3 gap-2">
            {(
              [
                { id: 'TABLO', label: '🏆 Şampiyonlar & Tablo' },
                {
                  id: 'TAHMIN',
                  label: `🎯 Tahmin (${matchBuckets.openAll.length} Açık)`
                },
                { id: 'HESAP', label: openUser ? '👤 Hesap Değiştir' : '🔑 Kayıt / Giriş' }
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setArenaTab(t.id)}
                className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-black cursor-pointer transition-colors ${
                  arenaTab === t.id
                    ? 'bg-[#00985f] text-white shadow-md'
                    : 'bg-[#0c1a38]/80 border border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </header>

        {/* ANA İÇERİK */}
        <main className="flex-1 px-2.5 sm:px-3.5 pt-3 flex flex-col gap-3">
          {/* =============================================================== */}
          {/* SEKME 1: SADECE 2 HAFTALIK ŞAMPİYON + BÜYÜK PUAN TABLOSU        */}
          {/* =============================================================== */}
          {arenaTab === 'TABLO' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* 1. UNVAN: HAFTANIN MASTER ŞAMPİYONU */}
                <div className="rounded-2xl border border-amber-400/60 bg-gradient-to-br from-amber-500/20 via-[#0b1733] to-[#060d1f] p-4 flex items-center justify-between gap-3 shadow-lg">
                  <div className="min-w-0">
                    <div className="text-xs font-black uppercase tracking-wider text-amber-300">
                      🏆 Haftanın Master Şampiyonu
                    </div>
                    {masterChamp ? (
                      <div className="flex items-center gap-2.5 mt-2">
                        {getClubLogoUrl(masterChamp.favTeam) && (
                          <img
                            src={getClubLogoUrl(masterChamp.favTeam)}
                            alt=""
                            className="w-8 h-8 object-contain shrink-0"
                          />
                        )}
                        <span className="text-base sm:text-lg font-black text-white truncate">
                          {masterChamp.displayName}
                        </span>
                      </div>
                    ) : (
                      <div className="text-sm font-bold text-slate-400 mt-1.5">
                        Henüz puan oluşmadı
                      </div>
                    )}
                  </div>
                  <div className="px-3.5 py-2 rounded-xl bg-amber-400 text-slate-950 text-base font-black tabular-nums shrink-0">
                    {masterChamp ? `${masterChamp.puan} P` : '-'}
                  </div>
                </div>

                {/* 2. UNVAN: HAFTANIN SKOR ŞAMPİYONU */}
                <div className="rounded-2xl border border-[#26d07c]/60 bg-gradient-to-br from-[#00985f]/25 via-[#0b1733] to-[#060d1f] p-4 flex items-center justify-between gap-3 shadow-lg">
                  <div className="min-w-0">
                    <div className="text-xs font-black uppercase tracking-wider text-[#4ade80]">
                      ⚽ Haftanın Skor Şampiyonu
                    </div>
                    {skorChamp ? (
                      <div className="flex items-center gap-2.5 mt-2">
                        {getClubLogoUrl(skorChamp.favTeam) && (
                          <img
                            src={getClubLogoUrl(skorChamp.favTeam)}
                            alt=""
                            className="w-8 h-8 object-contain shrink-0"
                          />
                        )}
                        <span className="text-base sm:text-lg font-black text-white truncate">
                          {skorChamp.displayName}
                        </span>
                      </div>
                    ) : (
                      <div className="text-sm font-bold text-slate-400 mt-1.5">
                        Henüz tam skor yok
                      </div>
                    )}
                  </div>
                  <div className="px-3.5 py-2 rounded-xl bg-[#00985f] text-white text-base font-black tabular-nums shrink-0">
                    {skorChamp ? `${skorChamp.skor} Maç` : '-'}
                  </div>
                </div>
              </div>

              {/* HAFTALIK SIRALAMA TABLOSU */}
              <div className="rounded-2xl border border-slate-800 bg-[#071126] overflow-hidden shadow-lg">
                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-extrabold text-white">
                    Haftalık Açık Lig Sıralaması ({standings.length} Yarışmacı)
                  </span>
                  <span className="text-xs text-slate-400 font-bold tabular-nums">
                    Oynanan: {finishedOrLiveCount} / {activeCycle?.matches.length || 0} Maç
                  </span>
                </div>

                {loadingData ? (
                  <div className="p-10 text-center text-sm text-slate-400">Yükleniyor...</div>
                ) : standings.length === 0 ? (
                  <div className="p-10 text-center flex flex-col items-center gap-3">
                    <div className="text-sm text-slate-300 font-bold">
                      Henüz Açık Lig&apos;de kayıtlı yarışmacı yok.
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('REGISTER');
                        setArenaTab('HESAP');
                      }}
                      className="px-5 py-2.5 rounded-xl bg-[#00985f] text-white text-sm font-black cursor-pointer"
                    >
                      İlk Test Kullanıcısını Oluştur →
                    </button>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 text-xs sm:text-sm">
                        <th className="py-3 px-3 w-11 text-center font-black">#</th>
                        <th className="py-3 px-2 font-black">Yarışmacı</th>
                        <th className="py-3 px-2 w-18 text-center font-black">Tahmin</th>
                        <th className="py-3 px-2 w-18 text-center font-black">Skor</th>
                        <th className="py-3 px-3 w-20 text-center font-black bg-[#102a6b]/70 text-white">
                          Puan
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 text-sm sm:text-[15px]">
                      {standings.map((r, idx) => {
                        const logo = r.favTeam ? getClubLogoUrl(r.favTeam) : '';
                        const isMe = openUser?.username === r.username;
                        return (
                          <tr
                            key={r.username}
                            className={isMe ? 'bg-[#00985f]/15' : 'hover:bg-white/5'}
                          >
                            <td className="py-3 px-3 text-center font-black">{idx + 1}</td>
                            <td className="py-3 px-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {logo && (
                                  <img
                                    src={logo}
                                    alt=""
                                    className="w-6 h-6 object-contain shrink-0"
                                  />
                                )}
                                <span className="font-extrabold text-white truncate">
                                  {r.displayName}
                                </span>
                                <span className="text-xs text-slate-400 truncate">
                                  @{r.username}
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-2 text-center text-slate-300 font-bold">
                              {r.predCount}
                            </td>
                            <td className="py-3 px-2 text-center font-black text-[#4ade80]">
                              {r.skor}
                            </td>
                            <td className="py-3 px-3 text-center font-black text-base bg-[#102a6b]/45 text-white">
                              {r.puan}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}

          {/* =============================================================== */}
          {/* SEKME 2: ANA SİSTEMLE BİREBİR BÜYÜK STADYUM MAÇ TAHMİN KARTLARI */}
          {/* =============================================================== */}
          {arenaTab === 'TAHMIN' && (
            <div className="flex flex-col gap-3">
              {!openUser && (
                <div
                  onClick={() => setArenaTab('HESAP')}
                  className="rounded-2xl border border-amber-400/60 bg-amber-500/15 p-3.5 flex items-center justify-between gap-2 text-xs sm:text-sm cursor-pointer"
                >
                  <span className="font-extrabold text-amber-200">
                    Skor tahmini girmek için önce bir Açık Lig kullanıcı hesabıyla giriş yapın.
                  </span>
                  <span className="px-3.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-black shrink-0">
                    Hesap Aç →
                  </span>
                </div>
              )}

              {/* FİLTRE ÇUBUĞU: GEÇMİŞ MAÇLAR (KONYA / ÜMRANİYE VB.) OTOMATİK AYRILIR */}
              <div className="rounded-2xl border border-slate-800 bg-[#071126] p-2.5 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden tabular-nums">
                <button
                  type="button"
                  onClick={() => setPredFilter('OPEN_ALL')}
                  className={`shrink-0 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black border cursor-pointer transition-colors ${
                    predFilter === 'OPEN_ALL'
                      ? 'bg-[#00985f] text-white border-[#26d07c]'
                      : 'bg-[#040917] text-slate-300 border-slate-800'
                  }`}
                >
                  🎯 Açık Maçlar ({matchBuckets.openAll.length})
                </button>

                {openUser && (
                  <button
                    type="button"
                    onClick={() => setPredFilter('OPEN_EMPTY')}
                    className={`shrink-0 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black border cursor-pointer transition-colors ${
                      predFilter === 'OPEN_EMPTY'
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-[#040917] text-slate-300 border-slate-800'
                    }`}
                  >
                    ⏳ Boş Kalanlar ({matchBuckets.openEmpty.length})
                  </button>
                )}

                {openUser && (
                  <button
                    type="button"
                    onClick={() => setPredFilter('FILLED')}
                    className={`shrink-0 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black border cursor-pointer transition-colors ${
                      predFilter === 'FILLED'
                        ? 'bg-[#15368a] text-white border-sky-400'
                        : 'bg-[#040917] text-slate-300 border-slate-800'
                    }`}
                  >
                    ✅ Tahminlerim ({matchBuckets.filled.length})
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setPredFilter('CLOSED')}
                  className={`shrink-0 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black border cursor-pointer transition-colors ${
                    predFilter === 'CLOSED'
                      ? 'bg-slate-700 text-white border-slate-500'
                      : 'bg-[#040917] text-slate-400 border-slate-800'
                  }`}
                >
                  🔒 Kapanan / Biten ({matchBuckets.closed.length})
                </button>
              </div>

              {visiblePredMatches.length === 0 ? (
                <div className="rounded-2xl border border-slate-800 bg-[#071126] p-10 text-center flex flex-col items-center gap-3">
                  <div className="text-sm sm:text-base font-extrabold text-slate-200">
                    {predFilter === 'OPEN_EMPTY'
                      ? '✅ Bu haftadaki tüm açık maçlara tahmin girdiniz!'
                      : predFilter === 'OPEN_ALL'
                      ? 'Bu hafta döngüsünde tahmine açık maç kalmadı (tüm maçlar başladı veya tamamlandı).'
                      : predFilter === 'FILLED'
                      ? 'Bu haftada henüz tahmin girdiğiniz maç bulunmuyor.'
                      : 'Bu haftada henüz kapanan veya biten maç yok.'}
                  </div>
                  {predFilter !== 'CLOSED' && matchBuckets.closed.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPredFilter('CLOSED')}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-bold cursor-pointer"
                    >
                      Oynanan / Biten Maçları Gör ({matchBuckets.closed.length}) →
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-3.5">
                  {visiblePredMatches.map((m) => {
                    const th = getEliteTheme(m.category, m.homeTeam, m.awayTeam);
                    const homeCrest = getClubLogoUrl(m.homeTeam) || th.homeLogo;
                    const awayCrest = getClubLogoUrl(m.awayTeam) || th.awayLogo;
                    const res = resolveMatchResult(m);
                    const skin = getStadiumCardSkin(m.category, res.isTff);

                    const pKey = openUser ? `${openUser.username}-${m.week_num}-${m.id}` : '';
                    const mySaved = pKey ? openPredsMap[pKey] || '' : '';
                    const [myH, myA] = mySaved.includes('-') ? mySaved.split('-') : ['-', '-'];

                    const hasRealScore =
                      (res.isLive || res.isFin) && res.hScore !== '-' && res.aScore !== '-';
                    const isExactHit =
                      hasRealScore && mySaved === `${res.hScore}-${res.aScore}`;

                    let quotaUsed = 0;
                    if (openUser && mySaved) {
                      for (let i = 1; i <= 24; i++) {
                        if (openPredsMap[`${openUser.username}-${m.week_num}-${i}`] === mySaved) {
                          quotaUsed += 1;
                        }
                      }
                    }

                    const countdownTxt = formatCountdown(res.remainMs);

                    return (
                      <div
                        key={`open-card-${m.week_num}-${m.id}`}
                        className={`relative overflow-hidden rounded-[26px] border-2 ${skin.cardCls} p-4 sm:p-5 text-white flex flex-col gap-3`}
                      >
                        {/* 1) ÜST HAFTA • MAÇ • TARİH • SAAT */}
                        <div className="relative z-10 text-center text-xs sm:text-[13.5px] font-extrabold tracking-wide text-slate-100 tabular-nums">
                          {m.week_num}. Hafta {m.id}. Maç • {m.date}
                          {m.time ? ` • ${m.time}` : ''}
                        </div>

                        {/* 2) TURNUVA / LİG ŞERİDİ */}
                        <div
                          className={`relative z-10 w-full py-2 px-4 rounded-full border text-center text-xs sm:text-[13.5px] font-extrabold tracking-wide truncate ${skin.bannerCls}`}
                        >
                          {m.category}
                        </div>

                        {/* 3) ORTA SAAT VEYA CANLI / MS ROZETİ */}
                        <div className="relative z-10 flex justify-center pt-0.5 tabular-nums">
                          {res.isLive ? (
                            <span className="px-4 py-1 rounded-full bg-[#00985f] text-white text-xs sm:text-sm font-black animate-pulse">
                              ● CANLI • {res.hScore} - {res.aScore}
                            </span>
                          ) : res.isFin ? (
                            <span className="px-4 py-1 rounded-full bg-slate-900/90 border border-slate-500/80 text-slate-100 text-xs sm:text-sm font-black">
                              MS • {res.hScore} - {res.aScore}
                            </span>
                          ) : (
                            <span className="px-4 py-1 rounded-full bg-black/50 border border-white/20 text-slate-100 text-xs sm:text-sm font-extrabold">
                              🕒 {m.time || '20:00'}
                            </span>
                          )}
                        </div>

                        {/* 4) BÜYÜK KULÜP ARMALARI VE DİKEY (+ / SKOR / −) TAHMİN KONSOLU */}
                        <div className="relative z-10 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5 sm:gap-4 py-1">
                          {/* EV SAHİBİ */}
                          <div className="flex flex-col items-center gap-2.5 min-w-0">
                            <img
                              src={homeCrest}
                              alt={m.homeTeam}
                              onError={(e) => {
                                if (th.homeLogo && e.currentTarget.src !== th.homeLogo) {
                                  e.currentTarget.src = th.homeLogo;
                                }
                              }}
                              className="w-[72px] h-[72px] sm:w-[88px] sm:h-[88px] object-contain shrink-0 drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
                              loading="lazy"
                            />
                            <span className="text-[13.5px] sm:text-[15.5px] font-extrabold text-white text-center leading-tight line-clamp-2 drop-shadow">
                              {m.homeTeam}
                            </span>
                          </div>

                          {/* ORTA DİKEY TAHMİN KUTUSU */}
                          <div
                            className={`rounded-2xl border ${skin.consoleCls} px-2.5 sm:px-3.5 py-2.5 shadow-[inset_0_0_18px_rgba(0,0,0,0.75)] flex items-center justify-center gap-2 sm:gap-2.5 tabular-nums`}
                          >
                            {res.canEdit ? (
                              <>
                                <div className="w-[48px] sm:w-[54px] rounded-xl overflow-hidden border border-white/10 bg-[#070f1f] flex flex-col items-stretch shadow">
                                  <button
                                    type="button"
                                    onClick={() => handleStepOpenPred(m, 'home', 1)}
                                    className="h-10 bg-[#10b981] hover:bg-[#059669] active:scale-95 text-[#031a10] text-xl font-black flex items-center justify-center cursor-pointer transition-colors"
                                  >
                                    +
                                  </button>
                                  <div className="h-11 bg-[#050a14] text-amber-400 text-2xl font-black flex items-center justify-center">
                                    {myH}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleStepOpenPred(m, 'home', -1)}
                                    className="h-10 bg-[#101c33] hover:bg-[#18294a] active:scale-95 border-t border-white/5 text-slate-200 text-xl font-black flex items-center justify-center cursor-pointer transition-colors"
                                  >
                                    −
                                  </button>
                                </div>

                                <span className="text-xl font-black text-slate-300">:</span>

                                <div className="w-[48px] sm:w-[54px] rounded-xl overflow-hidden border border-white/10 bg-[#070f1f] flex flex-col items-stretch shadow">
                                  <button
                                    type="button"
                                    onClick={() => handleStepOpenPred(m, 'away', 1)}
                                    className="h-10 bg-[#10b981] hover:bg-[#059669] active:scale-95 text-[#031a10] text-xl font-black flex items-center justify-center cursor-pointer transition-colors"
                                  >
                                    +
                                  </button>
                                  <div className="h-11 bg-[#050a14] text-amber-400 text-2xl font-black flex items-center justify-center">
                                    {myA}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleStepOpenPred(m, 'away', -1)}
                                    className="h-10 bg-[#101c33] hover:bg-[#18294a] active:scale-95 border-t border-white/5 text-slate-200 text-xl font-black flex items-center justify-center cursor-pointer transition-colors"
                                  >
                                    −
                                  </button>
                                </div>
                              </>
                            ) : (
                              <div
                                onClick={() => {
                                  if (!openUser && res.isOpenForPred) setArenaTab('HESAP');
                                }}
                                className={`px-2 py-3 flex items-center justify-center gap-2 ${
                                  !openUser && res.isOpenForPred ? 'cursor-pointer' : ''
                                }`}
                              >
                                <div
                                  className={`w-[44px] h-12 rounded-xl border ${
                                    isExactHit
                                      ? 'border-[#26d07c] bg-[#00985f]/25 text-[#4ade80]'
                                      : 'border-white/15 bg-[#050a14] text-amber-400'
                                  } text-2xl font-black flex items-center justify-center`}
                                >
                                  {myH}
                                </div>
                                <span className="text-xl font-black text-slate-400">:</span>
                                <div
                                  className={`w-[44px] h-12 rounded-xl border ${
                                    isExactHit
                                      ? 'border-[#26d07c] bg-[#00985f]/25 text-[#4ade80]'
                                      : 'border-white/15 bg-[#050a14] text-amber-400'
                                  } text-2xl font-black flex items-center justify-center`}
                                >
                                  {myA}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* DEPLASMAN */}
                          <div className="flex flex-col items-center gap-2.5 min-w-0">
                            <img
                              src={awayCrest}
                              alt={m.awayTeam}
                              onError={(e) => {
                                if (th.awayLogo && e.currentTarget.src !== th.awayLogo) {
                                  e.currentTarget.src = th.awayLogo;
                                }
                              }}
                              className="w-[72px] h-[72px] sm:w-[88px] sm:h-[88px] object-contain shrink-0 drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
                              loading="lazy"
                            />
                            <span className="text-[13.5px] sm:text-[15.5px] font-extrabold text-white text-center leading-tight line-clamp-2 drop-shadow">
                              {m.awayTeam}
                            </span>
                          </div>
                        </div>

                        {/* 5) GERİ SAYIM KUTUSU */}
                        <div className="relative z-10 flex justify-center">
                          {countdownTxt ? (
                            <div className="px-5 py-2 rounded-xl bg-black/55 border border-white/15 text-sky-300 text-xs sm:text-sm font-mono font-extrabold tracking-wider tabular-nums shadow-inner">
                              ⏱ {countdownTxt}
                            </div>
                          ) : (
                            <div
                              className={`px-4 py-1.5 rounded-xl border text-xs sm:text-sm font-extrabold tabular-nums ${
                                isExactHit
                                  ? 'bg-[#00985f]/30 border-[#26d07c]/65 text-[#4ade80]'
                                  : 'bg-black/55 border-white/15 text-slate-300'
                              }`}
                            >
                              {isExactHit
                                ? '🎯 Tam İsabet!'
                                : res.isFin
                                ? 'Müsabaka Tamamlandı'
                                : '🔒 Tahmin Süresi Doldu'}
                            </div>
                          )}
                        </div>

                        {/* 6) ALT MÜHÜR VE KOTA ÇİZGİSİ */}
                        <div className="relative z-10 pt-2.5 border-t border-white/15 flex items-center justify-between gap-2 text-xs sm:text-[13px] font-extrabold tabular-nums">
                          <div>
                            {savingKey === pKey ? (
                              <span className="text-amber-300">⏳ Kaydediliyor...</span>
                            ) : mySaved ? (
                              <span className={quotaUsed >= 6 ? 'text-amber-300' : 'text-[#34d399]'}>
                                ✓ Otomatik Mühürlü • Kota: {quotaUsed}/6
                              </span>
                            ) : !openUser && res.isOpenForPred ? (
                              <button
                                type="button"
                                onClick={() => setArenaTab('HESAP')}
                                className="text-amber-300 underline cursor-pointer"
                              >
                                Giriş yapıp skor girin →
                              </button>
                            ) : (
                              <span className="text-slate-300/80">Skor girilmedi</span>
                            )}
                          </div>

                          <span
                            className={`px-3 py-1 rounded-full text-[10.5px] font-black tracking-wide border ${skin.poolCls}`}
                          >
                            {res.isTff ? '🇹🇷 TFF MAÇI' : '🌍 FIFA MAÇI'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* SEKME 3: KULLANICI ADI & ŞİFRE KAYIT / GİRİŞ                    */}
          {/* =============================================================== */}
          {arenaTab === 'HESAP' && (
            <div className="max-w-md w-full mx-auto py-3 flex flex-col gap-3.5">
              {openUser && (
                <div className="rounded-2xl border border-[#26d07c]/50 bg-[#00985f]/15 p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-[#4ade80] font-bold">Aktif Açık Lig Hesabı</div>
                    <div className="text-base font-black text-white mt-0.5">
                      {openUser.displayName}
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5">
                      @{openUser.username} • {openUser.favoriteTeam}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenLogout}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-black cursor-pointer"
                  >
                    Çıkış Yap
                  </button>
                </div>
              )}

              <div className="rounded-2xl border border-slate-800 bg-[#071126] p-5 flex flex-col gap-3.5 shadow-lg">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#040917] border border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError('');
                      setAuthMode('LOGIN');
                    }}
                    className={`py-2 rounded-lg text-xs sm:text-sm font-black cursor-pointer ${
                      authMode === 'LOGIN' ? 'bg-[#00985f] text-white' : 'text-slate-400'
                    }`}
                  >
                    Giriş Yap
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError('');
                      setAuthMode('REGISTER');
                    }}
                    className={`py-2 rounded-lg text-xs sm:text-sm font-black cursor-pointer ${
                      authMode === 'REGISTER' ? 'bg-[#00985f] text-white' : 'text-slate-400'
                    }`}
                  >
                    Yeni Kayıt Oluştur
                  </button>
                </div>

                <form onSubmit={handleAuthSubmit} className="flex flex-col gap-3">
                  <input
                    type="text"
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="Kullanıcı adı (örn: izmir35)"
                    className="w-full px-4 py-3 rounded-xl bg-[#040917] border border-slate-700 text-sm font-bold text-white outline-none"
                  />

                  {authMode === 'REGISTER' && (
                    <>
                      <input
                        type="text"
                        value={formDisplayName}
                        onChange={(e) => setFormDisplayName(e.target.value)}
                        placeholder="Görünen Ad Soyad / Mahlas"
                        className="w-full px-4 py-3 rounded-xl bg-[#040917] border border-slate-700 text-sm font-bold text-white outline-none"
                      />

                      <select
                        value={formFavTeam}
                        onChange={(e) => setFormFavTeam(e.target.value)}
                        className="w-full px-4 py-3 rounded-xl bg-[#040917] border border-slate-700 text-sm font-bold text-white outline-none cursor-pointer"
                      >
                        {CLUB_CHOICES.map((c) => (
                          <option key={c} value={c} className="bg-[#09142e] text-white">
                            Arma: {c}
                          </option>
                        ))}
                      </select>
                    </>
                  )}

                  <input
                    type="password"
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder="Şifre (en az 4 karakter)"
                    className="w-full px-4 py-3 rounded-xl bg-[#040917] border border-slate-700 text-sm font-bold text-white outline-none"
                  />

                  {authError && (
                    <div className="text-xs font-bold text-rose-400 text-center">{authError}</div>
                  )}

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="mt-1 w-full py-3 rounded-xl bg-[#00985f] hover:bg-[#00b06f] disabled:opacity-50 text-white text-sm font-black cursor-pointer"
                  >
                    {authBusy
                      ? 'İşleniyor...'
                      : authMode === 'REGISTER'
                      ? 'Hesabı Oluştur ve Katıl'
                      : 'Açık Lig Girişi Yap'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}