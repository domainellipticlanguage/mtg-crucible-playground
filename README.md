# MTG Crucible Playground

A small static page (`index.html` plus example art in `art/` and thumbnails in
`thumbs/`) that renders custom Magic: The Gathering cards entirely in your browser,
using the [mtg-crucible](https://www.npmjs.com/package/mtg-crucible) browser build
(v0.4.1+). No build step, no install — just serve the folder.

Edit a card three ways — a structured **Advanced UI**, the **plaintext** card format,
or raw **JSON** — and it re-renders live via the `MtgCard` React component.

## Run it

Open `index.html` in a modern browser. Because it loads ES modules from a CDN,
serve it over HTTP rather than `file://`:

```bash
python3 -m http.server 8000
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
| Example card art | resized webp files in `art/*.webp`, served alongside the page | Same-origin, no CDN; the editor shows a short `art/<file>.webp` token. |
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

Five advanced-frame example cards ship with the page. Their thumbnails are
pre-rendered to `thumbs/*.webp`, so the gallery shows finished cards instantly.
Click one to load it into the editor, where the art appears as a short
`art/<file>.webp` token pointing at the matching file in `art/`.

## Image upload

In the Advanced UI, the **Upload** button next to the Art URL field reads a local
image with `FileReader` and uses it directly as the card art. It's a `data:` URL —
it never leaves your browser and needs no server.

## Regenerating the examples

Source art lives in `art/`; `art/examples.source.json` holds the card definitions
(ported from domainellipticlanguage.com). To rebuild after changing either:

```bash
node build-examples.mjs
```

It resizes each art image to `art/<file>.webp`, pre-renders each card's thumbnail
to `thumbs/<id>.webp`, and injects the example list into `index.html` (the
`#examples-data` block). It borrows `sharp` from the sibling
`domainellipticlanguage.com` project if it isn't installed here.

## Upgrading mtg-crucible

Bump the version in `index.html` in two spots: the import-map entries
(`esm.sh/mtg-crucible@…`) and the `setAssetBaseUrl(...@0.4.1...)` call.
