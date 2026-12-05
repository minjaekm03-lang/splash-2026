import { NextResponse } from "next/server";
import { ALLOWED_MEMBERS } from "@/lib/constants";
import { setSessionCookie, verifyPin } from "@/lib/auth";
import { db, toPublicUser } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";

    if (!ALLOWED_MEMBERS.includes(name)) {
      return NextResponse.json(
        { error: "명단에 없는 이름입니다." },
        { status: 400 }
      );
    }

    if (!/^\d{4}$/.test(pin)) {
      return NextResponse.json(
        { error: "비밀번호는 숫자 4자리입니다." },
        { status: 400 }
      );
    }

    const user = await db.getUserByName(name);
    if (!user) {
      return NextResponse.json(
        { error: "아직 가입하지 않은 이름이에요! 먼저 회원가입을 진행해 주세요." },
        { status: 404 }
      );
    }

    if (!verifyPin(pin, user.pin_hash)) {
      return NextResponse.json(
        { error: "비밀번호가 틀렸습니다. 잊으셨다면 관리자(김민재)에게 초기화를 요청해 주세요." },
        { status: 401 }
      );
    }

    await setSessionCookie({
      userId: user.id,
      name: user.name,
      isAdmin: user.is_admin,
    });

    return NextResponse.json({ user: toPublicUser(user) });
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    return NextResponse.json(
      { error: "로그인 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
