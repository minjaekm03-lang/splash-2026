"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import { Armchair, Check, Dices, Shuffle, Users } from "lucide-react";
import { ALLOWED_MEMBERS } from "@/lib/constants";

interface RandomSeatTeamStageProps {
  defaultParticipants: string[];
}

const TEAM_COLORS = [
  {
    name: "TEAM 1",
    gradient: "from-[#1EC8FF]/28 via-[#1EC8FF]/10 to-[#14141C]",
    border: "border-[#1EC8FF]/45",
    badge: "bg-[#1EC8FF] text-black",
  },
  {
    name: "TEAM 2",
    gradient: "from-[#00E5FF]/28 via-[#00E5FF]/10 to-[#14141C]",
    border: "border-[#00E5FF]/45",
    badge: "bg-[#00E5FF] text-black",
  },
  {
    name: "TEAM 3",
    gradient: "from-[#FF2E93]/28 via-[#FF2E93]/10 to-[#14141C]",
    border: "border-[#FF2E93]/45",
    badge: "bg-[#FF2E93] text-white",
  },
  {
    name: "TEAM 4",
    gradient: "from-[#FFD600]/28 via-[#FFD600]/10 to-[#14141C]",
    border: "border-[#FFD600]/45",
    badge: "bg-[#FFD600] text-black",
  },
] as const;

function shuffleList(items: string[]): string[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function RandomSeatTeamStage({
  defaultParticipants,
}: RandomSeatTeamStageProps) {
  const initialSelected = useMemo(
    () =>
      defaultParticipants.length >= 2
        ? defaultParticipants
        : [...ALLOWED_MEMBERS],
    [defaultParticipants]
  );

  const [selected, setSelected] = useState<string[]>(initialSelected);
  const [mode, setMode] = useState<"teams" | "seats">("teams");
  const [teamCount, setTeamCount] = useState<2 | 3 | 4>(2);
  const [shuffling, setShuffling] = useState(false);
  const [resultOrder, setResultOrder] = useState<string[]>([]);
  const [showMemberPicker, setShowMemberPicker] = useState(false);

  const toggleMember = (name: string) => {
    setSelected((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  };

  const runShuffle = () => {
    if (selected.length < 2 || shuffling) return;
    setShuffling(true);

    let ticks = 0;
    const timer = setInterval(() => {
      ticks += 1;
      setResultOrder(shuffleList(selected));
      if (ticks >= 12) {
        clearInterval(timer);
        setResultOrder(shuffleList(selected));
        setShuffling(false);
        confetti({
          particleCount: 70,
          spread: 70,
          origin: { y: 0.55 },
          colors: ["#1EC8FF", "#00E5FF", "#FFD600", "#FF2E93"],
        });
      }
    }, 70);
  };

  const teams = useMemo(() => {
    if (resultOrder.length === 0) return [];
    const buckets: string[][] = Array.from({ length: teamCount }, () => []);
    resultOrder.forEach((name, idx) => {
      buckets[idx % teamCount].push(name);
    });
    return buckets;
  }, [resultOrder, teamCount]);

  return (
    <div className="space-y-5 pb-12">
      {/* Control Header */}
      <div className="rounded-[26px] bg-[#14141C] border border-white/12 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-black tracking-widest uppercase text-[#00E5FF]">
              <Dices className="w-3.5 h-3.5" />
              SUUGA LIVE SHUFFLE
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white mt-0.5">
              당일 랜덤 자리 배치 &amp; 팀 나누기
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setShowMemberPicker((v) => !v)}
            className="px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-xs font-extrabold text-zinc-100 transition-all"
          >
            참석자 선택 ({selected.length}명) {showMemberPicker ? "▲" : "▼"}
          </button>
        </div>

        {/* Collapsible Attendee Picker */}
        {showMemberPicker && (
          <div className="pt-2 border-t border-white/10 space-y-2">
            <p className="text-[11px] text-zinc-400">
              현장 참석 인원에 맞춰 이름을 눌러 포함/제외할 수 있어요.
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {ALLOWED_MEMBERS.map((name) => {
                const isOn = selected.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => toggleMember(name)}
                    className={`py-2 px-2 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1 transition-all ${
                      isOn
                        ? "bg-[#1EC8FF]/18 border-[#1EC8FF]/50 text-white"
                        : "bg-white/[0.03] border-white/10 text-zinc-500 line-through"
                    }`}
                  >
                    {isOn && <Check className="w-3 h-3 text-[#1EC8FF]" />}
                    {name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Mode & Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex p-1 rounded-full bg-black/50 border border-white/10">
              <button
                type="button"
                onClick={() => setMode("teams")}
                className={`px-3.5 py-1.5 rounded-full text-xs font-black flex items-center gap-1.5 transition-all ${
                  mode === "teams"
                    ? "bg-[#1EC8FF] text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                팀 나누기
              </button>
              <button
                type="button"
                onClick={() => setMode("seats")}
                className={`px-3.5 py-1.5 rounded-full text-xs font-black flex items-center gap-1.5 transition-all ${
                  mode === "seats"
                    ? "bg-[#00E5FF] text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Armchair className="w-3.5 h-3.5" />
                랜덤 자리 번호
              </button>
            </div>

            {mode === "teams" && (
              <div className="inline-flex items-center gap-1">
                {([2, 3, 4] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTeamCount(n)}
                    className={`px-3 py-1.5 rounded-full text-xs font-black border transition-all ${
                      teamCount === n
                        ? "bg-white text-black border-white"
                        : "bg-white/[0.05] text-zinc-300 border-white/10 hover:bg-white/10"
                    }`}
                  >
                    {n}팀
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={selected.length < 2 || shuffling}
            onClick={runShuffle}
            className="w-full sm:w-auto px-6 py-3 rounded-full bg-gradient-to-r from-[#1EC8FF] to-[#00E5FF] text-black font-black text-sm flex items-center justify-center gap-2 shadow-[0_8px_28px_rgba(30,200,255,0.35)] hover:brightness-110 active:scale-95 disabled:opacity-45 transition-all"
          >
            <Shuffle className={`w-4 h-4 ${shuffling ? "animate-spin" : ""}`} />
            {shuffling
              ? "섞는 중..."
              : resultOrder.length > 0
              ? "다시 섞기!"
              : mode === "teams"
              ? `${teamCount}팀 랜덤 배정!`
              : "랜덤 자리 뽑기!"}
          </button>
        </div>
      </div>

      {/* Results Area */}
      {resultOrder.length === 0 ? (
        <div className="rounded-[28px] bg-[#13131A] border border-dashed border-white/15 py-16 px-6 text-center space-y-3">
          <div className="text-4xl">🎲</div>
          <p className="text-base sm:text-lg font-black text-white">
            위 버튼을 눌러 {selected.length}명을 랜덤으로 섞어보세요!
          </p>
          <p className="text-xs text-zinc-400">
            산카이 숙대입구점 테이블 자리 배치나 당일 게임 팀 나누기에 바로 쓸 수 있어요.
          </p>
        </div>
      ) : mode === "teams" ? (
        <div
          className={`grid grid-cols-1 ${
            teamCount === 2
              ? "sm:grid-cols-2"
              : teamCount === 3
              ? "sm:grid-cols-3"
              : "sm:grid-cols-2"
          } gap-4`}
        >
          {teams.map((members, idx) => {
            const theme = TEAM_COLORS[idx % TEAM_COLORS.length];
            return (
              <motion.div
                key={idx}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className={`rounded-[26px] bg-gradient-to-br ${theme.gradient} border ${theme.border} p-5 space-y-4 shadow-xl`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-display text-xs font-black px-3 py-1 rounded-full ${theme.badge}`}
                  >
                    {theme.name}
                  </span>
                  <span className="text-xs font-bold text-zinc-300">
                    {members.length}명
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {members.map((name) => (
                    <span
                      key={name}
                      className="px-4 py-2 rounded-2xl bg-black/45 border border-white/15 text-base sm:text-lg font-black text-white"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              </motion.div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {resultOrder.map((name, idx) => (
            <motion.div
              key={`${name}-${idx}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: shuffling ? 0 : idx * 0.03 }}
              className="rounded-[22px] bg-[#14141C] border border-white/12 p-4 flex items-center gap-3 shadow-lg"
            >
              <div className="w-11 h-11 rounded-2xl bg-[#00E5FF]/18 border border-[#00E5FF]/45 flex items-center justify-center font-display text-base font-black text-[#00E5FF] shrink-0">
                {String(idx + 1).padStart(2, "0")}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold text-zinc-400">
                  {idx + 1}번 자리
                </div>
                <div className="text-lg font-black text-white truncate">
                  {name}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
