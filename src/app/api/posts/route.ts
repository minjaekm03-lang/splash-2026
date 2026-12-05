import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import type { PublicPost } from "@/lib/types";


export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const [posts, allComments] = await Promise.all([
      db.getPosts(),
      db.getAllComments(),
    ]);

    const commentCountByPost = new Map<string, number>();
    for (const c of allComments) {
      commentCountByPost.set(c.post_id, (commentCountByPost.get(c.post_id) || 0) + 1);
    }

    const publicPosts: PublicPost[] = posts.map((p) => ({
      id: p.id,
      author_nickname: p.author_nickname,
      author_emoji: p.author_emoji,
      title: p.title,
      content: p.content,
      like_count: p.likes.length,
      liked_by_me: p.likes.includes(session.userId),
      comment_count: commentCountByPost.get(p.id) || 0,
      created_at: p.created_at,
      is_mine: p.author_id === session.userId,
    }));

    return NextResponse.json({ posts: publicPosts });
  } catch (err) {
    console.error("GET /api/posts error:", err);
    return NextResponse.json(
      { error: "게시글을 불러오지 못했습니다." },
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
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const content = typeof body.content === "string" ? body.content.trim() : "";

    if (!title || !content) {
      return NextResponse.json(
        { error: "제목과 내용을 모두 입력해 주세요." },
        { status: 400 }
      );
    }

    const created = await db.createPost({
      author_id: user.id,
      author_nickname: user.nickname,
      author_emoji: user.nickname_emoji,
      title,
      content,
    });

    const publicPost: PublicPost = {
      id: created.id,
      author_nickname: created.author_nickname,
      author_emoji: created.author_emoji,
      title: created.title,
      content: created.content,
      like_count: 0,
      liked_by_me: false,
      comment_count: 0,
      created_at: created.created_at,
      is_mine: true,
    };

    return NextResponse.json({ post: publicPost }, { status: 201 });
  } catch (err) {
    console.error("POST /api/posts error:", err);
    return NextResponse.json(
      { error: "글 작성 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
