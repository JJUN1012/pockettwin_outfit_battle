import { describe, expect, it } from "vitest";
import { MUSIC_FADE_MS, SOUNDS } from "./manifest";
import { equalPowerFadePoints, musicFadeInSec, musicFadeOutSec } from "./music";

describe("music fade durations", () => {
  it("converts each configured duration to seconds", () => {
    const definition = { ...SOUNDS.lobby, fadeInMs: 725, fadeOutMs: 1350 };
    expect(musicFadeInSec(definition)).toBe(0.725);
    expect(musicFadeOutSec(definition)).toBe(1.35);
  });

  it.each([undefined, 0, -1, NaN, Infinity, -Infinity])(
    "uses the default for an absent or invalid duration (%s)",
    (duration) => {
      const definition = { ...SOUNDS.lobby, fadeInMs: duration, fadeOutMs: duration };
      const defaultSec = MUSIC_FADE_MS / 1000;
      expect(musicFadeInSec(definition)).toBe(defaultSec);
      expect(musicFadeOutSec(definition)).toBe(defaultSec);
    },
  );

  it("sets the fade durations for the dressing room, backstage, and runway", () => {
    expect(SOUNDS.dressing.fadeOutMs).toBe(1000);
    expect(SOUNDS.backstage.fadeInMs).toBe(2000);
    expect(SOUNDS.backstage.fadeOutMs).toBe(1800);
    expect(SOUNDS.show.fadeInMs).toBe(1000);
  });
});

describe("equalPowerFadePoints", () => {
  it.each([[0.2, 0.9], [0.9, 0.2]])("schedules a fade from %s to %s", (from, to) => {
    const steps = 16;
    const points = equalPowerFadePoints(from, to, steps);
    const min = Math.min(from, to);
    const max = Math.max(from, to);

    expect(points).toHaveLength(steps);
    expect(points.at(-1)).toBe(to);
    expect(points[steps / 2 - 1]).toBeGreaterThan((from + to) / 2);

    let previous = from;
    for (const point of points) {
      expect(point).toBeGreaterThanOrEqual(min);
      expect(point).toBeLessThanOrEqual(max);
      if (to > from) expect(point).toBeGreaterThan(previous);
      else expect(point).toBeLessThan(previous);
      previous = point;
    }
  });

  it("keeps every point at the target when the gain is unchanged", () => {
    expect(equalPowerFadePoints(0.4, 0.4, 4)).toEqual([0.4, 0.4, 0.4, 0.4]);
  });
});
