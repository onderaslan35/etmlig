'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/utils/supabase';
import { getClubLogoUrl } from '@/components/FavoriteTeamSelector';
import { getUniqueMatchId } from '@/utils/themeEngine';

export interface ReactionBulletinMatch {
  id: number;
  week_num: number;
  category: string;
  date: string;
  time: string;
  homeTeam: string;
  awayTeam: string;
}

interface OnderReactionStudioProps {
  session: any;
  bulletinMatches: ReactionBulletinMatch[];
  accountsMap: Record<string, { name: string; favTeam: string }>;
  excludedIds?: Set<string>;
  predictionsMap: Record<string, string>;
  liveMap: Record<string, any>;
  ui: any;
  isLight: boolean;
  showControls?: boolean;
}

type ReactionMood = 'SNICKER_DOG' | 'SHOCK_TURTLE';
type TargetScope = 'ONLY_ME' | 'ALL' | 'CUSTOM';

interface CustomMoodTexts {
  badge: string;
  headline: string;
  subline: string;
  bubble: string;
}

interface ReactionBurstMeta {
  burstId: string;
  createdAtMs: number;
  mood: ReactionMood;
  badge: string;
  headline: string;
  subline: string;
  bubble: string;
  footerNote: string;
  targetScope: TargetScope;
  targetUserIds: string[];
}

// id = 0 satırında tutulan ~300 baytlık ultra hafif meta paket (İçinde ASLA Base64 MP3/Görsel bulunmaz!)
interface PersistedStudioMetaV3 {
  type: 'OnderReactionMetaV3';
  updatedAtMs: number;
  mediaVersion: number;
  hasDogImg: boolean;
  hasTurtleImg: boolean;
  hasDogAudio: boolean;
  hasTurtleAudio: boolean;
  dogAudioDur: number;
  turtleAudioDur: number;
  autoLateGoalEnabled: boolean;
  soundEnabled: boolean;
  targetScope: TargetScope;
  targetUserIds: string[];
  dogTexts: CustomMoodTexts;
  turtleTexts: CustomMoodTexts;
  lastBurst?: ReactionBurstMeta | null;
}

// id = 1 satırında tutulan ve yalnızca hedef yarışmacıda kart açılacağı an 1 kez çekilip önbelleğe alınan medya kasası
interface PersistedMediaVaultV3 {
  type: 'OnderReactionMediaV3';
  mediaVersion: number;
  dogImg?: string;
  turtleImg?: string;
  dogAudio?: string;
  turtleAudio?: string;
}

interface ActiveReactionPopup {
  mood: ReactionMood;
  badge: string;
  headline: string;
  subline: string;
  bubble: string;
  footerNote: string;
  imgOverride?: string;
  audioOverride?: string;
}

interface TrimmerState {
  fileName: string;
  buffer: AudioBuffer;
  totalSec: number;
  startSec: number;
  endSec: number;
  isPlayingPreview: boolean;
}

const STUDIO_META_ROW_ID = 0; // ~300 Byte hafif ayar & tetik satırı
const STUDIO_MEDIA_ROW_ID = 1; // Sadece gerektiğinde 1 kez çekilen MP3/Görsel kasası
const BROADCAST_CHANNEL_NAME = 'etml-onder-reactions-live-v3';

const LOCAL_META_KEY = 'etml_onder_reaction_meta_v3';
const LOCAL_MEDIA_VAULT_KEY = 'etml_onder_media_vault_v3';
const SESSION_LAST_CHECK_KEY = 'etml_onder_meta_poll_ts_v3';

const META_POLL_COOLDOWN_MS = 30 * 60_000; // Normal yarışmacılarda F5 başına sorguyu önleyen 30 dk koruma
const MAX_CLIP_DURATION_SEC = 12;

const DEFAULT_DOG_TEXTS: CustomMoodTexts = {
  badge: '90+ • SON DAKİKA KEYFİ',
  headline: '',
  subline: '',
  bubble: 'Kıs kıs kıs... 🤭'
};

const DEFAULT_TURTLE_TEXTS: CustomMoodTexts = {
  badge: '90+ • UZATMA ŞOKU !!',
  headline: '',
  subline: '',
  bubble: '!!'
};

let SHARED_AUDIO_CTX: AudioContext | null = null;

function getOrCreateSharedAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!SHARED_AUDIO_CTX) {
    SHARED_AUDIO_CTX = new AudioCtx();
  }
  return SHARED_AUDIO_CTX;
}

function isTurkeyNightSleepWindow(): boolean {
  const trNow = new Date(Date.now() + 3 * 3600_000);
  const h = trNow.getUTCHours();
  const m = trNow.getUTCMinutes();
  return h >= 2 && (h < 12 || (h === 12 && m < 59));
}

function formatSecLabel(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  if (mins > 0) {
    return `${mins}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
  }
  return `${rem.toFixed(1)} sn`;
}

function normCheck(raw?: string | null): string {
  return String(raw || '')
    .replace(/(🏆|🇹🇷|\*)+/g, '')
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/Ö/g, 'O')
    .replace(/Ü/g, 'U')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ç/g, 'C')
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatContestantLabel(raw: string): string {
  const clean = String(raw || '')
    .replace(/(🏆|🇹🇷|\*)+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  return clean
    .toLocaleLowerCase('tr-TR')
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1))
    .join(' ');
}

function processPickedImageFile(file: File, autoCropShorts: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const W = img.naturalWidth || img.width;
        const H = img.naturalHeight || img.height;

        let sx = 0;
        let sy = 0;
        let sw = W;
        let sh = H;

        if (autoCropShorts && W > H * 1.35) {
          sx = Math.round(W * 0.398);
          sy = Math.round(H * 0.132);
          sw = Math.round(W * 0.258);
          sh = Math.round(H * 0.795);
        }

        const maxOutH = 360;
        const scale = sh > maxOutH ? maxOutH / sh : 1;
        const outW = Math.max(1, Math.round(sw * scale));
        const outH = Math.max(1, Math.round(sh * scale));

        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas hatası'));
          return;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => reject(new Error('Görsel okunamadı'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Dosya okunamadı'));
    reader.readAsDataURL(file);
  });
}

// Kota Dostu 12kHz Mono WAV Kesici (Hem iOS/Android %100 uyumlu hem %25 daha düşük boyutlu)
async function sliceAudioBufferToDataUrl(
  sourceBuffer: AudioBuffer,
  startSec: number,
  endSec: number
): Promise<{ dataUrl: string; durationSec: number }> {
  const s = Math.max(0, Math.min(sourceBuffer.duration - 0.2, startSec));
  const e = Math.max(
    s + 0.3,
    Math.min(sourceBuffer.duration, s + MAX_CLIP_DURATION_SEC, endSec)
  );
  const clipDur = e - s;
  const targetRate = 12000;
  const frameCount = Math.max(1, Math.ceil(clipDur * targetRate));

  const OfflineCtx =
    (window as any).OfflineAudioContext || (window as any).webkitOfflineAudioContext;
  let monoData: Float32Array;

  if (OfflineCtx) {
    const offline = new OfflineCtx(1, frameCount, targetRate);
    const src = offline.createBufferSource();
    src.buffer = sourceBuffer;
    src.connect(offline.destination);
    src.start(0, s, clipDur);
    const rendered: AudioBuffer = await offline.startRendering();
    monoData = new Float32Array(rendered.getChannelData(0));
  } else {
    monoData = new Float32Array(frameCount);
    const ch0 = sourceBuffer.getChannelData(0);
    const ch1 = sourceBuffer.numberOfChannels > 1 ? sourceBuffer.getChannelData(1) : null;
    const ratio = sourceBuffer.sampleRate / targetRate;
    const startSample = Math.floor(s * sourceBuffer.sampleRate);
    for (let i = 0; i < frameCount; i++) {
      const idx = Math.min(ch0.length - 1, Math.floor(startSample + i * ratio));
      monoData[i] = ch1 ? (ch0[idx] + ch1[idx]) * 0.5 : ch0[idx];
    }
  }

  let peak = 0;
  for (let i = 0; i < monoData.length; i++) {
    const a = Math.abs(monoData[i]);
    if (a > peak) peak = a;
  }
  const gain = peak > 0.02 && peak < 0.85 ? Math.min(2.4, 0.92 / peak) : 1;
  const fadeSamples = Math.min(Math.floor(targetRate * 0.02), Math.floor(monoData.length / 6));

  const wavByteLen = 44 + monoData.length * 2;
  const wavBuf = new ArrayBuffer(wavByteLen);
  const view = new DataView(wavBuf);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + monoData.length * 2, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, monoData.length * 2, true);

  let offset = 44;
  for (let i = 0; i < monoData.length; i++) {
    let env = 1;
    if (fadeSamples > 0) {
      if (i < fadeSamples) env = i / fadeSamples;
      else if (i > monoData.length - fadeSamples) env = (monoData.length - i) / fadeSamples;
    }
    const clamped = Math.max(-1, Math.min(1, monoData[i] * gain * env));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(wavBuf);
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    for (let j = 0; j < sub.length; j++) {
      binary += String.fromCharCode(sub[j]);
    }
  }

  return {
    dataUrl: `data:audio/wav;base64,${btoa(binary)}`,
    durationSec: Number(clipDur.toFixed(1))
  };
}

function playComicReactionTone(mood: ReactionMood) {
  try {
    const ctx = getOrCreateSharedAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const t0 = ctx.currentTime;

    if (mood === 'SNICKER_DOG') {
      [587.33, 659.25, 783.99, 880, 1046.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t0 + idx * 0.085);
        gain.gain.setValueAtTime(0.14, t0 + idx * 0.085);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + idx * 0.085 + 0.075);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0 + idx * 0.085);
        osc.stop(t0 + idx * 0.085 + 0.08);
      });
    } else {
      [440, 415.3, 392, 349.23].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        const start = t0 + idx * 0.18;
        const dur = idx === 3 ? 0.45 : 0.15;
        osc.frequency.setValueAtTime(freq, start);
        if (idx === 3) {
          osc.frequency.linearRampToValueAtTime(293.66, start + dur);
        }
        gain.gain.setValueAtTime(0.11, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    }
  } catch {}
}

function isUserTargeted(
  uid: string,
  scope: TargetScope,
  targetIds: string[]
): boolean {
  if (!uid) return false;
  if (scope === 'ONLY_ME') return uid === '262728';
  if (scope === 'ALL') return true;
  return Array.isArray(targetIds) && targetIds.includes(uid);
}

export default function OnderReactionStudio({
  session,
  bulletinMatches,
  accountsMap,
  excludedIds,
  predictionsMap,
  liveMap,
  ui,
  isLight,
  showControls = true
}: OnderReactionStudioProps) {
  const currentUserId = useMemo(() => {
    if (!session || session.role !== 'player' || !session.userId) return '';
    return String(session.userId).trim();
  }, [session]);

  const isStrictlyOnder = useMemo(() => {
    if (!session || session.role !== 'player') return false;
    const nm = normCheck(session.name);
    return currentUserId === '262728' || nm.includes('ONDER ASLAN');
  }, [session, currentUserId]);

  const [isPanelOpen, setIsPanelOpen] = useState<boolean>(false);
  const [autoCropShorts, setAutoCropShorts] = useState<boolean>(true);
  const [contestantSearch, setContestantSearch] = useState<string>('');
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [isSavingOrSending, setIsSavingOrSending] = useState<boolean>(false);

  const [targetScope, setTargetScope] = useState<TargetScope>('ONLY_ME');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [autoLateGoalEnabled, setAutoLateGoalEnabled] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const [dogTexts, setDogTexts] = useState<CustomMoodTexts>(DEFAULT_DOG_TEXTS);
  const [turtleTexts, setTurtleTexts] = useState<CustomMoodTexts>(DEFAULT_TURTLE_TEXTS);
  const [footerCustomNote, setFooterCustomNote] = useState<string>('');

  const [dogImgSrc, setDogImgSrc] = useState<string>('/reactions/kopek.jpg');
  const [turtleImgSrc, setTurtleImgSrc] = useState<string>('/reactions/kaplumbaga.jpg');
  const [dogImgMissing, setDogImgMissing] = useState<boolean>(false);
  const [turtleImgMissing, setTurtleImgMissing] = useState<boolean>(false);

  const [dogAudioUrl, setDogAudioUrl] = useState<string>('');
  const [dogAudioDur, setDogAudioDur] = useState<number>(0);
  const [turtleAudioUrl, setTurtleAudioUrl] = useState<string>('');
  const [turtleAudioDur, setTurtleAudioDur] = useState<number>(0);

  const [dogTrimmer, setDogTrimmer] = useState<TrimmerState | null>(null);
  const [turtleTrimmer, setTurtleTrimmer] = useState<TrimmerState | null>(null);

  const [activePopup, setActivePopup] = useState<ActiveReactionPopup | null>(null);
  const [audioBlockedTapNeeded, setAudioBlockedTapNeeded] = useState<boolean>(false);

  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const channelRef = useRef<any>(null);
  const prevScoresWatchRef = useRef<Record<string, string>>({});
  const watchSeededRef = useRef<boolean>(false);
  const hydratedMetaTsRef = useRef<number>(0);

  // Medya Kalkanı Referansları (Değişmeyen MP3/Görsel sunucuya tekrar yazılmaz ve tekrar indirilmez)
  const remoteMediaVersionRef = useRef<number>(0);
  const mediaDirtyRef = useRef<boolean>(false);
  const mediaVaultMemRef = useRef<PersistedMediaVaultV3 | null>(null);
  const mediaFetchInFlightRef = useRef<Promise<PersistedMediaVaultV3 | null> | null>(null);

  const activeHtmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeBufferSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const trimmerPreviewSourceRef = useRef<AudioBufferSourceNode | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unlock = () => {
      const ctx = getOrCreateSharedAudioCtx();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const stopAllPlayingSounds = useCallback(() => {
    if (trimmerPreviewSourceRef.current) {
      try {
        trimmerPreviewSourceRef.current.stop();
      } catch {}
      trimmerPreviewSourceRef.current = null;
    }
    if (activeBufferSourceRef.current) {
      try {
        activeBufferSourceRef.current.stop();
      } catch {}
      activeBufferSourceRef.current = null;
    }
    if (activeHtmlAudioRef.current) {
      try {
        activeHtmlAudioRef.current.pause();
        activeHtmlAudioRef.current.currentTime = 0;
      } catch {}
      activeHtmlAudioRef.current = null;
    }
    setDogTrimmer((p) => (p ? { ...p, isPlayingPreview: false } : null));
    setTurtleTrimmer((p) => (p ? { ...p, isPlayingPreview: false } : null));
  }, []);

  const hydrateStateFromVault = useCallback((vault: PersistedMediaVaultV3) => {
    mediaVaultMemRef.current = vault;
    if (vault.dogImg) {
      setDogImgSrc(vault.dogImg);
      setDogImgMissing(false);
    }
    if (vault.turtleImg) {
      setTurtleImgSrc(vault.turtleImg);
      setTurtleImgMissing(false);
    }
    setDogAudioUrl(vault.dogAudio || '');
    setTurtleAudioUrl(vault.turtleAudio || '');
  }, []);

  // KOTA KORUMALI TEMBEL (LAZY) MEDYA YÜKLEYİCİ:
  // Yalnızca ekranda gerçekten tepki gösterileceği an (veya Önder stüdyoyu açtığında) çalışır.
  // Aynı mediaVersion tarayıcıda varsa Supabase'e 0 sorgu atar!
  const ensureMediaVaultLoaded = useCallback(
    async (requiredVersion: number): Promise<PersistedMediaVaultV3 | null> => {
      if (!requiredVersion || requiredVersion <= 0) {
        return mediaVaultMemRef.current;
      }

      if (
        mediaVaultMemRef.current &&
        mediaVaultMemRef.current.mediaVersion === requiredVersion
      ) {
        return mediaVaultMemRef.current;
      }

      try {
        const rawCached = localStorage.getItem(LOCAL_MEDIA_VAULT_KEY);
        if (rawCached) {
          const parsed = JSON.parse(rawCached) as PersistedMediaVaultV3;
          if (
            parsed?.type === 'OnderReactionMediaV3' &&
            parsed.mediaVersion === requiredVersion
          ) {
            hydrateStateFromVault(parsed);
            return parsed;
          }
        }
      } catch {}

      if (mediaFetchInFlightRef.current) {
        return mediaFetchInFlightRef.current;
      }

      const fetchPromise = (async () => {
        try {
          const { data } = await supabase
            .from('live_matches')
            .select('id, events')
            .eq('id', STUDIO_MEDIA_ROW_ID)
            .maybeSingle();

          if (!data?.events) return null;
          const parsed =
            typeof data.events === 'string' ? JSON.parse(data.events) : data.events;

          if (parsed?.type === 'OnderReactionMediaV3') {
            hydrateStateFromVault(parsed);
            try {
              localStorage.setItem(LOCAL_MEDIA_VAULT_KEY, JSON.stringify(parsed));
            } catch {}
            return parsed as PersistedMediaVaultV3;
          }
          return null;
        } catch {
          return null;
        } finally {
          mediaFetchInFlightRef.current = null;
        }
      })();

      mediaFetchInFlightRef.current = fetchPromise;
      return fetchPromise;
    },
    [hydrateStateFromVault]
  );

  // Önder Aslan paneli açtığında mevcut kayıtlı MP3/Görseli önizleme için bir kez önbellekten/kasadan yükle
  useEffect(() => {
    if (!isStrictlyOnder || !isPanelOpen) return;
    if (remoteMediaVersionRef.current > 0 && !mediaDirtyRef.current) {
      void ensureMediaVaultLoaded(remoteMediaVersionRef.current);
    }
  }, [isStrictlyOnder, isPanelOpen, ensureMediaVaultLoaded]);

  const playCustomOrFallbackAudio = useCallback(
    async (audioDataUrl: string | undefined, mood: ReactionMood) => {
      stopAllPlayingSounds();
      setAudioBlockedTapNeeded(false);

      if (!audioDataUrl) {
        playComicReactionTone(mood);
        return;
      }

      try {
        const ctx = getOrCreateSharedAudioCtx();
        if (ctx) {
          if (ctx.state === 'suspended') {
            await ctx.resume().catch(() => {});
          }
          if (ctx.state === 'running') {
            const res = await fetch(audioDataUrl);
            const arr = await res.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arr.slice(0));
            const src = ctx.createBufferSource();
            src.buffer = decoded;
            src.connect(ctx.destination);
            activeBufferSourceRef.current = src;
            src.onended = () => {
              if (activeBufferSourceRef.current === src) {
                activeBufferSourceRef.current = null;
              }
            };
            src.start(0);
            return;
          }
        }
      } catch {}

      try {
        const el = new Audio(audioDataUrl);
        el.volume = 1.0;
        activeHtmlAudioRef.current = el;
        const p = el.play();
        if (p !== undefined) {
          p.catch(() => {
            setAudioBlockedTapNeeded(true);
          });
        }
      } catch {
        setAudioBlockedTapNeeded(true);
      }
    },
    [stopAllPlayingSounds]
  );

  const sortedContestants = useMemo(() => {
    return Object.keys(accountsMap || {})
      .filter((uid) => {
        if (!uid || uid.toLowerCase() === 'mankoman') return false;
        if (excludedIds && excludedIds.has(uid)) return false;
        return true;
      })
      .map((uid) => ({
        uid,
        name: formatContestantLabel(accountsMap[uid]?.name || uid),
        rawName: accountsMap[uid]?.name || uid,
        favTeam: accountsMap[uid]?.favTeam || ''
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  }, [accountsMap, excludedIds]);

  const filteredContestants = useMemo(() => {
    const q = normCheck(contestantSearch);
    if (!q) return sortedContestants;
    return sortedContestants.filter(
      (c) => normCheck(c.rawName).includes(q) || c.uid.includes(q)
    );
  }, [sortedContestants, contestantSearch]);

  const closeActivePopup = useCallback(() => {
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    stopAllPlayingSounds();
    setAudioBlockedTapNeeded(false);
    setActivePopup(null);
  }, [stopAllPlayingSounds]);

  const showReactionPopup = useCallback(
    (popup: ActiveReactionPopup, playSoundNow: boolean, holdMs = 8500) => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
      setActivePopup(popup);
      if (playSoundNow) {
        void playCustomOrFallbackAudio(popup.audioOverride, popup.mood);
      } else {
        stopAllPlayingSounds();
        setAudioBlockedTapNeeded(false);
      }
      dismissTimerRef.current = setTimeout(() => {
        stopAllPlayingSounds();
        setActivePopup(null);
      }, holdMs);
    },
    [playCustomOrFallbackAudio, stopAllPlayingSounds]
  );

  // ~300 Baytlık hafif Meta paketini işler; hedef olmayan yarışmacılarda medya kasasına (id=1) HİÇ dokunmaz!
  const applyIncomingMetaPacket = useCallback(
    async (pkt: PersistedStudioMetaV3, fromLiveBroadcast = false) => {
      if (!pkt || pkt.type !== 'OnderReactionMetaV3') return;

      if (pkt.updatedAtMs >= hydratedMetaTsRef.current) {
        hydratedMetaTsRef.current = pkt.updatedAtMs;
        remoteMediaVersionRef.current = Number(pkt.mediaVersion || 0);
        setAutoLateGoalEnabled(Boolean(pkt.autoLateGoalEnabled));
        setSoundEnabled(pkt.soundEnabled !== false);
        setTargetScope(pkt.targetScope || 'ONLY_ME');
        setSelectedUserIds(Array.isArray(pkt.targetUserIds) ? pkt.targetUserIds : []);
        if (pkt.dogTexts) setDogTexts(pkt.dogTexts);
        if (pkt.turtleTexts) setTurtleTexts(pkt.turtleTexts);
        setDogAudioDur(Number(pkt.dogAudioDur || 0));
        setTurtleAudioDur(Number(pkt.turtleAudioDur || 0));

        if (!pkt.mediaVersion) {
          setDogAudioUrl('');
          setTurtleAudioUrl('');
        }

        try {
          localStorage.setItem(LOCAL_META_KEY, JSON.stringify(pkt));
        } catch {}
      }

      const burst = pkt.lastBurst;
      if (!burst || !burst.burstId || !currentUserId) return;

      const ageMs = Date.now() - Number(burst.createdAtMs || 0);
      const maxAgeMs = fromLiveBroadcast ? 120_000 : 6 * 3600_000;
      if (ageMs > maxAgeMs) return;

      // HEDEF KONTROLÜ: Bu yarışmacı seçili hedefte değilse 0 Bayt medya indirir!
      if (!isUserTargeted(currentUserId, burst.targetScope, burst.targetUserIds)) {
        return;
      }

      const seenKey = `etml_seen_reaction_burst_${currentUserId}`;
      try {
        if (localStorage.getItem(seenKey) === burst.burstId) return;
        localStorage.setItem(seenKey, burst.burstId);
      } catch {}

      // Hedeflenen yarışmacı için medya kasasını (önce localStorage, yoksa id=1'den 1 kez) getir
      const vault =
        pkt.mediaVersion > 0 ? await ensureMediaVaultLoaded(pkt.mediaVersion) : null;

      const resolvedImg =
        burst.mood === 'SNICKER_DOG'
          ? vault?.dogImg || dogImgSrc
          : vault?.turtleImg || turtleImgSrc;

      const resolvedAudio =
        burst.mood === 'SNICKER_DOG'
          ? vault?.dogAudio || ''
          : vault?.turtleAudio || '';

      showReactionPopup(
        {
          mood: burst.mood,
          badge: burst.badge,
          headline: burst.headline,
          subline: burst.subline,
          bubble: burst.bubble,
          footerNote: burst.footerNote || '',
          imgOverride: resolvedImg,
          audioOverride: resolvedAudio
        },
        pkt.soundEnabled !== false,
        resolvedAudio ? 12_500 : 8_000
      );
    },
    [currentUserId, dogImgSrc, turtleImgSrc, ensureMediaVaultLoaded, showReactionPopup]
  );

  // Eski V2 formatında id=0 içinde ağır Base64 kalmışsa Önder oturumunda otomatik id=1'e taşıyıp id=0'ı 300 bayta düşürür
  const migrateLegacyV2RowZero = useCallback(
    async (legacyPkt: any) => {
      const legacyDogImg =
        typeof legacyPkt.dogImg === 'string' && legacyPkt.dogImg.startsWith('data:')
          ? legacyPkt.dogImg
          : undefined;
      const legacyTurtleImg =
        typeof legacyPkt.turtleImg === 'string' && legacyPkt.turtleImg.startsWith('data:')
          ? legacyPkt.turtleImg
          : undefined;
      const legacyDogAudio = legacyPkt.dogAudio || undefined;
      const legacyTurtleAudio = legacyPkt.turtleAudio || undefined;

      const hasAnyMedia = Boolean(
        legacyDogImg || legacyTurtleImg || legacyDogAudio || legacyTurtleAudio
      );
      const migratedMediaVer = hasAnyMedia ? Date.now() : 0;

      if (hasAnyMedia) {
        const vaultObj: PersistedMediaVaultV3 = {
          type: 'OnderReactionMediaV3',
          mediaVersion: migratedMediaVer,
          dogImg: legacyDogImg,
          turtleImg: legacyTurtleImg,
          dogAudio: legacyDogAudio,
          turtleAudio: legacyTurtleAudio
        };
        hydrateStateFromVault(vaultObj);
        try {
          localStorage.setItem(LOCAL_MEDIA_VAULT_KEY, JSON.stringify(vaultObj));
        } catch {}

        if (isStrictlyOnder) {
          await supabase.from('live_matches').upsert(
            [
              {
                id: STUDIO_MEDIA_ROW_ID,
                home_score: '-',
                away_score: '-',
                status: 'NOT_STARTED',
                elapsed: 0,
                updated_by: 'ONDER_MEDIA_VAULT',
                updated_at: '',
                events: JSON.stringify(vaultObj)
              }
            ],
            { onConflict: 'id' }
          );
        }
      }

      const slimMeta: PersistedStudioMetaV3 = {
        type: 'OnderReactionMetaV3',
        updatedAtMs: Date.now(),
        mediaVersion: migratedMediaVer,
        hasDogImg: Boolean(legacyDogImg),
        hasTurtleImg: Boolean(legacyTurtleImg),
        hasDogAudio: Boolean(legacyDogAudio),
        hasTurtleAudio: Boolean(legacyTurtleAudio),
        dogAudioDur: Number(legacyPkt.dogAudioDur || 0),
        turtleAudioDur: Number(legacyPkt.turtleAudioDur || 0),
        autoLateGoalEnabled: Boolean(legacyPkt.autoLateGoalEnabled),
        soundEnabled: legacyPkt.soundEnabled !== false,
        targetScope: legacyPkt.targetScope || 'ONLY_ME',
        targetUserIds: Array.isArray(legacyPkt.targetUserIds)
          ? legacyPkt.targetUserIds
          : [],
        dogTexts: legacyPkt.dogTexts || DEFAULT_DOG_TEXTS,
        turtleTexts: legacyPkt.turtleTexts || DEFAULT_TURTLE_TEXTS,
        lastBurst: null
      };

      if (isStrictlyOnder) {
        await supabase.from('live_matches').upsert(
          [
            {
              id: STUDIO_META_ROW_ID,
              home_score: '-',
              away_score: '-',
              status: 'NOT_STARTED',
              elapsed: 0,
              updated_by: 'ONDER_STUDIO_V3',
              updated_at: '',
              events: JSON.stringify(slimMeta)
            }
          ],
          { onConflict: 'id' }
        );
      }

      await applyIncomingMetaPacket(slimMeta, false);
    },
    [isStrictlyOnder, hydrateStateFromVault, applyIncomingMetaPacket]
  );

  // İlk açılışta: Yerel önbellekten anında oku; DB kontrolünü ise 30 dk koruma ve gece kilidiyle yap
  useEffect(() => {
    if (!currentUserId) return;

    // 1) Yerel meta ve medya kasasını 0 sorguyla yükle
    try {
      const rawVault = localStorage.getItem(LOCAL_MEDIA_VAULT_KEY);
      if (rawVault) {
        const parsedVault = JSON.parse(rawVault) as PersistedMediaVaultV3;
        if (parsedVault?.type === 'OnderReactionMediaV3') {
          hydrateStateFromVault(parsedVault);
        }
      }
      const rawMeta = localStorage.getItem(LOCAL_META_KEY);
      if (rawMeta) {
        const parsedMeta = JSON.parse(rawMeta) as PersistedStudioMetaV3;
        if (parsedMeta?.type === 'OnderReactionMetaV3') {
          void applyIncomingMetaPacket(parsedMeta, false);
        }
      }
    } catch {}

    // 2) Gece uyku saatinde veya son 30 dk içinde zaten kontrol edildiyse normal yarışmacıda DB sorgusu atma!
    let shouldCheckDbMeta = isStrictlyOnder;
    if (!shouldCheckDbMeta && !isTurkeyNightSleepWindow()) {
      try {
        const lastCheckTs = Number(sessionStorage.getItem(SESSION_LAST_CHECK_KEY) || '0');
        if (!lastCheckTs || Date.now() - lastCheckTs >= META_POLL_COOLDOWN_MS) {
          shouldCheckDbMeta = true;
          sessionStorage.setItem(SESSION_LAST_CHECK_KEY, String(Date.now()));
        }
      } catch {
        shouldCheckDbMeta = true;
      }
    }

    if (shouldCheckDbMeta) {
      supabase
        .from('live_matches')
        .select('id, events')
        .eq('id', STUDIO_META_ROW_ID)
        .maybeSingle()
        .then(({ data }) => {
          if (!data?.events) return;
          try {
            const parsed =
              typeof data.events === 'string' ? JSON.parse(data.events) : data.events;
            if (parsed?.type === 'OnderReactionMetaV3') {
              void applyIncomingMetaPacket(parsed, false);
            } else if (parsed?.type === 'OnderReactionConfigV2') {
              void migrateLegacyV2RowZero(parsed);
            }
          } catch {}
        });
    }

    // 3) Anlık Broadcast Kanalı (~300 baytlık hafif meta paket doğrudan kanaldan gelir, ekstra DB sorgusu yapmaz)
    const ch = supabase
      .channel(BROADCAST_CHANNEL_NAME)
      .on('broadcast', { event: 'onder-reaction-meta' }, (msg: any) => {
        const pkt = msg?.payload as PersistedStudioMetaV3;
        if (pkt?.type === 'OnderReactionMetaV3') {
          void applyIncomingMetaPacket(pkt, true);
        }
      })
      .subscribe();

    channelRef.current = ch;

    return () => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
      stopAllPlayingSounds();
      supabase.removeChannel(ch);
      channelRef.current = null;
    };
  }, [currentUserId, isStrictlyOnder]);

  // page.tsx realtime kanalından id=0 (300 bayt) düşerse yakala
  useEffect(() => {
    const row0 = liveMap?.[String(STUDIO_META_ROW_ID)];
    if (!row0?.events) return;
    try {
      const parsed =
        typeof row0.events === 'string' ? JSON.parse(row0.events) : row0.events;
      if (parsed?.type === 'OnderReactionMetaV3') {
        void applyIncomingMetaPacket(parsed, true);
      }
    } catch {}
  }, [liveMap?.[String(STUDIO_META_ROW_ID)]?.events, applyIncomingMetaPacket]);

  // 80'+ CANLI SON DAKİKA GOLÜ OTOMATİK TETİKLEYİCİ (Medyayı sadece gol isabeti bozulan kişide çeker!)
  useEffect(() => {
    if (!currentUserId || bulletinMatches.length === 0) return;

    const amITargeted =
      autoLateGoalEnabled && isUserTargeted(currentUserId, targetScope, selectedUserIds);

    bulletinMatches.forEach((m) => {
      const uidStr = String(getUniqueMatchId(m.week_num, m.id));
      const lv = liveMap[uidStr];
      if (!lv) return;

      const h = String(lv.home_score ?? '-');
      const a = String(lv.away_score ?? '-');
      if (!/^\d+$/.test(h) || !/^\d+$/.test(a)) return;

      const curScore = `${h}-${a}`;
      const prevScore = prevScoresWatchRef.current[uidStr];
      prevScoresWatchRef.current[uidStr] = curScore;

      if (!watchSeededRef.current || !amITargeted || !prevScore || prevScore === curScore) {
        return;
      }

      const rawEl =
        typeof lv.elapsed === 'object' && lv.elapsed !== null
          ? lv.elapsed.elapsed
          : lv.elapsed;
      const elapsedMin = parseInt(String(rawEl ?? '0'), 10) || 0;
      if (elapsedMin < 80) return;

      const myPred = String(
        predictionsMap[`${currentUserId}-${m.week_num}-${m.id}`] || ''
      ).trim();
      if (!myPred || !myPred.includes('-')) return;

      const matchTitle = `${m.homeTeam} ${curScore} ${m.awayTeam} (${elapsedMin}')`;

      if (prevScore === myPred && curScore !== myPred) {
        void (async () => {
          const vault =
            remoteMediaVersionRef.current > 0
              ? await ensureMediaVaultLoaded(remoteMediaVersionRef.current)
              : null;
          const audioUrl = vault?.turtleAudio || turtleAudioUrl;
          showReactionPopup(
            {
              mood: 'SHOCK_TURTLE',
              badge: turtleTexts.badge || '90+ • UZATMA ŞOKU !!',
              headline: turtleTexts.headline,
              subline: turtleTexts.subline,
              bubble: turtleTexts.bubble,
              footerNote: matchTitle,
              imgOverride: vault?.turtleImg || turtleImgSrc,
              audioOverride: audioUrl
            },
            soundEnabled,
            audioUrl ? 12_500 : 8_000
          );
        })();
      } else if (prevScore !== myPred && curScore === myPred) {
        void (async () => {
          const vault =
            remoteMediaVersionRef.current > 0
              ? await ensureMediaVaultLoaded(remoteMediaVersionRef.current)
              : null;
          const audioUrl = vault?.dogAudio || dogAudioUrl;
          showReactionPopup(
            {
              mood: 'SNICKER_DOG',
              badge: dogTexts.badge || '90+ • SON DAKİKA İSABETİ',
              headline: dogTexts.headline,
              subline: dogTexts.subline,
              bubble: dogTexts.bubble,
              footerNote: matchTitle,
              imgOverride: vault?.dogImg || dogImgSrc,
              audioOverride: audioUrl
            },
            soundEnabled,
            audioUrl ? 12_500 : 8_000
          );
        })();
      }
    });

    watchSeededRef.current = true;
  }, [
    currentUserId,
    autoLateGoalEnabled,
    targetScope,
    selectedUserIds,
    liveMap,
    bulletinMatches,
    predictionsMap,
    dogTexts,
    turtleTexts,
    dogImgSrc,
    turtleImgSrc,
    dogAudioUrl,
    turtleAudioUrl,
    soundEnabled,
    ensureMediaVaultLoaded,
    showReactionPopup
  ]);

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(''), 4500);
  };

  const handlePickAudioFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    mood: ReactionMood
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      stopAllPlayingSounds();
      const ctx = getOrCreateSharedAudioCtx();
      if (!ctx) {
        alert('Tarayıcınız ses kırpma motorunu desteklemiyor.');
        return;
      }
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      const arr = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr.slice(0));
      const total = Number(decoded.duration.toFixed(1));
      const initEnd = Number(Math.min(total, 6.0).toFixed(1));

      const nextTrimmer: TrimmerState = {
        fileName: file.name,
        buffer: decoded,
        totalSec: total,
        startSec: 0,
        endSec: initEnd,
        isPlayingPreview: false
      };

      if (mood === 'SNICKER_DOG') setDogTrimmer(nextTrimmer);
      else setTurtleTrimmer(nextTrimmer);
    } catch {
      alert('Bu ses dosyası çözümlenemedi. Lütfen standart bir MP3 veya WAV dosyası seçin.');
    }
  };

  const updateTrimmerRange = (
    mood: ReactionMood,
    field: 'start' | 'end',
    rawVal: number
  ) => {
    const setter = mood === 'SNICKER_DOG' ? setDogTrimmer : setTurtleTrimmer;
    setter((prev) => {
      if (!prev) return null;
      if (field === 'start') {
        const nextStart = Math.max(
          0,
          Math.min(prev.totalSec - 0.4, Number(rawVal.toFixed(1)))
        );
        let nextEnd = prev.endSec;
        if (nextEnd <= nextStart + 0.4) {
          nextEnd = Math.min(prev.totalSec, Number((nextStart + 3.0).toFixed(1)));
        }
        if (nextEnd - nextStart > MAX_CLIP_DURATION_SEC) {
          nextEnd = Number((nextStart + MAX_CLIP_DURATION_SEC).toFixed(1));
        }
        return { ...prev, startSec: nextStart, endSec: nextEnd };
      } else {
        const minEnd = Math.min(prev.totalSec, Number((prev.startSec + 0.5).toFixed(1)));
        const maxEnd = Math.min(
          prev.totalSec,
          Number((prev.startSec + MAX_CLIP_DURATION_SEC).toFixed(1))
        );
        const nextEnd = Math.max(minEnd, Math.min(maxEnd, Number(rawVal.toFixed(1))));
        return { ...prev, endSec: nextEnd };
      }
    });
  };

  const toggleTrimmerPreview = async (mood: ReactionMood) => {
    const tr = mood === 'SNICKER_DOG' ? dogTrimmer : turtleTrimmer;
    if (!tr) return;

    if (tr.isPlayingPreview) {
      stopAllPlayingSounds();
      return;
    }

    stopAllPlayingSounds();
    const ctx = getOrCreateSharedAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }

    const src = ctx.createBufferSource();
    src.buffer = tr.buffer;
    src.connect(ctx.destination);
    trimmerPreviewSourceRef.current = src;

    const setter = mood === 'SNICKER_DOG' ? setDogTrimmer : setTurtleTrimmer;
    setter((p) => (p ? { ...p, isPlayingPreview: true } : null));

    src.onended = () => {
      if (trimmerPreviewSourceRef.current === src) {
        trimmerPreviewSourceRef.current = null;
      }
      setter((p) => (p ? { ...p, isPlayingPreview: false } : null));
    };

    const dur = Math.max(0.3, tr.endSec - tr.startSec);
    src.start(0, tr.startSec, dur);
  };

  const commitOpenTrimmerIfAny = async (
    mood: ReactionMood
  ): Promise<{ url: string; dur: number }> => {
    const tr = mood === 'SNICKER_DOG' ? dogTrimmer : turtleTrimmer;
    if (!tr) {
      return mood === 'SNICKER_DOG'
        ? { url: dogAudioUrl, dur: dogAudioDur }
        : { url: turtleAudioUrl, dur: turtleAudioDur };
    }

    stopAllPlayingSounds();
    const sliced = await sliceAudioBufferToDataUrl(tr.buffer, tr.startSec, tr.endSec);
    mediaDirtyRef.current = true;

    if (mood === 'SNICKER_DOG') {
      setDogAudioUrl(sliced.dataUrl);
      setDogAudioDur(sliced.durationSec);
      setDogTrimmer(null);
    } else {
      setTurtleAudioUrl(sliced.dataUrl);
      setTurtleAudioDur(sliced.durationSec);
      setTurtleTrimmer(null);
    }
    return { url: sliced.dataUrl, dur: sliced.durationSec };
  };

  const handleApplyTrimmerButton = async (mood: ReactionMood) => {
    try {
      const res = await commitOpenTrimmerIfAny(mood);
      flashNotice(`🎵 ${res.dur} sn MP3 kesiti hazırlandı (Kota korumalı)!`);
    } catch {
      alert('MP3 kesiti oluşturulurken hata oluştu.');
    }
  };

  // Medya değişmediyse id=1'e HİÇ yazmaz; sadece ~300 baytlık id=0 meta satırını günceller!
  const syncVaultAndBroadcastMeta = async (
    committedDog: { url: string; dur: number },
    committedTurtle: { url: string; dur: number },
    burstMeta: ReactionBurstMeta | null,
    noticeText: string
  ) => {
    if (!isStrictlyOnder) return;
    setIsSavingOrSending(true);

    try {
      const nowTs = Date.now();
      const customDogImg = dogImgSrc.startsWith('data:') ? dogImgSrc : undefined;
      const customTurtleImg = turtleImgSrc.startsWith('data:') ? turtleImgSrc : undefined;
      const customDogAudio = committedDog.url || undefined;
      const customTurtleAudio = committedTurtle.url || undefined;

      const hasAnyCustomMedia = Boolean(
        customDogImg || customTurtleImg || customDogAudio || customTurtleAudio
      );

      let nextMediaVersion = hasAnyCustomMedia ? remoteMediaVersionRef.current : 0;

      // Yalnızca yeni MP3 veya yeni görsel seçildiyse/silindiyse id=1 medya kasasını güncelle
      if (mediaDirtyRef.current || (hasAnyCustomMedia && nextMediaVersion === 0)) {
        nextMediaVersion = hasAnyCustomMedia ? nowTs : 0;
        const vaultPayload: PersistedMediaVaultV3 = {
          type: 'OnderReactionMediaV3',
          mediaVersion: nextMediaVersion,
          dogImg: customDogImg,
          turtleImg: customTurtleImg,
          dogAudio: customDogAudio,
          turtleAudio: customTurtleAudio
        };

        mediaVaultMemRef.current = vaultPayload;
        try {
          if (hasAnyCustomMedia) {
            localStorage.setItem(LOCAL_MEDIA_VAULT_KEY, JSON.stringify(vaultPayload));
          } else {
            localStorage.removeItem(LOCAL_MEDIA_VAULT_KEY);
          }
        } catch {}

        await supabase.from('live_matches').upsert(
          [
            {
              id: STUDIO_MEDIA_ROW_ID,
              home_score: '-',
              away_score: '-',
              status: 'NOT_STARTED',
              elapsed: 0,
              updated_by: 'ONDER_MEDIA_VAULT',
              updated_at: '',
              events: hasAnyCustomMedia ? JSON.stringify(vaultPayload) : '[]'
            }
          ],
          { onConflict: 'id' }
        );

        mediaDirtyRef.current = false;
        remoteMediaVersionRef.current = nextMediaVersion;
      }

      const metaPkt: PersistedStudioMetaV3 = {
        type: 'OnderReactionMetaV3',
        updatedAtMs: nowTs,
        mediaVersion: nextMediaVersion,
        hasDogImg: Boolean(customDogImg),
        hasTurtleImg: Boolean(customTurtleImg),
        hasDogAudio: Boolean(customDogAudio),
        hasTurtleAudio: Boolean(customTurtleAudio),
        dogAudioDur: committedDog.dur || 0,
        turtleAudioDur: committedTurtle.dur || 0,
        autoLateGoalEnabled,
        soundEnabled,
        targetScope,
        targetUserIds: selectedUserIds,
        dogTexts,
        turtleTexts,
        lastBurst: burstMeta
      };

      hydratedMetaTsRef.current = nowTs;
      try {
        localStorage.setItem(LOCAL_META_KEY, JSON.stringify(metaPkt));
      } catch {}

      const nowDt = new Date();
      const tStr = `${String(nowDt.getHours()).padStart(2, '0')}:${String(
        nowDt.getMinutes()
      ).padStart(2, '0')}:${String(nowDt.getSeconds()).padStart(2, '0')}`;

      // id = 0 satırına yalnızca ~300 baytlık hafif meta yazılır
      await supabase.from('live_matches').upsert(
        [
          {
            id: STUDIO_META_ROW_ID,
            home_score: '-',
            away_score: '-',
            status: 'NOT_STARTED',
            elapsed: 0,
            updated_by: 'ONDER_STUDIO_V3',
            updated_at: tStr,
            events: JSON.stringify(metaPkt)
          }
        ],
        { onConflict: 'id' }
      );

      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'onder-reaction-meta',
          payload: metaPkt
        });
      }

      flashNotice(noticeText);
    } catch {
      flashNotice('⚠️ Kayıt sırasında bağlantı uyarısı oluştu.');
    } finally {
      setIsSavingOrSending(false);
    }
  };

  // Tek tıkla sunucudaki tüm MP3/görsel kasasını sıfırlama (0 Egress garantisi)
  const handlePurgeServerMedia = async () => {
    if (!isStrictlyOnder) return;
    stopAllPlayingSounds();
    setDogAudioUrl('');
    setDogAudioDur(0);
    setTurtleAudioUrl('');
    setTurtleAudioDur(0);
    setDogImgSrc('/reactions/kopek.jpg');
    setTurtleImgSrc('/reactions/kaplumbaga.jpg');
    mediaDirtyRef.current = true;

    await syncVaultAndBroadcastMeta(
      { url: '', dur: 0 },
      { url: '', dur: 0 },
      null,
      '🧹 Sunucudaki özel MP3 ve görsel kasası tamamen sıfırlandı (0 Egress)!'
    );
  };

  const handlePreviewOnlyMe = async (mood: ReactionMood) => {
    if (!isStrictlyOnder) return;
    if (remoteMediaVersionRef.current > 0 && !mediaVaultMemRef.current) {
      await ensureMediaVaultLoaded(remoteMediaVersionRef.current);
    }
    const committed = await commitOpenTrimmerIfAny(mood);
    const t = mood === 'SNICKER_DOG' ? dogTexts : turtleTexts;
    showReactionPopup(
      {
        mood,
        badge: t.badge,
        headline: t.headline,
        subline: t.subline,
        bubble: t.bubble,
        footerNote: footerCustomNote || '🔒 Test Önizlemesi (0 Egress • Sadece Sen Görüyorsun)',
        imgOverride: mood === 'SNICKER_DOG' ? dogImgSrc : turtleImgSrc,
        audioOverride: committed.url
      },
      soundEnabled,
      committed.url ? 12_500 : 8_000
    );
  };

  const handleSendReactionToTargets = async (mood: ReactionMood) => {
    if (!isStrictlyOnder) return;

    if (targetScope === 'CUSTOM' && selectedUserIds.length === 0) {
      alert(
        'Lütfen listeden en az 1 yarışmacı seçin veya "Tüm Yarışmacılar" seçeneğini işaretleyin.'
      );
      return;
    }

    if (targetScope === 'ONLY_ME') {
      await handlePreviewOnlyMe(mood);
      return;
    }

    if (remoteMediaVersionRef.current > 0 && !mediaVaultMemRef.current) {
      await ensureMediaVaultLoaded(remoteMediaVersionRef.current);
    }

    const committedDog = await commitOpenTrimmerIfAny('SNICKER_DOG');
    const committedTurtle = await commitOpenTrimmerIfAny('SHOCK_TURTLE');

    const t = mood === 'SNICKER_DOG' ? dogTexts : turtleTexts;
    const imgToUse = mood === 'SNICKER_DOG' ? dogImgSrc : turtleImgSrc;
    const audioToUse = mood === 'SNICKER_DOG' ? committedDog.url : committedTurtle.url;

    const burstId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const burstMeta: ReactionBurstMeta = {
      burstId,
      createdAtMs: Date.now(),
      mood,
      badge: t.badge,
      headline: t.headline,
      subline: t.subline,
      bubble: t.bubble,
      footerNote: footerCustomNote.trim(),
      targetScope,
      targetUserIds: selectedUserIds
    };

    const targetLabel =
      targetScope === 'ALL'
        ? `Tüm Yarışmacılara (${sortedContestants.length} kişi)`
        : `${selectedUserIds.length} Seçili Yarışmacıya`;

    if (isUserTargeted(currentUserId, targetScope, selectedUserIds)) {
      try {
        localStorage.setItem(`etml_seen_reaction_burst_${currentUserId}`, burstId);
      } catch {}
      showReactionPopup(
        {
          mood,
          badge: t.badge,
          headline: t.headline,
          subline: t.subline,
          bubble: t.bubble,
          footerNote: footerCustomNote.trim(),
          imgOverride: imgToUse,
          audioOverride: audioToUse
        },
        soundEnabled,
        audioToUse ? 12_500 : 8_000
      );
    }

    await syncVaultAndBroadcastMeta(
      committedDog,
      committedTurtle,
      burstMeta,
      `✅ Tepki ${targetLabel} gönderildi (Sadece hedef indirir)!`
    );
  };

  const handleSaveSettingsOnly = async () => {
    if (!isStrictlyOnder) return;
    if (remoteMediaVersionRef.current > 0 && !mediaVaultMemRef.current) {
      await ensureMediaVaultLoaded(remoteMediaVersionRef.current);
    }
    const committedDog = await commitOpenTrimmerIfAny('SNICKER_DOG');
    const committedTurtle = await commitOpenTrimmerIfAny('SHOCK_TURTLE');

    const scopeSummary =
      targetScope === 'ALL'
        ? 'Tüm Yarışmacılar'
        : targetScope === 'CUSTOM'
        ? `${selectedUserIds.length} Seçili Yarışmacı`
        : 'Sadece Önder Aslan';

    await syncVaultAndBroadcastMeta(
      committedDog,
      committedTurtle,
      null,
      `💾 Ayarlar kota korumalı olarak kaydedildi (${scopeSummary})`
    );
  };

  const toggleSelectContestant = (uid: string) => {
    setTargetScope('CUSTOM');
    setSelectedUserIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: ReactionMood
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await processPickedImageFile(file, autoCropShorts);
      mediaDirtyRef.current = true;
      if (target === 'SNICKER_DOG') {
        setDogImgSrc(dataUrl);
        setDogImgMissing(false);
      } else {
        setTurtleImgSrc(dataUrl);
        setTurtleImgMissing(false);
      }
      flashNotice('📷 Görsel hazırlandı!');
    } catch {}
  };

  const renderAudioSectionForMood = (mood: ReactionMood) => {
    const trimmer = mood === 'SNICKER_DOG' ? dogTrimmer : turtleTrimmer;
    const savedAudioUrl = mood === 'SNICKER_DOG' ? dogAudioUrl : turtleAudioUrl;
    const savedAudioDur = mood === 'SNICKER_DOG' ? dogAudioDur : turtleAudioDur;

    return (
      <div className="space-y-1.5">
        {(savedAudioUrl || savedAudioDur > 0) && !trimmer && (
          <div className="px-2.5 py-1.5 rounded-lg border border-[#00985f]/50 bg-[#00985f]/10 flex items-center justify-between gap-2 text-[10.5px]">
            <span className="font-extrabold text-[#26d07c] truncate">
              🎵 MP3 Kesiti Hazır ({savedAudioDur || '?'} sn • Önbellekli)
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  let url = savedAudioUrl;
                  if (!url && remoteMediaVersionRef.current > 0) {
                    const v = await ensureMediaVaultLoaded(remoteMediaVersionRef.current);
                    url = (mood === 'SNICKER_DOG' ? v?.dogAudio : v?.turtleAudio) || '';
                  }
                  void playCustomOrFallbackAudio(url, mood);
                }}
                className="px-2 py-0.5 rounded bg-[#00985f] text-white font-black cursor-pointer"
              >
                ▶ Dinle
              </button>
              <button
                type="button"
                onClick={() => {
                  stopAllPlayingSounds();
                  mediaDirtyRef.current = true;
                  if (mood === 'SNICKER_DOG') {
                    setDogAudioUrl('');
                    setDogAudioDur(0);
                  } else {
                    setTurtleAudioUrl('');
                    setTurtleAudioDur(0);
                  }
                }}
                className="px-1.5 py-0.5 rounded bg-rose-600/80 text-white font-black cursor-pointer"
                title="Özel sesi kaldır"
              >
                🗑️
              </button>
            </div>
          </div>
        )}

        {trimmer && (
          <div
            className={`p-2.5 rounded-xl border border-amber-400/65 ${ui.cardBg} space-y-2 tabular-nums`}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10.5px] font-black text-amber-400 truncate">
                ✂️ {trimmer.fileName} (Toplam: {formatSecLabel(trimmer.totalSec)})
              </span>
              <button
                type="button"
                onClick={() => {
                  stopAllPlayingSounds();
                  if (mood === 'SNICKER_DOG') setDogTrimmer(null);
                  else setTurtleTrimmer(null);
                }}
                className="text-[10px] font-black opacity-75 hover:opacity-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span>Başlangıç: {formatSecLabel(trimmer.startSec)}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => updateTrimmerRange(mood, 'start', trimmer.startSec - 0.5)}
                    className={`px-1.5 py-0.5 rounded border ${ui.divider} text-[9.5px] font-black cursor-pointer`}
                  >
                    -0.5s
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTrimmerRange(mood, 'start', trimmer.startSec + 0.5)}
                    className={`px-1.5 py-0.5 rounded border ${ui.divider} text-[9.5px] font-black cursor-pointer`}
                  >
                    +0.5s
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0.5, trimmer.totalSec - 0.5)}
                step={0.1}
                value={trimmer.startSec}
                onChange={(e) =>
                  updateTrimmerRange(mood, 'start', parseFloat(e.target.value))
                }
                className="w-full accent-[#00985f] cursor-pointer"
              />
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span>
                  Bitiş: {formatSecLabel(trimmer.endSec)} (Kesit:{' '}
                  {(trimmer.endSec - trimmer.startSec).toFixed(1)} sn / maks 12 sn)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => updateTrimmerRange(mood, 'end', trimmer.endSec - 0.5)}
                    className={`px-1.5 py-0.5 rounded border ${ui.divider} text-[9.5px] font-black cursor-pointer`}
                  >
                    -0.5s
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTrimmerRange(mood, 'end', trimmer.endSec + 0.5)}
                    className={`px-1.5 py-0.5 rounded border ${ui.divider} text-[9.5px] font-black cursor-pointer`}
                  >
                    +0.5s
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={Math.min(trimmer.totalSec, trimmer.startSec + 0.5)}
                max={Math.min(trimmer.totalSec, trimmer.startSec + MAX_CLIP_DURATION_SEC)}
                step={0.1}
                value={trimmer.endSec}
                onChange={(e) =>
                  updateTrimmerRange(mood, 'end', parseFloat(e.target.value))
                }
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => void toggleTrimmerPreview(mood)}
                className={`py-1.5 px-2 rounded-lg border text-[10.5px] font-black cursor-pointer ${
                  trimmer.isPlayingPreview
                    ? 'bg-rose-600 text-white border-rose-400'
                    : ui.pillIdle
                }`}
              >
                {trimmer.isPlayingPreview ? '⏹ Durdur' : '▶ Bölümü Dinle'}
              </button>

              <button
                type="button"
                onClick={() => void handleApplyTrimmerButton(mood)}
                className="py-1.5 px-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10.5px] font-black cursor-pointer"
              >
                ✂️ Karta Bağla
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  if (!currentUserId) return null;

  const activeImgSrc =
    activePopup?.imgOverride ||
    (activePopup?.mood === 'SNICKER_DOG' ? dogImgSrc : turtleImgSrc);

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @keyframes etmlComicPop {
              0% { opacity: 0; transform: scale(0.72) translateY(24px); }
              60% { opacity: 1; transform: scale(1.04) translateY(-4px); }
              100% { opacity: 1; transform: scale(1) translateY(0); }
            }
            @keyframes etmlShockShake {
              0%, 100% { transform: rotate(0deg); }
              20% { transform: rotate(-2.5deg) scale(1.03); }
              40% { transform: rotate(2.5deg) scale(1.03); }
              60% { transform: rotate(-1.8deg); }
              80% { transform: rotate(1.8deg); }
            }
            @keyframes etmlBangPulse {
              0%, 100% { transform: scale(1) rotate(8deg); }
              50% { transform: scale(1.2) rotate(12deg); }
            }
            .etml-reaction-card-pop {
              animation: etmlComicPop 0.36s cubic-bezier(0.22, 1, 0.36, 1) forwards;
            }
            .etml-turtle-shake {
              animation: etmlShockShake 0.55s ease-in-out 2;
            }
            .etml-comic-bang {
              animation: etmlBangPulse 0.7s ease-in-out infinite;
            }
          `
        }}
      />

      {/* STÜDYO YÖNETİM PANELİ: SADECE ÖNDER ASLAN'DA GÖRÜNÜR */}
      {isStrictlyOnder && showControls && (
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => setIsPanelOpen((p) => !p)}
            className={`relative w-full h-[28px] sm:h-[30px] px-7 rounded-lg border border-amber-400/55 ${
              isLight ? 'bg-amber-50 text-slate-900' : 'bg-amber-500/12 text-amber-200'
            } flex items-center justify-center text-center cursor-pointer select-none transition-colors`}
          >
            <div className="inline-flex items-center justify-center gap-1.5 truncate">
              <span className="text-xs leading-none">🎭</span>
              <span className="text-[10px] sm:text-[10.5px] font-black tracking-tight truncate">
                ESPRİ &amp; MP3 STÜDYOSU • 🛡️ KOTA KORUMALI (
                {targetScope === 'ALL'
                  ? '🌍 Tüm Yarışmacılar'
                  : targetScope === 'CUSTOM'
                  ? `🎯 ${selectedUserIds.length} Kişi Seçili`
                  : '🔒 Sadece Ben'}
                )
              </span>
            </div>
            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold leading-none opacity-80">
              {isPanelOpen ? '▲' : '▼'}
            </span>
          </button>

          {isPanelOpen && (
            <div
              className={`rounded-2xl border border-amber-400/55 ${ui.cardBg} p-3 sm:p-4 flex flex-col gap-3.5 text-xs shadow-lg`}
            >
              {/* KOTA KALKANI DURUM BİLGİSİ */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#00985f]/10 border border-[#00985f]/40 text-[10.5px]">
                <span className="font-bold text-[#26d07c]">
                  🛡️ Egress Kalkanı Aktif: Açılışta MP3 çekilmez; sadece hedefteki kişi kart açılırken 1 kez indirir.
                </span>
                <button
                  type="button"
                  disabled={isSavingOrSending}
                  onClick={() => void handlePurgeServerMedia()}
                  className="px-2.5 py-0.5 rounded-lg bg-rose-600/85 hover:bg-rose-600 text-white font-black cursor-pointer shrink-0"
                  title="Sunucuda kayıtlı özel MP3 ve görselleri tamamen boşalt"
                >
                  🧹 Sunucu Medyasını Boşalt
                </button>
              </div>

              {/* 1. BÖLÜM: HEDEF YARIŞMACI SEÇİMİ */}
              <div className={`rounded-xl border ${ui.divider} ${ui.subBg} p-3 space-y-2.5`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-xs">
                    1) Hedef Yarışmacı Seçimi (Tek Kişi, Çoklu veya Herkes)
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSoundEnabled((s) => !s)}
                      className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-extrabold cursor-pointer ${
                        soundEnabled
                          ? 'bg-[#00985f] text-white border-[#00985f]'
                          : ui.pillIdle
                      }`}
                    >
                      {soundEnabled ? '🔊 Ses Gönderimi: Açık' : '🔇 Ses Gönderimi: Kapalı'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setAutoLateGoalEnabled((w) => !w)}
                      className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-extrabold cursor-pointer ${
                        autoLateGoalEnabled
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : ui.pillIdle
                      }`}
                    >
                      {autoLateGoalEnabled
                        ? '⚡ 80’+ Canlı Oto-Tepki: AÇIK'
                        : '⚡ 80’+ Canlı Oto-Tepki: KAPALI'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTargetScope('ONLY_ME')}
                    className={`py-2 px-2 rounded-xl border text-[11px] font-black cursor-pointer transition-colors ${
                      targetScope === 'ONLY_ME'
                        ? 'bg-sky-600 text-white border-sky-400'
                        : ui.pillIdle
                    }`}
                  >
                    🔒 Sadece Ben (Test)
                  </button>

                  <button
                    type="button"
                    onClick={() => setTargetScope('CUSTOM')}
                    className={`py-2 px-2 rounded-xl border text-[11px] font-black cursor-pointer transition-colors ${
                      targetScope === 'CUSTOM'
                        ? 'bg-amber-500 text-slate-950 border-amber-300'
                        : ui.pillIdle
                    }`}
                  >
                    🎯 Kişi Seç ({selectedUserIds.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setTargetScope('ALL')}
                    className={`py-2 px-2 rounded-xl border text-[11px] font-black cursor-pointer transition-colors ${
                      targetScope === 'ALL'
                        ? 'bg-[#00985f] text-white border-[#26d07c]'
                        : ui.pillIdle
                    }`}
                  >
                    🌍 Tüm Yarışmacılar ({sortedContestants.length})
                  </button>
                </div>

                {targetScope === 'CUSTOM' && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="text"
                        value={contestantSearch}
                        onChange={(e) => setContestantSearch(e.target.value)}
                        placeholder="Yarışmacı ara (Örn: Salih, Ahmet Bircan...)"
                        className={`flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border ${ui.divider} ${ui.inputBg} text-[11px] font-semibold outline-none`}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedUserIds(sortedContestants.map((c) => c.uid))
                        }
                        className={`px-2.5 py-1.5 rounded-lg border text-[10.5px] font-black cursor-pointer ${ui.pillIdle}`}
                      >
                        Tümünü İşaretle
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedUserIds([])}
                        className={`px-2.5 py-1.5 rounded-lg border text-[10.5px] font-black cursor-pointer ${ui.pillIdle}`}
                      >
                        Temizle
                      </button>
                    </div>

                    {selectedUserIds.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        {selectedUserIds.map((uid) => {
                          const nm = formatContestantLabel(accountsMap[uid]?.name || uid);
                          return (
                            <button
                              key={`chip-${uid}`}
                              type="button"
                              onClick={() => toggleSelectContestant(uid)}
                              className="px-2 py-0.5 rounded-full bg-[#00985f] text-white text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>{nm}</span>
                              <span>✕</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div
                      className={`max-h-[185px] overflow-y-auto rounded-xl border ${ui.divider} ${ui.cardBg} p-1.5 grid grid-cols-2 sm:grid-cols-3 gap-1`}
                    >
                      {filteredContestants.map((c) => {
                        const isChecked = selectedUserIds.includes(c.uid);
                        const logo = c.favTeam ? getClubLogoUrl(c.favTeam) : '';
                        return (
                          <button
                            key={`sel-u-${c.uid}`}
                            type="button"
                            onClick={() => toggleSelectContestant(c.uid)}
                            className={`px-2 py-1.5 rounded-lg border text-left flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                              isChecked
                                ? 'bg-[#00985f]/20 border-[#00985f] font-black'
                                : `border-transparent ${ui.rowHover}`
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              {logo ? (
                                <img
                                  src={logo}
                                  alt=""
                                  className="w-4 h-4 object-contain shrink-0"
                                />
                              ) : (
                                <span className="w-4 h-4 rounded-full bg-slate-500/20 text-[8.5px] font-bold inline-flex items-center justify-center shrink-0">
                                  {c.name.slice(0, 2)}
                                </span>
                              )}
                              <span className="text-[11px] truncate">{c.name}</span>
                            </div>
                            <span
                              className={`w-4 h-4 rounded flex items-center justify-center text-[10px] shrink-0 ${
                                isChecked
                                  ? 'bg-[#00985f] text-white font-black'
                                  : `border ${ui.divider}`
                              }`}
                            >
                              {isChecked ? '✓' : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* 2. BÖLÜM: GÖRSEL + MP3 KESİCİ + SERBEST MESAJ KUTULARI */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* KART A: KÖPEK */}
                <div
                  className={`rounded-xl border ${ui.divider} ${ui.subBg} p-3 flex flex-col gap-2`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-black text-xs text-[#26d07c]">
                      🐶 Kıs Kıs Gülen Köpek
                    </span>
                    <div className="flex items-center gap-1">
                      <label className="px-2 py-0.5 rounded-md bg-black/25 hover:bg-black/40 text-[10px] font-bold cursor-pointer">
                        📷 Görsel
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleUploadImage(e, 'SNICKER_DOG')}
                          className="hidden"
                        />
                      </label>
                      <label className="px-2 py-0.5 rounded-md bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 text-amber-300 text-[10px] font-black cursor-pointer">
                        🎵 MP3 Seç &amp; Kes
                        <input
                          type="file"
                          accept="audio/*,.mp3,.wav,.m4a,.ogg"
                          onChange={(e) => void handlePickAudioFile(e, 'SNICKER_DOG')}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {renderAudioSectionForMood('SNICKER_DOG')}

                  <input
                    type="text"
                    value={dogTexts.badge}
                    onChange={(e) =>
                      setDogTexts((p) => ({ ...p, badge: e.target.value }))
                    }
                    placeholder="Üst Şerit (Örn: 90+4 • PUANLAR UÇTU)"
                    className={`w-full px-2.5 py-1.5 rounded-lg border ${ui.divider} ${ui.inputBg} text-[11px] font-bold outline-none`}
                  />

                  <input
                    type="text"
                    value={dogTexts.headline}
                    onChange={(e) =>
                      setDogTexts((p) => ({ ...p, headline: e.target.value }))
                    }
                    placeholder="Ana Başlık Mesajını Yaz..."
                    className={`w-full px-2.5 py-1.5 rounded-lg border ${ui.divider} ${ui.inputBg} text-[11.5px] font-extrabold outline-none`}
                  />

                  <textarea
                    rows={2}
                    value={dogTexts.subline}
                    onChange={(e) =>
                      setDogTexts((p) => ({ ...p, subline: e.target.value }))
                    }
                    placeholder="Alt espri cümleni buraya kendin yaz..."
                    className={`w-full px-2.5 py-1.5 rounded-lg border ${ui.divider} ${ui.inputBg} text-[11px] font-semibold outline-none resize-none`}
                  />

                  <input
                    type="text"
                    value={dogTexts.bubble}
                    onChange={(e) =>
                      setDogTexts((p) => ({ ...p, bubble: e.target.value }))
                    }
                    placeholder="Resim üstü baloncuk (Örn: Kıs kıs kıs... 🤭)"
                    className={`w-full px-2.5 py-1 rounded-lg border ${ui.divider} ${ui.inputBg} text-[10.5px] font-bold outline-none`}
                  />

                  <div className="grid grid-cols-[auto_1fr] gap-1.5 pt-1 mt-auto">
                    <button
                      type="button"
                      onClick={() => void handlePreviewOnlyMe('SNICKER_DOG')}
                      className={`px-2.5 py-2 rounded-xl border text-[10.5px] font-black cursor-pointer ${ui.pillIdle}`}
                    >
                      👁️ Test
                    </button>
                    <button
                      type="button"
                      disabled={isSavingOrSending}
                      onClick={() => void handleSendReactionToTargets('SNICKER_DOG')}
                      className="py-2 px-3 rounded-xl bg-[#00985f] hover:bg-[#00b06f] disabled:opacity-50 text-white font-black text-[11px] cursor-pointer shadow-xs"
                    >
                      🚀 Seçili Hedefe Gönder
                    </button>
                  </div>
                </div>

                {/* KART B: KAPLUMBAĞA */}
                <div
                  className={`rounded-xl border ${ui.divider} ${ui.subBg} p-3 flex flex-col gap-2`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-black text-xs text-rose-400">
                      🐢 Şok Kaplumbağa
                    </span>
                    <div className="flex items-center gap-1">
                      <label className="px-2 py-0.5 rounded-md bg-black/25 hover:bg-black/40 text-[10px] font-bold cursor-pointer">
                        📷 Görsel
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleUploadImage(e, 'SHOCK_TURTLE')}
                          className="hidden"
                        />
                      </label>
                      <label className="px-2 py-0.5 rounded-md bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 text-amber-300 text-[10px] font-black cursor-pointer">
                        🎵 MP3 Seç &amp; Kes
                        <input
                          type="file"
                          accept="audio/*,.mp3,.wav,.m4a,.ogg"
                          onChange={(e) => void handlePickAudioFile(e, 'SHOCK_TURTLE')}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {renderAudioSectionForMood('SHOCK_TURTLE')}

                  <input
                    type="text"
                    value={turtleTexts.badge}
                    onChange={(e) =>
                      setTurtleTexts((p) => ({ ...p, badge: e.target.value }))
                    }
                    placeholder="Üst Şerit (Örn: 90+5 • SON SANİYE ŞOKU !!)"
                    className={`w-full px-2.5 py-1.5 rounded-lg border ${ui.divider} ${ui.inputBg} text-[11px] font-bold outline-none`}
                  />

                  <input
                    type="text"
                    value={turtleTexts.headline}
                    onChange={(e) =>
                      setTurtleTexts((p) => ({ ...p, headline: e.target.value }))
                    }
                    placeholder="Ana Başlık Mesajını Yaz..."
                    className={`w-full px-2.5 py-1.5 rounded-lg border ${ui.divider} ${ui.inputBg} text-[11.5px] font-extrabold outline-none`}
                  />

                  <textarea
                    rows={2}
                    value={turtleTexts.subline}
                    onChange={(e) =>
                      setTurtleTexts((p) => ({ ...p, subline: e.target.value }))
                    }
                    placeholder="Alt espri cümleni buraya kendin yaz..."
                    className={`w-full px-2.5 py-1.5 rounded-lg border ${ui.divider} ${ui.inputBg} text-[11px] font-semibold outline-none resize-none`}
                  />

                  <input
                    type="text"
                    value={turtleTexts.bubble}
                    onChange={(e) =>
                      setTurtleTexts((p) => ({ ...p, bubble: e.target.value }))
                    }
                    placeholder="Resim üstü baloncuk (Örn: !!)"
                    className={`w-full px-2.5 py-1 rounded-lg border ${ui.divider} ${ui.inputBg} text-[10.5px] font-bold outline-none`}
                  />

                  <div className="grid grid-cols-[auto_1fr] gap-1.5 pt-1 mt-auto">
                    <button
                      type="button"
                      onClick={() => void handlePreviewOnlyMe('SHOCK_TURTLE')}
                      className={`px-2.5 py-2 rounded-xl border text-[10.5px] font-black cursor-pointer ${ui.pillIdle}`}
                    >
                      👁️ Test
                    </button>
                    <button
                      type="button"
                      disabled={isSavingOrSending}
                      onClick={() => void handleSendReactionToTargets('SHOCK_TURTLE')}
                      className="py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-black text-[11px] cursor-pointer shadow-xs"
                    >
                      🚀 Seçili Hedefe Gönder
                    </button>
                  </div>
                </div>
              </div>

              {/* ALT SATIR */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <input
                  type="text"
                  value={footerCustomNote}
                  onChange={(e) => setFooterCustomNote(e.target.value)}
                  placeholder="İsteğe bağlı en alt küçük not / maç adı..."
                  className={`flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border ${ui.divider} ${ui.inputBg} text-[11px] font-semibold outline-none`}
                />

                <label className="inline-flex items-center gap-1.5 text-[10.5px] font-bold cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoCropShorts}
                    onChange={(e) => setAutoCropShorts(e.target.checked)}
                    className="accent-[#00985f]"
                  />
                  <span>Shorts ortasını kırp</span>
                </label>

                <button
                  type="button"
                  disabled={isSavingOrSending}
                  onClick={() => void handleSaveSettingsOnly()}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-[11px] font-black cursor-pointer shadow-xs"
                >
                  💾 Mesajları, MP3&apos;ü &amp; Hedefi Kaydet
                </button>
              </div>

              {statusNotice && (
                <div className="px-3 py-1.5 rounded-xl bg-[#00985f]/15 border border-[#00985f]/50 text-[#26d07c] text-[11px] font-black text-center">
                  {statusNotice}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* HEDEFTEKİ YARIŞMACININ EKRANINDA PATLAYAN GÖRSEL + MP3 KARTI */}
      {activePopup && (
        <div
          onClick={closeActivePopup}
          className="fixed inset-0 z-[340] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`etml-reaction-card-pop relative w-full max-w-[335px] rounded-3xl border-2 ${
              activePopup.mood === 'SNICKER_DOG'
                ? 'border-[#26d07c] bg-[#10161f] shadow-[0_20px_60px_rgba(0,152,95,0.55)]'
                : 'border-rose-500 bg-[#181118] shadow-[0_20px_60px_rgba(225,29,72,0.55)]'
            } text-white overflow-hidden`}
          >
            <div
              className={`px-3.5 py-2 flex items-center justify-between gap-2 text-[10.5px] font-black tracking-wide ${
                activePopup.mood === 'SNICKER_DOG'
                  ? 'bg-gradient-to-r from-[#00985f] to-emerald-700 text-white'
                  : 'bg-gradient-to-r from-rose-600 to-amber-600 text-white'
              }`}
            >
              <span className="truncate">
                {activePopup.badge ||
                  (activePopup.mood === 'SNICKER_DOG'
                    ? 'ETML CANLI MERKEZ'
                    : 'ETML SON DAKİKA !!')}
              </span>

              <div className="flex items-center gap-1.5 shrink-0">
                {activePopup.audioOverride && (
                  <button
                    type="button"
                    onClick={() =>
                      void playCustomOrFallbackAudio(
                        activePopup.audioOverride,
                        activePopup.mood
                      )
                    }
                    title="Sesi Tekrar Çal"
                    className="px-2 py-0.5 rounded-full bg-black/30 hover:bg-black/50 text-white text-[10px] font-black cursor-pointer"
                  >
                    🔊
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeActivePopup}
                  className="w-5 h-5 rounded-full bg-black/30 text-white text-[10px] font-black flex items-center justify-center cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div
              className={`relative w-full h-[320px] bg-zinc-900 flex items-center justify-center overflow-hidden ${
                activePopup.mood === 'SHOCK_TURTLE' ? 'etml-turtle-shake' : ''
              }`}
            >
              {activePopup.mood === 'SNICKER_DOG' ? (
                !dogImgMissing || activePopup.imgOverride?.startsWith('data:') ? (
                  <img
                    src={activeImgSrc}
                    alt="Tepki"
                    onError={() => setDogImgMissing(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-7xl">🐶🤭</div>
                )
              ) : !turtleImgMissing || activePopup.imgOverride?.startsWith('data:') ? (
                <img
                  src={activeImgSrc}
                  alt="Tepki"
                  onError={() => setTurtleImgMissing(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-7xl">🐢😳</div>
              )}

              {activePopup.bubble && (
                <div
                  className={`etml-comic-bang pointer-events-none absolute top-3 right-3 px-3 py-1 rounded-2xl bg-white text-slate-950 border-[3px] border-slate-950 font-black leading-none ${
                    activePopup.mood === 'SHOCK_TURTLE'
                      ? 'text-2xl shadow-[4px_4px_0px_#e11d48]'
                      : 'text-sm shadow-[4px_4px_0px_#00985f]'
                  }`}
                >
                  {activePopup.bubble}
                </div>
              )}

              {audioBlockedTapNeeded && activePopup.audioOverride && (
                <button
                  type="button"
                  onClick={() =>
                    void playCustomOrFallbackAudio(
                      activePopup.audioOverride,
                      activePopup.mood
                    )
                  }
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-amber-400 text-slate-950 font-black text-xs shadow-xl animate-bounce cursor-pointer"
                >
                  🔊 Sesi Dinlemek İçin Dokun
                </button>
              )}
            </div>

            {(activePopup.headline || activePopup.subline || activePopup.footerNote) && (
              <div className="p-4 text-center space-y-1.5">
                {activePopup.headline && (
                  <div className="text-[15px] font-black leading-snug">
                    {activePopup.headline}
                  </div>
                )}
                {activePopup.subline && (
                  <p className="text-xs text-slate-200 font-semibold leading-relaxed whitespace-pre-line">
                    {activePopup.subline}
                  </p>
                )}
                {activePopup.footerNote && (
                  <div className="pt-1 text-[10px] font-extrabold text-amber-400/90">
                    {activePopup.footerNote}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}