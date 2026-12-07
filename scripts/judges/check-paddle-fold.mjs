// 팻말 원근 변형에서 격자 삼각형이 뒤집히는지(접힘) 확인. 사용: node scripts/judges/check-paddle-fold.mjs [감쇠 폭, 기본 0.02]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(__dirname + "/../../docs/prototypes/judge-motion/index.html", "utf8");
const grab = (name) => { const a = html.indexOf(`const ${name} = {`) + `const ${name} = `.length; const b = html.indexOf("\n};", a); return eval("(" + html.slice(a, b + 2) + ")"); };
const RIG = grab("RIG"), SEQ = grab("RAISE_SEQ"), BET = grab("BETWEEN_BOXES");
const SKEW = { theme: [0.8155, 0.0428], artist: [0.7483, 0.0393], design: [0.6913, 0.0363], story: [0.6424, 0.0338], impact: [0.6000, 0.0315] };
const e = +process.argv[2] || 0.02, G = 40;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
for (const id of Object.keys(SEQ)) {
  const [sx, sy] = SKEW[id]; let worst = [1];
  for (const pose of SEQ[id].slice(1)) {
    const b0 = pose === "raise" ? RIG[id].paddle : BET[id][pose] || RIG[id][pose];
    const [l, t, h, b] = [b0[0] - .03, b0[1] - .03, b0[2] + .03, b0[3] + .03], c = (l + h) / 2, hw = (h - l) / 2;
    const f = (i, j) => { const x = i / G, y = j / G, dx = x - c, m = ss(l - e, l, x) * (1 - ss(h, h + e, x)) * ss(t - e, t, y) * (1 - ss(b, b + e, y));
      return [x + (sx - 1) * dx * m, y + ((y - b) * .08 * dx / hw + sy * dx) * m]; };
    const det = (a, p, q) => ((p[0] - a[0]) * (q[1] - a[1]) - (p[1] - a[1]) * (q[0] - a[0])) * G * G;
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
      const d = Math.min(det(f(i, j), f(i + 1, j), f(i, j + 1)), det(f(i + 1, j + 1), f(i, j + 1), f(i + 1, j)));
      if (d < worst[0]) worst = [+d.toFixed(3), pose, i, j];
    }
  }
  console.log(id, "falloff", e, "min det", JSON.stringify(worst));
}
