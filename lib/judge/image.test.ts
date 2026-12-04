import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readOutfitImage } from "./image";

vi.mock("node:fs/promises", () => ({ readFile: vi.fn() }));

const readImageFile = vi.mocked(readFile);

function transparentPng(width: number, height: number) {
  return sharp({ create: { width, height, channels: 4, background: "#00000000" } }).png().toBuffer();
}

beforeEach(() => {
  readImageFile.mockReset();
});

describe("readOutfitImage", () => {
  it.each([
    { width: 2000, height: 1000, outputWidth: 1024, outputHeight: 512 },
    { width: 761, height: 496, outputWidth: 761, outputHeight: 496 },
  ])("converts a $width×$height PNG to a $outputWidth×$outputHeight JPEG", async ({
    width, height, outputWidth, outputHeight,
  }) => {
    readImageFile.mockResolvedValueOnce(await transparentPng(width, height));

    const result = await readOutfitImage(`outfits/${width}x${height}.png`);
    const jpeg = Buffer.from(result.base64, "base64");

    expect(result).toMatchObject({
      mediaType: "image/jpeg", width: outputWidth, height: outputHeight, bytes: jpeg.length,
    });
    expect(await sharp(jpeg).metadata()).toMatchObject({
      format: "jpeg", width: outputWidth, height: outputHeight, hasAlpha: false,
    });
    const pixel = await sharp(jpeg).extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer();
    expect([...pixel]).toEqual([255, 255, 255]);
  });

  it("rejects unsupported extensions before reading the file", async () => {
    await expect(readOutfitImage("outfits/test.webp")).rejects.toThrow("Outfit image must be PNG or JPEG.");
    expect(readImageFile).not.toHaveBeenCalled();
  });

  it("reuses the same image for concurrent and later reads", async () => {
    const imageRef = "outfits/cached.png";
    readImageFile.mockResolvedValueOnce(await transparentPng(10, 10));

    const [first, second] = await Promise.all([readOutfitImage(imageRef), readOutfitImage(imageRef)]);

    expect(second).toBe(first);
    expect(await readOutfitImage(imageRef)).toBe(first);
    expect(readImageFile).toHaveBeenCalledExactlyOnceWith(join(process.cwd(), "public", imageRef));
  });

  it("reprocesses the image after a failed read", async () => {
    const imageRef = "outfits/retry.png";
    readImageFile.mockRejectedValueOnce(new Error("File unavailable"));
    readImageFile.mockResolvedValueOnce(await transparentPng(10, 10));

    await expect(readOutfitImage(imageRef)).rejects.toThrow("File unavailable");
    await expect(readOutfitImage(imageRef)).resolves.toMatchObject({ mediaType: "image/jpeg" });
    expect(readImageFile).toHaveBeenCalledTimes(2);
  });
});
