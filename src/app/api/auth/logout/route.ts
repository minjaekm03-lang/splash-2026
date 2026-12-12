import { NextResponse } from "next/server";
import { clearReturnCookie, clearSessionCookie } from "@/lib/auth";

export async function POST() {
  await clearSessionCookie();
  // 테스트 모드로 들어와 있었다면 복귀용 쿠키도 함께 지운다 (찌꺼기 세션 방지)
  await clearReturnCookie();
  return NextResponse.json({ ok: true });
}
