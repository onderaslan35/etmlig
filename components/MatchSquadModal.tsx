'use client';

import React, { useEffect, useMemo, useState } from 'react';

type VisualMode = 'fotmob' | 'ebook-light' | 'ebook-dark' | 'etml-classic';
type SubViewId = 'PITCH' | 'INJURIES' | 'FULL_SQUAD';

export interface MatchSquadModalProps {
  fixtureId?: number | string | null;
  homeId?: number;
  awayId?: number;
  homeName: string;
  awayName: string;
  homeLogo?: string;
  awayLogo?: string;
  matchDate?: string;
  visualMode?: VisualMode;
  existingLineups?: any[];
  existingInjuries?: any[];
  onOpenPlayerProfile?: (
    playerId: number,
    playerName?: string,
    playerPhoto?: string,
    teamName?: string,
    teamLogo?: string
  ) => void;
}

const POS_GROUP_TITLES: Record<string, string> = {
  Goalkeeper: 'Kaleciler',
  Defender: 'Defans',
  Midfielder: 'Orta Saha',
  Attacker: 'Hücum / Forvet'
};

const POS_SHORT_TR: Record<string, string> = {
  G: 'Kaleci',
  D: 'Defans',
  M: 'Orta Saha',
  F: 'Forvet'
};

function shortSurname(fullName: string): string {
  const clean = String(fullName || '').trim();
  if (!clean) return '';
  const parts = clean.split(/\s+/);
  if (parts.length <= 1) return clean;
  const last = parts[parts.length - 1];
  return last.length <= 2 && parts.length >= 2 ? `${parts[parts.length - 2]} ${last}` : last;
}

function posWeight(pos?: string): number {
  const p = String(pos || '').toUpperCase();
  if (p.startsWith('G')) return 0;
  if (p.startsWith('D')) return 1;
  if (p.startsWith('M')) return 2;
  return 3;
}

function buildPitchRowsFromApi(startXI: any[], formation: string, isAway: boolean): any[][] {
  if (!Array.isArray(startXI) || startXI.length === 0) return [];

  const players = startXI.map((entry: any) => {
    const p = entry?.player || entry || {};
    const pid = Number(p.id || 0);
    const name = String(p.name || '');
    return {
      id: pid,
      name,
      shortName: p.shortName || shortSurname(name),
      number: p.number ?? '',
      pos: String(p.pos || 'M').toUpperCase(),
      grid: String(p.grid || '').trim(),
      photo:
        p.photo || (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : '')
    };
  });

  const validGrid = players.filter((p) => /^\d+:\d+$/.test(p.grid));
  let rows: any[][] = [];

  if (validGrid.length >= 8) {
    const byRow = new Map<number, Array<{ col: number; player: any }>>();
    players.forEach((pl, idx) => {
      const [rStr, cStr] = pl.grid.split(':');
      const rNum = parseInt(rStr, 10) || (idx === 0 ? 1 : 3);
      const cNum = parseInt(cStr, 10) || idx + 1;
      const list = byRow.get(rNum) || [];
      list.push({ col: cNum, player: pl });
      byRow.set(rNum, list);
    });
    rows = Array.from(byRow.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, list]) => list.sort((x, y) => x.col - y.col).map((i) => i.player));
  } else {
    const sorted = [...players].sort((a, b) => posWeight(a.pos) - posWeight(b.pos));
    const gk = sorted[0];
    const rest = sorted.slice(1);
    const fmt = String(formation || '4-3-3')
      .split('-')
      .map((n) => parseInt(n.trim(), 10))
      .filter((n) => !isNaN(n) && n > 0);
    if (gk && fmt.reduce((s, x) => s + x, 0) === rest.length) {
      rows.push([gk]);
      let cur = 0;
      fmt.forEach((cnt) => {
        rows.push(rest.slice(cur, cur + cnt));
        cur += cnt;
      });
    } else if (players.length >= 11) {
      rows = [[players[0]], players.slice(1, 5), players.slice(5, 9), players.slice(9, 11)];
    } else {
      rows = [players];
    }
  }

  return isAway ? [...rows].reverse().map((r) => [...r].reverse()) : rows;
}

export default function MatchSquadModal({
  fixtureId,
  homeId = 0,
  awayId = 0,
  homeName,
  awayName,
  homeLogo = '',
  awayLogo = '',
  matchDate = '',
  visualMode = 'fotmob',
  existingLineups = [],
  existingInjuries = [],
  onOpenPlayerProfile
}: MatchSquadModalProps) {
  const [subView, setSubView] = useState<SubViewId>('PITCH');
  const [lineupSourceMode, setLineupSourceMode] = useState<'AUTO' | 'LAST'>('AUTO');
  const [squadSide, setSquadSide] = useState<'home' | 'away'>('home');
  const [apiData, setApiData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const isLight = visualMode === 'ebook-light';
  const ui = isLight
    ? {
        cardBg: 'bg-[#ffffff] border-[#e5e8ef] text-[#0f172a]',
        subBg: 'bg-[#f3f5f8]',
        divider: 'border-[#e8ebf0]',
        muted: 'text-[#64748b]'
      }
    : visualMode === 'etml-classic'
    ? {
        cardBg: 'bg-[#08132b] border-[#1e293b] text-[#f8fafc]',
        subBg: 'bg-[#0d1d40]',
        divider: 'border-[#1e293b]',
        muted: 'text-[#94a3b8]'
      }
    : {
        cardBg: 'bg-[#18191e] border-[#282a32] text-[#f3f4f6]',
        subBg: 'bg-[#22242c]',
        divider: 'border-[#282a32]',
        muted: 'text-[#9ca3af]'
      };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const params = new URLSearchParams();
    if (fixtureId && Number(fixtureId) > 0) params.set('fixtureId', String(fixtureId));
    if (homeId > 0) params.set('homeId', String(homeId));
    if (awayId > 0) params.set('awayId', String(awayId));
    if (homeName) params.set('home', homeName);
    if (awayName) params.set('away', awayName);
    if (matchDate) params.set('date', matchDate);

    fetch(`/api/match-squads?${params.toString()}`)
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled && !json?.error) {
          setApiData(json);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fixtureId, homeId, awayId, homeName, awayName, matchDate]);

  const { homeInjuries, awayInjuries, injuryMapByPid } = useMemo(() => {
    const hApi: any[] = apiData?.injuries?.home || [];
    const aApi: any[] = apiData?.injuries?.away || [];

    let hList = hApi;
    let aList = aApi;

    if (hList.length === 0 && aList.length === 0 && existingInjuries.length > 0) {
      hList = existingInjuries
        .filter((x: any) => x.isHome || (homeId > 0 && Number(x.teamId) === homeId))
        .map((x: any) => ({
          playerId: Number(x.playerId || 0),
          name: x.playerName,
          photo: x.playerPhoto,
          reasonLabel: x.reasonTr || 'Kadroda Yok',
          category: x.isQuestionable ? 'doubtful' : 'injury',
          isCarriedOver: false
        }));
      aList = existingInjuries
        .filter((x: any) => !x.isHome && (!homeId || Number(x.teamId) !== homeId))
        .map((x: any) => ({
          playerId: Number(x.playerId || 0),
          name: x.playerName,
          photo: x.playerPhoto,
          reasonLabel: x.reasonTr || 'Kadroda Yok',
          category: x.isQuestionable ? 'doubtful' : 'injury',
          isCarriedOver: false
        }));
    }

    const byPid = new Map<number, any>();
    [...hList, ...aList].forEach((inj) => {
      if (Number(inj.playerId) > 0) byPid.set(Number(inj.playerId), inj);
    });

    return { homeInjuries: hList, awayInjuries: aList, injuryMapByPid: byPid };
  }, [apiData, existingInjuries, homeId]);

  const totalInjuries = homeInjuries.length + awayInjuries.length;
  const hasCarriedOverItems = [...homeInjuries, ...awayInjuries].some((x) => x.isCarriedOver);

  const hasParentOfficial = existingLineups.length >= 2;
  const hasApiOfficial = Boolean(apiData?.hasOfficial);
  const hasAnyOfficial = hasParentOfficial || hasApiOfficial;
  const hasLastMatchLineups = Boolean(
    apiData?.lastLineups?.home?.startXI?.length || apiData?.lastLineups?.away?.startXI?.length
  );

  const showingLastMatch =
    lineupSourceMode === 'LAST' || (!hasAnyOfficial && hasLastMatchLineups);

  const emptyAbsenceText = hasAnyOfficial
    ? 'Maç kadrosunda bildirilen eksik görünmüyor.'
    : 'Resmi maç önü eksik raporu henüz yayınlanmadı (genellikle son 24–48 saatte düşer).';

  const activePitchData = useMemo(() => {
    if (!showingLastMatch && hasParentOfficial) {
      const h = existingLineups.find((l: any) => !l.isAway) || existingLineups[0];
      const a = existingLineups.find((l: any) => l.isAway) || existingLineups[1];
      return {
        isOfficial: true,
        homeInfo: 'Resmi İlk 11',
        awayInfo: 'Resmi İlk 11',
        homeFormation: h?.formation || '',
        awayFormation: a?.formation || '',
        homeRows: h?.pitchRows || [],
        awayRows: a?.pitchRows || [],
        homeSubs: h?.substitutes || [],
        awaySubs: a?.substitutes || []
      };
    }

    const src = showingLastMatch ? apiData?.lastLineups : apiData?.officialLineups;
    const hRaw = src?.home;
    const aRaw = src?.away;
    if (!hRaw && !aRaw) return null;

    const mapSubs = (subs: any[]) =>
      (Array.isArray(subs) ? subs : []).map((s: any) => {
        const p = s?.player || s || {};
        const pid = Number(p.id || 0);
        return {
          id: pid,
          name: String(p.name || ''),
          number: p.number ?? '',
          pos: String(p.pos || ''),
          photo:
            p.photo || (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : '')
        };
      });

    return {
      isOfficial: !showingLastMatch,
      homeInfo: hRaw?.lastMatchInfo || (showingLastMatch ? 'Son Maç 11’i' : 'Resmi İlk 11'),
      awayInfo: aRaw?.lastMatchInfo || (showingLastMatch ? 'Son Maç 11’i' : 'Resmi İlk 11'),
      homeFormation: hRaw?.formation || '',
      awayFormation: aRaw?.formation || '',
      homeRows: buildPitchRowsFromApi(hRaw?.startXI || [], hRaw?.formation || '', false),
      awayRows: buildPitchRowsFromApi(aRaw?.startXI || [], aRaw?.formation || '', true),
      homeSubs: mapSubs(hRaw?.substitutes || []),
      awaySubs: mapSubs(aRaw?.substitutes || [])
    };
  }, [showingLastMatch, hasParentOfficial, existingLineups, apiData]);

  const hCrest = homeLogo || apiData?.teams?.home?.logo || '';
  const aCrest = awayLogo || apiData?.teams?.away?.logo || '';
  const homeSquad: any[] = apiData?.squads?.home || [];
  const awaySquad: any[] = apiData?.squads?.away || [];
  const activeSquadList = squadSide === 'home' ? homeSquad : awaySquad;

  const badgeCls = (cat?: string) => {
    if (cat === 'suspended') return 'bg-red-500/20 text-red-400 border border-red-500/40';
    if (cat === 'doubtful') return 'bg-amber-500/20 text-amber-400 border border-amber-500/40';
    return 'bg-rose-500/20 text-rose-400 border border-rose-500/40';
  };

  const handlePlayerClick = (pid: number, name: string, photo: string, isHomeTeam: boolean) => {
    if (pid > 0 && onOpenPlayerProfile) {
      onOpenPlayerProfile(
        pid,
        name,
        photo,
        isHomeTeam ? homeName : awayName,
        isHomeTeam ? hCrest : aCrest
      );
    }
  };

  return (
    <div className="max-w-[650px] mx-auto w-full space-y-3 tabular-nums">
      {/* ÜST 3'LÜ ALT SEKME ÇUBUĞU */}
      <div className={`rounded-2xl border ${ui.cardBg} p-1.5 grid grid-cols-3 gap-1.5`}>
        <button
          type="button"
          onClick={() => setSubView('PITCH')}
          className={`py-2 px-2 rounded-xl text-[11.5px] sm:text-xs font-extrabold cursor-pointer transition-all ${
            subView === 'PITCH' ? 'bg-[#00985f] text-white shadow-xs' : `${ui.subBg} ${ui.muted}`
          }`}
        >
          {hasAnyOfficial && !showingLastMatch ? 'Resmi İlk 11' : 'Son Maç 11’i'}
        </button>

        <button
          type="button"
          onClick={() => setSubView('INJURIES')}
          className={`py-2 px-2 rounded-xl text-[11.5px] sm:text-xs font-extrabold cursor-pointer transition-all flex items-center justify-center gap-1.5 ${
            subView === 'INJURIES' ? 'bg-[#00985f] text-white shadow-xs' : `${ui.subBg} ${ui.muted}`
          }`}
        >
          <span>Sakat &amp; Cezalı</span>
          {totalInjuries > 0 && (
            <span className="px-1.5 py-[1px] rounded-full bg-rose-500 text-white text-[10px] font-black">
              {totalInjuries}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubView('FULL_SQUAD')}
          className={`py-2 px-2 rounded-xl text-[11.5px] sm:text-xs font-extrabold cursor-pointer transition-all ${
            subView === 'FULL_SQUAD'
              ? 'bg-[#00985f] text-white shadow-xs'
              : `${ui.subBg} ${ui.muted}`
          }`}
        >
          Tam Kadro
        </button>
      </div>

      {loading && !activePitchData && totalInjuries === 0 && (
        <div className={`rounded-2xl border ${ui.cardBg} p-8 text-center text-xs font-semibold ${ui.muted}`}>
          Son 11, önceki maç kart/sakatlık taraması ve tam kadrolar yükleniyor...
        </div>
      )}

      {/* GÖRÜNÜM 1: SAHA DİZİLİŞİ */}
      {subView === 'PITCH' && (
        <>
          {hasAnyOfficial && hasLastMatchLineups && (
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => setLineupSourceMode((m) => (m === 'LAST' ? 'AUTO' : 'LAST'))}
                className={`px-3 py-1.5 rounded-xl border ${ui.cardBg} text-[11px] font-extrabold cursor-pointer`}
              >
                {showingLastMatch ? '🟢 Resmi Maç 11’ine Dön' : '🕒 Takımların Son Maç 11’ini Gör'}
              </button>
            </div>
          )}

          {activePitchData ? (
            <div
              className={`rounded-2xl overflow-hidden border shadow-md ${
                activePitchData.isOfficial ? 'border-[#199e5f]/55' : 'border-amber-500/40'
              }`}
            >
              {!activePitchData.isOfficial && (
                <div className="bg-[#232b36] px-3.5 py-2 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-white">
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black">
                    Son Resmi Maç 11’leri
                  </span>
                  <span className="text-[10.5px] text-slate-300 font-semibold">
                    Sakat ve son maçta kırmızı kart görenler işaretlidir
                  </span>
                </div>
              )}

              <div
                className={`${
                  activePitchData.isOfficial ? 'bg-[#0a7542]' : 'bg-[#3b4756]'
                } px-3.5 py-2 border-b border-white/15 text-white flex items-center justify-between gap-2 text-xs`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {hCrest && <img src={hCrest} alt="" className="w-5 h-5 object-contain shrink-0" />}
                  <span className="font-black uppercase truncate">{homeName}</span>
                  {activePitchData.homeFormation && (
                    <span className="text-white/80 font-extrabold">
                      · {activePitchData.homeFormation}
                    </span>
                  )}
                </div>
                <span className="text-[10.5px] font-bold text-white/85 truncate">
                  {activePitchData.homeInfo}
                </span>
              </div>

              <div
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(180deg, rgba(255,255,255,0.035) 0px, rgba(255,255,255,0.035) 46px, transparent 46px, transparent 92px)'
                }}
                className={`relative w-full ${
                  activePitchData.isOfficial ? 'bg-[#0e8e51]' : 'bg-[#4b5868]'
                } text-white`}
              >
                <div className="pointer-events-none absolute inset-2.5 sm:inset-3.5 border-[1.5px] border-white/25 rounded-[3px]">
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[54%] h-[13%] border-b-[1.5px] border-x-[1.5px] border-white/25" />
                  <div className="absolute top-1/2 left-0 right-0 -translate-y-1/2 border-t-[1.5px] border-white/25" />
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border-[1.5px] border-white/25" />
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[54%] h-[13%] border-t-[1.5px] border-x-[1.5px] border-white/25" />
                </div>

                {/* EV SAHİBİ */}
                <div className="relative z-10 min-h-[300px] sm:min-h-[340px] flex flex-col justify-between py-4 px-2 sm:px-6 gap-2.5">
                  {activePitchData.homeRows.map((row: any[], rIdx: number) => (
                    <div key={`hr-${rIdx}`} className="w-full flex items-center justify-around gap-1">
                      {row.map((p: any, pIdx: number) => {
                        const inj = injuryMapByPid.get(Number(p.id));
                        const isSusp = inj?.category === 'suspended';
                        return (
                          <div
                            key={`hp-${p.id || pIdx}`}
                            onClick={() => handlePlayerClick(Number(p.id), p.name, p.photo, true)}
                            className="flex flex-col items-center w-[62px] sm:w-[78px] text-center cursor-pointer"
                          >
                            <div className="relative">
                              <img
                                src={p.photo}
                                alt={p.name}
                                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover bg-white border-2 ${
                                  inj ? 'border-rose-500 opacity-85' : 'border-white'
                                } shadow-sm`}
                              />
                              {inj && (
                                <span
                                  title={inj.reasonLabel}
                                  className={`absolute -top-1 -right-1.5 w-4 h-4 rounded-full ${
                                    isSusp ? 'bg-red-600' : 'bg-rose-600'
                                  } text-white text-[9.5px] font-black inline-flex items-center justify-center shadow`}
                                >
                                  {isSusp ? '🟥' : '✚'}
                                </span>
                              )}
                            </div>
                            <span className="mt-1 text-[10px] sm:text-[11px] font-extrabold leading-tight truncate max-w-[66px] sm:max-w-[82px] drop-shadow">
                              {p.number ? `${p.number} ` : ''}
                              {p.shortName || shortSurname(p.name)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>

                {/* DEPLASMAN */}
                <div className="relative z-10 min-h-[300px] sm:min-h-[340px] flex flex-col justify-between py-4 px-2 sm:px-6 gap-2.5">
                  {activePitchData.awayRows.map((row: any[], rIdx: number) => (
                    <div key={`ar-${rIdx}`} className="w-full flex items-center justify-around gap-1">
                      {row.map((p: any, pIdx: number) => {
                        const inj = injuryMapByPid.get(Number(p.id));
                        const isSusp = inj?.category === 'suspended';
                        return (
                          <div
                            key={`ap-${p.id || pIdx}`}
                            onClick={() => handlePlayerClick(Number(p.id), p.name, p.photo, false)}
                            className="flex flex-col items-center w-[62px] sm:w-[78px] text-center cursor-pointer"
                          >
                            <div className="relative">
                              <img
                                src={p.photo}
                                alt={p.name}
                                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover bg-white border-2 ${
                                  inj ? 'border-rose-500 opacity-85' : 'border-white'
                                } shadow-sm`}
                              />
                              {inj && (
                                <span
                                  title={inj.reasonLabel}
                                  className={`absolute -top-1 -right-1.5 w-4 h-4 rounded-full ${
                                    isSusp ? 'bg-red-600' : 'bg-rose-600'
                                  } text-white text-[9.5px] font-black inline-flex items-center justify-center shadow`}
                                >
                                  {isSusp ? '🟥' : '✚'}
                                </span>
                              )}
                            </div>
                            <span className="mt-1 text-[10px] sm:text-[11px] font-extrabold leading-tight truncate max-w-[66px] sm:max-w-[82px] drop-shadow">
                              {p.number ? `${p.number} ` : ''}
                              {p.shortName || shortSurname(p.name)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              <div
                className={`${
                  activePitchData.isOfficial ? 'bg-[#0a7542]' : 'bg-[#3b4756]'
                } px-3.5 py-2 border-t border-white/15 text-white flex items-center justify-between gap-2 text-xs`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {aCrest && <img src={aCrest} alt="" className="w-5 h-5 object-contain shrink-0" />}
                  <span className="font-black uppercase truncate">{awayName}</span>
                  {activePitchData.awayFormation && (
                    <span className="text-white/80 font-extrabold">
                      · {activePitchData.awayFormation}
                    </span>
                  )}
                </div>
                <span className="text-[10.5px] font-bold text-white/85 truncate">
                  {activePitchData.awayInfo}
                </span>
              </div>
            </div>
          ) : (
            !loading && (
              <div className={`rounded-2xl border ${ui.cardBg} p-6 text-center text-xs ${ui.muted}`}>
                Bu müsabaka için kadro dizilişi henüz paylaşılmadı. Üstteki sekmelerden Sakat &amp; Cezalı ve Tam Kadro listesini inceleyebilirsiniz.
              </div>
            )
          )}

          {/* SAHA ALTI SAKAT & CEZALI ÖZET KARTI */}
          <div className={`rounded-2xl border ${ui.cardBg} p-3.5 sm:p-4 space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-extrabold">
                Sakat ve Cezalı Raporu {totalInjuries > 0 ? `(${totalInjuries})` : ''}
              </span>
              {totalInjuries > 0 && (
                <button
                  type="button"
                  onClick={() => setSubView('INJURIES')}
                  className="text-[11px] font-extrabold text-[#00985f] cursor-pointer"
                >
                  Tüm Detaylar →
                </button>
              )}
            </div>

            {hasCarriedOverItems && (
              <div className={`rounded-xl ${ui.subBg} px-3 py-2 text-[11px] font-semibold ${ui.muted}`}>
                ℹ️ Resmi maç önü raporu henüz düşmeyen takımlarda son resmi maçtaki kırmızı kartlar ve önceki maçın sakat kayıtları bilgi amaçlı listelenir.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { title: homeName, crest: hCrest, list: homeInjuries, isH: true },
                { title: awayName, crest: aCrest, list: awayInjuries, isH: false }
              ].map((side, sIdx) => (
                <div key={sIdx} className={`rounded-xl ${ui.subBg} p-2.5 space-y-2`}>
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    {side.crest && <img src={side.crest} alt="" className="w-4 h-4 object-contain" />}
                    <span className="truncate">{side.title}</span>
                    <span className={ui.muted}>({side.list.length})</span>
                  </div>
                  {side.list.length === 0 ? (
                    <div className={`text-[11px] leading-snug ${ui.muted}`}>{emptyAbsenceText}</div>
                  ) : (
                    side.list.map((inj: any, idx: number) => (
                      <div
                        key={`${inj.playerId}-${idx}`}
                        onClick={() =>
                          handlePlayerClick(Number(inj.playerId), inj.name, inj.photo, side.isH)
                        }
                        className="flex items-center justify-between gap-2 text-[11.5px] cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={inj.photo}
                            alt=""
                            className="w-7 h-7 rounded-full object-cover bg-white shrink-0"
                          />
                          <span className="font-bold truncate">{inj.name}</span>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${badgeCls(
                            inj.category
                          )}`}
                        >
                          {inj.reasonLabel}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* YEDEKLER */}
          {activePitchData &&
            (activePitchData.homeSubs.length > 0 || activePitchData.awaySubs.length > 0) && (
              <div className={`rounded-2xl border ${ui.cardBg} p-3.5 sm:p-4`}>
                <div className="text-[13px] font-extrabold mb-2.5">
                  {activePitchData.isOfficial ? 'Maç Yedekleri' : 'Son Maçtaki Yedekler'}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { list: activePitchData.homeSubs, isH: true },
                    { list: activePitchData.awaySubs, isH: false }
                  ].map((col, cIdx) => (
                    <div key={cIdx} className="space-y-1.5">
                      {col.list.map((p: any, idx: number) => (
                        <div
                          key={`${p.id}-${idx}`}
                          onClick={() => handlePlayerClick(Number(p.id), p.name, p.photo, col.isH)}
                          className={`px-2.5 py-1.5 rounded-xl ${ui.subBg} flex items-center justify-between gap-2 cursor-pointer`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`text-[10.5px] font-black w-4 ${ui.muted}`}>
                              {p.number || '-'}
                            </span>
                            <span className="text-[11.5px] font-bold truncate">{p.name}</span>
                          </div>
                          <span className={`text-[10px] ${ui.muted}`}>
                            {POS_SHORT_TR[p.pos] || p.pos}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}
        </>
      )}

      {/* GÖRÜNÜM 2: DETAYLI SAKAT & CEZALILAR */}
      {subView === 'INJURIES' && (
        <div className="space-y-3">
          {hasCarriedOverItems && (
            <div className={`rounded-2xl border ${ui.cardBg} px-3.5 py-2.5 text-[11.5px] font-semibold ${ui.muted}`}>
              ℹ️ Kulüplerin henüz resmi maç önü raporu girmediği liglerde, takımın oynadığı son resmi maçtaki kırmızı kartlar ve önceki maçın sakat kayıtları otomatik taranarak eklenmiştir.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { title: homeName, crest: hCrest, list: homeInjuries, isH: true },
              { title: awayName, crest: aCrest, list: awayInjuries, isH: false }
            ].map((side, sIdx) => (
              <div key={sIdx} className={`rounded-2xl border ${ui.cardBg} p-3.5 space-y-2.5`}>
                <div className={`pb-2 border-b ${ui.divider} flex items-center justify-between`}>
                  <div className="flex items-center gap-2 min-w-0">
                    {side.crest && <img src={side.crest} alt="" className="w-5 h-5 object-contain" />}
                    <span className="text-xs font-extrabold truncate">{side.title}</span>
                  </div>
                  <span className={`text-[11px] font-bold ${ui.muted}`}>
                    {side.list.length} Kayıt
                  </span>
                </div>

                {side.list.length === 0 ? (
                  <div className={`py-6 px-2 text-center text-xs font-semibold leading-relaxed ${ui.muted}`}>
                    {emptyAbsenceText}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {side.list.map((inj: any, idx: number) => (
                      <div
                        key={`${inj.playerId}-${idx}`}
                        onClick={() =>
                          handlePlayerClick(Number(inj.playerId), inj.name, inj.photo, side.isH)
                        }
                        className={`p-2.5 rounded-xl ${ui.subBg} flex items-center justify-between gap-2.5 cursor-pointer`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={inj.photo}
                            alt={inj.name}
                            className="w-9 h-9 rounded-full object-cover bg-white shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold truncate">{inj.name}</div>
                            <div className={`text-[10.5px] font-semibold ${ui.muted}`}>
                              {inj.isCarriedOver
                                ? 'Son Maç Taraması'
                                : inj.category === 'doubtful'
                                ? 'Durumu Şüpheli'
                                : 'Resmi Maç Raporu'}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-1 rounded-lg text-[10.5px] font-extrabold text-right shrink-0 max-w-[145px] truncate ${badgeCls(
                            inj.category
                          )}`}
                          title={inj.reasonLabel}
                        >
                          {inj.reasonLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* GÖRÜNÜM 3: TAKIMIN ORİJİNAL TAM KADROSU */}
      {subView === 'FULL_SQUAD' && (
        <div className={`rounded-2xl border ${ui.cardBg} p-3.5 sm:p-4 space-y-3.5`}>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { key: 'home', label: homeName, crest: hCrest, count: homeSquad.length },
                { key: 'away', label: awayName, crest: aCrest, count: awaySquad.length }
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setSquadSide(t.key)}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                  squadSide === t.key
                    ? 'bg-[#00985f] text-white shadow-xs'
                    : `${ui.subBg} ${ui.muted}`
                }`}
              >
                {t.crest && <img src={t.crest} alt="" className="w-4 h-4 object-contain shrink-0" />}
                <span className="truncate">{t.label}</span>
                {t.count > 0 && <span className="opacity-80">({t.count})</span>}
              </button>
            ))}
          </div>

          {activeSquadList.length === 0 ? (
            <div className={`py-8 text-center text-xs font-semibold ${ui.muted}`}>
              {loading
                ? 'Takım ana kadrosu yükleniyor...'
                : 'Bu takım için tescilli ana kadro listesi bulunamadı.'}
            </div>
          ) : (
            <div className="space-y-4">
              {(['Goalkeeper', 'Defender', 'Midfielder', 'Attacker'] as const).map((posKey) => {
                const groupPlayers = activeSquadList.filter((p: any) => p.position === posKey);
                if (groupPlayers.length === 0) return null;
                return (
                  <div key={posKey} className="space-y-1.5">
                    <div className="text-[11px] font-black uppercase tracking-wider text-[#00985f]">
                      {POS_GROUP_TITLES[posKey]} ({groupPlayers.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {groupPlayers.map((p: any) => {
                        const absence = p.absence || injuryMapByPid.get(Number(p.id));
                        return (
                          <div
                            key={p.id}
                            onClick={() =>
                              handlePlayerClick(
                                Number(p.id),
                                p.name,
                                p.photo,
                                squadSide === 'home'
                              )
                            }
                            className={`px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2 cursor-pointer ${
                              absence
                                ? 'border-rose-500/40 bg-rose-500/10'
                                : `${ui.divider} ${ui.subBg}`
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <img
                                src={p.photo}
                                alt={p.name}
                                className="w-7 h-7 rounded-full object-cover bg-white shrink-0"
                              />
                              <span className={`w-5 text-[11px] font-black shrink-0 ${ui.muted}`}>
                                {p.number ?? '-'}
                              </span>
                              <span className="text-xs font-bold truncate">{p.name}</span>
                            </div>

                            {absence ? (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold shrink-0 max-w-[130px] truncate ${badgeCls(
                                  absence.category
                                )}`}
                                title={absence.label || absence.reasonLabel}
                              >
                                {absence.label || absence.reasonLabel}
                              </span>
                            ) : (
                              p.age && (
                                <span className={`text-[10.5px] font-semibold shrink-0 ${ui.muted}`}>
                                  {p.age} y
                                </span>
                              )
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}