"use client";

import React, { useEffect, useState } from "react";

interface MatchSquadModalProps {
  isOpen: boolean;
  onClose: () => void;
  fixtureId: number | string | null;
  homeId?: number | string;
  awayId?: number | string;
  homeName?: string;
  awayName?: string;
}

type MainTab = "lineup" | "injuries" | "squad";
type TeamSide = "home" | "away";

const POS_LABELS: Record<string, string> = {
  G: "KL",
  D: "DF",
  M: "OS",
  F: "FV",
  Goalkeeper: "Kaleciler",
  Defender: "Defans",
  Midfielder: "Orta Saha",
  Attacker: "Hücum / Forvet",
};

export default function MatchSquadModal({
  isOpen,
  onClose,
  fixtureId,
  homeId,
  awayId,
  homeName,
  awayName,
}: MatchSquadModalProps) {
  const [activeTab, setActiveTab] = useState<MainTab>("lineup");
  const [activeSide, setActiveSide] = useState<TeamSide>("home");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !fixtureId) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({ fixtureId: String(fixtureId) });
    if (homeId) params.set("homeId", String(homeId));
    if (awayId) params.set("awayId", String(awayId));

    fetch(`/api/match-squads?${params.toString()}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Veri alınamadı");
        if (!cancelled) setData(json);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || "Bağlantı hatası oluştu.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, fixtureId, homeId, awayId]);

  if (!isOpen) return null;

  const hName = data?.teams?.home?.name || homeName || "Ev Sahibi";
  const aName = data?.teams?.away?.name || awayName || "Deplasman";
  const currentLineup = data?.lineups?.[activeSide];
  const currentInjuries: any[] = data?.injuries?.[activeSide] || [];
  const currentSquad: any[] = data?.squads?.[activeSide] || [];
  const totalInjuriesCount =
    (data?.injuries?.home?.length || 0) + (data?.injuries?.away?.length || 0);

  const badgeStyle = (category: string) => {
    if (category === "suspended")
      return "bg-red-500/20 text-red-300 border border-red-500/40";
    if (category === "doubtful")
      return "bg-amber-500/20 text-amber-300 border border-amber-500/40";
    return "bg-rose-500/20 text-rose-300 border border-rose-500/40";
  };

  const groupedSquad = ["Goalkeeper", "Defender", "Midfielder", "Attacker"].map((pos) => ({
    title: POS_LABELS[pos] || pos,
    players: currentSquad.filter((p) => p.position === pos),
  }));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Üst Başlık */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/70 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold sm:text-base">
            <span>{hName}</span>
            <span className="text-slate-500">vs</span>
            <span>{aName}</span>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg bg-slate-800 px-3 py-1 text-sm font-medium text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            Kapat ✕
          </button>
        </div>

        {/* Ev Sahibi / Deplasman Seçici */}
        <div className="grid grid-cols-2 gap-2 border-b border-slate-800 bg-slate-900/90 p-3">
          {(["home", "away"] as TeamSide[]).map((side) => {
            const team = data?.teams?.[side];
            const label = side === "home" ? hName : aName;
            const active = activeSide === side;
            const injCount = data?.injuries?.[side]?.length || 0;

            return (
              <button
                key={side}
                onClick={() => setActiveSide(side)}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  active
                    ? "bg-emerald-600 text-white shadow-md"
                    : "bg-slate-800/80 text-slate-300 hover:bg-slate-800"
                }`}
              >
                {team?.logo && (
                  <img src={team.logo} alt={label} className="h-5 w-5 object-contain" />
                )}
                <span className="truncate">{label}</span>
                {injCount > 0 && (
                  <span className="rounded-full bg-red-500/90 px-1.5 py-0.5 text-[11px] font-bold text-white">
                    {injCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* 3 Ana Sekme */}
        <div className="grid grid-cols-3 border-b border-slate-800 bg-slate-950/40 text-xs font-semibold sm:text-sm">
          <button
            onClick={() => setActiveTab("lineup")}
            className={`py-3 text-center transition ${
              activeTab === "lineup"
                ? "border-b-2 border-emerald-400 text-emerald-400"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {currentLineup?.isOfficial ? "Resmi İlk 11" : "Son Maç 11'i"}
          </button>
          <button
            onClick={() => setActiveTab("injuries")}
            className={`py-3 text-center transition ${
              activeTab === "injuries"
                ? "border-b-2 border-emerald-400 text-emerald-400"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Sakat & Cezalı {totalInjuriesCount > 0 ? `(${currentInjuries.length})` : ""}
          </button>
          <button
            onClick={() => setActiveTab("squad")}
            className={`py-3 text-center transition ${
              activeTab === "squad"
                ? "border-b-2 border-emerald-400 text-emerald-400"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Tam Kadro ({currentSquad.length})
          </button>
        </div>

        {/* İçerik Alanı */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading && (
            <div className="py-12 text-center text-sm text-slate-400">
              Kadro ve sakatlık verileri yükleniyor...
            </div>
          )}

          {!loading && error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-center text-sm text-red-300">
              {error}
            </div>
          )}

          {/* SEKME 1: İLK 11 / SON 11 */}
          {!loading && !error && activeTab === "lineup" && (
            <div>
              {!currentLineup ? (
                <div className="py-8 text-center text-sm text-slate-400">
                  Bu takım için kadro verisi bulunamadı.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-800/70 px-3 py-2 text-xs">
                    <span
                      className={`rounded-md px-2 py-1 font-semibold ${
                        currentLineup.isOfficial
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {currentLineup.isOfficial
                        ? "Resmi Maç 11'i Açıklandı"
                        : currentLineup.lastMatchInfo}
                    </span>
                    <div className="flex items-center gap-3 text-slate-300">
                      {currentLineup.formation && (
                        <span>
                          Diziliş: <strong>{currentLineup.formation}</strong>
                        </span>
                      )}
                      {currentLineup.coach?.name && (
                        <span>
                          T.D: <strong>{currentLineup.coach.name}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* İlk 11 Listesi */}
                  <div>
                    <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                      İlk 11
                    </h4>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {(currentLineup.startXI || []).map((item: any, idx: number) => {
                        const p = item.player;
                        const inj = currentInjuries.find(
                          (x) => Number(x.playerId) === Number(p?.id)
                        );
                        return (
                          <div
                            key={p?.id || idx}
                            className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-800/40 px-3 py-2 text-sm"
                          >
                            <div className="flex items-center gap-2.5 truncate">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-700 text-xs font-bold text-emerald-300">
                                {p?.number ?? "-"}
                              </span>
                              <span className="truncate font-medium">{p?.name}</span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {inj && (
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${badgeStyle(
                                    inj.category
                                  )}`}
                                >
                                  {inj.reasonLabel}
                                </span>
                              )}
                              <span className="text-xs font-semibold text-slate-400">
                                {POS_LABELS[p?.pos] || p?.pos || ""}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Yedekler */}
                  {(currentLineup.substitutes || []).length > 0 && (
                    <div>
                      <h4 className="mb-2 mt-4 text-xs font-bold uppercase tracking-wider text-slate-400">
                        Yedekler
                      </h4>
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {currentLineup.substitutes.map((item: any, idx: number) => {
                          const p = item.player;
                          return (
                            <div
                              key={p?.id || idx}
                              className="flex items-center justify-between rounded-lg bg-slate-800/25 px-3 py-1.5 text-xs text-slate-300"
                            >
                              <div className="flex items-center gap-2 truncate">
                                <span className="w-5 text-slate-500">{p?.number ?? "-"}</span>
                                <span className="truncate">{p?.name}</span>
                              </div>
                              <span className="text-slate-500">
                                {POS_LABELS[p?.pos] || p?.pos || ""}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* SEKME 2: SAKAT & CEZALILAR */}
          {!loading && !error && activeTab === "injuries" && (
            <div>
              {currentInjuries.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-800/30 py-8 text-center text-sm text-slate-400">
                  Bu maç için bildirilmiş sakat veya cezalı oyuncu görünmüyor.
                </div>
              ) : (
                <div className="space-y-2">
                  {currentInjuries.map((inj: any) => (
                    <div
                      key={inj.playerId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-800/40 px-3 py-2.5"
                    >
                      <div className="flex items-center gap-3 truncate">
                        {inj.photo ? (
                          <img
                            src={inj.photo}
                            alt={inj.name}
                            loading="lazy"
                            className="h-9 w-9 shrink-0 rounded-full bg-slate-700 object-cover"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-700 text-xs font-bold">
                            !
                          </div>
                        )}
                        <span className="truncate text-sm font-semibold">{inj.name}</span>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold ${badgeStyle(
                          inj.category
                        )}`}
                      >
                        {inj.reasonLabel}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SEKME 3: TAM KADRO (ORİJİNAL KADRO) */}
          {!loading && !error && activeTab === "squad" && (
            <div className="space-y-5">
              {currentSquad.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-400">
                  Takım kadro listesi bulunamadı.
                </div>
              ) : (
                groupedSquad.map(
                  (group) =>
                    group.players.length > 0 && (
                      <div key={group.title}>
                        <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                          {group.title} ({group.players.length})
                        </h4>
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {group.players.map((p: any) => (
                            <div
                              key={p.id}
                              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-sm ${
                                p.absence
                                  ? "border-red-500/30 bg-red-950/20"
                                  : "border-slate-800 bg-slate-800/40"
                              }`}
                            >
                              <div className="flex items-center gap-2.5 truncate">
                                {p.photo && (
                                  <img
                                    src={p.photo}
                                    alt={p.name}
                                    loading="lazy"
                                    className="h-7 w-7 shrink-0 rounded-full bg-slate-700 object-cover"
                                  />
                                )}
                                <span className="w-5 shrink-0 text-xs font-bold text-slate-400">
                                  {p.number ?? "-"}
                                </span>
                                <span className="truncate font-medium">{p.name}</span>
                              </div>
                              {p.absence ? (
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${badgeStyle(
                                    p.absence.category
                                  )}`}
                                >
                                  {p.absence.label}
                                </span>
                              ) : (
                                p.age && (
                                  <span className="shrink-0 text-xs text-slate-500">
                                    {p.age} y
                                  </span>
                                )
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )
                )
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}