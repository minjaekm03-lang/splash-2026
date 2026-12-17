/**
 * 롤링페이퍼 보드(받는 사람)별 독립 랜덤 정렬.
 *
 * 예전에는 `created_at` 내림차순이라, 같은 사람이 여러 보드에 남긴 메모가
 * 모든 보드에서 똑같은 위치(예: 끝에서 두 번째)에 고정됐다.
 *
 * 여기서는 (받는 사람 이름 + 메모 id)를 함께 섞은 32비트 해시로 정렬한다.
 *  - 받는 사람이 다르면 같은 메모도 보드마다 완전히 다른 자리에 놓인다.
 *  - 같은 보드는 새로고침해도 순서가 그대로라 화면이 흔들리지 않는다.
 *  - 메모가 새로 붙어도 기존 메모끼리의 상대 순서는 유지된다.
 *  - 작성자·작성 시각은 해시에 넣지 않으므로 익명성이 새지 않는다.
 */

/** FNV-1a 32bit — 문자열을 고르게 퍼뜨리는 기본 해시. */
function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** MurmurHash3 fmix32 — FNV-1a의 약한 하위 비트를 한 번 더 섞어 준다. */
function fmix32(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** 보드 안에서 한 메모가 가질 정렬 키. */
export function rollingPaperOrderKey(recipientName: string, paperId: string): number {
  return fmix32(fnv1a(`${recipientName}\u0000${paperId}`));
}

/** 한 보드(받는 사람)의 메모 목록을 그 보드만의 순서로 정렬해 새 배열로 돌려준다. */
export function orderRollingPapersForBoard<T extends { id: string }>(
  papers: readonly T[],
  recipientName: string
): T[] {
  return [...papers].sort((a, b) => {
    const ka = rollingPaperOrderKey(recipientName, a.id);
    const kb = rollingPaperOrderKey(recipientName, b.id);
    if (ka !== kb) return ka - kb;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}
