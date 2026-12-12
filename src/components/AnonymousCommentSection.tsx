"use client";

import React, { useState } from "react";
import { Loader2, Send, Trash2 } from "lucide-react";
import type { PublicAnonymousComment } from "@/lib/types";

interface AnonymousCommentSectionProps {
  /** 댓글 엔드포인트 (예: "/api/bucket-list/comments") */
  endpoint: string;
  postId: string;
  comments: PublicAnonymousComment[];
  /** 댓글이 추가·삭제된 뒤의 목록을 부모에 돌려준다 */
  onCommentsChange: (comments: PublicAnonymousComment[]) => void;
  /** 버킷리스트(하늘색) / 건의함(노랑) 포인트 컬러 */
  accent: "cyan" | "yellow";
}

const MAX_LENGTH = 200;

function formatTimeAgo(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "방금 전";
  if (mins < 60) return `${mins}분 전`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}일 전`;
  return new Date(iso).toLocaleDateString("ko-KR", {
    month: "short",
    day: "numeric",
  });
}

/**
 * 버킷리스트·익명 건의함 공용 댓글 영역.
 * 두 공간 모두 완전 익명이므로 댓글에는 닉네임·이모지를 표시하지 않고,
 * 본인이 쓴 댓글에만 작은 삭제 버튼을 둔다.
 */
export function AnonymousCommentSection({
  endpoint,
  postId,
  comments,
  onCommentsChange,
  accent,
}: AnonymousCommentSectionProps) {
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const accentClasses =
    accent === "cyan"
      ? {
          ring: "focus:border-[#00E5FF]",
          button:
            "bg-[#1EC8FF] text-black shadow-[0_4px_14px_rgba(30,200,255,0.28)]",
        }
      : {
          ring: "focus:border-[#FFD600]",
          button:
            "bg-[#FFD600] text-black shadow-[0_4px_14px_rgba(255,214,0,0.28)]",
        };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = value.trim();
    if (!text || saving) return;
    setError("");
    setSaving(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ post_id: postId, content: text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "댓글 등록에 실패했습니다.");
        return;
      }
      onCommentsChange([...comments, data.comment as PublicAnonymousComment]);
      setValue("");
    } catch {
      setError("댓글 등록에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (comment: PublicAnonymousComment) => {
    if (!confirm("이 댓글을 삭제할까요?")) return;
    setError("");
    const res = await fetch(endpoint, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ post_id: postId, comment_id: comment.id }),
    });
    if (res.ok) {
      onCommentsChange(comments.filter((c) => c.id !== comment.id));
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "댓글 삭제에 실패했습니다.");
    }
  };

  return (
    <div className="space-y-2 pt-2.5 border-t border-white/[0.07]">
      {comments.length > 0 && (
        <ul className="space-y-1.5">
          {comments.map((comment) => (
            <li
              key={comment.id}
              className="flex items-start gap-2 rounded-2xl bg-white/[0.045] px-3 py-2"
            >
              <span className="mt-[3px] text-[10px] leading-none text-zinc-500 select-none">
                💬
              </span>
              <p className="flex-1 min-w-0 text-[12.5px] text-zinc-100 leading-relaxed break-words whitespace-pre-wrap">
                {comment.content}
              </p>
              <div className="flex items-center gap-1 shrink-0 pt-[1px]">
                <span className="text-[10px] text-zinc-500 whitespace-nowrap">
                  {formatTimeAgo(comment.created_at)}
                </span>
                {comment.is_mine && (
                  <button
                    type="button"
                    onClick={() => handleDelete(comment)}
                    aria-label="댓글 삭제"
                    className="w-6 h-6 rounded-full bg-white/[0.04] hover:bg-[#FF2E93]/20 text-zinc-500 hover:text-[#FF7AB8] flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <input
          type="text"
          maxLength={MAX_LENGTH}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="익명으로 댓글 남기기"
          className={`flex-1 min-w-0 rounded-full bg-black/45 border border-white/15 px-3.5 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none ${accentClasses.ring}`}
        />
        <button
          type="submit"
          disabled={saving || !value.trim()}
          aria-label="댓글 등록"
          className={`px-3 py-2 rounded-full text-[11px] font-black flex items-center gap-1 shrink-0 active:scale-95 disabled:opacity-40 transition-all ${accentClasses.button}`}
        >
          {saving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
          등록
        </button>
      </form>

      {error && <p className="text-[11px] font-bold text-[#FF7AB8]">⚠️ {error}</p>}
    </div>
  );
}
