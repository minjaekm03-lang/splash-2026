"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import {
  Beer,
  Bomb,
  Eye,
  Flame,
  RotateCcw,
  Shuffle,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";

type GameTab = "cards" | "bomb" | "chosung";

interface DrinkCard {
  type: "진실 토크" | "지목 게임" | "미션 · 원샷" | "단체 건배";
  color: string;
  gradient: string;
  text: string;
  sub: string;
}

const DRINK_CARDS: readonly DrinkCard[] = [
  {
    type: "진실 토크",
    color: "#00E5FF",
    gradient: "from-[#00E5FF]/28 via-[#2563EB]/20 to-[#14141C]",
    text: "2026년 수영장 가기 귀찮아서 핑계 대고 빠진 적 있다?",
    sub: "솔직하게 자수하고 한 모금! 없으면 오른쪽 사람 지목 🍻",
  },
  {
    type: "지목 게임",
    color: "#FF2E93",
    gradient: "from-[#FF2E93]/28 via-[#7C3AED]/20 to-[#14141C]",
    text: "우리 모임에서 첫인상과 지금 인상이 제일 다른 사람은?",
    sub: "하나, 둘, 셋에 다 같이 손가락으로 지목! 최다 득표자 건배 🥂",
  },
  {
    type: "미션 · 원샷",
    color: "#FFD600",
    gradient: "from-[#FFD600]/26 via-[#F97316]/18 to-[#14141C]",
    text: "지금 바로 '2027 수영모임 건배사' 즉석으로 외치기!",
    sub: "삼행시나 센스 있는 한마디 실패하면 원샷! 🔥",
  },
  {
    type: "진실 토크",
    color: "#00E5FF",
    gradient: "from-[#00E5FF]/28 via-[#2563EB]/20 to-[#14141C]",
    text: "솔직히 수영복이나 수영 장비 쇼핑에 올해 제일 돈 많이 쓴 사람!",
    sub: "최근 산 장비 자랑하기! 안 산 사람은 눈치껏 한 모금 🥽",
  },
  {
    type: "지목 게임",
    color: "#FF2E93",
    gradient: "from-[#FF2E93]/28 via-[#7C3AED]/20 to-[#14141C]",
    text: "오늘 테이블에서 제일 술 잘 마실 것 같은 사람 다 같이 지목!",
    sub: "최다 득표자 & 그 양옆 사람 같이 짠! 🍺",
  },
  {
    type: "미션 · 원샷",
    color: "#FFD600",
    gradient: "from-[#FFD600]/26 via-[#F97316]/18 to-[#14141C]",
    text: "오른쪽 옆 사람 칭찬 3가지 5초 안에 말하기!",
    sub: "버벅이거나 못 채우면 시원하게 한 모금! ⏱️",
  },
  {
    type: "단체 건배",
    color: "#1ED760",
    gradient: "from-[#1ED760]/28 via-[#00C896]/18 to-[#14141C]",
    text: "올해 수영장 50번 이상 출석한 사람 손! 🙌",
    sub: "모두 박수 치고, 50번 미만인 사람들은 반성(?)의 한 모금!",
  },
  {
    type: "진실 토크",
    color: "#00E5FF",
    gradient: "from-[#00E5FF]/28 via-[#2563EB]/20 to-[#14141C]",
    text: "자유형 · 배영 · 평영 · 접영 중 제일 자신 없는 영법은?",
    sub: "가장 싫어하는 영법 고백하고, 같은 영법 고른 사람들끼리 짠!",
  },
  {
    type: "지목 게임",
    color: "#FF2E93",
    gradient: "from-[#FF2E93]/28 via-[#7C3AED]/20 to-[#14141C]",
    text: "2027년에 제일 먼저 수영 대회 나가서 메달 딸 것 같은 사람!",
    sub: "하나 둘 셋 지목! 뽑힌 사람은 각오 한마디 + 건배 🏆",
  },
  {
    type: "진실 토크",
    color: "#00E5FF",
    gradient: "from-[#00E5FF]/28 via-[#2563EB]/20 to-[#14141C]",
    text: "올해 우리 모임에서 제일 기억에 남았던 순간 1가지 말하기!",
    sub: "말하고 나서 다 같이 2026 수고했다 건배! 🥂",
  },
  {
    type: "단체 건배",
    color: "#1ED760",
    gradient: "from-[#1ED760]/28 via-[#00C896]/18 to-[#14141C]",
    text: "지금 휴대폰 배터리 50% 이하인 사람 전부 한 모금! 📱",
    sub: "방전 위험군 전원 짠! (충전기 빌려준 사람 면제)",
  },
  {
    type: "지목 게임",
    color: "#FF2E93",
    gradient: "from-[#FF2E93]/28 via-[#7C3AED]/20 to-[#14141C]",
    text: "단톡방에 제일 빨리 답장할 것 같은 사람 vs 제일 늦게 볼 사람!",
    sub: "뽑힌 두 사람 나란히 한 잔 짠! 💬",
  },
  {
    type: "미션 · 원샷",
    color: "#FFD600",
    gradient: "from-[#FFD600]/26 via-[#F97316]/18 to-[#14141C]",
    text: "지금 바로 수영할 때 내 '접영 출수' 표정 2초 재연하기!",
    sub: "못 하겠으면 깔끔하게 원샷 인정 😂",
  },
  {
    type: "진실 토크",
    color: "#00E5FF",
    gradient: "from-[#00E5FF]/28 via-[#2563EB]/20 to-[#14141C]",
    text: "수영장에서 물 먹거나 수경 벗겨졌던 흑역사 하나 풀기!",
    sub: "웃음 터지면 면제, 안 웃기면 한 모금! 🫧",
  },
  {
    type: "단체 건배",
    color: "#1ED760",
    gradient: "from-[#1ED760]/28 via-[#00C896]/18 to-[#14141C]",
    text: "MBTI 'E'인 사람 모여라! vs 'I'인 사람 모여라!",
    sub: "인원수가 더 적은 쪽이 승리! 많은 쪽이 다 같이 짠 🍻",
  },
  {
    type: "지목 게임",
    color: "#FF2E93",
    gradient: "from-[#FF2E93]/28 via-[#7C3AED]/20 to-[#14141C]",
    text: "오늘 2차까지 끝까지 남아서 살아남을 것 같은 사람 지목!",
    sub: "최다 득표자 지금부터 체력 비축용(?) 한 모금!",
  },
  {
    type: "진실 토크",
    color: "#00E5FF",
    gradient: "from-[#00E5FF]/28 via-[#2563EB]/20 to-[#14141C]",
    text: "오늘 마니또 선물 고를 때 솔직히 제일 고민했던 포인트는?",
    sub: "정체는 절대 비밀 유지! 힌트 1글자만 말해주기 🎁",
  },
  {
    type: "미션 · 원샷",
    color: "#FFD600",
    gradient: "from-[#FFD600]/26 via-[#F97316]/18 to-[#14141C]",
    text: "지금 내 맞은편 사람과 눈 5초 마주치고 안 웃기!",
    sub: "먼저 웃는 사람이 한 모금! 둘 다 버티면 다 같이 건배 👀",
  },
  {
    type: "단체 건배",
    color: "#1ED760",
    gradient: "from-[#1ED760]/28 via-[#00C896]/18 to-[#14141C]",
    text: "오늘 검은색 상의 입은 사람 전원 짠! 🖤",
    sub: "블랙 드레스코드 단합 건배!",
  },
  {
    type: "진실 토크",
    color: "#00E5FF",
    gradient: "from-[#00E5FF]/28 via-[#2563EB]/20 to-[#14141C]",
    text: "2027년에 꼭 깨고 싶은 나만의 수영 기록이나 목표 말하기!",
    sub: "다 같이 응원 박수 + 건배! 🏊‍♂️",
  },
];

const BOMB_TOPICS = [
  "수영 용품 · 장비 이름 대기 (수경, 오리발...)",
  "수영장 이름 또는 지역 대기",
  "술 · 맥주 · 하이볼 브랜드 대기",
  "수영 영법 · 기술 · 동작 단어 대기",
  "수영 끝나고 먹고 싶은 음식 대기",
  "우리 모임 멤버 이름 + 장점 하나씩!",
  "겨울철 대표 안주 이름 대기",
  "2027년에 가고 싶은 여행지 대기",
] as const;

interface ChosungQuiz {
  chosung: string;
  hint: string;
  answer: string;
}

const CHOSUNG_QUIZZES: readonly ChosungQuiz[] = [
  { chosung: "ㅈㅇㅎ", hint: "수영 영법", answer: "자유형" },
  { chosung: "ㅇㄹㅂ", hint: "수영 장비", answer: "오리발" },
  { chosung: "ㅅㄱㄱ", hint: "수영장 필수템", answer: "수경끈 / 수경" },
  { chosung: "ㅍㄹㅌ", hint: "수영 턴 기술", answer: "플립턴" },
  { chosung: "ㅋㅍㅂ", hint: "수영 보조장비", answer: "킥판 (ㅋㅍ) / 풀부이 (ㅍㅂㅇ)" },
  { chosung: "ㅈㅂㄱ", hint: "수영 기술", answer: "잠영 / 자배평접" },
  { chosung: "ㅁㄴㄸ", hint: "오늘 송년회 이벤트", answer: "마니또" },
  { chosung: "ㅅㅇㄱ", hint: "오늘 송년회 장소!", answer: "수우가" },
  { chosung: "ㅅㅇㅌㄱ", hint: "수우가 인기 안주!", answer: "수육튀김" },
  { chosung: "ㅎㅇㅂ", hint: "술자리 인기 메뉴", answer: "하이볼" },
  { chosung: "ㄱㅂㅅ", hint: "회식 필수 멘트", answer: "건배사" },
  { chosung: "ㅅㅂㅅㅇ", hint: "부지런한 수영인", answer: "새벽수영" },
  { chosung: "ㅇㄹㅍㅅㅇㅈ", hint: "서울 대표 50m 풀", answer: "올림픽수영장" },
  { chosung: "ㄷㄹㅍㅋ", hint: "접영의 핵심!", answer: "돌핀킥" },
  { chosung: "ㅅㅌㅌㄷ", hint: "레이스 시작 위치", answer: "스타트대" },
  { chosung: "ㅂㄷㅅㅇ", hint: "여름 버킷리스트", answer: "바다수영" },
  { chosung: "ㄹㄹㅍㅇㅍ", hint: "우리 앱 인기 탭", answer: "롤링페이퍼" },
  { chosung: "ㅇㅁㅉㅈ", hint: "우리 앱 인기 탭", answer: "익명쪽지" },
  { chosung: "ㅅㄱㅁㅇ", hint: "우리들의 모임", answer: "수영모임" },
  { chosung: "ㅇㅈㄱㅂ", hint: "오늘 밤 목표(?)", answer: "안주격파 / 완주건배" },
  { chosung: "ㅍㅇㅋ", hint: "평영의 핵심 발차기", answer: "평영킥" },
  { chosung: "ㅎㅎㅂ", hint: "수영 숨쉬기", answer: "호흡법" },
  { chosung: "ㅅㅇㅂ", hint: "물놀이 필수 의상", answer: "수영복" },
  { chosung: "ㅅㅇㅁ", hint: "머리에 쓰는 필수템", answer: "수영모" },
];

function shuffleIndices(len: number): number[] {
  const arr = Array.from({ length: len }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function PartyMiniGamesStage() {
  const [gameTab, setGameTab] = useState<GameTab>("cards");

  // ========== 1. TRUTH OR DRINK CARDS ==========
  const [cardDeck, setCardDeck] = useState<number[]>(() =>
    shuffleIndices(DRINK_CARDS.length)
  );
  const [cardCursor, setCardCursor] = useState(-1);

  const drawNextCard = () => {
    if (cardCursor + 1 >= cardDeck.length) {
      setCardDeck(shuffleIndices(DRINK_CARDS.length));
      setCardCursor(0);
    } else {
      setCardCursor((c) => c + 1);
    }
  };

  const activeCard = cardCursor >= 0 ? DRINK_CARDS[cardDeck[cardCursor]] : null;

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

  const playBeep = useCallback((freq: number, durationSec: number, gainVal = 0.14) => {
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
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + durationSec);
    } catch {
      // ignore audio errors
    }
  }, []);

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
      playBeep(isUrgent ? 880 : 520, isUrgent ? 0.08 : 0.06, isUrgent ? 0.18 : 0.12);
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

  // ========== 3. CHOSUNG SPEED QUIZ ==========
  const [quizDeck, setQuizDeck] = useState<number[]>(() =>
    shuffleIndices(CHOSUNG_QUIZZES.length)
  );
  const [quizCursor, setQuizCursor] = useState(0);
  const [quizRevealed, setQuizRevealed] = useState(false);

  const activeQuiz = CHOSUNG_QUIZZES[quizDeck[quizCursor]];

  const nextQuiz = () => {
    setQuizRevealed(false);
    if (quizCursor + 1 >= quizDeck.length) {
      setQuizDeck(shuffleIndices(CHOSUNG_QUIZZES.length));
      setQuizCursor(0);
    } else {
      setQuizCursor((c) => c + 1);
    }
  };

  return (
    <div className="space-y-4 pb-12">
      {/* Header & 3-Game Switcher */}
      <div className="rounded-[26px] bg-[#14141C] border border-white/12 p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-black tracking-widest uppercase text-[#FF7AB8]">
              <Beer className="w-3.5 h-3.5" />
              SUUGA PARTY GAMES
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white mt-0.5">
              수우가 현장 미니게임 팩 🍻
            </h2>
          </div>

          <div className="inline-flex p-1 rounded-full bg-black/50 border border-white/10 gap-1">
            <button
              type="button"
              onClick={() => {
                clearBombTimers();
                setBombState("idle");
                setGameTab("cards");
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-black transition-all ${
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
              className={`px-3 py-1.5 rounded-full text-xs font-black transition-all ${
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
              className={`px-3 py-1.5 rounded-full text-xs font-black transition-all ${
                gameTab === "chosung"
                  ? "bg-[#00E5FF] text-black"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              🔤 초성 퀴즈
            </button>
          </div>
        </div>
      </div>

      {/* ================= GAME 1: TRUTH OR DRINK CARDS ================= */}
      {gameTab === "cards" && (
        <div className="space-y-4">
          <AnimatePresence mode="wait">
            {activeCard ? (
              <motion.div
                key={cardCursor}
                initial={{ opacity: 0, rotateY: -25, scale: 0.94 }}
                animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{ type: "spring", stiffness: 280, damping: 24 }}
                className={`rounded-[30px] bg-gradient-to-br ${activeCard.gradient} border border-white/18 p-7 sm:p-10 text-center space-y-6 shadow-2xl min-h-[300px] flex flex-col justify-center`}
              >
                <div className="flex items-center justify-center gap-2">
                  <span
                    className="px-3.5 py-1 rounded-full text-xs font-black text-black"
                    style={{ backgroundColor: activeCard.color }}
                  >
                    {activeCard.type}
                  </span>
                  <span className="font-display text-xs font-bold text-zinc-400">
                    {cardCursor + 1} / {DRINK_CARDS.length}
                  </span>
                </div>

                <h3 className="text-2xl sm:text-4xl font-black text-white leading-snug tracking-tight">
                  {activeCard.text}
                </h3>

                <p className="text-sm sm:text-base font-bold text-zinc-200 bg-black/35 border border-white/10 rounded-2xl px-4 py-3 max-w-xl mx-auto">
                  {activeCard.sub}
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="rounded-[30px] bg-[#13131C] border border-dashed border-[#FF2E93]/45 p-10 text-center space-y-4 min-h-[300px] flex flex-col items-center justify-center"
              >
                <div className="text-5xl">🃏</div>
                <h3 className="text-2xl font-black text-white">
                  수영모임 진실 or 원샷 카드 ({DRINK_CARDS.length}장)
                </h3>
                <p className="text-xs sm:text-sm text-zinc-400 max-w-md">
                  테이블 가운데 폰을 두고 한 장씩 뽑아보세요! 진실 토크 · 지목 게임 · 즉석 미션이 랜덤으로 나옵니다.
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={drawNextCard}
              className="px-8 py-4 rounded-full bg-gradient-to-r from-[#FF2E93] to-[#FF7A00] text-white font-black text-base flex items-center gap-2 shadow-[0_10px_30px_rgba(255,46,147,0.4)] hover:brightness-110 active:scale-95 transition-all"
            >
              <Sparkles className="w-5 h-5" />
              {activeCard ? "다음 카드 뽑기!" : "첫 카드 뽑기!"}
            </button>
          </div>
        </div>
      )}

      {/* ================= GAME 2: RANDOM BOMB PASS ================= */}
      {gameTab === "bomb" && (
        <div className="space-y-4">
          <div
            className={`rounded-[30px] border p-6 sm:p-9 text-center space-y-6 transition-all ${
              bombState === "exploded"
                ? "bg-gradient-to-br from-[#FF2E93]/45 via-red-600/35 to-[#14141C] border-[#FF2E93] shadow-[0_0_60px_rgba(255,46,147,0.45)]"
                : bombState === "running"
                ? "bg-[#191522] border-[#FFD600]/60 shadow-[0_0_40px_rgba(255,214,0,0.2)]"
                : "bg-[#14141C] border-white/12"
            }`}
          >
            {/* Topic Bar + Mute Toggle */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setBombTopicIdx((i) => (i + 1) % BOMB_TOPICS.length)
                }
                className="px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/12 text-xs font-extrabold text-zinc-200 inline-flex items-center gap-1.5"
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
                {BOMB_TOPICS[bombTopicIdx]}
              </div>
            </div>

            {/* Bomb Visual */}
            <div className="py-4 flex flex-col items-center justify-center gap-3">
              {bombState === "exploded" ? (
                <motion.div
                  initial={{ scale: 0.4, rotate: -15 }}
                  animate={{ scale: 1.1, rotate: 0 }}
                  className="space-y-2"
                >
                  <div className="text-7xl">💥</div>
                  <div className="text-3xl sm:text-5xl font-black text-[#FFD600]">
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
                  <div className="w-28 h-28 mx-auto rounded-full bg-[#FFD600]/20 border-2 border-[#FFD600] flex items-center justify-center text-6xl shadow-[0_0_40px_rgba(255,214,0,0.35)]">
                    💣
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-[#FFD600] flex items-center justify-center gap-1.5">
                    <Flame className="w-5 h-5 text-[#FF2E93] animate-pulse" />
                    빨리 대답하고 옆으로 넘기세요!!
                  </div>
                </motion.div>
              ) : (
                <div className="space-y-3">
                  <div className="w-24 h-24 mx-auto rounded-full bg-white/[0.06] border border-white/15 flex items-center justify-center text-5xl">
                    <Bomb className="w-11 h-11 text-[#FFD600]" />
                  </div>
                  <p className="text-sm text-zinc-400">
                    주제에 맞는 단어를 외치고 옆 사람에게 폰을 넘기세요! 언제 터질지 아무도 모릅니다.
                  </p>
                </div>
              )}
            </div>

            {/* Speed Selector + Start/Reset */}
            {bombState !== "running" ? (
              <div className="space-y-4">
                <div className="inline-flex items-center gap-1.5 p-1 rounded-full bg-black/45 border border-white/10">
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
                      className={`px-3 py-1.5 rounded-full text-xs font-extrabold transition-all ${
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
                    className="px-9 py-4 rounded-full bg-[#FFD600] text-black font-black text-base shadow-[0_10px_30px_rgba(255,214,0,0.4)] hover:brightness-110 active:scale-95 transition-all"
                  >
                    {bombState === "exploded" ? "🔥 다시 시작하기" : "💣 폭탄 타이머 시작!"}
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
      {gameTab === "chosung" && activeQuiz && (
        <div className="space-y-4">
          <motion.div
            key={quizCursor}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-[30px] bg-gradient-to-br from-[#00E5FF]/22 via-[#1ED760]/12 to-[#14141C] border border-[#00E5FF]/35 p-8 sm:p-10 text-center space-y-6 shadow-2xl min-h-[290px] flex flex-col justify-center"
          >
            <div className="flex items-center justify-center gap-2">
              <span className="px-3.5 py-1 rounded-full bg-[#00E5FF]/20 border border-[#00E5FF]/45 text-xs font-black text-[#7CEEFF]">
                힌트: {activeQuiz.hint}
              </span>
              <span className="font-display text-xs font-bold text-zinc-400">
                {quizCursor + 1} / {CHOSUNG_QUIZZES.length}
              </span>
            </div>

            <div className="text-5xl sm:text-7xl font-black tracking-[0.18em] text-white drop-shadow-[0_4px_18px_rgba(0,229,255,0.3)]">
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
        </div>
      )}
    </div>
  );
}
