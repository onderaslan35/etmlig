'use client';
import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { supabase } from '@/utils/supabase';
import { readPortalSession, isFrictionUser } from '@/components/PortalAuthGate';
import { getMatchTimeMs, getUniqueMatchId } from '@/utils/themeEngine';

export const ETML_SOUND_SYNC_EVENT = 'etml-goal-sound-sync';
export const ETML_TEST_SIREN_EVENT = 'etml-goal-siren-test';

interface GoalAlertPayload {
  matchKey: string;
  homeTeam: string;
  awayTeam: string;
  score: string;
  personalNote?: string;
  mood?: 'JOY' | 'HOPE' | 'SAD' | 'NEUTRAL';
}

export default function GlobalGoalSiren() {
  const pathname = usePathname();
  const [activeAlert, setActiveAlert] = useState<GoalAlertPayload | null>(null);
  const [isShaking, setIsShaking] = useState<boolean>(false);

  const soundOnRef = useRef<boolean>(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const prevScoresRef = useRef<Record<string, string>>({});
  const matchMetaRef = useRef<Record<string, { home: string; away: string; kickoffMs: number; week: number; idx: number }>>({});
  const myPredsRef = useRef<Record<string, string>>({});
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const playGlobalGoalAudio = () => {
    if (!soundOnRef.current) return;
    try {
      if (!audioRef.current) {
        audioRef.current = new Audio('/sounds/goal.mp3');
        audioRef.current.preload = 'auto';
      }
      const el = audioRef.current;
      el.muted = false;
      el.volume = 1.0;
      el.currentTime = 0;
      const p = el.play();
      if (p !== undefined) {
        p.catch(() => {
          const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
          if (!AudioCtx) return;
          const ctx = new AudioCtx();
          const t0 = ctx.currentTime;
          [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(freq, t0 + i * 0.13);
            g.gain.setValueAtTime(0.2, t0 + i * 0.13);
            g.gain.exponentialRampToValueAtTime(0.001, t0 + i * 0.13 + 0.32);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(t0 + i * 0.13);
            osc.stop(t0 + i * 0.13 + 0.34);
          });
        });
      }
    } catch {}
  };

  const fireFullPageSiren = (payload: GoalAlertPayload) => {
    const sess = readPortalSession();
    if (isFrictionUser(sess?.userId)) return;

    playGlobalGoalAudio();

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([220, 90, 220, 90, 350]);
      } catch {}
    }

    setActiveAlert(payload);
    setIsShaking(true);

    if (typeof document !== 'undefined') {
      document.documentElement.classList.add('etml-global-goal-shake');
    }

    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = setTimeout(() => {
      setIsShaking(false);
      if (typeof document !== 'undefined') {
        document.documentElement.classList.remove('etml-global-goal-shake');
      }
    }, 2400);

    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setActiveAlert(null);
    }, 10000);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    audioRef.current = new Audio('/sounds/goal.mp3');
    audioRef.current.preload = 'auto';

    const syncSoundPref = () => {
      soundOnRef.current = localStorage.getItem('etml_goal_sound_on') === '1';
    };
    syncSoundPref();

    const unlockOnce = () => {
      if (!soundOnRef.current || !audioRef.current) return;
      const el = audioRef.current;
      el.muted = true;
      el.play()
        .then(() => {
          el.pause();
          el.currentTime = 0;
          el.muted = false;
        })
        .catch(() => {});
    };

    const onTestTrigger = () => {
      fireFullPageSiren({
        matchKey: 'test',
        homeTeam: 'GÖZTEPE',
        awayTeam: 'RAKİP TAKIM',
        score: '2 - 0',
        personalNote: '🔊 Global Polis Sireni & Sarsıntı Testi Başarılı!',
        mood: 'JOY'
      });
    };

    window.addEventListener('pointerdown', unlockOnce, { once: true });
    window.addEventListener('storage', syncSoundPref);
    window.addEventListener(ETML_SOUND_SYNC_EVENT, syncSoundPref);
    window.addEventListener(ETML_TEST_SIREN_EVENT, onTestTrigger);

    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('storage', syncSoundPref);
      window.removeEventListener(ETML_SOUND_SYNC_EVENT, syncSoundPref);
      window.removeEventListener(ETML_TEST_SIREN_EVENT, onTestTrigger);
    };
  }, []);

  useEffect(() => {
    let activeIds: number[] = [];

    const loadContext = async () => {
      const { data: bulten } = await supabase
        .from('matches_bulletin')
        .select('week_num, match_index, match_date, match_time, home_team, away_team')
        .gte('week_num', 41)
        .limit(300);

      const nowMs = Date.now();
      const candidateWeeks = new Set<number>();
      const ids: number[] = [];

      (bulten || []).forEach((m: any) => {
        const uid = getUniqueMatchId(Number(m.week_num), Number(m.match_index));
        const kMs = getMatchTimeMs(String(m.match_date || ''), String(m.match_time || ''));
        matchMetaRef.current[String(uid)] = {
          home: String(m.home_team || 'EV SAHİBİ').toUpperCase(),
          away: String(m.away_team || 'DEPLASMAN').toUpperCase(),
          kickoffMs: kMs,
          week: Number(m.week_num),
          idx: Number(m.match_index)
        };
        prevScoresRef.current[String(uid)] = '0-0';

        if (kMs > 0 && nowMs >= kMs - 6 * 60 * 60 * 1000 && nowMs <= kMs + 12 * 60 * 60 * 1000) {
          ids.push(uid);
          candidateWeeks.add(Number(m.week_num));
        }
      });

      activeIds = ids;

      if (ids.length > 0) {
        const { data: lv } = await supabase
          .from('live_matches')
          .select('id, home_score, away_score, status')
          .in('id', ids);

        (lv || []).forEach((r: any) => {
          const k = String(r.id);
          if (r.home_score !== '-' && r.away_score !== '-' && r.home_score !== null && r.away_score !== null) {
            prevScoresRef.current[k] = `${r.home_score}-${r.away_score}`;
          }
        });
      }

      const sess = readPortalSession();
      if (sess?.role === 'player' && sess.userId && candidateWeeks.size > 0) {
        const { data: preds } = await supabase
          .from('player_predictions')
          .select('week_num, match_index, predicted_score')
          .eq('user_id', String(sess.userId).trim())
          .in('week_num', Array.from(candidateWeeks));

        (preds || []).forEach((p: any) => {
          myPredsRef.current[`${p.week_num}-${p.match_index}`] = String(p.predicted_score || '').trim();
        });
      }
    };

    const handleRowChange = (row: any) => {
      if (!row || row.id === undefined) return;
      const key = String(row.id);
      const meta = matchMetaRef.current[key];

      if (row.status === 'NOT_STARTED') {
        prevScoresRef.current[key] = '0-0';
        return;
      }

      const validSt = ['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'WAITING_APPROVAL', 'FINISHED', 'FT'].includes(
        String(row.status || '')
      );
      if (!validSt) return;
      if (row.home_score === '-' || row.away_score === '-' || row.home_score === null || row.away_score === null) {
        return;
      }

      const nH = parseInt(String(row.home_score), 10);
      const nA = parseInt(String(row.away_score), 10);
      if (isNaN(nH) || isNaN(nA)) return;

      const prevRaw = prevScoresRef.current[key] || '0-0';
      const [pH, pA] = prevRaw.split('-').map((x) => parseInt(x, 10) || 0);
      prevScoresRef.current[key] = `${nH}-${nA}`;

      const isRecent = !meta?.kickoffMs || Date.now() <= meta.kickoffMs + 6 * 60 * 60 * 1000;
      if (nH + nA > pH + pA && isRecent) {
        let personalNote: string | undefined;
        let mood: 'JOY' | 'HOPE' | 'SAD' | 'NEUTRAL' = 'NEUTRAL';

        if (meta) {
          const myPred = myPredsRef.current[`${meta.week}-${meta.idx}`];
          if (myPred && myPred.includes('-')) {
            const [mpH, mpA] = myPred.split('-').map(Number);
            if (!isNaN(mpH) && !isNaN(mpA)) {
              if (mpH === nH && mpA === nA) {
                mood = 'JOY';
                personalNote = `🎯 Oynadığın [${myPred}] skoru şu an TAM İSABET!`;
              } else if (nH > mpH || nA > mpA) {
                mood = 'SAD';
                personalNote = `💔 Oynadığın [${myPred}] tahmini maalesef yandı.`;
              } else {
                mood = 'HOPE';
                personalNote = `⏳ Oynadığın [${myPred}] tahmini için umut sürüyor!`;
              }
            }
          }
        }

        fireFullPageSiren({
          matchKey: key,
          homeTeam: meta?.home || 'CANLI MAÇ',
          awayTeam: meta?.away || '',
          score: `${nH} - ${nA}`,
          personalNote,
          mood
        });
      }
    };

    loadContext();

    const ch = supabase
      .channel('etml-global-siren-everywhere')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_matches' }, (payload: any) => {
        if (payload?.new) handleRowChange(payload.new);
      })
      .subscribe();

    // Puan ve Arşiv gibi diğer sayfalardayken Otonom Radarı da 60 sn'de bir canlı tutar
    const globalAutoTick = setInterval(async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (activeIds.length === 0) return;

      const nowMs = Date.now();
      const anyPlaying = activeIds.some((id) => {
        const kMs = matchMetaRef.current[String(id)]?.kickoffMs || 0;
        return kMs > 0 && nowMs >= kMs - 5 * 60 * 1000 && nowMs <= kMs + 5 * 60 * 60 * 1000;
      });
      if (!anyPlaying) return;

      // Ana sayfada değilsek sunucu otonom radarını dürt (52 sn sunucu kilidi çakışmayı önler)
      if (pathname !== '/' && pathname !== '/canli') {
        fetch('/api/canli-skor', { cache: 'no-store' }).catch(() => {});
      }

      const { data } = await supabase
        .from('live_matches')
        .select('id, home_score, away_score, status')
        .in('id', activeIds);
      (data || []).forEach((r: any) => handleRowChange(r));
    }, 45000);

    return () => {
      clearInterval(globalAutoTick);
      supabase.removeChannel(ch);
    };
  }, [pathname]);

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
          @keyframes etmlFullPoliceStrobe {
            0%, 100% {
              box-shadow: inset 0 0 85px 24px rgba(37, 99, 235, 0.88), inset 0 0 180px 45px rgba(29, 78, 216, 0.45);
              border-color: rgba(96, 165, 250, 0.95);
            }
            50% {
              box-shadow: inset 0 0 95px 28px rgba(225, 29, 72, 0.92), inset 0 0 190px 50px rgba(190, 18, 60, 0.5);
              border-color: rgba(251, 113, 133, 0.95);
            }
          }
          @keyframes etmlViewportShake {
            0%, 100% { transform: translate3d(0, 0, 0); }
            10%, 30%, 50%, 70%, 90% { transform: translate3d(-5px, 3px, 0); }
            20%, 40%, 60%, 80% { transform: translate3d(5px, -3px, 0); }
          }
          html.etml-global-goal-shake body {
            animation: etmlViewportShake 0.42s cubic-bezier(.36,.07,.19,.97) 5;
          }
          .etml-police-frame {
            animation: etmlFullPoliceStrobe 0.28s ease-in-out infinite;
          }
        `
        }}
      />

      {activeAlert && (
        <>
          {/* TÜM EKRAN KENARLARINDA ÇAKAN POLİS SİRENİ ÇERÇEVESİ */}
          <div className="fixed inset-0 z-[9990] pointer-events-none border-[6px] sm:border-[10px] etml-police-frame" />

          {/* PUAN VE ARŞİV DAHİL TÜM DİĞER SAYFALARDA ÜSTTEN İNEN CANLI GOL AFİŞİ */}
          {pathname !== '/' && (
            <div
              onClick={() => setActiveAlert(null)}
              className={`fixed top-4 left-1/2 -translate-x-1/2 z-[9995] w-[94%] max-w-lg cursor-pointer rounded-2xl border-2 px-4 py-3.5 text-center shadow-[0_20px_60px_rgba(0,0,0,0.92)] backdrop-blur-md transition-transform ${
                isShaking ? 'scale-105' : 'scale-100'
              } ${
                activeAlert.mood === 'JOY'
                  ? 'bg-gradient-to-r from-emerald-950/95 via-emerald-900/95 to-teal-950/95 border-emerald-300 text-white'
                  : activeAlert.mood === 'SAD'
                  ? 'bg-gradient-to-r from-rose-950/95 via-red-950/95 to-slate-950/95 border-rose-400 text-rose-100'
                  : 'bg-gradient-to-r from-blue-950/95 via-slate-900/95 to-rose-950/95 border-sky-400 text-white'
              }`}
            >
              <div className="text-[10px] sm:text-xs font-black tracking-[0.25em] text-amber-300 uppercase">
                🚨 CANLI GOL ALARMI 🚨
              </div>
              <div className="mt-1 text-sm sm:text-base font-black uppercase tracking-wider text-white">
                {activeAlert.homeTeam}{' '}
                <span className="px-2 py-0.5 mx-1 rounded-lg bg-black/60 border border-white/25 text-amber-300">
                  {activeAlert.score}
                </span>{' '}
                {activeAlert.awayTeam}
              </div>
              {activeAlert.personalNote && (
                <div className="mt-1 text-[11px] sm:text-xs font-bold opacity-95">
                  {activeAlert.personalNote}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}