#!/usr/bin/env bash
# Full local verification for blood-ttfx.
set -euo pipefail
cd "$(dirname "$0")/.."
# Optional legacy local bundle paths (if present); otherwise use the caller's Blood/Clang on PATH.
if [ -d /tmp/opencode/blood-toolchain ]; then
  export PATH=/tmp/opencode/blood-toolchain:/tmp/opencode/clang-root/bin:$PATH
fi
if [ -d /tmp/opencode/clang-root ]; then
  export LD_LIBRARY_PATH=/tmp/opencode/clang-root/usr/lib64
  export BLOOD_CC=/tmp/opencode/clang-root/bin/clang
fi
if [ -d /tmp/opencode/blood-home ]; then
  export HOME=/tmp/opencode/blood-home
fi
if ! command -v blood >/dev/null 2>&1; then
  echo "verify: blood compiler not found on PATH (install Blood 0.0.30 and clang)" >&2
  exit 2
fi
export TMPDIR="$(pwd)/target/tmp"
mkdir -p "$TMPDIR"
export COLUMNS=80 LINES=24

blood check .
blood test .
blood lint ttfx
blood lint ttfx-cli
blood lint ttfx-screensaver
mkdir -p target
blood build ttfx_cli.main --release --opt 3 --lto full -o target/ttfx-blood
blood build ttfx_screensaver.main --release --opt 3 --lto full -o target/ttfx-screensaver
./tools/parity/m0_check.sh target/ttfx-blood
./tools/parity/check.sh target/ttfx-blood
echo "verify: all checks passed"
