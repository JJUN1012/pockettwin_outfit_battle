import { expect, it } from "vitest";
import { planOutfitFiles, renderOutfitGallery } from "./outfit-files.mjs";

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

it("renders outfits in order, with four images per row and no padding", () => {
  const outfits = ["01", "02", "03", "04", "05"].map((number) => ({
    outfitId: `outfit-${number}`,
    imageRef: `outfits/outfit-${number}.png`,
  }));
  const gallery = renderOutfitGallery(outfits);
  const rows = [...gallery.matchAll(/<tr>\n([\s\S]*?)\n<\/tr>/g)];
  const labels = [...gallery.matchAll(/<sub>([^<]+)<\/sub>/g)].map(([, id]) => id);

  expect(rows.map(([, row]) => row.match(/<td\b/g)?.length)).toEqual([4, 1]);
  expect(labels).toEqual(outfits.map(({ outfitId }) => outfitId));
  expect(gallery).toContain("코디 5장");
  expect(gallery).toContain('href="../public/outfits/outfit-01.png"');
  expect(gallery).toContain('src="../public/outfits/outfit-01.png" width="200" alt="outfit-01"');
});

it("renders an empty message without a table when there are no outfits", () => {
  const gallery = renderOutfitGallery([]);

  expect(gallery).toContain("코디 이미지가 없다.");
  expect(gallery).not.toContain("<table>");
});

it("encodes file names for URLs and escapes the HTML attributes", () => {
  const gallery = renderOutfitGallery([
    { outfitId: "outfit-01", imageRef: 'outfits/spring & "summer" <look>.png' },
  ]);
  const path = "../public/outfits/spring%20&amp;%20%22summer%22%20%3Clook%3E.png";

  expect(gallery).toContain(`href="${path}"`);
  expect(gallery).toContain(`src="${path}"`);
});
