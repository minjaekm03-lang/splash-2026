import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const assignment = await db.getManitoForMember(session.name);
    if (!assignment) {
      return NextResponse.json(
        { error: "마니또 배정 정보를 불러올 수 없습니다." },
        { status: 500 }
      );
    }

    const receiverUser = await db.getUserByName(assignment.receiver_name);

    return NextResponse.json({
      manito: {
        receiver_name: assignment.receiver_name,
        revealed: assignment.revealed,
        receiver_profile: receiverUser?.profile_completed
          ? {
              mbti: receiverUser.mbti,
              age: receiverUser.age,
              favorite_pool: receiverUser.favorite_pool,
              current_obsession: receiverUser.current_obsession,
              goal_2027: receiverUser.goal_2027,
            }
          : null,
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

    const assignment = await db.revealManitoForMember(session.name);
    if (!assignment) {
      return NextResponse.json(
        { error: "마니또 배정에 실패했습니다." },
        { status: 500 }
      );
    }

    const receiverUser = await db.getUserByName(assignment.receiver_name);

    return NextResponse.json({
      manito: {
        receiver_name: assignment.receiver_name,
        revealed: true,
        receiver_profile: receiverUser?.profile_completed
          ? {
              mbti: receiverUser.mbti,
              age: receiverUser.age,
              favorite_pool: receiverUser.favorite_pool,
              current_obsession: receiverUser.current_obsession,
              goal_2027: receiverUser.goal_2027,
            }
          : null,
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
