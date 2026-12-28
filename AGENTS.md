# AGENTS.md — blood-ttfx

## Rules

- Blood **0.0.19** only. No `let mut`, no `&`/`&mut`, no `as` casts, no `use`/imports, no `use` traits objects (`dyn`), no closures stored in locals/fields (inline call arguments only). Methods are `fn Type.method(receiver: Type, ...)`. `mut` parameters are in-out borrows: pass `mut x` at call sites and do not move the parameter out.
- Optional values: `.Some(v)`/`.None`; prefer explicit `Type.Some(...)` inside `try` when there is no expected type context.
- Pin toolchain:
  ```sh
  export PATH=/tmp/opencode/blood-toolchain:/tmp/opencode/clang-root/bin:$PATH
  export LD_LIBRARY_PATH=/tmp/opencode/clang-root/usr/lib64
  export BLOOD_CC=/tmp/opencode/clang-root/bin/clang
  export HOME=/tmp/opencode/blood-home
  ```
- Core purity: root package keeps `caps: []`; no FFI, no I/O in core `.blood` files. The only real-I/O code lives in `host/` (`needs { std.sys.Host }`).
- Keep behavior byte-identical with ttfx's legacy engine (`TTFX_FX=0`). When porting new effects, compare `--parity-dump` output against the reference binary for both seeds and add/update `tools/parity/golden.tsv` only from the reference oracle, never from the Blood implementation.
- Do not commit, push, tag or publish without review. Keep SPDX headers and `NOTICE`/`LICENSE` in sync with derived files.

## Commands

```sh
blood check .
blood test .
blood lint ttfx
blood lint ttfx-cli
blood build ttfx_cli.main -o target/ttfx-blood
COLUMNS=80 LINES=24 ./tools/parity/m0_check.sh
COLUMNS=80 LINES=24 ./tools/parity/check.sh
COLUMNS=80 LINES=24 ./tools/parity/stdout_check.sh
tools/verify.sh
```

## Map

- Core types/utilities: `types.blood`, `pycompat.blood`, `rng.blood`, `geometry.blood`, `easing.blood`, `graphics.blood`, `hexterm.blood`, `parsers.blood`; Wave 0 infrastructure: `particles.blood`, `spanning_tree.blood`.
- Input parser: `input.blood`; engine state: `model.blood`; stepping/render/events/frame: `engine.blood`.
- Effects (37/37): `effects_basic.blood` (`highlight`, `wipe`, `colorshift`, `randomsequence`), `effects_motion.blood` (`expand`, `scattered`), `effects_extra.blood` (`waves`, `middleout`, `pour`), `effects_more.blood` (`sweep`, `decrypt`), the 26 per-effect `effects_<name>.blood` files, and `custom_effect.blood` (`pulse`).
- Host CLI/run loop: `host/main.blood` (baseline option parsers). Per-effect option parsers for the 26 new effects live in `host/parse_<name>.blood`; variable-arity value lists stop at any token starting with `-` longer than one byte (a lone `-` is a value, e.g. `--wave-symbols ~ - =`).
- Golden fixtures/scripts: `tools/parity/` (`cases.txt` 230 cases, `golden.tsv` 460 rows, `golden_m0.tsv` 112 cases, `check.sh`, `m0_check.sh`, `compare_ref.sh`, `stdout_check.sh`). Reference source: `/tmp/opencode/ttfx-src`; Blood source/docs: `/tmp/opencode/blood-src`.

## Current gaps

All 37 effects are ported and verified. Remaining gaps are host-only features: differential TTY cell writer (TTY runtime exists in `host/tty_runtime.blood`, not yet compared against ttfx's PTY behavior tests), shell completion, random-effect include/exclude filters, and `--print-completion`.
