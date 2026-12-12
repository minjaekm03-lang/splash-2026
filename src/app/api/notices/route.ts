import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";

/** 로그인한 모임원 누구나 공지 목록을 읽는다 (테스트 계정 포함). */
export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }
    const notices = await db.getNotices();
    return NextResponse.json({ notices });
  } catch (err) {
    console.error("GET /api/notices error:", err);
    return NextResponse.json(
      { error: "공지를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

/** 관리자만 공지를 올린다. */
export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }
    const user = await db.getUserById(session.userId);
    if (!user || !user.is_admin) {
      return NextResponse.json(
        { error: "관리자만 공지를 올릴 수 있습니다." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const title = typeof body.title === "string" ? body.title : "";
    const content = typeof body.content === "string" ? body.content : "";

    if (!content.trim()) {
      return NextResponse.json(
        { error: "공지 내용을 입력해 주세요." },
        { status: 400 }
      );
    }

    const notice = await db.createNotice(user.id, { title, content });
    return NextResponse.json({ notice }, { status: 201 });
  } catch (err) {
    console.error("POST /api/notices error:", err);
    return NextResponse.json(
      { error: "공지를 올리지 못했습니다." },
      { status: 500 }
    );
  }
}

/** 관리자만 공지를 지운다. */
export async function DELETE(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }
    const user = await db.getUserById(session.userId);
    if (!user || !user.is_admin) {
      return NextResponse.json(
        { error: "관리자만 공지를 지울 수 있습니다." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const id = typeof body.id === "string" ? body.id : "";
    if (!id) {
      return NextResponse.json(
        { error: "지울 공지를 선택해 주세요." },
        { status: 400 }
      );
    }

    const removed = await db.deleteNotice(user.id, id);
    if (!removed) {
      return NextResponse.json(
        { error: "이미 지워졌거나 없는 공지입니다." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/notices error:", err);
    return NextResponse.json(
      { error: "공지를 지우지 못했습니다." },
      { status: 500 }
    );
  }
}
