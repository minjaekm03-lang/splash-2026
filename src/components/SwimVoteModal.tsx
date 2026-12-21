"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  RotateCcw,
  Waves,
  X,
} from "lucide-react";
import {
  SWIM_CHOICE_LABEL,
  buildSwimNudgeMessage,
  isUnvoted,
  normalizeSwimVoteFlags,
  normalizeSwimVotes,
  type SwimVoteChoice,
  type SwimVoteResponse,
} from "@/lib/swimVote";

const CHOICES: SwimVoteChoice[] = ["sat", "sun", "absent"];

/**
 * 홈 카드 — 김민재 님 홈의 `운영 현황` 아래에만 나오는 1줄~컴팩트 카드.
 * 이번 주 토·일 날짜와 현재 참여 요약(토 n · 일 n · 불참 n · 미투표 m)을 보여 주고,
 * 누르면 투표 팝업을 연다.
 */
export function SwimVoteHomeCard({
  data,
  onOpen,
}: {
  data: SwimVoteResponse | null;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="swim-vote-card"
      aria-haspopup="dialog"
      aria-label="주말 수영 투표 열기"
      className="w-full text-left rounded-[24px] border border-[#1EC8FF]/25 bg-gradient-to-br from-[#1EC8FF]/10 via-white/[0.02] to-[#14141C] px-4 py-3 transition-all hover:brightness-110 active:scale-[0.99]"
    >
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-[#1EC8FF]/18 border border-[#1EC8FF]/40 flex items-center justify-center text-[#1EC8FF] shrink-0">
          <Waves className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-black text-white leading-tight whitespace-nowrap">
              주말 수영 투표
            </p>
            <span className="px-1.5 py-px rounded-full bg-[#FFD600]/15 border border-[#FFD600]/35 text-[#FFE875] text-[9px] font-black shrink-0 whitespace-nowrap">
              테스트 · 나만 보기
            </span>
          </div>
          <p
            data-testid="swim-vote-summary"
            className="mt-1 text-[11px] font-bold text-zinc-300 leading-tight truncate"
          >
            {data ? (
              <>
                <span className="text-zinc-400">
                  {data.weekend.satLabel} · {data.weekend.sunLabel}
                </span>
                {" · "}토{" "}
                <span className="text-[#7CEEFF]">{data.summary.sat}</span>
                {" · "}일{" "}
                <span className="text-[#7CEEFF]">{data.summary.sun}</span>
                {" · "}불참{" "}
                <span className="text-[#FF9B80]">{data.summary.absent}</span>
                {" · "}미투표{" "}
                <span className="text-[#FFE875]">{data.summary.unvoted}</span>
              </>
            ) : (
              "투표 현황 불러오는 중..."
            )}
          </p>
        </div>
        <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
      </div>
    </button>
  );
}

/**
 * 주말 수영 투표 팝업 — 김민재 님 전용.
 * 배경 클릭·X·ESC·뒤로 가기(홈 화면 history)로 닫힌다.
 */
export function SwimVoteModal({
  open,
  onClose,
  currentUserName,
  data,
  loading,
  error,
  onToggle,
  onReset,
}: {
  open: boolean;
  onClose: () => void;
  currentUserName: string;
  data: SwimVoteResponse | null;
  loading: boolean;
  error: string;
  onToggle: (member: string, choice: SwimVoteChoice) => void | Promise<void>;
  onReset: () => void | Promise<void>;
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [testOpen, setTestOpen] = useState(false);

  // 복사 피드백을 정리하고 팝업을 닫는다 (X·배경 클릭·ESC 공통)
  const handleClose = useCallback(() => {
    setCopied(false);
    setCopyError("");
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    onClose();
  }, [onClose]);

  // ESC로 닫기
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, handleClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const normalizedVotes = useMemo(
    () => (data ? normalizeSwimVotes(data.votes, data.members) : {}),
    [data]
  );

  const myVote = data
    ? normalizeSwimVoteFlags(normalizedVotes[currentUserName])
    : { sat: false, sun: false, absent: false };

  const groups = useMemo(() => {
    if (!data) return [];
    const names = data.members;
    return [
      {
        key: "sat" as const,
        label: "토",
        dateShort: data.weekend.satShort,
        countTone: "text-[#7CEEFF]",
        chipTone: "border-[#1EC8FF]/35 bg-[#1EC8FF]/12 text-[#7CEEFF]",
        names: names.filter((n) => normalizedVotes[n]?.sat),
      },
      {
        key: "sun" as const,
        label: "일",
        dateShort: data.weekend.sunShort,
        countTone: "text-[#7CEEFF]",
        chipTone: "border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#7CEEFF]",
        names: names.filter((n) => normalizedVotes[n]?.sun),
      },
      {
        key: "absent" as const,
        label: "불참",
        dateShort: "",
        countTone: "text-[#FF9B80]",
        chipTone: "border-[#FF6B4A]/35 bg-[#FF6B4A]/12 text-[#FF9B80]",
        names: names.filter((n) => normalizedVotes[n]?.absent),
      },
      {
        key: "unvoted" as const,
        label: "미투표",
        dateShort: "",
        countTone: "text-zinc-300",
        chipTone: "border-white/12 bg-white/[0.05] text-zinc-300",
        names: names.filter((n) => isUnvoted(normalizedVotes[n])),
      },
    ];
  }, [data, normalizedVotes]);

  const nudgeMessage = useMemo(
    () =>
      data
        ? buildSwimNudgeMessage(data.weekend, normalizedVotes, data.members)
        : null,
    [data, normalizedVotes]
  );

  const otherMembers = useMemo(
    () => (data ? data.members.filter((n) => n !== currentUserName) : []),
    [data, currentUserName]
  );

  const handleCopy = useCallback(async () => {
    if (!nudgeMessage) return;
    setCopyError("");
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(nudgeMessage);
      } else {
        const ta = document.createElement("textarea");
        ta.value = nudgeMessage;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (!ok) throw new Error("copy failed");
      }
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2400);
    } catch {
      setCopyError("복사하지 못했어요. 문구를 길게 눌러 직접 복사해 주세요.");
    }
  }, [nudgeMessage]);

  const handleReset = useCallback(() => {
    if (
      !window.confirm(
        "이번 주말 수영 투표 테스트 데이터를 모두 지울까요? (김민재님 투표 포함)"
      )
    ) {
      return;
    }
    void onReset();
  }, [onReset]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="swim-vote-modal"
          data-testid="swim-vote-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-3 sm:p-4"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="주말 수영 투표"
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 34, mass: 0.9 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88dvh] flex flex-col overflow-hidden rounded-[30px] bg-[#14141B] border border-[#1EC8FF]/30 shadow-[0_24px_60px_rgba(0,0,0,0.8)]"
          >
            {/* 상단 고정 헤더 */}
            <div className="shrink-0 px-4 pt-4 pb-3 border-b border-white/[0.07]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#1EC8FF]/18 border border-[#1EC8FF]/40 flex items-center justify-center text-[#1EC8FF] shrink-0">
                    <Waves className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-black text-white leading-tight">
                      주말 수영 투표
                    </h3>
                    <p className="text-[10.5px] font-semibold text-zinc-400 leading-tight mt-0.5">
                      김민재님만 볼 수 있는 테스트 카드예요
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="주말 수영 투표 닫기"
                  data-testid="swim-vote-close"
                  className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/15 flex items-center justify-center text-zinc-300 shrink-0 active:scale-95 transition-all"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 내부 스크롤 본문 */}
            <div
              data-testid="swim-vote-modal-body"
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] space-y-3"
            >
              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-[#FF6B4A]/35 bg-[#FF6B4A]/10 px-3 py-2 text-[10.5px] font-bold text-[#FF9B80] leading-snug"
                >
                  {error}
                </p>
              )}

              {!data ? (
                <p className="py-10 text-center text-[11px] font-semibold text-zinc-500">
                  {loading ? "투표 현황을 불러오는 중..." : "투표 현황을 불러오지 못했어요."}
                </p>
              ) : (
                <>
                  {/* 이번 주말 날짜 */}
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#1EC8FF]/25 bg-gradient-to-r from-[#1EC8FF]/12 via-transparent to-transparent px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-[10px] font-black tracking-wide text-[#7CEEFF]">
                        이번 주말
                      </p>
                      <p
                        data-testid="swim-vote-weekend"
                        className="text-[13px] font-black text-white mt-0.5 tabular-nums"
                      >
                        {data.weekend.satLabel}
                        <span className="text-zinc-500 mx-1">·</span>
                        {data.weekend.sunLabel}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#FFD600]/15 border border-[#FFD600]/35 text-[#FFE875] text-[10px] font-black whitespace-nowrap shrink-0">
                      테스트 · 나만 보기
                    </span>
                  </div>

                  {/* 내 투표 — 토/일/불참 */}
                  <div>
                    <p className="px-1 text-[11px] font-extrabold text-zinc-300">
                      내 투표{" "}
                      <span className="text-zinc-500 font-bold">
                        (탭하면 바로 저장돼요)
                      </span>
                    </p>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {CHOICES.map((choice) => {
                        const selected = myVote[choice];
                        const isAbsent = choice === "absent";
                        const subLabel = isAbsent
                          ? "이번 주말"
                          : choice === "sat"
                          ? data.weekend.satShort
                          : data.weekend.sunShort;
                        const selectedCls = isAbsent
                          ? "bg-[#FF7A59] text-black border-[#FF7A59] shadow-[0_4px_16px_rgba(255,122,89,0.32)]"
                          : "bg-[#1EC8FF] text-black border-[#1EC8FF] shadow-[0_4px_16px_rgba(30,200,255,0.35)]";
                        return (
                          <button
                            key={choice}
                            type="button"
                            data-testid={`swim-choice-${choice}`}
                            aria-pressed={selected}
                            aria-label={`${SWIM_CHOICE_LABEL[choice]} ${selected ? "선택됨 — 다시 누르면 해제" : "선택"}`}
                            onClick={() => void onToggle(currentUserName, choice)}
                            className={`rounded-2xl border px-2 py-2.5 flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 ${
                              selected
                                ? selectedCls
                                : "bg-white/[0.04] text-zinc-200 border-white/12 hover:bg-white/[0.08]"
                            }`}
                          >
                            <span className="text-[15px] font-black leading-none">
                              {SWIM_CHOICE_LABEL[choice]}
                            </span>
                            <span
                              className={`text-[10px] font-bold leading-none ${
                                selected ? "opacity-70" : "text-zinc-500"
                              }`}
                            >
                              {subLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-1.5 px-1 text-[10px] font-semibold text-zinc-500 leading-snug">
                      토·일은 둘 다 고를 수 있어요. 불참을 고르면 토·일은 풀리고, 토·일을 고르면 불참은 풀려요. 선택된 버튼을 다시 누르면 취소돼요.
                    </p>
                  </div>

                  {/* 참여 현황 — 인원수 + 13명 이름 배지 */}
                  <div>
                    <p className="px-1 text-[11px] font-extrabold text-zinc-300">
                      참여 현황{" "}
                      <span className="text-zinc-500 font-bold">
                        ({data.members.length}명)
                      </span>
                    </p>
                    <div className="mt-2 grid grid-cols-4 gap-1.5">
                      {[
                        {
                          label: "토",
                          value: data.summary.sat,
                          cls: "border-[#1EC8FF]/30 bg-[#1EC8FF]/12 text-[#7CEEFF]",
                        },
                        {
                          label: "일",
                          value: data.summary.sun,
                          cls: "border-[#00E5FF]/30 bg-[#00E5FF]/10 text-[#7CEEFF]",
                        },
                        {
                          label: "불참",
                          value: data.summary.absent,
                          cls: "border-[#FF6B4A]/30 bg-[#FF6B4A]/12 text-[#FF9B80]",
                        },
                        {
                          label: "미투표",
                          value: data.summary.unvoted,
                          cls: "border-white/12 bg-white/[0.05] text-zinc-200",
                        },
                      ].map((cell) => (
                        <div
                          key={cell.label}
                          data-testid={`swim-stat-${cell.label}`}
                          className={`rounded-xl border px-1.5 py-1.5 text-center ${cell.cls}`}
                        >
                          <p className="text-[9.5px] font-extrabold opacity-80 leading-none">
                            {cell.label}
                          </p>
                          <p className="text-[15px] font-black leading-tight mt-1 tabular-nums">
                            {cell.value}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-2 space-y-1.5">
                      {groups.map((g) => (
                        <div
                          key={g.key}
                          data-testid={`swim-group-${g.key}`}
                          className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[11px] font-black ${g.countTone}`}
                            >
                              {g.label}
                              {g.dateShort && (
                                <span className="ml-1 text-[9.5px] font-bold text-zinc-500">
                                  {g.dateShort}
                                </span>
                              )}
                            </span>
                            <span className="text-[10.5px] font-black text-zinc-400 tabular-nums">
                              {g.names.length}명
                            </span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {g.names.length === 0 ? (
                              <span className="text-[10px] font-semibold text-zinc-600">
                                없음
                              </span>
                            ) : (
                              g.names.map((name) => (
                                <span
                                  key={name}
                                  className={`px-1.5 py-0.5 rounded-full border text-[10.5px] font-extrabold leading-tight ${g.chipTone} ${
                                    name === currentUserName
                                      ? "ring-1 ring-white/40"
                                      : ""
                                  }`}
                                >
                                  {name}
                                </span>
                              ))
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="mt-1.5 px-1 text-[10px] font-semibold text-zinc-500 leading-snug">
                      토·일 둘 다 고른 사람은 토와 일 양쪽에 보여요.
                    </p>
                  </div>

                  {/* 투표 독려 문구 */}
                  <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-extrabold text-white">
                        투표 독려 문구
                      </p>
                      <button
                        type="button"
                        onClick={handleCopy}
                        disabled={!nudgeMessage}
                        data-testid="swim-copy-nudge"
                        className={`px-2.5 py-1.5 rounded-full border text-[10.5px] font-black flex items-center gap-1 transition-all active:scale-95 disabled:opacity-40 disabled:active:scale-100 ${
                          copied
                            ? "bg-[#1EC8FF] border-[#1EC8FF] text-black"
                            : "bg-white/[0.08] hover:bg-white/[0.15] border-white/12 text-white"
                        }`}
                      >
                        {copied ? (
                          <>
                            <Check className="w-3 h-3" />
                            복사됨
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            문구 복사
                          </>
                        )}
                      </button>
                    </div>
                    {nudgeMessage ? (
                      <pre
                        data-testid="swim-nudge-preview"
                        className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-black/35 border border-white/[0.06] px-2.5 py-2 text-[11px] font-semibold text-zinc-200 leading-relaxed font-sans"
                      >
                        {nudgeMessage}
                      </pre>
                    ) : (
                      <p
                        data-testid="swim-nudge-empty"
                        className="mt-2 text-[11px] font-semibold text-zinc-500 leading-snug"
                      >
                        {data.members.length}명 모두 투표를 마쳤어요. 독려할 사람이 없어요.
                      </p>
                    )}
                    {copied && (
                      <p
                        role="status"
                        className="mt-1.5 text-[10px] font-bold text-[#7CEEFF]"
                      >
                        독려 문구를 복사했어요. 단체방에 붙여 넣으면 돼요.
                      </p>
                    )}
                    {copyError && (
                      <p className="mt-1.5 text-[10px] font-bold text-[#FF9B80]">
                        {copyError}
                      </p>
                    )}
                  </div>

                  {/* 가상 투표 테스트 (접었다 펼치기) */}
                  <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => setTestOpen((v) => !v)}
                      aria-expanded={testOpen}
                      data-testid="swim-test-toggle"
                      className="w-full flex items-center justify-between gap-2 text-left"
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-extrabold text-zinc-200">
                          가상 투표 테스트
                        </p>
                        <p className="text-[10px] font-semibold text-zinc-500 mt-0.5 leading-snug">
                          다른 모임원 투표를 흉내 내 보는 테스트 데이터예요
                        </p>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${
                          testOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {testOpen && (
                      <div className="mt-2.5 space-y-1.5">
                        <p className="rounded-xl border border-[#FFD600]/30 bg-[#FFD600]/10 px-2.5 py-1.5 text-[10px] font-bold text-[#FFE875] leading-snug">
                          테스트 데이터 · 실제 다른 모임원 계정에는 아무 영향 없어요
                        </p>
                        {otherMembers.map((name) => {
                          const f = normalizeSwimVoteFlags(
                            normalizedVotes[name]
                          );
                          return (
                            <div
                              key={name}
                              data-testid={`swim-test-row-${name}`}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="text-[11.5px] font-extrabold text-zinc-200 truncate">
                                {name}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                {CHOICES.map((choice) => {
                                  const on = f[choice];
                                  const isAbsent = choice === "absent";
                                  return (
                                    <button
                                      key={choice}
                                      type="button"
                                      data-testid={`swim-test-${name}-${choice}`}
                                      aria-pressed={on}
                                      aria-label={`${name} ${SWIM_CHOICE_LABEL[choice]} ${on ? "해제" : "선택"}`}
                                      onClick={() => void onToggle(name, choice)}
                                      className={`px-2 py-1 rounded-full border text-[10px] font-black leading-none transition-all active:scale-95 ${
                                        on
                                          ? isAbsent
                                            ? "bg-[#FF7A59] text-black border-[#FF7A59]"
                                            : "bg-[#1EC8FF] text-black border-[#1EC8FF]"
                                          : "bg-white/[0.04] text-zinc-400 border-white/10 hover:bg-white/[0.08]"
                                      }`}
                                    >
                                      {SWIM_CHOICE_LABEL[choice]}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                        <button
                          type="button"
                          onClick={handleReset}
                          data-testid="swim-reset"
                          className="mt-1.5 w-full py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[10.5px] font-black text-zinc-300 flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                        >
                          <RotateCcw className="w-3 h-3" />
                          이번 주말 테스트 데이터 초기화
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
