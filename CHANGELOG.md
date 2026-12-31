# Changelog

## Unreleased — 2026-12-31

- Added pure-Blood ASCII-art banner generation and upgraded every homepage/gallery example from
  plain words to fitted FIGlet-style art:
  - `src/formats/banner.blood`: deterministic, `caps: []` FIGlet-style renderer with style
    ladder `block → classic → compact → mini`, greedy word wrap, 1-column glyph gap, blank
    separator between banner rows, short-input 2× block scaling, already-art passthrough,
    plain fallback, unsupported-character cleanup, caps (cols 8–240, rows 3–120) and
    `BannerResult` JSON derive. `src/formats/banner_fonts.blood` holds compact generated glyph
    tables (43,997 bytes) from vetted `ANSI Regular` (MIT per upstream README) and FIGlet
    `standard`/`small`/`mini` (BSD-3-Clause). Font sources, licenses and `NOTICE` attribution
    live under `tools/webgen/fonts/`; regenerate tables with
    `python3 tools/webgen/gen_banner_fonts.py` (`--check`). ANSI Shadow is not vendored.
  - 8 new Blood banner tests (plus 2 compressed-export tests; **129 total**): golden outputs,
    wrapping/caps matrix, scaling, unsupported chars, already-art, empty/invalid inputs,
    JSON round-trip.
  - WASM bridge export `ttfx_web_banner` (`BannerRequest` JSON → `BannerResult` JSON, two-phase
    byte buffer) and JS adapter `engine.banner(text, {style, maxCols, maxRows})` (defaults
    style `auto`, 76×12); zero-import wasm currently 1,997,681 B raw / 682,023 B gzip. 3 new
    bridge tests (12 total).
  - Recipe schema v1 optional `art: {source, style}` provenance metadata (canonical order
    after `flags`, byte-identical encoding when absent; source validation; `recipeToRequest`
    and CLI still use generated `text`). Playground ASCII-art toolbar: style picker
    (`auto`/`block`/`classic`/`compact`/`mini`), `bannerize` button, `auto-art on paste` for
    short single-line plain input, metadata loading/editing/status, automatic refit when
    cols/rows change while art metadata is intact, auto-growing textarea (no inner scroll up
    to 64 visual lines plain / 120 generated), scaled-style status. 29 site tests.
  - Regenerated 39 defaults + 84 presets + 15 gallery items (138 total) via
    `tools/webgen/bannerize_examples.mjs` (`--check` idempotent): **138/138 unique block
    art**, max 75×11, 138 unique sources/texts, 66 deterministic curated overrides; curated
    Ravenwood preserved; old ANSI Shadow Colorshift banner replaced with vetted block art.
    `validate_manifest.py` validates `art` schema/presence; generated recipe fragments max
    637 chars (featured 785; all under 2 KB target); WASM corpus audit 139/139 render, total
    1.68 s, worst 60.8 ms, max RSS 171 MB; 139/139 manifest/native parity.
  - Playground/gallery/effect recipes preserve art metadata and center generated art; gallery
    cards, quick looks, effect docs and embeds now show block/compact/mini art instead of
    plain words. `verify_web.sh` and CI also check font-table freshness and example drift.
- CI: updated workflow actions to Node 24 majors (`checkout@v7`, `setup-node@v7`,
  `upload-pages-artifact@v5`, `deploy-pages@v5`) after the initial PR merge; added a fast
  `web` and full `blood` CI job on GitHub-hosted `ubuntu-latest` runners.
- Full-site audit fixes (shipped via review swarm):
  - **Art/examples**: all 138 manifest/gallery examples are now bold block art with unique
    curated source phrases (quick looks/gallery: `WAKE UP NEO`, `BLOOD MACHINE`, `STORM
    FRONT`, `ACCESS GRANTED`, etc.); capped sources max 75×11; 66 deterministic curated
    source/option overrides in `bannerize_examples.mjs`.
  - **Fixed broken presets**: `laseretch/scanline` now uses `--etch-pattern algorithm`
    (97 animated frames instead of 1 blank frame; flag hint clarified). `swarm` default/
    red-swarm/ember tuned via `--swarm-size`/area ranges to complete naturally under the
    3000-frame cap (1463 / 2097 / 1957 frames) with intact final art instead of corrupt
    mid-assembly truncation.
  - **Compressed HTML export**: standalone `ttfx export` / `exportHtml` now zlib-compresses
    frames (`TTFXZ1` marker, base64 in octet-stream script); inline player decompresses via
    `DecompressionStream("deflate")` asynchronously, keeps legacy raw-blob support, 128 MiB
    inflate cap and readable fallback. Total export bytes dropped ~95% (median 3.69 MB →
    158 KB; matrix/default 42.9 MB → 2.57 MB; max 4.42 MB); `.ttfx` unchanged. New helpers
    `encode_frames_blob_compressed` / `decode_frames_blob_compressed`; 2 new export tests.
  - **Explore**: single-frame `pulse` card no longer stuck on loading (`still` state
    handled, status `1 frame · still`); failed-engine retry no longer throws; offscreen pause
    auto-resumes on return (unless manually paused/reduced motion); reduced-motion copy fixed;
    featured 320px clipping fixed by removing terminal font floor.
  - **Playground**: autoplay intent separated from player state (loading pulse/done then a
    quick look no longer stays paused); paste auto-art only when empty/whole selection;
    art status deduped; copy-status cleared on valid edits; direct `?effect=`/`#r=` loads hide
    quick looks on phones so preview is near top (`y371@390`, `y392@320`); fullscreen/preview
    behavior kept; single-frame copy corrected.
  - **Embed**: `?bg=transparent` truly transparent for html/body/frame/screen/bar/transport;
    fullscreen button reflects `aria-pressed`/label and `fullscreenchange`; unknown-effect
    recipes show fatal error card; default copied embed snippet uses `?chrome=0` at 640×420
    (~10.5 px readable); single-frame copy fixed; coarse-pointer targets ≥44px.
  - **Shared UI/a11y**: AA contrast fixed for `.ecard-meta`, `.preset-card-meta`,
    `.foot-meta`, placeholders (6.16–6.40:1); terminal fit formula supports 20–240 cols at
    320–1440 with no clipping/scrollbars; added missing `#presets-note`; coarse touch targets;
    skip links focusable targets; contrast/touch audit items addressed. 29 site tests.
- CLI install/usability:
  - Added `tools/install-cli.sh` (installs `target/ttfx-blood` as `$HOME/.local/bin/ttfx`;
    `--build` rebuilds with the pinned Blood toolchain) so copied website CLI commands work.
  - Playground/effect docs and `web/README`/root README now note that copied CLI commands
    expect `ttfx` on `PATH` (or use `./target/ttfx-blood`), and that `ttfx-screensaver` is the
    KDE/Wayland service controller (`start|stop|status|restart|log`) rather than the effect
    runner. `ttfx-screensaver` usage text now clarifies this and points to `ttfx <effect>` /
    `ttfx screensaver`.

## Unreleased — 2026-12-30

- Added a static Blood-infused web platform (Generate / Explore / View / Share) over the pure
  core compiled to freestanding WebAssembly:
  - `web/session/` (package `ttfx-web`, `caps: []`): `OpenRequest` JSON DTO, closed 39-effect
    `EffectSlot`, bounded deterministic `Session` (virtual clock, input/canvas/fps/frame caps,
    visible-dims meta) and CLI-parity option parsers mirrored from `host/`. 9 tests.
  - `web/wasm/` (package `ttfx-web-wasm`): zero-import `wasm32-unknown-unknown` cdylib
    bridge (`ttfx_web_open/step/frame_len/read_frame/meta_json/close/export_ttfx/
    export_html`; 1,918,441 B raw / 663,460 B gzip with the pinned Blood toolchain) +
    hand-written `ttfx-bridge.js`.
    3 Blood tests + 9 Node tests (native parity for frames, u64 seeds, all 39 effects,
    byte-identical `.ttfx`/HTML exports).
  - `web/site/`: no-build Blood-ink site (`index.html` Explore, `play.html` playground,
    `embed.html` viewer, `effect.html` docs) with 39 effects / 84 presets / 15 curated
    gallery items + Ravenwood featured; `#r=1z` (deflate-raw) / `1j` fragment recipe codec,
    copyable CLI command paths, safe SGR-only renderer, reduced-motion/offscreen handling,
    CSP-friendly static assets, no framework/CDN/cookies/analytics. 23 Node site tests.
  - `tools/web/`: `build_wasm.sh`, `serve.py`, `test_bridge`/`test_manifest_parity`/
    `test_site.mjs`, `verify_web.sh`; `tools/webgen/validate_manifest.py --run` validates
    all 139 manifest recipes against the native CLI; 139/139 wasm-vs-native preset parity.
  - `web/README.md` documents routes, recipe schema, limits and verification.
  - `.github/workflows/pages.yml` + `web/site/.nojekyll` publish the static site to GitHub
    Pages from `web/site` (relative URLs work under project subpaths; checked-in wasm means no
    compiler in CI).
- Fixed native `record` path: forces the deterministic virtual clock (previously `matrix`
  and `thunderstorm` spun on wall time and could OOM at ~18.6 GB / ~5.2 GB RSS), caps runs at
  10,000 frames / 96 MiB raw by default, and stores emitted frame dims (`visible_right` ×
  `visible_top`) in `.ttfx` metadata instead of full canvas dims. 3 host regression tests;
  M0 and 460 effect parity unchanged.
- Workspace tests now 116 (`blood test .`); lints clean for `ttfx`, `ttfx-cli`,
  `ttfx-screensaver`, `ttfx-web`, `ttfx-web-wasm`.

## Unreleased — 2026-12-28

- Fixed KDE screensaver dismissal/media handling:
  - `ttfx screensaver` now enables any-event SGR mouse reporting inside the TTY
    (`1003h`/`1006h`), so mouse movement or clicks dismiss it like a keypress; mouse modes
    are disabled and stale input drained on exit.
  - `ttfx-screensaver start` checks active media before launching: MPRIS players in
    `Playing`, active PipeWire/Pulse sink-inputs, and KDE idle inhibitors. While media is
    playing it waits and rechecks every 10 s, launching after ~30 s of quiet (cancelled by
    user activity/`stop`), so YouTube/Netflix playback keeps the screensaver away.
  - Added parser/helper unit coverage for MPRIS/audio/inhibitor detection (101 tests).
- Removed the early **`pipes`** and **`aquarium`** prototypes from the active effect set,
  host CLI/parsers, help/random lists, smoke tests and package tests; their effect/parser
  source, old research notes and a revival checklist are parked under
  `experiments/effects/` (excluded from package `src` roots) for a future visual redesign.
  Active test suite: **101 tests** (90 core/effect + 11 screensaver controller).
- Rewrote the KDE Plasma Wayland screensaver controller as a native Blood workspace
  member (`host/screensaver/`, package `ttfx-screensaver`, entry
  `ttfx_screensaver.main`) replacing the installed shell scripts. It preserves
  `start`/`show`/`stop`/`status`/`restart`/`log`, config parsing, PID/log handling and
  process-group cleanup, adds 11 unit tests (101 total), a third lint in `tools/verify.sh`
  and builds `target/ttfx-screensaver`; the installer now deploys the native binary and
  removes legacy helper scripts.
- Upgraded the pinned Blood toolchain and `verify` test_dep to **Blood 0.0.25**
  (`package.lock` ref/commit/blake3 refreshed via `blood pkg update`). No source or
  API migrations were needed; check, 101 tests, lints, release build, M0/effect parity,
  stdout/stderr checks and smoke suite pass under 0.0.25.
- Added original **`blooddrip`**, **`pipes`** and **`aquarium`** effects:
  - `blooddrip` (`src/effects/blooddrip.blood`, `host/src/parsers/blooddrip.blood`):
    arterial-to-coagulated text tint, viscous bead swell, gravity-accelerated drops,
    velocity-stretched trailing threads with pinch-off, bottom splats/fade, configurable
    palette/chance/speed/length/delay/symbol.
  - `pipes` (`src/effects/pipes.blood`, `host/src/parsers/pipes.blood`): terminal homage to
    Microsoft 3D Pipes with deterministic seeded growth, box-drawing joints, elbow/tee/cross/
    mixed joint caps, palette/growth/turn controls and the 1/1000 mixed-mode teapot easter egg.
  - `aquarium` (`src/effects/aquarium.blood`, `host/src/parsers/aquarium.blood`): terminal
    homage to the classic Microsoft/SereneScreen marine aquarium with bobbing fish sprites,
    rising wobbling bubbles, swaying kelp, caustic water dots and duration/palette controls.
  - Docs (`docs/BLOODDRIP.md`, `docs/SCREENSAVERS.md`), help/random-effect wiring and
    unit/smoke coverage (90 core/effect tests; 101 total with screensaver CLI).
- Second optimization pass (Blood 0.0.25, byte-exact parity unchanged):
  - Host: streamed parity/non-TTY output through bounded reusable buffers, reusable TTY
    CRLF buffers and persistent key poller, reduced CLI/parser token clones; big highlight
    parity RSS dropped from ~34 MiB to ~22 MiB and paragraph/play paths got substantially faster.
  - Shared engine: gradient visual-sequence cache, lazy eased `frame_index_map`, grid-order
    character queries, square/sqrt easing/geometry, direct xterm RGB tables and single-buffer
    ANSI formatting.
  - Effects: `binarypath` Fenwick selection and compact shared path stepping; dense local
    stepping for `sweep`/`expand`/`scattered`; cached templates/direct setup for `beams`,
    `crumble`, `spray`, `rain`, `errorcorrect`; `spotlights` cached visuals/HSL and frame skips;
    optimized `blooddrip`/`pipes`/`aquarium` with byte-identical baseline snapshots.
  - Benchmark after pass: all 37 effects at or faster than legacy on all inputs; Blood/legacy
    geomeans **0.52×** basic, **0.57×** paragraph, **0.39×** big; Blood/fx **0.66×**, **1.20×**,
    **2.14×**; startup 0.47 ms vs 0.97 ms; 101 tests, 112 M0, 460 effect parity, 164 stdout
    checks and 137 smoke checks pass.
- Broad performance pass across all 37 benchmarked effects while preserving byte-exact
  parity (460/460 effect rows vs both ttfx engines, 112/112 M0, 164/164 stdout/stderr/frame
  checks, 90/90 core/effect tests, clean lints):
  - Effect-local hot paths: cached gradient spectra/visual templates, dense ID-indexed
    coord/color/state tables, direct path/scene/event construction, lazy per-character
    setup where parity-safe, batched sorted active-set merges, head cursors and in-place
    buffers replacing clones and O(n²) scans. Largest wins included `rings` (~26× build),
    `spotlights` (~18× total), `slice` (~12× build), `waves` (~21× big), `decrypt` (~9× big),
    `laseretch` (~6× big), `smoke`/`thunderstorm` (~3–4× big) and large drops for `burn`,
    `binarypath`, `vhstape`, `errorcorrect`, `bubbles`, `unstable`, `expand`, `scattered`,
    `blackhole`, `highlight`, `colorshift`, `swarm` and `synthgrid`.
  - Shared engine: binary-search/append active-set operations, open-addressed path-id and
    visual-intern tables, O(1) input-coordinate lookup, in-place path stepping, side-table
    event lookup, leaner scene stepping and reused dirty-row render buffers.
  - Final benchmark: startup 0.47 ms vs 0.97 ms; Blood/legacy geomean **0.58×** small
    (37/37 at/faster), **0.81×** paragraph (29/37), **0.55×** big (35/37); Blood/fx **0.70×**
    small, **1.74×** paragraph, **2.90×** big; all 37 frame counts agree.
- Repository organization:
  - Core sources moved under `src/core/`, `src/engine/`, `src/effects/`, `src/formats/`
    and `src/tests/`; host sources moved under `host/src/` with per-effect parsers in
    `host/src/parsers/<name>.blood`. `package.blood` manifests now point at `src`.
  - `docs/media/ravenwood_ttfx.blood` restored as `.blood` (docs are outside package `src`,
    so the film source is not compiled into ttfx).
  - Added `docs/ARCHITECTURE.md`, `.editorconfig`, and expanded `.gitignore`; updated README,
    AGENTS, parity/roadmap/custom-effect docs and helper scripts for the new layout.
  - `tools/verify.sh` now uses the caller's Blood/Clang toolchain with an optional legacy
    `/tmp/opencode` bundle, and `docs/screenshots/capture.sh` locates the moved sources.

## 0.3.0 — 2026-12-27

- Completed full ttfx effect parity: **37/37 effects ported and verified**. Added the
  remaining 26 effects, each in `src/effects/<name>.blood` with a host option parser in
  `host/src/parsers/<name>.blood`: `beams`, `binarypath`, `blackhole`, `bouncyballs`, `bubbles`,
  `burn`, `crumble`, `errorcorrect`, `fireworks`, `laseretch`, `matrix`, `orbittingvolley`,
  `overflow`, `print`, `rain`, `rings`, `slice`, `slide`, `smoke`, `spotlights`, `spray`,
  `swarm`, `synthgrid`, `thunderstorm`, `unstable`, `vhstape`.
- Added Wave 0 shared infrastructure:
  - `src/engine/particles.blood`: `ParticlePool`/`ParticleReset` with reference emit/reclaim order,
    preallocation and max-size handling (+ `src/tests/particles_tests.blood`).
  - `src/engine/spanning_tree.blood`: `link_characters`, N/E/S/W neighbor order, `PrimsSimple`,
    `PrimsWeighted`, `RecursiveBacktracker`, `BreadthFirst` (+ `src/tests/spanning_tree_tests.blood`).
  - `src/engine/engine.blood`/`host/src/main.blood`: virtual and live `now_wall`/`now_monotonic` clock
    (host live-clock bridge) and `NoopEffect` (+ `src/tests/wave0_tests.blood`, `host/src/wave0_tests.blood`).
  - `src/engine/model.blood`/`src/engine/engine.blood`: identical duplicate event registration rejection.
  - `src/core/graphics.blood`/`src/core/geometry.blood`: `CoordColorMap.default()` and `coords_in_circle`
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
    frame container (`src/formats/recording.blood`: zlib, CRC-32C, bounded decode), `play` with
    `--loop/--repeat/--hold/--speed/--fps/--alt-screen/--no-eol`, raw-mode key exit and
    signal cleanup.
  - Native `screensaver` mode: centered full-screen defaults, alternate screen, raw mode,
    any-key exit, SIGINT/SIGTERM/SIGHUP/SIGQUIT cleanup, terminal resize restart, hot reload
    of `-i` input between passes, configurable `--hold`/`--max-passes`.
  - Standalone `export` to HTML (`src/formats/export.blood`): self-contained browser player with ANSI SGR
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
