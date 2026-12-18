'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/utils/supabase';
import Navbar from '@/components/Navbar';
import GlobalGoalSiren from '@/components/GlobalGoalSiren';
import { TEST_ACCOUNTS } from '@/utils/themeEngine';
import {
  isNationalTeamName,
  refreshCustomClubsCache
} from '@/components/FavoriteTeamSelector';

const CorporateHomeApp = dynamic(() => import('../app/kurumsal-test/page'), {
  ssr: false,
  loading: () => <div className="min-h-screen bg-[#121212]" />
});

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
      return parsed as PortalSession;
    }
  } catch {}
  return null;
};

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

export default function PortalAuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const normalizedOnceRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<PortalSession | null>(null);

  const [userIdInput, setUserIdInput] = useState('');
  const [passInput, setPassInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isAdminRoute =
    pathname.startsWith('/admin') ||
    pathname.startsWith('/master') ||
    pathname.startsWith('/yonetim');

  // Ana sayfa ('/'), '/kurumsal-test' ve '/yeni-arsiv' artık döngüsüz doğrudan yeni sistemi açar
  const isMainPortalRoute =
    pathname === '/' ||
    pathname.startsWith('/kurumsal-test') ||
    pathname.startsWith('/yeni-arsiv');

  useEffect(() => {
    refreshCustomClubsCache(false);
    const currentSess = readPortalSession();
    syncSuperAdminBypassKeys(currentSess);
    setSession(currentSess);
    setReady(true);

    const syncHandler = () => {
      const nextSess = readPortalSession();
      syncSuperAdminBypassKeys(nextSess);
      setSession(nextSess);
    };

    window.addEventListener(PORTAL_SESSION_EVENT, syncHandler);
    window.addEventListener('storage', syncHandler);
    return () => {
      window.removeEventListener(PORTAL_SESSION_EVENT, syncHandler);
      window.removeEventListener('storage', syncHandler);
    };
  }, []);

  // Eski /kurumsal-test veya /yeni-arsiv adresindeyse döngüye girmeden sadece 1 kez kök adrese ('/') çek
  useEffect(() => {
    if (!ready || normalizedOnceRef.current) return;
    if (pathname.startsWith('/kurumsal-test') || pathname.startsWith('/yeni-arsiv')) {
      normalizedOnceRef.current = true;
      router.replace('/');
    }
  }, [ready, pathname, router]);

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
      setErrorMsg('Bu hesap yarışmacı tahmin girişine kapalıdır.');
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
      setUserIdInput('');
      setPassInput('');
    } catch {
      setErrorMsg('Bağlantı hatası oluştu, lütfen tekrar deneyin.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!ready) {
    return <div className="min-h-screen bg-[#121212]" />;
  }

  // ANA SAYFA (etmlig.com.tr): Eski page.tsx yönlendirmesini tamamen devre dışı bırakıp direkt yeni sistemi basar
  if (isMainPortalRoute) {
    return <CorporateHomeApp />;
  }

  if (isAdminRoute && session) {
    if (session.role === 'player' && isSuperAdminUser(session.userId)) {
      return (
        <>
          <Navbar />
          <GlobalGoalSiren />
          {children}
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

  if (!session) {
    return (
      <div className="min-h-screen bg-[#040914] text-white px-3 py-10 flex items-center justify-center">
        <div className="w-full max-w-md bg-gradient-to-b from-[#0b1936] via-[#081226] to-[#050b18] border-2 border-amber-500/60 rounded-2xl p-6 shadow-2xl">
          <h2 className="text-lg font-black text-white uppercase tracking-wide mb-1 text-center">
            🔐 YARIŞMACI GİRİŞİ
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

  return <>{children}</>;
}