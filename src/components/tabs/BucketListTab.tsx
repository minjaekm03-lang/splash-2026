"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  Crown,
  MessageCircle,
  Pencil,
  Plus,
  ThumbsUp,
  Trash2,
  Waves,
  X,
} from "lucide-react";
import type { PublicAnonymousComment, PublicBucketItem } from "@/lib/types";
import { AnonymousCommentSection } from "@/components/AnonymousCommentSection";

interface BucketListTabProps {
  /** 로그인한 사용자 (현재는 화면에서 직접 쓰지 않지만, 탭 공통 규약으로 받아 둔다) */
  currentUser?: unknown;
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

export function BucketListTab(_props: BucketListTabProps) {
  const [items, setItems] = useState<PublicBucketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // 댓글 펼침 상태 / 수정 중인 항목
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState<string>(CATEGORIES[0]);
  const [editContent, setEditContent] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  const loadItems = useCallback(async () => {
    try {
      const res = await fetch("/api/bucket-list", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list: PublicBucketItem[] = data.items || [];
        // 득표수 내림차순(동점은 서버가 준 생성순 유지) — 순위 표시의 기준
        setItems([...list].sort((a, b) => b.vote_count - a.vote_count));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  // 수정 폼은 카드가 길어져서 화면 아래로 밀릴 수 있어, 열 때 카드가 보이도록 스크롤한다.
  useEffect(() => {
    if (!editingId) return;
    const el = document.querySelector('[data-editing-card="true"]');
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [editingId]);

  // 표준 경쟁 순위(1, 2, 2, 4): 직전 항목과 득표수가 같으면 같은 순위를 유지
  const ranks = useMemo(() => {
    let prevCount: number | null = null;
    let prevRank = 0;
    return items.map((item, idx) => {
      if (prevCount !== null && item.vote_count === prevCount) return prevRank;
      prevCount = item.vote_count;
      prevRank = idx + 1;
      return prevRank;
    });
  }, [items]);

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
    if (!confirm("이 버킷리스트 항목을 삭제할까요? 등록한 댓글도 함께 사라져요.")) return;
    const res = await fetch("/api/bucket-list", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: itemId }),
    });
    if (res.ok) {
      setItems((prev) => prev.filter((it) => it.id !== itemId));
    }
  };

  const startEdit = (item: PublicBucketItem) => {
    setEditingId(item.id);
    setEditCategory(item.category);
    setEditContent(item.content);
    setEditError("");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditError("");
  };

  const handleSaveEdit = async (itemId: string) => {
    if (savingEdit) return;
    const text = editContent.trim();
    if (text.length < 2) {
      setEditError("2자 이상 입력해 주세요!");
      return;
    }
    setSavingEdit(true);
    setEditError("");
    try {
      const res = await fetch("/api/bucket-list", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: itemId, category: editCategory, content: text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEditError(data.error || "수정에 실패했습니다.");
        return;
      }
      setItems((prev) =>
        prev.map((it) =>
          it.id === itemId ? { ...it, category: editCategory, content: text } : it
        )
      );
      setEditingId(null);
    } catch {
      setEditError("수정에 실패했습니다.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCommentsChange = (
    itemId: string,
    comments: PublicAnonymousComment[]
  ) => {
    setItems((prev) =>
      prev.map((it) =>
        it.id === itemId
          ? { ...it, comments, comment_count: comments.length }
          : it
      )
    );
  };

  return (
    <div className="space-y-4 pb-8">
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
            const rank = ranks[idx];
            const isTop1 = rank === 1 && item.vote_count > 0;
            const isEditing = editingId === item.id;
            const commentsOpen = Boolean(openComments[item.id]);

            if (isEditing) {
              return (
                <motion.div
                  key={item.id}
                  layout
                  data-editing-card="true"
                  className="rounded-[24px] p-4 border border-[#1EC8FF]/45 bg-[#14141C] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-[#00E5FF]">
                      <Pencil className="w-3.5 h-3.5" />
                      버킷리스트 수정
                    </span>
                    <span className="text-[10px] font-bold text-zinc-500">
                      {editContent.length}/140
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setEditCategory(cat)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border transition-all ${
                          editCategory === cat
                            ? "bg-[#1EC8FF] text-black border-[#1EC8FF]"
                            : "bg-black/40 text-zinc-300 border-white/12"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    maxLength={140}
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="w-full rounded-2xl bg-black/45 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#00E5FF]"
                  />

                  {editError && (
                    <p className="text-[11px] font-bold text-[#FF7AB8]">
                      ⚠️ {editError}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="px-3 py-1.5 rounded-full text-[11px] font-black bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-zinc-200 flex items-center gap-1 active:scale-95 transition-all"
                    >
                      <X className="w-3.5 h-3.5" />
                      취소
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(item.id)}
                      disabled={savingEdit || editContent.trim().length < 2}
                      className="px-3.5 py-1.5 rounded-full text-[11px] font-black bg-[#00E5FF] text-black flex items-center gap-1 active:scale-95 disabled:opacity-40 transition-all shadow-[0_4px_14px_rgba(0,229,255,0.3)]"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {savingEdit ? "저장 중..." : "저장"}
                    </button>
                  </div>
                </motion.div>
              );
            }

            return (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`rounded-[24px] p-4 border space-y-2.5 transition-all ${
                  isTop1
                    ? "bg-gradient-to-r from-[#FFD600]/16 via-[#1EC8FF]/10 to-[#14141C] border-[#FFD600]/45 shadow-[0_10px_28px_rgba(255,214,0,0.14)]"
                    : "bg-[#14141C] border-white/10"
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-2xl flex items-center justify-center font-display text-xs font-black shrink-0 ${
                        isTop1
                          ? "bg-[#FFD600] text-black"
                          : rank === 2
                          ? "bg-zinc-200 text-black"
                          : rank === 3
                          ? "bg-amber-600 text-white"
                          : "bg-white/[0.07] text-zinc-400"
                      }`}
                    >
                      {isTop1 ? <Crown className="w-4 h-4" /> : `${rank}위`}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <span className="inline-block text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-white/[0.08] text-zinc-200">
                        {item.category}
                      </span>
                      <p className="text-sm sm:text-base font-black text-white leading-snug break-words">
                        {item.content}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleVote(item.id)}
                      aria-label={item.voted_by_me ? "투표 취소" : "투표하기"}
                      className={`px-3 py-2 rounded-full text-xs font-black flex items-center gap-1.5 border active:scale-95 transition-all ${
                        item.voted_by_me
                          ? "bg-[#1EC8FF] border-[#1EC8FF] text-black shadow-[0_4px_16px_rgba(30,200,255,0.35)]"
                          : "bg-white/[0.06] hover:bg-white/[0.12] border-white/12 text-zinc-200"
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      {item.vote_count}
                    </button>
                  </div>
                </div>

                {/* 댓글 토글 + 본인 항목 수정/삭제 */}
                <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenComments((prev) => ({
                        ...prev,
                        [item.id]: !prev[item.id],
                      }))
                    }
                    aria-expanded={commentsOpen}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold border transition-all active:scale-95 ${
                      commentsOpen
                        ? "bg-[#1EC8FF]/18 border-[#1EC8FF]/45 text-[#7FE9FF]"
                        : "bg-white/[0.05] border-white/10 text-zinc-300 hover:bg-white/[0.1]"
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    댓글 {item.comment_count}
                  </button>

                  {item.is_mine && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        aria-label="수정"
                        className="w-8 h-8 rounded-full bg-white/[0.04] hover:bg-[#1EC8FF]/20 text-zinc-400 hover:text-[#7FE9FF] flex items-center justify-center transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        aria-label="삭제"
                        className="w-8 h-8 rounded-full bg-white/[0.04] hover:bg-[#FF2E93]/20 text-zinc-500 hover:text-[#FF7AB8] flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <AnimatePresence initial={false}>
                  {commentsOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <AnonymousCommentSection
                        endpoint="/api/bucket-list/comments"
                        postId={item.id}
                        comments={item.comments}
                        accent="cyan"
                        onCommentsChange={(next) =>
                          handleCommentsChange(item.id, next)
                        }
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
