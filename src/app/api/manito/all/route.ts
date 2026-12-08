import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ALLOWED_MEMBERS, MANITO_VIEWERS } from "@/lib/constants";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const user = await db.getUserById(session.userId);
    if (!user || !MANITO_VIEWERS.includes(user.name)) {
      return NextResponse.json(
        { error: "김민재, 원지영만 전체 마니또 배정표를 볼 수 있어요." },
        { status: 403 }
      );
    }

    const assignments = await db.getAllManitoAssignments();
    const participantSet = new Set(assignments.map((a) => a.giver_name));
    const excluded = ALLOWED_MEMBERS.filter((name) => !participantSet.has(name));

    return NextResponse.json({
      assignments,
      participants: Array.from(participantSet),
      excluded,
      // 운영진(김민재 · 원지영) 전용 배정표이므로 비공개 상태여도 계속 열람 가능.
      // 현재 멤버 화면에 공개 중인지만 함께 알려준다.
      manito_revealed: await db.isManitoRevealed(),
    });
  } catch (err) {
    console.error("GET /api/manito/all error:", err);
    return NextResponse.json(
      { error: "전체 마니또 배정표를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}
