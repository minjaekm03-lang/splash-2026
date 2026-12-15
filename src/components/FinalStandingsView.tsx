"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Crown, Download, Trophy } from "lucide-react";
import { getPalette } from "@/lib/constants";
import { downloadFinalStandingsImage } from "@/lib/finalStandingsExport";
import { resolveStandingsSummaries } from "@/lib/standingsSummaries";
import {
  computeOverallStandings,
  type OverallStanding,
} from "@/lib/overallStandings";
import type { QuestionResult } from "@/lib/types";

interface FinalStandingsViewProps {
  results: QuestionResult[];
  /** 이름 → 한 줄 총평. 없으면 코드 기본값 13명 총평이 바로 뜬다. */
  summaries?: Record<string, string>;
  /** 0: hidden pedestals, 3: revealed podium + full medal leaderboard */
  revealStage?: number;
  large?: boolean;
}

type PodiumPlace = 1 | 2 | 3;

const PLACE_STYLE: Record<
  PodiumPlace,
  {
    height: string;
    heightLarge: string;
    gradient: string;
    border: string;
    glow: string;
    accent: string;
    numColor: string;
    label: string;
    medalEmoji: string;
    crown: boolean;
    initialY: number;
    initialScale: number;
    stiffness: number;
    damping: number;
  }
> = {
  1: {
    height: "h-28 sm:h-32",
    heightLarge: "h-32 sm:h-36",
    gradient: "from-[#FFE875] via-[#FFD600] to-[#F59E0B]",
    border: "border-[#FFE875]/75",
    glow: "shadow-[0_0_52px_rgba(255,214,0,0.48)]",
    accent: "#FFD600",
    numColor: "text-black/85",
    label: "1ST",
    medalEmoji: "🥇",
    crown: true,
    initialY: 36,
    initialScale: 0.85,
    stiffness: 200,
    damping: 16,
  },
  2: {
    height: "h-20 sm:h-24",
    heightLarge: "h-24 sm:h-28",
    gradient: "from-[#E4ECFF] via-[#B9C8E4] to-[#7487AD]",
    border: "border-white/45",
    glow: "shadow-[0_0_32px_rgba(185,200,228,0.28)]",
    accent: "#CBD5E1",
    numColor: "text-black/75",
    label: "2ND",
    medalEmoji: "🥈",
    crown: false,
    initialY: 28,
    initialScale: 0.9,
    stiffness: 210,
    damping: 19,
  },
  3: {
    height: "h-16 sm:h-20",
    heightLarge: "h-20 sm:h-24",
    gradient: "from-[#FDBA74] via-[#EA8C44] to-[#9A4E1A]",
    border: "border-[#FDBA74]/55",
    glow: "shadow-[0_0_28px_rgba(234,140,68,0.3)]",
    accent: "#FB923C",
    numColor: "text-black/75",
    label: "3RD",
    medalEmoji: "🥉",
    crown: false,
    initialY: 24,
    initialScale: 0.92,
    stiffness: 220,
    damping: 20,
  },
};

const MEDAL_EMOJI: Record<1 | 2 | 3, string> = {
  1: "🥇",
  2: "🥈",
  3: "🥉",
};

function FinalPodiumColumn({
  place,
  members,
  revealed,
  large,
}: {
  place: PodiumPlace;
  members: OverallStanding[];
  revealed: boolean;
  large?: boolean;
}) {
  const s = PLACE_STYLE[place];
  const blockH = large ? s.heightLarge : s.height;
  const hasMembers = members.length > 0;
  const isTied = members.length > 1;
  const showMembers = revealed && hasMembers;

  const single = members[0];

  const nameClass = (() => {
    if (members.length >= 3) {
      return large
        ? "text-[12px] sm:text-sm leading-tight"
        : "text-[11px] sm:text-xs leading-tight";
    }
    if (members.length === 2) {
      return place === 1
        ? large
          ? "text-[15px] sm:text-xl leading-tight"
          : "text-[13px] sm:text-base leading-tight"
        : large
        ? "text-[13px] sm:text-base leading-tight"
        : "text-[12px] sm:text-sm leading-tight";
    }
    return place === 1
      ? large
        ? "text-xl sm:text-3xl leading-tight"
        : "text-base sm:text-xl leading-tight"
      : large
      ? "text-base sm:text-2xl leading-tight"
      : "text-sm sm:text-lg leading-tight";
  })();

  return (
    <div className="flex flex-col items-center min-w-0 w-full">
      {showMembers ? (
        <motion.div
          key={`final-place-${place}-revealed`}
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
                initial={{ rotate: -18, scale: 0 }}
                animate={{ rotate: 0, scale: 1 }}
                transition={{ delay: 0.14, type: "spring", stiffness: 260 }}
                className="flex justify-center mb-1"
              >
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#FFD600]/18 border border-[#FFD600]/50 shadow-[0_0_22px_rgba(255,214,0,0.45)]">
                  <Crown className="w-4 h-4 text-[#FFD600] fill-[#FFD600]/40" />
                </span>
              </motion.div>
            )}

            {isTied && (
              <div className="mb-1">
                <span
                  className="inline-block px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black tracking-tight"
                  style={{
                    backgroundColor: `${s.accent}24`,
                    color: s.accent,
                    border: `1px solid ${s.accent}55`,
                  }}
                >
                  공동 {place}위 · {members.length}명
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5">
              {members.map((m) => (
                <span
                  key={m.name}
                  className={`font-black tracking-tight text-white whitespace-nowrap ${nameClass}`}
                  style={
                    place === 1
                      ? { textShadow: "0 2px 18px rgba(255,214,0,0.35)" }
                      : undefined
                  }
                >
                  {m.name}
                </span>
              ))}
            </div>

            {single && (
              <div className="mt-1 space-y-0.5">
                <div className="flex items-center justify-center gap-1">
                  <span
                    className={`font-black tabular-nums ${
                      place === 1
                        ? "text-xs sm:text-base"
                        : "text-[11px] sm:text-sm"
                    }`}
                    style={{ color: s.accent }}
                  >
                    {single.points}점
                  </span>
                </div>
                {!isTied && (
                  <p className="text-[10px] sm:text-[11px] font-bold text-zinc-400 tabular-nums">
                    🥇{single.gold} · 🥈{single.silver} · 🥉{single.bronze}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Metallic Podium Block */}
          <div
            className={`relative w-full ${blockH} rounded-t-[20px] sm:rounded-t-[24px] bg-gradient-to-b ${s.gradient} border-t-2 border-x ${s.border} ${s.glow} flex flex-col items-center justify-center overflow-hidden`}
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/35 to-transparent" />
            <span
              className={`relative z-10 font-poster leading-none font-extrabold ${
                place === 1
                  ? large
                    ? "text-4xl sm:text-5xl"
                    : "text-3xl sm:text-4xl"
                  : large
                  ? "text-3xl sm:text-4xl"
                  : "text-2xl sm:text-3xl"
              } ${s.numColor}`}
            >
              {place}
            </span>
            <span className="relative z-10 mt-1 font-display text-[9px] sm:text-[10px] font-black tracking-[0.2em] uppercase text-black/60">
              {s.label}
            </span>
          </div>
        </motion.div>
      ) : (
        <div
          key={`final-place-${place}-hidden`}
          className="w-full flex flex-col items-center"
        >
          <div className="mb-1.5 text-center">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/[0.04] border border-white/10 font-display text-sm font-black text-zinc-500">
              {revealed ? "—" : "?"}
            </span>
          </div>
          <div
            className={`w-full ${blockH} rounded-t-[20px] sm:rounded-t-[24px] bg-gradient-to-b from-white/[0.06] to-white/[0.015] border-t border-x border-white/[0.1] flex flex-col items-center justify-center`}
          >
            <span className="font-poster text-2xl sm:text-3xl font-extrabold text-white/15">
              {place}
            </span>
            <span className="mt-1 font-display text-[9px] font-black tracking-[0.2em] uppercase text-white/20">
              {s.label}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function FinalStandingsView({
  results,
  summaries,
  revealStage = 3,
  large = false,
}: FinalStandingsViewProps) {
  const summary = useMemo(() => computeOverallStandings(results), [results]);
  const { standings, countedQuestions } = summary;
  const resolvedSummaries = useMemo(
    () => resolveStandingsSummaries(summaries || {}),
    [summaries]
  );
  const [exportingImage, setExportingImage] = useState(false);
  const [exportError, setExportError] = useState("");

  const handleSaveImage = async () => {
    if (exportingImage || standings.length === 0) return;
    setExportingImage(true);
    setExportError("");
    try {
      await downloadFinalStandingsImage({
        standings,
        countedQuestions,
        summaries: resolvedSummaries,
      });
    } catch (err) {
      console.error("final standings export failed:", err);
      setExportError("이미지 저장에 실패했어요. 잠시 뒤 다시 눌러 주세요.");
    } finally {
      setExportingImage(false);
    }
  };

  if (standings.length === 0) {
    return (
      <div className="rounded-[26px] bg-[#12131C]/95 border border-white/[0.1] px-6 py-14 text-center space-y-2">
        <Trophy className="w-7 h-7 text-[#FFD600]/60 mx-auto" />
        <p className="text-sm font-bold text-zinc-400">
          집계된 투표 결과가 아직 없습니다 🫧
        </p>
      </div>
    );
  }

  const firstGroup = standings.filter((s) => s.rank === 1);
  const secondGroup = standings.filter((s) => s.rank === 2);
  const thirdGroup = standings.filter((s) => s.rank === 3);

  const revealed = revealStage >= 3;

  return (
    <div className="space-y-4">
      {/* Scoring Formula Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-[#12141E]/90 border border-[#FFD600]/25 backdrop-blur-md">
        <div className="inline-flex items-center gap-2 text-[11px] font-black tracking-[0.06em] text-[#FFE875]">
          <Trophy className="w-3.5 h-3.5 text-[#FFD600]" />
          <span>Q1–Q{countedQuestions} 종합 집계</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold text-zinc-300 tabular-nums">
          <span>🥇 3점</span>
          <span className="text-zinc-600">·</span>
          <span>🥈 2점</span>
          <span className="text-zinc-600">·</span>
          <span>🥉 1점</span>
          <span className="hidden sm:inline text-zinc-600">·</span>
          <span className="hidden sm:inline text-zinc-400 font-bold">
            Q7 최다 언급 순
          </span>
        </div>
      </div>

      {/* Grand Finale Podium Stage */}
      <div className="relative overflow-hidden rounded-[26px] sm:rounded-[30px] bg-gradient-to-b from-[#171620]/95 via-[#101119]/95 to-[#0C0C12]/95 border border-white/[0.1] px-3 sm:px-6 pt-5 sm:pt-7 pb-0 shadow-[0_20px_50px_rgba(0,0,0,0.55)]">
        {/* Ambient Stage Spotlights */}
        <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[360px] h-[200px] rounded-full bg-[#FFD600]/16 blur-[85px]" />
        <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-2/3 h-px bg-gradient-to-r from-transparent via-[#FFD600]/65 to-transparent" />

        <div className="relative z-10 grid grid-cols-3 items-end gap-2 sm:gap-4 max-w-xl mx-auto">
          <FinalPodiumColumn
            place={2}
            members={secondGroup}
            revealed={revealed}
            large={large}
          />
          <FinalPodiumColumn
            place={1}
            members={firstGroup}
            revealed={revealed}
            large={large}
          />
          <FinalPodiumColumn
            place={3}
            members={thirdGroup}
            revealed={revealed}
            large={large}
          />
        </div>
      </div>

      {/* Full Medal Leaderboard (revealed together with podium) */}
      {revealed && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28 }}
          className="rounded-[24px] bg-[#11121A]/95 border border-white/[0.09] p-4 sm:p-5 space-y-3 shadow-[0_14px_36px_rgba(0,0,0,0.4)]"
        >
          <div className="flex items-center justify-between gap-2 pb-1">
            <div className="min-w-0">
              <h4 className="font-display text-[11px] font-black tracking-[0.14em] uppercase text-zinc-400">
                전체 메달 순위표
              </h4>
              <p className="mt-0.5 text-[11px] font-bold text-zinc-500 tabular-nums">
                수상 멤버 {standings.length}명
              </p>
            </div>

            <button
              type="button"
              disabled={exportingImage}
              onClick={handleSaveImage}
              className="inline-flex items-center gap-1.5 shrink-0 h-8 px-3.5 rounded-full bg-[#FFD600]/12 hover:bg-[#FFD600]/20 border border-[#FFD600]/40 text-[#FFE875] text-[11px] font-black tracking-tight active:scale-95 disabled:opacity-60 disabled:active:scale-100 transition-all"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="leading-none">
                {exportingImage ? "저장 중..." : "결과 저장하기"}
              </span>
            </button>
          </div>

          {exportError && (
            <p className="text-[11px] font-bold text-[#FF7AB8]">⚠️ {exportError}</p>
          )}

          <div className="space-y-2">
            {standings.map((member) => {
              const p = getPalette(member.card_theme);
              const memberSummary = resolvedSummaries[member.name] || "";
              const isTop1 = member.rank === 1;
              const isTop2 = member.rank === 2;
              const isTop3 = member.rank === 3;

              const rankBadgeClass = isTop1
                ? "bg-[#FFD600] text-black shadow-[0_0_16px_rgba(255,214,0,0.35)]"
                : isTop2
                ? "bg-[#CBD5E1] text-black"
                : isTop3
                ? "bg-[#FB923C] text-black"
                : "bg-white/[0.06] text-zinc-400 border border-white/[0.08]";

              return (
                <div
                  key={member.name}
                  className={`rounded-2xl px-3.5 py-3 border transition-colors ${
                    isTop1
                      ? "bg-[#FFD600]/[0.08] border-[#FFD600]/30"
                      : isTop2
                      ? "bg-white/[0.05] border-white/[0.14]"
                      : isTop3
                      ? "bg-[#FB923C]/[0.06] border-[#FB923C]/22"
                      : "bg-white/[0.025] border-white/[0.06]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-xl font-display text-xs font-black flex items-center justify-center shrink-0 tabular-nums ${rankBadgeClass}`}
                      >
                        {member.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: p.accent }}
                          />
                          <span
                            className={`font-black truncate ${
                              isTop1
                                ? "text-base text-white"
                                : "text-sm sm:text-[15px] text-zinc-100"
                            }`}
                          >
                            {member.name}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0 tabular-nums">
                      <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-bold text-zinc-300">
                        <span
                          className={
                            member.gold > 0 ? "text-[#FFE875]" : "text-zinc-600"
                          }
                        >
                          🥇{member.gold}
                        </span>
                        <span
                          className={
                            member.silver > 0 ? "text-zinc-200" : "text-zinc-600"
                          }
                        >
                          🥈{member.silver}
                        </span>
                        <span
                          className={
                            member.bronze > 0
                              ? "text-[#FDBA74]"
                              : "text-zinc-600"
                          }
                        >
                          🥉{member.bronze}
                        </span>
                      </div>

                      <span
                        className={`min-w-[44px] text-right font-display font-black ${
                          isTop1
                            ? "text-base sm:text-lg text-[#FFD600]"
                            : "text-sm sm:text-base text-white"
                        }`}
                      >
                        {member.points}점
                      </span>
                    </div>
                  </div>

                  {/* Per-question medal breakdown chips */}
                  {member.details.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-white/[0.05] flex flex-wrap gap-1.5">
                      {member.details.map((d) => (
                        <span
                          key={`${member.name}-q${d.questionNumber}`}
                          title={d.questionText}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.07] text-[10px] font-bold text-zinc-300 tabular-nums"
                        >
                          <span className="font-display text-zinc-400">
                            Q{d.questionNumber}
                          </span>
                          <span>{MEDAL_EMOJI[d.medal]}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* 한 줄 총평 — 이름·점수 아래에 2줄까지만 */}
                  {memberSummary && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-xl bg-black/35 border border-white/[0.06] px-2.5 py-1.5">
                      <span
                        className="text-[10px] leading-[1.5] shrink-0"
                        style={{ color: p.accent }}
                        aria-hidden
                      >
                        💬
                      </span>
                      <p className="min-w-0 text-[11px] leading-[1.5] font-semibold text-zinc-300 break-keep line-clamp-2">
                        {memberSummary}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </motion.div>
      )}
    </div>
  );
}
