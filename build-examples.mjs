// Regenerate the embedded example cards in index.html.
//
// Reads art/examples.source.json (ported from domainellipticlanguage.com) and:
//   1. Resizes each "Art URL:" image to a web-friendly art/<file>.webp and
//      rewrites the source token to point at it — the page fetches real files
//      (same-origin) instead of carrying giant base64 blobs.
//   2. Pre-renders each example to a small thumbnail with the Node renderer and
//      writes it to thumbs/<id>.webp, so the gallery shows finished cards
//      instantly instead of rendering them live in the browser.
//   3. Injects the example list (#examples-data) into index.html.
//
// Run: node build-examples.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// sharp isn't a dependency of this single-file project; borrow it from the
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

const ART_WIDTH = 700; // card art renders fairly small; 700px is plenty
const ART_QUALITY = 80;
const THUMB_WIDTH = 280; // gallery thumbnails display ~120px; 280 is crisp on hi-dpi
const THUMB_QUALITY = 72;

const source = JSON.parse(await readFile(join(HERE, 'art', 'examples.source.json'), 'utf8'));

await mkdir(join(HERE, 'thumbs'), { recursive: true });

// Resize an original art image to a web-friendly webp next to it (e.g.
// art/crucible-art.png -> art/crucible-art.webp) and return the page-relative token.
async function writeArt(localName) {
  const token = `art/${localName.replace(/\.\w+$/, '.webp')}`;
  const buf = await sharp(join(HERE, 'art', localName))
    .resize({ width: ART_WIDTH, withoutEnlargement: true })
    .webp({ quality: ART_QUALITY })
    .toBuffer();
  await writeFile(join(HERE, token), buf);
  return token;
}

const ART_LINE = /^Art URL:\s*(.+)$/gm;

// Pre-render a card's front face to a small thumbnail at thumbs/<id>.webp. Points
// the art at the local files and renders with the Node engine (trusted, so local
// paths are allowed).
async function writeThumb(id, text) {
  const renderText = text.replace(ART_LINE, (m, url) => `Art URL: ${join(HERE, 'art', url.trim().split('/').pop())}`);
  const res = await renderCard(renderText, { quality: 'medium', format: 'webp', allowUnsafeArtUrls: true });
  const buf = await sharp(Buffer.from(res.frontFace))
    .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
    .webp({ quality: THUMB_QUALITY })
    .toBuffer();
  await writeFile(join(HERE, 'thumbs', `${id}.webp`), buf);
}

// The editor shows a clean art/<file>.webp token; the renderer fetches that real
// file directly. Keeps the page text readable and free of base64 blobs.
const examples = [];
const writtenArt = new Set();
for (const ex of source.examples) {
  await writeThumb(ex.id, ex.text);
  let text = ex.text;
  const bases = [...text.matchAll(ART_LINE)].map((m) => m[1].trim().split('/').pop());
  for (const base of bases) {
    let token = `art/${base.replace(/\.\w+$/, '.webp')}`;
    if (!writtenArt.has(token)) {
      token = await writeArt(base);
      writtenArt.add(token);
    }
    text = text.replace(new RegExp(`^Art URL:.*${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.*$`, 'm'), `Art URL: ${token}`);
  }
  examples.push({ id: ex.id, title: ex.title, blurb: ex.blurb, text });
  console.log(`wrote thumb + ${bases.length} art image(s) for ${ex.id}`);
}

const htmlPath = join(HERE, 'index.html');
let html = await readFile(htmlPath, 'utf8');

function inject(id, payload) {
  const open = `<script type="application/json" id="${id}">`;
  const close = '</script>';
  const start = html.indexOf(open);
  if (start === -1) throw new Error(`#${id} block not found in index.html`);
  const from = start + open.length;
  const end = html.indexOf(close, from);
  html = html.slice(0, from) + payload + html.slice(end);
}
inject('examples-data', JSON.stringify(examples));
await writeFile(htmlPath, html);

console.log(`\ninjected ${examples.length} examples + wrote ${writtenArt.size} art webp(s) + ${examples.length} thumbnail(s) to disk`);
