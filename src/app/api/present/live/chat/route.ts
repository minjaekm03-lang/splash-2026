import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { MANITO_VIEWERS } from "@/lib/constants";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** 진행자(김민재·원지영)가 테스트 채팅/하트를 깨끗하게 비우는 엔드포인트 */
export async function DELETE(req: Request) {
  try {
    const demo = new URL(req.url).searchParams.get("demo") === "1";
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }
    const user = await db.getUserById(session.userId);
    const canControl = Boolean(
      user && (user.is_admin || MANITO_VIEWERS.includes(user.name))
    );
    if (!canControl) {
      return NextResponse.json(
        { error: "진행자만 라이브 채팅을 초기화할 수 있습니다." },
        { status: 403 }
      );
    }
    await db.clearLiveFeed(demo);
    return NextResponse.json({ cleared: true });
  } catch (err) {
    console.error("DELETE /api/present/live/chat error:", err);
    return NextResponse.json(
      { error: "채팅 초기화에 실패했습니다." },
      { status: 500 }
    );
  }
}

/**
 * 실시간 라이브 채팅 메시지 전송 & 하트 리액션 적립 API.
 * - 로그인한 모임원은 익명 닉네임 + 이모지로 표시되고, 미로그인 링크 시청자도 "익명 관전자"로 참여 가능.
 * - ?demo=1 이면 테스트 전용 피드에 저장되어 본방 채팅/하트를 건드리지 않는다.
 */
export async function POST(req: Request) {
  try {
    const demo = new URL(req.url).searchParams.get("demo") === "1";
    const body = await req.json().catch(() => ({}));

    const rawText = typeof body.text === "string" ? body.text.trim() : "";
    const addHearts =
      typeof body.hearts === "number" && Number.isFinite(body.hearts)
        ? Math.max(0, Math.min(25, Math.trunc(body.hearts)))
        : 0;

    if (!rawText && addHearts <= 0) {
      return NextResponse.json(
        { error: "메시지나 하트를 보내주세요." },
        { status: 400 }
      );
    }

    const session = await getSession();
    const user = session ? await db.getUserById(session.userId) : null;

    const sender = user?.nickname?.trim() || "익명 관전자";
    const emoji = user?.nickname_emoji?.trim() || "🫧";

    const feed = await db.appendLiveFeed(
      {
        authorId: user?.id,
        message: rawText ? { sender, emoji, text: rawText.slice(0, 80) } : undefined,
        addHearts,
      },
      demo
    );

    return NextResponse.json(
      {
        chatMessages: feed.messages.slice(-18),
        heartCount: feed.heartCount,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("POST /api/present/live/chat error:", err);
    return NextResponse.json(
      { error: "전송에 실패했습니다." },
      { status: 500 }
    );
  }
}
