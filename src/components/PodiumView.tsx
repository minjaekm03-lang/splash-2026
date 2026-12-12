"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Crown } from "lucide-react";
import type { QuestionResult, RankedCandidate } from "@/lib/types";
import { getPalette, isCastingQuestion } from "@/lib/constants";
import { CastingBoardView } from "@/components/CastingBoardView";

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
    medalLabel: "금메달",
    emojiClass: "text-2xl sm:text-3xl",
    blockHeight: "h-22 sm:h-28",
    blockClass:
      "bg-gradient-to-b from-[#FFE66D] via-[#F59E0B] to-[#78350F] border-t-2 border-[#FFFBEB] shadow-[0_-10px_36px_rgba(255,214,0,0.42)]",
    numberClass:
      "font-poster text-3xl sm:text-4xl font-extrabold text-amber-950/85 leading-none",
    labelClass: "text-[10px] font-black text-amber-950/75 mt-0.5",
    unrevealedLabelClass: "text-[#FFD600] text-sm font-black animate-pulse",
    statClass: "text-xs font-extrabold text-[#FFD600] mt-0.5",
    nameColorClass:
      "text-[#FFE875] drop-shadow-[0_2px_12px_rgba(255,214,0,0.45)]",
    initialY: 36,
    initialScale: 0.88,
    stiffness: 200,
    damping: 16,
    crown: true,
  },
  2: {
    medal: "🥈",
    medalLabel: "은메달",
    emojiClass: "text-xl sm:text-2xl",
    blockHeight: "h-16 sm:h-22",
    blockClass:
      "bg-gradient-to-b from-[#E2E8F0] via-[#94A3B8] to-[#334155] border-t-2 border-white/70 shadow-[0_-8px_24px_rgba(148,163,184,0.28)]",
    numberClass:
      "font-poster text-2xl sm:text-3xl font-extrabold text-slate-900/80 leading-none",
    labelClass: "text-[10px] font-black text-slate-900/70 mt-0.5",
    unrevealedLabelClass: "text-zinc-500 text-xs font-bold",
    statClass: "text-[11px] font-bold text-slate-300 mt-0.5",
    nameColorClass: "text-white",
    initialY: 28,
    initialScale: 0.92,
    stiffness: 220,
    damping: 20,
    crown: false,
  },
  3: {
    medal: "🥉",
    medalLabel: "동메달",
    emojiClass: "text-xl sm:text-2xl",
    blockHeight: "h-12 sm:h-15",
    blockClass:
      "bg-gradient-to-b from-[#FDBA74] via-[#C2410C] to-[#431407] border-t-2 border-orange-200/70 shadow-[0_-8px_22px_rgba(234,88,12,0.28)]",
    numberClass:
      "font-poster text-xl sm:text-2xl font-extrabold text-orange-950/85 leading-none",
    labelClass: "text-[9px] font-black text-orange-950/75 mt-0.5",
    unrevealedLabelClass: "text-zinc-500 text-xs font-bold",
    statClass: "text-[11px] font-bold text-amber-300/90 mt-0.5",
    nameColorClass: "text-white",
    initialY: 24,
    initialScale: 0.92,
    stiffness: 220,
    damping: 20,
    crown: false,
  },
};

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
      <AnimatePresence>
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
              className={`w-full ${s.blockHeight} rounded-t-xl sm:rounded-t-2xl ${s.blockClass} flex flex-col items-center justify-center`}
            >
              <span className={s.numberClass}>{place}</span>
              <span className={s.labelClass}>{s.medalLabel}</span>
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
      </AnimatePresence>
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

  // Question Type: FREE MESSAGE WALL (e.g., Q12)
  if (result.question.question_type === "free") {
    const messages = result.freeResponses;
    return (
      <div className="space-y-3.5 sm:space-y-4">
        {/* ================= FINALE WALL MASTHEAD ================= */}
        <div className="relative overflow-hidden rounded-[20px] sm:rounded-[24px] border border-white/10 bg-[#0D0D12] px-4 py-4 sm:px-6 sm:py-5">
          <div className="relative flex items-end justify-between gap-3 sm:gap-5">
            <div className="min-w-0">
              <p className="font-display text-[9px] sm:text-[11px] font-black tracking-[0.24em] text-[#1EC8FF] leading-none">
                2026 SPLASH · FINALE WALL
              </p>
              <h3 className="font-poster text-lg sm:text-2xl font-extrabold text-white mt-2 leading-tight break-keep">
                우리가 남긴 마지막 한 마디
              </h3>
              <p className="text-[11px] sm:text-xs font-semibold text-zinc-400 mt-1 break-keep">
                한 사람당 한 장씩, 그날의 마음을 그대로
              </p>
            </div>
            <div className="shrink-0 text-right leading-none">
              <span className="font-poster text-3xl sm:text-5xl font-extrabold text-white">
                {messages.length}
              </span>
              <span className="ml-0.5 text-[10px] sm:text-xs font-bold text-zinc-400">
                개
              </span>
            </div>
          </div>
          <div className="relative mt-3.5 h-[3px] w-full rounded-full bg-gradient-to-r from-[#2B8CFF] via-[#1EC8FF] to-[#FFD600]" />
        </div>

        {messages.length === 0 ? (
          <div className="rounded-[20px] sm:rounded-[24px] bg-white/[0.04] border border-white/10 px-6 py-12 text-center text-zinc-400 font-semibold">
            아직 남겨진 메시지가 없어요 🫧
          </div>
        ) : (
          <div
            className={`columns-1 ${
              large ? "sm:columns-2 lg:columns-3" : "sm:columns-2"
            } gap-3 sm:gap-4`}
          >
            {messages.map((msg, idx) => {
              const p = getPalette(idx);
              // Pull the three palette stops out of the Tailwind gradient class so
              // the poster can run its own angle (bright top-left, deep bottom-right).
              const stops =
                p.gradient.match(/#[0-9A-Fa-f]{6}/g) ?? [p.accent, p.accent, "#09090B"];
              return (
                <motion.article
                  key={idx}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05, duration: 0.35 }}
                  className="relative mb-3 sm:mb-4 break-inside-avoid overflow-hidden rounded-[20px] sm:rounded-[24px] border border-white/15 px-5 py-5 sm:px-6 sm:py-6"
                  style={{
                    backgroundImage: `radial-gradient(120% 90% at 92% -8%, ${p.glow} 0%, transparent 58%), linear-gradient(148deg, ${stops[0]} 0%, ${stops[1]} 46%, ${stops[2]} 100%)`,
                  }}
                >
                  {/* quiet wave lines */}
                  <svg
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 w-full"
                    viewBox="0 0 320 160"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M-10 96 C 60 76, 110 112, 170 96 S 260 70, 330 100"
                      fill="none"
                      stroke="white"
                      strokeOpacity="0.14"
                      strokeWidth="1.6"
                    />
                    <path
                      d="M-10 120 C 44 100, 86 138, 136 122 S 240 96, 330 126"
                      fill="none"
                      stroke="white"
                      strokeOpacity="0.1"
                      strokeWidth="1.4"
                    />
                    <path
                      d="M-10 144 C 56 126, 104 158, 162 142 S 262 118, 330 148"
                      fill="none"
                      stroke="white"
                      strokeOpacity="0.07"
                      strokeWidth="1.2"
                    />
                  </svg>

                  {/* dark scrim keeps white type readable on every palette */}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />

                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className={`-mt-1 -mb-1.5 block select-none font-black leading-[0.7] text-white/85 ${
                        large ? "text-[64px] sm:text-[76px]" : "text-[64px]"
                      }`}
                      style={{
                        fontFamily:
                          'Georgia, "Times New Roman", "Liberation Serif", serif',
                      }}
                    >
                      &ldquo;
                    </span>

                    <p
                      className={`mt-0.5 font-black text-white whitespace-pre-wrap break-keep ${
                        large
                          ? "text-base sm:text-lg leading-[1.6]"
                          : "text-[15px] leading-[1.65]"
                      }`}
                      style={{ textShadow: "0 1px 14px rgba(0, 0, 0, 0.4)" }}
                    >
                      {msg}
                    </p>

                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/25 pt-2.5">
                      <span className="font-display text-[9px] font-black tracking-[0.22em] text-white/75">
                        2026 SPLASH
                      </span>
                      <span className="font-poster text-[11px] font-extrabold tracking-[0.12em] text-white/75">
                        #{String(idx + 1).padStart(2, "0")}
                      </span>
                    </div>
                  </div>
                </motion.article>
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
        className={`relative rounded-[22px] sm:rounded-[26px] bg-gradient-to-b from-white/[0.06] to-white/[0.02] border border-white/10 ${
          large ? "px-3 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4" : "px-3 pt-5 pb-4"
        } overflow-hidden`}
      >
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-72 h-36 bg-[#FFD600]/15 blur-[70px] pointer-events-none" />

        <div className="grid grid-cols-3 items-end gap-2 sm:gap-4 w-full max-w-2xl mx-auto">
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

        {/* Podium Floor Line */}
        <div className="w-full max-w-2xl mx-auto h-1.5 rounded-full bg-gradient-to-r from-transparent via-white/25 to-transparent" />
        <p className="text-center text-[11px] font-semibold text-zinc-400 mt-2">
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
            {rest.map((item) => {
              const barColor = getPalette(item.card_theme).accent;
              return (
                <div
                  key={item.name}
                  className="w-full rounded-2xl px-3.5 py-3 bg-white/[0.03] border border-white/[0.06]"
                >
                  <div className="flex items-center justify-between gap-3 mb-1.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-display text-sm font-bold text-zinc-400 w-7 shrink-0">
                        {item.rank}위
                      </span>
                      <span className="font-bold text-white text-sm sm:text-base truncate">
                        {item.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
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
