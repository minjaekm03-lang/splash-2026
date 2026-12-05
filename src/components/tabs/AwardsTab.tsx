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
  const [selectedTarget, setSelectedTarget] = useState<string>("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");
  const [loading, setLoading] = useState(true);

  // Results state
  const [results, setResults] = useState<QuestionResult[]>([]);
  const [resultsRevealed, setResultsRevealed] = useState(false);
  const [previewAsAdmin, setPreviewAsAdmin] = useState(false);
  const [unlockedByPasscode, setUnlockedByPasscode] = useState(false);
  const [resultPasscode, setResultPasscode] = useState("");
  const [resultPassError, setResultPassError] = useState("");
  const [resultUnlocking, setResultUnlocking] = useState(false);
  const [selectedResultIdx, setSelectedResultIdx] = useState(0);

  const scrollTopForVote = useCallback(() => {
    if (typeof window === "undefined") return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleUnlockInlineResults = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(resultPasscode)) {
      setResultPassError("비밀번호 숫자 4자리를 입력해 주세요.");
      return;
    }
    setResultUnlocking(true);
    setResultPassError("");
    try {
      const res = await fetch("/api/present/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: resultPasscode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResultPassError(data.error || "비밀번호가 올바르지 않습니다.");
        setResultPasscode("");
        return;
      }
      setResults(data.results || []);
      setUnlockedByPasscode(true);
      setResultPasscode("");
      scrollTopForVote();
    } catch {
      setResultPassError("네트워크 오류가 발생했습니다.");
    } finally {
      setResultUnlocking(false);
    }
  };

  const loadVotingData = useCallback(async () => {
    try {
      const [votesRes, resultsRes] = await Promise.all([
        fetch("/api/votes", { cache: "no-store" }),
        fetch("/api/results", { cache: "no-store" }),
      ]);
      if (votesRes.ok) {
        const data = await votesRes.json();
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
    (nextIdx: number) => {
      setCurrentIndex(nextIdx);
      scrollTopForVote();
    },
    [scrollTopForVote]
  );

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
      <div className="py-20 flex justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#1ED760] border-t-transparent animate-spin" />
      </div>
    );
  }

  const palette = currentQuestion ? getPalette(currentQuestion.theme_index) : getPalette(0);

  return (
    <div className="space-y-5 pb-8">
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
                ? "bg-[#1ED760] text-black"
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
                      ? "bg-[#1ED760]"
                      : "bg-white/15 hover:bg-white/30"
                  }`}
                />
              );
            })}
          </div>

          {/* Question Hero Poster Card */}
          <AnimatePresence mode="wait">
            <motion.div
              key={currentQuestion.id}
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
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
                    className="w-full rounded-2xl bg-white/[0.05] border border-white/12 px-4 py-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#1ED760] transition-colors resize-none disabled:opacity-60"
                  />
                </div>

                {toast && (
                  <div className="rounded-2xl bg-[#1ED760]/15 border border-[#1ED760]/35 px-3.5 py-2.5 text-xs font-bold text-[#1ED760]">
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
                      className="flex-1 h-12 rounded-full bg-[#1ED760] text-black font-black text-sm hover:brightness-110 active:scale-[0.98] disabled:opacity-50 transition-all shadow-[0_8px_24px_rgba(30,215,96,0.3)] flex items-center justify-center gap-1.5"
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
      )}

      {/* ================= SUB-TAB 2: RESULTS & OLYMPIC PODIUM ================= */}
      {subTab === "results" && (
        <div className="space-y-5">
          {!resultsRevealed && !previewAsAdmin && !unlockedByPasscode ? (
            <div className="relative rounded-[30px] overflow-hidden bg-gradient-to-br from-[#1A1A24] via-[#121218] to-[#0E0E13] border border-white/12 p-6 sm:p-10 text-center space-y-5">
              <div className="absolute -top-16 left-1/2 -translate-x-1/2 w-64 h-64 bg-[#FFD600]/15 blur-[90px] pointer-events-none" />
              <div className="relative z-10 w-14 h-14 mx-auto rounded-2xl bg-[#FFD600]/15 border border-[#FFD600]/35 flex items-center justify-center">
                <Lock className="w-6 h-6 text-[#FFD600]" />
              </div>
              <div className="relative z-10 space-y-1.5">
                <h3 className="text-xl sm:text-2xl font-black text-white">
                  송년회 당일에 공개됩니다! 🥂
                </h3>
                <p className="text-xs sm:text-sm text-zinc-400 max-w-sm mx-auto leading-relaxed">
                  당일 현장에서 공개되는 비밀번호 4자리를 입력하면
                  <br />
                  바로 여기에서 전체 순위와 이유를 확인할 수 있어요.
                </p>
              </div>

              <form
                onSubmit={handleUnlockInlineResults}
                className="relative z-10 max-w-xs mx-auto space-y-3"
              >
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={4}
                  value={resultPasscode}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                    setResultPasscode(digits);
                    setResultPassError("");
                  }}
                  placeholder="입장 비밀번호 4자리 입력"
                  className="w-full text-center tracking-[0.4em] font-display text-lg font-black rounded-2xl bg-white/[0.06] border border-white/15 px-4 py-3.5 text-white placeholder:tracking-normal placeholder:text-xs placeholder:font-semibold placeholder:text-zinc-500 focus:outline-none focus:border-[#1ED760]"
                />

                {resultPassError && (
                  <p className="text-xs font-bold text-[#FF7AB8]">
                    ⚠️ {resultPassError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={resultUnlocking || resultPasscode.length < 4}
                  className="w-full py-3.5 rounded-full bg-[#1ED760] text-black font-black text-sm hover:brightness-110 active:scale-[0.98] disabled:opacity-40 transition-all shadow-[0_8px_24px_rgba(30,215,96,0.3)]"
                >
                  {resultUnlocking ? "확인 중..." : "비밀번호로 결과 보기"}
                </button>
              </form>

              <div className="relative z-10 pt-1">
                <button
                  type="button"
                  onClick={() => setSubTab("vote")}
                  className="text-xs font-bold text-zinc-400 hover:text-white underline"
                >
                  내 투표 확인 / 수정하기 ({answeredCount}/{questions.length})
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {previewAsAdmin && (
                <div className="rounded-2xl bg-[#FFD600]/15 border border-[#FFD600]/40 px-4 py-3 flex items-center justify-between gap-2 text-xs font-bold text-[#FFE875]">
                  <span>👑 관리자(김민재) 미리보기 모드 — 일반 회원에게는 아직 비공개 상태예요!</span>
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
                    onClick={() => {
                      setSelectedResultIdx(idx);
                      scrollTopForVote();
                    }}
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
                <div className="space-y-4">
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
                      onClick={() => {
                        setSelectedResultIdx((i) => Math.max(0, i - 1));
                        scrollTopForVote();
                      }}
                      className="h-12 px-4 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-sm font-bold text-white flex items-center justify-center gap-1 disabled:opacity-30 transition-all shrink-0"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      이전
                    </button>

                    <button
                      type="button"
                      disabled={selectedResultIdx >= results.length - 1}
                      onClick={() => {
                        setSelectedResultIdx((i) =>
                          Math.min(results.length - 1, i + 1)
                        );
                        scrollTopForVote();
                      }}
                      className="flex-1 h-12 rounded-full bg-[#1ED760] text-black font-black text-sm hover:brightness-110 active:scale-[0.98] disabled:opacity-35 transition-all shadow-[0_8px_24px_rgba(30,215,96,0.3)] flex items-center justify-center gap-1.5"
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
