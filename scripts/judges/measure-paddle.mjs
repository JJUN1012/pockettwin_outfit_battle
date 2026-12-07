// 파일별 오른쪽 절반 경계 상자와 팻말 중심 높이
import sharp from "sharp";
const N = 256;
for (const file of process.argv.slice(2)) {
  const { data } = await sharp(file).resize(N, N).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
  let r = [N, N, 0, 0];
  for (let y = 0; y < N; y++) for (let x = N / 2; x < N; x++) if (data[(y * N + x) * 4 + 3] > 200) r = [Math.min(r[0], x), Math.min(r[1], y), Math.max(r[2], x), Math.max(r[3], y)];
  const mask = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) { const [R, G, B, A] = data.subarray(i * 4, i * 4 + 4); mask[i] = A > 240 && R > 232 && G > 225 && B > 205 && Math.max(R, G, B) - Math.min(R, G, B) < 34 ? 1 : 0; }
  const seen = new Uint8Array(N * N); let best = null;
  for (let s = 0; s < N * N; s++) { if (!mask[s] || seen[s]) continue; const st = [s]; seen[s] = 1; let n = 0, b = [N, N, 0, 0];
    while (st.length) { const p = st.pop(); n++; const x = p % N, y = (p / N) | 0; b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x + 1), Math.max(b[3], y + 1)];
      for (const q of [p - 1, p + 1, p - N, p + N]) if (q >= 0 && q < N * N && mask[q] && !seen[q] && Math.abs((q % N) - x) <= 1) { seen[q] = 1; st.push(q); } }
    if (!best || n > best.n) best = { n, b }; }
  const box = best.b.map((v) => +(v / N).toFixed(4));
  console.log(file.split(/[\/]/).pop(), "R" + r.join(","), "box[" + box.join(",") + "]", "y" + ((box[1] + box[3]) / 2).toFixed(3));
}
