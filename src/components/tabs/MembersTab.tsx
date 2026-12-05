"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import { Eye, EyeOff, Gift, Send, Sparkles, Users } from "lucide-react";
import { FlipMemberCard } from "@/components/FlipMemberCard";
import type { MemberCardData, PublicUser } from "@/lib/types";

interface MembersTabProps {
  currentUser: PublicUser;
  onStartAnonymousChat: (targetMemberName: string) => void;
}

export function MembersTab({
  currentUser,
  onStartAnonymousChat,
}: MembersTabProps) {
  const [members, setMembers] = useState<MemberCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "completed">("all");

  // My Manito (privacy blurred by default so neighbors don't peek!)
  const [manitoName, setManitoName] = useState<string | null>(null);
  const [manitoVisible, setManitoVisible] = useState(false);
  const [manitoLoading, setManitoLoading] = useState(false);
  const [manitoRevealedOnce, setManitoRevealedOnce] = useState(false);

  useEffect(() => {
    fetch("/api/members", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => setMembers(data.members || []))
      .finally(() => setLoading(false));

    fetch("/api/manito", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.manito) {
          setManitoName(data.manito.receiver_name);
          setManitoRevealedOnce(Boolean(data.manito.revealed));
        }
      })
      .catch(() => {});
  }, []);

  const handleToggleManito = async () => {
    if (manitoVisible) {
      setManitoVisible(false);
      return;
    }
    if (!manitoRevealedOnce) {
      setManitoLoading(true);
      try {
        const res = await fetch("/api/manito", { method: "POST" });
        if (res.ok) {
          const data = await res.json();
          if (data?.manito) {
            setManitoName(data.manito.receiver_name);
            setManitoRevealedOnce(true);
            confetti({
              particleCount: 65,
              spread: 65,
              origin: { y: 0.4 },
              colors: ["#1ED760", "#FFD600", "#00E5FF", "#FFFFFF"],
            });
          }
        }
      } finally {
        setManitoLoading(false);
      }
    }
    setManitoVisible(true);
  };

  const completedCount = members.filter((m) => m.profile_completed).length;
  const visibleMembers =
    filter === "completed"
      ? members.filter((m) => m.profile_completed)
      : members;

  return (
    <div className="space-y-4 pb-8">
      {/* ================= MY MANITO PRIVACY CARD ================= */}
      <div className="rounded-[24px] bg-gradient-to-r from-[#FFD600]/16 via-[#1ED760]/12 to-[#14141A] border border-[#FFD600]/30 p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#FFD600]/20 border border-[#FFD600]/40 flex items-center justify-center text-[#FFD600] shrink-0">
            <Gift className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold text-[#FFD600]">
              2026 송년회 마니또 (당일 선물 대상)
            </p>
            {manitoVisible && manitoName ? (
              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                <span className="text-base sm:text-lg font-black text-white">
                  {manitoName}님
                </span>
                <button
                  type="button"
                  onClick={() => onStartAnonymousChat(manitoName)}
                  className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#1ED760] text-black inline-flex items-center gap-1 hover:brightness-110"
                >
                  <Send className="w-3 h-3" />
                  익명 쪽지
                </button>
              </div>
            ) : (
              <p className="text-xs sm:text-sm font-bold text-zinc-300 mt-0.5 truncate">
                {manitoRevealedOnce
                  ? "주변 사람 주의! 눌러서 다시 확인"
                  : "버튼을 눌러 내 마니또를 확인하세요!"}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={manitoLoading}
          onClick={handleToggleManito}
          className={`px-3.5 py-2 rounded-full text-xs font-black flex items-center gap-1.5 transition-all shrink-0 whitespace-nowrap ${
            manitoVisible
              ? "bg-white/12 text-zinc-200 border border-white/15"
              : "bg-[#FFD600] text-black shadow-[0_4px_16px_rgba(255,214,0,0.3)] hover:brightness-110"
          }`}
        >
          {manitoLoading ? (
            "확인 중..."
          ) : manitoVisible ? (
            <>
              <EyeOff className="w-3.5 h-3.5" />
              숨기기
            </>
          ) : (
            <>
              <Eye className="w-3.5 h-3.5" />
              확인하기
            </>
          )}
        </button>
      </div>

      {/* Hero Banner */}
      <div className="relative rounded-[28px] overflow-hidden bg-gradient-to-br from-[#1ED760]/25 via-[#00E5FF]/15 to-[#14141A] border border-white/12 p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-widest uppercase text-[#1ED760]">
              <Sparkles className="w-3.5 h-3.5" />
              2026 SPLASH
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              우리 모임 15명 프로필 카드
            </h2>
            <p className="text-xs sm:text-sm text-zinc-300">
              카드를 탭하면 뒷면 프로필을 볼 수 있어요.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="px-3.5 py-2 rounded-2xl bg-black/45 border border-white/10 text-right">
              <div className="font-display text-lg font-extrabold text-[#1ED760] leading-none">
                {completedCount} / {members.length || 15}
              </div>
              <div className="text-[10px] font-semibold text-zinc-400 mt-0.5">
                프로필 완성
              </div>
            </div>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-all ${
              filter === "all"
                ? "bg-white text-black"
                : "bg-black/35 text-zinc-300 border border-white/10 hover:text-white"
            }`}
          >
            전체 15명
          </button>
          <button
            type="button"
            onClick={() => setFilter("completed")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-all flex items-center gap-1 ${
              filter === "completed"
                ? "bg-[#1ED760] text-black"
                : "bg-black/35 text-zinc-300 border border-white/10 hover:text-white"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            작성 완료 ({completedCount})
          </button>
        </div>
      </div>

      {/* 3D Flip Card Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[3/4.85] sm:aspect-[3/4.25] rounded-[26px] bg-white/[0.04] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-4">
          {visibleMembers.map((member, idx) => (
            <motion.div
              key={member.name}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(idx * 0.03, 0.3) }}
            >
              <FlipMemberCard
                member={member}
                isMe={member.name === currentUser.name}
                onSendMessage={onStartAnonymousChat}
              />
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
