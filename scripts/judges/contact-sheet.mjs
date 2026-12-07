import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
const [dir, seqFile, out] = process.argv.slice(2);
const SEQ = JSON.parse(await readFile(seqFile, "utf8"));
const T = 150, pad = 6, ids = Object.keys(SEQ), cols = Math.max(...ids.map((i) => SEQ[i].length));
const comps = [];
for (const [r, id] of ids.entries()) for (const [c, pose] of SEQ[id].entries()) {
  const isNew = pose.includes("-");
  const tile = await sharp(path.join(dir, `${id}-${pose}.png`)).resize(T, T).png().toBuffer();
  if (isNew) comps.push({ input: { create: { width: T, height: T, channels: 4, background: "#ffe0a8" } }, left: pad + c * (T + pad), top: pad + r * (T + pad) });
  comps.push({ input: tile, left: pad + c * (T + pad), top: pad + r * (T + pad) });
}
await sharp({ create: { width: pad + cols * (T + pad), height: pad + ids.length * (T + pad), channels: 4, background: "#f4ece4" } }).composite(comps).png().toFile(out);
console.log("ok");
