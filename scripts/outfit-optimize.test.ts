import { mkdtemp, readFile, readdir, rm, stat, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { expect, it } from "vitest";
import { optimizeOutfits } from "./optimize-outfits.mjs";
import { needsOptimization } from "./outfit-optimize.mjs";

it.each([
  { extension: ".png", width: 1025, height: 768, isPalette: true, expected: true },
  { extension: ".png", width: 1024, height: 768, isPalette: true, expected: false },
  { extension: ".png", width: 800, height: 600, isPalette: false, expected: true },
  { extension: ".jpg", width: 768, height: 1025, isPalette: false, expected: true },
  { extension: ".jpeg", width: 768, height: 1024, isPalette: false, expected: false },
])("returns $expected for $width×$height $extension with isPalette=$isPalette", ({ extension, expected, ...metadata }) => {
  expect(needsOptimization(metadata, extension)).toBe(expected);
});

it("resizes a transparent PNG, keeps a smaller original, and leaves both untouched on a second run", async () => {
  const dir = await mkdtemp(join(tmpdir(), "outfit-optimize-"));
  try {
    const path = join(dir, "outfit-01.PNG");
    const tinyPath = join(dir, "outfit-02.png");
    await sharp({
      create: { width: 2000, height: 1500, channels: 4, background: "transparent" },
    }).composite([{
      input: { create: { width: 1000, height: 750, channels: 4, background: "tomato" } },
    }]).png().toFile(path);
    await sharp({
      create: { width: 1, height: 1, channels: 3, background: "tomato" },
    }).png().toFile(tinyPath);
    const tinyOriginal = await readFile(tinyPath);
    const initialSize = (await stat(path)).size;

    const firstRun = await optimizeOutfits(dir);
    expect(firstRun).toMatchObject({ changed: 1, skipped: 1, errors: [] });
    expect(await sharp(path).metadata()).toMatchObject({
      format: "png",
      width: 1024,
      height: 768,
      isPalette: true,
      hasAlpha: true,
    });
    const { channels } = await sharp(path).stats();
    expect(channels[3]).toMatchObject({ min: 0, max: 255 });
    const optimized = await readFile(path);
    expect(optimized.length).toBeLessThan(initialSize);
    expect(await readFile(tinyPath)).toEqual(tinyOriginal);
    expect(firstRun.beforeBytes).toBe(initialSize + tinyOriginal.length);
    expect(firstRun.afterBytes).toBe(optimized.length + tinyOriginal.length);

    const timestamp = new Date("2020-01-01T00:00:00Z");
    await utimes(path, timestamp, timestamp);
    await utimes(tinyPath, timestamp, timestamp);
    const secondRun = await optimizeOutfits(dir);
    expect(secondRun).toMatchObject({ changed: 0, skipped: 2, errors: [] });
    expect(await readFile(path)).toEqual(optimized);
    expect(await readFile(tinyPath)).toEqual(tinyOriginal);
    expect((await stat(path)).mtimeMs).toBe(timestamp.getTime());
    expect((await stat(tinyPath)).mtimeMs).toBe(timestamp.getTime());
    expect((await readdir(dir)).sort()).toEqual(["outfit-01.PNG", "outfit-02.png"]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 15_000);
