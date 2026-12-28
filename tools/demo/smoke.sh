#!/usr/bin/env bash
# Non-PTY smoke suite for the blood-ttfx CLI (record/play/export/screensaver plus
# motion/accessibility controls and optional golden parity checks).
#
# Usage:
#   tools/demo/smoke.sh            # run all non-PTY checks (including parity)
#   SMOKE_PARITY=0 tools/demo/smoke.sh   # skip the golden parity suites
#   tools/demo/smoke.sh --help
#
# Environment:
#   TTFX_BIN          path to the ttfx binary (default: target/ttfx-blood)
#   SMOKE_PARITY      "0" to skip the M0 and effect golden parity suites (default: 1)
#
# The script overrides TERM/NO_COLOR for its own CLI calls so it works from terminals
# with TERM=dumb or NO_COLOR=1; explicit tests cover those environment behaviors.
# Live TTY behavior (raw mode, any-key exit, signals, resize, alt-screen) needs a PTY
# and is intentionally outside this non-PTY suite.
#
# Requires: bash, coreutils, python3 (for HTML/base64 assertions), and a built binary.
set -uo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)" || exit 1
root="$(cd "$script_dir/../.." && pwd)" || exit 1

case "${1:-}" in
  -h|--help)
    sed -n '2,19p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
    exit 0
    ;;
  "")
    ;;
  *)
    echo "error: unknown argument: $1 (try --help)" >&2
    exit 2
    ;;
esac

ttfx="${TTFX_BIN:-$root/target/ttfx-blood}"
if [[ "$ttfx" != /* ]]; then
  if [[ -e "$ttfx" ]]; then
    ttfx="$(cd "$(dirname "$ttfx")" && pwd)/$(basename "$ttfx")"
  elif [[ -e "$root/$ttfx" ]]; then
    ttfx="$root/$ttfx"
  fi
fi
if [[ ! -x "$ttfx" ]]; then
  echo "error: ttfx binary not found at $ttfx" >&2
  echo "build it with: blood build ttfx_cli.main --release --opt 3 --lto full -o target/ttfx-blood" >&2
  exit 2
fi
if ! command -v python3 >/dev/null 2>&1; then
  echo "error: python3 is required for HTML/export assertions" >&2
  exit 2
fi

tmp="$(mktemp -d "${TMPDIR:-/tmp}/ttfx-smoke.XXXXXX")" || exit 1
trap 'rm -rf "$tmp"' EXIT

pass=0
fail=0
ok() { pass=$((pass + 1)); }
bad() {
  fail=$((fail + 1))
  printf 'FAIL: %s\n' "$1" >&2
}
check_rc() {
  local desc="$1" want="$2" got="$3"
  if [[ "$got" -eq "$want" ]]; then ok; else bad "$desc (exit $got, want $want)"; fi
}
check_eq() {
  local desc="$1" want="$2" got="$3"
  if [[ "$want" == "$got" ]]; then ok; else bad "$desc (got '$got', want '$want')"; fi
}
check_file() {
  local desc="$1" path="$2"
  if [[ -s "$path" ]]; then ok; else bad "$desc (missing or empty: $path)"; fi
}
check_contains() {
  local desc="$1" needle="$2" file="$3"
  if grep -aqF -- "$needle" "$file"; then ok; else bad "$desc (missing: $needle)"; fi
}
check_not_contains() {
  local desc="$1" needle="$2" file="$3"
  if grep -aqF -- "$needle" "$file"; then bad "$desc (unexpected: $needle)"; else ok; fi
}
check_same() {
  local desc="$1" a="$2" b="$3"
  if cmp -s "$a" "$b"; then ok; else bad "$desc"; fi
}
check_starts_with() {
  local desc="$1" file="$2" prefix="$3"
  if head -c "${#prefix}" "$file" | cmp -s - <(printf '%s' "$prefix"); then ok; else bad "$desc"; fi
}
check_ends_with() {
  local desc="$1" file="$2" suffix="$3"
  if tail -c "${#suffix}" "$file" | cmp -s - <(printf '%s' "$suffix"); then ok; else bad "$desc"; fi
}
check_count_ge() {
  local desc="$1" file="$2" needle="$3" want="$4"
  local got
  got="$(grep -aoF -- "$needle" "$file" | wc -l | tr -d ' ')"
  if [[ "$got" -ge "$want" ]]; then ok; else bad "$desc (found $got, want >= $want)"; fi
}
check_exit_line() {
  local desc="$1" file="$2" want="$3"
  local got
  got="$(tail -n 1 "$file")"
  if [[ "$got" == "$want" ]]; then ok; else bad "$desc (got '$got', want '$want')"; fi
}

ESC=$'\x1b'
run() { env -u NO_COLOR -u TTFX_REDUCED_MOTION TERM=xterm-256color COLUMNS=80 LINES=24 "$ttfx" "$@"; }

printf 'Hello, World!\n' > "$tmp/in.txt"
printf 'not a cartridge\n' > "$tmp/bad.ttfx"
: > "$tmp/empty.ttfx"

# --- version, help, and error paths ----------------------------------------
run --version > "$tmp/out" 2> "$tmp/err"; check_rc "--version exit" 0 "$?"
check_contains "--version prints version" "ttfx 0.3.0" "$tmp/out"
run --help > "$tmp/out" 2> "$tmp/err"; check_rc "--help exit" 0 "$?"
for needle in "play <FILE>" "export <FILE>" "record [options]" "screensaver" "--plain" "--reduced-motion" "--speed"; do
  check_contains "--help mentions $needle" "$needle" "$tmp/out"
done
run play --help > "$tmp/out" 2> "$tmp/err"; check_rc "play --help exit" 0 "$?"
check_contains "play --help usage" "Usage: ttfx play" "$tmp/out"
check_contains "play --help lists --loop" "--loop" "$tmp/out"
run export --help > "$tmp/out" 2> "$tmp/err"; check_rc "export --help exit" 0 "$?"
check_contains "export --help usage" "Usage: ttfx export" "$tmp/out"
run screensaver --help > "$tmp/out" 2> "$tmp/err"; check_rc "screensaver --help exit" 0 "$?"
check_contains "screensaver --help lists max-passes" "--max-passes" "$tmp/out"

run bogus < "$tmp/in.txt" > "$tmp/out" 2> "$tmp/err"; check_rc "unknown effect exit" 1 "$?"
check_contains "unknown effect message" "unknown effect: bogus" "$tmp/err"
run --bogus highlight < "$tmp/in.txt" > "$tmp/out" 2> "$tmp/err"; check_rc "unknown option exit" 1 "$?"
run highlight --bogus < "$tmp/in.txt" > "$tmp/out" 2> "$tmp/err"; check_rc "unknown effect option exit" 1 "$?"
check_contains "bad effect options message" "bad highlight options" "$tmp/err"
printf 'Blood\nDrip\n' | run --seed 42 --canvas-height 8 --anchor-text n --parity-dump --max-frames 120 blooddrip --drip-chance 1 --drip-delay 0 --drip-speed 1 > "$tmp/out" 2> "$tmp/err"
check_rc "blooddrip custom effect exit" 0 "$?"
check_contains "blooddrip renders drop glyph" "●" "$tmp/out"
check_contains "blooddrip reports frames" "frames=" "$tmp/err"
run blooddrip --drip-speed 0 < "$tmp/in.txt" > "$tmp/out" 2> "$tmp/err"; check_rc "blooddrip bad option exit" 1 "$?"
check_contains "blooddrip bad option message" "bad blooddrip options" "$tmp/err"
printf 'ttfx\n' | run --seed 42 --canvas-width 30 --canvas-height 10 --anchor-text n --parity-dump --max-frames 20 pipes --pipe-count 3 --growth-rate 2 > "$tmp/out" 2> "$tmp/err"
check_rc "pipes custom effect exit" 0 "$?"
check_contains "pipes renders box-drawing glyph" "│" "$tmp/out"
check_contains "pipes reports frames" "frames=" "$tmp/err"
run pipes --joint-mode bogus < "$tmp/in.txt" > "$tmp/out" 2> "$tmp/err"; check_rc "pipes bad option exit" 1 "$?"
check_contains "pipes bad option message" "bad pipes options" "$tmp/err"
printf 'reef\n' | run --seed 7 --canvas-width 30 --canvas-height 10 --anchor-text n --parity-dump --max-frames 12 aquarium --duration 12 --fish-count 4 --bubble-count 6 --plant-count 3 > "$tmp/out" 2> "$tmp/err"
check_rc "aquarium custom effect exit" 0 "$?"
check_contains "aquarium renders plant glyph" "│" "$tmp/out"
check_contains "aquarium reports frames" "frames=12" "$tmp/err"
run aquarium --duration 0 < "$tmp/in.txt" > "$tmp/out" 2> "$tmp/err"; check_rc "aquarium bad option exit" 1 "$?"
check_contains "aquarium bad option message" "bad aquarium options" "$tmp/err"
run highlight < /dev/null > "$tmp/out" 2> "$tmp/err"; check_rc "empty stdin exit" 1 "$?"
check_contains "empty stdin message" "NO INPUT." "$tmp/out"

# --- record ----------------------------------------------------------------
run record --seed 42 -i "$tmp/in.txt" -o "$tmp/logo.ttfx" waves --wave-count 1 > "$tmp/out" 2> "$tmp/err"
check_rc "record -o exit" 0 "$?"
check_file "record -o creates cartridge" "$tmp/logo.ttfx"
check_eq "record -o magic" "TTFX" "$(head -c 4 "$tmp/logo.ttfx")"
check_contains "record prints frame count" "recorded " "$tmp/err"

printf 'Hello, World!\n' | run record --seed 42 --no-color --record "$tmp/plain.ttfx" highlight > "$tmp/out" 2> "$tmp/err"
check_rc "record --record via stdin exit" 0 "$?"
check_file "record --record creates cartridge" "$tmp/plain.ttfx"

printf 'Hello, World!\n' | run record --seed 42 --no-color --output "$tmp/out-long.ttfx" highlight > "$tmp/out" 2> "$tmp/err"
check_rc "record --output exit" 0 "$?"
check_file "record --output creates cartridge" "$tmp/out-long.ttfx"

printf 'Hello, World!\n' | run record --seed 42 --no-color --max-frames 1 -o "$tmp/one.ttfx" highlight > "$tmp/out" 2> "$tmp/err"
check_rc "record --max-frames 1 exit" 0 "$?"
check_file "record one-frame cartridge" "$tmp/one.ttfx"

run record --seed 42 -i "$tmp/in.txt" highlight > "$tmp/out" 2> "$tmp/err"
check_rc "record without -o exit" 2 "$?"
check_contains "record without -o message" "requires -o/--output" "$tmp/err"
run record --seed 42 -i "$tmp/in.txt" -o "$tmp/no-dir/x.ttfx" highlight > "$tmp/out" 2> "$tmp/err"
check_rc "record unwritable output exit" 1 "$?"
check_contains "record unwritable message" "Error writing recording" "$tmp/err"
run record --seed 42 -i "$tmp/missing.txt" -o "$tmp/missing.ttfx" highlight > "$tmp/out" 2> "$tmp/err"
check_rc "record missing input exit" 1 "$?"
run record --seed 42 -i "$tmp/in.txt" -o "$tmp/bogus.ttfx" bogus > "$tmp/out" 2> "$tmp/err"
check_rc "record unknown effect exit" 1 "$?"
if [[ ! -e "$tmp/bogus.ttfx" ]]; then ok; else bad "record unknown effect must not write output"; fi

# --- play ------------------------------------------------------------------
run play "$tmp/plain.ttfx" > "$tmp/play.out" 2> "$tmp/err"
check_rc "play basic exit" 0 "$?"
check_file "play basic output" "$tmp/play.out"
check_contains "play basic renders input text" "Hello, World!" "$tmp/play.out"
check_contains "play hides cursor" "${ESC}[?25l" "$tmp/play.out"
check_ends_with "play restores cursor and newline" "$tmp/play.out" "${ESC}[?25h"$'\n'

run play "$tmp/plain.ttfx" --no-eol > "$tmp/noeol.out" 2> "$tmp/err"
check_rc "play --no-eol exit" 0 "$?"
check_ends_with "play --no-eol restores cursor without newline" "$tmp/noeol.out" "${ESC}[?25h"
if [[ "$(tail -c 1 "$tmp/noeol.out")" != $'\n' ]]; then ok; else bad "play --no-eol must not end with newline"; fi

run play "$tmp/plain.ttfx" --repeat 2 > "$tmp/repeat.out" 2> "$tmp/err"
check_rc "play --repeat 2 exit" 0 "$?"
if [[ "$(wc -c < "$tmp/repeat.out")" -gt "$(wc -c < "$tmp/play.out")" ]]; then ok; else bad "play --repeat 2 output should be larger"; fi

run play "$tmp/plain.ttfx" --alt-screen > "$tmp/alt.out" 2> "$tmp/err"
check_rc "play --alt-screen exit" 0 "$?"
check_starts_with "play --alt-screen enters alt screen" "$tmp/alt.out" "${ESC}[?1049h${ESC}[?25l${ESC}[2J${ESC}[H"
check_ends_with "play --alt-screen leaves alt screen" "$tmp/alt.out" "${ESC}[0m${ESC}[?25h${ESC}[?1049l"

run play "$tmp/plain.ttfx" --speed 2 --fps 120 --hold 0.05 --no-eol > "$tmp/opts.out" 2> "$tmp/err"
check_rc "play speed/fps/hold options exit" 0 "$?"
check_file "play speed/fps/hold output" "$tmp/opts.out"

if command -v timeout >/dev/null 2>&1; then
  timeout -k 0.5 0.2 bash -c 'exec env -u NO_COLOR -u TTFX_REDUCED_MOTION TERM=xterm-256color COLUMNS=80 LINES=24 "$1" play "$2" --loop >/dev/null 2>&1' _ "$ttfx" "$tmp/one.ttfx"
  check_rc "play --loop runs until timeout" 124 "$?"
  timeout -k 0.5 0.2 bash -c 'exec env -u NO_COLOR -u TTFX_REDUCED_MOTION TERM=xterm-256color COLUMNS=80 LINES=24 "$1" play "$2" --repeat 0 >/dev/null 2>&1' _ "$ttfx" "$tmp/one.ttfx"
  check_rc "play --repeat 0 runs until timeout" 124 "$?"
else
  echo "note: timeout not found; skipping play --loop/--repeat 0 hang checks" >&2
fi

run play "$tmp/missing.ttfx" > "$tmp/out" 2> "$tmp/err"; check_rc "play missing file exit" 1 "$?"
check_contains "play missing file message" "Error reading recording" "$tmp/err"
run play "$tmp/bad.ttfx" > "$tmp/out" 2> "$tmp/err"; check_rc "play invalid file exit" 1 "$?"
check_contains "play invalid file message" "invalid .ttfx recording" "$tmp/err"
run play "$tmp/empty.ttfx" > "$tmp/out" 2> "$tmp/err"; check_rc "play empty file exit" 1 "$?"
run play > "$tmp/out" 2> "$tmp/err"; check_rc "play missing arg exit" 2 "$?"
check_contains "play usage line" "Usage: ttfx play" "$tmp/err"
run play "$tmp/plain.ttfx" --bogus > "$tmp/out" 2> "$tmp/err"; check_rc "play unknown option exit" 2 "$?"
run play "$tmp/plain.ttfx" extra > "$tmp/out" 2> "$tmp/err"; check_rc "play extra arg exit" 2 "$?"
for bad_arg in "--repeat x" "--repeat -1" "--speed 0" "--fps 0" "--hold -1"; do
  # shellcheck disable=SC2086
  run play "$tmp/plain.ttfx" $bad_arg > "$tmp/out" 2> "$tmp/err"
  check_rc "play bad option '$bad_arg' exit" 2 "$?"
done

# --- export ----------------------------------------------------------------
run export "$tmp/logo.ttfx" -o "$tmp/logo.html" --title 'A <Logo> & "Friends"' > "$tmp/out" 2> "$tmp/err"
check_rc "export exit" 0 "$?"
check_file "export writes HTML" "$tmp/logo.html"
check_contains "export reports output" "exported HTML to $tmp/logo.html" "$tmp/err"
if python3 - "$tmp/logo.html" <<'PY'
import base64, re, struct, sys
html = open(sys.argv[1], "rb").read().decode("utf-8")
assert html.startswith("<!doctype html>"), "missing doctype"
assert '<title>A &lt;Logo&gt; &amp; &quot;Friends&quot;</title>' in html, "title not escaped"
assert '<h1 class="title" id="title">A &lt;Logo&gt; &amp; &quot;Friends&quot;</h1>' in html, "visible title not escaped"
assert "<Logo>" not in html, "unescaped title leaked"
assert "http://" not in html and "https://" not in html, "player must not reference remote URLs"
m = re.search(r'<script id="ttfx-data" type="application/octet-stream">([^<]*)</script>', html)
assert m, "missing embedded frame data script"
raw = base64.b64decode(m.group(1), validate=True)
off, n = 0, 0
while off + 4 <= len(raw):
    ln = struct.unpack_from("<I", raw, off)[0]
    off += 4
    assert off + ln <= len(raw), "truncated frame record"
    off += ln
    n += 1
assert off == len(raw) and n > 0, "bad frame blob"
PY
then ok; else bad "export HTML structure/title escaping/base64 frame blob"; fi

run export "$tmp/logo.ttfx" --output "$tmp/default-title.html" > "$tmp/out" 2> "$tmp/err"
check_rc "export --output exit" 0 "$?"
check_contains "export default title" "<title>TTFX Recording</title>" "$tmp/default-title.html"

run export "$tmp/logo.ttfx" > "$tmp/out" 2> "$tmp/err"; check_rc "export missing output exit" 2 "$?"
check_contains "export usage line" "Usage: ttfx export" "$tmp/err"
run export > "$tmp/out" 2> "$tmp/err"; check_rc "export missing args exit" 2 "$?"
run export "$tmp/missing.ttfx" -o "$tmp/x.html" > "$tmp/out" 2> "$tmp/err"; check_rc "export missing input exit" 1 "$?"
check_contains "export missing input message" "Error reading recording" "$tmp/err"
run export "$tmp/bad.ttfx" -o "$tmp/bad.html" > "$tmp/out" 2> "$tmp/err"; check_rc "export invalid recording exit" 1 "$?"
check_contains "export invalid recording message" "invalid .ttfx recording" "$tmp/err"
if [[ ! -e "$tmp/bad.html" ]]; then ok; else bad "export invalid recording must not write output"; fi
run export "$tmp/logo.ttfx" -o "$tmp/no-dir/x.html" > "$tmp/out" 2> "$tmp/err"; check_rc "export unwritable output exit" 1 "$?"
check_contains "export unwritable message" "Error writing HTML" "$tmp/err"
run export "$tmp/logo.ttfx" -o "$tmp/x.html" --bogus > "$tmp/out" 2> "$tmp/err"; check_rc "export unknown option exit" 2 "$?"

# --- plain / reduced-motion / environment controls --------------------------
run --plain waves < "$tmp/in.txt" > "$tmp/plain.out" 2> "$tmp/err"
check_rc "--plain exit" 0 "$?"
check_same "--plain prints input verbatim" "$tmp/in.txt" "$tmp/plain.out"
run --reduced-motion waves < "$tmp/in.txt" > "$tmp/reduced.out" 2> "$tmp/err"
check_rc "--reduced-motion exit" 0 "$?"
check_same "--reduced-motion prints input verbatim" "$tmp/in.txt" "$tmp/reduced.out"
for val in 1 true; do
  env -u NO_COLOR TERM=xterm-256color TTFX_REDUCED_MOTION="$val" "$ttfx" waves < "$tmp/in.txt" > "$tmp/reduced-env.out" 2> "$tmp/err"
  check_rc "TTFX_REDUCED_MOTION=$val exit" 0 "$?"
  check_same "TTFX_REDUCED_MOTION=$val prints input verbatim" "$tmp/in.txt" "$tmp/reduced-env.out"
done
env -u NO_COLOR -u TTFX_REDUCED_MOTION TERM=dumb "$ttfx" waves < "$tmp/in.txt" > "$tmp/dumb.out" 2> "$tmp/err"
check_rc "TERM=dumb exit" 0 "$?"
check_same "TERM=dumb prints input verbatim" "$tmp/in.txt" "$tmp/dumb.out"
env -u TTFX_REDUCED_MOTION TERM=xterm-256color NO_COLOR=1 "$ttfx" --seed 42 colorshift --cycles 1 < "$tmp/in.txt" > "$tmp/nocolor.out" 2> "$tmp/err"
check_rc "NO_COLOR=1 exit" 0 "$?"
check_file "NO_COLOR=1 still animates" "$tmp/nocolor.out"
check_not_contains "NO_COLOR=1 removes foreground SGR" "${ESC}[38;" "$tmp/nocolor.out"
check_not_contains "NO_COLOR=1 removes background SGR" "${ESC}[48;" "$tmp/nocolor.out"
env -u TTFX_REDUCED_MOTION -u NO_COLOR TERM=xterm-256color "$ttfx" --seed 42 colorshift --cycles 1 < "$tmp/in.txt" > "$tmp/color.out" 2> "$tmp/err"
check_contains "color output has foreground SGR" "${ESC}[38;" "$tmp/color.out"
run --seed 42 --no-color --speed 1 highlight < "$tmp/in.txt" > "$tmp/speed1.out" 2> "$tmp/err"
check_rc "--speed 1 exit" 0 "$?"
run --seed 42 --no-color --speed 10 highlight < "$tmp/in.txt" > "$tmp/speed10.out" 2> "$tmp/err"
check_rc "--speed 10 exit" 0 "$?"
check_same "--speed does not change non-TTY frames" "$tmp/speed1.out" "$tmp/speed10.out"

# --- screensaver (non-PTY paths) -------------------------------------------
run screensaver -i "$tmp/in.txt" --seed 42 --max-passes 1 --max-frames 1 --speed 1000 waves --wave-count 1 > "$tmp/ss1.out" 2> "$tmp/err"
check_rc "screensaver one pass exit" 0 "$?"
check_file "screensaver one pass output" "$tmp/ss1.out"
check_starts_with "screensaver clears/homes screen" "$tmp/ss1.out" "${ESC}[2J${ESC}[H"
check_ends_with "screensaver cleans up terminal" "$tmp/ss1.out" "${ESC}[0m${ESC}[?25h"$'\r\n'
run screensaver -i "$tmp/in.txt" --seed 42 --max-passes 2 --max-frames 1 --speed 1000 --hold 0.05 waves --wave-count 1 > "$tmp/ss2.out" 2> "$tmp/err"
check_rc "screensaver two passes exit" 0 "$?"
check_count_ge "screensaver runs two passes" "$tmp/ss2.out" "${ESC}[2J${ESC}[H" 2
run screensaver -i "$tmp/missing.txt" --max-passes 1 > "$tmp/out" 2> "$tmp/err"; check_rc "screensaver missing input exit" 1 "$?"
check_contains "screensaver missing input message" "Error reading input file" "$tmp/err"
run screensaver --bogus -i "$tmp/in.txt" --max-passes 1 > "$tmp/out" 2> "$tmp/err"; check_rc "screensaver unknown option exit" 1 "$?"
run screensaver -i "$tmp/in.txt" --max-passes 1 bogus > "$tmp/out" 2> "$tmp/err"; check_rc "screensaver unknown effect exit" 1 "$?"
check_contains "screensaver unknown effect message" "unknown effect: bogus" "$tmp/err"
check_ends_with "screensaver error leaves terminal clean" "$tmp/out" "${ESC}[0m${ESC}[?25h"$'\r\n'

if command -v timeout >/dev/null 2>&1; then
  timeout -k 0.5 0.25 bash -c 'exec env -u NO_COLOR -u TTFX_REDUCED_MOTION TERM=xterm-256color COLUMNS=80 LINES=24 "$1" screensaver -i "$2" --seed 42 --max-passes 0 --max-frames 1 --speed 1000 --hold 0 waves --wave-count 1 >/dev/null 2>&1' _ "$ttfx" "$tmp/in.txt"
  check_rc "screensaver --max-passes 0 loops until timeout" 124 "$?"
fi

# --- parity golden suites (optional) ---------------------------------------
if [[ "${SMOKE_PARITY:-1}" == "0" ]]; then
  echo "note: SMOKE_PARITY=0; skipping golden parity suites" >&2
else
  if "$root/tools/parity/m0_check.sh" "$ttfx" > "$tmp/m0.log" 2>&1; then
    ok
  else
    bad "M0 parity suite failed"
    tail -n 5 "$tmp/m0.log" >&2
  fi
  if "$root/tools/parity/check.sh" "$ttfx" > "$tmp/effect.log" 2>&1; then
    ok
  else
    bad "effect parity suite failed"
    tail -n 5 "$tmp/effect.log" >&2
  fi
fi

if [[ "$fail" -ne 0 ]]; then
  echo "smoke: $fail failed, $pass passed" >&2
  exit 1
fi
echo "smoke: $pass checks passed"
