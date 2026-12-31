#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
# SPDX-License-Identifier: MIT
# End-to-end web platform verification: Blood checks/tests, wasm rebuild,
# bridge tests, manifest/native parity, static site checks and manifest run.
set -euo pipefail
cd "$(dirname "$0")/../.."

# Prefer the Blood version pinned by package.lock (local dev helper; CI installs it on PATH).
source tools/web/blood_env.sh
blood_ensure_pinned

for tool in blood node python3 wasm-ld; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "verify_web.sh: required tool '$tool' not found on PATH" >&2
    exit 2
  fi
done

echo
echo "==> [1/8] blood check . && blood test ."
blood check .
blood test .

echo
echo "==> [2/8] python3 tools/webgen/gen_banner_fonts.py --check"
python3 tools/webgen/gen_banner_fonts.py --check

echo
echo "==> [3/8] bash tools/web/build_wasm.sh"
bash tools/web/build_wasm.sh

echo
echo "==> [4/8] node tools/webgen/bannerize_examples.mjs --check"
node tools/webgen/bannerize_examples.mjs --check

echo
echo "==> [5/8] node web/wasm/test_bridge.mjs"
node web/wasm/test_bridge.mjs

echo
echo "==> [6/8] node tools/web/test_manifest_parity.mjs"
node tools/web/test_manifest_parity.mjs

echo
echo "==> [7/8] REQUIRE_BRIDGE=1 node tools/web/test_site.mjs"
REQUIRE_BRIDGE=1 node tools/web/test_site.mjs

echo
echo "==> [8/8] python3 tools/webgen/validate_manifest.py --run"
if [ ! -x target/ttfx-blood ]; then
  echo "    building target/ttfx-blood with pinned Blood toolchain"
  mkdir -p target
  blood build ttfx_cli.main --release --opt 3 --lto full -o target/ttfx-blood
fi
python3 tools/webgen/validate_manifest.py --run

echo
echo "verify_web: all checks passed"
