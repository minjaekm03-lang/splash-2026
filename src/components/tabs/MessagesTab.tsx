"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { ALLOWED_MEMBERS } from "@/lib/constants";
import { PushNotificationToggle } from "@/components/PushNotificationToggle";
import type { PublicMessage, PublicThreadSummary, PublicUser } from "@/lib/types";

interface MessagesTabProps {
  currentUser: PublicUser;
  initialRecipientName?: string | null;
  onConsumedInitialRecipient?: () => void;
  initialThreadId?: string | null;
  onConsumedInitialThread?: () => void;
  onReadStateChange?: () => void;
  /** 채팅방·새 쪽지 고르기가 열리고 닫힐 때 홈에 알려 뒤로 가기 히스토리와 맞춘다 */
  onDetailOpenChange?: (open: boolean) => void;
  /** 뒤로 가기 때 홈이 직접 불러 목록으로 나가게, 닫기 함수를 등록해 둔다 */
  registerDetailClose?: (close: (() => void) | null) => void;
}

function getReadStorageKey(userId: string): string {
  return `splash_read_threads_${userId}`;
}

function getReadMap(userId: string): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(getReadStorageKey(userId)) || "{}");
  } catch {
    return {};
  }
}

function markThreadRead(userId: string, threadId: string, timestampMs?: number) {
  if (typeof window === "undefined") return;
  const map = getReadMap(userId);
  map[threadId] = Math.max(map[threadId] || 0, timestampMs || Date.now());
  try {
    localStorage.setItem(getReadStorageKey(userId), JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

const KST_TIME_ZONE = "Asia/Seoul";

function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString("ko-KR", {
    timeZone: KST_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
}

// 한국 시간 기준 YYYY-MM-DD 키 — 대화방 날짜 구분선을 나눌 때 씁니다.
function getKstDateKey(iso: string | number | Date): string {
  return new Date(iso).toLocaleDateString("en-CA", {
    timeZone: KST_TIME_ZONE,
  });
}

// 대화방 날짜 구분선 문구: 2026년 12월 5일 (토)
function formatDaySeparator(iso: string): string {
  const date = new Date(iso);
  const day = date.toLocaleDateString("ko-KR", {
    timeZone: KST_TIME_ZONE,
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const weekday = date.toLocaleDateString("ko-KR", {
    timeZone: KST_TIME_ZONE,
    weekday: "short",
  });
  return `${day} (${weekday})`;
}

// 대화 목록 시각: 오늘은 시:분, 어제는 "어제", 같은 해는 12/5, 다른 해는 25.12.5
function formatThreadTimestamp(iso: string): string {
  const now = Date.now();
  const key = getKstDateKey(iso);
  const todayKey = getKstDateKey(now);

  if (key === todayKey) return formatClock(iso);
  if (key === getKstDateKey(now - 24 * 60 * 60 * 1000)) return "어제";

  const [year, month, day] = key.split("-");
  const monthDay = `${Number(month)}/${Number(day)}`;
  if (year === todayKey.slice(0, 4)) return monthDay;
  return `${year.slice(2)}.${monthDay.replace("/", ".")}`;
}

export function MessagesTab({
  currentUser,
  initialRecipientName,
  onConsumedInitialRecipient,
  initialThreadId,
  onConsumedInitialThread,
  onReadStateChange,
  onDetailOpenChange,
  registerDetailClose,
}: MessagesTabProps) {
  const [threads, setThreads] = useState<PublicThreadSummary[]>([]);
  const [readMap, setReadMap] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Active Chat Room (either an existing DB thread OR a local draft before first message is sent!)
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [draftRecipient, setDraftRecipient] = useState<string | null>(null);
  const [activeHeader, setActiveHeader] = useState<{
    id: string;
    my_role: "initiator" | "recipient";
    display_name: string;
    display_emoji: string;
    is_partner_anonymous: boolean;
  } | null>(null);
  const [messages, setMessages] = useState<PublicMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const messagesBoxRef = useRef<HTMLDivElement>(null);

  const loadThreads = useCallback(async () => {
    try {
      const res = await fetch("/api/threads", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setThreads(data.threads || []);
        setReadMap(getReadMap(currentUser.id));
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser.id]);

  const loadChatMessages = useCallback(
    async (threadId: string) => {
      const res = await fetch(`/api/threads/${threadId}/messages`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setActiveHeader(data.thread);
        const list: PublicMessage[] = data.messages || [];
        setMessages(list);
        const lastTs =
          list.length > 0
            ? new Date(list[list.length - 1].created_at).getTime()
            : Date.now();
        markThreadRead(currentUser.id, threadId, Math.max(Date.now(), lastTs + 1000));
        setReadMap(getReadMap(currentUser.id));
        onReadStateChange?.();
      }
    },
    [currentUser.id, onReadStateChange]
  );

  const startChatWithMember = useCallback(
    async (recipientName: string) => {
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      }

      // Check latest threads to see if we already started a real conversation with this member
      const res = await fetch("/api/threads", { cache: "no-store" });
      let existing: PublicThreadSummary | undefined;
      if (res.ok) {
        const data = await res.json();
        const list: PublicThreadSummary[] = data.threads || [];
        setThreads(list);
        existing = list.find(
          (t) => t.my_role === "initiator" && t.display_name === recipientName
        );
      }

      // 고르기 창을 닫는 순간과 채팅방이 열리는 순간을 한 번에 처리해,
      // 뒤로 가기 히스토리가 잠깐 비었다가 다시 쌓이는 일이 없게 한다.
      setPickerOpen(false);

      if (existing) {
        setDraftRecipient(null);
        setActiveThreadId(existing.id);
        await loadChatMessages(existing.id);
        return;
      }

      // Open a pure client-side draft chat — DO NOT create a DB thread until the first message is actually sent!
      setActiveThreadId(null);
      setDraftRecipient(recipientName);
      setMessages([]);
      setActiveHeader({
        id: "draft",
        my_role: "initiator",
        display_name: recipientName,
        display_emoji: "🏊",
        is_partner_anonymous: false,
      });
    },
    [loadChatMessages]
  );

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  // Keep the thread list itself fresh while the inbox is open, so a note that
  // arrives while they are already looking at 익명쪽지 shows up as NEW.
  useEffect(() => {
    if (activeThreadId || draftRecipient) return;
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      loadThreads();
    }, 8000);
    return () => clearInterval(interval);
  }, [activeThreadId, draftRecipient, loadThreads]);

  // Handle direct jump from a flipped member card ("익명 쪽지 보내기")
  useEffect(() => {
    if (initialRecipientName && initialRecipientName !== currentUser.name) {
      startChatWithMember(initialRecipientName).finally(() => {
        onConsumedInitialRecipient?.();
      });
    }
  }, [
    initialRecipientName,
    currentUser.name,
    startChatWithMember,
    onConsumedInitialRecipient,
  ]);

  // Handle direct jump from a toast notification banner
  useEffect(() => {
    if (initialThreadId) {
      setDraftRecipient(null);
      setActiveThreadId(initialThreadId);
      loadChatMessages(initialThreadId).finally(() => {
        onConsumedInitialThread?.();
      });
    }
  }, [initialThreadId, loadChatMessages, onConsumedInitialThread]);

  // KakaoTalk-style live polling every 3 seconds when a chat room is open
  useEffect(() => {
    if (!activeThreadId) return;
    loadChatMessages(activeThreadId);
    const interval = setInterval(() => {
      loadChatMessages(activeThreadId);
    }, 3000);
    return () => clearInterval(interval);
  }, [activeThreadId, loadChatMessages]);

  useEffect(() => {
    // Scroll ONLY the inner messages box (never yank the outer page scroll!)
    if (messagesBoxRef.current) {
      messagesBoxRef.current.scrollTop = messagesBoxRef.current.scrollHeight;
    }
  }, [messages.length, activeThreadId]);

  // ---- 뒤로 가기 히스토리와 상세 화면(채팅방·새 쪽지 고르기) 상태를 맞춘다 ----
  const detailOpen = Boolean(
    pickerOpen || ((activeThreadId || draftRecipient) && activeHeader)
  );
  const reportedDetailOpenRef = useRef(false);

  useEffect(() => {
    if (reportedDetailOpenRef.current === detailOpen) return;
    reportedDetailOpenRef.current = detailOpen;
    onDetailOpenChange?.(detailOpen);
  }, [detailOpen, onDetailOpenChange]);

  const closeChatRoom = useCallback(() => {
    setPickerOpen(false);
    setActiveThreadId(null);
    setDraftRecipient(null);
    setActiveHeader(null);
    setMessages([]);
    loadThreads();
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  }, [loadThreads]);

  // 폰 뒤로 가기로 상세 화면을 벗어날 때 홈이 바로 부를 수 있게 닫기 함수를 맡겨 둔다
  useEffect(() => {
    registerDetailClose?.(closeChatRoom);
    return () => registerDetailClose?.(null);
  }, [registerDetailClose, closeChatRoom]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!activeThreadId && !draftRecipient) || !inputText.trim() || sending) return;
    const text = inputText.trim();
    setInputText("");
    setSending(true);

    // 0ms Optimistic UI: render the sent bubble immediately like KakaoTalk!
    const tempId = `temp-${Date.now()}`;
    const optimisticMsg: PublicMessage = {
      id: tempId,
      thread_id: activeThreadId || "draft",
      sender_role: activeHeader?.my_role || "initiator",
      is_mine: true,
      is_read: false,
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      if (!activeThreadId && draftRecipient) {
        const res = await fetch("/api/threads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            recipient_name: draftRecipient,
            initial_message: text,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setDraftRecipient(null);
          setActiveThreadId(data.thread.id);
          markThreadRead(currentUser.id, data.thread.id, Date.now() + 1000);
          // Refresh silently in background without blocking UI
          loadChatMessages(data.thread.id);
          loadThreads();
        } else {
          setMessages((prev) => prev.filter((m) => m.id !== tempId));
          setInputText(text);
        }
        return;
      }

      const res = await fetch(`/api/threads/${activeThreadId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text }),
      });
      if (res.ok) {
        const data = await res.json();
        const saved: PublicMessage = data.message;
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? saved : m))
        );
        markThreadRead(currentUser.id, activeThreadId!, Date.now() + 1000);
        // Update thread list quietly in background
        loadThreads();
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setInputText(text);
      }
    } finally {
      setSending(false);
    }
  };

  // ================= KAKAO-STYLE CHAT ROOM VIEW =================
  if ((activeThreadId || draftRecipient) && activeHeader) {
    return (
      <div className="flex flex-col h-[calc(100dvh-146px)] sm:h-[calc(100dvh-172px)] max-h-[780px] rounded-[24px] bg-[#121218] border border-white/12 overflow-hidden shadow-2xl">
        {/* Chat Room Header */}
        <div className="px-3.5 py-2.5 sm:px-4 sm:py-3 bg-[#181822] border-b border-white/10 flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={closeChatRoom}
              aria-label="채팅방 나가기"
              className="w-9 h-9 rounded-full bg-white/[0.06] flex items-center justify-center text-white hover:bg-white/15 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#00E5FF]/25 to-[#1EC8FF]/25 border border-white/15 flex items-center justify-center text-lg shrink-0">
              {activeHeader.display_emoji}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-black text-white text-sm sm:text-base truncate">
                  {activeHeader.display_name}
                </h3>
                <span
                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                    activeHeader.is_partner_anonymous
                      ? "bg-[#FF2E93]/20 text-[#FF7AB8]"
                      : "bg-[#1EC8FF]/20 text-[#1EC8FF]"
                  }`}
                >
                  {activeHeader.is_partner_anonymous
                    ? "익명 발신"
                    : "내가 익명으로 보냄"}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 truncate">
                {activeHeader.is_partner_anonymous
                  ? "상대방은 익명으로 메시지를 보냈어요"
                  : "상대방 화면에는 '익명'으로만 표시돼요"}
              </p>
            </div>
          </div>
        </div>

        {/* Messages Scroll Area */}
        <div
          ref={messagesBoxRef}
          className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-2.5 bg-[#0E0E13]"
        >
          <div className="text-center pb-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.05] text-[11px] text-zinc-400">
              <ShieldCheck className="w-3.5 h-3.5 text-[#1EC8FF]" />
              {activeHeader.is_partner_anonymous
                ? "이 대화방은 발신자 익명이 철저히 보장됩니다"
                : `${activeHeader.display_name}님에게는 '익명'으로만 표시돼요`}
            </span>
          </div>

          {messages.length === 0 ? (
            <div className="text-center py-14 space-y-2">
              <div className="text-3xl">🫧</div>
              <p className="text-sm font-bold text-zinc-300">
                첫 익명 메시지를 보내보세요!
              </p>
              <p className="text-xs text-zinc-500">
                카톡처럼 편하게 주고받을 수 있어요.
              </p>
            </div>
          ) : (
            messages.map((msg, index) => {
              const prev = index > 0 ? messages[index - 1] : null;
              const showDaySeparator =
                !prev ||
                getKstDateKey(prev.created_at) !== getKstDateKey(msg.created_at);

              return (
                <React.Fragment key={msg.id}>
                  {showDaySeparator && (
                    <div className="flex justify-center py-1">
                      <span className="inline-flex items-center px-3 py-1 rounded-full bg-white/[0.05] text-[11px] text-zinc-400">
                        {formatDaySeparator(msg.created_at)}
                      </span>
                    </div>
                  )}
                  <div
                    className={`flex flex-col ${
                      msg.is_mine ? "items-end" : "items-start"
                    }`}
                  >
                    {!msg.is_mine && (
                      <span className="text-[11px] font-bold text-zinc-400 ml-1 mb-1">
                        {activeHeader.display_emoji} {activeHeader.display_name}
                      </span>
                    )}
                    <div
                      className={`flex items-end gap-1.5 max-w-[82%] ${
                        msg.is_mine ? "flex-row-reverse" : "flex-row"
                      }`}
                    >
                      <div
                        className={`px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                          msg.is_mine
                            ? "rounded-[20px] rounded-tr-[6px] bg-[#1EC8FF] text-black font-semibold shadow-[0_4px_16px_rgba(30,200,255,0.22)]"
                            : "rounded-[20px] rounded-tl-[6px] bg-[#20202B] text-white border border-white/10"
                        }`}
                      >
                        {msg.content}
                      </div>
                      <div
                        className={`flex flex-col shrink-0 pb-0.5 ${
                          msg.is_mine ? "items-end" : "items-start"
                        }`}
                      >
                        {msg.is_mine && msg.is_read === false && (
                          <span className="text-[10px] font-black text-[#FFD600] leading-none mb-0.5">
                            1
                          </span>
                        )}
                        <span className="text-[10px] text-zinc-500 leading-none">
                          {formatClock(msg.created_at)}
                        </span>
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* Bottom Input Bar */}
        <form
          onSubmit={handleSendMessage}
          className="p-2.5 sm:p-3 bg-[#181822] border-t border-white/10 flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="메시지를 입력하세요..."
            className="flex-1 rounded-full bg-white/[0.07] border border-white/12 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#1EC8FF]"
          />
          <button
            type="submit"
            disabled={sending || !inputText.trim()}
            className="h-11 w-11 rounded-full bg-[#1EC8FF] text-black flex items-center justify-center shrink-0 hover:brightness-110 active:scale-95 disabled:opacity-40 transition-all"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    );
  }

  // ================= CHAT THREAD LIST VIEW =================
  return (
    <div className="space-y-4 pb-8">
      {/* Header Banner */}
      <div className="rounded-[28px] bg-gradient-to-br from-[#00E5FF]/25 via-[#2563EB]/20 to-[#14141A] border border-white/12 p-5 flex items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-2xl font-black text-white">익명 쪽지</h2>
          <p className="text-xs text-zinc-300 leading-relaxed">
            평소에 익명으로 하고 싶었던 말이나 궁금한 점, 마니또에게도 편하게 쪽지 보내보세요!{" "}
            <strong className="text-white">익명 절대 보장 🔒</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="px-4 py-3 rounded-full bg-[#1EC8FF] text-black font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-[0_8px_24px_rgba(30,200,255,0.35)] hover:brightness-110 active:scale-95 transition-all shrink-0"
        >
          <MessageSquarePlus className="w-4 h-4" />
          새 쪽지
        </button>
      </div>

      {/* 앱을 꺼둬도 오는 쪽지 알림 켜기 */}
      <PushNotificationToggle />

      {/* Threads List */}
      {loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 rounded-3xl bg-white/[0.04] animate-pulse" />
          ))}
        </div>
      ) : threads.length === 0 ? (
        <div className="rounded-[28px] bg-[#14141A] border border-white/10 p-10 text-center space-y-3">
          <div className="text-4xl">💬</div>
          <p className="text-sm font-bold text-white">
            아직 주고받은 익명 쪽지가 없어요!
          </p>
          <p className="text-xs text-zinc-500">
            하고 싶은 말이나 궁금한 점을 익명으로 보내보세요.
          </p>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="mt-2 px-5 py-2.5 rounded-full bg-[#1EC8FF] text-black text-xs font-black"
          >
            첫 익명 쪽지 보내기
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {threads.map((t) => {
            const lastTs = new Date(t.last_message_at).getTime();
            const isUnread =
              !t.last_message_is_mine && lastTs > (readMap[t.id] || 0);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  markThreadRead(currentUser.id, t.id, Math.max(Date.now(), lastTs + 1000));
                  setReadMap(getReadMap(currentUser.id));
                  onReadStateChange?.();
                  setActiveThreadId(t.id);
                  if (typeof window !== "undefined") {
                    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
                  }
                }}
                className={`w-full text-left rounded-[24px] p-4 transition-all flex items-center gap-3.5 border ${
                  isUnread
                    ? "bg-[#1B1726] border-[#FF2E93]/55 shadow-[0_8px_24px_rgba(255,46,147,0.18)]"
                    : "bg-[#14141A] hover:bg-[#1B1B24] border-white/10 hover:border-white/20"
                }`}
              >
                <div
                  className={`relative w-12 h-12 rounded-2xl flex items-center justify-center text-xl shrink-0 border ${
                    t.is_partner_anonymous
                      ? "bg-[#FF2E93]/15 border-[#FF2E93]/35"
                      : "bg-[#1EC8FF]/15 border-[#1EC8FF]/35"
                  }`}
                >
                  {t.display_emoji}
                  {isUnread && (
                    <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-[#FF2E93] ring-2 ring-[#14141A]" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-black text-white text-sm sm:text-base truncate">
                        {t.display_name}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                          t.is_partner_anonymous
                            ? "bg-[#FF2E93]/20 text-[#FF7AB8]"
                            : "bg-[#1EC8FF]/15 text-[#1EC8FF]"
                        }`}
                      >
                        {t.is_partner_anonymous ? "익명 도착" : "익명 발신"}
                      </span>
                      {isUnread && (
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-[#FF2E93] text-white shrink-0">
                          NEW
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-zinc-500 shrink-0">
                      {formatThreadTimestamp(t.last_message_at)}
                    </span>
                  </div>
                  <p
                    className={`text-xs truncate mt-1 ${
                      isUnread ? "text-white font-bold" : "text-zinc-400"
                    }`}
                  >
                    {t.last_message}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Member Picker Modal for Starting New Anonymous Chat */}
      <AnimatePresence>
        {pickerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setPickerOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 30, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-[30px] bg-[#16161E] border border-white/15 p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-black text-white">
                    누구에게 익명 쪽지를 보낼까요?
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    받는 사람 화면에는{" "}
                    <span className="text-[#1EC8FF] font-bold">익명</span>
                    으로만 표시돼요! (게시판 닉네임도 비공개)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-zinc-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {ALLOWED_MEMBERS.filter((n) => n !== currentUser.name).map(
                  (name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => startChatWithMember(name)}
                      className="py-3 px-2 rounded-2xl bg-white/[0.05] hover:bg-[#1EC8FF] hover:text-black border border-white/10 text-sm font-bold text-white transition-all active:scale-95"
                    >
                      {name}
                    </button>
                  )
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
