import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ALLOWED_MEMBERS, MANITO_VIEWERS, TEST_MEMBER_NAME } from "@/lib/constants";
import { db } from "@/lib/db";

/**
 * 홈 운영진 참여 현황 카드 — 누가 프로필·롤링페이퍼·투표를 "했는지/안 했는지"만 돌려준다.
 *
 * 카드와 이 응답은 김민재·원지영 두 사람의 메인화면에만 나가야 하므로, 목록을 만드는
 * 이 API도 두 사람의 세션에서만 응답한다. 다른 모임원(숨김 테스트 계정 포함)의 요청은
 * 403으로 막고, 명단·참여 여부를 한 줄도 내보내지 않는다.
 *
 * 익명 게시판·쪽지·버킷리스트 작성자 같은 익명 데이터는 여기서 다루지 않는다
 * (모임원 이름 + 세 가지 참여 여부뿐).
 */
export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const viewer = await db.getUserById(session.userId);
    if (
      !viewer ||
      viewer.name === TEST_MEMBER_NAME ||
      !MANITO_VIEWERS.includes(viewer.name)
    ) {
      return NextResponse.json(
        { error: "김민재, 원지영만 참여 현황을 볼 수 있어요." },
        { status: 403 }
      );
    }

    const [users, questions, votes, papers] = await Promise.all([
      db.getAllUsers(),
      db.getQuestions(),
      db.getAllVotes(),
      db.getRollingPapers(),
    ]);

    const userByName = new Map(users.map((u) => [u.name, u]));
    const memberNameSet = new Set<string>(ALLOWED_MEMBERS);
    const questionIdSet = new Set(questions.map((q) => q.id));
    const totalQuestions = questions.length;
    // 본인에게는 롤링페이퍼를 쓸 수 없으므로 한 사람이 쓸 수 있는 대상은 (모임원 수 - 1)명
    const totalRollingTargets = Math.max(ALLOWED_MEMBERS.length - 1, 0);

    // 투표: 사람마다 "답한 질문"의 가짓수 (같은 질문을 두 번 세지 않는다 · 지금 있는 질문만)
    const answeredByVoter = new Map<string, Set<string>>();
    for (const v of votes) {
      if (!questionIdSet.has(v.question_id)) continue;
      const set = answeredByVoter.get(v.voter_id) || new Set<string>();
      set.add(v.question_id);
      answeredByVoter.set(v.voter_id, set);
    }

    // 롤링페이퍼: 쓴 대상이 모임원인 경우만 (같은 사람에게 여러 장이면 1명)
    const rollingTargetsByAuthor = new Map<string, Set<string>>();
    for (const p of papers) {
      if (!memberNameSet.has(p.target_name)) continue;
      const set = rollingTargetsByAuthor.get(p.author_id) || new Set<string>();
      set.add(p.target_name);
      rollingTargetsByAuthor.set(p.author_id, set);
    }

    const members = ALLOWED_MEMBERS.map((name) => {
      const u = userByName.get(name);
      const rollingTargets = u ? rollingTargetsByAuthor.get(u.id) : undefined;
      // 방어적으로 본인 이름으로 된 대상은 세지 않는다
      const rollingCount = rollingTargets
        ? Array.from(rollingTargets).filter((t) => t !== name).length
        : 0;
      const answeredRaw = u ? answeredByVoter.get(u.id)?.size || 0 : 0;
      const votedCount =
        totalQuestions > 0 ? Math.min(answeredRaw, totalQuestions) : 0;
      return {
        name,
        registered: Boolean(u),
        // 프로필 카드 완성 여부
        profile: Boolean(u?.profile_completed),
        // 롤링페이퍼: 모임원 전원(본인 제외)에게 다 썼는지
        rolling: totalRollingTargets > 0 && rollingCount >= totalRollingTargets,
        rolling_count: rollingCount,
        rolling_total: totalRollingTargets,
        // 투표: 질문을 모두 마쳤는지 (아래 total_questions 기준)
        voted: totalQuestions > 0 && votedCount >= totalQuestions,
        voted_count: votedCount,
        total_questions: totalQuestions,
      };
    });

    return NextResponse.json({
      members,
      total_questions: totalQuestions,
      rolling_total: totalRollingTargets,
      totals: {
        members: members.length,
        // 상단 요약은 모두 "완료" 기준 인원수다
        profile: members.filter((m) => m.profile).length,
        rolling: members.filter((m) => m.rolling).length,
        voted: members.filter((m) => m.voted).length,
      },
    });
  } catch (err) {
    console.error("GET /api/participation error:", err);
    return NextResponse.json(
      { error: "참여 현황을 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}
