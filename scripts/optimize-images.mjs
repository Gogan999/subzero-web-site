// Cleans up photos (straight off a phone or Google Drive) before you commit them.
//
//   npm run images                 → every photo in src/assets
//   npm run images -- path/to/dir  → just that folder
//
// Every photo, big or small:
//   • has its hidden data removed (GPS location, camera details, date, owner name)
//   • is turned upright
// Photos larger than 1600px or 450 KB are also shrunk. The team photo in brand/ can be
// 2400px because it fills the home page. Photos that are already clean and small are
// left alone, so it's safe to run any time.

import { readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative } from 'node:path';
import sharp from 'sharp';

const maxEdge = (file) => (basename(dirname(file)) === 'brand' ? 2400 : 1600);
const MAX_BYTES = 450 * 1024;
const root = process.argv[2] ?? 'src/assets';
const exts = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (exts.has(extname(entry.name).toLowerCase())) yield path;
  }
}

function encode(img, file, quality) {
  const ext = extname(file).toLowerCase();
  if (ext === '.png') return img.png({ compressionLevel: 9, palette: true });
  if (ext === '.webp') return img.webp({ quality });
  if (ext === '.avif') return img.avif({ quality: Math.round(quality * 0.75) });
  return img.jpeg({ quality, mozjpeg: true });
}

// GPS coordinates can sit in any of these blocks.
const hasHiddenData = (meta) => Boolean(meta.exif || meta.xmp || meta.iptc);

let cleaned = 0;
let shrunk = 0;
let saved = 0;
for await (const file of walk(root)) {
  const input = await readFile(file);
  const meta = await sharp(input).metadata();
  const edge = maxEdge(file);
  const tooBig = Math.max(meta.width ?? 0, meta.height ?? 0) > edge;
  const tooHeavy = input.length > MAX_BYTES;
  const hidden = hasHiddenData(meta);
  if (!tooBig && !tooHeavy && !hidden) continue;

  // sharp leaves hidden data out of what it saves; rotate() applies the
  // "which way is up" note first so the photo doesn't end up sideways.
  const img = sharp(input)
    .rotate()
    .resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true });
  const output = await encode(img, file, tooBig || tooHeavy ? 80 : 90).toBuffer();

  // A file that is only heavy isn't worth re-saving if it doesn't get smaller.
  // One with hidden data is always replaced, whatever the size.
  if (!hidden && !tooBig && output.length >= input.length) continue;
  if (hasHiddenData(await sharp(output).metadata())) throw new Error(`Could not remove hidden data from ${file}`);

  await writeFile(file, output);
  if (hidden) cleaned++;
  if (output.length < input.length) shrunk++;
  saved += input.length - output.length;
  const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
  console.log(`✓ ${relative('.', file)}  ${kb(input.length)} → ${kb(output.length)}${hidden ? '  (hidden data removed)' : ''}`);
}

console.log(
  cleaned || shrunk
    ? `\nRemoved hidden data from ${cleaned} photo(s) and shrank ${shrunk}. Saved ${(saved / 1024 / 1024).toFixed(1)} MB.`
    : 'Every photo is already clean and small.',
);
