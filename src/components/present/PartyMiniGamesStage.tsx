"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import {
  Beer,
  Bomb,
  Check,
  Eye,
  Flame,
  Pencil,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  DEFAULT_MINIGAME_CONFIG,
  type CustomChosungQuiz,
  type CustomDrinkCard,
  type DrinkCardCategory,
  type MiniGameConfig,
} from "@/lib/minigameDefaults";

type GameTab = "cards" | "bomb" | "chosung";

interface PartyMiniGamesStageProps {
  isAdmin?: boolean;
}

const CARD_STYLE_MAP: Record<
  DrinkCardCategory,
  { color: string; gradient: string }
> = {
  "진실 토크": {
    color: "#00E5FF",
    gradient: "from-[#00E5FF]/28 via-[#2563EB]/20 to-[#14141C]",
  },
  "지목 게임": {
    color: "#FF2E93",
    gradient: "from-[#FF2E93]/28 via-[#7C3AED]/20 to-[#14141C]",
  },
  "미션 · 원샷": {
    color: "#FFD600",
    gradient: "from-[#FFD600]/26 via-[#F97316]/18 to-[#14141C]",
  },
  "단체 건배": {
    color: "#1ED760",
    gradient: "from-[#1ED760]/28 via-[#00C896]/18 to-[#14141C]",
  },
};

const CARD_CATEGORIES: DrinkCardCategory[] = [
  "진실 토크",
  "지목 게임",
  "미션 · 원샷",
  "단체 건배",
];

function shuffleIndices(len: number): number[] {
  const arr = Array.from({ length: len }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function PartyMiniGamesStage({
  isAdmin = false,
}: PartyMiniGamesStageProps) {
  const [gameTab, setGameTab] = useState<GameTab>("cards");
  const [config, setConfig] = useState<MiniGameConfig>(DEFAULT_MINIGAME_CONFIG);
  const [loadingConfig, setLoadingConfig] = useState(true);

  // Admin inline editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [saveToast, setSaveToast] = useState("");

  // Add-item form states for each game
  const [newCardType, setNewCardType] = useState<DrinkCardCategory>("진실 토크");
  const [newCardText, setNewCardText] = useState("");
  const [newCardSub, setNewCardSub] = useState("");
  const [newBombTopic, setNewBombTopic] = useState("");
  const [newChosung, setNewChosung] = useState("");
  const [newChosungHint, setNewChosungHint] = useState("");
  const [newChosungAnswer, setNewChosungAnswer] = useState("");

  // ========== 1. TRUTH OR DRINK CARDS ==========
  const [cardDeck, setCardDeck] = useState<number[]>([]);
  const [cardCursor, setCardCursor] = useState(-1);

  // ========== 2. RANDOM BOMB PASS TIMER ==========
  const [bombSpeed, setBombSpeed] = useState<"fast" | "normal" | "wild">("normal");
  const [bombState, setBombState] = useState<"idle" | "running" | "exploded">("idle");
  const [bombTopicIdx, setBombTopicIdx] = useState(0);
  const [bombPulseFast, setBombPulseFast] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const soundOnRef = useRef(true);
  soundOnRef.current = soundOn;

  const bombTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // ========== 3. CHOSUNG SPEED QUIZ ==========
  const [quizDeck, setQuizDeck] = useState<number[]>([]);
  const [quizCursor, setQuizCursor] = useState(0);
  const [quizRevealed, setQuizRevealed] = useState(false);

  const loadConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/minigames", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data?.config) {
          setConfig(data.config);
        }
      }
    } finally {
      setLoadingConfig(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  // Reset shuffled decks cleanly when item counts change
  useEffect(() => {
    setCardDeck(shuffleIndices(config.cards.length));
    setCardCursor(-1);
  }, [config.cards.length]);

  useEffect(() => {
    setQuizDeck(shuffleIndices(config.chosungQuizzes.length));
    setQuizCursor(0);
    setQuizRevealed(false);
  }, [config.chosungQuizzes.length]);

  useEffect(() => {
    if (bombTopicIdx >= config.bombTopics.length) {
      setBombTopicIdx(0);
    }
  }, [config.bombTopics.length, bombTopicIdx]);

  const persistConfig = async (nextConfig: MiniGameConfig, message: string) => {
    setConfig(nextConfig);
    setSavingConfig(true);
    try {
      const res = await fetch("/api/minigames", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextConfig),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.config) setConfig(data.config);
        setSaveToast(message);
        setTimeout(() => setSaveToast(""), 2400);
      }
    } finally {
      setSavingConfig(false);
    }
  };

  // ----- Admin Editor Actions -----
  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCardText.trim()) return;
    const item: CustomDrinkCard = {
      id: `card-${Date.now()}`,
      type: newCardType,
      text: newCardText.trim(),
      sub: newCardSub.trim() || "솔직하게 말하거나 한 모금 🍻",
    };
    setNewCardText("");
    setNewCardSub("");
    await persistConfig(
      { ...config, cards: [item, ...config.cards] },
      "카드가 추가되었어요!"
    );
  };

  const handleDeleteCard = async (id: string) => {
    await persistConfig(
      { ...config, cards: config.cards.filter((c) => c.id !== id) },
      "카드가 삭제되었어요."
    );
  };

  const handleClearAllCards = async () => {
    if (!confirm("현재 진실·원샷 카드를 모두 비우고 직접 새로 작성할까요?")) return;
    await persistConfig({ ...config, cards: [] }, "모든 카드를 비웠어요!");
  };

  const handleAddBombTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBombTopic.trim()) return;
    const nextTopic = newBombTopic.trim();
    setNewBombTopic("");
    await persistConfig(
      { ...config, bombTopics: [nextTopic, ...config.bombTopics] },
      "폭탄 주제가 추가되었어요!"
    );
  };

  const handleDeleteBombTopic = async (idx: number) => {
    await persistConfig(
      {
        ...config,
        bombTopics: config.bombTopics.filter((_, i) => i !== idx),
      },
      "주제가 삭제되었어요."
    );
  };

  const handleAddQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChosung.trim() || !newChosungAnswer.trim()) return;
    const item: CustomChosungQuiz = {
      id: `quiz-${Date.now()}`,
      chosung: newChosung.trim(),
      hint: newChosungHint.trim() || "모임 퀴즈",
      answer: newChosungAnswer.trim(),
    };
    setNewChosung("");
    setNewChosungHint("");
    setNewChosungAnswer("");
    await persistConfig(
      { ...config, chosungQuizzes: [item, ...config.chosungQuizzes] },
      "초성 퀴즈가 추가되었어요!"
    );
  };

  const handleDeleteQuiz = async (id: string) => {
    await persistConfig(
      {
        ...config,
        chosungQuizzes: config.chosungQuizzes.filter((q) => q.id !== id),
      },
      "초성 퀴즈가 삭제되었어요."
    );
  };

  // ----- Game 1 Draw -----
  const drawNextCard = () => {
    if (config.cards.length === 0) return;
    if (cardCursor + 1 >= cardDeck.length) {
      setCardDeck(shuffleIndices(config.cards.length));
      setCardCursor(0);
    } else {
      setCardCursor((c) => c + 1);
    }
  };

  const activeCard =
    cardCursor >= 0 && cardDeck[cardCursor] !== undefined
      ? config.cards[cardDeck[cardCursor]] || null
      : null;
  const activeCardStyle = activeCard
    ? CARD_STYLE_MAP[activeCard.type] || CARD_STYLE_MAP["진실 토크"]
    : null;

  // ----- Game 2 Bomb Audio & Timers -----
  const playBeep = useCallback(
    (freq: number, durationSec: number, gainVal = 0.14) => {
      if (!soundOnRef.current || typeof window === "undefined") return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === "suspended") ctx.resume();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = freq < 160 ? "sawtooth" : "sine";
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        gain.gain.setValueAtTime(gainVal, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(
          0.001,
          ctx.currentTime + durationSec
        );
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + durationSec);
      } catch {
        // ignore audio errors
      }
    },
    []
  );

  const clearBombTimers = useCallback(() => {
    if (bombTimeoutRef.current) {
      clearTimeout(bombTimeoutRef.current);
      bombTimeoutRef.current = null;
    }
    if (tickTimeoutRef.current) {
      clearTimeout(tickTimeoutRef.current);
      tickTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearBombTimers();
  }, [clearBombTimers]);

  const startBomb = () => {
    clearBombTimers();
    const ranges = {
      fast: [8000, 15000],
      normal: [14000, 26000],
      wild: [9000, 36000],
    } as const;
    const [minMs, maxMs] = ranges[bombSpeed];
    const durationMs = Math.floor(minMs + Math.random() * (maxMs - minMs));
    const endAt = Date.now() + durationMs;

    setBombState("running");
    setBombPulseFast(false);

    const scheduleTick = () => {
      const remain = endAt - Date.now();
      if (remain <= 0) return;
      const isUrgent = remain < 4500;
      setBombPulseFast(isUrgent);
      playBeep(
        isUrgent ? 880 : 520,
        isUrgent ? 0.08 : 0.06,
        isUrgent ? 0.18 : 0.12
      );
      const nextDelay = isUrgent ? 220 : remain < 9000 ? 450 : 750;
      tickTimeoutRef.current = setTimeout(scheduleTick, nextDelay);
    };

    scheduleTick();

    bombTimeoutRef.current = setTimeout(() => {
      clearBombTimers();
      setBombState("exploded");
      setBombPulseFast(false);
      playBeep(110, 0.7, 0.3);
      confetti({
        particleCount: 100,
        spread: 95,
        origin: { y: 0.55 },
        colors: ["#FF2E93", "#FFD600", "#FF5500", "#FFFFFF"],
      });
    }, durationMs);
  };

  // ----- Game 3 Quiz -----
  const activeQuiz =
    config.chosungQuizzes.length > 0 && quizDeck[quizCursor] !== undefined
      ? config.chosungQuizzes[quizDeck[quizCursor]] || null
      : null;

  const nextQuiz = () => {
    if (config.chosungQuizzes.length === 0) return;
    setQuizRevealed(false);
    if (quizCursor + 1 >= quizDeck.length) {
      setQuizDeck(shuffleIndices(config.chosungQuizzes.length));
      setQuizCursor(0);
    } else {
      setQuizCursor((c) => c + 1);
    }
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Header & 3-Game Switcher */}
      <div className="rounded-[26px] bg-[#14141C] border border-white/12 p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-black tracking-widest uppercase text-[#FF7AB8]">
              <Beer className="w-3.5 h-3.5" />
              SUUGA PARTY GAMES
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white mt-0.5">
              수우가 미니게임 팩 🍻
            </h2>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setEditorOpen((v) => !v)}
              className={`px-3.5 py-2 rounded-full text-xs font-black flex items-center gap-1.5 border transition-all ${
                editorOpen
                  ? "bg-[#FFD600] text-black border-[#FFD600]"
                  : "bg-[#FFD600]/15 hover:bg-[#FFD600]/25 text-[#FFD600] border-[#FFD600]/45"
              }`}
            >
              {editorOpen ? (
                <>
                  <X className="w-3.5 h-3.5" />
                  편집 닫기
                </>
              ) : (
                <>
                  <Pencil className="w-3.5 h-3.5" />
                  질문 직접 편집
                </>
              )}
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-black/50 border border-white/10">
          <button
            type="button"
            onClick={() => {
              clearBombTimers();
              setBombState("idle");
              setGameTab("cards");
            }}
            className={`py-2 rounded-full text-xs font-black transition-all ${
              gameTab === "cards"
                ? "bg-[#FF2E93] text-white"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            🃏 진실·원샷
          </button>
          <button
            type="button"
            onClick={() => setGameTab("bomb")}
            className={`py-2 rounded-full text-xs font-black transition-all ${
              gameTab === "bomb"
                ? "bg-[#FFD600] text-black"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            💣 폭탄 돌리기
          </button>
          <button
            type="button"
            onClick={() => {
              clearBombTimers();
              setBombState("idle");
              setGameTab("chosung");
            }}
            className={`py-2 rounded-full text-xs font-black transition-all ${
              gameTab === "chosung"
                ? "bg-[#00E5FF] text-black"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            🔤 초성 퀴즈
          </button>
        </div>
      </div>

      {/* Save Toast */}
      {saveToast && (
        <div className="rounded-2xl bg-[#1ED760] text-black px-4 py-2.5 text-xs font-black text-center flex items-center justify-center gap-1.5">
          <Check className="w-4 h-4" />
          {saveToast}
        </div>
      )}

      {/* ================= ADMIN INLINE QUESTION EDITOR ================= */}
      {isAdmin && editorOpen && (
        <div className="rounded-[26px] bg-[#181824] border border-[#FFD600]/45 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-black text-[#FFD600]">
                관리자 전용 · 실시간 저장
              </div>
              <h3 className="text-base font-black text-white">
                {gameTab === "cards"
                  ? `🃏 진실·원샷 카드 관리 (${config.cards.length}장)`
                  : gameTab === "bomb"
                  ? `💣 폭탄 돌리기 주제 관리 (${config.bombTopics.length}개)`
                  : `🔤 초성 퀴즈 관리 (${config.chosungQuizzes.length}문제)`}
              </h3>
            </div>
            {gameTab === "cards" && config.cards.length > 0 && (
              <button
                type="button"
                disabled={savingConfig}
                onClick={handleClearAllCards}
                className="text-[11px] font-extrabold px-3 py-1.5 rounded-full bg-[#FF2E93]/18 text-[#FF7AB8] border border-[#FF2E93]/40 hover:bg-[#FF2E93]/30"
              >
                기본 카드 전체 삭제
              </button>
            )}
          </div>

          {gameTab === "cards" && (
            <>
              <form onSubmit={handleAddCard} className="space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {CARD_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setNewCardType(cat)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-black border ${
                        newCardType === cat
                          ? "bg-white text-black border-white"
                          : "bg-black/40 text-zinc-400 border-white/10"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={newCardText}
                  onChange={(e) => setNewCardText(e.target.value)}
                  placeholder="질문이나 미션 내용을 입력하세요..."
                  className="w-full rounded-xl bg-black/45 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFD600]"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCardSub}
                    onChange={(e) => setNewCardSub(e.target.value)}
                    placeholder="벌칙/설명 (선택 · 예: 못 하면 원샷!)"
                    className="flex-1 min-w-0 rounded-xl bg-black/45 border border-white/15 px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFD600]"
                  />
                  <button
                    type="submit"
                    disabled={savingConfig || !newCardText.trim()}
                    className="px-4 py-2.5 rounded-xl bg-[#1ED760] text-black font-black text-xs flex items-center gap-1 shrink-0 disabled:opacity-40"
                  >
                    <Plus className="w-4 h-4" />
                    추가
                  </button>
                </div>
              </form>

              <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                {config.cards.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl bg-black/35 border border-white/10 px-3 py-2 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] font-black text-[#FFD600]">
                        [{c.type}]
                      </span>
                      <p className="text-xs font-bold text-white break-words">
                        {c.text}
                      </p>
                      {c.sub && (
                        <p className="text-[11px] text-zinc-400 break-words">
                          {c.sub}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={savingConfig}
                      onClick={() => handleDeleteCard(c.id)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-[#FF2E93] hover:bg-white/5 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {gameTab === "bomb" && (
            <>
              <form onSubmit={handleAddBombTopic} className="flex gap-2">
                <input
                  type="text"
                  value={newBombTopic}
                  onChange={(e) => setNewBombTopic(e.target.value)}
                  placeholder="새 폭탄 주제 입력 (예: 우리 모임 멤버 별명 대기)"
                  className="flex-1 min-w-0 rounded-xl bg-black/45 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFD600]"
                />
                <button
                  type="submit"
                  disabled={savingConfig || !newBombTopic.trim()}
                  className="px-4 py-2.5 rounded-xl bg-[#1ED760] text-black font-black text-xs flex items-center gap-1 shrink-0 disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" />
                  추가
                </button>
              </form>

              <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                {config.bombTopics.map((topic, idx) => (
                  <div
                    key={`${topic}-${idx}`}
                    className="rounded-xl bg-black/35 border border-white/10 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="text-xs font-bold text-white truncate">
                      {topic}
                    </span>
                    <button
                      type="button"
                      disabled={savingConfig}
                      onClick={() => handleDeleteBombTopic(idx)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-[#FF2E93] shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {gameTab === "chosung" && (
            <>
              <form onSubmit={handleAddQuiz} className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newChosung}
                    onChange={(e) => setNewChosung(e.target.value)}
                    placeholder="초성 (예: ㅅㅇㄱ)"
                    className="rounded-xl bg-black/45 border border-white/15 px-3 py-2.5 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#00E5FF]"
                  />
                  <input
                    type="text"
                    value={newChosungHint}
                    onChange={(e) => setNewChosungHint(e.target.value)}
                    placeholder="힌트 (예: 장소)"
                    className="rounded-xl bg-black/45 border border-white/15 px-3 py-2.5 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#00E5FF]"
                  />
                  <input
                    type="text"
                    value={newChosungAnswer}
                    onChange={(e) => setNewChosungAnswer(e.target.value)}
                    placeholder="정답 (예: 수우가)"
                    className="rounded-xl bg-black/45 border border-white/15 px-3 py-2.5 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#00E5FF]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={
                    savingConfig || !newChosung.trim() || !newChosungAnswer.trim()
                  }
                  className="w-full py-2.5 rounded-xl bg-[#00E5FF] text-black font-black text-xs flex items-center justify-center gap-1 disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" />
                  초성 문제 추가
                </button>
              </form>

              <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                {config.chosungQuizzes.map((q) => (
                  <div
                    key={q.id}
                    className="rounded-xl bg-black/35 border border-white/10 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="text-xs font-bold text-white truncate">
                      <span className="text-[#00E5FF] font-black mr-2">
                        {q.chosung}
                      </span>
                      <span className="text-zinc-400 mr-2">({q.hint})</span>→{" "}
                      <span className="text-[#1ED760]">{q.answer}</span>
                    </div>
                    <button
                      type="button"
                      disabled={savingConfig}
                      onClick={() => handleDeleteQuiz(q.id)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-[#FF2E93] shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {loadingConfig ? (
        <div className="h-64 rounded-[30px] bg-white/[0.04] animate-pulse" />
      ) : (
        <>
          {/* ================= GAME 1: TRUTH OR DRINK CARDS ================= */}
          {gameTab === "cards" && (
            <div className="space-y-4">
              {config.cards.length === 0 ? (
                <div className="rounded-[30px] bg-[#13131C] border border-dashed border-white/15 p-10 text-center space-y-2">
                  <div className="text-4xl">🃏</div>
                  <p className="text-sm font-black text-white">
                    등록된 카드가 없습니다!
                  </p>
                  <p className="text-xs text-zinc-400">
                    {isAdmin
                      ? "위 '질문 직접 편집' 버튼을 눌러 재밌는 카드를 추가해 보세요."
                      : "관리자가 재미있는 질문을 준비 중이에요!"}
                  </p>
                </div>
              ) : (
                <>
                  <AnimatePresence mode="wait">
                    {activeCard && activeCardStyle ? (
                      <motion.div
                        key={cardCursor}
                        initial={{ opacity: 0, rotateY: -25, scale: 0.94 }}
                        animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.94 }}
                        transition={{ type: "spring", stiffness: 280, damping: 24 }}
                        className={`rounded-[30px] bg-gradient-to-br ${activeCardStyle.gradient} border border-white/18 p-6 sm:p-10 text-center space-y-5 shadow-2xl min-h-[280px] flex flex-col justify-center`}
                      >
                        <div className="flex items-center justify-center gap-2">
                          <span
                            className="px-3.5 py-1 rounded-full text-xs font-black text-black"
                            style={{ backgroundColor: activeCardStyle.color }}
                          >
                            {activeCard.type}
                          </span>
                          <span className="font-display text-xs font-bold text-zinc-400">
                            {cardCursor + 1} / {config.cards.length}
                          </span>
                        </div>

                        <h3 className="text-2xl sm:text-3xl font-black text-white leading-snug tracking-tight">
                          {activeCard.text}
                        </h3>

                        {activeCard.sub && (
                          <p className="text-xs sm:text-base font-bold text-zinc-200 bg-black/35 border border-white/10 rounded-2xl px-4 py-3 max-w-xl mx-auto">
                            {activeCard.sub}
                          </p>
                        )}
                      </motion.div>
                    ) : (
                      <motion.div
                        key="empty"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="rounded-[30px] bg-[#13131C] border border-dashed border-[#FF2E93]/45 p-8 sm:p-10 text-center space-y-3 min-h-[260px] flex flex-col items-center justify-center"
                      >
                        <div className="text-5xl">🃏</div>
                        <h3 className="text-xl sm:text-2xl font-black text-white">
                          진실 or 원샷 카드 ({config.cards.length}장)
                        </h3>
                        <p className="text-xs sm:text-sm text-zinc-400 max-w-md">
                          테이블 가운데 폰을 두고 한 장씩 뽑아보세요!
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="flex items-center justify-center">
                    <button
                      type="button"
                      onClick={drawNextCard}
                      className="px-8 py-4 rounded-full bg-gradient-to-r from-[#FF2E93] to-[#FF7A00] text-white font-black text-base flex items-center gap-2 shadow-[0_10px_30px_rgba(255,46,147,0.4)] hover:brightness-110 active:scale-95 transition-all"
                    >
                      <Sparkles className="w-5 h-5" />
                      {activeCard ? "다음 카드 뽑기!" : "첫 카드 뽑기!"}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ================= GAME 2: RANDOM BOMB PASS ================= */}
          {gameTab === "bomb" && (
            <div className="space-y-4">
              <div
                className={`rounded-[30px] border p-5 sm:p-8 text-center space-y-5 transition-all ${
                  bombState === "exploded"
                    ? "bg-gradient-to-br from-[#FF2E93]/45 via-red-600/35 to-[#14141C] border-[#FF2E93] shadow-[0_0_60px_rgba(255,46,147,0.45)]"
                    : bombState === "running"
                    ? "bg-[#191522] border-[#FFD600]/60 shadow-[0_0_40px_rgba(255,214,0,0.2)]"
                    : "bg-[#14141C] border-white/12"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={config.bombTopics.length <= 1}
                    onClick={() =>
                      setBombTopicIdx((i) => (i + 1) % config.bombTopics.length)
                    }
                    className="px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/12 text-xs font-extrabold text-zinc-200 inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Shuffle className="w-3.5 h-3.5 text-[#FFD600]" />
                    주제 바꾸기
                  </button>

                  <button
                    type="button"
                    onClick={() => setSoundOn((s) => !s)}
                    className="px-3 py-1.5 rounded-full bg-white/[0.08] border border-white/12 text-xs font-bold text-zinc-200 inline-flex items-center gap-1"
                  >
                    {soundOn ? (
                      <>
                        <Volume2 className="w-3.5 h-3.5 text-[#1ED760]" />
                        소리 ON
                      </>
                    ) : (
                      <>
                        <VolumeX className="w-3.5 h-3.5 text-zinc-400" />
                        무음
                      </>
                    )}
                  </button>
                </div>

                <div className="rounded-2xl bg-black/40 border border-white/10 px-4 py-3">
                  <div className="text-[11px] font-extrabold text-[#FFD600] mb-1">
                    이번 라운드 주제
                  </div>
                  <div className="text-base sm:text-xl font-black text-white">
                    {config.bombTopics[bombTopicIdx] || "자유 주제 (단어 대기)"}
                  </div>
                </div>

                <div className="py-3 flex flex-col items-center justify-center gap-3">
                  {bombState === "exploded" ? (
                    <motion.div
                      initial={{ scale: 0.4, rotate: -15 }}
                      animate={{ scale: 1.08, rotate: 0 }}
                      className="space-y-2"
                    >
                      <div className="text-6xl">💥</div>
                      <div className="text-3xl sm:text-4xl font-black text-[#FFD600]">
                        BOOM!! 당첨!! 🍻
                      </div>
                      <p className="text-sm font-bold text-white">
                        지금 폰 들고 있는 사람 시원하게 원샷!!
                      </p>
                    </motion.div>
                  ) : bombState === "running" ? (
                    <motion.div
                      animate={{
                        scale: bombPulseFast ? [1, 1.22, 1] : [1, 1.1, 1],
                        rotate: bombPulseFast ? [-6, 6, -6] : [-2, 2, -2],
                      }}
                      transition={{
                        repeat: Infinity,
                        duration: bombPulseFast ? 0.25 : 0.65,
                      }}
                      className="space-y-3"
                    >
                      <div className="w-24 h-24 mx-auto rounded-full bg-[#FFD600]/20 border-2 border-[#FFD600] flex items-center justify-center text-5xl shadow-[0_0_40px_rgba(255,214,0,0.35)]">
                        💣
                      </div>
                      <div className="text-lg sm:text-2xl font-black text-[#FFD600] flex items-center justify-center gap-1.5">
                        <Flame className="w-5 h-5 text-[#FF2E93] animate-pulse" />
                        빨리 대답하고 넘기세요!!
                      </div>
                    </motion.div>
                  ) : (
                    <div className="space-y-3">
                      <div className="w-20 h-20 mx-auto rounded-full bg-white/[0.06] border border-white/15 flex items-center justify-center">
                        <Bomb className="w-10 h-10 text-[#FFD600]" />
                      </div>
                      <p className="text-xs sm:text-sm text-zinc-400">
                        주제에 맞는 단어를 외치고 옆 사람에게 폰을 넘기세요!
                      </p>
                    </div>
                  )}
                </div>

                {bombState !== "running" ? (
                  <div className="space-y-3.5">
                    <div className="inline-flex items-center gap-1 p-1 rounded-full bg-black/45 border border-white/10">
                      {(
                        [
                          { id: "fast", label: "빠름 (8~15초)" },
                          { id: "normal", label: "보통 (14~26초)" },
                          { id: "wild", label: "랜덤 (9~36초)" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBombSpeed(opt.id)}
                          className={`px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold transition-all ${
                            bombSpeed === opt.id
                              ? "bg-white text-black"
                              : "text-zinc-400 hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={startBomb}
                        className="px-8 py-3.5 rounded-full bg-[#FFD600] text-black font-black text-base shadow-[0_10px_30px_rgba(255,214,0,0.4)] hover:brightness-110 active:scale-95 transition-all"
                      >
                        {bombState === "exploded"
                          ? "🔥 다시 시작하기"
                          : "💣 폭탄 타이머 시작!"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      clearBombTimers();
                      setBombState("idle");
                    }}
                    className="px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-zinc-200 inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    중지
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ================= GAME 3: CHOSUNG SPEED QUIZ ================= */}
          {gameTab === "chosung" && (
            <div className="space-y-4">
              {!activeQuiz ? (
                <div className="rounded-[30px] bg-[#13131C] border border-dashed border-white/15 p-10 text-center space-y-2">
                  <div className="text-4xl">🔤</div>
                  <p className="text-sm font-black text-white">
                    등록된 초성 퀴즈가 없습니다!
                  </p>
                </div>
              ) : (
                <>
                  <motion.div
                    key={quizCursor}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-[30px] bg-gradient-to-br from-[#00E5FF]/22 via-[#1ED760]/12 to-[#14141C] border border-[#00E5FF]/35 p-7 sm:p-10 text-center space-y-5 shadow-2xl min-h-[270px] flex flex-col justify-center"
                  >
                    <div className="flex items-center justify-center gap-2">
                      <span className="px-3.5 py-1 rounded-full bg-[#00E5FF]/20 border border-[#00E5FF]/45 text-xs font-black text-[#7CEEFF]">
                        힌트: {activeQuiz.hint}
                      </span>
                      <span className="font-display text-xs font-bold text-zinc-400">
                        {quizCursor + 1} / {config.chosungQuizzes.length}
                      </span>
                    </div>

                    <div className="text-5xl sm:text-6xl font-black tracking-[0.18em] text-white drop-shadow-[0_4px_18px_rgba(0,229,255,0.3)]">
                      {activeQuiz.chosung}
                    </div>

                    {quizRevealed ? (
                      <motion.div
                        initial={{ scale: 0.85, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="inline-block mx-auto px-6 py-3 rounded-2xl bg-[#1ED760] text-black font-black text-xl sm:text-2xl shadow-[0_8px_24px_rgba(30,215,96,0.35)]"
                      >
                        정답: {activeQuiz.answer}
                      </motion.div>
                    ) : (
                      <p className="text-xs sm:text-sm text-zinc-400">
                        제일 먼저 정답을 외치는 사람 승리!
                      </p>
                    )}
                  </motion.div>

                  <div className="flex items-center justify-center gap-3">
                    {!quizRevealed && (
                      <button
                        type="button"
                        onClick={() => setQuizRevealed(true)}
                        className="px-6 py-3.5 rounded-full bg-white/[0.1] hover:bg-white/[0.18] border border-white/15 text-white font-black text-sm flex items-center gap-1.5 transition-all"
                      >
                        <Eye className="w-4 h-4 text-[#00E5FF]" />
                        정답 보기
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={nextQuiz}
                      className="px-7 py-3.5 rounded-full bg-[#00E5FF] text-black font-black text-sm shadow-[0_8px_24px_rgba(0,229,255,0.35)] hover:brightness-110 active:scale-95 transition-all"
                    >
                      다음 초성 문제 →
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
