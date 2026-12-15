import { PARTY_EVENT } from "@/lib/constants";
import type { OverallStanding } from "@/lib/overallStandings";

/**
 * 종합 메달 순위 PNG 저장 — 2열 와이드 포스터형(1360px).
 *
 * 화면 DOM을 html2canvas 로 긁지 않고 롤링페이퍼 저장(`rollingPaperExport.ts`)과 같은 방식으로
 * 캔버스에 직접 다시 그린다. 그래야 Framer Motion 의 등장 애니메이션 중간 상태(투명도 0),
 * 투명 배경, 세로 스크롤 잘림이 이미지에 찍히지 않고 항상 같은 결과가 나온다.
 *
 * 가독성 개편(2026-12-15):
 * - 문항별 메달 칩(Q1, Q2 …)은 그리지 않는다. 순위·이름·메달 개수·총점·한 줄 총평만 남긴다.
 * - 순위표는 좌우 2열 카드로 13명을 위에서 아래로, 왼쪽 → 오른쪽 순서로 배치한다.
 * - 공동 순위는 1, 1, 3 처럼 매기므로 두 공동 1위 카드 모두 골드 `1` 배지가 찍히고,
 *   2위 단상은 공석(—)으로 남는다.
 */

const FONT_FAMILY =
  '"Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif';

const COLORS = {
  base: "#0B0B0E",
  baseDeep: "#08080B",
  surface: "#111119",
  surfaceTop: "#16161F",
  gold: "#FFD600",
  goldSoft: "#FFE875",
  silver: "#CBD5E1",
  bronze: "#FB923C",
  cyan: "#1EC8FF",
  text: "#FFFFFF",
  textSoft: "#D4D4D8",
  textDim: "#A1A1AA",
  textFaint: "#71717A",
} as const;

const MEDAL_COLOR: Record<1 | 2 | 3, string> = {
  1: COLORS.gold,
  2: COLORS.silver,
  3: COLORS.bronze,
};

const PLACE_LABEL: Record<1 | 2 | 3, string> = {
  1: "1ST",
  2: "2ND",
  3: "3RD",
};

const PLACE_STYLE: Record<
  1 | 2 | 3,
  { gradient: [string, string, string]; accent: string; blockH: number }
> = {
  1: { gradient: ["#FFE875", "#FFD600", "#F59E0B"], accent: "#FFD600", blockH: 176 },
  2: { gradient: ["#E4ECFF", "#B9C8E4", "#7487AD"], accent: "#CBD5E1", blockH: 132 },
  3: { gradient: ["#FDBA74", "#EA8C44", "#9A4E1A"], accent: "#FB923C", blockH: 100 },
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient
) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  stroke: string,
  lineWidth = 1.5
) {
  roundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

/** 금·은·동 색 원반 — 이모지 대신 그려서 어떤 기기에서도 같은 모양으로 남는다. */
function drawMedalDot(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  medal: 1 | 2 | 3
) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = MEDAL_COLOR[medal];
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.52, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(11,11,14,0.35)";
  ctx.fill();
}

interface PodiumGroup {
  place: 1 | 2 | 3;
  members: OverallStanding[];
}

export interface FinalStandingsExportOptions {
  standings: OverallStanding[];
  countedQuestions: number;
  /** 이름 → 한 줄 총평 (없으면 총평 줄을 그리지 않는다) */
  summaries?: Record<string, string>;
}

/** 캔버스에서 한글을 글자 단위로 줄바꿔 최대 maxLines 줄까지 담는다. */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const lines: string[] = [];
  let line = "";
  for (const char of Array.from(text)) {
    const next = line + char;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line.trim());
      line = char === " " ? "" : char;
      if (lines.length === maxLines) break;
    } else {
      line = next;
    }
  }
  if (lines.length < maxLines && line.trim()) lines.push(line.trim());
  return lines.slice(0, maxLines);
}

export async function downloadFinalStandingsImage({
  standings,
  countedQuestions,
  summaries,
}: FinalStandingsExportOptions): Promise<void> {
  if (standings.length === 0) return;

  // 폰트가 붙기 전에 measureText 를 하면 대체 폰트 폭으로 줄바꿈이 어긋난다.
  try {
    await Promise.all([
      document.fonts.load(`800 16px ${FONT_FAMILY}`),
      document.fonts.load(`900 30px ${FONT_FAMILY}`),
      document.fonts.load(`700 23px ${FONT_FAMILY}`),
      document.fonts.load(`900 84px ${FONT_FAMILY}`),
    ]);
    await document.fonts.ready;
  } catch {
    /* 폰트를 못 받아오면 시스템 폰트로 그린다 */
  }

  const WIDTH = 1360;
  const PAD_X = 56;
  const CONTENT_W = WIDTH - PAD_X * 2;

  const measureCanvas = document.createElement("canvas");
  const mCtx = measureCanvas.getContext("2d");
  if (!mCtx) throw new Error("Canvas context unavailable");

  const groups: PodiumGroup[] = ([1, 2, 3] as const).map((place) => ({
    place,
    members: standings.filter((s) => s.rank === place),
  }));

  // ---------- 1. 순위표 카드(2열) 높이 계산 ----------
  const CARD_GAP_X = 18;
  const CARD_GAP_Y = 16;
  const CARD_W = (CONTENT_W - CARD_GAP_X) / 2;
  const CARD_PAD = 24;
  const RANK_BOX = 44;
  const RANK_NAME_GAP = 14;
  const MEDAL_FONT = `800 21px ${FONT_FAMILY}`;
  const MEDAL_DOT_R = 9;
  const MEDAL_DOT_TEXT_GAP = 8;
  const MEDAL_ITEM_GAP = 20;
  const SUMMARY_GAP_TOP = 12;
  const SUMMARY_LINE_H = 33;

  const cards = standings.map((member) => {
    const summaryText = (summaries?.[member.name] || "").trim();
    let summaryLines: string[] = [];
    if (summaryText) {
      mCtx.font = `700 23px ${FONT_FAMILY}`;
      summaryLines = wrapText(mCtx, summaryText, CARD_W - CARD_PAD * 2, 2);
    }
    const height =
      CARD_PAD * 2 +
      RANK_BOX +
      (summaryLines.length > 0
        ? SUMMARY_GAP_TOP + summaryLines.length * SUMMARY_LINE_H
        : 0);
    return { member, summaryLines, height };
  });

  // 좌 → 우 순서로 채운다: 1위 김민재(좌) · 1위 원지영(우) · 3위 임굉건(좌) …
  const gridRows: { left?: (typeof cards)[number]; right?: (typeof cards)[number] }[] =
    [];
  for (let i = 0; i < cards.length; i += 2) {
    gridRows.push({ left: cards[i], right: cards[i + 1] });
  }

  // ---------- 2. 단상 칼럼 높이 계산 ----------
  const COL_GAP = 24;
  const COL_W = (CONTENT_W - COL_GAP * 2) / 3;
  const colX = [PAD_X, PAD_X + COL_W + COL_GAP, PAD_X + (COL_W + COL_GAP) * 2];
  const COLUMN_GAP_TO_BLOCK = 22;
  const TIE_BADGE_H = 32;
  const TIE_BADGE_GAP = 10;
  const POINTS_GAP = 12;
  const POINTS_H = 34;

  const columns = groups.map((group, i) => {
    const names = group.members.map((m) => m.name);
    const tied = group.members.length > 1;
    const nameFontSize = tied
      ? names.length >= 3
        ? 26
        : 30
      : group.place === 1
      ? 38
      : 33;
    const lineH = Math.round(nameFontSize * 1.3);

    // 이름이 칸을 넘으면 글자를 줄여 한 줄에 맞춘다
    let fittedNameSize = nameFontSize;
    mCtx.font = `900 ${nameFontSize}px ${FONT_FAMILY}`;
    for (const name of names) {
      const w = mCtx.measureText(name).width;
      if (w > COL_W - 16) {
        fittedNameSize = Math.max(16, Math.floor((nameFontSize * (COL_W - 16)) / w));
        mCtx.font = `900 ${fittedNameSize}px ${FONT_FAMILY}`;
      }
    }

    const nameBlockH = Math.max(names.length, 1) * lineH;
    const contentH = names.length
      ? (tied ? TIE_BADGE_H + TIE_BADGE_GAP : 0) + nameBlockH + POINTS_GAP + POINTS_H
      : 34 + 30; // 공석(—) + '공석 · 공동 1위 2명' 캡션

    return {
      group,
      x: colX[i],
      names,
      tied,
      nameFontSize: fittedNameSize,
      lineH,
      contentH,
      blockH: PLACE_STYLE[group.place].blockH,
    };
  });

  // ---------- 3. 세로 배치 계산 ----------
  const HEADER_H = 300;
  const PODIUM_TOP = HEADER_H + 26;
  const maxStackH = Math.max(
    ...columns.map((c) => c.contentH + COLUMN_GAP_TO_BLOCK + c.blockH)
  );
  const PODIUM_BASELINE = PODIUM_TOP + maxStackH; // 단상 블록 바닥
  const LEADERBOARD_TOP = PODIUM_BASELINE + 58;
  const LEADERBOARD_HEADER_H = 56;
  const ROWS_TOP = LEADERBOARD_TOP + LEADERBOARD_HEADER_H;

  const gridRowsTotal =
    gridRows.reduce(
      (sum, row) => sum + Math.max(row.left?.height ?? 0, row.right?.height ?? 0),
      0
    ) + CARD_GAP_Y * Math.max(gridRows.length - 1, 0);
  const FOOTER_TOP = ROWS_TOP + gridRowsTotal + 44;
  const HEIGHT = FOOTER_TOP + 112;

  // iOS 사파리 캔버스 면적 한계(약 16.7M px) 아래로 안전하게 맞춘다
  const MAX_CANVAS_PIXELS = 12_000_000;
  const scale = Math.max(
    1,
    Math.min(2, Math.sqrt(MAX_CANVAS_PIXELS / (WIDTH * HEIGHT)))
  );

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(WIDTH * scale);
  canvas.height = Math.round(HEIGHT * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");
  ctx.scale(scale, scale);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  // ---------- 4. 다크 옵시디언 배경 ----------
  const bg = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  bg.addColorStop(0, COLORS.surfaceTop);
  bg.addColorStop(0.18, COLORS.surface);
  bg.addColorStop(1, COLORS.baseDeep);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.strokeStyle = "rgba(255,255,255,0.028)";
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= WIDTH; gx += 40) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, HEIGHT);
    ctx.stroke();
  }
  for (let gy = 0; gy <= HEIGHT; gy += 40) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(WIDTH, gy);
    ctx.stroke();
  }

  // 골드 스포트라이트
  const spotlight = ctx.createRadialGradient(WIDTH / 2, -90, 40, WIDTH / 2, -90, 760);
  spotlight.addColorStop(0, "rgba(255,214,0,0.22)");
  spotlight.addColorStop(1, "rgba(255,214,0,0)");
  ctx.fillStyle = spotlight;
  ctx.fillRect(0, 0, WIDTH, 760);

  const cyanGlow = ctx.createRadialGradient(
    WIDTH - 80,
    HEIGHT - 60,
    20,
    WIDTH - 80,
    HEIGHT - 60,
    460
  );
  cyanGlow.addColorStop(0, "rgba(30,200,255,0.14)");
  cyanGlow.addColorStop(1, "rgba(30,200,255,0)");
  ctx.fillStyle = cyanGlow;
  ctx.fillRect(0, HEIGHT - 720, WIDTH, 720);

  // 상단 골드 스트립
  const strip = ctx.createLinearGradient(0, 0, WIDTH, 0);
  strip.addColorStop(0, COLORS.gold);
  strip.addColorStop(0.5, "#F59E0B");
  strip.addColorStop(1, COLORS.cyan);
  ctx.fillStyle = strip;
  ctx.fillRect(0, 0, WIDTH, 10);

  // ---------- 5. 헤더 ----------
  ctx.font = `800 18px ${FONT_FAMILY}`;
  const badgeText = "2026 SPLASH · GRAND FINALE";
  const badgeW = Math.ceil(ctx.measureText(badgeText).width) + 44;
  fillRoundRect(ctx, PAD_X, 58, badgeW, 44, 22, "rgba(255,214,0,0.12)");
  strokeRoundRect(ctx, PAD_X, 58, badgeW, 44, 22, "rgba(255,214,0,0.45)", 1.5);
  ctx.fillStyle = COLORS.goldSoft;
  ctx.fillText(badgeText, PAD_X + 22, 86);

  ctx.fillStyle = COLORS.text;
  ctx.font = `900 84px ${FONT_FAMILY}`;
  ctx.fillText("종합 메달 순위", PAD_X, 198);

  ctx.font = `700 23px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.fillText(
    `Q1–Q${countedQuestions} 종합 집계  ·  금 3점  ·  은 2점  ·  동 1점`,
    PAD_X,
    242
  );

  // 오른쪽 이벤트 정보
  ctx.textAlign = "right";
  ctx.font = `800 21px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.cyan;
  ctx.fillText(PARTY_EVENT.venueName, WIDTH - PAD_X, 86);
  ctx.font = `700 18px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.textFaint;
  ctx.fillText(
    `${PARTY_EVENT.year}.${String(PARTY_EVENT.month).padStart(2, "0")}.${String(
      PARTY_EVENT.day
    ).padStart(2, "0")}`,
    WIDTH - PAD_X,
    114
  );
  ctx.textAlign = "left";

  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD_X, 272);
  ctx.lineTo(WIDTH - PAD_X, 272);
  ctx.stroke();

  // ---------- 6. 단상 ----------
  const firstPlaceCount = groups[0].members.length;
  for (const column of columns) {
    const { group, x, names, tied, nameFontSize, lineH, contentH, blockH } = column;
    const place = group.place;
    const style = PLACE_STYLE[place];
    const blockTop = PODIUM_BASELINE - blockH;

    // 단상 블록
    const blockGrad = ctx.createLinearGradient(x, blockTop, x, PODIUM_BASELINE);
    blockGrad.addColorStop(0, style.gradient[0]);
    blockGrad.addColorStop(0.55, style.gradient[1]);
    blockGrad.addColorStop(1, style.gradient[2]);
    ctx.save();
    ctx.shadowColor = `${style.accent}55`;
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 10;
    fillRoundRect(ctx, x, blockTop, COL_W, style.blockH, 18, blockGrad);
    ctx.restore();

    // 유리 하이라이트
    const gloss = ctx.createLinearGradient(x, blockTop, x, blockTop + style.blockH * 0.6);
    gloss.addColorStop(0, "rgba(255,255,255,0.34)");
    gloss.addColorStop(1, "rgba(255,255,255,0)");
    ctx.save();
    roundRect(ctx, x, blockTop, COL_W, style.blockH, 18);
    ctx.clip();
    ctx.fillStyle = gloss;
    ctx.fillRect(x, blockTop, COL_W, style.blockH * 0.6);
    ctx.restore();
    strokeRoundRect(ctx, x, blockTop, COL_W, style.blockH, 18, "rgba(255,255,255,0.3)", 1.5);

    ctx.textAlign = "center";
    ctx.font = `900 62px ${FONT_FAMILY}`;
    ctx.fillStyle = "rgba(11,11,14,0.78)";
    ctx.fillText(String(place), x + COL_W / 2, blockTop + style.blockH / 2 + 16);
    ctx.font = `900 16px ${FONT_FAMILY}`;
    ctx.fillStyle = "rgba(11,11,14,0.55)";
    ctx.fillText(PLACE_LABEL[place], x + COL_W / 2, blockTop + style.blockH / 2 + 42);
    ctx.textAlign = "left";

    // 블록 위 내용(공동 배지 → 이름 → 점수)을 위에서 아래로 그린다
    const centerX = x + COL_W / 2;
    let cursor = blockTop - COLUMN_GAP_TO_BLOCK - contentH;

    // 공동 순위 배지 (예: 1위 김민재·원지영 → 공동 1위 · 2명, 2위 단상은 공석)
    if (tied) {
      const tieText = `공동 ${place}위 · ${group.members.length}명`;
      ctx.font = `800 17px ${FONT_FAMILY}`;
      const tieW = Math.ceil(ctx.measureText(tieText).width) + 30;
      fillRoundRect(ctx, centerX - tieW / 2, cursor, tieW, TIE_BADGE_H, 16, `${style.accent}22`);
      strokeRoundRect(
        ctx,
        centerX - tieW / 2,
        cursor,
        tieW,
        TIE_BADGE_H,
        16,
        `${style.accent}66`,
        1.4
      );
      ctx.fillStyle = style.accent;
      ctx.textAlign = "center";
      ctx.fillText(tieText, centerX, cursor + 22);
      ctx.textAlign = "left";
      cursor += TIE_BADGE_H + TIE_BADGE_GAP;
    }

    // 이름 (공석이면 —) — 공동 1위가 둘이면 2위 단상은 비워 둔다
    ctx.textAlign = "center";
    if (names.length > 0) {
      ctx.font = `900 ${nameFontSize}px ${FONT_FAMILY}`;
      ctx.fillStyle = COLORS.text;
      for (const name of names) {
        ctx.fillText(name, centerX, cursor + Math.round(nameFontSize * 0.92));
        cursor += lineH;
      }
    } else {
      ctx.font = `900 44px ${FONT_FAMILY}`;
      ctx.fillStyle = "#A1A1AA";
      ctx.fillText("—", centerX, cursor + 32);
      ctx.font = `800 16px ${FONT_FAMILY}`;
      ctx.fillStyle = "#71717A";
      ctx.fillText(
        place === 2 ? `공석 · 공동 1위 ${firstPlaceCount}명` : "공석",
        centerX,
        cursor + 58
      );
      cursor += 64;
    }
    ctx.textAlign = "left";

    // 점수 — 공동 순위는 같은 점수라 대표값 하나만 보여 준다
    const lead = group.members[0];
    if (lead) {
      ctx.font = `900 34px ${FONT_FAMILY}`;
      ctx.fillStyle = style.accent;
      ctx.textAlign = "center";
      ctx.fillText(`${lead.points}점`, centerX, cursor + POINTS_GAP + 26);
      ctx.textAlign = "left";
    }
  }

  // 단상 바닥 라인
  ctx.strokeStyle = "rgba(255,255,255,0.1)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD_X, PODIUM_BASELINE + 2);
  ctx.lineTo(WIDTH - PAD_X, PODIUM_BASELINE + 2);
  ctx.stroke();

  // ---------- 7. 전체 메달 순위표 (2열 카드) ----------
  ctx.font = `900 24px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.textSoft;
  ctx.fillText("전체 메달 순위표", PAD_X, LEADERBOARD_TOP + 26);

  ctx.textAlign = "right";
  ctx.font = `700 19px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.textFaint;
  ctx.fillText(`수상 멤버 ${standings.length}명`, WIDTH - PAD_X, LEADERBOARD_TOP + 26);
  ctx.textAlign = "left";

  let rowY = ROWS_TOP;
  for (const gridRow of gridRows) {
    const rowH = Math.max(gridRow.left?.height ?? 0, gridRow.right?.height ?? 0);

    gridRow.left && drawCard(ctx, gridRow.left, PAD_X, rowY, CARD_W, rowH);
    gridRow.right &&
      drawCard(ctx, gridRow.right, PAD_X + CARD_W + CARD_GAP_X, rowY, CARD_W, rowH);

    rowY += rowH + CARD_GAP_Y;
  }

  // ---------- 8. 푸터 ----------
  ctx.strokeStyle = "rgba(255,255,255,0.09)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD_X, FOOTER_TOP);
  ctx.lineTo(WIDTH - PAD_X, FOOTER_TOP);
  ctx.stroke();

  ctx.font = `800 19px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.textFaint;
  ctx.fillText("2026 SPLASH · 수영모임 송년회 어워즈", PAD_X, FOOTER_TOP + 48);

  ctx.textAlign = "right";
  ctx.fillStyle = COLORS.cyan;
  ctx.fillText(
    `${PARTY_EVENT.year}.${String(PARTY_EVENT.month).padStart(2, "0")}.${String(
      PARTY_EVENT.day
    ).padStart(2, "0")} ${PARTY_EVENT.venueName}`,
    WIDTH - PAD_X,
    FOOTER_TOP + 48
  );
  ctx.textAlign = "left";

  // ---------- 9. PNG 저장 ----------
  const blob = await canvasToPngBlob(canvas);
  savePngBlob(blob, "2026-splash-final-standings.png");
}

/** 순위표 카드 한 장 — 순위 배지 · 이름 · 메달 개수 · 총점 · 한 줄 총평(칩 박스 없이). */
function drawCard(
  ctx: CanvasRenderingContext2D,
  card: { member: OverallStanding; summaryLines: string[] },
  x: number,
  y: number,
  w: number,
  h: number
) {
  const { member, summaryLines } = card;
  const isTop1 = member.rank === 1;
  const isTop2 = member.rank === 2;
  const isTop3 = member.rank === 3;

  const cardFill = isTop1
    ? "rgba(255,214,0,0.075)"
    : isTop2
    ? "rgba(255,255,255,0.05)"
    : isTop3
    ? "rgba(251,146,60,0.06)"
    : "rgba(255,255,255,0.025)";
  const cardStroke = isTop1
    ? "rgba(255,214,0,0.3)"
    : isTop2
    ? "rgba(255,255,255,0.14)"
    : isTop3
    ? "rgba(251,146,60,0.22)"
    : "rgba(255,255,255,0.06)";

  fillRoundRect(ctx, x, y, w, h, 20, cardFill);
  strokeRoundRect(ctx, x, y, w, h, 20, cardStroke, 1.5);

  const CARD_PAD = 24;
  const RANK_BOX = 44;

  // 순위 배지 — 공동 1위는 두 카드 모두 `1` + 골드
  const badgeX = x + CARD_PAD;
  const badgeY = y + CARD_PAD;
  const badgeFill = isTop1
    ? COLORS.gold
    : isTop2
    ? COLORS.silver
    : isTop3
    ? COLORS.bronze
    : "rgba(255,255,255,0.06)";
  fillRoundRect(ctx, badgeX, badgeY, RANK_BOX, RANK_BOX, 13, badgeFill);
  ctx.font = `900 23px ${FONT_FAMILY}`;
  ctx.fillStyle = isTop1 || isTop2 || isTop3 ? "rgba(11,11,14,0.85)" : COLORS.textDim;
  ctx.textAlign = "center";
  ctx.fillText(String(member.rank), badgeX + RANK_BOX / 2, badgeY + 30);
  ctx.textAlign = "left";

  // 멤버 고유 색 점 + 이름
  const nameX = badgeX + RANK_BOX + 14;
  const nameBaseline = badgeY + 30;
  ctx.beginPath();
  ctx.arc(nameX + 5, nameBaseline - 9, 5, 0, Math.PI * 2);
  ctx.fillStyle = memberAccent(member.card_theme);
  ctx.fill();

  ctx.font = `900 ${isTop1 ? 30 : 28}px ${FONT_FAMILY}`;
  ctx.fillStyle = isTop1 ? COLORS.text : "#F4F4F5";
  ctx.fillText(member.name, nameX + 18, nameBaseline);

  // 오른쪽: 총점
  const rightX = x + w - CARD_PAD;
  const pointsText = `${member.points}점`;
  ctx.font = `900 30px ${FONT_FAMILY}`;
  const pointsW = ctx.measureText(pointsText).width;
  ctx.textAlign = "right";
  ctx.fillStyle = isTop1 ? COLORS.gold : COLORS.text;
  ctx.fillText(pointsText, rightX, nameBaseline);

  // 메달 개수 (총점 왼쪽)
  ctx.font = `800 21px ${FONT_FAMILY}`;
  const medalStats = ([1, 2, 3] as const).map((medal) => ({
    medal,
    count: medal === 1 ? member.gold : medal === 2 ? member.silver : member.bronze,
  }));
  const medalItemW = medalStats.map(
    (s) => 9 + 8 + Math.ceil(ctx.measureText(String(s.count)).width)
  );
  const medalTotalW =
    medalItemW.reduce((a, b) => a + b, 0) + 20 * (medalStats.length - 1);
  let medalX = rightX - pointsW - 20 - medalTotalW;
  for (let m = 0; m < medalStats.length; m++) {
    const s = medalStats[m];
    drawMedalDot(ctx, medalX + 9, nameBaseline - 8, 9, s.medal);
    ctx.fillStyle = s.count > 0 ? COLORS.textSoft : COLORS.textFaint;
    ctx.textAlign = "left";
    ctx.fillText(String(s.count), medalX + 9 + 8, nameBaseline);
    medalX += medalItemW[m] + 20;
  }
  ctx.textAlign = "left";

  // 한 줄 총평 — 칩 박스 없이 시원하게 (최대 2줄)
  if (summaryLines.length > 0) {
    const summaryTop = y + CARD_PAD + RANK_BOX + 12;
    ctx.font = `700 23px ${FONT_FAMILY}`;
    ctx.fillStyle = COLORS.textSoft;
    summaryLines.forEach((line, idx) => {
      ctx.fillText(line, x + CARD_PAD, summaryTop + 33 * idx + 24);
    });
  }
}

function memberAccent(themeIndex: number): string {
  const accents = [
    "#1EC8FF",
    "#FF2E93",
    "#00E5FF",
    "#C084FC",
    "#FFD600",
    "#A3E635",
    "#F472B6",
    "#38BDF8",
  ];
  const idx = ((themeIndex % accents.length) + accents.length) % accents.length;
  return accents[idx];
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
        return;
      }
      // 메모리가 빠듯해 toBlob 이 비어 돌아오면 dataURL 경로로 한 번 더 시도한다
      try {
        const dataUrl = canvas.toDataURL("image/png");
        const base64 = dataUrl.split(",")[1] ?? "";
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        resolve(new Blob([bytes], { type: "image/png" }));
      } catch (err) {
        reject(err instanceof Error ? err : new Error("이미지 생성 실패"));
      }
    }, "image/png");
  });
}

/**
 * 안드로이드 WebAPK(설치 앱)에서도 다운로드가 열리도록,
 * download 속성을 지원하면 <a download>, 아니면 새 탭으로 PNG 를 연다.
 */
function savePngBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const supportsDownload = "download" in document.createElement("a");

  link.href = url;
  if (supportsDownload) {
    link.download = filename;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return;
  }

  link.target = "_blank";
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
