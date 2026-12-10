import { NextResponse, after } from "next/server";
import { getSession } from "@/lib/auth";
import { ALLOWED_MEMBERS } from "@/lib/constants";
import { db } from "@/lib/db";
import { sendNewNotePush } from "@/lib/push";
import type { PublicThreadSummary } from "@/lib/types";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const user = await db.getUserById(session.userId);
    if (!user) {
      return NextResponse.json({ error: "사용자를 찾을 수 없습니다." }, { status: 404 });
    }

    const threads = await db.getThreadsForUser(user.id, user.name);
    const messages = await db.getAllMessagesForThreads(threads.map((t) => t.id));

    const msgsByThread = new Map<string, typeof messages>();
    for (const m of messages) {
      const arr = msgsByThread.get(m.thread_id) || [];
      arr.push(m);
      msgsByThread.set(m.thread_id, arr);
    }

    // Only include threads that actually have at least 1 sent message!
    const nonEmptyThreads = threads.filter(
      (t) => (msgsByThread.get(t.id)?.length || 0) > 0
    );

    // Assign stable anonymous numbering (익명 1, 익명 2...) by created_at for incoming threads
    // NEVER expose board nickname or animal emoji so sender cannot be cross-referenced with the board!
    const incomingSorted = nonEmptyThreads
      .filter((t) => t.initiator_id !== user.id)
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
    const anonNumberByThread = new Map<string, number>();
    incomingSorted.forEach((t, idx) => anonNumberByThread.set(t.id, idx + 1));

    const summaries: PublicThreadSummary[] = nonEmptyThreads.map((t) => {
      const isInitiator = t.initiator_id === user.id;
      const myRole = isInitiator ? "initiator" : "recipient";
      const threadMsgs = msgsByThread.get(t.id) || [];
      const lastMsg = threadMsgs[threadMsgs.length - 1];
      const anonNum = anonNumberByThread.get(t.id) || 1;
      const anonLabel = `익명 ${anonNum}`;

      return {
        id: t.id,
        my_role: myRole,
        display_name: isInitiator ? t.recipient_name : anonLabel,
        display_emoji: isInitiator ? "🏊" : "🕶️",
        is_partner_anonymous: !isInitiator,
        last_message: lastMsg?.content || "대화를 시작해 보세요!",
        last_message_id: lastMsg?.id || "",
        last_message_is_mine: lastMsg ? lastMsg.sender_role === myRole : true,
        last_message_at: lastMsg?.created_at || t.last_message_at,
        message_count: threadMsgs.length,
      };
    });

    return NextResponse.json({ threads: summaries });
  } catch (err) {
    console.error("GET /api/threads error:", err);
    return NextResponse.json(
      { error: "쪽지함을 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const user = await db.getUserById(session.userId);
    if (!user) {
      return NextResponse.json({ error: "사용자를 찾을 수 없습니다." }, { status: 404 });
    }

    const body = await req.json();
    const recipient_name =
      typeof body.recipient_name === "string" ? body.recipient_name.trim() : "";
    const initial_message =
      typeof body.initial_message === "string" ? body.initial_message.trim() : "";

    if (!ALLOWED_MEMBERS.includes(recipient_name)) {
      return NextResponse.json(
        { error: "모임원 명단에서 받는 사람을 선택해 주세요." },
        { status: 400 }
      );
    }

    if (recipient_name === user.name) {
      return NextResponse.json(
        { error: "본인에게는 익명 쪽지를 보낼 수 없어요!" },
        { status: 400 }
      );
    }

    const thread = await db.getOrCreateThread({
      initiator_id: user.id,
      initiator_nickname: "익명",
      initiator_emoji: "🕶️",
      recipient_name,
    });

    if (initial_message) {
      await db.createMessage({
        thread_id: thread.id,
        sender_id: user.id,
        sender_role: "initiator",
        content: initial_message,
      });

      // 받는 사람에게 백그라운드 알림 (보낸 사람은 익명 — 실명·닉네임 노출 없음)
      // 쪽지 전송 응답을 늦추지 않도록 응답 후에 보낸다.
      const deliverPush = async () => {
        try {
          const recipientUser = await db.getUserByName(recipient_name);
          if (recipientUser && recipientUser.id !== user.id) {
            await sendNewNotePush({
              recipientId: recipientUser.id,
              threadId: thread.id,
              preview: initial_message,
              senderName: user.name,
              senderIsAnonymous: true,
            });
          }
        } catch (pushErr) {
          console.error("POST /api/threads push error:", pushErr);
        }
      };
      try {
        after(deliverPush);
      } catch {
        void deliverPush();
      }
    }

    return NextResponse.json({
      thread: {
        id: thread.id,
        my_role: "initiator" as const,
        display_name: thread.recipient_name,
        display_emoji: "🏊",
        is_partner_anonymous: false,
        last_message: initial_message || "대화를 시작해 보세요!",
        last_message_at: new Date().toISOString(),
        message_count: initial_message ? 1 : 0,
      },
    });
  } catch (err) {
    console.error("POST /api/threads error:", err);
    return NextResponse.json(
      { error: "쪽지방 생성 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
