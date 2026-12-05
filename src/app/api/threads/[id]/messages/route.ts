import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import type { PublicMessage } from "@/lib/types";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const user = await db.getUserById(session.userId);
    if (!user) {
      return NextResponse.json({ error: "사용자를 찾을 수 없습니다." }, { status: 404 });
    }

    const { id: threadId } = await context.params;
    const thread = await db.getThreadById(threadId);
    if (!thread) {
      return NextResponse.json({ error: "대화방을 찾을 수 없습니다." }, { status: 404 });
    }

    const isInitiator = thread.initiator_id === user.id;
    const isRecipient = thread.recipient_name === user.name;
    if (!isInitiator && !isRecipient) {
      return NextResponse.json({ error: "접근 권한이 없습니다." }, { status: 403 });
    }

    const myRole = isInitiator ? "initiator" : "recipient";
    const rawMessages = await db.getMessagesForThread(threadId);
    const messages: PublicMessage[] = rawMessages.map((m) => ({
      id: m.id,
      thread_id: m.thread_id,
      sender_role: m.sender_role,
      is_mine: m.sender_role === myRole,
      content: m.content,
      created_at: m.created_at,
    }));

    // Stable anonymous label (NEVER leak board nickname or animal emoji)
    let displayName = thread.recipient_name;
    if (!isInitiator) {
      const allMyThreads = await db.getThreadsForUser(user.id, user.name);
      const incoming = allMyThreads
        .filter((t) => t.initiator_id !== user.id)
        .sort(
          (a, b) =>
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
      const idx = incoming.findIndex((t) => t.id === thread.id);
      displayName = incoming.length > 1 && idx >= 0 ? `익명 ${idx + 1}` : "익명";
    }

    return NextResponse.json({
      thread: {
        id: thread.id,
        my_role: myRole,
        display_name: displayName,
        display_emoji: isInitiator ? "🏊" : "🕶️",
        is_partner_anonymous: !isInitiator,
      },
      messages,
    });
  } catch (err) {
    console.error("GET /api/threads/[id]/messages error:", err);
    return NextResponse.json(
      { error: "메시지를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const user = await db.getUserById(session.userId);
    if (!user) {
      return NextResponse.json({ error: "사용자를 찾을 수 없습니다." }, { status: 404 });
    }

    const { id: threadId } = await context.params;
    const thread = await db.getThreadById(threadId);
    if (!thread) {
      return NextResponse.json({ error: "대화방을 찾을 수 없습니다." }, { status: 404 });
    }

    const isInitiator = thread.initiator_id === user.id;
    const isRecipient = thread.recipient_name === user.name;
    if (!isInitiator && !isRecipient) {
      return NextResponse.json({ error: "접근 권한이 없습니다." }, { status: 403 });
    }

    const body = await req.json();
    const content = typeof body.content === "string" ? body.content.trim() : "";
    if (!content) {
      return NextResponse.json({ error: "메시지를 입력해 주세요." }, { status: 400 });
    }

    const myRole = isInitiator ? "initiator" : "recipient";
    const created = await db.createMessage({
      thread_id: threadId,
      sender_id: user.id,
      sender_role: myRole,
      content,
    });

    const publicMessage: PublicMessage = {
      id: created.id,
      thread_id: created.thread_id,
      sender_role: created.sender_role,
      is_mine: true,
      content: created.content,
      created_at: created.created_at,
    };

    return NextResponse.json({ message: publicMessage }, { status: 201 });
  } catch (err) {
    console.error("POST /api/threads/[id]/messages error:", err);
    return NextResponse.json(
      { error: "메시지 전송 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
