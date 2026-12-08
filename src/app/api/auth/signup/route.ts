import { NextResponse } from "next/server";
import { ALLOWED_MEMBERS } from "@/lib/constants";
import { hashPin, setSessionCookie } from "@/lib/auth";
import { db, toPublicUser } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";
    const confirmPin =
      typeof body.confirmPin === "string" ? body.confirmPin.trim() : "";

    if (!ALLOWED_MEMBERS.includes(name)) {
      return NextResponse.json(
        { error: `수영모임 ${ALLOWED_MEMBERS.length}명 명단에 있는 이름만 가입할 수 있어요.` },
        { status: 400 }
      );
    }

    if (!/^\d{4}$/.test(pin)) {
      return NextResponse.json(
        { error: "비밀번호는 숫자 4자리로 입력해 주세요." },
        { status: 400 }
      );
    }

    if (pin !== confirmPin) {
      return NextResponse.json(
        { error: "비밀번호 확인이 일치하지 않습니다. 다시 확인해 주세요." },
        { status: 400 }
      );
    }

    const existing = await db.getUserByName(name);
    if (existing) {
      return NextResponse.json(
        { error: "이미 가입된 이름이에요! 로그인 탭에서 로그인해 주세요." },
        { status: 409 }
      );
    }

    const user = await db.createUser(name, hashPin(pin));
    await setSessionCookie({
      userId: user.id,
      name: user.name,
      isAdmin: user.is_admin,
    });

    return NextResponse.json({ user: toPublicUser(user) }, { status: 201 });
  } catch (err) {
    console.error("POST /api/auth/signup error:", err);
    return NextResponse.json(
      { error: "회원가입 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
