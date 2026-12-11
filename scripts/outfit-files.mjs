import { extname } from "node:path";

const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg"]);
const OUTFIT_ID = /^outfit-(\d{2,})$/;
const GALLERY_COLUMNS = 4;

/** @param {{ name: string, mtimeMs: number }[]} entries */
export function planOutfitFiles(entries) {
  /** @type {Map<bigint, { outfitId: string, name: string }>} */
  const registered = new Map();
  const unnamed = [];
  const renames = [];
  const errors = [];
  let maxNumber = BigInt(0);

  for (const { name, mtimeMs } of entries) {
    const extension = extname(name).toLowerCase();
    if (name.startsWith(".") || !IMAGE_EXTENSIONS.has(extension)) continue;

    const outfitId = name.slice(0, -extension.length);
    const match = OUTFIT_ID.exec(outfitId);
    if (!match) {
      unnamed.push({ name, mtimeMs, extension });
      continue;
    }

    const number = BigInt(match[1]);
    const existing = registered.get(number);
    if (existing) {
      errors.push(`duplicate outfit number: ${existing.name}, ${name}`);
      continue;
    }
    registered.set(number, { outfitId, name });
    if (number > maxNumber) maxNumber = number;
  }

  if (errors.length > 0) return { renames, outfits: [], errors };

  unnamed.sort((a, b) => a.mtimeMs - b.mtimeMs || (a.name < b.name ? -1 : 1));
  for (const { name, extension } of unnamed) {
    const number = ++maxNumber;
    const outfitId = `outfit-${String(number).padStart(2, "0")}`;
    const target = `${outfitId}${extension}`;
    renames.push({ from: name, to: target });
    registered.set(number, { outfitId, name: target });
  }

  const outfits = [...registered]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, { outfitId, name }]) => ({ outfitId, imageRef: `outfits/${name}` }));

  return { renames, outfits, errors };
}

/** @param {{ outfitId: string, imageRef: string }[]} outfits */
export function renderOutfitsModule(outfits) {
  const rows = outfits.map(({ outfitId, imageRef }) =>
    `  { outfitId: ${JSON.stringify(outfitId)}, imageRef: ${JSON.stringify(imageRef)} },\n`,
  );
  return `// 자동 생성 파일. 직접 고치지 말고 npm run outfits 로 다시 만든다.\nexport const OUTFIT_FILES = [\n${rows.join("")}] as const;\n`;
}

/** @param {string} value */
function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/** @param {{ outfitId: string, imageRef: string }[]} outfits */
export function renderOutfitGallery(outfits) {
  const lines = [
    "<!-- 자동 생성 파일. 직접 고치지 말고 npm run outfits 로 다시 만든다. -->",
    "# 코디 이미지 갤러리",
    "",
    `\`public/outfits/\`의 코디 ${outfits.length}장. 게임의 코디 고르기 화면과 같은 순서다. 이미지를 누르면 원본이 열린다.`,
    "",
  ];

  if (outfits.length === 0) {
    lines.push("코디 이미지가 없다.");
    return `${lines.join("\n")}\n`;
  }

  lines.push("<table>");
  for (let index = 0; index < outfits.length; index += GALLERY_COLUMNS) {
    const cells = outfits.slice(index, index + GALLERY_COLUMNS).map(({ outfitId, imageRef }) => {
      const path = escapeHtml(encodeURI(`../public/${imageRef}`));
      const label = escapeHtml(outfitId);
      return `<td align="center"><a href="${path}"><img src="${path}" width="200" alt="${label}"></a><br><sub>${label}</sub></td>`;
    });
    lines.push("<tr>", ...cells, "</tr>");
  }
  lines.push("</table>");

  return `${lines.join("\n")}\n`;
}
