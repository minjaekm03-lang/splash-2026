import { sendNotification, setVapidDetails, type PushSubscription } from "web-push";
import { getSupabaseAdmin, isSupabaseConfigured } from "./db";

/**
 * 웹 푸시(Web Push) 발송 유틸.
 *
 * - VAPID 키는 Vercel 환경변수(NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY /
 *   VAPID_SUBJECT)를 먼저 쓰고, 없으면 Supabase `push_vapid_keys` 단일 행에서 읽는다.
 *   (대시보드에서 값을 넣지 못한 경우에도 앱이 그대로 동작하도록 둔 보관소)
 * - 비밀키는 코드·git·로그에 절대 남기지 않는다.
 * - 만료/폐기된 구독(404·410)은 push_subscriptions에서 자동으로 지운다.
 */

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  threadId?: string;
}

export interface BrowserPushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  expirationTime?: number | null;
}

interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

const DEFAULT_SUBJECT = "mailto:swim2026@splash.local";

let cachedVapid: VapidConfig | null = null;
let cachedVapidAt = 0;
const VAPID_CACHE_MS = 1000 * 60 * 10;

/** 서버가 푸시를 보낼 수 있는 상태인지 (키가 준비됐는지) */
export async function getVapidConfig(): Promise<VapidConfig | null> {
  if (cachedVapid && Date.now() - cachedVapidAt < VAPID_CACHE_MS) {
    return cachedVapid;
  }

  const envPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const envPrivateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || DEFAULT_SUBJECT;

  if (envPublicKey && envPrivateKey) {
    cachedVapid = { publicKey: envPublicKey, privateKey: envPrivateKey, subject };
    cachedVapidAt = Date.now();
    return cachedVapid;
  }

  if (!isSupabaseConfigured()) return null;

  try {
    const { data, error } = await getSupabaseAdmin()
      .from("push_vapid_keys")
      .select("public_key, private_key")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      console.error("push: VAPID 키 조회 실패", error.message);
      return null;
    }

    const publicKey = (data?.public_key as string | undefined)?.trim();
    const privateKey = (data?.private_key as string | undefined)?.trim();
    if (!publicKey || !privateKey) return null;

    cachedVapid = { publicKey, privateKey, subject };
    cachedVapidAt = Date.now();
    return cachedVapid;
  } catch (err) {
    console.error("push: VAPID 설정을 읽지 못했습니다", err);
    return null;
  }
}

/** 클라이언트가 구독할 때 쓰는 공개키 (없으면 null → 알림 기능 숨김) */
export async function getVapidPublicKey(): Promise<string | null> {
  const config = await getVapidConfig();
  return config?.publicKey ?? null;
}

function toWebPushSubscription(row: {
  endpoint: string;
  p256dh: string;
  auth: string;
}): PushSubscription {
  return {
    endpoint: row.endpoint,
    keys: { p256dh: row.p256dh, auth: row.auth },
  };
}

function previewText(raw: string, max = 90): string {
  const text = raw.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

/** 특정 모임원에게 푸시 발송. 실패해도 호출한 API 응답은 막지 않는다. */
export async function sendPushToUser(
  userId: string,
  payload: PushPayload
): Promise<{ sent: number; removed: number; skipped?: string }> {
  if (!isSupabaseConfigured()) return { sent: 0, removed: 0, skipped: "db-not-configured" };

  const config = await getVapidConfig();
  if (!config) return { sent: 0, removed: 0, skipped: "vapid-not-configured" };

  try {
    setVapidDetails(config.subject, config.publicKey, config.privateKey);
  } catch (err) {
    console.error("push: VAPID 설정이 올바르지 않습니다", err);
    return { sent: 0, removed: 0, skipped: "vapid-invalid" };
  }

  const supabase = getSupabaseAdmin();
  const { data: rows, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId);

  if (error) {
    console.error("push: 구독 조회 실패", error.message);
    return { sent: 0, removed: 0, skipped: "query-failed" };
  }
  if (!rows || rows.length === 0) return { sent: 0, removed: 0, skipped: "no-subscription" };

  const body = JSON.stringify(payload);
  const staleIds: string[] = [];
  let sent = 0;

  await Promise.all(
    rows.map(async (row) => {
      try {
        await sendNotification(
          toWebPushSubscription(row as { endpoint: string; p256dh: string; auth: string }),
          body,
          { TTL: 60 * 60 * 24 }
        );
        sent += 1;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          staleIds.push((row as { id: string }).id);
          return;
        }
        console.error("push: 발송 실패", status ?? "", (err as Error).message);
      }
    })
  );

  if (staleIds.length > 0) {
    const { error: deleteError } = await supabase
      .from("push_subscriptions")
      .delete()
      .in("id", staleIds);
    if (deleteError) console.error("push: 만료 구독 정리 실패", deleteError.message);
  }

  return { sent, removed: staleIds.length };
}

/**
 * 새 익명 쪽지 도착 푸시.
 * 받는 사람에게 실명·닉네임을 흘리지 않는다. (보낸 사람이 익명인 쪽지방이면 "익명 쪽지")
 */
export async function sendNewNotePush(opts: {
  recipientId: string;
  threadId: string;
  preview: string;
  senderName: string;
  senderIsAnonymous: boolean;
}): Promise<{ sent: number; removed: number; skipped?: string }> {
  const body = previewText(opts.preview);
  return sendPushToUser(opts.recipientId, {
    title: opts.senderIsAnonymous
      ? "💌 새 익명 쪽지가 도착했어요"
      : `${opts.senderName}님이 쪽지를 보냈어요`,
    body: body || "새 쪽지가 도착했어요.",
    url: `/home?tab=messages&thread=${encodeURIComponent(opts.threadId)}`,
    tag: `splash-note-${opts.threadId}`,
    threadId: opts.threadId,
  });
}

/** 브라우저 구독 정보 저장(같은 endpoint면 갱신) */
export async function savePushSubscription(payload: {
  userId: string;
  subscription: BrowserPushSubscription;
  userAgent?: string | null;
}): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const { error } = await getSupabaseAdmin()
    .from("push_subscriptions")
    .upsert(
      {
        user_id: payload.userId,
        endpoint: payload.subscription.endpoint,
        p256dh: payload.subscription.keys.p256dh,
        auth: payload.subscription.keys.auth,
        user_agent: payload.userAgent ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "endpoint" }
    );
  if (error) {
    console.error("push: 구독 저장 실패", error.message);
    return false;
  }
  return true;
}

/** 구독 해제(이 브라우저의 endpoint만) */
export async function deletePushSubscription(payload: {
  userId: string;
  endpoint: string;
}): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const { error } = await getSupabaseAdmin()
    .from("push_subscriptions")
    .delete()
    .eq("user_id", payload.userId)
    .eq("endpoint", payload.endpoint);
  if (error) {
    console.error("push: 구독 해제 실패", error.message);
    return false;
  }
  return true;
}

/** 이 사용자가 이 endpoint로 구독 중인지 */
export async function hasPushSubscription(payload: {
  userId: string;
  endpoint?: string | null;
}): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  let query = getSupabaseAdmin()
    .from("push_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", payload.userId);
  if (payload.endpoint) query = query.eq("endpoint", payload.endpoint);
  const { count, error } = await query;
  if (error) return false;
  return (count ?? 0) > 0;
}
