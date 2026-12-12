import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ALLOWED_MEMBERS, MANITO_VIEWERS } from "@/lib/constants";
import { db } from "@/lib/db";
import { isTestAccountName, testModeWriteBlocked } from "@/lib/testMode";


export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const settings = await db.getSettings();
    const isOrganizer =
      session.isAdmin || MANITO_VIEWERS.includes(session.name);

    if (!settings.awards_open && !isOrganizer) {
      return NextResponse.json({
        locked: true,
        previewAsOrganizer: false,
        questions: [],
        myVotes: [],
        settings,
      });
    }

    const [questions, myVotes] = await Promise.all([
      db.getQuestions(),
      db.getVotesByUser(session.userId),
    ]);

    return NextResponse.json({
      locked: false,
      previewAsOrganizer: !settings.awards_open && isOrganizer,
      questions,
      myVotes,
      settings,
    });
  } catch (err) {
    console.error("GET /api/votes error:", err);
    return NextResponse.json(
      { error: "투표 정보를 불러오지 못했습니다." },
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

    const settings = await db.getSettings();
    const isOrganizer =
      session.isAdmin || MANITO_VIEWERS.includes(session.name);
    if (!settings.awards_open && !isOrganizer) {
      return NextResponse.json(
        { error: "어워즈 투표는 아직 오픈 전이에요! 오픈 후 참여해 주세요." },
        { status: 403 }
      );
    }
    if (settings.voting_closed) {
      return NextResponse.json(
        { error: "관리자가 투표를 마감했습니다. 더 이상 수정할 수 없어요!" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const question_id = typeof body.question_id === "string" ? body.question_id : "";
    const target_name =
      typeof body.target_name === "string" ? body.target_name.trim() : null;
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";

    const questions = await db.getQuestions();
    const question = questions.find((q) => q.id === question_id);
    if (!question) {
      return NextResponse.json({ error: "질문을 찾을 수 없습니다." }, { status: 404 });
    }

    if (question.question_type === "member") {
      if (!target_name || !ALLOWED_MEMBERS.includes(target_name)) {
        return NextResponse.json(
          { error: "멤버를 한 명 선택해 주세요!" },
          { status: 400 }
        );
      }
      if (target_name === session.name) {
        return NextResponse.json(
          { error: "본인에게는 투표할 수 없어요! 다른 멤버를 선택해 주세요." },
          { status: 400 }
        );
      }
      if (!reason) {
        return NextResponse.json(
          { error: "간단한 설명/이유를 적어주세요!" },
          { status: 400 }
        );
      }
    } else {
      if (!reason) {
        return NextResponse.json(
          { error: "하고 싶은 말을 적어주세요!" },
          { status: 400 }
        );
      }
    }

    const saved = await db.upsertVote({
      question_id,
      voter_id: session.userId,
      target_name: question.question_type === "member" ? target_name : null,
      reason,
    });

    return NextResponse.json({ vote: saved });
  } catch (err) {
    console.error("POST /api/votes error:", err);
    return NextResponse.json(
      { error: "투표 저장 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
