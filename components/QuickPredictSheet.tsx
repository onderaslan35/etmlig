'use client';

import React from 'react';

export interface QuickPredictSheetProps {
  isOpen: boolean;
  onClose: () => void;
  weekNum: number;
  nextWeekNum?: number | null;
  matchId: number;
  categoryName: string;
  dateText: string;
  timeText: string;
  homeName: string;
  awayName: string;
  homeLogo: string;
  awayLogo: string;
  currentPred: string;
  quotaUsed: number;
  isSaving: boolean;
  isLight: boolean;
  remainingEmptyCount: number;
  onStep: (side: 'home' | 'away', delta: 1 | -1) => void;
  onPickPreset: (score: string) => void;
  onNextEmpty: (() => void) | null;
  onOpenFullDetail: () => void;
}

const QUICK_SCORE_PRESETS = ['1-0', '2-1', '1-1', '0-1', '2-0', '1-2', '0-0', '3-1'];

export default function QuickPredictSheet({
  isOpen,
  onClose,
  weekNum,
  nextWeekNum = null,
  matchId,
  categoryName,
  dateText,
  timeText,
  homeName,
  awayName,
  homeLogo,
  awayLogo,
  currentPred,
  quotaUsed,
  isSaving,
  isLight,
  remainingEmptyCount,
  onStep,
  onPickPreset,
  onNextEmpty,
  onOpenFullDetail
}: QuickPredictSheetProps) {
  if (!isOpen) return null;

  const [myH, myA] =
    currentPred && currentPred.includes('-') ? currentPred.split('-') : ['-', '-'];

  const isCrossingWeek = Boolean(nextWeekNum && nextWeekNum !== weekNum);

  const panelCls = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-[#0b1326] border-[#1e293b] text-white';

  const subCls = isLight
    ? 'bg-slate-100 border-slate-200 text-slate-700'
    : 'bg-[#111d38] border-white/10 text-slate-200';

  const mutedCls = isLight ? 'text-slate-500' : 'text-slate-400';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[280] bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        className={`w-full max-w-md rounded-t-3xl sm:rounded-3xl border-t sm:border ${panelCls} px-4 pt-3 shadow-[0_-12px_40px_rgba(0,0,0,0.55)] flex flex-col gap-3.5 tabular-nums`}
      >
        {/* ÜST TUTAMAÇ VE HAFTA / LİG BİLGİSİ */}
        <div className="w-10 h-1 rounded-full bg-slate-500/40 mx-auto" />

        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="px-2 py-0.5 rounded-md bg-[#00985f] text-white text-[10px] font-black shrink-0">
                {weekNum}. HAFTA #{matchId}
              </span>
              <span className="font-extrabold truncate">{categoryName}</span>
            </div>
            <div className={`mt-0.5 text-[11px] font-semibold ${mutedCls}`}>
              {dateText}
              {timeText ? ` • ${timeText}` : ''}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenFullDetail}
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-extrabold cursor-pointer ${subCls}`}
            >
              Maç Merkezi ↗
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`w-8 h-8 rounded-full border text-xs font-black flex items-center justify-center cursor-pointer ${subCls}`}
            >
              ✕
            </button>
          </div>
        </div>

        {/* ORTA SKOR KONSOLU */}
        <div className={`rounded-2xl border p-3.5 ${subCls} grid grid-cols-[1fr_auto_1fr] items-center gap-2`}>
          <div className="flex flex-col items-center gap-1.5 min-w-0 text-center">
            {homeLogo ? (
              <img src={homeLogo} alt={homeName} className="w-12 h-12 object-contain shrink-0" />
            ) : (
              <div className="w-12 h-12 rounded-full bg-black/20 flex items-center justify-center text-xs font-black">
                {homeName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <span className="text-xs font-extrabold leading-tight line-clamp-2">{homeName}</span>
          </div>

          <div className="flex items-center justify-center gap-2">
            <div className="w-12 rounded-xl overflow-hidden border border-white/15 bg-[#050a14] flex flex-col items-stretch shadow">
              <button
                type="button"
                onClick={() => onStep('home', 1)}
                className="h-9 bg-[#00985f] hover:bg-[#00b06f] active:scale-95 text-white text-lg font-black flex items-center justify-center cursor-pointer"
              >
                +
              </button>
              <div className="h-10 text-amber-400 text-xl font-black flex items-center justify-center">
                {myH}
              </div>
              <button
                type="button"
                onClick={() => onStep('home', -1)}
                className="h-8 bg-[#101c33] hover:bg-[#18294a] active:scale-95 text-slate-200 text-lg font-black flex items-center justify-center cursor-pointer"
              >
                −
              </button>
            </div>

            <span className="text-lg font-black opacity-60">:</span>

            <div className="w-12 rounded-xl overflow-hidden border border-white/15 bg-[#050a14] flex flex-col items-stretch shadow">
              <button
                type="button"
                onClick={() => onStep('away', 1)}
                className="h-9 bg-[#00985f] hover:bg-[#00b06f] active:scale-95 text-white text-lg font-black flex items-center justify-center cursor-pointer"
              >
                +
              </button>
              <div className="h-10 text-amber-400 text-xl font-black flex items-center justify-center">
                {myA}
              </div>
              <button
                type="button"
                onClick={() => onStep('away', -1)}
                className="h-8 bg-[#101c33] hover:bg-[#18294a] active:scale-95 text-slate-200 text-lg font-black flex items-center justify-center cursor-pointer"
              >
                −
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center gap-1.5 min-w-0 text-center">
            {awayLogo ? (
              <img src={awayLogo} alt={awayName} className="w-12 h-12 object-contain shrink-0" />
            ) : (
              <div className="w-12 h-12 rounded-full bg-black/20 flex items-center justify-center text-xs font-black">
                {awayName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <span className="text-xs font-extrabold leading-tight line-clamp-2">{awayName}</span>
          </div>
        </div>

        {/* TEK DOKUNUŞ HAZIR SKORLAR */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className={mutedCls}>Tek Dokunuş Hızlı Skor</span>
            <span className={quotaUsed >= 6 ? 'text-amber-500 font-extrabold' : 'text-[#26d07c] font-extrabold'}>
              {isSaving
                ? '⏳ Kaydediliyor...'
                : currentPred
                ? `✓ Mühürlü: ${currentPred} (${weekNum}.H Kota: ${quotaUsed}/6)`
                : 'Skor seçilmedi'}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {QUICK_SCORE_PRESETS.map((sc) => {
              const active = currentPred === sc;
              return (
                <button
                  key={sc}
                  type="button"
                  onClick={() => onPickPreset(sc)}
                  className={`py-2 rounded-xl border text-xs font-black cursor-pointer transition-all active:scale-95 ${
                    active
                      ? 'bg-[#00985f] border-[#34d399] text-white shadow'
                      : `${subCls} hover:border-[#00985f]`
                  }`}
                >
                  {sc}
                </button>
              );
            })}
          </div>
        </div>

        {/* ALT GEÇİŞ BUTONLARI (HAFTA SINIRI OLMADAN TÜM AÇIK MAÇLARA AKAR) */}
        <div className="flex items-center gap-2 pt-0.5">
          {onNextEmpty ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className={`px-4 py-2.5 rounded-xl border text-xs font-extrabold cursor-pointer ${subCls}`}
              >
                Kapat
              </button>
              <button
                type="button"
                onClick={onNextEmpty}
                className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-black cursor-pointer shadow transition-colors ${
                  isCrossingWeek
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    : 'bg-[#00985f] hover:bg-[#00b06f] text-white'
                }`}
              >
                {isCrossingWeek
                  ? `${nextWeekNum}. Haftaya Geç (Kalan: ${remainingEmptyCount}) →`
                  : `Sonraki Boş Maça Geç (${remainingEmptyCount}) →`}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 rounded-xl bg-[#00985f] hover:bg-[#00b06f] text-white text-xs font-black cursor-pointer shadow"
            >
              Tüm Açık Maçlar Tamamlandı ✓
            </button>
          )}
        </div>
      </div>
    </div>
  );
}