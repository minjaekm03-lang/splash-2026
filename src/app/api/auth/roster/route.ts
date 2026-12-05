import { NextResponse } from "next/server";
import { ALLOWED_MEMBERS, getMemberThemeIndex } from "@/lib/constants";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const users = await db.getAllUsers();
    const registeredSet = new Set(users.map((u) => u.name));

    const roster = ALLOWED_MEMBERS.map((name) => ({
      name,
      registered: registeredSet.has(name),
      card_theme: getMemberThemeIndex(name),
    }));

    return NextResponse.json({ roster });
  } catch (err) {
    console.error("GET /api/auth/roster error:", err);
    return NextResponse.json(
      { error: "명단을 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}
