'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  PORTAL_SESSION_EVENT,
  readPortalSession,
  PortalSession
} from '@/components/PortalAuthGate';

// ŞİMDİLİK SADECE ÖNDER ASLAN GÖRÜR; HERKESE AÇMAK İÇİN true YAPMAN YETERLİ
const HERKESE_ACIK = false;

interface StandingRow {
  rank: number;
  teamId: number;
  teamName: string;
  teamLogo: string;
  played: number;
  win: number;
  draw: number;
  lose: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  form: string;
}

interface RecentMatch {
  id: number;
  date: string;
  statusShort: string;
  homeName: string;
  homeLogo: string;
  homeGoals: number | string;
  awayName: string;
  awayLogo: string;
  awayGoals: number | string;
}

export default function LiglerMerkeziPage() {
  const [session, setSession] = useState<PortalSession | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [leagueTitle, setLeagueTitle] = useState<string>('Süper Lig');
  const [table, setTable] = useState<StandingRow[]>([]);
  const [recentMatches, setRecentMatches] = useState<RecentMatch[]>([]);

  useEffect(() => {
    const syncSession = () => {
      setSession(readPortalSession());
      setAuthChecked(true);
    };
    syncSession();
    window.addEventListener(PORTAL_SESSION_EVENT, syncSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener(PORTAL_SESSION_EVENT, syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  const isOnderAslan = Boolean(
    session &&
      session.role === 'player' &&
      String(session.name || '')
        .toLocaleUpperCase('tr-TR')
        .includes('ÖNDER ASLAN')
  );

  const canViewPage = HERKESE_ACIK || isOnderAslan;

  useEffect(() => {
    if (!authChecked || !canViewPage) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg('');

    fetch('/api/lig-tablosu?league=203&season=2026')
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data?.error) {
          setErrorMsg(data.error);
        } else {
          setLeagueTitle(data.leagueName || 'Süper Lig');
          setTable(Array.isArray(data.table) ? data.table : []);
          setRecentMatches(Array.isArray(data.recentMatches) ? data.recentMatches : []);
        }
      })
      .catch((e) => {
        if (!cancelled) setErrorMsg(e?.message || 'Bağlantı hatası');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authChecked, canViewPage]);

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#040917] text-slate-200 flex items-center justify-center p-6">
        <span className="text-xs font-black tracking-widest uppercase animate-pulse">
          Yükleniyor...
        </span>
      </div>
    );
  }

  if (!canViewPage) {
    return (
      <div className="min-h-screen bg-[#040917] text-slate-100 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-[#071126] p-6 shadow-2xl">
          <div className="text-3xl mb-2">🔒</div>
          <h1 className="text-base sm:text-lg font-black uppercase tracking-wider text-amber-300">
            Ligler Puan Durumu Merkezİ
          </h1>
          <p className="mt-2 text-xs text-slate-400 leading-relaxed">
            Bu bölüm şu an yalnızca sistem yöneticisi testine açıktır. Kısa süre sonra tüm yarışmacıların erişimine açılacaktır.
          </p>
          <Link
            href="/"
            className="mt-5 inline-block px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black uppercase tracking-wider"
          >
            ← Canlı Ekrana Dön
          </Link>
        </div>
      </div>
    );
  }

  const getRankBadgeStyle = (rank: number) => {
    if (rank <= 2) return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50';
    if (rank === 3) return 'bg-sky-500/20 text-sky-300 border-sky-400/50';
    if (rank === 4) return 'bg-amber-500/20 text-amber-300 border-amber-400/50';
    if (rank >= 16) return 'bg-rose-500/20 text-rose-300 border-rose-400/50';
    return 'bg-slate-900 text-slate-300 border-slate-700';
  };

  return (
    <div className="min-h-screen bg-[#040917] text-slate-100 px-3 sm:px-6 py-6">
      <div className="max-w-5xl mx-auto flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-500/30 bg-[#071126] px-4 py-3.5 shadow-xl">
          <div>
            <div className="text-[10px] font-black tracking-widest uppercase text-emerald-400">
              ÖNDER ASLAN ÖZEL TEST • 15 DK ÖNBELLEK
            </div>
            <h1 className="text-base sm:text-xl font-black uppercase tracking-wider text-white">
              🇹🇷 {leagueTitle} Puan Durumu (2026–2027)
            </h1>
          </div>
          <Link
            href="/"
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-black uppercase tracking-wider text-sky-300"
          >
            ← Canlı Maç Ekranı
          </Link>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-800 bg-[#071126] p-10 text-center text-xs font-black uppercase tracking-widest text-sky-300 animate-pulse">
            Süper Lig puan tablosu getiriliyor...
          </div>
        ) : errorMsg ? (
          <div className="rounded-2xl border border-rose-500/50 bg-rose-950/40 p-6 text-center text-xs font-bold text-rose-200">
            ❌ {errorMsg}
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-slate-800 bg-[#071126] overflow-hidden shadow-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse tabular-nums">
                  <thead>
                    <tr className="bg-[#040a18] border-b border-slate-800 text-[10px] sm:text-xs font-black uppercase tracking-wider text-slate-300">
                      <th className="py-3 px-2.5 w-11 text-center">#</th>
                      <th className="py-3 px-2.5">Takım</th>
                      <th className="py-3 px-2 text-center">O</th>
                      <th className="py-3 px-2 text-center text-emerald-400">G</th>
                      <th className="py-3 px-2 text-center text-slate-400">B</th>
                      <th className="py-3 px-2 text-center text-rose-400">M</th>
                      <th className="py-3 px-2 text-center hidden sm:table-cell">A</th>
                      <th className="py-3 px-2 text-center hidden sm:table-cell">Y</th>
                      <th className="py-3 px-2 text-center">AV</th>
                      <th className="py-3 px-2.5 text-center text-amber-300">P</th>
                      <th className="py-3 px-2.5 hidden md:table-cell">Form</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-xs sm:text-sm">
                    {table.map((row) => (
                      <tr key={row.teamId || row.rank} className="hover:bg-blue-950/30 transition-colors">
                        <td className="py-2.5 px-2.5 text-center">
                          <span
                            className={`inline-flex items-center justify-center w-6 h-6 rounded-md border text-[11px] font-black ${getRankBadgeStyle(
                              row.rank
                            )}`}
                          >
                            {row.rank}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 font-black text-white">
                          <div className="flex items-center gap-2 min-w-0">
                            {row.teamLogo && (
                              <img
                                src={row.teamLogo}
                                alt={row.teamName}
                                className="w-5 h-5 object-contain shrink-0"
                                loading="lazy"
                              />
                            )}
                            <span className="truncate">{row.teamName}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center font-bold text-slate-300">{row.played}</td>
                        <td className="py-2.5 px-2 text-center font-bold text-emerald-400">{row.win}</td>
                        <td className="py-2.5 px-2 text-center font-bold text-slate-400">{row.draw}</td>
                        <td className="py-2.5 px-2 text-center font-bold text-rose-400">{row.lose}</td>
                        <td className="py-2.5 px-2 text-center text-slate-400 hidden sm:table-cell">{row.goalsFor}</td>
                        <td className="py-2.5 px-2 text-center text-slate-400 hidden sm:table-cell">{row.goalsAgainst}</td>
                        <td className="py-2.5 px-2 text-center font-bold text-sky-300">
                          {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                        </td>
                        <td className="py-2.5 px-2.5 text-center font-black text-amber-300 text-sm sm:text-base">
                          {row.points}
                        </td>
                        <td className="py-2.5 px-2.5 hidden md:table-cell">
                          <div className="flex items-center gap-1">
                            {(row.form || '')
                              .split('')
                              .slice(-5)
                              .map((ch, i) => {
                                const cls =
                                  ch === 'W'
                                    ? 'bg-emerald-600 text-white'
                                    : ch === 'D'
                                    ? 'bg-slate-600 text-white'
                                    : ch === 'L'
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-slate-800 text-slate-400';
                                return (
                                  <span
                                    key={i}
                                    className={`w-4 h-4 rounded text-[9px] font-black flex items-center justify-center ${cls}`}
                                  >
                                    {ch === 'W' ? 'G' : ch === 'D' ? 'B' : ch === 'L' ? 'M' : ch}
                                  </span>
                                );
                              })}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {recentMatches.length > 0 && (
              <div className="rounded-2xl border border-slate-800 bg-[#071126] p-4 shadow-xl">
                <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-sky-300 mb-3">
                  Son Süper Lig Maçları
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {recentMatches.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#040a18] px-3 py-2 text-xs font-bold"
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        {m.homeLogo && <img src={m.homeLogo} alt="" className="w-4 h-4 object-contain shrink-0" />}
                        <span className="truncate text-slate-200">{m.homeName}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-amber-300 font-black shrink-0 tabular-nums">
                        {m.homeGoals} - {m.awayGoals}
                      </span>
                      <div className="flex items-center justify-end gap-1.5 min-w-0 flex-1 text-right">
                        <span className="truncate text-slate-200">{m.awayName}</span>
                        {m.awayLogo && <img src={m.awayLogo} alt="" className="w-4 h-4 object-contain shrink-0" />}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}