# blood-ttfx

Terminal text effects in pure [Blood](https://blood-lang.org) — a port of
[ttfx](https://github.com/omacom/ttfx), itself a parity-exact Rust port of
[TerminalTextEffects](https://github.com/ChrisBuilds/terminaltexteffects) (TTE v0.15.0).

A pure-Blood core (`caps: []`, no FFI, no runtime dependencies) holds the ANSI-aware input
parser, canvas/layout, animation/motion/event engine, easing/geometry/graphics/RNG utilities
and the effects. A thin native host (`host/`, `caps: [.Fs, .Net, .Process, .Stdio, .Env,
.Clock, .Tty, .Random, .Scheduler]`) owns argv, stdin/files, stdout and terminal size.

## Built with Blood

blood-ttfx is a pure [Blood](https://blood-lang.org) project, written to see how far a real, motion-heavy
terminal app can go on Blood alone.

- **All Blood.** The 37 effects, the animation engine, the `.ttfx` cartridge codec and the HTML
  exporter all live in a core package with `caps: []`: no FFI, no runtime dependencies.
- **Effects keep I/O honest.** Only the thin `host/` package touches the terminal, files, clock or
  network, and the compiler tracks every one of those capabilities. Tests swap in services like
  `Stdio.Capture` and `Clock.Test`, so runs stay deterministic.
- **Checked with Blood's own tools.** `blood check`, `blood test` (89 tests) and `blood lint` run
  alongside the byte-exact parity suites against ttfx.
- **Even the promo film is Blood.** The Ravenwood title film was authored in Blood and rendered
  with Bloodshot.

More of my Blood work:

- [rook](https://github.com/raythurman2386/rook): a Starship-compatible cross-shell prompt
- [blood-landnav](https://github.com/raythurman2386/blood-landnav): geospatial field kit for my land nav maps
- [bloodsheds](https://github.com/raythurman2386/bloodsheds): port of pysheds for raster hydrology, with a zero-import WASM build
- [blood-vault](https://github.com/raythurman2386/blood-vault): read-only toolkit and MCP server for Muninn/Obsidian vaults
- [blood-wikilink](https://github.com/raythurman2386/blood-wikilink) and [blood-frontmatter](https://github.com/raythurman2386/blood-frontmatter): Markdown building blocks for vault tools
- [dropet](https://github.com/raythurman2386/dropet): a tiny blood-drop desktop pet

## Status

Working foundation ported from ttfx's legacy engine (`TTFX_FX=0` reference):

| Area | State |
| --- | --- |
| Input ANSI preprocessing, SGR colors, tab/CR/cursor handling | Ported |
| Canvas/layout/anchors/wrap/fill grid, rendering, prep/restore bytes | Ported |
| Animation scenes/frames, easing, sync metric, motion paths/waypoints, events, callbacks | Ported |
| Utilities: `pycompat`, `rng` (xoshiro256++), `easing`, `geometry`, `graphics`, `hexterm`, `ansi` formatting | Ported |
| Wave 0 infrastructure: particle pool, spanning trees/links, wall/monotonic clock, `NoopEffect`, duplicate-event rejection | Ported (`particles.blood`, `spanning_tree.blood`, `engine.blood`, `model.blood`) |
| Effects | **37 of 37**: `beams`, `binarypath`, `blackhole`, `bouncyballs`, `bubbles`, `burn`, `colorshift`, `crumble`, `decrypt`, `errorcorrect`, `expand`, `fireworks`, `highlight`, `laseretch`, `matrix`, `middleout`, `orbittingvolley`, `overflow`, `pour`, `print`, `rain`, `randomsequence`, `rings`, `scattered`, `slice`, `slide`, `smoke`, `spotlights`, `spray`, `swarm`, `sweep`, `synthgrid`, `thunderstorm`, `unstable`, `vhstape`, `waves`, `wipe` |
| Custom effect example | `pulse` (`custom_effect.blood`) wired as `ttfx pulse` |
| Motion cartridges | `.ttfx` record/play with compression, validation, loop/repeat/hold/speed/alt-screen (`recording.blood`) |
| Screensaver runtime | Native `ttfx screensaver`: alt-screen, raw-mode any-key exit, key/signal cleanup, resize restart, hot reload, hold |
| HTML export | `ttfx export` standalone browser player with inline ANSI SGR renderer (`export.blood`) |
| Motion controls | `--speed`, `--plain` / `--reduced-motion`, `NO_COLOR`, `TERM=dumb`, `TTFX_REDUCED_MOTION` |
| Blood tests | **89 pass** (`blood test .`) |
| M0 layout/render parity | **112 / 112** golden cases byte-exact (`tools/parity/m0_check.sh`) |
| Effect frame parity | **230 cases / 460 golden rows** byte-exact (`tools/parity/check.sh`; identical to both ttfx engines via `tools/parity/compare_ref.sh`) |
| Non-parity stdout/stderr parity | **164 / 164 cases across all 37 effects** byte-exact stdout, stderr and `frames=N` vs both engines (`tools/parity/stdout_check.sh`) |
| Lints | `blood lint ttfx` and `blood lint ttfx-cli` clean |

All 37 ttfx effects are ported and verified — the initial 11 plus the 26 Wave 1–4 effects
built on the Wave 0 particle/spanning-tree/clock/event infrastructure. Host gaps still open:
differential TTY cell writer, shell completion, random-effect include/exclude filters, and
`--print-completion`. TTY behaviors (raw mode, any-key exit, signals, resize restart,
alt-screen) are implemented in `host/tty_runtime.blood` but are not yet compared against
ttfx's PTY behavior tests. See [docs/PARITY.md](docs/PARITY.md) for the exact verification
record and [docs/EFFECTS_PLAN.md](docs/EFFECTS_PLAN.md) for the completed roadmap.

## Quick start

Requirements: Blood 0.0.19 (Linux/macOS), Clang 16+.

```sh
blood pkg fetch
blood check .
blood test .
blood lint ttfx
blood lint ttfx-cli
blood build ttfx_cli.main --release --opt 3 --lto full -o target/ttfx-blood

printf 'Hello, World!\n' | ./target/ttfx-blood --seed 42 highlight
printf 'Hello, World!\n' | ./target/ttfx-blood --seed 42 waves --wave-count 1
./target/ttfx-blood --help

# Record once, play anywhere, export for the web
./target/ttfx-blood record -i logo.txt -o logo.ttfx waves
./target/ttfx-blood play logo.ttfx --loop --alt-screen
./target/ttfx-blood export logo.ttfx -o logo.html --title "Logo"

# Native full-screen screensaver (centered, hot-reloads -i file, any key exits)
./target/ttfx-blood screensaver -i logo.txt --hold 2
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

[Watch **Ravenwood × ttfx**](docs/media/ravenwood-ttfx.mp4) — an 18-second 1080p60 title film
authored in Blood and rendered with Bloodshot, with synthesized soundtrack, kinetic type and
terminal-motion scenes for decrypt, waves, colorshift, `.ttfx` cartridges, record/play/screensaver/export.

[![Ravenwood × ttfx opening poster](docs/media/poster-opening.png)](docs/media/ravenwood-ttfx.mp4)

More posters, the film source link and the full QA record are in
[docs/media/](docs/media/README.md).

## Benchmarks

`python3 tools/bench/bench.py` compares this port directly with the reference ttfx 0.5.1
binary (default fx engine and `TTFX_FX=0` legacy engine) on small, paragraph and large
(46×190 cells) inputs. Full numbers are in [docs/BENCHMARKS.md](docs/BENCHMARKS.md).
These tables cover the 11 original effects measured at v0.1.1; the 26 Wave 1–4 effects
added in v0.3.0 are not benchmarked here.
After the optimization pass:
- startup is faster than ttfx (0.47 ms vs 0.96 ms);
- small-input runs are 0.7–1.9 ms per effect, faster than both ttfx engines;
- on large inputs the port is 0.70–1.35× of ttfx's legacy engine (build-heavy effects such
  as `waves`, `decrypt`, `pour`, `sweep` and `colorshift` beat it), while the specialized
  flat-SoA fx engine is still faster on pure per-frame work (3.8–17.8×);
- peak RSS on the large `highlight` run is 33.1 MiB vs 24.5 MiB (legacy) and 11.3 MiB (fx).

## Verification

```sh
tools/verify.sh
tools/demo/smoke.sh              # non-PTY CLI smoke suite (add SMOKE_PARITY=0 to skip parity)
```

`tools/verify.sh` runs `blood check`, `blood test` (89 tests), both lints, the native build,
the 112-case M0 golden matrix and the 230-case (460 golden rows) effect golden suite.
`tools/parity/stdout_check.sh` additionally compares redirected non-parity stdout (prep
canvas + full frames + cursor restore), stderr and parity `frames=N` for 164 representative
cases across all 37 effects against both reference engines. `tools/demo/smoke.sh`
exercises the new CLI paths (record/play/export/screensaver, plain/reduced-motion, `NO_COLOR`,
`TERM=dumb`, error handling) plus the golden parity suites; live TTY behavior is covered by
a PTY test rather than the non-PTY smoke suite. The golden hashes were generated from the
reference ttfx v0.5.1 legacy engine (`TTFX_FX=0`), which is byte-identical to TTE v0.15.0
per ttfx's parity suites.

## Layout

| File | Purpose |
| --- | --- |
| `package.blood`, `workspace.blood` | Pure core package (`caps: []`) and workspace (core + host) |
| `host/package.blood`, `host/main.blood` | Native CLI host, capability-gated I/O, manual TTFX-compatible option parsing, dispatch and run loop |
| `host/parse_*.blood` | Per-effect option parsers for the 26 Wave 1–4 effects |
| `types.blood`, `pycompat.blood`, `rng.blood`, `geometry.blood`, `easing.blood`, `graphics.blood`, `hexterm.blood`, `parsers.blood` | Pure utilities |
| `particles.blood`, `spanning_tree.blood` | Wave 0 infrastructure: particle pool and spanning-tree/link algorithms |
| `input.blood` | ANSI-aware input preprocessor (mini terminal emulator) |
| `model.blood` | Canvas, visuals/ANSI formatting, scenes/animation, motion/path, events, characters |
| `engine.blood` | `EngineCtx`: parse/layout/render, firing order, paths/scenes/events stepping, clock, `NoopEffect`, `Effect` trait |
| `recording.blood` | Pure-Blood `.ttfx` motion cartridge codec (zlib + CRC-32C + validation) |
| `export.blood` | Pure-Blood standalone HTML player exporter |
| `host/tty_runtime.blood` | Host TTY runtime: alt-screen, raw mode, key polling, signals, resize watch |
| `effects_basic.blood`, `effects_motion.blood`, `effects_extra.blood`, `effects_more.blood`, `effects_<name>.blood` | All 37 ported effects (11 in the 4 baseline files + 26 per-effect files) |
| `custom_effect.blood` | `Pulse` custom effect example + test |
| `engine_tests.blood`, `recording_tests.blood`, `export_tests.blood`, `particles_tests.blood`, `spanning_tree_tests.blood`, `wave0_tests.blood`, `host/wave0_tests.blood` | Core engine, `.ttfx` codec, HTML export, Wave 0 and host clock-bridge tests (plus per-effect tests, 89 total) |
| `tools/parity/` | Inputs, 230 cases / 460 golden rows, M0 hashes, `check.sh`, `m0_check.sh`, `compare_ref.sh`, `stdout_check.sh` |
| `tools/demo/` | Ravenwood screensaver launcher, non-PTY CLI smoke suite (`smoke.sh`), GIF renderer (`make_gif.py`) |
| `tools/verify.sh` | Full local verification chain |
| `docs/` | `PARITY.md`, `CUSTOM_EFFECTS.md`, `EFFECTS_PLAN.md`, `BENCHMARKS.md`, `screenshots/`, `media/` |

## Blood effects and capability boundary

- The core package declares `caps: []`: no filesystem, stdio, environment, clock, tty or FFI.
  Deterministic tests construct an `EngineCtx` directly from text/config/RNG.
- The host is the only place with real I/O (`needs { std.sys.Host }`). Replacing host
  services (for example `Stdio.Capture` or `Clock.Test`) keeps tests deterministic and
  effect-accounted by the compiler.
- `Effect` is a static trait (`build`, `next_frame`, optional `dispatch_callback`), so no
  trait objects or vtables are needed — matching Blood 0.0.19's "closed enum / generic /
  service" constraint.

## Custom effects

See [docs/CUSTOM_EFFECTS.md](docs/CUSTOM_EFFECTS.md). In short: define config + state
structs in namespace `ttfx`, implement `Effect` (and optionally `dispatch_callback` via
`impl Effect`), then add a subcommand parser and dispatch branch in `host/main.blood`.
`pulse` is a complete worked example.

## License

MIT. See [LICENSE](LICENSE), [LICENSE.ttfx](LICENSE.ttfx) and [NOTICE](NOTICE).
