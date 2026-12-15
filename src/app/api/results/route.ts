import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { MANITO_VIEWERS } from "@/lib/constants";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const settings = await db.getSettings();
    const user = await db.getUserById(session.userId);
    const canPreview = Boolean(
      user && (user.is_admin || MANITO_VIEWERS.includes(user.name))
    );

    if (!settings.results_revealed && !canPreview) {
      return NextResponse.json({
        revealed: false,
        voting_closed: settings.voting_closed,
        results: [],
      });
    }

    const [results, finaleSummaries] = await Promise.all([
      db.computeResults(),
      db.getFinaleSummaries(),
    ]);
    return NextResponse.json({
      revealed: settings.results_revealed,
      previewAsAdmin: !settings.results_revealed && canPreview,
      voting_closed: settings.voting_closed,
      results,
      finaleSummaries,
    });
  } catch (err) {
    console.error("GET /api/results error:", err);
    return NextResponse.json(
      { error: "결과를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}
