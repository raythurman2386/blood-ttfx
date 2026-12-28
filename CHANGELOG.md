# Changelog

## 0.3.0 — 2026-12-27

- Completed full ttfx effect parity: **37/37 effects ported and verified**. Added the
  remaining 26 effects, each in `effects_<name>.blood` with a host option parser in
  `host/parse_<name>.blood`: `beams`, `binarypath`, `blackhole`, `bouncyballs`, `bubbles`,
  `burn`, `crumble`, `errorcorrect`, `fireworks`, `laseretch`, `matrix`, `orbittingvolley`,
  `overflow`, `print`, `rain`, `rings`, `slice`, `slide`, `smoke`, `spotlights`, `spray`,
  `swarm`, `synthgrid`, `thunderstorm`, `unstable`, `vhstape`.
- Added Wave 0 shared infrastructure:
  - `particles.blood`: `ParticlePool`/`ParticleReset` with reference emit/reclaim order,
    preallocation and max-size handling (+ `particles_tests.blood`).
  - `spanning_tree.blood`: `link_characters`, N/E/S/W neighbor order, `PrimsSimple`,
    `PrimsWeighted`, `RecursiveBacktracker`, `BreadthFirst` (+ `spanning_tree_tests.blood`).
  - `engine.blood`/`host/main.blood`: virtual and live `now_wall`/`now_monotonic` clock
    (host live-clock bridge) and `NoopEffect` (+ `wave0_tests.blood`, `host/wave0_tests.blood`).
  - `model.blood`/`engine.blood`: identical duplicate event registration rejection.
  - `graphics.blood`/`geometry.blood`: `CoordColorMap.default()` and `coords_in_circle`
    alias; per-effect tests across the new effect files.
- Expanded golden parity to **230 cases / 460 golden rows** across all 37 effects
  (both seeds, byte-exact against ttfx default fx and legacy `TTFX_FX=0` engines);
  M0 layout/render parity remains **112/112**.
- Added `tools/parity/stdout_check.sh`: 164-case differential check of redirected
  non-parity stdout, stderr and parity `frames=N` across all 37 effects against both
  reference engines (164/164 passing).
- Host CLI: `HELP`, unknown-effect and `--random-effect` lists now include all 37 effects;
  added per-effect option parsers for all 26 new effects; version metadata bumped to 0.3.0.
- Blood test suite expanded to **89 passing tests** (`blood test .`); both lints clean.
- Updated README, `docs/PARITY.md` and `docs/EFFECTS_PLAN.md` (marked complete, with
  historical plan retained) and `AGENTS.md` to reflect full effect parity and the
  remaining host-only gaps (differential TTY writer, shell completion, include/exclude
  filters, `--print-completion`).

## 0.2.0 — 2026-12-27

- Platform features built on the pure-Blood core:
  - `.ttfx` motion cartridges: `record` (and `-o/--output`/`--record`), validated compressed
    frame container (`recording.blood`: zlib, CRC-32C, bounded decode), `play` with
    `--loop/--repeat/--hold/--speed/--fps/--alt-screen/--no-eol`, raw-mode key exit and
    signal cleanup.
  - Native `screensaver` mode: centered full-screen defaults, alternate screen, raw mode,
    any-key exit, SIGINT/SIGTERM/SIGHUP/SIGQUIT cleanup, terminal resize restart, hot reload
    of `-i` input between passes, configurable `--hold`/`--max-passes`.
  - Standalone `export` to HTML (`export.blood`): self-contained browser player with ANSI SGR
    parsing, play/pause/restart/loop/speed controls, reduced-motion fallback, XSS-safe
    base64 frame embedding.
  - Motion/accessibility controls: `--speed`, `--plain`/`--reduced-motion`, `NO_COLOR`,
    `TERM=dumb`, `TTFX_REDUCED_MOTION`; signal/cursor cleanup for live TTY runs.
- Expanded parity coverage from 102 to 120 golden cases (added expand/scattered cases from
  reference legacy oracle); 37 Blood tests.
- Added `docs/EFFECTS_PLAN.md` roadmap for the remaining 26 effects (shared particles/spanning
  tree/clock infrastructure + 4 porting waves).
- Added native-host Ravenwood screensaver launcher using the new command.
- Benchmark script expanded to all 37 effects and rerun at v0.3.0; `docs/BENCHMARKS.md`
  and README now report the full rerun and frame-count agreement across all 37 effects.
- Added README note clarifying the project is a personal benchmark-curiosity port, not an
  official ttfx release or production-readiness claim.
- Media kit: `docs/screenshots/` (10 reproducible 1080p/1600×1000 stills, contact sheet,
  HTML-player browser capture, `capture.sh`) and `docs/media/` (30 s 1080p60 Bloodshot promo
  film `ravenwood-ttfx.mp4` (v2 full-bleed rebuild replacing the initial 18 s cut), three posters, film source link and QA record).
- Fixed raw-mode output so screensaver/play emit CRLF rows (full-height logos no longer render
  double-spaced/torn under raw mode); hoisted one outer signal watcher across the screensaver
  loop to close the SIGTERM/SIGINT race between passes.
- Added `tools/demo/smoke.sh` non-PTY CLI smoke suite covering record/play/export/screensaver,
  `--plain`/`--reduced-motion`, `NO_COLOR`, `TERM=dumb`, error paths and optional parity suites.

## 0.1.1 — 2026-12-23

- Performance pass (all parity preserved):
  - removed per-tick path/scene/visual string clones; added active scene/path slot caches and
    head-cursored scene frame queues;
  - indexed arena path stepping fast path; direct arena path activation;
  - pooled/interned visuals with packed hash keys; frames and current visuals store u32 handles;
  - dirty-row renderer with reused cell grids and packed (char, visual) cells; pre-sized output;
  - O(n²) build map-lookup clones removed; per-char gradient/vector allocation removed;
    `Gradient.new` avoids temporary stop/step vectors; scene frames pre-reserved;
  - plain-input preprocessor linear fast path.
- Result on the large benchmark: Blood is 0.70–1.35× of ttfx legacy (was 4–8× slower) and
  3.8–17.8× of ttfx fx (was 16–157×); startup ~2× faster than ttfx; RSS 33.1 MiB.

## 0.1.0 — 2026-12-23

- Initial pure-Blood core (`caps: []`) and native CLI host for ttfx/TTE v0.15.0.
- Ported utilities: Python semantics, xoshiro256++ RNG, easing, geometry, graphics/gradients,
  xterm-256 table, value parsers, ANSI SGR formatting.
- Ported legacy engine: ANSI-aware input preprocessing, canvas/layout/anchors/wrap/fill grid,
  rendering and prep/restore bytes, animation scenes/frames (including eased and distance-synced),
  motion paths/waypoints, events/actions/callbacks, active-character stepping, `Effect` trait.
- Ported 11 effects: `highlight`, `wipe`, `colorshift`, `randomsequence`, `expand`,
  `scattered`, `waves`, `middleout`, `pour`, `sweep`, `decrypt`.
- Added custom effect example `pulse` and documentation for extending effects.
- Verification: 20 Blood tests; 112/112 M0 golden cases; 102/102 effect frame-dump golden cases;
  both lints clean. Non-parity output matches the reference binary for `highlight`.
