#!/usr/bin/env python3
# SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
# SPDX-License-Identifier: MIT
"""Validate the blood-ttfx web effect manifest and gallery.

Static checks cover schema, the full 39-effect set, bounds, uniqueness,
terminal text fit and optional `art: {source, style}` provenance metadata
(required on manifest defaults/presets and gallery items; optional on the
featured gallery entry).  Pass --run to execute every manifest default,
manifest preset and gallery item through target/ttfx-blood with a virtual
clock.

Exit status is 0 only when every enabled check passes.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_EFFECTS = ROOT / "web/site/data/effects.json"
DEFAULT_GALLERY = ROOT / "web/site/data/gallery.json"
DEFAULT_BIN = ROOT / "target/ttfx-blood"

EXPECTED_EFFECTS = [
    "highlight", "wipe", "colorshift", "randomsequence", "expand", "scattered",
    "waves", "middleout", "pour", "sweep", "decrypt", "beams", "rain",
    "bouncyballs", "overflow", "slice", "slide", "spray", "spotlights",
    "binarypath", "bubbles", "blackhole", "errorcorrect", "fireworks",
    "unstable", "synthgrid", "rings", "crumble", "vhstape", "burn", "smoke",
    "print", "orbittingvolley", "matrix", "laseretch", "swarm",
    "thunderstorm", "blooddrip", "pulse",
]
EXPECTED_EFFECT_SET = set(EXPECTED_EFFECTS)
ORIGINAL_EFFECTS = {"blooddrip", "pulse"}
ART_STYLES = ("auto", "block", "classic", "compact", "mini")
ART_KEYS = {"source", "style"}
ART_SOURCE_MAX_BYTES = 8192


def is_int(value) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def display_width(line: str) -> int:
    width = 0
    for ch in line:
        if unicodedata.combining(ch):
            continue
        cat = unicodedata.category(ch)
        if cat in ("Mn", "Me", "Cf"):
            continue
        width += 2 if unicodedata.east_asian_width(ch) in ("W", "F") else 1
    return width


def fail(errors: list[str], label: str, message: str) -> None:
    errors.append(f"{label}: {message}")


def require_str(errors: list[str], label: str, obj: dict, key: str, allow_empty: bool = False) -> str | None:
    value = obj.get(key)
    if not isinstance(value, str):
        fail(errors, label, f"'{key}' must be a string")
        return None
    if not allow_empty and not value.strip():
        fail(errors, label, f"'{key}' must not be empty")
        return None
    return value


def validate_text(errors: list[str], label: str, text, cols: int, rows: int) -> None:
    if not isinstance(text, str) or not text.strip():
        fail(errors, label, "text must be a non-empty string")
        return
    if "\t" in text:
        fail(errors, label, "text must not contain tabs")
    if "\r" in text or "\0" in text:
        fail(errors, label, "text must not contain CR or NUL")
    lines = text.split("\n")
    if len(lines) > rows:
        fail(errors, label, f"text has {len(lines)} lines, exceeds rows={rows}")
    for index, line in enumerate(lines, 1):
        width = display_width(line)
        if width > cols:
            fail(errors, label, f"line {index} display width {width} exceeds cols={cols}")


def validate_options(errors: list[str], label: str, options) -> list[str] | None:
    if not isinstance(options, list):
        fail(errors, label, "'options' must be a list")
        return None
    for index, token in enumerate(options):
        if not isinstance(token, str):
            fail(errors, label, f"options[{index}] must be a string")
            return None
        if token == "":
            fail(errors, label, f"options[{index}] must not be empty")
        if any(c in token for c in ("\n", "\r", "\0")):
            fail(errors, label, f"options[{index}] contains an invalid control character")
    return options


def validate_caps(errors: list[str], label: str, obj: dict) -> None:
    seed = obj.get("seed")
    if not is_int(seed) or seed < 0:
        fail(errors, label, "seed must be an integer >= 0")
    cols = obj.get("cols")
    if not is_int(cols) or not (20 <= cols <= 240):
        fail(errors, label, "cols must be an integer in 20..240")
    rows = obj.get("rows")
    if not is_int(rows) or not (8 <= rows <= 120):
        fail(errors, label, "rows must be an integer in 8..120")
    fps = obj.get("fps")
    if not is_int(fps) or not (1 <= fps <= 60):
        fail(errors, label, "fps must be an integer in 1..60")
    if "max_frames" in obj:
        max_frames = obj["max_frames"]
        if not is_int(max_frames) or max_frames < 1:
            fail(errors, label, "max_frames must be a positive integer")


def validate_tags(errors: list[str], label: str, tags) -> None:
    if not isinstance(tags, list) or not tags:
        fail(errors, label, "tags must be a non-empty list")
        return
    for tag in tags:
        if not isinstance(tag, str) or not tag.strip():
            fail(errors, label, "tags must be non-empty strings")


def validate_art(errors: list[str], label: str, spec: dict, required: bool = False) -> None:
    if "art" not in spec:
        if required:
            fail(errors, label, "missing 'art' metadata object")
        return
    art = spec["art"]
    if not isinstance(art, dict):
        fail(errors, label, "'art' must be an object with source and style")
        return
    extra = sorted(set(art) - ART_KEYS)
    if extra:
        fail(errors, label, "'art' has unknown keys: " + ", ".join(extra))
    if "source" not in art:
        fail(errors, label, "'art.source' is required")
    else:
        source = art["source"]
        if not isinstance(source, str):
            fail(errors, label, "'art.source' must be a string")
        elif not source.strip():
            fail(errors, label, "'art.source' must not be empty")
        else:
            try:
                encoded = source.encode("utf-8", "strict")
            except UnicodeEncodeError:
                fail(errors, label, "'art.source' is not well-formed Unicode")
            else:
                if len(encoded) > ART_SOURCE_MAX_BYTES:
                    fail(errors, label, f"'art.source' exceeds {ART_SOURCE_MAX_BYTES} bytes")
            for ch in source:
                cp = ord(ch)
                if cp in (0x09, 0x0A):
                    continue
                if cp < 0x20 or 0x7F <= cp <= 0x9F:
                    fail(errors, label, "'art.source' contains a disallowed control character")
                    break
    if "style" not in art:
        fail(errors, label, "'art.style' is required")
    else:
        style = art["style"]
        if not isinstance(style, str) or style not in ART_STYLES:
            fail(errors, label, "'art.style' must be one of " + "|".join(ART_STYLES))


def validate_text_spec(errors: list[str], label: str, spec: dict, art_required: bool = False) -> None:
    validate_caps(errors, label, spec)
    text = spec.get("text")
    cols = spec.get("cols")
    rows = spec.get("rows")
    if is_int(cols) and is_int(rows):
        validate_text(errors, label, text, cols, rows)
    validate_options(errors, label, spec.get("options"))
    validate_art(errors, label, spec, required=art_required)


def validate_manifest(errors: list[str], manifest) -> dict[str, dict]:
    if not isinstance(manifest, dict):
        fail(errors, "effects.json", "root must be an object")
        return {}
    if manifest.get("version") != 1:
        fail(errors, "effects.json", "version must be 1")
    effects = manifest.get("effects")
    if not isinstance(effects, list):
        fail(errors, "effects.json", "'effects' must be a list")
        return {}

    by_id: dict[str, dict] = {}
    for index, effect in enumerate(effects):
        label = f"effects[{index}]"
        if not isinstance(effect, dict):
            fail(errors, label, "effect must be an object")
            continue
        eid = effect.get("id")
        if not isinstance(eid, str) or not eid:
            fail(errors, label, "id must be a non-empty string")
            continue
        label = f"effect '{eid}'"
        if eid in by_id:
            fail(errors, label, "duplicate effect id")
            continue
        by_id[eid] = effect

        require_str(errors, label, effect, "title")
        require_str(errors, label, effect, "blurb")
        validate_tags(errors, label, effect.get("tags"))
        origin = effect.get("origin")
        expected_origin = "original" if eid in ORIGINAL_EFFECTS else "ttfx"
        if origin not in ("ttfx", "original"):
            fail(errors, label, "origin must be 'ttfx' or 'original'")
        elif origin != expected_origin:
            fail(errors, label, f"origin should be '{expected_origin}'")

        default = effect.get("default")
        if not isinstance(default, dict):
            fail(errors, label, "missing default object")
        else:
            validate_text_spec(errors, f"{label} default", default, art_required=True)

        presets = effect.get("presets")
        preset_names: set[str] = set()
        if not isinstance(presets, list) or not (1 <= len(presets) <= 3):
            fail(errors, label, "presets must be a list of 1..3 items")
        else:
            for pindex, preset in enumerate(presets):
                plabel = f"{label} preset[{pindex}]"
                if not isinstance(preset, dict):
                    fail(errors, plabel, "preset must be an object")
                    continue
                name = require_str(errors, plabel, preset, "name")
                if name is not None:
                    plabel = f"{label} preset '{name}'"
                    if name in preset_names:
                        fail(errors, plabel, "duplicate preset name for effect")
                    preset_names.add(name)
                require_str(errors, plabel, preset, "blurb")
                validate_text_spec(errors, plabel, preset, art_required=True)

        flags = effect.get("flags")
        used_flags: set[str] = set()
        if isinstance(default, dict) and isinstance(default.get("options"), list):
            used_flags.update(t for t in default["options"] if isinstance(t, str) and t.startswith("--"))
        if isinstance(presets, list):
            for preset in presets:
                if isinstance(preset, dict) and isinstance(preset.get("options"), list):
                    used_flags.update(t for t in preset["options"] if isinstance(t, str) and t.startswith("--"))
        flag_names: set[str] = set()
        if not isinstance(flags, list):
            fail(errors, label, "flags must be a list")
        else:
            for findex, flag in enumerate(flags):
                flabel = f"{label} flags[{findex}]"
                if not isinstance(flag, dict):
                    fail(errors, flabel, "flag entry must be an object")
                    continue
                name = flag.get("flag")
                if not isinstance(name, str) or not name.startswith("--") or len(name) < 3:
                    fail(errors, flabel, "flag must start with '--'")
                else:
                    if name in flag_names:
                        fail(errors, flabel, f"duplicate flag {name}")
                    flag_names.add(name)
                if not isinstance(flag.get("value"), str):
                    fail(errors, flabel, "value must be a string")
                require_str(errors, flabel, flag, "hint")
            missing = sorted(used_flags - flag_names)
            if missing:
                fail(errors, label, "flags missing for used options: " + ", ".join(missing))

    missing_ids = sorted(EXPECTED_EFFECT_SET - set(by_id))
    extra_ids = sorted(set(by_id) - EXPECTED_EFFECT_SET)
    if missing_ids:
        fail(errors, "effects.json", "missing expected effects: " + ", ".join(missing_ids))
    if extra_ids:
        fail(errors, "effects.json", "unexpected effects: " + ", ".join(extra_ids))
    if len(by_id) != len(EXPECTED_EFFECTS):
        fail(errors, "effects.json", f"expected {len(EXPECTED_EFFECTS)} effects, found {len(by_id)}")
    return by_id


def validate_gallery(errors: list[str], gallery, effects_by_id: dict[str, dict]) -> None:
    if not isinstance(gallery, dict):
        fail(errors, "gallery.json", "root must be an object")
        return
    if gallery.get("version") != 1:
        fail(errors, "gallery.json", "version must be 1")

    seen_ids: set[str] = set()
    featured = gallery.get("featured")
    if not isinstance(featured, dict):
        fail(errors, "gallery.json", "featured must be an object")
    else:
        flabel = "gallery featured"
        fid = require_str(errors, flabel, featured, "id")
        if fid:
            seen_ids.add(fid)
        require_str(errors, flabel, featured, "title")
        require_str(errors, flabel, featured, "subtitle")
        require_str(errors, flabel, featured, "blurb")
        require_str(errors, flabel, featured, "effect")
        poster = featured.get("poster")
        if poster is not None and (not isinstance(poster, str) or not poster.strip()):
            fail(errors, flabel, "poster must be null or a non-empty string")
        effect_id = featured.get("effect")
        if isinstance(effect_id, str) and effect_id not in effects_by_id:
            fail(errors, flabel, f"unknown effect '{effect_id}'")
        # The curated Ravenwood featured entry may omit generated-art metadata.
        validate_text_spec(errors, flabel, featured, art_required=False)

    items = gallery.get("items")
    if not isinstance(items, list):
        fail(errors, "gallery.json", "items must be a list")
        return
    if not (12 <= len(items) <= 16):
        fail(errors, "gallery.json", f"expected 12..16 gallery items, found {len(items)}")
    for index, item in enumerate(items):
        label = f"gallery item[{index}]"
        if not isinstance(item, dict):
            fail(errors, label, "item must be an object")
            continue
        iid = item.get("id")
        if not isinstance(iid, str) or not iid:
            fail(errors, label, "id must be a non-empty string")
        else:
            label = f"gallery item '{iid}'"
            if iid in seen_ids:
                fail(errors, label, "duplicate gallery id")
            seen_ids.add(iid)
        require_str(errors, label, item, "title")
        require_str(errors, label, item, "blurb")
        validate_tags(errors, label, item.get("tags"))
        require_str(errors, label, item, "effect")
        effect_id = item.get("effect")
        if isinstance(effect_id, str) and effect_id not in effects_by_id:
            fail(errors, label, f"unknown effect '{effect_id}'")
        validate_text_spec(errors, label, item, art_required=True)


def load_json(errors: list[str], path: Path, label: str):
    try:
        with path.open(encoding="utf-8") as handle:
            return json.load(handle)
    except FileNotFoundError:
        fail(errors, label, f"file not found: {path}")
    except json.JSONDecodeError as exc:
        fail(errors, label, f"invalid JSON: {exc}")
    return None


def collect_cases(manifest, gallery):
    cases = []
    for effect in manifest["effects"]:
        eid = effect["id"]
        default = effect["default"]
        cases.append((f"{eid}/default", eid, default))
        for preset in effect["presets"]:
            cases.append((f"{eid}/{preset['name']}", eid, preset))
    if isinstance(gallery, dict):
        featured = gallery.get("featured")
        if isinstance(featured, dict) and isinstance(featured.get("effect"), str):
            cases.append(("gallery/featured", featured["effect"], featured))
        for item in gallery.get("items", []):
            if isinstance(item, dict) and isinstance(item.get("effect"), str) and isinstance(item.get("id"), str):
                cases.append((f"gallery/{item['id']}", item["effect"], item))
    return cases


def run_cases(cases, binary: Path, max_frames: int, timeout: float) -> int:
    if not binary.exists():
        print(f"error: binary not found: {binary}", file=sys.stderr)
        return 1
    if not os.access(binary, os.X_OK):
        print(f"error: binary is not executable: {binary}", file=sys.stderr)
        return 1

    failures: list[tuple[str, str]] = []
    with tempfile.TemporaryDirectory(prefix="ttfx-webgen-validate-") as tmp:
        tmp_path = Path(tmp)
        env = os.environ.copy()
        env.update({
            "HOME": str(tmp_path),
            "TMPDIR": str(tmp_path),
            "TMP": str(tmp_path),
            "TEMP": str(tmp_path),
            "TERM": "xterm-256color",
        })
        for key in ("NO_COLOR", "TTFX_REDUCED_MOTION", "FORCE_COLOR"):
            env.pop(key, None)

        total = len(cases)
        for index, (label, effect_id, spec) in enumerate(cases, 1):
            args = [
                str(binary),
                "--seed", str(spec["seed"]),
                "--canvas-width", str(spec["cols"]),
                "--canvas-height", str(spec["rows"]),
                "--frame-rate", str(spec["fps"]),
                "--max-frames", str(max_frames),
                "--virtual-clock",
                effect_id,
                *spec["options"],
            ]
            out_path = tmp_path / "stdout.bin"
            err_path = tmp_path / "stderr.bin"
            status = "ok"
            detail = ""
            try:
                with out_path.open("wb") as out_file, err_path.open("wb") as err_file:
                    result = subprocess.run(
                        args,
                        input=spec["text"].encode("utf-8"),
                        stdout=out_file,
                        stderr=err_file,
                        env=env,
                        timeout=timeout,
                        check=False,
                    )
                if result.returncode != 0:
                    with err_path.open("rb") as handle:
                        err_excerpt = handle.read(1024).decode("utf-8", "replace").strip()
                    status = "FAIL"
                    detail = f"exit={result.returncode}"
                    if err_excerpt:
                        detail += f" stderr={err_excerpt!r}"
                    failures.append((label, detail))
            except subprocess.TimeoutExpired:
                status = "FAIL"
                detail = f"timeout after {timeout:g}s"
                failures.append((label, detail))
            except OSError as exc:
                status = "FAIL"
                detail = f"os error: {exc}"
                failures.append((label, detail))
            suffix = f" ({detail})" if detail else ""
            print(f"[{index:3d}/{total}] {status:4s} {label}{suffix}", flush=True)

    if failures:
        print(f"\nFAILED: {len(failures)} of {len(cases)} runtime cases failed", file=sys.stderr)
        for label, detail in failures:
            print(f"  - {label}: {detail}", file=sys.stderr)
        return 1
    print(f"\nOK: all {len(cases)} runtime cases passed")
    return 0


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Validate blood-ttfx web manifest and gallery.")
    parser.add_argument("--effects", type=Path, default=DEFAULT_EFFECTS, help="path to effects.json")
    parser.add_argument("--gallery", type=Path, default=DEFAULT_GALLERY, help="path to gallery.json")
    parser.add_argument("--bin", dest="binary", type=Path, default=DEFAULT_BIN, help="ttfx binary for --run")
    parser.add_argument("--run", action="store_true", help="execute every default, preset and gallery item")
    parser.add_argument("--max-frames", type=int, default=8, help="frame cap for --run (default 8)")
    parser.add_argument("--timeout", type=float, default=10.0, help="per-run timeout seconds (default 10)")
    args = parser.parse_args(argv)

    if args.max_frames < 1:
        parser.error("--max-frames must be >= 1")
    if args.timeout <= 0:
        parser.error("--timeout must be > 0")

    errors: list[str] = []
    manifest = load_json(errors, args.effects, "effects.json")
    gallery = load_json(errors, args.gallery, "gallery.json")
    effects_by_id = validate_manifest(errors, manifest) if manifest is not None else {}
    if gallery is not None:
        validate_gallery(errors, gallery, effects_by_id)

    if errors:
        print(f"validation failed with {len(errors)} errors:", file=sys.stderr)
        for error in errors:
            print(f"  - {error}", file=sys.stderr)
        return 1

    preset_count = sum(len(effect["presets"]) for effect in manifest["effects"])
    item_count = len(gallery["items"])
    print(
        f"static checks OK: {len(manifest['effects'])} effects, "
        f"{preset_count} presets, {item_count} gallery items + featured"
    )

    if not args.run:
        return 0

    return run_cases(collect_cases(manifest, gallery), args.binary, args.max_frames, args.timeout)


if __name__ == "__main__":
    raise SystemExit(main())
