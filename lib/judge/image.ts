import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import sharp from "sharp";
import type { JudgeImage } from "./providers/types";

const MAX_IMAGE_EDGE = 1024;

type ProcessedJudgeImage = JudgeImage & {
  mediaType: "image/jpeg";
  width: number;
  height: number;
  bytes: number;
};

const imageCache = new Map<string, Promise<ProcessedJudgeImage>>();

async function processOutfitImage(imageRef: string): Promise<ProcessedJudgeImage> {
  const extension = extname(imageRef).toLowerCase();
  if (extension !== ".png" && extension !== ".jpg" && extension !== ".jpeg") {
    throw new Error("Outfit image must be PNG or JPEG.");
  }
  const original = await readFile(join(process.cwd(), "public", imageRef));
  const { data, info } = await sharp(original)
    .resize(MAX_IMAGE_EDGE, MAX_IMAGE_EDGE, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 90 })
    .toBuffer({ resolveWithObject: true });
  return {
    mediaType: "image/jpeg",
    base64: data.toString("base64"),
    width: info.width,
    height: info.height,
    bytes: data.length,
  };
}

export function readOutfitImage(imageRef: string): Promise<ProcessedJudgeImage> {
  const cached = imageCache.get(imageRef);
  if (cached) return cached;

  const image = processOutfitImage(imageRef).catch((error: unknown) => {
    imageCache.delete(imageRef);
    throw error;
  });
  imageCache.set(imageRef, image);
  return image;
}
