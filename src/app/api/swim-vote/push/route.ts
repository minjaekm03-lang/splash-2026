import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSwimVoteUser } from "@/lib/swimVoteAuth";
import { getVapidConfig } from "@/lib/swimPushServer";
import {
  normalizeSwimPushSubscription,
  removeSwimPushSubscription,
  upsertSwimPushSubscription,
  type SwimPushStore,
} from "@/lib/swimPush";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

async function buildPushInfo(store: SwimPushStore) {
  const vapid = await getVapidConfig();
  return {
    vapidConfigured: Boolean(vapid),
    publicKey: vapid?.publicKey ?? null,
    deviceCount: store.subscriptions.length,
    endpoints: store.subscriptions.map((s) => s.endpoint),
  };
}

/** 웹 푸시 상태 조회 — 김민재 님만. 구독 수·공개키만 내려준다. */
export async function GET() {
  try {
    const auth = await requireSwimVoteUser();
    if ("error" in auth) return auth.error;

    const store = await db.getSwimPushStore();
    return NextResponse.json(await buildPushInfo(store), NO_STORE);
  } catch (err) {
    console.error("GET /api/swim-vote/push error:", err);
    return NextResponse.json(
      { error: "알림 상태를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

/**
 * 이 폰 구독 저장(같은 endpoint면 갱신).
 * body: { subscription: { endpoint, keys: { p256dh, auth } } }
 */
export async function POST(req: Request) {
  try {
    const auth = await requireSwimVoteUser();
    if ("error" in auth) return auth.error;
    const user = auth.user;

    const body = (await req.json().catch(() => null)) as {
      subscription?: unknown;
    } | null;
    const sub = normalizeSwimPushSubscription(body?.subscription);
    if (!sub) {
      return NextResponse.json(
        { error: "구독 정보가 올바르지 않아요." },
        { status: 400 }
      );
    }

    const store = await db.getSwimPushStore();
    const next = upsertSwimPushSubscription(store, sub, {
      userAgent: req.headers.get("user-agent"),
    });
    const saved = await db.saveSwimPushStore(user.id, next);
    return NextResponse.json(await buildPushInfo(saved), NO_STORE);
  } catch (err) {
    console.error("POST /api/swim-vote/push error:", err);
    return NextResponse.json(
      { error: "알림을 켜지 못했습니다." },
      { status: 500 }
    );
  }
}

/** 이 폰 구독 해제. body 또는 쿼리의 endpoint를 지운다. */
export async function DELETE(req: Request) {
  try {
    const auth = await requireSwimVoteUser();
    if ("error" in auth) return auth.error;
    const user = auth.user;

    const url = new URL(req.url);
    const body = (await req.json().catch(() => null)) as {
      endpoint?: unknown;
    } | null;
    const endpoint =
      typeof body?.endpoint === "string" && body.endpoint.trim()
        ? body.endpoint.trim()
        : (url.searchParams.get("endpoint") || "").trim();
    if (!endpoint) {
      return NextResponse.json(
        { error: "해제할 기기 정보가 없어요." },
        { status: 400 }
      );
    }

    const store = await db.getSwimPushStore();
    const next = removeSwimPushSubscription(store, endpoint);
    const saved =
      next === store ? store : await db.saveSwimPushStore(user.id, next);
    return NextResponse.json(await buildPushInfo(saved), NO_STORE);
  } catch (err) {
    console.error("DELETE /api/swim-vote/push error:", err);
    return NextResponse.json(
      { error: "알림을 끄지 못했습니다." },
      { status: 500 }
    );
  }
}
