import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ADMIN_NAME } from "@/lib/constants";
import { db } from "@/lib/db";
import { buildStandingsSummaryPayload } from "@/lib/standingsSummaries";

/**
 * 노트북 전체화면 발표용(V1) 전용 API — 오직 관리자 김민재 본인 계정만 접근 가능.
 * 원지영 님을 포함한 일반 모임원·테스트 계정·비로그인 사용자는 모두 403으로 차단한다.
 */
export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { authorized: false, error: "로그인이 필요합니다." },
        { status: 401 }
      );
    }

    const user = await db.getUserById(session.userId);
    const isKimMinjae = Boolean(user && user.is_admin && user.name === ADMIN_NAME);
    if (!isKimMinjae) {
      return NextResponse.json(
        {
          authorized: false,
          error: "김민재 전용 노트북 발표 화면입니다.",
        },
        { status: 403 }
      );
    }

    const [results, storedSummaries] = await Promise.all([
      db.computeResults(),
      db.getStandingsSummaries(),
    ]);
    const standings = buildStandingsSummaryPayload(results, storedSummaries);

    return NextResponse.json({
      authorized: true,
      results,
      standingsSummaries: standings.summaries,
    });
  } catch (err) {
    console.error("GET /api/present/v1 error:", err);
    return NextResponse.json(
      { authorized: false, error: "발표 데이터를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}
