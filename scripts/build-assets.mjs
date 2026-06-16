// Build script: generate webp thumbnails for every JPG and write manifest.json.
//
// Usage: npm run assets
//
// - Walks data/originals/<folder>/<file>.jpg recursively.
// - Writes public/thumbs/<folder>/<file>.webp (longest side 400px, q72).
// - Skips a thumb that already exists and is newer than its source.
// - Writes public/manifest.json describing all folders/images.
//
// Re-runnable and incremental. Safe to run on a partial dataset.

import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ORIGINALS_DIR = path.join(ROOT, "data", "originals");
const THUMBS_DIR = path.join(ROOT, "public", "thumbs");
const MANIFEST_PATH = path.join(ROOT, "public", "manifest.json");

const THUMB_LONGEST_SIDE = 400;
const WEBP_QUALITY = 72;

/** Recognised image extensions (case-insensitive). */
const JPG_RE = /\.jpe?g$/i;

/** Locale-aware natural sort (handles Japanese + numbers nicely). */
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const byName = (a, b) => collator.compare(a, b);

/** Return mtimeMs of a path, or -1 if it doesn't exist. */
async function mtimeOf(p) {
  try {
    const st = await fs.stat(p);
    return st.mtimeMs;
  } catch {
    return -1;
  }
}

async function main() {
  // If there's no data yet, write an empty manifest and exit cleanly.
  let topEntries;
  try {
    topEntries = await fs.readdir(ORIGINALS_DIR, { withFileTypes: true });
  } catch {
    console.warn(`No originals directory at ${ORIGINALS_DIR}; writing empty manifest.`);
    await writeManifest({ generatedAt: new Date().toISOString(), totalImages: 0, folders: [] });
    return;
  }

  const folderNames = topEntries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort(byName);

  const folders = [];
  let processed = 0;
  let totalImages = 0;

  for (const folderName of folderNames) {
    const srcFolder = path.join(ORIGINALS_DIR, folderName);
    const outFolder = path.join(THUMBS_DIR, folderName);
    await fs.mkdir(outFolder, { recursive: true });

    const files = (await fs.readdir(srcFolder, { withFileTypes: true }))
      .filter((e) => e.isFile() && JPG_RE.test(e.name))
      .map((e) => e.name)
      .sort(byName);

    const images = [];

    for (const file of files) {
      const srcPath = path.join(srcFolder, file);
      const thumbName = file.replace(JPG_RE, ".webp");
      const outPath = path.join(outFolder, thumbName);

      // Incremental: skip if thumb is newer than source.
      const [srcMtime, outMtime] = await Promise.all([mtimeOf(srcPath), mtimeOf(outPath)]);
      const needsBuild = outMtime < 0 || outMtime < srcMtime;

      if (needsBuild) {
        try {
          await sharp(srcPath)
            .rotate() // respect EXIF orientation
            .resize({
              width: THUMB_LONGEST_SIDE,
              height: THUMB_LONGEST_SIDE,
              fit: "inside",
              withoutEnlargement: true,
            })
            .webp({ quality: WEBP_QUALITY })
            .toFile(outPath);
        } catch (err) {
          // Don't let one bad file abort the whole build.
          console.warn(`  ! skipped ${folderName}/${file}: ${err.message}`);
          continue;
        }
      }

      const id = `${folderName}/${file}`;
      images.push({
        id,
        name: file,
        thumb: `/thumbs/${folderName}/${thumbName}`,
      });

      processed++;
      if (processed % 200 === 0) {
        console.log(`  ...processed ${processed} images`);
      }
    }

    totalImages += images.length;
    folders.push({ name: folderName, count: images.length, images });
  }

  await writeManifest({
    generatedAt: new Date().toISOString(),
    totalImages,
    folders,
  });

  console.log(
    `Done. ${totalImages} images across ${folders.length} folders. Manifest: ${MANIFEST_PATH}`
  );
}

async function writeManifest(manifest) {
  await fs.mkdir(path.dirname(MANIFEST_PATH), { recursive: true });
  await fs.writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2), "utf8");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
