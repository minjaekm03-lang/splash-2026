"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { RotateCw, Send, Sparkles, Target, Waves } from "lucide-react";
import { ALLOWED_MEMBERS, getPalette } from "@/lib/constants";
import type { MemberCardData } from "@/lib/types";

interface FlipMemberCardProps {
  member: MemberCardData;
  isMe: boolean;
  onSendMessage?: (memberName: string) => void;
  forceFlipped?: boolean;
}

export function FlipMemberCard({
  member,
  isMe,
  onSendMessage,
  forceFlipped,
}: FlipMemberCardProps) {
  const [internalFlipped, setInternalFlipped] = useState(false);
  const isFlipped = forceFlipped !== undefined ? forceFlipped : internalFlipped;
  const palette = getPalette(member.card_theme);
  const laneNum = String(ALLOWED_MEMBERS.indexOf(member.name) + 1).padStart(2, "0");

  const handleToggle = () => {
    if (forceFlipped !== undefined) return;
    setInternalFlipped((prev) => !prev);
  };

  return (
    <div
      className="perspective-1200 w-full aspect-[3/4.85] sm:aspect-[3/4.25] cursor-pointer select-none group"
      onClick={handleToggle}
      style={{ perspective: "1200px", WebkitPerspective: "1200px" }}
    >
      <motion.div
        className="relative w-full h-full preserve-3d"
        style={{ transformStyle: "preserve-3d", WebkitTransformStyle: "preserve-3d" }}
        animate={{ rotateY: isFlipped ? 180 : 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
      >
        {/* ================= FRONT FACE (Spotify Year-End Artist Card) ================= */}
        <div
          className={`absolute inset-0 backface-hidden rounded-[26px] overflow-hidden bg-gradient-to-br ${
            member.profile_completed
              ? palette.gradient
              : "from-zinc-700 via-zinc-800 to-zinc-900"
          } p-4 flex flex-col justify-between border ${
            member.profile_completed ? "border-white/15" : "border-white/10"
          } shadow-xl transition-opacity duration-150 ${
            isFlipped ? "opacity-0 pointer-events-none" : "opacity-100"
          }`}
          style={{
            boxShadow: member.profile_completed
              ? `0 16px 40px -12px ${palette.glow}`
              : "0 12px 28px -10px rgba(0,0,0,0.65)",
            transform: "rotateY(0deg) translateZ(1px)",
            WebkitTransform: "rotateY(0deg) translateZ(1px)",
            WebkitBackfaceVisibility: "hidden",
            backfaceVisibility: "hidden",
          }}
        >
          {/* Abstract Spotify Kinetic Wave Graphic */}
          <svg
            className="absolute -right-8 -top-8 w-44 h-44 pointer-events-none opacity-40"
            viewBox="0 0 200 200"
            fill="none"
          >
            <circle cx="100" cy="100" r="88" stroke="white" strokeWidth="14" strokeOpacity="0.25" />
            <circle cx="100" cy="100" r="56" stroke="white" strokeWidth="14" strokeOpacity="0.2" />
            <circle cx="100" cy="100" r="24" fill="white" fillOpacity="0.22" />
          </svg>
          <svg
            className="absolute -left-6 bottom-12 w-full h-24 pointer-events-none opacity-25"
            viewBox="0 0 300 80"
            fill="none"
          >
            <path
              d="M0 40 Q 40 10, 80 40 T 160 40 T 240 40 T 320 40"
              stroke="white"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <path
              d="M0 58 Q 40 28, 80 58 T 160 58 T 240 58 T 320 58"
              stroke="white"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>

          {/* Top Bar */}
          <div className="relative z-10 flex items-center justify-between">
            <span className="font-display text-[11px] font-bold tracking-widest uppercase px-2.5 py-1 rounded-full bg-black/35 backdrop-blur-md text-white/95 border border-white/15">
              LANE {laneNum}
            </span>
            <div className="flex items-center gap-1.5">
              {isMe && (
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-white text-black">
                  ME
                </span>
              )}
              <span className="w-7 h-7 rounded-full bg-black/30 backdrop-blur-md flex items-center justify-center text-white/90 border border-white/15">
                <RotateCw className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>

          {/* Center Giant Poster Typography */}
          <div className="relative z-10 my-auto pt-4">
            <p className="font-display text-[10px] font-bold tracking-[0.2em] uppercase text-white/80 mb-1">
              2026 SPLASH
            </p>
            <h3 className="text-3xl sm:text-[32px] font-black tracking-tight text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.35)] leading-none">
              {member.name}
            </h3>
            {member.profile_completed ? (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {member.mbti && (
                  <span className="font-display text-[11px] font-extrabold tracking-wide text-white bg-black/35 backdrop-blur-sm px-2.5 py-1 rounded-lg border border-white/15">
                    {member.mbti}
                  </span>
                )}
                {member.age && (
                  <span className="text-[11px] font-bold text-white/95 bg-black/25 backdrop-blur-sm px-2.5 py-1 rounded-lg">
                    {/^\d+$/.test(member.age.trim()) ? `${member.age.trim()}살` : member.age}
                  </span>
                )}
                {!member.mbti && !member.age && (
                  <span className="text-[11px] font-semibold text-white/85 bg-black/25 px-2.5 py-1 rounded-lg">
                    프로필 완성
                  </span>
                )}
              </div>
            ) : (
              <p className="mt-2.5 text-[11px] font-medium text-white/75 bg-black/25 backdrop-blur-sm px-2.5 py-1 rounded-lg inline-block">
                {member.registered ? "프로필 작성 중..." : "아직 입장 전"}
              </p>
            )}
          </div>

          {/* Bottom Hint */}
          <div className="relative z-10 flex items-center justify-between pt-2 border-t border-white/20">
            <span
              className={`text-[11px] font-bold ${
                member.profile_completed ? "text-white/90" : "text-zinc-400"
              }`}
            >
              {member.profile_completed ? "탭해서 프로필 뒤집기" : "프로필 미작성"}
            </span>
          </div>
        </div>

        {/* ================= BACK FACE (Detailed Profile Card) ================= */}
        <div
          className={`absolute inset-0 backface-hidden rounded-[26px] overflow-hidden bg-[#14141A] border border-white/15 p-3 sm:p-4 flex flex-col justify-between gap-2 shadow-2xl transition-opacity duration-150 ${
            isFlipped ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
          style={{
            boxShadow: `0 18px 42px -14px ${palette.glow}`,
            transform: "rotateY(180deg) translateZ(1px)",
            WebkitTransform: "rotateY(180deg) translateZ(1px)",
            WebkitBackfaceVisibility: "hidden",
            backfaceVisibility: "hidden",
          }}
        >
          {/* Top Accent Strip */}
          <div
            className={`absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r ${
              member.profile_completed
                ? palette.gradient
                : "from-zinc-600 to-zinc-700"
            }`}
          />

          {/* Header */}
          <div className="flex items-center justify-between pt-1 shrink-0">
            <div className="min-w-0">
              <span
                className="font-display text-[9px] sm:text-[10px] font-bold uppercase tracking-widest block truncate"
                style={{ color: palette.accent }}
              >
                {member.mbti || member.age
                  ? [
                      member.mbti,
                      member.age
                        ? /^\d+$/.test(member.age.trim())
                          ? `${member.age.trim()}살`
                          : member.age
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : `LANE ${laneNum}`}
              </span>
              <h4 className="text-base sm:text-lg font-black text-white leading-tight truncate">
                {member.name}
              </h4>
            </div>
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/5 flex items-center justify-center text-zinc-400 shrink-0">
              <RotateCw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </span>
          </div>

          {/* Profile Fields */}
          {member.profile_completed ? (
            <div className="space-y-1.5 sm:space-y-2 flex-1 min-h-0 overflow-y-auto pr-0.5">
              <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] px-2.5 py-1.5 sm:p-2.5">
                <div className="flex items-center gap-1 text-[10px] font-bold text-[#00E5FF]">
                  <Waves className="w-3 h-3 shrink-0" />
                  최애 수영장
                </div>
                <p className="text-[11px] sm:text-xs font-semibold text-white/95 leading-snug break-words mt-0.5">
                  {member.favorite_pool}
                </p>
              </div>

              <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] px-2.5 py-1.5 sm:p-2.5">
                <div className="flex items-center gap-1 text-[10px] font-bold text-[#FF2E93]">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  수영 외 빠진 것
                </div>
                <p className="text-[11px] sm:text-xs font-semibold text-white/95 leading-snug break-words mt-0.5">
                  {member.current_obsession}
                </p>
              </div>

              <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] px-2.5 py-1.5 sm:p-2.5">
                <div className="flex items-center gap-1 text-[10px] font-bold text-[#FFD600]">
                  <Target className="w-3 h-3 shrink-0" />
                  2027년 목표
                </div>
                <p className="text-[11px] sm:text-xs font-semibold text-white/95 leading-snug break-words mt-0.5">
                  {member.goal_2027}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-1.5">
              <p className="text-xl mb-1.5">🫧</p>
              <p className="text-[11px] sm:text-xs font-bold text-zinc-300 leading-snug">
                아직 프로필을 작성하지 않았어요!
              </p>
            </div>
          )}

          {/* Bottom CTA */}
          {!isMe && onSendMessage ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSendMessage(member.name);
              }}
              className="w-full py-2 sm:py-2.5 rounded-full font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 bg-[#1EC8FF] text-black hover:brightness-110 shadow-[0_6px_20px_rgba(30,200,255,0.3)] shrink-0 whitespace-nowrap"
            >
              <Send className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              익명 쪽지 보내기
            </button>
          ) : (
            <div className="text-center text-[10px] sm:text-[11px] font-semibold text-zinc-500 py-0.5 shrink-0">
              {isMe ? "나의 2026 프로필 카드" : "탭해서 앞면 보기"}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
