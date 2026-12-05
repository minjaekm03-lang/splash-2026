import { NextResponse } from "next/server";
import { db } from "@/lib/db";

const PRESENT_PASSCODE = "2026";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const code = typeof body.code === "string" ? body.code.trim() : "";

    if (code !== PRESENT_PASSCODE) {
      return NextResponse.json(
        {
          error:
            "비밀번호가 일치하지 않습니다. 송년회 현장에서 공개되는 4자리를 입력해 주세요!",
        },
        { status: 401 }
      );
    }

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
