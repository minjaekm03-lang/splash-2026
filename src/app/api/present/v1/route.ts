import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ADMIN_NAME } from "@/lib/constants";
import { db } from "@/lib/db";
import { DEMO_RESULTS, DEMO_STANDINGS_SUMMARIES } from "@/lib/presentDemoData";
import { buildStandingsSummaryPayload } from "@/lib/standingsSummaries";

export const dynamic = "force-dynamic";

/**
 * 노트북 전체화면 발표용(V1) 전용 API — 오직 관리자 김민재 본인 계정만 접근 가능.
 * ?demo=1 이면 리허설용 가상 테스트 데이터를 내려준다.
 */
export async function GET(req: Request) {
  try {
    const demo = new URL(req.url).searchParams.get("demo") === "1";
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

    if (demo) {
      return NextResponse.json({
        authorized: true,
        demo: true,
        results: DEMO_RESULTS,
        standingsSummaries: DEMO_STANDINGS_SUMMARIES,
      });
    }

    const [results, storedSummaries] = await Promise.all([
      db.computeResults(),
      db.getStandingsSummaries(),
    ]);
    const standings = buildStandingsSummaryPayload(results, storedSummaries);

    return NextResponse.json({
      authorized: true,
      demo: false,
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
