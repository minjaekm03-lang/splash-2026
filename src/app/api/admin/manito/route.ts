import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ADMIN_NAME, ALLOWED_MEMBERS } from "@/lib/constants";
import { db } from "@/lib/db";

async function requireAdmin() {
  const session = await getSession();
  if (!session) return null;
  const user = await db.getUserById(session.userId);
  if (!user || !user.is_admin || user.name !== ADMIN_NAME) return null;
  return user;
}

export async function GET() {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "관리자 권한이 필요합니다." }, { status: 403 });
    }
    const assignments = await db.getAllManitoAssignments();
    const participantSet = new Set(assignments.map((a) => a.giver_name));
    const excluded = ALLOWED_MEMBERS.filter((name) => !participantSet.has(name));

    return NextResponse.json({
      assignments,
      participants: ALLOWED_MEMBERS.filter((name) => participantSet.has(name)),
      excluded,
    });
  } catch (err) {
    console.error("GET /api/admin/manito error:", err);
    return NextResponse.json(
      { error: "마니또 정보를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "관리자 권한이 필요합니다." }, { status: 403 });
    }

    let participants: string[] | undefined = undefined;
    try {
      const body = await req.json();
      if (Array.isArray(body?.participants)) {
        const filtered: string[] = (body.participants as unknown[]).filter(
          (n): n is string =>
            typeof n === "string" && ALLOWED_MEMBERS.includes(n)
        );
        const cleaned: string[] = Array.from(new Set<string>(filtered));
        if (cleaned.length < 2) {
          return NextResponse.json(
            { error: "마니또 참석자는 최소 2명 이상이어야 합니다!" },
            { status: 400 }
          );
        }
        participants = cleaned;
      }
    } catch {
      // Empty body = reshuffle current participants
    }

    const assignments = await db.reshuffleManitoAssignments(participants);
    const participantSet = new Set(assignments.map((a) => a.giver_name));
    const excluded = ALLOWED_MEMBERS.filter((name) => !participantSet.has(name));

    return NextResponse.json({
      ok: true,
      count: assignments.length,
      participants: ALLOWED_MEMBERS.filter((name) => participantSet.has(name)),
      excluded,
      message: `참석자 ${assignments.length}명으로 마니또를 중복 없이 새로 배정했습니다!`,
    });
  } catch (err) {
    console.error("POST /api/admin/manito error:", err);
    return NextResponse.json(
      { error: "마니또 재배정 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
