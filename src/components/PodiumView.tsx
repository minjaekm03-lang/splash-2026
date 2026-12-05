"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Crown, MessageSquareQuote } from "lucide-react";
import type { QuestionResult } from "@/lib/types";
import { getPalette } from "@/lib/constants";

interface PodiumViewProps {
  result: QuestionResult;
  /** 0: hidden, 1: 3rd, 2: 2nd, 3: 1st + 4th~end + all reasons all at once! */
  revealStage?: number;
  large?: boolean;
}

export function PodiumView({
  result,
  revealStage = 3,
  large = false,
}: PodiumViewProps) {
  // Question Type: FREE MESSAGE WALL (e.g., Q12)
  if (result.question.question_type === "free") {
    return (
      <div className="space-y-4">
        {result.freeResponses.length === 0 ? (
          <div className="rounded-3xl bg-white/[0.04] border border-white/10 p-10 text-center text-zinc-400">
            아직 남겨진 메시지가 없어요 🫧
          </div>
        ) : (
          <div
            className={`grid gap-3.5 ${
              large
                ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
                : "grid-cols-1 sm:grid-cols-2"
            }`}
          >
            {result.freeResponses.map((msg, idx) => {
              const p = getPalette(idx);
              return (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 18, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ delay: idx * 0.05 }}
                  className="relative rounded-2xl bg-[#16161D] border border-white/10 p-5 overflow-hidden"
                >
                  <div
                    className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${p.gradient}`}
                  />
                  <MessageSquareQuote
                    className="w-4 h-4 mb-2.5"
                    style={{ color: p.accent }}
                  />
                  <p
                    className={`${
                      large ? "text-base sm:text-lg" : "text-sm"
                    } font-semibold text-white/95 leading-relaxed whitespace-pre-wrap`}
                  >
                    &ldquo;{msg}&rdquo;
                  </p>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Question Type: MEMBER VOTING (Podium 1,2,3 + 4th~End + All Reasons visible below)
  const { rankings, totalVotes } = result;
  if (rankings.length === 0) {
    return (
      <div className="rounded-3xl bg-white/[0.04] border border-white/10 p-10 text-center text-zinc-400">
        아직 투표 결과가 없습니다 🫧
      </div>
    );
  }

  const first = rankings[0] || null;
  const second = rankings[1] || null;
  const third = rankings[2] || null;
  const rest = rankings.slice(3);

  const show3rd = revealStage >= 1;
  const show2nd = revealStage >= 2;
  const show1stAndAll = revealStage >= 3;

  const candidatesWithReasons = rankings.filter((r) => r.reasons.length > 0);

  return (
    <div className="space-y-6">
      {/* ================= OLYMPIC PODIUM (1st Gold, 2nd Silver, 3rd Bronze) ================= */}
      <div
        className={`relative rounded-[30px] bg-gradient-to-b from-white/[0.06] to-white/[0.02] border border-white/10 ${
          large ? "px-6 pt-12 pb-8" : "px-3 pt-10 pb-6"
        } overflow-hidden`}
      >
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-72 h-44 bg-[#FFD600]/15 blur-[70px] pointer-events-none" />

        <div className="grid grid-cols-3 items-end gap-2 sm:gap-4 max-w-2xl mx-auto">
          {/* ---------- 2ND PLACE (SILVER - LEFT) ---------- */}
          <div className="flex flex-col items-center">
            <AnimatePresence>
              {second && show2nd ? (
                <motion.div
                  initial={{ opacity: 0, y: 36, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 220, damping: 20 }}
                  className="w-full flex flex-col items-center"
                >
                  <div className="mb-2 text-center">
                    <span className={`${large ? "text-3xl" : "text-2xl"} block mb-0.5`}>
                      🥈
                    </span>
                    <div
                      className={`${
                        large ? "text-xl sm:text-2xl" : "text-base sm:text-lg"
                      } font-black text-white`}
                    >
                      {second.name}
                    </div>
                    <div className="text-xs font-bold text-slate-300 mt-0.5">
                      {second.count}표 · {second.percentage}%
                    </div>
                  </div>
                  <div
                    className={`w-full ${
                      large ? "h-32 sm:h-36" : "h-24 sm:h-28"
                    } rounded-t-2xl bg-gradient-to-b from-[#E2E8F0] via-[#94A3B8] to-[#334155] border-t-2 border-white/70 flex flex-col items-center justify-center shadow-[0_-8px_28px_rgba(148,163,184,0.28)]`}
                  >
                    <span className="font-poster text-3xl sm:text-4xl font-extrabold text-slate-900/80">
                      2
                    </span>
                    <span className="text-[10px] font-black tracking-widest uppercase text-slate-900/70">
                      은메달
                    </span>
                  </div>
                </motion.div>
              ) : (
                <div className="w-full flex flex-col items-center opacity-25">
                  <div className="mb-2 text-zinc-500 text-sm font-bold">
                    {second ? "???" : "-"}
                  </div>
                  <div
                    className={`w-full ${
                      large ? "h-32 sm:h-36" : "h-24 sm:h-28"
                    } rounded-t-2xl bg-white/10 border-t border-white/15 flex items-center justify-center`}
                  >
                    <span className="font-poster text-2xl text-white/30">2</span>
                  </div>
                </div>
              )}
            </AnimatePresence>
          </div>

          {/* ---------- 1ST PLACE (GOLD - CENTER, TALLEST) ---------- */}
          <div className="flex flex-col items-center">
            <AnimatePresence>
              {first && show1stAndAll ? (
                <motion.div
                  initial={{ opacity: 0, y: 50, scale: 0.85 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 200, damping: 16 }}
                  className="w-full flex flex-col items-center"
                >
                  <div className="mb-2.5 text-center relative">
                    <motion.div
                      animate={{ y: [0, -4, 0] }}
                      transition={{ repeat: Infinity, duration: 2.4 }}
                      className="inline-flex items-center justify-center mb-1"
                    >
                      <Crown className="w-6 h-6 text-[#FFD600] drop-shadow-[0_0_12px_rgba(255,214,0,0.8)]" />
                    </motion.div>
                    <div className={`${large ? "text-4xl" : "text-3xl"} leading-none mb-1`}>
                      🥇
                    </div>
                    <div
                      className={`${
                        large ? "text-2xl sm:text-3xl" : "text-lg sm:text-xl"
                      } font-black text-[#FFE875] drop-shadow-[0_2px_14px_rgba(255,214,0,0.45)]`}
                    >
                      {first.name}
                    </div>
                    <div className="text-xs sm:text-sm font-extrabold text-[#FFD600] mt-0.5">
                      {first.count}표 · {first.percentage}%
                    </div>
                  </div>
                  <div
                    className={`w-full ${
                      large ? "h-44 sm:h-48" : "h-32 sm:h-36"
                    } rounded-t-2xl bg-gradient-to-b from-[#FFE66D] via-[#F59E0B] to-[#78350F] border-t-2 border-[#FFFBEB] flex flex-col items-center justify-center shadow-[0_-12px_40px_rgba(255,214,0,0.42)]`}
                  >
                    <span className="font-poster text-4xl sm:text-5xl font-extrabold text-amber-950/85">
                      1
                    </span>
                    <span className="text-[11px] font-black tracking-widest uppercase text-amber-950/75">
                      금메달
                    </span>
                  </div>
                </motion.div>
              ) : (
                <div className="w-full flex flex-col items-center opacity-30">
                  <div className="mb-3 text-[#FFD600] text-base font-black animate-pulse">
                    ???
                  </div>
                  <div
                    className={`w-full ${
                      large ? "h-44 sm:h-48" : "h-32 sm:h-36"
                    } rounded-t-2xl bg-[#FFD600]/15 border-t border-[#FFD600]/30 flex items-center justify-center`}
                  >
                    <span className="font-poster text-3xl text-[#FFD600]/40">1</span>
                  </div>
                </div>
              )}
            </AnimatePresence>
          </div>

          {/* ---------- 3RD PLACE (BRONZE - RIGHT) ---------- */}
          <div className="flex flex-col items-center">
            <AnimatePresence>
              {third && show3rd ? (
                <motion.div
                  initial={{ opacity: 0, y: 30, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 220, damping: 20 }}
                  className="w-full flex flex-col items-center"
                >
                  <div className="mb-2 text-center">
                    <span className={`${large ? "text-3xl" : "text-2xl"} block mb-0.5`}>
                      🥉
                    </span>
                    <div
                      className={`${
                        large ? "text-xl sm:text-2xl" : "text-base sm:text-lg"
                      } font-black text-white`}
                    >
                      {third.name}
                    </div>
                    <div className="text-xs font-bold text-amber-300/90 mt-0.5">
                      {third.count}표 · {third.percentage}%
                    </div>
                  </div>
                  <div
                    className={`w-full ${
                      large ? "h-24 sm:h-28" : "h-18 sm:h-20"
                    } rounded-t-2xl bg-gradient-to-b from-[#FDBA74] via-[#C2410C] to-[#431407] border-t-2 border-orange-200/70 flex flex-col items-center justify-center shadow-[0_-8px_24px_rgba(234,88,12,0.28)]`}
                  >
                    <span className="font-poster text-2xl sm:text-3xl font-extrabold text-orange-950/85">
                      3
                    </span>
                    <span className="text-[10px] font-black tracking-widest uppercase text-orange-950/75">
                      동메달
                    </span>
                  </div>
                </motion.div>
              ) : (
                <div className="w-full flex flex-col items-center opacity-25">
                  <div className="mb-2 text-zinc-500 text-sm font-bold">
                    {third ? "???" : "-"}
                  </div>
                  <div
                    className={`w-full ${
                      large ? "h-24 sm:h-28" : "h-18 sm:h-20"
                    } rounded-t-2xl bg-white/10 border-t border-white/15 flex items-center justify-center`}
                  >
                    <span className="font-poster text-2xl text-white/30">3</span>
                  </div>
                </div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Podium Floor Line */}
        <div className="max-w-2xl mx-auto h-1.5 rounded-full bg-gradient-to-r from-transparent via-white/25 to-transparent" />
        <p className="text-center text-xs font-semibold text-zinc-400 mt-3">
          총 {totalVotes}표 참여
        </p>
      </div>

      {/* ================= 4TH PLACE AND BELOW (shown automatically once 1st is revealed) ================= */}
      {show1stAndAll && rest.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          className="rounded-3xl bg-[#14141A] border border-white/10 p-4 sm:p-5 space-y-2.5"
        >
          <div className="flex items-center justify-between px-1 pb-1">
            <h4 className="text-xs font-extrabold text-zinc-400">
              4위 이하 순위
            </h4>
            <span className="text-xs text-zinc-500">{rest.length}명 득표</span>
          </div>

          <div className="space-y-2">
            {rest.map((item, idx) => {
              const displayRank = idx + 4;
              const barColor = getPalette(item.card_theme).accent;
              return (
                <div
                  key={item.name}
                  className="w-full rounded-2xl px-3.5 py-3 bg-white/[0.03] border border-white/[0.06]"
                >
                  <div className="flex items-center justify-between gap-3 mb-1.5">
                    <div className="flex items-center gap-3">
                      <span className="font-display text-sm font-bold text-zinc-400 w-7">
                        {displayRank}위
                      </span>
                      <span className="font-bold text-white text-sm sm:text-base">
                        {item.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-zinc-300">
                        {item.count}표
                      </span>
                      <span className="text-[11px] font-semibold text-zinc-500 w-9 text-right">
                        {item.percentage}%
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(item.percentage, 6)}%` }}
                      transition={{ duration: 0.6, ease: "easeOut" }}
                      className="h-full rounded-full"
                      style={{ backgroundColor: barColor }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* ================= ALL ANONYMOUS REASONS (shown straight below automatically!) ================= */}
      {show1stAndAll && candidatesWithReasons.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.22 }}
          className="space-y-3"
        >
          <h4 className="text-xs font-extrabold text-zinc-400 px-1">
            선택 이유 모아보기
          </h4>

          <div className="space-y-3">
            {candidatesWithReasons.map((cand, idx) => {
              const medal =
                idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `${idx + 1}위`;
              const accent = getPalette(cand.card_theme).accent;
              return (
                <div
                  key={cand.name}
                  className="rounded-3xl bg-[#16161E] border border-white/10 p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black">{medal}</span>
                      <span
                        className="px-2.5 py-0.5 rounded-full text-xs font-black text-black"
                        style={{ backgroundColor: accent }}
                      >
                        {cand.name}
                      </span>
                      <span className="text-xs font-bold text-zinc-400">
                        {cand.count}표
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {cand.reasons.map((r, i) => (
                      <div
                        key={i}
                        className={`rounded-2xl bg-white/[0.04] border border-white/[0.08] px-4 py-3 ${
                          large ? "text-sm sm:text-base" : "text-sm"
                        } text-zinc-100 leading-relaxed`}
                      >
                        &ldquo;{r}&rdquo;
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}
    </div>
  );
}
