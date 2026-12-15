"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Delete,
  Dices,
  Gift,
  Lock,
  PartyPopper,
  Sparkles,
  Trophy,
  Unlock,
} from "lucide-react";
import { PodiumView } from "@/components/PodiumView";
import { FinalStandingsView } from "@/components/FinalStandingsView";
import { scrollAppToTop } from "@/lib/appScroll";
import { ManitoRevealStage } from "@/components/present/ManitoRevealStage";
import { RandomSeatTeamStage } from "@/components/present/RandomSeatTeamStage";
import { ALLOWED_MEMBERS, getPalette, isCastingQuestion } from "@/lib/constants";
import type { ManitoAssignmentRecord, QuestionResult } from "@/lib/types";

/** 단상 단계(3·2·1등) 없이 한 번에 전체 보드를 펼치는 질문 (자유 메시지 월 · 캐스팅 보드) */
function isBoardResult(result?: QuestionResult | null): boolean {
  if (!result) return false;
  return (
    result.question.question_type === "free" ||
    isCastingQuestion(result.question)
  );
}

export default function PresentPage() {
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [unlocked, setUnlocked] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [passError, setPassError] = useState("");
  const [unlocking, setUnlocking] = useState(false);

  const [results, setResults] = useState<QuestionResult[]>([]);
  const [standingsSummaries, setStandingsSummaries] = useState<
    Record<string, string>
  >({});
  const [manitoAssignments, setManitoAssignments] = useState<
    ManitoAssignmentRecord[]
  >([]);
  const [stageMode, setStageMode] = useState<"awards" | "manito" | "random">(
    "awards"
  );
  // slideIndex = -1 is Opening Cover, 0..results.length-1 are questions
  const [slideIndex, setSlideIndex] = useState(-1);
  // revealStage: 0 (question only) -> 3 (1st/2nd/3rd podium + confetti + 4th~end + all reasons)
  const [revealStage, setRevealStage] = useState(0);

  // Auto-unlock for 김민재 & 원지영 without requiring passcode
  useEffect(() => {
    fetch("/api/present/unlock", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (data?.unlocked) {
          setResults(data.results || []);
          setStandingsSummaries(data.standingsSummaries || {});
          setManitoAssignments(data.manitoAssignments || []);
          setUnlocked(true);
        }
      })
      .catch(() => {})
      .finally(() => setCheckingAccess(false));
  }, []);

  const scrollToTopClean = useCallback(() => {
    if (typeof window === "undefined") return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    scrollAppToTop();
    requestAnimationFrame(() => {
      scrollAppToTop();
    });
  }, []);

  const submitPasscode = useCallback(
    async (codeToVerify: string) => {
      if (unlocking) return;
      if (!/^\d{4}$/.test(codeToVerify)) {
        setPassError("입장 비밀번호 숫자 4자리를 입력해 주세요.");
        return;
      }
      setUnlocking(true);
      setPassError("");
      try {
        const res = await fetch("/api/present/unlock", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: codeToVerify }),
        });
        const data = await res.json();
        if (!res.ok) {
          setPassError(data.error || "비밀번호가 틀렸습니다.");
          setPasscode("");
          return;
        }
        setResults(data.results || []);
        setStandingsSummaries(data.standingsSummaries || {});
        setManitoAssignments(data.manitoAssignments || []);
        setUnlocked(true);
        scrollToTopClean();
      } catch {
        setPassError("네트워크 오류가 발생했습니다. 다시 시도해 주세요.");
      } finally {
        setUnlocking(false);
      }
    },
    [unlocking, scrollToTopClean]
  );

  const handleDigitPress = useCallback(
    (digit: string) => {
      if (unlocking) return;
      setPassError("");
      setPasscode((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + digit;
        if (next.length === 4) {
          // Auto-verify right as 4th digit is entered!
          setTimeout(() => submitPasscode(next), 120);
        }
        return next;
      });
    },
    [unlocking, submitPasscode]
  );

  const handleBackspace = useCallback(() => {
    if (unlocking) return;
    setPassError("");
    setPasscode((prev) => prev.slice(0, -1));
  }, [unlocking]);

  // Allow physical keyboard typing (0-9, Backspace, Enter) directly on the passcode gate!
  useEffect(() => {
    if (unlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigitPress(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === "Enter" && passcode.length === 4) {
        e.preventDefault();
        submitPasscode(passcode);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [unlocked, passcode, handleDigitPress, handleBackspace, submitPasscode]);

  const fireCelebration = useCallback(() => {
    confetti({
      particleCount: 95,
      spread: 80,
      origin: { y: 0.55 },
      colors: ["#FFD600", "#1EC8FF", "#00E5FF", "#FF2E93", "#FFFFFF"],
    });
    setTimeout(() => {
      confetti({
        particleCount: 55,
        angle: 60,
        spread: 60,
        origin: { x: 0.1, y: 0.6 },
        colors: ["#FFD600", "#1EC8FF", "#00E5FF"],
      });
      confetti({
        particleCount: 55,
        angle: 120,
        spread: 60,
        origin: { x: 0.9, y: 0.6 },
        colors: ["#FF2E93", "#FFD600", "#A855F7"],
      });
    }, 220);
  }, []);

  const isFinalSlide = results.length > 0 && slideIndex === results.length;
  const currentResult =
    slideIndex >= 0 && slideIndex < results.length ? results[slideIndex] : null;
  const isFreeQuestion = currentResult?.question.question_type === "free";
  const isCastingSlide = currentResult ? isCastingQuestion(currentResult.question) : false;
  // 캐스팅 보드도 단상 없이 바로 전체 카드가 보인다 (revealStage 즉시 3)
  const isBoardSlide = Boolean(isFreeQuestion) || isCastingSlide;

  const handleAdvance = useCallback(() => {
    if (!unlocked) return;
    if (slideIndex === -1) {
      setSlideIndex(0);
      setRevealStage(0);
      scrollToTopClean();
      return;
    }

    if (isFinalSlide) {
      if (revealStage < 3) {
        setRevealStage(3);
        scrollToTopClean();
        fireCelebration();
      } else {
        fireCelebration();
      }
      return;
    }

    if (!currentResult) return;

    if (isBoardSlide) {
      if (slideIndex < results.length - 1) {
        const nextResult = results[slideIndex + 1];
        setSlideIndex((i) => i + 1);
        setRevealStage(0);
        scrollToTopClean();
        if (isBoardResult(nextResult)) {
          setTimeout(() => fireCelebration(), 300);
        }
      } else {
        // After Q12 -> move to Final Overall Standings slide
        setSlideIndex(results.length);
        setRevealStage(0);
        scrollToTopClean();
      }
      return;
    }

    if (revealStage < 3) {
      setRevealStage(3);
      scrollToTopClean();
      fireCelebration();
      return;
    }

    if (slideIndex < results.length - 1) {
      const nextResult = results[slideIndex + 1];
      setSlideIndex((i) => i + 1);
      setRevealStage(0);
      scrollToTopClean();
      if (isBoardResult(nextResult)) {
        setTimeout(() => fireCelebration(), 300);
      }
    } else {
      setSlideIndex(results.length);
      setRevealStage(0);
      scrollToTopClean();
    }
  }, [
    unlocked,
    slideIndex,
    isFinalSlide,
    currentResult,
    isBoardSlide,
    revealStage,
    results,
    fireCelebration,
    scrollToTopClean,
  ]);

  const handleBack = useCallback(() => {
    if (!unlocked || slideIndex <= -1) return;
    if (slideIndex === 0) {
      setSlideIndex(-1);
      setRevealStage(0);
      scrollToTopClean();
      return;
    }
    setSlideIndex((i) => i - 1);
    setRevealStage(3);
    scrollToTopClean();
  }, [unlocked, slideIndex, scrollToTopClean]);

  // Keep viewport anchored at top whenever slide or revealStage updates
  useEffect(() => {
    if (!unlocked) return;
    scrollToTopClean();
  }, [unlocked, slideIndex, revealStage, scrollToTopClean]);

  useEffect(() => {
    if (!unlocked || stageMode !== "awards") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        handleAdvance();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleBack();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [unlocked, stageMode, handleAdvance, handleBack]);

  if (checkingAccess) {
    return (
      <div className="min-h-[100dvh] bg-[#09090D] flex items-center justify-center">
        <div className="w-9 h-9 rounded-full border-2 border-[#FFD600] border-t-transparent animate-spin" />
      </div>
    );
  }

  // ================= PASSCODE GATE (4-DIGIT CODE: 2026) =================
  if (!unlocked) {
    return (
      <main className="relative min-h-[100dvh] bg-[#09090D] noise-overlay text-white flex flex-col items-center justify-center px-4 py-8 overflow-hidden">
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          <div className="absolute -top-28 left-1/2 -translate-x-1/2 w-[500px] h-[360px] rounded-full bg-[#FFD600]/18 blur-[130px]" />
          <div className="absolute bottom-0 right-0 w-80 h-80 rounded-full bg-[#FF2E93]/18 blur-[130px]" />
        </div>

        <div className="relative z-10 w-full max-w-sm space-y-5">
          <Link
            href="/home"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            라운지로 돌아가기
          </Link>

          <motion.form
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={(e) => {
              e.preventDefault();
              submitPasscode(passcode);
            }}
            className="rounded-[32px] bg-[#14141C]/95 backdrop-blur-2xl border border-white/15 p-6 space-y-5 shadow-[0_24px_80px_rgba(0,0,0,0.75)]"
          >
            <div className="text-center space-y-2">
              <div className="w-13 h-13 mx-auto rounded-2xl bg-[#FFD600]/15 border border-[#FFD600]/40 flex items-center justify-center">
                <Lock className="w-6 h-6 text-[#FFD600]" />
              </div>
              <h1 className="font-poster text-2xl font-extrabold text-white">
                2026 SPLASH 발표 화면
              </h1>
              <p className="text-xs text-zinc-400 leading-relaxed">
                송년회 현장에서 공개되는 비밀번호 4자리를 입력해 주세요!
              </p>
            </div>

            {/* 4-Digit Visual Code Display + Direct Text Input Fallback */}
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-2.5">
                {[0, 1, 2, 3].map((idx) => {
                  const char = passcode[idx];
                  const active = idx === passcode.length;
                  return (
                    <div
                      key={idx}
                      className={`h-14 rounded-2xl border-2 flex items-center justify-center font-display text-2xl font-black transition-all ${
                        char
                          ? "border-[#1EC8FF] bg-[#1EC8FF]/12 text-white shadow-[0_0_16px_rgba(30,200,255,0.2)]"
                          : active
                          ? "border-white/50 bg-white/[0.06] text-zinc-500"
                          : "border-white/12 bg-white/[0.03] text-zinc-600"
                      }`}
                    >
                      {char ? "•" : ""}
                    </div>
                  );
                })}
              </div>

              {/* Direct numeric input (works with desktop & mobile keyboards too) */}
              <input
                type="tel"
                inputMode="numeric"
                maxLength={4}
                value={passcode}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                  setPassError("");
                  setPasscode(digits);
                  if (digits.length === 4) {
                    setTimeout(() => submitPasscode(digits), 120);
                  }
                }}
                placeholder="키보드로 숫자 4자리 직접 입력 또는 아래 버튼 터치"
                className="w-full text-center rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-xs text-zinc-300 placeholder:text-zinc-500 focus:outline-none focus:border-[#1EC8FF]"
              />
            </div>

            {passError && (
              <div className="rounded-2xl bg-[#FF2E93]/12 border border-[#FF2E93]/40 px-3.5 py-2.5 text-xs font-semibold text-[#FF7AB8] text-center">
                ⚠️ {passError}
              </div>
            )}

            {/* Built-in Tactile Numeric Keypad (100% reliable on every phone & browser) */}
            <div className="grid grid-cols-3 gap-2">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
                <button
                  key={num}
                  type="button"
                  disabled={unlocking}
                  onClick={() => handleDigitPress(num)}
                  className="h-12 rounded-2xl bg-white/[0.06] hover:bg-white/[0.13] active:scale-95 border border-white/10 font-display text-lg font-extrabold text-white transition-all"
                >
                  {num}
                </button>
              ))}
              <button
                type="button"
                disabled={unlocking}
                onClick={() => {
                  setPasscode("");
                  setPassError("");
                }}
                className="h-12 rounded-2xl bg-white/[0.03] hover:bg-white/[0.08] text-xs font-bold text-zinc-400 transition-all"
              >
                초기화
              </button>
              <button
                type="button"
                disabled={unlocking}
                onClick={() => handleDigitPress("0")}
                className="h-12 rounded-2xl bg-white/[0.06] hover:bg-white/[0.13] active:scale-95 border border-white/10 font-display text-lg font-extrabold text-white transition-all"
              >
                0
              </button>
              <button
                type="button"
                disabled={unlocking}
                onClick={handleBackspace}
                aria-label="지우기"
                className="h-12 rounded-2xl bg-white/[0.03] hover:bg-white/[0.08] flex items-center justify-center text-zinc-300 transition-all"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>

            <button
              type="submit"
              disabled={unlocking || passcode.length < 4}
              className="w-full py-3.5 rounded-full bg-[#1EC8FF] text-black font-black text-sm sm:text-base hover:brightness-110 active:scale-[0.98] disabled:opacity-40 transition-all shadow-[0_10px_28px_rgba(30,200,255,0.35)] flex items-center justify-center gap-2"
            >
              {unlocking ? (
                <span className="w-5 h-5 rounded-full border-2 border-black border-t-transparent animate-spin" />
              ) : (
                <>
                  <Unlock className="w-4 h-4" />
                  입장하기
                </>
              )}
            </button>
          </motion.form>
        </div>
      </main>
    );
  }

  // ================= UNLOCKED PRESENTATION STAGE =================
  const activePalette = currentResult
    ? getPalette(currentResult.question.theme_index)
    : getPalette(0);
  const ambientAccent = isFinalSlide ? "#FFD600" : activePalette.accent;

  const revealButtonLabel = () => {
    if (isFinalSlide) {
      return revealStage < 3
        ? "최종 순위 공개 🏆"
        : "피날레 폭죽 터뜨리기 🎉";
    }
    if (!currentResult) return "시상식 시작하기";
    if (isBoardSlide) {
      return slideIndex < results.length - 1
        ? "다음 질문으로"
        : "종합 최종 순위 보기 🏆";
    }
    if (revealStage < 3) {
      return "결과 공개";
    }
    return slideIndex < results.length - 1
      ? "다음 질문으로"
      : "종합 최종 순위 보기 🏆";
  };

  return (
    <div
      className="relative min-h-[100dvh] bg-[#09090D] noise-overlay text-white flex flex-col overflow-x-hidden"
      style={{ overflowAnchor: "none" }}
    >
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute -top-36 left-1/2 -translate-x-1/2 w-[700px] h-[420px] rounded-full blur-[150px] transition-colors duration-700 opacity-30"
          style={{ backgroundColor: ambientAccent }}
        />
        <div className="absolute bottom-0 right-0 w-96 h-96 rounded-full bg-[#FF2E93]/15 blur-[140px]" />
      </div>

      {/* Top Stage Bar */}
      <header className="pt-safe sticky top-0 z-20 px-3 sm:px-8 py-2 flex items-center justify-between gap-2 border-b border-white/10 bg-black/65 backdrop-blur-xl">
        <Link
          href="/home"
          className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-zinc-300 hover:text-white shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">나가기</span>
        </Link>

        {/* 3-Mode Stage Switcher */}
        <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/[0.06] border border-white/12">
          <button
            type="button"
            onClick={() => {
              setStageMode("awards");
              scrollToTopClean();
            }}
            className={`px-2.5 sm:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-black flex items-center gap-1 transition-all whitespace-nowrap ${
              stageMode === "awards"
                ? "bg-[#1EC8FF] text-black shadow-md"
                : "text-zinc-300 hover:text-white"
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            어워즈
          </button>
          <button
            type="button"
            onClick={() => {
              setStageMode("manito");
              scrollToTopClean();
            }}
            className={`px-2.5 sm:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-black flex items-center gap-1 transition-all whitespace-nowrap ${
              stageMode === "manito"
                ? "bg-[#FFD600] text-black shadow-md"
                : "text-zinc-300 hover:text-white"
            }`}
          >
            <Gift className="w-3.5 h-3.5" />
            마니또 공개
          </button>
          <button
            type="button"
            onClick={() => {
              setStageMode("random");
              scrollToTopClean();
            }}
            className={`px-2.5 sm:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-black flex items-center gap-1 transition-all whitespace-nowrap ${
              stageMode === "random"
                ? "bg-[#00E5FF] text-black shadow-md"
                : "text-zinc-300 hover:text-white"
            }`}
          >
            <Dices className="w-3.5 h-3.5" />
            자리/팀
          </button>
        </div>

        <div className="text-xs font-display font-bold text-zinc-400 shrink-0 min-w-[42px] text-right">
          {stageMode === "awards"
            ? slideIndex === -1
              ? "시작"
              : isFinalSlide
              ? <span className="text-[#FFD600] font-black">FINAL</span>
              : `${String(slideIndex + 1).padStart(2, "0")}/${String(
                  results.length
                ).padStart(2, "0")}`
            : stageMode === "manito"
            ? `${manitoAssignments.length}명`
            : "LIVE"}
        </div>
      </header>

      {/* Story Progress Bar (Awards mode only) */}
      {stageMode === "awards" && slideIndex >= 0 && (
        <div className="relative z-20 px-4 sm:px-8 pt-2 flex gap-1.5 max-w-5xl w-full mx-auto">
          {results.map((r, idx) => (
            <button
              key={r.question.id}
              type="button"
              onClick={() => {
                setSlideIndex(idx);
                setRevealStage(0);
                scrollToTopClean();
              }}
              className={`h-1.5 flex-1 rounded-full transition-all ${
                idx === slideIndex
                  ? "bg-white shadow-[0_0_12px_white]"
                  : idx < slideIndex
                  ? "bg-[#1EC8FF]"
                  : "bg-white/15 hover:bg-white/30"
              }`}
            />
          ))}
          {results.length > 0 && (
            <button
              key="final-standings-bar"
              type="button"
              title="종합 최종 순위"
              onClick={() => {
                setSlideIndex(results.length);
                setRevealStage(0);
                scrollToTopClean();
              }}
              className={`h-1.5 flex-[1.35] rounded-full transition-all ${
                isFinalSlide
                  ? "bg-[#FFD600] shadow-[0_0_14px_rgba(255,214,0,0.9)]"
                  : "bg-[#FFD600]/30 hover:bg-[#FFD600]/60"
              }`}
            />
          )}
        </div>
      )}

      {/* Main Stage Canvas — justify-start on question slides + overflowAnchor: none prevents scroll jumping */}
      <main
        className={`relative z-10 flex-1 flex flex-col ${
          stageMode === "awards" && slideIndex === -1
            ? "justify-center"
            : "justify-start"
        } max-w-4xl w-full mx-auto px-3 sm:px-6 pt-3 pb-20`}
        style={{ overflowAnchor: "none" }}
      >
        {stageMode === "manito" ? (
          <ManitoRevealStage assignments={manitoAssignments} />
        ) : stageMode === "random" ? (
          <RandomSeatTeamStage
            defaultParticipants={manitoAssignments.map((a) => a.giver_name)}
          />
        ) : slideIndex === -1 ? (
          <motion.div
            key="intro"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="text-center space-y-8 py-12"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.07] border border-white/15 text-xs sm:text-sm font-extrabold text-[#1EC8FF]">
              <Sparkles className="w-4 h-4" />
              {`2026 수영모임 송년회 · ${ALLOWED_MEMBERS.length}명`}
            </div>

            <div className="space-y-3">
              <h1 className="font-poster text-6xl sm:text-8xl font-extrabold leading-[0.9] tracking-tight">
                <span className="block text-white">2026</span>
                <span className="block bg-gradient-to-r from-[#2B8CFF] via-[#1EC8FF] to-[#FFD600] bg-clip-text text-transparent">
                  SPLASH
                </span>
              </h1>
              <p className="text-lg sm:text-2xl font-bold text-zinc-300">
                송년회 어워즈 결과 발표 🥂
              </p>
            </div>

            <div className="pt-4 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={handleAdvance}
                className="px-10 py-5 rounded-full bg-[#1EC8FF] text-black font-black text-lg sm:text-xl hover:brightness-110 active:scale-95 transition-all shadow-[0_14px_45px_rgba(30,200,255,0.45)] flex items-center gap-2"
              >
                <PartyPopper className="w-6 h-6" />
                시상식 시작하기
              </button>
              <p className="text-xs text-zinc-500">
                팁: 키보드 스페이스바 또는 방향키(← / →)로 편하게 넘길 수 있어요!
              </p>
            </div>
          </motion.div>
        ) : isFinalSlide ? (
          <motion.div
            key="final-standings-slide"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="space-y-3.5"
            style={{ overflowAnchor: "none" }}
          >
            <div
              className="relative overflow-hidden rounded-[20px] sm:rounded-[24px] bg-gradient-to-br from-[#3A2B00] via-[#1B1726] to-[#0B1C2E] px-4 py-3.5 sm:px-6 sm:py-5 border border-[#FFD600]/35 shadow-xl text-center"
              style={{
                boxShadow: "0 16px 42px -14px rgba(255, 214, 0, 0.35)",
              }}
            >
              <div className="pointer-events-none absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-[#FFD600] to-transparent" />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
              <div className="relative z-10">
                <span className="inline-flex items-center gap-1.5 font-display text-[10px] sm:text-[11px] font-black tracking-[0.16em] uppercase px-3 py-0.5 rounded-full bg-[#FFD600]/18 border border-[#FFD600]/45 text-[#FFE875] mb-1.5">
                  <Trophy className="w-3 h-3" />
                  GRAND FINALE · FINAL RANKING
                </span>
                <h2
                  className="text-[18px] sm:text-2xl font-black text-white leading-snug break-keep"
                  style={{ textShadow: "0 2px 14px rgba(0,0,0,0.45)" }}
                >
                  2026 SPLASH 종합 최종 순위 🏆
                </h2>
              </div>
            </div>

            <FinalStandingsView
              key="final-standings-view"
              results={results}
              summaries={standingsSummaries}
              revealStage={revealStage}
              large={true}
            />
          </motion.div>
        ) : currentResult ? (
          <motion.div
            key={currentResult.question.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="space-y-3.5"
            style={{ overflowAnchor: "none" }}
          >
            <div
              className={`relative overflow-hidden rounded-[20px] sm:rounded-[24px] bg-gradient-to-br ${activePalette.gradient} px-4 py-3 sm:px-6 sm:py-4 border border-white/20 shadow-xl text-center`}
              style={{ boxShadow: `0 14px 36px -14px ${activePalette.glow}` }}
            >
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />
              <div className="relative z-10">
                <span className="inline-block font-display text-[10px] sm:text-[11px] font-black tracking-[0.14em] uppercase px-2.5 py-0.5 rounded-full bg-black/40 border border-white/15 text-white mb-1.5">
                  AWARD {String(slideIndex + 1).padStart(2, "0")} /{" "}
                  {String(results.length).padStart(2, "0")}
                </span>
                <h2
                  className="text-[16px] sm:text-2xl font-black text-white leading-snug break-keep"
                  style={{ textShadow: "0 2px 12px rgba(0,0,0,0.35)" }}
                >
                  {currentResult.question.text}
                </h2>
              </div>
            </div>

            <PodiumView
              key={currentResult.question.id}
              result={currentResult}
              revealStage={isBoardSlide ? 3 : revealStage}
              large={true}
            />
          </motion.div>
        ) : null}
      </main>

      {/* Fixed Bottom MC Control Dock (Awards mode only) */}
      {stageMode === "awards" && slideIndex >= 0 && (
        <footer className="pb-safe fixed bottom-0 left-0 right-0 z-20 px-4 sm:px-6 py-3 border-t border-white/10 bg-black/85 backdrop-blur-xl">
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="px-4 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-sm font-bold text-white flex items-center gap-1.5 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              이전
            </button>

            <div className="flex items-center gap-2">
              {isFinalSlide && (
                <button
                  type="button"
                  onClick={() => {
                    setStageMode("manito");
                    scrollToTopClean();
                  }}
                  className="px-4 py-2.5 rounded-full bg-[#FFD600] text-black font-black text-xs sm:text-sm hover:brightness-110 active:scale-95 transition-all flex items-center gap-1.5"
                >
                  <Gift className="w-4 h-4" />
                  마니또 공개 →
                </button>
              )}

              <button
                type="button"
                onClick={handleAdvance}
                className="px-6 sm:px-8 py-2.5 rounded-full bg-[#1EC8FF] text-black font-black text-sm sm:text-base hover:brightness-110 active:scale-95 transition-all shadow-[0_8px_28px_rgba(30,200,255,0.4)] flex items-center gap-1.5"
              >
                {revealButtonLabel()}
                {!isFinalSlide && (isBoardSlide || revealStage >= 3) && (
                  <ChevronRight className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
