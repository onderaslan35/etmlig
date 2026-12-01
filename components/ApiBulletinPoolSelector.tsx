'use client';
import React, { useState } from 'react';
import {
  TURKEY_ALL_API_BOXES,
  ApiCategoryBox,
  RawApiTeamEntry
} from '@/utils/apiSportsMasterPool';

const normalizeSearch = (s: string) =>
  (s || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .trim();

export default function ApiBulletinPoolSelector({
  onPickApiTeam
}: {
  /** Seçilen takımın SAF API İSMİNİ (apiName) hiç değiştirmeden bülten satırına gönderir */
  onPickApiTeam: (payload: {
    apiName: string;
    apiTeamId?: number;
    apiLeagueId: number;
    etmlCategory: string;
    poolType: 'TFF' | 'DFO';
  }) => void;
}) {
  const [queries, setQueries] = useState<Record<string, string>>({});

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-3 gap-4">
      {TURKEY_ALL_API_BOXES.map((box: ApiCategoryBox) => {
        const q = normalizeSearch(queries[box.boxId] || '');
        const visibleTeams = box.teams.filter((t: RawApiTeamEntry) => {
          if (!q) return true;
          if (normalizeSearch(t.apiName).includes(q)) return true;
          return t.searchHints.some((h) => normalizeSearch(h).includes(q));
        });

        return (
          <div
            key={box.boxId}
            className={`rounded-2xl border shadow-xl overflow-hidden flex flex-col ${box.borderCls}`}
          >
            {/* KUTU BAŞLIĞI: SAF API-SPORTS LİG ADI VE ID */}
            <div className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${box.headerCls}`}>
              <div className="min-w-0">
                <div className="text-xs font-black uppercase tracking-wider truncate">
                  {box.apiLeagueTitle}
                </div>
                <div className="text-[10px] opacity-80 truncate">
                  Kart Kategorisi: {box.etmlCategory}
                </div>
              </div>
              <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black border ${box.badgeCls}`}>
                {visibleTeams.length} Takım
              </span>
            </div>

            {/* HIZLI FİLTRE */}
            <div className="p-2 bg-black/35 border-b border-white/10">
              <input
                type="text"
                value={queries[box.boxId] || ''}
                onChange={(e) =>
                  setQueries((prev) => ({ ...prev, [box.boxId]: e.target.value }))
                }
                placeholder={`${box.apiLeagueTitle} içinde ara...`}
                className="w-full px-3 py-1.5 rounded-xl bg-[#050b16] border border-white/15 text-xs text-white placeholder:text-slate-400 outline-none focus:border-sky-400"
              />
            </div>

            {/* SAF API İSİMLERİ LİSTESİ */}
            <div className="p-2 max-h-80 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
              {visibleTeams.map((team) => (
                <button
                  key={`${box.boxId}-${team.apiName}`}
                  type="button"
                  onClick={() =>
                    onPickApiTeam({
                      apiName: team.apiName, // %100 DEĞİŞTİRİLMEMİŞ API İSMİ!
                      apiTeamId: team.apiTeamId,
                      apiLeagueId: box.apiLeagueId,
                      etmlCategory: box.etmlCategory,
                      poolType: box.poolType
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-black/45 hover:bg-white/10 border border-white/10 hover:border-sky-400/70 text-left flex items-center justify-between gap-2 transition-all cursor-pointer group"
                >
                  <span className="font-mono text-xs font-bold text-white group-hover:text-amber-300 truncate">
                    {team.apiName}
                  </span>
                  <span className="shrink-0 text-[9.5px] font-black px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-400/30 group-hover:bg-amber-400 group-hover:text-slate-950">
                    EKLE
                  </span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}