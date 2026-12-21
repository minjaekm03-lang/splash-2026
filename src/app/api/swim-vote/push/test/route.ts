import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSwimVoteUser } from "@/lib/swimVoteAuth";
import { sendSwimPush } from "@/lib/swimPushServer";
import {
  buildSwimPushTestPayload,
  SWIM_PUSH_MAX_SUBSCRIPTIONS,
  type SwimPushTestKind,
} from "@/lib/swimPush";
import { getKstWeekend } from "@/lib/swimVote";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

function isTestKind(value: unknown): value is SwimPushTestKind {
  return value === "open" || value === "closing";
}

/**
 * 테스트 푸시 즉시 발송 — 김민재 님만.
 * body: { kind: "open" | "closing" }
 *  - open:    투표 오픈 알림
 *  - closing: 마감 직전 알림
 */
export async function POST(req: Request) {
  try {
    const auth = await requireSwimVoteUser();
    if ("error" in auth) return auth.error;
    const user = auth.user;

    const body = (await req.json().catch(() => null)) as {
      kind?: unknown;
    } | null;
    const kind = body?.kind;
    if (!isTestKind(kind)) {
      return NextResponse.json(
        { error: "알 수 없는 테스트 알림 종류예요." },
        { status: 400 }
      );
    }

    const store = await db.getSwimPushStore();
    const subscriptions = store.subscriptions.slice(0, SWIM_PUSH_MAX_SUBSCRIPTIONS);
    if (subscriptions.length === 0) {
      return NextResponse.json(
        { error: "알림이 켜진 기기가 없어요. 먼저 이 폰 알림을 켜 주세요." },
        { status: 400 }
      );
    }

    const payload = buildSwimPushTestPayload(kind, getKstWeekend());
    const { result, nextStore, notConfigured } = await sendSwimPush(
      { ...store, subscriptions },
      payload
    );

    if (notConfigured) {
      return NextResponse.json(
        { error: "푸시 발송 키(VAPID)가 설정되지 않았어요." },
        { status: 503 }
      );
    }

    if (nextStore !== store) {
      await db.saveSwimPushStore(user.id, nextStore);
    }
    const deviceCount = nextStore.subscriptions.length;

    if (result.sent === 0) {
      const detail = result.errors.length
        ? result.errors.join(" / ")
        : result.removed > 0
          ? `만료된 구독 ${result.removed}대를 정리했어요. 이 폰에서 알림을 다시 켜 주세요.`
          : "발송에 실패했어요.";
      return NextResponse.json(
        {
          error: detail,
          sent: 0,
          failed: result.failed,
          removed: result.removed,
          errors: result.errors,
          deviceCount,
        },
        { status: 502, headers: NO_STORE.headers }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        sent: result.sent,
        failed: result.failed,
        removed: result.removed,
        errors: result.errors,
        deviceCount,
        payload,
      },
      NO_STORE
    );
  } catch (err) {
    console.error("POST /api/swim-vote/push/test error:", err);
    return NextResponse.json(
      { error: "테스트 알림을 보내지 못했습니다." },
      { status: 500 }
    );
  }
}
