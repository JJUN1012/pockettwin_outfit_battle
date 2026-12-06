import { readdirSync, statSync } from "node:fs";
import { extname } from "node:path";
import { assert, expect, it } from "vitest";
import { outfitLabel, OUTFITS } from "./outfits";

it("registers every outfit image in numeric display order with a unique ID", () => {
  const imageDir = new URL("../public/outfits/", import.meta.url);
  const expected = readdirSync(imageDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.startsWith("outfit-") && /^outfit-\d{2,}\.(png|jpe?g)$/i.test(entry.name))
    .map(({ name }) => name)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .map((name) => ({ outfitId: name.slice(0, -extname(name).length), imageRef: `outfits/${name}` }));

  expect(OUTFITS.map(({ outfitId, imageRef }) => ({ outfitId, imageRef }))).toEqual(expected);
  expect(new Set(OUTFITS.map(({ outfitId }) => outfitId)).size).toBe(OUTFITS.length);
  for (const { imageRef } of OUTFITS) {
    expect(statSync(new URL(`../public/${imageRef}`, import.meta.url)).isFile()).toBe(true);
  }
});

it("prefers the outfit title over its numbered label", () => {
  expect(outfitLabel({ outfitId: "sample", imageRef: "outfits/sample.png", title: "별빛 코디" })).toBe("별빛 코디");
});

it.skipIf(OUTFITS.length === 0)("uses the registered position for an untitled outfit", () => {
  const last = OUTFITS.at(-1);
  assert(last);
  expect(outfitLabel({ ...OUTFITS[0], title: undefined })).toBe("코디 1");
  expect(outfitLabel({ ...last, title: undefined })).toBe(`코디 ${OUTFITS.length}`);
});
