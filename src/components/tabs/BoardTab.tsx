"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  CornerDownRight,
  Heart,
  MessageCircle,
  PenLine,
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
  const [composeOpen, setComposeOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Detail view
  const [selectedPost, setSelectedPost] = useState<PublicPost | null>(null);
  const [commentText, setCommentText] = useState("");
  const [replyTo, setReplyTo] = useState<PublicComment | null>(null);
  const [commentSaving, setCommentSaving] = useState(false);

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

  const openPostDetail = async (postId: string) => {
    const res = await fetch(`/api/posts/${postId}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setSelectedPost(data.post);
      setReplyTo(null);
      setCommentText("");
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), content: content.trim() }),
      });
      if (res.ok) {
        setTitle("");
        setContent("");
        setComposeOpen(false);
        await loadPosts();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleLike = async (postId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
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
      if (selectedPost && selectedPost.id === postId) {
        setSelectedPost({
          ...selectedPost,
          like_count: data.like_count,
          liked_by_me: data.liked_by_me,
        });
      }
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!confirm("정말 이 글을 삭제할까요?")) return;
    const res = await fetch(`/api/posts/${postId}`, { method: "DELETE" });
    if (res.ok) {
      setSelectedPost(null);
      await loadPosts();
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPost || !commentText.trim()) return;
    setCommentSaving(true);
    try {
      const res = await fetch(`/api/posts/${selectedPost.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: commentText.trim(),
          parent_id: replyTo ? replyTo.id : null,
        }),
      });
      if (res.ok) {
        setCommentText("");
        setReplyTo(null);
        await openPostDetail(selectedPost.id);
        await loadPosts();
      }
    } finally {
      setCommentSaving(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!selectedPost || !confirm("댓글을 삭제할까요?")) return;
    const res = await fetch(`/api/posts/${selectedPost.id}/comments`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ comment_id: commentId }),
    });
    if (res.ok) {
      await openPostDetail(selectedPost.id);
      await loadPosts();
    }
  };

  // ================= DETAIL VIEW =================
  if (selectedPost) {
    const allComments = selectedPost.comments || [];
    const topComments = allComments.filter((c) => !c.parent_id);
    const repliesByParent = new Map<string, PublicComment[]>();
    for (const c of allComments) {
      if (c.parent_id) {
        const list = repliesByParent.get(c.parent_id) || [];
        list.push(c);
        repliesByParent.set(c.parent_id, list);
      }
    }

    return (
      <div className="space-y-4 pb-8">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSelectedPost(null)}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-300 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            목록으로
          </button>

          {(selectedPost.is_mine || currentUser.is_admin) && (
            <button
              type="button"
              onClick={() => handleDeletePost(selectedPost.id)}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#FF2E93] hover:underline"
            >
              <Trash2 className="w-3.5 h-3.5" />
              삭제
            </button>
          )}
        </div>

        {/* Post Card */}
        <article className="rounded-[28px] bg-[#14141A] border border-white/12 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#1ED760]/25 to-[#00E5FF]/20 border border-white/15 flex items-center justify-center text-xl">
                {selectedPost.author_emoji}
              </div>
              <div>
                <div className="text-sm font-extrabold text-white flex items-center gap-1.5">
                  {selectedPost.author_nickname}
                  {selectedPost.is_mine && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#1ED760]/20 text-[#1ED760]">
                      나
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-zinc-500">
                  {formatTimeAgo(selectedPost.created_at)}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-black text-white leading-snug">
              {selectedPost.title}
            </h2>
            <p className="text-sm text-zinc-200 leading-relaxed whitespace-pre-wrap">
              {selectedPost.content}
            </p>
          </div>

          <div className="pt-3 border-t border-white/10 flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleToggleLike(selectedPost.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-all border ${
                selectedPost.liked_by_me
                  ? "bg-[#FF2E93]/20 border-[#FF2E93]/50 text-[#FF5DA8]"
                  : "bg-white/[0.04] border-white/10 text-zinc-300 hover:bg-white/[0.08]"
              }`}
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  selectedPost.liked_by_me ? "fill-[#FF2E93] text-[#FF2E93]" : ""
                }`}
              />
              좋아요 {selectedPost.like_count}
            </button>
            <span className="text-xs font-bold text-zinc-400 flex items-center gap-1">
              <MessageCircle className="w-3.5 h-3.5" />
              댓글 {allComments.length}
            </span>
          </div>
        </article>

        {/* Comments & Replies (2-Depth 대댓글) */}
        <div className="rounded-[28px] bg-[#121218] border border-white/10 p-4 sm:p-5 space-y-4">
          <h3 className="text-xs font-extrabold uppercase tracking-widest text-zinc-400">
            댓글 {allComments.length}
          </h3>

          {topComments.length === 0 ? (
            <p className="text-center text-xs text-zinc-500 py-6">
              아직 댓글이 없어요. 첫 익명 댓글을 남겨보세요! 🫧
            </p>
          ) : (
            <div className="space-y-3.5">
              {topComments.map((comment) => {
                const replies = repliesByParent.get(comment.id) || [];
                return (
                  <div key={comment.id} className="space-y-2">
                    {/* Top-level Comment */}
                    <div className="rounded-2xl bg-white/[0.035] border border-white/[0.07] p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-base">{comment.author_emoji}</span>
                          <span className="text-xs font-extrabold text-white">
                            {comment.author_nickname}
                          </span>
                          {comment.is_mine && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#1ED760]/20 text-[#1ED760] font-bold">
                              나
                            </span>
                          )}
                          <span className="text-[10px] text-zinc-500">
                            {formatTimeAgo(comment.created_at)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setReplyTo(comment)}
                            className="text-[11px] font-bold text-[#00E5FF] hover:underline"
                          >
                            답글
                          </button>
                          {(comment.is_mine || currentUser.is_admin) && (
                            <button
                              type="button"
                              onClick={() => handleDeleteComment(comment.id)}
                              className="text-[11px] font-bold text-zinc-500 hover:text-[#FF2E93]"
                            >
                              삭제
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-sm text-zinc-200 leading-relaxed whitespace-pre-wrap">
                        {comment.content}
                      </p>
                    </div>

                    {/* Nested Replies (대댓글) */}
                    {replies.length > 0 && (
                      <div className="pl-5 sm:pl-7 space-y-2 border-l-2 border-[#1ED760]/30 ml-3">
                        {replies.map((reply) => (
                          <div
                            key={reply.id}
                            className="rounded-2xl bg-white/[0.025] border border-white/[0.06] p-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <CornerDownRight className="w-3.5 h-3.5 text-[#1ED760]" />
                                <span className="text-sm">{reply.author_emoji}</span>
                                <span className="text-xs font-extrabold text-zinc-100">
                                  {reply.author_nickname}
                                </span>
                                {reply.is_mine && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#1ED760]/20 text-[#1ED760] font-bold">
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
                                  onClick={() => handleDeleteComment(reply.id)}
                                  className="text-[11px] font-bold text-zinc-500 hover:text-[#FF2E93]"
                                >
                                  삭제
                                </button>
                              )}
                            </div>
                            <p className="text-sm text-zinc-300 leading-relaxed pl-5 whitespace-pre-wrap">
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

          {/* Comment / Reply Input */}
          <form onSubmit={handleAddComment} className="pt-2 space-y-2">
            {replyTo && (
              <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-[#00E5FF]/12 border border-[#00E5FF]/30 text-xs font-bold text-[#7CEEFF]">
                <span className="flex items-center gap-1.5">
                  <CornerDownRight className="w-3.5 h-3.5" />
                  {replyTo.author_emoji} {replyTo.author_nickname}님에게 대댓글 작성 중
                </span>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="text-zinc-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={
                  replyTo
                    ? `${replyTo.author_nickname}님에게 대댓글 남기기...`
                    : `${currentUser.nickname}(으)로 익명 댓글 남기기...`
                }
                className="flex-1 rounded-full bg-white/[0.06] border border-white/12 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#1ED760]"
              />
              <button
                type="submit"
                disabled={commentSaving || !commentText.trim()}
                className="h-11 w-11 rounded-full bg-[#1ED760] text-black flex items-center justify-center shrink-0 hover:brightness-110 active:scale-95 disabled:opacity-40 transition-all"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ================= LIST VIEW =================
  return (
    <div className="space-y-4 pb-8">
      {/* Header Banner */}
      <div className="rounded-[28px] bg-gradient-to-br from-[#FF2E93]/25 via-[#8B5CF6]/20 to-[#14141A] border border-white/12 p-5 flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 border border-white/15 text-[11px] font-bold text-white">
            <span>{currentUser.nickname_emoji}</span>
            <span>내 익명 닉네임: {currentUser.nickname}</span>
          </div>
          <h2 className="text-2xl font-black text-white">익명 라운지</h2>
        </div>

        <button
          type="button"
          onClick={() => setComposeOpen(true)}
          className="px-4 py-3 rounded-full bg-[#1ED760] text-black font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-[0_8px_24px_rgba(30,215,96,0.35)] hover:brightness-110 active:scale-95 transition-all shrink-0"
        >
          <PenLine className="w-4 h-4" />
          글쓰기
        </button>
      </div>

      {/* Posts Feed */}
      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 rounded-3xl bg-white/[0.04] animate-pulse" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-[28px] bg-[#14141A] border border-white/10 p-10 text-center space-y-3">
          <div className="text-4xl">🦦</div>
          <p className="text-sm font-bold text-white">아직 올라온 익명 글이 없어요!</p>
          <p className="text-xs text-zinc-500">
            송년회 기대평이나 수영장 TMI로 첫 글을 열어볼까요?
          </p>
          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            className="mt-2 px-5 py-2.5 rounded-full bg-white text-black text-xs font-black"
          >
            첫 글 작성하기
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <motion.div
              key={post.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={() => openPostDetail(post.id)}
              className="rounded-[24px] bg-[#14141A] hover:bg-[#191922] border border-white/10 hover:border-white/20 p-4 sm:p-5 cursor-pointer transition-all space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-xl bg-white/[0.07] flex items-center justify-center text-sm">
                    {post.author_emoji}
                  </span>
                  <span className="text-xs font-extrabold text-zinc-200">
                    {post.author_nickname}
                  </span>
                  {post.is_mine && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#1ED760]/20 text-[#1ED760] font-bold">
                      나
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-zinc-500">
                  {formatTimeAgo(post.created_at)}
                </span>
              </div>

              <div>
                <h3 className="text-base font-black text-white leading-snug">
                  {post.title}
                </h3>
                <p className="text-xs sm:text-sm text-zinc-400 line-clamp-2 mt-1 leading-relaxed">
                  {post.content}
                </p>
              </div>

              <div className="flex items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={(e) => handleToggleLike(post.id, e)}
                  className={`flex items-center gap-1 text-xs font-bold transition-colors ${
                    post.liked_by_me
                      ? "text-[#FF2E93]"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      post.liked_by_me ? "fill-[#FF2E93]" : ""
                    }`}
                  />
                  {post.like_count}
                </button>
                <span className="flex items-center gap-1 text-xs font-bold text-zinc-400">
                  <MessageCircle className="w-3.5 h-3.5" />
                  {post.comment_count}
                </span>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Compose Post Modal */}
      <AnimatePresence>
        {composeOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setComposeOpen(false)}
          >
            <motion.form
              initial={{ opacity: 0, y: 30, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleCreatePost}
              className="w-full max-w-md rounded-[30px] bg-[#16161E] border border-white/15 p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-black text-white">익명 글쓰기</h3>
                  <p className="text-xs text-[#1ED760] font-bold">
                    {currentUser.nickname_emoji} {currentUser.nickname} 으로 올라가요
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setComposeOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-zinc-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <input
                type="text"
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="제목을 입력하세요"
                className="w-full rounded-2xl bg-white/[0.06] border border-white/12 px-4 py-3 text-sm font-bold text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#1ED760]"
              />

              <textarea
                rows={5}
                maxLength={1000}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="수영모임 멤버들과 나누고 싶은 이야기를 편하게 적어보세요!"
                className="w-full rounded-2xl bg-white/[0.06] border border-white/12 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#1ED760] resize-none"
              />

              <button
                type="submit"
                disabled={submitting || !title.trim() || !content.trim()}
                className="w-full py-3.5 rounded-full bg-[#1ED760] text-black font-black text-sm hover:brightness-110 disabled:opacity-40 transition-all"
              >
                {submitting ? "올리는 중..." : "익명으로 올리기"}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
