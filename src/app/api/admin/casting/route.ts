import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ADMIN_NAME, isCastingQuestion } from "@/lib/constants";
import { db } from "@/lib/db";
import type { CastingMetaEntry } from "@/lib/types";

/** 관리자(김민재)만 캐스팅 보드의 매칭 정보를 읽고 저장할 수 있다. */
async function getAdminFromSession() {
  const session = await getSession();
  if (!session) {
    return { error: NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 }) };
  }
  const user = await db.getUserById(session.userId);
  if (!user || !user.is_admin || user.name !== ADMIN_NAME) {
    return {
      error: NextResponse.json(
        { error: "관리자(김민재)만 캐스팅 보드를 관리할 수 있습니다." },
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

    const results = await db.computeResults();
    const casting = results.find((r) => isCastingQuestion(r.question));
    return NextResponse.json({
      cards: casting?.castingCards ?? [],
      totalVotes: casting?.totalVotes ?? 0,
    });
  } catch (err) {
    console.error("GET /api/admin/casting error:", err);
    return NextResponse.json(
      { error: "캐스팅 카드를 불러오지 못했습니다." },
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
    if (!rawEntries || typeof rawEntries !== "object" || Array.isArray(rawEntries)) {
      return NextResponse.json(
        { error: "저장할 카드 정보가 올바르지 않습니다." },
        { status: 400 }
      );
    }

    const entries: Record<string, CastingMetaEntry> = {};
    for (const [key, value] of Object.entries(rawEntries as Record<string, unknown>)) {
      if (typeof key !== "string" || !key || key.length > 120) continue;
      if (!value || typeof value !== "object") continue;
      const source = value as Record<string, unknown>;
      const field = (name: string) =>
        typeof source[name] === "string" ? (source[name] as string) : "";
      entries[key] = {
        matchedName: field("matchedName"),
        workTitle: field("workTitle"),
        kindLabel: field("kindLabel"),
        imageUrl: field("imageUrl"),
      };
    }

    const meta = await db.updateCastingMeta(user.id, entries);
    return NextResponse.json({ meta });
  } catch (err) {
    console.error("PATCH /api/admin/casting error:", err);
    return NextResponse.json(
      { error: "캐스팅 정보를 저장하는 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
