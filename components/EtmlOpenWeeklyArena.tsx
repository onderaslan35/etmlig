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
  return `${dd}.${mm}.${dt.getFullYear()}`;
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

  // Bültendeki maçları Salı (00:00) – Pazartesi (23:59) haftalık döngülerine ayır
  const weeklyCycles = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        startMs: number;
        endMs: number;
        label: string;
        matches: BulletinMatchItem[];
      }
    >();

    bulletinMatches.forEach((m) => {
      if (!m.date) return;
      const dt = parseDateLocal(m.date);
      if (isNaN(dt.getTime())) return;
      dt.setHours(0, 0, 0, 0);

      // Salı = 2. Maçın tarihinden geriye en yakın Salı gününü bul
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
          label: `${formatShortDate(tue)} Salı – ${formatShortDate(mon)} Pzt`,
          matches: []
        });
      }
      map.get(key)!.matches.push(m);
    });

    const list = Array.from(map.values()).sort((a, b) => b.startMs - a.startMs);
    list.forEach((c) => {
      c.matches.sort(
        (a, b) =>
          getMatchTimeMs(a.date, a.time) - getMatchTimeMs(b.date, b.time) ||
          a.week_num - b.week_num ||
          a.id - b.id
      );
    });
    return list;
  }, [bulletinMatches]);

  useEffect(() => {
    if (weeklyCycles.length === 0) return;
    if (selectedCycleKey && weeklyCycles.some((c) => c.key === selectedCycleKey)) return;

    const current =
      weeklyCycles.find((c) => nowMs >= c.startMs && nowMs <= c.endMs) || weeklyCycles[0];
    if (current) setSelectedCycleKey(current.key);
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

  // Maç skor ve durum okuma
  const resolveMatchResult = (m: BulletinMatchItem) => {
    const uidStr = String(getUniqueMatchId(m.week_num, m.id));
    const off = officialMatchMap[uidStr];
    const lv = liveMap[uidStr];
    const kMs = getMatchTimeMs(m.date, m.time);

    const isFin =
      off?.status === 'FINISHED' ||
      ['FINISHED', 'FT', 'AET', 'PEN', 'WAITING_APPROVAL'].includes(String(lv?.status || ''));
    const isLive =
      !isFin && ['LIVE', '1H', '2H', 'HT', 'ET', 'P'].includes(String(lv?.status || ''));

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

    const canEdit = Boolean(openUser) && !isLive && !isFin && kMs > 0 && nowMs < kMs - 60_000;
    return { isFin, isLive, hScore, aScore, canEdit };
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
      alert(`Bir bültende aynı skoru (${nextScore}) en fazla 6 kez kullanabilirsiniz.`);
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

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[340] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 font-sans select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] rounded-3xl border border-[#26d07c]/40 bg-[#060d1f] text-slate-100 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* ÜST BAŞLIK (SADECE ADMİN ÖNİZLEME ETİKETLİ) */}
        <div className="px-4 py-3.5 border-b border-slate-800 bg-[#09142e] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase">
                Sadece Admin Test
              </span>
              <h2 className="text-sm sm:text-base font-black tracking-tight truncate">
                ETML Haftalık Açık Lig (Salı – Pazartesi)
              </h2>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
              54 kişilik Elit Lig&apos;den bağımsız test alanı • Sadece Puan ve Skor Şampiyonu
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-rose-600 text-white text-xs font-black flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            ✕
          </button>
        </div>

        {/* HAFTA DÖNGÜSÜ SEÇİCİ + AKTİF TEST HESABI BARI */}
        <div className="px-4 py-2.5 border-b border-slate-800 bg-[#050a18] flex flex-wrap items-center justify-between gap-2 text-xs">
          <select
            value={selectedCycleKey}
            onChange={(e) => setSelectedCycleKey(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-[#0c1a38] border border-slate-700 text-xs font-extrabold text-white outline-none cursor-pointer"
          >
            {weeklyCycles.map((c) => (
              <option key={c.key} value={c.key} className="bg-[#09142e] text-white">
                📅 {c.label} ({c.matches.length} Maç)
              </option>
            ))}
          </select>

          {openUser ? (
            <button
              type="button"
              onClick={() => setArenaTab('HESAP')}
              className="px-3 py-1.5 rounded-xl bg-[#00985f]/20 border border-[#26d07c]/50 text-[#4ade80] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>👤 {openUser.displayName}</span>
              <span className="text-[10px] text-slate-300">(@{openUser.username})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setArenaTab('HESAP')}
              className="px-3 py-1.5 rounded-xl bg-[#00985f] hover:bg-[#00b06f] text-white font-extrabold cursor-pointer"
            >
              🔑 Kayıt Ol / Giriş Yap
            </button>
          )}
        </div>

        {/* 3 ALT SEKME */}
        <div className="px-4 py-2 border-b border-slate-800 grid grid-cols-3 gap-1.5 bg-[#071024]">
          {(
            [
              { id: 'TABLO', label: '🏆 Şampiyonlar & Tablo' },
              {
                id: 'TAHMIN',
                label: `🎯 Tahmin (${activeCycle?.matches.length || 0})`
              },
              { id: 'HESAP', label: openUser ? '👤 Hesap Değiştir' : '🔑 Kayıt / Giriş' }
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setArenaTab(t.id)}
              className={`py-2 px-2 rounded-xl text-[11px] sm:text-xs font-black cursor-pointer transition-colors ${
                arenaTab === t.id
                  ? 'bg-[#00985f] text-white shadow'
                  : 'bg-[#0c1a38]/60 text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* İÇERİK GÖVDESİ */}
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
          {/* SEKME 1: SADECE 2 HAFTALIK ŞAMPİYON + PUAN TABLOSU */}
          {arenaTab === 'TABLO' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* 1. UNVAN: HAFTANIN MASTER PUAN ŞAMPİYONU */}
                <div className="rounded-2xl border border-amber-400/50 bg-gradient-to-br from-amber-500/15 via-[#0b1733] to-[#060d1f] p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                      🏆 Haftanın Master Şampiyonu
                    </div>
                    {masterChamp ? (
                      <div className="flex items-center gap-2 mt-1.5">
                        {getClubLogoUrl(masterChamp.favTeam) && (
                          <img
                            src={getClubLogoUrl(masterChamp.favTeam)}
                            alt=""
                            className="w-6 h-6 object-contain shrink-0"
                          />
                        )}
                        <span className="text-sm font-black text-white truncate">
                          {masterChamp.displayName}
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs font-bold text-slate-400 mt-1">
                        Henüz puan oluşmadı
                      </div>
                    )}
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-sm font-black tabular-nums shrink-0">
                    {masterChamp ? `${masterChamp.puan} P` : '-'}
                  </div>
                </div>

                {/* 2. UNVAN: HAFTANIN SKOR ŞAMPİYONU (EN FAZLA MAÇ BİLEN) */}
                <div className="rounded-2xl border border-[#26d07c]/50 bg-gradient-to-br from-[#00985f]/20 via-[#0b1733] to-[#060d1f] p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase tracking-wider text-[#4ade80]">
                      ⚽ Haftanın Skor Şampiyonu
                    </div>
                    {skorChamp ? (
                      <div className="flex items-center gap-2 mt-1.5">
                        {getClubLogoUrl(skorChamp.favTeam) && (
                          <img
                            src={getClubLogoUrl(skorChamp.favTeam)}
                            alt=""
                            className="w-6 h-6 object-contain shrink-0"
                          />
                        )}
                        <span className="text-sm font-black text-white truncate">
                          {skorChamp.displayName}
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs font-bold text-slate-400 mt-1">
                        Henüz tam skor yok
                      </div>
                    )}
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-[#00985f] text-white text-sm font-black tabular-nums shrink-0">
                    {skorChamp ? `${skorChamp.skor} Maç` : '-'}
                  </div>
                </div>
              </div>

              {/* AÇIK LİG HAFTALIK SIRALAMA TABLOSU */}
              <div className="rounded-2xl border border-slate-800 bg-[#081229] overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between text-xs">
                  <span className="font-extrabold text-slate-200">
                    Haftalık Açık Lig Sıralaması ({standings.length} Kayıtlı Yarışmacı)
                  </span>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    Sonuçlanan/Canlı: {finishedOrLiveCount}/{activeCycle?.matches.length || 0}
                  </span>
                </div>

                {loadingData ? (
                  <div className="p-8 text-center text-xs text-slate-400">Yükleniyor...</div>
                ) : standings.length === 0 ? (
                  <div className="p-8 text-center flex flex-col items-center gap-2.5">
                    <div className="text-xs text-slate-300 font-bold">
                      Henüz Açık Lig&apos;de kayıtlı yarışmacı yok.
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('REGISTER');
                        setArenaTab('HESAP');
                      }}
                      className="px-4 py-2 rounded-xl bg-[#00985f] text-white text-xs font-black cursor-pointer"
                    >
                      İlk Test Kullanıcısını Oluştur →
                    </button>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse tabular-nums text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 text-[11px]">
                        <th className="py-2.5 px-2.5 w-9 text-center font-black">#</th>
                        <th className="py-2.5 px-2 font-black">Yarışmacı</th>
                        <th className="py-2.5 px-2 w-16 text-center font-black">Tahmin</th>
                        <th className="py-2.5 px-2 w-16 text-center font-black">Skor</th>
                        <th className="py-2.5 px-2.5 w-16 text-center font-black bg-[#102a6b]/60 text-white">
                          Puan
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {standings.map((r, idx) => {
                        const logo = r.favTeam ? getClubLogoUrl(r.favTeam) : '';
                        const isMe = openUser?.username === r.username;
                        return (
                          <tr
                            key={r.username}
                            className={isMe ? 'bg-[#00985f]/15' : 'hover:bg-white/5'}
                          >
                            <td className="py-2.5 px-2.5 text-center font-black">{idx + 1}</td>
                            <td className="py-2.5 px-2">
                              <div className="flex items-center gap-2 min-w-0">
                                {logo && (
                                  <img
                                    src={logo}
                                    alt=""
                                    className="w-5 h-5 object-contain shrink-0"
                                  />
                                )}
                                <span className="font-bold text-white truncate">
                                  {r.displayName}
                                </span>
                                <span className="text-[10px] text-slate-400 truncate">
                                  @{r.username}
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-center text-slate-400 font-semibold">
                              {r.predCount}
                            </td>
                            <td className="py-2.5 px-2 text-center font-black text-[#4ade80]">
                              {r.skor}
                            </td>
                            <td className="py-2.5 px-2.5 text-center font-black text-sm bg-[#102a6b]/40 text-white">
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

          {/* SEKME 2: HAFTALIK MAÇ TAHMİNLERİ */}
          {arenaTab === 'TAHMIN' && (
            <div className="flex flex-col gap-2">
              {!openUser && (
                <div
                  onClick={() => setArenaTab('HESAP')}
                  className="rounded-2xl border border-amber-400/50 bg-amber-500/10 p-3 flex items-center justify-between gap-2 text-xs cursor-pointer"
                >
                  <span className="font-bold text-amber-200">
                    Tahmin testi yapmak için önce bir Açık Lig kullanıcı adı oluşturun.
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-amber-400 text-slate-950 font-black shrink-0">
                    Hesap Aç →
                  </span>
                </div>
              )}

              {(activeCycle?.matches || []).map((m) => {
                const th = getEliteTheme(m.category, m.homeTeam, m.awayTeam);
                const res = resolveMatchResult(m);
                const pKey = openUser ? `${openUser.username}-${m.week_num}-${m.id}` : '';
                const saved = pKey ? openPredsMap[pKey] || '' : '';
                const [pH, pA] = saved.includes('-') ? saved.split('-') : ['-', '-'];
                const isHit =
                  (res.isLive || res.isFin) &&
                  res.hScore !== '-' &&
                  saved === `${res.hScore}-${res.aScore}`;

                return (
                  <div
                    key={`${m.week_num}-${m.id}`}
                    className={`rounded-2xl border px-3 py-2.5 flex flex-col gap-2 ${
                      isHit
                        ? 'border-[#26d07c] bg-[#00985f]/15'
                        : 'border-slate-800 bg-[#081229]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10.5px] text-slate-400 font-bold tabular-nums">
                      <span className="truncate">{m.category}</span>
                      <span>
                        {m.date} • {m.time}
                        {res.isLive
                          ? ` • CANLI (${res.hScore}-${res.aScore})`
                          : res.isFin
                          ? ` • MS (${res.hScore}-${res.aScore})`
                          : ''}
                      </span>
                    </div>

                    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                      <div className="flex items-center justify-end gap-2 min-w-0">
                        <span className="text-xs font-extrabold text-right truncate">
                          {m.homeTeam}
                        </span>
                        <img
                          src={th.homeLogo}
                          alt=""
                          className="w-6 h-6 object-contain shrink-0"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 tabular-nums">
                        {res.canEdit ? (
                          <>
                            <div className="flex items-center rounded-xl border border-slate-700 bg-[#050a18] overflow-hidden">
                              <button
                                type="button"
                                onClick={() => handleStepOpenPred(m, 'home', -1)}
                                className="w-6 h-7 text-xs font-black text-slate-300 hover:bg-white/10 cursor-pointer"
                              >
                                −
                              </button>
                              <span className="w-6 text-center text-xs font-black text-amber-300">
                                {pH}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleStepOpenPred(m, 'home', 1)}
                                className="w-6 h-7 text-xs font-black text-[#4ade80] hover:bg-white/10 cursor-pointer"
                              >
                                +
                              </button>
                            </div>

                            <span className="text-xs font-black text-slate-500">:</span>

                            <div className="flex items-center rounded-xl border border-slate-700 bg-[#050a18] overflow-hidden">
                              <button
                                type="button"
                                onClick={() => handleStepOpenPred(m, 'away', -1)}
                                className="w-6 h-7 text-xs font-black text-slate-300 hover:bg-white/10 cursor-pointer"
                              >
                                −
                              </button>
                              <span className="w-6 text-center text-xs font-black text-amber-300">
                                {pA}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleStepOpenPred(m, 'away', 1)}
                                className="w-6 h-7 text-xs font-black text-[#4ade80] hover:bg-white/10 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </>
                        ) : (
                          <span className="px-3 py-1 rounded-xl bg-[#050a18] border border-slate-700 text-xs font-black text-amber-300">
                            {saved || '- : -'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-start gap-2 min-w-0">
                        <img
                          src={th.awayLogo}
                          alt=""
                          className="w-6 h-6 object-contain shrink-0"
                        />
                        <span className="text-xs font-extrabold text-left truncate">
                          {m.awayTeam}
                        </span>
                      </div>
                    </div>

                    {savingKey === pKey && (
                      <div className="text-[10px] text-center text-amber-300 font-bold">
                        Kaydediliyor...
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* SEKME 3: KULLANICI ADI & ŞİFRE KAYIT / GİRİŞ */}
          {arenaTab === 'HESAP' && (
            <div className="max-w-sm w-full mx-auto py-2 flex flex-col gap-3">
              {openUser && (
                <div className="rounded-2xl border border-[#26d07c]/45 bg-[#00985f]/15 p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-[#4ade80] font-bold">Aktif Açık Lig Hesabı</div>
                    <div className="text-sm font-black text-white">{openUser.displayName}</div>
                    <div className="text-[11px] text-slate-300">
                      @{openUser.username} • {openUser.favoriteTeam}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenLogout}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer"
                  >
                    Çıkış Yap
                  </button>
                </div>
              )}

              <div className="rounded-2xl border border-slate-800 bg-[#081229] p-4 flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#050a18] border border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError('');
                      setAuthMode('LOGIN');
                    }}
                    className={`py-1.5 rounded-lg text-xs font-black cursor-pointer ${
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
                    className={`py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                      authMode === 'REGISTER' ? 'bg-[#00985f] text-white' : 'text-slate-400'
                    }`}
                  >
                    Yeni Kayıt Oluştur
                  </button>
                </div>

                <form onSubmit={handleAuthSubmit} className="flex flex-col gap-2.5">
                  <input
                    type="text"
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="Kullanıcı adı (örn: izmir35)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050a18] border border-slate-700 text-xs font-bold text-white outline-none"
                  />

                  {authMode === 'REGISTER' && (
                    <>
                      <input
                        type="text"
                        value={formDisplayName}
                        onChange={(e) => setFormDisplayName(e.target.value)}
                        placeholder="Görünen Ad Soyad / Mahlas"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#050a18] border border-slate-700 text-xs font-bold text-white outline-none"
                      />

                      <select
                        value={formFavTeam}
                        onChange={(e) => setFormFavTeam(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#050a18] border border-slate-700 text-xs font-bold text-white outline-none cursor-pointer"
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
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050a18] border border-slate-700 text-xs font-bold text-white outline-none"
                  />

                  {authError && (
                    <div className="text-[11.5px] font-bold text-rose-400 text-center">
                      {authError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="mt-1 w-full py-2.5 rounded-xl bg-[#00985f] hover:bg-[#00b06f] disabled:opacity-50 text-white text-xs font-black cursor-pointer"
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
        </div>
      </div>
    </div>
  );
}