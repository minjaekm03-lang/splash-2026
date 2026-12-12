import {
  createAnonymousComment,
  deleteAnonymousComment,
} from "@/lib/anonymousComments";

export const dynamic = "force-dynamic";

// 버킷리스트 댓글 — 응답에는 작성자 정보 없이 { id, content, created_at, is_mine }만 담는다.
export async function POST(req: Request) {
  return createAnonymousComment(req, "bucket");
}

export async function DELETE(req: Request) {
  return deleteAnonymousComment(req, "bucket");
}
