'use client';

import React, { useEffect, useMemo, useState } from 'react';

const CLOCK_GUARD: Record<
  string,
  {
    phase: string;
    localAnchorMs: number;
    maxPlayedSec: number;
    lockedExact: boolean;
  }
> = {};

function formatMMSS(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mm = Math.floor(safe / 60);
  const ss = safe % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function computeStopwatch(
  uidStr: string,
  lv: any,
  sysObj: any,
  currentNowMs: number
): { text: string; isStoppage: boolean } {
  if (!lv) return { text: '00:01', isStoppage: false };
  const st = String(lv.status || '').toUpperCase();
  if (st === 'HT') return { text: 'İY', isStoppage: false };
  if (st === 'WAITING_APPROVAL') return { text: '90:00', isStoppage: false };

  const rawEl =
    typeof lv.elapsed === 'object' && lv.elapsed !== null ? lv.elapsed.elapsed : lv.elapsed;
  const apiMin = parseInt(String(rawEl ?? ''), 10);
  const sysExtra = Number(sysObj?.detail || 0);

  const phase: '1H' | '2H' | 'ET' =
    sysObj?.phase === '1H' || sysObj?.phase === '2H' || sysObj?.phase === 'ET'
      ? sysObj.phase
      : !isNaN(apiMin) && apiMin > 45
      ? '2H'
      : '1H';

  const baseOffsetSec = phase === '2H' ? 45 * 60 : phase === 'ET' ? 90 * 60 : 0;
  const srvAnchorMs = Number(sysObj?.anchorMs || 0);
  const hasExactPeriod = Boolean(sysObj?.hasExactPeriod);

  const apiApproxSec =
    phase === '2H'
      ? 45 * 60 +
        (!isNaN(apiMin) && apiMin >= 46
          ? (Math.min(90, apiMin) - 46) * 60 + Math.max(0, sysExtra - 1) * 60
          : 0)
      : phase === 'ET'
      ? 90 * 60 + (!isNaN(apiMin) && apiMin >= 91 ? (apiMin - 91) * 60 : 0)
      : !isNaN(apiMin) && apiMin >= 1
      ? (Math.min(45, apiMin) - 1) * 60 + Math.max(0, sysExtra - 1) * 60
      : 0;

  let guard = CLOCK_GUARD[uidStr];

  if (!guard || guard.phase !== phase) {
    const initAnchor =
      srvAnchorMs > 0
        ? srvAnchorMs
        : currentNowMs - Math.max(0, apiApproxSec - baseOffsetSec) * 1000;
    const initSec = baseOffsetSec + Math.max(0, Math.floor((currentNowMs - initAnchor) / 1000));
    guard = {
      phase,
      localAnchorMs: initAnchor,
      maxPlayedSec: initSec,
      lockedExact: srvAnchorMs > 0 && hasExactPeriod
    };
    CLOCK_GUARD[uidStr] = guard;
  } else if (srvAnchorMs > 0) {
    if (
      hasExactPeriod &&
      (!guard.lockedExact || Math.abs(guard.localAnchorMs - srvAnchorMs) > 2000)
    ) {
      guard.localAnchorMs = srvAnchorMs;
      guard.lockedExact = true;
      guard.maxPlayedSec =
        baseOffsetSec + Math.max(0, Math.floor((currentNowMs - srvAnchorMs) / 1000));
    } else if (!guard.lockedExact) {
      const srvSec =
        baseOffsetSec + Math.max(0, Math.floor((currentNowMs - srvAnchorMs) / 1000));
      const curGuardSec =
        baseOffsetSec + Math.max(0, Math.floor((currentNowMs - guard.localAnchorMs) / 1000));
      if (srvSec > curGuardSec + 4 || curGuardSec - srvSec > 240) {
        guard.localAnchorMs = srvAnchorMs;
      }
    }
  } else if (!guard.lockedExact) {
    const curGuardSec =
      baseOffsetSec + Math.max(0, Math.floor((currentNowMs - guard.localAnchorMs) / 1000));
    if (apiApproxSec - curGuardSec > 90) {
      guard.localAnchorMs = currentNowMs - Math.max(0, apiApproxSec - baseOffsetSec) * 1000;
    }
  }

  let playedSec =
    baseOffsetSec + Math.max(0, Math.floor((currentNowMs - guard.localAnchorMs) / 1000));
  if (
    !guard.lockedExact &&
    playedSec < guard.maxPlayedSec &&
    guard.maxPlayedSec - playedSec <= 180
  ) {
    playedSec = guard.maxPlayedSec;
  }
  if (playedSec > guard.maxPlayedSec) {
    guard.maxPlayedSec = playedSec;
  }

  if (phase === '1H') {
    if (playedSec > 45 * 60) {
      const extSec = Math.min(15 * 60, playedSec - 45 * 60);
      return { text: `45+${formatMMSS(extSec)}`, isStoppage: true };
    }
    return { text: formatMMSS(playedSec), isStoppage: false };
  }

  if (phase === '2H') {
    const safe2H = Math.max(45 * 60, playedSec);
    if (safe2H > 90 * 60) {
      const extSec = Math.min(20 * 60, safe2H - 90 * 60);
      return { text: `90+${formatMMSS(extSec)}`, isStoppage: true };
    }
    return { text: formatMMSS(safe2H), isStoppage: false };
  }

  const safeEt = Math.min(125 * 60, Math.max(90 * 60, playedSec));
  return { text: formatMMSS(safeEt), isStoppage: safeEt > 120 * 60 };
}

export default function LiveMatchClock({
  uidStr,
  lv
}: {
  uidStr: string;
  lv: any;
}) {
  const [tickMs, setTickMs] = useState<number>(() => Date.now());

  const sysObj = useMemo(() => {
    if (!lv?.events) return null;
    try {
      const arr = typeof lv.events === 'string' ? JSON.parse(lv.events) : lv.events;
      if (Array.isArray(arr)) {
        return arr.find((e: any) => e?.type === 'SystemTime') || null;
      }
    } catch {}
    return null;
  }, [lv?.events]);

  useEffect(() => {
    if (String(lv?.status || '').toUpperCase() === 'HT') return;
    const timer = setInterval(() => setTickMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [lv?.status]);

  const sw = computeStopwatch(uidStr, lv, sysObj, tickMs);

  return (
    <span
      className={`min-w-[23px] h-[22px] px-1 sm:px-1.5 rounded-full ${
        sw.isStoppage ? 'bg-rose-600 text-white animate-pulse' : 'bg-[#00985f] text-white'
      } text-[9px] sm:text-[10px] font-black inline-flex items-center justify-center leading-none whitespace-nowrap shadow-sm`}
    >
      {sw.text || '1'}
    </span>
  );
}