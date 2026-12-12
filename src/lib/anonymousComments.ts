import { NextResponse } from "next/server";
import { getSession } from "./auth";
import { db, isBucketRow, isSuggestRow } from "./db";
import type { CommentRecord, PublicAnonymousComment } from "./types";
import { isTestAccountName, testModeWriteBlocked } from "./testMode";

/**
 * 버킷리스트·익명 건의함 댓글 공용 처리.
 *
 * 두 공간은 작성자(닉네임·동물 이모지)를 드러내지 않는 완전 익명 공간이므로,
 * 댓글도 작성자 정보를 응답에 담지 않는다. 내려주는 것은
 * { id, content, created_at, is_mine } 네 가지뿐이다.
 * (author_id는 저장은 하되 본인 댓글 삭제 판별에만 서버 안에서 쓴다)
 */

export type AnonymousBoardKind = "bucket" | "suggest";

export const ANONYMOUS_COMMENT_MAX = 200;

function matchesKind(
  post: { title?: string | null } | null,
  kind: AnonymousBoardKind
): boolean {
  if (!post) return false;
  return kind === "bucket" ? isBucketRow(post) : isSuggestRow(post);
}

export function toPublicAnonymousComment(
  comment: CommentRecord,
  viewerId: string
): PublicAnonymousComment {
  return {
    id: comment.id,
    content: comment.content,
    created_at: comment.created_at,
    is_mine: comment.author_id === viewerId,
  };
}

/** 글 id별 익명 댓글 목록으로 묶는다(작성 시간 오름차순 유지). */
export function groupPublicAnonymousComments(
  comments: CommentRecord[],
  viewerId: string
): Map<string, PublicAnonymousComment[]> {
  const byPost = new Map<string, PublicAnonymousComment[]>();
  for (const c of comments) {
    const list = byPost.get(c.post_id) || [];
    list.push(toPublicAnonymousComment(c, viewerId));
    byPost.set(c.post_id, list);
  }
  return byPost;
}

export async function createAnonymousComment(
  req: Request,
  kind: AnonymousBoardKind
): Promise<NextResponse> {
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
    const postId = typeof body.post_id === "string" ? body.post_id.trim() : "";
    const content = typeof body.content === "string" ? body.content.trim() : "";

    if (!postId) {
      return NextResponse.json({ error: "항목 ID가 필요합니다." }, { status: 400 });
    }
    if (!content) {
      return NextResponse.json({ error: "댓글 내용을 입력해 주세요." }, { status: 400 });
    }
    if (content.length > ANONYMOUS_COMMENT_MAX) {
      return NextResponse.json(
        { error: `댓글은 ${ANONYMOUS_COMMENT_MAX}자 이내로 작성해 주세요!` },
        { status: 400 }
      );
    }

    const post = await db.getPostById(postId);
    if (!matchesKind(post, kind)) {
      return NextResponse.json({ error: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    const created = await db.createComment({
      post_id: postId,
      parent_id: null,
      author_id: user.id,
      author_nickname: user.nickname,
      author_emoji: user.nickname_emoji,
      content,
    });

    return NextResponse.json(
      { comment: toPublicAnonymousComment(created, session.userId) },
      { status: 201 }
    );
  } catch (err) {
    console.error(`POST anonymous comments (${kind}) error:`, err);
    return NextResponse.json(
      { error: "댓글 등록 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function deleteAnonymousComment(
  req: Request,
  kind: AnonymousBoardKind
): Promise<NextResponse> {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    if (isTestAccountName(session.name)) {
      return testModeWriteBlocked();
    }

    const body = await req.json();
    const postId = typeof body.post_id === "string" ? body.post_id.trim() : "";
    const commentId =
      typeof body.comment_id === "string" ? body.comment_id.trim() : "";

    if (!postId || !commentId) {
      return NextResponse.json(
        { error: "항목 ID와 댓글 ID가 필요합니다." },
        { status: 400 }
      );
    }

    const post = await db.getPostById(postId);
    if (!matchesKind(post, kind)) {
      return NextResponse.json({ error: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    const comments = await db.getCommentsForPost(postId);
    const target = comments.find((c) => c.id === commentId);
    if (!target) {
      return NextResponse.json({ error: "댓글을 찾을 수 없습니다." }, { status: 404 });
    }

    // 익명 공간에서는 관리자도 남의 댓글을 지울 수 없다 — 쓴 사람만 지울 수 있다.
    if (target.author_id !== session.userId) {
      return NextResponse.json(
        { error: "본인이 작성한 댓글만 삭제할 수 있어요." },
        { status: 403 }
      );
    }

    await db.deleteComment(commentId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(`DELETE anonymous comments (${kind}) error:`, err);
    return NextResponse.json(
      { error: "댓글 삭제 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
