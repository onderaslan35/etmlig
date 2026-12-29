'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { refreshCustomClubsCache } from '@/components/FavoriteTeamSelector';

export const PORTAL_SESSION_KEY = 'etml_portal_session_v1';
export const PORTAL_SESSION_EVENT = 'etml-portal-session-changed';
export const PORTAL_OPEN_LOGIN_EVENT = 'etml-portal-open-login';

export const FRICTION_USER_IDS = new Set(['', '', '']);
export const isFrictionUser = (userId?: string | null): boolean =>
  Boolean(userId && FRICTION_USER_IDS.has(String(userId).trim()));

// SÜPER ADMİN: SADECE ÖNDER ASLAN
export const SUPER_ADMIN_IDS = new Set(['262728']);
export const isSuperAdminUser = (userId?: string | null): boolean =>
  Boolean(userId && SUPER_ADMIN_IDS.has(String(userId).trim()));

// YENİ ANA PORTAL TÜM YARIŞMACILARA AÇIK
export const CORPORATE_OPEN_TO_ALL = true;

// CANLI EKRANDA API-SPORTS TETİKLEME YETKİSİ OLAN 4 YARIŞMACI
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

// Eski ziyaretçi oturumlarını anında temizler ki yeni sayfa eski arşive sıçrama yapmasın
const purgeLegacyVisitorSession = () => {
  if (typeof window === 'undefined') return;
  try {
    const lRaw = localStorage.getItem(PORTAL_SESSION_KEY);
    if (lRaw && JSON.parse(lRaw)?.role === 'visitor') {
      localStorage.removeItem(PORTAL_SESSION_KEY);
    }
    const sRaw = sessionStorage.getItem(PORTAL_SESSION_KEY);
    if (sRaw && JSON.parse(sRaw)?.role === 'visitor') {
      sessionStorage.removeItem(PORTAL_SESSION_KEY);
    }
  } catch {}
};

export const readPortalSession = (): PortalSession | null => {
  if (typeof window === 'undefined') return null;
  try {
    purgeLegacyVisitorSession();

    const localRaw = localStorage.getItem(PORTAL_SESSION_KEY);
    if (localRaw) {
      const localParsed = JSON.parse(localRaw);
      if (localParsed?.role === 'player' && isFrictionUser(localParsed.userId)) {
        localStorage.removeItem(PORTAL_SESSION_KEY);
        localStorage.removeItem('etml_visitor_identity');
        sessionStorage.removeItem(PORTAL_SESSION_KEY);
        return null;
      }
    }

    const raw = localRaw || sessionStorage.getItem(PORTAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);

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
  children
}: {
  children: React.ReactNode;
  classicChrome?: React.ReactNode;
}) {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const [session, setSession] = useState<PortalSession | null>(null);

  if (typeof window !== 'undefined') {
    purgeLegacyVisitorSession();
  }

  // Açık olan tek yarışmacı adresi kök ana sayfadır ('/'); yalnızca '/admin' yönetim için açıktır
  const isMainRoute =
    pathname === '/' ||
    pathname.startsWith('/kurumsal-test') ||
    pathname.startsWith('/gizlilik') ||
    pathname.startsWith('/hesap-sil');
  const isAdminRoute = pathname.startsWith('/admin');

  useEffect(() => {
    refreshCustomClubsCache(false);
    setSession(readPortalSession());

    const syncHandler = () => setSession(readPortalSession());
    window.addEventListener(PORTAL_SESSION_EVENT, syncHandler);
    window.addEventListener('storage', syncHandler);
    return () => {
      window.removeEventListener(PORTAL_SESSION_EVENT, syncHandler);
      window.removeEventListener('storage', syncHandler);
    };
  }, []);

  // Eski tüm sayfa adreslerini (/yeni-arsiv, /canli, /tahmin, /master vb.) anında ana sayfaya yönlendir
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (pathname.startsWith('/kurumsal-test')) {
      try {
        window.history.replaceState(null, '', '/');
      } catch {}
      return;
    }

    if (!isMainRoute && !isAdminRoute) {
      router.replace('/');
      const fallback = setTimeout(() => {
        if (window.location.pathname !== '/') {
          window.location.replace('/');
        }
      }, 700);
      return () => clearTimeout(fallback);
    }

    // Normal yarışmacı /admin adresini deniyorsa onu da doğrudan ana sayfaya geri at
    const currentSess = readPortalSession();
    if (isAdminRoute && currentSess && !isSuperAdminUser(currentSess.userId)) {
      router.replace('/');
    }
  }, [pathname, isMainRoute, isAdminRoute, router]);

  // 1. YENİ ANA PORTAL (etmlig.com.tr)
  if (isMainRoute) {
    return <>{children}</>;
  }

  // 2. YÖNETİM KARARGAHI (/admin) — Sadece Önder Aslan (veya şifreli Karargah Girişi)
  if (isAdminRoute) {
    const activeSession = session || readPortalSession();
    if (activeSession && !isSuperAdminUser(activeSession.userId)) {
      return <div className="min-h-screen bg-[#121212]" />;
    }
    if (activeSession && isSuperAdminUser(activeSession.userId)) {
      syncSuperAdminBypassKeys(activeSession);
    }
    return (
      <>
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

  // 3. KAPATILAN TÜM ESKİ SAYFALAR: Tek kare bile göstermeden ana sayfaya aktarılır
  return <div className="min-h-screen bg-[#121212]" />;
}