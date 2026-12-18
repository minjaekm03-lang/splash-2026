import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { MANITO_VIEWERS } from "@/lib/constants";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** 초경량 실시간 동기화 폴링 엔드포인트 (슬라이드 상태 + 최근 라이브 채팅 + 하트 수 + 입장 인원·이름) */
export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const demo = params.get("demo") === "1";
    const cid = params.get("cid");
    const shouldWritePresence = params.get("hb") === "1";
    const session = await getSession();
    const viewerName = session?.name || null;

    const [state, feed, presence] = await Promise.all([
      db.getLiveStageState(demo),
      db.getLiveFeed(demo),
      db.touchLivePresence(cid, viewerName, shouldWritePresence, demo),
    ]);
    return NextResponse.json(
      {
        state,
        chatMessages: feed.messages.slice(-18),
        heartCount: feed.heartCount,
        viewerCount: presence.count,
        viewers: presence.viewers,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("GET /api/present/live/state error:", err);
    return NextResponse.json(
      { error: "동기화 상태를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

/** 김민재 · 원지영만 발표 슬라이드/스텝을 실시간으로 컨트롤할 수 있다 */
export async function POST(req: Request) {
  try {
    const demo = new URL(req.url).searchParams.get("demo") === "1";
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { error: "로그인이 필요합니다." },
        { status: 401 }
      );
    }

    const user = await db.getUserById(session.userId);
    const canControl = Boolean(
      user && (user.is_admin || MANITO_VIEWERS.includes(user.name))
    );
    if (!canControl || !user) {
      return NextResponse.json(
        { error: "김민재·원지영만 발표 화면을 컨트롤할 수 있습니다." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const state = await db.updateLiveStageState(
      user.id,
      user.name,
      {
        isLive: typeof body.isLive === "boolean" ? body.isLive : undefined,
        slideIndex:
          typeof body.slideIndex === "number" ? body.slideIndex : undefined,
        stepIndex:
          typeof body.stepIndex === "number" ? body.stepIndex : undefined,
        zoomedCastingKey:
          body.zoomedCastingKey !== undefined
            ? body.zoomedCastingKey
            : undefined,
        confettiSeq:
          typeof body.confettiSeq === "number" ? body.confettiSeq : undefined,
      },
      demo
    );

    return NextResponse.json(
      { state },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("POST /api/present/live/state error:", err);
    return NextResponse.json(
      { error: "발표 상태를 업데이트하지 못했습니다." },
      { status: 500 }
    );
  }
}
