import { PARTY_EVENT } from "@/lib/constants";
import type { OverallStanding } from "@/lib/overallStandings";

/**
 * 종합 메달 순위 PNG 저장.
 *
 * 화면 DOM을 html2canvas 로 긁지 않고 롤링페이퍼 저장(`rollingPaperExport.ts`)과 같은 방식으로
 * 캔버스에 직접 다시 그린다. 그래야 Framer Motion 의 등장 애니메이션 중간 상태(투명도 0),
 * 투명 배경, 세로 스크롤 잘림이 이미지에 찍히지 않고 항상 같은 결과가 나온다.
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
  1: { gradient: ["#FFE875", "#FFD600", "#F59E0B"], accent: "#FFD600", blockH: 204 },
  2: { gradient: ["#E4ECFF", "#B9C8E4", "#7487AD"], accent: "#CBD5E1", blockH: 152 },
  3: { gradient: ["#FDBA74", "#EA8C44", "#9A4E1A"], accent: "#FB923C", blockH: 116 },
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

function drawPodiumCoin(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  place: 1 | 2 | 3
) {
  const style = PLACE_STYLE[place];
  const grad = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  grad.addColorStop(0, style.gradient[0]);
  grad.addColorStop(0.6, style.gradient[1]);
  grad.addColorStop(1, style.gradient[2]);

  ctx.save();
  ctx.shadowColor = `${style.accent}66`;
  ctx.shadowBlur = 26;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,255,255,0.42)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "rgba(11,11,14,0.82)";
  ctx.font = `900 ${Math.round(r * 0.98)}px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(place), cx, cy + 1);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

interface PodiumGroup {
  place: 1 | 2 | 3;
  members: OverallStanding[];
}

export interface FinalStandingsExportOptions {
  standings: OverallStanding[];
  countedQuestions: number;
  /** 이름 → 한 줄 총평 (없으면 총평 박스를 그리지 않는다) */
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
      document.fonts.load(`900 84px ${FONT_FAMILY}`),
    ]);
    await document.fonts.ready;
  } catch {
    /* 폰트를 못 받아오면 시스템 폰트로 그린다 */
  }

  const WIDTH = 1080;
  const PAD_X = 64;
  const CONTENT_W = WIDTH - PAD_X * 2;

  const measureCanvas = document.createElement("canvas");
  const mCtx = measureCanvas.getContext("2d");
  if (!mCtx) throw new Error("Canvas context unavailable");

  const groups: PodiumGroup[] = ([1, 2, 3] as const).map((place) => ({
    place,
    members: standings.filter((s) => s.rank === place),
  }));

  // ---------- 1. 전체 메달 순위표 행별 높이 계산 ----------
  const ROW_PAD_X = 22;
  const ROW_PAD_Y = 18;
  const RANK_BOX = 46;
  const RANK_NAME_GAP = 16;
  const CHIP_H = 30;
  const CHIP_GAP = 8;
  const CHIP_ROW_GAP = 10;
  const SUMMARY_GAP_TOP = 10;
  const SUMMARY_PAD_X = 16;
  const SUMMARY_PAD_Y = 12;
  const SUMMARY_LINE_H = 23;
  const SUMMARY_ICON_W = 18;

  mCtx.font = `800 16px ${FONT_FAMILY}`;

  const rows = standings.map((member) => {
    const chips = member.details.map((d) => ({
      medal: d.medal,
      label: `Q${d.questionNumber}`,
      width:
        14 + Math.ceil(mCtx.measureText(`Q${d.questionNumber}`).width) + 12 + 11 + 14,
    }));

    const chipLines: (typeof chips)[] = [];
    let line: typeof chips = [];
    let lineW = 0;
    const chipMaxW = CONTENT_W - ROW_PAD_X * 2;
    for (const chip of chips) {
      const next = lineW === 0 ? chip.width : lineW + CHIP_GAP + chip.width;
      if (next > chipMaxW && line.length > 0) {
        chipLines.push(line);
        line = [chip];
        lineW = chip.width;
      } else {
        line.push(chip);
        lineW = next;
      }
    }
    if (line.length > 0) chipLines.push(line);

    const chipsH =
      chipLines.length > 0
        ? 12 + chipLines.length * CHIP_H + (chipLines.length - 1) * CHIP_ROW_GAP
        : 0;

    // 한 줄 총평: 카드 폭에 맞춰 최대 2줄까지만 (화면과 같은 규칙)
    const summaryText = (summaries?.[member.name] || "").trim();
    let summaryLines: string[] = [];
    if (summaryText) {
      mCtx.font = `700 17px ${FONT_FAMILY}`;
      summaryLines = wrapText(
        mCtx,
        summaryText,
        CONTENT_W - ROW_PAD_X * 2 - SUMMARY_PAD_X * 2 - SUMMARY_ICON_W,
        2
      );
    }
    const summaryH =
      summaryLines.length > 0
        ? SUMMARY_GAP_TOP +
          SUMMARY_PAD_Y * 2 +
          summaryLines.length * SUMMARY_LINE_H
        : 0;

    return {
      member,
      chipLines,
      chipsH,
      summaryLines,
      height: ROW_PAD_Y * 2 + RANK_BOX + chipsH + summaryH,
    };
  });

  const ROW_GAP = 10;
  const LEADERBOARD_HEADER_H = 58;

  // ---------- 2. 단상 칼럼 높이 계산 ----------
  const COL_GAP = 24;
  const COL_W = (CONTENT_W - COL_GAP * 2) / 3;
  const colX = [PAD_X, PAD_X + COL_W + COL_GAP, PAD_X + (COL_W + COL_GAP) * 2];
  const COIN_R = 30;
  const COLUMN_GAP_TO_BLOCK = 24;

  const columns = groups.map((group, i) => {
    const names = group.members.map((m) => m.name);
    const tied = group.members.length > 1;
    const nameFontSize = tied
      ? names.length >= 3
        ? 24
        : 28
      : group.place === 1
      ? 36
      : 31;
    const lineH = Math.round(nameFontSize * 1.3);

    // 이름이 칸을 넘으면 글자를 줄여 한 줄에 맞춘다
    let fittedNameSize = nameFontSize;
    mCtx.font = `900 ${nameFontSize}px ${FONT_FAMILY}`;
    for (const name of names) {
      const w = mCtx.measureText(name).width;
      if (w > COL_W - 16) {
        fittedNameSize = Math.max(
          16,
          Math.floor((nameFontSize * (COL_W - 16)) / w)
        );
        mCtx.font = `900 ${fittedNameSize}px ${FONT_FAMILY}`;
      }
    }

    const nameBlockH = Math.max(names.length, 1) * lineH;
    const contentH =
      COIN_R * 2 +
      10 +
      (tied ? 44 : 0) +
      nameBlockH +
      (names.length > 0 ? 46 + (tied ? 0 : 30) : 0);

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
  const HEADER_H = 306;
  const PODIUM_TOP = HEADER_H + 26;
  const maxStackH = Math.max(
    ...columns.map((c) => c.contentH + COLUMN_GAP_TO_BLOCK + c.blockH)
  );
  const PODIUM_BASELINE = PODIUM_TOP + maxStackH; // 단상 블록 바닥
  const LEADERBOARD_TOP = PODIUM_BASELINE + 62;
  const ROWS_TOP = LEADERBOARD_TOP + LEADERBOARD_HEADER_H;

  const rowsTotal =
    rows.reduce((sum, r) => sum + r.height, 0) + ROW_GAP * Math.max(rows.length - 1, 0);
  const FOOTER_TOP = ROWS_TOP + rowsTotal + 44;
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

  // ---------- 3. 다크 옵시디언 배경 ----------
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
  const spotlight = ctx.createRadialGradient(
    WIDTH / 2,
    -90,
    40,
    WIDTH / 2,
    -90,
    680
  );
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

  // ---------- 4. 헤더 ----------
  ctx.font = `800 18px ${FONT_FAMILY}`;
  const badgeText = "2026 SPLASH · GRAND FINALE";
  const badgeW = Math.ceil(ctx.measureText(badgeText).width) + 44;
  fillRoundRect(ctx, PAD_X, 58, badgeW, 44, 22, "rgba(255,214,0,0.12)");
  strokeRoundRect(ctx, PAD_X, 58, badgeW, 44, 22, "rgba(255,214,0,0.45)", 1.5);
  ctx.fillStyle = COLORS.goldSoft;
  ctx.fillText(badgeText, PAD_X + 22, 86);

  ctx.fillStyle = COLORS.text;
  ctx.font = `900 80px ${FONT_FAMILY}`;
  ctx.fillText("종합 메달 순위", PAD_X, 196);

  ctx.font = `700 23px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.fillText(
    `Q1–Q${countedQuestions} 종합 집계  ·  금 3점  ·  은 2점  ·  동 1점`,
    PAD_X,
    240
  );

  // 오른쪽 이벤트 정보
  ctx.textAlign = "right";
  ctx.font = `800 20px ${FONT_FAMILY}`;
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
  ctx.moveTo(PAD_X, 270);
  ctx.lineTo(WIDTH - PAD_X, 270);
  ctx.stroke();

  // ---------- 5. 단상 ----------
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
    ctx.font = `900 66px ${FONT_FAMILY}`;
    ctx.fillStyle = "rgba(11,11,14,0.78)";
    ctx.fillText(String(place), x + COL_W / 2, blockTop + style.blockH / 2 + 18);
    ctx.font = `900 17px ${FONT_FAMILY}`;
    ctx.fillStyle = "rgba(11,11,14,0.55)";
    ctx.fillText(PLACE_LABEL[place], x + COL_W / 2, blockTop + style.blockH / 2 + 46);
    ctx.textAlign = "left";

    // 블록 위 내용(코인 → 공동 배지 → 이름 → 점수 → 메달)을 위에서 아래로 그린다
    const centerX = x + COL_W / 2;
    let cursor = blockTop - COLUMN_GAP_TO_BLOCK - contentH;

    const single = group.members[0];

    // 코인
    drawPodiumCoin(ctx, centerX, cursor + COIN_R, COIN_R, place);
    cursor += COIN_R * 2 + 10;

    // 공동 순위 배지
    if (tied) {
      const tieText = `공동 ${place}위 · ${group.members.length}명`;
      ctx.font = `800 16px ${FONT_FAMILY}`;
      const tieW = Math.ceil(ctx.measureText(tieText).width) + 26;
      fillRoundRect(ctx, centerX - tieW / 2, cursor, tieW, 30, 15, `${style.accent}22`);
      strokeRoundRect(
        ctx,
        centerX - tieW / 2,
        cursor,
        tieW,
        30,
        15,
        `${style.accent}66`,
        1.2
      );
      ctx.fillStyle = style.accent;
      ctx.textAlign = "center";
      ctx.fillText(tieText, centerX, cursor + 20);
      ctx.textAlign = "left";
      cursor += 30 + 14;
    }

    // 이름
    ctx.font = `900 ${nameFontSize}px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.fillStyle = names.length > 0 ? COLORS.text : COLORS.textFaint;
    const nameLines = names.length > 0 ? names : ["—"];
    for (const name of nameLines) {
      ctx.fillText(name, centerX, cursor + Math.round(nameFontSize * 0.94));
      cursor += lineH;
    }
    ctx.textAlign = "left";

    if (single) {
      // 점수
      cursor += 2;
      ctx.font = `900 32px ${FONT_FAMILY}`;
      ctx.fillStyle = style.accent;
      ctx.textAlign = "center";
      ctx.fillText(`${single.points}점`, centerX, cursor + 30);
      ctx.textAlign = "left";
      cursor += 44;

      // 메달 개수(공동일 때는 이름만 보여 점수와 겹치지 않게 한다)
      if (!tied) {
        const stats = ([1, 2, 3] as const).map((medal) => ({
          medal,
          count:
            medal === 1 ? single.gold : medal === 2 ? single.silver : single.bronze,
        }));
        ctx.font = `800 18px ${FONT_FAMILY}`;
        const parts = stats.map((s) => ({
          ...s,
          textW: Math.ceil(ctx.measureText(String(s.count)).width),
        }));
        const totalW =
          parts.reduce((sum, p) => sum + 18 + 7 + p.textW, 0) +
          (parts.length - 1) * 16;
        let dotX = centerX - totalW / 2 + 9;
        for (const p of parts) {
          drawMedalDot(ctx, dotX, cursor + 9, 9, p.medal);
          ctx.fillStyle = COLORS.textDim;
          ctx.textAlign = "left";
          ctx.fillText(String(p.count), dotX + 9 + 7, cursor + 16);
          dotX += 18 + 7 + p.textW + 16;
        }
        ctx.textAlign = "left";
      }
    }
  }

  // 단상 바닥 라인
  ctx.strokeStyle = "rgba(255,255,255,0.1)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD_X, PODIUM_BASELINE + 2);
  ctx.lineTo(WIDTH - PAD_X, PODIUM_BASELINE + 2);
  ctx.stroke();

  // ---------- 6. 전체 메달 순위표 ----------
  ctx.font = `900 22px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.textSoft;
  ctx.fillText("전체 메달 순위표", PAD_X, LEADERBOARD_TOP + 26);

  ctx.textAlign = "right";
  ctx.font = `700 19px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.textFaint;
  ctx.fillText(`수상 멤버 ${standings.length}명`, WIDTH - PAD_X, LEADERBOARD_TOP + 26);
  ctx.textAlign = "left";

  let rowY = ROWS_TOP;
  for (const row of rows) {
    const member = row.member;
    const isTop1 = member.rank === 1;
    const isTop2 = member.rank === 2;
    const isTop3 = member.rank === 3;

    const rowFill = isTop1
      ? "rgba(255,214,0,0.075)"
      : isTop2
      ? "rgba(255,255,255,0.05)"
      : isTop3
      ? "rgba(251,146,60,0.06)"
      : "rgba(255,255,255,0.025)";
    const rowStroke = isTop1
      ? "rgba(255,214,0,0.3)"
      : isTop2
      ? "rgba(255,255,255,0.14)"
      : isTop3
      ? "rgba(251,146,60,0.22)"
      : "rgba(255,255,255,0.06)";

    fillRoundRect(ctx, PAD_X, rowY, CONTENT_W, row.height, 20, rowFill);
    strokeRoundRect(ctx, PAD_X, rowY, CONTENT_W, row.height, 20, rowStroke, 1.5);

    // 순위 배지
    const badgeX = PAD_X + ROW_PAD_X;
    const badgeY = rowY + ROW_PAD_Y;
    const badgeFill = isTop1
      ? COLORS.gold
      : isTop2
      ? COLORS.silver
      : isTop3
      ? COLORS.bronze
      : "rgba(255,255,255,0.06)";
    fillRoundRect(ctx, badgeX, badgeY, RANK_BOX, RANK_BOX, 14, badgeFill);
    ctx.font = `900 24px ${FONT_FAMILY}`;
    ctx.fillStyle =
      isTop1 || isTop2 || isTop3 ? "rgba(11,11,14,0.85)" : COLORS.textDim;
    ctx.textAlign = "center";
    ctx.fillText(String(member.rank), badgeX + RANK_BOX / 2, badgeY + 32);
    ctx.textAlign = "left";

    // 멤버 고유 색 점 + 이름
    const nameX = badgeX + RANK_BOX + RANK_NAME_GAP;
    const nameBaseline = badgeY + 32;
    ctx.beginPath();
    ctx.arc(nameX + 5, nameBaseline - 9, 5, 0, Math.PI * 2);
    ctx.fillStyle = memberAccent(member.card_theme);
    ctx.fill();

    ctx.font = `900 ${isTop1 ? 32 : 29}px ${FONT_FAMILY}`;
    ctx.fillStyle = isTop1 ? COLORS.text : "#F4F4F5";
    ctx.fillText(member.name, nameX + 18, nameBaseline);

    // 오른쪽: 점수
    const rightX = PAD_X + CONTENT_W - ROW_PAD_X;
    ctx.textAlign = "right";
    ctx.font = `900 ${isTop1 ? 34 : 30}px ${FONT_FAMILY}`;
    ctx.fillStyle = isTop1 ? COLORS.gold : COLORS.text;
    ctx.fillText(`${member.points}점`, rightX, nameBaseline);

    // 메달 개수 (점수 왼쪽)
    ctx.font = `800 21px ${FONT_FAMILY}`;
    const medalStats = ([1, 2, 3] as const).map((medal) => ({
      medal,
      count: medal === 1 ? member.gold : medal === 2 ? member.silver : member.bronze,
    }));
    const medalGroupW = medalStats.map(
      (s) => 9 + 8 + Math.ceil(ctx.measureText(String(s.count)).width)
    );
    const medalTotalW =
      medalGroupW.reduce((a, b) => a + b, 0) + 22 * (medalStats.length - 1);
    let medalX = rightX - 78 - medalTotalW; // 점수 폭 자리(78)를 비워 둔다
    for (let m = 0; m < medalStats.length; m++) {
      const s = medalStats[m];
      drawMedalDot(ctx, medalX + 9, nameBaseline - 8, 9, s.medal);
      ctx.fillStyle = s.count > 0 ? COLORS.textSoft : COLORS.textFaint;
      ctx.textAlign = "left";
      ctx.fillText(String(s.count), medalX + 9 + 8, nameBaseline);
      medalX += medalGroupW[m] + 22;
    }
    ctx.textAlign = "left";

    // 부문별 메달 칩
    let chipY = rowY + ROW_PAD_Y + RANK_BOX + 12;
    for (const line of row.chipLines) {
      let chipX = badgeX;
      for (const chip of line) {
        fillRoundRect(ctx, chipX, chipY, chip.width, CHIP_H, 15, "rgba(255,255,255,0.045)");
        strokeRoundRect(
          ctx,
          chipX,
          chipY,
          chip.width,
          CHIP_H,
          15,
          "rgba(255,255,255,0.08)",
          1
        );
        ctx.font = `800 16px ${FONT_FAMILY}`;
        ctx.fillStyle = COLORS.textSoft;
        ctx.fillText(chip.label, chipX + 14, chipY + 21);
        drawMedalDot(ctx, chipX + chip.width - 14 - 5.5, chipY + CHIP_H / 2, 5.5, chip.medal);
        chipX += chip.width + CHIP_GAP;
      }
      chipY += CHIP_H + CHIP_ROW_GAP;
    }

    // 한 줄 총평 박스
    if (row.summaryLines.length > 0) {
      const boxX = badgeX;
      const boxW = CONTENT_W - ROW_PAD_X * 2;
      const boxY = rowY + ROW_PAD_Y + RANK_BOX + row.chipsH;
      const boxH = SUMMARY_PAD_Y * 2 + row.summaryLines.length * SUMMARY_LINE_H;
      fillRoundRect(ctx, boxX, boxY, boxW, boxH, 14, "rgba(0,0,0,0.34)");
      strokeRoundRect(ctx, boxX, boxY, boxW, boxH, 14, "rgba(255,255,255,0.07)", 1);

      ctx.beginPath();
      ctx.arc(
        boxX + SUMMARY_PAD_X + 4,
        boxY + SUMMARY_PAD_Y + SUMMARY_LINE_H / 2,
        4,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = memberAccent(member.card_theme);
      ctx.fill();

      ctx.font = `700 17px ${FONT_FAMILY}`;
      ctx.fillStyle = COLORS.textSoft;
      row.summaryLines.forEach((line, idx) => {
        ctx.fillText(
          line,
          boxX + SUMMARY_PAD_X + SUMMARY_ICON_W,
          boxY + SUMMARY_PAD_Y + SUMMARY_LINE_H * idx + 17
        );
      });
    }

    rowY += row.height + ROW_GAP;
  }

  // ---------- 7. 푸터 ----------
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

  // ---------- 8. PNG 저장 ----------
  const blob = await canvasToPngBlob(canvas);
  savePngBlob(blob, "2026-splash-final-standings.png");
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
