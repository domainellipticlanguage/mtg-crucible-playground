// Regenerate the embedded example cards in index.html.
//
// Reads art/examples.source.json (ported from domainellipticlanguage.com) and:
//   1. Rewrites each "Art URL:" line to a clean `art/<file>` token and embeds a
//      resized webp data URI for it (#art-data) — the editor stays readable and
//      the page has no cross-origin dependency for card art.
//   2. Pre-renders each example to a small thumbnail with the Node renderer and
//      embeds it (#thumbs-data), so the gallery shows finished cards instantly
//      instead of rendering them live in the browser.
//
// Run: node build-examples.mjs
import { readFile, writeFile } from 'node:fs/promises';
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

async function dataUri(localName) {
  const buf = await sharp(join(HERE, 'art', localName))
    .resize({ width: ART_WIDTH, withoutEnlargement: true })
    .webp({ quality: ART_QUALITY })
    .toBuffer();
  return `data:image/webp;base64,${buf.toString('base64')}`;
}

const ART_LINE = /^Art URL:\s*(.+)$/gm;

// Pre-render a card's front face to a small embedded webp thumbnail. Points the
// art at the local files and renders with the Node engine (trusted, so local
// paths are allowed).
async function renderThumb(text) {
  const renderText = text.replace(ART_LINE, (m, url) => `Art URL: ${join(HERE, 'art', url.trim().split('/').pop())}`);
  const res = await renderCard(renderText, { quality: 'medium', format: 'webp', allowUnsafeArtUrls: true });
  const buf = await sharp(Buffer.from(res.frontFace))
    .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
    .webp({ quality: THUMB_QUALITY })
    .toBuffer();
  return `data:image/webp;base64,${buf.toString('base64')}`;
}

// The editor shows a clean `art/<file>` token; the app swaps it for the matching
// data URI (artMap) only at render time. Keeps the page self-contained without
// dumping a giant base64 blob into the visible card text.
const examples = [];
const artMap = {};
const thumbs = {};
for (const ex of source.examples) {
  thumbs[ex.id] = await renderThumb(ex.text);
  let text = ex.text;
  const bases = [...text.matchAll(ART_LINE)].map((m) => m[1].trim().split('/').pop());
  for (const base of bases) {
    const token = `art/${base}`;
    if (!artMap[token]) artMap[token] = await dataUri(base);
    text = text.replace(new RegExp(`^Art URL:.*${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.*$`, 'm'), `Art URL: ${token}`);
  }
  examples.push({ id: ex.id, title: ex.title, blurb: ex.blurb, text });
  console.log(`rendered thumb + tokenized ${bases.length} art image(s) for ${ex.id}`);
}

const htmlPath = join(HERE, 'index.html');
let html = await readFile(htmlPath, 'utf8');

// Ensure the art-data / thumbs-data blocks exist (older index.html may predate
// them); add them next to examples-data if missing.
const anchor = '<script type="application/json" id="examples-data">';
for (const id of ['art-data', 'thumbs-data']) {
  if (!html.includes(`id="${id}"`)) {
    html = html.replace(anchor, `<script type="application/json" id="${id}">{}</script>\n    ${anchor}`);
  }
}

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
inject('art-data', JSON.stringify(artMap));
inject('thumbs-data', JSON.stringify(thumbs));
await writeFile(htmlPath, html);

const artKb = (Buffer.byteLength(JSON.stringify(artMap)) / 1024).toFixed(0);
const thumbKb = (Buffer.byteLength(JSON.stringify(thumbs)) / 1024).toFixed(0);
console.log(`\ninjected ${examples.length} examples + ${Object.keys(artMap).length} embedded art (${artKb} KB) + ${Object.keys(thumbs).length} pre-rendered thumbnails (${thumbKb} KB) into index.html`);
