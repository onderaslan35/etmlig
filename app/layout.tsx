import { OnlinePresenceTracker } from "@/components/OnlineVisitorsRadar";
import { Analytics } from "@vercel/analytics/react";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import NewSystemLaunchGate from '@/components/NewSystemLaunchGate';
import Navbar from "@/components/Navbar";
import PortalAuthGate from "@/components/PortalAuthGate";
import GlobalGoalSiren from '@/components/GlobalGoalSiren';

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "ETM Ligi Merkez Portalı",
  description: "Elit Tahmin Skor (Tam İsabet) Merkezi Karargahı",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="tr">
      <body className={inter.className}>
        <OnlinePresenceTracker />
        <PortalAuthGate>
          <Navbar />
          <GlobalGoalSiren />
          <NewSystemLaunchGate />
          {children}
        </PortalAuthGate>
        <Analytics />
      </body>
    </html>
  );
}