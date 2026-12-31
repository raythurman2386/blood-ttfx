#!/usr/bin/env python3
# SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
# SPDX-License-Identifier: MIT
"""Generate src/formats/banner_fonts.blood from the vetted FIGlet fonts.

The generated table contains only ASCII 32..126 (95 glyphs) per style, stored as a flat
row table with fixed byte-width slots.  Runtime rendering in src/formats/banner.blood never
parses FIGlet files.

Usage:
    python3 tools/webgen/gen_banner_fonts.py
    python3 tools/webgen/gen_banner_fonts.py --check

Fonts and licenses live in tools/webgen/fonts/ (see README.md there).
"""

from __future__ import annotations

import argparse
import hashlib
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FONT_DIR = Path(__file__).resolve().parent / "fonts"
OUT_PATH = ROOT / "src/formats/banner_fonts.blood"

HARD_BLANK_UNICODE_SPACE = "\u2001"  # ANSI Regular uses EM QUAD as an internal blank cell.

STYLES = [
    ("block", "BLOCK", "ANSI Regular.flf"),
    ("classic", "CLASSIC", "standard.flf"),
    ("compact", "COMPACT", "small.flf"),
    ("mini", "MINI", "mini.flf"),
]

GLYPH_FIRST = 32
GLYPH_LAST = 126
GLYPH_COUNT = GLYPH_LAST - GLYPH_FIRST + 1


class FontError(Exception):
    pass


def parse_figlet(path: Path) -> dict:
    if not path.is_file():
        raise FontError(f"missing font file: {path}")
    lines = path.read_text(encoding="utf-8").splitlines()
    if not lines:
        raise FontError(f"empty font file: {path}")
    header = lines[0].split()
    if not header or not header[0].startswith("flf2a") or len(header[0]) != 6:
        raise FontError(f"{path.name}: bad FIGlet signature {lines[0]!r}")
    hardblank = header[0][-1]
    if len(header) < 6:
        raise FontError(f"{path.name}: truncated FIGlet header {lines[0]!r}")
    height = int(header[1])
    comment_lines = int(header[5])
    if height <= 0:
        raise FontError(f"{path.name}: invalid height {height}")

    index = 1 + comment_lines
    glyphs: list[list[str]] = []
    for code in range(GLYPH_FIRST, GLYPH_LAST + 1):
        rows: list[str] = []
        for _ in range(height):
            if index >= len(lines):
                raise FontError(f"{path.name}: truncated glyph table at U+{code:04X}")
            raw = lines[index]
            index += 1
            # Strip the FIGlet endmark(s) from the end of each line, turn hardblanks and
            # the ANSI Regular EM QUAD filler into ASCII spaces, then trim trailing spaces.
            cleaned = raw.rstrip("@").replace(hardblank, " ").replace(HARD_BLANK_UNICODE_SPACE, " ")
            cleaned = cleaned.rstrip(" ")
            if "\t" in cleaned or "\r" in cleaned:
                raise FontError(f"{path.name}: unexpected control character in U+{code:04X}")
            rows.append(cleaned)
        glyphs.append(rows)

    widths: list[int] = []
    tops: list[int] = []
    bottoms: list[int] = []
    for rows in glyphs:
        width = max((len(row) for row in rows), default=0)
        nonempty = [r for r, row in enumerate(rows) if row]
        widths.append(width)
        if nonempty:
            tops.append(nonempty[0])
            bottoms.append(nonempty[-1])
        else:
            tops.append(0)
            bottoms.append(0)

    slot_bytes = 1
    flat_rows: list[str] = []
    for rows in glyphs:
        for row in rows:
            byte_len = len(row.encode("utf-8"))
            if byte_len > slot_bytes:
                slot_bytes = byte_len
    for rows in glyphs:
        for row in rows:
            byte_len = len(row.encode("utf-8"))
            flat_rows.append(row + (" " * (slot_bytes - byte_len)))

    return {
        "name": path.name,
        "height": height,
        "widths": widths,
        "tops": tops,
        "bottoms": bottoms,
        "slot_bytes": slot_bytes,
        "rows": flat_rows,
        "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
    }


def format_array(name: str, values: list[int], per_line: int = 12) -> list[str]:
    out = [f"priv const {name}: [u64; {GLYPH_COUNT}] = ["]
    for start in range(0, len(values), per_line):
        chunk = values[start : start + per_line]
        rendered = ", ".join(f"{v}u64" for v in chunk)
        if start + per_line < len(values):
            rendered += ","
        out.append(f"    {rendered}")
    out.append("]")
    return out


def raw_string_literal(data: str) -> str:
    hashes = "####"
    while f'"{hashes}' in data:
        hashes += "#"
    return f'r{hashes}"{data}"{hashes}'


def emit_blood(fonts: list[dict]) -> str:
    lines: list[str] = [
        "// SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors",
        "// SPDX-License-Identifier: MIT",
        "/// GENERATED FILE - do not edit by hand.",
        "///",
        "/// Compact ASCII 32..126 FIGlet glyph tables for the banner renderer. Regenerate with:",
        "///",
        "/// ```sh",
        "/// python3 tools/webgen/gen_banner_fonts.py",
        "/// ```",
        "///",
        "/// Font sources and licenses live in `tools/webgen/fonts/` (see its README). Each style",
        "/// stores fixed-width byte slots (one row per slot, separated by a newline byte) plus",
        "/// per-glyph scalar column widths and top/bottom non-blank row indices for exact height",
        "/// accounting. Block rows contain UTF-8 block characters; the slot is padded by UTF-8",
        "/// bytes so every row starts at a deterministic byte offset. Row slots intentionally",
        "/// end in spaces: do not trim trailing whitespace in this generated file.",
        "namespace ttfx",
        "",
    ]
    for (style, prefix, filename), font in zip(STYLES, fonts):
        lines.append(
            f"// {style}: {filename} (height {font['height']}, slot {font['slot_bytes']} bytes, "
            f"sha256 {font['sha256'][:16]}...)"
        )
        lines.append(f"priv const {prefix}_HEIGHT: u64 = {font['height']}u64")
        lines.append(f"priv const {prefix}_SLOT: u64 = {font['slot_bytes']}u64")
        lines.extend(format_array(f"{prefix}_WIDTHS", font["widths"]))
        lines.extend(format_array(f"{prefix}_TOPS", font["tops"]))
        lines.extend(format_array(f"{prefix}_BOTTOMS", font["bottoms"]))
        data = "\n".join(font["rows"]) + "\n"
        lines.append(f"priv const {prefix}_ROWS: str = {raw_string_literal(data)}")
        lines.append("")
    return "\n".join(lines).rstrip("\n") + "\n"


def build() -> str:
    fonts = [parse_figlet(FONT_DIR / filename) for _style, _prefix, filename in STYLES]
    return emit_blood(fonts)


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--check", action="store_true", help="verify generated output without writing")
    parser.add_argument("--out", type=Path, default=OUT_PATH, help="output .blood path")
    args = parser.parse_args(argv)

    generated = build()
    if args.check:
        if not args.out.is_file():
            print(f"missing generated file: {args.out}", file=sys.stderr)
            return 1
        current = args.out.read_text(encoding="utf-8")
        if current != generated:
            print(f"{args.out} is out of date; rerun python3 tools/webgen/gen_banner_fonts.py", file=sys.stderr)
            return 1
        print(f"{args.out} is up to date ({len(generated.encode('utf-8'))} bytes)")
        return 0

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(generated, encoding="utf-8")
    print(f"wrote {args.out} ({len(generated.encode('utf-8'))} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
