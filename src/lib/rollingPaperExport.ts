import type { PublicRollingPaper } from "@/lib/types";

interface ExportSlipStyle {
  bg: string;
  ink: string;
  subInk: string;
  tape: string;
  border: string;
}

export const ROLLING_EXPORT_PAGE_SIZE = 6;

const EXPORT_SLIPS: readonly ExportSlipStyle[] = [
  {
    bg: "#1ED760",
    ink: "#09090B",
    subInk: "#093B1B",
    tape: "rgba(255,255,255,0.42)",
    border: "rgba(9,9,11,0.16)",
  },
  {
    bg: "#00E5FF",
    ink: "#09090B",
    subInk: "#0B3B47",
    tape: "rgba(255,255,255,0.42)",
    border: "rgba(9,9,11,0.16)",
  },
  {
    bg: "#FF2E93",
    ink: "#FFFFFF",
    subInk: "#FFD0E6",
    tape: "rgba(255,255,255,0.3)",
    border: "rgba(255,255,255,0.22)",
  },
  {
    bg: "#7C3AED",
    ink: "#FFFFFF",
    subInk: "#DDD6FE",
    tape: "rgba(255,255,255,0.28)",
    border: "rgba(255,255,255,0.22)",
  },
  {
    bg: "#FFD600",
    ink: "#09090B",
    subInk: "#544500",
    tape: "rgba(255,255,255,0.44)",
    border: "rgba(9,9,11,0.16)",
  },
  {
    bg: "#1D1D27",
    ink: "#FFFFFF",
    subInk: "#A1A1AA",
    tape: "rgba(30,215,96,0.62)",
    border: "rgba(255,255,255,0.18)",
  },
];

function wrapKoreanLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  const paragraphs = text.replace(/\r\n/g, "\n").split("\n");

  for (const para of paragraphs) {
    if (!para) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const ch of Array.from(para)) {
      const test = current + ch;
      if (ctx.measureText(test).width > maxWidth && current.length > 0) {
        lines.push(current);
        current = ch === " " ? "" : ch;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function renderSingleRollingPageBlob(options: {
  memberName: string;
  memberIdx: string;
  accentColor: string;
  pagePapers: PublicRollingPaper[];
  totalNotes: number;
  pageIndex: number;
  totalPages: number;
}): Promise<Blob> {
  const {
    memberName,
    memberIdx,
    accentColor,
    pagePapers,
    totalNotes,
    pageIndex,
    totalPages,
  } = options;

  const WIDTH = 1080;
  const PAD_X = 64;
  const HEADER_H = 260;
  const FOOTER_H = 110;
  const GAP = 32;
  const COLS = 2;
  const CARD_W = (WIDTH - PAD_X * 2 - GAP) / COLS;
  const CARD_PAD_X = 32;
  const CARD_PAD_TOP = 46;
  const CARD_PAD_BOTTOM = 74;
  const LINE_H = 38;
  const FONT_FAMILY =
    "'Pretendard', 'Apple SD Gothic Neo', -apple-system, BlinkMacSystemFont, sans-serif";

  const measureCanvas = document.createElement("canvas");
  const mCtx = measureCanvas.getContext("2d");
  if (!mCtx) throw new Error("Canvas context unavailable");
  mCtx.font = `700 24px ${FONT_FAMILY}`;

  const layoutCards = pagePapers.map((paper, idx) => {
    const lines = wrapKoreanLines(mCtx, paper.content.trim(), CARD_W - CARD_PAD_X * 2);
    const contentH = Math.max(lines.length, 3) * LINE_H;
    const height = Math.max(220, CARD_PAD_TOP + contentH + CARD_PAD_BOTTOM);
    const style =
      EXPORT_SLIPS[
        ((paper.color_index % EXPORT_SLIPS.length) + EXPORT_SLIPS.length) %
          EXPORT_SLIPS.length
      ];
    return { paper, lines, height, style, idx };
  });

  const colY = [HEADER_H, HEADER_H];
  const positioned = layoutCards.map((item) => {
    const col = colY[0] <= colY[1] ? 0 : 1;
    const x = PAD_X + col * (CARD_W + GAP);
    const y = colY[col];
    colY[col] += item.height + GAP;
    return { ...item, x, y, col };
  });

  const contentBottom = Math.max(colY[0], colY[1], HEADER_H + 260);
  const HEIGHT = Math.max(1080, contentBottom + FOOTER_H);

  const canvas = document.createElement("canvas");
  const scale = 2;
  canvas.width = WIDTH * scale;
  canvas.height = HEIGHT * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  ctx.scale(scale, scale);

  // 1. Dark Obsidian Base
  ctx.fillStyle = "#0E0E14";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // 2. Subtle Grid Lines
  ctx.strokeStyle = "rgba(255,255,255,0.045)";
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= WIDTH; gx += 36) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, HEIGHT);
    ctx.stroke();
  }
  for (let gy = 0; gy <= HEIGHT; gy += 36) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(WIDTH, gy);
    ctx.stroke();
  }

  // 3. Ambient Accent Glows
  const glow1 = ctx.createRadialGradient(WIDTH - 120, 80, 20, WIDTH - 120, 80, 420);
  glow1.addColorStop(0, `${accentColor}40`);
  glow1.addColorStop(1, "rgba(14,14,20,0)");
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, WIDTH, 600);

  const glow2 = ctx.createRadialGradient(120, HEIGHT - 120, 20, 120, HEIGHT - 120, 440);
  glow2.addColorStop(0, "rgba(30,215,96,0.2)");
  glow2.addColorStop(1, "rgba(14,14,20,0)");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, HEIGHT - 600, WIDTH, 600);

  // 4. Top Gradient Strip
  const topGrad = ctx.createLinearGradient(0, 0, WIDTH, 0);
  topGrad.addColorStop(0, accentColor);
  topGrad.addColorStop(0.55, "#00E5FF");
  topGrad.addColorStop(1, "#1ED760");
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, WIDTH, 10);

  // 5. Header Poster Typography
  ctx.fillStyle = accentColor;
  ctx.font = `800 20px ${FONT_FAMILY}`;
  ctx.fillText(`NO.${memberIdx}`, PAD_X, 82);

  ctx.fillStyle = "#A1A1AA";
  ctx.fillText(`/  2026 SPLASH`, PAD_X + 86, 82);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `900 74px ${FONT_FAMILY}`;
  ctx.fillText(`TO. ${memberName}`, PAD_X, 166);

  // Notes count badge (+ page indicator when multi-page)
  const badgeText =
    totalPages > 1
      ? `${String(pageIndex + 1).padStart(2, "0")} / ${String(totalPages).padStart(2, "0")}`
      : `${String(totalNotes).padStart(2, "0")} NOTES`;
  ctx.font = `900 22px ${FONT_FAMILY}`;
  const badgeW = ctx.measureText(badgeText).width + 44;
  drawRoundedRect(ctx, WIDTH - PAD_X - badgeW, 118, badgeW, 48, 24);
  ctx.fillStyle = accentColor;
  ctx.fill();
  ctx.fillStyle = "#09090B";
  ctx.textAlign = "center";
  ctx.fillText(badgeText, WIDTH - PAD_X - badgeW / 2, 150);
  ctx.textAlign = "left";

  if (totalPages > 1) {
    ctx.fillStyle = "#A1A1AA";
    ctx.font = `800 18px ${FONT_FAMILY}`;
    ctx.textAlign = "right";
    ctx.fillText(`TOTAL ${totalNotes} NOTES`, WIDTH - PAD_X, 94);
    ctx.textAlign = "left";
  }

  // Header divider
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD_X, 206);
  ctx.lineTo(WIDTH - PAD_X, 206);
  ctx.stroke();

  // 6. Taped Neon Paper Slips
  const rotations = [-0.018, 0.015, -0.012, 0.019, -0.014, 0.011];

  for (const card of positioned) {
    const rot = rotations[card.idx % rotations.length];
    const cx = card.x + CARD_W / 2;
    const cy = card.y + card.height / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);

    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 14;

    drawRoundedRect(ctx, -CARD_W / 2, -card.height / 2, CARD_W, card.height, 8);
    ctx.fillStyle = card.style.bg;
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.strokeStyle = card.style.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Masking tape strip at top center
    ctx.save();
    ctx.rotate(card.idx % 2 === 0 ? -0.03 : 0.03);
    ctx.fillStyle = card.style.tape;
    ctx.fillRect(-52, -card.height / 2 - 11, 104, 24);
    ctx.restore();

    // Note content lines
    ctx.fillStyle = card.style.ink;
    ctx.font = `700 24px ${FONT_FAMILY}`;
    let ty = -card.height / 2 + CARD_PAD_TOP + 22;
    for (const line of card.lines) {
      ctx.fillText(line, -CARD_W / 2 + CARD_PAD_X, ty);
      ty += LINE_H;
    }

    // Card footer divider
    const footerY = card.height / 2 - 52;
    ctx.strokeStyle = card.style.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-CARD_W / 2 + CARD_PAD_X, footerY);
    ctx.lineTo(CARD_W / 2 - CARD_PAD_X, footerY);
    ctx.stroke();

    ctx.fillStyle = card.style.subInk;
    ctx.font = `800 18px ${FONT_FAMILY}`;
    ctx.fillText("From. 익명", -CARD_W / 2 + CARD_PAD_X, card.height / 2 - 20);

    ctx.restore();
  }

  // 7. Bottom Footer
  ctx.fillStyle = "#71717A";
  ctx.font = `700 20px ${FONT_FAMILY}`;
  ctx.fillText("2026 SPLASH · 수영모임 송년회 어워즈", PAD_X, HEIGHT - 42);
  ctx.textAlign = "right";
  ctx.fillStyle = "#1ED760";
  ctx.font = `800 20px ${FONT_FAMILY}`;
  ctx.fillText("2026.12.18 수우가", WIDTH - PAD_X, HEIGHT - 42);
  ctx.textAlign = "left";

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("이미지 생성 실패"))),
      "image/png"
    );
  });
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Splits rolling papers into pages of up to 6 notes per PNG
 * and downloads all pages sequentially so 7+ notes never stretch or clip!
 */
export async function downloadRollingPaperImage(options: {
  memberName: string;
  memberIdx: string;
  accentColor: string;
  papers: PublicRollingPaper[];
}): Promise<number> {
  const { memberName, memberIdx, accentColor, papers } = options;
  if (papers.length === 0) return 0;

  const chunks: PublicRollingPaper[][] = [];
  for (let i = 0; i < papers.length; i += ROLLING_EXPORT_PAGE_SIZE) {
    chunks.push(papers.slice(i, i + ROLLING_EXPORT_PAGE_SIZE));
  }

  const totalPages = chunks.length;

  for (let pageIndex = 0; pageIndex < totalPages; pageIndex++) {
    const blob = await renderSingleRollingPageBlob({
      memberName,
      memberIdx,
      accentColor,
      pagePapers: chunks[pageIndex],
      totalNotes: papers.length,
      pageIndex,
      totalPages,
    });

    const filename =
      totalPages === 1
        ? `2026-SPLASH-롤링페이퍼-${memberName}.png`
        : `2026-SPLASH-롤링페이퍼-${memberName}-${pageIndex + 1}.png`;

    triggerBlobDownload(blob, filename);

    // Pause briefly between consecutive downloads so browsers don't drop files
    if (pageIndex < totalPages - 1) {
      await new Promise((r) => setTimeout(r, 420));
    }
  }

  return totalPages;
}
