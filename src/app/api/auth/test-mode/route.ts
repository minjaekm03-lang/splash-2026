import { NextResponse } from "next/server";
import {
  ADMIN_NAME,
  TEST_MEMBER_NAME,
  TEST_RETURN_MAX_AGE,
} from "@/lib/constants";
import {
  clearReturnCookie,
  getReturnUserId,
  getSession,
  setReturnCookie,
  setSessionCookie,
} from "@/lib/auth";
import { db, toPublicUser } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * 김민재 님 전용 숨김 테스트 모드 전환.
 * - enter: 김민재 관리자 세션일 때만. 숨김 테스트 계정(명단 밖, is_admin=false)으로 세션을
 *   바꾸고, 원래 계정으로 돌아올 수 있도록 HMAC 서명된 복귀 전용 쿠키를 함께 굽는다.
 * - exit: 테스트 계정 세션이고 복귀 쿠키의 서명·만료가 유효할 때만 원래 김민재 계정으로 돌린다.
 * 서명이 없으면 관리자 세션을 되살릴 수 없으므로 외부에서 권한을 가져갈 수 없다.
 */
export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    let action = "";
    try {
      const body = await req.json();
      action = typeof body?.action === "string" ? body.action.trim() : "";
    } catch {
      action = "";
    }

    if (action === "enter") {
      const me = await db.getUserById(session.userId);
      if (!me || !me.is_admin || me.name !== ADMIN_NAME) {
        return NextResponse.json(
          { error: "관리자(김민재)만 테스트 모드로 전환할 수 있어요." },
          { status: 403 }
        );
      }

      const testUser = await db.ensureTestUser();
      await setReturnCookie(me.id, TEST_RETURN_MAX_AGE);
      await setSessionCookie({
        userId: testUser.id,
        name: testUser.name,
        isAdmin: false,
      });

      return NextResponse.json({
        ok: true,
        mode: "test",
        user: toPublicUser(testUser),
      });
    }

    if (action === "exit") {
      const current = await db.getUserById(session.userId);
      if (!current || current.name !== TEST_MEMBER_NAME) {
        return NextResponse.json(
          { error: "테스트 모드에서만 내 계정으로 돌아갈 수 있어요." },
          { status: 403 }
        );
      }

      const returnUserId = await getReturnUserId();
      const admin = returnUserId ? await db.getUserById(returnUserId) : null;
      if (!returnUserId || !admin || admin.name !== ADMIN_NAME || !admin.is_admin) {
        await clearReturnCookie();
        return NextResponse.json(
          {
            error:
              "복귀 정보가 만료됐어요. 로그아웃한 뒤 김민재 계정으로 다시 로그인해 주세요.",
          },
          { status: 403 }
        );
      }

      await setSessionCookie({
        userId: admin.id,
        name: admin.name,
        isAdmin: admin.is_admin,
      });
      await clearReturnCookie();

      return NextResponse.json({
        ok: true,
        mode: "admin",
        user: toPublicUser(admin),
      });
    }

    return NextResponse.json(
      { error: "action은 enter 또는 exit이어야 합니다." },
      { status: 400 }
    );
  } catch (err) {
    console.error("POST /api/auth/test-mode error:", err);
    return NextResponse.json(
      { error: "테스트 모드 전환 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
