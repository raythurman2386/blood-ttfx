#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
# SPDX-License-Identifier: MIT
# Build the freestanding ttfx WebAssembly bridge into web/site/assets/ttfx_web.wasm.
set -euo pipefail
cd "$(dirname "$0")/../.."

# This repository requires Blood 0.0.25. If the `blood` on PATH is another
# version (or missing), prefer the pinned toolchain when it is available.
if ! command -v blood >/dev/null 2>&1 || ! blood --version 2>/dev/null | grep -q '^blood 0\.0\.25'; then
  if [ -d /mnt/development/blood-0.0.25-toolchain ]; then
    export PATH="/mnt/development/blood-0.0.25-toolchain:$PATH"
  else
    echo "build_wasm.sh: Blood 0.0.25 not found on PATH or at /mnt/development/blood-0.0.25-toolchain" >&2
    exit 2
  fi
fi
if [ -z "${BLOOD_CC:-}" ] && [ -x /mnt/development/gk-review/bv-bin/clang ]; then
  export BLOOD_CC=/mnt/development/gk-review/bv-bin/clang
fi

out="web/site/assets/ttfx_web.wasm"
mkdir -p "$(dirname "$out")"
blood build web/wasm \
  --target wasm32-unknown-unknown \
  --emit cdylib \
  --release \
  --opt s \
  --lto full \
  -o "$out"

raw_size=$(wc -c < "$out" | tr -d ' ')
gzip_size=$(gzip -c "$out" | wc -c | tr -d ' ')
echo "built $out: $raw_size bytes raw, $gzip_size bytes gzip"

if command -v node >/dev/null 2>&1; then
  node -e '
    const fs = require("node:fs");
    const file = process.argv[1];
    const mod = new WebAssembly.Module(fs.readFileSync(file));
    const imports = WebAssembly.Module.imports(mod);
    if (imports.length !== 0) {
      console.error("unexpected wasm imports:", imports);
      process.exit(1);
    }
    const names = WebAssembly.Module.exports(mod).map((e) => e.name).sort();
    console.log("imports: 0; exports: " + names.join(", "));
  ' "$out"
fi
