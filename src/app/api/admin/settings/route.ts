import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ADMIN_NAME } from "@/lib/constants";
import { db } from "@/lib/db";

export async function PATCH(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const user = await db.getUserById(session.userId);
    if (!user || !user.is_admin || user.name !== ADMIN_NAME) {
      return NextResponse.json(
        { error: "관리자(김민재)만 설정을 변경할 수 있습니다." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const partial: { voting_closed?: boolean; results_revealed?: boolean } = {};
    if (typeof body.voting_closed === "boolean") {
      partial.voting_closed = body.voting_closed;
    }
    if (typeof body.results_revealed === "boolean") {
      partial.results_revealed = body.results_revealed;
    }

    const extraPartial: Partial<{
      rolling_papers_revealed: boolean;
      awards_open: boolean;
      minigames_open: boolean;
      manito_revealed: boolean;
      live_banner_open: boolean;
    }> = {};
    if (typeof body.rolling_papers_revealed === "boolean") {
      extraPartial.rolling_papers_revealed = body.rolling_papers_revealed;
    }
    if (typeof body.awards_open === "boolean") {
      extraPartial.awards_open = body.awards_open;
    }
    if (typeof body.minigames_open === "boolean") {
      extraPartial.minigames_open = body.minigames_open;
    }
    if (typeof body.manito_revealed === "boolean") {
      extraPartial.manito_revealed = body.manito_revealed;
    }
    if (typeof body.live_banner_open === "boolean") {
      extraPartial.live_banner_open = body.live_banner_open;
    }

    if (Object.keys(extraPartial).length > 0) {
      await db.updateExtraFlags(user.id, extraPartial);
    }

    const settings =
      Object.keys(partial).length > 0
        ? await db.updateSettings(partial)
        : await db.getSettings();
    return NextResponse.json({ settings });
  } catch (err) {
    console.error("PATCH /api/admin/settings error:", err);
    return NextResponse.json(
      { error: "설정 저장 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
