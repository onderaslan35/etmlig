'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/utils/supabase';
import { TEST_ACCOUNTS } from '@/utils/themeEngine';
import {
  isNationalTeamName,
  refreshCustomClubsCache
} from '@/components/FavoriteTeamSelector';

export const PORTAL_SESSION_KEY = 'etml_portal_session_v1';
export const PORTAL_SESSION_EVENT = 'etml-portal-session-changed';
export const PORTAL_OPEN_LOGIN_EVENT = 'etml-portal-open-login';

export const FRICTION_USER_IDS = new Set(['', '', '']);
export const isFrictionUser = (userId?: string | null): boolean =>
  Boolean(userId && FRICTION_USER_IDS.has(String(userId).trim()));

export const SUPER_ADMIN_IDS = new Set(['262728']);
export const isSuperAdminUser = (userId?: string | null): boolean =>
  Boolean(userId && SUPER_ADMIN_IDS.has(String(userId).trim()));

export const CORPORATE_OPEN_TO_ALL = true;

export const LIVE_API_TRIGGER_IDS = new Set(['262728', '262734', '262771', '262706']);
export const canTriggerLiveApi = (userId?: string | null): boolean =>
  Boolean(userId && LIVE_API_TRIGGER_IDS.has(String(userId).trim()));

export interface PortalSession {
  role: 'player' | 'visitor';
  userId?: string;
  name: string;
  favoriteTeam?: string;
}

export const syncSuperAdminBypassKeys = (session: PortalSession | null) => {
  if (typeof window === 'undefined') return;
  try {
    if (session?.role === 'player' && isSuperAdminUser(session.userId)) {
      localStorage.setItem('etml_master_commander', 'mankoman');
      localStorage.setItem('etml_user', 'mankoman');
      localStorage.setItem('admin_auth', 'true');
      localStorage.setItem('admin_role', 'master');
      sessionStorage.setItem('etml_user', 'mankoman');
      sessionStorage.setItem('admin_auth', 'true');
      sessionStorage.setItem('admin_role', 'master');
    } else {
      localStorage.removeItem('etml_master_commander');
      localStorage.removeItem('etml_user');
      localStorage.removeItem('admin_auth');
      localStorage.removeItem('admin_role');
      sessionStorage.removeItem('etml_user');
      sessionStorage.removeItem('admin_auth');
      sessionStorage.removeItem('admin_role');
    }
  } catch {}
};

export const readPortalSession = (): PortalSession | null => {
  if (typeof window === 'undefined') return null;
  try {
    const localRaw = localStorage.getItem(PORTAL_SESSION_KEY);
    if (localRaw) {
      const localParsed = JSON.parse(localRaw);
      if (
        localParsed?.role === 'visitor' ||
        (localParsed?.role === 'player' && isFrictionUser(localParsed.userId))
      ) {
        localStorage.removeItem(PORTAL_SESSION_KEY);
        localStorage.removeItem('etml_visitor_identity');
        sessionStorage.removeItem(PORTAL_SESSION_KEY);
        return null;
      }
    }

    const raw = localRaw || sessionStorage.getItem(PORTAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);

    if (parsed?.role === 'visitor') {
      localStorage.removeItem(PORTAL_SESSION_KEY);
      sessionStorage.removeItem(PORTAL_SESSION_KEY);
      return null;
    }

    if (parsed && parsed.role === 'player') {
      if (isFrictionUser(parsed.userId)) {
        localStorage.removeItem('etml_visitor_identity');
      }
      const validSession = parsed as PortalSession;
      syncSuperAdminBypassKeys(validSession);
      return validSession;
    }
  } catch {}
  return null;
};

export const writePortalSession = (session: PortalSession | null) => {
  if (typeof window === 'undefined') return;
  try {
    syncSuperAdminBypassKeys(session);

    if (!session || session.role === 'visitor') {
      localStorage.removeItem(PORTAL_SESSION_KEY);
      sessionStorage.removeItem(PORTAL_SESSION_KEY);
    } else if (session.role === 'player' && isFrictionUser(session.userId)) {
      localStorage.removeItem(PORTAL_SESSION_KEY);
      sessionStorage.setItem(PORTAL_SESSION_KEY, JSON.stringify(session));
    } else {
      sessionStorage.removeItem(PORTAL_SESSION_KEY);
      localStorage.setItem(PORTAL_SESSION_KEY, JSON.stringify(session));
      if (session.role === 'player' && session.userId) {
        localStorage.setItem(
          'etml_visitor_identity',
          JSON.stringify({ userId: session.userId, name: session.name })
        );
        window.dispatchEvent(new CustomEvent('etml-identity-updated'));
      }
    }
    window.dispatchEvent(new CustomEvent(PORTAL_SESSION_EVENT));
  } catch {}
};

export default function PortalAuthGate({
  children,
  classicChrome
}: {
  children: React.ReactNode;
  classicChrome?: React.ReactNode;
}) {
  const pathname = usePathname() || '/';
  const router = useRouter();

  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<PortalSession | null>(null);
  const [forceLoginModal, setForceLoginModal] = useState(false);

  const [userIdInput, setUserIdInput] = useState('');
  const [passInput, setPassInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isAdminRoute =
    pathname.startsWith('/admin') ||
    pathname.startsWith('/master') ||
    pathname.startsWith('/yonetim');

  // Yalnızca kök adres ('/') ve eski '/kurumsal-test' yeni FotMob ana ekranıdır; '/yeni-arsiv' ve '/admin' serbesttir
  const isCorporateRoute = pathname === '/' || pathname.startsWith('/kurumsal-test');

  useEffect(() => {
    refreshCustomClubsCache(false);
    const currentSess = readPortalSession();
    setSession(currentSess);
    setReady(true);

    const syncHandler = () => {
      setSession(readPortalSession());
    };
    const openLoginHandler = () => setForceLoginModal(true);

    window.addEventListener(PORTAL_SESSION_EVENT, syncHandler);
    window.addEventListener('storage', syncHandler);
    window.addEventListener(PORTAL_OPEN_LOGIN_EVENT, openLoginHandler);
    return () => {
      window.removeEventListener(PORTAL_SESSION_EVENT, syncHandler);
      window.removeEventListener('storage', syncHandler);
      window.removeEventListener(PORTAL_OPEN_LOGIN_EVENT, openLoginHandler);
    };
  }, []);

  // Sayfa geçişlerinde oturumu tazele; '/kurumsal-test' adres çubuğunu yönlendirme döngüsü olmadan düz '/' yap
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setSession(readPortalSession());

    if (pathname.startsWith('/kurumsal-test')) {
      try {
        window.history.replaceState(null, '', '/');
      } catch {}
    }
  }, [pathname]);

  const handleContestantLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const uid = userIdInput.trim();
    const pwd = passInput.trim();

    if (!uid || !pwd) {
      setErrorMsg('Lütfen Yarışmacı ID ve Şifrenizi giriniz.');
      return;
    }

    if (uid.toLowerCase() === 'mankoman' || uid === '600060') {
      setErrorMsg('Yönetici girişi için kendi Yarışmacı ID numaranızı (262728) kullanınız.');
      return;
    }

    setSubmitting(true);
    try {
      const [legacyRes, officialRes] = await Promise.all([
        supabase.from('players').select('*').eq('username', uid).maybeSingle(),
        supabase.from('etml_official_players').select('*').eq('user_id', uid).maybeSingle()
      ]);

      const fallbackAcc = TEST_ACCOUNTS[uid];
      const legacyRow: any = legacyRes.data;
      const officialRow: any = officialRes.data;

      if (officialRow && officialRow.is_active === false) {
        setErrorMsg('Bu yarışmacı hesabı aktif değildir.');
        setSubmitting(false);
        return;
      }

      const validPass = String(legacyRow?.password || fallbackAcc?.pass || '').trim();
      if (!validPass || String(pwd) !== validPass) {
        setErrorMsg('ID veya Şifre hatalı! Lütfen kontrol edip tekrar deneyin.');
        setSubmitting(false);
        return;
      }

      const resolvedName = String(
        officialRow?.full_name || legacyRow?.name || legacyRow?.full_name || fallbackAcc?.name || uid
      ).trim();

      const rawFav = String(officialRow?.favorite_team || legacyRow?.favorite_team || '').trim();
      const safeFav = isNationalTeamName(rawFav) ? '' : rawFav;

      const newSession: PortalSession = {
        role: 'player',
        userId: uid,
        name: resolvedName,
        favoriteTeam: safeFav
      };

      writePortalSession(newSession);
      setSession(newSession);
      setForceLoginModal(false);
      setUserIdInput('');
      setPassInput('');
    } catch {
      setErrorMsg('Bağlantı hatası oluştu, lütfen tekrar deneyin.');
    } finally {
      setSubmitting(false);
    }
  };

  // Ana sayfa ('/') kendi giriş ekranını ve FotMob arayüzünü doğrudan açar
  if (isCorporateRoute) {
    return <>{children}</>;
  }

  if (!ready) {
    return <div className="min-h-screen bg-[#050b14]" />;
  }

  const activeSession = session || readPortalSession();

  if (isAdminRoute && activeSession) {
    if (activeSession.role === 'player' && isSuperAdminUser(activeSession.userId)) {
      syncSuperAdminBypassKeys(activeSession);
      return (
        <>
          {classicChrome}
          {children}
          <div className="fixed bottom-4 left-4 z-[160] select-none">
            <button
              type="button"
              onClick={() => router.push('/')}
              className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#0f172a]/95 hover:bg-[#00985f] text-white border border-[#26d07c] shadow-lg text-xs font-black cursor-pointer transition-colors"
            >
              <span>← Ana Sayfaya Dön</span>
            </button>
          </div>
        </>
      );
    }

    return (
      <div className="min-h-[80vh] bg-[#050b14] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#071126] border border-rose-500/60 rounded-3xl p-7 text-center space-y-4 shadow-2xl text-white">
          <div className="text-4xl">⛔</div>
          <h2 className="text-lg sm:text-xl font-black text-rose-400 uppercase tracking-wider">
            YETKİSİZ ERİŞİM
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Yönetim ve Bülten Hazırlama panellerine yalnızca Lig Yöneticisi erişebilir.
          </p>
          <button
            type="button"
            onClick={() => router.replace('/')}
            className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs uppercase tracking-wider cursor-pointer"
          >
            Ana Sayfaya Dön
          </button>
        </div>
      </div>
    );
  }

  if (!activeSession || forceLoginModal) {
    return (
      <div className="min-h-screen bg-[#040914] text-white px-3 py-10 flex items-center justify-center">
        <div className="w-full max-w-md bg-gradient-to-b from-[#0b1936] via-[#081226] to-[#050b18] border-2 border-amber-500/60 rounded-2xl p-6 shadow-2xl">
          <h2 className="text-lg font-black text-white uppercase tracking-wide mb-1 text-center">
            🔐 YARIŞMACI / YÖNETİCİ GİRİŞİ
          </h2>
          <p className="text-xs text-slate-300 mb-4 text-center">
            Devam etmek için Yarışmacı ID ve şifrenizi giriniz.
          </p>
          <form onSubmit={handleContestantLogin} className="space-y-2.5">
            <input
              type="text"
              value={userIdInput}
              onChange={(e) => setUserIdInput(e.target.value)}
              placeholder="YARIŞMACI ID"
              className="w-full bg-[#040914] border border-slate-700 focus:border-amber-400 rounded-xl px-4 py-2.5 text-center font-black tracking-widest text-sm text-white outline-none"
            />
            <input
              type="password"
              value={passInput}
              onChange={(e) => setPassInput(e.target.value)}
              placeholder="ŞİFRE"
              className="w-full bg-[#040914] border border-slate-700 focus:border-amber-400 rounded-xl px-4 py-2.5 text-center font-black tracking-[0.35em] text-base text-white outline-none placeholder:tracking-widest placeholder:text-sm"
            />
            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-rose-950/70 border border-rose-500/60 text-rose-200 text-[11px] font-bold text-center">
                {errorMsg}
              </div>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs uppercase tracking-widest cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'DOĞRULANIYOR...' : '🚀 GİRİŞ YAP'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <>
      {classicChrome}
      {children}
      {!pathname.startsWith('/duello') && (
        <div className="fixed bottom-4 left-4 z-[160] flex flex-col items-start gap-2 select-none">
          <button
            type="button"
            onClick={() => router.push('/duello')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-gradient-to-r from-[#00985f] to-[#059669] text-white border-2 border-[#6ee7b7] shadow-lg text-xs font-black cursor-pointer"
          >
            <span>⚔️ Düello Ligi →</span>
          </button>
          <button
            type="button"
            onClick={() => router.push('/')}
            className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#0f172a]/95 hover:bg-[#00985f] text-white border border-[#26d07c] shadow-lg text-[11.5px] font-black cursor-pointer"
          >
            <span>← Ana Sayfaya Dön</span>
          </button>
        </div>
      )}
    </>
  );
}