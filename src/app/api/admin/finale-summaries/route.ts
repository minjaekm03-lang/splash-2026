import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ADMIN_NAME } from "@/lib/constants";
import { db } from "@/lib/db";
import { computeOverallStandings } from "@/lib/overallStandings";

async function getAdminFromSession() {
  const session = await getSession();
  if (!session) {
    return {
      error: NextResponse.json(
        { error: "로그인이 필요합니다." },
        { status: 401 }
      ),
    };
  }
  const user = await db.getUserById(session.userId);
  if (!user || !user.is_admin || user.name !== ADMIN_NAME) {
    return {
      error: NextResponse.json(
        { error: "관리자(김민재)만 한 줄 총평을 관리할 수 있습니다." },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function GET() {
  try {
    const { error } = await getAdminFromSession();
    if (error) return error;

    const [results, summaries] = await Promise.all([
      db.computeResults(),
      db.getFinaleSummaries(),
    ]);
    const { standings } = computeOverallStandings(results, summaries);

    return NextResponse.json({
      standings,
      summaries,
    });
  } catch (err) {
    console.error("GET /api/admin/finale-summaries error:", err);
    return NextResponse.json(
      { error: "최종 순위 한 줄 총평을 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const { user, error } = await getAdminFromSession();
    if (error || !user) return error!;

    const body = await req.json();
    const rawEntries = body?.entries;
    if (
      !rawEntries ||
      typeof rawEntries !== "object" ||
      Array.isArray(rawEntries)
    ) {
      return NextResponse.json(
        { error: "저장할 한 줄 총평 형식이 올바르지 않습니다." },
        { status: 400 }
      );
    }

    const entries: Record<string, string> = {};
    for (const [name, val] of Object.entries(
      rawEntries as Record<string, unknown>
    )) {
      if (typeof name !== "string" || !name || name.length > 40) continue;
      entries[name] = typeof val === "string" ? val : "";
    }

    const summaries = await db.updateFinaleSummaries(user.id, entries);
    return NextResponse.json({ summaries });
  } catch (err) {
    console.error("PATCH /api/admin/finale-summaries error:", err);
    return NextResponse.json(
      { error: "한 줄 총평 저장 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
