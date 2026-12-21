import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ALLOWED_MEMBERS } from "@/lib/constants";
import { db } from "@/lib/db";
import { canUseSwimVote } from "@/lib/permissions";
import {
  applySwimVoteChoice,
  buildSwimVoteResponse,
  emptySwimVoteFlags,
  getKstWeekend,
  normalizeSwimVotes,
  pruneSwimVoteStore,
  type SwimVoteChoice,
  type SwimVoteStore,
} from "@/lib/swimVote";

export const dynamic = "force-dynamic";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

/** 김민재 님 본인 세션일 때만 통과. 아니면 그 자리에서 401/403 응답을 돌려준다. */
async function requireSwimVoteUser() {
  const session = await getSession();
  if (!session) {
    return {
      error: NextResponse.json(
        { error: "로그인이 필요합니다." },
        { status: 401 }
      ),
    };
  }
  const user = await db.getUserById(session.userId);
  if (!user || !canUseSwimVote(user)) {
    return {
      error: NextResponse.json(
        { error: "김민재님만 볼 수 있어요." },
        { status: 403 }
      ),
    };
  }
  return { user };
}

function isSwimVoteChoice(value: unknown): value is SwimVoteChoice {
  return value === "sat" || value === "sun" || value === "absent";
}

/** 이번 주말(다가오는 토·일) 투표 현황 — 김민재 님만 조회할 수 있다. */
export async function GET() {
  try {
    const auth = await requireSwimVoteUser();
    if ("error" in auth) return auth.error;

    const store = await db.getSwimVoteStore();
    const response = buildSwimVoteResponse(store, getKstWeekend());
    return NextResponse.json(response, NO_STORE);
  } catch (err) {
    console.error("GET /api/swim-vote error:", err);
    return NextResponse.json(
      { error: "주말 수영 투표를 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

/**
 * 투표 토글 / 초기화 — 김민재 님만 쓸 수 있다.
 * body: { action: "toggle", member: 모임원 이름, choice: "sat" | "sun" | "absent" }
 *    또는 { action: "reset" } — 이번 주말 투표만 비운다.
 * 토·일은 복수 선택 가능, 불참은 단독. 다른 선택과의 자동 해제는 applySwimVoteChoice가 맡는다.
 */
export async function POST(req: Request) {
  try {
    const auth = await requireSwimVoteUser();
    if ("error" in auth) return auth.error;
    const user = auth.user;

    const body = (await req.json().catch(() => null)) as {
      action?: unknown;
      member?: unknown;
      choice?: unknown;
    } | null;
    const action = typeof body?.action === "string" ? body.action : "";

    const weekend = getKstWeekend();
    const store = await db.getSwimVoteStore();
    const current = store.weekends[weekend.key];
    const now = new Date().toISOString();

    if (action === "reset") {
      const nextStore: SwimVoteStore = {
        version: 1,
        weekends: {
          ...store.weekends,
          [weekend.key]: {
            votes: normalizeSwimVotes({}),
            updatedAt: now,
          },
        },
        updatedAt: now,
      };
      const saved = await db.saveSwimVoteStore(
        user.id,
        pruneSwimVoteStore(nextStore, weekend.key)
      );
      return NextResponse.json(
        buildSwimVoteResponse(saved, weekend),
        NO_STORE
      );
    }

    if (action === "toggle") {
      const member = typeof body?.member === "string" ? body.member.trim() : "";
      const choice = body?.choice;
      if (!ALLOWED_MEMBERS.includes(member)) {
        return NextResponse.json(
          { error: "모임원 명단에 없는 이름이에요." },
          { status: 400 }
        );
      }
      if (!isSwimVoteChoice(choice)) {
        return NextResponse.json(
          { error: "알 수 없는 선택지예요." },
          { status: 400 }
        );
      }

      const votes = normalizeSwimVotes(current?.votes);
      votes[member] = applySwimVoteChoice(
        votes[member] || emptySwimVoteFlags(),
        choice
      );

      const nextStore: SwimVoteStore = {
        version: 1,
        weekends: {
          ...store.weekends,
          [weekend.key]: { votes, updatedAt: now },
        },
        updatedAt: now,
      };
      const saved = await db.saveSwimVoteStore(
        user.id,
        pruneSwimVoteStore(nextStore, weekend.key)
      );
      return NextResponse.json(
        buildSwimVoteResponse(saved, weekend),
        NO_STORE
      );
    }

    return NextResponse.json(
      { error: "알 수 없는 요청이에요." },
      { status: 400 }
    );
  } catch (err) {
    console.error("POST /api/swim-vote error:", err);
    return NextResponse.json(
      { error: "주말 수영 투표를 저장하지 못했습니다." },
      { status: 500 }
    );
  }
}
