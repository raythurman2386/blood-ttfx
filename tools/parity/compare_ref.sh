#!/usr/bin/env bash
# Direct comparison against a reference ttfx binary (default fx engine AND legacy engine).
# Usage: tools/parity/compare_ref.sh [path-to-ttfx] [path-to-blood-binary]
set -u
set -f
cd "$(dirname "$0")/../.."
REF=${1:-/tmp/opencode/ttfx-src/target/release/ttfx}
BIN=${2:-target/ttfx-blood}
export COLUMNS=80 LINES=24
if [ ! -x "$REF" ]; then echo "missing ttfx reference binary: $REF" >&2; exit 2; fi
if [ ! -x "$BIN" ]; then echo "missing Blood binary: $BIN" >&2; exit 2; fi
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
pass_fx=0; fail_fx=0; pass_leg=0; fail_leg=0
while IFS=$'\t' read -r name seed bytes hash; do
  [ -z "$name" ] && continue
  line=$(grep -m1 "^${name}|" tools/parity/cases.txt) || continue
  IFS='|' read -r _ input args <<< "$line"
  "$BIN" --seed "$seed" --parity-dump --max-frames 400 $args < "tools/parity/inputs/$input" > "$tmp/bl" 2>/dev/null
  "$REF" --seed "$seed" --parity-dump --max-frames 400 $args < "tools/parity/inputs/$input" > "$tmp/fx" 2>/dev/null
  TTFX_FX=0 "$REF" --seed "$seed" --parity-dump --max-frames 400 $args < "tools/parity/inputs/$input" > "$tmp/leg" 2>/dev/null
  if cmp -s "$tmp/bl" "$tmp/fx"; then pass_fx=$((pass_fx+1)); else fail_fx=$((fail_fx+1)); echo "DIFF vs fx: $name seed=$seed"; fi
  if cmp -s "$tmp/bl" "$tmp/leg"; then pass_leg=$((pass_leg+1)); else fail_leg=$((fail_leg+1)); echo "DIFF vs legacy: $name seed=$seed"; fi
done < tools/parity/golden.tsv
echo "Blood vs ttfx default(fx): $pass_fx passed, $fail_fx failed"
echo "Blood vs ttfx legacy:      $pass_leg passed, $fail_leg failed"

# M0 layout/render matrix
m_pass=0; m_fail=0
opt_for() {
  case "$1" in
    default) echo "" ;;
    anchor_c) echo "--anchor-canvas c --anchor-text c --canvas-width 60 --canvas-height 20" ;;
    anchor_ne) echo "--anchor-canvas ne --anchor-text ne --canvas-width 60 --canvas-height 20" ;;
    anchor_mixed) echo "--anchor-canvas n --anchor-text se --canvas-width 40 --canvas-height 12" ;;
    canvas_terminal) echo "--canvas-width 0 --canvas-height 0" ;;
    canvas_small) echo "--canvas-width 12 --canvas-height 4" ;;
    wrap) echo "--wrap-text --canvas-width 20" ;;
    tab8) echo "--tab-width 8" ;;
    xterm) echo "--xterm-colors" ;;
    nocolor) echo "--no-color" ;;
    always) echo "--existing-color-handling always" ;;
    always_xterm) echo "--existing-color-handling always --xterm-colors" ;;
    always_nocolor) echo "--existing-color-handling always --no-color" ;;
    ignore_dims) echo "--ignore-terminal-dimensions --canvas-width 120 --canvas-height 40" ;;
    *) echo "" ;;
  esac
}
while IFS=$'\t' read -r input variant bytes hash; do
  [ -z "$input" ] && continue
  opts=$(opt_for "$variant")
  "$BIN" --m0-dump $opts < "tools/parity/m0_inputs/$input.txt" > "$tmp/bl" 2>/dev/null
  "$REF" --m0-dump $opts < "tools/parity/m0_inputs/$input.txt" > "$tmp/ref" 2>/dev/null
  if cmp -s "$tmp/bl" "$tmp/ref"; then m_pass=$((m_pass+1)); else m_fail=$((m_fail+1)); echo "M0 DIFF: $input/$variant"; fi
done < tools/parity/golden_m0.tsv
echo "M0 direct vs ttfx:         $m_pass passed, $m_fail failed"
if [ "$fail_fx" -ne 0 ] || [ "$fail_leg" -ne 0 ] || [ "$m_fail" -ne 0 ]; then exit 1; fi
