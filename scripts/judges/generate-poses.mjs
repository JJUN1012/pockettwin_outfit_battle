// 2단계: 심사석용 포즈 프레임 생성(rest·raise·mid·사이 프레임·눈 감은 그림). 사용(프로젝트 루트에서): node --env-file=.env.local scripts/judges/generate-poses.mjs <outFile> <pose> <input.png> [input2.png ...]
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const key = process.env.OPENAI_API_KEY;
if (!key) throw new Error("OPENAI_API_KEY missing");
const MODEL = process.env.IMAGE_MODEL || "gpt-image-2.6-sunburst";
const [outFile, pose, ...inputs] = process.argv.slice(2);

const STYLE = `Art style: soft pastel cel shading, clean thick dark-brown outlines, cute chibi proportions with a big head, big glossy sparkly eyes, rosy blush, small rounded hands, high-detail clean illustration.
Transparent background. No table, no chair, no floor, no text, no letters, no logo, no frame, no drop shadow.`;

const PROMPTS = {
  rest: (hasPoseRef) => `The FIRST image is the character design. Keep exactly the same character: same face, eye color, hairstyle, hair color, outfit, accessories and colors.
${hasPoseRef ? "The SECOND image is the POSE AND FRAMING reference: match its body angle, head angle, framing, scale and position on the canvas as exactly as possible (but keep the FIRST image's character design).\n" : ""}New pose: a judge sitting behind a long judging table (the table is NOT drawn). Upper body only, from the top of the head down to the waist; the waist is cut off by the bottom edge of the canvas.
Body, shoulders and face are turned in a 3/4 view toward the viewer's LEFT (about 40 degrees), eyes looking toward the lower left, gentle pleasant expression.
Both arms are lowered, forearms resting forward near the bottom edge, hands relaxed, holding nothing. Remove hand-held props (clipboard, palette, brush, sketchbook, book, etc.); keep accessories that are worn on the head and body.
The character fills the LOWER 66% of the canvas, horizontally centered. The TOP 34% of the canvas is empty transparent space.
${STYLE}`,
  raise: () => `Edit this image. Keep the same character, the same framing, the same body angle, the same head angle, the same scale and exactly the same position on the canvas.
Change ONLY the arm on the LEFT side of the image: that arm is now raised high and the character's own hand grips the gold handle of a score paddle held up above and slightly in front of the head, inside the empty top area of the canvas.
The paddle is a blank cream-white rounded rectangle with a thin gold border, upright, its face turned toward the viewer. The paddle face is completely blank: no numbers, no text, no marks.
The other arm stays lowered as before. Expression: bright and confident, eyes still looking toward the lower left. Everything else unchanged.
${STYLE}`,
  mid: () => `The FIRST image is frame A (arm lowered) and the SECOND image is frame C (arm raised holding a blank score paddle) of the same character. Draw the in-between frame B.
Keep the same character, the same framing, the same body angle, the same scale and exactly the same position on the canvas as both frames.
Only the arm on the LEFT side of the image differs: it is halfway up, elbow bent at shoulder height, the hand gripping the gold handle of the same blank cream paddle, which is at about ear height beside the head, tilted slightly. Paddle face blank: no numbers, no text.
The other arm stays lowered. Everything else unchanged.
${STYLE}`,
};

PROMPTS.blink = () => `Edit this image. Change ONLY the eyes: both eyes are gently closed in a natural mid-blink, drawn as soft curved closed-eyelid lines with the eyelashes, in the same art style.
Keep EVERYTHING else pixel-identical: same character, face shape, mouth, eyebrows, blush, hair, glasses (if any), outfit, arms, paddle (if any), framing, position and scale. Do not move or redraw anything except the eyes.
${STYLE}`;
const BETWEEN = (what) => `The FIRST and SECOND images are two consecutive animation key frames of the same character raising a score paddle. Draw the in-between frame that comes exactly halfway between them.
Keep the same character, the same framing, the same body angle, the same head angle, the same scale and exactly the same position on the canvas as both frames. Same face, same expression family, same outfit.
Only the arm on the LEFT side of the image (and the paddle it holds) is in between the two key frames: ${what}
The paddle is the same blank cream rounded rectangle with a thin gold border and gold handle; its face is completely blank (no numbers, no text). The other arm stays as in the key frames.
${STYLE}`;
PROMPTS.low = () => BETWEEN("the arm is just starting to lift from the lowered position: elbow bent and low, the hand gripping the paddle handle at about chest height in front of the shoulder, the paddle tilted and still below the chin.");
PROMPTS.high = () => BETWEEN("the arm is almost fully raised: the hand is just above the top of the head, the paddle held up at about the height of the top of the head, tilted slightly less than in the first key frame.");
// 2배 프레임: 기존 5장 사이마다 1장씩
PROMPTS.p1 = () => BETWEEN("the hand has just picked up the paddle and the forearm is beginning to lift: elbow low beside the waist, the hand gripping the paddle handle at about stomach height, the paddle low in front of the body, tilted, its lower part may be cut off by the bottom edge.");
PROMPTS.p3 = () => BETWEEN("the arm is lifting: elbow bent and still below the shoulder, the hand gripping the paddle handle at about shoulder/chin height, the paddle beside the lower face, tilted a little less than in the first key frame.");
PROMPTS.p5 = () => BETWEEN("the arm is lifting higher: elbow at shoulder height or a bit above, the hand at about eye/forehead height, the paddle beside the upper part of the head, nearly upright.");
PROMPTS.p7 = () => BETWEEN("the arm is nearly fully extended upward: the hand is a little above the top of the head, the paddle held up almost as high as in the second key frame, almost upright.");
// 30fps용: 팻말이 가장 많이 움직이는 칸 사이에 1장씩
PROMPTS.half = () => BETWEEN("the arm and the paddle are exactly halfway between their positions and angles in the two key frames (hand, elbow and paddle all midway; the paddle tilt is also midway).");
PROMPTS.desc = () => BETWEEN(process.env.DESC);
const prompt = PROMPTS[pose](inputs.length > 1);
const form = new FormData();
form.append("model", MODEL);
form.append("prompt", prompt);
form.append("size", "1024x1024");
form.append("quality", "high");
form.append("background", "transparent");
form.append("output_format", "png");
form.append("n", "1");
for (const ref of inputs) form.append("image[]", new Blob([await readFile(ref)], { type: "image/png" }), path.basename(ref));
const started = Date.now();
const response = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
const body = await response.json();
if (!response.ok) throw new Error(`${outFile}: HTTP ${response.status} ${body?.error?.message ?? ""}`);
const b64 = body.data?.[0]?.b64_json;
if (!b64) throw new Error(`${outFile}: no image`);
await mkdir(path.dirname(outFile), { recursive: true });
await writeFile(outFile, Buffer.from(b64, "base64"));
console.log(`${path.basename(outFile)}: ok ${Math.round((Date.now() - started) / 1000)}s tokens=${body.usage?.total_tokens}`);
