'use client';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { supabase } from '@/utils/supabase';
import {
  PORTAL_SESSION_EVENT,
  readPortalSession,
  isFrictionUser
} from '@/components/PortalAuthGate';
import { getMatchTimeMs, getUniqueMatchId, staticPlayersList } from '@/utils/themeEngine';
import {
  DEFAULT_SIREN_CONFIG,
  SIREN_REALTIME_CHANNEL,
  SirenStudioConfig,
  SirenTriggerType,
  fetchLatestSirenConfigFromCloud
} from '@/components/AdminSirenStudio';

export const ETML_SOUND_SYNC_EVENT = 'etml-goal-sound-sync';
export const ETML_TEST_SIREN_EVENT = 'etml-goal-siren-test';
export const ETML_LEADER_DETHRONED_EVENT = 'etml-leader-dethroned';

interface GoalAlertPayload {
  matchKey: string;
  title: string;
  matchLine: string;
  personalNote?: string;
  mood: 'SOLO_12' | 'JOY' | 'HOPE' | 'SAD' | 'LOST_LEAD' | 'NEUTRAL';
  audioUrl?: string;
}

const calcLivePts = (winnerCount: number): number => {
  if (winnerCount === 1) return 12;
  if (winnerCount === 2) return 6;
  if (winnerCount === 3) return 5;
  if (winnerCount === 4) return 4;
  if (winnerCount === 5) return 3;
  if (winnerCount === 6) return 2;
  if (winnerCount >= 7) return 1;
  return 0;
};

const formatTeamReadable = (raw: string): string => {
  const clean = String(raw || '').trim();
  if (!clean) return 'Takım';
  return clean
    .toLocaleLowerCase('tr-TR')
    .split(/\s+/)
    .map((w) => (w ? w[0].toLocaleUpperCase('tr-TR') + w.slice(1) : ''))
    .join(' ');
};

const buildSmartTargetSentence = (
  homeRaw: string,
  awayRaw: string,
  curH: number,
  curA: number,
  predH: number,
  predA: number
): string => {
  const needH = predH - curH;
  const needA = predA - curA;
  const homeName = formatTeamReadable(homeRaw);
  const awayName = formatTeamReadable(awayRaw);
  const predStr = `${predH}-${predA}`;

  if (needH > 0 && needA === 0) {
    return `${homeName} takımı ${needH} gol daha atarsa [${predStr}] tahminin tutacak.`;
  }
  if (needA > 0 && needH === 0) {
    return `${awayName} takımı ${needA} gol daha atarsa [${predStr}] tahminin tutacak.`;
  }
  if (needH > 0 && needA > 0) {
    return `${homeName} ${needH} gol ve ${awayName} ${needA} gol daha atarsa [${predStr}] tahminin tutacak.`;
  }
  return `Oynadığın [${predStr}] tahmini şu an geçerli.`;
};

const fillTemplate = (
  tpl: string,
  vars: { isim: string; skor: string; tahmin: string; puan: string; hedef_detay: string }
) =>
  String(tpl || '')
    .replace(/\{isim\}/gi, vars.isim)
    .replace(/\{skor\}/gi, vars.skor)
    .replace(/\{tahmin\}/gi, vars.tahmin)
    .replace(/\{puan\}/gi, vars.puan)
    .replace(/\{hedef_detay\}/gi, vars.hedef_detay);

export default function GlobalGoalSiren() {
  const pathname = usePathname();
  const [isOnderSession, setIsOnderSession] = useState<boolean>(false);
  const [navMountEl, setNavMountEl] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkOnder = () => {
      const s = readPortalSession();
      const ok = Boolean(
        s &&
          s.role === 'player' &&
          String(s.name || '')
            .toLocaleUpperCase('tr-TR')
            .replace(/İ/g, 'I')
            .replace(/Ö/g, 'O')
            .includes('ONDER ASLAN')
      );
      setIsOnderSession(ok);
    };
    checkOnder();
    window.addEventListener(PORTAL_SESSION_EVENT, checkOnder);
    window.addEventListener('storage', checkOnder);
    return () => {
      window.removeEventListener(PORTAL_SESSION_EVENT, checkOnder);
      window.removeEventListener('storage', checkOnder);
    };
  }, []);

  // Sitenin üst menüsünü (<nav>) bulup Önder Aslan özel LİGLER butonunu menünün içine yerleştirir
  useEffect(() => {
    if (typeof document === 'undefined' || !isOnderSession) {
      setNavMountEl(null);
      return;
    }
    const nav =
      document.querySelector('header nav') ||
      document.querySelector('nav');
    if (!nav) {
      setNavMountEl(null);
      return;
    }
    let slot = document.getElementById('etml-onder-private-ligler-slot');
    if (!slot) {
      slot = document.createElement('span');
      slot.id = 'etml-onder-private-ligler-slot';
      slot.className = 'inline-flex items-center shrink-0 ml-1';
      nav.appendChild(slot);
    } else if (!slot.isConnected) {
      nav.appendChild(slot);
    }
    setNavMountEl(slot);
  }, [isOnderSession, pathname]);
  const [activeAlert, setActiveAlert] = useState<GoalAlertPayload | null>(null);
  const [isShaking, setIsShaking] = useState<boolean>(false);

  const soundOnRef = useRef<boolean>(false);
  const configRef = useRef<SirenStudioConfig>(DEFAULT_SIREN_CONFIG);
  const playerNamesRef = useRef<Record<string, string>>({ ...staticPlayersList });
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const prevScoresRef = useRef<Record<string, string>>({});
  const matchMetaRef = useRef<
    Record<string, { home: string; away: string; kickoffMs: number; week: number; idx: number }>
  >({});
  const myPredsRef = useRef<Record<string, string>>({});
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadRemoteSirenConfig = async () => {
    const latest = await fetchLatestSirenConfigFromCloud();
    configRef.current = latest;
  };

  const scheduleAlertHide = (ms: number) => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setActiveAlert(null);
    }, ms);
  };

  const playCustomOrDefaultAudio = (customUrl?: string) => {
    if (!soundOnRef.current) return;
    try {
      const targetSrc = customUrl || '/sounds/goal.mp3';
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.onloadedmetadata = null;
      }
      const el = new Audio(targetSrc);
      el.preload = 'auto';
      el.muted = false;
      el.volume = 1.0;

      // MP3 10 saniyeden uzunsa görsel kutuyu ve çakarı da ses bitene kadar açık tut
      el.onloadedmetadata = () => {
        if (Number.isFinite(el.duration) && el.duration > 0) {
          const fullAudioMs = Math.ceil(el.duration * 1000) + 800;
          if (fullAudioMs > 13000) {
            scheduleAlertHide(fullAudioMs);
          }
        }
      };

      audioRef.current = el;
      el.play().catch(() => {});
    } catch {}
  };

  const fireFullPageSiren = (payload: GoalAlertPayload) => {
    const sess = readPortalSession();
    if (isFrictionUser(sess?.userId)) return;

    if (!soundOnRef.current && configRef.current.visualWhenMuted === false) {
      return;
    }

    scheduleAlertHide(13000);
    playCustomOrDefaultAudio(payload.audioUrl);

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([220, 80, 220]);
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
    }, 2200);
  };

  // Öncelik sırası: 1) Kişiye Özel Kural -> 2) HERKES (ALL) Kuralı -> 3) Genel Şablon
  const resolvePresentation = (
    trigger: SirenTriggerType,
    targetUserId: string,
    targetUserName: string,
    skor: string,
    tahmin: string,
    puan: string,
    hedefDetay: string,
    allowBroadcastOnly = false
  ) => {
    const cfg = configRef.current;
    const cleanUid = String(targetUserId).trim();

    const specificRule = cfg.playerRules.find(
      (r) =>
        r.trigger === trigger &&
        String(r.userId).trim() === cleanUid &&
        (!allowBroadcastOnly || r.broadcastAll)
    );

    const everyoneRule = !specificRule
      ? cfg.playerRules.find(
          (r) =>
            r.trigger === trigger &&
            String(r.userId).trim().toUpperCase() === 'ALL' &&
            (!allowBroadcastOnly || r.broadcastAll)
        )
      : null;

    const matchedRule = specificRule || everyoneRule || null;
    const base = matchedRule || cfg.moods[trigger];
    const vars = {
      isim: targetUserName || playerNamesRef.current[cleanUid] || 'Yarışmacı',
      skor,
      tahmin,
      puan,
      hedef_detay: hedefDetay
    };
    return {
      title: fillTemplate(base.title, vars),
      subtitle: fillTemplate(base.subtitle, vars),
      audioUrl: base.audioUrl || '/sounds/goal.mp3',
      matchedRule
    };
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    loadRemoteSirenConfig();
    const cfgInterval = setInterval(loadRemoteSirenConfig, 90000);

    supabase
      .from('players')
      .select('username, name')
      .then(({ data }) => {
        (data || []).forEach((p: any) => {
          if (p.username && p.name) {
            playerNamesRef.current[String(p.username).trim()] = String(p.name).trim();
          }
        });
      });

    const syncSoundPref = () => {
      soundOnRef.current = localStorage.getItem('etml_goal_sound_on') === '1';
    };
    syncSoundPref();

    // Bilgisayardan kural/MP3 kaydedildiği saniyede tablet ve telefon anında yeni ayarı çeker
    const syncCh = supabase
      .channel(`${SIREN_REALTIME_CHANNEL}-listener`)
      .on('broadcast', { event: 'config-saved' }, () => {
        loadRemoteSirenConfig();
      })
      .subscribe();

    const onTestTrigger = (ev: any) => {
      const sess = readPortalSession();
      const uid = String(sess?.userId || '').trim();
      const uname = sess?.name || 'ÖNDER ASLAN';
      const mood: SirenTriggerType = ev?.detail?.mood || 'HOPE';
      const sampleTarget = buildSmartTargetSentence('SASSUOLO', 'JUVENTUS', 1, 1, 1, 2);
      const pres = resolvePresentation(mood, uid, uname, '1-1', '1-2', '12', sampleTarget, false);
      const prevSound = soundOnRef.current;
      soundOnRef.current = true;
      fireFullPageSiren({
        matchKey: 'test',
        title: pres.title,
        matchLine: 'SASSUOLO 1 - 1 JUVENTUS',
        personalNote: pres.subtitle,
        mood,
        audioUrl: pres.audioUrl
      });
      soundOnRef.current = prevSound;
    };

    const onLeaderDethroned = (ev: any) => {
      const d = ev?.detail;
      if (!d?.userId) return;
      const sess = readPortalSession();
      const myUid = String(sess?.userId || '').trim();
      const isMe = Boolean(myUid && myUid === String(d.userId).trim());

      const pres = resolvePresentation(
        'LOST_LEAD',
        String(d.userId),
        String(d.userName || playerNamesRef.current[String(d.userId)] || d.userId),
        d.score || '',
        '-',
        '0',
        '',
        !isMe
      );

      if (isMe || pres.matchedRule?.broadcastAll) {
        fireFullPageSiren({
          matchKey: `lead-${Date.now()}`,
          title: pres.title,
          matchLine: d.scopeLabel || 'ZİRVE SIRALAMASI DEĞİŞTİ',
          personalNote: pres.subtitle,
          mood: 'LOST_LEAD',
          audioUrl: pres.audioUrl
        });
      }
    };

    window.addEventListener('storage', syncSoundPref);
    window.addEventListener(ETML_SOUND_SYNC_EVENT, syncSoundPref);
    window.addEventListener('etml-siren-config-updated', loadRemoteSirenConfig);
    window.addEventListener(ETML_TEST_SIREN_EVENT, onTestTrigger);
    window.addEventListener(ETML_LEADER_DETHRONED_EVENT, onLeaderDethroned);

    return () => {
      clearInterval(cfgInterval);
      supabase.removeChannel(syncCh);
      window.removeEventListener('storage', syncSoundPref);
      window.removeEventListener(ETML_SOUND_SYNC_EVENT, syncSoundPref);
      window.removeEventListener('etml-siren-config-updated', loadRemoteSirenConfig);
      window.removeEventListener(ETML_TEST_SIREN_EVENT, onTestTrigger);
      window.removeEventListener(ETML_LEADER_DETHRONED_EVENT, onLeaderDethroned);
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
          away: String(m.away_team || 'MİSAFİR TAKIM').toUpperCase(),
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
          myPredsRef.current[`${p.week_num}-${p.match_index}`] = String(p.predicted_score || '')
            .replace(/\s+/g, '')
            .replace(':', '-');
        });
      }
    };

    const handleRowChange = async (row: any) => {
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
      if (!validSt || row.home_score === '-' || row.away_score === '-' || row.home_score === null || row.away_score === null) {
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
        const sess = readPortalSession();
        const myUid = String(sess?.userId || '').trim();
        const myName = sess?.name || 'Yarışmacı';
        const scoreStr = `${nH}-${nA}`;

        let mood: GoalAlertPayload['mood'] = 'NEUTRAL';
        let title = 'CANLI GOL BİLDİRİMİ';
        let personalNote: string | undefined;
        let audioUrl = '/sounds/goal.mp3';

        let exactWinnerIds: string[] = [];
        let freshMyPred = meta ? myPredsRef.current[`${meta.week}-${meta.idx}`] : undefined;

        if (meta) {
          try {
            const { data: matchPredRows } = await supabase
              .from('player_predictions')
              .select('user_id, predicted_score')
              .eq('week_num', meta.week)
              .eq('match_index', meta.idx);

            if (matchPredRows && matchPredRows.length > 0) {
              matchPredRows.forEach((pr: any) => {
                const uid = String(pr.user_id || '').trim();
                if (!uid || uid === 'mankoman') return;
                const sc = String(pr.predicted_score || '')
                  .replace(/\s+/g, '')
                  .replace(':', '-');
                if (uid === myUid && sc) {
                  freshMyPred = sc;
                  myPredsRef.current[`${meta.week}-${meta.idx}`] = sc;
                }
                if (sc === scoreStr) {
                  exactWinnerIds.push(uid);
                }
              });
            }
          } catch {}
        }

        const livePts = calcLivePts(exactWinnerIds.length);
        const soloWinnerUid = exactWinnerIds.length === 1 ? exactWinnerIds[0] : '';
        const soloWinnerRealName = soloWinnerUid
          ? playerNamesRef.current[soloWinnerUid] || `Yarışmacı (${soloWinnerUid})`
          : '';

        // 1) Başka biri tek başına 12 puan yakaladıysa ve "Tüm sitede duyur" işaretliyse herkeste çal
        const broadcastSoloPres =
          soloWinnerUid && soloWinnerUid !== myUid && meta
            ? resolvePresentation(
                'SOLO_12',
                soloWinnerUid,
                soloWinnerRealName,
                scoreStr,
                scoreStr,
                '12',
                '',
                true
              )
            : null;

        if (broadcastSoloPres && broadcastSoloPres.matchedRule?.broadcastAll) {
          mood = 'SOLO_12';
          title = broadcastSoloPres.title;
          personalNote = broadcastSoloPres.subtitle;
          audioUrl = broadcastSoloPres.audioUrl;
        } else if (meta && myUid && freshMyPred && freshMyPred.includes('-')) {
          const [mpH, mpA] = freshMyPred.split('-').map(Number);
          if (!isNaN(mpH) && !isNaN(mpA)) {
            if (mpH === nH && mpA === nA) {
              const trig: SirenTriggerType = exactWinnerIds.length === 1 ? 'SOLO_12' : 'JOY';
              const ptsLabel = String(livePts || (trig === 'SOLO_12' ? 12 : 6));
              const pres = resolvePresentation(
                trig,
                myUid,
                myName,
                scoreStr,
                freshMyPred,
                ptsLabel,
                '',
                false
              );
              mood = trig;
              title = pres.title;
              personalNote = pres.subtitle;
              audioUrl = pres.audioUrl;
            } else if (nH > mpH || nA > mpA) {
              const pres = resolvePresentation(
                'SAD',
                myUid,
                myName,
                scoreStr,
                freshMyPred,
                '0',
                '',
                false
              );
              mood = 'SAD';
              title = pres.title;
              personalNote = pres.subtitle;
              audioUrl = pres.audioUrl;
            } else {
              const smartDetail = buildSmartTargetSentence(
                meta.home,
                meta.away,
                nH,
                nA,
                mpH,
                mpA
              );
              const pres = resolvePresentation(
                'HOPE',
                myUid,
                myName,
                scoreStr,
                freshMyPred,
                '0',
                smartDetail,
                false
              );
              mood = 'HOPE';
              title = pres.title;
              personalNote = pres.subtitle;
              audioUrl = pres.audioUrl;
            }
          }
        }

        fireFullPageSiren({
          matchKey: key,
          title,
          matchLine: `${meta?.home || 'CANLI MAÇ'} ${nH} - ${nA} ${meta?.away || ''}`,
          personalNote,
          mood,
          audioUrl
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

    const globalAutoTick = setInterval(async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (activeIds.length === 0) return;

      const nowMs = Date.now();
      const anyPlaying = activeIds.some((id) => {
        const kMs = matchMetaRef.current[String(id)]?.kickoffMs || 0;
        return kMs > 0 && nowMs >= kMs - 5 * 60 * 1000 && nowMs <= kMs + 5 * 60 * 60 * 1000;
      });
      if (!anyPlaying) return;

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
    {isOnderSession &&
        navMountEl &&
        createPortal(
          <Link
            href="/ligler"
            title="Yalnızca Önder Aslan görebilir"
            className={`px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-black uppercase tracking-wider border transition-all whitespace-nowrap ${
              pathname === '/ligler'
                ? 'bg-amber-500 text-slate-950 border-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.5)]'
                : 'bg-gradient-to-r from-amber-500/20 to-yellow-500/20 hover:from-amber-500 hover:to-yellow-500 text-amber-300 hover:text-slate-950 border-amber-400/60'
            }`}
          >
            🏆 LİGLER
          </Link>,
          navMountEl
        )}
      <style
        dangerouslySetInnerHTML={{
          __html: `
          @keyframes etmlFullPoliceStrobe {
            0%, 100% {
              box-shadow: inset 0 0 90px 26px rgba(225, 29, 72, 0.92), inset 0 0 190px 48px rgba(190, 18, 60, 0.5);
              border-color: rgba(251, 113, 133, 0.95);
            }
            50% {
              box-shadow: inset 0 0 85px 24px rgba(37, 99, 235, 0.88), inset 0 0 180px 45px rgba(29, 78, 216, 0.45);
              border-color: rgba(96, 165, 250, 0.95);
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
          <div className="fixed inset-0 z-[9990] pointer-events-none border-[6px] sm:border-[10px] etml-police-frame" />

          <div
            onClick={() => setActiveAlert(null)}
            className={`fixed top-16 left-1/2 -translate-x-1/2 z-[9995] w-[94%] max-w-lg cursor-pointer rounded-2xl border-2 px-5 py-4 text-center shadow-[0_20px_60px_rgba(0,0,0,0.95)] backdrop-blur-md transition-transform ${
              isShaking ? 'scale-105' : 'scale-100'
            } ${
              activeAlert.mood === 'SOLO_12'
                ? 'bg-gradient-to-r from-amber-950/95 via-yellow-950/95 to-emerald-950/95 border-amber-400 text-white'
                : activeAlert.mood === 'JOY'
                ? 'bg-gradient-to-r from-emerald-950/95 via-emerald-900/95 to-teal-950/95 border-emerald-400 text-white'
                : activeAlert.mood === 'LOST_LEAD'
                ? 'bg-gradient-to-r from-slate-950/95 via-rose-950/95 to-slate-950/95 border-amber-400 text-slate-100'
                : activeAlert.mood === 'SAD'
                ? 'bg-gradient-to-r from-rose-950/95 via-red-950/95 to-slate-950/95 border-rose-500 text-rose-100'
                : 'bg-gradient-to-r from-slate-950/95 via-blue-950/95 to-slate-950/95 border-sky-400 text-white'
            }`}
          >
            <div className="text-xs sm:text-sm font-black tracking-widest text-amber-300 uppercase">
              {activeAlert.title}
            </div>
            <div className="mt-2 text-sm sm:text-base font-black uppercase tracking-wider text-white bg-black/50 border border-white/15 rounded-xl py-1.5 px-3.5 inline-block tabular-nums">
              {activeAlert.matchLine}
            </div>
            {activeAlert.personalNote && (
              <div className="mt-2 text-xs sm:text-sm font-semibold leading-snug text-slate-100">
                {activeAlert.personalNote}
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}