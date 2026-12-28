#!/usr/bin/env bash
# Differential check of redirected (non-parity) stdout/stderr + parity frame counts.
#
# Usage:
#   tools/parity/stdout_check.sh [BLOOD_BIN] [TTFX_BIN] [CASE_FILTER]
#
# Environment overrides (positional arguments take precedence):
#   BLOOD_BIN   Blood ttfx binary (default: target/ttfx-blood)
#   TTFX_BIN    Reference ttfx binary (default: /tmp/opencode/ttfx-src/target/release/ttfx)
#   CASE_FILTER Optional substring filter on case names (same as arg 3)
#
# For each selected case (all 37 ported effects: default/basic,
# anchored or xterm-anchored, always-xterm/dynamic/special where
# available; includes expand and scattered):
#   1. Runs the non-parity terminal output path with --virtual-clock and seed 42
#      (unpaced, deterministic full run through natural completion) and compares
#      the complete redirected stdout (prep canvas + every full frame + cursor
#      restore) byte-for-byte via cmp, plus redirected stderr byte-for-byte.
#      --max-frames is deliberately NOT passed: the reference only honors it
#      with --parity-dump, while Blood also truncates the terminal output path.
#   2. Runs --parity-dump --max-frames 400 for the same case and compares the
#      stderr `frames=N` line, since normal runs emit no frame count.
# The reference is checked both as the legacy engine (TTFX_FX=0) and the default
# engine (TTFX_FX unset). Any difference exits nonzero; every failure is printed.
set -u
set -f
cd "$(dirname "$0")/../.."

BLOOD_BIN=${BLOOD_BIN:-target/ttfx-blood}
TTFX_BIN=${TTFX_BIN:-/tmp/opencode/ttfx-src/target/release/ttfx}
if [ "$#" -ge 1 ] && [ -n "$1" ]; then BLOOD_BIN=$1; fi
if [ "$#" -ge 2 ] && [ -n "$2" ]; then TTFX_BIN=$2; fi
FILTER=${3:-${CASE_FILTER:-}}

if [ ! -x "$BLOOD_BIN" ]; then echo "missing Blood binary: $BLOOD_BIN" >&2; exit 2; fi
if [ ! -x "$TTFX_BIN" ]; then echo "missing ttfx reference binary: $TTFX_BIN" >&2; exit 2; fi

export COLUMNS=80 LINES=24 TERM=xterm-256color
unset NO_COLOR TTFX_REDUCED_MOTION

# The covered cases: one default/basic, one anchored/xterm-anchored (or xterm),
# one always-xterm per ported effect, plus input/layout/option diversity cases.
CASES=(
  highlight-basic highlight-xterm-anchored highlight-always-xterm
  highlight-xterm-single highlight-colorstate-always
  wipe-basic wipe-xterm wipe-always-xterm wipe-ragged
  colorshift-basic colorshift-xterm-anchored colorshift-always-xterm
  randomsequence-basic randomsequence-anchored randomsequence-always-xterm randomsequence-single
  expand-basic expand-xterm-anchored expand-always-xterm expand-speed-single expand-colorstate
  scattered-basic scattered-xterm-anchored scattered-always-xterm scattered-single scattered-tabs
  waves-basic waves-xterm-anchored waves-always-xterm waves-single waves-wide-wrap
  middleout-basic middleout-anchored middleout-always-xterm middleout-cursor
  pour-basic pour-anchored pour-always-xterm
  sweep-basic sweep-xterm-anchored sweep-always-xterm
  decrypt-basic decrypt-xterm-anchored decrypt-always-xterm decrypt-single
  beams-basic beams-xterm-anchored beams-always-xterm
  binarypath-basic binarypath-xterm-anchored binarypath-always-xterm binarypath-single
  bouncyballs-basic bouncyballs-xterm-anchored bouncyballs-always-xterm
  overflow-basic overflow-anchored overflow-always-xterm overflow-single overflow-colorstate
  slice-basic slice-xterm-anchored slice-always-xterm slice-single
  slide-basic slide-anchored slide-always-xterm
  spray-basic spray-xterm-anchored spray-always-xterm
  spotlights-basic spotlights-anchored spotlights-always-xterm spotlights-single
  rain-basic rain-xterm-anchored rain-always-xterm
  unstable-basic unstable-anchored unstable-always-xterm unstable-dynamic unstable-single
  bubbles-basic bubbles-xterm-anchored bubbles-dynamic bubbles-bottom bubbles-rainbow-anywhere
  crumble-basic crumble-anchored crumble-always-xterm crumble-dynamic crumble-single
  errorcorrect-basic errorcorrect-xterm-anchored errorcorrect-always-xterm errorcorrect-dynamic errorcorrect-heavy
  fireworks-basic fireworks-xterm-anchored fireworks-dynamic fireworks-custom
  print-basic print-anchored print-always-xterm print-dynamic print-single print-colorstate
  orbittingvolley-basic orbittingvolley-xterm-anchored orbittingvolley-dynamic orbittingvolley-custom
  rings-basic rings-xterm-anchored rings-dynamic rings-custom rings-final
  vhstape-basic vhstape-xterm-anchored vhstape-dynamic vhstape-fast vhstape-tail
  burn-basic burn-xterm-anchored burn-always-xterm burn-dynamic burn-nosmoke
  smoke-basic smoke-xterm-anchored smoke-always-xterm smoke-dynamic smoke-wholecanvas
  blackhole-basic blackhole-anchored blackhole-always-xterm blackhole-dynamic blackhole-single
  synthgrid-basic synthgrid-anchored synthgrid-always-xterm synthgrid-dynamic synthgrid-single
  matrix-basic matrix-xterm-anchored matrix-dynamic matrix-short matrix-single matrix-resolve
  laseretch-basic laseretch-xterm-anchored laseretch-always-xterm laseretch-dynamic laseretch-fast laseretch-group-quirk
  swarm-basic swarm-anchored swarm-always-xterm swarm-dynamic swarm-custom swarm-single
  thunderstorm-basic thunderstorm-xterm-anchored thunderstorm-dynamic thunderstorm-custom thunderstorm-end
)

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

p_out_leg=0; f_out_leg=0; p_err_leg=0; f_err_leg=0; p_fr_leg=0; f_fr_leg=0
p_out_fx=0; f_out_fx=0; p_err_fx=0; f_err_fx=0; p_fr_fx=0; f_fr_fx=0
failed=()
selected=0

record_fail() {
  # $1 = label, $2 = message
  failed+=("$1: $2")
}

extract_frames() {
  # $1 = stderr path, $2 = output path; emits "frames=N" or "MISSING"
  local line
  line=$(grep -m1 '^frames=' "$1" 2>/dev/null || true)
  if [ -z "$line" ]; then line="MISSING"; fi
  printf '%s\n' "$line" > "$2"
}

for name in "${CASES[@]}"; do
  if [ -n "$FILTER" ] && [[ "$name" != *"$FILTER"* ]]; then continue; fi
  line=$(grep -m1 "^${name}|" tools/parity/cases.txt) || { echo "missing case in cases.txt: $name" >&2; exit 2; }
  IFS='|' read -r _ input args <<< "$line"
  inpath="tools/parity/inputs/$input"
  if [ ! -f "$inpath" ]; then echo "missing input for $name: $inpath" >&2; exit 2; fi
  read -r -a argsv <<< "$args"
  selected=$((selected+1))

  # Non-parity redirected terminal output: prep canvas + full frames + restore.
  env -u TTFX_FX "$BLOOD_BIN" --seed 42 --virtual-clock "${argsv[@]}" \
    < "$inpath" > "$tmp/bl.out" 2> "$tmp/bl.err"
  env TTFX_FX=0 "$TTFX_BIN" --seed 42 --virtual-clock "${argsv[@]}" \
    < "$inpath" > "$tmp/leg.out" 2> "$tmp/leg.err"
  env -u TTFX_FX "$TTFX_BIN" --seed 42 --virtual-clock "${argsv[@]}" \
    < "$inpath" > "$tmp/fx.out" 2> "$tmp/fx.err"

  if cmp -s "$tmp/bl.out" "$tmp/leg.out"; then p_out_leg=$((p_out_leg+1)); else
    f_out_leg=$((f_out_leg+1))
    record_fail "legacy stdout" "$name (blood $(wc -c < "$tmp/bl.out")B vs ref $(wc -c < "$tmp/leg.out")B)"
  fi
  if cmp -s "$tmp/bl.out" "$tmp/fx.out"; then p_out_fx=$((p_out_fx+1)); else
    f_out_fx=$((f_out_fx+1))
    record_fail "fx stdout" "$name (blood $(wc -c < "$tmp/bl.out")B vs ref $(wc -c < "$tmp/fx.out")B)"
  fi
  if cmp -s "$tmp/bl.err" "$tmp/leg.err"; then p_err_leg=$((p_err_leg+1)); else
    f_err_leg=$((f_err_leg+1))
    record_fail "legacy stderr" "$name (blood $(wc -c < "$tmp/bl.err")B vs ref $(wc -c < "$tmp/leg.err")B)"
  fi
  if cmp -s "$tmp/bl.err" "$tmp/fx.err"; then p_err_fx=$((p_err_fx+1)); else
    f_err_fx=$((f_err_fx+1))
    record_fail "fx stderr" "$name (blood $(wc -c < "$tmp/bl.err")B vs ref $(wc -c < "$tmp/fx.err")B)"
  fi

  # Parity-dump runs provide the stderr `frames=N` line for each binary.
  "$BLOOD_BIN" --seed 42 --parity-dump --max-frames 400 "${argsv[@]}" \
    < "$inpath" > "$tmp/bl.pd" 2> "$tmp/bl.pd.err"
  env TTFX_FX=0 "$TTFX_BIN" --seed 42 --parity-dump --max-frames 400 "${argsv[@]}" \
    < "$inpath" > "$tmp/leg.pd" 2> "$tmp/leg.pd.err"
  env -u TTFX_FX "$TTFX_BIN" --seed 42 --parity-dump --max-frames 400 "${argsv[@]}" \
    < "$inpath" > "$tmp/fx.pd" 2> "$tmp/fx.pd.err"
  extract_frames "$tmp/bl.pd.err" "$tmp/bl.frames"
  extract_frames "$tmp/leg.pd.err" "$tmp/leg.frames"
  extract_frames "$tmp/fx.pd.err" "$tmp/fx.frames"
  if cmp -s "$tmp/bl.frames" "$tmp/leg.frames" && ! grep -q '^MISSING$' "$tmp/bl.frames"; then
    p_fr_leg=$((p_fr_leg+1))
  else
    f_fr_leg=$((f_fr_leg+1))
    record_fail "legacy frames" "$name (blood $(cat "$tmp/bl.frames") vs ref $(cat "$tmp/leg.frames"))"
  fi
  if cmp -s "$tmp/bl.frames" "$tmp/fx.frames" && ! grep -q '^MISSING$' "$tmp/bl.frames"; then
    p_fr_fx=$((p_fr_fx+1))
  else
    f_fr_fx=$((f_fr_fx+1))
    record_fail "fx frames" "$name (blood $(cat "$tmp/bl.frames") vs ref $(cat "$tmp/fx.frames"))"
  fi
done

if [ "$selected" -eq 0 ]; then echo "no cases selected (filter: $FILTER)" >&2; exit 2; fi

echo "stdout_check: $selected cases (seed 42, --virtual-clock for stdout, parity frames=400)"
echo "Blood vs legacy (TTFX_FX=0) stdout: $p_out_leg passed, $f_out_leg failed"
echo "Blood vs legacy (TTFX_FX=0) stderr: $p_err_leg passed, $f_err_leg failed"
echo "Blood vs legacy (TTFX_FX=0) frames: $p_fr_leg passed, $f_fr_leg failed"
echo "Blood vs default fx stdout:         $p_out_fx passed, $f_out_fx failed"
echo "Blood vs default fx stderr:         $p_err_fx passed, $f_err_fx failed"
echo "Blood vs default fx frames:         $p_fr_fx passed, $f_fr_fx failed"
if [ "${#failed[@]}" -gt 0 ]; then
  printf 'FAILED: %s\n' "${failed[@]}"
  exit 1
fi
