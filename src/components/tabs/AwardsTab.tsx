"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  PartyPopper,
  Presentation,
  Sparkles,
  Trophy,
} from "lucide-react";
import { ALLOWED_MEMBERS, MANITO_VIEWERS, getPalette } from "@/lib/constants";
import { useHorizontalSwipe } from "@/lib/useHorizontalSwipe";
import { PodiumView } from "@/components/PodiumView";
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
  enter: (dir: number) => ({ opacity: 0, x: dir > 0 ? 40 : -40 }),
  center: { opacity: 1, x: 0 },
  exit: (dir: number) => ({ opacity: 0, x: dir > 0 ? -40 : 40 }),
};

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
  // 카드 전환 방향 (1: 다음 질문, -1: 이전 질문) — 스와이프·버튼 모두 같은 방향으로 움직인다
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
  const [resultsRevealed, setResultsRevealed] = useState(false);
  const [previewAsAdmin, setPreviewAsAdmin] = useState(false);
  const [selectedResultIdx, setSelectedResultIdx] = useState(0);

  const scrollTopForVote = useCallback(() => {
    if (typeof window === "undefined") return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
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

  // 왼쪽으로 밀면 다음 질문, 오른쪽으로 밀면 이전 질문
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
    enabled: subTab === "results" && (resultsRevealed || previewAsAdmin) && results.length > 1,
    onSwipeLeft: () => {
      if (selectedResultIdx < results.length - 1) goToResult(selectedResultIdx + 1);
    },
    onSwipeRight: () => {
      if (selectedResultIdx > 0) goToResult(selectedResultIdx - 1);
    },
  });

  const answeredCount = questions.filter((q) => myVotes.has(q.id)).length;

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
        <div className="rounded-[30px] bg-gradient-to-br from-[#FFD600]/16 via-[#14141C] to-[#1EC8FF]/12 border border-white/12 p-10 sm:p-14 text-center space-y-4 shadow-2xl">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-[#FFD600]/15 border border-[#FFD600]/40 flex items-center justify-center text-[#FFD600]">
            <Lock className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <div className="font-display text-[11px] font-black tracking-[0.18em] uppercase text-[#FFD600]">
              2026 SPLASH AWARDS
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white">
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

  const palette = currentQuestion ? getPalette(currentQuestion.theme_index) : getPalette(0);

  return (
    <div className="space-y-5 pb-8">
      {awardsPreviewAsOrganizer && (
        <div className="rounded-2xl bg-[#FFD600]/14 border border-[#FFD600]/40 px-4 py-2.5 text-xs font-extrabold text-[#FFD600] flex items-center justify-center gap-1.5 text-center">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          현재 일반 멤버 비공개 상태 (운영진 김민재 · 원지영 미리보기 중)
        </div>
      )}
      {/* Top Mode Switcher */}
      <div className="flex items-center justify-between gap-2">
        <div
          className={`grid grid-cols-2 gap-1 p-1 rounded-full bg-[#16161E] border border-white/10 flex-1 ${
            MANITO_VIEWERS.includes(currentUser.name) ? "" : "w-full"
          }`}
        >
          <button
            type="button"
            onClick={() => setSubTab("vote")}
            className={`py-2 px-2.5 sm:px-3 rounded-full text-[11px] sm:text-xs font-extrabold transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
              subTab === "vote"
                ? "bg-[#1EC8FF] text-black"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>투표 {answeredCount}/{questions.length}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab("results");
              loadVotingData();
            }}
            className={`py-2 px-2.5 sm:px-3 rounded-full text-[11px] sm:text-xs font-extrabold transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
              subTab === "results"
                ? "bg-[#FFD600] text-black"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span>결과 발표</span>
          </button>
        </div>

        {MANITO_VIEWERS.includes(currentUser.name) && (
          <Link
            href="/present"
            className="px-3 sm:px-3.5 py-2.5 rounded-full bg-gradient-to-r from-[#FF2E93] to-[#7B61FF] text-white text-[11px] sm:text-xs font-extrabold flex items-center gap-1.5 shadow-[0_6px_22px_rgba(255,46,147,0.35)] hover:brightness-110 transition-all shrink-0 whitespace-nowrap"
          >
            <Presentation className="w-3.5 h-3.5 shrink-0" />
            발표 화면
          </Link>
        )}
      </div>

      {/* ================= SUB-TAB 1: VOTING STORY FLOW ================= */}
      {subTab === "vote" && currentQuestion && (
        <div className="space-y-4">
          {/* Closed Banner */}
          {settings.voting_closed && (
            <div className="rounded-2xl bg-[#FF2E93]/15 border border-[#FF2E93]/40 px-4 py-3 flex items-center gap-2.5 text-xs font-bold text-[#FF8EC4]">
              <Lock className="w-4 h-4 shrink-0" />
              관리자가 투표를 마감했습니다! 내가 제출한 답변만 확인할 수 있어요.
            </div>
          )}

          {/* Spotify Story Progress Segments */}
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
                  className={`h-2 flex-1 rounded-full transition-all ${
                    isActive
                      ? "bg-white scale-y-125 shadow-[0_0_10px_rgba(255,255,255,0.8)]"
                      : answered
                      ? "bg-[#1EC8FF]"
                      : "bg-white/15 hover:bg-white/30"
                  }`}
                />
              );
            })}
          </div>

          {/* Question Hero Poster Card — 슬라이드가 화면 밖으로 삐져나가도
              문서 폭을 밀어내지 않도록 이 상자 안에서 잘라 낸다 (fixed 하단 바 흔들림 방지) */}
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
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <div
                  className={`relative rounded-[30px] overflow-hidden bg-gradient-to-br ${palette.gradient} p-6 sm:p-7 border border-white/20 shadow-2xl`}
                  style={{ boxShadow: `0 18px 50px -15px ${palette.glow}` }}
                >
                  <div className="flex items-center justify-between mb-4">
                    <span className="font-display text-xs font-black tracking-wider px-3 py-1 rounded-full bg-black/35 backdrop-blur-md text-white">
                      질문 {String(currentIndex + 1).padStart(2, "0")} / {String(questions.length).padStart(2, "0")}
                    </span>
                    {myVotes.has(currentQuestion.id) && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-black text-[11px] font-black">
                        <Check className="w-3 h-3" />
                        응답 완료
                      </span>
                    )}
                  </div>

                  <h3 className="text-xl sm:text-2xl font-black text-white leading-snug tracking-tight drop-shadow-[0_2px_12px_rgba(0,0,0,0.3)]">
                    {currentQuestion.text}
                  </h3>
                </div>

                {/* Answer Input Panel */}
                <div className="rounded-[28px] bg-[#14141A] border border-white/10 p-5 space-y-5">
                  {currentQuestion.question_type === "member" && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-extrabold text-zinc-300">
                          멤버 선택 (1명)
                        </label>
                        {selectedTarget && (
                          <span
                            className="text-xs font-black px-2.5 py-0.5 rounded-full text-black"
                            style={{ backgroundColor: palette.accent }}
                          >
                            {selectedTarget} 선택됨
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                        {ALLOWED_MEMBERS.map((memberName) => {
                          const isSelf = memberName === currentUser.name;
                          const active = selectedTarget === memberName;
                          return (
                            <button
                              key={memberName}
                              type="button"
                              disabled={settings.voting_closed || isSelf}
                              onClick={() => {
                                if (!isSelf) setSelectedTarget(memberName);
                              }}
                              title={isSelf ? "본인에게는 투표할 수 없어요" : undefined}
                              className={`py-2.5 px-2 rounded-2xl text-sm font-bold transition-all border ${
                                isSelf
                                  ? "bg-white/[0.02] text-zinc-600 border-white/[0.05] cursor-not-allowed line-through"
                                  : active
                                  ? "bg-white text-black border-white scale-[1.04] shadow-lg"
                                  : "bg-white/[0.04] text-zinc-200 border-white/10 hover:bg-white/[0.1] disabled:opacity-60"
                              }`}
                            >
                              {isSelf ? `${memberName} (나)` : memberName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="text-xs font-extrabold text-zinc-300 block">
                      {currentQuestion.question_type === "free"
                        ? "하고 싶은 말 (송년회 피날레에 익명으로 공개돼요!)"
                        : "간단한 설명 / 이유 (익명으로 공개돼요!)"}
                    </label>
                    <textarea
                      rows={currentQuestion.question_type === "free" ? 5 : 3}
                      disabled={settings.voting_closed}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder={currentQuestion.placeholder}
                      className="w-full rounded-2xl bg-white/[0.05] border border-white/12 px-4 py-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#1EC8FF] transition-colors resize-none disabled:opacity-60"
                    />
                  </div>

                  {toast && (
                    <div className="rounded-2xl bg-[#1EC8FF]/15 border border-[#1EC8FF]/35 px-3.5 py-2.5 text-xs font-bold text-[#1EC8FF]">
                      {toast}
                    </div>
                  )}

                  {/* Navigation & Save Actions */}
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={currentIndex === 0}
                      onClick={() => goToQuestion(Math.max(0, currentIndex - 1))}
                      className="h-12 w-12 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center text-white disabled:opacity-30 hover:bg-white/[0.12] transition-colors shrink-0"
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
                        className="flex-1 h-12 rounded-full bg-[#1EC8FF] text-black font-black text-sm hover:brightness-110 active:scale-[0.98] disabled:opacity-50 transition-all shadow-[0_8px_24px_rgba(30,200,255,0.3)] flex items-center justify-center gap-1.5"
                      >
                        {saving ? (
                          <span className="w-4 h-4 rounded-full border-2 border-black border-t-transparent animate-spin" />
                        ) : currentIndex < questions.length - 1 ? (
                          <>
                            저장하고 다음 질문
                            <ChevronRight className="w-4 h-4" />
                          </>
                        ) : (
                          <>
                            <PartyPopper className="w-4 h-4" />
                            마지막 답변 저장하기
                          </>
                        )}
                      </button>
                    ) : (
                      <div className="flex-1 h-12 rounded-full bg-white/[0.06] text-zinc-400 font-bold text-xs flex items-center justify-center">
                        투표가 마감되었습니다
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={currentIndex === questions.length - 1}
                      onClick={() =>
                        goToQuestion(Math.min(questions.length - 1, currentIndex + 1))
                      }
                      className="h-12 w-12 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center text-white disabled:opacity-30 hover:bg-white/[0.12] transition-colors shrink-0"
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
        <div className="space-y-5">
          {!resultsRevealed && !previewAsAdmin ? (
            <div className="relative rounded-[30px] overflow-hidden bg-gradient-to-br from-[#1A1A24] via-[#121218] to-[#0E0E13] border border-white/12 p-10 sm:p-12 text-center space-y-5">
              <div className="absolute -top-16 left-1/2 -translate-x-1/2 w-64 h-64 bg-[#FFD600]/15 blur-[90px] pointer-events-none" />
              <div className="relative z-10 w-14 h-14 mx-auto rounded-2xl bg-[#FFD600]/15 border border-[#FFD600]/35 flex items-center justify-center">
                <Lock className="w-6 h-6 text-[#FFD600]" />
              </div>
              <h3 className="relative z-10 text-xl sm:text-2xl font-black text-white">
                송년회 당일 공개됩니다
              </h3>
              <div className="relative z-10 pt-1">
                <button
                  type="button"
                  onClick={() => setSubTab("vote")}
                  className="px-6 py-3 rounded-full bg-[#1EC8FF] text-black font-black text-sm hover:brightness-110 transition-all"
                >
                  내 투표 확인 / 수정하기 ({answeredCount}/{questions.length})
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {previewAsAdmin && (
                <div className="rounded-2xl bg-[#FFD600]/15 border border-[#FFD600]/40 px-4 py-3 flex items-center justify-between gap-2 text-xs font-bold text-[#FFE875]">
                  <span>👑 김민재·원지영 미리보기 — 일반 회원에게는 아직 비공개 상태예요!</span>
                  <Link
                    href="/present"
                    className="underline font-black whitespace-nowrap"
                  >
                    발표 화면 열기 →
                  </Link>
                </div>
              )}

              {/* Horizontal Question Selector Pills */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {results.map((r, idx) => (
                  <button
                    key={r.question.id}
                    type="button"
                    onClick={() => goToResult(idx)}
                    className={`shrink-0 px-3.5 py-2 rounded-full text-xs font-extrabold transition-all border ${
                      idx === selectedResultIdx
                        ? "bg-white text-black border-white"
                        : "bg-white/[0.04] text-zinc-400 border-white/10 hover:text-white"
                    }`}
                  >
                    Q{idx + 1}
                  </button>
                ))}
              </div>

              {results[selectedResultIdx] && (
                <div className="space-y-4 touch-pan-y" {...resultsSwipe}>
                  <div
                    className={`rounded-[28px] bg-gradient-to-br ${
                      getPalette(results[selectedResultIdx].question.theme_index).gradient
                    } p-5 sm:p-6 border border-white/20`}
                  >
                    <p className="font-display text-xs font-black tracking-wider text-white/85 mb-1.5">
                      질문 {String(selectedResultIdx + 1).padStart(2, "0")} / {String(results.length).padStart(2, "0")}
                    </p>
                    <h3 className="text-xl sm:text-2xl font-black text-white leading-snug">
                      {results[selectedResultIdx].question.text}
                    </h3>
                  </div>

                  <PodiumView result={results[selectedResultIdx]} revealStage={3} />

                  {/* Previous / Next Question Navigation Buttons */}
                  <div className="flex items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={selectedResultIdx === 0}
                      onClick={() => goToResult(Math.max(0, selectedResultIdx - 1))}
                      className="h-12 px-4 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-sm font-bold text-white flex items-center justify-center gap-1 disabled:opacity-30 transition-all shrink-0"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      이전
                    </button>

                    <button
                      type="button"
                      disabled={selectedResultIdx >= results.length - 1}
                      onClick={() =>
                        goToResult(Math.min(results.length - 1, selectedResultIdx + 1))
                      }
                      className="flex-1 h-12 rounded-full bg-[#1EC8FF] text-black font-black text-sm hover:brightness-110 active:scale-[0.98] disabled:opacity-35 transition-all shadow-[0_8px_24px_rgba(30,200,255,0.3)] flex items-center justify-center gap-1.5"
                    >
                      {selectedResultIdx < results.length - 1 ? (
                        <>
                          다음 질문으로 ({selectedResultIdx + 2}/{results.length})
                          <ChevronRight className="w-4 h-4" />
                        </>
                      ) : (
                        "마지막 질문입니다 🎉"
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
