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

interface OpenPlayerRow {
  auth_user_id: string;
  open_uid: string;
  email: string;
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

function buildOpenUidFromAuthId(authId: string): string {
  return `G${authId.replace(/-/g, '').slice(0, 9).toUpperCase()}`;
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
  onOpenFantasy,
  initialTab,
  elitePlayerName,
  bulletinMatches,
  liveMap,
  officialMatchMap,
  nowMs
}: {
  isOpen: boolean;
  onClose: () => void;
  onOpenFantasy?: () => void;
  initialTab?: 'TABLO' | 'TAHMIN' | 'HESAP';
  elitePlayerName?: string;
  bulletinMatches: BulletinMatchItem[];
  liveMap: Record<string, any>;
  officialMatchMap: Record<string, any>;
  nowMs: number;
}) {
  const [authUser, setAuthUser] = useState<any | null>(null);
  const [myProfile, setMyProfile] = useState<OpenPlayerRow | null>(null);
  const [arenaTab, setArenaTab] = useState<'TABLO' | 'TAHMIN' | 'HESAP'>('TABLO');
  const [predFilter, setPredFilter] = useState<'OPEN_ALL' | 'OPEN_EMPTY' | 'FILLED' | 'CLOSED'>(
    'OPEN_ALL'
  );
  const [emailMode, setEmailMode] = useState<'LOGIN' | 'REGISTER'>('REGISTER');

  // Form alanları
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formFavTeam, setFormFavTeam] = useState('GÖZTEPE');
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Veritabanı verileri
  const [playersMap, setPlayersMap] = useState<Record<string, OpenPlayerRow>>({});
  const [openPredsMap, setOpenPredsMap] = useState<Record<string, string>>({});
  const [loadingData, setLoadingData] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [selectedCycleKey, setSelectedCycleKey] = useState<string>('');

  useEffect(() => {
    if (isOpen && initialTab) {
      setArenaTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // Supabase Auth oturumunu dinle
  useEffect(() => {
    let active = true;

    const loadAuth = async () => {
      const { data } = await supabase.auth.getUser();
      if (!active) return;
      const u = data?.user || null;
      setAuthUser(u);
      if (u) {
        const defaultName = String(
          u.user_metadata?.full_name ||
            u.user_metadata?.name ||
            (u.email ? u.email.split('@')[0] : '')
        ).trim();
        setFormDisplayName((prev) => prev || defaultName);
      }
    };

    void loadAuth();
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, sess) => {
      const u = sess?.user || null;
      setAuthUser(u);
      if (u) {
        const defaultName = String(
          u.user_metadata?.full_name ||
            u.user_metadata?.name ||
            (u.email ? u.email.split('@')[0] : '')
        ).trim();
        setFormDisplayName((prev) => prev || defaultName);
      } else {
        setMyProfile(null);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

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
      isOpenForPred,
      canEdit: Boolean(myProfile) && isOpenForPred,
      hScore,
      aScore,
      isTff
    };
  };

  // Salı – Pazartesi haftalık döngüler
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

  // Oyuncu ve tahmin verilerini yükle; Google ile yeni gelmiş kullanıcının kaydını kontrol et
  const fetchOpenArenaData = async () => {
    if (!activeCycle) return;
    setLoadingData(true);
    try {
      const weekNums = Array.from(new Set(activeCycle.matches.map((m) => m.week_num)));
      const [pRes, prRes] = await Promise.all([
        supabase
          .from('etml_open_players')
          .select('auth_user_id, open_uid, email, display_name, favorite_team')
          .eq('is_active', true),
        weekNums.length > 0
          ? supabase
              .from('etml_open_predictions')
              .select('auth_user_id, week_num, match_index, predicted_score')
              .in('week_num', weekNums)
          : Promise.resolve({ data: [] as any[] })
      ]);

      const nextPlayers: Record<string, OpenPlayerRow> = {};
      (pRes.data || []).forEach((p: any) => {
        const id = String(p.auth_user_id || '').trim();
        if (id) nextPlayers[id] = p;
      });
      setPlayersMap(nextPlayers);

      if (authUser?.id) {
        const found = nextPlayers[String(authUser.id)] || null;
        setMyProfile(found);
        if (found) {
          setFormDisplayName(found.display_name);
          setFormFavTeam(found.favorite_team || 'GÖZTEPE');
        } else {
          setArenaTab('HESAP');
        }
      }

      const nextPreds: Record<string, string> = {};
      (prRes.data || []).forEach((pr: any) => {
        const id = String(pr.auth_user_id || '').trim();
        const sc = String(pr.predicted_score || '').trim();
        if (id && sc) {
          nextPreds[`${id}-${pr.week_num}-${pr.match_index}`] = sc;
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
  }, [isOpen, activeCycle?.key, authUser?.id]);

  // 1) GOOGLE İLE TEK TIK GİRİŞ / KAYIT
  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthNotice('');
    setAuthBusy(true);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('etml_open_oauth_return', '1');
      }
      const redirectUrl =
        typeof window !== 'undefined' ? `${window.location.origin}/` : 'https://www.etmlig.com.tr/';
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl,
          queryParams: {
            prompt: 'select_account'
          }
        }
      });
      if (error) {
        setAuthError(
          'Google bağlantısı başlatılamadı: ' +
            error.message +
            ' (Supabase panelinde Google sağlayıcısının açık olduğundan emin olun veya e-posta ile kaydolun.)'
        );
        setAuthBusy(false);
      }
    } catch {
      setAuthError('Google giriş penceresi açılamadı.');
      setAuthBusy(false);
    }
  };

  // 2) DOĞRULANMIŞ E-POSTA (GMAIL, HOTMAIL, ICLOUD VB.) İLE KAYIT / GİRİŞ
  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthNotice('');

    const cleanEmail = formEmail.trim().toLowerCase();
    const cleanPass = formPassword.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setAuthError('Lütfen geçerli bir e-posta adresi girin.');
      return;
    }
    if (cleanPass.length < 6) {
      setAuthError('Güvenlik için şifreniz en az 6 karakter olmalıdır.');
      return;
    }

    setAuthBusy(true);
    try {
      if (emailMode === 'REGISTER') {
        const cleanDisp = formDisplayName.trim();
        if (cleanDisp.length < 3) {
          setAuthError('Lütfen en az 3 karakterli Ad Soyad veya Yarışmacı Adı yazın.');
          setAuthBusy(false);
          return;
        }

        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password: cleanPass,
          options: {
            emailRedirectTo:
              typeof window !== 'undefined'
                ? `${window.location.origin}/`
                : 'https://www.etmlig.com.tr/',
            data: {
              full_name: cleanDisp,
              favorite_team: formFavTeam
            }
          }
        });

        if (error) {
          setAuthError('Kayıt hatası: ' + error.message);
          setAuthBusy(false);
          return;
        }

        if (data?.user && !data.session) {
          setAuthNotice(
            '📩 Doğrulama bağlantısı e-posta adresinize gönderildi! Sahte hesapları önlemek için lütfen gelen kutunuzdaki onay linkine tıklayıp ardından Giriş Yap sekmesinden bağlanın.'
          );
          setEmailMode('LOGIN');
          setAuthBusy(false);
          return;
        }

        if (data?.user && data.session) {
          const oUid = buildOpenUidFromAuthId(data.user.id);
          const profilePayload = {
            auth_user_id: data.user.id,
            open_uid: oUid,
            email: cleanEmail,
            display_name: cleanDisp,
            favorite_team: formFavTeam
          };
          await supabase
            .from('etml_open_players')
            .upsert([profilePayload], { onConflict: 'auth_user_id' });
          setMyProfile(profilePayload);
          setPlayersMap((prev) => ({ ...prev, [data.user!.id]: profilePayload }));
          window.dispatchEvent(new Event('etml-open-profile-updated'));
          setArenaTab('TAHMIN');
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: cleanPass
        });

        if (error || !data?.user) {
          setAuthError('E-posta veya şifre hatalı (veya e-posta onayınız henüz tamamlanmadı).');
          setAuthBusy(false);
          return;
        }

        const u = data.user;
        const { data: existingProf } = await supabase
          .from('etml_open_players')
          .select('auth_user_id, open_uid, email, display_name, favorite_team')
          .eq('auth_user_id', u.id)
          .maybeSingle();

        if (existingProf) {
          setMyProfile(existingProf);
          window.dispatchEvent(new Event('etml-open-profile-updated'));
          setArenaTab('TAHMIN');
        } else {
          const metaName = String(u.user_metadata?.full_name || cleanEmail.split('@')[0]).trim();
          const metaFav = String(u.user_metadata?.favorite_team || 'GÖZTEPE');
          const createdProf = {
            auth_user_id: u.id,
            open_uid: buildOpenUidFromAuthId(u.id),
            email: cleanEmail,
            display_name: metaName,
            favorite_team: metaFav
          };
          await supabase
            .from('etml_open_players')
            .upsert([createdProf], { onConflict: 'auth_user_id' });
          setMyProfile(createdProf);
          setPlayersMap((prev) => ({ ...prev, [u.id]: createdProf }));
          window.dispatchEvent(new Event('etml-open-profile-updated'));
          setArenaTab('TAHMIN');
        }
      }
    } finally {
      setAuthBusy(false);
    }
  };

  // 3) GOOGLE İLE GİRİŞ SONRASI AD SOYAD & ARMA TAMAMLAMA / GÜNCELLEME
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser?.id) return;

    const cleanDisp = formDisplayName.trim().replace(/\s+/g, ' ');
    if (cleanDisp.length < 3) {
      setAuthError('Görünen yarışmacı adı en az 3 karakter olmalıdır.');
      return;
    }

    setAuthBusy(true);
    setAuthError('');
    try {
      const payload: OpenPlayerRow = {
        auth_user_id: authUser.id,
        open_uid: myProfile?.open_uid || buildOpenUidFromAuthId(authUser.id),
        email: String(authUser.email || ''),
        display_name: cleanDisp,
        favorite_team: formFavTeam
      };

      const { error } = await supabase
        .from('etml_open_players')
        .upsert([payload], { onConflict: 'auth_user_id' });

      if (error) {
        setAuthError('Profil kaydedilemedi: ' + error.message);
        return;
      }

      setMyProfile(payload);
      setPlayersMap((prev) => ({ ...prev, [authUser.id]: payload }));
      window.dispatchEvent(new Event('etml-open-profile-updated'));
      setArenaTab('TAHMIN');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOpenLogout = async () => {
    await supabase.auth.signOut();
    setAuthUser(null);
    setMyProfile(null);
    window.dispatchEvent(new Event('etml-open-profile-updated'));
    setArenaTab('HESAP');
  };

  // Tahmin +/- Kaydetme (%25 - en fazla 6 aynı skor kuralı dahil)
  const handleStepOpenPred = async (
    m: BulletinMatchItem,
    side: 'home' | 'away',
    delta: 1 | -1
  ) => {
    if (!myProfile) {
      setArenaTab('HESAP');
      return;
    }
    const uid = myProfile.auth_user_id;
    const pKey = `${uid}-${m.week_num}-${m.id}`;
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
        .eq('auth_user_id', uid)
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
      if (openPredsMap[`${uid}-${m.week_num}-${i}`] === nextScore) {
        sameBulletinCount += 1;
      }
    }
    if (sameBulletinCount >= 6) {
      alert(
        `⚠️ DİKKAT ${myProfile.display_name}!\nBir bültende aynı skoru (${nextScore}) en fazla 6 kez kullanabilirsiniz! (%25 Kuralı)`
      );
      return;
    }

    setOpenPredsMap((prev) => ({ ...prev, [pKey]: nextScore }));
    setSavingKey(pKey);
    await supabase.from('etml_open_predictions').upsert(
      [
        {
          auth_user_id: uid,
          week_num: m.week_num,
          match_index: m.id,
          predicted_score: nextScore,
          updated_at: new Date().toISOString()
        }
      ],
      { onConflict: 'auth_user_id,week_num,match_index' }
    );
    setSavingKey(null);
  };

  // Maçları Açık / Girilen / Kapanan olarak ayır
  const matchBuckets = useMemo(() => {
    const all = activeCycle?.matches || [];
    const uid = myProfile?.auth_user_id || '';

    const openAll: BulletinMatchItem[] = [];
    const openEmpty: BulletinMatchItem[] = [];
    const filled: BulletinMatchItem[] = [];
    const closed: BulletinMatchItem[] = [];

    all.forEach((m) => {
      const res = resolveMatchResult(m);
      const hasPred = Boolean(uid && openPredsMap[`${uid}-${m.week_num}-${m.id}`]?.includes('-'));

      if (hasPred) filled.push(m);

      if (res.isOpenForPred) {
        openAll.push(m);
        if (!hasPred) openEmpty.push(m);
      } else {
        closed.push(m);
      }
    });

    return { openAll, openEmpty, filled, closed };
  }, [activeCycle, myProfile, openPredsMap, liveMap, officialMatchMap, nowMs]);

  // Haftalık Sıralama ve 2 Şampiyonun Hesabı
  const { standings, masterChamp, skorChamp, finishedOrLiveCount } = useMemo(() => {
    const stats: Record<
      string,
      {
        authUserId: string;
        displayName: string;
        favTeam: string;
        puan: number;
        skor: number;
        predCount: number;
      }
    > = {};

    Object.values(playersMap).forEach((p) => {
      stats[p.auth_user_id] = {
        authUserId: p.auth_user_id,
        displayName: p.display_name,
        favTeam: p.favorite_team || '',
        puan: 0,
        skor: 0,
        predCount: 0
      };
    });

    let playedCount = 0;
    const allIds = Object.keys(stats);

    (activeCycle?.matches || []).forEach((m) => {
      allIds.forEach((uid) => {
        if (openPredsMap[`${uid}-${m.week_num}-${m.id}`]) {
          stats[uid].predCount += 1;
        }
      });

      const res = resolveMatchResult(m);
      if ((!res.isFin && !res.isLive) || res.hScore === '-' || res.aScore === '-') return;
      playedCount += 1;

      const target = `${res.hScore}-${res.aScore}`;
      const winners = allIds.filter(
        (uid) => openPredsMap[`${uid}-${m.week_num}-${m.id}`] === target
      );
      const pts = calcOpenPts(winners.length);

      winners.forEach((uid) => {
        stats[uid].puan += pts;
        stats[uid].skor += 1;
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
                <span className="px-2 py-0.5 rounded-full bg-[#00985f] text-white text-[10.5px] font-black uppercase shrink-0">
                  Açık Lig
                </span>
                <h2 className="text-base sm:text-lg font-black tracking-tight truncate">
                  ETML Haftalık Açık Lig
                </h2>
              </div>
              <p className="text-xs text-slate-400 mt-0.5 truncate">
                Salı Başlar – Pazartesi Biter • Master Puan ve Skor Şampiyonluğu
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenFantasy && (
                <button
                  type="button"
                  onClick={onOpenFantasy}
                  className="px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black flex items-center gap-1 cursor-pointer transition-all"
                >
                  <span>⚽</span>
                  <span className="hidden sm:inline">Fantezi Lig</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-rose-600 text-white text-xs sm:text-sm font-black flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>← Ana Ekran</span>
              </button>
            </div>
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

            {myProfile ? (
              <button
                type="button"
                onClick={() => setArenaTab('HESAP')}
                className="px-3.5 py-2 rounded-xl bg-[#00985f]/20 border border-[#26d07c]/60 text-[#4ade80] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {getClubLogoUrl(myProfile.favorite_team) && (
                  <img
                    src={getClubLogoUrl(myProfile.favorite_team)}
                    alt=""
                    className="w-4 h-4 object-contain"
                  />
                )}
                <span>{myProfile.display_name}</span>
              </button>
            ) : elitePlayerName ? (
              <button
                type="button"
                onClick={() => setArenaTab('HESAP')}
                className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-300 text-xs font-extrabold cursor-pointer"
              >
                🛡️ Elit Üye: {elitePlayerName}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setArenaTab('HESAP')}
                className="px-3.5 py-2 rounded-xl bg-white text-slate-950 hover:bg-slate-100 text-xs sm:text-sm font-black inline-flex items-center gap-1.5 cursor-pointer shadow"
              >
                <span>🌐</span>
                <span>Google / E-posta ile Katıl</span>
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
                { id: 'HESAP', label: myProfile ? '👤 Profilim' : '🌐 Kayıt / Giriş' }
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
          {/* SEKME 1: ŞAMPİYONLAR, FANTEZİ KISAYOLU VE PUAN TABLOSU */}
          {arenaTab === 'TABLO' && (
            <>
              {/* VİZYON & FANTEZİ LİG DAVET KARTI */}
              <div className="rounded-2xl border border-sky-400/35 bg-gradient-to-r from-[#0a1936] via-[#08132b] to-[#0a1936] p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-black text-white">
                    🌟 Elit Master Lig Aday &amp; Fantezi Sahnesi
                  </div>
                  <p className="text-[11.5px] sm:text-xs text-slate-300 mt-0.5 leading-relaxed">
                    Google veya doğrulanmış e-posta hesabınızla hem Salı–Pazartesi haftalık tahmin
                    şampiyonluğuna katılabilir hem de ETML Fantezi Lig&apos;de kendi İlk 11
                    kadronuzu kurabilirsiniz.
                  </p>
                </div>
                {onOpenFantasy && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!myProfile && !elitePlayerName) {
                        setArenaTab('HESAP');
                      } else {
                        onOpenFantasy();
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black shrink-0 cursor-pointer shadow"
                  >
                    ⚽ Fantezi Kadromu Kur →
                  </button>
                )}
              </div>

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
                      Bu haftanın ilk kayıtlı yarışmacısı siz olun!
                    </div>
                    <button
                      type="button"
                      onClick={() => setArenaTab('HESAP')}
                      className="px-5 py-2.5 rounded-xl bg-[#00985f] hover:bg-[#00b06f] text-white text-sm font-black cursor-pointer"
                    >
                      🌐 Google veya E-posta ile Katıl →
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
                        const isMe = myProfile?.auth_user_id === r.authUserId;
                        return (
                          <tr
                            key={r.authUserId}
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

          {/* SEKME 2: BÜYÜK STADYUM MAÇ TAHMİN KARTLARI */}
          {arenaTab === 'TAHMIN' && (
            <div className="flex flex-col gap-3">
              {!myProfile && (
                <div
                  onClick={() => setArenaTab('HESAP')}
                  className="rounded-2xl border border-amber-400/60 bg-amber-500/15 p-3.5 flex items-center justify-between gap-2 text-xs sm:text-sm cursor-pointer"
                >
                  <span className="font-extrabold text-amber-200">
                    Skor tahmini girmek için Google veya doğrulanmış e-posta ile giriş yapın.
                  </span>
                  <span className="px-3.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-black shrink-0">
                    Giriş Yap →
                  </span>
                </div>
              )}

              {/* FİLTRE ÇUBUĞU */}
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

                {myProfile && (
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

                {myProfile && (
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
                      ? 'Bu hafta döngüsünde tahmine açık maç kalmadı.'
                      : predFilter === 'FILLED'
                      ? 'Bu haftada henüz tahmin girdiğiniz maç bulunmuyor.'
                      : 'Bu haftada henüz kapanan veya biten maç yok.'}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3.5">
                  {visiblePredMatches.map((m) => {
                    const th = getEliteTheme(m.category, m.homeTeam, m.awayTeam);
                    const homeCrest = getClubLogoUrl(m.homeTeam) || th.homeLogo;
                    const awayCrest = getClubLogoUrl(m.awayTeam) || th.awayLogo;
                    const res = resolveMatchResult(m);
                    const skin = getStadiumCardSkin(m.category, res.isTff);

                    const pKey = myProfile
                      ? `${myProfile.auth_user_id}-${m.week_num}-${m.id}`
                      : '';
                    const mySaved = pKey ? openPredsMap[pKey] || '' : '';
                    const [myH, myA] = mySaved.includes('-') ? mySaved.split('-') : ['-', '-'];

                    const hasRealScore =
                      (res.isLive || res.isFin) && res.hScore !== '-' && res.aScore !== '-';
                    const isExactHit =
                      hasRealScore && mySaved === `${res.hScore}-${res.aScore}`;

                    let quotaUsed = 0;
                    if (myProfile && mySaved) {
                      for (let i = 1; i <= 24; i++) {
                        if (
                          openPredsMap[`${myProfile.auth_user_id}-${m.week_num}-${i}`] === mySaved
                        ) {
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
                        <div className="relative z-10 text-center text-xs sm:text-[13.5px] font-extrabold tracking-wide text-slate-100 tabular-nums">
                          {m.week_num}. Hafta {m.id}. Maç • {m.date}
                          {m.time ? ` • ${m.time}` : ''}
                        </div>

                        <div
                          className={`relative z-10 w-full py-2 px-4 rounded-full border text-center text-xs sm:text-[13.5px] font-extrabold tracking-wide truncate ${skin.bannerCls}`}
                        >
                          {m.category}
                        </div>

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

                        <div className="relative z-10 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5 sm:gap-4 py-1">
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
                                  if (!myProfile && res.isOpenForPred) setArenaTab('HESAP');
                                }}
                                className={`px-2 py-3 flex items-center justify-center gap-2 ${
                                  !myProfile && res.isOpenForPred ? 'cursor-pointer' : ''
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

                        <div className="relative z-10 pt-2.5 border-t border-white/15 flex items-center justify-between gap-2 text-xs sm:text-[13px] font-extrabold tabular-nums">
                          <div>
                            {savingKey === pKey ? (
                              <span className="text-amber-300">⏳ Kaydediliyor...</span>
                            ) : mySaved ? (
                              <span className={quotaUsed >= 6 ? 'text-amber-300' : 'text-[#34d399]'}>
                                ✓ Otomatik Mühürlü • Kota: {quotaUsed}/6
                              </span>
                            ) : !myProfile && res.isOpenForPred ? (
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

          {/* SEKME 3: GOOGLE OAUTH VE DOĞRULANMIŞ E-POSTA KAYIT / PROFİL */}
          {arenaTab === 'HESAP' && (
            <div className="max-w-md w-full mx-auto py-3 flex flex-col gap-3.5">
              {authUser ? (
                <div className="rounded-2xl border border-[#26d07c]/50 bg-[#071126] p-5 flex flex-col gap-4 shadow-xl">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#00985f]/25 text-[#4ade80] text-[11px] font-black">
                        ✓ Doğrulanmış Hesap
                      </span>
                      <div className="text-xs text-slate-400 mt-1">{authUser.email}</div>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenLogout}
                      className="px-3 py-1.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-black cursor-pointer"
                    >
                      Çıkış Yap
                    </button>
                  </div>

                  <form onSubmit={handleSaveProfile} className="flex flex-col gap-3">
                    <div>
                      <label className="block text-xs font-extrabold text-slate-300 mb-1">
                        Tabloda Görünecek Ad Soyad / Mahlas
                      </label>
                      <input
                        type="text"
                        value={formDisplayName}
                        onChange={(e) => setFormDisplayName(e.target.value)}
                        maxLength={28}
                        placeholder="Ad Soyad"
                        className="w-full px-4 py-3 rounded-xl bg-[#040917] border border-slate-700 text-sm font-bold text-white outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-extrabold text-slate-300 mb-1">
                        Favori Kulüp Armanız
                      </label>
                      <div className="flex items-center gap-2.5">
                        {getClubLogoUrl(formFavTeam) && (
                          <img
                            src={getClubLogoUrl(formFavTeam)}
                            alt=""
                            className="w-9 h-9 object-contain shrink-0"
                          />
                        )}
                        <select
                          value={formFavTeam}
                          onChange={(e) => setFormFavTeam(e.target.value)}
                          className="flex-1 px-4 py-3 rounded-xl bg-[#040917] border border-slate-700 text-sm font-bold text-white outline-none cursor-pointer"
                        >
                          {CLUB_CHOICES.map((c) => (
                            <option key={c} value={c} className="bg-[#09142e] text-white">
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {authError && (
                      <div className="text-xs font-bold text-rose-400 text-center">{authError}</div>
                    )}

                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full py-3 rounded-xl bg-[#00985f] hover:bg-[#00b06f] disabled:opacity-50 text-white text-sm font-black cursor-pointer shadow"
                    >
                      {authBusy
                        ? 'Kaydediliyor...'
                        : myProfile
                        ? 'Profilimi Güncelle ve Tahminlere Geç →'
                        : 'Kaydımı Tamamla ve Yarışmaya Başla →'}
                    </button>

                    {myProfile && onOpenFantasy && (
                      <button
                        type="button"
                        onClick={onOpenFantasy}
                        className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-sm font-black cursor-pointer shadow"
                      >
                        ⚽ ETML Fantezi Lig Kadromu Kur →
                      </button>
                    )}
                  </form>
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-800 bg-[#071126] p-5 flex flex-col gap-4 shadow-xl">
                  <div className="text-center">
                    <h3 className="text-base font-black text-white">
                      Açık Lig &amp; Fantezi Lig Katılımı
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Sahte hesapları önlemek için yalnızca Google veya doğrulanmış gerçek e-posta
                      ile kayıt kabul edilir.
                    </p>
                  </div>

                  {/* RESMİ GOOGLE İLE TEK TIK GİRİŞ BUTONU */}
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleGoogleSignIn}
                    className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-950 text-sm font-black flex items-center justify-center gap-2.5 cursor-pointer shadow-md transition-colors"
                  >
                    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0">
                      <path
                        fill="#EA4335"
                        d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3 14.7 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-1.7H12z"
                      />
                    </svg>
                    <span>Google ile Devam Et (Tek Tık)</span>
                  </button>

                  <div className="flex items-center gap-2 text-[11px] text-slate-500 font-bold">
                    <div className="flex-1 h-px bg-slate-800" />
                    <span>veya doğrulanmış e-posta ile</span>
                    <div className="flex-1 h-px bg-slate-800" />
                  </div>

                  <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#040917] border border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthError('');
                        setAuthNotice('');
                        setEmailMode('REGISTER');
                      }}
                      className={`py-2 rounded-lg text-xs sm:text-sm font-black cursor-pointer ${
                        emailMode === 'REGISTER' ? 'bg-[#00985f] text-white' : 'text-slate-400'
                      }`}
                    >
                      Yeni Kayıt Ol
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthError('');
                        setAuthNotice('');
                        setEmailMode('LOGIN');
                      }}
                      className={`py-2 rounded-lg text-xs sm:text-sm font-black cursor-pointer ${
                        emailMode === 'LOGIN' ? 'bg-[#00985f] text-white' : 'text-slate-400'
                      }`}
                    >
                      E-posta ile Giriş
                    </button>
                  </div>

                  <form onSubmit={handleEmailAuthSubmit} className="flex flex-col gap-2.5">
                    <input
                      type="email"
                      value={formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                      placeholder="E-posta adresi (Gmail, Hotmail, iCloud...)"
                      className="w-full px-4 py-3 rounded-xl bg-[#040917] border border-slate-700 text-sm font-bold text-white outline-none"
                    />

                    {emailMode === 'REGISTER' && (
                      <>
                        <input
                          type="text"
                          value={formDisplayName}
                          onChange={(e) => setFormDisplayName(e.target.value)}
                          maxLength={28}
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
                      placeholder="Şifre (en az 6 karakter)"
                      className="w-full px-4 py-3 rounded-xl bg-[#040917] border border-slate-700 text-sm font-bold text-white outline-none"
                    />

                    {authError && (
                      <div className="text-xs font-bold text-rose-400 text-center leading-relaxed">
                        {authError}
                      </div>
                    )}

                    {authNotice && (
                      <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-xs font-bold text-emerald-300 text-center leading-relaxed">
                        {authNotice}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={authBusy}
                      className="mt-1 w-full py-3 rounded-xl bg-[#00985f] hover:bg-[#00b06f] disabled:opacity-50 text-white text-sm font-black cursor-pointer"
                    >
                      {authBusy
                        ? 'İşleniyor...'
                        : emailMode === 'REGISTER'
                        ? 'Doğrulanmış E-posta ile Kayıt Ol'
                        : 'Giriş Yap'}
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}