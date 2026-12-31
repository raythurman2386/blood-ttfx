#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
# SPDX-License-Identifier: MIT
# End-to-end web platform verification: Blood checks/tests, wasm rebuild,
# bridge tests, manifest/native parity, static site checks and manifest run.
set -euo pipefail
cd "$(dirname "$0")/../.."

# This repository requires Blood 0.0.25. Prefer the pinned toolchain when the
# `blood` on PATH is another version (or missing).
if ! command -v blood >/dev/null 2>&1 || ! blood --version 2>/dev/null | grep -q '^blood 0\.0\.25'; then
  if [ -d /mnt/development/blood-0.0.25-toolchain ]; then
    export PATH="/mnt/development/blood-0.0.25-toolchain:$PATH"
  else
    echo "verify_web.sh: Blood 0.0.25 not found on PATH or at /mnt/development/blood-0.0.25-toolchain" >&2
    exit 2
  fi
fi
if ! blood --version 2>/dev/null | grep -q '^blood 0\.0\.25'; then
  echo "verify_web.sh: expected Blood 0.0.25, got: $(blood --version 2>&1 || true)" >&2
  exit 2
fi
if [ -z "${BLOOD_CC:-}" ] && [ -x /mnt/development/gk-review/bv-bin/clang ]; then
  export BLOOD_CC=/mnt/development/gk-review/bv-bin/clang
fi

for tool in blood node python3 wasm-ld; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "verify_web.sh: required tool '$tool' not found on PATH" >&2
    exit 2
  fi
done

echo
echo "==> [1/6] blood check . && blood test ."
blood check .
blood test .

echo
echo "==> [2/6] bash tools/web/build_wasm.sh"
bash tools/web/build_wasm.sh

echo
echo "==> [3/6] node web/wasm/test_bridge.mjs"
node web/wasm/test_bridge.mjs

echo
echo "==> [4/6] node tools/web/test_manifest_parity.mjs"
node tools/web/test_manifest_parity.mjs

echo
echo "==> [5/6] REQUIRE_BRIDGE=1 node tools/web/test_site.mjs"
REQUIRE_BRIDGE=1 node tools/web/test_site.mjs

echo
echo "==> [6/6] python3 tools/webgen/validate_manifest.py --run"
if [ ! -x target/ttfx-blood ]; then
  echo "    building target/ttfx-blood with pinned Blood toolchain"
  mkdir -p target
  blood build ttfx_cli.main --release --opt 3 --lto full -o target/ttfx-blood
fi
python3 tools/webgen/validate_manifest.py --run

echo
echo "verify_web: all checks passed"
