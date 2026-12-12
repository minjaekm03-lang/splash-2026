"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ArrowUpRight,
  Download,
  Lock,
  Pencil,
  PenLine,
  Trash2,
  X,
} from "lucide-react";
import {
  ALLOWED_MEMBERS,
  getMemberThemeIndex,
  getPalette,
} from "@/lib/constants";
import { downloadRollingPaperImage } from "@/lib/rollingPaperExport";
import { scrollAppToTop } from "@/lib/appScroll";
import type { PublicRollingPaper, PublicUser } from "@/lib/types";

interface RollingPaperTabProps {
  currentUser: PublicUser;
  /** 멤버 보드(상세)가 열리고 닫힐 때 홈에 알려 뒤로 가기 히스토리와 맞춘다 */
  onDetailOpenChange?: (open: boolean) => void;
  /** 뒤로 가기 때 홈이 직접 불러 목록으로 나가게, 닫기 함수를 등록해 둔다 */
  registerDetailClose?: (close: (() => void) | null) => void;
}

interface SpotifySlipTheme {
  id: number;
  name: string;
  bg: string;
  ink: string;
  subInk: string;
  border: string;
  tapeBg: string;
  foldBg: string;
  isGrid?: boolean;
  swatch: string;
}

/** 100% Spotify Year-End Native High-Contrast Taped Slips on Obsidian Board */
const SPOTIFY_SLIPS: readonly SpotifySlipTheme[] = [
  {
    id: 0,
    name: "스포티파이 그린",
    bg: "#1EC8FF",
    ink: "#09090B",
    subInk: "#093B1B",
    border: "rgba(9,9,11,0.16)",
    tapeBg: "rgba(255, 255, 255, 0.34)",
    foldBg: "#149E45",
    swatch: "#1EC8FF",
  },
  {
    id: 1,
    name: "일렉트릭 시안",
    bg: "#00E5FF",
    ink: "#09090B",
    subInk: "#0B3B47",
    border: "rgba(9,9,11,0.16)",
    tapeBg: "rgba(255, 255, 255, 0.36)",
    foldBg: "#00A7BD",
    swatch: "#00E5FF",
  },
  {
    id: 2,
    name: "네온 핑크",
    bg: "#FF2E93",
    ink: "#FFFFFF",
    subInk: "#FFD0E6",
    border: "rgba(255,255,255,0.2)",
    tapeBg: "rgba(255, 255, 255, 0.28)",
    foldBg: "#BD1868",
    swatch: "#FF2E93",
  },
  {
    id: 3,
    name: "하이퍼 퍼플",
    bg: "#7C3AED",
    ink: "#FFFFFF",
    subInk: "#DDD6FE",
    border: "rgba(255,255,255,0.2)",
    tapeBg: "rgba(255, 255, 255, 0.26)",
    foldBg: "#5B21B6",
    swatch: "#7C3AED",
  },
  {
    id: 4,
    name: "솔라 옐로우",
    bg: "#FFD600",
    ink: "#09090B",
    subInk: "#544500",
    border: "rgba(9,9,11,0.16)",
    tapeBg: "rgba(255, 255, 255, 0.38)",
    foldBg: "#C9A800",
    swatch: "#FFD600",
  },
  {
    id: 5,
    name: "카본 다크",
    bg: "#1D1D27",
    ink: "#FFFFFF",
    subInk: "#A1A1AA",
    border: "rgba(255,255,255,0.18)",
    tapeBg: "rgba(30, 200, 255, 0.58)",
    foldBg: "#2E2E3D",
    isGrid: true,
    swatch: "#1D1D27",
  },
] as const;

const NOTE_ROTATIONS = [-1.5, 1.2, -0.9, 1.6, -1.1, 0.8, -1.4, 1.0];
const TAPE_ROTATIONS = [-2.5, 2.0, -1.5, 2.5, -1.8, 1.2];

function getSlipTheme(idx: number): SpotifySlipTheme {
  const safe =
    ((idx % SPOTIFY_SLIPS.length) + SPOTIFY_SLIPS.length) % SPOTIFY_SLIPS.length;
  return SPOTIFY_SLIPS[safe];
}

export function RollingPaperTab({
  currentUser,
  onDetailOpenChange,
  registerDetailClose,
}: RollingPaperTabProps) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [selectedMember, setSelectedMember] = useState<string | null>(null);
  const [papers, setPapers] = useState<PublicRollingPaper[]>([]);
  const [rollingRevealed, setRollingRevealed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [wallLoading, setWallLoading] = useState(false);

  // Compose modal (작성 / 수정 공용)
  const [composeOpen, setComposeOpen] = useState(false);
  const [editingPaperId, setEditingPaperId] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [colorIndex, setColorIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [exportingImage, setExportingImage] = useState(false);
  const [error, setError] = useState("");

  const loadCounts = useCallback(async () => {
    try {
      const res = await fetch("/api/rolling-papers", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setCounts(data.counts || {});
        if (typeof data.rolling_papers_revealed === "boolean") {
          setRollingRevealed(data.rolling_papers_revealed);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMemberWall = useCallback(async (memberName: string) => {
    setWallLoading(true);
    try {
      const res = await fetch(
        `/api/rolling-papers?target=${encodeURIComponent(memberName)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        setPapers(data.papers || []);
        if (data.counts) setCounts(data.counts);
        if (typeof data.rolling_papers_revealed === "boolean") {
          setRollingRevealed(data.rolling_papers_revealed);
        }
      }
    } finally {
      setWallLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCounts();
  }, [loadCounts]);

  const openMemberWall = (name: string) => {
    setSelectedMember(name);
    setComposeOpen(false);
    setEditingPaperId(null);
    setError("");
    scrollAppToTop();
    loadMemberWall(name);
  };

  // 목록으로 돌아가기 — 뒤로 가기(폰·브라우저)와 `← 전체 목록` 버튼이 함께 쓴다.
  // 작성/수정 창이 열려 있었어도 같이 닫아, 목록 위에 창이 남지 않게 한다.
  const closeMemberWall = useCallback(() => {
    setSelectedMember(null);
    setComposeOpen(false);
    setEditingPaperId(null);
    setError("");
    scrollAppToTop();
    loadCounts();
  }, [loadCounts]);

  // ---- 뒤로 가기 히스토리와 상세 화면(멤버 보드) 상태를 맞춘다 ----
  const detailOpen = Boolean(selectedMember);
  const reportedDetailOpenRef = useRef(false);

  useEffect(() => {
    if (reportedDetailOpenRef.current === detailOpen) return;
    reportedDetailOpenRef.current = detailOpen;
    onDetailOpenChange?.(detailOpen);
  }, [detailOpen, onDetailOpenChange]);

  // 폰 뒤로 가기로 상세 화면을 벗어날 때 홈이 바로 부를 수 있게 닫기 함수를 맡겨 둔다
  useEffect(() => {
    registerDetailClose?.(closeMemberWall);
    return () => registerDetailClose?.(null);
  }, [registerDetailClose, closeMemberWall]);

  const openCompose = (initialColor?: number) => {
    setEditingPaperId(null);
    setContent("");
    setColorIndex(
      typeof initialColor === "number"
        ? initialColor
        : Math.floor(Math.random() * SPOTIFY_SLIPS.length)
    );
    setError("");
    setComposeOpen(true);
  };

  const openEdit = (paper: PublicRollingPaper) => {
    setEditingPaperId(paper.id);
    setContent(paper.content);
    setColorIndex(paper.color_index);
    setError("");
    setComposeOpen(true);
  };

  const closeCompose = () => {
    setComposeOpen(false);
    setEditingPaperId(null);
    setError("");
  };

  const handleSubmitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember || !content.trim()) return;
    const editingId = editingPaperId;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/rolling-papers", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingId
            ? {
                id: editingId,
                content: content.trim(),
                color_index: colorIndex,
              }
            : {
                target_name: selectedMember,
                content: content.trim(),
                color_index: colorIndex,
              }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error || (editingId ? "수정에 실패했습니다." : "작성에 실패했습니다.")
        );
        return;
      }
      setContent("");
      setComposeOpen(false);
      setEditingPaperId(null);
      await loadMemberWall(selectedMember);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    if (!selectedMember || !confirm("이 메모를 삭제할까요?")) return;
    const res = await fetch("/api/rolling-papers", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      await loadMemberWall(selectedMember);
    }
  };

  // ================= SPOTIFY DARK ROLLING PAPER WALL VIEW =================
  if (selectedMember) {
    const isMe = selectedMember === currentUser.name;
    const activeTheme = getSlipTheme(colorIndex);
    const memberPalette = getPalette(getMemberThemeIndex(selectedMember));
    const memberIdx = String(ALLOWED_MEMBERS.indexOf(selectedMember) + 1).padStart(
      2,
      "0"
    );

    return (
      <div className="space-y-4 pb-8">
        {/* Top Action Bar */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={closeMemberWall}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-300 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            전체 목록
          </button>

          <div className="flex items-center gap-2">
            {papers.length > 0 && rollingRevealed && (
              <button
                type="button"
                disabled={exportingImage}
                onClick={async () => {
                  setExportingImage(true);
                  try {
                    await downloadRollingPaperImage({
                      memberName: selectedMember,
                      memberIdx,
                      accentColor: memberPalette.accent,
                      papers,
                    });
                  } finally {
                    setExportingImage(false);
                  }
                }}
                className="px-3.5 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-zinc-100 font-extrabold text-xs sm:text-sm flex items-center gap-1.5 active:scale-95 disabled:opacity-50 transition-all"
              >
                <Download className="w-4 h-4 text-[#00E5FF]" />
                {exportingImage ? "저장 중..." : "이미지 저장"}
              </button>
            )}

            {!isMe && (
              <button
                type="button"
                onClick={() => openCompose()}
                className="px-4 py-2.5 rounded-full bg-[#1EC8FF] text-black font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-[0_6px_22px_rgba(30,200,255,0.35)] hover:brightness-110 active:scale-95 transition-all"
              >
                <PenLine className="w-4 h-4" />
                메모 붙이기
              </button>
            )}
          </div>
        </div>

        {/* ================= DARK SPOTIFY ROLLING PAPER BOARD ================= */}
        <div className="relative rounded-[28px] rolling-paper-sheet p-5 sm:p-8 shadow-[0_24px_70px_rgba(0,0,0,0.85)] border border-white/12 overflow-hidden min-h-[520px] text-white">
          {/* Ambient Member Color Glow */}
          <div
            className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full blur-[110px] opacity-25"
            style={{ backgroundColor: memberPalette.accent }}
          />
          <div
            className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full blur-[120px] opacity-15"
            style={{ backgroundColor: "#1EC8FF" }}
          />

          {/* Top Gradient Edge Strip */}
          <div
            className={`absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r ${memberPalette.gradient}`}
          />

          {/* Spotify Poster Header */}
          <div className="relative z-10 pb-6 mb-7 border-b border-white/12 flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-display text-[11px] font-bold tracking-[0.18em] uppercase text-zinc-400">
                <span style={{ color: memberPalette.accent }}>NO.{memberIdx}</span>
                <span>/</span>
                <span>2026 SPLASH</span>
              </div>
              <h2 className="text-4xl sm:text-5xl font-black tracking-tight text-white leading-none">
                TO. {selectedMember}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <span
                className="px-3 py-1 rounded-full font-display text-xs font-black tracking-wider text-black"
                style={{ backgroundColor: memberPalette.accent }}
              >
                {String(papers.length).padStart(2, "0")} NOTES
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/15 text-[11px] font-extrabold text-zinc-200">
                익명
              </span>
            </div>
          </div>

          {/* Taped Neon Paper Slips Grid */}
          {wallLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-44 rounded-sm bg-white/[0.05] animate-pulse"
                />
              ))}
            </div>
          ) : papers.length === 0 ? (
            <div className="relative z-10 py-20 text-center space-y-3">
              <p className="text-lg font-black text-white">
                아직 붙어 있는 메모가 없습니다
              </p>
              <p className="text-xs sm:text-sm font-medium text-zinc-400">
                {isMe
                  ? "모임원들이 남긴 익명 메모가 이 보드에 하나씩 붙어요."
                  : `${selectedMember}님의 롤링페이퍼에 첫 메모를 붙여보세요.`}
              </p>
              {!isMe && (
                <button
                  type="button"
                  onClick={() => openCompose(0)}
                  className="mt-2 px-6 py-3 rounded-full bg-[#1EC8FF] text-black font-black text-xs sm:text-sm hover:brightness-110 transition-all"
                >
                  첫 메모 붙이기
                </button>
              )}
            </div>
          ) : (
            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-6 pb-4">
              {papers.map((paper, idx) => {
                const theme = getSlipTheme(paper.color_index);
                const rot = NOTE_ROTATIONS[idx % NOTE_ROTATIONS.length];
                const tapeRot = TAPE_ROTATIONS[idx % TAPE_ROTATIONS.length];
                const noteNum = String(idx + 1).padStart(2, "0");

                return (
                  <motion.div
                    key={paper.id}
                    initial={{ opacity: 0, y: 16, scale: 0.96, rotate: rot - 1 }}
                    animate={{ opacity: 1, y: 0, scale: 1, rotate: rot }}
                    whileHover={{ scale: 1.025, rotate: 0, zIndex: 10 }}
                    transition={{ type: "spring", stiffness: 280, damping: 24 }}
                    className={`relative p-5 pt-7 min-h-[168px] flex flex-col justify-between shadow-[0_14px_34px_rgba(0,0,0,0.55)] hover:shadow-[0_20px_44px_rgba(0,0,0,0.72)] transition-shadow ${
                      theme.isGrid ? "editorial-grid-note" : ""
                    }`}
                    style={{
                      backgroundColor: theme.bg,
                      color: theme.ink,
                      border: `1px solid ${theme.border}`,
                      borderRadius: "4px",
                    }}
                  >
                    {/* Translucent Scotch Tape holding the slip onto the dark board */}
                    <div
                      className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 w-16 h-5 backdrop-blur-[2px]"
                      style={{
                        backgroundColor: theme.tapeBg,
                        transform: `rotate(${tapeRot}deg)`,
                      }}
                    />

                    {/* Message Body (or Lock Screen before reveal) */}
                    {paper.locked ? (
                      <div className="flex-1 flex flex-col items-center justify-center py-4 text-center space-y-2">
                        <div
                          className="w-11 h-11 rounded-full flex items-center justify-center"
                          style={{
                            backgroundColor:
                              theme.ink === "#FFFFFF"
                                ? "rgba(0,0,0,0.28)"
                                : "rgba(0,0,0,0.14)",
                            color: theme.ink,
                          }}
                        >
                          <Lock className="w-5 h-5" />
                        </div>
                        <div
                          className="text-sm font-black tracking-tight"
                          style={{ color: theme.ink }}
                        >
                          송년회 당일 공개됩니다
                        </div>
                      </div>
                    ) : (
                      <p
                        className="text-[15px] sm:text-base font-bold leading-[1.6] whitespace-pre-wrap break-words"
                        style={{ color: theme.ink }}
                      >
                        {paper.content}
                      </p>
                    )}

                    {/* Minimal Index Footer */}
                    <div
                      className="flex items-center justify-between pt-4 mt-4 border-t"
                      style={{ borderColor: theme.border }}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="font-display text-[10px] font-bold tracking-[0.16em] uppercase"
                          style={{ color: theme.subInk }}
                        >
                          #{noteNum}
                        </span>
                        {paper.is_mine && (
                          <span
                            className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-xs"
                            style={{
                              backgroundColor: theme.ink,
                              color: theme.bg,
                            }}
                          >
                            내 메모
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5">
                        {paper.is_mine && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(paper)}
                              className="p-3 rounded-full opacity-60 hover:opacity-100 hover:bg-black/15 active:scale-90 transition-all"
                              style={{ color: theme.ink }}
                              title="메모 수정"
                              aria-label="메모 수정"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteNote(paper.id)}
                              className="p-3 rounded-full opacity-55 hover:opacity-100 hover:bg-black/15 active:scale-90 transition-all"
                              style={{ color: theme.ink }}
                              title="메모 삭제"
                              aria-label="메모 삭제"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        <span
                          className="text-[11px] font-extrabold"
                          style={{ color: theme.subInk }}
                        >
                          From. 익명
                        </span>
                      </div>
                    </div>

                    {/* Folded Corner revealing the dark board underneath */}
                    <div
                      className="pointer-events-none absolute bottom-0 right-0 w-4 h-4"
                      style={{
                        background: `linear-gradient(135deg, ${theme.foldBg} 48%, rgba(0,0,0,0.35) 50%, #111117 52%)`,
                      }}
                    />
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>

        {/* ================= WRITE DIRECTLY ON SPOTIFY SLIP MODAL ================= */}
        <AnimatePresence>
          {composeOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeCompose}
              className="fixed inset-0 z-[60] bg-black/82 backdrop-blur-md flex items-center justify-center p-4"
            >
              <motion.form
                initial={{ opacity: 0, y: 20, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.96 }}
                onClick={(e) => e.stopPropagation()}
                onSubmit={handleSubmitNote}
                className="w-full max-w-md space-y-4"
              >
                {/* Compose / Edit Title */}
                <div className="flex items-center justify-between px-2">
                  <span className="font-display text-[11px] font-extrabold tracking-[0.16em] uppercase text-zinc-400">
                    {editingPaperId ? "EDIT NOTE" : "NEW NOTE"}
                  </span>
                  <span className="text-[11px] font-extrabold text-zinc-300">
                    {editingPaperId ? "롤링페이퍼 수정" : "롤링페이퍼 작성"}
                  </span>
                </div>

                {/* Color Swatch Bar */}
                <div className="flex items-center justify-between px-4 py-3 rounded-full bg-[#16161E] border border-white/15 shadow-xl">
                  <div className="flex items-center gap-2">
                    {SPOTIFY_SLIPS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setColorIndex(t.id)}
                        title={t.name}
                        className={`w-7 h-7 rounded-full border border-white/25 transition-transform ${
                          colorIndex === t.id
                            ? "scale-120 ring-2 ring-white ring-offset-2 ring-offset-[#16161E]"
                            : "opacity-75 hover:opacity-100"
                        }`}
                        style={{ backgroundColor: t.swatch }}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={closeCompose}
                    className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-zinc-300 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Live Slip Editor */}
                <div
                  className={`relative p-6 pt-8 shadow-[0_24px_60px_rgba(0,0,0,0.75)] transition-colors duration-200 ${
                    activeTheme.isGrid ? "editorial-grid-note" : ""
                  }`}
                  style={{
                    backgroundColor: activeTheme.bg,
                    color: activeTheme.ink,
                    border: `1px solid ${activeTheme.border}`,
                    borderRadius: "4px",
                  }}
                >
                  <div
                    className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 w-20 h-6"
                    style={{
                      backgroundColor: activeTheme.tapeBg,
                      transform: "rotate(-1.5deg)",
                    }}
                  />

                  <div
                    className="flex items-center justify-between mb-4 pb-3 border-b"
                    style={{ borderColor: activeTheme.border }}
                  >
                    <span className="text-xl font-black tracking-tight">
                      TO. {selectedMember}
                    </span>
                    <span
                      className="text-[11px] font-extrabold px-2 py-1 rounded-full"
                      style={{
                        color: activeTheme.subInk,
                        border: `1px solid ${activeTheme.border}`,
                      }}
                    >
                      {editingPaperId ? "수정 중 · 완전 익명" : "완전 익명"}
                    </span>
                  </div>

                  <textarea
                    rows={5}
                    maxLength={350}
                    autoFocus
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder={`${selectedMember}님에게 남길 2026년 한마디를 적어주세요.`}
                    className="w-full bg-transparent text-base font-bold leading-relaxed placeholder:opacity-45 focus:outline-none resize-none"
                    style={{ color: activeTheme.ink }}
                  />

                  <div
                    className="flex items-center justify-between pt-3 mt-2 border-t text-xs font-bold"
                    style={{
                      borderColor: activeTheme.border,
                      color: activeTheme.subInk,
                    }}
                  >
                    <span className="font-display">{content.length} / 350</span>
                    <span>From. 익명</span>
                  </div>
                </div>

                {error && (
                  <p className="text-center text-xs font-bold text-[#FF7AB8]">
                    ⚠️ {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || !content.trim()}
                  className="w-full py-4 rounded-full bg-[#1EC8FF] text-black font-black text-base shadow-[0_10px_30px_rgba(30,200,255,0.4)] hover:brightness-110 active:scale-[0.98] disabled:opacity-40 transition-all"
                >
                  {submitting
                    ? editingPaperId
                      ? "수정하는 중..."
                      : "붙이는 중..."
                    : editingPaperId
                      ? "수정 완료"
                      : "롤링페이퍼에 붙이기"}
                </button>
              </motion.form>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // ================= 15-MEMBER SPOTIFY DARK ROLLING PAPER DIRECTORY =================
  const totalNotes = Object.values(counts).reduce((sum, n) => sum + n, 0);

  return (
    <div className="space-y-5 pb-8">
      {/* Header Banner */}
      <div className="rounded-[28px] bg-gradient-to-br from-[#1EC8FF]/22 via-[#7C3AED]/18 to-[#14141A] border border-white/12 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="font-display text-[11px] font-extrabold tracking-[0.16em] uppercase text-[#1EC8FF]">
            2026 SPLASH · {totalNotes} NOTES
          </div>
          <h2 className="text-2xl font-black text-white tracking-tight">
            익명 롤링페이퍼
          </h2>
          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
            올 한 해 함께한 멤버들에게 하고 싶었던 말을 익명 롤링페이퍼로 남겨주세요!
          </p>
          {!rollingRevealed && (
            <div className="inline-flex items-center gap-1.5 mt-1.5 px-2.5 py-1 rounded-full bg-black/45 border border-white/12 text-[11px] font-bold text-zinc-300">
              <Lock className="w-3 h-3 text-[#FFD600]" />
              송년회 당일 공개 · 그전까진 내가 쓴 메모만 확인 가능
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => openMemberWall(currentUser.name)}
          className="px-4 py-2.5 rounded-full bg-[#1EC8FF] text-black font-black text-xs sm:text-sm hover:brightness-110 active:scale-95 transition-all shrink-0 flex items-center gap-1 shadow-[0_6px_22px_rgba(30,200,255,0.35)]"
        >
          내 롤링페이퍼 ({counts[currentUser.name] || 0})
          <ArrowUpRight className="w-4 h-4" />
        </button>
      </div>

      {/* 15 Dark Spotify Rolling Paper Boards */}
      {loading ? (
        <div className="grid grid-cols-3 gap-3">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-white/[0.04] animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 sm:gap-3.5 pt-1">
          {ALLOWED_MEMBERS.map((name, idx) => {
            const count = counts[name] || 0;
            const isMe = name === currentUser.name;
            const num = String(idx + 1).padStart(2, "0");
            const memberPalette = getPalette(getMemberThemeIndex(name));
            const stripCount = Math.min(count, 4);

            return (
              <motion.button
                key={name}
                type="button"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx * 0.02, 0.25) }}
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => openMemberWall(name)}
                className="relative rolling-paper-sheet rounded-[18px] p-3.5 pt-5 min-h-[120px] text-left flex flex-col justify-between shadow-[0_12px_28px_rgba(0,0,0,0.55)] border border-white/12 hover:border-white/30 group overflow-hidden transition-colors"
              >
                {/* Neon tape accent at top of each dark board */}
                <div
                  className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-11 h-2 rounded-b-xs"
                  style={{ backgroundColor: memberPalette.accent }}
                />

                {/* Subtle corner glow */}
                <div
                  className="pointer-events-none absolute -bottom-8 -right-8 w-20 h-20 rounded-full blur-[28px] opacity-20 group-hover:opacity-40 transition-opacity"
                  style={{ backgroundColor: memberPalette.accent }}
                />

                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="font-display text-[10px] font-bold tracking-wider"
                      style={{ color: memberPalette.accent }}
                    >
                      NO.{num}
                    </span>
                    {isMe && (
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-white text-black">
                        ME
                      </span>
                    )}
                  </div>
                  <div className="text-lg font-black text-white tracking-tight leading-tight mt-1">
                    {name}
                  </div>
                </div>

                {/* Mini neon slip stack indicators */}
                <div className="relative z-10 pt-2 border-t border-white/10 flex items-center justify-between gap-1">
                  <div className="flex items-center gap-0.5">
                    {stripCount > 0 ? (
                      Array.from({ length: stripCount }).map((_, i) => (
                        <span
                          key={i}
                          className="w-2.5 h-3 rounded-[2px]"
                          style={{
                            backgroundColor:
                              SPOTIFY_SLIPS[(idx + i) % SPOTIFY_SLIPS.length].swatch,
                          }}
                        />
                      ))
                    ) : (
                      <span className="text-[10px] font-bold text-zinc-500">
                        0개
                      </span>
                    )}
                  </div>
                  <span className="font-display text-[11px] font-black text-zinc-200">
                    {count}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>
      )}
    </div>
  );
}
