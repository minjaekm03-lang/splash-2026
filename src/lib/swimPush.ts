import type { SwimWeekendInfo } from "./swimVote";

/**
 * 주말 수영 투표 — 내 폰 웹 푸시 알림 테스트 (김민재 님 전용).
 * 클라이언트(SwimVoteModal)·서버 API·DB 저장이 같은 규칙을 쓰도록 여기에 모은다.
 *
 * - 구독은 새 DB 테이블 없이 posts 숨김 행(`__SWIM_PUSH__`)에 JSON으로 보관한다.
 * - 게시판·관리자 글 목록에서는 isSpecialBoardRow로 걸러 낸다.
 * - 테스트 푸시는 두 종류: 투표 오픈 알림(open) / 마감 직전 알림(closing).
 */

/** posts 테이블 숨김 행 제목 (db.ts와 같은 값) */
export const SWIM_PUSH_TITLE = "__SWIM_PUSH__";

/** 저장해 두는 기기(구독) 수 상한 */
export const SWIM_PUSH_MAX_SUBSCRIPTIONS = 10;

export type SwimPushTestKind = "open" | "closing";

export interface SwimPushBrowserSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface SwimPushSubscriptionRecord extends SwimPushBrowserSubscription {
  userAgent?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SwimPushStore {
  version: 1;
  subscriptions: SwimPushSubscriptionRecord[];
  updatedAt: string;
}

export interface SwimPushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
  badgeCount?: number;
}

export function emptySwimPushStore(): SwimPushStore {
  return { version: 1, subscriptions: [], updatedAt: "" };
}

function cleanString(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

/**
 * 브라우저가 만든 PushSubscription.toJSON() 모양을 검증한다.
 * endpoint는 https URL, keys.p256dh / keys.auth는 비어 있지 않은 문자열이어야 한다.
 */
export function normalizeSwimPushSubscription(
  raw: unknown
): SwimPushBrowserSubscription | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const endpoint = cleanString(r.endpoint, 1500);
  if (!endpoint) return null;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:") return null;
  } catch {
    return null;
  }
  const keysRaw = r.keys;
  if (!keysRaw || typeof keysRaw !== "object") return null;
  const k = keysRaw as Record<string, unknown>;
  const p256dh = cleanString(k.p256dh, 300);
  const auth = cleanString(k.auth, 300);
  if (!p256dh || !auth) return null;
  return { endpoint, keys: { p256dh, auth } };
}

/** DB에 저장된 JSON 문자열 → 저장소. 깨졌으면 빈 저장소. */
export function parseSwimPushStore(raw: string | null | undefined): SwimPushStore {
  if (!raw) return emptySwimPushStore();
  try {
    const parsed = JSON.parse(raw) as {
      subscriptions?: unknown;
      updatedAt?: string;
    };
    if (!parsed || typeof parsed !== "object") return emptySwimPushStore();
    const list = Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [];
    const seen = new Set<string>();
    const subscriptions: SwimPushSubscriptionRecord[] = [];
    for (const item of list) {
      const sub = normalizeSwimPushSubscription(item);
      if (!sub || seen.has(sub.endpoint)) continue;
      seen.add(sub.endpoint);
      const rec = item as Record<string, unknown>;
      const now = new Date(0).toISOString();
      subscriptions.push({
        ...sub,
        userAgent:
          typeof rec.userAgent === "string" ? rec.userAgent.slice(0, 200) : undefined,
        createdAt:
          typeof rec.createdAt === "string" && rec.createdAt ? rec.createdAt : now,
        updatedAt:
          typeof rec.updatedAt === "string" && rec.updatedAt
            ? rec.updatedAt
            : now,
      });
    }
    return {
      version: 1,
      subscriptions: subscriptions.slice(0, SWIM_PUSH_MAX_SUBSCRIPTIONS),
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
    };
  } catch {
    return emptySwimPushStore();
  }
}

/** 같은 endpoint면 갱신(구독 갱신), 새 endpoint면 추가. 오래된 것부터 max개만 남긴다. */
export function upsertSwimPushSubscription(
  store: SwimPushStore,
  sub: SwimPushBrowserSubscription,
  opts: { userAgent?: string | null; now?: string } = {}
): SwimPushStore {
  const now = opts.now || new Date().toISOString();
  const existing = store.subscriptions.find((s) => s.endpoint === sub.endpoint);
  const nextRecord: SwimPushSubscriptionRecord = {
    endpoint: sub.endpoint,
    keys: sub.keys,
    userAgent:
      typeof opts.userAgent === "string" ? opts.userAgent.slice(0, 200) : existing?.userAgent,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  const rest = store.subscriptions.filter((s) => s.endpoint !== sub.endpoint);
  const merged = [...rest, nextRecord].sort((a, b) =>
    (b.updatedAt || "").localeCompare(a.updatedAt || "")
  );
  return {
    version: 1,
    subscriptions: merged.slice(0, SWIM_PUSH_MAX_SUBSCRIPTIONS),
    updatedAt: now,
  };
}

export function removeSwimPushSubscription(
  store: SwimPushStore,
  endpoint: string
): SwimPushStore {
  const next = store.subscriptions.filter((s) => s.endpoint !== endpoint);
  if (next.length === store.subscriptions.length) return store;
  return {
    version: 1,
    subscriptions: next,
    updatedAt: new Date().toISOString(),
  };
}

/** `12/26(토) · 12/27(일)` — 테스트 푸시 본문에 쓰는 주말 표기 */
export function weekendPushDateLabel(w: SwimWeekendInfo): string {
  return `${w.satShort}(토) · ${w.sunShort}(일)`;
}

/** 테스트 푸시 payload — 투표 오픈 / 마감 직전 */
export function buildSwimPushTestPayload(
  kind: SwimPushTestKind,
  weekend: SwimWeekendInfo
): SwimPushPayload {
  if (kind === "open") {
    return {
      title: "🏊 이번 주말 수영 투표가 열렸어요!",
      body: `${weekendPushDateLabel(weekend)} 참석 여부를 골라 주세요.`,
      url: "/home",
      tag: "swim-vote-open",
      badgeCount: 1,
    };
  }
  return {
    title: "⏰ 주말 수영 투표 마감 직전이에요!",
    body: "아직 투표 전이라면 지금 눌러 주세요.",
    url: "/home",
    tag: "swim-vote-closing",
    badgeCount: 1,
  };
}
