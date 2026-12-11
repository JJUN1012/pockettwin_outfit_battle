"use client";

import { useEffect, useRef } from "react";
import { marqueeTiming } from "./theme-marquee";
import { usePrefersReducedMotion } from "./use-count-up";

export function ThemeTitleMarquee({ title }: { title: string }) {
  const viewportRef = useRef<HTMLSpanElement>(null);
  const titleRef = useRef<HTMLSpanElement>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const viewport = viewportRef.current;
    const text = titleRef.current;
    if (!viewport || !text || reducedMotion) return;

    let animation: Animation | undefined;
    let previousTravelPx: number | undefined;
    let disposed = false;

    const measure = () => {
      if (disposed) return;

      // Measure the original fit even when the mask has already changed the layout.
      const textStyle = getComputedStyle(text);
      const titleWidth = text.scrollWidth - parseFloat(textStyle.paddingLeft) - parseFloat(textStyle.paddingRight);
      const availableWidth = viewport.clientWidth + parseFloat(getComputedStyle(viewport).marginLeft);
      const overflows = titleWidth - availableWidth >= 1;
      viewport.toggleAttribute("data-overflow", overflows);

      const travelPx = overflows ? text.scrollWidth - viewport.clientWidth : 0;
      if (travelPx === previousTravelPx) return;
      previousTravelPx = travelPx;

      animation?.cancel();
      const timing = marqueeTiming(travelPx);
      animation = timing
        ? text.animate(timing.keyframes, { duration: timing.durationMs, iterations: Infinity })
        : undefined;
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(text);
    void document.fonts.ready.then(measure);

    return () => {
      disposed = true;
      observer.disconnect();
      animation?.cancel();
      viewport.removeAttribute("data-overflow");
    };
  }, [title, reducedMotion]);

  return (
    <span ref={viewportRef} className="theme-title-marquee relative min-w-0 flex-1 truncate">
      <span ref={titleRef} className="font-display text-[0.95rem] motion-safe:inline-block motion-safe:w-max motion-safe:will-change-transform">
        {title}
      </span>
    </span>
  );
}
