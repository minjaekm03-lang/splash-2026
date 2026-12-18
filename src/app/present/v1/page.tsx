"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Crown,
  Lock,
  Maximize2,
  Minimize2,
  Monitor,
  PartyPopper,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { ALLOWED_MEMBERS, getPalette } from "@/lib/constants";
import { computeOverallStandings, type OverallStanding } from "@/lib/overallStandings";
import {
  STEP_SHORT_LABEL,
  getNextActionLabel,
  getRevealedPlacesForStep,
  getStepsForSlide,
  shuffleFreeMessages,
  type StepSpec,
} from "@/lib/presentFlow";
import type { CastingCard, QuestionResult, RankedCandidate } from "@/lib/types";

const MEDAL_EMOJI: Record<1 | 2 | 3, string> = {
  1: "🥇",
  2: "🥈",
  3: "🥉",
};

const PLACE_THEME: Record<
  1 | 2 | 3,
  {
    label: string;
    koLabel: string;
    medal: string;
    accent: string;
    accentSoft: string;
    gradient: string;
    border: string;
    glow: string;
    popupBg: string;
    popupBorder: string;
    blockHeight: string;
    delay: number;
  }
> = {
  1: {
    label: "1ST PLACE",
    koLabel: "1위",
    medal: "🥇",
    accent: "#FFD600",
    accentSoft: "#FFF099",
    gradient: "from-[#FFE875] via-[#FFD600] to-[#F59E0B]",
    border: "border-[#FFE875]/80",
    glow: "shadow-[0_0_80px_rgba(255,214,0,0.45)]",
    popupBg: "from-[#221D0E]/98 via-[#14131B]/98 to-[#0D0E14]/98",
    popupBorder: "border-[#FFD600]/55",
    blockHeight: "h-[36vh] min-h-[190px] max-h-[340px]",
    delay: 1.05,
  },
  2: {
    label: "2ND PLACE",
    koLabel: "2위",
    medal: "🥈",
    accent: "#1EC8FF",
    accentSoft: "#8AE6FF",
    gradient: "from-[#E4ECFF] via-[#B9C8E4] to-[#7487AD]",
    border: "border-white/50",
    glow: "shadow-[0_0_56px_rgba(185,200,228,0.32)]",
    popupBg: "from-[#0E1B26]/98 via-[#12141E]/98 to-[#0C0D14]/98",
    popupBorder: "border-[#1EC8FF]/50",
    blockHeight: "h-[27vh] min-h-[140px] max-h-[255px]",
    delay: 0.55,
  },
  3: {
    label: "3RD PLACE",
    koLabel: "3위",
    medal: "🥉",
    accent: "#FB923C",
    accentSoft: "#FED7AA",
    gradient: "from-[#FDBA74] via-[#EA8C44] to-[#9A4E1A]",
    border: "border-[#FDBA74]/60",
    glow: "shadow-[0_0_48px_rgba(234,140,68,0.32)]",
    popupBg: "from-[#24160E]/98 via-[#14131B]/98 to-[#0D0D14]/98",
    popupBorder: "border-[#FB923C]/50",
    blockHeight: "h-[21vh] min-h-[110px] max-h-[200px]",
    delay: 0.12,
  },
};

const FINALE_ACCENTS = [
  { color: "#1EC8FF", glow: "rgba(30, 200, 255, 0.22)" },
  { color: "#2B8CFF", glow: "rgba(43, 140, 255, 0.22)" },
  { color: "#FFD600", glow: "rgba(255, 214, 0, 0.18)" },
  { color: "#00E5FF", glow: "rgba(0, 229, 255, 0.2)" },
] as const;

function safeImageUrl(url: string): string {
  const value = (url || "").trim();
  if (!value) return "";
  if (value.startsWith("/")) return value;
  if (/^https?:\/\//i.test(value)) return value;
  return "";
}

function getReasonGridLayout(count: number) {
  if (count <= 1) {
    return {
      grid: "grid-cols-1 max-w-5xl mx-auto",
      text: "text-3xl lg:text-4xl xl:text-5xl leading-[1.45]",
      pad: "px-9 py-8",
    };
  }
  if (count === 2) {
    return {
      grid: "grid-cols-1 lg:grid-cols-2",
      text: "text-2xl lg:text-3xl xl:text-4xl leading-[1.42]",
      pad: "px-8 py-7",
    };
  }
  if (count <= 4) {
    return {
      grid: "grid-cols-2",
      text: "text-xl lg:text-2xl xl:text-3xl leading-[1.42]",
      pad: "px-7 py-6",
    };
  }
  if (count <= 6) {
    return {
      grid: "grid-cols-2 xl:grid-cols-3",
      text: "text-lg lg:text-xl xl:text-2xl leading-[1.4]",
      pad: "px-6 py-5",
    };
  }
  if (count <= 9) {
    return {
      grid: "grid-cols-3",
      text: "text-base lg:text-lg xl:text-2xl leading-[1.38]",
      pad: "px-5 py-4",
    };
  }
  return {
    grid: "grid-cols-3 xl:grid-cols-4",
    text: "text-base lg:text-lg xl:text-xl leading-[1.35]",
    pad: "px-4 py-3.5",
  };
}

function getOthersGridLayout(count: number) {
  if (count <= 2) {
    return {
      grid: "grid-cols-1 lg:grid-cols-2",
      name: "text-3xl xl:text-4xl",
      reason: "text-xl xl:text-2xl leading-[1.45]",
    };
  }
  if (count <= 4) {
    return {
      grid: "grid-cols-2",
      name: "text-2xl xl:text-3xl",
      reason: "text-lg xl:text-2xl leading-[1.42]",
    };
  }
  if (count <= 6) {
    return {
      grid: "grid-cols-2 lg:grid-cols-3",
      name: "text-2xl xl:text-3xl",
      reason: "text-base lg:text-lg xl:text-xl leading-[1.4]",
    };
  }
  return {
    grid: "grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
    name: "text-xl xl:text-2xl",
    reason: "text-sm lg:text-base xl:text-lg leading-[1.38]",
  };
}

function WidescreenPodiumColumn({
  place,
  names,
  primaryMetric,
  secondaryMetric,
  revealed,
  revealedCount = 99,
  animateRise,
}: {
  place: 1 | 2 | 3;
  names: string[];
  primaryMetric: string;
  secondaryMetric?: string;
  revealed: boolean;
  revealedCount?: number;
  animateRise: boolean;
}) {
  const t = PLACE_THEME[place];
  const hasMembers = names.length > 0;
  const visibleNames = revealed ? names.slice(0, revealedCount) : [];
  const remainingHidden = revealed
    ? Math.max(0, names.length - visibleNames.length)
    : 0;
  const showWinner = revealed && hasMembers && visibleNames.length > 0;
  const isTied = names.length > 1;

  const nameSize =
    names.length >= 3
      ? "text-2xl lg:text-3xl xl:text-4xl"
      : names.length === 2
      ? place === 1
        ? "text-3xl lg:text-4xl xl:text-5xl"
        : "text-2xl lg:text-3xl xl:text-4xl"
      : place === 1
      ? "text-5xl lg:text-6xl xl:text-7xl"
      : "text-4xl lg:text-5xl xl:text-6xl";

  return (
    <div className="flex flex-col items-center justify-end min-w-0 w-full h-full">
      {showWinner ? (
        <motion.div
          key={`col-${place}-revealed`}
          initial={
            animateRise
              ? { opacity: 0, y: 80, scale: 0.88 }
              : { opacity: 1, y: 0, scale: 1 }
          }
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={
            animateRise
              ? {
                  type: "spring",
                  stiffness: place === 1 ? 155 : 185,
                  damping: place === 1 ? 15 : 18,
                }
              : { duration: 0 }
          }
          className="w-full flex flex-col items-center"
        >
          {/* Winner Name & Crown */}
          <div className="mb-4 text-center w-full px-2">
            {place === 1 && (
              <motion.div
                initial={
                  animateRise
                    ? { rotate: -24, scale: 0, opacity: 0 }
                    : { rotate: 0, scale: 1, opacity: 1 }
                }
                animate={{ rotate: 0, scale: 1, opacity: 1 }}
                transition={
                  animateRise
                    ? { delay: 0.14, type: "spring", stiffness: 240 }
                    : { duration: 0 }
                }
                className="flex justify-center mb-2.5"
              >
                <span className="inline-flex items-center justify-center w-14 h-14 xl:w-16 xl:h-16 rounded-full bg-[#FFD600]/20 border-2 border-[#FFD600]/65 shadow-[0_0_40px_rgba(255,214,0,0.6)]">
                  <Crown className="w-8 h-8 xl:w-9 xl:h-9 text-[#FFD600] fill-[#FFD600]/45" />
                </span>
              </motion.div>
            )}

            {isTied && (
              <div className="mb-2">
                <span
                  className="inline-block px-3.5 py-1 rounded-full text-sm xl:text-base font-black tracking-tight"
                  style={{
                    backgroundColor: `${t.accent}24`,
                    color: t.accent,
                    border: `1.5px solid ${t.accent}60`,
                  }}
                >
                  공동 {place}위 · {names.length}명
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
              {visibleNames.map((name) => (
                <motion.span
                  key={name}
                  initial={{ opacity: 0, scale: 0.72, y: 14 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ type: "spring", stiffness: 250, damping: 18 }}
                  className={`font-black tracking-tight text-white whitespace-nowrap leading-[1.08] ${nameSize}`}
                  style={
                    place === 1
                      ? { textShadow: "0 4px 28px rgba(255,214,0,0.45)" }
                      : undefined
                  }
                >
                  {name}
                </motion.span>
              ))}
              {Array.from({ length: remainingHidden }).map((_, hIdx) => (
                <span
                  key={`v1-pending-${hIdx}`}
                  className="inline-flex items-center justify-center px-4 py-1.5 rounded-2xl bg-white/[0.08] border border-white/20 font-display text-2xl xl:text-3xl font-black text-zinc-300 animate-pulse"
                >
                  ?
                </span>
              ))}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2.5">
              <span
                className={`font-black tabular-nums ${
                  place === 1
                    ? "text-2xl xl:text-3xl"
                    : "text-xl xl:text-2xl"
                }`}
                style={{ color: t.accent }}
              >
                {primaryMetric}
              </span>
              {secondaryMetric && (
                <span className="text-lg xl:text-xl font-bold text-zinc-400 tabular-nums">
                  {secondaryMetric}
                </span>
              )}
            </div>
          </div>

          {/* Giant Metallic Pedestal */}
          <div
            className={`relative w-full ${t.blockHeight} rounded-t-[30px] xl:rounded-t-[36px] bg-gradient-to-b ${t.gradient} border-t-2 border-x ${t.border} ${t.glow} flex flex-col items-center justify-center overflow-hidden`}
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/40 to-transparent" />
            <span
              className={`relative z-10 font-poster leading-none font-extrabold text-black/80 ${
                place === 1
                  ? "text-7xl xl:text-8xl"
                  : "text-6xl xl:text-7xl"
              }`}
            >
              {place}
            </span>
            <span className="relative z-10 mt-2 font-display text-sm xl:text-base font-black tracking-[0.24em] uppercase text-black/60">
              {t.label}
            </span>
          </div>
        </motion.div>
      ) : (
        <div
          key={`col-${place}-hidden`}
          className={`w-full flex flex-col items-center ${
            revealed && !hasMembers ? "opacity-35" : "opacity-80"
          }`}
        >
          <div className="mb-4 text-center">
            <span className="inline-flex items-center justify-center w-14 h-14 xl:w-16 xl:h-16 rounded-full bg-white/[0.06] border border-white/15 font-display text-2xl xl:text-3xl font-black text-zinc-400">
              {revealed ? "—" : "?"}
            </span>
          </div>
          <div
            className={`w-full ${t.blockHeight} rounded-t-[30px] xl:rounded-t-[36px] bg-gradient-to-b from-white/[0.07] to-white/[0.02] border-t border-x border-white/12 flex flex-col items-center justify-center`}
          >
            <span className="font-poster text-5xl xl:text-6xl font-extrabold text-white/18">
              {place}
            </span>
            <span className="mt-2 font-display text-xs xl:text-sm font-black tracking-[0.22em] uppercase text-white/25">
              {t.label}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function ReasonPopupModal({
  place,
  candidates,
  revealedCount = 99,
  questionText,
}: {
  place: 1 | 2 | 3;
  candidates: RankedCandidate[];
  revealedCount?: number;
  questionText: string;
}) {
  const t = PLACE_THEME[place];
  const isTied = candidates.length > 1;
  const visibleCandidates = candidates.slice(0, revealedCount);
  const remainingCount = Math.max(0, candidates.length - visibleCandidates.length);
  const first = candidates[0];

  const items = useMemo(() => {
    const out: { name: string; reason: string }[] = [];
    for (const c of visibleCandidates) {
      for (const r of c.reasons) {
        const cleaned = r.trim();
        if (cleaned) out.push({ name: c.name, reason: cleaned });
      }
    }
    return out;
  }, [visibleCandidates]);

  const scrollBoxRef = useRef<HTMLDivElement | null>(null);
  const latestSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isTied || visibleCandidates.length <= 1) return;
    const timer = setTimeout(() => {
      const box = scrollBoxRef.current;
      const target = latestSectionRef.current;
      if (!box || !target) return;
      const boxRect = box.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const nextTop = box.scrollTop + (targetRect.top - boxRect.top) - 16;
      box.scrollTo({ top: Math.max(0, nextTop), behavior: "smooth" });
    }, 80);
    return () => clearTimeout(timer);
  }, [isTied, visibleCandidates.length]);

  const layout = getReasonGridLayout(items.length);

  return (
    <motion.div
      key={`popup-rank-${place}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/78 backdrop-blur-md px-6 xl:px-12 pt-14 pb-20"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.88, y: 36 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 240, damping: 22 }}
        className={`relative w-full max-w-[1480px] max-h-full flex flex-col overflow-hidden rounded-[36px] bg-gradient-to-b ${t.popupBg} border-2 ${t.popupBorder} shadow-[0_32px_120px_rgba(0,0,0,0.85)]`}
      >
        {/* Top Accent Beam */}
        <div
          className="pointer-events-none absolute top-0 inset-x-0 h-[3px]"
          style={{
            background: `linear-gradient(90deg, transparent, ${t.accent}, transparent)`,
          }}
        />
        <div
          className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[560px] h-[220px] rounded-full blur-[110px] opacity-25"
          style={{ backgroundColor: t.accent }}
        />

        {/* Popup Header */}
        <div className="relative z-10 shrink-0 px-8 xl:px-12 pt-7 pb-5 border-b border-white/[0.1] flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-base xl:text-lg font-black text-black"
                style={{ backgroundColor: t.accent }}
              >
                <span>{t.medal}</span>
                <span>{isTied ? `공동 ${place}위` : t.koLabel}</span>
              </span>
              <span className="text-base xl:text-lg font-bold text-zinc-400 truncate max-w-[60vw]">
                {questionText}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-4 pt-1">
              <h3 className="text-4xl lg:text-5xl xl:text-6xl font-black text-white tracking-tight">
                {candidates.map((c) => c.name).join(" · ")}
              </h3>
              {first && (
                <span
                  className="text-2xl xl:text-3xl font-black tabular-nums"
                  style={{ color: t.accent }}
                >
                  {first.count}표 ({first.percentage}%)
                </span>
              )}
            </div>
          </div>

          <div className="shrink-0 text-right">
            <span className="inline-flex items-center px-4 py-2 rounded-2xl bg-white/[0.06] border border-white/12 text-base xl:text-lg font-extrabold text-zinc-200 tabular-nums">
              선정 이유 {items.length}건
            </span>
          </div>
        </div>

        {/* Popup Body — Single winner uses wide grid; tied winners are revealed sequentially with auto-scroll */}
        <div
          ref={scrollBoxRef}
          className="relative z-10 flex-1 overflow-y-auto px-8 xl:px-12 py-7"
        >
          {items.length === 0 ? (
            <div className="h-full min-h-[240px] flex items-center justify-center text-2xl xl:text-3xl font-bold text-zinc-400">
              작성된 이유가 없습니다 🫧
            </div>
          ) : isTied ? (
            <div
              className={`grid gap-6 ${
                candidates.length === 2
                  ? "grid-cols-1 lg:grid-cols-2"
                  : candidates.length === 3
                  ? "grid-cols-1 lg:grid-cols-3"
                  : "grid-cols-1 lg:grid-cols-2 xl:grid-cols-3"
              }`}
            >
              {visibleCandidates.map((cand, cIdx) => {
                const isLatest = cIdx === visibleCandidates.length - 1;
                const memberAccent = getPalette(cand.card_theme).accent;
                const candReasons = cand.reasons
                  .map((r) => r.trim())
                  .filter(Boolean);
                return (
                  <motion.section
                    key={cand.name}
                    ref={isLatest ? latestSectionRef : undefined}
                    initial={{ opacity: 0, y: 20, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: "spring", stiffness: 240, damping: 22 }}
                    className="rounded-[28px] bg-white/[0.045] border-2 p-6 space-y-4 flex flex-col"
                    style={{ borderColor: `${memberAccent}55` }}
                  >
                    <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.1]">
                      <div className="flex items-center gap-3">
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: memberAccent,
                            boxShadow: `0 0 14px ${memberAccent}`,
                          }}
                        />
                        <h4 className="text-3xl xl:text-4xl font-black text-white">
                          {cand.name}
                        </h4>
                      </div>
                      <span
                        className="px-3.5 py-1 rounded-full text-sm xl:text-base font-black tabular-nums"
                        style={{
                          backgroundColor: `${memberAccent}22`,
                          color: memberAccent,
                        }}
                      >
                        이유 {candReasons.length}건
                      </span>
                    </div>

                    <div className="space-y-3 flex-1">
                      {candReasons.length === 0 ? (
                        <p className="text-lg font-semibold text-zinc-500 py-4">
                          작성된 이유가 없습니다
                        </p>
                      ) : (
                        candReasons.map((reason, rIdx) => (
                          <div
                            key={`${cand.name}-${rIdx}`}
                            className="relative overflow-hidden rounded-2xl bg-black/35 border border-white/[0.09] px-5 py-4"
                          >
                            <div
                              className="pointer-events-none absolute top-0 left-0 bottom-0 w-1.5"
                              style={{ backgroundColor: memberAccent }}
                            />
                            <p className="pl-2 text-lg lg:text-xl xl:text-2xl font-bold text-white leading-[1.45] whitespace-pre-wrap break-keep">
                              “{reason}”
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.section>
                );
              })}
            </div>
          ) : (
            <div className={`grid ${layout.grid} gap-5`}>
              {items.map((item, idx) => (
                <motion.div
                  key={`${item.name}-${idx}`}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: Math.min(idx * 0.05, 0.35),
                    duration: 0.28,
                    ease: "easeOut",
                  }}
                  className={`relative overflow-hidden rounded-[26px] bg-white/[0.055] border border-white/[0.12] ${layout.pad} flex flex-col justify-between gap-3 shadow-[0_12px_36px_rgba(0,0,0,0.4)]`}
                >
                  <div
                    className="pointer-events-none absolute top-0 left-0 bottom-0 w-1.5"
                    style={{ backgroundColor: t.accent }}
                  />
                  <p
                    className={`pl-2 font-bold text-white whitespace-pre-wrap break-keep ${layout.text}`}
                  >
                    “{item.reason}”
                  </p>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function PresentLaptopV1Page() {
  const [isDemo, setIsDemo] = useState(false);
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [authError, setAuthError] = useState("");

  const [results, setResults] = useState<QuestionResult[]>([]);
  const [standingsSummaries, setStandingsSummaries] = useState<
    Record<string, string>
  >({});

  // slideIndex: -1 = Opening Cover, 0..results.length-1 = Q1..Q12, results.length = FINAL
  const [slideIndex, setSlideIndex] = useState(-1);
  const [stepIndex, setStepIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoomedCasting, setZoomedCasting] = useState<CastingCard | null>(null);

  const confettiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const demo =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("demo") === "1";
    setIsDemo(demo);
    fetch(`/api/present/v1${demo ? "?demo=1" : ""}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.authorized) {
          setResults(data.results || []);
          setStandingsSummaries(data.standingsSummaries || {});
          setAuthorized(true);
        } else {
          setAuthError(
            data?.error || "김민재 전용 노트북 발표 화면입니다."
          );
          setAuthorized(false);
        }
      })
      .catch(() => {
        setAuthError("발표 데이터를 불러오지 못했습니다.");
        setAuthorized(false);
      })
      .finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const fireCelebration = useCallback((grand = false) => {
    confetti({
      particleCount: grand ? 150 : 100,
      spread: grand ? 105 : 85,
      origin: { y: 0.52 },
      colors: ["#FFD600", "#1EC8FF", "#00E5FF", "#FF2E93", "#FFFFFF"],
    });
    setTimeout(() => {
      confetti({
        particleCount: grand ? 90 : 60,
        angle: 60,
        spread: 65,
        origin: { x: 0.08, y: 0.6 },
        colors: ["#FFD600", "#1EC8FF", "#FFFFFF"],
      });
      confetti({
        particleCount: grand ? 90 : 60,
        angle: 120,
        spread: 65,
        origin: { x: 0.92, y: 0.6 },
        colors: ["#FF2E93", "#FFD600", "#00E5FF"],
      });
    }, 240);
  }, []);

  const steps = useMemo(
    () => getStepsForSlide(slideIndex, results),
    [slideIndex, results]
  );
  const activeStep: StepSpec | null = steps[stepIndex] ?? null;

  const isFinalSlide = results.length > 0 && slideIndex === results.length;
  const currentResult =
    slideIndex >= 0 && slideIndex < results.length ? results[slideIndex] : null;

  const overallSummary = useMemo(
    () => computeOverallStandings(results),
    [results]
  );

  // Fire confetti right when 1st place is revealed!
  useEffect(() => {
    if (confettiTimerRef.current) {
      clearTimeout(confettiTimerRef.current);
      confettiTimerRef.current = null;
    }
    if (!authorized || !activeStep) return;
    if (
      activeStep.kind === "podium-1" ||
      activeStep.kind === "final-podium-1"
    ) {
      const isGrand = activeStep.kind === "final-podium-1";
      confettiTimerRef.current = setTimeout(() => {
        fireCelebration(isGrand);
      }, 180);
    }
    return () => {
      if (confettiTimerRef.current) {
        clearTimeout(confettiTimerRef.current);
        confettiTimerRef.current = null;
      }
    };
  }, [authorized, slideIndex, activeStep?.kind, activeStep?.revealCount, fireCelebration]);

  const jumpToSlide = useCallback((targetSlide: number, targetStep = 0) => {
    setZoomedCasting(null);
    setSlideIndex(targetSlide);
    setStepIndex(targetStep);
  }, []);

  const handleNext = useCallback(() => {
    if (!authorized) return;
    if (zoomedCasting) {
      setZoomedCasting(null);
      return;
    }
    if (slideIndex === -1) {
      if (results.length > 0) {
        setSlideIndex(0);
        setStepIndex(0);
      }
      return;
    }
    if (stepIndex < steps.length - 1) {
      setStepIndex((s) => s + 1);
      return;
    }
    if (slideIndex < results.length) {
      setSlideIndex((i) => i + 1);
      setStepIndex(0);
      return;
    }
    // Already at the very end -> trigger grand confetti!
    fireCelebration(true);
  }, [authorized, zoomedCasting, slideIndex, stepIndex, steps.length, results.length, fireCelebration]);

  const handlePrev = useCallback(() => {
    if (!authorized) return;
    if (zoomedCasting) {
      setZoomedCasting(null);
      return;
    }
    if (slideIndex <= -1) return;
    if (stepIndex > 0) {
      setStepIndex((s) => s - 1);
      return;
    }
    if (slideIndex === 0) {
      setSlideIndex(-1);
      setStepIndex(0);
      return;
    }
    const prevSlide = slideIndex - 1;
    const prevSteps = getStepsForSlide(prevSlide, results);
    setSlideIndex(prevSlide);
    setStepIndex(Math.max(0, prevSteps.length - 1));
  }, [authorized, zoomedCasting, slideIndex, stepIndex, results]);

  // Laptop Keyboard Controls: Space / Enter / ArrowRight = Next, ArrowLeft / Backspace = Prev, F = Fullscreen, Esc = close zoom
  useEffect(() => {
    if (!authorized) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === "ArrowRight" || e.key === " " || e.key === "Enter") {
        e.preventDefault();
        handleNext();
      } else if (e.key === "ArrowLeft" || e.key === "Backspace") {
        e.preventDefault();
        handlePrev();
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === "Escape" && zoomedCasting) {
        e.preventDefault();
        setZoomedCasting(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [authorized, handleNext, handlePrev, toggleFullscreen, zoomedCasting]);

  if (checking) {
    return (
      <div className="h-[100dvh] w-screen bg-[#08090E] flex items-center justify-center">
        <div className="w-12 h-12 rounded-full border-2 border-[#1EC8FF] border-t-transparent animate-spin" />
      </div>
    );
  }

  // Strictly locked to 김민재 only
  if (!authorized) {
    return (
      <main className="h-[100dvh] w-screen bg-[#08090E] text-white flex items-center justify-center px-6">
        <div className="max-w-md w-full rounded-[32px] bg-[#13141E] border border-white/12 p-8 text-center space-y-5 shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#FFD600]/15 border border-[#FFD600]/40 flex items-center justify-center">
            <Lock className="w-8 h-8 text-[#FFD600]" />
          </div>
          <div className="space-y-2">
            <p className="font-display text-xs font-black tracking-[0.2em] uppercase text-[#FFD600]">
              ADMIN ONLY · PRESENTER V1
            </p>
            <h1 className="text-2xl font-black text-white">접근 권한이 없어요</h1>
            <p className="text-sm text-zinc-400 leading-relaxed break-keep">
              {authError || "이 노트북 전체화면 발표 모드는 김민재 계정에서만 열 수 있습니다."}
            </p>
          </div>
          <Link
            href="/home"
            className="inline-flex items-center justify-center gap-2 w-full h-12 rounded-full bg-[#1EC8FF] text-black font-black text-sm hover:brightness-110 transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            홈으로 돌아가기
          </Link>
        </div>
      </main>
    );
  }

  const activePalette = currentResult
    ? getPalette(currentResult.question.theme_index)
    : getPalette(0);
  const ambientColor = isFinalSlide ? "#FFD600" : activePalette.accent;

  const firstGroup = currentResult
    ? currentResult.rankings.filter((r) => r.rank === 1)
    : [];
  const secondGroup = currentResult
    ? currentResult.rankings.filter((r) => r.rank === 2)
    : [];
  const thirdGroup = currentResult
    ? currentResult.rankings.filter((r) => r.rank === 3)
    : [];
  const restCandidates = currentResult
    ? currentResult.rankings.filter((r) => r.rank > 3)
    : [];

  const finalFirst = overallSummary.standings.filter((s) => s.rank === 1);
  const finalSecond = overallSummary.standings.filter((s) => s.rank === 2);
  const finalThird = overallSummary.standings.filter((s) => s.rank === 3);

  const nextLabel = getNextActionLabel(
    slideIndex,
    stepIndex,
    steps,
    results.length
  );

  const revealedPlaces = getRevealedPlacesForStep(activeStep);

  const showPodiumUnderPopup =
    activeStep?.kind === "podium-3" ||
    activeStep?.kind === "reason-3" ||
    activeStep?.kind === "podium-2" ||
    activeStep?.kind === "reason-2" ||
    activeStep?.kind === "podium-1" ||
    activeStep?.kind === "reason-1";

  const showFinalPodium =
    activeStep?.kind === "final-podium-3" ||
    activeStep?.kind === "final-podium-2" ||
    activeStep?.kind === "final-podium-1";

  const castingCards: CastingCard[] = currentResult?.castingCards ?? [];
  const freeMessages = currentResult
    ? shuffleFreeMessages(currentResult.freeResponses)
    : [];

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#07080D] noise-overlay text-white flex flex-col select-none">
      {/* Ambient Widescreen Stage Lighting */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute -top-48 left-1/2 -translate-x-1/2 w-[1100px] h-[540px] rounded-full blur-[180px] transition-colors duration-700 opacity-30"
          style={{ backgroundColor: ambientColor }}
        />
        <div className="absolute -bottom-40 -right-20 w-[640px] h-[480px] rounded-full bg-[#2B8CFF]/15 blur-[170px]" />
      </div>

      {/* ================= SLIM TOP BROADCAST HUD ================= */}
      <header className="relative z-40 shrink-0 h-13 px-5 xl:px-8 flex items-center justify-between gap-4 border-b border-white/[0.08] bg-black/55 backdrop-blur-xl">
        <div className="flex items-center gap-3 shrink-0">
          <Link
            href="/home"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.14] text-xs font-bold text-zinc-200 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            나가기
          </Link>
          <Link
            href="/present"
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-xs font-bold text-zinc-400 hover:text-white transition-colors"
          >
            기존 발표 화면
          </Link>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1EC8FF]/15 border border-[#1EC8FF]/35 font-display text-[11px] font-black tracking-[0.12em] text-[#7CEBFF]">
            <Monitor className="w-3 h-3" />
            {isDemo ? "LAPTOP V1 · 🧪 TEST" : "LAPTOP V1"}
          </span>
        </div>

        {/* Direct Slide Jump Strip (Q1..Q12 + FINAL) */}
        <div className="flex-1 max-w-2xl flex items-center gap-1.5">
          {results.map((r, idx) => {
            const active = idx === slideIndex;
            const passed = idx < slideIndex;
            return (
              <button
                key={r.question.id}
                type="button"
                title={`Q${idx + 1}. ${r.question.text}`}
                onClick={() => jumpToSlide(idx, 0)}
                className={`group relative h-2 flex-1 rounded-full transition-all cursor-pointer ${
                  active
                    ? "bg-white shadow-[0_0_14px_white]"
                    : passed
                    ? "bg-[#1EC8FF]"
                    : "bg-white/15 hover:bg-white/35"
                }`}
              />
            );
          })}
          {results.length > 0 && (
            <button
              type="button"
              title="종합 최종 순위 (FINAL)"
              onClick={() => jumpToSlide(results.length, 0)}
              className={`h-2 flex-[1.5] rounded-full transition-all cursor-pointer ${
                isFinalSlide
                  ? "bg-[#FFD600] shadow-[0_0_16px_rgba(255,214,0,0.9)]"
                  : "bg-[#FFD600]/30 hover:bg-[#FFD600]/65"
              }`}
            />
          )}
        </div>

        {/* Right: Step Pills (compact for many 1-by-1 steps) + Fullscreen Button */}
        <div className="flex items-center gap-2.5 shrink-0">
          {steps.length > 0 && steps.length <= 8 && (
            <div className="hidden lg:flex items-center gap-1 p-1 rounded-full bg-white/[0.05] border border-white/10">
              {steps.map((s, idx) => (
                <button
                  key={`${slideIndex}-${s.kind}-${idx}`}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-black transition-all cursor-pointer ${
                    idx === stepIndex
                      ? "bg-[#1EC8FF] text-black"
                      : idx < stepIndex
                      ? "text-zinc-200 hover:bg-white/10"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  {STEP_SHORT_LABEL[s.kind]}
                </button>
              ))}
            </div>
          )}
          {steps.length > 8 && activeStep && (
            <span className="hidden lg:inline-flex items-center px-3 py-1 rounded-full bg-[#1EC8FF]/18 border border-[#1EC8FF]/40 text-xs font-black text-[#7CEBFF] tabular-nums">
              {activeStep.label}
            </span>
          )}

          <span className="font-display text-xs font-black text-zinc-300 min-w-[56px] text-right tabular-nums">
            {slideIndex === -1 ? (
              "START"
            ) : isFinalSlide ? (
              <span className="text-[#FFD600]">FINAL</span>
            ) : (
              `Q${String(slideIndex + 1).padStart(2, "0")}/${String(
                results.length
              ).padStart(2, "0")}`
            )}
          </span>

          <button
            type="button"
            onClick={toggleFullscreen}
            title="전체화면 전환 (단축키 F)"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-xs font-black text-white transition-all cursor-pointer"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">창 모드</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">전체화면</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* ================= MAIN FULL-BLEED WIDESCREEN STAGE ================= */}
      <main className="relative z-10 flex-1 min-h-0 w-full flex flex-col overflow-hidden">
        {/* ---------- 0. OPENING COVER ---------- */}
        {slideIndex === -1 && (
          <motion.div
            key="v1-opening"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="flex-1 flex flex-col items-center justify-center px-8 text-center gap-8"
          >
            <div className="inline-flex items-center gap-2.5 px-6 py-2.5 rounded-full bg-white/[0.07] border border-white/15 text-base xl:text-lg font-extrabold text-[#1EC8FF]">
              <Sparkles className="w-5 h-5" />
              <span>{`2026 수영모임 송년회 어워즈 · ${ALLOWED_MEMBERS.length}명`}</span>
            </div>

            <div className="space-y-4">
              <h1 className="font-poster text-[11vh] xl:text-[14vh] font-extrabold leading-[0.88] tracking-tight">
                <span className="block text-white">2026</span>
                <span className="block bg-gradient-to-r from-[#2B8CFF] via-[#1EC8FF] to-[#FFD600] bg-clip-text text-transparent">
                  SPLASH
                </span>
              </h1>
              <p className="text-2xl xl:text-4xl font-black text-zinc-200 tracking-tight">
                송년회 어워즈 결과 발표 🥂
              </p>
            </div>

            <button
              type="button"
              onClick={handleNext}
              className="mt-2 px-12 py-5 rounded-full bg-[#1EC8FF] text-black font-black text-2xl xl:text-3xl hover:brightness-110 active:scale-95 transition-all shadow-[0_18px_60px_rgba(30,200,255,0.5)] flex items-center gap-3 cursor-pointer"
            >
              <PartyPopper className="w-8 h-8" />
              시상식 시작하기
            </button>

            <p className="text-sm xl:text-base font-bold text-zinc-500">
              단축키: <span className="text-zinc-300">Space / →</span> 다음 ·{" "}
              <span className="text-zinc-300">←</span> 이전 ·{" "}
              <span className="text-zinc-300">F</span> 모니터 전체화면
            </p>
          </motion.div>
        )}

        {/* ---------- 1. FULL-SCREEN QUESTION INTRO ---------- */}
        {currentResult && activeStep?.kind === "question" && (
          <motion.div
            key={`q-intro-${currentResult.question.id}`}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.28, ease: "easeOut" }}
            className="flex-1 flex flex-col items-center justify-center px-8 xl:px-16 py-8"
          >
            <div
              className={`relative w-full h-full rounded-[40px] bg-gradient-to-br ${activePalette.gradient} border border-white/25 overflow-hidden flex flex-col items-center justify-center px-10 xl:px-20 text-center shadow-2xl`}
              style={{ boxShadow: `0 28px 90px -20px ${activePalette.glow}` }}
            >
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/20 to-black/10" />
              <span
                aria-hidden="true"
                className="pointer-events-none select-none absolute -right-6 -bottom-10 font-poster text-[26vh] font-extrabold leading-none text-white/[0.11] tracking-tighter"
              >
                {String(slideIndex + 1).padStart(2, "0")}
              </span>

              <div className="relative z-10 max-w-[90%] space-y-7">
                <div className="inline-flex items-center gap-3 px-6 py-2.5 rounded-full bg-black/40 backdrop-blur-md border border-white/20 font-display text-lg xl:text-2xl font-black tracking-[0.18em] uppercase text-white">
                  <span>AWARD {String(slideIndex + 1).padStart(2, "0")}</span>
                  <span className="text-white/40">/</span>
                  <span className="text-white/80">
                    {String(results.length).padStart(2, "0")}
                  </span>
                </div>

                <h2
                  className="text-4xl lg:text-6xl xl:text-[68px] font-black text-white leading-[1.24] tracking-tight break-keep"
                  style={{ textShadow: "0 4px 28px rgba(0,0,0,0.45)" }}
                >
                  {currentResult.question.text}
                </h2>

                {currentResult.totalVotes > 0 && (
                  <p className="text-lg xl:text-2xl font-extrabold text-white/80 tabular-nums">
                    총 {currentResult.totalVotes}표 집계 완료
                  </p>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* ---------- 2. FULL-SCREEN PODIUM (+ REASON 1/2/3 POPUP OVERLAYS) ---------- */}
        {currentResult && showPodiumUnderPopup && (
          <div
            key={`podium-stage-${currentResult.question.id}`}
            className="flex-1 min-h-0 flex flex-col px-8 xl:px-14 pt-4 pb-0"
          >
            {/* Top Compact Question Strip */}
            <div className="shrink-0 flex items-center justify-between gap-4 pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="shrink-0 px-3.5 py-1 rounded-full font-display text-sm xl:text-base font-black text-black"
                  style={{ backgroundColor: activePalette.accent }}
                >
                  AWARD {String(slideIndex + 1).padStart(2, "0")}
                </span>
                <h2 className="text-xl lg:text-2xl xl:text-3xl font-black text-white truncate">
                  {currentResult.question.text}
                </h2>
              </div>
              <span className="shrink-0 font-display text-sm xl:text-base font-extrabold text-zinc-400 tabular-nums">
                총 {currentResult.totalVotes}표
              </span>
            </div>

            {/* Full-Height Olympic Podium (2nd · 1st · 3rd) — 3rd -> 2nd -> 1st suspense! */}
            <div className="flex-1 min-h-0 flex items-end justify-center pt-4">
              <div className="w-full max-w-[1440px] h-full grid grid-cols-3 items-end gap-6 xl:gap-10">
                <WidescreenPodiumColumn
                  place={2}
                  names={secondGroup.map((c) => c.name)}
                  primaryMetric={
                    secondGroup[0] ? `${secondGroup[0].count}표` : ""
                  }
                  secondaryMetric={
                    secondGroup[0] ? `(${secondGroup[0].percentage}%)` : undefined
                  }
                  revealed={revealedPlaces.show2}
                  revealedCount={revealedPlaces.count2}
                  animateRise={
                    revealedPlaces.justRevealed === 2 &&
                    revealedPlaces.justRevealedFirstOfRank
                  }
                />
                <WidescreenPodiumColumn
                  place={1}
                  names={firstGroup.map((c) => c.name)}
                  primaryMetric={
                    firstGroup[0] ? `${firstGroup[0].count}표` : ""
                  }
                  secondaryMetric={
                    firstGroup[0] ? `(${firstGroup[0].percentage}%)` : undefined
                  }
                  revealed={revealedPlaces.show1}
                  revealedCount={revealedPlaces.count1}
                  animateRise={
                    revealedPlaces.justRevealed === 1 &&
                    revealedPlaces.justRevealedFirstOfRank
                  }
                />
                <WidescreenPodiumColumn
                  place={3}
                  names={thirdGroup.map((c) => c.name)}
                  primaryMetric={
                    thirdGroup[0] ? `${thirdGroup[0].count}표` : ""
                  }
                  secondaryMetric={
                    thirdGroup[0] ? `(${thirdGroup[0].percentage}%)` : undefined
                  }
                  revealed={revealedPlaces.show3}
                  revealedCount={revealedPlaces.count3}
                  animateRise={
                    revealedPlaces.justRevealed === 3 &&
                    revealedPlaces.justRevealedFirstOfRank
                  }
                />
              </div>
            </div>

            {/* Reason Popups: 3rd -> 2nd -> 1st (tied winners revealed sequentially!) */}
            {activeStep?.kind === "reason-1" && firstGroup.length > 0 && (
              <ReasonPopupModal
                place={1}
                candidates={firstGroup}
                revealedCount={activeStep.revealCount ?? 99}
                questionText={currentResult.question.text}
              />
            )}
            {activeStep?.kind === "reason-2" && secondGroup.length > 0 && (
              <ReasonPopupModal
                place={2}
                candidates={secondGroup}
                revealedCount={activeStep.revealCount ?? 99}
                questionText={currentResult.question.text}
              />
            )}
            {activeStep?.kind === "reason-3" && thirdGroup.length > 0 && (
              <ReasonPopupModal
                place={3}
                candidates={thirdGroup}
                revealedCount={activeStep.revealCount ?? 99}
                questionText={currentResult.question.text}
              />
            )}
          </div>
        )}

        {/* ---------- 3. FULL-SCREEN OTHER RANKINGS & OPINIONS (4th+) ---------- */}
        {currentResult && activeStep?.kind === "others" && (
          <motion.div
            key={`others-stage-${currentResult.question.id}`}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="flex-1 min-h-0 flex flex-col px-8 xl:px-14 pt-4 pb-4 gap-4"
          >
            <div className="shrink-0 flex items-center justify-between gap-4 pb-3 border-b border-white/[0.1]">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="shrink-0 px-3.5 py-1 rounded-full font-display text-sm xl:text-base font-black text-black"
                  style={{ backgroundColor: activePalette.accent }}
                >
                  Q{String(slideIndex + 1).padStart(2, "0")} · 기타 등수 & 의견
                </span>
                <h2 className="text-xl lg:text-2xl xl:text-3xl font-black text-white truncate">
                  {currentResult.question.text}
                </h2>
              </div>
              <span className="shrink-0 text-sm xl:text-base font-extrabold text-zinc-400 tabular-nums">
                4위 이하 {restCandidates.length}명
              </span>
            </div>

            {(() => {
              const layout = getOthersGridLayout(restCandidates.length);
              return (
                <div className="flex-1 min-h-0 overflow-y-auto pr-1">
                  <div
                    className={`grid ${layout.grid} gap-4 xl:gap-5 auto-rows-fr min-h-full`}
                  >
                    {restCandidates.map((cand, idx) => {
                      const p = getPalette(cand.card_theme);
                      return (
                        <motion.article
                          key={cand.name}
                          initial={{ opacity: 0, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            delay: Math.min(idx * 0.04, 0.35),
                            duration: 0.26,
                          }}
                          className="relative overflow-hidden rounded-[26px] bg-gradient-to-b from-[#161926]/95 to-[#0E1018]/95 border border-white/[0.12] p-5 xl:p-6 flex flex-col gap-3.5 shadow-[0_14px_40px_rgba(0,0,0,0.45)]"
                        >
                          <div
                            className="pointer-events-none absolute top-0 inset-x-0 h-[2.5px]"
                            style={{
                              background: `linear-gradient(90deg, transparent, ${p.accent}, transparent)`,
                            }}
                          />
                          <div className="flex items-center justify-between gap-3 shrink-0">
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className="px-3 py-1 rounded-xl font-display text-base xl:text-lg font-black text-black shrink-0 tabular-nums"
                                style={{ backgroundColor: p.accent }}
                              >
                                {cand.rank}위
                              </span>
                              <span
                                className={`font-black text-white truncate ${layout.name}`}
                              >
                                {cand.name}
                              </span>
                            </div>
                            <span
                              className="font-display text-lg xl:text-2xl font-black shrink-0 tabular-nums"
                              style={{ color: p.accent }}
                            >
                              {cand.count}표
                            </span>
                          </div>

                          <div className="flex-1 space-y-2.5">
                            {cand.reasons.length > 0 ? (
                              cand.reasons.map((reason, rIdx) => (
                                <p
                                  key={rIdx}
                                  className={`rounded-2xl bg-white/[0.045] border border-white/[0.07] px-4 py-3 font-bold text-zinc-100 whitespace-pre-wrap break-keep ${layout.reason}`}
                                >
                                  “{reason}”
                                </p>
                              ))
                            ) : (
                              <p className="text-base font-semibold text-zinc-500">
                                이유 없음
                              </p>
                            )}
                          </div>
                        </motion.article>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </motion.div>
        )}

        {/* ---------- 4-0. Q7 CASTING SPOTLIGHT (ONE BY ONE!) ---------- */}
        {currentResult && activeStep?.kind === "casting-item" && (() => {
          const idx = activeStep.itemIndex ?? 0;
          const card = castingCards[idx];
          if (!card) return null;
          const p = getPalette(idx);
          const img = safeImageUrl(card.imageUrl);
          return (
            <motion.div
              key={`v1-cast-item-${card.key}`}
              initial={{ opacity: 0, scale: 0.94, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 220, damping: 22 }}
              className="flex-1 min-h-0 flex items-center justify-center px-10 xl:px-16 py-8"
            >
              <div
                className="relative w-full max-w-5xl rounded-[40px] bg-gradient-to-b from-[#161926]/98 via-[#11131D]/98 to-[#0B0C13]/98 border-2 p-8 xl:p-12 flex flex-col md:flex-row items-center gap-8 xl:gap-12 shadow-[0_32px_120px_rgba(0,0,0,0.8)]"
                style={{ borderColor: `${p.accent}65` }}
              >
                <div
                  className="pointer-events-none absolute top-0 inset-x-0 h-[3px]"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${p.accent}, transparent)`,
                  }}
                />
                <div className="w-64 xl:w-80 aspect-[3/4] shrink-0 rounded-3xl overflow-hidden bg-black/60 border border-white/15 flex items-center justify-center shadow-2xl">
                  {img ? (
                    <img
                      src={img}
                      alt={card.matchedName || card.targetName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Clapperboard className="w-20 h-20 text-zinc-600" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-5 text-center md:text-left">
                  <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
                    <span
                      className="px-4 py-1.5 rounded-full font-display text-base xl:text-lg font-black text-black tabular-nums"
                      style={{ backgroundColor: p.accent }}
                    >
                      CAST {String(idx + 1).padStart(2, "0")} /{" "}
                      {String(castingCards.length).padStart(2, "0")}
                    </span>
                    {card.workTitle && (
                      <span className="px-4 py-1.5 rounded-full bg-white/[0.08] border border-white/15 text-base xl:text-lg font-black text-zinc-200">
                        {card.workTitle}
                      </span>
                    )}
                  </div>

                  <h3 className="text-5xl xl:text-6xl font-black text-white leading-tight break-keep">
                    <span>{card.targetName}</span>
                    {card.matchedName && (
                      <>
                        <span className="mx-3" style={{ color: p.accent }}>
                          →
                        </span>
                        <span style={{ color: p.accent }}>
                          {card.matchedName}
                        </span>
                      </>
                    )}
                  </h3>

                  {card.reason && (
                    <p className="rounded-3xl bg-white/[0.05] border border-white/[0.1] px-7 py-6 text-2xl xl:text-3xl font-bold text-zinc-100 leading-relaxed whitespace-pre-wrap break-keep">
                      “{card.reason}”
                    </p>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })()}

        {/* ---------- 4. Q7 FULL-SCREEN CASTING BOARD ---------- */}
        {currentResult && activeStep?.kind === "casting-board" && (
          <motion.div
            key={`casting-stage-${currentResult.question.id}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="flex-1 min-h-0 flex flex-col px-8 xl:px-14 pt-4 pb-4 gap-4"
          >
            <div className="shrink-0 flex items-center justify-between gap-4 pb-3 border-b border-white/[0.1]">
              <div className="flex items-center gap-3 min-w-0">
                <span className="shrink-0 px-3.5 py-1 rounded-full bg-[#1EC8FF] text-black font-display text-sm xl:text-base font-black">
                  Q{String(slideIndex + 1).padStart(2, "0")} · CASTING BOARD
                </span>
                <h2 className="text-xl lg:text-2xl xl:text-3xl font-black text-white truncate">
                  {currentResult.question.text}
                </h2>
              </div>
              <span className="shrink-0 text-sm xl:text-base font-bold text-zinc-400">
                카드 클릭 시 크게 보기 · 총 {castingCards.length}장
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pr-1">
              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {castingCards.map((card, idx) => {
                  const p = getPalette(idx);
                  const image = safeImageUrl(card.imageUrl);
                  return (
                    <motion.button
                      key={card.key}
                      type="button"
                      onClick={() => setZoomedCasting(card)}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        delay: Math.min(idx * 0.035, 0.35),
                        duration: 0.25,
                      }}
                      className="text-left rounded-[24px] bg-gradient-to-b from-[#161926]/95 to-[#0E1018]/95 border border-white/[0.12] hover:border-white/30 p-4 flex gap-4 items-stretch transition-all hover:scale-[1.015] cursor-pointer shadow-lg"
                    >
                      <div className="w-24 xl:w-28 aspect-[3/4] shrink-0 rounded-2xl overflow-hidden bg-black/50 border border-white/10 flex items-center justify-center">
                        {image ? (
                          <img
                            src={image}
                            alt={card.matchedName || card.targetName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Clapperboard className="w-8 h-8 text-zinc-600" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <div className="text-lg xl:text-xl font-black text-white leading-tight break-keep">
                            <span>{card.targetName}</span>
                            {card.matchedName && (
                              <>
                                <span
                                  className="mx-1.5"
                                  style={{ color: p.accent }}
                                >
                                  →
                                </span>
                                <span style={{ color: p.accent }}>
                                  {card.matchedName}
                                </span>
                              </>
                            )}
                          </div>
                          {card.workTitle && (
                            <p className="text-xs xl:text-sm font-bold text-zinc-400 mt-0.5 truncate">
                              {card.workTitle}
                            </p>
                          )}
                        </div>
                        {card.reason && (
                          <p className="text-sm xl:text-base font-semibold text-zinc-200 leading-snug break-keep line-clamp-4">
                            “{card.reason}”
                          </p>
                        )}
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {/* Casting Spotlight Zoom Modal */}
            {zoomedCasting && (
              <div
                onClick={() => setZoomedCasting(null)}
                className="fixed inset-0 z-50 bg-black/82 backdrop-blur-md flex items-center justify-center p-8"
              >
                <motion.div
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="relative max-w-4xl w-full rounded-[36px] bg-[#131520] border-2 border-[#1EC8FF]/50 p-8 xl:p-10 flex flex-col md:flex-row gap-8 items-center shadow-[0_32px_120px_rgba(0,0,0,0.85)]"
                >
                  <button
                    type="button"
                    onClick={() => setZoomedCasting(null)}
                    className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                  <div className="w-60 xl:w-72 aspect-[3/4] shrink-0 rounded-3xl overflow-hidden bg-black/60 border border-white/15 flex items-center justify-center">
                    {safeImageUrl(zoomedCasting.imageUrl) ? (
                      <img
                        src={safeImageUrl(zoomedCasting.imageUrl)}
                        alt={zoomedCasting.matchedName || zoomedCasting.targetName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Clapperboard className="w-16 h-16 text-zinc-600" />
                    )}
                  </div>
                  <div className="flex-1 space-y-4 text-center md:text-left">
                    {zoomedCasting.workTitle && (
                      <span className="inline-block px-4 py-1.5 rounded-full bg-[#1EC8FF]/15 border border-[#1EC8FF]/40 text-base font-black text-[#7CEBFF]">
                        {zoomedCasting.workTitle}
                      </span>
                    )}
                    <h3 className="text-4xl xl:text-5xl font-black text-white leading-tight break-keep">
                      {zoomedCasting.targetName}
                      {zoomedCasting.matchedName && (
                        <>
                          <span className="mx-3 text-[#1EC8FF]">→</span>
                          <span className="text-[#1EC8FF]">
                            {zoomedCasting.matchedName}
                          </span>
                        </>
                      )}
                    </h3>
                    {zoomedCasting.reason && (
                      <p className="text-2xl xl:text-3xl font-bold text-zinc-100 leading-relaxed break-keep">
                        “{zoomedCasting.reason}”
                      </p>
                    )}
                  </div>
                </motion.div>
              </div>
            )}
          </motion.div>
        )}

        {/* ---------- 5-0. Q12 FINALE MESSAGE SPOTLIGHT (ONE BY ONE!) ---------- */}
        {currentResult && activeStep?.kind === "free-item" && (() => {
          const idx = activeStep.itemIndex ?? 0;
          const msg = freeMessages[idx];
          if (!msg) return null;
          const accent = FINALE_ACCENTS[idx % FINALE_ACCENTS.length];
          return (
            <motion.div
              key={`v1-free-item-${idx}`}
              initial={{ opacity: 0, scale: 0.94, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 220, damping: 22 }}
              className="flex-1 min-h-0 flex items-center justify-center px-10 xl:px-16 py-8"
            >
              <div
                className="relative w-full max-w-5xl rounded-[40px] bg-gradient-to-b from-[#161926]/98 via-[#11131D]/98 to-[#0B0C13]/98 border-2 px-12 py-12 xl:px-16 xl:py-14 flex flex-col justify-between gap-8 shadow-[0_32px_120px_rgba(0,0,0,0.8)]"
                style={{ borderColor: `${accent.color}55` }}
              >
                <div
                  className="pointer-events-none absolute top-0 inset-x-0 h-[3px]"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${accent.color}, transparent)`,
                  }}
                />
                <div
                  className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full blur-[90px]"
                  style={{ backgroundColor: accent.glow }}
                />

                <div className="relative z-10 flex items-center justify-between gap-4">
                  <span
                    className="font-display text-sm xl:text-base font-black tracking-[0.18em] uppercase"
                    style={{ color: accent.color }}
                  >
                    2026 SPLASH FINALE
                  </span>
                  <span className="font-display text-base xl:text-lg font-black text-zinc-400 tabular-nums">
                    {String(idx + 1).padStart(2, "0")} /{" "}
                    {String(freeMessages.length).padStart(2, "0")}
                  </span>
                </div>

                <p className="relative z-10 text-3xl lg:text-4xl xl:text-5xl font-bold text-white leading-[1.55] whitespace-pre-wrap break-keep">
                  {msg}
                </p>

                <div className="relative z-10 pt-5 border-t border-white/[0.08]">
                  <span className="font-display text-xs font-black tracking-[0.22em] uppercase text-zinc-500">
                    2026 SPLASH
                  </span>
                </div>
              </div>
            </motion.div>
          );
        })()}

        {/* ---------- 5. Q12 FULL-SCREEN FINALE MESSAGE WALL ---------- */}
        {currentResult && activeStep?.kind === "free-wall" && (
          <motion.div
            key={`free-wall-${currentResult.question.id}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="flex-1 min-h-0 flex flex-col px-8 xl:px-14 pt-4 pb-4 gap-4"
          >
            <div className="shrink-0 flex items-center justify-between gap-4 pb-3 border-b border-white/[0.1]">
              <div className="flex items-center gap-3 min-w-0">
                <span className="shrink-0 px-3.5 py-1 rounded-full bg-[#1EC8FF] text-black font-display text-sm xl:text-base font-black">
                  2026 SPLASH FINALE
                </span>
                <h2 className="text-xl lg:text-2xl xl:text-3xl font-black text-white truncate">
                  {currentResult.question.text}
                </h2>
              </div>
              <span className="shrink-0 text-sm xl:text-base font-extrabold text-zinc-300 tabular-nums">
                총 {freeMessages.length}개의 익명 메시지
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pr-1">
              <div className="columns-2 lg:columns-3 xl:columns-4 gap-4">
                {freeMessages.map((msg, idx) => {
                  const accent = FINALE_ACCENTS[idx % FINALE_ACCENTS.length];
                  return (
                    <motion.article
                      key={idx}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        delay: Math.min(idx * 0.035, 0.35),
                        duration: 0.28,
                      }}
                      className="relative mb-4 break-inside-avoid overflow-hidden rounded-[24px] bg-gradient-to-b from-[#161926]/95 via-[#11131D]/95 to-[#0D0F16]/95 border border-white/[0.11] px-6 pt-6 pb-5 shadow-[0_14px_38px_rgba(0,0,0,0.48)]"
                    >
                      <div
                        className="pointer-events-none absolute top-0 inset-x-0 h-[2px] opacity-85"
                        style={{
                          background: `linear-gradient(90deg, transparent, ${accent.color}, transparent)`,
                        }}
                      />
                      <div
                        className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full blur-[54px]"
                        style={{ backgroundColor: accent.glow }}
                      />
                      <div className="relative z-10 flex flex-col justify-between gap-4">
                        <p className="text-lg xl:text-2xl font-bold text-zinc-100 leading-[1.6] whitespace-pre-wrap break-keep">
                          {msg}
                        </p>
                        <div className="pt-3 border-t border-white/[0.07]">
                          <span className="font-display text-[10px] font-black tracking-[0.2em] uppercase text-zinc-500">
                            2026 SPLASH
                          </span>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}

        {/* ---------- 6. FINAL STANDINGS INTRO ---------- */}
        {isFinalSlide && activeStep?.kind === "final-intro" && (
          <motion.div
            key="final-intro"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.28 }}
            className="flex-1 flex flex-col items-center justify-center px-8 xl:px-16 py-8"
          >
            <div
              className="relative w-full h-full rounded-[40px] bg-gradient-to-br from-[#3A2B00] via-[#171525] to-[#0B1C2E] border-2 border-[#FFD600]/40 overflow-hidden flex flex-col items-center justify-center px-10 text-center shadow-2xl"
              style={{
                boxShadow: "0 28px 100px -20px rgba(255, 214, 0, 0.35)",
              }}
            >
              <div className="pointer-events-none absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-transparent via-[#FFD600] to-transparent" />
              <div className="relative z-10 space-y-6 max-w-4xl">
                <span className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#FFD600]/18 border border-[#FFD600]/45 font-display text-lg xl:text-xl font-black tracking-[0.18em] uppercase text-[#FFE875]">
                  <Trophy className="w-5 h-5" />
                  GRAND FINALE · FINAL RANKING
                </span>
                <h2 className="text-5xl lg:text-7xl xl:text-8xl font-black text-white leading-[1.15] tracking-tight break-keep">
                  2026 SPLASH
                  <span className="block bg-gradient-to-r from-[#FFE875] via-[#FFD600] to-[#1EC8FF] bg-clip-text text-transparent mt-2">
                    종합 최종 순위 🏆
                  </span>
                </h2>
                <div className="flex flex-wrap items-center justify-center gap-4 pt-2 text-xl xl:text-2xl font-extrabold text-zinc-200 tabular-nums">
                  <span className="px-4 py-2 rounded-2xl bg-white/[0.06] border border-white/10">
                    Q1–Q{overallSummary.countedQuestions} 합산
                  </span>
                  <span className="px-4 py-2 rounded-2xl bg-[#FFD600]/12 border border-[#FFD600]/30 text-[#FFE875]">
                    🥇 3점 · 🥈 2점 · 🥉 1점
                  </span>
                  <span className="px-4 py-2 rounded-2xl bg-white/[0.06] border border-white/10 text-zinc-300">
                    Q7 최다 언급 순
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* ---------- 7. FINAL STANDINGS PODIUM (3rd -> 2nd -> 1st) ---------- */}
        {isFinalSlide && showFinalPodium && (
          <div
            key="final-podium-stage"
            className="flex-1 min-h-0 flex flex-col px-8 xl:px-14 pt-4 pb-0"
          >
            <div className="shrink-0 flex items-center justify-between gap-4 pb-3 border-b border-[#FFD600]/20">
              <div className="flex items-center gap-3">
                <span className="px-3.5 py-1 rounded-full bg-[#FFD600] text-black font-display text-sm xl:text-base font-black">
                  GRAND FINALE
                </span>
                <h2 className="text-xl lg:text-2xl xl:text-3xl font-black text-white">
                  2026 SPLASH 종합 최종 1·2·3위 🏆
                </h2>
              </div>
              <span className="text-sm xl:text-base font-extrabold text-[#FFE875] tabular-nums">
                🥇 3점 · 🥈 2점 · 🥉 1점
              </span>
            </div>

            <div className="flex-1 min-h-0 flex items-end justify-center pt-4">
              <div className="w-full max-w-[1440px] h-full grid grid-cols-3 items-end gap-6 xl:gap-10">
                <WidescreenPodiumColumn
                  place={2}
                  names={finalSecond.map((m) => m.name)}
                  primaryMetric={
                    finalSecond[0] ? `${finalSecond[0].points}점` : ""
                  }
                  secondaryMetric={
                    finalSecond.length === 1
                      ? `🥇${finalSecond[0].gold} · 🥈${finalSecond[0].silver} · 🥉${finalSecond[0].bronze}`
                      : undefined
                  }
                  revealed={revealedPlaces.show2}
                  revealedCount={revealedPlaces.count2}
                  animateRise={
                    revealedPlaces.justRevealed === 2 &&
                    revealedPlaces.justRevealedFirstOfRank
                  }
                />
                <WidescreenPodiumColumn
                  place={1}
                  names={finalFirst.map((m) => m.name)}
                  primaryMetric={
                    finalFirst[0] ? `${finalFirst[0].points}점` : ""
                  }
                  secondaryMetric={
                    finalFirst.length === 1
                      ? `🥇${finalFirst[0].gold} · 🥈${finalFirst[0].silver} · 🥉${finalFirst[0].bronze}`
                      : undefined
                  }
                  revealed={revealedPlaces.show1}
                  revealedCount={revealedPlaces.count1}
                  animateRise={
                    revealedPlaces.justRevealed === 1 &&
                    revealedPlaces.justRevealedFirstOfRank
                  }
                />
                <WidescreenPodiumColumn
                  place={3}
                  names={finalThird.map((m) => m.name)}
                  primaryMetric={
                    finalThird[0] ? `${finalThird[0].points}점` : ""
                  }
                  secondaryMetric={
                    finalThird.length === 1
                      ? `🥇${finalThird[0].gold} · 🥈${finalThird[0].silver} · 🥉${finalThird[0].bronze}`
                      : undefined
                  }
                  revealed={revealedPlaces.show3}
                  revealedCount={revealedPlaces.count3}
                  animateRise={
                    revealedPlaces.justRevealed === 3 &&
                    revealedPlaces.justRevealedFirstOfRank
                  }
                />
              </div>
            </div>
          </div>
        )}

        {/* ---------- 8. FINAL STANDINGS FULL WIDESCREEN LEADERBOARD ---------- */}
        {isFinalSlide && activeStep?.kind === "final-board" && (
          <motion.div
            key="final-board-stage"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="flex-1 min-h-0 flex flex-col px-8 xl:px-14 pt-4 pb-4 gap-4"
          >
            <div className="shrink-0 flex items-center justify-between gap-4 pb-3 border-b border-[#FFD600]/20">
              <div className="flex items-center gap-3">
                <span className="px-3.5 py-1 rounded-full bg-[#FFD600] text-black font-display text-sm xl:text-base font-black">
                  FINAL LEADERBOARD
                </span>
                <h2 className="text-xl lg:text-2xl xl:text-3xl font-black text-white">
                  전체 메달 순위표 (총 {overallSummary.standings.length}명)
                </h2>
              </div>
              <span className="text-sm xl:text-base font-extrabold text-zinc-400 tabular-nums">
                Q1–Q{overallSummary.countedQuestions} 합산 · 🥇 3 · 🥈 2 · 🥉 1
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pr-1">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 xl:gap-4">
                {overallSummary.standings.map((member: OverallStanding) => {
                  const p = getPalette(member.card_theme);
                  const isTop1 = member.rank === 1;
                  const isTop2 = member.rank === 2;
                  const isTop3 = member.rank === 3;
                  const summaryText = standingsSummaries[member.name];

                  const rankBadgeClass = isTop1
                    ? "bg-[#FFD600] text-black shadow-[0_0_20px_rgba(255,214,0,0.45)]"
                    : isTop2
                    ? "bg-[#CBD5E1] text-black"
                    : isTop3
                    ? "bg-[#FB923C] text-black"
                    : "bg-white/[0.07] text-zinc-300 border border-white/10";

                  return (
                    <div
                      key={member.name}
                      className={`rounded-3xl px-5 py-4 border flex flex-col justify-between gap-2.5 ${
                        isTop1
                          ? "bg-[#FFD600]/[0.1] border-[#FFD600]/40"
                          : isTop2
                          ? "bg-white/[0.06] border-white/[0.16]"
                          : isTop3
                          ? "bg-[#FB923C]/[0.07] border-[#FB923C]/28"
                          : "bg-white/[0.03] border-white/[0.08]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-10 h-10 rounded-2xl font-display text-lg font-black flex items-center justify-center shrink-0 tabular-nums ${rankBadgeClass}`}
                          >
                            {member.rank}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: p.accent }}
                              />
                              <span className="text-2xl xl:text-3xl font-black text-white truncate">
                                {member.name}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 shrink-0 tabular-nums">
                          <div className="flex items-center gap-2.5 text-base xl:text-lg font-bold">
                            <span
                              className={
                                member.gold > 0 ? "text-[#FFE875]" : "text-zinc-600"
                              }
                            >
                              🥇{member.gold}
                            </span>
                            <span
                              className={
                                member.silver > 0
                                  ? "text-zinc-200"
                                  : "text-zinc-600"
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
                            className={`min-w-[64px] text-right font-display text-2xl xl:text-3xl font-black ${
                              isTop1 ? "text-[#FFD600]" : "text-white"
                            }`}
                          >
                            {member.points}점
                          </span>
                        </div>
                      </div>

                      {summaryText && (
                        <p className="text-base xl:text-lg font-semibold text-zinc-200 leading-snug break-keep pl-[52px]">
                          {summaryText}
                        </p>
                      )}

                      {member.details.length > 0 && (
                        <div className="pl-[52px] flex flex-wrap gap-1.5">
                          {member.details.map((d) => (
                            <span
                              key={`${member.name}-q${d.questionNumber}`}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.09] text-xs font-bold text-zinc-300 tabular-nums"
                            >
                              <span className="font-display text-zinc-400">
                                Q{d.questionNumber}
                              </span>
                              <span>{MEDAL_EMOJI[d.medal]}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </main>

      {/* ================= SLIM BOTTOM MC CONTROL BAR ================= */}
      {slideIndex >= 0 && (
        <footer className="relative z-40 shrink-0 h-16 px-6 xl:px-10 flex items-center justify-between gap-4 border-t border-white/[0.09] bg-black/75 backdrop-blur-xl">
          <button
            type="button"
            onClick={handlePrev}
            className="px-5 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-sm xl:text-base font-bold text-white flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
            이전
          </button>

          <div className="hidden md:flex items-center gap-3 text-xs xl:text-sm font-bold text-zinc-400">
            <span>
              <kbd className="px-2 py-0.5 rounded bg-white/10 text-zinc-200 font-display">
                Space
              </kbd>{" "}
              /{" "}
              <kbd className="px-2 py-0.5 rounded bg-white/10 text-zinc-200 font-display">
                →
              </kbd>{" "}
              다음
            </span>
            <span className="text-zinc-600">·</span>
            <span>
              <kbd className="px-2 py-0.5 rounded bg-white/10 text-zinc-200 font-display">
                ←
              </kbd>{" "}
              이전
            </span>
            <span className="text-zinc-600">·</span>
            <span>
              <kbd className="px-2 py-0.5 rounded bg-white/10 text-zinc-200 font-display">
                F
              </kbd>{" "}
              전체화면
            </span>
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="px-7 xl:px-9 py-2.5 rounded-full bg-[#1EC8FF] text-black font-black text-sm xl:text-lg hover:brightness-110 active:scale-95 transition-all shadow-[0_8px_30px_rgba(30,200,255,0.45)] flex items-center gap-2 cursor-pointer"
          >
            <span>{nextLabel}</span>
            <ChevronRight className="w-5 h-5 stroke-[2.6]" />
          </button>
        </footer>
      )}
    </div>
  );
}
