'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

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

function getRatingPillClass(ratingStr?: string, isMotm?: boolean): string {
  const val = parseFloat(String(ratingStr || '0'));
  if (!val || isNaN(val)) return 'bg-slate-600 text-white';
  if (isMotm || val >= 8.0) return 'bg-[#0284c7] text-white ring-1 ring-white/50';
  if (val >= 7.0) return 'bg-[#16a34a] text-white';
  if (val >= 6.0) return 'bg-[#ea580c] text-white';
  return 'bg-[#dc2626] text-white';
}

function computeAvgFromPlayers(players: any[]): string {
  const vals = players
    .map((x) => parseFloat(String((x?.player || x)?.rating || '0')))
    .filter((n) => n > 0 && !isNaN(n));
  if (vals.length < 4) return '';
  return (vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2);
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
        p.photo || (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : ''),
      rating: String(p.rating || ''),
      isMotm: Boolean(p.isMotm),
      goals: Number(p.goals || 0),
      ownGoals: Number(p.ownGoals || 0),
      assists: Number(p.assists || 0),
      yellow: Boolean(p.yellow),
      red: Boolean(p.red),
      subOutMin: p.subOutMin ?? null,
      subInMin: p.subInMin ?? null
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

function formatInjurySubtitle(inj: any): string {
  const parts: string[] = [];
  if (inj.sinceDate) {
    parts.push(`${inj.sinceDate} tarihinden beri`);
  }
  if (Number(inj.missedMatches) > 0) {
    parts.push(`${inj.missedMatches} maç kaçırdı`);
  }
  if (inj.subNote) {
    parts.push(inj.subNote);
  } else if (inj.category === 'doubtful' && !inj.isCarriedOver) {
    parts.push('Durumu şüpheli');
  } else if (parts.length === 0) {
    parts.push(inj.category === 'suspended' ? 'Bu maçta cezalı' : 'Bu maç öncesi bildirildi');
  }
  return parts.join(' · ');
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
  const [injurySide, setInjurySide] = useState<'home' | 'away'>('home');
  const [squadSide, setSquadSide] = useState<'home' | 'away'>('home');
  const [apiData, setApiData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const sideInitializedRef = useRef<string>('');

  const isLight = visualMode === 'ebook-light';
  const ui = isLight
    ? {
        cardBg: 'bg-[#ffffff] border-[#e5e8ef] text-[#0f172a]',
        subBg: 'bg-[#f3f5f8]',
        divider: 'border-[#e8ebf0] divide-[#e8ebf0]',
        muted: 'text-[#64748b]',
        hover: 'hover:bg-[#f8fafc]',
        inactivePill: 'bg-white border border-[#dce1ea] text-[#1e293b] hover:bg-[#f8fafc]',
        injuryBadge: 'bg-[#fef3c7] text-[#92400e] border border-[#fde68a]',
        suspBadge: 'bg-[#ffe4e6] text-[#be123c] border border-[#fecdd3]'
      }
    : visualMode === 'etml-classic'
    ? {
        cardBg: 'bg-[#08132b] border-[#1e293b] text-[#f8fafc]',
        subBg: 'bg-[#0d1d40]',
        divider: 'border-[#1e293b] divide-[#1e293b]',
        muted: 'text-[#94a3b8]',
        hover: 'hover:bg-[#10244d]',
        inactivePill: 'bg-[#0d1d40] border border-[#1e293b] text-[#cbd5e1] hover:bg-[#132854]',
        injuryBadge: 'bg-amber-500/15 text-amber-300 border border-amber-500/30',
        suspBadge: 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
      }
    : {
        cardBg: 'bg-[#18191e] border-[#282a32] text-[#f3f4f6]',
        subBg: 'bg-[#22242c]',
        divider: 'border-[#282a32] divide-[#282a32]',
        muted: 'text-[#9ca3af]',
        hover: 'hover:bg-[#20222a]',
        inactivePill: 'bg-[#22242c] border border-[#323542] text-[#d1d5db] hover:bg-[#2a2d37]',
        injuryBadge: 'bg-amber-500/15 text-amber-300 border border-amber-500/30',
        suspBadge: 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
      };

  const matchIdentityKey = `${fixtureId || 0}-${homeName}-${awayName}`;

  const fetchSquads = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (fixtureId && Number(fixtureId) > 0) params.set('fixtureId', String(fixtureId));
        if (homeId > 0) params.set('homeId', String(homeId));
        if (awayId > 0) params.set('awayId', String(awayId));
        if (homeName) params.set('home', homeName);
        if (awayName) params.set('away', awayName);
        if (matchDate) params.set('date', matchDate);

        const res = await fetch(`/api/match-squads?${params.toString()}`, { cache: 'no-store' });
        const json = await res.json();
        if (!json?.error) {
          setApiData(json);
          if (sideInitializedRef.current !== matchIdentityKey) {
            sideInitializedRef.current = matchIdentityKey;
            const hLen = json?.injuries?.home?.length || 0;
            const aLen = json?.injuries?.away?.length || 0;
            setInjurySide(hLen === 0 && aLen > 0 ? 'away' : 'home');
          }
        }
      } catch {
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [fixtureId, homeId, awayId, homeName, awayName, matchDate, matchIdentityKey]
  );

  useEffect(() => {
    void fetchSquads(false);
  }, [fetchSquads]);

  // Maç canlı oynanırken oyuncu reytinglerini 45 saniyede bir sessizce tazele
  useEffect(() => {
    if (!apiData?.isLiveMatch) return;
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void fetchSquads(true);
      }
    }, 45_000);
    return () => clearInterval(timer);
  }, [apiData?.isLiveMatch, fetchSquads]);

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
          reasonLabel: x.reasonTr || 'Sakatlık',
          category: x.isQuestionable ? 'doubtful' : 'injury',
          sinceDate: '',
          missedMatches: 0
        }));
      aList = existingInjuries
        .filter((x: any) => !x.isHome && (!homeId || Number(x.teamId) !== homeId))
        .map((x: any) => ({
          playerId: Number(x.playerId || 0),
          name: x.playerName,
          photo: x.playerPhoto,
          reasonLabel: x.reasonTr || 'Sakatlık',
          category: x.isQuestionable ? 'doubtful' : 'injury',
          sinceDate: '',
          missedMatches: 0
        }));
    }

    const byPid = new Map<number, any>();
    [...hList, ...aList].forEach((inj) => {
      if (Number(inj.playerId) > 0) byPid.set(Number(inj.playerId), inj);
    });

    return { homeInjuries: hList, awayInjuries: aList, injuryMapByPid: byPid };
  }, [apiData, existingInjuries, homeId]);

  const totalInjuries = homeInjuries.length + awayInjuries.length;

  const hasParentOfficial = existingLineups.length >= 2;
  const hasApiOfficial = Boolean(apiData?.hasOfficial);
  const hasAnyOfficial = hasParentOfficial || hasApiOfficial;
  const hasLastMatchLineups = Boolean(
    apiData?.lastLineups?.home?.startXI?.length || apiData?.lastLineups?.away?.startXI?.length
  );

  const showingLastMatch =
    lineupSourceMode === 'LAST' || (!hasAnyOfficial && hasLastMatchLineups);

  const emptyAbsenceText = hasAnyOfficial
    ? 'Bu takım için maç kadrosunda bildirilen sakat veya cezalı oyuncu bulunmuyor.'
    : 'Resmi maç önü eksik raporu henüz yayınlanmadı (genellikle maça 24–48 saat kala güncellenir).';

  const activePitchData = useMemo(() => {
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
            p.photo || (pid > 0 ? `https://media.api-sports.io/football/players/${pid}.png` : ''),
          rating: String(p.rating || ''),
          isMotm: Boolean(p.isMotm),
          goals: Number(p.goals || 0),
          ownGoals: Number(p.ownGoals || 0),
          assists: Number(p.assists || 0),
          yellow: Boolean(p.yellow),
          red: Boolean(p.red),
          subInMin: p.subInMin ?? null,
          subOutMin: p.subOutMin ?? null
        };
      });

    // Canlı reyting, asist ve Maçın Adamı (★) verisi olan API kadrosuna öncelik ver
    if (!showingLastMatch && hasApiOfficial) {
      const hRaw = apiData?.officialLineups?.home;
      const aRaw = apiData?.officialLineups?.away;
      if (hRaw || aRaw) {
        return {
          isOfficial: true,
          homeInfo: hRaw?.lastMatchInfo || 'Resmi İlk 11',
          awayInfo: aRaw?.lastMatchInfo || 'Resmi İlk 11',
          homeAvgRating: hRaw?.avgRating || '',
          awayAvgRating: aRaw?.avgRating || '',
          homeFormation: hRaw?.formation || '',
          awayFormation: aRaw?.formation || '',
          homeRows: buildPitchRowsFromApi(hRaw?.startXI || [], hRaw?.formation || '', false),
          awayRows: buildPitchRowsFromApi(aRaw?.startXI || [], aRaw?.formation || '', true),
          homeSubs: mapSubs(hRaw?.substitutes || []),
          awaySubs: mapSubs(aRaw?.substitutes || [])
        };
      }
    }

    if (!showingLastMatch && hasParentOfficial) {
      const h = existingLineups.find((l: any) => !l.isAway) || existingLineups[0];
      const a = existingLineups.find((l: any) => l.isAway) || existingLineups[1];
      return {
        isOfficial: true,
        homeInfo: 'Resmi İlk 11',
        awayInfo: 'Resmi İlk 11',
        homeAvgRating: computeAvgFromPlayers([...(h?.startXI || []), ...(h?.substitutes || [])]),
        awayAvgRating: computeAvgFromPlayers([...(a?.startXI || []), ...(a?.substitutes || [])]),
        homeFormation: h?.formation || '',
        awayFormation: a?.formation || '',
        homeRows: h?.pitchRows || [],
        awayRows: a?.pitchRows || [],
        homeSubs: mapSubs(h?.substitutes || []),
        awaySubs: mapSubs(a?.substitutes || [])
      };
    }

    const src = showingLastMatch ? apiData?.lastLineups : apiData?.officialLineups;
    const hRaw = src?.home;
    const aRaw = src?.away;
    if (!hRaw && !aRaw) return null;

    return {
      isOfficial: !showingLastMatch,
      homeInfo: hRaw?.lastMatchInfo || (showingLastMatch ? 'Son Maç 11’i' : 'Resmi İlk 11'),
      awayInfo: aRaw?.lastMatchInfo || (showingLastMatch ? 'Son Maç 11’i' : 'Resmi İlk 11'),
      homeAvgRating: !showingLastMatch ? hRaw?.avgRating || '' : '',
      awayAvgRating: !showingLastMatch ? aRaw?.avgRating || '' : '',
      homeFormation: hRaw?.formation || '',
      awayFormation: aRaw?.formation || '',
      homeRows: buildPitchRowsFromApi(hRaw?.startXI || [], hRaw?.formation || '', false),
      awayRows: buildPitchRowsFromApi(aRaw?.startXI || [], aRaw?.formation || '', true),
      homeSubs: mapSubs(hRaw?.substitutes || []),
      awaySubs: mapSubs(aRaw?.substitutes || [])
    };
  }, [showingLastMatch, hasApiOfficial, hasParentOfficial, existingLineups, apiData]);

  const hasAnyLiveRating = useMemo(() => {
    if (!activePitchData?.isOfficial) return false;
    return Boolean(activePitchData.homeAvgRating || activePitchData.awayAvgRating);
  }, [activePitchData]);

  const hCrest = homeLogo || apiData?.teams?.home?.logo || '';
  const aCrest = awayLogo || apiData?.teams?.away?.logo || '';
  const homeSquad: any[] = apiData?.squads?.home || [];
  const awaySquad: any[] = apiData?.squads?.away || [];
  const activeSquadList = squadSide === 'home' ? homeSquad : awaySquad;
  const activeInjuryList = injurySide === 'home' ? homeInjuries : awayInjuries;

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

  // SAHA ÜZERİNDE TEK OYUNCU DÜĞÜMÜ (FOTMOB REYTİNG + GOL + ASİST + KART + ÇIKIŞ DAKİKASI)
  const renderPitchPlayerNode = (p: any, pIdx: number, isHomeTeam: boolean) => {
    const inj = !activePitchData?.isOfficial ? injuryMapByPid.get(Number(p.id)) : null;
    const hasRating = Boolean(activePitchData?.isOfficial && p.rating);
    const goals = Number(p.goals || 0);
    const ownGoals = Number(p.ownGoals || 0);
    const assists = Number(p.assists || 0);

    return (
      <div
        key={`${isHomeTeam ? 'hp' : 'ap'}-${p.id || pIdx}`}
        onClick={() => handlePlayerClick(Number(p.id), p.name, p.photo, isHomeTeam)}
        className="flex flex-col items-center w-[64px] sm:w-[82px] text-center cursor-pointer group"
      >
        <div className="relative">
          <img
            src={p.photo}
            alt={p.name}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover bg-white border-2 ${
              p.isMotm
                ? 'border-sky-300 ring-2 ring-sky-400/70'
                : inj
                ? 'border-amber-400 opacity-85'
                : 'border-white'
            } shadow-sm group-hover:scale-105 transition-transform`}
          />

          {/* SAĞ ÜST: CANLI FOTMOB REYTİNG HAPI (6.2 / 7.4 / ★ 8.1) VEYA SAKATLIK İŞARETİ */}
          {hasRating ? (
            <span
              className={`absolute -top-1.5 -right-2.5 px-1.5 py-[0.5px] rounded-full text-[9px] sm:text-[10px] font-black leading-tight shadow-md ${getRatingPillClass(
                p.rating,
                p.isMotm
              )}`}
            >
              {p.isMotm ? `★ ${p.rating}` : p.rating}
            </span>
          ) : inj ? (
            <span
              title={inj.reasonLabel}
              className="absolute -top-1 -right-1.5 w-4 h-4 rounded-full bg-rose-600 text-white text-[9.5px] font-black inline-flex items-center justify-center shadow"
            >
              ✚
            </span>
          ) : null}

          {/* SOL ÜST: SARI / KIRMIZI KART */}
          {(p.red || p.yellow) && (
            <span
              title={p.red ? 'Kırmızı Kart' : 'Sarı Kart'}
              className={`absolute -top-1 -left-1.5 w-[9px] h-[12px] rounded-[2px] shadow ${
                p.red
                  ? 'bg-[#dc2626] border border-white'
                  : 'bg-[#facc15] border border-black/35'
              }`}
            />
          )}

          {/* SOL ALT: OYUNDAN ÇIKMA DAKİKASI */}
          {p.subOutMin ? (
            <span
              title={`${p.subOutMin}. dakikada oyundan çıktı`}
              className="absolute -bottom-1 -left-2 px-1 py-[0.5px] rounded-full bg-rose-600 text-white text-[8px] font-black leading-none shadow border border-white/60"
            >
              ↓{p.subOutMin}&apos;
            </span>
          ) : null}

          {/* SAĞ ALT: GOL (⚽) VE ASİST (A) ROZETİ */}
          {(goals > 0 || assists > 0 || ownGoals > 0) && (
            <span className="absolute -bottom-1 -right-2.5 px-1 py-[0.5px] rounded-full bg-white text-slate-950 border border-slate-300 text-[8.5px] font-black inline-flex items-center gap-0.5 leading-none shadow">
              {goals > 0 && <span>⚽{goals > 1 ? goals : ''}</span>}
              {ownGoals > 0 && <span className="text-rose-600">⚽KK</span>}
              {assists > 0 && (
                <span className="text-[#0284c7] font-black" title={`${assists} Asist`}>
                  A{assists > 1 ? assists : ''}
                </span>
              )}
            </span>
          )}
        </div>

        <span className="mt-1.5 text-[10px] sm:text-[11px] font-extrabold leading-tight truncate max-w-[66px] sm:max-w-[84px] drop-shadow">
          {p.number ? `${p.number} ` : ''}
          {p.shortName || shortSurname(p.name)}
        </span>
      </div>
    );
  };

  // SKORUNKALBİ TARZI SAKAT / CEZALI KARTI BİLEŞENİ
  const renderInjuryCardBlock = () => (
    <div className={`rounded-2xl border ${ui.cardBg} p-4 sm:p-5 space-y-4`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-extrabold tracking-tight">Sakat / Cezalı</h3>
        {loading && (
          <span className={`text-[11px] font-semibold ${ui.muted}`}>Güncelleniyor...</span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {(
          [
            { key: 'home', name: homeName, crest: hCrest, count: homeInjuries.length },
            { key: 'away', name: awayName, crest: aCrest, count: awayInjuries.length }
          ] as const
        ).map((tm) => {
          const active = injurySide === tm.key;
          return (
            <button
              key={tm.key}
              type="button"
              onClick={() => setInjurySide(tm.key)}
              className={`px-3.5 py-2 rounded-full text-xs sm:text-[13px] font-bold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                active ? 'bg-[#00985f] text-white shadow-sm' : ui.inactivePill
              }`}
            >
              {tm.crest && (
                <img
                  src={tm.crest}
                  alt=""
                  className="w-4 h-4 sm:w-5 sm:h-5 object-contain shrink-0"
                />
              )}
              <span className="truncate">{tm.name}</span>
              {tm.count > 0 && (
                <span
                  className={`px-1.5 py-[1px] rounded-full text-[10.5px] font-extrabold shrink-0 ${
                    active ? 'bg-white/20 text-white' : `${ui.subBg} ${ui.muted}`
                  }`}
                >
                  {tm.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeInjuryList.length === 0 ? (
        <div className={`py-7 px-3 text-center text-xs font-semibold leading-relaxed ${ui.muted}`}>
          {loading ? 'Sakatlık geçmişi taranıyor...' : emptyAbsenceText}
        </div>
      ) : (
        <div className={`divide-y ${ui.divider}`}>
          {activeInjuryList.map((inj: any, idx: number) => {
            const isSusp = inj.category === 'suspended';
            const subtitle = formatInjurySubtitle(inj);

            return (
              <div
                key={`${inj.playerId || inj.name}-${idx}`}
                onClick={() =>
                  handlePlayerClick(
                    Number(inj.playerId),
                    inj.name,
                    inj.photo,
                    injurySide === 'home'
                  )
                }
                className={`py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3 cursor-pointer transition-colors ${ui.hover}`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="relative shrink-0">
                    {inj.photo ? (
                      <img
                        src={inj.photo}
                        alt={inj.name}
                        className="w-11 h-11 sm:w-12 sm:h-12 rounded-full object-cover bg-slate-200 border border-black/10 dark:border-white/15"
                      />
                    ) : (
                      <div
                        className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full ${ui.subBg} flex items-center justify-center text-xs font-black`}
                      >
                        {String(inj.name || '?').slice(0, 2).toUpperCase()}
                      </div>
                    )}

                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shadow border border-white ${
                        isSusp ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'
                      }`}
                    >
                      {isSusp ? '!' : '✚'}
                    </span>
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[13.5px] sm:text-[14px] font-extrabold leading-snug truncate">
                      {inj.name}
                    </div>
                    <div className={`text-[11.5px] sm:text-xs font-medium leading-snug ${ui.muted}`}>
                      {subtitle}
                    </div>
                  </div>
                </div>

                <span
                  className={`px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold shrink-0 text-right ${
                    isSusp ? ui.suspBadge : ui.injuryBadge
                  }`}
                >
                  {inj.reasonLabel}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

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
          <span>Sakat / Cezalı</span>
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

      {/* GÖRÜNÜM 1: SAHA DİZİLİŞİ + CANLI REYTİNGLER + YEDEKLER + SAKAT/CEZALI */}
      {subView === 'PITCH' && (
        <>
          {hasAnyOfficial && hasLastMatchLineups && (
            <div className="flex items-center justify-between gap-2">
              {apiData?.isLiveMatch ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#00985f]/15 text-[#26d07c] text-[11px] font-extrabold">
                  <span className="w-2 h-2 rounded-full bg-[#26d07c] animate-pulse" />
                  <span>Canlı Reyting Aktif</span>
                </span>
              ) : (
                <span />
              )}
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
                    Sakat ve cezalı oyuncular işaretlidir
                  </span>
                </div>
              )}

              {/* EV SAHİBİ ÜST BANT + TAKIM ORTALAMA REYTİNGİ */}
              <div
                className={`${
                  activePitchData.isOfficial ? 'bg-[#0a7542]' : 'bg-[#3b4756]'
                } px-3.5 py-2 border-b border-white/15 text-white flex items-center justify-between gap-2 text-xs`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {hCrest && (
                    <img src={hCrest} alt="" className="w-5 h-5 object-contain shrink-0" />
                  )}
                  <span className="font-black uppercase truncate">{homeName}</span>
                  {activePitchData.homeFormation && (
                    <span className="text-white/80 font-extrabold">
                      · {activePitchData.homeFormation}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activePitchData.homeAvgRating ? (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-black shadow-xs ${getRatingPillClass(
                        activePitchData.homeAvgRating
                      )}`}
                    >
                      Ort. {activePitchData.homeAvgRating}
                    </span>
                  ) : (
                    <span className="text-[10.5px] font-bold text-white/85 truncate">
                      {activePitchData.homeInfo}
                    </span>
                  )}
                </div>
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

                {/* EV SAHİBİ SAHA YARISI */}
                <div className="relative z-10 min-h-[315px] sm:min-h-[350px] flex flex-col justify-between py-4 px-2 sm:px-6 gap-3">
                  {activePitchData.homeRows.map((row: any[], rIdx: number) => (
                    <div key={`hr-${rIdx}`} className="w-full flex items-center justify-around gap-1">
                      {row.map((p: any, pIdx: number) => renderPitchPlayerNode(p, pIdx, true))}
                    </div>
                  ))}
                </div>

                {/* DEPLASMAN SAHA YARISI */}
                <div className="relative z-10 min-h-[315px] sm:min-h-[350px] flex flex-col justify-between py-4 px-2 sm:px-6 gap-3">
                  {activePitchData.awayRows.map((row: any[], rIdx: number) => (
                    <div key={`ar-${rIdx}`} className="w-full flex items-center justify-around gap-1">
                      {row.map((p: any, pIdx: number) => renderPitchPlayerNode(p, pIdx, false))}
                    </div>
                  ))}
                </div>
              </div>

              {/* DEPLASMAN ALT BANT + TAKIM ORTALAMA REYTİNGİ */}
              <div
                className={`${
                  activePitchData.isOfficial ? 'bg-[#0a7542]' : 'bg-[#3b4756]'
                } px-3.5 py-2 border-t border-white/15 text-white flex items-center justify-between gap-2 text-xs`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {aCrest && (
                    <img src={aCrest} alt="" className="w-5 h-5 object-contain shrink-0" />
                  )}
                  <span className="font-black uppercase truncate">{awayName}</span>
                  {activePitchData.awayFormation && (
                    <span className="text-white/80 font-extrabold">
                      · {activePitchData.awayFormation}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activePitchData.awayAvgRating ? (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-black shadow-xs ${getRatingPillClass(
                        activePitchData.awayAvgRating
                      )}`}
                    >
                      Ort. {activePitchData.awayAvgRating}
                    </span>
                  ) : (
                    <span className="text-[10.5px] font-bold text-white/85 truncate">
                      {activePitchData.awayInfo}
                    </span>
                  )}
                </div>
              </div>

              {/* REYTİNG RENK VE İKON AÇIKLAMA ŞERİDİ */}
              {hasAnyLiveRating && (
                <div className="bg-[#085c33] px-3 py-1.5 border-t border-white/10 text-[10px] font-bold text-white/90 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                  <span>⚽ Gol</span>
                  <span>
                    <strong className="text-sky-300 font-black">A</strong> Asist
                  </span>
                  <span>★ En Yüksek Reyting</span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#ea580c]" /> 6.x
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#16a34a]" /> 7.x
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#0284c7]" /> 8.0+
                  </span>
                </div>
              )}
            </div>
          ) : (
            !loading && (
              <div className={`rounded-2xl border ${ui.cardBg} p-6 text-center text-xs ${ui.muted}`}>
                Bu müsabaka için kadro dizilişi henüz paylaşılmadı.
              </div>
            )
          )}

          {/* YEDEKLER (OYUNA GİRENLERİN CANLI REYTİNGİ VE DAKİKASIYLA BİRLİKTE) */}
          {activePitchData &&
            (activePitchData.homeSubs.length > 0 || activePitchData.awaySubs.length > 0) && (
              <div className={`rounded-2xl border ${ui.cardBg} p-3.5 sm:p-4`}>
                <div className="text-[13px] font-extrabold mb-2.5">
                  {activePitchData.isOfficial ? 'Maç Yedekleri' : 'Son Maçtaki Yedekler'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { list: activePitchData.homeSubs, isH: true, title: homeName },
                    { list: activePitchData.awaySubs, isH: false, title: awayName }
                  ].map((col, cIdx) => (
                    <div key={cIdx} className="space-y-1.5">
                      <div className={`text-[11px] font-extrabold truncate px-1 ${ui.muted}`}>
                        {col.title}
                      </div>
                      {col.list.map((p: any, idx: number) => (
                        <div
                          key={`${p.id}-${idx}`}
                          onClick={() => handlePlayerClick(Number(p.id), p.name, p.photo, col.isH)}
                          className={`px-2.5 py-1.5 rounded-xl ${ui.subBg} flex items-center justify-between gap-2 cursor-pointer ${ui.hover}`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {p.photo ? (
                              <img
                                src={p.photo}
                                alt=""
                                className="w-6 h-6 rounded-full object-cover bg-white shrink-0"
                              />
                            ) : null}
                            <span className={`text-[10.5px] font-black w-4 shrink-0 ${ui.muted}`}>
                              {p.number || '-'}
                            </span>
                            <span className="text-[11.5px] font-bold truncate">{p.name}</span>
                            {p.subInMin ? (
                              <span className="px-1.5 py-[0.5px] rounded-full bg-[#16a34a]/20 text-[#26d07c] text-[9.5px] font-black shrink-0">
                                ↑{p.subInMin}&apos;
                              </span>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {Number(p.goals) > 0 && (
                              <span className="text-[10px] font-black">
                                ⚽{p.goals > 1 ? p.goals : ''}
                              </span>
                            )}
                            {Number(p.assists) > 0 && (
                              <span className="text-[10px] font-black text-[#0284c7]">
                                A{p.assists > 1 ? p.assists : ''}
                              </span>
                            )}
                            {(p.red || p.yellow) && (
                              <span
                                className={`w-2 h-3 rounded-[2px] inline-block ${
                                  p.red ? 'bg-[#dc2626]' : 'bg-[#facc15]'
                                }`}
                              />
                            )}

                            {activePitchData.isOfficial && p.rating ? (
                              <span
                                className={`px-1.5 py-[1px] rounded-full text-[10px] font-black ${getRatingPillClass(
                                  p.rating,
                                  p.isMotm
                                )}`}
                              >
                                {p.isMotm ? `★ ${p.rating}` : p.rating}
                              </span>
                            ) : (
                              <span className={`text-[10px] ${ui.muted}`}>
                                {POS_SHORT_TR[p.pos] || p.pos}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}

          {/* SAHA VE YEDEKLERİN ALTINDA SAKAT / CEZALI KARTI */}
          {renderInjuryCardBlock()}
        </>
      )}

      {/* GÖRÜNÜM 2: SAKAT / CEZALI SEKMESİ */}
      {subView === 'INJURIES' && renderInjuryCardBlock()}

      {/* GÖRÜNÜM 3: TAKIMIN ORİJİNAL TAM KADROSU */}
      {subView === 'FULL_SQUAD' && (
        <div className={`rounded-2xl border ${ui.cardBg} p-3.5 sm:p-4 space-y-3.5`}>
          <div className="grid grid-cols-2 gap-2.5">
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
                className={`py-2 px-3.5 rounded-full text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                  squadSide === t.key ? 'bg-[#00985f] text-white shadow-sm' : ui.inactivePill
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
                        const isSusp = absence?.category === 'suspended';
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
                                ? 'border-amber-500/40 bg-amber-500/5'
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
                              <div className="min-w-0">
                                <div className="text-xs font-bold truncate">{p.name}</div>
                                {absence?.missedMatches > 0 && (
                                  <div className={`text-[10px] truncate ${ui.muted}`}>
                                    {absence.missedMatches} maç kaçırdı
                                  </div>
                                )}
                              </div>
                            </div>

                            {absence ? (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 max-w-[130px] truncate ${
                                  isSusp ? ui.suspBadge : ui.injuryBadge
                                }`}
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