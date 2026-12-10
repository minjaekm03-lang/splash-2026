"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import {
  Check,
  Clock,
  Eye,
  EyeOff,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { ALLOWED_MEMBERS } from "@/lib/constants";
import {
  BUILTIN_LIAR_WORDS,
  type CustomLiarWord,
} from "@/lib/minigameDefaults";

interface LiarGamePanelProps {
  customWords: CustomLiarWord[];
}

type LiarPhase = "setup" | "pass" | "peek" | "discuss" | "reveal";

interface ActiveRound {
  players: string[];
  liarIndices: number[];
  category: string;
  word: string;
  turnIndex: number;
}

export function LiarGamePanel({ customWords }: LiarGamePanelProps) {
  // Setup options
  const [nameMode, setNameMode] = useState<"number" | "members">("members");
  const [playerCount, setPlayerCount] = useState(6);
  const [selectedMembers, setSelectedMembers] = useState<string[]>(() =>
    ALLOWED_MEMBERS.slice(0, 6)
  );
  const [liarCount, setLiarCount] = useState<1 | 2>(1);
  const [selectedCategory, setSelectedCategory] = useState<string>("RANDOM");

  // Gameplay state
  const [phase, setPhase] = useState<LiarPhase>("setup");
  const [round, setRound] = useState<ActiveRound | null>(null);
  const [usedWords, setUsedWords] = useState<Set<string>>(new Set());

  // Optional 3:00 discussion timer
  const [timerSec, setTimerSec] = useState(180);
  const [timerRunning, setTimerRunning] = useState(false);

  // Merge built-in 108 words + any admin custom words
  const categoryMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const [cat, words] of Object.entries(BUILTIN_LIAR_WORDS)) {
      map[cat] = [...words];
    }
    for (const cw of customWords) {
      if (!map[cw.category]) map[cw.category] = [];
      if (!map[cw.category].includes(cw.word)) {
        map[cw.category].push(cw.word);
      }
    }
    return map;
  }, [customWords]);

  const categoryNames = useMemo(() => Object.keys(categoryMap), [categoryMap]);

  useEffect(() => {
    if (!timerRunning || phase !== "discuss") return;
    if (timerSec <= 0) {
      setTimerRunning(false);
      return;
    }
    const id = setInterval(() => {
      setTimerSec((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, phase, timerSec]);

  const activePlayers = useMemo(() => {
    if (nameMode === "members") return selectedMembers;
    return Array.from({ length: playerCount }, (_, i) => `${i + 1}번 플레이어`);
  }, [nameMode, selectedMembers, playerCount]);

  const toggleMember = (name: string) => {
    setSelectedMembers((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  };

  const startNewRound = () => {
    if (activePlayers.length < 3) return;

    // Build candidate (category, word) pairs
    const pool: { category: string; word: string }[] = [];
    if (selectedCategory === "RANDOM") {
      for (const [cat, words] of Object.entries(categoryMap)) {
        for (const w of words) pool.push({ category: cat, word: w });
      }
    } else {
      const words = categoryMap[selectedCategory] || [];
      for (const w of words) pool.push({ category: selectedCategory, word: w });
    }

    if (pool.length === 0) return;

    // Prefer fresh words not played yet
    let fresh = pool.filter((p) => !usedWords.has(`${p.category}:${p.word}`));
    let nextUsed = new Set(usedWords);
    if (fresh.length === 0) {
      fresh = pool;
      nextUsed = new Set();
    }

    const picked = fresh[Math.floor(Math.random() * fresh.length)];
    nextUsed.add(`${picked.category}:${picked.word}`);
    setUsedWords(nextUsed);

    // Shuffle player indices to pick random liar(s)
    const actualLiarCount =
      liarCount === 2 && activePlayers.length >= 6 ? 2 : 1;
    const indices = Array.from({ length: activePlayers.length }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    const liarIndices = indices.slice(0, actualLiarCount).sort((a, b) => a - b);

    setRound({
      players: [...activePlayers],
      liarIndices,
      category: picked.category,
      word: picked.word,
      turnIndex: 0,
    });
    setTimerSec(180);
    setTimerRunning(false);
    setPhase("pass");
  };

  const handleConfirmSeen = () => {
    if (!round) return;
    if (round.turnIndex + 1 < round.players.length) {
      setRound({ ...round, turnIndex: round.turnIndex + 1 });
      setPhase("pass");
    } else {
      setPhase("discuss");
    }
  };

  const handleRevealLiar = () => {
    setTimerRunning(false);
    setPhase("reveal");
    confetti({
      particleCount: 90,
      spread: 85,
      origin: { y: 0.55 },
      colors: ["#FF2E93", "#1EC8FF", "#FFD600", "#00E5FF"],
    });
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  // ================= PHASE 1: SETUP =================
  if (phase === "setup") {
    const canTwoLiars = activePlayers.length >= 6;
    const totalWordsCount = Object.values(categoryMap).reduce(
      (sum, arr) => sum + arr.length,
      0
    );

    return (
      <div className="rounded-[28px] bg-[#14141C] border border-white/12 p-5 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black tracking-widest uppercase text-[#00E5FF]">
              <ShieldAlert className="w-3.5 h-3.5" />
              LIAR GAME · 제시어 {totalWordsCount}개 내장
            </span>
            <h3 className="text-xl sm:text-2xl font-black text-white mt-0.5">
              🕵️‍♂️ 라이어 게임 세팅
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              제시어와 라이어가 매 판 완전 랜덤! 누구나 같이 참여할 수 있어요.
            </p>
          </div>
        </div>

        {/* Player Input Mode Switcher */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-zinc-300 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#1EC8FF]" />
              참가자 ({activePlayers.length}명)
            </span>
            <div className="inline-flex p-0.5 rounded-full bg-black/50 border border-white/10">
              <button
                type="button"
                onClick={() => setNameMode("members")}
                className={`px-3 py-1 rounded-full text-[11px] font-black transition-all ${
                  nameMode === "members"
                    ? "bg-[#1EC8FF] text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                멤버 선택
              </button>
              <button
                type="button"
                onClick={() => setNameMode("number")}
                className={`px-3 py-1 rounded-full text-[11px] font-black transition-all ${
                  nameMode === "number"
                    ? "bg-[#1EC8FF] text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                인원수만
              </button>
            </div>
          </div>

          {nameMode === "members" ? (
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {ALLOWED_MEMBERS.map((name) => {
                const isOn = selectedMembers.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => toggleMember(name)}
                    className={`py-2 px-2 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1 transition-all ${
                      isOn
                        ? "bg-[#1EC8FF]/18 border-[#1EC8FF]/55 text-white"
                        : "bg-white/[0.03] border-white/10 text-zinc-500"
                    }`}
                  >
                    {isOn && <Check className="w-3 h-3 text-[#1EC8FF] shrink-0" />}
                    {name}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center justify-center gap-4 py-2 rounded-2xl bg-black/35 border border-white/10">
              <button
                type="button"
                onClick={() => setPlayerCount((c) => Math.max(3, c - 1))}
                className="w-10 h-10 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-white"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="font-display text-2xl font-black text-white min-w-[72px] text-center">
                {playerCount}명
              </span>
              <button
                type="button"
                onClick={() => setPlayerCount((c) => Math.min(ALLOWED_MEMBERS.length, c + 1))}
                className="w-10 h-10 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-white"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Liar Count */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
          <span className="text-xs font-extrabold text-zinc-300">라이어 수</span>
          <div className="inline-flex gap-1.5">
            <button
              type="button"
              onClick={() => setLiarCount(1)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-black border transition-all ${
                liarCount === 1
                  ? "bg-[#FF2E93] text-white border-[#FF2E93]"
                  : "bg-black/40 text-zinc-400 border-white/10"
              }`}
            >
              1명 (기본)
            </button>
            <button
              type="button"
              disabled={!canTwoLiars}
              onClick={() => setLiarCount(2)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-black border transition-all disabled:opacity-35 ${
                liarCount === 2 && canTwoLiars
                  ? "bg-[#FF2E93] text-white border-[#FF2E93]"
                  : "bg-black/40 text-zinc-400 border-white/10"
              }`}
            >
              2명 (6명+)
            </button>
          </div>
        </div>

        {/* Category Picker */}
        <div className="space-y-2 pt-1 border-t border-white/10">
          <span className="text-xs font-extrabold text-zinc-300">
            제시어 카테고리
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory("RANDOM")}
              className={`px-3 py-1.5 rounded-full text-xs font-black border transition-all ${
                selectedCategory === "RANDOM"
                  ? "bg-[#00E5FF] text-black border-[#00E5FF]"
                  : "bg-black/40 text-zinc-300 border-white/10 hover:text-white"
              }`}
            >
              🎲 전체 랜덤
            </button>
            {categoryNames.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold border transition-all ${
                  selectedCategory === cat
                    ? "bg-[#00E5FF] text-black border-[#00E5FF]"
                    : "bg-black/40 text-zinc-300 border-white/10 hover:text-white"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={activePlayers.length < 3}
          onClick={startNewRound}
          className="w-full py-4 rounded-full bg-gradient-to-r from-[#1EC8FF] to-[#00E5FF] text-black font-black text-base shadow-[0_10px_30px_rgba(0,229,255,0.35)] hover:brightness-110 active:scale-[0.98] disabled:opacity-40 transition-all"
        >
          {activePlayers.length < 3
            ? "최소 3명 이상 선택해 주세요"
            : `🕵️‍♂️ ${activePlayers.length}명으로 라이어 게임 시작!`}
        </button>
      </div>
    );
  }

  if (!round) return null;

  const currentPlayer = round.players[round.turnIndex];
  const currentIsLiar = round.liarIndices.includes(round.turnIndex);
  const liarNames = round.liarIndices.map((idx) => round.players[idx]);

  // ================= PHASE 2: PASS & PEEK =================
  if (phase === "pass" || phase === "peek") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-extrabold text-zinc-400">
            확인 순서 {round.turnIndex + 1} / {round.players.length}
          </span>
          <button
            type="button"
            onClick={() => setPhase("setup")}
            className="text-xs font-bold text-zinc-500 hover:text-white inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            처음으로
          </button>
        </div>

        {/* Progress Bar */}
        <div className="flex gap-1">
          {round.players.map((_, idx) => (
            <div
              key={idx}
              className={`h-1.5 flex-1 rounded-full transition-all ${
                idx < round.turnIndex
                  ? "bg-[#1EC8FF]"
                  : idx === round.turnIndex
                  ? "bg-[#00E5FF] shadow-[0_0_8px_#00E5FF]"
                  : "bg-white/12"
              }`}
            />
          ))}
        </div>

        <AnimatePresence mode="wait">
          {phase === "pass" ? (
            <motion.div
              key={`pass-${round.turnIndex}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="rounded-[30px] bg-[#14141C] border border-white/12 p-7 sm:p-10 text-center space-y-6 shadow-2xl min-h-[300px] flex flex-col items-center justify-center"
            >
              <div className="px-3.5 py-1 rounded-full bg-white/[0.07] border border-white/12 text-xs font-extrabold text-zinc-300">
                주제: {round.category}
              </div>

              <div className="space-y-2">
                <h3 className="text-3xl sm:text-4xl font-black text-white">
                  <span className="text-[#00E5FF]">{currentPlayer}</span> 차례!
                </h3>
                <p className="text-xs sm:text-sm text-zinc-400">
                  다른 사람이 못 보게 폰을 받고 아래 버튼을 눌러주세요 👀
                </p>
              </div>

              <button
                type="button"
                onClick={() => setPhase("peek")}
                className="px-8 py-4 rounded-full bg-[#00E5FF] text-black font-black text-base flex items-center gap-2 shadow-[0_10px_30px_rgba(0,229,255,0.35)] hover:brightness-110 active:scale-95 transition-all"
              >
                <Eye className="w-5 h-5" />
                눌러서 내 역할 확인
              </button>
            </motion.div>
          ) : (
            <motion.div
              key={`peek-${round.turnIndex}`}
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              className={`rounded-[30px] border-2 p-7 sm:p-10 text-center space-y-6 shadow-2xl min-h-[300px] flex flex-col items-center justify-center ${
                currentIsLiar
                  ? "bg-gradient-to-br from-[#FF2E93]/35 via-[#7C3AED]/25 to-[#14141C] border-[#FF2E93]"
                  : "bg-gradient-to-br from-[#1EC8FF]/28 via-[#00E5FF]/15 to-[#14141C] border-[#1EC8FF]"
              }`}
            >
              <div className="px-3.5 py-1 rounded-full bg-black/45 border border-white/15 text-xs font-extrabold text-zinc-200">
                카테고리: {round.category}
              </div>

              {currentIsLiar ? (
                <div className="space-y-3">
                  <div className="text-5xl">🤫</div>
                  <h3 className="text-3xl sm:text-4xl font-black text-[#FF7AB8]">
                    당신은 라이어입니다!
                  </h3>
                  <p className="text-xs sm:text-sm text-zinc-200 max-w-sm mx-auto leading-relaxed">
                    제시어를 모르는 척, 다른 사람들 설명을 듣고 자연스럽게 연기하세요!
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-xs font-black tracking-widest uppercase text-[#1EC8FF]">
                    당신은 시민입니다 · 제시어
                  </div>
                  <div className="text-4xl sm:text-6xl font-black text-white tracking-tight drop-shadow-[0_4px_16px_rgba(0,0,0,0.4)]">
                    {round.word}
                  </div>
                  <p className="text-xs text-zinc-300">
                    라이어가 눈치채지 못하게 애매~하게 설명하세요!
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={handleConfirmSeen}
                className="px-8 py-4 rounded-full bg-white text-black font-black text-sm sm:text-base flex items-center gap-2 hover:brightness-95 active:scale-95 transition-all shadow-xl"
              >
                <EyeOff className="w-4 h-4" />
                {round.turnIndex + 1 < round.players.length
                  ? `숨기고 다음 사람 (${round.players[round.turnIndex + 1]})`
                  : "숨기고 토론 시작하기!"}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // ================= PHASE 3: DISCUSS & VOTE =================
  if (phase === "discuss") {
    return (
      <div className="rounded-[30px] bg-[#14141C] border border-white/12 p-6 sm:p-8 text-center space-y-6 shadow-2xl">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#00E5FF]/18 border border-[#00E5FF]/40 text-xs font-black text-[#00E5FF]">
            주제: {round.category} · 라이어 {round.liarIndices.length}명
          </span>
          <h3 className="text-2xl sm:text-3xl font-black text-white">
            🗣️ 전원 확인 완료! 토론 시작!
          </h3>
          <p className="text-xs sm:text-sm text-zinc-400">
            한 명씩 돌아가며 제시어를 설명하고, 수상한 라이어를 찾아 지목하세요!
          </p>
        </div>

        {/* Optional 3-Min Discussion Timer */}
        <div className="rounded-2xl bg-black/45 border border-white/10 p-4 max-w-xs mx-auto space-y-3">
          <div className="flex items-center justify-center gap-2 text-zinc-400 text-xs font-bold">
            <Clock className="w-3.5 h-3.5 text-[#FFD600]" />
            토론 타이머
          </div>
          <div
            className={`font-display text-4xl font-black tracking-wider ${
              timerSec <= 20 ? "text-[#FF2E93] animate-pulse" : "text-white"
            }`}
          >
            {formatTimer(timerSec)}
          </div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="px-4 py-1.5 rounded-full bg-white/[0.1] hover:bg-white/[0.18] text-xs font-black text-white inline-flex items-center gap-1"
            >
              {timerRunning ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  일시정지
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-[#1EC8FF]" />
                  시작
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setTimerSec(180);
              }}
              className="px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-xs font-bold text-zinc-400"
            >
              리셋
            </button>
          </div>
        </div>

        {/* Participant Badges */}
        <div className="flex flex-wrap justify-center gap-1.5">
          {round.players.map((p) => (
            <span
              key={p}
              className="px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-xs font-bold text-zinc-200"
            >
              {p}
            </span>
          ))}
        </div>

        <button
          type="button"
          onClick={handleRevealLiar}
          className="w-full py-4 rounded-full bg-gradient-to-r from-[#FF2E93] to-[#FFD600] text-black font-black text-base shadow-[0_10px_30px_rgba(255,46,147,0.35)] hover:brightness-110 active:scale-[0.98] transition-all"
        >
          🎯 라이어 &amp; 제시어 공개하기!
        </button>
      </div>
    );
  }

  // ================= PHASE 4: REVEAL =================
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      className="rounded-[30px] bg-gradient-to-br from-[#FF2E93]/28 via-[#14141C] to-[#1EC8FF]/18 border border-[#FF2E93]/50 p-6 sm:p-9 text-center space-y-6 shadow-2xl"
    >
      <div className="space-y-2">
        <div className="text-xs font-black tracking-widest uppercase text-[#FF7AB8]">
          REVEAL · 진짜 라이어는 바로...
        </div>
        <div className="text-4xl sm:text-5xl font-black text-white">
          🕵️‍♂️ {liarNames.join(", ")}
        </div>
      </div>

      <div className="rounded-2xl bg-black/45 border border-white/15 p-5 max-w-sm mx-auto space-y-1.5">
        <div className="text-xs font-bold text-zinc-400">
          이번 판 제시어 ({round.category})
        </div>
        <div className="text-3xl sm:text-4xl font-black text-[#1EC8FF]">
          {round.word}
        </div>
      </div>

      <p className="text-xs sm:text-sm text-zinc-300">
        라이어가 들켰다면 <strong>제시어 맞히기 역전 찬스!</strong> 틀리면 원샷 🍻
      </p>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
        <button
          type="button"
          onClick={startNewRound}
          className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-[#1EC8FF] text-black font-black text-sm sm:text-base flex items-center justify-center gap-1.5 shadow-[0_8px_24px_rgba(30,200,255,0.35)] hover:brightness-110 active:scale-95 transition-all"
        >
          <Sparkles className="w-4 h-4" />
          같은 멤버로 바로 다음 판!
        </button>
        <button
          type="button"
          onClick={() => setPhase("setup")}
          className="w-full sm:w-auto px-6 py-3.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-white font-bold text-sm flex items-center justify-center gap-1.5"
        >
          <Settings2 className="w-4 h-4" />
          인원 · 카테고리 변경
        </button>
      </div>
    </motion.div>
  );
}
