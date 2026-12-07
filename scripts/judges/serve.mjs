// 심사위원 모션 시안 확인용 정적 서버. 저장소 루트를 그대로 보여 준다(WebGL 텍스처는 file://에서 막히므로 서버로 연다).
// 사용: node scripts/judges/serve.mjs [port] → http://127.0.0.1:5179/docs/prototypes/judge-motion/
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const port = Number(process.argv[2] || 5179);
const types = { ".html": "text/html; charset=utf-8", ".png": "image/png", ".webp": "image/webp", ".js": "text/javascript", ".css": "text/css" };

http.createServer(async (req, res) => {
  const rel = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, "");
  let file = path.join(root, rel);
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  if (rel === "" || rel.endsWith("/")) file = path.join(file, "index.html");
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" }).end(body);
  } catch { res.writeHead(404).end("not found"); }
}).listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port}/docs/prototypes/judge-motion/`));
