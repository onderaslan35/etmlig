'use client';
import React, { useState, useEffect, useMemo } from 'react';
import {
  ALL_API_POOL_BOXES,
  ApiCategoryBox,
  PoolRegionCode,
  RawApiTeamEntry
} from '@/utils/apiSportsMasterPool';

const POOL_MUTATIONS_STORAGE_KEY = 'etml_api_pool_mutations_v1';

interface PoolMutationsState {
  removedByBox: Record<string, string[]>;
  addedByBox: Record<string, RawApiTeamEntry[]>;
  renamedByBox: Record<string, string>;
}

const EMPTY_MUTATIONS: PoolMutationsState = {
  removedByBox: {},
  addedByBox: {},
  renamedByBox: {}
};

type ManagedTeamEntry = RawApiTeamEntry & {
  _origName: string;
};

const API_REGION_NAMES: Record<PoolRegionCode, string> = {
  TR: 'Turkey',
  UEFA: 'UEFA',
  ENG: 'England',
  ESP: 'Spain',
  ITA: 'Italy',
  GER: 'Germany',
  FRA: 'France',
  NED: 'Netherlands',
  POR: 'Portugal',
  BEL: 'Belgium',
  SCO: 'Scotland',
  AUT: 'Austria',
  DEN: 'Denmark',
  SUI: 'Switzerland',
  SWE: 'Sweden',
  NOR: 'Norway',
  GRE: 'Greece',
  BUL: 'Bulgaria',
  POL: 'Poland',
  CZE: 'Czech-Republic',
  CRO: 'Croatia',
  SRB: 'Serbia',
  UKR: 'Ukraine'
};

const OFFICIAL_API_LEAGUE_BY_ID: Record<number, string> = {
  // UEFA
  2: 'UEFA Champions League',
  3: 'UEFA Europa League',
  848: 'UEFA Europa Conference League',
  5: 'UEFA Nations League',
  531: 'UEFA Super Cup',
  4: 'Euro Championship',
  960: 'Euro Championship - Qualification',
  32: 'World Cup - Qualification Europe',
  // Turkey
  203: 'Süper Lig',
  204: '1. Lig',
  205: '2. Lig',
  552: '3. Lig - Group 1',
  553: '3. Lig - Group 2',
  554: '3. Lig - Group 3',
  1027: '3. Lig - Group 4',
  206: 'Cup',
  551: 'Super Cup',
  // England
  39: 'Premier League',
  40: 'Championship',
  41: 'League One',
  42: 'League Two',
  45: 'FA Cup',
  48: 'League Cup',
  528: 'Community Shield',
  // Spain
  140: 'La Liga',
  141: 'Segunda División',
  143: 'Copa del Rey',
  556: 'Super Cup',
  // Italy
  135: 'Serie A',
  136: 'Serie B',
  137: 'Coppa Italia',
  547: 'Super Cup',
  // Germany
  78: 'Bundesliga',
  79: '2. Bundesliga',
  80: '3. Liga',
  81: 'DFB Pokal',
  529: 'Super Cup',
  // France
  61: 'Ligue 1',
  62: 'Ligue 2',
  66: 'Coupe de France',
  526: 'Trophée des Champions',
  // Other European Leagues & Cups
  88: 'Eredivisie',
  89: 'Eerste Divisie',
  90: 'KNVB Beker',
  94: 'Primeira Liga',
  95: 'Segunda Liga',
  96: 'Taça de Portugal',
  97: 'Taça da Liga',
  144: 'Jupiler Pro League',
  147: 'Cup',
  179: 'Premiership',
  180: 'Championship',
  181: 'FA Cup',
  218: 'Bundesliga',
  220: 'Cup',
  119: 'Superliga',
  121: 'DBU Pokalen',
  207: 'Super League',
  209: 'Schweizer Pokal',
  113: 'Allsvenskan',
  115: 'Svenska Cupen',
  103: 'Eliteserien',
  105: 'NM Cupen',
  197: 'Super League 1',
  199: 'Cup',
  172: 'First League',
  174: 'Cup',
  106: 'Ekstraklasa',
  108: 'Cup',
  345: 'Czech Liga',
  347: 'Cup',
  210: 'HNL',
  212: 'Cup',
  286: 'Super Liga',
  288: 'Cup',
  333: 'Premier League',
  335: 'Cup'
};

const resolveOfficialLeagueInfo = (box: ApiCategoryBox) => {
  let officialName = OFFICIAL_API_LEAGUE_BY_ID[box.apiLeagueId] || '';

  if (!officialName) {
    const raw = `${box.apiLeagueTitle} ${box.etmlCategory}`
      .toLocaleUpperCase('tr-TR')
      .replace(/İ/g, 'I')
      .replace(/Ş/g, 'S')
      .replace(/Ğ/g, 'G')
      .replace(/Ü/g, 'U')
      .replace(/Ö/g, 'O')
      .replace(/Ç/g, 'C');

    if (raw.includes('SAMPIYONLAR') || raw.includes('CHAMPIONS')) officialName = 'UEFA Champions League';
    else if (raw.includes('KONFERANS') || raw.includes('CONFERENCE')) officialName = 'UEFA Europa Conference League';
    else if (raw.includes('AVRUPA LIG') || raw.includes('EUROPA')) officialName = 'UEFA Europa League';
    else if (raw.includes('ULUSLAR') || raw.includes('NATIONS')) officialName = 'UEFA Nations League';
    else if (raw.includes('SUPER LIG') && box.countryCode === 'TR') officialName = 'Süper Lig';
    else if (raw.includes('1. LIG') || raw.includes('1.LIG')) officialName = '1. Lig';
    else if (raw.includes('2. LIG') || raw.includes('2.LIG')) officialName = '2. Lig';
    else if (raw.includes('3. LIG') || raw.includes('3.LIG')) officialName = '3. Lig';
    else if (raw.includes('ZIRAAT') || raw.includes('TURKIYE KUPASI')) officialName = 'Cup';
    else if (raw.includes('PREMIER')) officialName = 'Premier League';
    else if (raw.includes('LA LIGA') || raw.includes('LALIGA')) officialName = 'La Liga';
    else if (raw.includes('SERIE A')) officialName = 'Serie A';
    else if (raw.includes('2. BUNDESLIGA')) officialName = '2. Bundesliga';
    else if (raw.includes('BUNDESLIGA')) officialName = 'Bundesliga';
    else if (raw.includes('LIGUE 1')) officialName = 'Ligue 1';
    else officialName = box.etmlCategory;
  }

  const regionName = API_REGION_NAMES[box.countryCode] || box.countryCode;
  const displayTitle =
    box.countryCode === 'UEFA'
      ? `${officialName} (ID: ${box.apiLeagueId})`
      : `${regionName} — ${officialName} (ID: ${box.apiLeagueId})`;

  return { officialName, displayTitle };
};

const REGION_FILTERS: Array<{ code: 'ALL' | PoolRegionCode; label: string }> = [
  { code: 'ALL', label: `ALL (${ALL_API_POOL_BOXES.length})` },
  { code: 'TR', label: 'Turkey' },
  { code: 'UEFA', label: 'UEFA' },
  { code: 'ENG', label: 'England' },
  { code: 'ESP', label: 'Spain' },
  { code: 'ITA', label: 'Italy' },
  { code: 'GER', label: 'Germany' },
  { code: 'FRA', label: 'France' },
  { code: 'NED', label: 'Netherlands' },
  { code: 'POR', label: 'Portugal' },
  { code: 'BEL', label: 'Belgium' },
  { code: 'SCO', label: 'Scotland' },
  { code: 'AUT', label: 'Austria' },
  { code: 'DEN', label: 'Denmark' },
  { code: 'SUI', label: 'Switzerland' },
  { code: 'SWE', label: 'Sweden' },
  { code: 'NOR', label: 'Norway' },
  { code: 'GRE', label: 'Greece' },
  { code: 'BUL', label: 'Bulgaria' },
  { code: 'POL', label: 'Poland' },
  { code: 'CZE', label: 'Czech-Republic' },
  { code: 'CRO', label: 'Croatia' },
  { code: 'SRB', label: 'Serbia' },
  { code: 'UKR', label: 'Ukraine' }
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
  const [openBoxes, setOpenBoxes] = useState<Record<string, boolean>>({});
  const [selectedRegion, setSelectedRegion] = useState<'ALL' | PoolRegionCode>('ALL');
  const [globalQuery, setGlobalQuery] = useState<string>('');
  const [boxQueries, setBoxQueries] = useState<Record<string, string>>({});

  // YAPIYI BOZMAYAN DÜZENLEME (SİL / DÜZELT / TRANSFER ET / EKLE) STATE'LERİ
  const [isManageMode, setIsManageMode] = useState<boolean>(false);
  const [mutations, setMutations] = useState<PoolMutationsState>(EMPTY_MUTATIONS);
  const [newTeamInputs, setNewTeamInputs] = useState<Record<string, string>>({});
  const [activeTransferKey, setActiveTransferKey] = useState<string | null>(null);
  const [transferTargetBoxId, setTransferTargetBoxId] = useState<string>(
    ALL_API_POOL_BOXES[0]?.boxId || 'TR_203'
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(POOL_MUTATIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        setMutations({
          removedByBox: parsed?.removedByBox || {},
          addedByBox: parsed?.addedByBox || {},
          renamedByBox: parsed?.renamedByBox || {}
        });
      }
    } catch {}
  }, []);

  const saveMutations = (next: PoolMutationsState) => {
    setMutations(next);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(POOL_MUTATIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
    }
  };

  // Ana statik havuz yapısını bozmadan yerel Sil/Düzelt/Transfer katmanını uygular
  const effectiveBoxes = useMemo(() => {
    return ALL_API_POOL_BOXES.map((box) => {
      const removedSet = new Set(
        (mutations.removedByBox[box.boxId] || []).map((n) => n.toUpperCase())
      );

      const map = new Map<string, ManagedTeamEntry>();

      box.teams.forEach((tm) => {
        if (removedSet.has(tm.apiName.toUpperCase())) return;
        const renameKey = `${box.boxId}::${tm.apiName}`;
        const finalName = mutations.renamedByBox[renameKey] || tm.apiName;
        if (removedSet.has(finalName.toUpperCase())) return;

        map.set(finalName.toUpperCase(), {
          ...tm,
          apiName: finalName,
          searchHints:
            finalName !== tm.apiName
              ? Array.from(new Set([...tm.searchHints, tm.apiName.toLowerCase()]))
              : tm.searchHints,
          _origName: tm.apiName
        });
      });

      (mutations.addedByBox[box.boxId] || []).forEach((addedTm) => {
        if (removedSet.has(addedTm.apiName.toUpperCase())) return;
        const renameKey = `${box.boxId}::${addedTm.apiName}`;
        const finalName = mutations.renamedByBox[renameKey] || addedTm.apiName;
        if (removedSet.has(finalName.toUpperCase())) return;

        map.set(finalName.toUpperCase(), {
          ...addedTm,
          apiName: finalName,
          _origName: addedTm.apiName
        });
      });

      const mergedTeams = Array.from(map.values()).sort((a, b) =>
        a.apiName.localeCompare(b.apiName, 'en')
      );

      const { officialName, displayTitle } = resolveOfficialLeagueInfo(box);

      return {
        ...box,
        apiLeagueTitle: displayTitle,
        etmlCategory: officialName,
        teams: mergedTeams
      };
    });
  }, [mutations]);

  const handleAddTeamToBox = (box: ApiCategoryBox) => {
    const rawInput = (newTeamInputs[box.boxId] || '').trim();
    if (!rawInput) return;

    const prevRemoved = (mutations.removedByBox[box.boxId] || []).filter(
      (n) => n.toUpperCase() !== rawInput.toUpperCase()
    );
    const prevAdded = (mutations.addedByBox[box.boxId] || []).filter(
      (x) => x.apiName.toUpperCase() !== rawInput.toUpperCase()
    );

    const newEntry: RawApiTeamEntry = {
      apiName: rawInput,
      searchHints: [rawInput.toLowerCase()],
      fotmobBridgeKey: rawInput.toUpperCase()
    };

    saveMutations({
      ...mutations,
      removedByBox: {
        ...mutations.removedByBox,
        [box.boxId]: prevRemoved
      },
      addedByBox: {
        ...mutations.addedByBox,
        [box.boxId]: [...prevAdded, newEntry]
      }
    });

    setNewTeamInputs((prev) => ({ ...prev, [box.boxId]: '' }));
  };

  const handleDeleteTeamFromBox = (box: ApiCategoryBox, team: ManagedTeamEntry) => {
    if (
      !window.confirm(
        `"${team.apiName}" takımını "${box.apiLeagueTitle}" kutusundan kaldırmak istiyor musunuz?`
      )
    ) {
      return;
    }

    const currentRemoved = mutations.removedByBox[box.boxId] || [];
    const nextRemoved = Array.from(
      new Set([...currentRemoved, team.apiName, team._origName])
    );

    const nextAdded = (mutations.addedByBox[box.boxId] || []).filter(
      (x) =>
        x.apiName.toUpperCase() !== team.apiName.toUpperCase() &&
        x.apiName.toUpperCase() !== team._origName.toUpperCase()
    );

    saveMutations({
      ...mutations,
      removedByBox: {
        ...mutations.removedByBox,
        [box.boxId]: nextRemoved
      },
      addedByBox: {
        ...mutations.addedByBox,
        [box.boxId]: nextAdded
      }
    });
  };

  const handleRenameTeamInBox = (box: ApiCategoryBox, team: ManagedTeamEntry) => {
    const updated = window.prompt(
      `"${box.apiLeagueTitle}" içindeki takımın API-Sports adını düzeltin:`,
      team.apiName
    );
    if (!updated) return;
    const clean = updated.trim();
    if (!clean || clean === team.apiName) return;

    const prevRemoved = (mutations.removedByBox[box.boxId] || []).filter(
      (n) => n.toUpperCase() !== clean.toUpperCase()
    );

    saveMutations({
      ...mutations,
      removedByBox: {
        ...mutations.removedByBox,
        [box.boxId]: prevRemoved
      },
      renamedByBox: {
        ...mutations.renamedByBox,
        [`${box.boxId}::${team._origName}`]: clean
      }
    });
  };

  const handleTransferOrCopyTeam = (
    sourceBox: ApiCategoryBox,
    team: ManagedTeamEntry,
    targetBoxId: string,
    removeFromSource: boolean
  ) => {
    if (!targetBoxId || targetBoxId === sourceBox.boxId) {
      alert('Lütfen farklı bir hedef lig veya kupa kutusu seçin!');
      return;
    }

    const targetBox = effectiveBoxes.find((b) => b.boxId === targetBoxId);
    if (!targetBox) return;

    const cleanEntry: RawApiTeamEntry = {
      apiTeamId: team.apiTeamId,
      apiName: team.apiName,
      searchHints: team.searchHints || [],
      fotmobBridgeKey: team.fotmobBridgeKey
    };

    const targetRemoved = (mutations.removedByBox[targetBoxId] || []).filter(
      (n) => n.toUpperCase() !== team.apiName.toUpperCase()
    );
    const targetAdded = (mutations.addedByBox[targetBoxId] || []).filter(
      (x) => x.apiName.toUpperCase() !== team.apiName.toUpperCase()
    );

    const nextRemovedByBox = {
      ...mutations.removedByBox,
      [targetBoxId]: targetRemoved
    };
    const nextAddedByBox = {
      ...mutations.addedByBox,
      [targetBoxId]: [...targetAdded, cleanEntry]
    };

    if (removeFromSource) {
      const srcRemoved = mutations.removedByBox[sourceBox.boxId] || [];
      nextRemovedByBox[sourceBox.boxId] = Array.from(
        new Set([...srcRemoved, team.apiName, team._origName])
      );
      nextAddedByBox[sourceBox.boxId] = (mutations.addedByBox[sourceBox.boxId] || []).filter(
        (x) =>
          x.apiName.toUpperCase() !== team.apiName.toUpperCase() &&
          x.apiName.toUpperCase() !== team._origName.toUpperCase()
      );
    }

    saveMutations({
      ...mutations,
      removedByBox: nextRemovedByBox,
      addedByBox: nextAddedByBox
    });

    setActiveTransferKey(null);
    alert(
      removeFromSource
        ? `✅ TRANSFER TAMAMLANDI!\n"${team.apiName}" → "${targetBox.apiLeagueTitle}" kutusuna taşındı.`
        : `✅ KOPYALANDI!\n"${team.apiName}" kendi liginde korunarak "${targetBox.apiLeagueTitle}" kutusuna da eklendi.`
    );
  };

  const hasAnyCustomMutation =
    Object.keys(mutations.removedByBox).length > 0 ||
    Object.keys(mutations.addedByBox).length > 0 ||
    Object.keys(mutations.renamedByBox).length > 0;

  const handleResetAllMutations = () => {
    if (
      window.confirm(
        'Yaptığınız tüm manuel Sil / Düzelt / Transfer değişikliklerini sıfırlayıp ana kod havuzuna dönmek istiyor musunuz?'
      )
    ) {
      saveMutations(EMPTY_MUTATIONS);
      setActiveTransferKey(null);
    }
  };

  const toggleBox = (boxId: string) => {
    setOpenBoxes((prev) => ({ ...prev, [boxId]: !prev[boxId] }));
  };

  const collapseAll = () => setOpenBoxes({});

  const gq = normalizeSearch(globalQuery);

  const regionFilteredBoxes = effectiveBoxes.filter(
    (b) => selectedRegion === 'ALL' || b.countryCode === selectedRegion
  );

  return (
    <div className="w-full flex flex-col gap-3">
      {/* ÜST HIZLI ÜLKE SEÇİCİ + DÜZENLEME ANAHTARI + GENEL TAKIM ARAMA */}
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

          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIsManageMode((prev) => !prev);
                setActiveTransferKey(null);
              }}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                isManageMode
                  ? 'bg-fuchsia-600 text-white border-fuchsia-300 shadow-[0_0_12px_rgba(192,38,211,0.55)]'
                  : 'bg-slate-900 text-fuchsia-300 border-fuchsia-500/45 hover:border-fuchsia-400 hover:text-white'
              }`}
            >
              {isManageMode ? '✅ DÜZENLEMEYİ BİTİR' : '🛠️ HAVUZ DÜZENLE (SİL•TAŞI•EKLE)'}
            </button>

            {isManageMode && hasAnyCustomMutation && (
              <button
                type="button"
                onClick={handleResetAllMutations}
                className="px-2 py-1 rounded-lg text-[10px] font-black uppercase bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40 cursor-pointer"
                title="Manuel düzenlemeleri sıfırla"
              >
                ↺ SIFIRLA
              </button>
            )}

            {Object.values(openBoxes).some(Boolean) && (
              <button
                type="button"
                onClick={collapseAll}
                className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-rose-950/80 hover:bg-rose-800 text-rose-200 border border-rose-500/50 cursor-pointer"
              >
                KAPAT ▲
              </button>
            )}
          </div>
        </div>

        {isManageMode && (
          <div className="px-3 py-1.5 rounded-lg bg-fuchsia-950/50 border border-fuchsia-500/40 text-[10.5px] font-bold text-fuchsia-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              🛠️ <strong>DÜZENLEME MODU AÇIK:</strong> Her takımın yanındaki{' '}
              <strong className="text-amber-300">✏️ Düzelt</strong>,{' '}
              <strong className="text-cyan-300">⇄ Transfer/Kopyala</strong> ve{' '}
              <strong className="text-rose-400">🗑️ Sil</strong> tuşlarıyla yapı bozulmadan işlem yapabilirsiniz.
            </span>
          </div>
        )}

        <input
          type="text"
          value={globalQuery}
          onChange={(e) => setGlobalQuery(e.target.value)}
          placeholder="🔎 Tüm 42 Lig & Kupa içinde takım ara (Örn: SC Paderborn 07, Ludogorets, PAOK, Arsenal, Göztepe)..."
          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-amber-300 font-bold placeholder:text-slate-500 outline-none focus:border-amber-400"
        />
      </div>

      {/* ALTA DOĞRU SIRALI AKORDEON LİSTESİ */}
      <div className="flex flex-col gap-2 max-h-[600px] overflow-y-auto pr-1 custom-scrollbar">
        {regionFilteredBoxes.map((box) => {
          const localQ = normalizeSearch(boxQueries[box.boxId] || '');
          const effectiveQ = gq || localQ;

          const visibleTeams = box.teams.filter((team) => {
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

              {isOpen && (
                <div className="p-2.5 bg-black/45 border-t border-white/10 flex flex-col gap-2">
                  <div className="flex flex-col sm:flex-row gap-2">
                    {!gq && (
                      <input
                        type="text"
                        value={boxQueries[box.boxId] || ''}
                        onChange={(e) =>
                          setBoxQueries((prev) => ({ ...prev, [box.boxId]: e.target.value }))
                        }
                        placeholder={`${box.apiLeagueTitle} içinde filtrele...`}
                        className="flex-1 px-3 py-1.5 rounded-lg bg-[#050b16] border border-white/15 text-xs text-white placeholder:text-slate-400 outline-none focus:border-amber-400"
                      />
                    )}

                    {isManageMode && (
                      <div className="flex items-center gap-1.5 flex-1">
                        <input
                          type="text"
                          value={newTeamInputs[box.boxId] || ''}
                          onChange={(e) =>
                            setNewTeamInputs((prev) => ({ ...prev, [box.boxId]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddTeamToBox(box);
                            }
                          }}
                          placeholder="Yeni API Takım Adı (Örn: SC Paderborn 07)..."
                          className="flex-1 px-3 py-1.5 rounded-lg bg-fuchsia-950/40 border border-fuchsia-400/50 text-xs text-amber-200 font-mono placeholder:text-fuchsia-300/50 outline-none focus:border-amber-300"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddTeamToBox(box)}
                          className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer"
                        >
                          + EKLE
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
                    {visibleTeams.map((team) => {
                      const rowKey = `${box.boxId}::${team.apiName}`;
                      const isTransferOpen = isManageMode && activeTransferKey === rowKey;

                      return (
                        <div
                          key={rowKey}
                          className="flex flex-col rounded-lg bg-slate-950/90 border border-white/10 hover:border-amber-400/60 transition-all overflow-hidden"
                        >
                          <div className="flex items-center justify-between gap-1 px-2.5 py-2">
                            <button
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
                              className="flex-1 min-w-0 text-left flex items-center justify-between gap-1.5 cursor-pointer group"
                            >
                              <span className="font-mono text-[11.5px] font-bold text-white group-hover:text-amber-300 truncate">
                                {team.apiName}
                              </span>
                              {!isManageMode && (
                                <span className="shrink-0 text-[9px] font-black px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-400/30 group-hover:bg-amber-400 group-hover:text-slate-950">
                                  SEÇ
                                </span>
                              )}
                            </button>

                            {isManageMode && (
                              <div className="flex items-center gap-1 shrink-0 ml-1">
                                <button
                                  type="button"
                                  onClick={() => handleRenameTeamInBox(box, team)}
                                  title="Takım Adını Düzelt"
                                  className="w-6 h-6 rounded bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-400/40 text-[10px] font-black flex items-center justify-center cursor-pointer"
                                >
                                  ✏️
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isTransferOpen) {
                                      setActiveTransferKey(null);
                                    } else {
                                      const defaultTarget =
                                        ALL_API_POOL_BOXES.find((b) => b.boxId !== box.boxId)
                                          ?.boxId || 'TR_203';
                                      setTransferTargetBoxId(defaultTarget);
                                      setActiveTransferKey(rowKey);
                                    }
                                  }}
                                  title="Başka Lige/Kupaya Transfer Et veya Kopyala"
                                  className={`w-6 h-6 rounded border text-[11px] font-black flex items-center justify-center cursor-pointer ${
                                    isTransferOpen
                                      ? 'bg-cyan-500 text-slate-950 border-cyan-200'
                                      : 'bg-cyan-500/20 hover:bg-cyan-500 text-cyan-300 hover:text-slate-950 border-cyan-400/40'
                                  }`}
                                >
                                  ⇄
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTeamFromBox(box, team)}
                                  title="Bu Kutudan Sil"
                                  className="w-6 h-6 rounded bg-rose-500/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-400/40 text-[10px] font-black flex items-center justify-center cursor-pointer"
                                >
                                  🗑️
                                </button>
                              </div>
                            )}
                          </div>

                          {/* AKILLI TRANSFER / KOPYALA ALT ÇEKMECESİ */}
                          {isTransferOpen && (
                            <div className="p-2 bg-slate-900 border-t border-cyan-500/40 flex flex-col gap-1.5">
                              <select
                                value={transferTargetBoxId}
                                onChange={(e) => setTransferTargetBoxId(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-700 text-cyan-300 text-[10px] font-bold px-2 py-1 rounded outline-none cursor-pointer"
                              >
                                {effectiveBoxes.filter((b) => b.boxId !== box.boxId).map(
                                  (targetB) => (
                                    <option key={targetB.boxId} value={targetB.boxId}>
                                      {targetB.apiLeagueTitle}
                                    </option>
                                  )
                                )}
                              </select>
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTransferOrCopyTeam(
                                      box,
                                      team,
                                      transferTargetBoxId,
                                      true
                                    )
                                  }
                                  className="py-1 px-2 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[9.5px] font-black uppercase cursor-pointer"
                                  title="Buradan silip seçili lige taşır (Küme düşme/çıkma için)"
                                >
                                  ⇄ TAŞI (SİL+EKLE)
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTransferOrCopyTeam(
                                      box,
                                      team,
                                      transferTargetBoxId,
                                      false
                                    )
                                  }
                                  className="py-1 px-2 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-[9.5px] font-black uppercase cursor-pointer"
                                  title="Kendi liginde tutar, seçili kupaya da kopyalar"
                                >
                                  ➕ KUPAYA KOPYALA
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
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