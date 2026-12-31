'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/utils/supabase';
import { getClubLogoUrl } from '@/components/FavoriteTeamSelector';
import type { PortalSession } from '@/components/PortalAuthGate';

type ReactionsMap = Record<string, string[]>;

interface ChatMessageRow {
  id: number;
  sender_id: string;
  sender_name: string;
  sender_team: string;
  recipient_id: string | null;
  recipient_name?: string | null;
  message: string;
  reply_to_id?: number | null;
  reply_to_sender?: string | null;
  reply_to_text?: string | null;
  reactions?: ReactionsMap | null;
  created_at: string;
}

interface ReplyDraftTarget {
  id: number;
  senderName: string;
  text: string;
}

interface OnlineMember {
  userId: string;
  name: string;
  favTeam: string;
}

interface Etml54LiveChatProps {
  eliteSession: PortalSession;
  eliteAccountsMap: Record<string, { name: string; favTeam: string }>;
  isLight: boolean;
  nameCaseMode: 'corporate' | 'upper';
  showFloatingTrigger?: boolean;
}

type ChatViewTab = 'GENEL' | 'KISILER' | 'OZEL';

const EXCLUDED_CHAT_UIDS = new Set(['mankoman', '262829']);
const REACTION_BAR_EMOJIS = ['❤️', '🔥', '👏', '😂', '👍', '⚽', '🎯'];
const QUICK_EMOJIS = ['⚽', '🔥', '🎯', '👏', '😂', '😱', '🧿', '☕', '💪', '🏆'];
const EXTRA_EMOJIS = [
  '😀', '😎', '🥳', '🤔', '😤', '😭', '🤣', '🙌', '🤝', '👍',
  '👎', '❤️', '💛', '💙', '🦅', '🦁', '🐤', '⚡', '🚨', '💯'
];

const CHAT_SCALE_MAP: Record<number, number> = {
  [-3]: 0.85,
  [-2]: 0.9,
  [-1]: 0.95,
  [0]: 1,
  [1]: 1.08,
  [2]: 1.16,
  [3]: 1.25,
  [4]: 1.35,
  [5]: 1.46
};

const SELECT_CHAT_COLS =
  'id, sender_id, sender_name, sender_team, recipient_id, recipient_name, message, reply_to_id, reply_to_sender, reply_to_text, reactions, created_at';

function normSearchTr(raw: string): string {
  return String(raw || '')
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C')
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatMemberName(raw: string, mode: 'corporate' | 'upper'): string {
  const clean = String(raw || '')
    .replace(/(🏆|🇹🇷)+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  if (mode === 'upper') return clean.toLocaleUpperCase('tr-TR');
  return clean
    .toLocaleLowerCase('tr-TR')
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1))
    .join(' ');
}

function formatChatTime(iso: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit'
  });
}

function normalizeReactions(raw: any): ReactionsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: ReactionsMap = {};
  Object.entries(raw).forEach(([emo, arr]) => {
    if (Array.isArray(arr)) {
      const cleaned = arr.map((x) => String(x || '').trim()).filter(Boolean);
      if (cleaned.length > 0) out[emo] = cleaned;
    }
  });
  return out;
}

function computeOptimisticReactions(
  curRaw: ReactionsMap | null | undefined,
  uid: string,
  emoji: string
): ReactionsMap {
  const cur = normalizeReactions(curRaw);
  const hadSame = Array.isArray(cur[emoji]) && cur[emoji].includes(uid);
  const next: ReactionsMap = {};

  Object.entries(cur).forEach(([k, users]) => {
    const filtered = users.filter((u) => u !== uid);
    if (filtered.length > 0) next[k] = filtered;
  });

  if (!hadSame) {
    next[emoji] = [...(next[emoji] || []), uid];
  }
  return next;
}

export default function Etml54LiveChat({
  eliteSession,
  eliteAccountsMap,
  isLight,
  nameCaseMode,
  showFloatingTrigger = false
}: Etml54LiveChatProps) {
  const myUid = String(eliteSession?.userId || '').trim();
  const isValidEliteUid = Boolean(
    myUid &&
      eliteSession?.role === 'player' &&
      !EXCLUDED_CHAT_UIDS.has(myUid) &&
      !/^G[0-9A-F]{9}$/.test(myUid)
  );

  const myAccount = eliteAccountsMap[myUid];
  const myName = myAccount?.name || eliteSession.name || myUid;
  const myFavTeam = myAccount?.favTeam || eliteSession.favoriteTeam || '';

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [viewTab, setViewTab] = useState<ChatViewTab>('GENEL');
  const [dmPartnerUid, setDmPartnerUid] = useState<string | null>(null);
  const [memberSearch, setMemberSearch] = useState<string>('');

  const [showOnlineList, setShowOnlineList] = useState<boolean>(true);
  const [showEmojiTray, setShowEmojiTray] = useState<boolean>(false);

  const [chatScaleStep, setChatScaleStep] = useState<number>(0);
  const [chatSoundOn, setChatSoundOn] = useState<boolean>(true);

  const [generalMessages, setGeneralMessages] = useState<ChatMessageRow[]>([]);
  const [dmMessages, setDmMessages] = useState<ChatMessageRow[]>([]);
  const [onlineMembers, setOnlineMembers] = useState<OnlineMember[]>([]);

  const [unreadGeneral, setUnreadGeneral] = useState<number>(0);
  const [unreadDmMap, setUnreadDmMap] = useState<Record<string, number>>({});

  const [draft, setDraft] = useState<string>('');
  const [replyTarget, setReplyTarget] = useState<ReplyDraftTarget | null>(null);
  const [reactionMenuMsgId, setReactionMenuMsgId] = useState<number | null>(null);
  const [swipeVisual, setSwipeVisual] = useState<{ id: number; offset: number } | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<number | null>(null);

  const [sending, setSending] = useState<boolean>(false);
  const [sendErr, setSendErr] = useState<string>('');

  const channelRef = useRef<any>(null);
  const isOpenRef = useRef<boolean>(false);
  isOpenRef.current = isOpen;

  const viewTabRef = useRef<ChatViewTab>('GENEL');
  viewTabRef.current = viewTab;

  const dmPartnerUidRef = useRef<string | null>(null);
  dmPartnerUidRef.current = dmPartnerUid;

  const chatSoundOnRef = useRef<boolean>(true);
  chatSoundOnRef.current = chatSoundOn;

  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastSoundAtMsRef = useRef<number>(0);
  const lastSeenIdRef = useRef<number>(0);
  const lastSendMsRef = useRef<number>(0);
  const listBottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const menuOpenedAtMsRef = useRef<number>(0);
  const lastTouchAtMsRef = useRef<number>(0);

  const touchGestureRef = useRef<{
    msg: ChatMessageRow | null;
    dispName: string;
    startX: number;
    startY: number;
    offset: number;
    swiping: boolean;
    vibratedSwipe: boolean;
    longPressFired: boolean;
    timer: ReturnType<typeof setTimeout> | null;
  }>({
    msg: null,
    dispName: '',
    startX: 0,
    startY: 0,
    offset: 0,
    swiping: false,
    vibratedSwipe: false,
    longPressFired: false,
    timer: null
  });

  const totalUnreadDm = useMemo(
    () => Object.values(unreadDmMap).reduce((sum, n) => sum + (Number(n) || 0), 0),
    [unreadDmMap]
  );
  const totalUnreadAll = unreadGeneral + totalUnreadDm;

  const onlineUidSet = useMemo(() => {
    const s = new Set<string>([myUid]);
    onlineMembers.forEach((m) => s.add(m.userId));
    return s;
  }, [onlineMembers, myUid]);

  const effectiveOnlineCount = useMemo(
    () => Math.max(1, onlineMembers.length),
    [onlineMembers.length]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent('etml54-chat-status', {
        detail: {
          onlineCount: effectiveOnlineCount,
          unreadCount: totalUnreadAll,
          soundOn: chatSoundOn
        }
      })
    );
  }, [effectiveOnlineCount, totalUnreadAll, chatSoundOn]);

  useEffect(() => {
    try {
      const savedChatStep = localStorage.getItem('etml54_chat_scale_step');
      const rawStep = Number(savedChatStep !== null ? savedChatStep : '0');
      if (!Number.isNaN(rawStep) && rawStep >= -3 && rawStep <= 5) {
        setChatScaleStep(rawStep);
      }

      if (localStorage.getItem('etml54_chat_sound_on') === '0') {
        setChatSoundOn(false);
      }
    } catch {}

    const onOpenRequest = () => setIsOpen(true);
    const onPrefsSync = () => {
      try {
        const sOn = localStorage.getItem('etml54_chat_sound_on') !== '0';
        setChatSoundOn(sOn);
        chatSoundOnRef.current = sOn;
      } catch {}
    };

    window.addEventListener('etml54-open-chat', onOpenRequest);
    window.addEventListener('etml54-chat-prefs-changed', onPrefsSync);
    return () => {
      window.removeEventListener('etml54-open-chat', onOpenRequest);
      window.removeEventListener('etml54-chat-prefs-changed', onPrefsSync);
    };
  }, []);

  useEffect(() => {
    if (!isValidEliteUid || typeof window === 'undefined') return;
    const unlockAudio = () => {
      try {
        const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new Ctx();
        }
        if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
          audioCtxRef.current.resume().catch(() => {});
        }
      } catch {}
    };

    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, [isValidEliteUid]);

  const playFirtFirtSound = useCallback((isPreview = false) => {
    if (!isPreview && !chatSoundOnRef.current) return;

    const nowTs = Date.now();
    if (!isPreview && nowTs - lastSoundAtMsRef.current < 1100) return;
    lastSoundAtMsRef.current = nowTs;

    try {
      if (!isPreview && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([30, 50, 30]);
      }

      const Ctx =
        typeof window !== 'undefined'
          ? (window as any).AudioContext || (window as any).webkitAudioContext
          : null;
      if (!Ctx) return;

      if (!audioCtxRef.current) {
        audioCtxRef.current = new Ctx();
      }
      const ctx = audioCtxRef.current!;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const triggerSingleFirt = (startOffset: number, pitchBoost: number) => {
        const t0 = ctx.currentTime + startOffset;
        const dur = 0.085;

        const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * dur));
        const noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < sampleCount; i++) {
          output[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
        }

        const noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = noiseBuffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.setValueAtTime(3.2, t0);
        filter.frequency.setValueAtTime(680 * pitchBoost, t0);
        filter.frequency.exponentialRampToValueAtTime(2500 * pitchBoost, t0 + 0.045);
        filter.frequency.exponentialRampToValueAtTime(1150 * pitchBoost, t0 + dur);

        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.001, t0);
        noiseGain.gain.linearRampToValueAtTime(0.22, t0 + 0.014);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

        noiseSrc.connect(filter);
        filter.connect(noiseGain);
        noiseGain.connect(ctx.destination);
        noiseSrc.start(t0);
        noiseSrc.stop(t0 + dur);

        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520 * pitchBoost, t0);
        osc.frequency.exponentialRampToValueAtTime(1280 * pitchBoost, t0 + 0.055);
        osc.frequency.exponentialRampToValueAtTime(860 * pitchBoost, t0 + dur);

        oscGain.gain.setValueAtTime(0.001, t0);
        oscGain.gain.linearRampToValueAtTime(0.13, t0 + 0.012);
        oscGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

        osc.connect(oscGain);
        oscGain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + dur);
      };

      triggerSingleFirt(0, 1.0);
      triggerSingleFirt(0.125, 1.15);
    } catch {}
  }, []);

  const changeChatScaleStep = (nextStep: number) => {
    const clamped = Math.max(-3, Math.min(5, nextStep));
    setChatScaleStep(clamped);
    try {
      localStorage.setItem('etml54_chat_scale_step', String(clamped));
    } catch {}
  };

  const toggleChatSound = () => {
    const next = !chatSoundOn;
    setChatSoundOn(next);
    chatSoundOnRef.current = next;
    try {
      localStorage.setItem('etml54_chat_sound_on', next ? '1' : '0');
      window.dispatchEvent(new Event('etml54-chat-prefs-changed'));
    } catch {}
    if (next) {
      playFirtFirtSound(true);
    }
  };

  const chatZoomValue = CHAT_SCALE_MAP[chatScaleStep] || 1;

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    setTimeout(() => {
      listBottomRef.current?.scrollIntoView({ behavior, block: 'end' });
    }, 45);
  }, []);

  const activateReplyToMessage = useCallback((msg: ChatMessageRow, dispSender: string) => {
    setReactionMenuMsgId(null);
    setReplyTarget({
      id: Number(msg.id),
      senderName: dispSender,
      text: String(msg.message || '').slice(0, 120)
    });
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
  }, []);

  const jumpToQuotedMessage = (targetId?: number | null) => {
    const numId = Number(targetId || 0);
    if (!numId) return;
    const el = document.getElementById(`etml-chat-msg-${numId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(numId);
      setTimeout(() => {
        setHighlightedMsgId((cur) => (cur === numId ? null : cur));
      }, 1800);
    }
  };

  const openPrivateChatWith = (targetUid: string) => {
    const clean = String(targetUid || '').trim();
    if (!clean || clean === myUid || EXCLUDED_CHAT_UIDS.has(clean)) return;
    setDmPartnerUid(clean);
    setViewTab('OZEL');
    setReplyTarget(null);
    setReactionMenuMsgId(null);
    setSendErr('');
    setUnreadDmMap((prev) => {
      if (!prev[clean]) return prev;
      const copy = { ...prev };
      delete copy[clean];
      return copy;
    });
    scrollToBottom('auto');
  };

  const switchToGeneral = () => {
    setViewTab('GENEL');
    setUnreadGeneral(0);
    setReplyTarget(null);
    setReactionMenuMsgId(null);
    setSendErr('');
    scrollToBottom('auto');
  };

  const applyReactionUpdateLocal = useCallback((msgId: number, nextReactions: ReactionsMap) => {
    const cleanMap = normalizeReactions(nextReactions);
    setGeneralMessages((prev) =>
      prev.map((m) => (Number(m.id) === msgId ? { ...m, reactions: cleanMap } : m))
    );
    setDmMessages((prev) =>
      prev.map((m) => (Number(m.id) === msgId ? { ...m, reactions: cleanMap } : m))
    );
  }, []);

  const handleToggleReaction = async (msg: ChatMessageRow, emoji: string) => {
    if (!isValidEliteUid) return;
    const msgId = Number(msg.id);
    setReactionMenuMsgId(null);

    const optimistic = computeOptimisticReactions(msg.reactions, myUid, emoji);
    applyReactionUpdateLocal(msgId, optimistic);

    try {
      let confirmedReactions = optimistic;
      const { data: rpcData, error: rpcErr } = await supabase.rpc(
        'toggle_etml54_chat_reaction',
        {
          p_msg_id: msgId,
          p_user_id: myUid,
          p_emoji: emoji
        }
      );

      if (!rpcErr && rpcData && typeof rpcData === 'object') {
        confirmedReactions = normalizeReactions(rpcData);
        applyReactionUpdateLocal(msgId, confirmedReactions);
      } else {
        await supabase
          .from('etml54_chat_messages')
          .update({ reactions: optimistic })
          .eq('id', msgId);
      }

      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'react_msg',
          payload: {
            id: msgId,
            reactions: confirmedReactions,
            recipient_id: msg.recipient_id || null,
            sender_id: msg.sender_id
          }
        });
      }
    } catch {}
  };

  const loadMessagesFromDb = useCallback(
    async (onlyAfterId = 0) => {
      if (!isValidEliteUid) return;

      try {
        if (onlyAfterId > 0) {
          const [genRes, dmRes] = await Promise.all([
            supabase
              .from('etml54_chat_messages')
              .select(SELECT_CHAT_COLS)
              .is('recipient_id', null)
              .gt('id', onlyAfterId)
              .order('id', { ascending: true })
              .limit(60),
            supabase
              .from('etml54_chat_messages')
              .select(SELECT_CHAT_COLS)
              .not('recipient_id', 'is', null)
              .or(`sender_id.eq.${myUid},recipient_id.eq.${myUid}`)
              .gt('id', onlyAfterId)
              .order('id', { ascending: true })
              .limit(80)
          ]);

          let shouldRing = false;

          if (genRes.data && genRes.data.length > 0) {
            let newGenFromOthers = 0;
            setGeneralMessages((prev) => {
              const seen = new Set(prev.map((m) => Number(m.id)));
              const merged = [...prev];
              genRes.data!.forEach((row: any) => {
                const numId = Number(row.id);
                if (!seen.has(numId)) {
                  seen.add(numId);
                  merged.push(row as ChatMessageRow);
                  lastSeenIdRef.current = Math.max(lastSeenIdRef.current, numId);
                  if (String(row.sender_id) !== myUid) {
                    newGenFromOthers += 1;
                    shouldRing = true;
                  }
                }
              });
              return merged.slice(-80);
            });

            const watchingGenNow = isOpenRef.current && viewTabRef.current === 'GENEL';
            if (!watchingGenNow && newGenFromOthers > 0) {
              setUnreadGeneral((u) => u + newGenFromOthers);
            } else if (watchingGenNow) {
              scrollToBottom('smooth');
            }
          }

          if (dmRes.data && dmRes.data.length > 0) {
            const incomingUnreadBySender: Record<string, number> = {};
            setDmMessages((prev) => {
              const seen = new Set(prev.map((m) => Number(m.id)));
              const merged = [...prev];
              dmRes.data!.forEach((row: any) => {
                const numId = Number(row.id);
                if (!seen.has(numId)) {
                  seen.add(numId);
                  merged.push(row as ChatMessageRow);
                  lastSeenIdRef.current = Math.max(lastSeenIdRef.current, numId);
                  const sId = String(row.sender_id);
                  if (sId !== myUid) {
                    shouldRing = true;
                    const watchingThisDm =
                      isOpenRef.current &&
                      viewTabRef.current === 'OZEL' &&
                      dmPartnerUidRef.current === sId;
                    if (!watchingThisDm) {
                      incomingUnreadBySender[sId] = (incomingUnreadBySender[sId] || 0) + 1;
                    }
                  }
                }
              });
              return merged.slice(-200);
            });

            if (Object.keys(incomingUnreadBySender).length > 0) {
              setUnreadDmMap((prev) => {
                const next = { ...prev };
                Object.entries(incomingUnreadBySender).forEach(([sId, cnt]) => {
                  next[sId] = (next[sId] || 0) + cnt;
                });
                return next;
              });
            }
            if (isOpenRef.current && viewTabRef.current === 'OZEL') {
              scrollToBottom('smooth');
            }
          }

          if (shouldRing) playFirtFirtSound(false);
          return;
        }

        const [genInit, dmInit] = await Promise.all([
          supabase
            .from('etml54_chat_messages')
            .select(SELECT_CHAT_COLS)
            .is('recipient_id', null)
            .order('id', { ascending: false })
            .limit(60),
          supabase
            .from('etml54_chat_messages')
            .select(SELECT_CHAT_COLS)
            .not('recipient_id', 'is', null)
            .or(`sender_id.eq.${myUid},recipient_id.eq.${myUid}`)
            .order('id', { ascending: false })
            .limit(140)
        ]);

        let maxId = 0;
        if (genInit.data) {
          const orderedGen = [...genInit.data].reverse() as ChatMessageRow[];
          setGeneralMessages(orderedGen);
          const gMax = orderedGen[orderedGen.length - 1]?.id || 0;
          if (gMax > maxId) maxId = gMax;
        }
        if (dmInit.data) {
          const orderedDm = [...dmInit.data].reverse() as ChatMessageRow[];
          setDmMessages(orderedDm);
          const dMax = orderedDm[orderedDm.length - 1]?.id || 0;
          if (dMax > maxId) maxId = dMax;
        }
        lastSeenIdRef.current = Math.max(lastSeenIdRef.current, maxId);
      } catch {}
    },
    [isValidEliteUid, myUid, playFirtFirtSound, scrollToBottom]
  );

  useEffect(() => {
    if (!isValidEliteUid) return;
    void loadMessagesFromDb(0);
  }, [isValidEliteUid, loadMessagesFromDb]);

  useEffect(() => {
    if (!isValidEliteUid) return;

    const connectChannel = () => {
      if (channelRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

      const ch = supabase.channel('etml54-meydan-v1', {
        config: {
          presence: { key: myUid },
          broadcast: { self: false }
        }
      });

      const syncPresenceList = () => {
        const state = ch.presenceState() || {};
        const list: OnlineMember[] = [];
        Object.entries(state).forEach(([uidKey, presences]: [string, any]) => {
          const first = Array.isArray(presences) ? presences[0] : null;
          const cleanId = String(uidKey || first?.userId || '').trim();
          if (
            !cleanId ||
            EXCLUDED_CHAT_UIDS.has(cleanId) ||
            /^G[0-9A-F]{9}$/.test(cleanId)
          ) {
            return;
          }
          const mapAcc = eliteAccountsMap[cleanId];
          list.push({
            userId: cleanId,
            name: mapAcc?.name || first?.name || cleanId,
            favTeam: mapAcc?.favTeam || first?.favTeam || ''
          });
        });

        list.sort((a, b) => {
          if (a.userId === myUid) return -1;
          if (b.userId === myUid) return 1;
          return a.name.localeCompare(b.name, 'tr');
        });
        setOnlineMembers(list);
      };

      ch.on('presence', { event: 'sync' }, syncPresenceList)
        .on('broadcast', { event: 'new_msg' }, ({ payload }: any) => {
          if (!payload || !payload.id || payload.recipient_id) return;
          const incoming = payload as ChatMessageRow;
          lastSeenIdRef.current = Math.max(lastSeenIdRef.current, Number(incoming.id));

          let isNewArrival = false;
          setGeneralMessages((prev) => {
            if (prev.some((m) => Number(m.id) === Number(incoming.id))) return prev;
            isNewArrival = true;
            return [...prev, incoming].slice(-80);
          });

          if (!isNewArrival) return;
          if (String(incoming.sender_id) !== myUid) {
            playFirtFirtSound(false);
          }

          if (isOpenRef.current && viewTabRef.current === 'GENEL') {
            scrollToBottom('smooth');
          } else if (String(incoming.sender_id) !== myUid) {
            setUnreadGeneral((u) => u + 1);
          }
        })
        .on('broadcast', { event: 'dm_ping' }, async ({ payload }: any) => {
          if (!payload?.id || String(payload.recipient_id || '') !== myUid) return;
          const msgId = Number(payload.id);

          const { data: row } = await supabase
            .from('etml54_chat_messages')
            .select(SELECT_CHAT_COLS)
            .eq('id', msgId)
            .maybeSingle();

          if (!row) return;
          lastSeenIdRef.current = Math.max(lastSeenIdRef.current, Number(row.id));

          let added = false;
          setDmMessages((prev) => {
            if (prev.some((m) => Number(m.id) === Number(row.id))) return prev;
            added = true;
            return [...prev, row as ChatMessageRow].slice(-200);
          });

          if (!added) return;
          playFirtFirtSound(false);

          const senderId = String(row.sender_id);
          const watchingThisDm =
            isOpenRef.current &&
            viewTabRef.current === 'OZEL' &&
            dmPartnerUidRef.current === senderId;

          if (watchingThisDm) {
            scrollToBottom('smooth');
          } else {
            setUnreadDmMap((prev) => ({
              ...prev,
              [senderId]: (prev[senderId] || 0) + 1
            }));
          }
        })
        .on('broadcast', { event: 'react_msg' }, ({ payload }: any) => {
          const targetId = Number(payload?.id || 0);
          if (!targetId || !payload?.reactions) return;
          if (
            payload.recipient_id &&
            String(payload.recipient_id) !== myUid &&
            String(payload.sender_id) !== myUid
          ) {
            return;
          }
          applyReactionUpdateLocal(targetId, payload.reactions);
        })
        .on('broadcast', { event: 'del_msg' }, ({ payload }: any) => {
          const targetId = Number(payload?.id || 0);
          if (!targetId) return;
          setGeneralMessages((prev) => prev.filter((m) => Number(m.id) !== targetId));
          setDmMessages((prev) => prev.filter((m) => Number(m.id) !== targetId));
        })
        .subscribe(async (status: string) => {
          if (status === 'SUBSCRIBED') {
            await ch.track({
              userId: myUid,
              name: myName,
              favTeam: myFavTeam
            });
          }
        });

      channelRef.current = ch;
    };

    const disconnectChannel = () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };

    connectChannel();

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        disconnectChannel();
      } else {
        connectChannel();
        void loadMessagesFromDb(lastSeenIdRef.current);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      disconnectChannel();
    };
  }, [
    isValidEliteUid,
    myUid,
    myName,
    myFavTeam,
    eliteAccountsMap,
    applyReactionUpdateLocal,
    loadMessagesFromDb,
    playFirtFirtSound,
    scrollToBottom
  ]);

  useEffect(() => {
    if (!isOpen) return;
    if (viewTab === 'GENEL') {
      setUnreadGeneral(0);
      scrollToBottom('auto');
    } else if (viewTab === 'OZEL' && dmPartnerUid) {
      setUnreadDmMap((prev) => {
        if (!prev[dmPartnerUid]) return prev;
        const copy = { ...prev };
        delete copy[dmPartnerUid];
        return copy;
      });
      scrollToBottom('auto');
    }
  }, [isOpen, viewTab, dmPartnerUid, chatScaleStep, scrollToBottom]);

  // Dokunmatik Hareketler: Mesajın Herhangi Bir Yerine Basılı Tut -> Emoji Barı | Sağa Çek -> Yanıtla
  const handleBubbleTouchStart = (
    e: React.TouchEvent,
    msg: ChatMessageRow,
    dispName: string
  ) => {
    if (e.touches.length !== 1) return;
    lastTouchAtMsRef.current = Date.now();
    const t = e.touches[0];
    if (touchGestureRef.current.timer) {
      clearTimeout(touchGestureRef.current.timer);
    }

    const timer = setTimeout(() => {
      touchGestureRef.current.longPressFired = true;
      menuOpenedAtMsRef.current = Date.now();
      lastTouchAtMsRef.current = Date.now();
      setSwipeVisual(null);
      setReactionMenuMsgId(Number(msg.id));
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(25);
        }
      } catch {}
    }, 360);

    touchGestureRef.current = {
      msg,
      dispName,
      startX: t.clientX,
      startY: t.clientY,
      offset: 0,
      swiping: false,
      vibratedSwipe: false,
      longPressFired: false,
      timer
    };
  };

  const handleBubbleTouchMove = (e: React.TouchEvent) => {
    const g = touchGestureRef.current;
    if (!g.msg || e.touches.length !== 1) return;
    lastTouchAtMsRef.current = Date.now();
    const t = e.touches[0];
    const dx = t.clientX - g.startX;
    const dy = t.clientY - g.startY;

    // Parmak basılıyken doğal ufak titremelerde (18px'e kadar) iptal etme
    if (Math.abs(dx) > 18 || Math.abs(dy) > 18) {
      if (g.timer) {
        clearTimeout(g.timer);
        g.timer = null;
      }
    }

    if (g.longPressFired) return;

    if (dx > 14 && dx > Math.abs(dy) * 1.25) {
      g.swiping = true;
      const clampedOffset = Math.min(64, Math.round((dx - 10) * 0.78));
      g.offset = clampedOffset;
      setSwipeVisual({ id: Number(g.msg.id), offset: clampedOffset });

      if (clampedOffset >= 46 && !g.vibratedSwipe) {
        g.vibratedSwipe = true;
        try {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(15);
          }
        } catch {}
      }
    } else if (g.swiping && dx <= 6) {
      g.offset = 0;
      setSwipeVisual(null);
    }
  };

  const handleBubbleTouchEnd = (e?: React.TouchEvent) => {
    const g = touchGestureRef.current;
    lastTouchAtMsRef.current = Date.now();
    if (g.timer) {
      clearTimeout(g.timer);
      g.timer = null;
    }

    // Uzun basma tetiklendiyse parmak kalkarken sahte click üretilip menüyü kapatmasını engelle
    if (g.longPressFired) {
      menuOpenedAtMsRef.current = Date.now();
      if (e) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
      }
    } else if (g.swiping && g.offset >= 46 && g.msg) {
      activateReplyToMessage(g.msg, g.dispName);
    }

    g.msg = null;
    g.offset = 0;
    g.swiping = false;
    g.longPressFired = false;
    setSwipeVisual(null);
  };

  const handleBubbleTouchCancel = () => {
    const g = touchGestureRef.current;
    if (g.timer) {
      clearTimeout(g.timer);
      g.timer = null;
    }
    if (g.longPressFired) {
      menuOpenedAtMsRef.current = Date.now();
    }
    g.msg = null;
    g.offset = 0;
    g.swiping = false;
    g.longPressFired = false;
    setSwipeVisual(null);
  };

  const directoryMembers = useMemo(() => {
    const lastDmByPartner: Record<string, ChatMessageRow> = {};
    dmMessages.forEach((m) => {
      const otherId =
        String(m.sender_id) === myUid
          ? String(m.recipient_id || '')
          : String(m.sender_id || '');
      if (!otherId) return;
      const prev = lastDmByPartner[otherId];
      if (!prev || Number(m.id) > Number(prev.id)) {
        lastDmByPartner[otherId] = m;
      }
    });

    const q = normSearchTr(memberSearch);
    const items = Object.entries(eliteAccountsMap)
      .filter(
        ([uid]) =>
          uid &&
          uid !== myUid &&
          !EXCLUDED_CHAT_UIDS.has(uid) &&
          !/^G[0-9A-F]{9}$/.test(uid)
      )
      .map(([uid, acc]) => {
        const isOnline = onlineUidSet.has(uid);
        const unread = unreadDmMap[uid] || 0;
        const lastDm = lastDmByPartner[uid] || null;
        return {
          userId: uid,
          name: acc.name || uid,
          favTeam: acc.favTeam || '',
          isOnline,
          unread,
          lastDm
        };
      })
      .filter((item) => !q || normSearchTr(item.name).includes(q));

    items.sort((a, b) => {
      if (b.unread !== a.unread) return b.unread - a.unread;
      const aLastId = a.lastDm ? Number(a.lastDm.id) : 0;
      const bLastId = b.lastDm ? Number(b.lastDm.id) : 0;
      if (bLastId !== aLastId && (bLastId > 0 || aLastId > 0)) {
        if (bLastId > 0 && aLastId > 0) return bLastId - aLastId;
        return bLastId > 0 ? 1 : -1;
      }
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      return a.name.localeCompare(b.name, 'tr');
    });

    return items;
  }, [eliteAccountsMap, myUid, onlineUidSet, unreadDmMap, dmMessages, memberSearch]);

  const activeConversationMessages = useMemo(() => {
    if (viewTab === 'GENEL') return generalMessages;
    if (viewTab === 'OZEL' && dmPartnerUid) {
      return dmMessages.filter(
        (m) =>
          (String(m.sender_id) === myUid && String(m.recipient_id) === dmPartnerUid) ||
          (String(m.sender_id) === dmPartnerUid && String(m.recipient_id) === myUid)
      );
    }
    return [];
  }, [viewTab, dmPartnerUid, generalMessages, dmMessages, myUid]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isValidEliteUid || sending) return;
    if (viewTab === 'KISILER') return;
    if (viewTab === 'OZEL' && !dmPartnerUid) return;

    const text = draft.trim().replace(/\s+/g, ' ');
    if (!text) return;
    if (text.length > 240) {
      setSendErr('Mesaj en fazla 240 karakter olabilir.');
      return;
    }

    const now = Date.now();
    if (now - lastSendMsRef.current < 850) return;
    lastSendMsRef.current = now;

    const isPrivate = viewTab === 'OZEL' && Boolean(dmPartnerUid);
    const recId = isPrivate ? dmPartnerUid! : null;
    const recName = isPrivate ? eliteAccountsMap[recId!]?.name || recId! : '';

    const payloadInsert: Record<string, any> = {
      sender_id: myUid,
      sender_name: myName,
      sender_team: myFavTeam,
      recipient_id: recId,
      recipient_name: recName,
      message: text,
      reply_to_id: replyTarget ? replyTarget.id : null,
      reply_to_sender: replyTarget ? replyTarget.senderName : '',
      reply_to_text: replyTarget ? replyTarget.text : ''
    };

    setSending(true);
    setSendErr('');
    try {
      const { data, error } = await supabase
        .from('etml54_chat_messages')
        .insert([payloadInsert])
        .select(SELECT_CHAT_COLS)
        .single();

      if (error || !data) {
        setSendErr('Mesaj gönderilemedi, lütfen SQL güncellemesini çalıştırdığınızdan emin olun.');
        return;
      }

      const savedRow = data as ChatMessageRow;
      lastSeenIdRef.current = Math.max(lastSeenIdRef.current, Number(savedRow.id));
      setDraft('');
      setReplyTarget(null);
      setShowEmojiTray(false);

      if (isPrivate) {
        setDmMessages((prev) => {
          if (prev.some((m) => Number(m.id) === Number(savedRow.id))) return prev;
          return [...prev, savedRow].slice(-200);
        });
        scrollToBottom('smooth');

        if (channelRef.current) {
          await channelRef.current.send({
            type: 'broadcast',
            event: 'dm_ping',
            payload: {
              id: savedRow.id,
              sender_id: myUid,
              recipient_id: recId
            }
          });
        }
      } else {
        setGeneralMessages((prev) => {
          if (prev.some((m) => Number(m.id) === Number(savedRow.id))) return prev;
          return [...prev, savedRow].slice(-80);
        });
        scrollToBottom('smooth');

        if (channelRef.current) {
          await channelRef.current.send({
            type: 'broadcast',
            event: 'new_msg',
            payload: savedRow
          });
        }
      }
    } finally {
      setSending(false);
    }
  };

  const handleDeleteOwnMessage = async (msg: ChatMessageRow) => {
    if (String(msg.sender_id) !== myUid) return;
    await supabase
      .from('etml54_chat_messages')
      .delete()
      .eq('id', msg.id)
      .eq('sender_id', myUid);

    setGeneralMessages((prev) => prev.filter((m) => Number(m.id) !== Number(msg.id)));
    setDmMessages((prev) => prev.filter((m) => Number(m.id) !== Number(msg.id)));

    if (channelRef.current) {
      await channelRef.current.send({
        type: 'broadcast',
        event: 'del_msg',
        payload: { id: msg.id }
      });
    }
  };

  const insertEmoji = (emo: string) => {
    setDraft((prev) => (prev.length + emo.length <= 240 ? `${prev}${emo}` : prev));
    inputRef.current?.focus();
  };

  if (!isValidEliteUid) return null;

  if (!isOpen) {
    if (!showFloatingTrigger) return null;
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 62px)' }}
        title="Elit Tahmin Master Ligi • ETML Meydan Sohbeti"
        className={`fixed right-2.5 z-[185] h-9 px-3 rounded-full border flex items-center gap-1.5 text-xs font-black shadow-[0_6px_18px_rgba(0,0,0,0.45)] cursor-pointer active:scale-95 transition-all select-none tabular-nums ${
          totalUnreadAll > 0
            ? 'bg-rose-600 text-white border-rose-300 ring-2 ring-rose-500/40 animate-bounce'
            : 'bg-[#00985f] hover:bg-[#00b06f] text-white border-[#4ade80]/85'
        }`}
      >
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
        </span>
        <span>Sohbet</span>
        <span className="px-1.5 py-[1px] rounded-full bg-black/25 text-white text-[10.5px] font-black leading-tight">
          {effectiveOnlineCount}
        </span>

        {totalUnreadAll > 0 && (
          <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-white text-rose-700 text-[10px] font-black flex items-center justify-center shadow leading-none">
            +{totalUnreadAll > 99 ? '99' : totalUnreadAll}
          </span>
        )}
      </button>
    );
  }

  const partnerAcc = dmPartnerUid ? eliteAccountsMap[dmPartnerUid] : null;
  const partnerDispName = dmPartnerUid
    ? formatMemberName(partnerAcc?.name || dmPartnerUid, nameCaseMode)
    : '';
  const partnerCrest = partnerAcc?.favTeam ? getClubLogoUrl(partnerAcc.favTeam) : '';
  const partnerIsOnline = dmPartnerUid ? onlineUidSet.has(dmPartnerUid) : false;

  const appBg = isLight ? 'bg-[#f1f3f6] text-[#0f172a]' : 'bg-[#040917] text-[#f8fafc]';
  const panelBg = isLight
    ? 'bg-[#ffffff] border-[#d1d8e4] text-[#0f172a]'
    : 'bg-[#071126] border-[#1e293b] text-[#f8fafc]';
  const subBg = isLight ? 'bg-[#eef2f7]' : 'bg-[#0c1a38]';
  const dividerCls = isLight ? 'border-[#dce2ec]' : 'border-[#1e293b]';
  const mutedCls = isLight ? 'text-[#64748b]' : 'text-[#94a3b8]';
  const scaleBtnCls = isLight
    ? 'bg-white border-[#cbd5e1] text-[#0f172a] hover:bg-[#e2e8f0]'
    : 'bg-[#050c1d] border-[#1e293b] text-[#e2e8f0] hover:border-[#38bdf8]/60';

  return (
    <div
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)'
      }}
      onClick={() => {
        if (Date.now() - menuOpenedAtMsRef.current < 650) return;
        if (reactionMenuMsgId !== null) setReactionMenuMsgId(null);
      }}
      className={`fixed inset-0 z-[360] w-full h-[100dvh] ${appBg} flex flex-col overflow-hidden font-sans select-none`}
    >
      <div className={`w-full max-w-[780px] mx-auto h-full flex flex-col sm:border-x ${dividerCls} ${panelBg}`}>
        {/* 1. TAM EKRAN ÜST BAŞLIK */}
        <div className={`px-3.5 h-[54px] border-b ${dividerCls} flex items-center justify-between gap-2 shrink-0`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (viewTab === 'OZEL') {
                  setViewTab('KISILER');
                  setReplyTarget(null);
                } else {
                  setIsOpen(false);
                }
              }}
              className={`w-8 h-8 rounded-full ${subBg} flex items-center justify-center text-sm font-black shrink-0 cursor-pointer`}
              title={viewTab === 'OZEL' ? 'Üye Listesine Dön' : 'Uygulamaya Dön'}
            >
              ←
            </button>

            {viewTab === 'OZEL' && dmPartnerUid ? (
              <div className="flex items-center gap-2 min-w-0">
                {partnerCrest ? (
                  <img
                    src={partnerCrest}
                    alt=""
                    className="w-7 h-7 object-contain shrink-0"
                  />
                ) : (
                  <span
                    className={`w-7 h-7 rounded-full ${subBg} inline-flex items-center justify-center text-[10px] font-black shrink-0`}
                  >
                    {partnerDispName.slice(0, 2)}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="text-[13.5px] sm:text-sm font-black truncate leading-tight">
                    {partnerDispName}
                  </div>
                  <div className="text-[10.5px] font-bold flex items-center gap-1 leading-tight">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        partnerIsOnline ? 'bg-[#26d07c]' : 'bg-slate-500'
                      }`}
                    />
                    <span className={partnerIsOnline ? 'text-[#26d07c]' : mutedCls}>
                      {partnerIsOnline ? 'Çevrimiçi • Özel Sohbet' : 'Çevrimdışı • Özel Sohbet'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold tracking-wide uppercase text-[#26d07c] truncate leading-tight">
                  Elit Tahmin Master Ligi
                </div>
                <div className="text-[14.5px] sm:text-[15.5px] font-black tracking-tight truncate leading-snug">
                  ETML Meydan Sohbeti
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleChatSound}
              title={
                chatSoundOn
                  ? 'Mesaj Sesi Açık (Kapatmak için dokunun)'
                  : 'Mesaj Sesi Kapalı (Açmak için dokunun)'
              }
              className={`w-8 h-8 rounded-full border ${dividerCls} ${
                chatSoundOn ? 'bg-[#00985f]/20 text-[#26d07c]' : `${subBg} ${mutedCls}`
              } flex items-center justify-center text-xs font-black cursor-pointer transition-colors`}
            >
              {chatSoundOn ? '🔊' : '🔇'}
            </button>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className={`px-2.5 h-8 rounded-full ${subBg} flex items-center justify-center gap-1 text-xs font-black cursor-pointer`}
              title="Sohbeti Kapat"
            >
              <span>✕</span>
              <span className="hidden sm:inline">Kapat</span>
            </button>
          </div>
        </div>

        {/* 2. SEKME GEÇİŞİ + BOYUT KUMANDASI (-3 .. Standart .. +5) */}
        <div
          className={`px-3 py-1.5 border-b ${dividerCls} ${subBg} flex items-center justify-between gap-1.5 shrink-0 tabular-nums`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={switchToGeneral}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewTab === 'GENEL'
                  ? 'bg-[#00985f] text-white shadow-xs'
                  : `${scaleBtnCls} border`
              }`}
            >
              <span>🏟️ Genel Meydan</span>
              {unreadGeneral > 0 && (
                <span className="px-1.5 py-[1px] rounded-full bg-rose-600 text-white text-[10px] font-black leading-none">
                  {unreadGeneral}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setViewTab('KISILER');
                setReactionMenuMsgId(null);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewTab === 'KISILER' || viewTab === 'OZEL'
                  ? 'bg-sky-500 text-slate-950 shadow-xs'
                  : `${scaleBtnCls} border`
              }`}
            >
              <span>👥 Özel / Üyeler</span>
              {totalUnreadDm > 0 ? (
                <span className="px-1.5 py-[1px] rounded-full bg-rose-600 text-white text-[10px] font-black leading-none">
                  {totalUnreadDm}
                </span>
              ) : (
                <span className="opacity-75 text-[10.5px]">({effectiveOnlineCount})</span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={chatScaleStep <= -3}
              onClick={() => changeChatScaleStep(chatScaleStep - 1)}
              className={`w-6 h-6 rounded-full border text-xs font-black flex items-center justify-center cursor-pointer disabled:opacity-35 ${scaleBtnCls}`}
              title="Küçült"
            >
              −
            </button>

            <button
              type="button"
              onClick={() => changeChatScaleStep(0)}
              title="Standart boyuta sıfırla"
              className={`min-w-[54px] sm:min-w-[64px] h-6 px-1.5 rounded-full border text-[10px] sm:text-[10.5px] font-extrabold text-center cursor-pointer ${
                chatScaleStep === 0
                  ? scaleBtnCls
                  : 'bg-[#00985f] text-white border-[#00985f]'
              }`}
            >
              {chatScaleStep === 0
                ? 'Standart'
                : chatScaleStep > 0
                ? `+${chatScaleStep}`
                : `${chatScaleStep}`}
            </button>

            <button
              type="button"
              disabled={chatScaleStep >= 5}
              onClick={() => changeChatScaleStep(chatScaleStep + 1)}
              className={`w-6 h-6 rounded-full border text-xs font-black flex items-center justify-center cursor-pointer disabled:opacity-35 ${scaleBtnCls}`}
              title="Büyüt (+5'e kadar)"
            >
              +
            </button>
          </div>
        </div>

        {/* GÖRÜNÜM A: ÜYE LİSTESİ & ÖZEL MESAJ SEÇİMİ */}
        {viewTab === 'KISILER' ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className={`p-3 border-b ${dividerCls}`}>
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Özel sohbet için üye ara..."
                className={`w-full h-10 px-4 rounded-full text-xs sm:text-[13px] font-semibold outline-none border ${dividerCls} ${subBg}`}
              />
            </div>

            <div
              style={{ zoom: chatZoomValue } as React.CSSProperties}
              className={`flex-1 min-h-0 overflow-y-auto divide-y ${dividerCls}`}
            >
              {directoryMembers.map((m) => {
                const crest = m.favTeam ? getClubLogoUrl(m.favTeam) : '';
                const dispName = formatMemberName(m.name, nameCaseMode);
                return (
                  <button
                    key={`dir-${m.userId}`}
                    type="button"
                    onClick={() => openPrivateChatWith(m.userId)}
                    className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                      isLight ? 'hover:bg-slate-100' : 'hover:bg-[#10224a]/70'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative w-10 h-10 rounded-full border border-white/15 bg-black/20 flex items-center justify-center shrink-0">
                        {crest ? (
                          <img
                            src={crest}
                            alt=""
                            className="w-7 h-7 object-contain"
                          />
                        ) : (
                          <span className="text-xs font-black">
                            {dispName.slice(0, 2)}
                          </span>
                        )}
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 ${
                            isLight ? 'border-white' : 'border-[#071126]'
                          } ${m.isOnline ? 'bg-[#26d07c]' : 'bg-slate-500'}`}
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[13.5px] font-extrabold truncate">
                            {dispName}
                          </span>
                          <span
                            className={`text-[10px] font-extrabold shrink-0 ${
                              m.isOnline ? 'text-[#26d07c]' : mutedCls
                            }`}
                          >
                            {m.isOnline ? '● Çevrimiçi' : 'Çevrimdışı'}
                          </span>
                        </div>

                        <div className={`text-[11.5px] truncate mt-0.5 ${mutedCls}`}>
                          {m.lastDm
                            ? `${String(m.lastDm.sender_id) === myUid ? 'Siz: ' : ''}${
                                m.lastDm.message
                              }`
                            : 'Özel mesaj başlatmak için dokunun'}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0 tabular-nums">
                      {m.lastDm && (
                        <span className={`text-[10px] font-semibold ${mutedCls}`}>
                          {formatChatTime(m.lastDm.created_at)}
                        </span>
                      )}
                      {m.unread > 0 ? (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[10.5px] font-black inline-flex items-center justify-center">
                          {m.unread}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-400 text-[10px] font-extrabold">
                          Özel Yaz →
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* GÖRÜNÜM B: GENEL MEYDAN VEYA 1'E 1 ÖZEL SOHBET */
          <>
            {viewTab === 'GENEL' && (
              <div className={`border-b ${dividerCls} ${subBg} shrink-0`}>
                <div className="px-3.5 py-1 flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() => setShowOnlineList((p) => !p)}
                    className="font-extrabold text-[#26d07c] cursor-pointer hover:underline"
                  >
                    🟢 {effectiveOnlineCount} Üye Çevrimiçi {showOnlineList ? '▲' : '▼'}
                  </button>
                  <span className={`text-[10px] font-semibold ${mutedCls}`}>
                    Basılı tut: ❤️ • Sağa çek: ↩ Yanıtla
                  </span>
                </div>

                {showOnlineList && (
                  <div
                    style={{ zoom: chatZoomValue } as React.CSSProperties}
                    className="px-3 pb-2 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  >
                    {(onlineMembers.length > 0
                      ? onlineMembers
                      : [{ userId: myUid, name: myName, favTeam: myFavTeam }]
                    ).map((m) => {
                      const crest = m.favTeam ? getClubLogoUrl(m.favTeam) : '';
                      const isMe = m.userId === myUid;
                      const uDm = unreadDmMap[m.userId] || 0;
                      return (
                        <button
                          key={`onl-${m.userId}`}
                          type="button"
                          onClick={() => {
                            if (!isMe) openPrivateChatWith(m.userId);
                          }}
                          className={`shrink-0 px-2.5 py-1 rounded-full border ${dividerCls} ${
                            isLight ? 'bg-white' : 'bg-[#071126]'
                          } inline-flex items-center gap-1.5 text-[11px] font-bold ${
                            isMe ? 'cursor-default opacity-85' : 'cursor-pointer hover:border-sky-400'
                          }`}
                          title={isMe ? 'Siz' : `${m.name} ile özel sohbet aç`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#26d07c] shrink-0" />
                          {crest && (
                            <img
                              src={crest}
                              alt=""
                              className="w-4 h-4 object-contain shrink-0"
                            />
                          )}
                          <span className="max-w-[125px] truncate">
                            {formatMemberName(m.name, nameCaseMode)}
                          </span>
                          {uDm > 0 && (
                            <span className="px-1.5 py-[0.5px] rounded-full bg-rose-600 text-white text-[9.5px] font-black">
                              {uDm}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {viewTab === 'OZEL' && dmPartnerUid && (
              <div
                className={`px-3.5 py-1.5 border-b ${dividerCls} bg-sky-500/10 flex items-center justify-between gap-2 text-[11px] shrink-0`}
              >
                <span className="font-bold text-sky-400 truncate">
                  🔒 Özel Sohbet • Basılı tut: ❤️ • Sağa çek: ↩
                </span>
                <button
                  type="button"
                  onClick={switchToGeneral}
                  className="px-2.5 py-0.5 rounded-lg bg-[#00985f] text-white text-[10.5px] font-black shrink-0 cursor-pointer"
                >
                  🏟️ Genele Dön
                </button>
              </div>
            )}

            {/* MESAJ AKIŞI (WHATSAPP ALINTI + BASILI TUT KALP/TEPKİ + SAĞA ÇEK YANITLA) */}
            <div
              style={{ zoom: chatZoomValue } as React.CSSProperties}
              className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3.5 py-3 space-y-3"
            >
              {activeConversationMessages.length === 0 ? (
                <div className={`h-full flex flex-col items-center justify-center text-center px-6 text-xs ${mutedCls}`}>
                  <span className="text-2xl mb-1.5">{viewTab === 'OZEL' ? '🔒' : '⚽'}</span>
                  <span className="font-bold">
                    {viewTab === 'OZEL'
                      ? `${partnerDispName} ile özel sohbetiniz hazır!`
                      : 'Elit Tahmin Master Ligi • ETML Meydan Sohbeti hazır!'}
                  </span>
                  <span className="text-[11px] mt-0.5">
                    {viewTab === 'OZEL'
                      ? 'Yazdığınız mesajlar yalnızca ikinizin ekranında görünür.'
                      : 'İlk maç yorumunu veya selamı sen yazabilirsin.'}
                  </span>
                </div>
              ) : (
                activeConversationMessages.map((msg) => {
                  const msgNumId = Number(msg.id);
                  const isMine = String(msg.sender_id) === myUid;
                  const liveAcc = eliteAccountsMap[String(msg.sender_id)];
                  const dispName = formatMemberName(
                    liveAcc?.name || msg.sender_name || msg.sender_id,
                    nameCaseMode
                  );
                  const favTeam = liveAcc?.favTeam || msg.sender_team || '';
                  const crest = favTeam ? getClubLogoUrl(favTeam) : '';

                  const reactionsMap = normalizeReactions(msg.reactions);
                  const reactionEntries = Object.entries(reactionsMap);
                  const isMenuOpen = reactionMenuMsgId === msgNumId;
                  const curSwipeOffset =
                    swipeVisual && swipeVisual.id === msgNumId ? swipeVisual.offset : 0;
                  const isHighlighted = highlightedMsgId === msgNumId;

                  const hasQuotedReply = Boolean(
                    msg.reply_to_text && String(msg.reply_to_text).trim()
                  );

                  return (
                    <div
                      key={msgNumId}
                      id={`etml-chat-msg-${msgNumId}`}
                      className={`relative flex flex-col ${
                        isMine ? 'items-end' : 'items-start'
                      }`}
                    >
                      {/* WHATSAPP TARZI BASILI TUTUNCA AÇILAN YÜZEN KALP & EMOJİ KAPSÜLÜ */}
                      {isMenuOpen && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`mb-1.5 z-30 px-2 py-1 rounded-full border ${dividerCls} ${
                            isLight
                              ? 'bg-white shadow-xl'
                              : 'bg-[#0b1b3d] shadow-[0_10px_28px_rgba(0,0,0,0.75)]'
                          } flex items-center gap-1`}
                        >
                          {REACTION_BAR_EMOJIS.map((emo) => {
                            const iPicked =
                              Array.isArray(reactionsMap[emo]) &&
                              reactionsMap[emo].includes(myUid);
                            return (
                              <button
                                key={`rb-${msgNumId}-${emo}`}
                                type="button"
                                onClick={() => handleToggleReaction(msg, emo)}
                                className={`w-8 h-8 rounded-full text-lg flex items-center justify-center cursor-pointer active:scale-125 hover:scale-115 transition-transform ${
                                  iPicked ? 'bg-[#00985f]/25 ring-1 ring-[#26d07c]' : ''
                                }`}
                              >
                                {emo}
                              </button>
                            );
                          })}
                          <div className={`w-px h-5 mx-0.5 ${isLight ? 'bg-slate-200' : 'bg-white/15'}`} />
                          <button
                            type="button"
                            onClick={() => activateReplyToMessage(msg, dispName)}
                            className="px-2 h-7 rounded-full bg-[#00985f] text-white text-[10.5px] font-black flex items-center gap-1 cursor-pointer"
                          >
                            <span>↩</span>
                            <span>Yanıtla</span>
                          </button>
                        </div>
                      )}

                      {/* SAĞA ÇEKERKEN SOLDA BELİREN WHATSAPP YANITLA İKONU */}
                      {curSwipeOffset > 4 && (
                        <div
                          style={{
                            opacity: Math.min(1, curSwipeOffset / 44),
                            transform: `translateY(-50%) scale(${
                              curSwipeOffset >= 46 ? 1.12 : 0.9
                            })`
                          }}
                          className={`pointer-events-none absolute left-1 top-1/2 w-7 h-7 rounded-full flex items-center justify-center text-xs font-black shadow transition-transform ${
                            curSwipeOffset >= 46
                              ? 'bg-[#00985f] text-white'
                              : `${subBg} ${mutedCls}`
                          }`}
                        >
                          ↩
                        </div>
                      )}

                      {/* MESAJ BALONU */}
                      <div
                        onClick={(e) => {
                          if (
                            Date.now() - menuOpenedAtMsRef.current < 650 ||
                            reactionMenuMsgId === msgNumId
                          ) {
                            e.stopPropagation();
                          }
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          menuOpenedAtMsRef.current = Date.now();
                          // Dokunmatik basılı tutmada menüyü asla geri kapatma; yalnızca açık tut
                          if (Date.now() - lastTouchAtMsRef.current < 1200) {
                            setReactionMenuMsgId(msgNumId);
                          } else {
                            setReactionMenuMsgId((cur) => (cur === msgNumId ? null : msgNumId));
                          }
                        }}
                        onTouchStart={(e) => handleBubbleTouchStart(e, msg, dispName)}
                        onTouchMove={handleBubbleTouchMove}
                        onTouchEnd={(e) => handleBubbleTouchEnd(e)}
                        onTouchCancel={handleBubbleTouchCancel}
                        style={{
                          WebkitTouchCallout: 'none',
                          WebkitUserSelect: 'none',
                          userSelect: 'none',
                          transform:
                            curSwipeOffset > 0
                              ? `translateX(${curSwipeOffset}px)`
                              : undefined,
                          transition:
                            curSwipeOffset > 0 ? 'none' : 'transform 180ms ease-out'
                        }}
                        className={`max-w-[86%] rounded-2xl px-3 py-2 shadow-xs select-none transition-shadow ${
                          isHighlighted ? 'ring-2 ring-amber-400' : ''
                        } ${
                          isMine
                            ? 'bg-[#00985f] text-white rounded-br-sm'
                            : `${subBg} border ${dividerCls} rounded-bl-sm`
                        }`}
                      >
                        {/* ÜST İSİM, SAAT VE HIZLI TEPKİ / YANIT İKONLARI */}
                        <div className="flex items-center justify-between gap-2.5 mb-0.5">
                          <button
                            type="button"
                            disabled={isMine || viewTab === 'OZEL'}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!isMine && viewTab === 'GENEL') {
                                openPrivateChatWith(String(msg.sender_id));
                              }
                            }}
                            className={`flex items-center gap-1.5 min-w-0 ${
                              !isMine && viewTab === 'GENEL'
                                ? 'cursor-pointer hover:underline'
                                : 'cursor-default'
                            }`}
                            title={
                              !isMine && viewTab === 'GENEL'
                                ? `${dispName} kişisine özel mesaj yaz`
                                : undefined
                            }
                          >
                            {crest && (
                              <img
                                src={crest}
                                alt=""
                                className="w-3.5 h-3.5 object-contain shrink-0"
                              />
                            )}
                            <span
                              className={`text-[11px] font-black truncate ${
                                isMine
                                  ? 'text-emerald-100'
                                  : isLight
                                  ? 'text-[#008a52]'
                                  : 'text-[#38bdf8]'
                              }`}
                            >
                              {dispName}
                            </span>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReactionMenuMsgId((cur) =>
                                  cur === msgNumId ? null : msgNumId
                                );
                              }}
                              title="Kalp veya emoji bırak"
                              className={`text-[11px] leading-none opacity-65 hover:opacity-100 cursor-pointer ${
                                isMine ? 'text-white' : mutedCls
                              }`}
                            >
                              ♡
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                activateReplyToMessage(msg, dispName);
                              }}
                              title="Bu mesajı alıntılayarak yanıtla"
                              className={`text-[11px] leading-none opacity-65 hover:opacity-100 cursor-pointer ${
                                isMine ? 'text-white' : mutedCls
                              }`}
                            >
                              ↩
                            </button>
                            <span
                              className={`text-[9.5px] font-semibold tabular-nums ${
                                isMine ? 'text-white/75' : mutedCls
                              }`}
                            >
                              {formatChatTime(msg.created_at)}
                            </span>
                            {isMine && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleDeleteOwnMessage(msg);
                                }}
                                title="Kendi mesajımı sil"
                                className="text-[10px] leading-none text-white opacity-65 hover:opacity-100 cursor-pointer"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </div>

                        {/* WHATSAPP TARZI ALINTILANAN MESAJ KUTUSU */}
                        {hasQuotedReply && (
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              jumpToQuotedMessage(msg.reply_to_id);
                            }}
                            className={`mb-1.5 px-2.5 py-1.5 rounded-lg border-l-[3px] text-left cursor-pointer ${
                              isMine
                                ? 'bg-black/20 border-emerald-200 text-white/95'
                                : isLight
                                ? 'bg-white/85 border-[#00985f] text-slate-700'
                                : 'bg-[#071126]/80 border-[#26d07c] text-slate-200'
                            }`}
                          >
                            <div
                              className={`text-[10px] font-black truncate ${
                                isMine ? 'text-emerald-100' : 'text-[#26d07c]'
                              }`}
                            >
                              {msg.reply_to_sender || 'Alıntı'}
                            </div>
                            <div className="text-[11px] opacity-90 line-clamp-2 break-words leading-snug">
                              {msg.reply_to_text}
                            </div>
                          </div>
                        )}

                        {/* ANA MESAJ METNİ */}
                        <p className="text-[12.5px] sm:text-[13.5px] font-medium leading-snug whitespace-pre-wrap break-words">
                          {msg.message}
                        </p>
                      </div>

                      {/* BALONUN ALTINDAKİ KALP VE EMOJİ TEPKİ ROZETLERİ */}
                      {reactionEntries.length > 0 && (
                        <div
                          className={`-mt-1.5 z-10 flex flex-wrap items-center gap-1 px-1 ${
                            isMine ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          {reactionEntries.map(([emo, uidList]) => {
                            const iReacted = uidList.includes(myUid);
                            const reactorNames = uidList
                              .map((u) =>
                                formatMemberName(
                                  eliteAccountsMap[u]?.name || u,
                                  nameCaseMode
                                )
                              )
                              .join(', ');

                            return (
                              <button
                                key={`rc-${msgNumId}-${emo}`}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleToggleReaction(msg, emo);
                                }}
                                title={reactorNames}
                                className={`px-1.5 py-0.5 rounded-full border text-[11px] font-extrabold inline-flex items-center gap-1 shadow-xs cursor-pointer active:scale-95 transition-transform tabular-nums ${
                                  iReacted
                                    ? 'bg-[#00985f]/25 border-[#26d07c] text-[#26d07c]'
                                    : isLight
                                    ? 'bg-white border-slate-300 text-slate-800'
                                    : 'bg-[#0b1b3d] border-[#1e293b] text-slate-100'
                                }`}
                              >
                                <span>{emo}</span>
                                {uidList.length > 1 && (
                                  <span className="text-[10px]">{uidList.length}</span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={listBottomRef} />
            </div>

            {/* ALT YAZMA BÖLÜMÜ + SEÇİLİ ALINTI (REPLY) ÖNİZLEME ŞERİDİ */}
            <div className={`px-3 pt-2 pb-2 border-t ${dividerCls} shrink-0`}>
              {replyTarget && (
                <div
                  className={`mb-2 px-3 py-2 rounded-xl border ${dividerCls} ${subBg} border-l-4 border-l-[#00985f] flex items-center justify-between gap-2`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black text-[#26d07c] truncate">
                      ↩ {replyTarget.senderName} kişisine yanıt veriliyor
                    </div>
                    <div className={`text-[11.5px] truncate ${mutedCls}`}>
                      {replyTarget.text}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 cursor-pointer ${mutedCls}`}
                    title="Alıntıyı İptal Et"
                  >
                    ✕
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-1">
                <button
                  type="button"
                  onClick={() => setShowEmojiTray((p) => !p)}
                  className={`w-7 h-7 rounded-lg border ${dividerCls} ${subBg} text-sm flex items-center justify-center shrink-0 cursor-pointer`}
                  title="Daha fazla emoji"
                >
                  😊
                </button>
                {QUICK_EMOJIS.map((emo) => (
                  <button
                    key={emo}
                    type="button"
                    onClick={() => insertEmoji(emo)}
                    className={`w-7 h-7 rounded-lg ${subBg} hover:brightness-110 text-sm flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition-transform`}
                  >
                    {emo}
                  </button>
                ))}
              </div>

              {showEmojiTray && (
                <div
                  className={`mt-1.5 p-2 rounded-xl border ${dividerCls} ${subBg} grid grid-cols-10 gap-1`}
                >
                  {EXTRA_EMOJIS.map((emo) => (
                    <button
                      key={emo}
                      type="button"
                      onClick={() => insertEmoji(emo)}
                      className="h-7 rounded-md hover:bg-black/10 dark:hover:bg-white/10 text-sm flex items-center justify-center cursor-pointer"
                    >
                      {emo}
                    </button>
                  ))}
                </div>
              )}

              {sendErr && (
                <div className="text-[11px] font-bold text-rose-500 mt-1">{sendErr}</div>
              )}

              <form onSubmit={handleSendMessage} className="mt-1.5 flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={240}
                  style={{ fontSize: `${Math.round(12.5 * Math.min(1.25, chatZoomValue))}px` }}
                  placeholder={
                    replyTarget
                      ? `${replyTarget.senderName} mesajına yanıtınızı yazın...`
                      : viewTab === 'OZEL'
                      ? `${partnerDispName} kişisine özel mesaj yazın...`
                      : 'ETML Meydan mesajınızı yazın...'
                  }
                  className={`flex-1 h-10 px-3.5 rounded-full font-medium outline-none border ${dividerCls} ${subBg}`}
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className={`h-10 px-4 rounded-full ${
                    viewTab === 'OZEL'
                      ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                      : 'bg-[#00985f] hover:bg-[#00b06f] text-white'
                  } disabled:opacity-40 text-xs font-black shrink-0 cursor-pointer transition-colors`}
                >
                  Gönder
                </button>
              </form>
            </div>
          </>
        )}
      </div>
    </div>
  );
}