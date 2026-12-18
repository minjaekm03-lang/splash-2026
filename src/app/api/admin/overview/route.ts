import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ADMIN_NAME, ALLOWED_MEMBERS, TEST_MEMBER_NAME } from "@/lib/constants";
import { db, isSupabaseConfigured } from "@/lib/db";
import { canResetMemberPins } from "@/lib/permissions";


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

    const [users, settings, questions, votes, posts, rollingPapers] = await Promise.all([
      db.getAllUsers(),
      db.getSettings(),
      db.getQuestions(),
      db.getAllVotes(),
      db.getPosts(),
      db.getRollingPapers(),
    ]);

    const userByName = new Map(users.map((u) => [u.name, u]));
    // 숨김 테스트 계정은 모임원 집계에 넣지 않는다 (명단·가입 수·프로필 완료 수 전부).
    const memberUsers = users.filter((u) => u.name !== TEST_MEMBER_NAME);
    const votesByUser = new Map<string, number>();
    for (const v of votes) {
      votesByUser.set(v.voter_id, (votesByUser.get(v.voter_id) || 0) + 1);
    }

    // 롤링페이퍼: 본인에게는 쓸 수 없으므로 한 사람이 쓸 수 있는 대상은 (모임원 수 - 1)명.
    // 작성 건수는 홈 카드와 같은 기준(중복 제거한 대상 인원)으로 세어 `n/12`가 그대로 완료율이 된다.
    const totalRollingTargets = Math.max(ALLOWED_MEMBERS.length - 1, 0);
    const memberNameSet = new Set<string>(ALLOWED_MEMBERS);
    const rollingTargetsByAuthor = new Map<string, Set<string>>();
    for (const p of rollingPapers) {
      // 명단 밖(숨김 테스트 계정 등) 대상 롤링페이퍼는 집계에서 뺀다 — GET /api/rolling-papers와 같은 규칙.
      if (!memberNameSet.has(p.target_name)) continue;
      const targets = rollingTargetsByAuthor.get(p.author_id) || new Set<string>();
      targets.add(p.target_name);
      rollingTargetsByAuthor.set(p.author_id, targets);
    }

    // 익명성 보장: 실명과 익명 닉네임을 이어 줄 수 있는 값은 응답에 담지 않는다.
    // (관리자 화면에서도 누가 어떤 익명 닉네임인지 알 수 없어야 한다)
    const memberStatuses = ALLOWED_MEMBERS.map((name) => {
      const u = userByName.get(name);
      return {
        name,
        userId: u?.id || null,
        registered: Boolean(u),
        isAdmin: name === ADMIN_NAME,
        profile_completed: Boolean(u?.profile_completed),
        votes_completed: u ? votesByUser.get(u.id) || 0 : 0,
        total_questions: questions.length,
        rolling_written: u ? rollingTargetsByAuthor.get(u.id)?.size || 0 : 0,
        total_rolling_targets: totalRollingTargets,
        created_at: u?.created_at || null,
      };
    });

    return NextResponse.json({
      settings,
      storageMode: isSupabaseConfigured() ? "supabase" : "local",
      // 화면이 버튼을 그릴지 말지도 서버 판단을 그대로 따른다 (PIN 초기화 = 김민재 전용)
      canResetPin: canResetMemberPins(currentUser),
      stats: {
        totalMembers: ALLOWED_MEMBERS.length,
        registeredCount: memberUsers.length,
        profileCompletedCount: memberUsers.filter((u) => u.profile_completed).length,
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
        // 글 삭제는 글쓴이 본인만 하므로, 관리자 화면도 본인 글에만 삭제 버튼을 둔다
        is_mine: p.author_id === session.userId,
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
