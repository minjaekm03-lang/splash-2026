import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import type { PublicComment } from "@/lib/types";
import { isTestAccountName, testModeWriteBlocked } from "@/lib/testMode";

export async function POST(
  req: Request,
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

    const user = await db.getUserById(session.userId);
    if (!user) {
      return NextResponse.json({ error: "사용자를 찾을 수 없습니다." }, { status: 404 });
    }

    const { id: postId } = await context.params;
    const post = await db.getPostById(postId);
    if (!post) {
      return NextResponse.json({ error: "게시글을 찾을 수 없습니다." }, { status: 404 });
    }

    const body = await req.json();
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const parentId =
      typeof body.parent_id === "string" && body.parent_id.trim()
        ? body.parent_id.trim()
        : null;

    if (!content) {
      return NextResponse.json({ error: "댓글 내용을 입력해 주세요." }, { status: 400 });
    }

    // Ensure 2-depth max: if replying to a reply, attach to its top-level parent
    let resolvedParentId = parentId;
    if (parentId) {
      const existingComments = await db.getCommentsForPost(postId);
      const target = existingComments.find((c) => c.id === parentId);
      if (!target) {
        resolvedParentId = null;
      } else if (target.parent_id) {
        resolvedParentId = target.parent_id;
      }
    }

    const created = await db.createComment({
      post_id: postId,
      parent_id: resolvedParentId,
      author_id: user.id,
      author_nickname: user.nickname,
      author_emoji: user.nickname_emoji,
      content,
    });

    const publicComment: PublicComment = {
      id: created.id,
      post_id: created.post_id,
      parent_id: created.parent_id,
      author_nickname: created.author_nickname,
      author_emoji: created.author_emoji,
      content: created.content,
      created_at: created.created_at,
      is_mine: true,
    };

    return NextResponse.json({ comment: publicComment }, { status: 201 });
  } catch (err) {
    console.error("POST /api/posts/[id]/comments error:", err);
    return NextResponse.json(
      { error: "댓글 등록 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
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

    const { id: postId } = await context.params;
    const body = await req.json();
    const commentId = typeof body.comment_id === "string" ? body.comment_id : "";
    if (!commentId) {
      return NextResponse.json({ error: "댓글 ID가 필요합니다." }, { status: 400 });
    }

    const comments = await db.getCommentsForPost(postId);
    const target = comments.find((c) => c.id === commentId);
    if (!target) {
      return NextResponse.json({ error: "댓글을 찾을 수 없습니다." }, { status: 404 });
    }

    const user = await db.getUserById(session.userId);
    if (target.author_id !== session.userId && !user?.is_admin) {
      return NextResponse.json({ error: "삭제 권한이 없습니다." }, { status: 403 });
    }

    await db.deleteComment(commentId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/posts/[id]/comments error:", err);
    return NextResponse.json(
      { error: "댓글 삭제 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
