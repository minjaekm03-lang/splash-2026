"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lock,
  PartyPopper,
  Sparkles,
  Trophy,
} from "lucide-react";
import { PodiumView } from "@/components/PodiumView";
import { getPalette } from "@/lib/constants";
import type { QuestionResult } from "@/lib/types";

export default function PresentPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  const [results, setResults] = useState<QuestionResult[]>([]);
  // slideIndex = -1 is Opening Cover, 0..results.length-1 are questions
  const [slideIndex, setSlideIndex] = useState(-1);
  // revealStage: 0 hidden -> 1 (3rd) -> 2 (2nd) -> 3 (1st + confetti + 4th~end + all reasons!)
  const [revealStage, setRevealStage] = useState(0);

  useEffect(() => {
    fetch("/api/results", { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 401) {
          router.replace("/");
          return;
        }
        const data = await r.json();
        if (!data.revealed && !data.previewAsAdmin) {
          setLocked(true);
        } else {
          setResults(data.results || []);
        }
      })
      .finally(() => setLoading(false));
  }, [router]);

  const fireCelebration = useCallback(() => {
    confetti({
      particleCount: 95,
      spread: 80,
      origin: { y: 0.6 },
      colors: ["#FFD600", "#1ED760", "#00E5FF", "#FF2E93", "#FFFFFF"],
    });
    setTimeout(() => {
      confetti({
        particleCount: 55,
        angle: 60,
        spread: 60,
        origin: { x: 0.1, y: 0.65 },
        colors: ["#FFD600", "#1ED760", "#00E5FF"],
      });
      confetti({
        particleCount: 55,
        angle: 120,
        spread: 60,
        origin: { x: 0.9, y: 0.65 },
        colors: ["#FF2E93", "#FFD600", "#A855F7"],
      });
    }, 220);
  }, []);

  const currentResult = slideIndex >= 0 ? results[slideIndex] : null;
  const isFreeQuestion = currentResult?.question.question_type === "free";

  const handleAdvance = useCallback(() => {
    if (slideIndex === -1) {
      setSlideIndex(0);
      setRevealStage(0);
      return;
    }
    if (!currentResult) return;

    if (isFreeQuestion) {
      if (slideIndex < results.length - 1) {
        setSlideIndex((i) => i + 1);
        setRevealStage(0);
      } else {
        fireCelebration();
      }
      return;
    }

    // Smart step reveal: 3rd -> 2nd -> 1st (+ 4th~end + all reasons all at once!)
    const count = currentResult.rankings.length;
    if (revealStage < 3) {
      let nextStage = revealStage + 1;
      if (nextStage === 1 && count < 3) nextStage = count < 2 ? 3 : 2;
      if (nextStage === 2 && count < 2) nextStage = 3;
      setRevealStage(nextStage);
      if (nextStage === 3) {
        fireCelebration();
      }
      return;
    }

    if (slideIndex < results.length - 1) {
      setSlideIndex((i) => i + 1);
      setRevealStage(0);
      if (results[slideIndex + 1]?.question.question_type === "free") {
        setTimeout(() => fireCelebration(), 300);
      }
    }
  }, [
    slideIndex,
    currentResult,
    isFreeQuestion,
    revealStage,
    results,
    fireCelebration,
  ]);

  const handleBack = useCallback(() => {
    if (slideIndex <= -1) return;
    if (slideIndex === 0) {
      setSlideIndex(-1);
      setRevealStage(0);
      return;
    }
    setSlideIndex((i) => i - 1);
    setRevealStage(3);
  }, [slideIndex]);

  useEffect(() => {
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
  }, [handleAdvance, handleBack]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090C] flex items-center justify-center">
        <div className="w-10 h-10 rounded-full border-2 border-[#FFD600] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (locked) {
    return (
      <div className="min-h-screen bg-[#09090C] flex flex-col items-center justify-center px-4 text-center space-y-5">
        <div className="w-16 h-16 rounded-3xl bg-[#FFD600]/15 border border-[#FFD600]/40 flex items-center justify-center">
          <Lock className="w-7 h-7 text-[#FFD600]" />
        </div>
        <h1 className="text-2xl font-black text-white">
          송년회 당일 공개 전입니다!
        </h1>
        <p className="text-sm text-zinc-400">
          관리자(김민재)가 결과 공개를 활성화하면 발표 화면을 볼 수 있어요.
        </p>
        <Link
          href="/home"
          className="px-6 py-3 rounded-full bg-[#1ED760] text-black font-black text-sm"
        >
          라운지로 돌아가기
        </Link>
      </div>
    );
  }

  const activePalette = currentResult
    ? getPalette(currentResult.question.theme_index)
    : getPalette(0);

  const revealButtonLabel = () => {
    if (!currentResult) return "시상식 시작하기";
    if (isFreeQuestion) {
      return slideIndex < results.length - 1
        ? "다음 질문으로"
        : "피날레 폭죽 터뜨리기 🎉";
    }
    const count = currentResult.rankings.length;
    if (revealStage === 0) {
      if (count >= 3) return "🥉 3위 (동메달) 공개!";
      if (count === 2) return "🥈 2위 (은메달) 공개!";
      return "🥇 1위 (금메달) 공개!";
    }
    if (revealStage === 1) return "🥈 2위 (은메달) 공개!";
    if (revealStage === 2) return "🥇 1위 (금메달) 대공개!";
    return slideIndex < results.length - 1 ? "다음 질문으로" : "마지막 질문입니다";
  };

  return (
    <div className="relative min-h-screen bg-[#09090D] noise-overlay text-white flex flex-col overflow-x-hidden">
      {/* Dynamic Ambient Stage Lights */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute -top-36 left-1/2 -translate-x-1/2 w-[700px] h-[420px] rounded-full blur-[150px] transition-colors duration-700 opacity-30"
          style={{ backgroundColor: activePalette.accent }}
        />
        <div className="absolute bottom-0 right-0 w-96 h-96 rounded-full bg-[#FF2E93]/15 blur-[140px]" />
      </div>

      {/* ================= TOP STAGE BAR ================= */}
      <header className="relative z-20 px-4 sm:px-8 h-16 flex items-center justify-between border-b border-white/10 bg-black/40 backdrop-blur-xl">
        <Link
          href="/home"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-zinc-300 hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          나가기
        </Link>

        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 text-[#FFD600]" />
          <span className="font-poster text-sm sm:text-base font-extrabold tracking-tight">
            2026 SPLASH
          </span>
        </div>

        <div className="text-xs font-display font-bold text-zinc-400">
          {slideIndex === -1
            ? "시작"
            : `${String(slideIndex + 1).padStart(2, "0")} / ${String(
                results.length
              ).padStart(2, "0")}`}
        </div>
      </header>

      {/* Story Progress Bar */}
      {slideIndex >= 0 && (
        <div className="relative z-20 px-4 sm:px-8 pt-3 flex gap-1.5 max-w-5xl w-full mx-auto">
          {results.map((r, idx) => (
            <button
              key={r.question.id}
              type="button"
              onClick={() => {
                setSlideIndex(idx);
                setRevealStage(0);
              }}
              className={`h-1.5 flex-1 rounded-full transition-all ${
                idx === slideIndex
                  ? "bg-white shadow-[0_0_12px_white]"
                  : idx < slideIndex
                  ? "bg-[#1ED760]"
                  : "bg-white/15 hover:bg-white/30"
              }`}
            />
          ))}
        </div>
      )}

      {/* ================= MAIN STAGE CANVAS ================= */}
      <main className="relative z-10 flex-1 flex flex-col justify-center max-w-5xl w-full mx-auto px-4 sm:px-8 py-6">
        <AnimatePresence mode="wait">
          {slideIndex === -1 ? (
            /* ---------- OPENING COVER SLIDE ---------- */
            <motion.div
              key="intro"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, y: -24 }}
              className="text-center space-y-8 py-12"
            >
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.07] border border-white/15 text-xs sm:text-sm font-extrabold text-[#1ED760]">
                <Sparkles className="w-4 h-4" />
                2026 수영모임 송년회 · 15명
              </div>

              <div className="space-y-3">
                <h1 className="font-poster text-6xl sm:text-8xl font-extrabold leading-[0.9] tracking-tight">
                  <span className="block text-white">2026</span>
                  <span className="block bg-gradient-to-r from-[#1ED760] via-[#00E5FF] to-[#FFD600] bg-clip-text text-transparent">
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
                  className="px-10 py-5 rounded-full bg-[#1ED760] text-black font-black text-lg sm:text-xl hover:brightness-110 active:scale-95 transition-all shadow-[0_14px_45px_rgba(30,215,96,0.45)] flex items-center gap-2"
                >
                  <PartyPopper className="w-6 h-6" />
                  시상식 시작하기
                </button>
                <p className="text-xs text-zinc-500">
                  팁: 키보드 스페이스바 또는 방향키(← / →)로 편하게 넘길 수 있어요!
                </p>
              </div>
            </motion.div>
          ) : currentResult ? (
            /* ---------- QUESTION PODIUM / FINALE SLIDE ---------- */
            <motion.div
              key={currentResult.question.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              {/* Question Billboard (clean, no English cringe tags) */}
              <div
                className={`rounded-[32px] bg-gradient-to-br ${activePalette.gradient} p-6 sm:p-8 border border-white/20 shadow-2xl text-center`}
                style={{ boxShadow: `0 20px 60px -15px ${activePalette.glow}` }}
              >
                <span className="inline-block font-display text-xs sm:text-sm font-black tracking-wider px-3.5 py-1 rounded-full bg-black/35 text-white mb-3">
                  질문 {String(slideIndex + 1).padStart(2, "0")} /{" "}
                  {String(results.length).padStart(2, "0")}
                </span>
                <h2 className="text-2xl sm:text-4xl font-black text-white leading-tight drop-shadow-[0_3px_14px_rgba(0,0,0,0.3)]">
                  {currentResult.question.text}
                </h2>
              </div>

              {/* Podium + 4th~End + All Reasons automatically displayed together */}
              <PodiumView
                result={currentResult}
                revealStage={isFreeQuestion ? 3 : revealStage}
                large={true}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </main>

      {/* ================= BOTTOM MC CONTROL DOCK ================= */}
      {slideIndex >= 0 && (
        <footer className="sticky bottom-0 z-20 px-4 sm:px-8 py-4 border-t border-white/10 bg-black/75 backdrop-blur-xl">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="px-4 py-3 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-sm font-bold text-white flex items-center gap-1.5 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              이전
            </button>

            <div className="flex items-center gap-2.5">
              {!isFreeQuestion && revealStage < 3 && (
                <button
                  type="button"
                  onClick={() => {
                    setRevealStage(3);
                    fireCelebration();
                  }}
                  className="hidden sm:inline-flex px-4 py-3 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs font-extrabold text-zinc-200 items-center gap-1.5"
                >
                  <Eye className="w-4 h-4" />
                  전체 바로 공개
                </button>
              )}

              <button
                type="button"
                onClick={handleAdvance}
                className="px-6 sm:px-8 py-3.5 rounded-full bg-[#1ED760] text-black font-black text-sm sm:text-base hover:brightness-110 active:scale-95 transition-all shadow-[0_8px_28px_rgba(30,215,96,0.4)] flex items-center gap-1.5"
              >
                {revealButtonLabel()}
                {revealStage >= 3 && slideIndex < results.length - 1 && (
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
