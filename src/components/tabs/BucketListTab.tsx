"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Crown, Plus, ThumbsUp, Trash2, Waves } from "lucide-react";
import type { PublicBucketItem, PublicUser } from "@/lib/types";

interface BucketListTabProps {
  currentUser: PublicUser;
  onBackMain: () => void;
}

const CATEGORIES = [
  "🏊 수영",
  "✈️ 원정·MT",
  "🏆 대회·챌린지",
  "🍻 회식·친목",
] as const;

const QUICK_IDEAS = [
  { category: "✈️ 원정·MT", text: "제주도 바다수영 원정 가기" },
  { category: "🏊 수영", text: "올림픽 50m 풀 단체 정모" },
  { category: "🏆 대회·챌린지", text: "수영대회 단체전(계영) 출전하기" },
  { category: "🍻 회식·친목", text: "여름 가평 빠지 & 바베큐 MT" },
] as const;

export function BucketListTab({ currentUser, onBackMain }: BucketListTabProps) {
  const [items, setItems] = useState<PublicBucketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const loadItems = useCallback(async () => {
    try {
      const res = await fetch("/api/bucket-list", { cache: "no-store" });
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
      const res = await fetch("/api/bucket-list", {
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

  const handleToggleVote = async (itemId: string) => {
    // 0ms optimistic toggle
    setItems((prev) =>
      prev
        .map((it) => {
          if (it.id !== itemId) return it;
          const nextVoted = !it.voted_by_me;
          return {
            ...it,
            voted_by_me: nextVoted,
            vote_count: Math.max(0, it.vote_count + (nextVoted ? 1 : -1)),
          };
        })
        .sort((a, b) => b.vote_count - a.vote_count)
    );

    const res = await fetch("/api/bucket-list", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: itemId }),
    });
    if (!res.ok) {
      await loadItems();
    }
  };

  const handleDelete = async (itemId: string) => {
    if (!confirm("이 버킷리스트 항목을 삭제할까요?")) return;
    const res = await fetch("/api/bucket-list", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: itemId }),
    });
    if (res.ok) {
      setItems((prev) => prev.filter((it) => it.id !== itemId));
    }
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Back to Main */}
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
          총 {items.length}개 제안됨
        </span>
      </div>

      {/* Hero + Inline Composer */}
      <form
        onSubmit={handleSubmit}
        className="rounded-[28px] bg-gradient-to-br from-[#00E5FF]/22 via-[#1EC8FF]/16 to-[#14141C] border border-white/12 p-5 space-y-4"
      >
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-black tracking-widest uppercase text-[#00E5FF]">
            <Waves className="w-3.5 h-3.5" />
            2027 BUCKET LIST
          </div>
          <h2 className="text-2xl font-black text-white tracking-tight">
            2027 우리 모임 버킷리스트
          </h2>
          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
            내년에 수영모임에서 꼭 해보고 싶은 걸 제안하고, 마음에 드는 아이디어에 투표해 주세요!
          </p>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-extrabold border transition-all ${
                category === cat
                  ? "bg-[#1EC8FF] text-black border-[#1EC8FF] shadow-[0_4px_14px_rgba(30,200,255,0.3)]"
                  : "bg-black/40 text-zinc-300 border-white/12 hover:text-white"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Input Row */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            maxLength={140}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="예: 제주 바다수영 원정, 50m 풀 정모..."
            className="flex-1 min-w-0 rounded-full bg-black/45 border border-white/15 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#00E5FF]"
          />
          <button
            type="submit"
            disabled={submitting || !content.trim()}
            className="px-4 py-3 rounded-full bg-[#00E5FF] text-black font-black text-xs sm:text-sm flex items-center gap-1 shrink-0 hover:brightness-110 active:scale-95 disabled:opacity-40 transition-all shadow-[0_6px_20px_rgba(0,229,255,0.3)]"
          >
            <Plus className="w-4 h-4" />
            제안
          </button>
        </div>

        {/* Quick Idea Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[10px] font-bold text-zinc-400 mr-0.5">
            추천:
          </span>
          {QUICK_IDEAS.map((idea) => (
            <button
              key={idea.text}
              type="button"
              onClick={() => {
                setCategory(idea.category);
                setContent(idea.text);
              }}
              className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-zinc-300 transition-colors"
            >
              + {idea.text}
            </button>
          ))}
        </div>

        {error && <p className="text-xs font-bold text-[#FF7AB8]">⚠️ {error}</p>}
      </form>

      {/* Ranked Bucket List */}
      {loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 rounded-3xl bg-white/[0.04] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[28px] bg-[#14141A] border border-white/10 p-10 text-center space-y-2">
          <div className="text-3xl">🌊</div>
          <p className="text-sm font-black text-white">
            아직 등록된 2027 버킷리스트가 없어요!
          </p>
          <p className="text-xs text-zinc-500">
            위에서 내년 모임 아이디어를 첫 번째로 제안해 보세요.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item, idx) => {
            const rank = idx + 1;
            const isTop1 = rank === 1 && item.vote_count > 0;
            return (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`rounded-[24px] p-4 border flex items-center justify-between gap-3 transition-all ${
                  isTop1
                    ? "bg-gradient-to-r from-[#FFD600]/16 via-[#1EC8FF]/10 to-[#14141C] border-[#FFD600]/45 shadow-[0_10px_28px_rgba(255,214,0,0.14)]"
                    : "bg-[#14141C] border-white/10"
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-2xl flex items-center justify-center font-display text-xs font-black shrink-0 ${
                      rank === 1
                        ? "bg-[#FFD600] text-black"
                        : rank === 2
                        ? "bg-zinc-200 text-black"
                        : rank === 3
                        ? "bg-amber-600 text-white"
                        : "bg-white/[0.07] text-zinc-400"
                    }`}
                  >
                    {rank === 1 ? <Crown className="w-4 h-4" /> : `${rank}위`}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-white/[0.08] text-zinc-200">
                        {item.category}
                      </span>
                      <span className="text-[10px] font-semibold text-zinc-500">
                        {item.author_emoji} {item.author_nickname}
                      </span>
                    </div>
                    <p className="text-sm sm:text-base font-black text-white leading-snug break-words">
                      {item.content}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleVote(item.id)}
                    className={`px-3.5 py-2 rounded-full text-xs font-black flex items-center gap-1.5 border active:scale-95 transition-all ${
                      item.voted_by_me
                        ? "bg-[#1EC8FF] border-[#1EC8FF] text-black shadow-[0_4px_16px_rgba(30,200,255,0.35)]"
                        : "bg-white/[0.06] hover:bg-white/[0.12] border-white/12 text-zinc-200"
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    {item.vote_count}
                  </button>

                  {(item.is_mine || currentUser.is_admin) && (
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      aria-label="삭제"
                      className="w-8 h-8 rounded-full bg-white/[0.04] hover:bg-[#FF2E93]/20 text-zinc-500 hover:text-[#FF7AB8] flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
