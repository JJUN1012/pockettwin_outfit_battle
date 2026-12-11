import { lstatSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { planOutfitFiles, renderOutfitGallery, renderOutfitsModule } from "./outfit-files.mjs";

const outfitDir = fileURLToPath(new URL("../public/outfits/", import.meta.url));
const output = new URL("../data/outfits.generated.ts", import.meta.url);
const galleryOutput = new URL("../docs/outfits.md", import.meta.url);

function writeIfChanged(path, content) {
  const previous = lstatSync(path, { throwIfNoEntry: false }) && readFileSync(path, "utf8");
  if (previous !== content) writeFileSync(path, content);
}

try {
  const entries = readdirSync(outfitDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map(({ name }) => ({ name, mtimeMs: statSync(join(outfitDir, name)).mtimeMs }));
  const { renames, outfits, errors } = planOutfitFiles(entries);

  if (errors.length > 0) throw new Error(errors.join("\n"));

  for (const { from, to } of renames) {
    const target = join(outfitDir, to);
    if (lstatSync(target, { throwIfNoEntry: false })) {
      throw new Error(`Cannot rename ${from} to ${to}: destination already exists.`);
    }
    renameSync(join(outfitDir, from), target);
    console.log(`renamed: ${from} -> ${to}`);
  }

  writeIfChanged(output, renderOutfitsModule(outfits));
  writeIfChanged(galleryOutput, renderOutfitGallery(outfits));

  if (outfits.length < 8) console.warn("outfits: at least 8 images are required to start a game");
  console.log(`outfits: ${outfits.length} registered`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
