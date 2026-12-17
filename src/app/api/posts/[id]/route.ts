import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import type { PublicComment, PublicPost } from "@/lib/types";
import { isTestAccountName, testModeWriteBlocked } from "@/lib/testMode";


export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const { id } = await context.params;
    const post = await db.getPostById(id);
    if (!post) {
      return NextResponse.json({ error: "게시글을 찾을 수 없습니다." }, { status: 404 });
    }

    const comments = await db.getCommentsForPost(id);
    const publicComments: PublicComment[] = comments.map((c) => ({
      id: c.id,
      post_id: c.post_id,
      parent_id: c.parent_id,
      author_nickname: c.author_nickname,
      author_emoji: c.author_emoji,
      content: c.content,
      created_at: c.created_at,
      is_mine: c.author_id === session.userId,
    }));

    const publicPost: PublicPost = {
      id: post.id,
      author_nickname: post.author_nickname,
      author_emoji: post.author_emoji,
      title: post.title,
      content: post.content,
      like_count: post.likes.length,
      liked_by_me: post.likes.includes(session.userId),
      comment_count: publicComments.length,
      created_at: post.created_at,
      is_mine: post.author_id === session.userId,
      comments: publicComments,
    };

    return NextResponse.json({ post: publicPost });
  } catch (err) {
    console.error("GET /api/posts/[id] error:", err);
    return NextResponse.json(
      { error: "게시글을 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    if (isTestAccountName(session.name)) {
      return testModeWriteBlocked();
    }

    const { id } = await context.params;
    const updated = await db.togglePostLike(id, session.userId);
    if (!updated) {
      return NextResponse.json({ error: "게시글을 찾을 수 없습니다." }, { status: 404 });
    }

    return NextResponse.json({
      like_count: updated.likes.length,
      liked_by_me: updated.likes.includes(session.userId),
    });
  } catch (err) {
    console.error("PATCH /api/posts/[id] error:", err);
    return NextResponse.json(
      { error: "좋아요 처리 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    if (isTestAccountName(session.name)) {
      return testModeWriteBlocked();
    }

    const { id } = await context.params;
    const post = await db.getPostById(id);
    if (!post) {
      return NextResponse.json({ error: "게시글을 찾을 수 없습니다." }, { status: 404 });
    }

    // 글 삭제는 글쓴이 본인만 한다. 관리자도 남의 글은 지울 수 없다.
    if (post.author_id !== session.userId) {
      return NextResponse.json(
        { error: "본인이 쓴 글만 삭제할 수 있습니다." },
        { status: 403 }
      );
    }

    await db.deletePost(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/posts/[id] error:", err);
    return NextResponse.json(
      { error: "삭제 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
