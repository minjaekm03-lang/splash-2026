import { createClient } from "@supabase/supabase-js";
import { sendNotification, type PushSubscription } from "web-push";
import {
  SWIM_PUSH_MAX_SUBSCRIPTIONS,
  type SwimPushPayload,
  type SwimPushStore,
  type SwimPushSubscriptionRecord,
} from "./swimPush";

/**
 * 주말 수영 투표 — 웹 푸시 발송 서버 유틸 (김민재 님 전용).
 *
 * VAPID 키는 Vercel 환경변수(NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY)를 먼저 쓰고,
 * 없으면 2026-12-11에 만들어 둔 Supabase `push_vapid_keys` 단일 행에서 읽는다.
 * (개인키는 코드·git·로그에 남기지 않는다. 응답으로는 공개키만 내려준다.)
 */

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface SwimPushSendResult {
  sent: number;
  failed: number;
  removed: number;
  errors: string[];
}

const DEFAULT_SUBJECT = "mailto:swim2026@splash.local";
const VAPID_CACHE_MS = 10 * 60 * 1000;
const PUSH_TTL_SECONDS = 60 * 60 * 24;

let cachedVapid: VapidConfig | null = null;
let cachedVapidAt = 0;

async function readVapidFromSupabase(): Promise<VapidConfig | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  try {
    const sb = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await sb
      .from("push_vapid_keys")
      .select("public_key, private_key")
      .eq("id", 1)
      .maybeSingle();
    if (error) {
      console.error("swim-push: VAPID 키 조회 실패", error.message);
      return null;
    }
    const publicKey = (data?.public_key as string | undefined)?.trim();
    const privateKey = (data?.private_key as string | undefined)?.trim();
    if (!publicKey || !privateKey) return null;
    return {
      publicKey,
      privateKey,
      subject: process.env.VAPID_SUBJECT?.trim() || DEFAULT_SUBJECT,
    };
  } catch (err) {
    console.error("swim-push: VAPID 설정을 읽지 못했습니다", err);
    return null;
  }
}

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

  const fromDb = await readVapidFromSupabase();
  if (fromDb) {
    cachedVapid = fromDb;
    cachedVapidAt = Date.now();
    return cachedVapid;
  }
  return null;
}

export function clearVapidCache(): void {
  cachedVapid = null;
  cachedVapidAt = 0;
}

function toPushSubscription(
  rec: SwimPushSubscriptionRecord
): PushSubscription {
  return {
    endpoint: rec.endpoint,
    keys: { p256dh: rec.keys.p256dh, auth: rec.keys.auth },
  };
}

/**
 * 저장된 구독 전부에 푸시를 보낸다.
 * 404/410(만료·해지된 구독)은 removed로 세어 저장소에서 정리한다.
 */
export async function sendSwimPush(
  store: SwimPushStore,
  payload: SwimPushPayload
): Promise<{
  result: SwimPushSendResult;
  nextStore: SwimPushStore;
  notConfigured?: boolean;
}> {
  const config = await getVapidConfig();
  if (!config) {
    return {
      result: { sent: 0, failed: 0, removed: 0, errors: [] },
      nextStore: store,
      notConfigured: true,
    };
  }

  const targets = store.subscriptions.slice(0, SWIM_PUSH_MAX_SUBSCRIPTIONS);
  const staleEndpoints = new Set<string>();
  const errors: string[] = [];
  let sent = 0;
  let failed = 0;

  await Promise.all(
    targets.map(async (rec) => {
      try {
        await sendNotification(toPushSubscription(rec), JSON.stringify(payload), {
          TTL: PUSH_TTL_SECONDS,
          urgency: "high",
          timeout: 10_000,
          vapidDetails: {
            subject: config.subject,
            publicKey: config.publicKey,
            privateKey: config.privateKey,
          },
        });
        sent += 1;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        const message =
          err instanceof Error && err.message ? err.message : "발송 실패";
        if (status === 404 || status === 410) {
          staleEndpoints.add(rec.endpoint);
          return;
        }
        failed += 1;
        errors.push(status ? `HTTP ${status} · ${message}` : message);
        console.error("swim-push: 발송 실패", status ?? "", message);
      }
    })
  );

  let nextStore = store;
  if (staleEndpoints.size > 0) {
    nextStore = {
      version: 1,
      subscriptions: store.subscriptions.filter(
        (s) => !staleEndpoints.has(s.endpoint)
      ),
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    result: {
      sent,
      failed,
      removed: staleEndpoints.size,
      errors: errors.slice(0, 3),
    },
    nextStore,
  };
}
