'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

const ENTRY_REDIRECT_PATHS = new Set(['/', '/canli', '/tahmin', '/master']);

export default function NewSystemLaunchGate() {
  const pathname = usePathname();
  const router = useRouter();
  const [stayLegacy, setStayLegacy] = useState<boolean | null>(null);

  useEffect(() => {
    try {
      const legacyFlag = sessionStorage.getItem('etml_stay_legacy') === '1';
      setStayLegacy(legacyFlag);

      if (!legacyFlag && pathname && ENTRY_REDIRECT_PATHS.has(pathname)) {
        router.replace('/kurumsal-test');
      }
    } catch {
      setStayLegacy(false);
    }
  }, [pathname, router]);

  // İlk açılışta eski sayfa göz kırpmasın diye yönlendirme anında Klasik ETML lacivert perde tut
  if (pathname && ENTRY_REDIRECT_PATHS.has(pathname) && stayLegacy !== true) {
    return <div className="fixed inset-0 z-[9999] bg-[#040917]" />;
  }

  // Yarışmacı "Mevcut Klasik ETML Görünümüne Dön" dediyse eski sitede sağ altta geri dönüş butonu göster
  if (
    stayLegacy === true &&
    pathname &&
    !pathname.startsWith('/kurumsal-test') &&
    !pathname.startsWith('/admin')
  ) {
    return (
      <button
        type="button"
        onClick={() => {
          try {
            sessionStorage.removeItem('etml_stay_legacy');
          } catch {}
          setStayLegacy(false);
          router.push('/kurumsal-test');
        }}
        style={{ bottom: 'calc(16px + env(safe-area-inset-bottom))' }}
        className="fixed right-4 z-[9990] px-4 py-2.5 rounded-full bg-[#00985f] hover:bg-[#00b06f] text-white text-xs font-black shadow-[0_10px_28px_rgba(0,0,0,0.65)] border border-[#4ade80]/60 flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
      >
        <span>✨</span>
        <span>Yeni ETML+ Ekranına Dön →</span>
      </button>
    );
  }

  return null;
}