import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import type { PublicSuggestionItem } from "@/lib/types";
import { isTestAccountName, testModeWriteBlocked } from "@/lib/testMode";

export const dynamic = "force-dynamic";

const ALLOWED_CATEGORIES = [
  "🏊 수영·운영",
  "⏰ 시간·일정",
  "🍻 모임·분위기",
  "💬 기타 건의",
];

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const rows = await db.getSuggestions();
    const items: PublicSuggestionItem[] = rows.map((r) => ({
      id: r.id,
      category: r.category,
      content: r.content,
      vote_count: r.likes.length,
      voted_by_me: r.likes.includes(session.userId),
      is_mine: r.author_id === session.userId,
      created_at: r.created_at,
    }));

    return NextResponse.json({ items });
  } catch (err) {
    console.error("GET /api/suggestions error:", err);
    return NextResponse.json(
      { error: "건의함을 불러오지 못했습니다." },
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

    if (isTestAccountName(session.name)) {
      return testModeWriteBlocked();
    }

    const body = await req.json();
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const rawCat = typeof body.category === "string" ? body.category.trim() : "";
    const category = ALLOWED_CATEGORIES.includes(rawCat)
      ? rawCat
      : ALLOWED_CATEGORIES[0];

    if (!content || content.length < 2) {
      return NextResponse.json(
        { error: "건의 내용을 2자 이상 입력해 주세요!" },
        { status: 400 }
      );
    }
    if (content.length > 300) {
      return NextResponse.json(
        { error: "300자 이내로 작성해 주세요!" },
        { status: 400 }
      );
    }

    const created = await db.createSuggestion({
      author_id: session.userId,
      category,
      content,
    });

    const item: PublicSuggestionItem = {
      id: created.id,
      category: created.category,
      content: created.content,
      vote_count: created.likes.length,
      voted_by_me: true,
      is_mine: true,
      created_at: created.created_at,
    };

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    console.error("POST /api/suggestions error:", err);
    return NextResponse.json(
      { error: "건의 등록에 실패했습니다." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    if (isTestAccountName(session.name)) {
      return testModeWriteBlocked();
    }

    const body = await req.json();
    const id = typeof body.id === "string" ? body.id : "";
    if (!id) {
      return NextResponse.json({ error: "항목 ID가 필요합니다." }, { status: 400 });
    }

    const updated = await db.togglePostLike(id, session.userId);
    if (!updated) {
      return NextResponse.json({ error: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      vote_count: updated.likes.length,
      voted_by_me: updated.likes.includes(session.userId),
    });
  } catch (err) {
    console.error("PATCH /api/suggestions error:", err);
    return NextResponse.json(
      { error: "공감 처리 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    if (isTestAccountName(session.name)) {
      return testModeWriteBlocked();
    }

    const body = await req.json();
    const id = typeof body.id === "string" ? body.id : "";
    if (!id) {
      return NextResponse.json({ error: "항목 ID가 필요합니다." }, { status: 400 });
    }

    const existing = await db.getPostById(id);
    if (!existing) {
      return NextResponse.json({ error: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    if (existing.author_id !== session.userId && !session.isAdmin) {
      return NextResponse.json(
        { error: "본인이 작성한 건의만 삭제할 수 있어요." },
        { status: 403 }
      );
    }

    await db.deletePost(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/suggestions error:", err);
    return NextResponse.json(
      { error: "삭제 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
