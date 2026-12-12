"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";
import { scrollAppToTop } from "@/lib/appScroll";

/**
 * 페이지(경로)가 바뀌면 스크롤 컨테이너를 맨 위로 되돌린다.
 *
 * 스크롤이 루트가 아니라 `#app-scroll`에서 일어나기 때문에 Next.js의 자동
 * 스크롤 복원이 닿지 않는다. 그래서 /home에서 한참 내려간 상태로 /admin 같은
 * 다른 화면에 들어가면 이전 스크롤 위치가 그대로 남는다. 경로가 바뀔 때마다
 * 직접 올려서 항상 새 화면이 맨 위에서 시작하게 한다. (첫 진입도 포함)
 */
export function ScrollResetOnNavigate() {
  const pathname = usePathname();

  // 페인트 전에 올려서 이전 스크롤 위치가 한 프레임 보이지 않게
  useLayoutEffect(() => {
    scrollAppToTop();
  }, [pathname]);

  return null;
}
