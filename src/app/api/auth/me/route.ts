import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db, isSupabaseConfigured, toPublicUser } from "@/lib/db";


export async function GET() {
  try {
    const session = await getSession();
    const settings = await db.getSettings();
    const storageMode = isSupabaseConfigured() ? "supabase" : "local";

    if (!session) {
      return NextResponse.json({ user: null, settings, storageMode });
    }

    const user = await db.getUserById(session.userId);
    if (!user) {
      return NextResponse.json({ user: null, settings, storageMode });
    }

    return NextResponse.json({
      user: toPublicUser(user),
      settings,
      storageMode,
    });
  } catch (err) {
    console.error("GET /api/auth/me error:", err);
    return NextResponse.json(
      { error: "세션 확인 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
