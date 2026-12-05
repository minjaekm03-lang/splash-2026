import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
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
        { error: "관리자(김민재)만 초기화할 수 있습니다." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const scope = body.scope === "full" ? "full" : "activity";

    await db.resetData(scope);

    return NextResponse.json({
      ok: true,
      scope,
      message:
        scope === "full"
          ? "전체 데이터 초기화 완료! (관리자 김민재 계정과 12개 질문만 유지)"
          : "투표·게시판·롤링페이퍼·쪽지 데이터 초기화 완료! (가입된 회원은 유지)",
    });
  } catch (err) {
    console.error("POST /api/admin/reset-data error:", err);
    return NextResponse.json(
      { error: "데이터 초기화 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
