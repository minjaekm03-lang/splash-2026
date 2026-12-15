import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { MANITO_VIEWERS } from "@/lib/constants";
import { db } from "@/lib/db";
import { buildStandingsSummaryPayload } from "@/lib/standingsSummaries";

const PRESENT_PASSCODE = "2026";

async function buildPresentPayload() {
  const [results, manitoAssignments, storedSummaries] = await Promise.all([
    db.computeResults(),
    db.getAllManitoAssignments(),
    db.getStandingsSummaries(),
  ]);
  const standings = buildStandingsSummaryPayload(results, storedSummaries);
  return {
    unlocked: true,
    results,
    manitoAssignments,
    standingsSummaries: standings.summaries,
    standingsSummaryMeta: standings.meta,
  };
}

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ unlocked: false, results: [] });
    }
    const user = await db.getUserById(session.userId);
    const isOrganizer = Boolean(
      user && (user.is_admin || MANITO_VIEWERS.includes(user.name))
    );
    if (!isOrganizer) {
      return NextResponse.json({ unlocked: false, results: [] });
    }
    return NextResponse.json(await buildPresentPayload());
  } catch (err) {
    console.error("GET /api/present/unlock error:", err);
    return NextResponse.json({ unlocked: false, results: [] });
  }
}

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

    return NextResponse.json(await buildPresentPayload());
  } catch (err) {
    console.error("POST /api/present/unlock error:", err);
    return NextResponse.json(
      { error: "인증 처리 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
