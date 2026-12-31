#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
# SPDX-License-Identifier: MIT
# Source this to select the Blood toolchain pinned by package.lock when the
# `blood` on PATH is missing or a different version. Local dev convenience:
# CI runners install the pinned release on PATH instead.
# shellcheck shell=bash

blood_pinned_version() {
  sed -n 's/.*ref: "refs\/tags\/v\([0-9][0-9.]*\)".*/\1/p' package.lock | head -n 1
}

blood_ensure_pinned() {
  local want have dir
  want="$(blood_pinned_version)"
  if [ -z "$want" ]; then
    echo "blood_env: could not read the pinned Blood version from package.lock" >&2
    return 2
  fi
  have=""
  if command -v blood >/dev/null 2>&1; then
    have="$(blood --version 2>/dev/null | awk '{print $2}')"
  fi
  if [ "$have" != "$want" ]; then
    dir="/mnt/development/blood-${want}-toolchain"
    if [ -x "$dir/blood" ]; then
      export PATH="$dir:$PATH"
      have="$("$dir/blood" --version 2>/dev/null | awk '{print $2}')"
    fi
  fi
  if [ "$have" != "$want" ]; then
    echo "blood_env: Blood $want is required by package.lock (found: ${have:-none}); install it on PATH" >&2
    return 2
  fi
  if [ -z "${BLOOD_CC:-}" ] && [ -x /mnt/development/gk-review/bv-bin/clang ]; then
    export BLOOD_CC=/mnt/development/gk-review/bv-bin/clang
  fi
}
