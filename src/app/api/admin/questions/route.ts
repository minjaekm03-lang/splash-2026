import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ADMIN_NAME } from "@/lib/constants";
import { db } from "@/lib/db";
import type { QuestionType } from "@/lib/types";

async function requireAdmin() {
  const session = await getSession();
  if (!session) return null;
  const user = await db.getUserById(session.userId);
  if (!user || !user.is_admin || user.name !== ADMIN_NAME) return null;
  return user;
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "관리자 권한이 필요합니다." }, { status: 403 });
    }

    const body = await req.json();
    const text = typeof body.text === "string" ? body.text.trim() : "";
    const tag = typeof body.tag === "string" ? body.tag.trim().toUpperCase() : "SPECIAL AWARD";
    const question_type: QuestionType =
      body.question_type === "free" ? "free" : "member";
    const placeholder =
      typeof body.placeholder === "string" && body.placeholder.trim()
        ? body.placeholder.trim()
        : question_type === "free"
        ? "자유롭게 메시지를 남겨주세요!"
        : "간단한 설명을 적어주세요!";

    if (!text) {
      return NextResponse.json({ error: "질문 내용을 입력해 주세요." }, { status: 400 });
    }

    const created = await db.addQuestion({
      text,
      tag,
      question_type,
      placeholder,
    });

    return NextResponse.json({ question: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/admin/questions error:", err);
    return NextResponse.json(
      { error: "질문 추가 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "관리자 권한이 필요합니다." }, { status: 403 });
    }

    const body = await req.json();
    const id = typeof body.id === "string" ? body.id : "";
    if (!id) {
      return NextResponse.json({ error: "질문 ID가 필요합니다." }, { status: 400 });
    }

    await db.deleteQuestion(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/questions error:", err);
    return NextResponse.json(
      { error: "질문 삭제 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
