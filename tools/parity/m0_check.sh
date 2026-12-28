#!/usr/bin/env bash
# Verify the m0 input/layout/render matrix against committed golden hashes.
# Usage: tools/parity/m0_check.sh [path-to-binary]
set -u
cd "$(dirname "$0")/../.."
BIN=${1:-target/ttfx-blood}
export COLUMNS=80 LINES=24
if [ ! -x "$BIN" ]; then echo "missing binary: $BIN" >&2; exit 2; fi
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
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
pass=0; fail=0; failed=()
while IFS=$'\t' read -r input variant bytes hash; do
  [ -z "$input" ] && continue
  opts=$(opt_for "$variant")
  "$BIN" --m0-dump $opts < "tools/parity/m0_inputs/$input.txt" > "$tmp/out" 2>/dev/null
  got_bytes=$(wc -c < "$tmp/out" | tr -d ' ')
  got_hash=$(sha256sum "$tmp/out" | awk '{print $1}')
  if [ "$got_bytes" = "$bytes" ] && [ "$got_hash" = "$hash" ]; then
    pass=$((pass+1))
  else
    fail=$((fail+1)); failed+=("$input/$variant expected ${bytes}B got ${got_bytes}B")
  fi
done < tools/parity/golden_m0.tsv
echo "m0 parity: $pass passed, $fail failed"
if [ "$fail" -gt 0 ]; then printf 'FAILED: %s\n' "${failed[@]}"; exit 1; fi
