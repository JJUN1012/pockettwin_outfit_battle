export const MARQUEE_HOLD_MS = 1600;
export const MARQUEE_SPEED_PX_PER_S = 36;
export const MARQUEE_MIN_TRAVEL_MS = 900;

export type MarqueeTiming = {
  durationMs: number;
  keyframes: Keyframe[];
};

export function marqueeTiming(overflowPx: number): MarqueeTiming | null {
  if (overflowPx < 1) return null;

  const travelMs = Math.max(MARQUEE_MIN_TRAVEL_MS, (overflowPx / MARQUEE_SPEED_PX_PER_S) * 1000);
  const durationMs = 2 * (MARQUEE_HOLD_MS + travelMs);
  const start = "translateX(0)";
  const end = `translateX(-${overflowPx}px)`;

  return {
    durationMs,
    keyframes: [
      { offset: 0, transform: start },
      { offset: MARQUEE_HOLD_MS / durationMs, transform: start, easing: "ease-in-out" },
      { offset: (MARQUEE_HOLD_MS + travelMs) / durationMs, transform: end },
      { offset: (2 * MARQUEE_HOLD_MS + travelMs) / durationMs, transform: end, easing: "ease-in-out" },
      { offset: 1, transform: start },
    ],
  };
}
