import { ALLOWED_MEMBERS } from "./constants";

/**
 * 주말 수영 투표 (김민재 님 전용 테스트 카드) — 순수 타입·계산 함수.
 * 서버 API(/api/swim-vote)·DB 저장(db.ts)·화면(SwimVoteModal)이 같은 규칙을 쓰도록 여기에 모은다.
 *
 * 규칙
 * - 한 주말 = 토요일~일요일. 투표는 "다가오는 주말"의 토요일 날짜(YYYY-MM-DD, KST)로 구분한다.
 *   (일요일에 열면 그 주의 토·일, 토요일에 열면 그날·다음 날이 이번 주말이 된다.)
 * - 선택지는 토 / 일 / 불참. 토·일은 복수 선택 가능, 불참은 단독(고르면 토·일이 풀린다).
 * - 아무것도 고르지 않았거나 모두 해제하면 "미투표".
 */

export type SwimVoteChoice = "sat" | "sun" | "absent";

export interface SwimVoteFlags {
  sat: boolean;
  sun: boolean;
  absent: boolean;
}

export interface SwimWeekendInfo {
  /** 주말 식별자 — 토요일 날짜 YYYY-MM-DD (KST) */
  key: string;
  satIso: string;
  sunIso: string;
  /** 예: 12/26 (토) */
  satLabel: string;
  /** 예: 12/27 (일) */
  sunLabel: string;
  /** 예: 12/26 */
  satShort: string;
  /** 예: 12/27 */
  sunShort: string;
}

export interface SwimVoteSummary {
  sat: number;
  sun: number;
  absent: number;
  unvoted: number;
}

export interface SwimWeekendVotes {
  votes: Record<string, SwimVoteFlags>;
  updatedAt: string;
}

export interface SwimVoteStore {
  version: 1;
  /** 주말 key(토요일 날짜)별 투표 */
  weekends: Record<string, SwimWeekendVotes>;
  updatedAt: string;
}

/** 클라이언트에 내려주는 현재 주말 투표 상태 */
export interface SwimVoteResponse {
  weekend: SwimWeekendInfo;
  members: string[];
  votes: Record<string, SwimVoteFlags>;
  summary: SwimVoteSummary;
  updatedAt: string;
}

/** 저장해 두는 주말 기록 수 상한 (지난 주말 기록은 최근 것만 남긴다) */
export const SWIM_VOTE_MAX_WEEKENDS = 6;

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const SWIM_CHOICE_LABEL: Record<SwimVoteChoice, string> = {
  sat: "토",
  sun: "일",
  absent: "불참",
};

export function emptySwimVoteFlags(): SwimVoteFlags {
  return { sat: false, sun: false, absent: false };
}

export function isUnvoted(flags: SwimVoteFlags | null | undefined): boolean {
  if (!flags) return true;
  return !flags.sat && !flags.sun && !flags.absent;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function isoUtcDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

function monthDay(ms: number): string {
  const d = new Date(ms);
  return `${pad2(d.getUTCMonth() + 1)}/${pad2(d.getUTCDate())}`;
}

/**
 * 지금(KST) 기준 다가오는 주말의 토·일 날짜.
 * 월~금이면 이번 주 토·일, 토요일이면 오늘·내일, 일요일이면 어제·오늘.
 */
export function getKstWeekend(now: Date = new Date()): SwimWeekendInfo {
  const kst = new Date(now.getTime() + KST_OFFSET_MS);
  const y = kst.getUTCFullYear();
  const m = kst.getUTCMonth();
  const d = kst.getUTCDate();
  const dow = kst.getUTCDay(); // 0=일 ... 6=토
  const base = Date.UTC(y, m, d);

  let satMs: number;
  let sunMs: number;
  if (dow === 0) {
    satMs = base - DAY_MS;
    sunMs = base;
  } else if (dow === 6) {
    satMs = base;
    sunMs = base + DAY_MS;
  } else {
    satMs = base + (6 - dow) * DAY_MS;
    sunMs = satMs + DAY_MS;
  }

  return {
    key: isoUtcDate(satMs),
    satIso: isoUtcDate(satMs),
    sunIso: isoUtcDate(sunMs),
    satLabel: `${monthDay(satMs)} (토)`,
    sunLabel: `${monthDay(sunMs)} (일)`,
    satShort: monthDay(satMs),
    sunShort: monthDay(sunMs),
  };
}

/** 저장된 값이 조금 이상해도(불참+토 동시 선택 등) 규칙에 맞는 모양으로 정리한다. */
export function normalizeSwimVoteFlags(raw: unknown): SwimVoteFlags {
  const r =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const absent = r.absent === true;
  if (absent) return { sat: false, sun: false, absent: true };
  return { sat: r.sat === true, sun: r.sun === true, absent: false };
}

/** 모임원 명단 순서대로 전원의 투표를 정규화한다 (없는 사람은 미투표). */
export function normalizeSwimVotes(
  raw: unknown,
  members: readonly string[] = ALLOWED_MEMBERS
): Record<string, SwimVoteFlags> {
  const src =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const out: Record<string, SwimVoteFlags> = {};
  for (const name of members) {
    out[name] = normalizeSwimVoteFlags(src[name]);
  }
  return out;
}

/**
 * 한 사람의 선택지를 탭했을 때의 다음 상태.
 * - 토·일: 다시 탭하면 해제. 고르면 불참은 풀린다.
 * - 불참: 다시 탭하면 해제(미투표). 고르면 토·일은 풀린다.
 */
export function applySwimVoteChoice(
  flags: SwimVoteFlags | undefined | null,
  choice: SwimVoteChoice
): SwimVoteFlags {
  const cur = normalizeSwimVoteFlags(flags);
  if (choice === "absent") {
    if (cur.absent) return emptySwimVoteFlags();
    return { sat: false, sun: false, absent: true };
  }
  if (choice === "sat") {
    if (cur.sat) return { ...cur, sat: false };
    return { sat: true, sun: cur.sun, absent: false };
  }
  if (cur.sun) return { ...cur, sun: false };
  return { sat: cur.sat, sun: true, absent: false };
}

export function summarizeSwimVotes(
  votes: Record<string, SwimVoteFlags | undefined>,
  members: readonly string[] = ALLOWED_MEMBERS
): SwimVoteSummary {
  let sat = 0;
  let sun = 0;
  let absent = 0;
  let unvoted = 0;
  for (const name of members) {
    const f = normalizeSwimVoteFlags(votes[name]);
    if (f.sat) sat++;
    if (f.sun) sun++;
    if (f.absent) absent++;
    if (isUnvoted(f)) unvoted++;
  }
  return { sat, sun, absent, unvoted };
}

/** DB에 저장된 JSON 문자열 → 저장소. 깨졌으면 빈 저장소. */
export function parseSwimVoteStore(
  raw: string | null | undefined
): SwimVoteStore {
  const empty: SwimVoteStore = { version: 1, weekends: {}, updatedAt: "" };
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw) as {
      weekends?: Record<string, unknown>;
      updatedAt?: string;
    };
    if (!parsed || typeof parsed !== "object") return empty;
    const weekends: Record<string, SwimWeekendVotes> = {};
    const rawWeekends =
      parsed.weekends && typeof parsed.weekends === "object"
        ? parsed.weekends
        : {};
    for (const [key, value] of Object.entries(rawWeekends)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
      if (!value || typeof value !== "object") continue;
      const entry = value as { votes?: unknown; updatedAt?: string };
      weekends[key] = {
        votes: normalizeSwimVotes(entry.votes),
        updatedAt:
          typeof entry.updatedAt === "string" ? entry.updatedAt : "",
      };
    }
    return {
      version: 1,
      weekends,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
    };
  } catch {
    return empty;
  }
}

/** 이번 주말은 항상 남기고, 지난 주말 기록은 최근 것부터 max개까지만 남긴다. */
export function pruneSwimVoteStore(
  store: SwimVoteStore,
  currentKey: string,
  max: number = SWIM_VOTE_MAX_WEEKENDS
): SwimVoteStore {
  const entries = Object.entries(store.weekends).sort(([a], [b]) =>
    b.localeCompare(a)
  );
  const kept: Record<string, SwimWeekendVotes> = {};
  if (store.weekends[currentKey]) {
    kept[currentKey] = store.weekends[currentKey];
  }
  for (const [key, value] of entries) {
    if (key === currentKey) continue;
    if (Object.keys(kept).length >= max) break;
    kept[key] = value;
  }
  return { version: 1, weekends: kept, updatedAt: store.updatedAt };
}

export function buildSwimVoteResponse(
  store: SwimVoteStore,
  weekend: SwimWeekendInfo = getKstWeekend(),
  members: readonly string[] = ALLOWED_MEMBERS
): SwimVoteResponse {
  const entry = store.weekends[weekend.key];
  const votes = normalizeSwimVotes(entry?.votes, members);
  return {
    weekend,
    members: [...members],
    votes,
    summary: summarizeSwimVotes(votes, members),
    updatedAt: entry?.updatedAt || "",
  };
}

/**
 * 아직 투표하지 않은 사람에게 보낼 독려 문구.
 * 모두 투표했으면 null (보낼 독려가 없다).
 */
export function buildSwimNudgeMessage(
  weekend: SwimWeekendInfo,
  votes: Record<string, SwimVoteFlags | undefined>,
  members: readonly string[] = ALLOWED_MEMBERS
): string | null {
  const unvoted = members.filter((name) => isUnvoted(votes[name]));
  if (unvoted.length === 0) return null;
  return [
    `🏊 주말 수영 투표 (${weekend.satLabel} · ${weekend.sunLabel})`,
    `아직 투표 안 한 사람: ${unvoted.join(", ")}`,
    "토 / 일 / 불참 중에 골라서 알려줘. 토·일 둘 다 되면 둘 다 골라도 돼!",
  ].join("\n");
}
