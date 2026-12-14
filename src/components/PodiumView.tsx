"use client";

import React from "react";
import { motion } from "framer-motion";
import { Crown, Quote, Sparkles, Waves } from "lucide-react";
import type { QuestionResult, RankedCandidate } from "@/lib/types";
import { getPalette, isCastingQuestion } from "@/lib/constants";
import { CastingBoardView } from "@/components/CastingBoardView";

/** Cohesive 2026 SPLASH obsidian-wave accents for Q12 Finale cards */
const FINALE_ACCENTS = [
  {
    color: "#1EC8FF",
    glow: "rgba(30, 200, 255, 0.22)",
    badgeBg: "rgba(30, 200, 255, 0.14)",
    badgeBorder: "rgba(30, 200, 255, 0.38)",
  },
  {
    color: "#2B8CFF",
    glow: "rgba(43, 140, 255, 0.22)",
    badgeBg: "rgba(43, 140, 255, 0.14)",
    badgeBorder: "rgba(43, 140, 255, 0.38)",
  },
  {
    color: "#FFD600",
    glow: "rgba(255, 214, 0, 0.18)",
    badgeBg: "rgba(255, 214, 0, 0.13)",
    badgeBorder: "rgba(255, 214, 0, 0.35)",
  },
  {
    color: "#00E5FF",
    glow: "rgba(0, 229, 255, 0.2)",
    badgeBg: "rgba(0, 229, 255, 0.14)",
    badgeBorder: "rgba(0, 229, 255, 0.36)",
  },
] as const;

interface PodiumViewProps {
  result: QuestionResult;
  /** 0: hidden, 1: 3rd, 2: 2nd, 3: 1st + 4th~end + all reasons all at once! */
  revealStage?: number;
  large?: boolean;
}

type PodiumPlace = 1 | 2 | 3;

interface PodiumStyle {
  medal: string;
  medalLabel: string;
  emojiClass: string;
  blockHeight: string;
  blockClass: string;
  numberClass: string;
  labelClass: string;
  unrevealedLabelClass: string;
  statClass: string;
  nameColorClass: string;
  initialY: number;
  initialScale: number;
  stiffness: number;
  damping: number;
  crown: boolean;
}

// All podium colors/heights live here so ties at any place share one rendering path.
const PLACE_STYLES: Record<PodiumPlace, PodiumStyle> = {
  1: {
    medal: "🥇",
    medalLabel: "GOLD",
    emojiClass: "text-2xl sm:text-3xl",
    blockHeight: "h-24 sm:h-30",
    blockClass:
      "relative overflow-hidden bg-gradient-to-b from-[#FFF199] via-[#F59E0B] to-[#78350F] border-t-2 border-[#FFFBEB] shadow-[0_-14px_42px_rgba(255,214,0,0.45)]",
    numberClass:
      "font-poster text-3xl sm:text-4xl font-extrabold text-amber-950/90 leading-none",
    labelClass: "font-display text-[9px] font-black tracking-[0.18em] text-amber-950/75 mt-1",
    unrevealedLabelClass: "text-[#FFD600] text-sm font-black animate-pulse",
    statClass:
      "inline-flex items-center px-2 py-0.5 rounded-full bg-[#FFD600]/16 border border-[#FFD600]/35 text-[10px] sm:text-[11px] font-extrabold text-[#FFE57F] mt-1 tabular-nums",
    nameColorClass:
      "text-[#FFF0A6] drop-shadow-[0_2px_14px_rgba(255,214,0,0.55)]",
    initialY: 36,
    initialScale: 0.88,
    stiffness: 200,
    damping: 16,
    crown: true,
  },
  2: {
    medal: "🥈",
    medalLabel: "SILVER",
    emojiClass: "text-xl sm:text-2xl",
    blockHeight: "h-17 sm:h-23",
    blockClass:
      "relative overflow-hidden bg-gradient-to-b from-[#F1F5F9] via-[#94A3B8] to-[#1E293B] border-t-2 border-white/80 shadow-[0_-10px_28px_rgba(148,163,184,0.3)]",
    numberClass:
      "font-poster text-2xl sm:text-3xl font-extrabold text-slate-900/85 leading-none",
    labelClass: "font-display text-[9px] font-black tracking-[0.18em] text-slate-900/70 mt-1",
    unrevealedLabelClass: "text-zinc-500 text-xs font-bold",
    statClass:
      "inline-flex items-center px-2 py-0.5 rounded-full bg-white/[0.08] border border-white/15 text-[10px] font-bold text-slate-200 mt-1 tabular-nums",
    nameColorClass: "text-white",
    initialY: 28,
    initialScale: 0.92,
    stiffness: 220,
    damping: 20,
    crown: false,
  },
  3: {
    medal: "🥉",
    medalLabel: "BRONZE",
    emojiClass: "text-xl sm:text-2xl",
    blockHeight: "h-13 sm:h-16",
    blockClass:
      "relative overflow-hidden bg-gradient-to-b from-[#FDBA74] via-[#C2410C] to-[#431407] border-t-2 border-orange-200/75 shadow-[0_-10px_24px_rgba(234,88,12,0.3)]",
    numberClass:
      "font-poster text-xl sm:text-2xl font-extrabold text-orange-950/90 leading-none",
    labelClass: "font-display text-[8px] font-black tracking-[0.18em] text-orange-950/75 mt-0.5",
    unrevealedLabelClass: "text-zinc-500 text-xs font-bold",
    statClass:
      "inline-flex items-center px-2 py-0.5 rounded-full bg-orange-400/12 border border-orange-300/25 text-[10px] font-bold text-amber-200 mt-1 tabular-nums",
    nameColorClass: "text-white",
    initialY: 24,
    initialScale: 0.92,
    stiffness: 220,
    damping: 20,
    crown: false,
  },
};

/** FNV-1a 32-bit hash — deterministic, so the server and the client agree. */
function fnv1aHash(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * 자유 메시지를 내용 해시 순으로 섞는다.
 * 투표가 들어온 순서(= 작성 시각)가 화면 순서로 드러나지 않게 하면서,
 * 내용만으로 정렬하므로 SSR·클라이언트 결과가 같아 hydration 불일치도 없고
 * 다시 렌더링해도 순서가 흔들리지 않는다. 내용이 같은 메시지는 구분할 것이 없다.
 */
function shuffleByContentHash(messages: string[]): string[] {
  return messages
    .map((text) => ({ text, key: fnv1aHash(text) }))
    .sort((a, b) => a.key - b.key)
    .map((entry) => entry.text);
}

/** Shared podium places get tighter type so co-winners fit on a 390px screen. */
function tieNameClass(count: number, place: PodiumPlace) {
  if (count >= 4) return "text-[11px] sm:text-sm";
  if (count === 3) return "text-[12px] sm:text-base";
  return place === 1 ? "text-[13px] sm:text-lg" : "text-[12px] sm:text-base";
}

function PodiumColumn({
  place,
  members,
  revealed,
  large,
}: {
  place: PodiumPlace;
  members: RankedCandidate[];
  revealed: boolean;
  large: boolean;
}) {
  const s = PLACE_STYLES[place];
  const isEmptyPlace = members.length === 0;
  // A place that has not been revealed yet must not hint that it is empty:
  // an early "-" would spoil a shared 1st before the big reveal.
  const showMembers = revealed && !isEmptyPlace;
  const showEmpty = revealed && isEmptyPlace;
  const isTie = members.length > 1;
  const top = members[0];

  return (
    <div className="flex flex-col items-center min-w-0 w-full">
      {showMembers ? (
        <motion.div
          key={`place-${place}-revealed`}
          initial={{ opacity: 0, y: s.initialY, scale: s.initialScale }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{
            type: "spring",
            stiffness: s.stiffness,
            damping: s.damping,
          }}
          className="w-full flex flex-col items-center"
        >
            <div className="mb-1.5 text-center w-full px-0.5">
              {s.crown && (
                <motion.div
                  animate={{ y: [0, -3, 0] }}
                  transition={{ repeat: Infinity, duration: 2.4 }}
                  className="inline-flex items-center justify-center mb-0.5"
                >
                  <Crown className="w-5 h-5 text-[#FFD600] drop-shadow-[0_0_12px_rgba(255,214,0,0.8)]" />
                </motion.div>
              )}
              <div className={`leading-none mb-0.5 ${s.emojiClass}`}>
                {s.medal}
              </div>

              {isTie && (
                <div className="inline-flex items-center gap-1 px-1.5 py-0.5 mb-1 rounded-full bg-white/10 border border-white/20">
                  <span className="text-[9px] sm:text-[10px] font-black text-white/95 leading-none whitespace-nowrap">
                    공동 {place}위 · {members.length}명
                  </span>
                </div>
              )}

              {isTie ? (
                <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0 leading-[1.15]">
                  {members.map((m) => (
                    <span
                      key={m.name}
                      className={`font-black ${
                        s.nameColorClass
                      } ${tieNameClass(
                        members.length,
                        place
                      )} leading-tight whitespace-nowrap`}
                    >
                      {m.name}
                    </span>
                  ))}
                </div>
              ) : (
                <div
                  className={`font-black ${s.nameColorClass} leading-tight break-keep ${
                    place === 1
                      ? large
                        ? "text-xl sm:text-2xl"
                        : "text-lg sm:text-xl"
                      : large
                      ? "text-base sm:text-xl"
                      : "text-base"
                  }`}
                >
                  {top.name}
                </div>
              )}

              <div className={s.statClass}>
                {top.count}표 · {top.percentage}%
              </div>
            </div>

            <div
              className={`w-full ${s.blockHeight} rounded-t-2xl ${s.blockClass} flex flex-col items-center justify-center`}
            >
              {/* Soft metallic diagonal sheen */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-black/25 via-transparent to-white/30" />
              <span className={`relative z-10 ${s.numberClass}`}>{place}</span>
              <span className={`relative z-10 ${s.labelClass}`}>{s.medalLabel}</span>
            </div>
          </motion.div>
        ) : showEmpty ? (
          <div
            key={`place-${place}-empty`}
            className="w-full flex flex-col items-center"
          >
            <div className="mb-1.5 text-zinc-500 text-xs font-bold leading-none">
              -
            </div>
            <div
              className={`w-full ${s.blockHeight} rounded-t-xl sm:rounded-t-2xl bg-white/[0.06] border-t border-white/10 flex items-center justify-center`}
            >
              <span
                className={`font-poster ${
                  place === 1 ? "text-3xl" : place === 2 ? "text-2xl" : "text-xl"
                } text-white/20`}
              >
                {place}
              </span>
            </div>
          </div>
        ) : (
          <div
            key={`place-${place}-hidden`}
            className="w-full flex flex-col items-center opacity-30"
          >
            <div className={`mb-1.5 ${s.unrevealedLabelClass}`}>???</div>
            <div
              className={`w-full ${s.blockHeight} rounded-t-xl sm:rounded-t-2xl bg-white/10 border-t border-white/15 flex items-center justify-center`}
            >
              <span
                className={`font-poster ${
                  place === 1 ? "text-3xl" : place === 2 ? "text-2xl" : "text-xl"
                } text-white/30`}
              >
                {place}
              </span>
            </div>
          </div>
        )}
    </div>
  );
}

export function PodiumView({
  result,
  revealStage = 3,
  large = false,
}: PodiumViewProps) {
  // Question Type: CASTING CALL (Q7) — 단상 대신 투표 1건당 카드 1장짜리 캐스팅 보드
  // revealStage와 무관하게 바로 전체 보드를 보여 준다 (3·2·1등 단계 없음).
  if (isCastingQuestion(result.question)) {
    return <CastingBoardView result={result} large={large} />;
  }

  // Question Type: FREE MESSAGE WALL (Q12 Finale — unified Obsidian Glass + Neon Wave style)
  if (result.question.question_type === "free") {
    const messages = shuffleByContentHash(result.freeResponses);
    return (
      <div className="space-y-4">
        {messages.length === 0 ? (
          <div className="rounded-[26px] bg-[#12131C]/95 border border-white/[0.1] px-6 py-14 text-center space-y-2">
            <Waves className="w-7 h-7 text-[#1EC8FF]/60 mx-auto" />
            <p className="text-sm font-bold text-zinc-400">
              아직 남겨진 메시지가 없어요 🫧
            </p>
          </div>
        ) : (
          <>
            {/* Compact Cohesive Finale Meta Bar */}
            <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-[#12141E]/90 border border-[#1EC8FF]/20 backdrop-blur-md">
              <div className="inline-flex items-center gap-2 text-[11px] font-black tracking-[0.14em] uppercase text-[#7CEBFF]">
                <Sparkles className="w-3.5 h-3.5 text-[#1EC8FF]" />
                <span>2026 SPLASH FINALE</span>
              </div>
              <span className="text-[11px] font-extrabold text-zinc-300 tabular-nums">
                총 <strong className="text-white">{messages.length}개</strong>의 익명 메시지
              </span>
            </div>

            {/* Unified Obsidian Glass Wave Cards */}
            <div
              className={`columns-1 ${
                large ? "sm:columns-2 lg:columns-3" : "sm:columns-2"
              } gap-3.5`}
            >
              {messages.map((msg, idx) => {
                const accent = FINALE_ACCENTS[idx % FINALE_ACCENTS.length];
                return (
                  <motion.article
                    key={idx}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: Math.min(idx * 0.04, 0.35),
                      duration: 0.32,
                      ease: "easeOut",
                    }}
                    className="relative mb-3.5 break-inside-avoid overflow-hidden rounded-[24px] bg-gradient-to-b from-[#161926]/95 via-[#11131D]/95 to-[#0D0F16]/95 border border-white/[0.1] px-5 pt-5 pb-4 shadow-[0_14px_38px_rgba(0,0,0,0.48)]"
                  >
                    {/* Subtle Top Accent Hairline */}
                    <div
                      className="pointer-events-none absolute top-0 inset-x-0 h-[2px] opacity-85"
                      style={{
                        background: `linear-gradient(90deg, transparent, ${accent.color}, transparent)`,
                      }}
                    />

                    {/* Soft Corner Ambient Glow */}
                    <div
                      className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full blur-[54px]"
                      style={{ backgroundColor: accent.glow }}
                    />

                    {/* Quiet Splash Wave Watermark at Bottom */}
                    <svg
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full opacity-60"
                      viewBox="0 0 320 72"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M-10 44 C 70 28, 128 58, 196 42 S 276 26, 330 48"
                        fill="none"
                        stroke={accent.color}
                        strokeOpacity="0.16"
                        strokeWidth="1.4"
                      />
                      <path
                        d="M-10 58 C 60 44, 118 68, 184 56 S 274 42, 330 62"
                        fill="none"
                        stroke="#FFFFFF"
                        strokeOpacity="0.06"
                        strokeWidth="1.2"
                      />
                    </svg>

                    <div className="relative z-10 flex flex-col justify-between gap-4">
                      {/* Card Top Visual Accent Row */}
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="inline-flex items-center justify-center w-7 h-7 rounded-xl border"
                          style={{
                            color: accent.color,
                            backgroundColor: accent.badgeBg,
                            borderColor: accent.badgeBorder,
                            boxShadow: `0 0 14px ${accent.glow}`,
                          }}
                          aria-hidden="true"
                        >
                          <Quote className="w-3.5 h-3.5" />
                        </span>

                        {/* Minimal Splash Wave Accent */}
                        <svg
                          className="w-12 h-3.5 opacity-75"
                          viewBox="0 0 48 14"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M2 8.5 C 8 3.5, 14 13.5, 20 8.5 S 32 3.5, 38 8.5 S 44 11.5, 46 8.5"
                            stroke={accent.color}
                            strokeOpacity="0.65"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                          />
                        </svg>
                      </div>

                      {/* Message Body */}
                      <p
                        className={`font-bold text-zinc-100 whitespace-pre-wrap break-keep ${
                          large
                            ? "text-[15px] sm:text-[17px] leading-[1.7]"
                            : "text-[14px] sm:text-[15px] leading-[1.68]"
                        }`}
                      >
                        {msg}
                      </p>

                      {/* Minimal Editorial Footer */}
                      <div className="flex items-center justify-between pt-2.5 border-t border-white/[0.07]">
                        <span className="font-display text-[9px] font-black tracking-[0.2em] uppercase text-zinc-500">
                          2026 SPLASH
                        </span>
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{
                            backgroundColor: accent.color,
                            boxShadow: `0 0 8px ${accent.color}`,
                          }}
                        />
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </>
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

  // Group by rank so tied candidates share one podium together.
  // computeResults() gives ties the same rank (1, 1, 3 …), so a missing
  // 2nd/3rd place is genuinely empty rather than filled by a co-winner.
  const firstGroup = rankings.filter((r) => r.rank === 1);
  const secondGroup = rankings.filter((r) => r.rank === 2);
  const thirdGroup = rankings.filter((r) => r.rank === 3);
  const rest = rankings.filter((r) => r.rank > 3);

  const show3rd = revealStage >= 1;
  const show2nd = revealStage >= 2;
  const show1stAndAll = revealStage >= 3;

  const candidatesWithReasons = rankings.filter((r) => r.reasons.length > 0);

  return (
    <div className="space-y-4">
      {/* ================= OLYMPIC PODIUM (1st Gold, 2nd Silver, 3rd Bronze) ================= */}
      <div
        className={`relative rounded-[26px] sm:rounded-[30px] bg-gradient-to-b from-[#181826] via-[#12121B] to-[#0C0C12] border border-white/[0.11] ${
          large ? "px-3 pt-5 pb-3.5 sm:px-6 sm:pt-6 sm:pb-5" : "px-3 pt-6 pb-4"
        } overflow-hidden shadow-[0_20px_54px_rgba(0,0,0,0.55)]`}
      >
        {/* Gala Stage Spotlights */}
        <div className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-80 h-44 bg-[#FFD600]/20 blur-[75px]" />
        <div className="pointer-events-none absolute -bottom-16 left-0 w-52 h-40 bg-[#1EC8FF]/12 blur-[70px]" />
        <div className="pointer-events-none absolute -bottom-16 right-0 w-52 h-40 bg-[#FF2E93]/10 blur-[70px]" />

        {/* Subtle Ripple Arc */}
        <svg
          className="pointer-events-none absolute inset-x-0 top-0 h-32 w-full opacity-[0.07]"
          viewBox="0 0 400 120"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M-20 90 Q 200 10, 420 90"
            fill="none"
            stroke="#FFD600"
            strokeWidth="1.5"
          />
          <path
            d="M-20 112 Q 200 32, 420 112"
            fill="none"
            stroke="#1EC8FF"
            strokeWidth="1.2"
          />
        </svg>

        <div className="relative z-10 grid grid-cols-3 items-end gap-2.5 sm:gap-4 w-full max-w-2xl mx-auto">
          {/* ---------- 2ND PLACE (SILVER - LEFT) ---------- */}
          <PodiumColumn
            place={2}
            members={secondGroup}
            revealed={show2nd}
            large={large}
          />

          {/* ---------- 1ST PLACE (GOLD - CENTER, TALLEST) ---------- */}
          <PodiumColumn
            place={1}
            members={firstGroup}
            revealed={show1stAndAll}
            large={large}
          />

          {/* ---------- 3RD PLACE (BRONZE - RIGHT) ---------- */}
          <PodiumColumn
            place={3}
            members={thirdGroup}
            revealed={show3rd}
            large={large}
          />
        </div>

        {/* Illuminated Stage Floor Line */}
        <div className="relative z-10 w-full max-w-2xl mx-auto h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#FFD600]/45 to-transparent" />
        <div className="relative z-10 flex justify-center mt-2.5">
          <span className="px-3 py-1 rounded-full bg-white/[0.05] border border-white/[0.08] text-[11px] font-bold text-zinc-400 tabular-nums">
            총 {totalVotes}표 참여
          </span>
        </div>
      </div>

      {/* ================= 4TH PLACE AND BELOW (shown automatically once 1st is revealed) ================= */}
      {show1stAndAll && rest.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          className="rounded-[26px] bg-[#12121A]/95 border border-white/[0.09] p-4 sm:p-5 space-y-3 shadow-[0_14px_38px_rgba(0,0,0,0.4)]"
        >
          <div className="flex items-center justify-between px-1">
            <h4 className="font-display text-[11px] font-black tracking-[0.14em] uppercase text-zinc-400">
              RANKING · 4위 이하
            </h4>
            <span className="text-[11px] font-bold text-zinc-500">
              {rest.length}명 득표
            </span>
          </div>

          <div className="space-y-2">
            {rest.map((item) => {
              const barColor = getPalette(item.card_theme).accent;
              return (
                <div
                  key={item.name}
                  className="w-full rounded-2xl px-3.5 py-3 bg-white/[0.03] border border-white/[0.07]"
                >
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-display text-xs font-black px-2 py-0.5 rounded-lg bg-white/[0.07] text-zinc-300 tabular-nums shrink-0">
                        {item.rank}위
                      </span>
                      <span className="font-extrabold text-white text-sm sm:text-base truncate">
                        {item.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="text-xs font-extrabold text-zinc-200">
                        {item.count}표
                      </span>
                      <span className="text-[11px] font-bold text-zinc-500 w-9 text-right">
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
                      style={{
                        backgroundColor: barColor,
                        boxShadow: `0 0 10px ${barColor}66`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* ================= ALL ANONYMOUS REASONS (Editorial Quote Cards) ================= */}
      {show1stAndAll && candidatesWithReasons.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.22 }}
          className="space-y-3"
        >
          <div className="flex items-center justify-between px-1">
            <h4 className="font-display text-[11px] font-black tracking-[0.14em] uppercase text-zinc-400">
              VOICES · 선택 이유 모아보기
            </h4>
            <span className="text-[11px] font-bold text-zinc-500">
              익명 코멘트
            </span>
          </div>

          <div className="space-y-3">
            {candidatesWithReasons.map((cand) => {
              const medal =
                cand.rank === 1
                  ? "🥇"
                  : cand.rank === 2
                  ? "🥈"
                  : cand.rank === 3
                  ? "🥉"
                  : `${cand.rank}위`;
              const accent = getPalette(cand.card_theme).accent;
              return (
                <div
                  key={cand.name}
                  className="relative overflow-hidden rounded-[26px] bg-[#13131C]/95 border border-white/[0.09] p-4 sm:p-5 space-y-3 shadow-[0_12px_34px_rgba(0,0,0,0.4)]"
                >
                  {/* Subtle top-left accent wash */}
                  <div
                    className="pointer-events-none absolute -top-12 -left-12 w-36 h-36 rounded-full blur-[55px] opacity-20"
                    style={{ backgroundColor: accent }}
                  />

                  <div className="relative z-10 flex items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
                    <div className="flex items-center gap-2">
                      <span className="text-base leading-none font-black">
                        {medal}
                      </span>
                      <span
                        className="px-3 py-0.5 rounded-full text-xs font-black text-black shadow-sm"
                        style={{ backgroundColor: accent }}
                      >
                        {cand.name}
                      </span>
                    </div>
                    <span className="text-xs font-extrabold text-zinc-400 tabular-nums">
                      {cand.count}표 · {cand.reasons.length}개 이유
                    </span>
                  </div>

                  <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {cand.reasons.map((r, i) => (
                      <div
                        key={i}
                        className={`relative rounded-2xl bg-black/30 border border-white/[0.08] px-4 py-3 ${
                          large ? "text-sm sm:text-base" : "text-sm"
                        } text-zinc-100 leading-relaxed flex items-start gap-2`}
                      >
                        <span
                          aria-hidden="true"
                          className="font-serif text-xl leading-none font-black shrink-0 mt-0.5 opacity-80"
                          style={{ color: accent }}
                        >
                          &ldquo;
                        </span>
                        <span className="break-keep">{r}</span>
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
