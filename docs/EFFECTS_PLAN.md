# Effects Port Plan — legacy effects (completed in v0.3.0)

> **Status: ✅ COMPLETE — v0.3.0 (2026-12-27).** All 37 ttfx legacy effects are ported and
> verified; all Wave 0 infrastructure tasks and all four porting waves are done.
>
> | Wave | Status | Delivered |
> | --- | --- | --- |
> | 0 | ✅ Done | `src/engine/particles.blood`, `src/engine/spanning_tree.blood`, clock/`NoopEffect`/duplicate-event/geometry updates, tests (`src/tests/particles_tests.blood`, `src/tests/spanning_tree_tests.blood`, `src/tests/wave0_tests.blood`, `host/src/wave0_tests.blood`) |
> | 1 | ✅ Done | ✅ `beams`, ✅ `rain`, ✅ `bouncyballs`, ✅ `burn`, ✅ `smoke`, ✅ `laseretch` |
> | 2 | ✅ Done | ✅ `overflow`, ✅ `slice`, ✅ `slide`, ✅ `spray`, ✅ `print`, ✅ `orbittingvolley`, ✅ `spotlights`, ✅ `binarypath` |
> | 3 | ✅ Done | ✅ `bubbles`, ✅ `crumble`, ✅ `errorcorrect`, ✅ `fireworks`, ✅ `unstable`, ✅ `swarm`, ✅ `synthgrid` |
> | 4 | ✅ Done | ✅ `matrix`, ✅ `rings`, ✅ `vhstape`, ✅ `blackhole`, ✅ `thunderstorm` |
>
> Each new effect lives in `src/effects/<name>.blood` and its CLI option parser in
> `host/src/parsers/<name>.blood` (26 files each); baseline effects remain in
> `src/effects/basic.blood`, `src/effects/motion.blood`, `src/effects/extra.blood`, `src/effects/more.blood`.
> Final verification: **37/37 effects**, **230 cases / 460 golden rows** byte-exact vs both
> ttfx engines, **112/112 M0**, **164/164** non-parity stdout/stderr/frames cases
> (`tools/parity/stdout_check.sh`), **89 passing Blood tests**. Remaining gaps are host-only
> (differential TTY cell writer, shell completion, include/exclude filters,
> `--print-completion`); see [PARITY.md](PARITY.md).
>
> The plan-time snapshot, task specs, classifications, waves and harness-gap notes below are
> kept as historical record; sections note completion outcomes and final locations.

Historical scope (plan written 2026-12-23):
`/tmp/opencode/ttfx-src/src/effects/*.rs` (legacy engine, `TTFX_FX=0`, parity target)
→ `/mnt/development/blood-ttfx`. Read-only research at plan time; no Blood files were modified then.

## 1. Snapshot

**Plan-time snapshot (2026-12-23, before Wave 0):**

- **Ported (11):** highlight, wipe, colorshift, randomsequence, expand, scattered, waves,
  middleout, pour, sweep, decrypt (+ original `blooddrip` and custom `pulse`; early `pipes`/`aquarium` prototypes parked in `experiments/effects/`).
- **Remaining (26):** beams, binarypath, blackhole, bouncyballs, bubbles, burn, crumble,
  errorcorrect, fireworks, laseretch, matrix, orbittingvolley, overflow, print, rain, rings,
  slice, slide, smoke, spotlights, spray, swarm, synthgrid, thunderstorm, unstable, vhstape.
- **Size:** 11,551 LOC across the 26 legacy files (`thunderstorm` 923, `matrix` 659,
  `vhstape` 621, `blackhole` 617, `rings` 591, `synthgrid` 547, `bubbles` 523,
  `laseretch` 492, `unstable` 480, `crumble` 477, `swarm` 472, `errorcorrect` 446,
  `beams` 436, `binarypath` 427, `fireworks` 422, `print_effect` 400, `orbittingvolley` 396,
  `burn` 381, `spotlights` 370, `slide` 310, `overflow` 280, `slice` 268, `smoke` 265,
  `bouncyballs` 254, `rain` 252, `spray` 242).
- **CLI:** 217 option occurrences across 26 configs (128 unique flags; **119 flags not yet
  parsed in `host/src/main.blood`**). 80 of the occurrences are the four shared
  `final-gradient-{stops,steps,frames,direction}` flags.
- **Parity oracle:** 126 upstream cases exist for 25 of the 26 effects (`slice` has **zero**);
  177 usable lines total in `/tmp/opencode/ttfx-src/tools/parity/cases.txt`, 51 of which are
  for already-ported effects (the repo's `cases.txt` had 60 after 9 Blood-added cases at plan time).

**Final snapshot (v0.3.0, 2026-12-27):**

- **Ported (37/37):** all 11 baseline effects + all 26 effects above (+ original `blooddrip` and custom `pulse`; early `pipes`/`aquarium` prototypes parked in `experiments/effects/`).
  There are **no remaining ttfx effects**. Each new effect has a host parser in
  `host/src/parsers/<name>.blood`; `host/src/main.blood` HELP, unknown-effect message and
  `--random-effect` list include all 37.
- **Wave 0:** all tasks T0.1–T0.7 complete — `src/engine/particles.blood`, `src/engine/spanning_tree.blood`,
  `src/engine/engine.blood` (`now_wall`/`now_monotonic`, `NoopEffect`), `src/engine/model.blood`/`src/engine/engine.blood`
  duplicate-event rejection, `src/core/graphics.blood`/`src/core/geometry.blood` helpers, and host option
  plumbing in `host/src/main.blood` + `host/src/parsers/*.blood`.
- **Parity (final):** `tools/parity/cases.txt` has **230 cases** across **37 effects**
  (126 imported upstream cases for the 26 effects, authored `slice`/edge cases, upstream
  and Blood-added cases for the baseline 11); `golden.tsv` has **460 rows** (seeds 42, 1337),
  all byte-exact vs ttfx default fx and legacy engines. M0: **112 / 112**.
  `tools/parity/stdout_check.sh` passes **164/164 cases across all 37 effects** on redirected
  stdout/stderr and `frames=N`. `blood test .`: **89 passing**.
- **Remaining gaps:** host-only — differential TTY cell writer, shell completion,
  random-effect include/exclude filters, `--print-completion`; TTY behaviors in
  `host/src/tty_runtime.blood` are not yet compared against ttfx's PTY behavior tests.

### What Blood already supports (no work needed)

From `src/engine/model.blood` / `src/engine/engine.blood`: full path/waypoint/bezier stepping, `hold_time` and
looped paths (`Motion.paths` is a `Vec<Path>` addressed by `path_index`/`path_remove`),
scenes with `SyncMetric` (Distance/Step), `Option<Easing>`, scene `is_looping`/`ease` fields
and `reset_scene`, all 7 `Event`s and all 8 `EventAction`s, `EffectCallback` with typed
`CallbackValue` (including `Int(i64)`), `Effect::dispatch_callback`, active-character set in
ascending-id order, layers + same-layer higher-character-id paint order, visibility,
`add_character`, `CharacterFilter { input_chars, inner_fill_chars, outer_fill_chars,
added_chars }`, all `CharacterGroup`/`CharacterSort` variants, `Canvas.random_coord/row/column`,
`neighbors` built at parse time, `Char.links: Vec<u32>`, `adjust_color_brightness`, gradients,
`CoordColorMap`, `Rng` (`randint/randrange/uniform/shuffle/choice_index`), and `src/engine/parsers.blood`
(`parse_positive_float/non_negative_float/non_negative_ratio/positive_ratio/positive_int_range/
positive_float_range/character_group/symbol`).

Every `ctx.*` / `terminal.*` method referenced by the 26 effects exists in Blood except the
gaps in §2. The legacy files use `HashMap<String, Path/Scene>` access (`paths.get_mut("id")`,
`scenes.get_mut("id")`, `paths.remove("id")`); Blood uses `Vec` + `*_index` — a mechanical
translation, not an engine feature gap.

## 2. Shared infrastructure tasks (Wave 0) — all complete ✅

All seven tasks below are implemented and unit-tested. Delivered locations: T0.1
`src/engine/particles.blood` + `src/tests/particles_tests.blood`; T0.2 `src/engine/spanning_tree.blood` +
`src/tests/spanning_tree_tests.blood`; T0.3–T0.6 `src/engine/engine.blood`/`src/engine/model.blood`/`src/core/graphics.blood`/
`src/core/geometry.blood`/`host/src/main.blood` + `src/tests/wave0_tests.blood` + `host/src/wave0_tests.blood`;
T0.7 `host/src/main.blood` + `host/src/parsers/*.blood` (26 parsers).

| ID | Task | Target | Details / acceptance |
|----|------|--------|----------------------|
| **T0.1** | **Particle pool** | new `src/engine/particles.blood` (`namespace ttfx`) | Port `particles.rs`: `ParticleReset` (defaults: clear_paths=true, clear_scenes=false, clear_events=false, deactivate_path=true, deactivate_scene=true, reset_appearance=false), `ParticlePool { symbols, max_size, coord, available, particles }`, `.new`, `.preallocate`, `.acquire`, `.create_particle`, `.reset_particle`, `.emit`, `.reclaim`, `.extend`, `.len`. Preserve: `available` deque pop/push right; initializer runs only on newly created particles, **before** reset; `emit` order acquire → `set_coordinate(origin)` → `on_emit` → `set_visibility` → `active_insert`; `reclaim` idempotent/no duplicate queue entry. Blood has no stored closures: either pass inline closures (`f: \|mut EngineCtx, u32\| -> () from { f }`, as `std.Vec.map` does) or split `acquire`/`reset` + effect-inline initializer. Prototype with `burn`; unit-test preallocate, reuse order, reset flags, max_size exhaustion. |
| **T0.2** | **Spanning trees + links** | new `src/engine/spanning_tree.blood` (`namespace ttfx`) | Port `utils/spanning_tree.rs` (skip AldousBroder): `link_characters` (bidirectional, links sorted ascending by char id), `get_neighbors` (order N,E,S,W; filter in-text; unlinked-only), `PrimsSimple` (including `complete` quirk), `WeightedLink`, `PrimsWeighted` (weights assigned over collected input+inner+outer fill characters sorted by `(-row, column)`, one `randint(0,99)` per character; pending links grouped by lowest weight with one RNG pick per weight layer), `RecursiveBacktracker`, `BreadthFirst` (iterates `links` ascending id). Uses existing `arena[id].neighbors`/`links`; add deterministic unit tests for link order and algorithm step streams. |
| **T0.3** | **Wall/monotonic clock** | `src/engine/engine.blood` + `host/src/main.blood` | `matrix` calls `ctx.clock.now_wall()`, `thunderstorm` calls `ctx.clock.now_monotonic()`. Blood has one `clock_time`/`clock_dt`/`virtual_clock` and only advances in virtual mode. Add `EngineCtx.now_wall()` / `EngineCtx.now_monotonic()` (same virtual value; parity contract dt = 1/frame_rate) and have `host` update `ctx.clock_time` with real elapsed seconds before each `next_frame` when `!virtual_clock` (host already has `std.sys.Clock`). Virtual reads in `build()` see 0; Blood advances in `ctx.frame()` before render vs reference at end — equivalent because effects read before calling `frame()`. |
| **T0.4** | **No-op hooks/effect** | `src/engine/engine.blood` | `thunderstorm` calls `activate_path/activate_scene` with `NoopHooks` inside emit callbacks to avoid borrowing the effect. Blood's `Effect` trait combines hooks+build+next_frame, so add `pub struct NoopEffect` implementing empty `dispatch_callback`, and `build`/`next_frame` (never called) — or call sites use `NoopEffect`. |
| **T0.5** | **Duplicate event registration** | `src/engine/model.blood` (`EventHandler.push`) + `src/engine/engine.blood` (`register_event`) | Reference `EventHandler.push` rejects an **identical** action for the same `(event, caller)` (`DuplicateEventRegistrationError`; different actions for same key are appended). Blood currently appends duplicates unconditionally. This matters for `print_effect` (suppressed duplicate `PathComplete`/`carriage_return_path` callback) and `burn` (unique callbacks rely on different args). Make `push` return `bool`/error and thread through `register_event`; verify the 120 existing golden cases still pass. |
| **T0.6** | **Small utilities** | `src/core/graphics.blood`, `src/core/geometry.blood` | Add `CoordColorMap.default()` (empty map) for `orbittingvolley` struct init, or store `Option<CoordColorMap>`. `spotlights` uses `geometry::coords_in_circle` (streaming ellipse); Blood's `find_coords_in_circle` has identical column-major cell order and can be used directly, or add a `coords_in_circle` alias. |
| **T0.7** | **Host option plumbing** | `host/src/main.blood` (or new `host/src/parsers/*.blood`) | Per effect: config `.default()` mirroring reference clap defaults + a `parse_<effect>_args` function + dispatch branch; update `HELP`, unknown-effect message, and the `-R` names list. Effect-local parsers needed: `PopCondition` (row/bottom/anywhere), `SlideGrouping` (row/column/diagonal), `SprayPosition` (n/e/…/center), `EtchPattern` (`algorithm` or `CharacterGroup`), `SliceDirection` (vertical/horizontal/diagonal). `host/src/main.blood` is one file: serialize edits or split parsers into `host/src/parsers/<wave>.blood` with one dispatcher edit. |

**Porting conventions to keep agents from copying legacy Rust literally:**
`ctx.arena[id.to_u64()]` (not `ctx.terminal.arena[id.0]`); `ctx.get_characters`,
`ctx.set_character_visibility`, `ctx.canvas`, `ctx.config` live on `EngineCtx`;
`scene_index`/`path_index` + Vec indexing instead of `get_mut("id")`; `Motion.path_remove(id)`;
`ctx.apply_gradient(id, scene_id, symbols, duration, fg_spectrum, bg_spectrum)` (color arrays,
not `Option<&Gradient>` — pass `.spectrum` or `[]`); `VisualParams.default()` + field assigns
(struct update syntax not used in this repo); `ctx.active_insert/active_extend/active_set`;
`ctx.deactivate_scene(id, Option<str>)`; `Path.new_waypoint(coord, Vec<Coord>, id)` with `[]`
or `[control]`; `adjust_color_brightness` top-level (not `Animation::`); `Rng` methods copy
`ctx.rng` out/in (`let rng = ctx.rng; rng.choice_index(len); ctx.rng = rng`) and must be called
the exact reference number/order of times; `Scene`/`Path` field mutation via Vec index.

## 3. Classification of the 26 ported effects

**Status: all 26 effects below are ✅ done and parity-verified.** Each lives in
`src/effects/<name>.blood` with CLI parser `host/src/parsers/<name>.blood` (`print` →
`src/effects/print.blood` / `host/src/parsers/print.blood`). Plan-time "needs T0.x" notes record
dependencies that are now complete.

Legend: **P** particle pool, **T** spanning tree (algo given), **C** wall/monotonic clock,
**CB** effect callback (`CallbackValue::Int`), **E** event graph (PathActivated/PathComplete/
SceneComplete + actions), **S** scenes/gradients/SyncMetric/scene-field mutation, **A** added
characters (arena growth) or layers, **B** bezier/loop/hold-time path features, **G** geometry/
CoordColorMap helpers, **W** ≥10 CLI options (host parser load).
Effort is port effort **after** Wave 0: S ≈ <300 LOC/no new infra, M ≈ 300–500 LOC or one
infra/option-heavy, L ≈ >475 LOC or dense event/clock/state machine.

| Wave | Effect | LOC | Opts | Upstream cases | Required features / Blood status | Effort | Key risks / notes |
|------|--------|----:|-----:|---------------:|-----------------------------------|:------:|-------------------|
| 1 | **beams** | 436 | 13 | 4 | S, W, grouped scans, layers? (no E/P/clock) — **ready** | M | No paths/events; scene built then `apply_gradient` on named scenes; 13 opts; RNG `choice(&[true,false])` + group shuffles. |
| 1 | **rain** | 252 | 7 | 4 | E (PathComplete→ActivateScene), S — **ready** | S | Straight path + row queue; RNG order (color choice then speed); dynamic final gradient fallback. |
| 1 | **bouncyballs** | 254 | 8 | 4 | E, S, easing — **ready** | S | Row BTreeMap key order; movement easing; launch timing. |
| 1 | **burn** | 381 | 6 | 5 | **P**, **T(PrimsSimple)**, **CB** (Int emission id), E, S, layers — needs T0.1/T0.2/T0.5 | M | RNG order: PrimsSimple construction → 2000-symbol preallocate → tree run → per-frame `randint(2,4)`; 2000 scenes built up front; reclaim callback re-registration/emission_counter. |
| 1 | **smoke** | 265 | 7 | 5 | **T(PrimsWeighted + BreadthFirst)**, E, S — needs T0.2 | M | RNG order: PrimsWeighted construction (weights over input+fill) → BreadthFirst start draw; links ascending id; dynamic color branch. |
| 1 | **laseretch** | 492 | 11 | 6 | **P**, **T(RecursiveBacktracker)**, **CB**, E, B (spark bezier), W — needs T0.1/T0.2 | M | 2000-spark preallocation; spark pool max None; `--etch-pattern` group branch is dead code (reproduce quirk, parity case exists); 11 opts. |
| 2 | **overflow** | 280 | 6 | 6 | **A** (cloned characters), appearance/visibility, input ANSI/color copy — **ready** | M | Copies `input_ansi_fg/bg_sequence`, `animation.input_*`, `uses_input_preexisting_colors` into added chars; visibility + same-coordinate tie-break; test with `colorstate` input. |
| 2 | **slice** | 268 | 6 | **0** | E? none, S? none; per-char paths, grouped rows/cols/diagonals — **ready** | S | No upstream cases; author 6 cases; horizontal branch mutates `movement_speed *= 2`; exact diagonal grouping. |
| 2 | **slide** | 310 | 10 | 6 | S, paths, diagonal grouping, final-gradient-frames, W — **ready** | M | Diagonal group ordering; 10 opts; no events. |
| 2 | **spray** | 242 | 7 | 4 | E, S, layers via PathActivated, enum parser — **ready** | S | SprayPosition parser; speed range; small. |
| 2 | **print** (print_effect.rs) | 400 | 6 | 6 | E, **CB**, **A** typing-head char, S, path reuse — ready **after T0.5** | M | Suppressed duplicate `PathComplete` registration depends on T0.5; row trimming/extents; typing head path id reuse. |
| 2 | **orbittingvolley** | 396 | 12 | 4 | E, S, **A** launcher char, **G**(CoordColorMap), W; **no RNG** — ready after T0.6 | M | 12 opts; launcher child paths/coords; added chars visibility; deterministic (good comparator). |
| 2 | **spotlights** | 370 | 8 | 6 | **A** (`"O"` chars), **B** (bezier + chained loop paths), **G**, active set — ready (use `find_coords_in_circle`) | M | Chained paths via `chain_paths(..., true)`; HashSet illumination membership; beam width/falloff float math. |
| 2 | **binarypath** | 427 | 6 | 5 | E, S, **A** binary chars, layers, dynamic colors — **ready** | M | BinaryRepresentation lifecycle/visibility; branch paths; added chars layer 1; dynamic color scenes. |
| 3 | **bubbles** | 523 | 10 | 5 | E, S, **A** anchor chars, **G** (circle), scene `is_looping` mutation — **ready** | L | Bubble anchor paths + per-char pop paths/waypoints; pop conditions row/bottom/anywhere; rainbow gradient rotation; `Bubble.lowest_row`/landed. |
| 3 | **crumble** | 477 | 3 | 6 | **E** (~16 refs), S, layers, dynamic gradient fallbacks — **ready** | L | Multi-stage event chain (fall/weaken/dust/strengthen); many scene gradients; fallback branches. |
| 3 | **errorcorrect** | 446 | 8 | 4 | **E** (~22 refs), S(SyncMetric), paths — **ready** | L | 7 registrations per char, swapped pair setup, block-wipe symbols, correcting scene sync; exact RNG pairing. |
| 3 | **fireworks** | 422 | 9 | 4 | E, S, **B** (bezier waypoints), **G** (extrapolate/in_circle) — **ready** | M | Shell batching, apex/explode/bloom/input paths, 2 bezier waypoints per char, launch delay uniform draw. |
| 3 | **unstable** | 480 | 8 | 6 | S, paths, manual active-set tick/retain, path lookup by id, phase timers; no E — **ready** | M | Manual retained active set using current_coord vs path targets; rumble offsets; dynamic neutral gray; phase timing. |
| 3 | **swarm** | 472 | 8 | 6 | E (incl. `DeactivateScene`), S, chain paths, **G**, circle-cache quirk — **ready** | L | Reproduce `find_coords_on_circle` lru-cache shuffle mutation quirk; path-keys collection order (`paths.keys()` → Vec order); area/waypoint geometry; many paths. |
| 3 | **synthgrid** | 547 | 10 | 6 | E, **CB** (Int group number), S, **A** grid-line chars layer 2, **G** — ready (CB args validated) | L | `group_tracker` decrement callback; added grid chars; `make_grid_line` (row vs column extent off-by-one); 10 opts. |
| 4 | **matrix** | 659 | 13 | 6 | **C** (`now_wall`), S, Column groups, W — needs T0.3 | L | Rain column state machine (Rain/Fill/Resolve); clock deadline reads; default `--rain-time 15` truncates at 400 frames; 13 opts. |
| 4 | **rings** | 591 | 9 | 4 | E, **CB**, S, **B** (looped path + `chain_paths(..., true)`), **G** (circle), added chars — **ready** | L | `paths.remove/get_mut` adaptation; looped ring paths; external char paths; long default spin/disperse cycles; callback hide. |
| 4 | **vhstape** | 621 | 9 | 4 | **E** (~19 refs), S(SyncMetric::Step), path `hold_time` mutation, W — **ready** | L | Event graph + direct `hold_time` mutation of glitch/restore paths; glitch-wave state; default `total-glitch-time 600` > 400 frames (add short case). |
| 4 | **blackhole** | 617 | 5 | 6 | **E** (~25 refs), S, **B** (looped rotation path), layers, rotations — **ready** | L | Dense event graph (blackhole/singularity/expand/collapse), looped rotation path; completion gated on active paths/scenes. |
| 4 | **thunderstorm** | 923 | 12 | 4 | **P ×2** + manual strike pool, **C** (`now_monotonic`), **CB ×7**, E, S, **A**, **B** (spark bezier), layers — needs T0.1/T0.3/T0.4/T0.5 | L | Highest complexity; `ParticleReset { clear_events: true }`; pool prealloc (50 rain / 200 sparks); `NoopEffect`; clock restarts in callback; scene `.ease` mutation; 7 callback ids. |

**Ported-but-untested engine paths exercised first by these effects:** bezier waypoints
(fireworks, laseretch, spotlights, thunderstorm), looped/chained paths (blackhole, rings,
spotlights, swarm), `SyncMetric::Step` (vhstape), `CallbackValue::Int` (burn, synthgrid),
direct `Path.hold_time` mutation (vhstape), scene `.ease` mutation (thunderstorm), and
`DeactivateScene(None)` (swarm).

## 4. Batches / waves and integration order — all waves complete ✅

All waves below were completed in v0.3.0; each effect is in `src/effects/<name>.blood` with its
parser in `host/src/parsers/<name>.blood` and parity cases in `tools/parity/cases.txt`.

```text
Wave 0  (shared infra; 3 parallel lanes then merge) — ✅ complete
  0A  T0.1 src/engine/particles.blood                         [blocks burn, laseretch, thunderstorm]
  0B  T0.2 src/engine/spanning_tree.blood                     [blocks burn, smoke, laseretch]
  0C  T0.3 clock + T0.4 NoopEffect + T0.5 event    [blocks matrix, thunderstorm; T0.5 print]
      duplicate fix + T0.6 small utilities         [CoordColorMap.default, coords_in_circle]
      + unit tests (particles, trees, event dup, clock)

Wave 1  FIRST 6 (two parallel tracks; effects in separate files) — ✅ complete
  1a  beams, rain, bouncyballs                     [start immediately; no Wave 0 blockers]
  1b  burn, smoke, laseretch                       [after 0A/0B; validates pool + all tree algos + callbacks]

Wave 2  8 effects (parallel; no new engine infra) — ✅ complete
  overflow, slice, slide, spray, print, orbittingvolley, spotlights, binarypath
  (print waits only on T0.5; slice needs authored parity cases)

Wave 3  7 event/state-heavy effects (parallel) — ✅ complete
  bubbles, crumble, errorcorrect, fireworks, unstable, swarm, synthgrid

Wave 4  5 hard effects (serialize engine-sensitive ordering) — ✅ complete
  matrix (clock)  →  rings, vhstape, blackhole  →  thunderstorm (last: pools + clock + Noop)
```

**Parallelism rule:** Wave 0 lanes can run concurrently (`src/engine/particles.blood`, `src/engine/spanning_tree.blood`,
engine/host fixes), then one integrator merges and runs tests. For effect waves, give each
parallel agent a **separate file** (proposal: `src/effects/<name>.blood`, `namespace ttfx`, SPDX
header) or one file per lane; never let two agents append to `host/src/main.blood` concurrently.
Serialize host parser/dispatch edits per wave (or add `host/src/parsers/waveN.blood` public parsers
and have one agent make the dispatcher edit). After each effect: add host parser + dispatch,
add cases/golden for that effect, run `tools/parity/check.sh <name>` with the effect-name
filter, `tools/parity/compare_ref.sh` over the committed golden rows, then `tools/verify.sh`
at wave end.

**Wave acceptance (achieved for all waves):** all wave cases byte-exact against golden
generated from the reference legacy binary (both seeds), `compare_ref.sh` passes against
both engines, `blood check .`, `blood test .`, lints clean, and no regressions in the 112
M0 cases. Final totals: **230 cases / 460 golden rows** (baseline at plan time was 120),
**112/112 M0**, **89 tests**, plus `tools/parity/stdout_check.sh` (164 cases / 37 effects).
`tools/parity/cases.txt` + `golden.tsv` were updated per wave; `check.sh` iterates all of
`golden.tsv`.

## 5. First 6 effects to port next (completed ✅)

✅ All six were completed in Wave 1 (`beams`, `rain`, `bouncyballs`, `burn`, `smoke`,
`laseretch`), in separate files plus `host/src/parsers/<name>.blood`.

| # | Effect | Why now | Blocked by |
|---|--------|---------|------------|
| 1 | **beams** | No paths/events/particles/clock; exercises grouped scans, dynamic scenes, per-scene gradient mutation; 13 options adds host-parser volume early. | none (start now) |
| 2 | **rain** | Smallest full path/event effect (`PathComplete`→`ActivateScene` + dynamic colors); fast parity win. | none |
| 3 | **bouncyballs** | Small path/easing effect with row queue and same path/event pattern; independent of infra. | none |
| 4 | **burn** | First real consumer of `ParticlePool` + `PrimsSimple` + `CallbackValue::Int` + preallocation/RNG ordering; de-risks T0.1/T0.2/T0.5. | T0.1, T0.2 |
| 5 | **smoke** | First (and only) consumer of `PrimsWeighted` + `BreadthFirst`; no particles; validates spanning-tree module completely apart from PrimsSimple. | T0.2 |
| 6 | **laseretch** | Completes spanning-tree coverage (`RecursiveBacktracker`) + particle pool + callback + bezier spark paths + `--etch-pattern` dead-branch quirk; 11 opts. | T0.1, T0.2 |

Fallback if Wave 0 slips: `slice`, `spray`, or `print` (after T0.5) can occupy slots 4–6;
keep `burn`/`smoke`/`laseretch` as the first Wave-1b batch regardless.

## 6. Parity harness gaps and exact cases to add — completed ✅

### State (plan time → final)

- **Plan-time state (2026-12-23):** `tools/parity/cases.txt` had **60** cases = all **51**
  upstream cases for the 11 ported effects + **9 Blood-added** cases (4 expand + 5 scattered);
  `golden.tsv` had **120** rows, every case seeds 42 and 1337. The old
  "missing expand/scattered" concern was already resolved (`docs/PARITY.md` documented the
  60-case / 120-row state).
- **Final state (v0.3.0, 2026-12-27):** `tools/parity/cases.txt` has **230 cases** across all
  **37** effects and `golden.tsv` has **460 rows** (seeds 42 and 1337), all byte-exact vs both
  ttfx engines. `tools/parity/stdout_check.sh` exists and passes **164/164 cases across all
  37 effects** (stdout + stderr + `frames=N` vs both engines). `check.sh` / `compare_ref.sh`
  iterate `golden.tsv`; `check.sh` still discards stderr (stdout length catches most
  frame-count changes), while `stdout_check.sh` explicitly asserts the `frames=N` line.
  `docs/PARITY.md` documents the final 230-case / 460-row state.

### Gaps for existing 11 effects (all resolved ✅)

All cases listed below (items 1–3) were added to `cases.txt` with golden rows generated from
the reference legacy binary only; item 4 is implemented as `tools/parity/stdout_check.sh`
(item 5 remains a fixed 400-frame harness cap mitigated by shortened-option cases and
`frames=N` checks).

1. **`always` + xterm color-handling gaps** ✅ resolved (upstream only has always for some effects):
   - `colorshift-always-xterm|colored.txt|--existing-color-handling always --xterm-colors colorshift --cycles 1`
   - `highlight-always-xterm|colored.txt|--existing-color-handling always --xterm-colors highlight`
   - `expand-always-xterm|colored.txt|--existing-color-handling always --xterm-colors expand`
   - `scattered-always-xterm|colored.txt|--existing-color-handling always --xterm-colors scattered`
   - `waves-always-xterm|colored.txt|--existing-color-handling always --xterm-colors waves --wave-count 1`
   - `wipe-always-xterm|colored.txt|--existing-color-handling always --xterm-colors wipe`
   - `sweep-always-xterm|colored.txt|--existing-color-handling always --xterm-colors sweep`
2. **Per-effect option coverage holes** ✅ resolved (options never varied by upstream cases):
   - `randomsequence-gradient|paragraph.txt|randomsequence --speed 0.08 --final-gradient-stops ff0000 0000ff --final-gradient-steps 6 --final-gradient-frames 2 --final-gradient-direction horizontal`
   - `middleout-gradient|paragraph.txt|middleout --starting-color 102030 --final-gradient-stops ff0000 00ff00 --final-gradient-steps 6 --final-gradient-direction horizontal`
   - `pour-gradient|paragraph.txt|pour --pour-direction down --starting-color 123456 --final-gradient-stops ff0000 0000ff --final-gradient-steps 6 --final-gradient-direction horizontal`
   - `decrypt-gradient|paragraph.txt|decrypt --typing-speed 2 --ciphertext-colors 112233 445566 --final-gradient-stops ff0000 00ff00 --final-gradient-steps 6 --final-gradient-direction vertical`
   - `expand-speed-single|single.txt|expand --movement-speed 1.0 --expand-easing linear`
   - `scattered-vertical|paragraph.txt|scattered --movement-speed 0.5 --final-gradient-frames 2 --final-gradient-stops 00ff00 --final-gradient-steps 4 --final-gradient-direction vertical`
   - `waves-single|single.txt|waves --wave-count 1`
   - `highlight-xterm-single|single.txt|--xterm-colors highlight --highlight-width 1`
3. **Input/ANSI/layout diversity** ✅ resolved — copied `m0_inputs/{ragged,colorstate,cursor,tabs,wide}.txt` into
   `tools/parity/inputs/` and add:
   - `expand-colorstate|colorstate.txt|--existing-color-handling dynamic expand`
   - `highlight-colorstate-always|colorstate.txt|--existing-color-handling always highlight`
   - `wipe-ragged|ragged.txt|wipe --wipe-direction row_bottom_to_top`
   - `middleout-cursor|cursor.txt|middleout`
   - `scattered-tabs|tabs.txt|scattered --movement-speed 0.6`
   - `waves-wide-wrap|wide.txt|--wrap-text --canvas-width 40 waves --wave-count 1`
4. **Full stdout (non-parity) comparison gap** ✅ resolved: `tools/parity/stdout_check.sh`
   compares redirected stdout (prep canvas + full frames + cursor restore), stderr and
   parity `frames=N` against both reference engines for 164 representative cases across all
   37 effects (default/basic, anchored/`*-xterm-anchored`, always-xterm/dynamic/special,
   single/ragged/colorstate; includes expand and scattered).
5. **Harness tail/frame-cap gap** — partially mitigated: all `--parity-dump` runs still
   hardcode `--max-frames 400` (no per-case max-frames field), but shortened-option cases
   (`vhstape-tail`, `rings-final`, `thunderstorm-end`, `matrix-resolve`, etc.) cover tails and
   `stdout_check.sh` verifies each selected effect's `frames=N` stderr line matches the
   reference.

### New-effect parity cases per wave — all imported/added ✅

- ✅ **Imported all 126 upstream cases** from `/tmp/opencode/ttfx-src/tools/parity/cases.txt`
  for the 26 effects (counts in §3 table). `golden.tsv` rows were generated from the
  **reference binary only**, seeds 42 and 1337,
  `COLUMNS=80 LINES=24 TTFX_FX=0 ... --parity-dump --max-frames 400`; `compare_ref.sh`
  matches both the default fx engine and legacy engine.
- **Authored `slice` cases (upstream has none)** ✅ added:
  - `slice-basic|basic.txt|slice`
  - `slice-horizontal|paragraph.txt|slice --slice-direction horizontal --movement-speed 0.4 --movement-easing out_quad`
  - `slice-diagonal|paragraph.txt|slice --slice-direction diagonal --final-gradient-stops ff0000 0000ff --final-gradient-steps 8 --final-gradient-direction horizontal`
  - `slice-dynamic|colored.txt|--existing-color-handling dynamic slice`
  - `slice-xterm-anchored|paragraph.txt|--xterm-colors --canvas-width 60 --canvas-height 20 --anchor-canvas c --anchor-text c slice --slice-direction diagonal`
  - `slice-single|single.txt|slice --slice-direction horizontal --movement-speed 0.25`
- **Extra coverage for new effects** ✅ added (gaps analogous to the existing suite):
  - `laseretch-always-xterm|colored.txt|--existing-color-handling always --xterm-colors laseretch`
  - `smoke-always-xterm|colored.txt|--existing-color-handling always --xterm-colors smoke`
  - `burn-always-xterm|colored.txt|--existing-color-handling always --xterm-colors burn`
  - `errorcorrect-always-xterm|colored.txt|--existing-color-handling always --xterm-colors errorcorrect`
  - `vhstape-tail|paragraph.txt|vhstape --total-glitch-time 100 --glitch-line-chance 0.15 --noise-chance 0.02` (default 600 exceeds 400-frame cap)
  - `rings-final|paragraph.txt|rings --spin-duration 30 --disperse-duration 30 --spin-disperse-cycles 1 --final-gradient-direction horizontal` (upstream defaults/50-frame cases may not reach final phase)
  - `thunderstorm-end|paragraph.txt|thunderstorm --storm-time 1 --text-glow-time 1 --spark-glow-time 1 --final-gradient-frames 1` (upstream min storm-time is 2)
  - `matrix-resolve|paragraph.txt|matrix --rain-time 1 --resolve-delay 1 --final-gradient-frames 1 --final-gradient-direction vertical`
  - `overflow-colorstate|colorstate.txt|--existing-color-handling dynamic overflow` (tests copied ANSI/color state in added characters).
  - `print-colorstate|colorstate.txt|print --print-speed 4` (tests typing-head and row trimming on colored/fill input).
  - `burn-many|dense.txt|--canvas-width 80 --canvas-height 40 burn --smoke-chance 1` / `laseretch-many|dense.txt|laseretch --etch-speed 8 --etch-delay 0` (not added to golden cases; no dense ≥2500-char input — pool exhaustion is covered by unit tests in `src/tests/particles_tests.blood` / effect tests where applicable).
- **Unit tests to add with Wave 0 (not golden-based)** ✅ added: ParticlePool
  preallocate/acquire/reclaim (idempotent queue, pop-right order, reset flags clear
  paths/scenes/events, reset_appearance, max_size exhaustion) in `src/tests/particles_tests.blood`;
  spanning trees (link order, neighbor order N/E/S/W, each algorithm step/order fixtures) in
  `src/tests/spanning_tree_tests.blood`; EventHandler identical-action rejection vs distinct-action
  append, `CoordColorMap.default`/`coords_in_circle`, and virtual clock
  `now_wall`/`now_monotonic` dt = 1/frame_rate in `src/tests/wave0_tests.blood`; real-clock host update
  in `host/src/wave0_tests.blood`.
