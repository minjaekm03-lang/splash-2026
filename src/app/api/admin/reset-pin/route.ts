import { NextResponse } from "next/server";
import { getSession, hashResetPin } from "@/lib/auth";
import { db } from "@/lib/db";
import { canResetMemberPins } from "@/lib/permissions";

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    // PIN 초기화는 김민재 님 본인 계정만 — 원지영 님·다른 모임원·테스트 계정은 403.
    const admin = await db.getUserById(session.userId);
    if (!canResetMemberPins(admin)) {
      return NextResponse.json(
        { error: "PIN 초기화는 김민재 계정만 할 수 있습니다." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const userId = typeof body.userId === "string" ? body.userId : "";
    const newPin =
      typeof body.newPin === "string" && /^\d{4}$/.test(body.newPin.trim())
        ? body.newPin.trim()
        : "0000";

    if (!userId) {
      return NextResponse.json({ error: "대상 회원이 필요합니다." }, { status: 400 });
    }

    const target = await db.getUserById(userId);
    if (!target) {
      return NextResponse.json({ error: "회원을 찾을 수 없습니다." }, { status: 404 });
    }

    await db.updateUserPin(target.id, hashResetPin(newPin));
    return NextResponse.json({
      ok: true,
      name: target.name,
      resetPin: newPin,
    });
  } catch (err) {
    console.error("POST /api/admin/reset-pin error:", err);
    return NextResponse.json(
      { error: "비밀번호 초기화 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
