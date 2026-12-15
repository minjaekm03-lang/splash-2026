import type { QuestionResult } from "@/lib/types";

/**
 * 종합 최종 순위 한 줄 총평.
 *
 * 문구는 코드에 기본값으로 들어 있고, 프로덕션 Supabase `posts`의 숨김 행
 * (`title = "__STANDINGS_SUMMARIES__"`)에 같은 구조의 JSON을 두면 그 값이 우선한다.
 * 새 투표 코멘트가 쌓이면 15분 감시 액션이 `summaries`와 `commentCountByMember`를
 * 갱신하므로, 코드를 다시 배포하지 않아도 총평이 바뀐다.
 */

export const STANDINGS_SUMMARIES_TITLE = "__STANDINGS_SUMMARIES__";

/** 13명 기본 총평 — DB 행이 없거나 특정 이름이 비어 있을 때 그대로 쓰인다. */
export const DEFAULT_STANDINGS_SUMMARIES: Record<string, string> = {
  김민재: "든든한 준비력·매끄러운 진행에 치이카와 닮은 댕댕이미까지",
  원지영: "매운맛 입담에 코레일 김재욱 비주얼, 분위기 메이커",
  임굉건: "아찔한 형광 수영복 하나로 전설 찍은 독보적 존재감",
  옹효석: "노란 머리 모델 비주얼에 조곤조곤 귀여운 막내미",
  진효준: "아침드라마 남주 비주얼에 은근 박력 있는 썸 장인",
  박성빈: "해맑은 만화 미소와 묵직한 드라이브로 든든한 맏형미",
  정찬슬: "빛의 속도 샤워 뒤에 숨은 은근 다정함의 소유자",
  송한솔: "강렬한 눈썹과 패셔너블함에 불굴의 노력파 파이터",
  신성찬: "해달·웨이드 닮은 긍정 에너지와 순둥 젠틀 매너",
  안형준: "물맛 보는 수질 판독기이자 외향 매력 넘치는 훈남",
  임장현: "주말에 남자만 만날 것 같은 미스터리함과 은근한 섬세함을 가진 닉",
  구병건: "애인 앞 장꾸 애교쟁이에 뒤에선 다정한 츤데레",
  김승주: "취업 꽃길 응원 한몸에 받는 모임의 밝은 비타민",
};

const SUMMARY_MAX = 120;

export interface StandingsSummaryMeta {
  /** 저장된 총평을 마지막으로 갱신할 때의 코멘트 총 개수 */
  commentCount: number;
  /** 이름별 코멘트 개수 (갱신 시점 스냅샷) */
  commentCountByMember: Record<string, number>;
  updatedAt: string;
  source: string;
  version: number;
}

export interface StandingsSummaryPayload {
  /** 화면에 그대로 쓰는 이름 → 한 줄 총평 */
  summaries: Record<string, string>;
  meta: {
    /** "db" | "default" — DB 행을 읽었는지 */
    source: string;
    updatedAt: string;
    /** 총평이 마지막으로 갱신된 시점의 코멘트 개수 */
    commentCount: number;
    /** 지금 votes 기준 코멘트 개수 */
    liveCommentCount: number;
    /** 지금 votes 기준 이름별 코멘트 개수 */
    liveCommentCountByMember: Record<string, number>;
    /** 저장 시점보다 코멘트가 늘거나 준 멤버 */
    changedMembers: string[];
    /** 새 코멘트가 있어 총평을 다시 쓰면 되는지 */
    needsRefresh: boolean;
  };
}

function cleanText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, SUMMARY_MAX);
}

function cleanCountMap(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  for (const [name, count] of Object.entries(value as Record<string, unknown>)) {
    const n = typeof count === "number" ? count : Number(count);
    if (!name || !Number.isFinite(n) || n < 0) continue;
    out[name.slice(0, 40)] = Math.floor(n);
  }
  return out;
}

/** posts.content(JSON 문자열)를 관대하게 읽는다. 깨진 값이면 빈 결과. */
export function parseStandingsSummaries(
  raw: string | null | undefined
): { summaries: Record<string, string>; meta: StandingsSummaryMeta | null } {
  if (!raw) return { summaries: {}, meta: null };
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { summaries: {}, meta: null };
    }
    // 저장 형태 두 가지를 모두 받는다: { summaries: {...} } 또는 이름→문구 평면 객체
    const source =
      parsed.summaries && typeof parsed.summaries === "object" && !Array.isArray(parsed.summaries)
        ? (parsed.summaries as Record<string, unknown>)
        : parsed;

    const summaries: Record<string, string> = {};
    for (const [name, text] of Object.entries(source)) {
      if (name.startsWith("_")) continue;
      const cleaned = cleanText(text);
      if (cleaned) summaries[name.slice(0, 40)] = cleaned;
    }

    const commentCountRaw =
      typeof parsed.commentCount === "number" ? parsed.commentCount : Number(parsed.commentCount);
    const versionRaw = typeof parsed.version === "number" ? parsed.version : Number(parsed.version);

    const meta: StandingsSummaryMeta = {
      commentCount: Number.isFinite(commentCountRaw) && commentCountRaw >= 0 ? Math.floor(commentCountRaw) : 0,
      commentCountByMember: cleanCountMap(parsed.commentCountByMember),
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt.slice(0, 40) : "",
      source: typeof parsed.source === "string" ? parsed.source.slice(0, 40) : "",
      version: Number.isFinite(versionRaw) && versionRaw > 0 ? Math.floor(versionRaw) : 1,
    };

    return { summaries, meta };
  } catch {
    return { summaries: {}, meta: null };
  }
}

/** 기본값 위에 DB에 저장된 문구를 덮어쓴다 (이름은 기본 명단 기준으로만 노출). */
export function resolveStandingsSummaries(
  stored: Record<string, string>
): Record<string, string> {
  const merged: Record<string, string> = { ...DEFAULT_STANDINGS_SUMMARIES };
  for (const [name, text] of Object.entries(stored || {})) {
    if (merged[name] && text) merged[name] = text;
  }
  return merged;
}

/** votes(코멘트) 개수를 결과에서 이름별로 센다. 자유 질문 코멘트는 이름이 없어 총계에만 들어간다. */
export function countCommentsByMember(results: QuestionResult[]): {
  total: number;
  byMember: Record<string, number>;
} {
  const byMember: Record<string, number> = {};
  let total = 0;

  for (const result of results) {
    if (result.question.question_type === "free") {
      const n = result.freeResponses.filter((text) => text.trim()).length;
      total += n;
      continue;
    }
    for (const ranking of result.rankings) {
      const n = ranking.reasons.filter((text) => text.trim()).length;
      if (n <= 0) continue;
      byMember[ranking.name] = (byMember[ranking.name] || 0) + n;
      total += n;
    }
  }

  return { total, byMember };
}

/** API 응답용 — 화면에 보낼 총평과, 새 코멘트가 생겼는지 판단할 메타. */
export function buildStandingsSummaryPayload(
  results: QuestionResult[],
  stored: { summaries: Record<string, string>; meta: StandingsSummaryMeta | null }
): StandingsSummaryPayload {
  const live = countCommentsByMember(results);
  const storedMap = stored.meta?.commentCountByMember || {};
  const names = new Set([...Object.keys(live.byMember), ...Object.keys(storedMap)]);
  const changedMembers: string[] = [];
  for (const name of names) {
    if ((live.byMember[name] || 0) !== (storedMap[name] || 0)) changedMembers.push(name);
  }

  return {
    summaries: resolveStandingsSummaries(stored.summaries),
    meta: {
      source: stored.meta ? stored.meta.source || "db" : "default",
      updatedAt: stored.meta?.updatedAt || "",
      commentCount: stored.meta?.commentCount ?? 0,
      liveCommentCount: live.total,
      liveCommentCountByMember: live.byMember,
      changedMembers: changedMembers.sort((a, b) => a.localeCompare(b, "ko")),
      needsRefresh:
        changedMembers.length > 0 || live.total !== (stored.meta?.commentCount ?? 0),
    },
  };
}
