#!/usr/bin/env bash
# Full local verification for blood-ttfx.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH=/tmp/opencode/blood-toolchain:/tmp/opencode/clang-root/bin:$PATH
export LD_LIBRARY_PATH=/tmp/opencode/clang-root/usr/lib64
export BLOOD_CC=/tmp/opencode/clang-root/bin/clang
export HOME=/tmp/opencode/blood-home
export TMPDIR="$(pwd)/target/tmp"
mkdir -p "$TMPDIR"
export COLUMNS=80 LINES=24

blood check .
blood test .
blood lint ttfx
blood lint ttfx-cli
mkdir -p target
blood build ttfx_cli.main --release --opt 3 --lto full -o target/ttfx-blood
./tools/parity/m0_check.sh target/ttfx-blood
./tools/parity/check.sh target/ttfx-blood
echo "verify: all checks passed"
