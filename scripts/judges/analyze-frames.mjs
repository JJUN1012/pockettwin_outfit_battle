// 프레임 정렬 확인 + 팻말 면(빈 크림색 사각형) 위치 찾기 + 512px 축소본 만들기
import path from "node:path";
import { writeFile } from "node:fs/promises";
import sharp from "sharp";
const [dir, out] = process.argv.slice(2);
const ids = ["theme","artist","design","story","impact"];
const N = 256;
const SEQ = JSON.parse(await (await import("node:fs/promises")).readFile(process.env.SEQ, "utf8"));

async function raw(file) {
  const { data, info } = await sharp(file).resize(N, N).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}
/** 오른쪽 절반(팔을 들지 않는 쪽) 불투명 영역의 경계 상자 */
function bboxRight({ data, w, h }) {
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = w / 2; x < w; x++) {
    if (data[(y * w + x) * 4 + 3] > 200) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  return [x0, y0, x1, y1];
}
/** 크림색(밝고 채도 낮음) 픽셀 중 가장 큰 연결 덩어리의 경계 상자(0~1) */
function paddle({ data, w, h }) {
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2], a = data[i * 4 + 3];
    mask[i] = a > 240 && r > 232 && g > 225 && b > 205 && Math.max(r, g, b) - Math.min(r, g, b) < 34 ? 1 : 0;
  }
  const seen = new Uint8Array(w * h);
  let best = null;
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || seen[s]) continue;
    const stack = [s]; seen[s] = 1;
    let n = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
    while (stack.length) {
      const p = stack.pop(); n++;
      const x = p % w, y = (p / w) | 0;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      for (const q of [p - 1, p + 1, p - w, p + w]) if (q >= 0 && q < w * h && mask[q] && !seen[q] && Math.abs((q % w) - x) <= 1) { seen[q] = 1; stack.push(q); }
    }
    if (!best || n > best.n) best = { n, box: [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h] };
  }
  return best && { area: +(best.n / (w * h)).toFixed(4), box: best.box.map((v) => +v.toFixed(4)) };
}

const rig = {};
for (const id of ids) {
  rig[id] = {};
  for (const pose of SEQ[id]) {
    const file = path.join(dir, `${id}-${pose}.png`);
    const img = await raw(file);
    rig[id][pose] = { rightBox: bboxRight(img) };
    if (pose !== "rest") rig[id][pose].paddle = paddle(img);
    await sharp(file).resize(512, 512).png({ compressionLevel: 9 }).toFile(path.join(out, `${id}-${pose}.png`));
  }
  console.log(id, JSON.stringify(rig[id]));
}
await writeFile(path.join(out, "..", "rig-seq12.json"), JSON.stringify(rig, null, 1));
