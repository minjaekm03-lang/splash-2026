import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

const PRESENT_PASSCODE = "2026";
export const PRESENT_COOKIE_NAME = "splash_present_access";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const code = typeof body.code === "string" ? body.code.trim() : "";

    if (code !== PRESENT_PASSCODE) {
      return NextResponse.json(
        { error: "비밀번호가 올바르지 않습니다. 송년회 현장에서 공개되는 4자리를 입력해 주세요!" },
        { status: 401 }
      );
    }

    const cookieStore = await cookies();
    cookieStore.set(PRESENT_COOKIE_NAME, "unlocked_2026", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.VERCEL === "1",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    const results = await db.computeResults();
    return NextResponse.json({ unlocked: true, results });
  } catch (err) {
    console.error("POST /api/present/unlock error:", err);
    return NextResponse.json(
      { error: "인증 처리 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const cookieStore = await cookies();
    const unlocked = cookieStore.get(PRESENT_COOKIE_NAME)?.value === "unlocked_2026";
    if (!unlocked) {
      return NextResponse.json({ unlocked: false, results: [] });
    }
    const results = await db.computeResults();
    return NextResponse.json({ unlocked: true, results });
  } catch (err) {
    console.error("GET /api/present/unlock error:", err);
    return NextResponse.json(
      { error: "발표 데이터를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}
