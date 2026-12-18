"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Monitor,
  PartyPopper,
  Presentation,
  Radio,
  Sparkles,
  Trophy,
} from "lucide-react";
import {
  ADMIN_NAME,
  ALLOWED_MEMBERS,
  MANITO_VIEWERS,
  getMemberThemeIndex,
  getPalette,
} from "@/lib/constants";
import { useHorizontalSwipe } from "@/lib/useHorizontalSwipe";
import { scrollAppToTop } from "@/lib/appScroll";
import { PodiumView } from "@/components/PodiumView";
import { FinalStandingsView } from "@/components/FinalStandingsView";
import type {
  AppSettings,
  PublicUser,
  QuestionRecord,
  QuestionResult,
  VoteRecord,
} from "@/lib/types";

interface AwardsTabProps {
  currentUser: PublicUser;
}

/** 질문 카드가 넘어가는 방향 — 스와이프/버튼 방향과 같게 움직인다 */
const QUESTION_CARD_SLIDE = {
  enter: (dir: number) => ({ opacity: 0, x: dir > 0 ? 36 : -36 }),
  center: { opacity: 1, x: 0 },
  exit: (dir: number) => ({ opacity: 0, x: dir > 0 ? -36 : 36 }),
};

/** Extract hex gradient stops from a palette so poster cards share the finale's rich lighting */
function getPaletteStops(gradient: string, fallbackAccent: string): [string, string, string] {
  const matches = gradient.match(/#[0-9A-Fa-f]{6}/g);
  if (matches && matches.length >= 3) {
    return [matches[0], matches[1], matches[2]];
  }
  return [fallbackAccent, fallbackAccent, "#09090B"];
}

export function AwardsTab({ currentUser }: AwardsTabProps) {
  const [subTab, setSubTab] = useState<"vote" | "results">("vote");
  const [questions, setQuestions] = useState<QuestionRecord[]>([]);
  const [myVotes, setMyVotes] = useState<Map<string, VoteRecord>>(new Map());
  const [settings, setSettings] = useState<AppSettings>({
    voting_closed: false,
    results_revealed: false,
    updated_at: "",
  });
  const [currentIndex, setCurrentIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const [selectedTarget, setSelectedTarget] = useState<string>("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");
  const [loading, setLoading] = useState(true);
  const [awardsLocked, setAwardsLocked] = useState(false);
  const [awardsPreviewAsOrganizer, setAwardsPreviewAsOrganizer] = useState(false);

  // Results state
  const [results, setResults] = useState<QuestionResult[]>([]);
  const [standingsSummaries, setStandingsSummaries] = useState<
    Record<string, string>
  >({});
  const [resultsRevealed, setResultsRevealed] = useState(false);
  const [previewAsAdmin, setPreviewAsAdmin] = useState(false);
  const [selectedResultIdx, setSelectedResultIdx] = useState(0);

  const scrollTopForVote = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    scrollAppToTop("smooth");
  }, []);

  const loadVotingData = useCallback(async () => {
    try {
      const [votesRes, resultsRes] = await Promise.all([
        fetch("/api/votes", { cache: "no-store" }),
        fetch("/api/results", { cache: "no-store" }),
      ]);
      if (votesRes.ok) {
        const data = await votesRes.json();
        setAwardsLocked(Boolean(data.locked));
        setAwardsPreviewAsOrganizer(Boolean(data.previewAsOrganizer));
        const qList: QuestionRecord[] = data.questions || [];
        const vMap = new Map<string, VoteRecord>();
        for (const v of (data.myVotes || []) as VoteRecord[]) {
          vMap.set(v.question_id, v);
        }
        setQuestions(qList);
        setMyVotes(vMap);
        setSettings(data.settings);
        if (data.settings?.results_revealed) {
          setSubTab("results");
        }
      }
      if (resultsRes.ok) {
        const rData = await resultsRes.json();
        setResultsRevealed(Boolean(rData.revealed));
        setPreviewAsAdmin(Boolean(rData.previewAsAdmin));
        setResults(rData.results || []);
        setStandingsSummaries(rData.standingsSummaries || {});
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVotingData();
  }, [loadVotingData]);

  const currentQuestion = questions[currentIndex];

  useEffect(() => {
    if (!currentQuestion) return;
    const existing = myVotes.get(currentQuestion.id);
    setSelectedTarget(existing?.target_name || "");
    setReason(existing?.reason || "");
  }, [currentQuestion, myVotes]);

  const goToQuestion = useCallback(
    (nextIdx: number, direction?: 1 | -1) => {
      setSlideDirection(direction ?? (nextIdx < currentIndex ? -1 : 1));
      setCurrentIndex(nextIdx);
      scrollTopForVote();
    },
    [currentIndex, scrollTopForVote]
  );

  const goToResult = useCallback(
    (nextIdx: number) => {
      setSelectedResultIdx(nextIdx);
      scrollTopForVote();
    },
    [scrollTopForVote]
  );

  const voteSwipe = useHorizontalSwipe({
    enabled: subTab === "vote" && questions.length > 1,
    onSwipeLeft: () => {
      if (currentIndex < questions.length - 1) goToQuestion(currentIndex + 1, 1);
    },
    onSwipeRight: () => {
      if (currentIndex > 0) goToQuestion(currentIndex - 1, -1);
    },
  });

  const resultsSwipe = useHorizontalSwipe({
    enabled:
      subTab === "results" &&
      (resultsRevealed || previewAsAdmin) &&
      results.length > 0,
    onSwipeLeft: () => {
      if (selectedResultIdx < results.length)
        goToResult(selectedResultIdx + 1);
    },
    onSwipeRight: () => {
      if (selectedResultIdx > 0) goToResult(selectedResultIdx - 1);
    },
  });

  const answeredCount = questions.filter((q) => myVotes.has(q.id)).length;
  const allAnswered = questions.length > 0 && answeredCount >= questions.length;

  const handleSaveVote = async (goNext: boolean) => {
    if (!currentQuestion) return;
    if (settings.voting_closed) {
      setToast("관리자가 투표를 마감했어요!");
      return;
    }

    if (currentQuestion.question_type === "member" && !selectedTarget) {
      setToast("먼저 멤버를 한 명 선택해 주세요!");
      return;
    }
    if (!reason.trim()) {
      setToast(
        currentQuestion.question_type === "free"
          ? "하고 싶은 말을 적어주세요!"
          : "간단한 설명을 적어주세요!"
      );
      return;
    }

    setSaving(true);
    setToast("");
    try {
      const res = await fetch("/api/votes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question_id: currentQuestion.id,
          target_name:
            currentQuestion.question_type === "member" ? selectedTarget : null,
          reason: reason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "저장 실패");
        setSaving(false);
        return;
      }

      setMyVotes((prev) => {
        const next = new Map(prev);
        next.set(currentQuestion.id, data.vote);
        return next;
      });

      if (goNext && currentIndex < questions.length - 1) {
        goToQuestion(currentIndex + 1);
      } else {
        setToast("저장 완료! 🫧 송년회 당일에 공개됩니다.");
        setTimeout(() => setToast(""), 2400);
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[calc(100svh-9rem)] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#1EC8FF] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (awardsLocked) {
    return (
      <div className="pb-8">
        <div className="relative overflow-hidden rounded-[32px] bg-gradient-to-b from-[#171723] via-[#111119] to-[#0B0B10] border border-white/[0.11] p-10 sm:p-14 text-center space-y-5 shadow-[0_24px_70px_rgba(0,0,0,0.65)]">
          <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-56 rounded-full bg-[#FFD600]/16 blur-[90px]" />
          <div className="pointer-events-none absolute -bottom-24 right-0 w-64 h-64 rounded-full bg-[#1EC8FF]/12 blur-[90px]" />

          <div className="relative z-10 w-16 h-16 mx-auto rounded-[22px] bg-gradient-to-br from-[#FFD600]/22 to-[#FF7A00]/12 border border-[#FFD600]/40 flex items-center justify-center text-[#FFD600] shadow-[0_0_32px_rgba(255,214,0,0.22)]">
            <Lock className="w-7 h-7" />
          </div>
          <div className="relative z-10 space-y-2">
            <div className="font-display text-[11px] font-black tracking-[0.2em] uppercase text-[#FFD600]">
              2026 SPLASH AWARDS
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              어워즈 투표 준비 중입니다!
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed max-w-sm mx-auto">
              곧 어워즈 부문이 오픈됩니다.
              <br />
              투표가 열리면 단톡방으로 바로 안내해 드릴게요! 🏆
            </p>
          </div>
        </div>
      </div>
    );
  }

  const palette = currentQuestion
    ? getPalette(currentQuestion.theme_index)
    : getPalette(0);
  const voteStops = getPaletteStops(palette.gradient, palette.accent);

  const isFinalResultSelected =
    results.length > 0 && selectedResultIdx === results.length;
  const activeResult = !isFinalResultSelected
    ? results[selectedResultIdx]
    : undefined;
  const activeResultPalette = activeResult
    ? getPalette(activeResult.question.theme_index)
    : getPalette(0);
  const resultStops = getPaletteStops(
    activeResultPalette.gradient,
    activeResultPalette.accent
  );

  return (
    <div className="space-y-4 pb-8">
      {awardsPreviewAsOrganizer && (
        <div className="rounded-2xl bg-[#FFD600]/12 border border-[#FFD600]/35 px-4 py-2.5 text-xs font-extrabold text-[#FFE26A] flex items-center justify-center gap-1.5 text-center backdrop-blur-md">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          현재 일반 멤버 비공개 상태 (운영진 김민재 · 원지영 미리보기 중)
        </div>
      )}

      {/* ================= TOP SEGMENTED MODE BAR ================= */}
      <div className="flex items-center justify-between gap-2">
        <div
          className={`relative grid grid-cols-2 gap-1 p-1 rounded-full bg-[#13131C]/95 backdrop-blur-xl border border-white/[0.1] shadow-[0_8px_24px_rgba(0,0,0,0.45)] flex-1 ${
            MANITO_VIEWERS.includes(currentUser.name) ? "" : "w-full"
          }`}
        >
          <button
            type="button"
            onClick={() => setSubTab("vote")}
            className={`relative z-10 py-2.5 px-3 rounded-full text-[11px] sm:text-xs font-black transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
              subTab === "vote"
                ? "text-black"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            {subTab === "vote" && (
              <motion.div
                layoutId="awardsSubTabPill"
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
                className="absolute inset-0 rounded-full bg-gradient-to-r from-[#1EC8FF] to-[#56D8FF] shadow-[0_4px_18px_rgba(30,200,255,0.4)] -z-10"
              />
            )}
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>
              투표{" "}
              <span className="font-display tabular-nums">
                {answeredCount}/{questions.length}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab("results");
              loadVotingData();
            }}
            className={`relative z-10 py-2.5 px-3 rounded-full text-[11px] sm:text-xs font-black transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
              subTab === "results"
                ? "text-black"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            {subTab === "results" && (
              <motion.div
                layoutId="awardsSubTabPill"
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
                className="absolute inset-0 rounded-full bg-gradient-to-r from-[#FFD600] to-[#FFB800] shadow-[0_4px_18px_rgba(255,214,0,0.38)] -z-10"
              />
            )}
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span>결과 발표</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {MANITO_VIEWERS.includes(currentUser.name) && (
            <Link
              href="/present/live"
              className="px-3 py-2.5 rounded-full bg-gradient-to-r from-[#FF2E54] to-[#FF7A00] text-white text-[11px] sm:text-xs font-black flex items-center gap-1 shadow-[0_6px_22px_rgba(255,46,84,0.38)] hover:brightness-110 active:scale-95 transition-all shrink-0 whitespace-nowrap"
            >
              <Radio className="w-3.5 h-3.5 shrink-0" />
              라이브
            </Link>
          )}
          {currentUser.is_admin && currentUser.name === ADMIN_NAME && (
            <Link
              href="/present/v1"
              className="px-3 py-2.5 rounded-full bg-gradient-to-r from-[#1EC8FF] to-[#2B8CFF] text-black text-[11px] sm:text-xs font-black flex items-center gap-1 shadow-[0_6px_22px_rgba(30,200,255,0.38)] hover:brightness-110 active:scale-95 transition-all shrink-0 whitespace-nowrap"
            >
              <Monitor className="w-3.5 h-3.5 shrink-0" />
              V1
            </Link>
          )}
          {MANITO_VIEWERS.includes(currentUser.name) && (
            <Link
              href="/present"
              className="px-3 py-2.5 rounded-full bg-gradient-to-r from-[#FF2E93] via-[#C026D3] to-[#7B61FF] text-white text-[11px] sm:text-xs font-black flex items-center gap-1 shadow-[0_6px_22px_rgba(255,46,147,0.38)] hover:brightness-110 active:scale-95 transition-all shrink-0 whitespace-nowrap border border-white/20"
            >
              <Presentation className="w-3.5 h-3.5 shrink-0" />
              발표
            </Link>
          )}
        </div>
      </div>

      {/* ================= SUB-TAB 1: VOTING STORY FLOW ================= */}
      {subTab === "vote" && currentQuestion && (
        <div className="space-y-3.5">
          {/* Closed Banner */}
          {settings.voting_closed && (
            <div className="rounded-2xl bg-[#FF2E93]/14 border border-[#FF2E93]/35 px-4 py-3 flex items-center gap-2.5 text-xs font-bold text-[#FF90C6]">
              <Lock className="w-4 h-4 shrink-0" />
              관리자가 투표를 마감했습니다! 내가 제출한 답변만 확인할 수 있어요.
            </div>
          )}

          {/* Progress Meta + Story Segments */}
          <div className="space-y-2 px-0.5">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <div className="flex items-center gap-2">
                <span className="font-display tracking-[0.14em] uppercase text-zinc-400">
                  AWARDS PROGRESS
                </span>
                {allAnswered && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1EC8FF]/18 border border-[#1EC8FF]/40 text-[10px] font-black text-[#7CEBFF]">
                    <Check className="w-2.5 h-2.5" />
                    전부 완료
                  </span>
                )}
              </div>
              <span className="text-[11px] text-zinc-500 font-semibold">
                좌우로 밀어 이동
              </span>
            </div>

            <div className="flex items-center gap-1">
              {questions.map((q, idx) => {
                const answered = myVotes.has(q.id);
                const isActive = idx === currentIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => goToQuestion(idx)}
                    title={`${idx + 1}번 질문`}
                    className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
                      isActive
                        ? "bg-white scale-y-[1.45] shadow-[0_0_12px_rgba(255,255,255,0.9)]"
                        : answered
                        ? "bg-[#1EC8FF]/90 hover:bg-[#1EC8FF]"
                        : "bg-white/[0.13] hover:bg-white/30"
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Swipeable Question Poster + Answer Card */}
          <div
            className="-mx-3 overflow-x-clip px-3 touch-pan-y sm:-mx-4 sm:px-4"
            {...voteSwipe}
          >
            <AnimatePresence mode="wait" custom={slideDirection}>
              <motion.div
                key={currentQuestion.id}
                custom={slideDirection}
                variants={QUESTION_CARD_SLIDE}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.22, ease: "easeOut" }}
                className="space-y-3.5"
              >
                {/* Editorial Award Poster Card */}
                <div
                  className="relative rounded-[28px] overflow-hidden p-6 sm:p-7 border border-white/20 shadow-2xl"
                  style={{
                    backgroundImage: `radial-gradient(110% 90% at 95% -10%, ${palette.glow} 0%, transparent 60%), linear-gradient(142deg, ${voteStops[0]} 0%, ${voteStops[1]} 48%, ${voteStops[2]} 100%)`,
                    boxShadow: `0 20px 52px -18px ${palette.glow}`,
                  }}
                >
                  {/* Subtle Kinetic Pool-Wave SVG */}
                  <svg
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full"
                    viewBox="0 0 360 120"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M-10 68 C 70 46, 130 88, 200 66 S 300 42, 370 74"
                      fill="none"
                      stroke="white"
                      strokeOpacity="0.16"
                      strokeWidth="1.8"
                    />
                    <path
                      d="M-10 92 C 60 72, 120 112, 188 90 S 290 66, 370 98"
                      fill="none"
                      stroke="white"
                      strokeOpacity="0.1"
                      strokeWidth="1.4"
                    />
                  </svg>

                  {/* Soft Scrim for Effortless White Text Contrast */}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/18 to-transparent" />

                  {/* Faint Giant Poster Number Watermark */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute -right-2 -top-4 font-poster text-[92px] sm:text-[108px] font-extrabold leading-none text-white/[0.12] tracking-tighter"
                  >
                    {String(currentIndex + 1).padStart(2, "0")}
                  </span>

                  <div className="relative z-10">
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <span className="inline-flex items-center gap-1.5 font-display text-[11px] font-black tracking-[0.14em] uppercase px-3 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/15 text-white">
                        <span>
                          AWARD {String(currentIndex + 1).padStart(2, "0")}
                        </span>
                        <span className="text-white/45">/</span>
                        <span className="text-white/75">
                          {String(questions.length).padStart(2, "0")}
                        </span>
                      </span>

                      {myVotes.has(currentQuestion.id) ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-black text-[11px] font-black shadow-md">
                          <Check className="w-3 h-3 stroke-[3]" />
                          응답 완료
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/30 border border-white/15 text-[10px] font-extrabold text-white/80">
                          투표 대기
                        </span>
                      )}
                    </div>

                    <h3
                      className="text-[20px] sm:text-[25px] font-black text-white leading-[1.35] tracking-tight break-keep pr-4"
                      style={{ textShadow: "0 2px 16px rgba(0,0,0,0.38)" }}
                    >
                      {currentQuestion.text}
                    </h3>
                  </div>
                </div>

                {/* Answer Input Glass Panel */}
                <div className="relative rounded-[28px] overflow-hidden bg-[#12121A]/95 border border-white/[0.1] p-5 space-y-5 shadow-[0_18px_46px_rgba(0,0,0,0.5)]">
                  {/* Subtle Top Accent Hairline */}
                  <div
                    className="pointer-events-none absolute top-0 inset-x-0 h-[2px] opacity-80"
                    style={{
                      background: `linear-gradient(90deg, transparent, ${palette.accent}, transparent)`,
                    }}
                  />

                  {currentQuestion.question_type === "member" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-extrabold text-zinc-300 tracking-tight">
                          멤버 선택 (1명)
                        </label>
                        {selectedTarget ? (
                          <motion.span
                            key={selectedTarget}
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className="inline-flex items-center gap-1 text-[11px] font-black px-2.5 py-1 rounded-full text-black shadow-sm"
                            style={{ backgroundColor: palette.accent }}
                          >
                            <Check className="w-3 h-3 stroke-[3]" />
                            {selectedTarget}
                          </motion.span>
                        ) : (
                          <span className="text-[11px] font-semibold text-zinc-500">
                            한 명을 탭해 선택하세요
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                        {ALLOWED_MEMBERS.map((memberName) => {
                          const isSelf = memberName === currentUser.name;
                          const active = selectedTarget === memberName;
                          const memberDot = getPalette(
                            getMemberThemeIndex(memberName)
                          ).accent;

                          return (
                            <motion.button
                              key={memberName}
                              type="button"
                              whileTap={isSelf || settings.voting_closed ? undefined : { scale: 0.96 }}
                              disabled={settings.voting_closed || isSelf}
                              onClick={() => {
                                if (!isSelf) setSelectedTarget(memberName);
                              }}
                              title={isSelf ? "본인에게는 투표할 수 없어요" : undefined}
                              className={`relative py-2.5 px-2 rounded-2xl text-[13px] sm:text-sm font-extrabold transition-all border flex items-center justify-center gap-1.5 ${
                                isSelf
                                  ? "bg-white/[0.02] text-zinc-600 border-white/[0.05] cursor-not-allowed"
                                  : active
                                  ? "bg-white text-black border-white shadow-[0_8px_24px_rgba(255,255,255,0.22)] scale-[1.03]"
                                  : "bg-white/[0.04] text-zinc-200 border-white/[0.09] hover:bg-white/[0.1] hover:border-white/20 disabled:opacity-60"
                              }`}
                            >
                              {active ? (
                                <Check className="w-3.5 h-3.5 text-black stroke-[3] shrink-0" />
                              ) : !isSelf ? (
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0 opacity-85"
                                  style={{ backgroundColor: memberDot }}
                                />
                              ) : null}
                              <span className="truncate">{memberName}</span>
                              {isSelf && (
                                <span className="text-[9px] font-black px-1 py-0.5 rounded bg-white/[0.06] text-zinc-500 leading-none">
                                  나
                                </span>
                              )}
                            </motion.button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-extrabold text-zinc-300">
                        {currentQuestion.question_type === "free"
                          ? "하고 싶은 말"
                          : "선택 이유 · 한마디"}
                      </label>
                      <span className="text-[10px] font-bold text-zinc-500 flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" />
                        송년회 당일 익명 공개
                      </span>
                    </div>

                    <div className="relative">
                      <textarea
                        rows={currentQuestion.question_type === "free" ? 5 : 3}
                        disabled={settings.voting_closed}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder={currentQuestion.placeholder}
                        className="w-full rounded-2xl bg-black/35 border border-white/[0.11] px-4 py-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#1EC8FF] focus:bg-black/50 transition-all resize-none disabled:opacity-60 leading-relaxed"
                      />
                    </div>
                  </div>

                  {toast && (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="rounded-2xl bg-[#1EC8FF]/14 border border-[#1EC8FF]/35 px-3.5 py-2.5 text-xs font-bold text-[#7CEBFF] text-center"
                    >
                      {toast}
                    </motion.div>
                  )}

                  {/* Navigation & Save Actions */}
                  <div className="flex items-center gap-2.5 pt-0.5">
                    <button
                      type="button"
                      disabled={currentIndex === 0}
                      onClick={() => goToQuestion(Math.max(0, currentIndex - 1))}
                      aria-label="이전 질문"
                      className="h-12 w-12 rounded-full bg-white/[0.06] border border-white/[0.1] flex items-center justify-center text-white disabled:opacity-25 hover:bg-white/[0.14] active:scale-95 transition-all shrink-0"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>

                    {!settings.voting_closed ? (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          handleSaveVote(currentIndex < questions.length - 1)
                        }
                        className="flex-1 h-12 rounded-full bg-gradient-to-r from-[#1EC8FF] via-[#38D0FF] to-[#2B8CFF] text-black font-black text-sm hover:brightness-110 active:scale-[0.98] disabled:opacity-50 transition-all shadow-[0_8px_28px_rgba(30,200,255,0.34)] flex items-center justify-center gap-1.5"
                      >
                        {saving ? (
                          <span className="w-4 h-4 rounded-full border-2 border-black border-t-transparent animate-spin" />
                        ) : currentIndex < questions.length - 1 ? (
                          <>
                            저장하고 다음 질문
                            <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                          </>
                        ) : (
                          <>
                            <PartyPopper className="w-4 h-4" />
                            마지막 답변 저장하기
                          </>
                        )}
                      </button>
                    ) : (
                      <div className="flex-1 h-12 rounded-full bg-white/[0.06] border border-white/[0.08] text-zinc-400 font-bold text-xs flex items-center justify-center">
                        투표가 마감되었습니다
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={currentIndex === questions.length - 1}
                      onClick={() =>
                        goToQuestion(
                          Math.min(questions.length - 1, currentIndex + 1)
                        )
                      }
                      aria-label="다음 질문"
                      className="h-12 w-12 rounded-full bg-white/[0.06] border border-white/[0.1] flex items-center justify-center text-white disabled:opacity-25 hover:bg-white/[0.14] active:scale-95 transition-all shrink-0"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 2: RESULTS & OLYMPIC PODIUM ================= */}
      {subTab === "results" && (
        <div className="space-y-4">
          {!resultsRevealed && !previewAsAdmin ? (
            <div className="relative rounded-[32px] overflow-hidden bg-gradient-to-b from-[#171724] via-[#111119] to-[#0B0B10] border border-white/[0.11] p-10 sm:p-14 text-center space-y-5 shadow-[0_24px_70px_rgba(0,0,0,0.65)]">
              <div className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-72 h-52 bg-[#FFD600]/18 blur-[90px]" />
              <svg
                className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 opacity-[0.07]"
                viewBox="0 0 240 240"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="120" cy="120" r="108" stroke="#FFD600" strokeWidth="1.5" />
                <circle cx="120" cy="120" r="78" stroke="#1EC8FF" strokeWidth="1.5" />
                <circle cx="120" cy="120" r="48" stroke="#FFFFFF" strokeWidth="1.5" />
              </svg>

              <div className="relative z-10 w-16 h-16 mx-auto rounded-[22px] bg-gradient-to-br from-[#FFD600]/22 to-[#FF7A00]/10 border border-[#FFD600]/40 flex items-center justify-center shadow-[0_0_32px_rgba(255,214,0,0.22)]">
                <Trophy className="w-7 h-7 text-[#FFD600]" />
              </div>

              <div className="relative z-10 space-y-1.5">
                <div className="font-display text-[11px] font-black tracking-[0.2em] uppercase text-[#FFD600]">
                  2026 SPLASH AWARDS
                </div>
                <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  송년회 당일 공개됩니다
                </h3>
                <p className="text-xs sm:text-sm text-zinc-400">
                  {allAnswered
                    ? "모든 투표를 완료했어요! 당일 결과 발표를 기대해 주세요 🥂"
                    : `아직 ${Math.max(0, questions.length - answeredCount)}개의 질문이 남아 있어요!`}
                </p>
              </div>

              <div className="relative z-10 pt-1">
                <button
                  type="button"
                  onClick={() => setSubTab("vote")}
                  className="px-6 py-3 rounded-full bg-gradient-to-r from-[#1EC8FF] to-[#2B8CFF] text-black font-black text-sm hover:brightness-110 active:scale-95 transition-all shadow-[0_8px_24px_rgba(30,200,255,0.32)]"
                >
                  내 투표 확인 / 수정하기 ({answeredCount}/{questions.length})
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {previewAsAdmin && (
                <div className="rounded-2xl bg-[#FFD600]/14 border border-[#FFD600]/35 px-4 py-3 flex items-center justify-between gap-2 text-xs font-bold text-[#FFE875]">
                  <span>
                    👑 김민재·원지영 미리보기 — 일반 회원에게는 아직 비공개 상태예요!
                  </span>
                  <Link
                    href="/present"
                    className="underline font-black whitespace-nowrap"
                  >
                    발표 화면 열기 →
                  </Link>
                </div>
              )}

              {/* Horizontal Question Selector Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {results.map((r, idx) => {
                  const isCurrent = idx === selectedResultIdx;
                  const chipAccent = getPalette(r.question.theme_index).accent;
                  return (
                    <button
                      key={r.question.id}
                      type="button"
                      onClick={() => goToResult(idx)}
                      className={`shrink-0 px-3.5 py-2 rounded-full font-display text-xs font-black tracking-wide transition-all border ${
                        isCurrent
                          ? "text-black border-transparent scale-[1.03]"
                          : "bg-white/[0.04] text-zinc-400 border-white/[0.09] hover:text-white hover:bg-white/[0.09]"
                      }`}
                      style={
                        isCurrent
                          ? {
                              backgroundColor: chipAccent,
                              boxShadow: `0 4px 16px -2px ${chipAccent}88`,
                            }
                          : undefined
                      }
                    >
                      Q{String(idx + 1).padStart(2, "0")}
                    </button>
                  );
                })}
                {results.length > 0 && (
                  <button
                    type="button"
                    onClick={() => goToResult(results.length)}
                    className={`shrink-0 px-3.5 py-2 rounded-full font-display text-xs font-black tracking-wide transition-all border inline-flex items-center gap-1 ${
                      isFinalResultSelected
                        ? "bg-[#FFD600] text-black border-transparent scale-[1.03] shadow-[0_4px_16px_-2px_rgba(255,214,0,0.65)]"
                        : "bg-[#FFD600]/10 text-[#FFE875] border-[#FFD600]/30 hover:bg-[#FFD600]/20"
                    }`}
                  >
                    <Trophy className="w-3 h-3" />
                    최종
                  </button>
                )}
              </div>

              {isFinalResultSelected ? (
                <div className="space-y-4 touch-pan-y" {...resultsSwipe}>
                  <div
                    className="relative rounded-[28px] overflow-hidden p-5 sm:p-6 bg-gradient-to-br from-[#3A2B00] via-[#1B1726] to-[#0B1C2E] border border-[#FFD600]/35 shadow-2xl"
                    style={{
                      boxShadow: "0 18px 46px -18px rgba(255, 214, 0, 0.35)",
                    }}
                  >
                    <div className="pointer-events-none absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-[#FFD600] to-transparent" />
                    <div className="relative z-10">
                      <span className="inline-flex items-center gap-1.5 font-display text-[11px] font-black tracking-[0.14em] uppercase px-3 py-1 rounded-full bg-[#FFD600]/18 border border-[#FFD600]/45 text-[#FFE875] mb-3">
                        <Trophy className="w-3 h-3" />
                        GRAND FINALE
                      </span>
                      <h3
                        className="text-xl sm:text-2xl font-black text-white leading-[1.35] break-keep"
                        style={{ textShadow: "0 2px 14px rgba(0,0,0,0.42)" }}
                      >
                        2026 SPLASH 종합 최종 순위 🏆
                      </h3>
                    </div>
                  </div>

                  <FinalStandingsView
                    results={results}
                    summaries={standingsSummaries}
                    revealStage={3}
                  />

                  <div className="flex items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => goToResult(results.length - 1)}
                      className="h-12 px-4 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.11] text-sm font-bold text-white flex items-center justify-center gap-1 active:scale-95 transition-all shrink-0"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      이전
                    </button>

                    <div className="flex-1 h-12 rounded-full bg-[#FFD600]/15 border border-[#FFD600]/35 text-[#FFE875] font-black text-sm flex items-center justify-center">
                      종합 최종 순위입니다 🏆
                    </div>
                  </div>
                </div>
              ) : activeResult && (
                <div className="space-y-4 touch-pan-y" {...resultsSwipe}>
                  {/* Editorial Result Question Poster */}
                  <div
                    className="relative rounded-[28px] overflow-hidden p-5 sm:p-6 border border-white/20 shadow-2xl"
                    style={{
                      backgroundImage: `radial-gradient(110% 90% at 95% -10%, ${activeResultPalette.glow} 0%, transparent 60%), linear-gradient(142deg, ${resultStops[0]} 0%, ${resultStops[1]} 48%, ${resultStops[2]} 100%)`,
                      boxShadow: `0 18px 46px -18px ${activeResultPalette.glow}`,
                    }}
                  >
                    <svg
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full"
                      viewBox="0 0 360 120"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M-10 72 C 70 50, 130 90, 200 68 S 300 46, 370 78"
                        fill="none"
                        stroke="white"
                        strokeOpacity="0.16"
                        strokeWidth="1.6"
                      />
                    </svg>
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none select-none absolute -right-2 -top-4 font-poster text-[88px] sm:text-[100px] font-extrabold leading-none text-white/[0.12] tracking-tighter"
                    >
                      {String(selectedResultIdx + 1).padStart(2, "0")}
                    </span>

                    <div className="relative z-10">
                      <span className="inline-flex items-center gap-1.5 font-display text-[11px] font-black tracking-[0.14em] uppercase px-3 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/15 text-white mb-3">
                        AWARD {String(selectedResultIdx + 1).padStart(2, "0")} /{" "}
                        {String(results.length).padStart(2, "0")}
                      </span>
                      <h3
                        className="text-xl sm:text-2xl font-black text-white leading-[1.35] break-keep pr-4"
                        style={{ textShadow: "0 2px 14px rgba(0,0,0,0.38)" }}
                      >
                        {activeResult.question.text}
                      </h3>
                    </div>
                  </div>

                  <PodiumView result={activeResult} revealStage={3} />

                  {/* Previous / Next Question Navigation Buttons */}
                  <div className="flex items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={selectedResultIdx === 0}
                      onClick={() =>
                        goToResult(Math.max(0, selectedResultIdx - 1))
                      }
                      className="h-12 px-4 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.11] text-sm font-bold text-white flex items-center justify-center gap-1 disabled:opacity-30 active:scale-95 transition-all shrink-0"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      이전
                    </button>

                    <button
                      type="button"
                      disabled={selectedResultIdx >= results.length}
                      onClick={() =>
                        goToResult(
                          Math.min(results.length, selectedResultIdx + 1)
                        )
                      }
                      className="flex-1 h-12 rounded-full bg-gradient-to-r from-[#1EC8FF] to-[#2B8CFF] text-black font-black text-sm hover:brightness-110 active:scale-[0.98] disabled:opacity-35 transition-all shadow-[0_8px_24px_rgba(30,200,255,0.3)] flex items-center justify-center gap-1.5"
                    >
                      {selectedResultIdx < results.length - 1 ? (
                        <>
                          다음 질문으로 ({selectedResultIdx + 2}/{results.length})
                          <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                        </>
                      ) : (
                        <>
                          종합 최종 순위 보기 🏆
                          <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
