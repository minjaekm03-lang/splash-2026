import {
  createAnonymousComment,
  deleteAnonymousComment,
} from "@/lib/anonymousComments";

export const dynamic = "force-dynamic";

// 익명 건의함 댓글 — 응답에는 작성자 정보 없이 { id, content, created_at, is_mine }만 담는다.
export async function POST(req: Request) {
  return createAnonymousComment(req, "suggest");
}

export async function DELETE(req: Request) {
  return deleteAnonymousComment(req, "suggest");
}
