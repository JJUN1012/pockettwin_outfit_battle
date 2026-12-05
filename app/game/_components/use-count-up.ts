"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { countUpValue } from "../../../lib/game/reveal";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const media = window.matchMedia(REDUCED_MOTION_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  );
}

/**
 * 목표값까지 정수로 부드럽게 올라가는 카운터. 올라가는 도중 목표값이 바뀌면
 * 현재 표시값에서 새 목표값으로 이어서 올라가므로 숫자가 되돌아가거나 건너뛰지 않는다.
 */
export function useCountUp(target: number): number {
  const reducedMotion = usePrefersReducedMotion();
  const [display, setDisplay] = useState(target);
  const displayRef = useRef(target);

  useEffect(() => {
    let frame = 0;
    if (reducedMotion) {
      // 화면에는 바로 target을 보여 주고, 내부 표시값도 맞춰 둔다.
      // 그래야 도중에 설정을 끄더라도 옛 값으로 되돌아가지 않는다.
      displayRef.current = target;
      frame = requestAnimationFrame(() => setDisplay(target));
      return () => cancelAnimationFrame(frame);
    }
    const from = displayRef.current;
    if (from === target) return;

    let startTime: number | undefined;
    const tick = (now: number) => {
      startTime ??= now;
      const value = countUpValue(from, target, now - startTime);
      displayRef.current = value;
      setDisplay(value);
      if (value !== target) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, reducedMotion]);

  return reducedMotion ? target : display;
}
