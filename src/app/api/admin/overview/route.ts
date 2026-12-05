import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ADMIN_NAME, ALLOWED_MEMBERS } from "@/lib/constants";
import { db, isSupabaseConfigured } from "@/lib/db";


export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const currentUser = await db.getUserById(session.userId);
    if (!currentUser || !currentUser.is_admin || currentUser.name !== ADMIN_NAME) {
      return NextResponse.json(
        { error: "관리자(김민재)만 접근할 수 있습니다." },
        { status: 403 }
      );
    }

    const [users, settings, questions, votes, posts] = await Promise.all([
      db.getAllUsers(),
      db.getSettings(),
      db.getQuestions(),
      db.getAllVotes(),
      db.getPosts(),
    ]);

    const userByName = new Map(users.map((u) => [u.name, u]));
    const votesByUser = new Map<string, number>();
    for (const v of votes) {
      votesByUser.set(v.voter_id, (votesByUser.get(v.voter_id) || 0) + 1);
    }

    const memberStatuses = ALLOWED_MEMBERS.map((name) => {
      const u = userByName.get(name);
      return {
        name,
        userId: u?.id || null,
        registered: Boolean(u),
        isAdmin: name === ADMIN_NAME,
        nickname: u?.nickname || null,
        nickname_emoji: u?.nickname_emoji || null,
        profile_completed: Boolean(u?.profile_completed),
        votes_completed: u ? votesByUser.get(u.id) || 0 : 0,
        total_questions: questions.length,
        created_at: u?.created_at || null,
      };
    });

    return NextResponse.json({
      settings,
      storageMode: isSupabaseConfigured() ? "supabase" : "local",
      stats: {
        totalMembers: ALLOWED_MEMBERS.length,
        registeredCount: users.length,
        profileCompletedCount: users.filter((u) => u.profile_completed).length,
        fullVotersCount: memberStatuses.filter(
          (m) => m.total_questions > 0 && m.votes_completed >= m.total_questions
        ).length,
        totalVotesCount: votes.length,
        totalPostsCount: posts.length,
      },
      memberStatuses,
      questions,
      posts: posts.map((p) => ({
        id: p.id,
        title: p.content || (p.image_url ? "[사진 게시글]" : p.title),
        author_nickname: p.author_nickname,
        author_emoji: p.author_emoji,
        like_count: p.likes.length,
        created_at: p.created_at,
      })),
    });
  } catch (err) {
    console.error("GET /api/admin/overview error:", err);
    return NextResponse.json(
      { error: "관리자 정보를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}
