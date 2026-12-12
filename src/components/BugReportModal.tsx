"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Bug, CheckCircle2, Send, X } from "lucide-react";
import { BUG_REPORT_SCREENS } from "@/lib/constants";

interface BugReportModalProps {
  onClose: () => void;
  /** 신고가 접수된 직후 (홈에서 관리자 알림 배지를 바로 새로 고칠 때) */
  onSubmitted?: () => void;
}

const CONTENT_MAX = 500;

/**
 * 홈의 `앱 오류 신고` 카드로 여는 신고 화면.
 * 하단 독에는 버튼을 두지 않고, 이 모달 하나로 접수한다.
 * 신고는 관리자(김민재)에게만 전달되고 게시판에는 남지 않는다.
 */
export function BugReportModal({ onClose, onSubmitted }: BugReportModalProps) {
  const [screen, setScreen] = useState<string>(BUG_REPORT_SCREENS[0]);
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const trimmed = content.trim();
  const canSubmit = trimmed.length >= 2 && !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/bug-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ screen, content: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "신고를 접수하지 못했어요. 잠시 후 다시 시도해 주세요.");
        setSubmitting(false);
        return;
      }
      setDone(true);
      setSubmitting(false);
      onSubmitted?.();
    } catch {
      setError("신고를 접수하지 못했어요. 잠시 후 다시 시도해 주세요.");
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-3 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.97 }}
        transition={{ type: "spring", stiffness: 420, damping: 34, mass: 0.9 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-[30px] bg-[#16161F] border border-[#FF6B4A]/35 p-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] space-y-4 shadow-[0_24px_60px_rgba(0,0,0,0.8)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#FF6B4A]/16 border border-[#FF6B4A]/40 flex items-center justify-center text-[#FF9B80] shrink-0">
              <Bug className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-black text-white leading-tight">앱 오류 신고</h3>
              <p className="text-[11px] font-bold text-zinc-400 mt-0.5">
                불편했던 화면과 상황을 알려 주세요
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="앱 오류 신고 닫기"
            className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/15 flex items-center justify-center text-zinc-300 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          <div className="py-6 flex flex-col items-center text-center gap-2">
            <div className="w-14 h-14 rounded-full bg-[#1EC8FF]/15 border border-[#1EC8FF]/40 flex items-center justify-center text-[#1EC8FF]">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <p className="text-base font-black text-white mt-1">신고가 접수됐어요!</p>
            <p className="text-[12px] font-semibold text-zinc-400 leading-relaxed">
              관리자(김민재)에게만 전달됩니다.
              <br />
              확인하고 바로 고칠게요. 고마워요!
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-3 px-6 py-2.5 rounded-full bg-[#1EC8FF] text-black text-sm font-black active:scale-95 transition-transform"
            >
              닫기
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <p className="text-[11px] font-black text-[#FF9B80]">어느 화면인가요?</p>
              <div className="flex flex-wrap gap-1.5">
                {BUG_REPORT_SCREENS.map((s) => {
                  const active = screen === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setScreen(s)}
                      aria-pressed={active}
                      className={`px-3 py-1.5 rounded-full text-[11.5px] font-extrabold border transition-all active:scale-95 ${
                        active
                          ? "bg-[#FF6B4A] border-[#FF6B4A] text-black shadow-[0_0_14px_rgba(255,107,74,0.4)]"
                          : "bg-white/[0.05] border-white/12 text-zinc-300 hover:bg-white/[0.1]"
                      }`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-black text-[#FF9B80]">어떤 문제였나요?</p>
              <textarea
                rows={5}
                maxLength={CONTENT_MAX}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={"예: 롤링페이퍼에서 사람을 눌렀다가 뒤로 가면 목록이 아니라 홈으로 가요."}
                className="w-full rounded-2xl bg-black/40 border border-white/12 px-3.5 py-3 text-[13px] leading-relaxed text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF6B4A] resize-none"
              />
              <div className="flex items-center justify-between">
                <p className="text-[10.5px] font-bold text-zinc-500">
                  🔒 관리자(김민재)에게만 전달됩니다
                </p>
                <span
                  className={`text-[10.5px] font-bold ${
                    trimmed.length > 0 && trimmed.length < 2 ? "text-[#FF6B4A]" : "text-zinc-500"
                  }`}
                >
                  {content.length} / {CONTENT_MAX}
                </span>
              </div>
            </div>

            {error && (
              <p className="text-[11.5px] font-bold text-[#FF6B4A] leading-snug">{error}</p>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#FF6B4A] to-[#FF2E93] text-black font-black text-sm flex items-center justify-center gap-1.5 shadow-[0_8px_24px_rgba(255,107,74,0.28)] active:scale-[0.99] transition-transform disabled:opacity-40 disabled:shadow-none"
            >
              <Send className="w-4 h-4" />
              {submitting ? "보내는 중..." : "신고 보내기"}
            </button>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
}
