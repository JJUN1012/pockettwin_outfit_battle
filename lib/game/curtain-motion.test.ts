import { describe, expect, it } from "vitest";
import {
  CLOTH_KICK_LIFETIME_MS,
  CLOTH_SETTLE_MS,
  clothEnvelope,
  clothCalm,
  clothKicksFor,
  clothPixelRatio,
  clothSettled,
  cubicBezier,
  curtainOffsetPx,
  DROP_LANDING_AT,
  MAX_CLOTH_KICKS,
  mergeClothKicks,
  removeFutureClothKicks,
  RISE_OVERSHOOT_REM,
  RISE_REBOUND_REM,
  snapToDevicePixel,
} from "./curtain-motion";

describe("curtain cloth motion", () => {
  it("swings hardest when a dropping curtain lands", () => {
    const kicks = clothKicksFor("drop", 1000, 2000);
    expect(kicks).toHaveLength(2);
    const landing = kicks[kicks.length - 1];
    expect(landing.at).toBe(1000 + 1000 * DROP_LANDING_AT);
    expect(Math.abs(landing.amp)).toBeGreaterThan(Math.abs(kicks[0].amp));
    expect(landing.depth).toBeGreaterThan(0);
  });

  it("lets the hem trail once the pull gathers speed, not at the first instant", () => {
    const kicks = clothKicksFor("rise-to-valance", 0, 1150);
    expect(kicks.map(({ at }) => at)).toEqual([230, 1150]);
    expect(kicks[0].amp).toBeLessThan(0);
    // Gentler than a landing.
    expect(Math.abs(kicks[0].amp)).toBeLessThan(Math.abs(clothKicksFor("drop", 0, 1000)[1].amp));
  });

  it.each([
    { mode: "drop", original: [{ amp: 0.012, depth: 0 }, { amp: 0.045, depth: 0.35 }] },
    { mode: "rise-to-valance", original: [{ amp: -0.014, depth: -0.04 }, { amp: 0.008, depth: 0 }] },
  ] as const)("halves the original kick amplitude and depth for $mode", ({ mode, original }) => {
    const strengths = clothKicksFor(mode, 0, 1000).map(({ amp, depth }) => ({ amp, depth }));
    expect(strengths).toEqual(original.map(({ amp, depth }) => ({ amp: amp / 2, depth: depth / 2 })));
  });

  it("eases the ripple in and out with no sudden start", () => {
    expect(clothEnvelope("rise-to-valance", 10, 0, 1150).flutter).toBeLessThan(0.01);
    expect(clothEnvelope("rise-to-valance", 1140, 0, 1150).flutter).toBeLessThan(0.01);
  });

  it("does not move a closed or instant curtain", () => {
    expect(clothKicksFor("closed", 0, 1000)).toEqual([]);
    expect(clothKicksFor("drop", 500, 500)).toEqual([]);
  });

  it("keeps kicks across curtains, drops old ones and ignores duplicates", () => {
    const first = mergeClothKicks([], clothKicksFor("drop", 0, 1000), 0);
    // A second mount of the same curtain a few ms later adds nothing.
    expect(mergeClothKicks(first, clothKicksFor("drop", 30, 1030), 30)).toEqual(first);
    // A new curtain keeps the earlier landing wobble while it is still alive.
    const later = mergeClothKicks(first, clothKicksFor("rise-to-valance", 1500, 2650), 1500);
    expect(later.some((kick) => kick.at === 1000 * DROP_LANDING_AT)).toBe(true);
    expect(later.length).toBeLessThanOrEqual(MAX_CLOTH_KICKS);
    // Long after, only the new kicks remain.
    const muchLater = mergeClothKicks(later, [], 1000 + CLOTH_KICK_LIFETIME_MS + 2000);
    expect(muchLater.every((kick) => kick.at >= 1500)).toBe(true);
  });

  it("flattens and ripples the folds only while moving", () => {
    expect(clothEnvelope("closed", 500, 0, 1000)).toEqual({ flutter: 0, depth: 1 });
    expect(clothEnvelope("drop", -10, 0, 1000)).toEqual({ flutter: 0, depth: 1 });
    const falling = clothEnvelope("drop", 1000 * DROP_LANDING_AT / 2, 0, 1000);
    expect(falling.flutter).toBeCloseTo(1);
    expect(falling.depth).toBeCloseTo(0.93);
    // After landing the drop's ripple stops (the landing kick takes over).
    expect(clothEnvelope("drop", 900, 0, 1000)).toEqual({ flutter: 0, depth: 1 });
    const rising = clothEnvelope("rise-to-valance", 575, 0, 1150);
    expect(rising.flutter).toBeCloseTo(0.5);
    expect(rising.depth).toBeCloseTo(0.95);
  });

  it("stops drawing a risen curtain once the cloth settles", () => {
    expect(clothSettled("rise-to-valance", 1150 + CLOTH_SETTLE_MS - 1, 1150)).toBe(false);
    expect(clothSettled("rise-to-valance", 1150 + CLOTH_SETTLE_MS, 1150)).toBe(true);
    expect(clothSettled("drop", 99999, 1000)).toBe(false);
    expect(clothSettled("closed", 99999, 0)).toBe(false);
  });
});

describe("cancelled curtain motion", () => {
  it("drops only the cancelled curtain's future kicks", () => {
    const kicks = mergeClothKicks([], clothKicksFor("drop", 0, 1000), 0);
    const afterCancel = removeFutureClothKicks(kicks, clothKicksFor("drop", 0, 1000), 400);
    expect(afterCancel.map(({ at }) => at)).toEqual([150]);
    expect(removeFutureClothKicks(kicks, clothKicksFor("rise-to-valance", 0, 1150), 400)).toEqual(kicks);
  });
});

describe("clothPixelRatio", () => {
  it("draws 1:1 with screen pixels up to density 2, and an exact fraction above it", () => {
    expect(clothPixelRatio(1)).toBe(1);
    expect(clothPixelRatio(1.25)).toBe(1.25);
    expect(clothPixelRatio(2)).toBe(2);
    expect(clothPixelRatio(3)).toBe(1.5);
    expect(clothPixelRatio(2.625)).toBeCloseTo(1.3125);
    expect(clothPixelRatio(4)).toBe(2);
    expect(clothPixelRatio(0.5)).toBe(1);
  });
});

describe("cubicBezier", () => {
  it("matches CSS easing curves", () => {
    const ease = cubicBezier(0.25, 0.1, 0.25, 1);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeCloseTo(0.8024, 3);
    const linear = cubicBezier(0, 0, 1, 1);
    expect(linear(0.3)).toBeCloseTo(0.3, 5);
  });
});

describe("curtainOffsetPx", () => {
  const H = 740;
  const REM = 16;
  const HEM = 33.6;
  const valance = -H + HEM;

  it("drops from above the screen, speeding up, and stays on the floor from the landing", () => {
    expect(curtainOffsetPx("drop", 0, H, REM, HEM)).toBe(-H - REM);
    expect(curtainOffsetPx("drop", DROP_LANDING_AT, H, REM, HEM)).toBe(0);
    expect(curtainOffsetPx("drop", 1, H, REM, HEM)).toBe(0);
    const steps = Array.from({ length: 9 }, (_, i) => curtainOffsetPx("drop", (i / 8) * DROP_LANDING_AT, H, REM, HEM));
    const moves = steps.slice(1).map((y, i) => y - steps[i]);
    moves.forEach((move) => expect(move).toBeGreaterThan(0));
    expect(moves.at(-1)!).toBeGreaterThan(moves[0] * 2);
  });

  it("rises past the valance, settles back and ends hanging as the valance", () => {
    expect(curtainOffsetPx("rise-to-valance", 0, H, REM, HEM)).toBe(0);
    expect(curtainOffsetPx("rise-to-valance", 0.84, H, REM, HEM)).toBeCloseTo(valance - RISE_OVERSHOOT_REM * REM);
    expect(curtainOffsetPx("rise-to-valance", 0.92, H, REM, HEM)).toBeCloseTo(valance + RISE_REBOUND_REM * REM);
    expect(curtainOffsetPx("rise-to-valance", 1, H, REM, HEM)).toBeCloseTo(valance);
    // 천천히 출발한다.
    expect(curtainOffsetPx("rise-to-valance", 0.1, H, REM, HEM)).toBeGreaterThan(-H * 0.05);
  });

  it("limits the overshoot and rebound around the valance", () => {
    const positions = Array.from({ length: 1001 }, (_, i) => curtainOffsetPx("rise-to-valance", i / 1000, H, REM, HEM));
    expect(Math.min(...positions)).toBeGreaterThanOrEqual(valance - 0.12 * REM);
    // The curtain starts below the valance, so check the lower bound from its first crossing.
    const firstCrossing = positions.findIndex((position) => position <= valance);
    expect(firstCrossing).toBeGreaterThanOrEqual(0);
    expect(Math.max(...positions.slice(firstCrossing))).toBeLessThanOrEqual(valance + 0.05 * REM);
  });

  it("moves continuously (no jumps between frames)", () => {
    for (const mode of ["drop", "rise-to-valance"] as const) {
      let previous = curtainOffsetPx(mode, 0, H, REM, HEM);
      for (let i = 1; i <= 1000; i++) {
        const y = curtainOffsetPx(mode, i / 1000, H, REM, HEM);
        expect(Math.abs(y - previous)).toBeLessThan(10);
        previous = y;
      }
    }
  });
});

describe("snapToDevicePixel", () => {
  it("lands on whole screen pixels", () => {
    expect(snapToDevicePixel(412.37, 2)).toBe(412.5);
    expect(snapToDevicePixel(412.37, 1)).toBe(412);
    expect(snapToDevicePixel(-10.3, 1.25)).toBe(-10.4);
    expect(snapToDevicePixel(5.2, 0)).toBe(5);
  });
});

describe("clothCalm", () => {
  it("keeps full sway except while a risen curtain settles, reaching exactly 0 when drawing stops", () => {
    expect(clothCalm("drop", 5000, 1000)).toBe(1);
    expect(clothCalm("closed", 5000, 1000)).toBe(1);
    expect(clothCalm("rise-to-valance", 900, 1000)).toBe(1);
    expect(clothCalm("rise-to-valance", 1000 + CLOTH_SETTLE_MS / 2, 1000)).toBeCloseTo(0.5);
    expect(clothCalm("rise-to-valance", 1000 + CLOTH_SETTLE_MS, 1000)).toBe(0);
    expect(clothCalm("rise-to-valance", 1000 + CLOTH_SETTLE_MS * 2, 1000)).toBe(0);
  });
});
