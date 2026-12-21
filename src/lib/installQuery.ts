/**
 * 설치 QR 진입 쿼리(`?install=1`) 도우미.
 * QR로 접속하면 설치 안내 모달을 바로 띄우고, 닫을 때는 install 쿼리만 지운다.
 * 로그인·온보딩으로 화면이 넘어가는 동안에도 install=1을 이어 붙여 안내가 끊기지 않게 한다.
 */
export const INSTALL_QUERY_PARAM = "install";

/** 지금 주소에 `?install=1`이 있는지 */
export function hasInstallQuery(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      new URLSearchParams(window.location.search).get(INSTALL_QUERY_PARAM) ===
      "1"
    );
  } catch {
    return false;
  }
}

/** 이동할 주소에 지금 주소의 `install=1`을 그대로 붙인다 (다른 쿼리·해시는 유지) */
export function withInstallQuery(target: string): string {
  if (!hasInstallQuery()) return target;
  const hashIdx = target.indexOf("#");
  const base = hashIdx >= 0 ? target.slice(0, hashIdx) : target;
  const hash = hashIdx >= 0 ? target.slice(hashIdx) : "";
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}${INSTALL_QUERY_PARAM}=1${hash}`;
}

/** URL에서 install 쿼리만 지운다 (다른 쿼리·해시·히스토리 state는 그대로) */
export function stripInstallQuery(): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(INSTALL_QUERY_PARAM)) return;
    url.searchParams.delete(INSTALL_QUERY_PARAM);
    const next = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, "", next);
  } catch {
    // 주소를 읽지 못하면 주소는 그대로 두고 모달만 닫는다
  }
}
