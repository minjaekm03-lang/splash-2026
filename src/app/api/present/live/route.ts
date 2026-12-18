import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { buildStandingsSummaryPayload } from "@/lib/standingsSummaries";

export const dynamic = "force-dynamic";

/**
 * 실시간 연동 모바일 발표(/present/live) 초기 데이터 API.
 * - 컨트롤 권한(canControl): 로그인한 모든 모임원 true (발표 슬라이드 조작 권한)
 * - 라이브가 꺼져 있어도 로그인한 모임원은 각자 화면에서 결과 슬라이드를 독립적으로 넘겨 본다.
 * - 비로그인 시청자: isLive === true 일 때만 발표 데이터를 내려주어 스포일러를 차단한다.
 */
export async function GET() {
  try {
    const session = await getSession();
    const user = session ? await db.getUserById(session.userId) : null;
    const canControl = Boolean(user);

    const state = await db.getLiveStageState(false);

    if (!canControl && !state.isLive) {
      return NextResponse.json(
        {
          canControl: false,
          controllerName: null,
          state,
          results: [],
          standingsSummaries: {},
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const [results, storedSummaries] = await Promise.all([
      db.computeResults(),
      db.getStandingsSummaries(),
    ]);
    const standings = buildStandingsSummaryPayload(results, storedSummaries);

    return NextResponse.json(
      {
        canControl,
        controllerName: canControl && user ? user.name : null,
        state,
        results,
        standingsSummaries: standings.summaries,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("GET /api/present/live error:", err);
    return NextResponse.json(
      { error: "라이브 발표 데이터를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}
