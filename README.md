# blood-ttfx

Terminal text effects in pure [Blood](https://blood-lang.org) — a port of
[ttfx](https://github.com/omacom/ttfx), itself a parity-exact Rust port of
[TerminalTextEffects](https://github.com/ChrisBuilds/terminaltexteffects) (TTE v0.15.0).

> **Note:** This is a personal benchmark-curiosity project — a pure-Blood port of ttfx/TerminalTextEffects built to explore the engine and language, not an official ttfx release or a claim of production readiness.

A pure-Blood core (`caps: []`, no FFI, no runtime dependencies) holds the ANSI-aware input
parser, canvas/layout, animation/motion/event engine, easing/geometry/graphics/RNG utilities
and the effects. A thin native host (`host/`, `caps: [.Fs, .Net, .Process, .Stdio, .Env,
.Clock, .Tty, .Random, .Scheduler]`) owns argv, stdin/files, stdout and terminal size.

## Status

Working foundation ported from ttfx's legacy engine (`TTFX_FX=0` reference):

| Area | State |
| --- | --- |
| Input ANSI preprocessing, SGR colors, tab/CR/cursor handling | Ported |
| Canvas/layout/anchors/wrap/fill grid, rendering, prep/restore bytes | Ported |
| Animation scenes/frames, easing, sync metric, motion paths/waypoints, events, callbacks | Ported |
| Utilities: `pycompat`, `rng` (xoshiro256++), `easing`, `geometry`, `graphics`, `hexterm`, `ansi` formatting | Ported |
| Wave 0 infrastructure: particle pool, spanning trees/links, wall/monotonic clock, `NoopEffect`, duplicate-event rejection | Ported (`src/engine/particles.blood`, `src/engine/spanning_tree.blood`, `src/engine/engine.blood`, `src/engine/model.blood`) |
| Effects | **37 of 37**: `beams`, `binarypath`, `blackhole`, `bouncyballs`, `bubbles`, `burn`, `colorshift`, `crumble`, `decrypt`, `errorcorrect`, `expand`, `fireworks`, `highlight`, `laseretch`, `matrix`, `middleout`, `orbittingvolley`, `overflow`, `pour`, `print`, `rain`, `randomsequence`, `rings`, `scattered`, `slice`, `slide`, `smoke`, `spotlights`, `spray`, `swarm`, `sweep`, `synthgrid`, `thunderstorm`, `unstable`, `vhstape`, `waves`, `wipe` |
| Original effects | `blooddrip` — viscous blood-drip simulation ([docs/BLOODDRIP.md](docs/BLOODDRIP.md)) |
| Parked experiments | `pipes` and `aquarium` prototypes live under [`experiments/effects/`](experiments/effects/README.md) (not built or registered; pending visual redesign) |
| Custom effect example | `pulse` (`src/effects/pulse.blood`) wired as `ttfx pulse` |
| Motion cartridges | `.ttfx` record/play with compression, validation, loop/repeat/hold/speed/alt-screen (`src/formats/recording.blood`) |
| Screensaver runtime | Native `ttfx screensaver`: alt-screen, raw-mode any-key exit, key/signal cleanup, resize restart, hot reload, hold |
| Screensaver controller | Native Blood `ttfx-screensaver` CLI (`host/screensaver/`): start/stop/status/restart/log, config parsing, process-group cleanup for the KDE Wayland setup |
| HTML export | `ttfx export` standalone browser player with inline ANSI SGR renderer, compressed `TTFXZ1` frames (`DecompressionStream`) and legacy raw support (`src/formats/export.blood`) |
| Web platform | Static Explore / Generate / Embed / effect-docs site over the pure-Blood WASM engine (`web/session/`, `web/wasm/`, `web/site/`): 39 effects, 84 presets, Ravenwood showcase, `#r=` recipe permalinks, `.ttfx`/HTML downloads, safe SGR renderer, no framework/CDN/accounts |
| ASCII-art banners | Pure-Blood FIGlet-style banner generator (`src/formats/banner.blood`, vetted ANSI Regular/standard/small/mini glyph tables): auto-fit ladder, word wrap, short-input 2× scale, live playground `engine.banner` + `art` recipe metadata; all 138 gallery/preset/default examples are unique fitted **block** art |
| Motion controls | `--speed`, `--plain` / `--reduced-motion`, `NO_COLOR`, `TERM=dumb`, `TTFX_REDUCED_MOTION` |
| Blood tests | **129 pass** (`blood test .`; core/effects, banner, export, host, screensaver, web session and bridge) |
| M0 layout/render parity | **112 / 112** golden cases byte-exact (`tools/parity/m0_check.sh`) |
| Effect frame parity | **230 cases / 460 golden rows** byte-exact (`tools/parity/check.sh`; identical to both ttfx engines via `tools/parity/compare_ref.sh`) |
| Non-parity stdout/stderr parity | **164 / 164 cases across all 37 effects** byte-exact stdout, stderr and `frames=N` vs both engines (`tools/parity/stdout_check.sh`) |
| Lints | `ttfx`, `ttfx-cli`, `ttfx-screensaver`, `ttfx-web` and `ttfx-web-wasm` clean |

All 37 ttfx effects are ported and verified — the initial 11 plus the 26 Wave 1–4 effects
built on the Wave 0 particle/spanning-tree/clock/event infrastructure — plus original
`blooddrip` (the reference-parity suite stays scoped to the 37 ttfx effects). Early
`pipes`/`aquarium` prototypes are parked in `experiments/effects/` for future work. Host gaps still open:
differential TTY cell writer, shell completion, random-effect include/exclude filters, and
`--print-completion`. TTY behaviors (raw mode, any-key exit, signals, resize restart,
alt-screen) are implemented in `host/src/tty_runtime.blood` but are not yet compared against
ttfx's PTY behavior tests. See [docs/PARITY.md](docs/PARITY.md) for the exact verification
record and [docs/EFFECTS_PLAN.md](docs/EFFECTS_PLAN.md) for the completed roadmap.

## Quick start

Requirements: Blood 0.0.28 (Linux/macOS), Clang 16+.

```sh
blood pkg fetch
blood check .
blood test .
blood lint ttfx
blood lint ttfx-cli
blood build ttfx_cli.main --release --opt 3 --lto full -o target/ttfx-blood

# Optional: install the effect CLI as `ttfx` on PATH (~/.local/bin/ttfx), so commands copied
# from the web playground/effect pages work as-is (`--build` rebuilds it first):
./tools/install-cli.sh

printf 'Hello, World!\n' | ./target/ttfx-blood --seed 42 highlight
printf 'Hello, World!\n' | ./target/ttfx-blood --seed 42 waves --wave-count 1
./target/ttfx-blood --help

# Original blood-drip effect (more room below the text shows longer drips)
printf 'Blood in the machine\n' | ./target/ttfx-blood --canvas-height 14 --anchor-text n --seed 42 blooddrip

# Record once, play anywhere, export for the web
./target/ttfx-blood record -i logo.txt -o logo.ttfx waves
./target/ttfx-blood play logo.ttfx --loop --alt-screen
./target/ttfx-blood export logo.ttfx -o logo.html --title "Logo"

# Native full-screen screensaver (centered, hot-reloads -i file, any key exits)
./target/ttfx-blood screensaver -i logo.txt --hold 2
# Note: `ttfx-screensaver start|stop|status|restart|log` is the KDE/Wayland *controller*
# service CLI, not the effect runner. Use `ttfx <effect> ...` or `ttfx screensaver ...` for
# terminal effects/screensaver; see docs/SCREENSAVER.md.

# Browser platform: pure-Blood WASM engine + static Blood-ink site (see web/README.md)
bash tools/web/build_wasm.sh             # rebuild web/site/assets/ttfx_web.wasm
python3 tools/web/serve.py               # http://127.0.0.1:8080/
bash tools/web/verify_web.sh             # fonts/wasm build + bridge/site/preset-parity gates
node tools/webgen/bannerize_examples.mjs --check   # regenerated banner art matches data JSON
# GitHub Pages: enable Settings → Pages → Source: GitHub Actions; .github/workflows/pages.yml deploys web/site
```

Effect options mirror ttfx/TTE, for example:

```sh
ls -la | ./target/ttfx-blood decrypt --typing-speed 2 --ciphertext-colors 008000 00cb00 00ff00
cat notes.txt | ./target/ttfx-blood colorshift --gradient-stops ff0000 00ff00 0000ff --cycles 1
printf 'hello\n' | ./target/ttfx-blood --seed 42 --parity-dump --max-frames 40 waves
```

## Motion and accessibility controls

- `--plain` / `--reduced-motion` print the input text and exit without animating;
  `TTFX_REDUCED_MOTION=1` (or `true`) and `TERM=dumb` select the same mode for one-shot
  effect runs.
- For one-shot effect runs, `NO_COLOR` (non-empty) disables colour and `TERM=dumb` or
  `TTFX_REDUCED_MOTION=1` (or `true`) prints the input without animation; `--no-color`,
  `--plain` and `--reduced-motion` select the same modes explicitly.
- `--speed <X>` scales live frame pacing (TTY output); redirected output is not delayed.
- `play` supports `--loop` / `--repeat N` (`0` = forever), `--hold`, `--speed`, `--fps`,
  `--alt-screen` and `--no-eol`. `screensaver` supports `--hold`, `--max-passes N`
  (`0` = forever), `--no-alt-screen`, any-key exit, signal cleanup, resize restart and
  hot-reload of `-i FILE` between passes.

## Screenshots

![Ravenwood screensaver hero](docs/screenshots/hero-screensaver.png)

![Six ttfx effects on the Ravenwood ASCII logo](docs/screenshots/contact-sheet.png)

More stills and the standalone HTML player capture are in
[docs/screenshots/](docs/screenshots/README.md); `docs/screenshots/capture.sh` regenerates
them byte-for-byte from the native binary's frame output.

## Promo film

[Watch **Ravenwood × ttfx**](docs/media/ravenwood-ttfx.mp4) — a 30-second 1080p60 title film
authored in Blood and rendered with Bloodshot, with synthesized soundtrack, kinetic type and
full-bleed terminal-motion scenes for decrypt, waves, colorshift, `.ttfx` cartridges,
record/play/screensaver/export.

[![Ravenwood × ttfx opening poster](docs/media/poster-opening.png)](docs/media/ravenwood-ttfx.mp4)

More posters, the film source link and the full QA record are in
[docs/media/](docs/media/README.md).

## Benchmarks

`python3 tools/bench/bench.py` compares this port directly with the reference ttfx 0.5.1
binary (default fx engine and `TTFX_FX=0` legacy engine) on small, paragraph and large
(46×190 cells) inputs. Full numbers are in [docs/BENCHMARKS.md](docs/BENCHMARKS.md).

The latest rerun covers **all 37 effects** after the second effect-local, shared-engine and
host-output optimization pass (byte-exact parity preserved; this is a personal
benchmark-curiosity project, not a production performance claim):
- startup is faster than ttfx (0.47 ms vs 0.97 ms);
- small input: Blood/legacy geomean **0.52×** (37/37 at or faster than legacy), Blood/fx **0.66×**
  (35/37 at or faster than fx);
- paragraph input: Blood/legacy geomean **0.57×** (37/37 at or faster), Blood/fx **1.20×**
  (10/37 at or faster than fx);
- large input: Blood/legacy geomean **0.39×** (37/37 at or faster than legacy), Blood/fx
  **2.14×** (3/37 at or faster than fx; the optimized flat-SoA fx engine remains faster on
  pure per-frame work);
- frame counts agree on all 37 effects for every input size;
- peak RSS on the large `highlight` run: Blood **22.4 MiB**, legacy **24.5 MiB**, fx **11.8 MiB**
  (down from 34.2 MiB before parity output streaming).

## Verification

```sh
tools/verify.sh
tools/demo/smoke.sh              # non-PTY CLI smoke suite (add SMOKE_PARITY=0 to skip parity)
```

`tools/verify.sh` runs `blood check`, `blood test` (101 tests), all three lints, both native
builds (`ttfx` and `ttfx-screensaver`), the 112-case M0 golden matrix and the 230-case
(460 golden rows) effect golden suite.
`tools/parity/stdout_check.sh` additionally compares redirected non-parity stdout (prep
canvas + full frames + cursor restore), stderr and parity `frames=N` for 164 representative
cases across all 37 effects against both reference engines. `tools/demo/smoke.sh`
exercises the new CLI paths (record/play/export/screensaver, plain/reduced-motion, `NO_COLOR`,
`TERM=dumb`, error handling) plus the golden parity suites; live TTY behavior is covered by
a PTY test rather than the non-PTY smoke suite. The golden hashes were generated from the
reference ttfx v0.5.1 legacy engine (`TTFX_FX=0`), which is byte-identical to TTE v0.15.0
per ttfx's parity suites.

## Layout

```text
.
├── package.blood, package.lock     Pure core package (`ttfx`, `caps: []`)
├── workspace.blood                 Workspace: core + native host + screensaver + web session/wasm
├── src/
│   ├── core/                       Shared pure utilities (types, RNG, geometry, graphics, …)
│   ├── engine/                     Input parser, engine/model, particles, spanning trees, parsers
│   ├── effects/                    All 37 ttfx effects + original `blooddrip` + `pulse` example
│   ├── formats/                    `.ttfx` motion-cartridge codec and HTML exporter
│   └── tests/                      Core, format, Wave 0 and engine tests
├── host/
│   ├── package.blood               Capability-gated native host package (`ttfx-cli`)
│   ├── src/                        CLI/run loop, TTY runtime, host tests and per-effect parsers
│   └── screensaver/                Native `ttfx-screensaver` controller package (`host/screensaver/src/`)
├── web/
│   ├── session/                    Pure (`caps: []`) `ttfx-web` facade: 39-effect dispatch, CLI-parity parsers, caps
│   ├── wasm/                       Freestanding zero-import WASM bridge (`ttfx-web-wasm`, raw C ABI)
│   └── site/                       Static Blood-ink site (Explore/Play/Embed/effect docs), data + assets
├── experiments/
│   └── effects/                    Parked `pipes`/`aquarium` prototypes + research notes (not built)
├── tools/
│   ├── parity/                     Golden cases/hashes and differential parity scripts
│   ├── bench/                      All-37 benchmarks and recorded results
│   ├── demo/                       Screensaver launcher, CLI smoke suite and GIF helper
│   ├── web/                        WASM build, static server, site/bridge/preset-parity checks
│   ├── webgen/                     Manifest/gallery validator (runtime checks against CLI)
│   └── verify.sh                   Full local verification chain
├── docs/                           Parity, benchmarks, architecture, custom effects, roadmap, media
├── AGENTS.md                       Contributor/agent rules and code map
├── CHANGELOG.md
└── README.md
```

### Key modules

| Path | Purpose |
| --- | --- |
| `src/core/` | Pure utilities: `types`, `pycompat`, `rng`, `geometry`, `easing`, `graphics`, `hexterm` |
| `src/engine/` | `input` ANSI preprocessor; `model` state/visuals/scenes/motion/events; `engine` stepping/render/clock; `parsers` option helpers; `particles` and `spanning_tree` Wave 0 infrastructure |
| `src/effects/` | `basic.blood` (`highlight`, `wipe`, `colorshift`, `randomsequence`), `motion.blood` (`expand`, `scattered`), `extra.blood` (`waves`, `middleout`, `pour`), `more.blood` (`sweep`, `decrypt`), 26 per-effect files, original `blooddrip.blood`, and `pulse.blood` (custom-effect example) |
| `src/formats/` | `recording.blood` (`.ttfx` codec), `export.blood` (standalone HTML player exporter), `banner.blood` (pure ASCII-art banner renderer) + `banner_fonts.blood` (generated vetted glyph tables) |
| `src/tests/` | Core, engine, format, particle/spanning-tree and Wave 0 tests (plus per-effect tests; 90 core/effect tests) |
| `host/src/` | `main.blood` CLI/dispatch/run loop, `tty_runtime.blood` terminal runtime, `wave0_tests.blood`, and `parsers/<name>.blood` for the 26 per-effect option parsers |
| `host/screensaver/` | Native Blood `ttfx-screensaver` controller CLI (11 tests) for the KDE Plasma Wayland screensaver setup |
| `web/session/` | Pure `ttfx-web` package: `OpenRequest` JSON DTO, 39-variant `EffectSlot`, `Session` (bounded/deterministic virtual clock), host-parity option parsers copied from `host/` |
| `web/wasm/` | `ttfx-web-wasm` cdylib bridge (`ttfx_web_open/step/frame_len/read_frame/meta_json/close/export_ttfx/export_html/banner`, zero imports) + Node parity tests |
| `web/site/` | Static site (`index`, `play`, `embed`, `effect`), `data/effects.json` + `gallery.json` (generated banner art + `art` metadata), hand-written `ttfx-bridge.js` (`engine.banner`), recipe codec, safe SGR renderer, CSS/blood-ink assets |
| `tools/web/` | `build_wasm.sh`, `serve.py`, `test_site.mjs`, `test_manifest_parity.mjs`, `verify_web.sh` |
| `tools/webgen/` | `validate_manifest.py`: static + `--run` CLI validation of every effect/preset/gallery recipe; `bannerize_examples.mjs` (regenerate `art` examples, `--check`); `gen_banner_fonts.py` + `fonts/` (vetted FIGlet sources/licenses → `src/formats/banner_fonts.blood`) |
| `experiments/effects/` | Parked `pipes`/`aquarium` prototypes, parsers and research notes for future redesign; excluded from packages/tests |
| `tools/parity/` | Inputs, 230 cases / 460 golden rows, M0 hashes, `check.sh`, `m0_check.sh`, `compare_ref.sh`, `stdout_check.sh` |
| `tools/bench/` | Benchmark harness (`bench.py`), inputs and `results.json` |
| `tools/demo/` | Ravenwood screensaver launcher/installer, non-PTY CLI smoke suite (`smoke.sh`), GIF renderer (`make_gif.py`) |
| `docs/` | `ARCHITECTURE.md`, `PARITY.md`, `CUSTOM_EFFECTS.md`, `EFFECTS_PLAN.md`, `BENCHMARKS.md`, `screenshots/`, `media/` |

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the module boundaries, data flow and
where to add a new effect.

## Blood effects and capability boundary

- The core package declares `caps: []`: no filesystem, stdio, environment, clock, tty or FFI.
  Deterministic tests construct an `EngineCtx` directly from text/config/RNG.
- The host is the only place with real I/O (`needs { std.sys.Host }`). Replacing host
  services (for example `Stdio.Capture` or `Clock.Test`) keeps tests deterministic and
  effect-accounted by the compiler.
- `Effect` is a static trait (`build`, `next_frame`, optional `dispatch_callback`), so no
  trait objects or vtables are needed — matching Blood's "closed enum / generic /
  service" constraint.

## Custom effects

See [docs/CUSTOM_EFFECTS.md](docs/CUSTOM_EFFECTS.md). In short: define config + state
structs in namespace `ttfx`, implement `Effect` (and optionally `dispatch_callback` via
`impl Effect`), then add a subcommand parser and dispatch branch in `host/src/main.blood`.
`pulse` is the minimal worked example; `blooddrip` is a fuller original effect documented
in [docs/BLOODDRIP.md](docs/BLOODDRIP.md). Early `pipes`/`aquarium` prototypes are parked
under [`experiments/effects/`](experiments/effects/README.md) for future redesign. For a full-screen Linux/KDE Plasma Wayland
screensaver setup, see [docs/SCREENSAVER.md](docs/SCREENSAVER.md) and
`tools/demo/install-screensaver.sh`.

## License

MIT. See [LICENSE](LICENSE), [LICENSE.ttfx](LICENSE.ttfx) and [NOTICE](NOTICE).
