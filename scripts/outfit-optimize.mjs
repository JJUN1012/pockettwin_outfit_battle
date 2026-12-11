export const MAX_OUTFIT_EDGE = 1024;

/** @param {{ width: number, height: number }} metadata */
export function needsResize({ width, height }) {
  return Math.max(width, height) > MAX_OUTFIT_EDGE;
}

/**
 * @param {{ width: number, height: number, isPalette: boolean }} metadata
 * @param {string} extension Lowercase file extension including the dot.
 */
export function needsOptimization(metadata, extension) {
  return needsResize(metadata) || (extension === ".png" && !metadata.isPalette);
}

/** @param {string} extension Lowercase file extension including the dot. */
export function outputOptions(extension) {
  return extension === ".png"
    ? { format: "png", options: { palette: true, quality: 90, compressionLevel: 9 } }
    : { format: "jpeg", options: { quality: 85, mozjpeg: true } };
}
