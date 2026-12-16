'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { PORTAL_SESSION_EVENT, readPortalSession } from '@/components/PortalAuthGate';

const ALLOWED_DIRECT_PREFIXES = [
  '/kurumsal-test',
  '/admin',
  '/yeni-arsiv',
  '/register',
  '/api'
];

export default function NewSystemLaunchGate() {
  const pathname = usePathname();
  const router = useRouter();
  const [stayLegacy, setStayLegacy] = useState<boolean | null>(null);

  useEffect(() => {
    const evaluateRouting = () => {
      if (!pathname) return;
      if (ALLOWED_DIRECT_PREFIXES.some((p) => pathname.startsWith(p))) {
        setStayLegacy(false);
        return;
      }

      const sess = readPortalSession();
      const currentUid =
        sess?.role === 'player' && sess.userId ? String(sess.userId).trim() : '';

      // Giriş yapılmamışken /login açıldıysa şifre girilmesine izin ver; giriş yapıldığı an Kurumsal'a geçir
      if (pathname.startsWith('/login') && !currentUid) {
        setStayLegacy(true);
        return;
      }

      let legacyOptIn = false;
      try {
        const savedLegacyUid = sessionStorage.getItem('etml_stay_legacy_uid') || '';
        // Yalnızca aynı yarışmacı kendi oturumunda eski ekrana dön dediyse eski ekranda kalır;
        // Bayram veya başka bir şifreyle girildiği anda ana ekran doğrudan Yeni Kurumsal açılır!
        legacyOptIn = Boolean(currentUid && savedLegacyUid === currentUid);
      } catch {
        legacyOptIn = false;
      }

      setStayLegacy(legacyOptIn);

      if (!legacyOptIn) {
        router.replace('/kurumsal-test');
      }
    };

    evaluateRouting();
    window.addEventListener(PORTAL_SESSION_EVENT, evaluateRouting);
    window.addEventListener('storage', evaluateRouting);
    return () => {
      window.removeEventListener(PORTAL_SESSION_EVENT, evaluateRouting);
      window.removeEventListener('storage', evaluateRouting);
    };
  }, [pathname, router]);

  const isRedirectTarget =
    Boolean(pathname) &&
    !ALLOWED_DIRECT_PREFIXES.some((p) => pathname!.startsWith(p)) &&
    !pathname!.startsWith('/login');

  if (isRedirectTarget && stayLegacy !== true) {
    return <div className="fixed inset-0 z-[9999] bg-[#040917]" />;
  }

  if (
    stayLegacy === true &&
    pathname &&
    !ALLOWED_DIRECT_PREFIXES.some((p) => pathname.startsWith(p)) &&
    !pathname.startsWith('/login')
  ) {
    return (
      <button
        type="button"
        onClick={() => {
          try {
            sessionStorage.removeItem('etml_stay_legacy_uid');
            sessionStorage.removeItem('etml_stay_legacy');
          } catch {}
          setStayLegacy(false);
          router.push('/kurumsal-test');
        }}
        style={{ bottom: 'calc(16px + env(safe-area-inset-bottom))' }}
        className="fixed right-4 z-[9990] px-4 py-2.5 rounded-full bg-[#00985f] hover:bg-[#00b06f] text-white text-xs font-black shadow-[0_10px_28px_rgba(0,0,0,0.65)] border border-[#4ade80]/60 flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
      >
        <span>✨</span>
        <span>Yeni Kurumsal Ekrana Dön →</span>
      </button>
    );
  }

  return null;
}