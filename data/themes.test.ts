import { expect, it } from "vitest";
import { drawThemes, findTheme, THEMES } from "./themes";

it.each([0, 0.999])("draws distinct registered non-sample themes with random value %f", (random) => {
  const drawn = drawThemes(13, () => random);

  expect(drawn).toHaveLength(13);
  expect(new Set(drawn)).toEqual(new Set(THEMES.filter(({ sample }) => !sample)));
});

it("uses the injected random source to select themes in draw order", () => {
  expect(drawThemes(3, () => 0.999).map(({ id }) => id)).toEqual([
    "mushroom-ceo-vacation", "cheer-second", "dino-last-supper",
  ]);
});

it.each([0, -1, 1.5, 14, NaN, Infinity])("rejects an invalid draw count of %f", (count) => {
  expect(() => drawThemes(count)).toThrow(RangeError);
});

it("keeps the sample theme available by ID", () => {
  expect(findTheme("late-mage")).toMatchObject({ sample: true });
});
