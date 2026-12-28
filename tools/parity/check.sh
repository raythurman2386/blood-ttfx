#!/usr/bin/env bash
# Verify the built Blood ttfx against committed golden frame-dump hashes.
# Usage: tools/parity/check.sh [path-to-binary] [name-filter]
set -u
set -f
cd "$(dirname "$0")/../.."
BIN=${1:-target/ttfx-blood}
FILTER=${2:-}
export COLUMNS=80 LINES=24
if [ ! -x "$BIN" ]; then echo "missing binary: $BIN" >&2; exit 2; fi
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
pass=0; fail=0; failed=()
while IFS=$'\t' read -r name seed bytes hash; do
  [ -z "$name" ] && continue
  if [ -n "$FILTER" ] && [[ "$name" != *"$FILTER"* ]]; then continue; fi
  line=$(grep -m1 "^${name}|" tools/parity/cases.txt) || { echo "missing case $name" >&2; exit 2; }
  IFS='|' read -r _ input args <<< "$line"
  "$BIN" --seed "$seed" --parity-dump --max-frames 400 $args < "tools/parity/inputs/$input" > "$tmp/out" 2>/dev/null
  got_bytes=$(wc -c < "$tmp/out" | tr -d ' ')
  got_hash=$(sha256sum "$tmp/out" | awk '{print $1}')
  if [ "$got_bytes" = "$bytes" ] && [ "$got_hash" = "$hash" ]; then
    pass=$((pass+1))
  else
    fail=$((fail+1)); failed+=("$name seed=$seed expected ${bytes}B/${hash} got ${got_bytes}B/${got_hash}")
  fi
done < tools/parity/golden.tsv
echo "effect parity: $pass passed, $fail failed"
if [ "$fail" -gt 0 ]; then printf 'FAILED: %s\n' "${failed[@]}"; exit 1; fi
