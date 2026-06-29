// Regenerate the gallery thumbnails from examples.json.
//
// examples.json is the source of truth for the example cards: each entry has an
// id, title, blurb, and a structured `card` (CardData) whose art points at
// art/*.webp. This script pre-renders each card's front face with the Node
// renderer and writes a small thumbs/<id>.webp, so the gallery shows finished
// cards instantly without rendering them live in the browser.
//
// Workflow to update the examples: edit examples.json, then run this:
//   node regen-thumbnails.mjs
//
// (If a card references new art, drop the resized webp in art/ first — see README.)
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// sharp isn't a runtime dependency of this single-page project; borrow it from the
// sibling domainellipticlanguage.com project if it isn't installed locally.
let sharp;
try {
  sharp = (await import('sharp')).default;
} catch {
  const req = createRequire(join(HERE, '..', 'domainellipticlanguage.com', 'package.json'));
  sharp = req('sharp');
}

// The Node renderer (with frame assets) for pre-rendering thumbnails. Resolve it
// from the sibling mtg-crucible repo's build, falling back to an installed copy.
let renderCard;
for (const p of [
  '/Users/nathandunn/Projects/mtg-crucible/dist/index.js',
  'mtg-crucible',
]) {
  try { ({ renderCard } = require(p)); break; } catch { /* try next */ }
}
if (!renderCard) throw new Error('could not load mtg-crucible Node build for thumbnail rendering');

const THUMB_WIDTH = 280; // gallery thumbnails display ~120px; 280 is crisp on hi-dpi
const THUMB_QUALITY = 72;

const examples = JSON.parse(await readFile(join(HERE, 'examples.json'), 'utf8'));
await mkdir(join(HERE, 'thumbs'), { recursive: true });

// The cards reference art via page-relative tokens (art/foo.webp); the Node
// renderer needs real paths, so point each face's artUrl at the local file.
function localizeArt(card) {
  const c = JSON.parse(JSON.stringify(card));
  const fix = (x) => { if (x && typeof x.artUrl === 'string' && x.artUrl) x.artUrl = join(HERE, x.artUrl); };
  fix(c);
  if (c.linkedCard) fix(c.linkedCard);
  return c;
}

// Render a card's front face to thumbs/<id>.webp with the Node engine (trusted,
// so local art paths are allowed).
async function renderThumb(id, card) {
  const res = await renderCard(localizeArt(card), { quality: 'medium', format: 'webp', allowUnsafeArtUrls: true });
  const buf = await sharp(Buffer.from(res.frontFace))
    .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
    .webp({ quality: THUMB_QUALITY })
    .toBuffer();
  await writeFile(join(HERE, 'thumbs', `${id}.webp`), buf);
}

for (const ex of examples) {
  await renderThumb(ex.id, ex.card);
  console.log(`rendered thumbs/${ex.id}.webp`);
}

console.log(`\nregenerated ${examples.length} thumbnail(s) from examples.json`);
