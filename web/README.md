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
| `play.html` | **Generate / playground** — effect picker grouped by origin, preset chips, text/title/seed/run controls, shell-like extra flags, live wasm terminal preview (play/pause/restart/loop/speed/scrub/frame counter), live `#r=` permalink, CLI command, embed snippet, downloads (`.ttfx`, `.html`, recipe `.json`), validation and render errors. Supports `?effect=<id>` and `#r=<recipe>`. |
| `embed.html` | **View / Share** — chrome-free player reading `#r=<recipe>` (or `?r=<payload>`). Query flags: `chrome=0` (hide title/footer chrome), `autoplay=0`, `loop=1`, `speed=0.5\|1\|2`, `bg=transparent`. Controls: play/pause, restart, loop, speed, fullscreen, copy final text, `.ttfx`/`.html` downloads, open in playground. Invalid/missing recipes show a friendly error card. |
| `effect.html?id=<effect>` | **Docs / demo** for one of the 39 effects: blurb, tags, origin, flags table, default run settings, presets (play in the sample panel, copy CLI, remix in playground), and an on-demand wasm sample (never autoplays on load). Missing `id` falls back to `highlight`; unknown ids warn and fall back. |
| `data/effects.json` | Manifest: 39 effects (37 ttfx parity ports + `blooddrip` + `pulse`), defaults, 84 presets, flag hints. |
| `data/gallery.json` | Featured Ravenwood recipe + 15 curated gallery items. |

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
  `engine.open/renderAll/exportTtfx/exportHtml`).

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

### Embed snippet

```html
<iframe src="https://host/path/embed.html#r=1z.…" title="Ravenwood × ttfx" width="640" height="384" loading="lazy" allow="fullscreen" style="border:0;max-width:100%"></iframe>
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
- **Visual:** visible 2 px focus rings, AA-contrast palette, 12–18 px terminal text (min 12 px in
  main viewers; horizontal scroll inside the terminal region at narrow widths), 320 px reflow
  without page-level horizontal scroll, dark-only `color-scheme` with `prefers-contrast` and
  `forced-colors` overrides, print rules.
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

- recipe normalization/defaults/canonical key order, seed forms (string/number/bigint/u64
  bounds), unicode + surrogates, caps/limits, size rejection (8 KiB encoded / 64 KiB decoded
  inflate bomb);
- compressed (`1z`) and plain (`1j`) fragment round-trips, invalid hash/codec/JSON/UTF-8 errors;
- request mapping, CLI command exact order/quoting (including a `/bin/sh printf` round-trip
  with hostile text), shell tokenizer, embed snippet escaping/URL resolution;
- SGR parser: attributes, 16/256/24-bit colors, reverse, resets, OSC/DCS/CSI/C0/C1 stripping;
- static checks: all pages/assets exist, local refs resolve, no external assets/scripts/fonts,
  CSP present, no inline script/style/handlers, JS syntax via `node --input-type=module --check`,
  banned DOM sinks/eval/storage, HTML ids used by scripts exist;
- data file counts (39 effects, 84 presets, 15 gallery items + featured);
- optional real wasm bridge smoke test when `assets/ttfx_web.wasm` + `ttfx-bridge.js` exist
  (`REQUIRE_BRIDGE=1` makes failures fatal).

`tools/web/serve.py` is a stdlib-only threaded static server bound to `127.0.0.1` with
`application/wasm`, JS/JSON/CSS MIME types, `Cache-Control: no-store`, `nosniff`, and
extensionless `/play` → `/play.html` redirects.

## Credits / license

Effects designed by TerminalTextEffects (ChrisBuilds), Rust parity port by ttfx, pure-Blood
port blood-ttfx. MIT. A personal benchmark-curiosity project — not an official ttfx or
TerminalTextEffects release.
