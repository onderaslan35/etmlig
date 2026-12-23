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
}

type ReactionMood = 'SNICKER_DOG' | 'SHOCK_TURTLE';
type TargetScope = 'ONLY_ME' | 'ALL' | 'CUSTOM';

interface CustomMoodTexts {
  badge: string;
  headline: string;
  subline: string;
  bubble: string;
}

interface ReactionBurstPayload {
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
  imgDataUrl?: string;
}

interface PersistedStudioState {
  type: 'OnderReactionConfigV2';
  updatedAtMs: number;
  autoLateGoalEnabled: boolean;
  soundEnabled: boolean;
  targetScope: TargetScope;
  targetUserIds: string[];
  dogTexts: CustomMoodTexts;
  turtleTexts: CustomMoodTexts;
  dogImg?: string;
  turtleImg?: string;
  lastBurst?: ReactionBurstPayload | null;
}

interface ActiveReactionPopup {
  mood: ReactionMood;
  badge: string;
  headline: string;
  subline: string;
  bubble: string;
  footerNote: string;
  imgOverride?: string;
}

const STUDIO_DB_ROW_ID = 0;
const BROADCAST_CHANNEL_NAME = 'etml-onder-reactions-live-v2';
const LOCAL_CONFIG_KEY = 'etml_onder_reaction_cfg_v2';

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

// Yatay ekran görüntüsünde Shorts çerçevesini otomatik kırpar ve tüm cihazlara hızlı gitmesi için optimize eder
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

        const maxOutH = 390;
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
        resolve(canvas.toDataURL('image/jpeg', 0.74));
      };
      img.onerror = () => reject(new Error('Görsel okunamadı'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Dosya okunamadı'));
    reader.readAsDataURL(file);
  });
}

function playComicReactionTone(mood: ReactionMood) {
  try {
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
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
  isLight
}: OnderReactionStudioProps) {
  const currentUserId = useMemo(() => {
    if (!session || session.role !== 'player' || !session.userId) return '';
    return String(session.userId).trim();
  }, [session]);

  // YÖNETİM PANELİ YALNIZCA ÖNDER ASLAN'A AÇIKTIR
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

  // Ayarlanabilir Durumlar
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

  const [activePopup, setActivePopup] = useState<ActiveReactionPopup | null>(null);

  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const channelRef = useRef<any>(null);
  const prevScoresWatchRef = useRef<Record<string, string>>({});
  const watchSeededRef = useRef<boolean>(false);
  const hydratedConfigTsRef = useRef<number>(0);

  // Tüm aktif yarışmacı listesi (Alfabetik)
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

  const showReactionPopup = useCallback(
    (popup: ActiveReactionPopup, playSoundNow: boolean) => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
      setActivePopup(popup);
      if (playSoundNow) {
        playComicReactionTone(popup.mood);
      }
      dismissTimerRef.current = setTimeout(() => {
        setActivePopup(null);
      }, 7500);
    },
    []
  );

  // Gelen ayar veya anlık gönderim paketini işle
  const applyIncomingStudioPacket = useCallback(
    (pkt: PersistedStudioState, fromRealtimeBurst = false) => {
      if (!pkt || pkt.type !== 'OnderReactionConfigV2') return;

      if (pkt.updatedAtMs >= hydratedConfigTsRef.current) {
        hydratedConfigTsRef.current = pkt.updatedAtMs;
        setAutoLateGoalEnabled(Boolean(pkt.autoLateGoalEnabled));
        setSoundEnabled(pkt.soundEnabled !== false);
        setTargetScope(pkt.targetScope || 'ONLY_ME');
        setSelectedUserIds(Array.isArray(pkt.targetUserIds) ? pkt.targetUserIds : []);
        if (pkt.dogTexts) setDogTexts(pkt.dogTexts);
        if (pkt.turtleTexts) setTurtleTexts(pkt.turtleTexts);
        if (pkt.dogImg) {
          setDogImgSrc(pkt.dogImg);
          setDogImgMissing(false);
        }
        if (pkt.turtleImg) {
          setTurtleImgSrc(pkt.turtleImg);
          setTurtleImgMissing(false);
        }
      }

      // Anlık gönderilmiş tepki varsa ve bu yarışmacı hedef listesindeyse 1 kez göster
      const burst = pkt.lastBurst;
      if (burst && burst.burstId && currentUserId) {
        const ageMs = Date.now() - Number(burst.createdAtMs || 0);
        const maxAgeMs = fromRealtimeBurst ? 60_000 : 6 * 3600_000;
        if (ageMs <= maxAgeMs && isUserTargeted(currentUserId, burst.targetScope, burst.targetUserIds)) {
          const seenKey = `etml_seen_reaction_burst_${currentUserId}`;
          let alreadySeen = false;
          try {
            alreadySeen = localStorage.getItem(seenKey) === burst.burstId;
          } catch {}

          if (!alreadySeen) {
            try {
              localStorage.setItem(seenKey, burst.burstId);
            } catch {}

            const fallbackImg =
              burst.mood === 'SNICKER_DOG'
                ? pkt.dogImg || dogImgSrc
                : pkt.turtleImg || turtleImgSrc;

            showReactionPopup(
              {
                mood: burst.mood,
                badge: burst.badge,
                headline: burst.headline,
                subline: burst.subline,
                bubble: burst.bubble,
                footerNote: burst.footerNote || '',
                imgOverride: burst.imgDataUrl || fallbackImg
              },
              pkt.soundEnabled !== false
            );
          }
        }
      }
    },
    [currentUserId, dogImgSrc, turtleImgSrc, showReactionPopup]
  );

  // İlk açılışta kayıtlı ayarları ve varsa bekleyen tepkiyi yükle + Realtime Broadcast kanalını dinle
  useEffect(() => {
    if (!currentUserId) return;

    // 1) Yerel yedekten hızlı yükle
    try {
      const rawLocal = localStorage.getItem(LOCAL_CONFIG_KEY);
      if (rawLocal) {
        const parsed = JSON.parse(rawLocal);
        if (parsed?.type === 'OnderReactionConfigV2') {
          applyIncomingStudioPacket(parsed, false);
        }
      }
    } catch {}

    // 2) Ortak sunucu satırından (live_matches id=0) tüm yarışmacılar için ayarları çek
    supabase
      .from('live_matches')
      .select('id, events')
      .eq('id', STUDIO_DB_ROW_ID)
      .maybeSingle()
      .then(({ data }) => {
        if (!data?.events) return;
        try {
          const parsed =
            typeof data.events === 'string' ? JSON.parse(data.events) : data.events;
          if (parsed?.type === 'OnderReactionConfigV2') {
            applyIncomingStudioPacket(parsed, false);
          }
        } catch {}
      });

    // 3) Canlı anlık yayın kanalı (Online olan seçili yarışmacılarda saniyesinde patlar)
    const ch = supabase
      .channel(BROADCAST_CHANNEL_NAME)
      .on('broadcast', { event: 'onder-reaction-sync' }, (msg: any) => {
        const pkt = msg?.payload as PersistedStudioState;
        if (pkt?.type === 'OnderReactionConfigV2') {
          applyIncomingStudioPacket(pkt, true);
        }
      })
      .subscribe();

    channelRef.current = ch;

    return () => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
      supabase.removeChannel(ch);
      channelRef.current = null;
    };
  }, [currentUserId]);

  // page.tsx üzerindeki mevcut liveMap realtime akışından id=0 güncellenirse anında yakala
  useEffect(() => {
    const row0 = liveMap?.[String(STUDIO_DB_ROW_ID)];
    if (!row0?.events) return;
    try {
      const parsed =
        typeof row0.events === 'string' ? JSON.parse(row0.events) : row0.events;
      if (parsed?.type === 'OnderReactionConfigV2') {
        applyIncomingStudioPacket(parsed, false);
      }
    } catch {}
  }, [liveMap?.[String(STUDIO_DB_ROW_ID)]?.events, applyIncomingStudioPacket]);

  // 80'+ CANLI SON DAKİKA GOLÜ OTOMATİK TETİKLEYİCİ (Seçili yarışmacılarda çalışır)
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
        // 80'+ dakikada yarışmacının tutan skoru yandı -> Şok Kaplumbağa
        showReactionPopup(
          {
            mood: 'SHOCK_TURTLE',
            badge: turtleTexts.badge || '90+ • UZATMA ŞOKU !!',
            headline: turtleTexts.headline,
            subline: turtleTexts.subline,
            bubble: turtleTexts.bubble,
            footerNote: matchTitle,
            imgOverride: turtleImgSrc
          },
          soundEnabled
        );
      } else if (prevScore !== myPred && curScore === myPred) {
        // 80'+ dakikada yarışmacı son dakika golüyle tam isabet yakaladı -> Kıs Kıs Gülen Köpek
        showReactionPopup(
          {
            mood: 'SNICKER_DOG',
            badge: dogTexts.badge || '90+ • SON DAKİKA İSABETİ',
            headline: dogTexts.headline,
            subline: dogTexts.subline,
            bubble: dogTexts.bubble,
            footerNote: matchTitle,
            imgOverride: dogImgSrc
          },
          soundEnabled
        );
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
    soundEnabled,
    showReactionPopup
  ]);

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(''), 4000);
  };

  const buildCurrentStatePacket = (
    burstToAttach: ReactionBurstPayload | null = null
  ): PersistedStudioState => {
    const nowTs = Date.now();
    return {
      type: 'OnderReactionConfigV2',
      updatedAtMs: nowTs,
      autoLateGoalEnabled,
      soundEnabled,
      targetScope,
      targetUserIds: selectedUserIds,
      dogTexts,
      turtleTexts,
      dogImg: dogImgSrc.startsWith('data:') ? dogImgSrc : undefined,
      turtleImg: turtleImgSrc.startsWith('data:') ? turtleImgSrc : undefined,
      lastBurst: burstToAttach
    };
  };

  const persistAndBroadcastPacket = async (
    pkt: PersistedStudioState,
    noticeText: string
  ) => {
    if (!isStrictlyOnder) return;
    setIsSavingOrSending(true);
    try {
      hydratedConfigTsRef.current = pkt.updatedAtMs;
      try {
        localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(pkt));
      } catch {}

      // 1) Anlık Broadcast ile açık ekranlara gönder
      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'onder-reaction-sync',
          payload: pkt
        });
      }

      // 2) Ortak satıra kaydet (Sonradan giren seçili yarışmacılarda ve 80'+ oto kuralında çalışması için)
      const nowDt = new Date();
      const tStr = `${String(nowDt.getHours()).padStart(2, '0')}:${String(
        nowDt.getMinutes()
      ).padStart(2, '0')}:${String(nowDt.getSeconds()).padStart(2, '0')}`;

      await supabase.from('live_matches').upsert(
        [
          {
            id: STUDIO_DB_ROW_ID,
            home_score: '-',
            away_score: '-',
            status: 'NOT_STARTED',
            elapsed: 0,
            updated_by: 'ONDER_STUDIO',
            updated_at: tStr,
            events: JSON.stringify(pkt)
          }
        ],
        { onConflict: 'id' }
      );

      flashNotice(noticeText);
    } catch {
      flashNotice('⚠️ Kaydedildi (Yerel & Anlık Kanal)');
    } finally {
      setIsSavingOrSending(false);
    }
  };

  // Sadece Önder Aslan'ın kendi ekranında test önizlemesi (Kimseye gitmez)
  const handlePreviewOnlyMe = (mood: ReactionMood) => {
    if (!isStrictlyOnder) return;
    const t = mood === 'SNICKER_DOG' ? dogTexts : turtleTexts;
    showReactionPopup(
      {
        mood,
        badge: t.badge,
        headline: t.headline,
        subline: t.subline,
        bubble: t.bubble,
        footerNote: footerCustomNote || '🔒 Test Önizlemesi (Sadece Sen Görüyorsun)',
        imgOverride: mood === 'SNICKER_DOG' ? dogImgSrc : turtleImgSrc
      },
      soundEnabled
    );
  };

  // Seçili yarışmacılara (1 kişi, çoklu kişi veya herkes) anında gönder
  const handleSendReactionToTargets = async (mood: ReactionMood) => {
    if (!isStrictlyOnder) return;

    if (targetScope === 'CUSTOM' && selectedUserIds.length === 0) {
      alert('Lütfen listeden en az 1 yarışmacı seçin veya "Tüm Yarışmacılar" seçeneğini işaretleyin.');
      return;
    }

    const t = mood === 'SNICKER_DOG' ? dogTexts : turtleTexts;
    const imgToUse = mood === 'SNICKER_DOG' ? dogImgSrc : turtleImgSrc;

    if (targetScope === 'ONLY_ME') {
      handlePreviewOnlyMe(mood);
      return;
    }

    const burstId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const burst: ReactionBurstPayload = {
      burstId,
      createdAtMs: Date.now(),
      mood,
      badge: t.badge,
      headline: t.headline,
      subline: t.subline,
      bubble: t.bubble,
      footerNote: footerCustomNote.trim(),
      targetScope,
      targetUserIds: selectedUserIds,
      imgDataUrl: imgToUse.startsWith('data:') ? imgToUse : undefined
    };

    const targetLabel =
      targetScope === 'ALL'
        ? `Tüm Yarışmacılara (${sortedContestants.length} kişi)`
        : `${selectedUserIds.length} Seçili Yarışmacıya`;

    // Önder de hedef içindeyse kendi ekranında da anında görsün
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
          imgOverride: imgToUse
        },
        soundEnabled
      );
    }

    const pkt = buildCurrentStatePacket(burst);
    await persistAndBroadcastPacket(pkt, `✅ Tepki ${targetLabel} gönderildi!`);
  };

  const handleSaveSettingsOnly = async () => {
    if (!isStrictlyOnder) return;
    const pkt = buildCurrentStatePacket(null);
    const scopeSummary =
      targetScope === 'ALL'
        ? 'Tüm Yarışmacılar'
        : targetScope === 'CUSTOM'
        ? `${selectedUserIds.length} Seçili Yarışmacı`
        : 'Sadece Önder Aslan';
    await persistAndBroadcastPacket(
      pkt,
      `💾 Mesajlar ve hedef ayarı kaydedildi (${scopeSummary})`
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
      if (target === 'SNICKER_DOG') {
        setDogImgSrc(dataUrl);
        setDogImgMissing(false);
      } else {
        setTurtleImgSrc(dataUrl);
        setTurtleImgMissing(false);
      }
      flashNotice('📷 Görsel hazırlandı! "Ayarları Kaydet" veya "Gönder" ile mühürleyebilirsin.');
    } catch {}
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

      {/* YÖNETİM PANELİ: SADECE ÖNDER ASLAN'DA GÖRÜNÜR */}
      {isStrictlyOnder && (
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
                ESPRİ &amp; TEPKİ YÖNETİM STÜDYOSU (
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
              {/* 1. BÖLÜM: KİMLERE GÖNDERİLSİN / AYARLANSIN? */}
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
                      {soundEnabled ? '🔊 Efekt Sesi: Açık' : '🔇 Efekt Sesi: Kapalı'}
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

                {/* 3 HEDEF MODU BUTONU */}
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

                {/* YARIŞMACI LİSTESİ (TEK TEK VEYA ÇOKLU SEÇİM) */}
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

                    {/* SEÇİLİ KİŞİ ROZETLERİ */}
                    {selectedUserIds.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        {selectedUserIds.map((uid) => {
                          const nm = formatContestantLabel(
                            accountsMap[uid]?.name || uid
                          );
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

                    {/* TÜM YARIŞMACILAR SEÇİM KUTUSU */}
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

              {/* 2. BÖLÜM: KENDİ MESAJ KUTULARIN (KÖPEK & KAPLUMBAĞA TAMAMEN SENİN KALEMİNDEN) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* KART A: KIS KIS GÜLEN KÖPEK MESAJ KUTULARI */}
                <div
                  className={`rounded-xl border ${ui.divider} ${ui.subBg} p-3 flex flex-col gap-2`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-xs text-[#26d07c]">
                      🐶 Kıs Kıs Gülen Köpek Kutusu
                    </span>
                    <label className="px-2 py-0.5 rounded-md bg-black/25 hover:bg-black/40 text-[10px] font-bold cursor-pointer">
                      📷 Görsel Seç
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleUploadImage(e, 'SNICKER_DOG')}
                        className="hidden"
                      />
                    </label>
                  </div>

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

                  <div className="grid grid-cols-[auto_1fr] gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => handlePreviewOnlyMe('SNICKER_DOG')}
                      className={`px-2.5 py-2 rounded-xl border text-[10.5px] font-black cursor-pointer ${ui.pillIdle}`}
                      title="Kimseye göndermeden sadece kendi ekranında gör"
                    >
                      👁️ Test
                    </button>
                    <button
                      type="button"
                      disabled={isSavingOrSending}
                      onClick={() => handleSendReactionToTargets('SNICKER_DOG')}
                      className="py-2 px-3 rounded-xl bg-[#00985f] hover:bg-[#00b06f] disabled:opacity-50 text-white font-black text-[11px] cursor-pointer shadow-xs"
                    >
                      🚀 Seçili Hedefe Gönder
                    </button>
                  </div>
                </div>

                {/* KART B: ŞOK KAPLUMBAĞA MESAJ KUTULARI */}
                <div
                  className={`rounded-xl border ${ui.divider} ${ui.subBg} p-3 flex flex-col gap-2`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-xs text-rose-400">
                      🐢 Şok Kaplumbağa Kutusu
                    </span>
                    <label className="px-2 py-0.5 rounded-md bg-black/25 hover:bg-black/40 text-[10px] font-bold cursor-pointer">
                      📷 Görsel Seç
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleUploadImage(e, 'SHOCK_TURTLE')}
                        className="hidden"
                      />
                    </label>
                  </div>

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

                  <div className="grid grid-cols-[auto_1fr] gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => handlePreviewOnlyMe('SHOCK_TURTLE')}
                      className={`px-2.5 py-2 rounded-xl border text-[10.5px] font-black cursor-pointer ${ui.pillIdle}`}
                      title="Kimseye göndermeden sadece kendi ekranında gör"
                    >
                      👁️ Test
                    </button>
                    <button
                      type="button"
                      disabled={isSavingOrSending}
                      onClick={() => handleSendReactionToTargets('SHOCK_TURTLE')}
                      className="py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-black text-[11px] cursor-pointer shadow-xs"
                    >
                      🚀 Seçili Hedefe Gönder
                    </button>
                  </div>
                </div>
              </div>

              {/* ALT SATIR: İSTEĞE BAĞLI MAÇ/İMZA NOTU + AYARLARI MÜHÜRLE BUTONU */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <input
                  type="text"
                  value={footerCustomNote}
                  onChange={(e) => setFooterCustomNote(e.target.value)}
                  placeholder="İsteğe bağlı en alt küçük not / maç adı (boş bırakabilirsin)..."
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
                  onClick={handleSaveSettingsOnly}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-[11px] font-black cursor-pointer shadow-xs"
                >
                  💾 Mesajları &amp; Hedef Kuralını Kaydet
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

      {/* HEDEFTEKİ YARIŞMACININ EKRANINDA AÇILAN ESPRİ KARTI */}
      {activePopup && (
        <div
          onClick={() => setActivePopup(null)}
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
            {/* ÜST ŞERİT */}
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
              <button
                type="button"
                onClick={() => setActivePopup(null)}
                className="w-5 h-5 rounded-full bg-black/30 text-white text-[10px] font-black flex items-center justify-center cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            {/* GÖRSEL SAHNESİ */}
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
            </div>

            {/* SENİN YAZDIĞIN BAŞLIK VE ALT MESAJ KUTUSU */}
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