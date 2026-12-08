"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Beer,
  Bell,
  Home,
  KeyRound,
  Layers,
  LayoutGrid,
  Lightbulb,
  Lock,
  LogOut,
  MessageCircle,
  MessageSquare,
  Settings,
  StickyNote,
  Trophy,
  UserPen,
  Waves,
  X,
} from "lucide-react";
import { MainHomeTab } from "@/components/tabs/MainHomeTab";
import { BucketListTab } from "@/components/tabs/BucketListTab";
import { SuggestionsTab } from "@/components/tabs/SuggestionsTab";
import { MembersTab } from "@/components/tabs/MembersTab";
import { AwardsTab } from "@/components/tabs/AwardsTab";
import { RollingPaperTab } from "@/components/tabs/RollingPaperTab";
import { BoardTab } from "@/components/tabs/BoardTab";
import { MessagesTab } from "@/components/tabs/MessagesTab";
import { PartyMiniGamesStage } from "@/components/present/PartyMiniGamesStage";
import { PinInput } from "@/components/PinInput";
import { ForcePinResetModal } from "@/components/ForcePinResetModal";
import { BIRTH_YEARS } from "@/lib/constants";
import type { PublicThreadSummary, PublicUser } from "@/lib/types";

const MBTI_TYPES = [
  "ENFP", "ENFJ", "ENTP", "ENTJ",
  "ESFP", "ESFJ", "ESTP", "ESTJ",
  "INFP", "INFJ", "INTP", "INTJ",
  "ISFP", "ISFJ", "ISTP", "ISTJ",
] as const;

type TabId =
  | "main"
  | "members"
  | "awards"
  | "rolling"
  | "board"
  | "messages"
  | "bucket"
  | "suggestions"
  | "games";

export default function HomePage() {
  const router = useRouter();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("main");
  const [chatTarget, setChatTarget] = useState<string | null>(null);
  const [jumpThreadId, setJumpThreadId] = useState<string | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Live incoming message notification state
  const [unreadCount, setUnreadCount] = useState(0);
  const [incomingToast, setIncomingToast] = useState<{
    threadId: string;
    senderLabel: string;
    emoji: string;
    preview: string;
  } | null>(null);
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const initialPollDoneRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Profile Edit / PIN Change modal state
  const [modalView, setModalView] = useState<"profile" | "pin">("profile");
  const [editNickname, setEditNickname] = useState("");
  const [mbti, setMbti] = useState("");
  const [age, setAge] = useState("");
  const [favoritePool, setFavoritePool] = useState("");
  const [obsession, setObsession] = useState("");
  const [goal2027, setGoal2027] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmNewPin, setConfirmNewPin] = useState("");
  const [modalMessage, setModalMessage] = useState("");
  const [modalSaving, setModalSaving] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!data.user) {
          router.replace("/");
          return;
        }
        if (!data.user.profile_completed) {
          router.replace("/onboarding");
          return;
        }
        setUser(data.user);
        setEditNickname(data.user.nickname || "");
        setMbti(data.user.mbti || "");
        setAge(data.user.age || "");
        setFavoritePool(data.user.favorite_pool || "");
        setObsession(data.user.current_obsession || "");
        setGoal2027(data.user.goal_2027 || "");
      })
      .catch(() => router.replace("/"));
  }, [router]);

  const checkUnreadMessages = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/threads", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const threads: PublicThreadSummary[] = data.threads || [];

      let readMap: Record<string, number> = {};
      try {
        readMap = JSON.parse(
          localStorage.getItem(`splash_read_threads_${user.id}`) || "{}"
        );
      } catch {
        readMap = {};
      }

      let count = 0;
      let newestUnread: PublicThreadSummary | null = null;

      for (const t of threads) {
        const ts = new Date(t.last_message_at).getTime();
        const isUnread = !t.last_message_is_mine && ts > (readMap[t.id] || 0);
        if (isUnread) {
          count += 1;
          if (
            initialPollDoneRef.current &&
            t.last_message_id &&
            !seenMsgIdsRef.current.has(t.last_message_id)
          ) {
            newestUnread = t;
          }
        }
        if (t.last_message_id) {
          seenMsgIdsRef.current.add(t.last_message_id);
        }
      }

      initialPollDoneRef.current = true;
      setUnreadCount(count);

      if (newestUnread) {
        setIncomingToast({
          threadId: newestUnread.id,
          senderLabel: newestUnread.display_name,
          emoji: newestUnread.display_emoji,
          preview: newestUnread.last_message,
        });
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          try {
            navigator.vibrate(120);
          } catch {
            // ignore
          }
        }
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => {
          setIncomingToast(null);
        }, 5500);
      }
    } catch {
      // ignore transient network error
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    checkUnreadMessages();
    const interval = setInterval(checkUnreadMessages, 5000);
    return () => {
      clearInterval(interval);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [user, checkUnreadMessages]);

  const handleStartAnonymousChat = (targetName: string) => {
    setChatTarget(targetName);
    setActiveTab("messages");
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/");
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalSaving(true);
    setModalMessage("");
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: user && !user.nickname_locked ? editNickname.trim() : undefined,
          mbti: mbti.trim().toUpperCase(),
          age: age.trim(),
          favorite_pool: favoritePool.trim(),
          current_obsession: obsession.trim(),
          goal_2027: goal2027.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalMessage(data.error || "저장 실패");
      } else {
        setUser(data.user);
        setModalMessage("프로필 카드가 업데이트되었어요! 🫧");
      }
    } finally {
      setModalSaving(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalSaving(true);
    setModalMessage("");
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPin, newPin, confirmNewPin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalMessage(data.error || "변경 실패");
      } else {
        setCurrentPin("");
        setNewPin("");
        setConfirmNewPin("");
        setModalMessage("비밀번호가 변경되었습니다!");
      }
    } finally {
      setModalSaving(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0B0E]">
        <div className="w-9 h-9 rounded-full border-2 border-[#1ED760] border-t-transparent animate-spin" />
      </div>
    );
  }

  const navItems: {
    id: TabId;
    label: string;
    icon: React.ReactNode;
    isActive?: boolean;
  }[] = [
    { id: "main", label: "홈", icon: <Home className="w-4 h-4 sm:w-[18px] sm:h-[18px]" /> },
    { id: "members", label: "멤버카드", icon: <Layers className="w-4 h-4 sm:w-[18px] sm:h-[18px]" /> },
    { id: "awards", label: "어워즈", icon: <Trophy className="w-4 h-4 sm:w-[18px] sm:h-[18px]" /> },
    { id: "rolling", label: "롤링페이퍼", icon: <StickyNote className="w-4 h-4 sm:w-[18px] sm:h-[18px]" /> },
    { id: "board", label: "게시판", icon: <MessageSquare className="w-4 h-4 sm:w-[18px] sm:h-[18px]" /> },
    {
      id: "bucket",
      label: "더보기",
      icon: <LayoutGrid className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />,
      isActive:
        activeTab === "bucket" ||
        activeTab === "suggestions" ||
        activeTab === "games",
    },
  ];

  return (
    <div className="min-h-screen bg-[#0B0B0E] noise-overlay text-white pb-20 sm:pb-24">
      {/* Subtle Ambient Background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/4 w-96 h-96 rounded-full bg-[#1ED760]/10 blur-[130px]" />
        <div className="absolute top-1/2 -right-32 w-96 h-96 rounded-full bg-[#FF2E93]/10 blur-[130px]" />
      </div>

      {/* ================= TOP STICKY HEADER ================= */}
      <header className="sticky top-0 z-30 bg-[#0B0B0E]/85 backdrop-blur-xl border-b border-white/[0.08]">
        <div className="max-w-3xl mx-auto px-3.5 sm:px-4 h-13 sm:h-16 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab("main");
              if (typeof window !== "undefined") {
                window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
              }
            }}
            className="flex items-center gap-2 shrink-0 text-left group active:scale-95 transition-transform"
            aria-label="메인 화면으로 이동"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#1ED760] to-[#00E5FF] flex items-center justify-center text-black font-poster font-extrabold text-xs sm:text-sm shadow-[0_0_20px_rgba(30,215,96,0.35)] shrink-0 group-hover:brightness-110 transition-all">
              26
            </div>
            <div className="whitespace-nowrap">
              <h1 className="font-poster text-sm sm:text-base font-extrabold tracking-tight leading-none whitespace-nowrap group-hover:text-[#1ED760] transition-colors">
                SPLASH
              </h1>
              <p className="text-[10px] font-semibold text-zinc-400 mt-0.5 whitespace-nowrap">
                수영모임 송년회
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
            {/* Messages Button (moved up from bottom dock) */}
            <button
              type="button"
              onClick={() => {
                setActiveTab("messages");
                if (typeof window !== "undefined") {
                  window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
                }
              }}
              aria-label={
                unreadCount > 0 ? `익명쪽지 · 읽지 않은 쪽지 ${unreadCount}개` : "익명쪽지"
              }
              title="익명쪽지"
              className={`relative h-8 sm:h-9 pl-2 pr-2.5 sm:pl-2.5 sm:pr-3 rounded-full flex items-center gap-1 sm:gap-1.5 border transition-all shrink-0 active:scale-95 ${
                activeTab === "messages"
                  ? "bg-[#1ED760] border-[#1ED760] text-black shadow-[0_0_14px_rgba(30,215,96,0.45)]"
                  : "bg-white/[0.07] hover:bg-white/[0.14] border-white/12 text-zinc-200 hover:text-white"
              }`}
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span className="text-[10px] sm:text-xs font-black tracking-tight whitespace-nowrap">
                익명쪽지
              </span>
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#FF2E93] text-white text-[9px] font-black flex items-center justify-center border-2 border-[#0B0B0E] shadow-[0_0_10px_rgba(255,46,147,0.8)]">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            {/* Admin Button — ONLY visible to 김민재 */}
            {user.is_admin && (
              <Link
                href="/admin"
                aria-label="관리자 페이지"
                title="관리자 페이지"
                className="w-8 h-8 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-full bg-[#FFD600]/15 hover:bg-[#FFD600]/25 border border-[#FFD600]/40 text-[#FFD600] text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 transition-all whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">관리자</span>
              </Link>
            )}

            {/* User Pill (opens My Profile / PIN / Logout) */}
            <button
              type="button"
              onClick={() => {
                setModalMessage("");
                setModalView("profile");
                setProfileModalOpen(true);
              }}
              className="pl-1.5 pr-2 sm:pl-2.5 sm:pr-3 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] border border-white/12 flex items-center gap-1 sm:gap-2 transition-all min-w-0 max-w-[116px] sm:max-w-none"
            >
              <span className="text-sm sm:text-base leading-none shrink-0">{user.nickname_emoji}</span>
              <div className="text-left min-w-0">
                <div className="text-[11px] sm:text-xs font-extrabold text-white leading-none whitespace-nowrap truncate">
                  {user.name}
                </div>
                <div className="text-[10px] text-[#1ED760] font-semibold leading-none mt-0.5 whitespace-nowrap truncate">
                  {user.nickname}
                </div>
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* ================= INCOMING MESSAGE TOAST BANNER ================= */}
      <AnimatePresence>
        {incomingToast && (
          <motion.div
            initial={{ opacity: 0, y: -30, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -24, scale: 0.96 }}
            className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-24px)] max-w-md"
          >
            <div
              onClick={() => {
                setJumpThreadId(incomingToast.threadId);
                setActiveTab("messages");
                setIncomingToast(null);
                if (typeof window !== "undefined") {
                  window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
                }
              }}
              className="rounded-2xl bg-[#181824]/96 backdrop-blur-2xl border border-[#FF2E93]/60 p-3.5 shadow-[0_14px_40px_rgba(255,46,147,0.3)] flex items-center gap-3 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-[#FF2E93]/20 border border-[#FF2E93]/40 flex items-center justify-center text-lg shrink-0">
                {incomingToast.emoji}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <Bell className="w-3 h-3 text-[#FF5DA8] shrink-0" />
                  <span className="text-xs font-black text-white truncate">
                    {incomingToast.senderLabel}님에게 새 쪽지 도착!
                  </span>
                </div>
                <p className="text-xs text-zinc-300 truncate mt-0.5">
                  {incomingToast.preview}
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIncomingToast(null);
                }}
                className="p-1 rounded-full text-zinc-400 hover:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= MAIN TAB CONTENT ================= */}
      <main className="relative max-w-3xl mx-auto px-3 sm:px-4 pt-3.5 sm:pt-5">
        {activeTab === "main" && (
          <MainHomeTab
            currentUser={user}
            unreadCount={unreadCount}
            onNavigateTab={(tab) => {
              setActiveTab(tab);
              if (typeof window !== "undefined") {
                window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
              }
            }}
            onStartAnonymousChat={handleStartAnonymousChat}
          />
        )}
        {(activeTab === "bucket" ||
          activeTab === "suggestions" ||
          activeTab === "games") && (
          <div className="space-y-4">
            {/* Clean 3-Menu Switcher inside 더보기 */}
            <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-full bg-[#14141C] border border-white/12 shadow-lg">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("bucket");
                  if (typeof window !== "undefined") {
                    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
                  }
                }}
                className={`py-2.5 px-2 rounded-full text-xs font-black flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                  activeTab === "bucket"
                    ? "bg-[#00E5FF] text-black shadow-[0_4px_16px_rgba(0,229,255,0.35)]"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Waves className="w-3.5 h-3.5 shrink-0" />
                버킷리스트
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("suggestions");
                  if (typeof window !== "undefined") {
                    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
                  }
                }}
                className={`py-2.5 px-2 rounded-full text-xs font-black flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                  activeTab === "suggestions"
                    ? "bg-[#FFD600] text-black shadow-[0_4px_16px_rgba(255,214,0,0.35)]"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                익명 건의함
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("games");
                  if (typeof window !== "undefined") {
                    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
                  }
                }}
                className={`py-2.5 px-2 rounded-full text-xs font-black flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                  activeTab === "games"
                    ? "bg-[#FF2E93] text-white shadow-[0_4px_16px_rgba(255,46,147,0.35)]"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Beer className="w-3.5 h-3.5 shrink-0" />
                미니게임
              </button>
            </div>

            {activeTab === "bucket" && (
              <BucketListTab
                currentUser={user}
                onBackMain={() => {
                  setActiveTab("main");
                  if (typeof window !== "undefined") {
                    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
                  }
                }}
              />
            )}
            {activeTab === "suggestions" && (
              <SuggestionsTab
                currentUser={user}
                onBackMain={() => {
                  setActiveTab("main");
                  if (typeof window !== "undefined") {
                    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
                  }
                }}
              />
            )}
            {activeTab === "games" && (
              <PartyMiniGamesStage isAdmin={user.is_admin} />
            )}
          </div>
        )}
        {activeTab === "members" && (
          <MembersTab
            currentUser={user}
            onStartAnonymousChat={handleStartAnonymousChat}
          />
        )}
        {activeTab === "awards" && <AwardsTab currentUser={user} />}
        {activeTab === "rolling" && <RollingPaperTab currentUser={user} />}
        {activeTab === "board" && <BoardTab currentUser={user} />}
        {activeTab === "messages" && (
          <MessagesTab
            currentUser={user}
            initialRecipientName={chatTarget}
            onConsumedInitialRecipient={() => setChatTarget(null)}
            initialThreadId={jumpThreadId}
            onConsumedInitialThread={() => setJumpThreadId(null)}
            onReadStateChange={checkUnreadMessages}
          />
        )}
      </main>

      {/* ================= BOTTOM FLOATING SPOTIFY DOCK ================= */}
      <nav className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-16px)] max-w-xl">
        <div className="grid grid-cols-6 gap-0.5 p-1 sm:p-1.5 rounded-full bg-[#16161F]/94 backdrop-blur-2xl border border-white/15 shadow-[0_14px_40px_rgba(0,0,0,0.75)]">
          {navItems.map((item) => {
            const active =
              item.isActive !== undefined
                ? item.isActive
                : activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  if (typeof window !== "undefined") {
                    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
                  }
                }}
                className={`relative py-2 sm:py-2.5 px-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 transition-all ${
                  active ? "text-black" : "text-zinc-400 hover:text-white"
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="activeDockPill"
                    transition={{ type: "spring", stiffness: 360, damping: 28 }}
                    className="absolute inset-0 rounded-full bg-[#1ED760] shadow-[0_4px_20px_rgba(30,215,96,0.4)]"
                  />
                )}
                <span className="relative z-10">{item.icon}</span>
                <span className="relative z-10 text-[8.5px] sm:text-[10px] font-black tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* ================= MY PROFILE / PIN / LOGOUT MODAL ================= */}
      <AnimatePresence>
        {profileModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setProfileModalOpen(false)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-[30px] bg-[#16161F] border border-white/15 p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-11 h-11 rounded-2xl bg-[#1ED760]/15 border border-[#1ED760]/35 flex items-center justify-center text-2xl">
                    {user.nickname_emoji}
                  </span>
                  <div>
                    <h3 className="text-lg font-black text-white">
                      {user.name}
                      {user.is_admin && (
                        <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-[#FFD600] text-black font-black">
                          ADMIN
                        </span>
                      )}
                    </h3>
                    <p className="text-xs font-bold text-[#1ED760]">
                      익명 닉네임: {user.nickname}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-zinc-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-black/40 border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setModalView("profile");
                    setModalMessage("");
                  }}
                  className={`py-2 rounded-full text-xs font-extrabold flex items-center justify-center gap-1.5 ${
                    modalView === "profile"
                      ? "bg-white text-black"
                      : "text-zinc-400"
                  }`}
                >
                  <UserPen className="w-3.5 h-3.5" />
                  프로필 수정
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModalView("pin");
                    setModalMessage("");
                  }}
                  className={`py-2 rounded-full text-xs font-extrabold flex items-center justify-center gap-1.5 ${
                    modalView === "pin"
                      ? "bg-white text-black"
                      : "text-zinc-400"
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  비밀번호 변경
                </button>
              </div>

              {modalView === "profile" ? (
                <form onSubmit={handleSaveProfile} className="space-y-3">
                  {/* Anonymous Nickname (Locked once set) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-zinc-300">
                        익명 닉네임
                      </label>
                      {user.nickname_locked ? (
                        <span className="text-[10px] font-bold text-zinc-500 flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          확정 완료 · 변경 불가
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-[#FFD600]">
                          저장 시 확정되며 이후 변경 불가
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      maxLength={14}
                      disabled={user.nickname_locked}
                      value={user.nickname_locked ? user.nickname : editNickname}
                      onChange={(e) => setEditNickname(e.target.value)}
                      className="w-full rounded-xl bg-white/[0.06] border border-white/12 px-3.5 py-2.5 text-sm font-bold text-white disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:border-[#1ED760]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#1ED760]">
                        MBTI
                      </label>
                      <select
                        value={mbti}
                        onChange={(e) => setMbti(e.target.value)}
                        className="w-full rounded-xl bg-[#1F1F2B] border border-white/12 px-3 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-[#1ED760]"
                      >
                        <option value="">선택</option>
                        {MBTI_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#1ED760]">
                        출생연도 (몇년생)
                      </label>
                      <select
                        value={age}
                        onChange={(e) => setAge(e.target.value)}
                        className="w-full rounded-xl bg-[#1F1F2B] border border-white/12 px-3 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-[#1ED760]"
                      >
                        <option value="">선택</option>
                        {BIRTH_YEARS.map((y) => (
                          <option key={y.value} value={y.value}>
                            {y.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#00E5FF]">
                      최애 수영장
                    </label>
                    <input
                      type="text"
                      value={favoritePool}
                      onChange={(e) => setFavoritePool(e.target.value)}
                      className="w-full rounded-xl bg-white/[0.06] border border-white/12 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00E5FF]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#FF2E93]">
                      요즘 수영 외 빠져 있는 것
                    </label>
                    <input
                      type="text"
                      value={obsession}
                      onChange={(e) => setObsession(e.target.value)}
                      className="w-full rounded-xl bg-white/[0.06] border border-white/12 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF2E93]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#FFD600]">
                      2027년 목표
                    </label>
                    <textarea
                      rows={2}
                      value={goal2027}
                      onChange={(e) => setGoal2027(e.target.value)}
                      className="w-full rounded-xl bg-white/[0.06] border border-white/12 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFD600] resize-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={modalSaving}
                    className="w-full py-3 rounded-full bg-[#1ED760] text-black font-black text-sm"
                  >
                    {modalSaving ? "저장 중..." : "프로필 저장"}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleChangePin} className="space-y-3">
                  <PinInput
                    label="현재 비밀번호 4자리"
                    value={currentPin}
                    onChange={setCurrentPin}
                  />
                  <PinInput
                    label="새 비밀번호 4자리"
                    value={newPin}
                    onChange={setNewPin}
                  />
                  <PinInput
                    label="새 비밀번호 확인"
                    value={confirmNewPin}
                    onChange={setConfirmNewPin}
                    matchState={
                      confirmNewPin.length === 4
                        ? newPin === confirmNewPin
                          ? "match"
                          : "mismatch"
                        : "idle"
                    }
                  />
                  <button
                    type="submit"
                    disabled={modalSaving}
                    className="w-full py-3 rounded-full bg-[#1ED760] text-black font-black text-sm"
                  >
                    {modalSaving ? "변경 중..." : "비밀번호 변경"}
                  </button>
                </form>
              )}

              {modalMessage && (
                <p className="text-center text-xs font-bold text-[#1ED760]">
                  {modalMessage}
                </p>
              )}

              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2.5 rounded-full bg-white/[0.05] hover:bg-[#FF2E93]/15 border border-white/10 text-xs font-bold text-zinc-300 hover:text-[#FF7AB8] flex items-center justify-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                로그아웃
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mandatory PIN Reset Modal after Admin Reset */}
      {user.pin_reset_required && (
        <ForcePinResetModal
          userName={user.name}
          onComplete={(updated) => {
            setUser((prev) =>
              updated
                ? updated
                : prev
                ? { ...prev, pin_reset_required: false }
                : prev
            );
          }}
        />
      )}
    </div>
  );
}
