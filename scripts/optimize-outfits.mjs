import { randomUUID } from "node:crypto";
import { readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import { MAX_OUTFIT_EDGE, needsOptimization, needsResize, outputOptions } from "./outfit-optimize.mjs";

const imageExtensions = new Set([".png", ".jpg", ".jpeg"]);

async function optimizeFile(path, extension, originalBytes) {
  const image = sharp(path);
  const metadata = await image.metadata();
  if (!needsOptimization(metadata, extension)) return;

  image.autoOrient();
  if (needsResize(metadata)) {
    image.resize(MAX_OUTFIT_EDGE, MAX_OUTFIT_EDGE, { fit: "inside", withoutEnlargement: true });
  }
  const { format, options } = outputOptions(extension);
  const optimized = await image.toFormat(format, options).toBuffer();
  if (optimized.length > originalBytes) return;

  const temporaryPath = join(dirname(path), `.optimize-${randomUUID()}.tmp`);
  try {
    await writeFile(temporaryPath, optimized);
    await rename(temporaryPath, path);
  } finally {
    await rm(temporaryPath, { force: true });
  }

  return optimized.length;
}

/** @param {string} outfitDir */
export async function optimizeOutfits(outfitDir) {
  const summary = { changed: 0, skipped: 0, beforeBytes: 0, afterBytes: 0, errors: [] };
  const entries = await readdir(outfitDir, { withFileTypes: true });
  for (const entry of entries) {
    const extension = extname(entry.name).toLowerCase();
    if (!entry.isFile() || entry.name.startsWith(".") || !imageExtensions.has(extension)) continue;

    try {
      const path = join(outfitDir, entry.name);
      const { size } = await stat(path);
      summary.beforeBytes += size;
      summary.afterBytes += size;

      const optimizedBytes = await optimizeFile(path, extension, size);
      if (optimizedBytes === undefined) {
        summary.skipped++;
      } else {
        summary.changed++;
        summary.afterBytes += optimizedBytes - size;
      }
    } catch (error) {
      summary.errors.push(`${entry.name}: ${error instanceof Error ? error.message : error}`);
    }
  }
  return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const outfitDir = fileURLToPath(new URL("../public/outfits/", import.meta.url));
    const { changed, skipped, beforeBytes, afterBytes, errors } = await optimizeOutfits(outfitDir);
    const mb = (bytes) => (bytes / 1_000_000).toFixed(2);
    console.log(`outfits: ${changed} optimized, ${skipped} skipped, ${mb(beforeBytes)} MB -> ${mb(afterBytes)} MB`);
    for (const error of errors) console.error(`outfits: ${error}`);
    if (errors.length > 0) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
