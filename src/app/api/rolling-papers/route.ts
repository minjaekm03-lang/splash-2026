import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ALLOWED_MEMBERS } from "@/lib/constants";
import { db } from "@/lib/db";
import { orderRollingPapersForBoard } from "@/lib/rollingPaperOrder";
import type { PublicRollingPaper } from "@/lib/types";
import { isTestAccountName, testModeWriteBlocked } from "@/lib/testMode";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const target = searchParams.get("target")?.trim() || undefined;

    const [allPapers, settings] = await Promise.all([
      db.getRollingPapers(),
      db.getSettings(),
    ]);
    const rollingRevealed = Boolean(settings.rolling_papers_revealed);

    const counts: Record<string, number> = {};
    for (const name of ALLOWED_MEMBERS) {
      counts[name] = 0;
    }
    for (const p of allPapers) {
      // 명단 밖(숨김 테스트 계정 등) 대상 롤링페이퍼는 집계·목록 어디에도 드러내지 않는다.
      if (!ALLOWED_MEMBERS.includes(p.target_name)) continue;
      counts[p.target_name] = (counts[p.target_name] || 0) + 1;
    }

    const filtered = target
      ? allPapers.filter((p) => p.target_name === target)
      : allPapers.filter((p) => ALLOWED_MEMBERS.includes(p.target_name));

    // 받는 사람(보드)마다 완전히 다른 순서로 섞는다 — 작성 시각 순서를 그대로 쓰면
    // 한 사람이 여러 보드에 남긴 메모가 모든 보드에서 같은 자리에 고정된다.
    // (같은 보드는 새로고침해도 순서가 유지되는 결정적 해시 정렬)
    const ordered = target
      ? orderRollingPapersForBoard(filtered, target)
      : ALLOWED_MEMBERS.flatMap((member) =>
          orderRollingPapersForBoard(
            filtered.filter((p) => p.target_name === member),
            member
          )
        );

    const papers: PublicRollingPaper[] = ordered.map((p) => {
      const isMine = p.author_id === session.userId;
      const locked = !rollingRevealed && !isMine;
      return {
        id: p.id,
        target_name: p.target_name,
        content: locked ? "" : p.content,
        color_index: p.color_index,
        created_at: p.created_at,
        is_mine: isMine,
        locked,
      };
    });

    return NextResponse.json({
      counts,
      papers,
      rolling_papers_revealed: rollingRevealed,
    });
  } catch (err) {
    console.error("GET /api/rolling-papers error:", err);
    return NextResponse.json(
      { error: "롤링페이퍼를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    if (isTestAccountName(session.name)) {
      return testModeWriteBlocked();
    }

    const body = await req.json();
    const target_name =
      typeof body.target_name === "string" ? body.target_name.trim() : "";
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const color_index =
      typeof body.color_index === "number" ? Math.abs(Math.floor(body.color_index)) % 8 : 0;

    if (!ALLOWED_MEMBERS.includes(target_name)) {
      return NextResponse.json(
        { error: "명단에 있는 멤버를 선택해 주세요." },
        { status: 400 }
      );
    }

    if (target_name === session.name) {
      return NextResponse.json(
        { error: "본인 롤링페이퍼에는 직접 작성할 수 없어요!" },
        { status: 400 }
      );
    }

    if (!content) {
      return NextResponse.json(
        { error: "메시지 내용을 입력해 주세요." },
        { status: 400 }
      );
    }

    const created = await db.createRollingPaper({
      target_name,
      author_id: session.userId,
      content,
      color_index,
    });

    const publicPaper: PublicRollingPaper = {
      id: created.id,
      target_name: created.target_name,
      content: created.content,
      color_index: created.color_index,
      created_at: created.created_at,
      is_mine: true,
    };

    return NextResponse.json({ paper: publicPaper }, { status: 201 });
  } catch (err) {
    console.error("POST /api/rolling-papers error:", err);
    return NextResponse.json(
      { error: "롤링페이퍼 작성 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    if (isTestAccountName(session.name)) {
      return testModeWriteBlocked();
    }

    const body = await req.json();
    const id = typeof body.id === "string" ? body.id : "";
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const rawColorIndex = body.color_index;

    if (!id) {
      return NextResponse.json({ error: "ID가 필요합니다." }, { status: 400 });
    }

    if (!content) {
      return NextResponse.json(
        { error: "메시지 내용을 입력해 주세요." },
        { status: 400 }
      );
    }

    if (typeof rawColorIndex !== "number" || !Number.isFinite(rawColorIndex)) {
      return NextResponse.json(
        { error: "스티커 색상을 선택해 주세요." },
        { status: 400 }
      );
    }

    const color_index = Math.abs(Math.floor(rawColorIndex)) % 8;

    const all = await db.getRollingPapers();
    const target = all.find((p) => p.id === id);
    if (!target) {
      return NextResponse.json({ error: "메시지를 찾을 수 없습니다." }, { status: 404 });
    }

    // 관리자라도 타인이 쓴 익명 롤링페이퍼의 내용은 바꿀 수 없다(익명성 보호).
    if (target.author_id !== session.userId) {
      return NextResponse.json(
        { error: "본인이 작성한 롤링페이퍼만 수정할 수 있습니다." },
        { status: 403 }
      );
    }

    const updated = await db.updateRollingPaper({
      id,
      author_id: session.userId,
      content,
      color_index,
    });

    if (!updated) {
      return NextResponse.json(
        { error: "롤링페이퍼를 수정하지 못했습니다." },
        { status: 500 }
      );
    }

    const publicPaper: PublicRollingPaper = {
      id: updated.id,
      target_name: updated.target_name,
      content: updated.content,
      color_index: updated.color_index,
      created_at: updated.created_at,
      is_mine: true,
    };

    return NextResponse.json({ paper: publicPaper });
  } catch (err) {
    console.error("PATCH /api/rolling-papers error:", err);
    return NextResponse.json(
      { error: "수정 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    if (isTestAccountName(session.name)) {
      return testModeWriteBlocked();
    }

    const body = await req.json();
    const id = typeof body.id === "string" ? body.id : "";
    if (!id) {
      return NextResponse.json({ error: "ID가 필요합니다." }, { status: 400 });
    }

    const all = await db.getRollingPapers();
    const target = all.find((p) => p.id === id);
    if (!target) {
      return NextResponse.json({ error: "메시지를 찾을 수 없습니다." }, { status: 404 });
    }

    if (target.author_id !== session.userId) {
      return NextResponse.json(
        { error: "본인이 작성한 롤링페이퍼만 삭제할 수 있습니다." },
        { status: 403 }
      );
    }

    await db.deleteRollingPaper(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/rolling-papers error:", err);
    return NextResponse.json(
      { error: "삭제 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
