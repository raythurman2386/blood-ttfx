# ttfx web — static browser platform

Static, no-build web front end for **ttfx** (Generate / Explore / View / Share): vanilla HTML, CSS
and ES modules in `web/site/`, with the pure-Blood core compiled to freestanding WebAssembly and
wrapped by a thin JS bridge. No framework, no bundler, no external fonts/CDNs/network requests,
no cookies or analytics.

## Quick start

```sh
# 1. build the wasm engine + bridge output (web/wasm -> web/site/assets/ttfx_web.wasm)
bash tools/web/build_wasm.sh

# 2. serve the static site with the right MIME types + no-store caching
python3 tools/web/serve.py            # http://127.0.0.1:8080/
python3 tools/web/serve.py 9000       # custom port (or --port 9000)

# 3. run the test suite (Node ESM, no dependencies)
node tools/web/test_site.mjs
REQUIRE_BRIDGE=1 node tools/web/test_site.mjs   # fail if the real bridge smoke test cannot run
bash tools/web/verify_web.sh          # full web chain: wasm + bridge + preset parity + site + manifest
```

Any static host works (`python3 -m http.server`, nginx, Cloudflare Pages, GitHub Pages, …) as
long as `.wasm` is served as `application/wasm` and all paths stay under the site root
(`web/site/`). All links and data fetches are relative, so subpath hosting works.

## GitHub Pages

Deployment is static and ready to go: the checked-in `web/site/assets/ttfx_web.wasm`
means Pages CI does not need the Blood compiler. `.github/workflows/pages.yml` verifies the
asset, runs `REQUIRE_BRIDGE=1 node tools/web/test_site.mjs`, uploads `web/site` as the Pages
artifact and deploys it on `main` using GitHub-hosted `ubuntu-latest` runners.

`.github/workflows/ci.yml` runs on every pull request and push to `main`: a fast `web` job
(Node 22: site tests + manifest validation) and a `blood` job on `ubuntu-latest` that installs
the Blood toolchain pinned by `package.lock` plus Clang/lld, then runs `tools/verify.sh` and
`tools/web/verify_web.sh`.

1. Push the repo to GitHub (`main`).
2. In **Settings → Pages**, set **Source** to **GitHub Actions** (the workflow also runs on
   manual dispatch).
3. The site publishes at `https://<user>.github.io/<repo>/` (for this repo,
   `https://raythurman2386.github.io/blood-ttfx/`).

All links, data fetches, wasm URLs and embed snippets are relative, so project subpaths work
without configuration. `.html` routes (`play.html`, `embed.html`, `effect.html`) need no SPA
fallback or 404 rules; `web/site/.nojekyll` is included. For a custom domain, add a `CNAME`
file in `web/site/` pointing at the domain.

If you change the engine or ABI, rebuild and commit the wasm before pushing:

```sh
bash tools/web/build_wasm.sh
git add web/site/assets/ttfx_web.wasm
```

GitHub Pages serves `.wasm` over HTTPS; `ttfx-bridge.js` fetches and compiles the bytes with
`WebAssembly.compile(bytes)` (no streaming MIME requirement), and clipboard APIs work in this
secure context.

## Routes

| File | Purpose |
| --- | --- |
| `index.html` | **Explore** — brand hero, featured Ravenwood × ttfx showcase (text poster, click-to-play once), curated gallery (15 items from `data/gallery.json`) with search + effect/tag filters and a single live card at a time, 39-effect catalog, how-it-works/credits. |
| `play.html` | **Generate / playground** — studio header, gallery quick looks + surprise me, effect picker grouped by origin, richer preset cards, text/title/seed/run controls, shell-like extra flags, ASCII-art banner toolbar (`auto`/`block`/`classic`/`compact`/`mini`, `bannerize`, auto-art-on-paste, provenance status), live wasm terminal preview (play/pause/restart/loop/speed/scrub/frame counter), fullscreen expand, live `#r=` permalink, CLI strip, embed snippet, downloads (`.ttfx`, `.html`, recipe `.json`), validation and render errors. Supports `?effect=<id>` and `#r=<recipe>`. |
| `embed.html` | **View / Share** — chrome-free player reading `#r=<recipe>` (or `?r=<payload>`). Query flags: `chrome=0` (hide title/footer chrome; default embed snippets now use `chrome=0` with 640×420 for readable type), `autoplay=0`, `loop=1`, `speed=0.5\|1\|2`, `bg=transparent` (truly transparent root/frame/screen). Controls: play/pause, restart, loop, speed, fullscreen (stateful `aria-pressed`), copy final text, `.ttfx`/`.html` downloads, open in playground. Invalid/missing/unknown-effect recipes show the fatal error card. |
| `effect.html?id=<effect>` | **Docs / demo** for one of the 39 effects: blurb, tags, origin, flags table, default run settings, presets (play in the sample panel, copy CLI, remix in playground), and an on-demand wasm sample (never autoplays on load). Missing `id` falls back to `highlight`; unknown ids warn and fall back. |
| `data/effects.json` | Manifest: 39 effects (37 ttfx parity ports + `blooddrip` + `pulse`), defaults, 84 presets, flag hints; examples carry fitted banner art + `art: {source, style}` provenance. |
| `data/gallery.json` | Featured Ravenwood (curated character art) + 15 curated gallery items with generated banner art + `art` metadata. |

### Assets

- `assets/site.css` — shared blood-ink design system: ink `#090909`, bone `#e3e1dd`, muted
  `#8a8a85`, arterial reds `#ff1739/#ed2344`, hairlines, terminal-first monospace stack,
  reduced-motion, prefers-contrast, forced-colors, print and 320 px reflow rules.
- `assets/recipe.js` — **pure** recipe codec (no DOM, runs in Node and browsers).
- `assets/sgr.js` — **pure** XSS-safe ANSI SGR-only parser (strips OSC/DCS/APC/PM/CSI/C0/C1).
- `assets/player.js` — pooled-span DOM renderer + rAF playback controller + shortcut binder.
- `assets/ui.js` — shared DOM/clipboard/download/reduced-motion/fetch helpers.
- `assets/engine.js` — lazy loader that imports the real `./ttfx-bridge.js` (`loadEngine()`).
- `assets/explore.js`, `play.js`, `embed.js`, `effect.js` — per-page controllers.
- `assets/favicon.svg` — original blood-drop + terminal-cursor mark.
- `assets/ttfx-bridge.js`, `assets/ttfx_web.wasm` — hand-written bridge + pure-Blood wasm
  module (`web/wasm/`); the site only calls the bridge contract (`loadEngine`,
  `engine.open/renderAll/exportTtfx/exportHtml/banner`).

## ASCII-art banner generator

Short example strings are rendered as fitted FIGlet-style banners by a **pure-Blood**
generator in `src/formats/banner.blood` with precompiled glyph tables in
`src/formats/banner_fonts.blood`. Fonts are vendored with licenses under
`tools/webgen/fonts/`: ANSI Regular (`block`, MIT as declared upstream), and FIGlet
`standard`/`small`/`mini` (`classic`/`compact`/`mini`, BSD-3-Clause). `ANSI Shadow` is not
vendored; the old gallery Colorshift banner was regenerated from `BLOOD` with the vetted
block font. See `NOTICE` and `tools/webgen/fonts/README.md`.

```
banner_render(text, style, max_cols, max_rows) -> BannerResult {
  ok, style, text, width, height, scaled, fallback, wrapped, message
}
```

- Styles/order: `auto` tries `block → classic → compact → mini`; an explicit style starts
  there and falls down the remaining ladder; plain fallback otherwise. Unknown styles behave
  like `auto`. Caps clamp `cols 8..240`, `rows 3..120`.
- Layout: greedy word wrapping and 1-column glyph gap, blank separator row between wrapped
  banner rows, trimmed trailing spaces/blank lines; short 1–3 character alphanumeric inputs
  may scale block art 2×; existing block/box art passes through (`style: plain`,
  `message: "already art"`); non-ASCII decorative characters are dropped with a message;
  deterministic, no runtime `.flf` parsing or I/O.
- WASM export `ttfx_web_banner` (JSON `BannerRequest` → `BannerResult` JSON, two-phase
  byte buffer); JS adapter `engine.banner(text, { style, maxCols, maxRows })`.
- Data/example regeneration: `node tools/webgen/bannerize_examples.mjs` (add `--check`) uses
  the real WASM generator with caps `76×12`; 39 defaults + 84 presets + 15 gallery items are
  generated as unique **block** art (138/138, max 75×11, 138 unique sources/texts), while
  featured Ravenwood stays curated. Font tables regenerate with
  `python3 tools/webgen/gen_banner_fonts.py` (`--check`).
- Recipe schema v1 optional `art: {source, style}` stores provenance while `text` stays the
  engine input (so CLI/embed/frames stay deterministic and backward compatible; recipes
  without `art` encode byte-identically). Playground banner toolbar: bannerize button,
  style picker, auto-art on short single-line paste, metadata load/edit clearing, automatic
  refit when cols/rows change while art metadata is intact, auto-growing textarea (≤64
  visual lines for plain/curated art, ≤120 for generated art; native scroll only beyond).
- Validator/CI: `validate_manifest.py` checks `art` shape/presence; `verify_web.sh` and CI
  check font freshness, example idempotence, 139-case WASM/native parity, recipe
  round-trips/sizes (generated max 637 chars, featured 785), and site tests.

### Standalone HTML export compression

`ttfx export` / `engine.exportHtml` packs frames, zlib-compresses them, prefixes the
`TTFXZ1` marker and embeds standard base64 in the non-executing octet-stream script. The
inline player decodes asynchronously with `DecompressionStream("deflate")` (Chrome/Firefox/
Safari 16.4+), retains legacy raw-blob playback, caps inflate at 128 MiB and shows a readable
fallback on corrupt data or missing support. Across all 139 examples total HTML size dropped
~95% (median 3.69 MB → 158 KB; `matrix/default` 42.9 MB → 2.57 MB; max 4.42 MB);
`.ttfx` output is byte-identical. New core helpers:
`encode_frames_blob_compressed` / `decode_frames_blob_compressed`; old
`encode_frames_blob` / `decode_frames_blob` retain their contract.

## Pure Blood core / thin JS boundary

The Blood core (`src/`, `caps: []`) does all parsing, layout, RNG, effects, frame stepping,
cartridge and HTML export. `web/wasm` + `web/session` expose it over a raw C ABI with zero wasm
imports; `web/site/assets/ttfx-bridge.js` is the only hand-written glue (encode request JSON,
allocate/copy strings, step frames, raise readable errors). The browser JS never
reimplements effects: it builds requests, feeds frames to an SGR renderer, and handles UI,
routing, sharing and accessibility.

## Recipe schema and share scheme

`assets/recipe.js` exports `normalizeRecipe`, `validateRecipe`, `canonicalJson`,
`recipeToRequest`, `encodeRecipe`, `decodeRecipe`, `cliCommand`, `embedSnippet`, `tokenizeShell`,
`shellQuote`, limits/defaults.

Canonical recipe (stable key order):

```json
{
  "v": 1,
  "effect": "waves",
  "title": "Ravenwood × ttfx",
  "text": "…exact UTF-8 text/ASCII art…",
  "seed": "42",
  "fps": 60,
  "cols": 80,
  "rows": 23,
  "max_frames": 3000,
  "no_color": false,
  "wrap_text": false,
  "xterm_colors": false,
  "anchor_canvas": "sw",
  "anchor_text": "sw",
  "options": ["--wave-count", "2"],
  "flags": "--optional raw extra-flags text"
}
```

- `seed` is always a decimal **u64 string** (accepted on input as string, number or bigint;
  never rounded through JS `Number`).
- `options` is the complete ordered list of tokens after the effect name (preset options then
  extra flags). `flags` is optional raw extra-flags text for round-tripping the playground input.
- Limits: text ≤ 8,192 UTF-8 bytes; link `r=…` ≤ 8 KiB; decoded JSON ≤ 64 KiB; cols 20–240;
  rows 8–120; fps 1–60; `max_frames` 0–3000; ≤ 256 option tokens, each ≤ 512 bytes; title ≤ 120
  chars (control/bidi stripped); flags ≤ 1,024 bytes; seed 0–`2^64-1`; anchors
  `nw n ne w c e sw s se`.
- URL fragment: `#r=1z.<base64url(deflate-raw(canonicalJson))>` via
  `CompressionStream('deflate-raw')`, falling back to `#r=1j.<base64url(utf8 json)>` when
  compression is unavailable. Decoding accepts both, enforces caps **before/while inflating**
  (streaming 64 KiB limit), strict base64url and strict UTF-8 (`fatal: true`).
- `recipeToRequest` maps to the bridge request fields exactly: `effect`, `input` (text),
  `options`, `seed` (decimal string), `cols`, `rows`, `fps`, `max_frames`, `no_color`,
  `wrap_text`, `xterm_colors`, `anchor_canvas`, `anchor_text`.
- `play.html` keeps `#r=…` in sync with `history.replaceState` (debounced through the render
  refresh); `embed.html` and `effect.html` presets consume it.

### CLI command format

`cliCommand(recipe)` produces one exact POSIX command (single-quote escaping with `'\''`,
`printf %s` fed to stdin, deterministic flags before the effect, effect options after):

```sh
printf %s 'hello\nworld' | ttfx --seed 42 --canvas-width 80 --canvas-height 24 --frame-rate 60 --max-frames 120 --virtual-clock --no-color --wrap-text --xterm-colors --anchor-canvas sw --anchor-text sw waves --wave-count 2
```

`--max-frames` is emitted only when `max_frames > 0`; boolean flags are emitted only when true.
The command expects the `ttfx` CLI on your `PATH`. In this repo the built binary is
`target/ttfx-blood`; install it as `ttfx` with `./tools/install-cli.sh` (or replace `ttfx`
with `./target/ttfx-blood` when running from the repo root). `ttfx-screensaver` is a separate
KDE/Wayland service controller (`start|stop|status|restart|log`), not the effect runner.

### Embed snippet

```html
<iframe src="https://host/path/embed.html?chrome=0#r=1z.…" title="Ravenwood × ttfx" width="640" height="420" loading="lazy" allow="fullscreen" style="border:0;max-width:100%"></iframe>
```

The snippet's `embed.html` URL is resolved relative to the playground URL, the title is
HTML-attribute escaped, and the height follows the canvas cell aspect ratio.

## Accessibility & safety

- **Reduced motion:** `prefers-reduced-motion: reduce` (watched live) shows the final frame and
  never autoplays on play/embed/gallery/featured; explicit Play buttons still animate. Edits
  under reduced motion render the final frame. CSS transitions/animations are disabled.
- **Playback:** rAF timing with fps/speed and catch-up cap; pause/restart/loop/speed/scrub;
  auto-suspends when the tab is hidden or the screen leaves the viewport. Gallery autoplays
  nothing; only one card is live at a time and the previous card is restored to its poster.
- **Keyboard:** Space/K play/pause, R restart, ←/→ ±1 frame, Home/End, F fullscreen on
  play/embed; ignored in inputs/buttons/links/modifiers and scoped to the sample panel on
  `effect.html`. Arrow keys scroll a focused overflowing terminal region natively.
- **Semantics:** skip links, landmarks, one `h1` per page, labeled controls, `aria-pressed`
  play buttons, `role="status"` polite announcements (frame counts update visually, not per
  frame), `role="alert"` validation errors with `aria-invalid` on the offending field, the
  animation `<pre>` is `aria-hidden` while a hidden semantic final-text region carries the
  readable output, and `<noscript>` fallbacks point at data/manifest.
- **Visual:** visible 2 px focus rings, AA-contrast palette (metadata/placeholders/footer ≥
  4.5:1), terminal text fits the preview pane by container-query scaling with no artificial
  font floor (no clipping/scrollbars at 20–240 cols × 320–1440 px; 80 cols ≈ 6.8 px @390 /
  5.4 px @320), 320 px reflow without page-level horizontal scroll, dark-only `color-scheme`
  with `prefers-contrast` and `forced-colors` overrides, print rules, coarse-pointer 44 px
  touch targets. Direct `?effect=`/`#r=` playground loads hide quick looks on phones so the
  preview stays near the top; terminal `bg=transparent` is honored for embeds; fullscreen
  state is reflected with `aria-pressed`; single-frame `pulse` cards/buttons report `1 frame
  · still`; Explore retry/offscreen pause states are handled safely.
- **XSS/ANSI:** user text/options/titles/frames are data only. No `innerHTML`, `outerHTML`,
  `insertAdjacentHTML`, `document.write`, `eval`, `new Function` or storage APIs in site JS.
  Frames are parsed by `sgr.js` (SGR subset only; OSC 8/52, DCS, APC, PM, other CSI, C0/C1 and
  malformed escapes are dropped) and rendered as pooled `<span>` text nodes with CSSOM style
  properties from an internal palette. Titles/option labels are stripped of controls/bidi.
- **CSP:** every page carries a restrictive CSP meta (`default-src 'self'; script-src 'self'
  'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src
  'none'; base-uri 'none'; form-action 'none'`); no inline scripts, inline event handlers, or
  inline style attributes. External links use `rel="noopener noreferrer"`.
- **Privacy:** no cookies, analytics, storage, third-party requests or remote fonts; recipes and
  text stay in the URL fragment/tab. `embed.html` is `noindex`.

## Tests

`node tools/web/test_site.mjs` covers:

- recipe normalization/defaults/canonical key order (incl. optional `art` provenance and
  byte-identical encoding when absent), seed forms (string/number/bigint/u64 bounds),
  unicode + surrogates, caps/limits, size rejection (8 KiB encoded / 64 KiB decoded inflate
  bomb);
- compressed (`1z`) and plain (`1j`) fragment round-trips, invalid hash/codec/JSON/UTF-8 errors;
- request mapping, CLI command exact order/quoting (including a `/bin/sh printf` round-trip
  with hostile text), shell tokenizer, embed snippet escaping/URL resolution;
- SGR parser: attributes, 16/256/24-bit colors, reverse, resets, OSC/DCS/CSI/C0/C1 stripping;
- static checks: all pages/assets exist, local refs resolve, no external assets/scripts/fonts,
  CSP present, no inline script/style/handlers, JS syntax via `node --input-type=module --check`,
  banned DOM sinks/eval/storage, HTML ids used by scripts exist;
- data file counts (39 effects, 84 presets, 15 gallery items + featured), `art` metadata
  shape/presence and generated-art fit checks;
- playground banner toolbar wiring (style picker, bannerize, auto-art-on-paste, status,
  auto-grow) and `art` round-trips;
- optional real wasm bridge smoke test when `assets/ttfx_web.wasm` + `ttfx-bridge.js` exist
  (`REQUIRE_BRIDGE=1` makes failures fatal).

Suite sizes: **129 Blood tests**, **12 bridge/Node tests**, **29 site tests**, **139/139**
manifest WASM-vs-native parity cases, **139/139** validator `--run` cases. Font tables must
match `gen_banner_fonts.py --check`; example JSON must match
`bannerize_examples.mjs --check`. WASM: 1,997,681 B raw / 682,023 B gzip, zero imports.

`tools/web/serve.py` is a stdlib-only threaded static server bound to `127.0.0.1` with
`application/wasm`, JS/JSON/CSS MIME types, `Cache-Control: no-store`, `nosniff`, and
extensionless `/play` → `/play.html` redirects.

## Credits / license

Effects designed by TerminalTextEffects (ChrisBuilds), Rust parity port by ttfx, pure-Blood
port blood-ttfx. MIT. Banner fonts: FIGlet `standard`/`small`/`mini` (BSD-3-Clause) and
`ANSI Regular` (MIT per upstream README) — see `NOTICE` and `tools/webgen/fonts/README.md`.
A personal benchmark-curiosity project — not an official ttfx or TerminalTextEffects release.
