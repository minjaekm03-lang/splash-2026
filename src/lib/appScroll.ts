/**
 * 앱 스크롤 컨테이너 유틸.
 *
 * 루트(html/body)는 `height: 100%; overflow: hidden`으로 고정되어 있고, 실제
 * 스크롤은 layout.tsx의 `#app-scroll`이 맡는다. (Android Chrome/WebAPK가 루트
 * 스크롤에 OS 오버레이 스크롤바를 그리는 것을 피하려는 구조)
 *
 * 그래서 `window.scrollTo`로는 화면이 올라가지 않는다. 스크롤을 맨 위로
 * 되돌리는 곳은 모두 이 함수를 쓴다.
 */
export const APP_SCROLL_ID = "app-scroll";

export function getAppScrollEl(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return document.getElementById(APP_SCROLL_ID);
}

/** 앱 스크롤 컨테이너를 맨 위로 올린다. (window도 함께 리셋해 예전 동작 유지) */
export function scrollAppToTop(behavior: ScrollBehavior = "auto") {
  const el = getAppScrollEl();
  if (el) {
    if (behavior === "smooth") {
      el.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      // 즉시 이동이 필요한 화면 전환은 스크롤 이벤트 없이 바로 꽂는다
      el.scrollTop = 0;
    }
  }
  if (typeof window !== "undefined") {
    window.scrollTo({ top: 0, behavior });
  }
}
