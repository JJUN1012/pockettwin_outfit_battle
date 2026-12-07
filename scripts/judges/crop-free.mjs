import path from "node:path";
import sharp from "sharp";
const [src, out, cropRatio = "0.6"] = process.argv.slice(2);
for (const id of ["theme","artist","design","story","impact"]) {
  // 투명 여백을 잘라 낸다(반투명 후광은 남긴다).
  const trimmed = await sharp(path.join(src, id + ".png")).trim({ threshold: 1 }).png().toBuffer();
  const m = await sharp(trimmed).metadata();
  await sharp(trimmed).resize({ height: 640 }).png({ compressionLevel: 9 }).toFile(path.join(out, id + "-full.png"));
  const h = Math.round(m.height * Number(cropRatio));
  await sharp(trimmed).extract({ left: 0, top: 0, width: m.width, height: h }).resize({ width: 360 }).png({ compressionLevel: 9 }).toFile(path.join(out, id + "-upper.png"));
  console.log(id, m.width, m.height, "crop h", h);
}
