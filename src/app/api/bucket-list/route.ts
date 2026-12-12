import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { groupPublicAnonymousComments } from "@/lib/anonymousComments";
import type { PublicBucketItem } from "@/lib/types";
import { isTestAccountName, testModeWriteBlocked } from "@/lib/testMode";

export const dynamic = "force-dynamic";

const ALLOWED_CATEGORIES = [
  "🏊 수영",
  "✈️ 원정·MT",
  "🏆 대회·챌린지",
  "🍻 회식·친목",
];

// 버킷리스트는 누가 썼는지 알 수 없게 작성자 정보를 아예 내보내지 않습니다.
// (닉네임·이모지도, "익명 N" 같은 표시도 응답에 담지 않는다)
// 댓글도 같은 규칙: { id, content, created_at, is_mine } 만 내려갑니다.

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const rows = await db.getBucketItems();
    const comments = await db.getCommentsForPosts(rows.map((r) => r.id));
    const commentsByPost = groupPublicAnonymousComments(comments, session.userId);

    const items: PublicBucketItem[] = rows.map((r) => {
      const itemComments = commentsByPost.get(r.id) || [];
      return {
        id: r.id,
        category: r.category,
        content: r.content,
        vote_count: r.likes.length,
        voted_by_me: r.likes.includes(session.userId),
        is_mine: r.author_id === session.userId,
        created_at: r.created_at,
        comment_count: itemComments.length,
        comments: itemComments,
      };
    });

    return NextResponse.json({ items });
  } catch (err) {
    console.error("GET /api/bucket-list error:", err);
    return NextResponse.json(
      { error: "버킷리스트를 불러오지 못했습니다." },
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

    const user = await db.getUserById(session.userId);
    if (!user) {
      return NextResponse.json({ error: "사용자를 찾을 수 없습니다." }, { status: 404 });
    }

    const body = await req.json();
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const rawCat = typeof body.category === "string" ? body.category.trim() : "";
    const category = ALLOWED_CATEGORIES.includes(rawCat)
      ? rawCat
      : ALLOWED_CATEGORIES[0];

    if (!content || content.length < 2) {
      return NextResponse.json(
        { error: "버킷리스트 내용을 2자 이상 입력해 주세요!" },
        { status: 400 }
      );
    }
    if (content.length > 140) {
      return NextResponse.json(
        { error: "140자 이내로 작성해 주세요!" },
        { status: 400 }
      );
    }

    const created = await db.createBucketItem({
      author_id: user.id,
      author_nickname: user.nickname,
      author_emoji: user.nickname_emoji,
      category,
      content,
    });

    const item: PublicBucketItem = {
      id: created.id,
      category: created.category,
      content: created.content,
      vote_count: created.likes.length,
      voted_by_me: true,
      is_mine: true,
      created_at: created.created_at,
      comment_count: 0,
      comments: [],
    };

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    console.error("POST /api/bucket-list error:", err);
    return NextResponse.json(
      { error: "버킷리스트 등록에 실패했습니다." },
      { status: 500 }
    );
  }
}

/** 본인이 쓴 항목의 내용·카테고리 수정 (좋아요 토글 PATCH와 분리해 PUT으로 처리) */
export async function PUT(req: Request) {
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
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const rawCat = typeof body.category === "string" ? body.category.trim() : "";
    const category = ALLOWED_CATEGORIES.includes(rawCat)
      ? rawCat
      : ALLOWED_CATEGORIES[0];

    if (!id) {
      return NextResponse.json({ error: "항목 ID가 필요합니다." }, { status: 400 });
    }
    if (!content || content.length < 2) {
      return NextResponse.json(
        { error: "버킷리스트 내용을 2자 이상 입력해 주세요!" },
        { status: 400 }
      );
    }
    if (content.length > 140) {
      return NextResponse.json(
        { error: "140자 이내로 작성해 주세요!" },
        { status: 400 }
      );
    }

    const existing = await db.getPostById(id);
    if (!existing || !existing.title.startsWith("__BUCKET__:")) {
      return NextResponse.json({ error: "항목을 찾을 수 없습니다." }, { status: 404 });
    }
    if (existing.author_id !== session.userId) {
      return NextResponse.json(
        { error: "본인이 제안한 항목만 수정할 수 있어요." },
        { status: 403 }
      );
    }

    const updated = await db.updateBucketItem(id, { category, content });
    if (!updated) {
      return NextResponse.json({ error: "수정에 실패했습니다." }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      item: { id, category: updated.category, content: updated.content },
    });
  } catch (err) {
    console.error("PUT /api/bucket-list error:", err);
    return NextResponse.json(
      { error: "수정 중 오류가 발생했습니다." },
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
    console.error("PATCH /api/bucket-list error:", err);
    return NextResponse.json(
      { error: "투표 처리 중 오류가 발생했습니다." },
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
    if (!existing || !existing.title.startsWith("__BUCKET__:")) {
      return NextResponse.json({ error: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    // 익명 공간이므로 관리자라도 남이 제안한 항목은 지울 수 없다.
    if (existing.author_id !== session.userId) {
      return NextResponse.json(
        { error: "본인이 제안한 항목만 삭제할 수 있어요." },
        { status: 403 }
      );
    }

    await db.deletePost(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/bucket-list error:", err);
    return NextResponse.json(
      { error: "삭제 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
