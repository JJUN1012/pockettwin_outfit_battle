import { expect, it } from "vitest";
import { planOutfitFiles } from "./outfit-files.mjs";

it("sorts existing outfits by number and keeps their file names", () => {
  const result = planOutfitFiles([
    { name: "outfit-100.jpeg", mtimeMs: 0 },
    { name: "outfit-10.JPG", mtimeMs: 0 },
    { name: "outfit-09.png", mtimeMs: 0 },
  ]);

  expect(result).toEqual({
    renames: [],
    outfits: [
      { outfitId: "outfit-09", imageRef: "outfits/outfit-09.png" },
      { outfitId: "outfit-10", imageRef: "outfits/outfit-10.JPG" },
      { outfitId: "outfit-100", imageRef: "outfits/outfit-100.jpeg" },
    ],
    errors: [],
  });
});

it("numbers new images by modification time, then by name, after the highest number", () => {
  const result = planOutfitFiles([
    { name: "zebra.JPEG", mtimeMs: 20 },
    { name: "outfit-02.png", mtimeMs: 0 },
    { name: "apple.JPG", mtimeMs: 20 },
    { name: "ChatGPT 이미지.png", mtimeMs: 10 },
    { name: "outfit-07.jpg", mtimeMs: 0 },
  ]);

  expect(result.renames).toEqual([
    { from: "ChatGPT 이미지.png", to: "outfit-08.png" },
    { from: "apple.JPG", to: "outfit-09.jpg" },
    { from: "zebra.JPEG", to: "outfit-10.jpeg" },
  ]);
  expect(result.outfits).toEqual([
    { outfitId: "outfit-02", imageRef: "outfits/outfit-02.png" },
    { outfitId: "outfit-07", imageRef: "outfits/outfit-07.jpg" },
    { outfitId: "outfit-08", imageRef: "outfits/outfit-08.png" },
    { outfitId: "outfit-09", imageRef: "outfits/outfit-09.jpg" },
    { outfitId: "outfit-10", imageRef: "outfits/outfit-10.jpeg" },
  ]);
  expect(result.errors).toEqual([]);
});

it("ignores hidden files and unsupported extensions", () => {
  expect(planOutfitFiles([
    { name: ".hidden.JPG", mtimeMs: 0 },
    { name: "outfit-99.webp", mtimeMs: 0 },
    { name: "outfit-98.png.bak", mtimeMs: 0 },
    { name: "README", mtimeMs: 0 },
    { name: "drop.PNG", mtimeMs: 0 },
  ])).toEqual({
    renames: [{ from: "drop.PNG", to: "outfit-01.png" }],
    outfits: [{ outfitId: "outfit-01", imageRef: "outfits/outfit-01.png" }],
    errors: [],
  });
});

it.each(["outfit-03.jpg", "outfit-003.jpeg"])("reports duplicate numbers with %s", (duplicate) => {
  const result = planOutfitFiles([
    { name: "outfit-03.png", mtimeMs: 0 },
    { name: duplicate, mtimeMs: 0 },
    { name: "new.png", mtimeMs: 0 },
  ]);

  expect(result.errors).toEqual([expect.stringContaining("outfit-03.png")]);
  expect(result.errors[0]).toContain(duplicate);
  expect(result.renames).toEqual([]);
  expect(result.outfits).toEqual([]);
});

it("continues numbering past 99 and assigns a new ID to a one-digit name", () => {
  const result = planOutfitFiles([
    { name: "outfit-9.jpg", mtimeMs: 0 },
    { name: "outfit-99.png", mtimeMs: 0 },
  ]);

  expect(result.renames).toEqual([{ from: "outfit-9.jpg", to: "outfit-100.jpg" }]);
  expect(result.outfits.map(({ outfitId }) => outfitId)).toEqual(["outfit-99", "outfit-100"]);
});
