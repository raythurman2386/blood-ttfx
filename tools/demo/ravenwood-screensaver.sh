#!/usr/bin/env bash
# Play the Ravenwood ASCII logo full-screen as a native ttfx screensaver.
#
# Uses `ttfx screensaver` directly: alternate screen + raw mode, any key exits, terminal
# cleanup on SIGINT/SIGTERM/SIGHUP/SIGQUIT, resize restarts the pass, and the -i art file
# is re-read between passes (hot reload). Requires a TTY for full-screen behavior.
#
# Usage:
#   ./tools/demo/ravenwood-screensaver.sh            # random effect each pass
#   ./tools/demo/ravenwood-screensaver.sh waves      # one effect, repeated
#   ./tools/demo/ravenwood-screensaver.sh decrypt --typing-speed 2
#   ./tools/demo/ravenwood-screensaver.sh --no-color --max-passes 1 waves
# Extra arguments are forwarded to `ttfx screensaver` (place effect options after the
# effect name, and screensaver/terminal options before it).
#
# Environment:
#   TTFX_BIN          path to the ttfx binary (default: target/ttfx-blood)
#   RAVENWOOD_ASCII   path to the ASCII art file
#                     (default: ../ravenwood/public/ascii/ravenwood.txt, then tools/demo/ravenwood.txt)
#   RAVENWOOD_HOLD    seconds to hold the finished logo (default: 2)
#   RAVENWOOD_SPEED   playback speed multiplier (default: 1)
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$here/../.." && pwd)"
ttfx="${TTFX_BIN:-$root/target/ttfx-blood}"

art="${RAVENWOOD_ASCII:-}"
if [[ -z "$art" ]]; then
  for candidate in \
    "$root/../ravenwood/public/ascii/ravenwood.txt" \
    "$root/tools/demo/ravenwood.txt"; do
    if [[ -f "$candidate" ]]; then
      art="$(cd "$(dirname "$candidate")" && pwd)/$(basename "$candidate")"
      break
    fi
  done
fi

if [[ ! -x "$ttfx" ]]; then
  echo "error: ttfx binary not found at $ttfx" >&2
  echo "build it with: blood build ttfx_cli.main --release --opt 3 --lto full -o target/ttfx-blood" >&2
  exit 1
fi
if [[ -z "$art" || ! -f "$art" ]]; then
  echo "error: Ravenwood ASCII art not found (set RAVENWOOD_ASCII)" >&2
  exit 1
fi

exec "$ttfx" screensaver \
  --input-file "$art" \
  --hold "${RAVENWOOD_HOLD:-2}" \
  --speed "${RAVENWOOD_SPEED:-1}" \
  "$@"
