"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Sparkles, Users } from "lucide-react";
import { FlipMemberCard } from "@/components/FlipMemberCard";
import { ALLOWED_MEMBERS } from "@/lib/constants";
import type { MemberCardData, PublicUser } from "@/lib/types";

interface MembersTabProps {
  currentUser: PublicUser;
  onStartAnonymousChat: (memberName: string) => void;
}

export function MembersTab({
  currentUser,
  onStartAnonymousChat,
}: MembersTabProps) {
  const [members, setMembers] = useState<MemberCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "completed">("all");

  useEffect(() => {
    let active = true;
    fetch("/api/members", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (active) setMembers(data.members || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const completedCount = members.filter((m) => m.profile_completed).length;
  const sortedMembers = [...members].sort(
    (a, b) => Number(b.profile_completed) - Number(a.profile_completed)
  );
  const visibleMembers =
    filter === "completed"
      ? sortedMembers.filter((m) => m.profile_completed)
      : sortedMembers;

  return (
    <div className="space-y-4 pb-8">
      {/* Hero Banner */}
      <div className="relative rounded-[28px] overflow-hidden bg-gradient-to-br from-[#1ED760]/25 via-[#00E5FF]/15 to-[#14141A] border border-white/12 p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-widest uppercase text-[#1ED760]">
              <Sparkles className="w-3.5 h-3.5" />
              2026 SPLASH
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              우리 모임 {ALLOWED_MEMBERS.length}명 프로필 카드
            </h2>
            <p className="text-xs sm:text-sm text-zinc-300">
              카드를 탭하면 뒷면 프로필을 볼 수 있어요.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="px-3.5 py-2 rounded-2xl bg-black/45 border border-white/10 text-right">
              <div className="font-display text-lg font-extrabold text-[#1ED760] leading-none">
                {completedCount} / {members.length || ALLOWED_MEMBERS.length}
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
            전체 {ALLOWED_MEMBERS.length}명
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
