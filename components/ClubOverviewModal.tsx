'use client';
import React, { useEffect, useMemo, useState } from 'react';

type VisualMode = 'fotmob' | 'ebook-light' | 'ebook-dark';
type ClubTabKey = 'OVERVIEW' | 'TABLE' | 'FIXTURES' | 'SQUAD' | 'STATS';

interface ClubFixtureItem {
  id: number;
  date: string;
  timestamp: number;
  statusShort: string;
  elapsed: number | null;
  extra: number | null;
  leagueId: string;
  leagueName: string;
  leagueLogo: string;
  roundLabel: string;
  venueName: string;
  homeId: number;
  homeName: string;
  homeLogo: string;
  homeGoals: number | null;
  awayId: number;
  awayName: string;
  awayLogo: string;
  awayGoals: number | null;
}

interface PitchPlayerNode {
  id: number;
  name: string;
  shortName: string;
  number: number | string;
  pos: string;
  grid: string;
  photo: string;
  rating: string | null;
  goals: number;
  assists: number;
  yellow: number;
  red: number;
}

interface ClubLeaderPlayer {
  id: number;
  name: string;
  photo: string;
  position: string;
  age: number | null;
  appearances: number;
  minutes: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  rating: string | null;
  ratingNum: number;
}

interface ClubOverviewPayload {
  team: {
    id: number;
    name: string;
    country: string;
    founded: number | null;
    logo: string;
  };
  venue: {
    name: string;
    city: string;
    capacity: number | null;
    surfaceTr: string;
    image: string;
  };
  recentForm5: {
    fixtureId: number;
    scoreLabel: string;
    result: 'W' | 'D' | 'L';
    oppId: number;
    oppName: string;
    oppLogo: string;
    isHome: boolean;
    leagueName: string;
    date: string;
  }[];
  nextMatch: ClubFixtureItem | null;
  allFixtures: ClubFixtureItem[];
  upcomingFixtures: ClubFixtureItem[];
  seasonSummary: {
    played: number;
    wins: number;
    draws: number;
    losses: number;
    goalsFor: number;
    goalsAgainst: number;
    cleanSheets: number;
    winPct: number;
    ppg: string;
    gpg: string;
  };
  lastStartingXI: {
    fixtureId: number;
    formation: string;
    coachName: string;
    coachPhoto: string;
    matchLabel: string;
    leagueName: string;
    date: string;
    players: PitchPlayerNode[];
  } | null;
  leaders: {
    scopeLabel: string;
    topRated: ClubLeaderPlayer[];
    topScorers: ClubLeaderPlayer[];
    topAssists: ClubLeaderPlayer[];
    allPlayers: ClubLeaderPlayer[];
  };
  squad: {
    id: number;
    name: string;
    age: number | null;
    number: number | null;
    position: string;
    photo: string;
  }[];
}

interface ClubOverviewModalProps {
  teamId: number;
  teamNameFallback: string;
  teamLogoFallback: string;
  leagueId: string;
  leagueTitle: string;
  leagueLogo: string;
  leagueLogoStyle?: React.CSSProperties;
  visualMode: VisualMode;
  standingsRows: any[];
  initialSection?: 'FIXTURES' | 'SQUAD';
  onClose: () => void;
  onSelectTeam: (teamId: number) => void;
  onOpenMatch: (fixtureId: number) => void;
  renderCrest: (teamName: string, apiLogo: string, className: string) => React.ReactNode;
}

const LIVE_SET = new Set(['1H', '2H', 'HT', 'ET', 'BT', 'P', 'LIVE']);
const FINISHED_SET = new Set(['FT', 'AET', 'PEN']);

const POS_TR_LABELS: Record<string, string> = {
  Goalkeeper: 'Kaleciler',
  Defender: 'Defans',
  Midfielder: 'Orta Saha',
  Attacker: 'Forvet'
};

function formatMatchDayAndTimeTr(iso: string) {
  if (!iso) return { dayLabel: '', timeLabel: '' };
  const d = new Date(iso);
  if (isNaN(d.getTime())) return { dayLabel: iso, timeLabel: '' };

  const trMs = d.getTime() + 3 * 3600_000;
  const trD = new Date(trMs);
  const nowTr = new Date(Date.now() + 3 * 3600_000);

  const keyOf = (dt: Date) =>
    `${dt.getUTCFullYear()}-${dt.getUTCMonth()}-${dt.getUTCDate()}`;
  const tomorrowTr = new Date(nowTr.getTime() + 86400_000);

  let dayLabel = d.toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: 'short',
    weekday: 'short',
    timeZone: 'Europe/Istanbul'
  });

  if (keyOf(trD) === keyOf(nowTr)) dayLabel = 'Bugün';
  else if (keyOf(trD) === keyOf(tomorrowTr)) dayLabel = 'Yarın';

  const timeLabel = d.toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul'
  });

  return { dayLabel, timeLabel };
}

function getRatingBadgeColor(ratingStr: string | null): string {
  const val = ratingStr ? parseFloat(ratingStr) : 0;
  if (val >= 8.0) return 'bg-[#0ea5e9] text-white';
  if (val >= 7.0) return 'bg-[#00985f] text-white';
  if (val >= 6.0) return 'bg-[#d97706] text-white';
  return 'bg-[#d9383a] text-white';
}

function makeShortClubCode(name: string): string {
  const clean = String(name || '')
    .replace(/\b(FK|SK|AŞ|AS|FC|SC|CF|AC|CLUB|SPOR)\b/gi, '')
    .trim();
  const base = clean || name || 'TAK';
  return base.slice(0, 3).toLocaleUpperCase('tr-TR');
}

export default function ClubOverviewModal({
  teamId,
  teamNameFallback,
  teamLogoFallback,
  leagueId,
  leagueTitle,
  leagueLogo,
  leagueLogoStyle,
  visualMode,
  standingsRows,
  initialSection = 'FIXTURES',
  onClose,
  onSelectTeam,
  onOpenMatch,
  renderCrest
}: ClubOverviewModalProps) {
  const [activeTab, setActiveTab] = useState<ClubTabKey>(
    initialSection === 'SQUAD' ? 'SQUAD' : 'OVERVIEW'
  );
  const [data, setData] = useState<ClubOverviewPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [fixturePageIdx, setFixturePageIdx] = useState<number>(0);
  const [allMatchesFilter, setAllMatchesFilter] = useState<'ALL' | 'PLAYED' | 'UPCOMING'>('ALL');
  const [statSortBy, setStatSortBy] = useState<'RATING' | 'GOALS' | 'ASSISTS' | 'MINUTES'>('RATING');

  const isLight = visualMode === 'ebook-light';
  const ui = isLight
    ? {
        modalBg: 'bg-[#f4f3ef] text-[#111111]',
        cardBg: 'bg-[#ffffff] border-[#d6d5d0]',
        subBg: 'bg-[#ebeae4]',
        divider: 'divide-[#e2e1dc] border-[#d6d5d0]',
        rowHover: 'hover:bg-[#f0efe9]',
        highlightRow: 'bg-[#e6e4dc]',
        muted: 'text-[#5c5c58]',
        pillActive: 'bg-[#111111] text-[#ffffff] border-[#111111]',
        pillIdle: 'bg-[#ffffff] text-[#333333] border-[#ccccc6] hover:border-[#111111]'
      }
    : visualMode === 'ebook-dark'
    ? {
        modalBg: 'bg-[#080808] text-[#f5f5f5]',
        cardBg: 'bg-[#121212] border-[#292929]',
        subBg: 'bg-[#1c1c1c]',
        divider: 'divide-[#222222] border-[#292929]',
        rowHover: 'hover:bg-[#1b1b1b]',
        highlightRow: 'bg-[#242424]',
        muted: 'text-[#9a9a9a]',
        pillActive: 'bg-[#ffffff] text-[#000000] border-[#ffffff]',
        pillIdle: 'bg-[#121212] text-[#c4c4c4] border-[#2e2e2e] hover:border-[#ffffff]'
      }
    : {
        modalBg: 'bg-[#0f0f0f] text-[#f1f1f1]',
        cardBg: 'bg-[#1c1c1c] border-[#2b2b2b]',
        subBg: 'bg-[#262626]',
        divider: 'divide-[#282828] border-[#2b2b2b]',
        rowHover: 'hover:bg-[#252525]',
        highlightRow: 'bg-[#2c2c2c]',
        muted: 'text-[#9e9e9e]',
        pillActive: 'bg-[#ffffff] text-[#0f0f0f] border-[#ffffff]',
        pillIdle: 'bg-[#1c1c1c] text-[#b8b8b8] border-[#2e2e2e] hover:bg-[#262626] hover:text-white'
      };

  const loadOverview = async (force = false) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/lig-tablosu?clubOverviewId=${teamId}&league=${leagueId}&season=2026${
          force ? '&force=1' : ''
        }`,
        { cache: 'no-store' }
      );
      const json = await res.json();
      if (!json?.error && json?.team) {
        setData(json);
        // Sağdaki "Maçlar" kutusunu tam sıradaki (önündeki 5) maça odakla
        const allF: ClubFixtureItem[] = json.allFixtures || [];
        const firstUpcomingIdx = allF.findIndex(
          (f) => !FINISHED_SET.has(f.statusShort) && f.statusShort !== 'CANC'
        );
        if (firstUpcomingIdx >= 0) {
          setFixturePageIdx(Math.floor(firstUpcomingIdx / 5));
        } else {
          setFixturePageIdx(Math.max(0, Math.ceil(allF.length / 5) - 1));
        }
      }
    } catch {}
    setLoading(false);
  };

  useEffect(() => {
    setActiveTab(initialSection === 'SQUAD' ? 'SQUAD' : 'OVERVIEW');
    loadOverview(false);
  }, [teamId, leagueId, initialSection]);

  // SON BAŞLAYAN 11 SAHA DİZİLİŞİ SATIRLARI (HÜCUM YUKARI, KALECİ AŞAĞI - BİREBİR FOTMOB YÖNÜ)
  const pitchRows = useMemo(() => {
    const xi = data?.lastStartingXI?.players || [];
    if (xi.length === 0) return [];

    const withGrid = xi.filter((p) => /^\d+:\d+$/.test(String(p.grid || '')));
    if (withGrid.length >= 9) {
      const rowMap = new Map<number, { col: number; player: PitchPlayerNode }[]>();
      xi.forEach((p) => {
        const parts = String(p.grid || '1:1').split(':');
        const r = parseInt(parts[0], 10) || 1;
        const c = parseInt(parts[1], 10) || 1;
        if (!rowMap.has(r)) rowMap.set(r, []);
        rowMap.get(r)!.push({ col: c, player: p });
      });

      return Array.from(rowMap.entries())
        .sort((a, b) => b[0] - a[0]) // Forvet en üstte, Kaleci (1) en altta
        .map(([, items]) => items.sort((a, b) => a.col - b.col).map((x) => x.player));
    }

    // Grid verisi olmayan alt lig maçları için mevki bazlı otomatik diziliş
    const fw = xi.filter((p) => p.pos === 'F');
    const mf = xi.filter((p) => p.pos === 'M');
    const df = xi.filter((p) => p.pos === 'D');
    const gk = xi.filter((p) => p.pos === 'G');
    const others = xi.filter((p) => !['F', 'M', 'D', 'G'].includes(p.pos));
    return [fw, [...mf, ...others], df, gk].filter((r) => r.length > 0);
  }, [data?.lastStartingXI]);

  // FİKSTÜR ZORLUĞU (ÖNÜNDEKİ 5 MAÇ)
  const fixtureDifficultyInfo = useMemo(() => {
    const upcoming5 = (data?.upcomingFixtures || []).slice(0, 5);
    if (upcoming5.length === 0) return null;

    const totalTeams = standingsRows.length || 18;
    const rankByTeamId = new Map<number, number>();
    standingsRows.forEach((r) => {
      rankByTeamId.set(Number(r.teamId), Number(r.displayRank || r.rank || 10));
    });

    let scoreSum = 0;
    const pills = upcoming5.map((m) => {
      const isHome = m.homeId === teamId;
      const oppId = isHome ? m.awayId : m.homeId;
      const oppName = isHome ? m.awayName : m.homeName;
      const oppLogo = isHome ? m.awayLogo : m.homeLogo;
      const oppRank = rankByTeamId.get(oppId);

      let bgCls = 'bg-[#0284c7] text-white'; // Kupa / Avrupa
      let diffPts = 2;

      if (oppRank !== undefined) {
        if (oppRank <= Math.max(4, Math.ceil(totalTeams * 0.25))) {
          bgCls = 'bg-[#d9383a] text-white'; // Zor
          diffPts = 3;
        } else if (oppRank <= Math.ceil(totalTeams * 0.65)) {
          bgCls = 'bg-[#b45309] text-white'; // Orta
          diffPts = 2;
        } else {
          bgCls = 'bg-[#00985f] text-white'; // Kolay
          diffPts = 1;
        }
      } else if (/Şampiyonlar|Avrupa|Konferans/i.test(m.leagueName)) {
        bgCls = 'bg-[#d9383a] text-white';
        diffPts = 3;
      }

      scoreSum += diffPts;
      return {
        id: m.id,
        code: makeShortClubCode(oppName),
        oppName,
        oppLogo,
        loc: isHome ? 'E' : 'D',
        leagueName: m.leagueName,
        bgCls
      };
    });

    const avg = scoreSum / pills.length;
    const summaryLabel =
      avg >= 2.35
        ? { text: 'Zor', color: 'text-[#ef4444]' }
        : avg <= 1.55
        ? { text: 'Kolay', color: 'text-[#00c47c]' }
        : { text: 'Orta', color: 'text-amber-400' };

    return { pills, summaryLabel };
  }, [data?.upcomingFixtures, standingsRows, teamId]);

  const clubName = data?.team?.name || teamNameFallback;
  const clubLogo = data?.team?.logo || teamLogoFallback;
  const standingRow = standingsRows.find((r) => Number(r.teamId) === Number(teamId)) || null;

  const allFixturesList = data?.allFixtures || [];
  const totalFixturePages = Math.max(1, Math.ceil(allFixturesList.length / 5));
  const safePageIdx = Math.min(Math.max(0, fixturePageIdx), totalFixturePages - 1);
  const pagedRightFixtures = allFixturesList.slice(safePageIdx * 5, safePageIdx * 5 + 5);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[220] bg-black/80 backdrop-blur-xs flex items-center justify-center p-1.5 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[1180px] max-h-[94vh] rounded-2xl border ${ui.cardBg} ${ui.modalBg} flex flex-col overflow-hidden shadow-2xl`}
      >
        {/* ================================================================= */}
        {/* ÜST KULÜP KÜNYE BAŞLIĞI + FOTMOB SEKME ŞERİDİ                     */}
        {/* ================================================================= */}
        <div className={`px-4 sm:px-6 pt-4 pb-0 border-b ${ui.divider} ${ui.cardBg}`}>
          <div className="flex items-center justify-between gap-3 pb-3.5">
            <div className="flex items-center gap-3.5 min-w-0">
              {renderCrest(clubName, clubLogo, 'w-11 h-11 sm:w-13 sm:h-13 object-contain shrink-0')}
              <div className="min-w-0">
                <h2 className="text-base sm:text-xl font-bold tracking-tight truncate">
                  {clubName}
                </h2>
                <div className={`text-xs ${ui.muted} flex flex-wrap items-center gap-x-2 gap-y-0.5`}>
                  <span>{data?.team?.country || leagueTitle}</span>
                  {data?.team?.founded && <span>• Kuruluş: {data.team.founded}</span>}
                  {data?.lastStartingXI?.coachName && (
                    <span>• T.D: {data.lastStartingXI.coachName}</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => loadOverview(true)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${ui.pillIdle}`}
              >
                Yenile
              </button>
              <button
                type="button"
                onClick={onClose}
                className={`w-8 h-8 rounded-full border text-xs font-bold cursor-pointer ${ui.pillIdle}`}
              >
                ✕
              </button>
            </div>
          </div>

          {/* ALT GEZİNME SEKMELERİ (Genel bakış | Tablo | Maçlar | Kadro | Oyuncu istatistikleri) */}
          <div className="flex items-center gap-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden text-xs sm:text-[13px] font-semibold">
            {(
              [
                { key: 'OVERVIEW', label: 'Genel bakış' },
                { key: 'TABLE', label: 'Tablo' },
                { key: 'FIXTURES', label: `Maçlar (${allFixturesList.length})` },
                { key: 'SQUAD', label: 'Kadro' },
                { key: 'STATS', label: 'Oyuncu istatistikleri' }
              ] as const
            ).map((tb) => {
              const isAct = activeTab === tb.key;
              return (
                <button
                  key={tb.key}
                  type="button"
                  onClick={() => setActiveTab(tb.key)}
                  className={`py-2.5 border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                    isAct
                      ? 'border-[#00c47c] font-bold'
                      : `border-transparent ${ui.muted} hover:opacity-100`
                  }`}
                >
                  {tb.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ================================================================= */}
        {/* İÇERİK GÖVDESİ                                                    */}
        {/* ================================================================= */}
        <div className="p-3 sm:p-5 overflow-y-auto flex-1">
          {loading ? (
            <div className={`py-16 text-center text-xs font-semibold ${ui.muted}`}>
              {clubName} kulüp genel bakışı, son 11 dizilişi, stadyum ve tüm kulvar maçları hazırlanıyor...
            </div>
          ) : (
            <>
              {/* =========================================================== */}
              {/* SEKME 1: FOTMOB GENEL BAKIŞ (2 SÜTUNLU TAM VİTRİN)          */}
              {/* =========================================================== */}
              {activeTab === 'OVERVIEW' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* SOL 7 SÜTUN: TAKIM FORMU + SONRAKİ MAÇ + LİG TABLOSU + 3'LÜ OYUNCU LİDERLERİ */}
                  <div className="lg:col-span-7 flex flex-col gap-4">
                    {/* ÜST İKİLİ KART: TAKIM FORMU & SONRAKİ MAÇ */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* KART 1: TAKIM FORMU (SON 5 RESMİ MAÇ) */}
                      <div className={`rounded-2xl border ${ui.cardBg} p-4 flex flex-col justify-between`}>
                        <div className="text-xs font-bold mb-3">Takım formu</div>
                        {!data?.recentForm5 || data.recentForm5.length === 0 ? (
                          <div className={`text-xs py-4 text-center ${ui.muted}`}>
                            Henüz tamamlanmış resmi maç yok.
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-1.5">
                            {data.recentForm5.map((fm) => {
                              const pillCls =
                                fm.result === 'W'
                                  ? 'bg-[#00985f] text-white'
                                  : fm.result === 'L'
                                  ? 'bg-[#d9383a] text-white'
                                  : 'bg-[#55585e] text-white';
                              return (
                                <button
                                  key={fm.fixtureId}
                                  type="button"
                                  onClick={() => onOpenMatch(fm.fixtureId)}
                                  title={`${fm.leagueName} • ${fm.oppName} (${fm.scoreLabel})`}
                                  className="flex flex-col items-center gap-2.5 flex-1 py-1 rounded-xl hover:opacity-85 cursor-pointer"
                                >
                                  <span
                                    className={`px-2 py-0.5 rounded-[6px] text-[11px] font-bold tabular-nums ${pillCls}`}
                                  >
                                    {fm.scoreLabel}
                                  </span>
                                  {renderCrest(fm.oppName, fm.oppLogo, 'w-6 h-6 object-contain')}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* KART 2: SONRAKİ MAÇ (ŞAMPİYONLAR LİGİ / LİG / KUPA) */}
                      <div className={`rounded-2xl border ${ui.cardBg} p-4 flex flex-col justify-between`}>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span className="text-xs font-bold">Sonraki maç</span>
                          {data?.nextMatch && (
                            <span className={`text-[11px] font-semibold truncate ${ui.muted}`}>
                              {data.nextMatch.leagueName}
                            </span>
                          )}
                        </div>

                        {!data?.nextMatch ? (
                          <div className={`text-xs py-4 text-center ${ui.muted}`}>
                            Planlanmış sonraki maç bulunmuyor.
                          </div>
                        ) : (
                          (() => {
                            const nm = data.nextMatch!;
                            const isLive = LIVE_SET.has(nm.statusShort);
                            const { dayLabel, timeLabel } = formatMatchDayAndTimeTr(nm.date);
                            return (
                              <div
                                onClick={() => onOpenMatch(nm.id)}
                                className="flex items-center justify-between gap-2 cursor-pointer py-1"
                              >
                                <div className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                                  {renderCrest(nm.homeName, nm.homeLogo, 'w-8 h-8 object-contain')}
                                  <span className="text-[11px] font-semibold text-center truncate w-full">
                                    {nm.homeName}
                                  </span>
                                </div>

                                <div className="flex flex-col items-center shrink-0 px-2 tabular-nums">
                                  <span className="text-base font-extrabold">
                                    {isLive
                                      ? `${nm.homeGoals ?? 0} - ${nm.awayGoals ?? 0}`
                                      : timeLabel}
                                  </span>
                                  <span
                                    className={`text-[10.5px] mt-0.5 ${
                                      isLive ? 'text-[#00c47c] font-bold' : ui.muted
                                    }`}
                                  >
                                    {isLive ? `CANLI ${nm.elapsed || ''}'` : dayLabel}
                                  </span>
                                </div>

                                <div className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                                  {renderCrest(nm.awayName, nm.awayLogo, 'w-8 h-8 object-contain')}
                                  <span className="text-[11px] font-semibold text-center truncate w-full">
                                    {nm.awayName}
                                  </span>
                                </div>
                              </div>
                            );
                          })()
                        )}
                      </div>
                    </div>

                    {/* ORTA KART: SEÇİLİ KULÜP VURGULU LİG PUAN TABLOSU */}
                    {standingsRows.length > 0 && (
                      <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                        <div className={`px-4 py-3 border-b ${ui.divider} flex items-center justify-between`}>
                          <div className="flex items-center gap-2">
                            {leagueLogo && (
                              <img
                                src={leagueLogo}
                                alt={leagueTitle}
                                style={leagueLogoStyle}
                                className="w-4 h-4 object-contain"
                              />
                            )}
                            <span className="text-xs sm:text-sm font-bold">{leagueTitle}</span>
                          </div>
                          {standingRow && (
                            <span className={`text-[11px] font-semibold ${ui.muted}`}>
                              Sıra #{standingRow.displayRank} • {standingRow.points} Puan
                            </span>
                          )}
                        </div>

                        <div className="max-h-[380px] overflow-y-auto">
                          <table className="w-full table-fixed sm:table-auto text-left border-collapse tabular-nums">
                            <thead>
                              <tr className={`border-b ${ui.divider} text-[10.5px] font-semibold ${ui.muted}`}>
                                <th className="py-2 pl-2.5 pr-1 w-[24px] sm:w-8 text-center">#</th>
                                <th className="py-2 px-1.5 w-auto">Takım</th>
                                <th className="py-2 px-0.5 sm:px-1.5 text-center w-[22px] sm:w-7">O</th>
                                <th className="py-2 px-0.5 sm:px-1.5 text-center w-[20px] sm:w-7">G</th>
                                <th className="py-2 px-0.5 sm:px-1.5 text-center w-[20px] sm:w-7">B</th>
                                <th className="py-2 px-0.5 sm:px-1.5 text-center w-[20px] sm:w-7">M</th>
                                <th className="py-2 px-1 text-center w-[36px] sm:w-12 hidden sm:table-cell">+/-</th>
                                <th className="py-2 px-0.5 sm:px-1.5 text-center w-[26px] sm:w-8">AV</th>
                                <th className="py-2 px-1.5 text-center w-[28px] sm:w-10 font-bold">P</th>
                                <th className="py-2 px-2 text-left w-[118px] hidden md:table-cell">Form</th>
                              </tr>
                            </thead>
                            <tbody className={`divide-y ${ui.divider} text-[11.5px] sm:text-xs`}>
                              {standingsRows.map((r) => {
                                const isCurrentClub = Number(r.teamId) === Number(teamId);
                                return (
                                  <tr
                                    key={r.teamId}
                                    onClick={() => {
                                      if (!isCurrentClub) onSelectTeam(r.teamId);
                                    }}
                                    className={`transition-colors ${
                                      isCurrentClub
                                        ? `${ui.highlightRow} font-bold`
                                        : `${ui.rowHover} cursor-pointer`
                                    }`}
                                  >
                                    <td className="py-2 pl-2.5 pr-1 text-center font-semibold">
                                      {r.displayRank}
                                    </td>
                                    <td className="py-2 px-1.5">
                                      <div className="flex items-center gap-2 min-w-0">
                                        {renderCrest(
                                          r.teamName,
                                          r.teamLogo,
                                          'w-4 h-4 object-contain shrink-0'
                                        )}
                                        <span className="font-semibold truncate">{r.teamName}</span>
                                      </div>
                                    </td>
                                    <td className="py-2 px-0.5 sm:px-1.5 text-center">{r.played}</td>
                                    <td className="py-2 px-0.5 sm:px-1.5 text-center">{r.win}</td>
                                    <td className="py-2 px-0.5 sm:px-1.5 text-center">{r.draw}</td>
                                    <td className="py-2 px-0.5 sm:px-1.5 text-center">{r.lose}</td>
                                    <td className={`py-2 px-1 text-center hidden sm:table-cell ${ui.muted}`}>
                                      {r.goalsFor}-{r.goalsAgainst}
                                    </td>
                                    <td className="py-2 px-0.5 sm:px-1.5 text-center">
                                      {r.goalDiff > 0 ? `+${r.goalDiff}` : r.goalDiff}
                                    </td>
                                    <td className="py-2 px-1.5 text-center font-extrabold">
                                      {r.points}
                                    </td>
                                    <td className="py-2 px-2 hidden md:table-cell">
                                      <div className="flex items-center gap-1">
                                        {(r.recentForm || []).map((ch: string, idx: number) => (
                                          <span
                                            key={idx}
                                            className={`w-[18px] h-[18px] rounded-[4px] text-[10px] font-bold flex items-center justify-center text-white ${
                                              ch === 'W'
                                                ? 'bg-[#00985f]'
                                                : ch === 'D'
                                                ? 'bg-[#55585e]'
                                                : 'bg-[#d9383a]'
                                            }`}
                                          >
                                            {ch === 'W' ? 'G' : ch === 'D' ? 'B' : 'M'}
                                          </span>
                                        ))}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* ALT 3'LÜ KULÜP OYUNCU LİDERLERİ (REYTİNG • GOL • ASİST) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      {[
                        {
                          title: 'En yüksek puan alan',
                          items: data?.leaders?.topRated || [],
                          renderVal: (p: ClubLeaderPlayer) => (
                            <span
                              className={`px-2 py-0.5 rounded-[6px] text-[11px] font-bold tabular-nums ${getRatingBadgeColor(
                                p.rating
                              )}`}
                            >
                              {p.rating}
                            </span>
                          ),
                          sortTarget: 'RATING' as const
                        },
                        {
                          title: 'En çok gol atan',
                          items: data?.leaders?.topScorers || [],
                          renderVal: (p: ClubLeaderPlayer) => (
                            <span className="w-6 h-6 rounded-full bg-[#2a2a2a] text-white text-xs font-bold flex items-center justify-center tabular-nums">
                              {p.goals}
                            </span>
                          ),
                          sortTarget: 'GOALS' as const
                        },
                        {
                          title: 'En çok asist yapan',
                          items: data?.leaders?.topAssists || [],
                          renderVal: (p: ClubLeaderPlayer) => (
                            <span className="w-6 h-6 rounded-full bg-[#2a2a2a] text-white text-xs font-bold flex items-center justify-center tabular-nums">
                              {p.assists}
                            </span>
                          ),
                          sortTarget: 'ASSISTS' as const
                        }
                      ].map((box) => (
                        <div
                          key={box.title}
                          className={`rounded-2xl border ${ui.cardBg} p-3.5 flex flex-col justify-between`}
                        >
                          <div>
                            <div className="text-xs font-bold mb-3">{box.title}</div>
                            {box.items.length === 0 ? (
                              <div className={`text-[11px] py-4 text-center ${ui.muted}`}>
                                Veri oluşmadı
                              </div>
                            ) : (
                              <div className="flex flex-col gap-2.5">
                                {box.items.map((pl) => (
                                  <div
                                    key={pl.id}
                                    className="flex items-center justify-between gap-2"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <img
                                        src={pl.photo}
                                        alt={pl.name}
                                        className="w-8 h-8 rounded-full object-cover bg-[#262626] shrink-0"
                                        loading="lazy"
                                      />
                                      <div className="min-w-0">
                                        <div className="text-xs font-semibold truncate">
                                          {pl.name}
                                        </div>
                                        <div className={`text-[10px] ${ui.muted}`}>
                                          {pl.appearances} Maç
                                        </div>
                                      </div>
                                    </div>
                                    <div className="shrink-0">{box.renderVal(pl)}</div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setStatSortBy(box.sortTarget);
                              setActiveTab('STATS');
                            }}
                            className={`mt-3 pt-2 border-t ${ui.divider} text-[11px] font-semibold text-center w-full cursor-pointer ${ui.muted} hover:underline`}
                          >
                            Tümü
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* SEZON PERFORMANS VE MAÇ BAŞINA PUAN ÖZETİ */}
                    {data?.seasonSummary && data.seasonSummary.played > 0 && (
                      <div className={`rounded-2xl border ${ui.cardBg} p-4`}>
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-xs font-bold">
                            Sezon kazanma yüzdesi & Maç başına puan (Tüm Kulvarlar)
                          </span>
                          <span className={`text-[11px] ${ui.muted}`}>
                            {data.seasonSummary.played} Resmi Maç
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                          <div className={`rounded-xl p-2.5 ${ui.subBg}`}>
                            <div className={`text-[10.5px] ${ui.muted}`}>Kazanma %</div>
                            <div className="text-base font-extrabold text-[#00c47c] mt-0.5">
                              %{data.seasonSummary.winPct}
                            </div>
                          </div>
                          <div className={`rounded-xl p-2.5 ${ui.subBg}`}>
                            <div className={`text-[10.5px] ${ui.muted}`}>Maç Başı Puan</div>
                            <div className="text-base font-extrabold mt-0.5">
                              {data.seasonSummary.ppg} Puan
                            </div>
                          </div>
                          <div className={`rounded-xl p-2.5 ${ui.subBg}`}>
                            <div className={`text-[10.5px] ${ui.muted}`}>Maç Başı Gol</div>
                            <div className="text-base font-extrabold mt-0.5">
                              {data.seasonSummary.gpg}
                            </div>
                          </div>
                          <div className={`rounded-xl p-2.5 ${ui.subBg}`}>
                            <div className={`text-[10.5px] ${ui.muted}`}>Gol Yemeden</div>
                            <div className="text-base font-extrabold mt-0.5">
                              {data.seasonSummary.cleanSheets} Maç
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* SAĞ 5 SÜTUN: SON BAŞLAYAN 11 SAHA + FİKSTÜR ZORLUĞU + ÖNÜNDEKİ 5 MAÇ + STADYUM */}
                  <div className="lg:col-span-5 flex flex-col gap-4">
                    {/* KART 1: SON BAŞLAYAN 11 (FOTMOB GÖRSEL SAHA DİZİLİŞİ) */}
                    {data?.lastStartingXI && pitchRows.length > 0 && (
                      <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                        <div className={`px-4 py-3 border-b ${ui.divider} flex items-center justify-between gap-2`}>
                          <div className="min-w-0">
                            <div className="text-xs font-bold flex items-center gap-2">
                              <span>Son başlayan 11</span>
                              {data.lastStartingXI.formation && (
                                <span className={`px-2 py-0.5 rounded-full text-[10.5px] ${ui.subBg}`}>
                                  {data.lastStartingXI.formation}
                                </span>
                              )}
                            </div>
                            <div className={`text-[11px] truncate mt-0.5 ${ui.muted}`}>
                              {data.lastStartingXI.matchLabel} • {data.lastStartingXI.leagueName}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenMatch(data.lastStartingXI!.fixtureId)}
                            className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold border shrink-0 cursor-pointer ${ui.pillIdle}`}
                          >
                            Maç Kartı →
                          </button>
                        </div>

                        {/* FOTMOB KOYU TAKTİK SAHASI */}
                        <div className="relative w-full bg-[#222624] text-white px-1.5 sm:px-3 py-4 overflow-hidden select-none">
                          {/* SAHA ÇİZGİLERİ (SVG) */}
                          <svg
                            viewBox="0 0 300 400"
                            className="absolute inset-0 w-full h-full pointer-events-none opacity-20"
                            preserveAspectRatio="none"
                          >
                            <rect x="8" y="8" width="284" height="384" fill="none" stroke="#ffffff" strokeWidth="2" />
                            <line x1="8" y1="200" x2="292" y2="200" stroke="#ffffff" strokeWidth="1.8" />
                            <circle cx="150" cy="200" r="42" fill="none" stroke="#ffffff" strokeWidth="1.8" />
                            <rect x="78" y="8" width="144" height="56" fill="none" stroke="#ffffff" strokeWidth="1.8" />
                            <rect x="78" y="336" width="144" height="56" fill="none" stroke="#ffffff" strokeWidth="1.8" />
                          </svg>

                          <div className="relative z-10 flex flex-col justify-between gap-4 min-h-[365px] sm:min-h-[395px]">
                            {pitchRows.map((rowPlayers, rIdx) => (
                              <div
                                key={rIdx}
                                className="flex items-center justify-around gap-1"
                              >
                                {rowPlayers.map((pl) => (
                                  <div
                                    key={pl.id || pl.name}
                                    className="flex flex-col items-center flex-1 min-w-0 max-w-[78px]"
                                  >
                                    <div className="relative w-10 h-10 sm:w-11 sm:h-11">
                                      <img
                                        src={pl.photo}
                                        alt={pl.name}
                                        className="w-full h-full rounded-full object-cover bg-[#171918] border border-white/25 shadow-md"
                                        loading="lazy"
                                      />
                                      {pl.rating && (
                                        <span
                                          className={`absolute -top-1 -right-2.5 px-1.5 py-[1px] rounded-full text-[9.5px] font-extrabold leading-tight shadow ${getRatingBadgeColor(
                                            pl.rating
                                          )}`}
                                        >
                                          {pl.rating}
                                        </span>
                                      )}
                                      {pl.goals > 0 && (
                                        <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-white text-black text-[9px] font-black flex items-center justify-center shadow">
                                          ⚽
                                        </span>
                                      )}
                                      {(pl.red > 0 || pl.yellow > 0) && (
                                        <span
                                          className={`absolute -bottom-0.5 -left-1 w-2.5 h-3.5 rounded-[2px] border border-black/40 shadow ${
                                            pl.red > 0 ? 'bg-rose-600' : 'bg-amber-400'
                                          }`}
                                        />
                                      )}
                                    </div>
                                    <div className="mt-1 text-[10px] sm:text-[10.5px] font-semibold text-center leading-tight truncate w-full px-0.5">
                                      {pl.number ? (
                                        <span className="text-white/65 mr-0.5">{pl.number}</span>
                                      ) : null}
                                      <span>{pl.shortName}</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* KART 2: FİKSTÜR ZORLUĞU (ÖNÜNDEKİ 5 MAÇ) */}
                    {fixtureDifficultyInfo && (
                      <div className={`rounded-2xl border ${ui.cardBg} p-4`}>
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <div className="text-xs font-bold">Fikstür zorluğu</div>
                            <div className={`text-[11px] mt-0.5 ${ui.muted}`}>
                              Sonraki {fixtureDifficultyInfo.pills.length}:{' '}
                              <span className={`font-bold ${fixtureDifficultyInfo.summaryLabel.color}`}>
                                {fixtureDifficultyInfo.summaryLabel.text}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setAllMatchesFilter('UPCOMING');
                              setActiveTab('FIXTURES');
                            }}
                            className={`text-[11px] font-semibold cursor-pointer ${ui.muted} hover:underline`}
                          >
                            Tümünü gör
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {fixtureDifficultyInfo.pills.map((pl) => (
                            <button
                              key={pl.id}
                              type="button"
                              onClick={() => onOpenMatch(pl.id)}
                              title={`${pl.oppName} (${pl.leagueName})`}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-90 ${pl.bgCls}`}
                            >
                              {renderCrest(pl.oppName, pl.oppLogo, 'w-4 h-4 object-contain')}
                              <span>
                                {pl.code} ({pl.loc})
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* KART 3: ÖNÜNDEKİ 5 MAÇ VE TÜM KULVARLAR FİKSTÜRÜ */}
                    <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                      <div className={`px-4 py-3 border-b ${ui.divider} flex items-center justify-between`}>
                        <button
                          type="button"
                          disabled={safePageIdx <= 0}
                          onClick={() => setFixturePageIdx((p) => Math.max(0, p - 1))}
                          className={`w-7 h-7 rounded-full border text-xs font-bold disabled:opacity-30 cursor-pointer ${ui.pillIdle}`}
                        >
                          ◀
                        </button>
                        <span className="text-xs font-bold">Maçlar</span>
                        <button
                          type="button"
                          disabled={safePageIdx >= totalFixturePages - 1}
                          onClick={() =>
                            setFixturePageIdx((p) => Math.min(totalFixturePages - 1, p + 1))
                          }
                          className={`w-7 h-7 rounded-full border text-xs font-bold disabled:opacity-30 cursor-pointer ${ui.pillIdle}`}
                        >
                          ▶
                        </button>
                      </div>

                      <div className={`divide-y ${ui.divider}`}>
                        {pagedRightFixtures.length === 0 ? (
                          <div className={`p-6 text-center text-xs ${ui.muted}`}>
                            Maç kaydı bulunamadı.
                          </div>
                        ) : (
                          pagedRightFixtures.map((m) => {
                            const isFin = FINISHED_SET.has(m.statusShort);
                            const isLv = LIVE_SET.has(m.statusShort);
                            const { dayLabel, timeLabel } = formatMatchDayAndTimeTr(m.date);

                            return (
                              <div
                                key={m.id}
                                onClick={() => onOpenMatch(m.id)}
                                className={`px-4 py-3 cursor-pointer transition-colors ${ui.rowHover}`}
                              >
                                <div className={`flex items-center justify-between text-[10.5px] mb-1.5 ${ui.muted}`}>
                                  <span>{dayLabel}</span>
                                  <span className="font-semibold truncate max-w-[175px]">
                                    {m.leagueName}
                                  </span>
                                </div>

                                <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                                  <div className="flex-1 flex items-center justify-end gap-2 min-w-0">
                                    <span className="font-semibold truncate text-right">
                                      {m.homeName}
                                    </span>
                                    {renderCrest(m.homeName, m.homeLogo, 'w-5 h-5 object-contain shrink-0')}
                                  </div>

                                  <div className="w-13 text-center shrink-0">
                                    {isFin || isLv ? (
                                      <span
                                        className={`font-extrabold ${
                                          isLv ? 'text-[#00c47c]' : ''
                                        }`}
                                      >
                                        {m.homeGoals ?? 0} - {m.awayGoals ?? 0}
                                      </span>
                                    ) : (
                                      <span className={`font-semibold ${ui.muted}`}>
                                        {timeLabel}
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex-1 flex items-center justify-start gap-2 min-w-0">
                                    {renderCrest(m.awayName, m.awayLogo, 'w-5 h-5 object-contain shrink-0')}
                                    <span className="font-semibold truncate text-left">
                                      {m.awayName}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* KART 4: STADYUM KÜNYESİ (KAPASİTE • KURULUŞ • ZEMİN) */}
                    {data?.venue?.name && (
                      <div className={`rounded-2xl border ${ui.cardBg} p-4`}>
                        <div className="text-xs font-bold mb-3">Stadyum</div>
                        <div className="flex items-center gap-3 pb-3 border-b border-[#2b2b2b]/60">
                          {data.venue.image ? (
                            <img
                              src={data.venue.image}
                              alt={data.venue.name}
                              className="w-11 h-11 rounded-xl object-cover shrink-0"
                              loading="lazy"
                            />
                          ) : (
                            <div className={`w-10 h-10 rounded-full ${ui.subBg} flex items-center justify-center text-sm shrink-0`}>
                              🏟️
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs sm:text-[13px] font-bold truncate">
                              {data.venue.name}
                            </div>
                            <div className={`text-[11px] ${ui.muted}`}>
                              {data.venue.city || data.team.country}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-3 text-center tabular-nums">
                          <div>
                            <div className="text-xs sm:text-[13px] font-bold">
                              {data.venue.capacity
                                ? Number(data.venue.capacity).toLocaleString('tr-TR')
                                : '-'}
                            </div>
                            <div className={`text-[10.5px] ${ui.muted}`}>Kapasite</div>
                          </div>
                          <div>
                            <div className="text-xs sm:text-[13px] font-bold">
                              {data.team.founded || '-'}
                            </div>
                            <div className={`text-[10.5px] ${ui.muted}`}>Kuruluş</div>
                          </div>
                          <div>
                            <div className="text-xs sm:text-[13px] font-bold">
                              {data.venue.surfaceTr}
                            </div>
                            <div className={`text-[10.5px] ${ui.muted}`}>Zemin</div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* =========================================================== */}
              {/* SEKME 2: TAM GENİŞLİK LİG TABLOSU                           */}
              {/* =========================================================== */}
              {activeTab === 'TABLE' && (
                <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                  <table className="w-full text-left border-collapse tabular-nums text-xs sm:text-[13px]">
                    <thead>
                      <tr className={`border-b ${ui.divider} text-[11px] font-semibold ${ui.muted}`}>
                        <th className="py-2.5 pl-3 pr-1 w-9 text-center">#</th>
                        <th className="py-2.5 px-2">Takım</th>
                        <th className="py-2.5 px-1.5 text-center">O</th>
                        <th className="py-2.5 px-1.5 text-center">G</th>
                        <th className="py-2.5 px-1.5 text-center">B</th>
                        <th className="py-2.5 px-1.5 text-center">M</th>
                        <th className="py-2.5 px-1.5 text-center">A</th>
                        <th className="py-2.5 px-1.5 text-center">Y</th>
                        <th className="py-2.5 px-1.5 text-center">AV</th>
                        <th className="py-2.5 px-2 text-center font-bold">PUAN</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${ui.divider}`}>
                      {standingsRows.map((r) => {
                        const isCur = Number(r.teamId) === Number(teamId);
                        return (
                          <tr
                            key={r.teamId}
                            onClick={() => !isCur && onSelectTeam(r.teamId)}
                            className={isCur ? `${ui.highlightRow} font-bold` : `${ui.rowHover} cursor-pointer`}
                          >
                            <td className="py-2.5 pl-3 pr-1 text-center">{r.displayRank}</td>
                            <td className="py-2.5 px-2">
                              <div className="flex items-center gap-2">
                                {renderCrest(r.teamName, r.teamLogo, 'w-5 h-5 object-contain shrink-0')}
                                <span className="font-semibold">{r.teamName}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-1.5 text-center">{r.played}</td>
                            <td className="py-2.5 px-1.5 text-center">{r.win}</td>
                            <td className="py-2.5 px-1.5 text-center">{r.draw}</td>
                            <td className="py-2.5 px-1.5 text-center">{r.lose}</td>
                            <td className={`py-2.5 px-1.5 text-center ${ui.muted}`}>{r.goalsFor}</td>
                            <td className={`py-2.5 px-1.5 text-center ${ui.muted}`}>{r.goalsAgainst}</td>
                            <td className="py-2.5 px-1.5 text-center">
                              {r.goalDiff > 0 ? `+${r.goalDiff}` : r.goalDiff}
                            </td>
                            <td className="py-2.5 px-2 text-center font-extrabold">{r.points}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* =========================================================== */}
              {/* SEKME 3: TÜM KULVARLAR SEZON FİKSTÜRÜ                       */}
              {/* =========================================================== */}
              {activeTab === 'FIXTURES' && (
                <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                  <div className={`px-4 py-3 border-b ${ui.divider} flex flex-wrap items-center justify-between gap-2`}>
                    <span className="text-xs font-bold">Tüm Kulvarlar Maç Takvimi</span>
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { key: 'ALL', label: 'Tümü' },
                          { key: 'PLAYED', label: 'Oynanan' },
                          { key: 'UPCOMING', label: 'Kalan' }
                        ] as const
                      ).map((fl) => (
                        <button
                          key={fl.key}
                          type="button"
                          onClick={() => setAllMatchesFilter(fl.key)}
                          className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                            allMatchesFilter === fl.key ? ui.pillActive : ui.pillIdle
                          }`}
                        >
                          {fl.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={`divide-y ${ui.divider}`}>
                    {allFixturesList
                      .filter((m) => {
                        const played = FINISHED_SET.has(m.statusShort) || LIVE_SET.has(m.statusShort);
                        if (allMatchesFilter === 'PLAYED') return played;
                        if (allMatchesFilter === 'UPCOMING') return !played;
                        return true;
                      })
                      .map((m) => {
                        const isHome = m.homeId === teamId;
                        const isFin = FINISHED_SET.has(m.statusShort);
                        const isLv = LIVE_SET.has(m.statusShort);
                        const { dayLabel, timeLabel } = formatMatchDayAndTimeTr(m.date);

                        let scorePillCls = ui.subBg;
                        if (isFin || isLv) {
                          const myG = Number(isHome ? m.homeGoals ?? 0 : m.awayGoals ?? 0);
                          const opG = Number(isHome ? m.awayGoals ?? 0 : m.homeGoals ?? 0);
                          scorePillCls =
                            myG > opG
                              ? 'bg-[#00985f] text-white'
                              : myG < opG
                              ? 'bg-[#d9383a] text-white'
                              : 'bg-[#55585e] text-white';
                        }

                        return (
                          <div
                            key={m.id}
                            onClick={() => onOpenMatch(m.id)}
                            className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer ${ui.rowHover}`}
                          >
                            <div className={`flex items-center gap-2 text-[11px] sm:w-52 shrink-0 ${ui.muted}`}>
                              <span className="w-20 font-medium">{dayLabel}</span>
                              <span className="truncate font-semibold">{m.leagueName}</span>
                            </div>

                            <div className="flex items-center justify-between sm:justify-center gap-3 flex-1 text-xs sm:text-[13px] tabular-nums">
                              <div className="flex-1 flex items-center justify-end gap-2 min-w-0">
                                <span className="font-semibold truncate text-right">{m.homeName}</span>
                                {renderCrest(m.homeName, m.homeLogo, 'w-5 h-5 object-contain shrink-0')}
                              </div>

                              <span
                                className={`px-2.5 py-0.5 rounded-[6px] text-xs font-bold min-w-[52px] text-center shrink-0 ${scorePillCls}`}
                              >
                                {isFin || isLv
                                  ? `${m.homeGoals ?? 0} - ${m.awayGoals ?? 0}`
                                  : timeLabel}
                              </span>

                              <div className="flex-1 flex items-center justify-start gap-2 min-w-0">
                                {renderCrest(m.awayName, m.awayLogo, 'w-5 h-5 object-contain shrink-0')}
                                <span className="font-semibold truncate text-left">{m.awayName}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* =========================================================== */}
              {/* SEKME 4: FOTOĞRAFLI KULÜP KADROSU                           */}
              {/* =========================================================== */}
              {activeTab === 'SQUAD' && (
                <div className="flex flex-col gap-5">
                  {!data?.squad || data.squad.length === 0 ? (
                    <div className={`py-12 text-center text-xs ${ui.muted}`}>
                      Bu kulüp için kayıtlı kadro verisi bulunamadı.
                    </div>
                  ) : (
                    (['Goalkeeper', 'Defender', 'Midfielder', 'Attacker'] as const).map((posKey) => {
                      const posList = data.squad.filter((pl) => pl.position === posKey);
                      if (posList.length === 0) return null;
                      return (
                        <div key={posKey}>
                          <div className={`text-xs font-bold mb-2.5 ${ui.muted}`}>
                            {POS_TR_LABELS[posKey]} ({posList.length})
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                            {posList.map((pl) => (
                              <div
                                key={pl.id || pl.name}
                                className={`flex items-center gap-3 rounded-xl border ${ui.cardBg} p-2.5`}
                              >
                                <img
                                  src={pl.photo}
                                  alt={pl.name}
                                  className="w-11 h-11 rounded-full object-cover bg-[#262626] shrink-0"
                                  loading="lazy"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold truncate">{pl.name}</div>
                                  <div className={`text-[11px] mt-0.5 tabular-nums ${ui.muted}`}>
                                    {pl.number ? `#${pl.number} • ` : ''}
                                    {pl.age ? `${pl.age} yaş` : ''}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* =========================================================== */}
              {/* SEKME 5: KULÜP OYUNCU İSTATİSTİKLERİ TABLOSU                */}
              {/* =========================================================== */}
              {activeTab === 'STATS' && (
                <div className={`rounded-2xl border ${ui.cardBg} overflow-hidden`}>
                  <div className={`px-4 py-3 border-b ${ui.divider} flex flex-wrap items-center justify-between gap-2`}>
                    <span className="text-xs font-bold">
                      Oyuncu İstatistikleri ({data?.leaders?.scopeLabel || leagueTitle})
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { key: 'RATING', label: 'Reyting' },
                          { key: 'GOALS', label: 'Gol' },
                          { key: 'ASSISTS', label: 'Asist' },
                          { key: 'MINUTES', label: 'Dakika' }
                        ] as const
                      ).map((sb) => (
                        <button
                          key={sb.key}
                          type="button"
                          onClick={() => setStatSortBy(sb.key)}
                          className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                            statSortBy === sb.key ? ui.pillActive : ui.pillIdle
                          }`}
                        >
                          {sb.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse tabular-nums text-xs sm:text-[13px]">
                      <thead>
                        <tr className={`border-b ${ui.divider} text-[11px] font-semibold ${ui.muted}`}>
                          <th className="py-2.5 px-3 w-9 text-center">#</th>
                          <th className="py-2.5 px-2">Futbolcu</th>
                          <th className="py-2.5 px-2 text-center">Maç</th>
                          <th className="py-2.5 px-2 text-center">Dakika</th>
                          <th className="py-2.5 px-2 text-center">Gol</th>
                          <th className="py-2.5 px-2 text-center">Asist</th>
                          <th className="py-2.5 px-2 text-center">🟨 / 🟥</th>
                          <th className="py-2.5 px-3 text-center">Reyting</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${ui.divider}`}>
                        {[...(data?.leaders?.allPlayers || [])]
                          .sort((a, b) => {
                            if (statSortBy === 'GOALS') return b.goals - a.goals || b.assists - a.assists;
                            if (statSortBy === 'ASSISTS') return b.assists - a.assists || b.goals - a.goals;
                            if (statSortBy === 'MINUTES') return b.minutes - a.minutes;
                            return b.ratingNum - a.ratingNum || b.minutes - a.minutes;
                          })
                          .map((pl, idx) => (
                            <tr key={pl.id || idx} className={ui.rowHover}>
                              <td className={`py-2.5 px-3 text-center ${ui.muted}`}>{idx + 1}</td>
                              <td className="py-2.5 px-2">
                                <div className="flex items-center gap-2.5">
                                  <img
                                    src={pl.photo}
                                    alt={pl.name}
                                    className="w-8 h-8 rounded-full object-cover bg-[#262626] shrink-0"
                                    loading="lazy"
                                  />
                                  <div>
                                    <div className="font-semibold">{pl.name}</div>
                                    <div className={`text-[10.5px] ${ui.muted}`}>
                                      {pl.position} {pl.age ? `• ${pl.age} yaş` : ''}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-2 text-center">{pl.appearances}</td>
                              <td className={`py-2.5 px-2 text-center ${ui.muted}`}>{pl.minutes}&apos;</td>
                              <td className="py-2.5 px-2 text-center font-bold">{pl.goals}</td>
                              <td className="py-2.5 px-2 text-center font-semibold">{pl.assists}</td>
                              <td className={`py-2.5 px-2 text-center ${ui.muted}`}>
                                {pl.yellowCards} / {pl.redCards}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                {pl.rating ? (
                                  <span
                                    className={`px-2 py-0.5 rounded-[6px] text-xs font-bold ${getRatingBadgeColor(
                                      pl.rating
                                    )}`}
                                  >
                                    {pl.rating}
                                  </span>
                                ) : (
                                  '-'
                                )}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}