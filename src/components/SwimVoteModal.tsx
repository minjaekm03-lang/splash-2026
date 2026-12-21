"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, ChevronRight, Copy, RotateCcw, X } from "lucide-react";
import { ADMIN_NAME } from "@/lib/constants";
import {
  SWIM_CHOICE_LABEL,
  buildSwimNudgeMessage,
  isUnvoted,
  normalizeSwimVoteFlags,
  normalizeSwimVotes,
  type SwimVoteChoice,
  type SwimVoteResponse,
  type SwimWeekendInfo,
} from "@/lib/swimVote";

const CHOICES: SwimVoteChoice[] = ["sat", "sun", "absent"];

const RUBIK_STACK =
  'var(--font-poster), "Rubik", "Pretendard Variable", sans-serif';

/** `12/26` + `12/27` → `12/26-27` (달이 다르면 `12/31-01/01`) */
function weekendTitle(w: SwimWeekendInfo): string {
  const [satM, satD] = w.satShort.split("/");
  const [sunM, sunD] = w.sunShort.split("/");
  const range =
    satM === sunM ? `${satM}/${satD}-${sunD}` : `${satM}/${satD}-${sunM}/${sunD}`;
  return `${range} 수영`;
}

/** `12/26` + `12/27` → `12월 26일 토 · 27일 일` (달이 다르면 `12월 31일 토 · 1월 1일 일`) */
function weekendLong(w: SwimWeekendInfo): string {
  const [satM, satD] = w.satShort.split("/").map((v) => parseInt(v, 10));
  const [sunM, sunD] = w.sunShort.split("/").map((v) => parseInt(v, 10));
  if (satM === sunM) {
    return `${satM}월 ${satD}일 토 · ${sunD}일 일`;
  }
  return `${satM}월 ${satD}일 토 · ${sunM}월 ${sunD}일 일`;
}

/**
 * 홈 카드 — 김민재 님 홈의 `운영 현황` 아래에만 나오는 시그니처 카드.
 * 시안 3 (`SPLASH 웨이브 히어로`): 대각선 시안 그라디언트 + 은은한 웨이브 라인.
 * 왼쪽에 `— SPLASH` + `12/26-27 수영`, 오른쪽에 `토 n · 일 n ›` 글래스 필 + 본인 선택 상태.
 * (앱 루트 폰트가 14.5px이라 치수는 rem 유틸 대신 px 값으로 시안 그대로 옮긴다.)
 */
export function SwimVoteHomeCard({
  data,
  onOpen,
}: {
  data: SwimVoteResponse | null;
  onOpen: () => void;
}) {
  const normalizedVotes = useMemo(
    () => (data ? normalizeSwimVotes(data.votes, data.members) : {}),
    [data]
  );
  const myVote = data
    ? normalizeSwimVoteFlags(normalizedVotes[ADMIN_NAME])
    : null;

  // 본인(김민재 님) 현재 선택 상태 — 이 카드는 김민재 님 홈에만 보인다
  const status = data
    ? myVote?.absent
      ? { text: "불참", color: "rgba(255,179,160,.95)", dot: "#FF8A6B", glow: "0 0 8px rgba(255,138,107,.7)" }
      : myVote?.sat && myVote?.sun
        ? { text: "토·일 참여", color: "#A6ECFF", dot: "#7CEBFF", glow: "0 0 8px rgba(30,200,255,.95)" }
        : myVote?.sat
          ? { text: "토 참여", color: "#A6ECFF", dot: "#7CEBFF", glow: "0 0 8px rgba(30,200,255,.95)" }
          : myVote?.sun
            ? { text: "일 참여", color: "#A6ECFF", dot: "#7CEBFF", glow: "0 0 8px rgba(30,200,255,.95)" }
            : { text: "미투표", color: "rgba(255,255,255,.48)", dot: "#5B6270", glow: "none" }
    : { text: "불러오는 중", color: "rgba(255,255,255,.48)", dot: "#5B6270", glow: "none" };

  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="swim-vote-card"
      aria-haspopup="dialog"
      aria-label="주말 수영 투표 열기"
      className="relative w-full overflow-hidden text-left rounded-[24px] border border-[#7CEBFF]/30 pl-[18px] pr-[16px] py-[17px] flex items-center gap-[10px] transition-all hover:brightness-110 active:scale-[0.99]"
      style={{
        background:
          "linear-gradient(135deg, rgba(30,200,255,.34) 0%, rgba(30,170,255,.17) 30%, rgba(12,40,64,.55) 58%, rgba(8,16,28,.95) 100%)",
        boxShadow:
          "inset 0 1px 0 rgba(255,255,255,.2), 0 20px 44px -22px rgba(0,0,0,.9), 0 14px 38px -22px rgba(30,200,255,.6)",
      }}
    >
      {/* 은은한 웨이브 라인 */}
      <svg
        aria-hidden="true"
        className="absolute right-[-14px] top-[-10px] w-[210px] h-[120px] opacity-55 pointer-events-none"
        viewBox="0 0 210 120"
        fill="none"
        preserveAspectRatio="none"
      >
        <path
          d="M-10 62 C 30 38, 58 84, 98 60 S 158 34, 220 62"
          stroke="rgba(140,235,255,.32)"
          strokeWidth="1.2"
        />
        <path
          d="M-10 82 C 34 58, 62 102, 104 80 S 164 56, 220 82"
          stroke="rgba(140,235,255,.2)"
          strokeWidth="1.2"
        />
        <path
          d="M-10 102 C 30 82, 66 118, 110 98 S 170 78, 220 102"
          stroke="rgba(140,235,255,.12)"
          strokeWidth="1.2"
        />
      </svg>

      <div className="relative flex-1 min-w-0">
        <div
          className="flex items-center gap-[6px] leading-none"
          style={{
            fontFamily: RUBIK_STACK,
            fontWeight: 800,
            fontSize: "9.5px",
            letterSpacing: "0.22em",
            color: "rgba(170,238,255,.82)",
          }}
        >
          <i
            aria-hidden="true"
            className="block w-[14px] h-px rounded-[1px]"
            style={{ background: "rgba(170,238,255,.55)" }}
          />
          SPLASH
        </div>
        <div
          className="mt-[7px] text-[17px] font-extrabold tracking-[-0.02em] text-white leading-[1.2] tabular-nums"
          style={{ textShadow: "0 2px 14px rgba(4,24,38,.6)" }}
        >
          {data ? weekendTitle(data.weekend) : "주말 수영"}
        </div>
      </div>

      <div className="relative flex-none flex flex-col items-end gap-[8px]">
        <div
          data-testid="swim-vote-summary"
          className="inline-flex items-center gap-[5px] whitespace-nowrap py-[7px] px-[11px] rounded-full text-[11.5px] font-bold text-[#E4FAFF] tabular-nums tracking-[0.01em]"
          style={{
            background: "rgba(4,16,26,.5)",
            border: "1px solid rgba(124,235,255,.4)",
            boxShadow:
              "inset 0 1px 0 rgba(255,255,255,.16), 0 6px 16px -8px rgba(0,10,18,.8)",
          }}
        >
          {data ? `토 ${data.summary.sat} · 일 ${data.summary.sun}` : "토 – · 일 –"}
          <ChevronRight
            aria-hidden="true"
            className="w-[12px] h-[12px] text-white/55 ml-px"
            strokeWidth={2.4}
          />
        </div>
        <div
          data-testid="swim-vote-status"
          className="flex items-center gap-[5px] text-[11.5px] font-semibold leading-none tracking-[-0.005em]"
          style={{ color: status.color }}
        >
          <i
            aria-hidden="true"
            className="block w-[5px] h-[5px] rounded-full"
            style={{ background: status.dot, boxShadow: status.glow }}
          />
          {status.text}
        </div>
      </div>
    </button>
  );
}

/**
 * 주말 수영 투표 팝업 — 김민재 님 전용.
 * 시안 3 (`SPLASH 웨이브 히어로`): 방사형 시안/블루 광원 히어로 + 세로형 선택 카드 3장
 * + 도트 1단 참여 현황 리스트 + 하단 액션 바(카톡 독려 문구 복사 · 테스트 ⌄).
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
    setTestOpen(false);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    onClose();
  }, [onClose]);

  // 어떤 경로로 닫혀도(뒤로 가기 포함) 다음에 열 때 테스트 패널은 접힌 기본 상태로
  useEffect(() => {
    if (!open) {
      setTestOpen(false);
      setCopied(false);
      setCopyError("");
    }
  }, [open]);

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
        dot: "#1EC8FF",
        glow: "0 0 8px rgba(30,200,255,.75)",
        names: names.filter((n) => normalizedVotes[n]?.sat),
      },
      {
        key: "sun" as const,
        label: "일",
        dot: "#6FB6FF",
        glow: "0 0 8px rgba(111,182,255,.6)",
        names: names.filter((n) => normalizedVotes[n]?.sun),
      },
      {
        key: "absent" as const,
        label: "불참",
        dot: "#FF8A6B",
        glow: "0 0 8px rgba(255,138,107,.55)",
        names: names.filter((n) => normalizedVotes[n]?.absent),
      },
      {
        key: "unvoted" as const,
        label: "미투표",
        dot: "#5B6270",
        glow: "none",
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
          className="fixed inset-0 z-[70] bg-[#04080E]/88 backdrop-blur-md flex items-end sm:items-center justify-center p-[16px]"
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
            className="w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden rounded-[28px] bg-[#0A111B] border border-white/[0.085]"
            style={{
              boxShadow:
                "inset 0 1px 0 rgba(255,255,255,.06), 0 40px 80px -30px rgba(0,0,0,.95)",
            }}
          >
            {/* 히어로 헤더 — 방사형 시안/블루 광원 + 미세한 웨이브 라인 */}
            <div
              data-testid="swim-vote-hero"
              className="relative shrink-0 overflow-hidden px-[20px] pt-[22px] pb-[20px] border-b border-white/[0.06]"
              style={{
                background:
                  "radial-gradient(120% 150% at 12% -30%, rgba(30,200,255,.34) 0%, rgba(43,140,255,.16) 38%, transparent 68%), radial-gradient(70% 100% at 96% -10%, rgba(0,229,255,.16), transparent 70%)",
              }}
            >
              <svg
                aria-hidden="true"
                className="absolute left-0 right-0 bottom-[-2px] w-full h-[54px] opacity-[0.42] pointer-events-none"
                viewBox="0 0 358 54"
                fill="none"
                preserveAspectRatio="none"
              >
                <path
                  d="M-10 43 C 50 25, 96 55, 168 43 S 292 27, 370 45"
                  stroke="rgba(160,240,255,.28)"
                  strokeWidth="1.2"
                />
                <path
                  d="M-10 51 C 56 37, 104 60, 178 51 S 300 37, 370 52"
                  stroke="rgba(160,240,255,.15)"
                  strokeWidth="1.2"
                />
              </svg>

              <div className="relative flex items-start justify-between gap-[12px]">
                <div>
                  <div
                    className="leading-none"
                    style={{
                      fontFamily: RUBIK_STACK,
                      fontWeight: 800,
                      fontSize: "9.5px",
                      letterSpacing: "0.22em",
                      color: "rgba(160,235,255,.78)",
                    }}
                  >
                    SPLASH
                  </div>
                  <h2
                    className="mt-[9px] text-[21px] font-extrabold tracking-[-0.025em] text-white leading-[1.15]"
                    style={{ textShadow: "0 2px 18px rgba(4,24,38,.55)" }}
                  >
                    이번 주말 수영
                  </h2>
                  <p
                    data-testid="swim-vote-weekend"
                    className="mt-[7px] text-[13px] font-medium text-white/66 tracking-[-0.005em] leading-[1.3] tabular-nums"
                  >
                    {data
                      ? weekendLong(data.weekend)
                      : loading
                        ? "투표 현황을 불러오는 중..."
                        : "투표 현황을 불러오지 못했어요."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="주말 수영 투표 닫기"
                  data-testid="swim-vote-close"
                  className="relative flex-none w-[34px] h-[34px] rounded-full flex items-center justify-center text-white/80 transition-all hover:brightness-125 active:scale-95"
                  style={{
                    background: "rgba(255,255,255,.09)",
                    border: "1px solid rgba(255,255,255,.14)",
                    boxShadow: "inset 0 1px 0 rgba(255,255,255,.14)",
                  }}
                >
                  <X className="w-[16px] h-[16px]" strokeWidth={2.2} />
                </button>
              </div>
            </div>

            {/* 내부 스크롤 본문 */}
            <div
              data-testid="swim-vote-modal-body"
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-[18px] pt-[16px] pb-[calc(env(safe-area-inset-bottom,0px)+18px)]"
            >
              {error && (
                <p
                  role="alert"
                  className="mb-[12px] rounded-[14px] border border-[#FF8A6B]/35 bg-[#FF8A6B]/10 px-[12px] py-[8px] text-[10.5px] font-bold text-[#FFB3A0] leading-snug"
                >
                  {error}
                </p>
              )}

              {!data ? (
                <p className="py-[48px] text-center text-[12px] font-semibold text-white/40">
                  {loading
                    ? "투표 현황을 불러오는 중..."
                    : "투표 현황을 불러오지 못했어요."}
                </p>
              ) : (
                <>
                  {/* 세로형 선택 카드 3장 — 토 / 일 / 불참 */}
                  <div className="flex flex-col gap-[10px]">
                    {CHOICES.map((choice) => {
                      const selected = myVote[choice];
                      const isAbsent = choice === "absent";
                      const count = data.summary[choice];
                      return (
                        <button
                          key={choice}
                          type="button"
                          data-testid={`swim-choice-${choice}`}
                          aria-pressed={selected}
                          aria-label={`${SWIM_CHOICE_LABEL[choice]} ${
                            selected ? "선택됨 — 다시 누르면 해제" : "선택"
                          }`}
                          onClick={() => void onToggle(currentUserName, choice)}
                          className={`flex items-center gap-[10px] h-[64px] w-full rounded-[18px] pl-[17px] pr-[15px] text-left transition-all active:scale-[0.985] ${
                            selected
                              ? "border"
                              : "border border-white/[0.085] bg-white/[0.035]"
                          }`}
                          style={
                            selected
                              ? {
                                  background:
                                    "linear-gradient(115deg, rgba(30,200,255,.2) 0%, rgba(30,200,255,.07) 55%, rgba(30,200,255,.03) 100%)",
                                  borderColor: "rgba(124,235,255,.52)",
                                  boxShadow:
                                    "inset 0 1px 0 rgba(255,255,255,.16), inset 0 0 24px rgba(30,200,255,.08), 0 10px 26px -16px rgba(30,200,255,.7)",
                                }
                              : {
                                  boxShadow:
                                    "inset 0 1px 0 rgba(255,255,255,.05)",
                                }
                          }
                        >
                          <span
                            className={`leading-none ${
                              isAbsent
                                ? "text-[15.5px] font-bold"
                                : "text-[17px] font-extrabold min-w-[20px] tracking-[-0.01em]"
                            } ${selected ? "text-white" : "text-white/70"}`}
                          >
                            {SWIM_CHOICE_LABEL[choice]}
                          </span>
                          {!isAbsent && (
                            <span
                              className={`ml-[2px] text-[12px] font-medium tabular-nums tracking-[0.01em] ${
                                selected ? "text-[#BEF0FF]/75" : "text-white/40"
                              }`}
                            >
                              {choice === "sat"
                                ? data.weekend.satShort
                                : data.weekend.sunShort}
                            </span>
                          )}
                          <span className="flex-1" />
                          <span
                            data-testid={`swim-count-${choice}`}
                            className={`mr-[11px] text-[13.5px] font-bold tabular-nums tracking-[-0.01em] ${
                              selected ? "text-[#9FEEFF]" : "text-white/45"
                            }`}
                          >
                            {count}명
                          </span>
                          <span
                            aria-hidden="true"
                            className={`flex-none w-[24px] h-[24px] rounded-full flex items-center justify-center ${
                              selected ? "" : "border-[1.5px] border-white/16 text-transparent"
                            }`}
                            style={
                              selected
                                ? {
                                    background:
                                      "linear-gradient(150deg,#8DEFFF,#1EC8FF)",
                                    color: "#04131C",
                                    boxShadow:
                                      "0 0 14px rgba(30,200,255,.55), inset 0 1px 0 rgba(255,255,255,.5)",
                                  }
                                : undefined
                            }
                          >
                            <Check className="w-[13px] h-[13px]" strokeWidth={3.4} />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* 참여 현황 — 도트 + 1단 리스트 */}
                  <div className="mt-[20px]">
                    <div className="flex items-center justify-between text-[11.5px] font-semibold tracking-[0.02em] text-white/42 leading-none">
                      <span>참여 현황</span>
                      <span className="tabular-nums">{data.members.length}명</span>
                    </div>
                    <div className="mt-[13px]">
                      {groups.map((g, idx) => (
                        <div
                          key={g.key}
                          data-testid={`swim-group-${g.key}`}
                          className={`flex items-start gap-[9px] py-[8px] ${
                            idx > 0 ? "border-t border-white/[0.05]" : ""
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="flex-none w-[6px] h-[6px] rounded-full mt-[5.5px]"
                            style={{ background: g.dot, boxShadow: g.glow }}
                          />
                          <span className="flex-none w-[62px] text-[12px] font-bold tracking-[-0.01em] text-white/86 leading-[1.6] tabular-nums whitespace-nowrap">
                            {g.label} {g.names.length}명
                          </span>
                          <span className="flex-1 text-[12.5px] font-medium text-white/72 leading-[1.6] tracking-[-0.005em] break-keep">
                            {g.names.length === 0 ? (
                              <span className="text-white/25">없음</span>
                            ) : (
                              g.names.map((name, i) => (
                                <React.Fragment key={name}>
                                  {i > 0 && (
                                    <span className="text-white/40"> · </span>
                                  )}
                                  {name === currentUserName ? (
                                    <b className="font-bold text-[#EAFBFF]">{name}</b>
                                  ) : (
                                    name
                                  )}
                                </React.Fragment>
                              ))
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 하단 액션 바 — 카톡 독려 문구 복사 + 테스트 ⌄ */}
                  <div className="mt-[18px] flex items-center gap-[10px]">
                    <button
                      type="button"
                      onClick={handleCopy}
                      disabled={!nudgeMessage}
                      data-testid="swim-copy-nudge"
                      aria-label="카톡 독려 문구 복사"
                      className="flex-1 h-[48px] rounded-full flex items-center justify-center gap-[8px] text-[14px] font-extrabold tracking-[-0.015em] text-[#04131E] transition-all active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100"
                      style={{
                        background: copied
                          ? "linear-gradient(135deg,#8DEFFF 0%,#56DEFF 50%,#22B4FF 100%)"
                          : "linear-gradient(135deg,#56DEFF 0%,#22B4FF 48%,#2B8CFF 100%)",
                        boxShadow:
                          "0 12px 30px -10px rgba(30,200,255,.65), inset 0 1px 0 rgba(255,255,255,.5)",
                      }}
                    >
                      {copied ? (
                        <Check className="w-[15px] h-[15px]" strokeWidth={2.6} />
                      ) : (
                        <Copy className="w-[15px] h-[15px]" strokeWidth={2.4} />
                      )}
                      {!nudgeMessage
                        ? "모두 투표 완료"
                        : copied
                          ? "복사됨"
                          : "카톡 독려 문구 복사"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTestOpen((v) => !v)}
                      aria-expanded={testOpen}
                      aria-label="가상 투표 테스트 펼치기"
                      data-testid="swim-test-toggle"
                      className="flex-none h-[48px] px-[4px] flex items-center gap-[4px] text-[12px] font-semibold text-white/48 tracking-[0.01em] whitespace-nowrap transition-all active:scale-95"
                    >
                      테스트
                      <ChevronDown
                        className={`w-[11px] h-[11px] transition-transform ${
                          testOpen ? "rotate-180" : ""
                        }`}
                        strokeWidth={2.4}
                      />
                    </button>
                  </div>

                  {copied && (
                    <p
                      role="status"
                      className="mt-[8px] px-[4px] text-[10.5px] font-bold text-[#7CEBFF]"
                    >
                      독려 문구를 복사했어요. 단체방에 붙여 넣으면 돼요.
                    </p>
                  )}
                  {copyError && (
                    <p
                      role="alert"
                      className="mt-[8px] px-[4px] text-[10.5px] font-bold text-[#FFB3A0]"
                    >
                      {copyError}
                    </p>
                  )}
                  {!nudgeMessage && (
                    <p
                      data-testid="swim-nudge-empty"
                      className="mt-[8px] px-[4px] text-[10.5px] font-semibold text-white/40 leading-snug"
                    >
                      {data.members.length}명 모두 투표를 마쳤어요. 독려할 사람이 없어요.
                    </p>
                  )}

                  {/* 가상 투표 테스트 — `테스트 ⌄`를 눌렀을 때만 펼쳐진다 */}
                  {testOpen && (
                    <div
                      data-testid="swim-test-panel"
                      className="mt-[12px] rounded-[18px] border border-dashed border-white/[0.16] bg-white/[0.025] px-[12px] pt-[12px] pb-[10px]"
                    >
                      <p className="text-[11.5px] font-extrabold text-white/85">
                        가상 투표 테스트
                      </p>
                      <p className="mt-[2px] text-[10px] font-semibold text-white/40 leading-snug">
                        테스트 데이터 · 실제 다른 모임원 계정에는 아무 영향 없어요
                      </p>
                      <div className="mt-[10px] space-y-[6px]">
                        {otherMembers.map((name) => {
                          const f = normalizeSwimVoteFlags(
                            normalizedVotes[name]
                          );
                          return (
                            <div
                              key={name}
                              data-testid={`swim-test-row-${name}`}
                              className="flex items-center justify-between gap-[8px]"
                            >
                              <span className="text-[11.5px] font-extrabold text-white/82 truncate">
                                {name}
                              </span>
                              <div className="flex items-center gap-[4px] shrink-0">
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
                                      className={`px-[8px] py-[4px] rounded-full text-[10px] font-black leading-none transition-all active:scale-95 ${
                                        on
                                          ? ""
                                          : "bg-white/[0.04] text-white/45 border border-white/10 hover:bg-white/[0.08]"
                                      }`}
                                      style={
                                        on
                                          ? isAbsent
                                            ? {
                                                background:
                                                  "linear-gradient(135deg,#FFB09E,#FF8A6B)",
                                                color: "#1C0904",
                                                boxShadow:
                                                  "0 0 12px rgba(255,138,107,.35)",
                                              }
                                            : {
                                                background:
                                                  "linear-gradient(135deg,#8DEFFF,#1EC8FF)",
                                                color: "#04131C",
                                                boxShadow:
                                                  "0 0 12px rgba(30,200,255,.45)",
                                              }
                                          : undefined
                                      }
                                    >
                                      {SWIM_CHOICE_LABEL[choice]}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={handleReset}
                        data-testid="swim-reset"
                        className="mt-[8px] w-full py-[8px] rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[10.5px] font-black text-white/70 flex items-center justify-center gap-[6px] transition-all active:scale-[0.98]"
                      >
                        <RotateCcw className="w-[12px] h-[12px]" />
                        이번 주말 테스트 데이터 초기화
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
