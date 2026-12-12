"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  Lightbulb,
  MessageCircle,
  Pencil,
  Send,
  ShieldCheck,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import type { PublicAnonymousComment, PublicSuggestionItem } from "@/lib/types";
import { AnonymousCommentSection } from "@/components/AnonymousCommentSection";

interface SuggestionsTabProps {
  /** 로그인한 사용자 (현재는 화면에서 직접 쓰지 않지만, 탭 공통 규약으로 받아 둔다) */
  currentUser?: unknown;
}

const SUGGEST_CATEGORIES = [
  "🏊 수영·운영",
  "⏰ 시간·일정",
  "🍻 모임·분위기",
  "💬 기타 건의",
] as const;

export function SuggestionsTab(_props: SuggestionsTabProps) {
  const [items, setItems] = useState<PublicSuggestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<string>(SUGGEST_CATEGORIES[0]);
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // 댓글 펼침 상태 / 수정 중인 건의
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState<string>(SUGGEST_CATEGORIES[0]);
  const [editContent, setEditContent] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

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

  // 수정 폼은 카드가 길어져서 화면 아래로 밀릴 수 있어, 열 때 카드가 보이도록 스크롤한다.
  useEffect(() => {
    if (!editingId) return;
    const el = document.querySelector('[data-editing-card="true"]');
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [editingId]);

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
    if (!confirm("이 건의사항을 삭제할까요? 남긴 댓글도 함께 사라져요.")) return;
    const res = await fetch("/api/suggestions", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      setItems((prev) => prev.filter((it) => it.id !== id));
    }
  };

  const startEdit = (item: PublicSuggestionItem) => {
    setEditingId(item.id);
    setEditCategory(item.category);
    setEditContent(item.content);
    setEditError("");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditError("");
  };

  const handleSaveEdit = async (id: string) => {
    if (savingEdit) return;
    const text = editContent.trim();
    if (text.length < 2) {
      setEditError("2자 이상 입력해 주세요!");
      return;
    }
    setSavingEdit(true);
    setEditError("");
    try {
      const res = await fetch("/api/suggestions", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, category: editCategory, content: text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEditError(data.error || "수정에 실패했습니다.");
        return;
      }
      setItems((prev) =>
        prev.map((it) =>
          it.id === id ? { ...it, category: editCategory, content: text } : it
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
    id: string,
    comments: PublicAnonymousComment[]
  ) => {
    setItems((prev) =>
      prev.map((it) =>
        it.id === id ? { ...it, comments, comment_count: comments.length } : it
      )
    );
  };

  return (
    <div className="space-y-4 pb-8">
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
            <ShieldCheck className="w-3.5 h-3.5 text-[#1EC8FF]" />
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
          {items.map((item) => {
            const isEditing = editingId === item.id;
            const commentsOpen = Boolean(openComments[item.id]);

            if (isEditing) {
              return (
                <motion.div
                  key={item.id}
                  layout
                  data-editing-card="true"
                  className="rounded-[24px] bg-[#14141C] border border-[#FFD600]/45 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-[#FFD600]">
                      <Pencil className="w-3.5 h-3.5" />
                      건의 수정
                    </span>
                    <span className="text-[10px] font-bold text-zinc-500">
                      {editContent.length}/300
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {SUGGEST_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setEditCategory(cat)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border transition-all ${
                          editCategory === cat
                            ? "bg-[#FFD600] text-black border-[#FFD600]"
                            : "bg-black/40 text-zinc-300 border-white/12"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <textarea
                    rows={3}
                    maxLength={300}
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="w-full rounded-2xl bg-black/45 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFD600] resize-none"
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
                      className="px-3.5 py-1.5 rounded-full text-[11px] font-black bg-[#FFD600] text-black flex items-center gap-1 active:scale-95 disabled:opacity-40 transition-all shadow-[0_4px_14px_rgba(255,214,0,0.3)]"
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
                className="rounded-[24px] bg-[#14141C] border border-white/10 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                    <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FFD600]/15 border border-[#FFD600]/35 text-[#FFD600]">
                      {item.category}
                    </span>
                    <span className="text-[11px] font-bold text-zinc-400">
                      From. 익명
                    </span>
                    {item.is_mine && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#1EC8FF]/20 text-[#1EC8FF] font-black">
                        내 건의
                      </span>
                    )}
                  </div>

                  {item.is_mine && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        aria-label="수정"
                        className="w-7 h-7 rounded-full bg-white/[0.04] hover:bg-[#FFD600]/20 text-zinc-400 hover:text-[#FFD600] flex items-center justify-center transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        aria-label="삭제"
                        className="w-7 h-7 rounded-full bg-white/[0.04] hover:bg-[#FF2E93]/20 text-zinc-500 hover:text-[#FF7AB8] flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-sm sm:text-[15px] text-zinc-100 leading-relaxed whitespace-pre-wrap break-words font-medium">
                  {item.content}
                </p>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                  <span className="text-[10px] text-zinc-500 shrink-0">
                    {new Date(item.created_at).toLocaleDateString("ko-KR", {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenComments((prev) => ({
                          ...prev,
                          [item.id]: !prev[item.id],
                        }))
                      }
                      aria-expanded={commentsOpen}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-extrabold border transition-all active:scale-95 ${
                        commentsOpen
                          ? "bg-[#FFD600]/18 border-[#FFD600]/45 text-[#FFE45C]"
                          : "bg-white/[0.06] border-white/12 text-zinc-300 hover:bg-white/[0.12]"
                      }`}
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      댓글 {item.comment_count}
                    </button>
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
                        endpoint="/api/suggestions/comments"
                        postId={item.id}
                        comments={item.comments}
                        accent="yellow"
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
