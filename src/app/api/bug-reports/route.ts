import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { BUG_REPORT_SCREENS } from "@/lib/constants";
import { isTestAccountName, testModeWriteBlocked } from "@/lib/testMode";
import type { BugReport } from "@/lib/types";

export const dynamic = "force-dynamic";

const CONTENT_MAX = 500;

/** 요청자가 관리자인지 (세션 서명 + DB 실제 권한 둘 다 확인) */
async function requireAdmin() {
  const session = await getSession();
  if (!session) return { session: null, admin: null };
  const user = await db.getUserById(session.userId);
  if (!user || !user.is_admin) return { session, admin: null };
  return { session, admin: user };
}

/**
 * 관리자(김민재)만 앱 오류 신고 전체 목록을 본다.
 * 챗(포근이) 알림도 이 응답의 open_count / reports를 보고 미해결 건을 확인한다.
 */
export async function GET() {
  try {
    const { session, admin } = await requireAdmin();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }
    if (!admin) {
      return NextResponse.json(
        { error: "관리자만 앱 오류 신고를 볼 수 있습니다." },
        { status: 403 }
      );
    }

    const reports = await db.getBugReports();
    const openReports = reports.filter((r) => r.status === "open");
    return NextResponse.json({
      reports,
      total_count: reports.length,
      open_count: openReports.length,
    });
  } catch (err) {
    console.error("GET /api/bug-reports error:", err);
    return NextResponse.json(
      { error: "앱 오류 신고를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

/** 로그인한 모임원이 앱 오류 신고를 남긴다 (테스트 계정은 403). */
export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    if (isTestAccountName(session.name)) {
      return testModeWriteBlocked();
    }

    const body = await req.json().catch(() => ({}));
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const rawScreen = typeof body.screen === "string" ? body.screen.trim() : "";
    const screen = (BUG_REPORT_SCREENS as readonly string[]).includes(rawScreen)
      ? rawScreen
      : "기타";

    if (content.length < 2) {
      return NextResponse.json(
        { error: "오류 내용을 2자 이상 적어 주세요!" },
        { status: 400 }
      );
    }
    if (content.length > CONTENT_MAX) {
      return NextResponse.json(
        { error: `${CONTENT_MAX}자 이내로 적어 주세요!` },
        { status: 400 }
      );
    }

    const user = await db.getUserById(session.userId);
    if (!user) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const report = await db.createBugReport({
      reporter_id: user.id,
      reporter_name: user.name,
      reporter_nickname: user.nickname,
      screen,
      content,
    });

    return NextResponse.json({ report }, { status: 201 });
  } catch (err) {
    console.error("POST /api/bug-reports error:", err);
    return NextResponse.json(
      { error: "앱 오류 신고를 접수하지 못했습니다." },
      { status: 500 }
    );
  }
}

/** 관리자만 처리 상태를 바꾼다 (해결 완료 ↔ 다시 열기). */
export async function PATCH(req: Request) {
  try {
    const { session, admin } = await requireAdmin();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }
    if (!admin) {
      return NextResponse.json(
        { error: "관리자만 처리할 수 있습니다." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const id = typeof body.id === "string" ? body.id : "";
    const status = body.status === "resolved" ? "resolved" : "open";
    if (!id) {
      return NextResponse.json({ error: "신고 ID가 필요합니다." }, { status: 400 });
    }

    const updated: BugReport | null = await db.setBugReportStatus(id, status);
    if (!updated) {
      return NextResponse.json(
        { error: "이미 지워졌거나 없는 신고입니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ report: updated });
  } catch (err) {
    console.error("PATCH /api/bug-reports error:", err);
    return NextResponse.json(
      { error: "처리 상태를 바꾸지 못했습니다." },
      { status: 500 }
    );
  }
}

/** 관리자만 신고를 지운다. */
export async function DELETE(req: Request) {
  try {
    const { session, admin } = await requireAdmin();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }
    if (!admin) {
      return NextResponse.json(
        { error: "관리자만 지울 수 있습니다." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const id = typeof body.id === "string" ? body.id : "";
    if (!id) {
      return NextResponse.json({ error: "신고 ID가 필요합니다." }, { status: 400 });
    }

    const removed = await db.deleteBugReport(id);
    if (!removed) {
      return NextResponse.json(
        { error: "이미 지워졌거나 없는 신고입니다." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/bug-reports error:", err);
    return NextResponse.json(
      { error: "신고를 지우지 못했습니다." },
      { status: 500 }
    );
  }
}
