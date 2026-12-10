import { NextResponse, after } from "next/server";
import { getSession } from "@/lib/auth";
import { db, parseThreadReadReceipts } from "@/lib/db";
import { sendNewNotePush } from "@/lib/push";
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
    const receipts = parseThreadReadReceipts(thread.initiator_emoji);
    const partnerReadMs =
      myRole === "initiator"
        ? receipts.recipientReadMs
        : receipts.initiatorReadMs;

    // Persist my read receipt so partner's '1' disappears in real time!
    const latestMsgMs =
      rawMessages.length > 0
        ? new Date(rawMessages[rawMessages.length - 1].created_at).getTime()
        : 0;
    if (latestMsgMs > 0) {
      await db.markThreadRead(thread, myRole, Math.max(Date.now(), latestMsgMs));
    }

    const messages: PublicMessage[] = rawMessages.map((m) => {
      const isMine = m.sender_role === myRole;
      const msgMs = new Date(m.created_at).getTime();
      return {
        id: m.id,
        thread_id: m.thread_id,
        sender_role: m.sender_role,
        is_mine: isMine,
        is_read: isMine ? partnerReadMs >= msgMs : true,
        content: m.content,
        created_at: m.created_at,
      };
    });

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
      displayName = `익명 ${idx >= 0 ? idx + 1 : 1}`;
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

    const { id: threadId } = await context.params;
    const [user, thread, body] = await Promise.all([
      db.getUserById(session.userId),
      db.getThreadById(threadId),
      req.json(),
    ]);
    if (!user) {
      return NextResponse.json({ error: "사용자를 찾을 수 없습니다." }, { status: 404 });
    }
    if (!thread) {
      return NextResponse.json({ error: "대화방을 찾을 수 없습니다." }, { status: 404 });
    }

    const isInitiator = thread.initiator_id === user.id;
    const isRecipient = thread.recipient_name === user.name;
    if (!isInitiator && !isRecipient) {
      return NextResponse.json({ error: "접근 권한이 없습니다." }, { status: 403 });
    }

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

    const createdMs = new Date(created.created_at).getTime();
    await db.markThreadRead(thread, myRole, Math.max(Date.now(), createdMs));

    // 상대방에게 백그라운드 알림 (초기 발신자는 익명 유지) — 응답을 늦추지 않게 응답 후 발송
    const deliverPush = async () => {
      try {
        const counterpart = isInitiator
          ? await db.getUserByName(thread.recipient_name)
          : await db.getUserById(thread.initiator_id);
        if (counterpart && counterpart.id !== user.id) {
          await sendNewNotePush({
            recipientId: counterpart.id,
            threadId,
            preview: content,
            senderName: user.name,
            senderIsAnonymous: isInitiator,
          });
        }
      } catch (pushErr) {
        console.error("POST /api/threads/[id]/messages push error:", pushErr);
      }
    };
    try {
      after(deliverPush);
    } catch {
      void deliverPush();
    }

    const publicMessage: PublicMessage = {
      id: created.id,
      thread_id: created.thread_id,
      sender_role: created.sender_role,
      is_mine: true,
      is_read: false,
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
