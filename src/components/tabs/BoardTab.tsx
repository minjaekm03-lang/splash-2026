"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  CornerDownRight,
  Heart,
  MessageCircle,
  Send,
  Trash2,
  X,
} from "lucide-react";
import type { PublicComment, PublicPost, PublicUser } from "@/lib/types";

interface BoardTabProps {
  currentUser: PublicUser;
}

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

export function BoardTab({ currentUser }: BoardTabProps) {
  const [posts, setPosts] = useState<PublicPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [newContent, setNewContent] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Per-post inline comment & reply states
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [replyTargets, setReplyTargets] = useState<Record<string, PublicComment | null>>({});
  const [savingPostId, setSavingPostId] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    try {
      const res = await fetch("/api/posts", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setPosts(data.posts || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newContent.trim() }),
      });
      if (res.ok) {
        setNewContent("");
        await loadPosts();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleLike = async (postId: string) => {
    const res = await fetch(`/api/posts/${postId}`, { method: "PATCH" });
    if (res.ok) {
      const data = await res.json();
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, like_count: data.like_count, liked_by_me: data.liked_by_me }
            : p
        )
      );
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!confirm("이 글을 삭제할까요?")) return;
    const res = await fetch(`/api/posts/${postId}`, { method: "DELETE" });
    if (res.ok) {
      await loadPosts();
    }
  };

  const handleAddComment = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    const text = (commentInputs[postId] || "").trim();
    if (!text || savingPostId) return;

    const replyTo = replyTargets[postId] || null;
    setSavingPostId(postId);
    try {
      const res = await fetch(`/api/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: text,
          parent_id: replyTo ? replyTo.id : null,
        }),
      });
      if (res.ok) {
        setCommentInputs((prev) => ({ ...prev, [postId]: "" }));
        setReplyTargets((prev) => ({ ...prev, [postId]: null }));
        await loadPosts();
      }
    } finally {
      setSavingPostId(null);
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    if (!confirm("댓글을 삭제할까요?")) return;
    const res = await fetch(`/api/posts/${postId}/comments`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ comment_id: commentId }),
    });
    if (res.ok) {
      await loadPosts();
    }
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Inline Quick Post Composer (Content Only — No Title!) */}
      <form
        onSubmit={handleCreatePost}
        className="rounded-[28px] bg-gradient-to-br from-[#FF2E93]/20 via-[#7C3AED]/18 to-[#14141A] border border-white/12 p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-black text-white">익명 게시판</h2>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 border border-white/15 text-[11px] font-bold text-white">
            <span>{currentUser.nickname_emoji}</span>
            <span>{currentUser.nickname}</span>
          </div>
        </div>

        <textarea
          rows={3}
          maxLength={600}
          value={newContent}
          onChange={(e) => setNewContent(e.target.value)}
          placeholder={`${currentUser.nickname}(으)로 지금 떠오르는 얘기를 가볍게 남겨보세요...`}
          className="w-full rounded-2xl bg-black/35 border border-white/12 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#1ED760] resize-none"
        />

        <div className="flex items-center justify-between">
          <span className="text-[11px] text-zinc-400">
            {newContent.length} / 600
          </span>
          <button
            type="submit"
            disabled={submitting || !newContent.trim()}
            className="px-5 py-2.5 rounded-full bg-[#1ED760] text-black font-black text-xs sm:text-sm hover:brightness-110 active:scale-95 disabled:opacity-40 transition-all shadow-[0_6px_20px_rgba(30,215,96,0.3)]"
          >
            {submitting ? "올리는 중..." : "익명으로 올리기"}
          </button>
        </div>
      </form>

      {/* Inline Feed: Posts + Comments + Replies all on one screen */}
      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-36 rounded-3xl bg-white/[0.04] animate-pulse" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-[28px] bg-[#14141A] border border-white/10 p-10 text-center space-y-2">
          <div className="text-3xl">🫧</div>
          <p className="text-sm font-bold text-white">아직 올라온 글이 없어요!</p>
          <p className="text-xs text-zinc-500">
            위 입력창에 바로 첫 익명 글을 남겨보세요.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const allComments = post.comments || [];
            const topComments = allComments.filter((c) => !c.parent_id);
            const repliesByParent = new Map<string, PublicComment[]>();
            for (const c of allComments) {
              if (c.parent_id) {
                const list = repliesByParent.get(c.parent_id) || [];
                list.push(c);
                repliesByParent.set(c.parent_id, list);
              }
            }
            const activeReply = replyTargets[post.id] || null;
            const inputValue = commentInputs[post.id] || "";

            return (
              <motion.article
                key={post.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-[26px] bg-[#14141A] border border-white/12 overflow-hidden"
              >
                {/* Post Body */}
                <div className="p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-8 h-8 rounded-xl bg-white/[0.07] border border-white/10 flex items-center justify-center text-base">
                        {post.author_emoji}
                      </span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs sm:text-sm font-extrabold text-white">
                            {post.author_nickname}
                          </span>
                          {post.is_mine && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#1ED760]/20 text-[#1ED760] font-bold">
                              나
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-zinc-500">
                          {formatTimeAgo(post.created_at)}
                        </span>
                      </div>
                    </div>

                    {(post.is_mine || currentUser.is_admin) && (
                      <button
                        type="button"
                        onClick={() => handleDeletePost(post.id)}
                        className="p-1.5 rounded-lg text-zinc-500 hover:text-[#FF2E93] hover:bg-[#FF2E93]/10 transition-colors"
                        title="글 삭제"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Optional legacy title + main content */}
                  <div className="space-y-1">
                    {post.title && (
                      <h3 className="text-base font-black text-white leading-snug">
                        {post.title}
                      </h3>
                    )}
                    <p className="text-sm sm:text-[15px] text-zinc-100 leading-relaxed whitespace-pre-wrap break-words">
                      {post.content}
                    </p>
                  </div>

                  {/* Action Row */}
                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => handleToggleLike(post.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-all border ${
                        post.liked_by_me
                          ? "bg-[#FF2E93]/20 border-[#FF2E93]/50 text-[#FF5DA8]"
                          : "bg-white/[0.04] border-white/10 text-zinc-300 hover:bg-white/[0.08]"
                      }`}
                    >
                      <Heart
                        className={`w-3.5 h-3.5 ${
                          post.liked_by_me ? "fill-[#FF2E93] text-[#FF2E93]" : ""
                        }`}
                      />
                      {post.like_count}
                    </button>
                    <span className="flex items-center gap-1 text-xs font-bold text-zinc-400">
                      <MessageCircle className="w-3.5 h-3.5" />
                      댓글 {allComments.length}
                    </span>
                  </div>
                </div>

                {/* Inline Comments & Replies Section */}
                <div className="bg-[#101016] border-t border-white/[0.07] px-4 sm:px-5 py-3.5 space-y-3">
                  {topComments.length > 0 && (
                    <div className="space-y-2.5">
                      {topComments.map((comment) => {
                        const replies = repliesByParent.get(comment.id) || [];
                        return (
                          <div key={comment.id} className="space-y-1.5">
                            {/* Comment */}
                            <div className="rounded-2xl bg-white/[0.035] border border-white/[0.06] px-3.5 py-2.5 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-sm">{comment.author_emoji}</span>
                                  <span className="text-xs font-extrabold text-white">
                                    {comment.author_nickname}
                                  </span>
                                  {comment.is_mine && (
                                    <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#1ED760]/20 text-[#1ED760] font-bold">
                                      나
                                    </span>
                                  )}
                                  <span className="text-[10px] text-zinc-500">
                                    {formatTimeAgo(comment.created_at)}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReplyTargets((prev) => ({
                                        ...prev,
                                        [post.id]: comment,
                                      }))
                                    }
                                    className="text-[11px] font-bold text-[#00E5FF] hover:underline"
                                  >
                                    답글
                                  </button>
                                  {(comment.is_mine || currentUser.is_admin) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDeleteComment(post.id, comment.id)
                                      }
                                      className="text-[11px] font-bold text-zinc-500 hover:text-[#FF2E93]"
                                    >
                                      삭제
                                    </button>
                                  )}
                                </div>
                              </div>
                              <p className="text-[13px] text-zinc-200 leading-relaxed whitespace-pre-wrap break-words">
                                {comment.content}
                              </p>
                            </div>

                            {/* Nested Replies (대댓글) */}
                            {replies.length > 0 && (
                              <div className="pl-4 sm:pl-6 space-y-1.5 border-l-2 border-[#1ED760]/35 ml-3">
                                {replies.map((reply) => (
                                  <div
                                    key={reply.id}
                                    className="rounded-xl bg-white/[0.025] border border-white/[0.05] px-3 py-2 space-y-1"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <CornerDownRight className="w-3 h-3 text-[#1ED760]" />
                                        <span className="text-xs">{reply.author_emoji}</span>
                                        <span className="text-[11px] font-extrabold text-zinc-100">
                                          {reply.author_nickname}
                                        </span>
                                        {reply.is_mine && (
                                          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#1ED760]/20 text-[#1ED760] font-bold">
                                            나
                                          </span>
                                        )}
                                        <span className="text-[10px] text-zinc-500">
                                          {formatTimeAgo(reply.created_at)}
                                        </span>
                                      </div>
                                      {(reply.is_mine || currentUser.is_admin) && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleDeleteComment(post.id, reply.id)
                                          }
                                          className="text-[10px] font-bold text-zinc-500 hover:text-[#FF2E93] shrink-0"
                                        >
                                          삭제
                                        </button>
                                      )}
                                    </div>
                                    <p className="text-[13px] text-zinc-300 leading-relaxed pl-4 whitespace-pre-wrap break-words">
                                      {reply.content}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Inline Reply / Comment Input */}
                  <form
                    onSubmit={(e) => handleAddComment(post.id, e)}
                    className="space-y-1.5 pt-0.5"
                  >
                    {activeReply && (
                      <div className="flex items-center justify-between px-3 py-1 rounded-xl bg-[#00E5FF]/12 border border-[#00E5FF]/30 text-[11px] font-bold text-[#7CEEFF]">
                        <span className="flex items-center gap-1">
                          <CornerDownRight className="w-3 h-3" />
                          {activeReply.author_emoji} {activeReply.author_nickname}님에게 대댓글
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setReplyTargets((prev) => ({ ...prev, [post.id]: null }))
                          }
                          className="text-zinc-400 hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={inputValue}
                        onChange={(e) =>
                          setCommentInputs((prev) => ({
                            ...prev,
                            [post.id]: e.target.value,
                          }))
                        }
                        placeholder={
                          activeReply
                            ? `${activeReply.author_nickname}님에게 대댓글...`
                            : "익명 댓글 달기..."
                        }
                        className="flex-1 rounded-full bg-white/[0.06] border border-white/10 px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#1ED760]"
                      />
                      <button
                        type="submit"
                        disabled={savingPostId === post.id || !inputValue.trim()}
                        className="h-9 w-9 rounded-full bg-[#1ED760] text-black flex items-center justify-center shrink-0 hover:brightness-110 active:scale-95 disabled:opacity-40 transition-all"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </form>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
