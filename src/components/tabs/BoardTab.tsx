"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CornerDownRight,
  Heart,
  ImagePlus,
  Loader2,
  MessageCircle,
  Send,
  Smile,
  Trash2,
  X,
} from "lucide-react";
import type { PublicComment, PublicPost, PublicUser } from "@/lib/types";

const BOARD_EMOJIS = [
  "🏊‍♂️", "🏊‍♀️", "🫧", "🌊", "🏆", "🥂", "🍺", "🍗",
  "🎉", "🔥", "😂", "🤣", "😍", "🥹", "👏", "🙌",
  "👍", "❤️", "💚", "🫶", "🫡", "🤔", "😱", "😭",
  "🥳", "🎁", "🕶️", "⚡️", "✨", "💪", "🍻", "👀",
] as const;

interface BoardTabProps {
  currentUser: PublicUser;
  /** 사진 확대(라이트박스)가 열리고 닫힐 때 홈에 알려 뒤로 가기 히스토리와 맞춘다 */
  onDetailOpenChange?: (open: boolean) => void;
  /** 뒤로 가기 때 홈이 직접 불러 사진 확대만 닫게, 닫기 함수를 등록해 둔다 */
  registerDetailClose?: (close: (() => void) | null) => void;
  /** 종·배너 알림을 누르면 바로 내려갈 글·댓글 위치 */
  jumpTarget?: { postId: string; commentId: string | null; nonce: number } | null;
  /** 위치로 내려간 뒤 홈이 요청을 비우도록 알린다 */
  onJumpConsumed?: () => void;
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

/**
 * Compresses large smartphone photos client-side (max 1400px, JPEG 0.84)
 * and strips EXIF metadata automatically for speed & anonymity.
 */
async function compressImageFile(file: File): Promise<File> {
  if (file.type === "image/gif") return file;
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1400;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], "photo.jpg", { type: "image/jpeg" }));
        },
        "image/jpeg",
        0.84
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export function BoardTab({
  currentUser,
  onDetailOpenChange,
  registerDetailClose,
  jumpTarget,
  onJumpConsumed,
}: BoardTabProps) {
  const [posts, setPosts] = useState<PublicPost[]>([]);
  const [loading, setLoading] = useState(true);
  // 알림에서 내려온 댓글을 잠깐 네온 테두리로 표시한다
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onJumpConsumedRef = useRef(onJumpConsumed);
  useEffect(() => {
    onJumpConsumedRef.current = onJumpConsumed;
  }, [onJumpConsumed]);
  const [newContent, setNewContent] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Photo attachment state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Per-post inline comment & reply states
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [replyTargets, setReplyTargets] = useState<Record<string, PublicComment | null>>({});
  const [savingPostId, setSavingPostId] = useState<string | null>(null);

  // Emoji picker states (composer & per-post comment)
  const [postEmojiOpen, setPostEmojiOpen] = useState(false);
  const [commentEmojiPostId, setCommentEmojiPostId] = useState<string | null>(null);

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

  // 알림에서 누른 글이 로드되면 그 댓글(없으면 글) 위치로 부드럽게 내려간다
  useEffect(() => {
    if (!jumpTarget) return;
    if (loading) return;
    const post = posts.find((p) => p.id === jumpTarget.postId);
    if (!post) {
      onJumpConsumedRef.current?.();
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      const findNode = (attr: "commentId" | "postId", id: string) => {
        const nodes = document.querySelectorAll<HTMLElement>(`[data-${attr === "commentId" ? "comment-id" : "post-id"}]`);
        for (const node of nodes) {
          if (node.dataset[attr] === id) return node;
        }
        return null;
      };
      const target =
        (jumpTarget.commentId ? findNode("commentId", jumpTarget.commentId) : null) ||
        findNode("postId", jumpTarget.postId);
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightId(jumpTarget.commentId || jumpTarget.postId);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => setHighlightId(null), 2600);
      onJumpConsumedRef.current?.();
    }, 140);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [jumpTarget, loading, posts]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    };
  }, []);

  // ---- 뒤로 가기: 사진 확대는 게시판 위에 한 칸으로 얹는다 ----
  // 사진을 열 때 히스토리에 한 칸을 쌓아 두면 뒤로 가기가 그 칸만 걷어내며 사진을
  // 닫고, 보던 게시판 자리(스크롤) 그대로 남는다. X로 닫을 때도 그 칸을 걷어내
  // 다음 뒤로 가기가 두 번 먹지 않고 바로 홈으로 이어진다.
  const closeLightbox = useCallback(() => setLightboxUrl(null), []);
  const reportedLightboxOpenRef = useRef(false);

  useEffect(() => {
    const open = lightboxUrl !== null;
    if (reportedLightboxOpenRef.current === open) return;
    reportedLightboxOpenRef.current = open;
    onDetailOpenChange?.(open);
  }, [lightboxUrl, onDetailOpenChange]);

  useEffect(() => {
    registerDetailClose?.(closeLightbox);
    return () => registerDetailClose?.(null);
  }, [registerDetailClose, closeLightbox]);

  const handleSelectPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    e.target.value = "";
    if (!rawFile) return;

    setUploadError("");
    setUploadingImage(true);
    try {
      const processed = await compressImageFile(rawFile);
      const formData = new FormData();
      formData.append("file", processed);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setUploadError(data.error || "사진 업로드에 실패했습니다.");
        return;
      }
      setUploadedImageUrl(data.url);
    } catch {
      setUploadError("사진 업로드 중 오류가 발생했습니다.");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!newContent.trim() && !uploadedImageUrl) || submitting || uploadingImage) {
      return;
    }
    setSubmitting(true);
    setUploadError("");
    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: newContent.trim(),
          image_url: uploadedImageUrl,
        }),
      });
      if (res.ok) {
        setNewContent("");
        setUploadedImageUrl(null);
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
        setCommentEmojiPostId(null);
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
      {/* Inline Quick Post Composer (Content + Photo Attachment) */}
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
          className="w-full rounded-2xl bg-black/35 border border-white/12 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#1EC8FF] resize-none"
        />

        {/* Attached Photo Preview */}
        {uploadedImageUrl && (
          <div className="relative inline-block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={uploadedImageUrl}
              alt="첨부 사진 미리보기"
              className="max-h-48 rounded-2xl border border-white/15 object-cover shadow-lg"
            />
            <button
              type="button"
              onClick={() => setUploadedImageUrl(null)}
              aria-label="사진 삭제"
              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/75 border border-white/20 text-white flex items-center justify-center hover:bg-black"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {uploadError && (
          <p className="text-xs font-bold text-[#FF7AB8]">⚠️ {uploadError}</p>
        )}

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleSelectPhoto}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingImage}
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/12 text-xs font-extrabold text-zinc-100 flex items-center gap-1.5 transition-all disabled:opacity-50"
            >
              {uploadingImage ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1EC8FF]" />
                  올리는 중...
                </>
              ) : (
                <>
                  <ImagePlus className="w-3.5 h-3.5 text-[#1EC8FF]" />
                  {uploadedImageUrl ? "사진 변경" : "사진 첨부"}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setPostEmojiOpen((v) => !v)}
              className={`px-3 py-2 rounded-full border text-xs font-extrabold flex items-center gap-1 transition-all ${
                postEmojiOpen
                  ? "bg-[#FFD600]/20 border-[#FFD600]/50 text-[#FFD600]"
                  : "bg-white/[0.08] hover:bg-white/[0.15] border-white/12 text-zinc-100"
              }`}
            >
              <Smile className="w-3.5 h-3.5" />
              이모티콘
            </button>

            <span className="text-[11px] text-zinc-400 hidden sm:inline">
              {newContent.length} / 600
            </span>
          </div>

          <button
            type="submit"
            disabled={
              submitting ||
              uploadingImage ||
              (!newContent.trim() && !uploadedImageUrl)
            }
            onClick={() => setPostEmojiOpen(false)}
            className="px-5 py-2.5 rounded-full bg-[#1EC8FF] text-black font-black text-xs sm:text-sm hover:brightness-110 active:scale-95 disabled:opacity-40 transition-all shadow-[0_6px_20px_rgba(30,200,255,0.3)]"
          >
            {submitting ? "올리는 중..." : "익명으로 올리기"}
          </button>
        </div>

        {/* Post Composer Emoji Picker Tray */}
        <AnimatePresence>
          {postEmojiOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-8 gap-1 p-2.5 rounded-2xl bg-black/50 border border-white/12">
                {BOARD_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setNewContent((prev) => prev + emoji)}
                    className="h-9 rounded-xl hover:bg-white/12 active:scale-90 text-xl flex items-center justify-center transition-all"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </form>

      {/* Inline Feed: Posts + Photos + Comments + Replies all on one screen */}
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
            위 입력창에 바로 첫 익명 글이나 사진을 올려보세요.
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
                data-post-id={post.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`rounded-[26px] bg-[#14141A] border overflow-hidden transition-shadow ${
                  highlightId === post.id
                    ? "border-[#1EC8FF]/70 shadow-[0_0_0_2px_rgba(30,200,255,0.45)]"
                    : "border-white/12"
                }`}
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
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#1EC8FF]/20 text-[#1EC8FF] font-bold">
                              나
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-zinc-500">
                          {formatTimeAgo(post.created_at)}
                        </span>
                      </div>
                    </div>

                    {post.is_mine && (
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

                  {/* Post Text + Attached Photo */}
                  <div className="space-y-2.5">
                    {post.title && (
                      <h3 className="text-base font-black text-white leading-snug">
                        {post.title}
                      </h3>
                    )}
                    {post.content && (
                      <p className="text-sm sm:text-[15px] text-zinc-100 leading-relaxed whitespace-pre-wrap break-words">
                        {post.content}
                      </p>
                    )}
                    {post.image_url && (
                      <button
                        type="button"
                        onClick={() => setLightboxUrl(post.image_url!)}
                        className="block w-full overflow-hidden rounded-2xl border border-white/10 bg-black/30 cursor-zoom-in"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={post.image_url}
                          alt="첨부 사진"
                          loading="lazy"
                          className="w-full max-h-[380px] object-cover hover:scale-[1.01] transition-transform"
                        />
                      </button>
                    )}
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
                            <div
                              data-comment-id={comment.id}
                              className={`rounded-2xl bg-white/[0.035] border px-3.5 py-2.5 space-y-1 transition-shadow ${
                                highlightId === comment.id
                                  ? "border-[#1EC8FF]/70 shadow-[0_0_0_2px_rgba(30,200,255,0.45)] bg-[#1EC8FF]/[0.08]"
                                  : "border-white/[0.06]"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-sm">{comment.author_emoji}</span>
                                  <span className="text-xs font-extrabold text-white">
                                    {comment.author_nickname}
                                  </span>
                                  {comment.is_mine && (
                                    <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#1EC8FF]/20 text-[#1EC8FF] font-bold">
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

                            {replies.length > 0 && (
                              <div className="pl-4 sm:pl-6 space-y-1.5 border-l-2 border-[#1EC8FF]/35 ml-3">
                                {replies.map((reply) => (
                                  <div
                                    key={reply.id}
                                    data-comment-id={reply.id}
                                    className={`rounded-xl bg-white/[0.025] border px-3 py-2 space-y-1 transition-shadow ${
                                      highlightId === reply.id
                                        ? "border-[#1EC8FF]/70 shadow-[0_0_0_2px_rgba(30,200,255,0.45)] bg-[#1EC8FF]/[0.08]"
                                        : "border-white/[0.05]"
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <CornerDownRight className="w-3 h-3 text-[#1EC8FF]" />
                                        <span className="text-xs">{reply.author_emoji}</span>
                                        <span className="text-[11px] font-extrabold text-zinc-100">
                                          {reply.author_nickname}
                                        </span>
                                        {reply.is_mine && (
                                          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#1EC8FF]/20 text-[#1EC8FF] font-bold">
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

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="댓글 이모티콘 열기"
                        onClick={() =>
                          setCommentEmojiPostId((prev) =>
                            prev === post.id ? null : post.id
                          )
                        }
                        className={`h-9 w-9 rounded-full border flex items-center justify-center shrink-0 transition-all ${
                          commentEmojiPostId === post.id
                            ? "bg-[#FFD600]/20 border-[#FFD600]/50 text-[#FFD600]"
                            : "bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-zinc-300"
                        }`}
                      >
                        <Smile className="w-4 h-4" />
                      </button>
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
                        className="flex-1 min-w-0 rounded-full bg-white/[0.06] border border-white/10 px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#1EC8FF]"
                      />
                      <button
                        type="submit"
                        disabled={savingPostId === post.id || !inputValue.trim()}
                        className="h-9 w-9 rounded-full bg-[#1EC8FF] text-black flex items-center justify-center shrink-0 hover:brightness-110 active:scale-95 disabled:opacity-40 transition-all"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {commentEmojiPostId === post.id && (
                      <div className="grid grid-cols-8 gap-1 p-2 rounded-2xl bg-black/55 border border-white/10">
                        {BOARD_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() =>
                              setCommentInputs((prev) => ({
                                ...prev,
                                [post.id]: (prev[post.id] || "") + emoji,
                              }))
                            }
                            className="h-8 rounded-lg hover:bg-white/12 active:scale-90 text-lg flex items-center justify-center transition-all"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                  </form>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Fullscreen Photo Lightbox */}
      <AnimatePresence>
        {lightboxUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxUrl(null)}
            className="fixed inset-0 z-[70] bg-black/92 backdrop-blur-md flex items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              aria-label="닫기"
              className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
            >
              <X className="w-5 h-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxUrl}
              alt="확대 사진"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[88vh] rounded-2xl object-contain shadow-2xl"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
