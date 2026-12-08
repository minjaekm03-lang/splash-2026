"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Lightbulb, ShieldCheck, Send, ThumbsUp, Trash2 } from "lucide-react";
import type { PublicSuggestionItem, PublicUser } from "@/lib/types";

interface SuggestionsTabProps {
  currentUser: PublicUser;
  onBackMain: () => void;
}

const SUGGEST_CATEGORIES = [
  "🏊 수영·운영",
  "⏰ 시간·일정",
  "🍻 모임·분위기",
  "💬 기타 건의",
] as const;

export function SuggestionsTab({
  currentUser,
  onBackMain,
}: SuggestionsTabProps) {
  const [items, setItems] = useState<PublicSuggestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<string>(SUGGEST_CATEGORIES[0]);
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const loadItems = useCallback(async () => {
    try {
      const res = await fetch("/api/suggestions", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || submitting) return;
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, content: content.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "등록에 실패했습니다.");
        return;
      }
      setContent("");
      await loadItems();
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleVote = async (id: string) => {
    setItems((prev) =>
      prev
        .map((it) => {
          if (it.id !== id) return it;
          const nextVoted = !it.voted_by_me;
          return {
            ...it,
            voted_by_me: nextVoted,
            vote_count: Math.max(0, it.vote_count + (nextVoted ? 1 : -1)),
          };
        })
        .sort((a, b) => b.vote_count - a.vote_count)
    );

    const res = await fetch("/api/suggestions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!res.ok) {
      await loadItems();
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("이 건의사항을 삭제할까요?")) return;
    const res = await fetch("/api/suggestions", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      setItems((prev) => prev.filter((it) => it.id !== id));
    }
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Back Row */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBackMain}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-300 hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          메인으로
        </button>
        <span className="text-xs font-bold text-zinc-400">
          총 {items.length}건 접수됨
        </span>
      </div>

      {/* Hero + Strict-Anonymous Composer */}
      <form
        onSubmit={handleSubmit}
        className="rounded-[28px] bg-gradient-to-br from-[#FFD600]/20 via-[#FF7A00]/14 to-[#14141C] border border-white/12 p-5 space-y-4"
      >
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-black tracking-widest uppercase text-[#FFD600]">
            <Lightbulb className="w-3.5 h-3.5" />
            ANONYMOUS FEEDBACK BOX
          </div>
          <h2 className="text-2xl font-black text-white tracking-tight">
            익명 건의함
          </h2>
          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
            수영모임 운영이나 정모·일정 관련해 바라는 점, 개선 아이디어가 있다면 편하게 남겨주세요!{" "}
            <strong className="text-white">닉네임 없이 100% 익명 보장 🔒</strong>
          </p>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5">
          {SUGGEST_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-extrabold border transition-all ${
                category === cat
                  ? "bg-[#FFD600] text-black border-[#FFD600] shadow-[0_4px_14px_rgba(255,214,0,0.3)]"
                  : "bg-black/40 text-zinc-300 border-white/12 hover:text-white"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <textarea
          rows={3}
          maxLength={300}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="예: 정모 시간 조금만 조정해보면 어떨까요? / 초보 레인도 같이 연습하면 좋겠어요..."
          className="w-full rounded-2xl bg-black/45 border border-white/15 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFD600] resize-none"
        />

        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-zinc-400">
            <ShieldCheck className="w-3.5 h-3.5 text-[#1ED760]" />
            From. 익명 ({content.length}/300)
          </span>
          <button
            type="submit"
            disabled={submitting || !content.trim()}
            className="px-5 py-2.5 rounded-full bg-[#FFD600] text-black font-black text-xs sm:text-sm flex items-center gap-1.5 hover:brightness-110 active:scale-95 disabled:opacity-40 transition-all shadow-[0_6px_20px_rgba(255,214,0,0.3)]"
          >
            <Send className="w-3.5 h-3.5" />
            {submitting ? "등록 중..." : "익명으로 건의하기"}
          </button>
        </div>

        {error && <p className="text-xs font-bold text-[#FF7AB8]">⚠️ {error}</p>}
      </form>

      {/* Suggestions Feed sorted by 공감(votes) */}
      {loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 rounded-3xl bg-white/[0.04] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[28px] bg-[#14141A] border border-white/10 p-10 text-center space-y-2">
          <div className="text-3xl">💡</div>
          <p className="text-sm font-black text-white">
            아직 등록된 건의사항이 없어요!
          </p>
          <p className="text-xs text-zinc-500">
            더 좋은 2027 수영모임을 위한 의견을 익명으로 자유롭게 남겨보세요.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-[24px] bg-[#14141C] border border-white/10 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FFD600]/15 border border-[#FFD600]/35 text-[#FFD600]">
                    {item.category}
                  </span>
                  <span className="text-[11px] font-bold text-zinc-400">
                    From. 익명
                  </span>
                  {item.is_mine && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#1ED760]/20 text-[#1ED760] font-black">
                      내 건의
                    </span>
                  )}
                </div>

                {(item.is_mine || currentUser.is_admin) && (
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    aria-label="삭제"
                    className="w-7 h-7 rounded-full bg-white/[0.04] hover:bg-[#FF2E93]/20 text-zinc-500 hover:text-[#FF7AB8] flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <p className="text-sm sm:text-[15px] text-zinc-100 leading-relaxed whitespace-pre-wrap break-words font-medium">
                {item.content}
              </p>

              <div className="flex items-center justify-between pt-1 border-t border-white/[0.06]">
                <span className="text-[10px] text-zinc-500">
                  {new Date(item.created_at).toLocaleDateString("ko-KR", {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => handleToggleVote(item.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-black flex items-center gap-1.5 border active:scale-95 transition-all ${
                    item.voted_by_me
                      ? "bg-[#FFD600] border-[#FFD600] text-black shadow-[0_4px_14px_rgba(255,214,0,0.3)]"
                      : "bg-white/[0.06] hover:bg-white/[0.12] border-white/12 text-zinc-200"
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  공감 {item.vote_count}
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
