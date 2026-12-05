import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";


export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const settings = await db.getSettings();
    const user = await db.getUserById(session.userId);
    const isAdmin = Boolean(user?.is_admin);

    if (!settings.results_revealed && !isAdmin) {
      return NextResponse.json({
        revealed: false,
        voting_closed: settings.voting_closed,
        results: [],
      });
    }

    const results = await db.computeResults();
    return NextResponse.json({
      revealed: settings.results_revealed,
      previewAsAdmin: !settings.results_revealed && isAdmin,
      voting_closed: settings.voting_closed,
      results,
    });
  } catch (err) {
    console.error("GET /api/results error:", err);
    return NextResponse.json(
      { error: "결과를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}
