// 1단계: 심사위원 캐릭터 디자인(전신) 생성. 사용(프로젝트 루트에서): node --env-file=.env.local scripts/judges/generate-designs.mjs <outDir> [id...]
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const key = process.env.OPENAI_API_KEY;
if (!key) throw new Error("OPENAI_API_KEY missing");
const MODEL = process.env.IMAGE_MODEL || "gpt-image-2.6-sunburst";
const outDir = process.argv[2];
const only = process.argv.slice(3);
const REFS = ["public/outfits/outfit-01.png", "public/outfits/outfit-20.png"];

const STYLE = `Create ONE brand-new ORIGINAL chibi character who is a judge in a cute fashion-battle game.
Match only the ART STYLE of the reference images: soft pastel cel shading, clean thick dark-brown outlines, about 2.5-heads-tall chibi proportions,
big glossy eyes with sparkly highlights, rosy blush, small rounded hands, cute detailed accessories (ribbons, frills, fluffy trims), high-detail clean illustration.
Do NOT copy the reference characters' faces, hairstyles, outfits or props; design a different character.
Full body, standing, body turned slightly to the viewer's left (3/4 view), centered with some margin, exactly one character,
transparent background, no text, no letters, no logo, no frame, no shadow box.`;

export const JUDGES = {
  theme: `Role: "the by-the-book judge" who checks how well the outfit fits the theme. Main color: royal blue (#4b5bd0) with navy and white.
Neat chin-length navy-blue bob with a tidy side part, round thin-rimmed glasses, gentle confident smile.
Tailored royal-blue blazer over a white blouse with a big ribbon tie, pleated skirt or neat shorts, knee socks, polished loafers.
Holding a clipboard with a checklist and a pen; small star-shaped badge on the lapel.
Headwear: NO hat, NO beret, NO cap. Only a slim navy headband with a small neat bow, so the bob haircut and glasses are the clear silhouette.`,
  artist: `Role: "the artist judge" who values original item combinations. Main color: rose pink (#d0507f) with cream and splashes of paint colors.
Wavy rose-pink hair, a tilted beret with a tiny paint-splash pin, playful wink.
Loose cream artist smock with colorful paint stains over a pink striped shirt, puffy shorts, mismatched cute socks.
Holding a wooden paint palette with dabs of color and a paintbrush.`,
  design: `Role: "the designer judge" who checks color, silhouette and harmony. Main color: emerald green (#2a9478) with beige and white.
Chocolate-brown hair in two round buns, focused clever expression.
Emerald-green tailored vest over a white shirt with puffed sleeves, a yellow measuring tape draped around the neck, a pincushion bracelet with pins.
Holding a small sketchbook with fabric swatches clipped to it.
NO glasses, NO eyewear of any kind. NO hat, NO beret, NO cap.
Instead: a few sewing pins and a tiny spool of thread stuck into the hair buns like hair ornaments, and an emerald ribbon tied around each bun; sharp confident eyes with a slight smirk.`,
  story: `Role: "the storyteller judge" who reads the story and action in an outfit. Main color: soft purple (#7b58c2) with lavender and gold.
Long flowing silver-lavender hair with a headband decorated with a small crescent moon and stars, dreamy kind smile.
Lavender dress with a short starry cape, gold trims, ankle boots.
Holding an open glowing storybook in both hands, a feather quill tucked behind the ear.`,
  impact: `Role: "the eye-catching personality judge" who loves memorable visual impact. Main color: warm amber orange (#d9922a) with yellow and white.
Bright blonde side ponytail, star-shaped sunglasses pushed up on the head, big energetic grin.
Cropped amber bomber jacket with a lightning-bolt patch over a white tee, sparkly skirt or shorts, chunky sneakers.
Making a peace sign with one hand, a lightning-bolt badge and small sparkles around the outfit.`,
};

async function generate(id) {
  const form = new FormData();
  form.append("model", MODEL);
  form.append("prompt", `${STYLE}\n\n${JUDGES[id]}`);
  form.append("size", "1024x1536");
  form.append("quality", "high");
  form.append("background", "transparent");
  form.append("output_format", "png");
  form.append("n", "1");
  for (const ref of REFS) {
    form.append("image[]", new Blob([await readFile(ref)], { type: "image/png" }), path.basename(ref));
  }
  const started = Date.now();
  const response = await fetch("https://api.openai.com/v1/images/edits", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  });
  const body = await response.json();
  if (!response.ok) throw new Error(`${id}: HTTP ${response.status} ${body?.error?.message ?? ""}`);
  const b64 = body.data?.[0]?.b64_json;
  if (!b64) throw new Error(`${id}: no image in response`);
  await writeFile(path.join(outDir, `${id}.png`), Buffer.from(b64, "base64"));
  return `${id}: ok ${Math.round((Date.now() - started) / 1000)}s usage=${JSON.stringify(body.usage ?? {})}`;
}

await mkdir(outDir, { recursive: true });
const ids = only.length ? only : Object.keys(JUDGES);
const results = await Promise.allSettled(ids.map(generate));
for (const result of results) console.log(result.status === "fulfilled" ? result.value : `FAIL ${result.reason.message}`);
