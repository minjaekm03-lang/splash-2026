import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { isTestAccountName, testModeWriteBlocked } from "@/lib/testMode";

const LOCKED_MESSAGE =
  "아직 마니또는 비공개예요. 불참자가 확정된 뒤 관리자가 공개하면 확인할 수 있어요.";

function receiverProfile(receiverUser: Awaited<ReturnType<typeof db.getUserByName>>) {
  return receiverUser?.profile_completed
    ? {
        mbti: receiverUser.mbti,
        age: receiverUser.age,
        favorite_pool: receiverUser.favorite_pool,
        current_obsession: receiverUser.current_obsession,
        goal_2027: receiverUser.goal_2027,
      }
    : null;
}

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const assignment = await db.getManitoForMember(session.name);

    // 전역 비공개 상태: 이미 확인(revealed)했던 사람도 API로는 받을 수 없다.
    if (!(await db.isManitoRevealed())) {
      return NextResponse.json({
        locked: true,
        excluded: !assignment,
        manito: null,
        message: LOCKED_MESSAGE,
      });
    }

    if (!assignment) {
      return NextResponse.json({ locked: false, excluded: true, manito: null });
    }

    const receiverUser = await db.getUserByName(assignment.receiver_name);

    return NextResponse.json({
      locked: false,
      excluded: false,
      manito: {
        receiver_name: assignment.receiver_name,
        revealed: assignment.revealed,
        receiver_profile: receiverProfile(receiverUser),
      },
    });
  } catch (err) {
    console.error("GET /api/manito error:", err);
    return NextResponse.json(
      { error: "마니또 정보를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    if (isTestAccountName(session.name)) {
      return testModeWriteBlocked();
    }

    // 전역 비공개 상태에서는 POST로도 뚫리지 않게 막는다 (revealed 마킹도 하지 않음)
    if (!(await db.isManitoRevealed())) {
      const existing = await db.getManitoForMember(session.name);
      return NextResponse.json({
        locked: true,
        excluded: !existing,
        manito: null,
        message: LOCKED_MESSAGE,
      });
    }

    const assignment = await db.revealManitoForMember(session.name);
    if (!assignment) {
      return NextResponse.json({ locked: false, excluded: true, manito: null });
    }

    const receiverUser = await db.getUserByName(assignment.receiver_name);

    return NextResponse.json({
      locked: false,
      excluded: false,
      manito: {
        receiver_name: assignment.receiver_name,
        revealed: true,
        receiver_profile: receiverProfile(receiverUser),
      },
    });
  } catch (err) {
    console.error("POST /api/manito error:", err);
    return NextResponse.json(
      { error: "마니또 확인 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
