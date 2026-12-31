'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/utils/supabase';
import { getClubLogoUrl } from '@/components/FavoriteTeamSelector';
import type { PortalSession } from '@/components/PortalAuthGate';

interface ChatMessageRow {
  id: number;
  sender_id: string;
  sender_name: string;
  sender_team: string;
  message: string;
  created_at: string;
}

interface OnlineMember {
  userId: string;
  name: string;
  favTeam: string;
}

interface Etml54LiveChatProps {
  eliteSession: PortalSession;
  isAdminUser: boolean;
  eliteAccountsMap: Record<string, { name: string; favTeam: string }>;
  isLight: boolean;
  nameCaseMode: 'corporate' | 'upper';
}

const QUICK_EMOJIS = ['⚽', '🔥', '🎯', '👏', '😂', '😱', '🧿', '☕', '💪', '🏆'];
const EXTRA_EMOJIS = [
  '😀', '😎', '🥳', '🤔', '😤', '😭', '🤣', '🙌', '🤝', '👍',
  '👎', '❤️', '💛', '💙', '🦅', '🦁', '🐤', '⚡', '🚨', '💯'
];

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

export default function Etml54LiveChat({
  eliteSession,
  isAdminUser,
  eliteAccountsMap,
  isLight,
  nameCaseMode
}: Etml54LiveChatProps) {
  const myUid = String(eliteSession?.userId || '').trim();
  // Ek güvenlik: Championship (G...) veya boş ID gelirse hiçbir şey çalıştırma
  const isValidEliteUid = Boolean(
    myUid && eliteSession?.role === 'player' && !/^G[0-9A-F]{9}$/.test(myUid)
  );

  const myAccount = eliteAccountsMap[myUid];
  const myName = myAccount?.name || eliteSession.name || myUid;
  const myFavTeam = myAccount?.favTeam || eliteSession.favoriteTeam || '';

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [showOnlineList, setShowOnlineList] = useState<boolean>(true);
  const [showEmojiTray, setShowEmojiTray] = useState<boolean>(false);

  const [messages, setMessages] = useState<ChatMessageRow[]>([]);
  const [onlineMembers, setOnlineMembers] = useState<OnlineMember[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [draft, setDraft] = useState<string>('');
  const [sending, setSending] = useState<boolean>(false);
  const [sendErr, setSendErr] = useState<string>('');

  const channelRef = useRef<any>(null);
  const isOpenRef = useRef<boolean>(false);
  isOpenRef.current = isOpen;

  const lastSeenIdRef = useRef<number>(0);
  const lastSendMsRef = useRef<number>(0);
  const listBottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    setTimeout(() => {
      listBottomRef.current?.scrollIntoView({ behavior, block: 'end' });
    }, 40);
  }, []);

  const loadRecentMessages = useCallback(async (onlyAfterId = 0) => {
    if (!isValidEliteUid) return;
    try {
      if (onlyAfterId > 0) {
        const { data } = await supabase
          .from('etml54_chat_messages')
          .select('id, sender_id, sender_name, sender_team, message, created_at')
          .gt('id', onlyAfterId)
          .order('id', { ascending: true })
          .limit(50);

        if (data && data.length > 0) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const merged = [...prev];
            let addedCount = 0;
            data.forEach((row: any) => {
              const numId = Number(row.id);
              if (!seen.has(numId)) {
                seen.add(numId);
                merged.push(row as ChatMessageRow);
                if (String(row.sender_id) !== myUid) addedCount += 1;
              }
            });
            const trimmed = merged.slice(-60);
            const maxId = trimmed[trimmed.length - 1]?.id || lastSeenIdRef.current;
            lastSeenIdRef.current = Math.max(lastSeenIdRef.current, maxId);
            if (!isOpenRef.current && addedCount > 0) {
              setUnreadCount((u) => u + addedCount);
            }
            return trimmed;
          });
          if (isOpenRef.current) scrollToBottom('smooth');
        }
        return;
      }

      const { data } = await supabase
        .from('etml54_chat_messages')
        .select('id, sender_id, sender_name, sender_team, message, created_at')
        .order('id', { ascending: false })
        .limit(50);

      if (data) {
        const ordered = [...data].reverse() as ChatMessageRow[];
        setMessages(ordered);
        const maxId = ordered[ordered.length - 1]?.id || 0;
        lastSeenIdRef.current = maxId;
      }
    } catch {}
  }, [isValidEliteUid, myUid, scrollToBottom]);

  // İlk açılışta son 50 mesajı bir kez yükle
  useEffect(() => {
    if (!isValidEliteUid) return;
    void loadRecentMessages(0);
  }, [isValidEliteUid, loadRecentMessages]);

  // Presence (Kimler Online) + Broadcast (Anlık Mesaj) + Arka Plan Uyku Koruması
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
          if (!cleanId || /^G[0-9A-F]{9}$/.test(cleanId)) return;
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
          if (!payload || !payload.id) return;
          const incoming = payload as ChatMessageRow;
          lastSeenIdRef.current = Math.max(lastSeenIdRef.current, Number(incoming.id));

          setMessages((prev) => {
            if (prev.some((m) => Number(m.id) === Number(incoming.id))) return prev;
            return [...prev, incoming].slice(-60);
          });

          if (isOpenRef.current) {
            scrollToBottom('smooth');
          } else if (String(incoming.sender_id) !== myUid) {
            setUnreadCount((u) => u + 1);
          }
        })
        .on('broadcast', { event: 'del_msg' }, ({ payload }: any) => {
          const targetId = Number(payload?.id || 0);
          if (!targetId) return;
          setMessages((prev) => prev.filter((m) => Number(m.id) !== targetId));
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
        void loadRecentMessages(lastSeenIdRef.current);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      disconnectChannel();
    };
  }, [isValidEliteUid, myUid, myName, myFavTeam, eliteAccountsMap, loadRecentMessages, scrollToBottom]);

  // Pencere açıldığında okunmamış sayacını sıfırla ve en alta in
  useEffect(() => {
    if (isOpen) {
      setUnreadCount(0);
      scrollToBottom('auto');
    }
  }, [isOpen, scrollToBottom]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isValidEliteUid || sending) return;

    const text = draft.trim().replace(/\s+/g, ' ');
    if (!text) return;
    if (text.length > 240) {
      setSendErr('Mesaj en fazla 240 karakter olabilir.');
      return;
    }

    const now = Date.now();
    if (now - lastSendMsRef.current < 1000) return;
    lastSendMsRef.current = now;

    setSending(true);
    setSendErr('');
    try {
      const { data, error } = await supabase
        .from('etml54_chat_messages')
        .insert([
          {
            sender_id: myUid,
            sender_name: myName,
            sender_team: myFavTeam,
            message: text
          }
        ])
        .select('id, sender_id, sender_name, sender_team, message, created_at')
        .single();

      if (error || !data) {
        setSendErr('Mesaj gönderilemedi, bağlantınızı kontrol edin.');
        return;
      }

      const savedRow = data as ChatMessageRow;
      lastSeenIdRef.current = Math.max(lastSeenIdRef.current, Number(savedRow.id));
      setDraft('');
      setShowEmojiTray(false);

      setMessages((prev) => {
        if (prev.some((m) => Number(m.id) === Number(savedRow.id))) return prev;
        return [...prev, savedRow].slice(-60);
      });
      scrollToBottom('smooth');

      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'new_msg',
          payload: savedRow
        });
      }
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (msgId: number) => {
    await supabase.from('etml54_chat_messages').delete().eq('id', msgId);
    setMessages((prev) => prev.filter((m) => Number(m.id) !== msgId));
    if (channelRef.current) {
      await channelRef.current.send({
        type: 'broadcast',
        event: 'del_msg',
        payload: { id: msgId }
      });
    }
  };

  const insertEmoji = (emo: string) => {
    setDraft((prev) => (prev.length + emo.length <= 240 ? `${prev}${emo}` : prev));
    inputRef.current?.focus();
  };

  const effectiveOnlineCount = useMemo(() => {
    if (onlineMembers.length > 0) return onlineMembers.length;
    return 1;
  }, [onlineMembers]);

  if (!isValidEliteUid) return null;

  const panelBg = isLight
    ? 'bg-[#ffffff] border-[#d1d8e4] text-[#0f172a]'
    : 'bg-[#081226] border-[#1e293b] text-[#f8fafc]';
  const subBg = isLight ? 'bg-[#f1f4f9]' : 'bg-[#0d1c3a]';
  const dividerCls = isLight ? 'border-[#e2e8f0]' : 'border-[#1e293b]';
  const mutedCls = isLight ? 'text-[#64748b]' : 'text-[#94a3b8]';

  return (
    <>
      {/* SAĞ ALT YÜZEN ETML 54 SOHBET & ONLİNE TETİKLEYİCİ */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 64px)' }}
          className="fixed right-3 z-[185] h-10 px-3.5 rounded-full bg-[#07152e]/95 hover:bg-[#0b1f44] text-white border border-[#26d07c]/65 shadow-[0_6px_20px_rgba(0,0,0,0.55)] flex items-center gap-2 cursor-pointer active:scale-95 transition-all select-none tabular-nums"
          title="ETML 54 Canlı Sohbet & Online Üyeler"
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#26d07c] opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#26d07c]" />
          </span>
          <span className="text-xs font-black tracking-tight">Sohbet</span>
          <span className="px-1.5 py-0.5 rounded-full bg-[#00985f]/25 text-[#4ade80] text-[10.5px] font-black leading-none">
            {effectiveOnlineCount}
          </span>

          {unreadCount > 0 && (
            <span className="absolute -top-1.5 -right-1 min-w-[19px] h-[19px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow leading-none">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      )}

      {/* AÇILIR SOHBET VE KİMLER ONLİNE PENCERESİ */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-[340] bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:justify-end p-0 sm:p-4 font-sans"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full sm:max-w-[410px] h-[80dvh] sm:h-[600px] rounded-t-3xl sm:rounded-2xl border ${panelBg} shadow-2xl flex flex-col overflow-hidden`}
          >
            {/* 1. ÜST BAŞLIK */}
            <div className={`px-4 py-3 border-b ${dividerCls} flex items-center justify-between gap-2 shrink-0`}>
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#26d07c] animate-pulse shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-black tracking-tight truncate">
                    ETML 54 Meydan Sohbeti
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowOnlineList((p) => !p)}
                    className="text-[11px] font-extrabold text-[#26d07c] cursor-pointer hover:underline"
                  >
                    🟢 {effectiveOnlineCount} Üye Çevrimiçi {showOnlineList ? '▲' : '▼'}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className={`w-8 h-8 rounded-full ${subBg} flex items-center justify-center text-xs font-black cursor-pointer`}
                title="Kapat"
              >
                ✕
              </button>
            </div>

            {/* 2. ŞU AN ONLİNE OLAN ETML 54 ÜYELERİ ŞERİDİ */}
            {showOnlineList && (
              <div
                className={`px-3 py-2 border-b ${dividerCls} ${subBg} flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden shrink-0`}
              >
                {(onlineMembers.length > 0
                  ? onlineMembers
                  : [{ userId: myUid, name: myName, favTeam: myFavTeam }]
                ).map((m) => {
                  const crest = m.favTeam ? getClubLogoUrl(m.favTeam) : '';
                  return (
                    <div
                      key={`onl-${m.userId}`}
                      className={`shrink-0 px-2.5 py-1 rounded-full border ${dividerCls} ${
                        isLight ? 'bg-white' : 'bg-[#071126]'
                      } inline-flex items-center gap-1.5 text-[11px] font-bold`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#26d07c] shrink-0" />
                      {crest && (
                        <img
                          src={crest}
                          alt=""
                          className="w-4 h-4 object-contain shrink-0"
                        />
                      )}
                      <span className="max-w-[115px] truncate">
                        {formatMemberName(m.name, nameCaseMode)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 3. MESAJ AKIŞI */}
            <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5">
              {messages.length === 0 ? (
                <div className={`h-full flex flex-col items-center justify-center text-center px-6 text-xs ${mutedCls}`}>
                  <span className="text-2xl mb-1.5">⚽</span>
                  <span className="font-bold">ETML 54 sohbet odası hazır!</span>
                  <span className="text-[11px] mt-0.5">
                    İlk maç yorumunu veya selamı sen yazabilirsin.
                  </span>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = String(msg.sender_id) === myUid;
                  const liveAcc = eliteAccountsMap[String(msg.sender_id)];
                  const dispName = formatMemberName(
                    liveAcc?.name || msg.sender_name || msg.sender_id,
                    nameCaseMode
                  );
                  const favTeam = liveAcc?.favTeam || msg.sender_team || '';
                  const crest = favTeam ? getClubLogoUrl(favTeam) : '';
                  const canDelete = isAdminUser || isMine;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[84%] rounded-2xl px-3 py-2 shadow-xs ${
                          isMine
                            ? 'bg-[#00985f] text-white rounded-br-sm'
                            : `${subBg} border ${dividerCls} rounded-bl-sm`
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <div className="flex items-center gap-1.5 min-w-0">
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
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`text-[9.5px] font-semibold tabular-nums ${
                                isMine ? 'text-white/75' : mutedCls
                              }`}
                            >
                              {formatChatTime(msg.created_at)}
                            </span>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDeleteMessage(msg.id)}
                                title="Mesajı sil"
                                className={`text-[10px] leading-none opacity-60 hover:opacity-100 cursor-pointer ${
                                  isMine ? 'text-white' : 'text-rose-400'
                                }`}
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="text-[12.5px] sm:text-[13px] font-medium leading-snug whitespace-pre-wrap break-words select-text">
                          {msg.message}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={listBottomRef} />
            </div>

            {/* 4. HIZLI NORMAL EMOJİ ŞERİDİ */}
            <div className={`px-3 pt-2 pb-1.5 border-t ${dividerCls} shrink-0`}>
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

              {/* 5. MESAJ YAZMA KUTUSU */}
              <form
                onSubmit={handleSendMessage}
                style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
                className="mt-1.5 flex items-center gap-2 pb-1"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={240}
                  placeholder="ETML 54 mesajınızı yazın..."
                  className={`flex-1 h-10 px-3.5 rounded-full text-xs sm:text-[13px] font-medium outline-none border ${dividerCls} ${subBg}`}
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="h-10 px-4 rounded-full bg-[#00985f] hover:bg-[#00b06f] disabled:opacity-40 text-white text-xs font-black shrink-0 cursor-pointer transition-colors"
                >
                  Gönder
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}