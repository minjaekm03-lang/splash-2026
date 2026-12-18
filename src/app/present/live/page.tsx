"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Crown,
  PartyPopper,
  Radio,
  RotateCw,
  Share2,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { ALLOWED_MEMBERS, APP_URL, getPalette } from "@/lib/constants";
import { computeOverallStandings, type OverallStanding } from "@/lib/overallStandings";
import {
  DEFAULT_LIVE_STAGE_STATE,
  getNextActionLabel,
  getRevealedPlacesForStep,
  getStepsForSlide,
  shuffleFreeMessages,
  type LiveStageState,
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
    blockHeightHorizontal: string;
    blockHeightVertical: string;
  }
> = {
  1: {
    label: "1ST",
    koLabel: "1위",
    medal: "🥇",
    accent: "#FFD600",
    accentSoft: "#FFF099",
    gradient: "from-[#FFE875] via-[#FFD600] to-[#F59E0B]",
    border: "border-[#FFE875]/80",
    glow: "shadow-[0_0_46px_rgba(255,214,0,0.45)]",
    popupBg: "from-[#231E0E]/98 via-[#14131B]/98 to-[#0C0D14]/98",
    popupBorder: "border-[#FFD600]/60",
    blockHeightHorizontal: "h-[42%] min-h-[76px]",
    blockHeightVertical: "h-[30%] min-h-[130px]",
  },
  2: {
    label: "2ND",
    koLabel: "2위",
    medal: "🥈",
    accent: "#1EC8FF",
    accentSoft: "#8AE6FF",
    gradient: "from-[#E4ECFF] via-[#B9C8E4] to-[#7487AD]",
    border: "border-white/50",
    glow: "shadow-[0_0_34px_rgba(185,200,228,0.3)]",
    popupBg: "from-[#0E1B26]/98 via-[#12141E]/98 to-[#0B0C13]/98",
    popupBorder: "border-[#1EC8FF]/55",
    blockHeightHorizontal: "h-[31%] min-h-[58px]",
    blockHeightVertical: "h-[22%] min-h-[100px]",
  },
  3: {
    label: "3RD",
    koLabel: "3위",
    medal: "🥉",
    accent: "#FB923C",
    accentSoft: "#FED7AA",
    gradient: "from-[#FDBA74] via-[#EA8C44] to-[#9A4E1A]",
    border: "border-[#FDBA74]/60",
    glow: "shadow-[0_0_30px_rgba(234,140,68,0.32)]",
    popupBg: "from-[#24160E]/98 via-[#14131B]/98 to-[#0C0C14]/98",
    popupBorder: "border-[#FB923C]/55",
    blockHeightHorizontal: "h-[23%] min-h-[44px]",
    blockHeightVertical: "h-[17%] min-h-[78px]",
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

function LivePodiumColumn({
  place,
  names,
  primaryMetric,
  secondaryMetric,
  revealed,
  animateRise,
  isHorizontal,
}: {
  place: 1 | 2 | 3;
  names: string[];
  primaryMetric: string;
  secondaryMetric?: string;
  revealed: boolean;
  animateRise: boolean;
  isHorizontal: boolean;
}) {
  const t = PLACE_THEME[place];
  const hasMembers = names.length > 0;
  const showWinner = revealed && hasMembers;
  const isTied = names.length > 1;
  const blockH = isHorizontal ? t.blockHeightHorizontal : t.blockHeightVertical;

  const nameSize =
    names.length >= 3
      ? isHorizontal
        ? "text-base leading-tight"
        : "text-sm leading-tight"
      : names.length === 2
      ? place === 1
        ? isHorizontal
          ? "text-xl leading-tight"
          : "text-lg leading-tight"
        : isHorizontal
        ? "text-lg leading-tight"
        : "text-base leading-tight"
      : place === 1
      ? isHorizontal
        ? "text-3xl leading-tight"
        : "text-2xl leading-tight"
      : isHorizontal
      ? "text-2xl leading-tight"
      : "text-xl leading-tight";

  return (
    <div className="flex flex-col items-center justify-end min-w-0 w-full h-full">
      {showWinner ? (
        <motion.div
          key={`lcol-${place}-revealed`}
          initial={
            animateRise
              ? { opacity: 0, y: 48, scale: 0.88 }
              : { opacity: 1, y: 0, scale: 1 }
          }
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={
            animateRise
              ? {
                  type: "spring",
                  stiffness: place === 1 ? 165 : 195,
                  damping: place === 1 ? 15 : 18,
                }
              : { duration: 0 }
          }
          className="w-full h-full flex flex-col items-center justify-end"
        >
          <div
            className={`${
              isHorizontal ? "mb-1.5" : "mb-2.5"
            } text-center w-full px-0.5 shrink-0`}
          >
            {place === 1 && (
              <motion.div
                initial={
                  animateRise
                    ? { rotate: -22, scale: 0 }
                    : { rotate: 0, scale: 1 }
                }
                animate={{ rotate: 0, scale: 1 }}
                transition={
                  animateRise
                    ? { delay: 0.14, type: "spring", stiffness: 250 }
                    : { duration: 0 }
                }
                className="flex justify-center mb-1"
              >
                <span
                  className={`inline-flex items-center justify-center rounded-full bg-[#FFD600]/22 border border-[#FFD600]/65 shadow-[0_0_24px_rgba(255,214,0,0.55)] ${
                    isHorizontal ? "w-7 h-7" : "w-9 h-9"
                  }`}
                >
                  <Crown
                    className={`${
                      isHorizontal ? "w-4 h-4" : "w-5 h-5"
                    } text-[#FFD600] fill-[#FFD600]/45`}
                  />
                </span>
              </motion.div>
            )}

            {isTied && (
              <div className="mb-0.5">
                <span
                  className="inline-block px-2 py-0.5 rounded-full text-[10px] font-black"
                  style={{
                    backgroundColor: `${t.accent}24`,
                    color: t.accent,
                    border: `1px solid ${t.accent}55`,
                  }}
                >
                  공동 {place}위
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
              {names.map((name) => (
                <span
                  key={name}
                  className={`font-black tracking-tight text-white whitespace-nowrap ${nameSize}`}
                  style={
                    place === 1
                      ? { textShadow: "0 2px 18px rgba(255,214,0,0.45)" }
                      : undefined
                  }
                >
                  {name}
                </span>
              ))}
            </div>

            <div
              className={`mt-0.5 flex items-center justify-center ${
                isHorizontal ? "flex-row gap-1.5" : "flex-col"
              }`}
            >
              <span
                className={`font-black tabular-nums ${
                  place === 1 ? "text-base" : "text-sm"
                }`}
                style={{ color: t.accent }}
              >
                {primaryMetric}
              </span>
              {secondaryMetric && (
                <span className="text-[11px] font-bold text-zinc-400 tabular-nums">
                  {secondaryMetric}
                </span>
              )}
            </div>
          </div>

          <div
            className={`relative w-full ${blockH} rounded-t-[20px] bg-gradient-to-b ${t.gradient} border-t-2 border-x ${t.border} ${t.glow} flex flex-col items-center justify-center overflow-hidden`}
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/35 to-transparent" />
            <span
              className={`relative z-10 font-poster leading-none font-extrabold text-black/80 ${
                place === 1
                  ? isHorizontal
                    ? "text-4xl"
                    : "text-5xl"
                  : isHorizontal
                  ? "text-3xl"
                  : "text-4xl"
              }`}
            >
              {place}
            </span>
            <span className="relative z-10 mt-0.5 font-display text-[10px] font-black tracking-[0.2em] uppercase text-black/60">
              {t.label}
            </span>
          </div>
        </motion.div>
      ) : (
        <div
          key={`lcol-${place}-hidden`}
          className={`w-full h-full flex flex-col items-center justify-end ${
            revealed && !hasMembers ? "opacity-30" : "opacity-80"
          }`}
        >
          <div className="mb-2 text-center shrink-0">
            <span
              className={`inline-flex items-center justify-center rounded-full bg-white/[0.06] border border-white/15 font-display font-black text-zinc-400 ${
                isHorizontal ? "w-8 h-8 text-sm" : "w-9 h-9 text-base"
              }`}
            >
              {revealed ? "—" : "?"}
            </span>
          </div>
          <div
            className={`w-full ${blockH} rounded-t-[20px] bg-gradient-to-b from-white/[0.07] to-white/[0.02] border-t border-x border-white/12 flex flex-col items-center justify-center`}
          >
            <span
              className={`font-poster font-extrabold text-white/18 ${
                isHorizontal ? "text-3xl" : "text-4xl"
              }`}
            >
              {place}
            </span>
            <span className="mt-0.5 font-display text-[10px] font-black tracking-[0.2em] uppercase text-white/25">
              {t.label}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function LiveReasonPopup({
  place,
  candidates,
  questionText,
  isHorizontal,
}: {
  place: 1 | 2 | 3;
  candidates: RankedCandidate[];
  questionText: string;
  isHorizontal: boolean;
}) {
  const t = PLACE_THEME[place];
  const isTied = candidates.length > 1;
  const first = candidates[0];

  const items = useMemo(() => {
    const out: { name: string; reason: string }[] = [];
    for (const c of candidates) {
      for (const r of c.reasons) {
        const cleaned = r.trim();
        if (cleaned) out.push({ name: c.name, reason: cleaned });
      }
    }
    return out;
  }, [candidates]);

  const reasonFont = isHorizontal
    ? items.length <= 2
      ? "text-lg leading-[1.45]"
      : "text-[14px] leading-[1.42]"
    : items.length <= 2
    ? "text-xl leading-[1.55]"
    : "text-[16px] leading-[1.5]";

  return (
    <motion.div
      key={`live-popup-${place}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18 }}
      className={`absolute inset-0 z-30 flex items-center justify-center bg-black/82 backdrop-blur-md ${
        isHorizontal ? "px-5 pt-11 pb-14" : "px-3.5 pt-14 pb-20"
      }`}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 250, damping: 22 }}
        className={`relative w-full ${
          isHorizontal ? "max-w-5xl rounded-[22px]" : "max-w-lg rounded-[28px]"
        } max-h-full flex flex-col overflow-hidden bg-gradient-to-b ${t.popupBg} border-2 ${t.popupBorder} shadow-[0_24px_80px_rgba(0,0,0,0.85)]`}
      >
        <div
          className="pointer-events-none absolute top-0 inset-x-0 h-[3px]"
          style={{
            background: `linear-gradient(90deg, transparent, ${t.accent}, transparent)`,
          }}
        />

        {/* Popup Header */}
        <div
          className={`relative z-10 shrink-0 border-b border-white/[0.1] ${
            isHorizontal ? "px-5 py-2.5" : "px-5 pt-5 pb-4 space-y-2"
          }`}
        >
          {isHorizontal ? (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black text-black shrink-0"
                  style={{ backgroundColor: t.accent }}
                >
                  <span>{t.medal}</span>
                  <span>{isTied ? `공동 ${place}위` : t.koLabel}</span>
                </span>
                <h3 className="text-xl font-black text-white tracking-tight truncate">
                  {candidates.map((c) => c.name).join(" · ")}
                </h3>
                {first && (
                  <span
                    className="text-sm font-black tabular-nums shrink-0"
                    style={{ color: t.accent }}
                  >
                    {first.count}표 ({first.percentage}%)
                  </span>
                )}
              </div>
              <span className="text-xs font-bold text-zinc-400 tabular-nums shrink-0">
                이유 {items.length}건
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black text-black"
                  style={{ backgroundColor: t.accent }}
                >
                  <span>{t.medal}</span>
                  <span>{isTied ? `공동 ${place}위` : t.koLabel}</span>
                </span>
                <span className="text-xs font-bold text-zinc-400 tabular-nums">
                  이유 {items.length}건
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-2xl font-black text-white tracking-tight break-keep">
                  {candidates.map((c) => c.name).join(" · ")}
                </h3>
                {first && (
                  <span
                    className="text-lg font-black tabular-nums shrink-0"
                    style={{ color: t.accent }}
                  >
                    {first.count}표 ({first.percentage}%)
                  </span>
                )}
              </div>
              <p className="text-xs font-semibold text-zinc-400 line-clamp-1">
                {questionText}
              </p>
            </>
          )}
        </div>

        {/* Scrollable Reason Cards — Tied winners grouped side-by-side per member! */}
        <div
          className={`relative z-10 flex-1 overflow-y-auto ${
            isHorizontal ? "px-4 py-3" : "px-4 py-4"
          }`}
        >
          {items.length === 0 ? (
            <div className="py-10 text-center text-base font-bold text-zinc-400">
              작성된 이유가 없습니다 🫧
            </div>
          ) : isTied ? (
            <div
              className={`grid gap-3 ${
                isHorizontal
                  ? candidates.length === 2
                    ? "grid-cols-2"
                    : "grid-cols-3"
                  : "grid-cols-1"
              }`}
            >
              {candidates.map((cand, cIdx) => {
                const memberAccent = getPalette(cand.card_theme).accent;
                const candReasons = cand.reasons
                  .map((r) => r.trim())
                  .filter(Boolean);
                return (
                  <motion.section
                    key={cand.name}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: cIdx * 0.08, duration: 0.22 }}
                    className="rounded-2xl bg-white/[0.045] border p-3 space-y-2 flex flex-col"
                    style={{ borderColor: `${memberAccent}50` }}
                  >
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.08]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: memberAccent,
                            boxShadow: `0 0 10px ${memberAccent}`,
                          }}
                        />
                        <span className="text-base font-black text-white truncate">
                          {cand.name}
                        </span>
                      </div>
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums shrink-0"
                        style={{
                          backgroundColor: `${memberAccent}20`,
                          color: memberAccent,
                        }}
                      >
                        {candReasons.length}건
                      </span>
                    </div>

                    {candReasons.length === 0 ? (
                      <p className="text-xs font-semibold text-zinc-500 py-2">
                        작성된 이유가 없습니다
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {candReasons.map((reason, rIdx) => (
                          <div
                            key={`${cand.name}-${rIdx}`}
                            className="relative overflow-hidden rounded-xl bg-black/35 border border-white/[0.08] px-3 py-2"
                          >
                            <div
                              className="pointer-events-none absolute top-0 left-0 bottom-0 w-1"
                              style={{ backgroundColor: memberAccent }}
                            />
                            <p
                              className={`pl-1.5 font-bold text-white whitespace-pre-wrap break-keep ${reasonFont}`}
                            >
                              “{reason}”
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </motion.section>
                );
              })}
            </div>
          ) : (
            <div
              className={`grid gap-2.5 ${
                isHorizontal ? "grid-cols-2" : "grid-cols-1"
              }`}
            >
              {items.map((item, idx) => (
                <motion.div
                  key={`${item.name}-${idx}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.04, 0.28), duration: 0.22 }}
                  className="relative overflow-hidden rounded-2xl bg-white/[0.06] border border-white/[0.12] px-3.5 py-2.5"
                >
                  <div
                    className="pointer-events-none absolute top-0 left-0 bottom-0 w-1"
                    style={{ backgroundColor: t.accent }}
                  />
                  <p
                    className={`pl-1.5 font-bold text-white whitespace-pre-wrap break-keep ${reasonFont}`}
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

export default function PresentMobileLivePage() {
  const [isDemo, setIsDemo] = useState(false);
  const [demoReady, setDemoReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [canControl, setCanControl] = useState(false);
  const [controllerName, setControllerName] = useState<string | null>(null);
  const [results, setResults] = useState<QuestionResult[]>([]);
  const [standingsSummaries, setStandingsSummaries] = useState<
    Record<string, string>
  >({});
  const [stageState, setStageState] = useState<LiveStageState>({
    ...DEFAULT_LIVE_STAGE_STATE,
  });
  const [copiedLink, setCopiedLink] = useState(false);

  // Default to Horizontal Landscape Mode! Even with iPhone/Galaxy Portrait Lock ON!
  const [landscapeMode, setLandscapeMode] = useState(true);
  const [isPortraitViewport, setIsPortraitViewport] = useState(false);

  const localHoldUntilRef = useRef<number>(0);
  const lastConfettiSeqRef = useRef<number>(0);
  const lastCelebratedKeyRef = useRef<string>("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      setIsDemo(params.get("demo") === "1");
    }
    setDemoReady(true);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncViewport = () => {
      setIsPortraitViewport(window.innerHeight > window.innerWidth);
    };
    syncViewport();
    window.addEventListener("resize", syncViewport);
    window.addEventListener("orientationchange", syncViewport);
    return () => {
      window.removeEventListener("resize", syncViewport);
      window.removeEventListener("orientationchange", syncViewport);
    };
  }, []);

  const isCssRotated = landscapeMode && isPortraitViewport;
  const isHorizontal = landscapeMode || !isPortraitViewport;

  const apiSuffix = isDemo ? "?demo=1" : "";

  const fireCelebration = useCallback((grand = false) => {
    confetti({
      particleCount: grand ? 120 : 80,
      spread: grand ? 95 : 75,
      origin: { y: 0.54 },
      colors: ["#FFD600", "#1EC8FF", "#00E5FF", "#FF2E93", "#FFFFFF"],
    });
    setTimeout(() => {
      confetti({
        particleCount: grand ? 70 : 45,
        angle: 60,
        spread: 58,
        origin: { x: 0.1, y: 0.6 },
        colors: ["#FFD600", "#1EC8FF", "#FFFFFF"],
      });
      confetti({
        particleCount: grand ? 70 : 45,
        angle: 120,
        spread: 58,
        origin: { x: 0.9, y: 0.6 },
        colors: ["#FF2E93", "#FFD600", "#00E5FF"],
      });
    }, 220);
  }, []);

  const loadFullLivePayload = useCallback(async () => {
    if (!demoReady) return;
    try {
      const res = await fetch(`/api/present/live${apiSuffix}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setCanControl(Boolean(data.canControl));
      setControllerName(data.controllerName || null);
      if (data.state) {
        setStageState(data.state as LiveStageState);
        lastConfettiSeqRef.current = data.state.confettiSeq || 0;
      }
      if (Array.isArray(data.results) && data.results.length > 0) {
        setResults(data.results as QuestionResult[]);
      }
      if (data.standingsSummaries) {
        setStandingsSummaries(data.standingsSummaries as Record<string, string>);
      }
    } finally {
      setLoading(false);
    }
  }, [demoReady, apiSuffix]);

  useEffect(() => {
    loadFullLivePayload();
  }, [loadFullLivePayload]);

  // Poll tiny 120-byte state every 1s so EVERY phone stays synced in real time
  useEffect(() => {
    if (!demoReady) return;
    let active = true;
    let inFlight = false;

    const poll = async () => {
      if (!active || inFlight) return;
      if (typeof document !== "undefined" && document.hidden) return;
      if (Date.now() < localHoldUntilRef.current) return;

      inFlight = true;
      try {
        const res = await fetch(`/api/present/live/state${apiSuffix}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        const incoming = data?.state as LiveStageState | undefined;
        if (!incoming || !active) return;
        if (Date.now() < localHoldUntilRef.current) return;

        setStageState((prev) => {
          if (
            prev.isLive === incoming.isLive &&
            prev.slideIndex === incoming.slideIndex &&
            prev.stepIndex === incoming.stepIndex &&
            prev.zoomedCastingKey === incoming.zoomedCastingKey &&
            prev.confettiSeq === incoming.confettiSeq
          ) {
            return prev;
          }
          return incoming;
        });

        if (incoming.isLive && results.length === 0) {
          loadFullLivePayload();
        }
      } catch {
        // Ignore transient network hiccups
      } finally {
        inFlight = false;
      }
    };

    const interval = setInterval(poll, 1000);
    const onVisibility = () => {
      if (!document.hidden) poll();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [demoReady, apiSuffix, results.length, loadFullLivePayload]);

  const pushStatePatch = useCallback(
    async (patch: Partial<LiveStageState>) => {
      if (!canControl) return;
      localHoldUntilRef.current = Date.now() + 1600;
      setStageState((prev) => ({
        ...prev,
        ...patch,
      }));
      try {
        const res = await fetch(`/api/present/live/state${apiSuffix}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.state) {
            setStageState(data.state as LiveStageState);
          }
        }
      } catch {
        // Keep optimistic state
      }
    },
    [canControl, apiSuffix]
  );

  const slideIndex = stageState.slideIndex;
  const stepIndex = stageState.stepIndex;

  const steps = useMemo(
    () => getStepsForSlide(slideIndex, results),
    [slideIndex, results]
  );
  const clampedStepIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const activeStep: StepSpec | null = steps[clampedStepIndex] ?? null;

  const isFinalSlide = results.length > 0 && slideIndex === results.length;
  const currentResult =
    slideIndex >= 0 && slideIndex < results.length ? results[slideIndex] : null;
  const overallSummary = useMemo(
    () => computeOverallStandings(results),
    [results]
  );

  useEffect(() => {
    if (!stageState.isLive && !canControl) return;
    if (stageState.confettiSeq > lastConfettiSeqRef.current) {
      lastConfettiSeqRef.current = stageState.confettiSeq;
      fireCelebration(true);
    }
  }, [stageState.confettiSeq, stageState.isLive, canControl, fireCelebration]);

  useEffect(() => {
    if (!stageState.isLive && !canControl) return;
    if (!activeStep) return;
    if (
      activeStep.kind === "podium-1" ||
      activeStep.kind === "final-podium-1"
    ) {
      const key = `${slideIndex}:${activeStep.kind}`;
      if (lastCelebratedKeyRef.current !== key) {
        lastCelebratedKeyRef.current = key;
        const isGrand = activeStep.kind === "final-podium-1";
        const timer = setTimeout(() => fireCelebration(isGrand), 180);
        return () => clearTimeout(timer);
      }
    }
  }, [slideIndex, activeStep?.kind, stageState.isLive, canControl, fireCelebration]);

  const handleNext = useCallback(() => {
    if (!canControl) return;
    if (stageState.zoomedCastingKey) {
      pushStatePatch({ zoomedCastingKey: null });
      return;
    }
    if (!stageState.isLive) {
      pushStatePatch({
        isLive: true,
        slideIndex: -1,
        stepIndex: 0,
        zoomedCastingKey: null,
      });
      return;
    }
    if (slideIndex === -1) {
      if (results.length > 0) {
        pushStatePatch({ slideIndex: 0, stepIndex: 0, zoomedCastingKey: null });
      }
      return;
    }
    if (clampedStepIndex < steps.length - 1) {
      pushStatePatch({ stepIndex: clampedStepIndex + 1, zoomedCastingKey: null });
      return;
    }
    if (slideIndex < results.length) {
      pushStatePatch({
        slideIndex: slideIndex + 1,
        stepIndex: 0,
        zoomedCastingKey: null,
      });
      return;
    }
    pushStatePatch({ confettiSeq: (stageState.confettiSeq || 0) + 1 });
  }, [
    canControl,
    stageState.zoomedCastingKey,
    stageState.isLive,
    stageState.confettiSeq,
    slideIndex,
    clampedStepIndex,
    steps.length,
    results.length,
    pushStatePatch,
  ]);

  const handlePrev = useCallback(() => {
    if (!canControl) return;
    if (stageState.zoomedCastingKey) {
      pushStatePatch({ zoomedCastingKey: null });
      return;
    }
    if (slideIndex <= -1) return;
    if (clampedStepIndex > 0) {
      pushStatePatch({ stepIndex: clampedStepIndex - 1, zoomedCastingKey: null });
      return;
    }
    if (slideIndex === 0) {
      pushStatePatch({ slideIndex: -1, stepIndex: 0, zoomedCastingKey: null });
      return;
    }
    const prevSlide = slideIndex - 1;
    const prevSteps = getStepsForSlide(prevSlide, results);
    pushStatePatch({
      slideIndex: prevSlide,
      stepIndex: Math.max(0, prevSteps.length - 1),
      zoomedCastingKey: null,
    });
  }, [
    canControl,
    stageState.zoomedCastingKey,
    slideIndex,
    clampedStepIndex,
    results,
    pushStatePatch,
  ]);

  const handleCopyShareLink = useCallback(async () => {
    const suffix = isDemo ? "?demo=1" : "";
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/present/live${suffix}`
        : `${APP_URL}/present/live${suffix}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      window.prompt("카톡방에 공유할 라이브 링크를 복사해 주세요:", url);
    }
  }, [isDemo]);

  // Shared outer rotated canvas wrapper so BOTH lobby and active live show default to clean horizontal landscape!
  const stageStyle: React.CSSProperties = isCssRotated
    ? {
        position: "fixed",
        top: "50%",
        left: "50%",
        width: "100dvh",
        height: "100vw",
        transform: "translate(-50%, -50%) rotate(90deg)",
        transformOrigin: "center center",
      }
    : {
        width: "100vw",
        height: "100dvh",
      };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-[#07080D] flex items-center justify-center">
        <div className="w-10 h-10 rounded-full border-2 border-[#1EC8FF] border-t-transparent animate-spin" />
      </div>
    );
  }

  // ================= WAITING LOBBY (!isLive) =================
  if (!stageState.isLive) {
    return (
      <div className="fixed inset-0 bg-[#07080D] overflow-hidden">
        <div
          style={stageStyle}
          className="relative overflow-hidden bg-[#07080D] noise-overlay text-white flex flex-col justify-between px-5 py-3 select-none"
        >
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[300px] rounded-full bg-[#1EC8FF]/22 blur-[120px]" />
            <div className="absolute bottom-0 right-0 w-72 h-72 rounded-full bg-[#FFD600]/16 blur-[110px]" />
          </div>

          <header className="relative z-10 flex items-center justify-between gap-2 shrink-0">
            <Link
              href="/home"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.07] text-xs font-bold text-zinc-300"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              홈으로
            </Link>
            <div className="flex items-center gap-2">
              {isPortraitViewport && (
                <button
                  type="button"
                  onClick={() => setLandscapeMode((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/15 text-[11px] font-bold text-zinc-200"
                >
                  <RotateCw className="w-3 h-3" />
                  {landscapeMode ? "세로로 보기" : "가로로 보기"}
                </button>
              )}
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.07] border border-white/15 text-[11px] font-black text-[#7CEBFF]">
                <Radio className="w-3.5 h-3.5 animate-pulse text-[#1EC8FF]" />
                {isDemo ? "🧪 테스트 대기 중" : "실시간 연동 대기 중"}
              </span>
            </div>
          </header>

          <main
            className={`relative z-10 flex-1 min-h-0 flex items-center justify-center gap-6 ${
              isHorizontal
                ? "flex-row max-w-3xl w-full mx-auto px-4"
                : "flex-col text-center"
            }`}
          >
            <div
              className={`space-y-2.5 ${
                isHorizontal ? "flex-1 text-left" : "text-center"
              }`}
            >
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#1EC8FF]/14 border border-[#1EC8FF]/35 text-[11px] font-black text-[#7CEBFF]">
                <Sparkles className="w-3.5 h-3.5" />
                2026 수영모임 송년회 어워즈 LIVE
              </div>

              <h1
                className={`font-poster font-extrabold leading-[0.88] tracking-tight ${
                  isHorizontal ? "text-5xl sm:text-6xl" : "text-6xl"
                }`}
              >
                <span className="block text-white">2026</span>
                <span className="block bg-gradient-to-r from-[#2B8CFF] via-[#1EC8FF] to-[#FFD600] bg-clip-text text-transparent">
                  SPLASH
                </span>
              </h1>
              <p className="text-sm font-bold text-zinc-300 break-keep leading-relaxed">
                {canControl
                  ? "라이브를 시작하면 입장한 모든 사람의 폰이 똑같이 넘어가요!"
                  : "잠시 후 어워즈 발표가 시작됩니다! 화면을 그대로 켜두고 기다려 주세요 🫧"}
              </p>
            </div>

            {canControl ? (
              <div
                className={`space-y-2.5 ${
                  isHorizontal ? "w-72 shrink-0" : "w-full max-w-xs"
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    pushStatePatch({
                      isLive: true,
                      slideIndex: -1,
                      stepIndex: 0,
                      zoomedCastingKey: null,
                    })
                  }
                  className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#1EC8FF] to-[#2B8CFF] text-black font-black text-base shadow-[0_12px_36px_rgba(30,200,255,0.45)] active:scale-95 transition-all flex items-center justify-center gap-2"
                >
                  <Radio className="w-5 h-5" />
                  라이브 발표 시작하기
                </button>

                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="w-full py-2.5 rounded-full bg-white/[0.08] border border-white/15 text-white font-black text-xs active:scale-95 transition-all flex items-center justify-center gap-1.5"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-4 h-4 text-[#1EC8FF]" />
                      공유 링크 복사 완료!
                    </>
                  ) : (
                    <>
                      <Share2 className="w-4 h-4 text-[#1EC8FF]" />
                      {isDemo ? "테스트 링크 복사" : "시청용 링크 복사 (카톡 공유)"}
                    </>
                  )}
                </button>

                {!isDemo ? (
                  <a
                    href="/present/live?demo=1"
                    className="w-full py-2.5 rounded-full bg-[#FFD600]/14 border border-[#FFD600]/35 text-[#FFE875] font-black text-xs active:scale-95 transition-all flex items-center justify-center gap-1.5"
                  >
                    🧪 가상 데이터로 미리 연습하기
                  </a>
                ) : (
                  <a
                    href="/present/live"
                    className="w-full py-2.5 rounded-full bg-[#1EC8FF]/14 border border-[#1EC8FF]/35 text-[#7CEBFF] font-black text-xs active:scale-95 transition-all flex items-center justify-center gap-1.5"
                  >
                    실제 본방 라이브로 돌아가기
                  </a>
                )}

                <p className="text-[10px] font-semibold text-zinc-500 text-center">
                  {isDemo
                    ? "🧪 테스트 모드 · 실제 데이터를 건드리지 않아요"
                    : `컨트롤 권한: 김민재 · 원지영 (${controllerName})`}
                </p>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2.5 px-5 py-3 rounded-2xl bg-white/[0.05] border border-white/10 text-xs font-bold text-zinc-300 shrink-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#1EC8FF] animate-ping" />
                진행자가 시작하면 자동 전환돼요
              </div>
            )}
          </main>

          <div className="text-center text-[10px] font-display font-bold tracking-[0.2em] uppercase text-zinc-600 shrink-0">
            2026 SPLASH LIVE SYNC
          </div>
        </div>
      </div>
    );
  }

  // ================= ACTIVE LIVE SHOW =================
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

  const revealedPlaces = getRevealedPlacesForStep(activeStep?.kind);

  const showPodiumStage =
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
  const zoomedCasting = stageState.zoomedCastingKey
    ? castingCards.find((c) => c.key === stageState.zoomedCastingKey) || null
    : null;
  const freeMessages = currentResult
    ? shuffleFreeMessages(currentResult.freeResponses)
    : [];

  const nextLabel = getNextActionLabel(
    slideIndex,
    clampedStepIndex,
    steps,
    results.length
  );

  const allowTapAdvance =
    canControl &&
    (slideIndex === -1 ||
      activeStep?.kind === "question" ||
      activeStep?.kind === "podium-3" ||
      activeStep?.kind === "podium-2" ||
      activeStep?.kind === "podium-1" ||
      activeStep?.kind === "casting-item" ||
      activeStep?.kind === "free-item" ||
      activeStep?.kind === "final-intro" ||
      activeStep?.kind === "final-podium-3" ||
      activeStep?.kind === "final-podium-2" ||
      activeStep?.kind === "final-podium-1");

  return (
    <div className="fixed inset-0 bg-[#07080D] overflow-hidden">
      <div
        style={stageStyle}
        className="relative overflow-hidden bg-[#07080D] noise-overlay text-white flex flex-col select-none"
      >
        {/* Ambient Stage Lighting */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[300px] rounded-full blur-[130px] transition-colors duration-700 opacity-30"
            style={{ backgroundColor: ambientColor }}
          />
          <div className="absolute -bottom-24 right-0 w-72 h-72 rounded-full bg-[#2B8CFF]/15 blur-[120px]" />
        </div>

        {/* ================= SLIM TOP LIVE BAR ================= */}
        <header
          className={`relative z-40 shrink-0 border-b border-white/[0.08] bg-black/65 backdrop-blur-xl ${
            isHorizontal ? "px-5 py-1.5 space-y-1" : "pt-safe px-3.5 py-2 space-y-2"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FF2E54]/20 border border-[#FF2E54]/45 text-[10px] font-black tracking-wider text-[#FF7A93] shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FF2E54] animate-pulse" />
                {isDemo ? "TEST LIVE" : "LIVE"}
              </span>
              {isDemo && (
                <span className="px-2 py-0.5 rounded-full bg-[#FFD600]/20 border border-[#FFD600]/45 text-[10px] font-black text-[#FFE875] shrink-0">
                  🧪 가상
                </span>
              )}
              <span className="font-display text-xs font-black text-zinc-200 truncate tabular-nums">
                {slideIndex === -1
                  ? "2026 SPLASH"
                  : isFinalSlide
                  ? "GRAND FINALE"
                  : `AWARD ${String(slideIndex + 1).padStart(2, "0")} / ${String(
                      results.length
                    ).padStart(2, "0")}`}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isPortraitViewport && (
                <button
                  type="button"
                  onClick={() => setLandscapeMode((v) => !v)}
                  className="px-2 py-0.5 rounded-full bg-white/[0.07] border border-white/12 text-[10px] font-bold text-zinc-300 flex items-center gap-1"
                >
                  <RotateCw className="w-3 h-3" />
                  {landscapeMode ? "세로" : "가로"}
                </button>
              )}
              {canControl && (
                <>
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/12 text-[11px] font-black text-[#7CEBFF] flex items-center gap-1 active:scale-95"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3 h-3" />
                        복사됨
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3 h-3" />
                        공유
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      pushStatePatch({ isLive: false, zoomedCastingKey: null })
                    }
                    className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[10px] font-bold text-zinc-400 active:scale-95"
                  >
                    대기
                  </button>
                </>
              )}
              <Link
                href="/home"
                className="px-2 py-0.5 rounded-full bg-white/[0.06] text-[10px] font-bold text-zinc-300"
              >
                나가기
              </Link>
            </div>
          </div>

          {slideIndex >= 0 && (
            <div className="flex items-center gap-1">
              {results.map((r, idx) => (
                <button
                  key={r.question.id}
                  type="button"
                  disabled={!canControl}
                  onClick={() =>
                    canControl &&
                    pushStatePatch({
                      slideIndex: idx,
                      stepIndex: 0,
                      zoomedCastingKey: null,
                    })
                  }
                  className={`h-1.5 flex-1 rounded-full transition-all ${
                    idx === slideIndex
                      ? "bg-white shadow-[0_0_10px_white]"
                      : idx < slideIndex
                      ? "bg-[#1EC8FF]"
                      : "bg-white/15"
                  }`}
                />
              ))}
              {results.length > 0 && (
                <button
                  type="button"
                  disabled={!canControl}
                  onClick={() =>
                    canControl &&
                    pushStatePatch({
                      slideIndex: results.length,
                      stepIndex: 0,
                      zoomedCastingKey: null,
                    })
                  }
                  className={`h-1.5 flex-[1.4] rounded-full transition-all ${
                    isFinalSlide
                      ? "bg-[#FFD600] shadow-[0_0_12px_rgba(255,214,0,0.9)]"
                      : "bg-[#FFD600]/30"
                  }`}
                />
              )}
            </div>
          )}
        </header>

        {/* ================= MAIN FULL-BLEED HORIZONTAL STAGE ================= */}
        <main
          onClick={(e) => {
            if (!allowTapAdvance) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = isCssRotated
              ? (e.clientY - rect.top) / rect.height
              : (e.clientX - rect.left) / rect.width;
            if (ratio < 0.25) handlePrev();
            else handleNext();
          }}
          className="relative z-10 flex-1 min-h-0 w-full flex flex-col overflow-hidden"
        >
          {/* ---------- 0. OPENING COVER ---------- */}
          {slideIndex === -1 && (
            <motion.div
              key="m-opening"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25 }}
              className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-4"
            >
              <div className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-white/[0.07] border border-white/15 text-xs font-extrabold text-[#1EC8FF]">
                <Sparkles className="w-3.5 h-3.5" />
                {`2026 수영모임 송년회 · ${ALLOWED_MEMBERS.length}명`}
              </div>

              <div className="space-y-1.5">
                <h1
                  className={`font-poster font-extrabold leading-[0.88] tracking-tight ${
                    isHorizontal ? "text-6xl sm:text-7xl" : "text-7xl"
                  }`}
                >
                  <span className="text-white">2026 </span>
                  <span className="bg-gradient-to-r from-[#2B8CFF] via-[#1EC8FF] to-[#FFD600] bg-clip-text text-transparent">
                    SPLASH
                  </span>
                </h1>
                <p className="text-lg sm:text-xl font-black text-zinc-200">
                  송년회 어워즈 결과 발표 🥂
                </p>
              </div>

              {canControl ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNext();
                  }}
                  className="mt-1 px-9 py-3.5 rounded-full bg-[#1EC8FF] text-black font-black text-base shadow-[0_12px_40px_rgba(30,200,255,0.45)] active:scale-95 transition-all flex items-center gap-2"
                >
                  <PartyPopper className="w-5 h-5" />
                  시상식 시작하기
                </button>
              ) : (
                <p className="text-sm font-bold text-zinc-400">
                  잠시 후 첫 번째 부문이 공개됩니다! 👀
                </p>
              )}
            </motion.div>
          )}

          {/* ---------- 1. FULL-SCREEN QUESTION ---------- */}
          {currentResult && activeStep?.kind === "question" && (
            <motion.div
              key={`mq-${currentResult.question.id}`}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25 }}
              className="flex-1 flex flex-col p-3"
            >
              <div
                className={`relative flex-1 rounded-[26px] bg-gradient-to-br ${activePalette.gradient} border border-white/25 overflow-hidden flex flex-col items-center justify-center px-8 text-center shadow-2xl`}
                style={{ boxShadow: `0 22px 64px -16px ${activePalette.glow}` }}
              >
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/20 to-black/10" />
                <span
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute -right-4 -bottom-6 font-poster text-[160px] font-extrabold leading-none text-white/[0.11] tracking-tighter"
                >
                  {String(slideIndex + 1).padStart(2, "0")}
                </span>

                <div className="relative z-10 space-y-3.5 max-w-3xl">
                  <span className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/20 font-display text-xs sm:text-sm font-black tracking-[0.16em] uppercase text-white">
                    AWARD {String(slideIndex + 1).padStart(2, "0")} /{" "}
                    {String(results.length).padStart(2, "0")}
                  </span>

                  <h2
                    className={`${
                      isHorizontal ? "text-2xl sm:text-4xl" : "text-3xl"
                    } font-black text-white leading-[1.28] tracking-tight break-keep`}
                    style={{ textShadow: "0 3px 20px rgba(0,0,0,0.45)" }}
                  >
                    {currentResult.question.text}
                  </h2>

                  {currentResult.totalVotes > 0 && (
                    <p className="text-xs sm:text-sm font-extrabold text-white/80 tabular-nums">
                      총 {currentResult.totalVotes}표 집계 완료
                    </p>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* ---------- 2. FULL-SCREEN PODIUM (3rd -> 2nd -> 1st) + REASON POPUPS ---------- */}
          {currentResult && showPodiumStage && (
            <div
              key={`mpodium-${currentResult.question.id}`}
              className="flex-1 min-h-0 flex flex-col px-4 pt-2 pb-0"
            >
              <div
                className={`shrink-0 rounded-2xl bg-white/[0.05] border border-white/[0.1] px-4 ${
                  isHorizontal
                    ? "py-1.5 flex items-center justify-center gap-3"
                    : "py-2.5 text-center space-y-0.5"
                }`}
              >
                <span
                  className="inline-block font-display text-[10px] font-black tracking-[0.16em] uppercase shrink-0"
                  style={{ color: activePalette.accent }}
                >
                  AWARD {String(slideIndex + 1).padStart(2, "0")} ·{" "}
                  {currentResult.totalVotes}표
                </span>
                <h2
                  className={`font-black text-white leading-snug ${
                    isHorizontal ? "text-sm sm:text-base truncate" : "text-base break-keep"
                  }`}
                >
                  {currentResult.question.text}
                </h2>
              </div>

              <div className="flex-1 min-h-0 flex items-end pt-2 max-w-5xl w-full mx-auto">
                <div
                  className={`w-full h-full grid grid-cols-3 items-end ${
                    isHorizontal ? "gap-5" : "gap-2.5"
                  }`}
                >
                  <LivePodiumColumn
                    place={2}
                    names={secondGroup.map((c) => c.name)}
                    primaryMetric={
                      secondGroup[0] ? `${secondGroup[0].count}표` : ""
                    }
                    secondaryMetric={
                      secondGroup[0] ? `${secondGroup[0].percentage}%` : undefined
                    }
                    revealed={revealedPlaces.show2}
                    animateRise={revealedPlaces.justRevealed === 2}
                    isHorizontal={isHorizontal}
                  />
                  <LivePodiumColumn
                    place={1}
                    names={firstGroup.map((c) => c.name)}
                    primaryMetric={
                      firstGroup[0] ? `${firstGroup[0].count}표` : ""
                    }
                    secondaryMetric={
                      firstGroup[0] ? `${firstGroup[0].percentage}%` : undefined
                    }
                    revealed={revealedPlaces.show1}
                    animateRise={revealedPlaces.justRevealed === 1}
                    isHorizontal={isHorizontal}
                  />
                  <LivePodiumColumn
                    place={3}
                    names={thirdGroup.map((c) => c.name)}
                    primaryMetric={
                      thirdGroup[0] ? `${thirdGroup[0].count}표` : ""
                    }
                    secondaryMetric={
                      thirdGroup[0] ? `${thirdGroup[0].percentage}%` : undefined
                    }
                    revealed={revealedPlaces.show3}
                    animateRise={revealedPlaces.justRevealed === 3}
                    isHorizontal={isHorizontal}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ---------- 3. OTHER RANKINGS & OPINIONS (4th+) ---------- */}
          {currentResult && activeStep?.kind === "others" && (
            <motion.div
              key={`mothers-${currentResult.question.id}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="flex-1 min-h-0 flex flex-col px-5 pt-2.5 pb-2 gap-2 max-w-6xl w-full mx-auto"
            >
              <div className="shrink-0 flex items-center justify-between gap-2">
                <span
                  className="px-3 py-0.5 rounded-full font-display text-xs font-black text-black"
                  style={{ backgroundColor: activePalette.accent }}
                >
                  기타 등수 & 의견
                </span>
                <span className="text-xs font-bold text-zinc-400 tabular-nums">
                  4위 이하 {restCandidates.length}명
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto pb-1">
                <div
                  className={`grid gap-2.5 ${
                    isHorizontal ? "grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  {restCandidates.map((cand) => {
                    const p = getPalette(cand.card_theme);
                    return (
                      <div
                        key={cand.name}
                        className="rounded-2xl bg-[#131520]/95 border border-white/[0.11] p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="px-2 py-0.5 rounded-lg font-display text-xs font-black text-black tabular-nums"
                              style={{ backgroundColor: p.accent }}
                            >
                              {cand.rank}위
                            </span>
                            <span className="text-lg font-black text-white">
                              {cand.name}
                            </span>
                          </div>
                          <span
                            className="font-display text-sm font-black tabular-nums"
                            style={{ color: p.accent }}
                          >
                            {cand.count}표
                          </span>
                        </div>

                        {cand.reasons.length > 0 && (
                          <div className="space-y-1.5">
                            {cand.reasons.map((r, rIdx) => (
                              <p
                                key={rIdx}
                                className="rounded-xl bg-white/[0.05] border border-white/[0.07] px-3 py-2 text-sm font-bold text-zinc-100 leading-snug whitespace-pre-wrap break-keep"
                              >
                                “{r}”
                              </p>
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

          {/* ---------- 4-0. Q7 CASTING SPOTLIGHT (ONE BY ONE!) ---------- */}
          {currentResult &&
            activeStep?.kind === "casting-item" &&
            (() => {
              const idx = activeStep.itemIndex ?? 0;
              const card = castingCards[idx];
              if (!card) return null;
              const p = getPalette(idx);
              const img = safeImageUrl(card.imageUrl);
              return (
                <motion.div
                  key={`mcast-item-${card.key}`}
                  initial={{ opacity: 0, scale: 0.94, y: 14 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ type: "spring", stiffness: 230, damping: 22 }}
                  className="flex-1 min-h-0 flex items-center justify-center p-3.5"
                >
                  <div
                    className={`relative w-full ${
                      isHorizontal
                        ? "max-w-3xl flex-row text-left gap-6 p-5"
                        : "max-w-md flex-col text-center gap-4 p-5"
                    } max-h-full rounded-[28px] bg-gradient-to-b from-[#161926]/98 via-[#11131D]/98 to-[#0B0C13]/98 border-2 flex items-center shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-y-auto`}
                    style={{ borderColor: `${p.accent}60` }}
                  >
                    <div
                      className="pointer-events-none absolute top-0 inset-x-0 h-[3px]"
                      style={{
                        background: `linear-gradient(90deg, transparent, ${p.accent}, transparent)`,
                      }}
                    />
                    <div
                      className={`${
                        isHorizontal ? "w-36 sm:w-44" : "w-44"
                      } aspect-[3/4] shrink-0 rounded-2xl overflow-hidden bg-black/60 border border-white/15 flex items-center justify-center shadow-xl`}
                    >
                      {img ? (
                        <img
                          src={img}
                          alt={card.matchedName || card.targetName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Clapperboard className="w-12 h-12 text-zinc-600" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div
                        className={`flex flex-wrap items-center gap-2 ${
                          isHorizontal ? "justify-start" : "justify-center"
                        }`}
                      >
                        <span
                          className="px-3 py-0.5 rounded-full font-display text-xs font-black text-black tabular-nums"
                          style={{ backgroundColor: p.accent }}
                        >
                          CAST {String(idx + 1).padStart(2, "0")} /{" "}
                          {String(castingCards.length).padStart(2, "0")}
                        </span>
                        {card.workTitle && (
                          <span className="px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/15 text-xs font-black text-zinc-200">
                            {card.workTitle}
                          </span>
                        )}
                      </div>

                      <h3 className="text-2xl sm:text-3xl font-black text-white leading-tight break-keep">
                        <span>{card.targetName}</span>
                        {card.matchedName && (
                          <>
                            <span className="mx-2" style={{ color: p.accent }}>
                              →
                            </span>
                            <span style={{ color: p.accent }}>
                              {card.matchedName}
                            </span>
                          </>
                        )}
                      </h3>

                      {card.reason && (
                        <p className="rounded-2xl bg-white/[0.05] border border-white/[0.1] px-4 py-3 text-base sm:text-lg font-bold text-zinc-100 leading-relaxed whitespace-pre-wrap break-keep">
                          “{card.reason}”
                        </p>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })()}

          {/* ---------- 4. Q7 CASTING BOARD ---------- */}
          {currentResult && activeStep?.kind === "casting-board" && (
            <motion.div
              key={`mcast-${currentResult.question.id}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="flex-1 min-h-0 flex flex-col px-5 pt-2.5 pb-2 gap-2 max-w-6xl w-full mx-auto"
            >
              <div className="shrink-0 flex items-center justify-between gap-2">
                <span className="px-3 py-0.5 rounded-full bg-[#1EC8FF] text-black font-display text-xs font-black">
                  CASTING BOARD
                </span>
                <span className="text-xs font-bold text-zinc-400">
                  {canControl
                    ? "카드 탭하면 다같이 확대!"
                    : `총 ${castingCards.length}장`}
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto pb-1">
                <div
                  className={`grid gap-2.5 ${
                    isHorizontal ? "grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  {castingCards.map((card, idx) => {
                    const p = getPalette(idx);
                    const img = safeImageUrl(card.imageUrl);
                    return (
                      <button
                        key={card.key}
                        type="button"
                        disabled={!canControl}
                        onClick={() =>
                          canControl &&
                          pushStatePatch({ zoomedCastingKey: card.key })
                        }
                        className="w-full text-left rounded-2xl bg-[#131520]/95 border border-white/[0.11] p-3 flex gap-3 items-stretch active:scale-[0.99] transition-all"
                      >
                        <div className="w-16 aspect-[3/4] shrink-0 rounded-xl overflow-hidden bg-black/50 border border-white/10 flex items-center justify-center">
                          {img ? (
                            <img
                              src={img}
                              alt={card.matchedName || card.targetName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Clapperboard className="w-5 h-5 text-zinc-600" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 flex flex-col justify-between gap-1">
                          <div>
                            <div className="text-sm font-black text-white leading-tight break-keep">
                              {card.targetName}
                              {card.matchedName && (
                                <>
                                  <span
                                    className="mx-1"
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
                              <p className="text-[11px] font-bold text-zinc-400 truncate">
                                {card.workTitle}
                              </p>
                            )}
                          </div>
                          {card.reason && (
                            <p className="text-xs font-semibold text-zinc-200 leading-snug break-keep line-clamp-2">
                              “{card.reason}”
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {/* ---------- 5-0. Q12 FINALE MESSAGE SPOTLIGHT (ONE BY ONE!) ---------- */}
          {currentResult &&
            activeStep?.kind === "free-item" &&
            (() => {
              const idx = activeStep.itemIndex ?? 0;
              const msg = freeMessages[idx];
              if (!msg) return null;
              const accent = FINALE_ACCENTS[idx % FINALE_ACCENTS.length];
              return (
                <motion.div
                  key={`mfree-item-${idx}`}
                  initial={{ opacity: 0, scale: 0.94, y: 14 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ type: "spring", stiffness: 230, damping: 22 }}
                  className="flex-1 min-h-0 flex items-center justify-center p-4"
                >
                  <div
                    className={`relative w-full ${
                      isHorizontal ? "max-w-3xl px-8 py-6" : "max-w-lg px-7 py-8"
                    } max-h-full overflow-y-auto rounded-[28px] bg-gradient-to-b from-[#161926]/98 via-[#11131D]/98 to-[#0B0C13]/98 border-2 flex flex-col justify-between gap-4 shadow-[0_24px_80px_rgba(0,0,0,0.75)]`}
                    style={{ borderColor: `${accent.color}55` }}
                  >
                    <div
                      className="pointer-events-none absolute top-0 inset-x-0 h-[3px]"
                      style={{
                        background: `linear-gradient(90deg, transparent, ${accent.color}, transparent)`,
                      }}
                    />

                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span
                        className="font-display text-xs font-black tracking-[0.16em] uppercase"
                        style={{ color: accent.color }}
                      >
                        2026 SPLASH FINALE
                      </span>
                      <span className="font-display text-xs font-black text-zinc-400 tabular-nums">
                        {String(idx + 1).padStart(2, "0")} /{" "}
                        {String(freeMessages.length).padStart(2, "0")}
                      </span>
                    </div>

                    <p
                      className={`relative z-10 ${
                        isHorizontal ? "text-xl sm:text-2xl" : "text-2xl"
                      } font-bold text-white leading-[1.58] whitespace-pre-wrap break-keep`}
                    >
                      {msg}
                    </p>

                    <div className="relative z-10 pt-2.5 border-t border-white/[0.08]">
                      <span className="font-display text-[10px] font-black tracking-[0.2em] uppercase text-zinc-500">
                        2026 SPLASH
                      </span>
                    </div>
                  </div>
                </motion.div>
              );
            })()}

          {/* ---------- 5. Q12 FINALE MESSAGE WALL ---------- */}
          {currentResult && activeStep?.kind === "free-wall" && (
            <motion.div
              key={`mfree-${currentResult.question.id}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="flex-1 min-h-0 flex flex-col px-5 pt-2.5 pb-2 gap-2 max-w-6xl w-full mx-auto"
            >
              <div className="shrink-0 flex items-center justify-between gap-2">
                <span className="px-3 py-0.5 rounded-full bg-[#1EC8FF] text-black font-display text-xs font-black">
                  2026 SPLASH FINALE
                </span>
                <span className="text-xs font-bold text-zinc-300 tabular-nums">
                  총 {freeMessages.length}개
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto pb-1">
                <div
                  className={`${
                    isHorizontal ? "columns-2" : "columns-1"
                  } gap-3`}
                >
                  {freeMessages.map((msg, idx) => {
                    const accent = FINALE_ACCENTS[idx % FINALE_ACCENTS.length];
                    return (
                      <div
                        key={idx}
                        className="relative mb-3 break-inside-avoid overflow-hidden rounded-[20px] bg-gradient-to-b from-[#161926]/95 via-[#11131D]/95 to-[#0D0F16]/95 border border-white/[0.1] px-4 pt-4 pb-3.5"
                      >
                        <div
                          className="pointer-events-none absolute top-0 inset-x-0 h-[2px] opacity-85"
                          style={{
                            background: `linear-gradient(90deg, transparent, ${accent.color}, transparent)`,
                          }}
                        />
                        <div className="relative z-10 flex flex-col gap-3">
                          <p className="text-sm sm:text-base font-bold text-zinc-100 leading-[1.6] whitespace-pre-wrap break-keep">
                            {msg}
                          </p>
                          <div className="pt-2 border-t border-white/[0.07]">
                            <span className="font-display text-[9px] font-black tracking-[0.2em] uppercase text-zinc-500">
                              2026 SPLASH
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {/* ---------- 6. FINAL STANDINGS INTRO ---------- */}
          {isFinalSlide && activeStep?.kind === "final-intro" && (
            <motion.div
              key="mfinal-intro"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25 }}
              className="flex-1 flex flex-col p-3"
            >
              <div className="relative flex-1 rounded-[26px] bg-gradient-to-br from-[#3A2B00] via-[#171525] to-[#0B1C2E] border-2 border-[#FFD600]/40 overflow-hidden flex flex-col items-center justify-center px-6 text-center space-y-3 shadow-2xl">
                <div className="pointer-events-none absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-transparent via-[#FFD600] to-transparent" />
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#FFD600]/18 border border-[#FFD600]/45 font-display text-xs font-black tracking-[0.16em] uppercase text-[#FFE875]">
                  <Trophy className="w-3.5 h-3.5" />
                  GRAND FINALE
                </span>
                <h2
                  className={`${
                    isHorizontal ? "text-3xl sm:text-4xl" : "text-4xl"
                  } font-black text-white leading-[1.16] break-keep`}
                >
                  2026 SPLASH{" "}
                  <span className="bg-gradient-to-r from-[#FFE875] via-[#FFD600] to-[#1EC8FF] bg-clip-text text-transparent">
                    종합 최종 순위 🏆
                  </span>
                </h2>
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm font-extrabold text-zinc-200 tabular-nums">
                  <span className="px-3 py-1 rounded-xl bg-[#FFD600]/14 border border-[#FFD600]/30 text-[#FFE875]">
                    🥇 3점 · 🥈 2점 · 🥉 1점
                  </span>
                  <span className="text-zinc-400">
                    Q1–Q{overallSummary.countedQuestions} 합산 · Q7 최다 언급 순
                  </span>
                </div>
              </div>
            </motion.div>
          )}

          {/* ---------- 7. FINAL STANDINGS PODIUM (3rd -> 2nd -> 1st) ---------- */}
          {isFinalSlide && showFinalPodium && (
            <div
              key="mfinal-podium"
              className="flex-1 min-h-0 flex flex-col px-4 pt-2 pb-0"
            >
              <div
                className={`shrink-0 rounded-2xl bg-[#FFD600]/[0.08] border border-[#FFD600]/30 px-4 ${
                  isHorizontal
                    ? "py-1.5 flex items-center justify-center gap-3"
                    : "py-2.5 text-center space-y-0.5"
                }`}
              >
                <span className="font-display text-[10px] font-black tracking-[0.16em] uppercase text-[#FFE875]">
                  GRAND FINALE · 🥇3 🥈2 🥉1
                </span>
                <h2 className="text-sm sm:text-base font-black text-white">
                  2026 SPLASH 종합 최종 1·2·3위 🏆
                </h2>
              </div>

              <div className="flex-1 min-h-0 flex items-end pt-2 max-w-5xl w-full mx-auto">
                <div
                  className={`w-full h-full grid grid-cols-3 items-end ${
                    isHorizontal ? "gap-5" : "gap-2.5"
                  }`}
                >
                  <LivePodiumColumn
                    place={2}
                    names={finalSecond.map((m) => m.name)}
                    primaryMetric={
                      finalSecond[0] ? `${finalSecond[0].points}점` : ""
                    }
                    secondaryMetric={
                      finalSecond.length === 1
                        ? `🥇${finalSecond[0].gold} 🥈${finalSecond[0].silver} 🥉${finalSecond[0].bronze}`
                        : undefined
                    }
                    revealed={revealedPlaces.show2}
                    animateRise={revealedPlaces.justRevealed === 2}
                    isHorizontal={isHorizontal}
                  />
                  <LivePodiumColumn
                    place={1}
                    names={finalFirst.map((m) => m.name)}
                    primaryMetric={
                      finalFirst[0] ? `${finalFirst[0].points}점` : ""
                    }
                    secondaryMetric={
                      finalFirst.length === 1
                        ? `🥇${finalFirst[0].gold} 🥈${finalFirst[0].silver} 🥉${finalFirst[0].bronze}`
                        : undefined
                    }
                    revealed={revealedPlaces.show1}
                    animateRise={revealedPlaces.justRevealed === 1}
                    isHorizontal={isHorizontal}
                  />
                  <LivePodiumColumn
                    place={3}
                    names={finalThird.map((m) => m.name)}
                    primaryMetric={
                      finalThird[0] ? `${finalThird[0].points}점` : ""
                    }
                    secondaryMetric={
                      finalThird.length === 1
                        ? `🥇${finalThird[0].gold} 🥈${finalThird[0].silver} 🥉${finalThird[0].bronze}`
                        : undefined
                    }
                    revealed={revealedPlaces.show3}
                    animateRise={revealedPlaces.justRevealed === 3}
                    isHorizontal={isHorizontal}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ---------- 8. FINAL FULL LEADERBOARD ---------- */}
          {isFinalSlide && activeStep?.kind === "final-board" && (
            <motion.div
              key="mfinal-board"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="flex-1 min-h-0 flex flex-col px-5 pt-2.5 pb-2 gap-2 max-w-6xl w-full mx-auto"
            >
              <div className="shrink-0 flex items-center justify-between gap-2">
                <span className="px-3 py-0.5 rounded-full bg-[#FFD600] text-black font-display text-xs font-black">
                  전체 메달 순위표
                </span>
                <span className="text-xs font-bold text-zinc-400 tabular-nums">
                  {overallSummary.standings.length}명
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto pb-1">
                <div
                  className={`grid gap-2.5 ${
                    isHorizontal ? "grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  {overallSummary.standings.map((member: OverallStanding) => {
                    const p = getPalette(member.card_theme);
                    const isTop1 = member.rank === 1;
                    const isTop2 = member.rank === 2;
                    const isTop3 = member.rank === 3;
                    const summaryText = standingsSummaries[member.name];

                    const badgeClass = isTop1
                      ? "bg-[#FFD600] text-black"
                      : isTop2
                      ? "bg-[#CBD5E1] text-black"
                      : isTop3
                      ? "bg-[#FB923C] text-black"
                      : "bg-white/[0.07] text-zinc-300 border border-white/10";

                    return (
                      <div
                        key={member.name}
                        className={`rounded-2xl px-3.5 py-2.5 border space-y-1.5 ${
                          isTop1
                            ? "bg-[#FFD600]/[0.1] border-[#FFD600]/40"
                            : isTop2
                            ? "bg-white/[0.06] border-white/[0.16]"
                            : isTop3
                            ? "bg-[#FB923C]/[0.07] border-[#FB923C]/28"
                            : "bg-white/[0.03] border-white/[0.08]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-xl font-display text-xs font-black flex items-center justify-center shrink-0 tabular-nums ${badgeClass}`}
                            >
                              {member.rank}
                            </span>
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: p.accent }}
                            />
                            <span className="text-base font-black text-white truncate">
                              {member.name}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 tabular-nums">
                            <span className="text-xs font-bold text-zinc-300">
                              🥇{member.gold} 🥈{member.silver} 🥉{member.bronze}
                            </span>
                            <span
                              className={`min-w-[40px] text-right font-display text-base font-black ${
                                isTop1 ? "text-[#FFD600]" : "text-white"
                              }`}
                            >
                              {member.points}점
                            </span>
                          </div>
                        </div>

                        {summaryText && (
                          <p className="text-xs font-semibold text-zinc-200 leading-snug break-keep pl-9">
                            {summaryText}
                          </p>
                        )}

                        {member.details.length > 0 && (
                          <div className="pl-9 flex flex-wrap gap-1">
                            {member.details.map((d) => (
                              <span
                                key={`${member.name}-mq${d.questionNumber}`}
                                className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-[10px] font-bold text-zinc-300 tabular-nums"
                              >
                                Q{d.questionNumber}
                                {MEDAL_EMOJI[d.medal]}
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

        {/* ================= OVERLAY POPUPS (positioned relative to rotated stage!) ================= */}
        {currentResult && activeStep?.kind === "reason-3" && thirdGroup.length > 0 && (
          <LiveReasonPopup
            place={3}
            candidates={thirdGroup}
            questionText={currentResult.question.text}
            isHorizontal={isHorizontal}
          />
        )}
        {currentResult && activeStep?.kind === "reason-2" && secondGroup.length > 0 && (
          <LiveReasonPopup
            place={2}
            candidates={secondGroup}
            questionText={currentResult.question.text}
            isHorizontal={isHorizontal}
          />
        )}
        {currentResult && activeStep?.kind === "reason-1" && firstGroup.length > 0 && (
          <LiveReasonPopup
            place={1}
            candidates={firstGroup}
            questionText={currentResult.question.text}
            isHorizontal={isHorizontal}
          />
        )}

        {/* Synced Casting Board Zoom Overlay */}
        {zoomedCasting && (
          <div
            onClick={() =>
              canControl && pushStatePatch({ zoomedCastingKey: null })
            }
            className="absolute inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-5"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`relative w-full ${
                isHorizontal
                  ? "max-w-2xl flex-row text-left gap-6 p-5"
                  : "max-w-sm flex-col text-center gap-4 p-6"
              } rounded-[28px] bg-[#131520] border-2 border-[#1EC8FF]/55 flex items-center shadow-[0_24px_90px_rgba(0,0,0,0.85)]`}
            >
              {canControl && (
                <button
                  type="button"
                  onClick={() => pushStatePatch({ zoomedCastingKey: null })}
                  className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <div
                className={`${
                  isHorizontal ? "w-36" : "w-44"
                } aspect-[3/4] shrink-0 rounded-2xl overflow-hidden bg-black/60 border border-white/15 flex items-center justify-center`}
              >
                {safeImageUrl(zoomedCasting.imageUrl) ? (
                  <img
                    src={safeImageUrl(zoomedCasting.imageUrl)}
                    alt={zoomedCasting.matchedName || zoomedCasting.targetName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Clapperboard className="w-12 h-12 text-zinc-600" />
                )}
              </div>
              <div className="space-y-1.5 min-w-0 flex-1">
                {zoomedCasting.workTitle && (
                  <span className="inline-block px-3 py-0.5 rounded-full bg-[#1EC8FF]/15 border border-[#1EC8FF]/40 text-xs font-black text-[#7CEBFF]">
                    {zoomedCasting.workTitle}
                  </span>
                )}
                <h3 className="text-2xl font-black text-white break-keep">
                  {zoomedCasting.targetName}
                  {zoomedCasting.matchedName && (
                    <>
                      <span className="mx-2 text-[#1EC8FF]">→</span>
                      <span className="text-[#1EC8FF]">
                        {zoomedCasting.matchedName}
                      </span>
                    </>
                  )}
                </h3>
                {zoomedCasting.reason && (
                  <p className="text-base font-bold text-zinc-100 leading-relaxed break-keep pt-1">
                    “{zoomedCasting.reason}”
                  </p>
                )}
              </div>
            </motion.div>
          </div>
        )}

        {/* ================= BOTTOM BAR ================= */}
        {canControl ? (
          slideIndex >= 0 && (
            <footer
              className={`relative z-40 shrink-0 border-t border-white/[0.1] bg-black/80 backdrop-blur-xl ${
                isHorizontal ? "px-5 py-1.5" : "pb-safe px-3.5 py-2.5"
              }`}
            >
              <div className="max-w-5xl mx-auto flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={handlePrev}
                  className={`px-4 rounded-full bg-white/[0.08] active:bg-white/[0.18] text-sm font-bold text-white flex items-center gap-1 shrink-0 ${
                    isHorizontal ? "py-2" : "py-3"
                  }`}
                >
                  <ChevronLeft className="w-4 h-4" />
                  이전
                </button>

                <button
                  type="button"
                  onClick={handleNext}
                  className={`flex-1 px-5 rounded-full bg-[#1EC8FF] text-black font-black text-sm sm:text-base active:scale-[0.98] transition-all shadow-[0_8px_28px_rgba(30,200,255,0.45)] flex items-center justify-center gap-1.5 ${
                    isHorizontal ? "py-2" : "py-3"
                  }`}
                >
                  <span>{nextLabel}</span>
                  <ChevronRight className="w-4 h-4 stroke-[2.8]" />
                </button>
              </div>
            </footer>
          )
        ) : (
          <footer
            className={`relative z-40 shrink-0 border-t border-white/[0.07] bg-black/70 backdrop-blur-xl text-center ${
              isHorizontal ? "px-4 py-1" : "pb-safe px-4 py-2"
            }`}
          >
            <p className="text-[10px] sm:text-[11px] font-bold text-zinc-400 flex items-center justify-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1EC8FF] animate-pulse" />
              진행자 화면과 실시간 연동 중입니다
            </p>
          </footer>
        )}
      </div>
    </div>
  );
}
