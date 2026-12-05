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
    let mode: "smart" | "reshuffle" = "reshuffle";

    try {
      const body = await req.json();
      if (body?.mode === "smart") {
        mode = "smart";
      }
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

    if (mode === "smart" && participants) {
      const res = await db.updateManitoParticipantsSmart(participants);
      const participantSet = new Set(res.assignments.map((a) => a.giver_name));
      const excluded = ALLOWED_MEMBERS.filter((name) => !participantSet.has(name));

      const changedSummary =
        res.changedExisting.length > 0
          ? `기존 멤버 중 마니또가 바뀐 사람: ${res.changedExisting.join(", ")}`
          : "기존 멤버 중 마니또가 바뀐 사람이 없습니다!";

      return NextResponse.json({
        ok: true,
        mode: "smart",
        count: res.assignments.length,
        participants: ALLOWED_MEMBERS.filter((name) => participantSet.has(name)),
        excluded,
        changedExisting: res.changedExisting,
        addedMembers: res.addedMembers,
        removedMembers: res.removedMembers,
        message: `참석자 ${res.assignments.length}명 반영 완료! (${changedSummary})`,
      });
    }

    const assignments = await db.reshuffleManitoAssignments(participants);
    const participantSet = new Set(assignments.map((a) => a.giver_name));
    const excluded = ALLOWED_MEMBERS.filter((name) => !participantSet.has(name));

    return NextResponse.json({
      ok: true,
      mode: "reshuffle",
      count: assignments.length,
      participants: ALLOWED_MEMBERS.filter((name) => participantSet.has(name)),
      excluded,
      changedExisting: [],
      addedMembers: [],
      removedMembers: [],
      message: `참석자 ${assignments.length}명 전체 마니또를 중복 없이 새로 섞었습니다!`,
    });
  } catch (err) {
    console.error("POST /api/admin/manito error:", err);
    return NextResponse.json(
      { error: "마니또 처리 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
