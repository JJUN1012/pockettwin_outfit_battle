import { expect, it } from "vitest";
import { drawThemes, findTheme, THEMES } from "./themes";

const drawableThemes = THEMES.filter(({ sample }) => !sample);

it("registers unique lowercase slug IDs", () => {
  const ids = THEMES.map(({ id }) => id);

  for (const id of ids) {
    expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(id.length).toBeLessThanOrEqual(40);
  }
  expect(new Set(ids).size).toBe(ids.length);
});

it("registers unique non-blank titles", () => {
  const titles = THEMES.map(({ title }) => title);

  for (const title of titles) {
    expect(title.trim()).not.toBe("");
  }
  expect(new Set(titles).size).toBe(titles.length);
});

it("registers 137 drawable themes", () => {
  expect(drawableThemes).toHaveLength(137);
});

it.each([0, 0.999])("draws distinct registered non-sample themes with random value %f", (random) => {
  const drawn = drawThemes(drawableThemes.length, () => random);

  expect(drawn).toHaveLength(drawableThemes.length);
  expect(new Set(drawn)).toEqual(new Set(drawableThemes));
});

it("uses the injected random source to select themes in draw order", () => {
  expect(drawThemes(3, () => 0.999).map(({ id }) => id)).toEqual([
    "fairy-tale-newlywed-morning", "cheer-second", "dino-last-supper",
  ]);
});

it.each([0, -1, 1.5, drawableThemes.length + 1, NaN, Infinity])("rejects an invalid draw count of %f", (count) => {
  expect(() => drawThemes(count)).toThrow(RangeError);
});

it("keeps the sample theme available by ID", () => {
  expect(findTheme("late-mage")).toMatchObject({ sample: true });
});
