import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import {
  deletePushSubscription,
  getVapidPublicKey,
  hasPushSubscription,
  savePushSubscription,
  type BrowserPushSubscription,
} from "@/lib/push";

export const dynamic = "force-dynamic";

function parseSubscription(body: unknown): BrowserPushSubscription | null {
  const raw = (body as { subscription?: unknown } | null)?.subscription;
  if (!raw || typeof raw !== "object") return null;
  const sub = raw as {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
  };
  if (typeof sub.endpoint !== "string" || !sub.endpoint.startsWith("https://")) return null;
  if (typeof sub.keys?.p256dh !== "string" || typeof sub.keys?.auth !== "string") return null;
  if (!sub.keys.p256dh || !sub.keys.auth) return null;
  return { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } };
}

/** GET: 이 앱이 쓰는 VAPID 공개키와, 이 브라우저 endpoint의 구독 여부 */
export async function GET(req: Request) {
  const publicKey = await getVapidPublicKey();
  const endpoint = new URL(req.url).searchParams.get("endpoint");

  const session = await getSession();
  let subscribed = false;
  if (session) {
    subscribed = await hasPushSubscription({ userId: session.userId, endpoint });
  }

  return NextResponse.json({
    supported: Boolean(publicKey),
    publicKey: publicKey ?? null,
    subscribed,
  });
}

/** POST: 브라우저 구독 정보 저장 (같은 endpoint는 갱신) */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }

  const subscription = parseSubscription(body);
  if (!subscription) {
    return NextResponse.json({ error: "구독 정보가 올바르지 않습니다." }, { status: 400 });
  }

  const saved = await savePushSubscription({
    userId: session.userId,
    subscription,
    userAgent: req.headers.get("user-agent"),
  });
  if (!saved) {
    return NextResponse.json(
      { error: "알림 설정을 저장하지 못했습니다." },
      { status: 503 }
    );
  }

  return NextResponse.json({ ok: true });
}

/** DELETE: 이 브라우저의 구독 해제 */
export async function DELETE(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }

  const endpoint = (body as { endpoint?: unknown } | null)?.endpoint;
  if (typeof endpoint !== "string" || !endpoint) {
    return NextResponse.json({ error: "해제할 구독을 찾지 못했습니다." }, { status: 400 });
  }

  await deletePushSubscription({ userId: session.userId, endpoint });
  return NextResponse.json({ ok: true });
}
