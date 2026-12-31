# Architecture

`blood-ttfx` is split into a pure, deterministic core package and a thin native host.
The split is enforced by Blood's package capabilities: the core declares `caps: []`, while
only the host can touch files, stdio, terminals, clocks or processes.

## Repository layout

```text
src/
  core/      low-level pure utilities (types, RNG, geometry, easing, graphics, hexterm)
  engine/    input preprocessing, model/state, stepping/rendering, parsers, particles/trees
  effects/   all 37 ttfx effects + original `blooddrip` + `pulse` example
  formats/   `.ttfx` motion-cartridge codec and standalone HTML exporter
  tests/     core, engine, format, Wave 0 and host-independent tests
host/
  package.blood, src/   native CLI, run loop, TTY runtime, parsers, host tests
  screensaver/          native ttfx-screensaver controller package (start/stop/status/log)
web/
  session/              pure ttfx-web facade: effect enum, CLI-parity parsers, Session, caps
  wasm/                 zero-import wasm32 cdylib bridge (ttfx-web-wasm) + Node parity tests
  site/                 static Explore/Play/Embed/effect-docs site (vanilla ESM, data, assets)
experiments/
  effects/   parked `pipes`/`aquarium` prototypes (not compiled or CLI-registered)
tools/
  parity/    golden cases and differential verification against reference ttfx
  bench/     benchmark harness and recorded results
  demo/      screensaver launcher, CLI smoke suite and GIF helper
  web/       wasm build, static server, bridge/site/manifest parity checks
  webgen/    manifest/gallery validator (static + runtime against the native CLI)
docs/        architecture, parity, benchmarks, custom effects, roadmap and media
```

## Package and capability boundary

- **Core (`package.blood`, `src/`)**: package `ttfx`, namespace `ttfx`, `caps: []`.
  Every module is pure and deterministic. Tests build an `EngineCtx` from text, config and
  an RNG seed; the shared engine lives in `src/engine/`.
- **Host (`host/package.blood`, `host/src/`)**: package `ttfx-cli`, namespace `ttfx_cli`,
  entry `ttfx_cli.main`. It owns argv parsing, file/stdio/TTY I/O, the run loop, recording,
  playback, export and screensaver modes. It depends on the core package and never leaks
  host capability into it.
- **Screensaver controller (`host/screensaver/`)**: package `ttfx-screensaver`, namespace
  `ttfx_screensaver`, entry `ttfx_screensaver.main`. A capability-gated native CLI for the
  KDE Plasma Wayland screensaver wrapper (start/stop/status/restart/log).
- **Web session (`web/session/`)**: package `ttfx-web`, namespace `ttfx_web`, `caps: []`.
  Pure `OpenRequest` JSON DTO, closed 39-variant `EffectSlot`, bounded deterministic
  `Session` (virtual clock, input/canvas/fps/frame caps, visible-dims meta), and option
  parsers kept in sync with `host/` for exact CLI validation semantics.
- **WebAssembly bridge (`web/wasm/`)**: package `ttfx-web-wasm`, namespace `ttfx_web_wasm`,
  `caps: []`, `ffi.symbols: ["ttfx_web_*"]`. Free-standing `wasm32-unknown-unknown` cdylib
  (zero imports) exporting raw C ABI `ttfx_web_open/step/frame_len/read_frame/meta_json/
  close/export_ttfx/export_html`; built by `tools/web/build_wasm.sh` into
  `web/site/assets/ttfx_web.wasm` and wrapped by hand-written `ttfx-bridge.js`.
- **Web site (`web/site/`)**: static no-build site (`index.html` Explore, `play.html`
  playground, `embed.html` viewer, `effect.html` docs/demo) over `data/effects.json` (39
  effects, 84 presets) and `data/gallery.json` (Ravenwood feature + 15 items). Recipe state
  lives in the URL fragment (`#r=1z` deflate-raw / `1j` plain, base64url canonical JSON).
  JS is limited to the bridge, `recipe.js`, SGR-only `sgr.js`, pooled DOM `player.js` and UI
  glue; no framework, external requests, cookies or analytics.
- **Tools and docs** live outside package `src` directories, so editor/tooling files and
  the Bloodshot promo source in `docs/media/` are not compiled into the packages.

## Runtime flow

1. `host/src/main.blood` parses global flags and the effect subcommand, then dispatches to a
   generic `run_effect<E: ttfx.Effect>` (or a platform subcommand).
2. `host/src/main.blood` reads input and constructs `EngineCtx`; `src/engine/input.blood`
   preprocesses ANSI/cursor/tab state and builds the canvas/layout and character grid.
3. The selected effect's `Effect.build` sets appearances, visibility, scenes, paths and
   event handlers using `EngineCtx`.
4. Each frame calls `Effect.next_frame`, usually `EngineCtx.update` followed by
   `EngineCtx.frame`; `src/engine/engine.blood` steps paths/scenes/events, resolves callbacks
   and renders dirty rows through `src/engine/model.blood`'s visual pool/character state.
5. The host writes frames to stdout/TTY or captures them for parity dumps, cartridges and
   export.

## Where to change things

| Task | Primary location |
| --- | --- |
| New effect | `src/effects/<name>.blood` (`namespace ttfx`, implement `Effect`), optional parser in `host/src/parsers/<name>.blood`, dispatch/help in `host/src/main.blood`; see `blooddrip` and `pulse` examples; `pipes`/`aquarium` prototypes are parked in `experiments/effects/` |
| Shared visual/motion/path/scene behavior | `src/engine/model.blood`, `src/engine/engine.blood` |
| Input preprocessing/layout | `src/engine/input.blood` |
| Color/gradient/easing/geometry/RNG helpers | `src/core/` |
| Cartridge format or HTML export | `src/formats/` |
| CLI behavior / TTY runtime | `host/src/` |
| Screensaver controller / installer | `host/screensaver/src/main.blood`, `tools/demo/install-screensaver.sh` |
| Web session facade / parser parity / caps | `web/session/src/` (`parsers/` mirrors `host/src/parsers` + baseline parsers) |
| Web WASM ABI / JS bridge | `web/wasm/src/bridge.blood`, `web/site/assets/ttfx-bridge.js`, `tools/web/build_wasm.sh` |
| Web UI / recipes / renderer | `web/site/` (`assets/recipe.js`, `sgr.js`, `player.js`, page controllers) |
| Effect manifest / gallery data | `web/site/data/effects.json`, `web/site/data/gallery.json`, `tools/webgen/validate_manifest.py` |
| Parity cases | `tools/parity/cases.txt` plus oracle-derived hashes; never hash from Blood output |
| Benchmarks | `tools/bench/bench.py` and `docs/BENCHMARKS.md` generated results |
| Packaging/docs | root `README.md`, `AGENTS.md`, `docs/` |

Keep byte-identical behavior with the ttfx legacy engine, keep core pure (`caps: []`), and
run `tools/verify.sh` before committing.
