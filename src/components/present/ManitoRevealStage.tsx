"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  Gift,
  Grid,
  Sparkles,
} from "lucide-react";
import { getMemberThemeIndex, getPalette } from "@/lib/constants";
import type { ManitoAssignmentRecord } from "@/lib/types";

interface ManitoRevealStageProps {
  assignments: ManitoAssignmentRecord[];
}

/** Order assignments as a connected chain (A->B, B->C, C->D...) for maximum suspense! */
function orderAsChain(list: ManitoAssignmentRecord[]): ManitoAssignmentRecord[] {
  if (list.length <= 1) return list;
  const byGiver = new Map<string, ManitoAssignmentRecord>();
  for (const a of list) byGiver.set(a.giver_name, a);

  const visited = new Set<string>();
  const ordered: ManitoAssignmentRecord[] = [];

  for (const start of list) {
    let curr: ManitoAssignmentRecord | undefined = start;
    while (curr && !visited.has(curr.giver_name)) {
      visited.add(curr.giver_name);
      ordered.push(curr);
      curr = byGiver.get(curr.receiver_name);
    }
  }
  return ordered;
}

export function ManitoRevealStage({ assignments }: ManitoRevealStageProps) {
  const chain = useMemo(() => orderAsChain(assignments), [assignments]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [revealedSet, setRevealedSet] = useState<Set<number>>(new Set());
  const [showAllBoard, setShowAllBoard] = useState(false);

  const current = chain[index] || null;

  const fireBurst = useCallback(() => {
    confetti({
      particleCount: 80,
      spread: 75,
      origin: { y: 0.55 },
      colors: ["#FFD600", "#1EC8FF", "#00E5FF", "#FF2E93", "#FFFFFF"],
    });
  }, []);

  const handleAdvance = useCallback(() => {
    if (showAllBoard || chain.length === 0) return;
    if (!revealed) {
      setRevealed(true);
      setRevealedSet((prev) => new Set(prev).add(index));
      fireBurst();
      return;
    }
    if (index < chain.length - 1) {
      const nextIdx = index + 1;
      setIndex(nextIdx);
      setRevealed(revealedSet.has(nextIdx));
    } else {
      setShowAllBoard(true);
      fireBurst();
    }
  }, [showAllBoard, chain.length, revealed, index, revealedSet, fireBurst]);

  const handlePrev = useCallback(() => {
    if (showAllBoard) {
      setShowAllBoard(false);
      return;
    }
    if (index > 0) {
      const prevIdx = index - 1;
      setIndex(prevIdx);
      setRevealed(revealedSet.has(prevIdx));
    }
  }, [showAllBoard, index, revealedSet]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        handleAdvance();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handlePrev();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleAdvance, handlePrev]);

  if (chain.length === 0) {
    return (
      <div className="rounded-[28px] bg-[#14141A] border border-white/10 p-10 text-center space-y-2 my-8">
        <div className="text-3xl">🎁</div>
        <p className="text-base font-black text-white">배정된 마니또 데이터가 없습니다.</p>
      </div>
    );
  }

  const giverPalette = current
    ? getPalette(getMemberThemeIndex(current.giver_name))
    : getPalette(0);
  const receiverPalette = current
    ? getPalette(getMemberThemeIndex(current.receiver_name))
    : getPalette(1);

  return (
    <div className="space-y-4 pb-20">
      {/* Top Bar Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FFD600]/15 border border-[#FFD600]/40 text-xs font-black text-[#FFD600]">
          <Gift className="w-3.5 h-3.5" />
          2026 마니또 최종 공개 · {chain.length}명
        </div>

        <button
          type="button"
          onClick={() => setShowAllBoard((v) => !v)}
          className="px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-xs font-extrabold text-zinc-100 inline-flex items-center gap-1.5 transition-all"
        >
          <Grid className="w-3.5 h-3.5 text-[#1EC8FF]" />
          {showAllBoard ? "한 명씩 공개로 돌아가기" : "전체 매칭표 한눈에 보기"}
        </button>
      </div>

      {/* Progress dots */}
      {!showAllBoard && (
        <div className="flex gap-1.5">
          {chain.map((item, i) => (
            <button
              key={item.giver_name}
              type="button"
              onClick={() => {
                setIndex(i);
                setRevealed(revealedSet.has(i));
              }}
              className={`h-1.5 flex-1 rounded-full transition-all ${
                i === index
                  ? "bg-[#FFD600] shadow-[0_0_10px_#FFD600]"
                  : revealedSet.has(i)
                  ? "bg-[#1EC8FF]"
                  : "bg-white/15 hover:bg-white/30"
              }`}
            />
          ))}
        </div>
      )}

      {showAllBoard ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-[28px] bg-[#14141C] border border-white/12 p-5 sm:p-7 space-y-4 shadow-2xl"
        >
          <div className="text-center space-y-1">
            <h2 className="text-2xl sm:text-3xl font-black text-white">
              🎁 2026 마니또 전체 매칭표
            </h2>
            <p className="text-xs text-zinc-400">
              꼬리에 꼬리를 무는 {chain.length}명 전체 체인!
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {chain.map((item, i) => {
              const p = getPalette(getMemberThemeIndex(item.giver_name));
              return (
                <div
                  key={item.giver_name}
                  className="rounded-2xl bg-white/[0.04] border border-white/10 px-4 py-3 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="font-display text-[11px] font-black px-2 py-0.5 rounded-full text-black shrink-0"
                      style={{ backgroundColor: p.accent }}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="text-sm sm:text-base font-black text-white truncate">
                      {item.giver_name}
                    </span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-zinc-500 shrink-0" />
                  <span className="text-sm sm:text-base font-black text-[#FFD600] truncate">
                    {item.receiver_name}
                  </span>
                </div>
              );
            })}
          </div>
        </motion.div>
      ) : (
        current && (
          <AnimatePresence mode="wait">
            <motion.div
              key={current.giver_name}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }}
              className="rounded-[30px] bg-[#13131B] border border-white/12 p-6 sm:p-10 shadow-2xl space-y-8"
            >
              <div className="text-center space-y-2">
                <span className="inline-flex items-center gap-1.5 font-display text-xs font-black tracking-widest uppercase text-zinc-400">
                  <Sparkles className="w-3.5 h-3.5 text-[#FFD600]" />
                  CHAIN {String(index + 1).padStart(2, "0")} /{" "}
                  {String(chain.length).padStart(2, "0")}
                </span>
                <h2 className="text-2xl sm:text-4xl font-black text-white leading-tight">
                  <span style={{ color: giverPalette.accent }}>
                    {current.giver_name}
                  </span>
                  님이 챙긴 마니또는 누구?!
                </h2>
              </div>

              {/* Dual Reveal Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-4 sm:gap-6 max-w-2xl mx-auto">
                {/* Giver Card */}
                <div
                  className={`rounded-[26px] bg-gradient-to-br ${giverPalette.gradient} p-6 sm:p-8 text-center border border-white/20 shadow-xl`}
                  style={{ boxShadow: `0 16px 40px -12px ${giverPalette.glow}` }}
                >
                  <div className="text-[11px] font-black tracking-widest uppercase text-white/80 mb-2">
                    GIVER · 선물 준 사람
                  </div>
                  <div className="text-3xl sm:text-4xl font-black text-white">
                    {current.giver_name}
                  </div>
                </div>

                {/* Arrow */}
                <div className="flex justify-center">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center border transition-all ${
                      revealed
                        ? "bg-[#FFD600] text-black border-[#FFD600] scale-110 shadow-[0_0_24px_rgba(255,214,0,0.55)]"
                        : "bg-white/[0.06] text-zinc-400 border-white/15"
                    }`}
                  >
                    <ArrowRight className="w-6 h-6 rotate-90 sm:rotate-0" />
                  </div>
                </div>

                {/* Receiver Card (Hidden -> Revealed) */}
                {revealed ? (
                  <motion.div
                    initial={{ scale: 0.82, opacity: 0, rotateY: -90 }}
                    animate={{ scale: 1, opacity: 1, rotateY: 0 }}
                    transition={{ type: "spring", stiffness: 260, damping: 20 }}
                    className={`rounded-[26px] bg-gradient-to-br ${receiverPalette.gradient} p-6 sm:p-8 text-center border-2 border-[#FFD600] shadow-2xl`}
                    style={{
                      boxShadow: `0 18px 46px -10px ${receiverPalette.glow}`,
                    }}
                  >
                    <div className="text-[11px] font-black tracking-widest uppercase text-white/90 mb-2">
                      🎉 MY MANITO
                    </div>
                    <div className="text-3xl sm:text-4xl font-black text-white drop-shadow-[0_4px_14px_rgba(0,0,0,0.35)]">
                      {current.receiver_name}
                    </div>
                  </motion.div>
                ) : (
                  <button
                    type="button"
                    onClick={handleAdvance}
                    className="rounded-[26px] bg-white/[0.04] hover:bg-white/[0.08] border-2 border-dashed border-[#FFD600]/45 p-6 sm:p-8 text-center transition-all group"
                  >
                    <div className="text-[11px] font-black tracking-widest uppercase text-[#FFD600] mb-2">
                      TAP TO REVEAL
                    </div>
                    <div className="text-3xl sm:text-4xl font-black text-zinc-400 group-hover:text-white transition-colors">
                      ? ? ?
                    </div>
                  </button>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        )
      )}

      {/* Fixed Bottom Controls */}
      <footer className="fixed bottom-0 left-0 right-0 z-20 px-4 sm:px-6 py-3 border-t border-white/10 bg-black/85 backdrop-blur-xl">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handlePrev}
            disabled={!showAllBoard && index === 0}
            className="px-4 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] disabled:opacity-35 text-sm font-bold text-white flex items-center gap-1.5 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            이전
          </button>

          {!showAllBoard ? (
            <button
              type="button"
              onClick={handleAdvance}
              className={`px-6 sm:px-8 py-2.5 rounded-full font-black text-sm sm:text-base active:scale-95 transition-all flex items-center gap-1.5 ${
                revealed
                  ? "bg-[#1EC8FF] text-black shadow-[0_8px_28px_rgba(30,200,255,0.4)]"
                  : "bg-[#FFD600] text-black shadow-[0_8px_28px_rgba(255,214,0,0.4)]"
              }`}
            >
              {!revealed ? (
                <>
                  <Eye className="w-4 h-4" />
                  마니또 공개!
                </>
              ) : index < chain.length - 1 ? (
                <>
                  다음 사람 ({chain[index + 1].giver_name})
                  <ChevronRight className="w-4 h-4" />
                </>
              ) : (
                <>
                  전체 매칭표 보기 🎉
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={fireBurst}
              className="px-6 py-2.5 rounded-full bg-[#FFD600] text-black font-black text-sm hover:brightness-110 active:scale-95 transition-all"
            >
              폭죽 터뜨리기 🎉
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
