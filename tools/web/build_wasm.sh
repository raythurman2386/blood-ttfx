#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
# SPDX-License-Identifier: MIT
# Build the freestanding ttfx WebAssembly bridge into web/site/assets/ttfx_web.wasm.
set -euo pipefail
cd "$(dirname "$0")/../.."

# Prefer the Blood version pinned by package.lock (local dev helper; CI installs it on PATH).
source tools/web/blood_env.sh
blood_ensure_pinned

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
