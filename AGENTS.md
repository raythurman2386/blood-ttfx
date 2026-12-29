# AGENTS.md — blood-ttfx

## Rules

- Blood **0.0.26** only. No `let mut`, no `&`/`&mut`, no `as` casts, no `use`/imports, no `use` traits objects (`dyn`), no closures stored in locals/fields (inline call arguments only). Methods are `fn Type.method(receiver: Type, ...)`. `mut` parameters are in-out borrows: pass `mut x` at call sites and do not move the parameter out.
- Optional values: `.Some(v)`/`.None`; prefer explicit `Type.Some(...)` inside `try` when there is no expected type context.
- Toolchain: Blood **0.0.26** and Clang must be on `PATH` (or set `BLOOD_CC` to the Clang binary). `tools/verify.sh` uses the current environment and creates its own `target/tmp`; it also understands the old `/tmp/opencode` bundle if present. In this workspace the verified toolchain is at `/mnt/development/blood-0.0.25-toolchain` with `BLOOD_CC=/mnt/development/gk-review/bv-bin/clang`.
- Core purity: root package keeps `caps: []`; no FFI, no I/O in core `.blood` files. The only real-I/O code lives in `host/` (`needs { std.sys.Host }`).
- Keep behavior byte-identical with ttfx's legacy engine (`TTFX_FX=0`). When porting new effects, compare `--parity-dump` output against the reference binary for both seeds and add/update `tools/parity/golden.tsv` only from the reference oracle, never from the Blood implementation.
- Do not commit, push, tag or publish without review. Keep SPDX headers and `NOTICE`/`LICENSE` in sync with derived files.

## Commands

```sh
blood check .
blood test .
blood lint ttfx
blood lint ttfx-cli
blood lint ttfx-screensaver
blood build ttfx_cli.main -o target/ttfx-blood
blood build ttfx_screensaver.main -o target/ttfx-screensaver
COLUMNS=80 LINES=24 ./tools/parity/m0_check.sh
COLUMNS=80 LINES=24 ./tools/parity/check.sh
COLUMNS=80 LINES=24 ./tools/parity/stdout_check.sh
tools/verify.sh
python3 tools/bench/bench.py
```

## Map

See `docs/ARCHITECTURE.md` for the full repository layout and data flow.

- Core types/utilities: `src/core/types.blood`, `src/core/pycompat.blood`, `src/core/rng.blood`, `src/core/geometry.blood`, `src/core/easing.blood`, `src/core/graphics.blood`, `src/core/hexterm.blood`, `src/engine/parsers.blood`; Wave 0 infrastructure: `src/engine/particles.blood`, `src/engine/spanning_tree.blood`.
- Input parser: `src/engine/input.blood`; engine state: `src/engine/model.blood`; stepping/render/events/frame: `src/engine/engine.blood`.
- Effects (37/37): `src/effects/basic.blood` (`highlight`, `wipe`, `colorshift`, `randomsequence`), `src/effects/motion.blood` (`expand`, `scattered`), `src/effects/extra.blood` (`waves`, `middleout`, `pour`), `src/effects/more.blood` (`sweep`, `decrypt`), the 26 per-effect `src/effects/<name>.blood` files, `src/effects/pulse.blood` (`pulse`), and the original `src/effects/blooddrip.blood` (`blooddrip`; docs in `docs/BLOODDRIP.md`). Early `pipes`/`aquarium` prototypes and parsers are parked under `experiments/effects/` (not compiled or CLI-registered).
- Host CLI/run loop: `host/src/main.blood` (baseline option parsers). Native screensaver controller: `host/screensaver/src/main.blood` (`ttfx-screensaver`, workspace package `host/screensaver`). Per-effect option parsers for the 26 new effects live in `host/src/parsers/<name>.blood`; variable-arity value lists stop at any token starting with `-` longer than one byte (a lone `-` is a value, e.g. `--wave-symbols ~ - =`).
- Golden fixtures/scripts: `tools/parity/` (`cases.txt` 230 cases, `golden.tsv` 460 rows, `golden_m0.tsv` 112 cases, `check.sh`, `m0_check.sh`, `compare_ref.sh`, `stdout_check.sh`). Reference source: `/tmp/opencode/ttfx-src`; Blood source/docs: `/tmp/opencode/blood-src`.

## Current gaps

All 37 effects are ported and verified. Remaining gaps are host-only features: differential TTY cell writer (TTY runtime exists in `host/src/tty_runtime.blood`, not yet compared against ttfx's PTY behavior tests), shell completion, random-effect include/exclude filters, and `--print-completion`.
