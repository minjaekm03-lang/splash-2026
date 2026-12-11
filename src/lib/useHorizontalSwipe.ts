"use client";

import { useCallback, useRef } from "react";
import type { PointerEvent as ReactPointerEvent, TouchEvent as ReactTouchEvent } from "react";

/**
 * 가로 스와이프 감지 훅.
 *
 * - 모바일 터치는 touch 이벤트로, 마우스는 pointer 이벤트로 감지한다.
 * - 세로 스크롤과 섞이지 않도록 수평 이동량이 최소 거리(50px) 이상이고
 *   수직 이동량보다 뚜렷이 클 때(× 1.35)만 스와이프로 인정한다.
 * - <textarea>/<input>/<select>/contenteditable 안에서 시작한 제스처는
 *   커서 이동·텍스트 선택일 수 있으므로 건드리지 않는다.
 * - 카드 컨테이너에는 `touch-action: pan-y`를 함께 준다(세로 스크롤은 네이티브).
 */
const MIN_DISTANCE = 50;
const HORIZONTAL_RATIO = 1.35;
/** 카드 전환 애니메이션이 끝나기 전에 다음 스와이프가 겹치지 않게 하는 쿨다운 */
const FIRE_COOLDOWN_MS = 340;

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT" || tag === "OPTION";
}

interface SwipeOptions {
  enabled?: boolean;
  /** 손가락이 왼쪽으로(dx < 0) → 다음 */
  onSwipeLeft?: () => void;
  /** 손가락이 오른쪽으로(dx > 0) → 이전 */
  onSwipeRight?: () => void;
}

interface Point {
  x: number;
  y: number;
}

export function useHorizontalSwipe({
  enabled = true,
  onSwipeLeft,
  onSwipeRight,
}: SwipeOptions) {
  const startRef = useRef<Point | null>(null);
  const firedAtRef = useRef(0);
  const optsRef = useRef({ enabled, onSwipeLeft, onSwipeRight });
  optsRef.current = { enabled, onSwipeLeft, onSwipeRight };

  const begin = useCallback((x: number, y: number, target: EventTarget | null) => {
    if (!optsRef.current.enabled || isTypingTarget(target)) {
      startRef.current = null;
      return;
    }
    startRef.current = { x, y };
  }, []);

  const finish = useCallback((x: number, y: number) => {
    const start = startRef.current;
    startRef.current = null;
    if (!start) return;

    const now = Date.now();
    if (now - firedAtRef.current < FIRE_COOLDOWN_MS) return;

    const dx = x - start.x;
    const dy = y - start.y;
    if (Math.abs(dx) < MIN_DISTANCE) return;
    if (Math.abs(dx) <= Math.abs(dy) * HORIZONTAL_RATIO) return;

    firedAtRef.current = now;
    if (dx < 0) {
      optsRef.current.onSwipeLeft?.();
    } else {
      optsRef.current.onSwipeRight?.();
    }
  }, []);

  const cancel = useCallback(() => {
    startRef.current = null;
  }, []);

  // 터치는 touch 이벤트가 담당한다. 터치에서 뒤따르는 pointerleave/cancel이
  // touchend보다 먼저 와서 제스처를 지워 버리지 않도록 마우스만 취소한다.
  const cancelPointer = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch") return;
    startRef.current = null;
  }, []);

  const onTouchStart = useCallback(
    (event: ReactTouchEvent<HTMLElement>) => {
      const touch = event.touches[0];
      if (!touch) return;
      begin(touch.clientX, touch.clientY, event.target);
    },
    [begin]
  );

  const onTouchEnd = useCallback(
    (event: ReactTouchEvent<HTMLElement>) => {
      const touch = event.changedTouches[0];
      if (!touch) {
        cancel();
        return;
      }
      finish(touch.clientX, touch.clientY);
    },
    [finish, cancel]
  );

  // 마우스 드래그 (터치는 touch 이벤트가 담당하므로 중복 방지로 제외)
  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (event.pointerType === "touch") return;
      if (event.button !== 0) return;
      begin(event.clientX, event.clientY, event.target);
    },
    [begin]
  );

  const onPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (event.pointerType === "touch") return;
      finish(event.clientX, event.clientY);
    },
    [finish]
  );

  return {
    onTouchStart,
    onTouchEnd,
    onTouchCancel: cancel,
    onPointerDown,
    onPointerUp,
    onPointerCancel: cancelPointer,
    onPointerLeave: cancelPointer,
  };
}
