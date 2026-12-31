#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
# SPDX-License-Identifier: MIT
# Install the ttfx effect CLI as `ttfx` on PATH (default: ~/.local/bin/ttfx).
#
# Usage: tools/install-cli.sh [--build] [--dir DIR]
#   --build     rebuild target/ttfx-blood with the pinned Blood toolchain first
#   --dir DIR   install directory (default: $INSTALL_DIR or ~/.local/bin)
set -euo pipefail
cd "$(dirname "$0")/.."

usage() {
  echo "usage: tools/install-cli.sh [--build] [--dir DIR]" >&2
}

build=0
install_dir="${INSTALL_DIR:-${HOME}/.local/bin}"
while [ "$#" -gt 0 ]; do
  case "$1" in
    --build) build=1; shift ;;
    --dir)
      if [ "$#" -lt 2 ]; then usage; exit 2; fi
      install_dir="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "install-cli: unknown option: $1" >&2; usage; exit 2 ;;
  esac
done

if [ "$build" -eq 1 ] || [ ! -x target/ttfx-blood ]; then
  # Resolve the Blood toolchain pinned by package.lock (local dev helper).
  source tools/web/blood_env.sh
  blood_ensure_pinned
  mkdir -p target
  blood build ttfx_cli.main --release --opt 3 --lto full -o target/ttfx-blood
fi

if [ ! -x target/ttfx-blood ]; then
  echo "install-cli: target/ttfx-blood is missing; rerun with --build" >&2
  exit 1
fi

mkdir -p "$install_dir"
install -m 0755 target/ttfx-blood "$install_dir/ttfx"
echo "installed ttfx -> $install_dir/ttfx"
"$install_dir/ttfx" --version

case ":${PATH:-}:" in
  *":$install_dir:"*) ;;
  *) echo "note: $install_dir is not on PATH; add it or run $install_dir/ttfx" ;;
esac
echo "try: printf 'Hello, World!\\n' | ttfx --seed 42 waves --wave-count 1"
