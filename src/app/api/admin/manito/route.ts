import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ADMIN_NAME } from "@/lib/constants";
import { db } from "@/lib/db";

async function requireAdmin() {
  const session = await getSession();
  if (!session) return null;
  const user = await db.getUserById(session.userId);
  if (!user || !user.is_admin || user.name !== ADMIN_NAME) return null;
  return user;
}

export async function GET() {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "관리자 권한이 필요합니다." }, { status: 403 });
    }
    const assignments = await db.getAllManitoAssignments();
    return NextResponse.json({ assignments });
  } catch (err) {
    console.error("GET /api/admin/manito error:", err);
    return NextResponse.json(
      { error: "마니또 배정표를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "관리자 권한이 필요합니다." }, { status: 403 });
    }
    const assignments = await db.reshuffleManitoAssignments();
    return NextResponse.json({
      ok: true,
      count: assignments.length,
      message: "15명 마니또를 중복 없이 새로 랜덤 배정했습니다!",
    });
  } catch (err) {
    console.error("POST /api/admin/manito error:", err);
    return NextResponse.json(
      { error: "마니또 재배정 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
