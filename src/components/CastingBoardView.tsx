"use client";

import React from "react";
import { motion } from "framer-motion";
import { Clapperboard } from "lucide-react";
import { getPalette } from "@/lib/constants";
import type { CastingCard, QuestionResult } from "@/lib/types";

interface CastingBoardViewProps {
  result: QuestionResult;
  large?: boolean;
}

/** "#1EC8FF" -> "30, 200, 255" so CSS can build rgba() borders, glows and gradients. */
function rgbTriplet(hex: string): string {
  const raw = hex.replace("#", "");
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return "30, 200, 255";
  return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
}

/** Only real links/paths are used as poster images — anything else falls back to the placeholder. */
function safeImageUrl(url: string): string {
  const value = (url || "").trim();
  if (!value) return "";
  if (value.startsWith("/")) return value;
  if (/^https?:\/\//i.test(value)) return value;
  return "";
}

/** 캐스팅 카드가 아직 API에 없을 때(예전 캐시) 순위 데이터로 같은 모양을 만든다. */
function fallbackCards(result: QuestionResult): CastingCard[] {
  const cards: CastingCard[] = [];
  for (const candidate of result.rankings) {
    if (candidate.reasons.length === 0) {
      cards.push({
        key: `${candidate.name}#0`,
        targetName: candidate.name,
        reason: "",
        matchedName: "",
        workTitle: "",
        kindLabel: "",
        imageUrl: "",
      });
      continue;
    }
    candidate.reasons.forEach((reason, idx) => {
      cards.push({
        key: `${candidate.name}#${idx + 1}`,
        targetName: candidate.name,
        reason,
        matchedName: "",
        workTitle: "",
        kindLabel: "",
        imageUrl: "",
      });
    });
  }
  return cards;
}

function CastingCardItem({
  card,
  index,
}: {
  card: CastingCard;
  index: number;
}) {
  const palette = getPalette(index);
  const accentVar = rgbTriplet(palette.accent);

  const image = safeImageUrl(card.imageUrl);
  const matchedName = (card.matchedName || "").trim();
  const workTitle = (card.workTitle || "").trim();
  const kindLabel = (card.kindLabel || "").trim() || (matchedName ? "캐스팅" : "");
  const reason = (card.reason || "").trim();
  const monogram = (matchedName || card.targetName || "?").trim().slice(0, 1) || "?";

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.05, 0.6), duration: 0.32 }}
      className="cast-card"
      style={{ ["--a" as string]: accentVar } as React.CSSProperties}
    >
      {/* ── 84px portrait poster (or a clean placeholder until a photo is connected) ── */}
      <div className={`cast-poster ${image ? "" : "cast-poster-blank"}`}>
        {image ? (
          <img src={image} alt={matchedName || `${card.targetName} 캐스팅`} loading="lazy" />
        ) : (
          <>
            <span className="cast-poster-mark" aria-hidden="true">
              {monogram}
            </span>
            <Clapperboard className="cast-poster-icon" aria-hidden="true" />
          </>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className="font-display text-[10px] font-extrabold tracking-[0.1em] tabular-nums"
            style={{ color: palette.accent }}
          >
            CAST #{String(index + 1).padStart(2, "0")}
          </span>
          {kindLabel && (
            <span className="shrink-0 text-[9px] font-bold tracking-[0.12em] text-[#787A8B]">
              {kindLabel}
            </span>
          )}
        </div>

        {/* 누구를 골랐는지(모임원)와 닮은 사람(매칭)을 두 줄로 나눠, 모임원 이름도 대등하게 강조한다. */}
        <div className="mt-2 space-y-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            {matchedName && (
              <span
                className="inline-flex shrink-0 items-center rounded-[5px] px-1.5 pb-[1px] pt-[2px] text-[8.5px] font-black leading-none tracking-[0.1em]"
                style={{
                  backgroundColor: `rgba(${accentVar}, 0.16)`,
                  borderWidth: 1,
                  borderColor: `rgba(${accentVar}, 0.36)`,
                  color: palette.accent,
                }}
              >
                모임원
              </span>
            )}
            <span className="text-[17px] font-extrabold leading-tight tracking-[-0.03em] text-[#FBFBFE] break-keep">
              {card.targetName}
            </span>
          </div>

          {matchedName && (
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <svg
                viewBox="0 0 16 10"
                aria-hidden="true"
                className="h-[9px] w-[13px] shrink-0"
                style={{ color: palette.accent }}
              >
                <path
                  d="M1.4 5h12.2M9.6 1.2 13.8 5 9.6 8.8"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span
                className="text-[15.5px] font-extrabold leading-tight tracking-[-0.025em] break-keep"
                style={{ color: palette.accent }}
              >
                {matchedName}
              </span>
              {workTitle && (
                <span className="text-[10.5px] font-semibold leading-none tracking-[0.005em] text-[#8A8C9C] break-keep">
                  {workTitle}
                </span>
              )}
            </div>
          )}

          {!matchedName && workTitle && (
            <div className="truncate text-[10.5px] font-medium tracking-[0.005em] text-[#7F8194]">
              {workTitle}
            </div>
          )}
        </div>

        {reason && (
          <p className="mt-2 border-t border-white/[0.055] pt-2 text-[12px] font-medium leading-[1.55] tracking-[-0.012em] text-[#A8AAB9] break-keep">
            <span style={{ color: palette.accent }}>&ldquo;</span>
            {reason}
            <span style={{ color: palette.accent }}>&rdquo;</span>
          </p>
        )}
      </div>
    </motion.article>
  );
}

export function CastingBoardView({ result, large = false }: CastingBoardViewProps) {
  const cards =
    result.castingCards && result.castingCards.length > 0
      ? result.castingCards
      : fallbackCards(result);

  const headerPalette = getPalette(result.question.theme_index);
  const headerAccent = rgbTriplet(headerPalette.accent);
  const total = cards.length || result.totalVotes;

  return (
    <div className="space-y-3">
      {/* ================= CASTING CALL HEADER ================= */}
      <div className="flex items-center justify-between gap-3 rounded-[16px] border border-white/[0.08] bg-[#14141C] px-3.5 py-2.5">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9.5px] font-extrabold tracking-[0.15em]"
          style={{
            backgroundColor: `rgba(${headerAccent}, 0.1)`,
            borderWidth: 1,
            borderColor: `rgba(${headerAccent}, 0.26)`,
            color: headerPalette.accent,
          }}
        >
          <i
            className="h-[5px] w-[5px] rounded-full"
            style={{
              backgroundColor: headerPalette.accent,
              boxShadow: `0 0 8px rgba(${headerAccent}, 0.9)`,
            }}
          />
          CASTING CALL
        </span>

        <div className="min-w-0 text-right leading-tight">
          <p className="text-[11px] font-semibold text-[#B9BBC7]">
            <b
              className="text-[13px] font-extrabold tabular-nums"
              style={{ color: headerPalette.accent }}
            >
              {total}
            </b>
            건 매칭 완료
          </p>
          <p className="mt-0.5 text-[10px] font-semibold text-[#6A6C7A]">
            익명 투표 결과
          </p>
        </div>
      </div>

      {/* ================= POSTER CARD LIST (1열 · 발표화면은 2열) ================= */}
      {cards.length === 0 ? (
        <div className="rounded-[18px] border border-white/10 bg-white/[0.04] px-6 py-12 text-center font-semibold text-zinc-400">
          아직 매칭된 캐스팅이 없어요 🫧
        </div>
      ) : (
        <div
          className={
            large
              ? "grid grid-cols-1 gap-3 sm:grid-cols-2"
              : "flex flex-col gap-3"
          }
        >
          {cards.map((card, idx) => (
            <CastingCardItem key={card.key} card={card} index={idx} />
          ))}
        </div>
      )}
    </div>
  );
}
