# Parity

Reference: ttfx v0.5.1 legacy engine (`TTFX_FX=0`), byte-identical to pinned
TerminalTextEffects v0.15.0 (`7a91dd9ca6ee0c4f4b1484efee0ecac1bb84104e`) per ttfx's own
parity suites. Golden hashes were generated from the reference ttfx binary, not from the
Blood implementation.

## Suites

1. **M0 layout/render** — `tools/parity/m0_check.sh`
   - 8 inputs (`simple`, `multiline`, `ragged`, `colored`, `colorstate`, `cursor`, `tabs`,
     `wide`) × 14 terminal/layout variants (`--anchor-*`, `--canvas-*`, `--wrap-text`,
     `--tab-width`, `--xterm-colors`, `--no-color`, `--existing-color-handling`,
     `--ignore-terminal-dimensions`) × `--m0-dump`.
   - Result: **112 / 112 byte-exact**.

2. **Effect frame dumps** — `tools/parity/check.sh`
   - **230 cases / 460 golden rows** across all **37** ported effects (`tools/parity/cases.txt`;
     includes the imported upstream cases plus authored `slice` and edge-case coverage) ×
     2 seeds (42, 1337), `--parity-dump --max-frames 400`.
   - Covers defaults, custom options, dynamic/always color handling, xterm colors, anchors,
     canvas sizes, single-character, ragged, colorstate and paragraph inputs.
   - Result: **460 / 460 byte-exact** on stdout (length-prefixed frames). `check.sh`
     discards stderr, so the `frames=N` line is not asserted by this harness;
     `tools/parity/stdout_check.sh` checks it separately.

3. **Blood unit tests** — `blood test .`
   - **101 tests pass** (`blood test .` reports `passed=101 failed=0`): utilities, input
     parser, parsers, engine smoke, custom/original effects (`pulse`, `blooddrip`), particles,
     spanning trees, Wave 0 infrastructure (clock, `NoopEffect`, duplicate events, geometry),
     per-effect tests, recording format, HTML export, the host clock bridge and the native
     `ttfx-screensaver` controller CLI (11 tests). The original `blooddrip` effect has no ttfx
     reference oracle and is covered by unit and smoke tests rather than the 37-effect
     reference parity matrix. Parked `pipes`/`aquarium` prototypes under `experiments/effects/`
     are intentionally outside the build and test suite.

4. **Non-parity output** — `tools/parity/stdout_check.sh [BLOOD_BIN] [TTFX_BIN] [CASE_FILTER]`
   - Compares redirected non-parity stdout (prep canvas + full frames + cursor restore),
     stderr and parity `frames=N` for **164 representative cases across all 37 effects**
     (`--seed 42`, `--virtual-clock` for stdout) against both the ttfx legacy engine
     (`TTFX_FX=0`) and the default fx engine. Covered cases include basic/default,
     anchored or xterm-anchored, always-xterm/dynamic/special, and single/ragged/colorstate
     inputs. Result: **164 / 164 passed** for stdout, stderr and `frames=N` against both
     engines. Exits nonzero on any difference; supports a substring case filter.

5. **Direct comparison against both ttfx engines** — `tools/parity/compare_ref.sh [TTFX_BIN] [BLOOD_BIN]`
   - Blood vs ttfx default fx engine: **460 / 460** identical.
   - Blood vs ttfx legacy engine (`TTFX_FX=0`): **460 / 460** identical.
   - M0 layout matrix vs ttfx: **112 / 112** identical.

## Reproduction

```sh
# Requires Blood 0.0.29 and Clang on PATH (set BLOOD_CC if needed)
blood pkg fetch
blood build ttfx_cli.main -o target/ttfx-blood
blood test .
export COLUMNS=80 LINES=24
./tools/parity/m0_check.sh
./tools/parity/check.sh
./tools/parity/compare_ref.sh
./tools/parity/stdout_check.sh
```

Set `TTFX_BIN` to the reference ttfx 0.5.1 binary (or use the default
`/tmp/opencode/ttfx-src/target/release/ttfx` in the development environment);
`TTFX_FX=0` forces the legacy engine. Python TTE source was not fetched for this run
(the partial clone failed to materialize its promisor blobs); the parity chain therefore
uses ttfx's legacy engine, which its CI verifies byte-identically against the pinned TTE.

## Known gaps

All 37 effects, their options, particle pools, spanning trees and Wave 0 infrastructure are
ported and parity-verified. Remaining gaps are host-only features:

- Differential TTY cell writer; TTY-only behaviors are implemented in
  `host/src/tty_runtime.blood` (raw-mode any-key exit, SIGINT/SIGTERM/SIGHUP/SIGQUIT cleanup,
  per-frame size polling for resize restart, hold interruption) but are not yet compared
  against ttfx's `tools/tests/*_behavior.py`. Live TTY behavior needs a PTY harness and is
  outside `tools/demo/smoke.sh`.
- Shell completion scripts and `--print-completion`.
- `--include-effects` / `--exclude-effects` random-effect filters (`--random-effect` works
  and lists all 37 effects; `--wave-symbols`-style option lists with a lone `-` value are
  handled).
- Harness note: `check.sh`, `compare_ref.sh` and `stdout_check.sh` parity-dump runs use a
  fixed `--max-frames 400`; shortened-option cases (`vhstape-tail`, `rings-final`,
  `thunderstorm-end`, `matrix-resolve`, etc.) cover effect tails, and `stdout_check.sh`
  asserts the stderr `frames=N` line.
- Platform features (`record`, `play`, `export`, `screensaver`, motion/accessibility
  controls) are outside the upstream parity oracle; their non-PTY behavior is covered by
  `tools/demo/smoke.sh`.
