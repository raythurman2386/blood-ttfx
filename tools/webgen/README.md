# webgen data tools

Source data for the static ttfx web site lives in `web/site/data/`:

- `effects.json` — 39 effects (37 ttfx + `blooddrip` + `pulse`), each with a
  default run, 1–3 presets and curated CLI flag hints. Every `options` array is
  an ordered list of effect-parser tokens (after the effect name).
- `gallery.json` — featured Ravenwood (`waves`, 80×23) plus 15 showcase items
  drawn from the manifest effects.

## Bannerize examples

Regenerate every manifest default, preset and gallery item as fitted ASCII
banner art using the real WASM Blood generator (`engine.banner`, caps
`maxCols=76`, `maxRows=12`):

```sh
node tools/webgen/bannerize_examples.mjs
node tools/webgen/bannerize_examples.mjs --check
```

The tool is Node 18+ ESM with stdlib only. It loads `engine.banner` from
`web/site/assets/ttfx-bridge.js` and `web/site/assets/ttfx_web.wasm` (build the
wasm first with `bash tools/web/build_wasm.sh` if needed). It is deterministic
and idempotent: JSON is written with stable 2-space indentation plus a trailing
newline (preserving key order and literal UTF-8), and `--check` exits non-zero
without writing when either data file is stale. Non-curated `art.source` /
`art.style` values and stored `options` are preserved on reruns; curated
source, style and option overrides are applied authoritatively every run.

The curated featured `ravenwood` entry is never touched. All other examples
store their plain source phrase and fitting style as `art`:

```json
"art": { "source": "BLOOD", "style": "block" }
```

- `source` — plain source phrase the art was generated from (non-empty,
  well-formed UTF-8, max 8192 bytes, no C0/C1 controls other than tab/LF).
- `style` — one of `auto`, `block`, `classic`, `compact` or `mini`; the stored
  value reproduces the stored `text` exactly when passed back to
  `engine.banner(source, { style, maxCols: 76, maxRows: 12 })`.
- Decorative non-ASCII characters and decorative-only lines are stripped when
  deriving a source from older plain-text examples. The explicit curated
  override map (`CURATED_SOURCES`, keyed by `<effect>/default`,
  `<effect>/<preset>` or `gallery/<item-id>`) is authoritative and pins a
  concise semantic phrase for every weak/thin, awkward or duplicated example so
  all 138 generated items fit bold `block` art within 76×12 with distinct
  sources and texts. Highlights include `gallery/matrix-rain` → `WAKE UP NEO`,
  `gallery/blooddrip-machine` → `BLOOD MACHINE`, `gallery/decrypt-access` →
  `ACCESS GRANTED`, `gallery/thunderstorm-front` → `STORM FRONT`,
  `matrix/red-code` → `RED PILL`, `highlight/default` → `HIGHLIGHT`,
  `wipe/default` → `ONE LINE`, `colorshift/default` → `RED SHIFT`,
  `expand/default` → `EXPAND`, `decrypt/default` → `DECRYPT`,
  `blooddrip/default` → `BLOOD IN`, `matrix/default` → `MATRIX`,
  `thunderstorm/default` → `THUNDER`, `unstable/default` → `UNSTABLE`,
  `vhstape/default` → `TRACKING`, and cleaned strings `STIGMATA`,
  `TRACKING ERROR` and `ERROR CORRECT`. Presets sharing a former default
  phrase and gallery duplicates get their own distinct semantic phrases (for
  example `waves/tide` → `HIGH TIDE`, `gallery/colorshift-banner` →
  `COLOR SHIFT`, `gallery/smoke-rising` → `SMOKE RISING`). The full list lives
  in `tools/webgen/bannerize_examples.mjs`.
- `CURATED_OPTIONS` re-applies deterministic option fixes on reruns instead of
  trusting stored tokens: `laseretch/scanline` uses `--etch-pattern algorithm`
  (the only animating etch pattern; upstream group values such as
  `row_top_to_bottom` emit one blank frame), and the `swarm` examples tune
  `--swarm-size` / `--swarm-area-count-range` so `swarm/default`,
  `swarm/red-swarm` and `swarm/ember` complete naturally under the 3000-frame
  recipe/WASM cap while keeping their palettes.
- Every generated result must be fitted art (`ok=true`, `fallback=false`,
  style in `block|classic|compact|mini`, width ≤ 76, height ≤ 12) with no
  dropped/unsupported characters.

## Fonts and licenses

Banner fonts are vendored under `tools/webgen/fonts/`; see its `README.md` for
provenance, checksums and license details. `ANSI Regular.flf` (`block`, MIT as
declared upstream) and `standard.flf` / `small.flf` / `mini.flf`
(`classic`/`compact`/`mini`, BSD-3-Clause in `FIGLET-LICENSE`) are compiled into
`src/formats/banner_fonts.blood` by `gen_banner_fonts.py` (supports `--check`).
ANSI Shadow is not vendored.

## Validate

Static schema/text checks (stdlib only):

```sh
python3 tools/webgen/validate_manifest.py
```

Run every manifest default, preset and gallery item through the CLI
(`target/ttfx-blood`, 8 frames, virtual clock, temp HOME/TMPDIR):

```sh
python3 tools/webgen/validate_manifest.py --run
```

Options: `--effects PATH`, `--gallery PATH`, `--bin PATH`, `--max-frames N`,
`--timeout SECONDS`.

The validator enforces the 39 expected effect ids, unique preset/gallery names,
scale caps (`cols` 20–240, `rows` 8–120, `fps` 1–60, non-negative seeds), line
count/display width fit, `flags` coverage for every option flag used by the
default and presets, and `art` metadata shape (`source`/`style` required, no
unknown keys). `art` metadata is required on every manifest default/preset and
gallery item and optional on the curated featured entry; `--run` then checks
that the CLI accepts every stored text and options combination.
