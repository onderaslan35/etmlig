import { OnlinePresenceTracker } from "@/components/OnlineVisitorsRadar";
import { Analytics } from "@vercel/analytics/react";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

import Navbar from "@/components/Navbar";
import PortalAuthGate from "@/components/PortalAuthGate";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "ETM Ligi Merkez Portalı",
  description: "Elit Tahmin Skor (Tam İsabet) Merkezi Karargahı",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "ETM Lig",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="tr">
      <head>
        <meta name="theme-color" content="#071126" />
      </head>
      <body className={inter.className}>
        <OnlinePresenceTracker />

        <PortalAuthGate>
          {/* SİTENİN TEPESİNDEKİ MENÜ */}
          <Navbar />

          {/* ALT SAYFALAR */}
          {children}
        </PortalAuthGate>

        {/* VERCEL ANALİTİK */}
        <Analytics />
      </body>
    </html>
  );
}