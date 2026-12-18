import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { MANITO_VIEWERS } from "@/lib/constants";
import { db } from "@/lib/db";
import { DEMO_RESULTS, DEMO_STANDINGS_SUMMARIES } from "@/lib/presentDemoData";
import { buildStandingsSummaryPayload } from "@/lib/standingsSummaries";

export const dynamic = "force-dynamic";

/**
 * 실시간 연동 모바일 발표(/present/live) 초기 데이터 API.
 * - ?demo=1 이면 실제 투표를 건드리지 않고 리허설용 가상 데이터(DEMO_RESULTS)로 동작한다.
 * - 컨트롤 권한(canControl): 김민재 · 원지영만 true
 * - 일반 시청자: isLive === true 일 때만 발표 데이터를 내려주어 시작 전 스포일러를 차단한다.
 */
export async function GET(req: Request) {
  try {
    const demo = new URL(req.url).searchParams.get("demo") === "1";

    const session = await getSession();
    const user = session ? await db.getUserById(session.userId) : null;
    const canControl = Boolean(
      user && (user.is_admin || MANITO_VIEWERS.includes(user.name))
    );

    const state = await db.getLiveStageState(demo);

    if (demo) {
      return NextResponse.json(
        {
          demo: true,
          canControl,
          controllerName: canControl && user ? user.name : null,
          state,
          results: canControl || state.isLive ? DEMO_RESULTS : [],
          standingsSummaries:
            canControl || state.isLive ? DEMO_STANDINGS_SUMMARIES : {},
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!canControl && !state.isLive) {
      return NextResponse.json(
        {
          demo: false,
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
        demo: false,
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
