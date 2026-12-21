import { NextResponse } from "next/server";
import { getSession } from "./auth";
import { db } from "./db";
import { canUseSwimVote } from "./permissions";

/**
 * 김민재 님 본인 세션일 때만 통과. 아니면 그 자리에서 401/403 응답을 돌려준다.
 * `/api/swim-vote` 계열(투표·웹 푸시) 라우트가 모두 이 판단을 쓴다.
 */
export async function requireSwimVoteUser() {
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
