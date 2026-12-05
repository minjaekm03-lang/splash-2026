import { NextResponse } from "next/server";
import { getSession, hashResetPin } from "@/lib/auth";
import { ADMIN_NAME } from "@/lib/constants";
import { db } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const admin = await db.getUserById(session.userId);
    if (!admin || !admin.is_admin || admin.name !== ADMIN_NAME) {
      return NextResponse.json(
        { error: "관리자(김민재)만 비밀번호를 초기화할 수 있습니다." },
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
