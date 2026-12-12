import { NextResponse } from "next/server";
import { TEST_MEMBER_NAME } from "./constants";

/**
 * 숨김 테스트 계정(POST/PATCH/DELETE 공통) 가드.
 * 테스트 모드는 '일반 모임원이 보는 화면'을 확인하는 용도이므로, 이 계정이 쓴 투표·게시글·
 * 쪽지·롤링페이퍼가 실제 모임원에게 보이거나 집계에 섞이면 안 된다. 그래서 테스트 계정의
 * 쓰기 요청은 저장 전에 막고, 화면에는 그 이유를 그대로 알려 준다.
 */
export const TEST_MODE_WRITE_MESSAGE =
  "테스트 모드에서는 저장되지 않아요. 내 계정으로 돌아간 뒤 다시 시도해 주세요.";

export function isTestAccountName(name?: string | null): boolean {
  return typeof name === "string" && name === TEST_MEMBER_NAME;
}

export function testModeWriteBlocked(): NextResponse {
  return NextResponse.json({ error: TEST_MODE_WRITE_MESSAGE }, { status: 403 });
}
