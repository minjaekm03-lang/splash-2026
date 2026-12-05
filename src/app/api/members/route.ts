import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ADMIN_NAME, ALLOWED_MEMBERS, getMemberThemeIndex } from "@/lib/constants";
import { db } from "@/lib/db";
import type { MemberCardData } from "@/lib/types";


export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const users = await db.getAllUsers();
    const byName = new Map(users.map((u) => [u.name, u]));

    const members: MemberCardData[] = ALLOWED_MEMBERS.map((name) => {
      const u = byName.get(name);
      return {
        name,
        registered: Boolean(u),
        profile_completed: Boolean(u?.profile_completed),
        mbti: u?.mbti || "",
        age: u?.age || "",
        favorite_pool: u?.favorite_pool || "",
        current_obsession: u?.current_obsession || "",
        goal_2027: u?.goal_2027 || "",
        card_theme: u?.card_theme ?? getMemberThemeIndex(name),
        is_admin: name === ADMIN_NAME,
      };
    });

    return NextResponse.json({ members });
  } catch (err) {
    console.error("GET /api/members error:", err);
    return NextResponse.json(
      { error: "멤버 카드를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}
