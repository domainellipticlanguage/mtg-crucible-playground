# MTG Crucible Playground

**Live at [domainellipticlanguage.com/project/mtg-crucible-playground](https://domainellipticlanguage.com/project/mtg-crucible-playground/).**

A small static page (`index.html`, the example cards in `examples.json`, their art
in `art/`, and gallery thumbnails in `thumbs/`) that renders custom Magic: The
Gathering cards entirely in your browser, using the
[mtg-crucible](https://www.npmjs.com/package/mtg-crucible) browser build (v0.4.1+).
No build step, no install — just serve the folder.

Edit a card three ways — a structured **Advanced UI**, the **plaintext** card format,
or raw **JSON** — and it re-renders live via the `MtgCard` React component. Download
the rendered card as a PNG with the button under the preview.

## Run it

Open `index.html` in a modern browser. Because it loads ES modules from a CDN,
serve it over HTTP rather than `file://`:

```bash
npm run dev   # alias for: python3 -m http.server 8000
# then open http://localhost:8000/index.html
```

(Any static host works — GitHub Pages, Netlify, S3, etc. — serve the whole folder
so `art/` and `thumbs/` are reachable alongside `index.html`.)

## How it's wired

Everything is fetched from CDNs at runtime — nothing is bundled:

| Concern | Source | Why |
|---|---|---|
| Library + React component (`renderCard`, `toDisplayCard`, `MtgCard`) | **esm.sh** | Serves the package's `browser` export as native ES modules and rewrites bare imports. A plain file CDN can't do this. |
| Frame / mask / symbol / font assets (~190 MB) | **jsDelivr** (`/gh/...@0.4.1`) | A real CDN that tolerates a burst of requests and sends CORS headers. jsDelivr's *npm* mirror 403s this package (>150 MB), so we point at the GitHub repo tag instead. |
| Example cards | `examples.json`, fetched at runtime | Each entry is `{ id, title, blurb, card }` where `card` is a structured CardData object — easy to hand-edit, no embedded blob in `index.html`. |
| Example card art | resized webp files in `art/*.webp`, served alongside the page | Same-origin, no CDN; cards reference a short `art/<file>.webp` path. |
| Example thumbnails | pre-rendered webp files in `thumbs/*.webp` | The gallery shows finished cards instantly without rendering on load. |
| React / ReactDOM | **esm.sh**, pinned via the import map | The `MtgCard` preview component needs React. |

JSX is compiled in-browser by Babel standalone — fine for a playground; precompile
for a production deployment.

### Why client-side rendering works at all

`mtg-crucible` 0.4.1 ships a browser build behind a platform abstraction: instead of
`@napi-rs/canvas` + the filesystem, it uses the browser `Canvas`/`Image`/`FontFace`
APIs and `fetch`es assets on demand from `assetBaseUrl`. So the heavy native binary
and 190 MB of assets never load into the page — only the frames/symbols/fonts a card
needs (then HTTP-cached). Uploaded images and typed card data never leave the browser.

> Note: on the *first* `renderCard`, the library eagerly preloads all 76 mana/set
> symbol SVGs in parallel (so its synchronous rules-text layout can look them up).
> That one-time burst is why the asset CDN must tolerate bursts; afterwards they're
> cached.

## Examples

The example cards live in **`examples.json`** — an array of `{ id, title, blurb,
card }`, where `card` is a structured CardData object (the same shape the editor's
JSON tab shows). The page fetches it on load and the gallery shows each card's
pre-rendered `thumbs/<id>.webp`. Click one to load it into the editor.

To **add or edit an example**: edit `examples.json` (point `card.artUrl` at an
`art/<file>.webp`), then regenerate its thumbnail (see below).

## Image upload

In the Advanced UI, the **Upload** button next to the Art URL field reads a local
image with `FileReader` and uses it directly as the card art. It's a `data:` URL —
it never leaves your browser and needs no server.

## Downloading a card

The **Download PNG** button under the preview saves the rendered card exactly as
shown (a medium-quality PNG, same as right-click → "Save image as"). Double-faced
cards download both faces.

## Regenerating thumbnails

After editing `examples.json`, rebuild the gallery thumbnails:

```bash
npm run thumbnails   # alias for: node regen-thumbnails.mjs
```

> The `package.json` only holds dev-time helper scripts (`dev` for the local
> static web server, and `thumbnails`). It has **no dependencies** — there's
> nothing to `npm install`, and the served page never touches it. The page is
> still pure static HTML loading everything from CDNs at runtime.

It renders each card's front face with the Node renderer and writes a resized
`thumbs/<id>.webp`. It resolves the renderer from a local `mtg-crucible` install
(falling back to the sibling `../mtg-crucible/dist`) and borrows `sharp` from the
sibling `domainellipticlanguage.com` project if it isn't installed here. These are
dev-only dependencies — the served page never uses them.

New art: drop a web-sized `art/<file>.webp` in `art/` and reference it from the
card's `artUrl`.

## Upgrading mtg-crucible

Bump the version in `index.html`: the three import-map entries
(`esm.sh/mtg-crucible@…`) and the version in the header comment. esm.sh builds this
large package on demand, so a brand-new release may 404 there for a little while
after it lands on npm.
