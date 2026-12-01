'use client';
import React, { useState } from 'react';
import {
  ALL_API_POOL_BOXES,
  ApiCategoryBox,
  PoolRegionCode,
  RawApiTeamEntry
} from '@/utils/apiSportsMasterPool';

const REGION_FILTERS: Array<{ code: 'ALL' | PoolRegionCode; label: string }> = [
  { code: 'ALL', label: `🌍 TÜMÜ (${ALL_API_POOL_BOXES.length})` },
  { code: 'TR', label: '🇹🇷 TÜRKİYE' },
  { code: 'UEFA', label: '⭐ UEFA (ŞL•AL•KL)' },
  { code: 'ENG', label: '🏴󠁧󠁢󠁥󠁮󠁧󠁿 İNGİLTERE' },
  { code: 'ESP', label: '🇪🇸 İSPANYA' },
  { code: 'ITA', label: '🇮🇹 İTALYA' },
  { code: 'GER', label: '🇩🇪 ALMANYA' },
  { code: 'FRA', label: '🇫🇷 FRANSA' },
  { code: 'NED', label: '🇳🇱 HOLLANDA' },
  { code: 'POR', label: '🇵🇹 PORTEKİZ' },
  { code: 'BEL', label: '🇧🇪 BELÇİKA' },
  { code: 'SCO', label: '🏴󠁧󠁢󠁳󠁣󠁴󠁿 İSKOÇYA' },
  { code: 'AUT', label: '🇦🇹 AVUSTURYA' },
  { code: 'DEN', label: '🇩🇰 DANİMARKA' },
  { code: 'SUI', label: '🇨🇭 İSVİÇRE' },
  { code: 'SWE', label: '🇸🇪 İSVEÇ' },
  { code: 'NOR', label: '🇳🇴 NORVEÇ' },
  { code: 'GRE', label: '🇬🇷 YUNANİSTAN' },
  { code: 'BUL', label: '🇧🇬 BULGARİSTAN' },
  { code: 'POL', label: '🇵🇱 POLONYA' },
  { code: 'CZE', label: '🇨🇿 ÇEKYA' },
  { code: 'CRO', label: '🇭🇷 HIRVATİSTAN' },
  { code: 'SRB', label: '🇷🇸 SIRBİSTAN' },
  { code: 'UKR', label: '🇺🇦 UKRAYNA' }
];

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
  onPickApiTeam: (payload: {
    apiName: string;
    apiTeamId?: number;
    apiLeagueId: number;
    etmlCategory: string;
    poolType: 'TFF' | 'DFO';
  }) => void;
}) {
  // Her akordeon başlığı varsayılan KAPALI gelir; tıkladığın açılır, tekrar tıkladığın kapanır
  const [openBoxes, setOpenBoxes] = useState<Record<string, boolean>>({});
  const [selectedRegion, setSelectedRegion] = useState<'ALL' | PoolRegionCode>('ALL');
  const [globalQuery, setGlobalQuery] = useState<string>('');
  const [boxQueries, setBoxQueries] = useState<Record<string, string>>({});

  const toggleBox = (boxId: string) => {
    setOpenBoxes((prev) => ({ ...prev, [boxId]: !prev[boxId] }));
  };

  const collapseAll = () => setOpenBoxes({});

  const gq = normalizeSearch(globalQuery);

  const regionFilteredBoxes = ALL_API_POOL_BOXES.filter(
    (b) => selectedRegion === 'ALL' || b.countryCode === selectedRegion
  );

  return (
    <div className="w-full flex flex-col gap-3">
      {/* ÜST HIZLI ÜLKE SEÇİCİ VE GENEL TAKIM ARAMA ÇUBUĞU */}
      <div className="flex flex-col gap-2 bg-slate-950/90 p-2.5 rounded-xl border border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5">
          {REGION_FILTERS.map((rf) => {
            const active = selectedRegion === rf.code;
            return (
              <button
                key={rf.code}
                type="button"
                onClick={() => setSelectedRegion(rf.code)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-slate-950 border-amber-200 shadow-[0_0_10px_rgba(245,158,11,0.45)]'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500 hover:text-white'
                }`}
              >
                {rf.label}
              </button>
            );
          })}

          {Object.values(openBoxes).some(Boolean) && (
            <button
              type="button"
              onClick={collapseAll}
              className="ml-auto px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-rose-950/80 hover:bg-rose-800 text-rose-200 border border-rose-500/50 cursor-pointer"
            >
              TÜM AÇIK KUTULARI KAPAT ▲
            </button>
          )}
        </div>

        <input
          type="text"
          value={globalQuery}
          onChange={(e) => setGlobalQuery(e.target.value)}
          placeholder="🔎 Tüm 29 Lig & Kupa içinde takım ara (Örn: Ludogorets, Brondby, PAOK, Arsenal, Göztepe)..."
          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-amber-300 font-bold placeholder:text-slate-500 outline-none focus:border-amber-400"
        />
      </div>

      {/* ALTA DOĞRU SIRALI AKORDEON LİSTESİ (TIKLA AÇ / TIKLA GİZLE) */}
      <div className="flex flex-col gap-2 max-h-[540px] overflow-y-auto pr-1 custom-scrollbar">
        {regionFilteredBoxes.map((box: ApiCategoryBox) => {
          const localQ = normalizeSearch(boxQueries[box.boxId] || '');
          const effectiveQ = gq || localQ;

          const visibleTeams = box.teams.filter((team: RawApiTeamEntry) => {
            if (!effectiveQ) return true;
            if (normalizeSearch(team.apiName).includes(effectiveQ)) return true;
            return team.searchHints.some((h) => normalizeSearch(h).includes(effectiveQ));
          });

          if (gq && visibleTeams.length === 0) {
            return null;
          }

          const isOpen = gq ? visibleTeams.length > 0 : Boolean(openBoxes[box.boxId]);

          return (
            <div
              key={box.boxId}
              className={`rounded-xl border overflow-hidden transition-all shrink-0 ${box.borderCls}`}
            >
              {/* AKORDEON BAŞLIĞI: TIKLA AÇ / TIKLA KAPAT */}
              <button
                type="button"
                onClick={() => toggleBox(box.boxId)}
                className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${box.headerCls}`}
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-xs sm:text-[13px] font-black tracking-wide truncate">
                    {box.apiLeagueTitle}
                  </span>
                  <span className="text-[9.5px] font-bold px-2 py-0.5 rounded bg-black/35 text-white/80 border border-white/10">
                    Bülten Kat: {box.etmlCategory}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${box.badgeCls}`}>
                    {visibleTeams.length} Takım
                  </span>
                  <span className="w-6 h-6 rounded-lg bg-black/40 border border-white/15 flex items-center justify-center text-[11px] font-black text-amber-300">
                    {isOpen ? '▲' : '▼'}
                  </span>
                </div>
              </button>

              {/* AÇILIR İÇERİK (SADECE TIKLANDIĞINDA AÇILIR) */}
              {isOpen && (
                <div className="p-2.5 bg-black/45 border-t border-white/10 flex flex-col gap-2">
                  {!gq && (
                    <input
                      type="text"
                      value={boxQueries[box.boxId] || ''}
                      onChange={(e) =>
                        setBoxQueries((prev) => ({ ...prev, [box.boxId]: e.target.value }))
                      }
                      placeholder={`${box.apiLeagueTitle} içinde hızlı filtrele...`}
                      className="w-full px-3 py-1.5 rounded-lg bg-[#050b16] border border-white/15 text-xs text-white placeholder:text-slate-400 outline-none focus:border-amber-400"
                    />
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-1.5 max-h-64 overflow-y-auto pr-1 custom-scrollbar">
                    {visibleTeams.map((team) => (
                      <button
                        key={`${box.boxId}-${team.apiName}`}
                        type="button"
                        onClick={() =>
                          onPickApiTeam({
                            apiName: team.apiName,
                            apiTeamId: team.apiTeamId,
                            apiLeagueId: box.apiLeagueId,
                            etmlCategory: box.etmlCategory,
                            poolType: box.poolType
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-lg bg-slate-950/85 hover:bg-white/10 border border-white/10 hover:border-amber-400/75 text-left flex items-center justify-between gap-2 transition-all cursor-pointer group"
                      >
                        <span className="font-mono text-[11.5px] font-bold text-white group-hover:text-amber-300 truncate">
                          {team.apiName}
                        </span>
                        <span className="shrink-0 text-[9px] font-black px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-400/30 group-hover:bg-amber-400 group-hover:text-slate-950">
                          SEÇ
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}