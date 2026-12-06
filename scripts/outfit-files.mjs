import { extname } from "node:path";

const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg"]);
const OUTFIT_ID = /^outfit-(\d{2,})$/;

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
