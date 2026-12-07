// 홍채(채도 있는 색) → 피부색으로 바뀐 칸만 세어 눈 영역을 찾는다. 가장 큰 덩어리 2개(두 눈)를 합친다.
import path from "node:path";
import sharp from "sharp";
const dir = process.argv[2];
const N = 512, B = 8, G = N / B;
const px = async (f) => (await sharp(f).resize(N, N).ensureAlpha().raw().toBuffer());
const skin = (r, g, b) => r > 225 && g > 185 && b > 165 && r - b > 15 && r - b < 80;
const res = {};
for (const id of ["theme","artist","design","story","impact"]) {
  const a = await px(path.join(dir, `${id}-free.png`)), b = await px(path.join(dir, `${id}-free-blink.png`));
  const cnt = new Uint16Array(G * G);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    const was = skin(a[i], a[i + 1], a[i + 2]), now = skin(b[i], b[i + 1], b[i + 2]);
    if (!was && now && b[i + 3] > 240) cnt[((y / B) | 0) * G + ((x / B) | 0)]++;
  }
  const on = (g) => cnt[g] > B * B * 0.3;
  const seen = new Uint8Array(G * G), clusters = [];
  for (let s = 0; s < G * G; s++) {
    if (!on(s) || seen[s]) continue;
    const st = [s]; seen[s] = 1; let n = 0, x0 = G, y0 = G, x1 = 0, y1 = 0;
    while (st.length) { const p = st.pop(); n++; const x = p % G, y = (p / G) | 0;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]) { const qx = x + dx, qy = y + dy, q = qy * G + qx;
        if (qx >= 0 && qy >= 0 && qx < G && qy < G && on(q) && !seen[q]) { seen[q] = 1; st.push(q); } } }
    clusters.push({ n, box: [x0, y0, x1 + 1, y1 + 1] });
  }
  clusters.sort((p, q) => q.n - p.n);
  const top = clusters.slice(0, 2);
  const box = [Math.min(...top.map((c) => c.box[0])), Math.min(...top.map((c) => c.box[1])), Math.max(...top.map((c) => c.box[2])), Math.max(...top.map((c) => c.box[3]))].map((v) => +(v / G).toFixed(3));
  res[id] = box;
  console.log(id, JSON.stringify(box), "clusters", clusters.slice(0, 4).map((c) => c.n).join(","));
}
console.log(JSON.stringify(res));
