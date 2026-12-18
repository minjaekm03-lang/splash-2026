import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ALLOWED_MEMBERS, MANITO_VIEWERS } from "@/lib/constants";
import { db } from "@/lib/db";

/**
 * 운영진(김민재·원지영) 전용 마니또 운영 API.
 *
 * GET   : 전체 배정표 + 참석/불참 + 공개 상태
 * POST  : 참석자 명단을 "스마트 최소 변경"으로 반영 (기존 배정은 최대한 유지)
 * PATCH : 마니또 공개/비공개 전환 (배정 데이터는 건드리지 않음)
 *
 * 다른 모임원과 숨김 테스트 계정은 403 — 배정표·참석자 명단을 한 줄도 내보내지 않는다.
 * 홈의 `참석·마니또` 탭이 이 API를 쓴다.
 */
async function requireViewer() {
  const session = await getSession();
  if (!session) return null;
  const user = await db.getUserById(session.userId);
  if (!user || !MANITO_VIEWERS.includes(user.name)) return null;
  return user;
}

function poolState(assignments: { giver_name: string }[]) {
  const participantSet = new Set(assignments.map((a) => a.giver_name));
  return {
    participants: ALLOWED_MEMBERS.filter((name) => participantSet.has(name)),
    excluded: ALLOWED_MEMBERS.filter((name) => !participantSet.has(name)),
  };
}

export async function GET() {
  try {
    const user = await requireViewer();
    if (!user) {
      return NextResponse.json(
        { error: "김민재, 원지영만 전체 마니또 배정표를 볼 수 있어요." },
        { status: 403 }
      );
    }

    const assignments = await db.getAllManitoAssignments();
    const { participants, excluded } = poolState(assignments);

    return NextResponse.json({
      assignments,
      participants,
      excluded,
      // 운영진 전용 배정표이므로 비공개 상태여도 계속 열람 가능.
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

/** 참석자 명단을 스마트 최소 변경으로 반영한다 (전체 재섞기는 관리자 화면에서만). */
export async function POST(req: Request) {
  try {
    const user = await requireViewer();
    if (!user) {
      return NextResponse.json(
        { error: "김민재, 원지영만 마니또 참석자를 바꿀 수 있어요." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    const raw = Array.isArray(body?.participants) ? (body.participants as unknown[]) : null;
    if (!raw) {
      return NextResponse.json({ error: "참석자 명단이 필요합니다." }, { status: 400 });
    }

    const filtered = raw.filter(
      (n): n is string => typeof n === "string" && ALLOWED_MEMBERS.includes(n)
    );
    const participants = Array.from(new Set<string>(filtered));
    if (participants.length < 2) {
      return NextResponse.json(
        { error: "마니또 참석자는 최소 2명 이상이어야 합니다!" },
        { status: 400 }
      );
    }

    const res = await db.updateManitoParticipantsSmart(participants);
    const state = poolState(res.assignments);
    const changedSummary =
      res.changedExisting.length > 0
        ? `기존 멤버 중 마니또가 바뀐 사람: ${res.changedExisting.join(", ")}`
        : "기존 멤버 중 마니또가 바뀐 사람이 없습니다!";

    return NextResponse.json({
      ok: true,
      mode: "smart",
      count: res.assignments.length,
      ...state,
      changedExisting: res.changedExisting,
      addedMembers: res.addedMembers,
      removedMembers: res.removedMembers,
      message: `참석자 ${res.assignments.length}명 반영 완료! (${changedSummary})`,
    });
  } catch (err) {
    console.error("POST /api/manito/all error:", err);
    return NextResponse.json(
      { error: "마니또 참석자를 반영하지 못했습니다." },
      { status: 500 }
    );
  }
}

/** 마니또 공개/비공개 전환 — 배정표는 그대로 두고 전역 설정만 바꾼다. */
export async function PATCH(req: Request) {
  try {
    const user = await requireViewer();
    if (!user) {
      return NextResponse.json(
        { error: "김민재, 원지영만 마니또 공개 상태를 바꿀 수 있어요." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    if (typeof body?.manito_revealed !== "boolean") {
      return NextResponse.json(
        { error: "공개 상태 값이 필요합니다." },
        { status: 400 }
      );
    }

    const revealed = body.manito_revealed as boolean;
    await db.updateExtraFlags(user.id, { manito_revealed: revealed });
    const assignments = await db.getAllManitoAssignments();

    return NextResponse.json({
      ok: true,
      mode: "visibility",
      manito_revealed: revealed,
      count: assignments.length,
      ...poolState(assignments),
      message: revealed
        ? "🔓 마니또를 공개했어요! 이제 모임원이 각자 마니또를 확인할 수 있습니다."
        : "🔒 마니또를 비공개로 전환했어요. 모임원 화면에서는 확인할 수 없습니다.",
    });
  } catch (err) {
    console.error("PATCH /api/manito/all error:", err);
    return NextResponse.json(
      { error: "마니또 공개 상태를 바꾸지 못했습니다." },
      { status: 500 }
    );
  }
}
