import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** 초경량 실시간 동기화 폴링 엔드포인트 (슬라이드 상태 + 최근 라이브 채팅 + 하트 수 + 입장 인원) */
export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const demo = params.get("demo") === "1";
    const cid = params.get("cid");
    const shouldWritePresence = params.get("hb") === "1";

    const [state, feed, viewerCount] = await Promise.all([
      db.getLiveStageState(demo),
      db.getLiveFeed(demo),
      db.touchLivePresence(cid, shouldWritePresence, demo),
    ]);
    return NextResponse.json(
      {
        state,
        chatMessages: feed.messages.slice(-18),
        heartCount: feed.heartCount,
        viewerCount,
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

/** 로그인한 모든 모임원이 발표 슬라이드/스텝을 실시간으로 조작할 수 있다 (관리자 전용 아님) */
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
    if (!user) {
      return NextResponse.json(
        { error: "로그인이 필요합니다." },
        { status: 401 }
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
