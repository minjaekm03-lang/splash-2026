import { ADMIN_NAME } from "./constants";

/**
 * 핀번호(비밀번호) 초기화 권한 — 김민재 님 본인 계정에만 있다.
 *
 * 원지영 님을 포함한 다른 모임원과 숨김 테스트 계정은 관리자 화면에 들어올 수 없고,
 * 들어와도 PIN 초기화 버튼이 보이지 않으며, API(/api/admin/reset-pin)도 403으로 막는다.
 * 화면과 API가 같은 판단을 쓰도록 이 함수 하나로 모은다.
 */
export function canResetMemberPins(
  user: { name?: string | null; is_admin?: boolean | null } | null | undefined
): boolean {
  return Boolean(user?.is_admin && user.name === ADMIN_NAME);
}

/**
 * 주말 수영 투표 테스트 카드 — 김민재 님 본인 계정에만 보이고 쓰게 한다.
 * 원지영 님·일반 모임원·숨김 테스트 계정에는 홈 카드도, /api/swim-vote 응답도 없다(403).
 * 화면(MainHomeTab)과 API(route)가 같은 판단을 쓰도록 여기서 한 번에 정한다.
 */
export function canUseSwimVote(
  user: { name?: string | null } | null | undefined
): boolean {
  return Boolean(user && user.name === ADMIN_NAME);
}
