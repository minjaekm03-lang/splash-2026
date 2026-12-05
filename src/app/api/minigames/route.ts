import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ADMIN_NAME } from "@/lib/constants";
import { db } from "@/lib/db";
import type {
  CustomChosungQuiz,
  CustomDrinkCard,
  DrinkCardCategory,
  MiniGameConfig,
} from "@/lib/minigameDefaults";

export const dynamic = "force-dynamic";

const ALLOWED_CARD_TYPES: DrinkCardCategory[] = [
  "진실 토크",
  "지목 게임",
  "미션 · 원샷",
  "단체 건배",
];

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }
    const config = await db.getMiniGameConfig();
    return NextResponse.json({ config });
  } catch (err) {
    console.error("GET /api/minigames error:", err);
    return NextResponse.json(
      { error: "미니게임 데이터를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }
    const user = await db.getUserById(session.userId);
    if (!user || !user.is_admin || user.name !== ADMIN_NAME) {
      return NextResponse.json(
        { error: "관리자(김민재)만 미니게임 질문을 편집할 수 있습니다." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const rawCards = Array.isArray(body.cards) ? body.cards : [];
    const rawTopics = Array.isArray(body.bombTopics) ? body.bombTopics : [];
    const rawQuizzes = Array.isArray(body.chosungQuizzes)
      ? body.chosungQuizzes
      : [];

    const cards: CustomDrinkCard[] = rawCards
      .filter(
        (c: unknown): c is Record<string, unknown> =>
          Boolean(c) && typeof c === "object"
      )
      .map((c: Record<string, unknown>, idx: number) => ({
        id: typeof c.id === "string" && c.id ? c.id : `card-${Date.now()}-${idx}`,
        type: ALLOWED_CARD_TYPES.includes(c.type as DrinkCardCategory)
          ? (c.type as DrinkCardCategory)
          : "진실 토크",
        text: typeof c.text === "string" ? c.text.trim() : "",
        sub: typeof c.sub === "string" ? c.sub.trim() : "",
      }))
      .filter((c: CustomDrinkCard) => c.text.length > 0);

    const bombTopics: string[] = rawTopics
      .filter((t: unknown): t is string => typeof t === "string")
      .map((t: string) => t.trim())
      .filter((t: string) => t.length > 0);

    const chosungQuizzes: CustomChosungQuiz[] = rawQuizzes
      .filter(
        (q: unknown): q is Record<string, unknown> =>
          Boolean(q) && typeof q === "object"
      )
      .map((q: Record<string, unknown>, idx: number) => ({
        id: typeof q.id === "string" && q.id ? q.id : `quiz-${Date.now()}-${idx}`,
        chosung: typeof q.chosung === "string" ? q.chosung.trim() : "",
        hint: typeof q.hint === "string" ? q.hint.trim() : "",
        answer: typeof q.answer === "string" ? q.answer.trim() : "",
      }))
      .filter(
        (q: CustomChosungQuiz) => q.chosung.length > 0 && q.answer.length > 0
      );

    const config: MiniGameConfig = { cards, bombTopics, chosungQuizzes };
    const saved = await db.saveMiniGameConfig(user.id, config);
    return NextResponse.json({ ok: true, config: saved });
  } catch (err) {
    console.error("PUT /api/minigames error:", err);
    return NextResponse.json(
      { error: "미니게임 저장 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
