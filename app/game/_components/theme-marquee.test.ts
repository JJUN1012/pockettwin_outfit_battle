import { describe, expect, it } from "vitest";
import { MARQUEE_HOLD_MS, MARQUEE_MIN_TRAVEL_MS, MARQUEE_SPEED_PX_PER_S, marqueeTiming } from "./theme-marquee";

describe("marqueeTiming", () => {
  it.each([0, -5, 0.5])("skips an overflow of %spx", (overflowPx) => {
    expect(marqueeTiming(overflowPx)).toBeNull();
  });

  it("holds at both ends and eases in both directions", () => {
    const travelMs = (120 / MARQUEE_SPEED_PX_PER_S) * 1000;
    const durationMs = 2 * MARQUEE_HOLD_MS + 2 * travelMs;
    const timing = marqueeTiming(120)!;

    expect(timing.durationMs).toBe(durationMs);
    expect(timing.keyframes).toEqual([
      { offset: 0, transform: "translateX(0)" },
      { offset: MARQUEE_HOLD_MS / durationMs, transform: "translateX(0)", easing: "ease-in-out" },
      { offset: (MARQUEE_HOLD_MS + travelMs) / durationMs, transform: "translateX(-120px)" },
      { offset: (2 * MARQUEE_HOLD_MS + travelMs) / durationMs, transform: "translateX(-120px)", easing: "ease-in-out" },
      { offset: 1, transform: "translateX(0)" },
    ]);
  });

  it("uses the minimum travel time for small overflows", () => {
    const { durationMs, keyframes } = marqueeTiming(5)!;

    expect(durationMs).toBe(2 * MARQUEE_HOLD_MS + 2 * MARQUEE_MIN_TRAVEL_MS);
    expect((keyframes[2].offset! - keyframes[1].offset!) * durationMs).toBeCloseTo(MARQUEE_MIN_TRAVEL_MS);
  });
});
