#!/usr/bin/env bash
# Regenerate the blood-ttfx screenshot set in docs/screenshots/.
#
#   ./docs/screenshots/capture.sh                 # rebuild every image
#   ./docs/screenshots/capture.sh hero player     # rebuild selected targets
#
# Targets: hero, player, sheet, ravenwood-middleout, ravenwood-waves,
#          ravenwood-decrypt, ravenwood-colorshift, ravenwood-pour,
#          ravenwood-sweep, ravenwood-wipe
#
# Requirements: target/ttfx-blood (prebuilt native binary), python3 (stdlib),
# google-chrome (headless), ImageMagick 7 (`magick`), JetBrains Mono font.
# The Ravenwood ASCII art defaults to ../ravenwood/public/ascii/ravenwood.txt
# and can be overridden with RAVENWOOD_ASCII.
#
# Environment overrides: TTFX_BIN, RAVENWOOD_ASCII, TTFX_SHOTS_OUT,
# TTFX_SHOTS_SCRATCH (default /tmp/opencode/screenshot-lane), CHROME.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$here/../.." && pwd)"

export TTFX_ROOT="${TTFX_ROOT:-$root}"
export TTFX_BIN="${TTFX_BIN:-$root/target/ttfx-blood}"
if [[ -z "${RAVENWOOD_ASCII:-}" ]]; then
  for cand in "$root/../ravenwood/public/ascii/ravenwood.txt" /mnt/development/ravenwood/public/ascii/ravenwood.txt; do
    if [[ -f "$cand" ]]; then RAVENWOOD_ASCII="$(cd "$(dirname "$cand")" && pwd)/$(basename "$cand")"; break; fi
  done
fi
export RAVENWOOD_ASCII="${RAVENWOOD_ASCII:-}"
export TTFX_SHOTS_OUT="${TTFX_SHOTS_OUT:-$here}"
export TTFX_SHOTS_SCRATCH="${TTFX_SHOTS_SCRATCH:-/tmp/opencode/screenshot-lane}"
export CHROME="${CHROME:-google-chrome}"

for tool in python3 magick "$CHROME" "$TTFX_BIN"; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "capture.sh: missing required tool: $tool" >&2
    exit 1
  fi
done
if [[ -z "$RAVENWOOD_ASCII" || ! -f "$RAVENWOOD_ASCII" ]]; then
  echo "capture.sh: Ravenwood ASCII art not found (set RAVENWOOD_ASCII)" >&2
  exit 1
fi

exec python3 - "$@" <<'PY'
#!/usr/bin/env python3
"""Build the blood-ttfx docs/screenshots set.

Everything is derived from the real native binary:
  * effect frames come from `ttfx --parity-dump` (the exact ANSI SGR stream the
    CLI renders) run on the Ravenwood ASCII art, laid out as a monospace grid
    and photographed with headless Google Chrome;
  * the HTML player shot records a real .ttfx cartridge with `ttfx record`,
    exports it with `ttfx export`, and captures the unmodified exported page
    in headless Chrome (autoplay advanced via --virtual-time-budget).

Run:  python3 capture.py [target ...]     (no args = rebuild everything)
"""

from __future__ import annotations

import html
import os
import re
import subprocess
import sys
from pathlib import Path

def _default_root() -> Path:
    if "__file__" in globals():
        here = Path(__file__).resolve()
        for cand in [here.parent, *here.parents]:
            if (cand / "src/engine/engine.blood").exists() and (cand / "target" / "ttfx-blood").exists():
                return cand
    return Path("/mnt/development/blood-ttfx")


ROOT = Path(os.environ.get("TTFX_ROOT", str(_default_root())))
BIN = Path(os.environ.get("TTFX_BIN", str(ROOT / "target" / "ttfx-blood")))
ART = Path(os.environ.get("RAVENWOOD_ASCII", str(ROOT.parent / "ravenwood" / "public" / "ascii" / "ravenwood.txt")))
if not ART.exists():
    ART = Path("/mnt/development/ravenwood/public/ascii/ravenwood.txt")
OUT = Path(os.environ.get("TTFX_SHOTS_OUT", str(ROOT / "docs" / "screenshots")))
SCRATCH = Path(os.environ.get("TTFX_SHOTS_SCRATCH", "/tmp/opencode/screenshot-lane"))
CHROME = os.environ.get("CHROME", "google-chrome")

COLS, ROWS, SEED = 100, 26, 3
BG = "#0b0d0a"
DEFAULT_FG = "#c8c8d0"
SGR = re.compile(r"\x1b\[([0-9;]*)m")
_XTERM: list[str] | None = None


# ==========================================================================
# Real frames from the native binary
# ==========================================================================

def read_frames(effect_args: list[str], cols: int = COLS, rows: int = ROWS,
                seed: int = SEED, fps: int = 60, text: str | None = None) -> list[str]:
    """Run `ttfx --parity-dump` on the Ravenwood art and return raw frames."""
    if text is None:
        text = ART.read_text().rstrip("\n")
    cmd = [
        str(BIN), "--seed", str(seed), "--frame-rate", str(fps), "--virtual-clock",
        "--parity-dump", "--canvas-width", str(cols), "--canvas-height", str(rows),
        "--anchor-canvas", "c", "--anchor-text", "c", "--ignore-terminal-dimensions",
        *effect_args,
    ]
    proc = subprocess.run(cmd, input=text.encode(), capture_output=True, timeout=120)
    if proc.returncode != 0:
        raise RuntimeError(f"ttfx failed for {effect_args}: {proc.stderr.decode()[:400]}")
    data, frames, i = proc.stdout, [], 0
    while i < len(data):
        nl = data.index(b"\n", i)
        n = int(data[i:nl])
        i = nl + 1
        frames.append(data[i:i + n].decode())
        i += n + 1
    if not frames:
        raise RuntimeError(f"no frames for {effect_args}")
    return frames


def _xterm_hex(n: int) -> str:
    global _XTERM
    if _XTERM is None:
        _XTERM = re.findall(r'"([0-9a-f]{6})"', (ROOT / "src/core/hexterm.blood").read_text())
    return "#" + _XTERM[n] if n < len(_XTERM) else "#000000"


def _apply_sgr(params: list[int], fg: str, bg: str | None, bold: bool):
    j = 0
    while j < len(params):
        p = params[j]
        if p == 0:
            fg, bg, bold = DEFAULT_FG, None, False
        elif p == 1:
            bold = True
        elif p == 22:
            bold = False
        elif p in (38, 48) and j + 1 < len(params):
            mode = params[j + 1]
            if mode == 2 and j + 4 < len(params):
                c = "#%02x%02x%02x" % tuple(params[j + 2:j + 5])
                j += 4
            elif mode == 5 and j + 2 < len(params):
                c = _xterm_hex(params[j + 2])
                j += 2
            else:
                j += 1
                continue
            if p == 38:
                fg = c
            else:
                bg = c
        elif p == 39:
            fg = DEFAULT_FG
        elif p == 49:
            bg = None
        j += 1
    return fg, bg, bold


def parse_grid(frame: str, cols: int = COLS, rows: int = ROWS):
    """ANSI SGR frame -> rows of (char, fg, bg, bold) cells, padded to cols x rows."""
    grid = []
    lines = frame.split("\n")
    for r in range(rows):
        line = lines[r] if r < len(lines) else ""
        cells, fg, bg, bold, i = [], DEFAULT_FG, None, False, 0
        while i < len(line):
            m = SGR.match(line, i)
            if m:
                raw = [p for p in m.group(1).split(";") if p != ""] or ["0"]
                fg, bg, bold = _apply_sgr([int(p) for p in raw], fg, bg, bold)
                i = m.end()
                continue
            cells.append((line[i], fg, bg, bold))
            i += 1
        if len(cells) < cols:
            cells += [(" ", DEFAULT_FG, None, False)] * (cols - len(cells))
        grid.append(cells[:cols])
    while len(grid) < rows:
        grid.append([(" ", DEFAULT_FG, None, False)] * cols)
    return grid


# ==========================================================================
# Grid -> HTML
# ==========================================================================

def grid_html(grid) -> str:
    """Lay the cell grid out as monospace terminal rows. Full-block glyphs are
    CSS boxes so they tile the exact cell; all other glyphs (shades, bars,
    box drawing, ciphertext) are real text from the terminal font."""
    out = []
    for row in grid:
        parts, run, run_style = [], [], None

        def flush():
            if run:
                text = html.escape("".join(run), quote=False).replace(" ", "\u00a0")
                parts.append(f'<span style="{run_style}">{text}</span>')
                run.clear()

        for ch, fg, bg, bold in row:
            if ch == "█":
                flush()
                run_style = None
                parts.append(f'<span class="blk" style="background:{fg}"></span>')
                continue
            st = f"color:{fg}" + (f";background:{bg}" if bg else "") + (";font-weight:700" if bold else "")
            if st != run_style:
                flush()
                run_style = st
            run.append(ch)
        flush()
        out.append('<div class="row">' + "".join(parts) + "</div>")
    return '<div class="grid">' + "".join(out) + "</div>"


MONO = "'JetBrains Mono', 'DejaVu Sans Mono', 'Noto Sans Mono', monospace"
SANS = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Liberation Sans', sans-serif"

BASE_CSS = f"""
* {{ box-sizing: border-box; }}
html, body {{ margin: 0; padding: 0; }}
body {{
  background: #050705;
  color: #e8e8e8;
  -webkit-font-smoothing: antialiased;
  text-rendering: geometricPrecision;
}}
.grid {{
  font-family: {MONO};
  font-variant-ligatures: none;
  font-feature-settings: "calt" 0, "liga" 0;
  font-weight: 400;
  line-height: 1.2;
  white-space: pre;
  letter-spacing: 0;
  width: max-content;
}}
.grid .row {{ height: 1.2em; white-space: pre; }}
.grid .blk {{ display: inline-block; width: 0.6em; height: 1.2em; vertical-align: top; line-height: 0; }}
.pixel {{ image-rendering: pixelated; }}
"""


def page(title: str, css: str, body: str, *, width: int, height: int) -> str:
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>{html.escape(title)}</title>
<style>{BASE_CSS}
{css}
</style></head>
<body>
{body}
</body></html>
"""


def chrome_shot(html_path: Path, out_png: Path, width: int, height: int, scale: float = 1,
                budget_ms: int = 4000) -> None:
    out_png.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        CHROME, "--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
        "--force-color-profile=srgb", f"--force-device-scale-factor={scale}",
        f"--window-size={width},{height}", f"--virtual-time-budget={budget_ms}",
        f"--screenshot={out_png}", html_path.resolve().as_uri(),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    if proc.returncode != 0 or not out_png.exists():
        raise RuntimeError(f"chrome failed: {proc.stderr[-600:]}")
    optimize_png(out_png)


def optimize_png(path: Path) -> None:
    subprocess.run(["magick", str(path), "-strip", "-define", "png:compression-level=9", str(path)], check=True)


# ==========================================================================
# 1. Clean effect frames (1600 x 1000)
# ==========================================================================

def clean_html(grid, *, effect: str, cmd: str, accent: str, tag: str, meta: str,
               glow: str, fs: float = 23.5, W: int = 1600, H: int = 1000) -> str:
    css = f"""
html, body {{ width: {W}px; height: {H}px; overflow: hidden; }}
.card {{ position: absolute; inset: 24px; border: 1px solid #1b241b; border-radius: 18px; overflow: hidden;
  background: radial-gradient(900px 520px at 50% 46%, {glow} 0%, #0a0d09 58%, #070906 100%); }}
.card::after {{ content: ""; position: absolute; inset: 0; border-radius: 18px;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.035); pointer-events: none; }}
.hdr, .ftr {{ position: absolute; left: 44px; right: 44px; display: flex; justify-content: space-between;
  align-items: center; font-family: {MONO}; font-size: 15px; line-height: 1; letter-spacing: .02em; }}
.hdr {{ top: 34px; }} .ftr {{ bottom: 32px; }}
.brand {{ display: flex; align-items: center; gap: 12px; color: #dbe6db; font-weight: 700; letter-spacing: .14em; }}
.brand .dot {{ width: 9px; height: 9px; border-radius: 50%; background: {accent}; box-shadow: 0 0 12px {accent}; }}
.brand .sub {{ color: #66776a; font-weight: 500; letter-spacing: .14em; }}
.hdr .r, .ftr .r {{ color: #5f7064; }}
.cmd {{ color: #93a595; }} .cmd .p {{ color: {accent}; margin-right: 10px; }}
.stage {{ position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }}
.grid {{ font-size: {fs}px; transform: translate(0.3em, 0.55em);
  text-shadow: 0 0 22px color-mix(in srgb, {accent} 22%, transparent); }}
"""
    body = f"""<div class="card">
<div class="hdr"><div class="brand"><span class="dot"></span>TTFX<span class="sub">/ {effect}</span></div><div class="r">{tag}</div></div>
<div class="stage">{grid_html(grid)}</div>
<div class="ftr"><div class="cmd"><span class="p">$</span>{cmd}</div><div class="r">{meta}</div></div>
</div>"""
    return page(effect, css, body, width=W, height=H)


CLEAN_FRAMES = {
    # name: (effect, frame index, accent, glow, tag, frame label, description)
    "ravenwood-middleout": ("middleout", 132, "#6fe3ff", "#0e1a1d", "RAVENWOOD · FINAL", "final frame"),
    "ravenwood-waves": ("waves", 64, "#f2c14e", "#1a170d", "RAVENWOOD · WAVE 2", "wave bars rolling across"),
    "ravenwood-decrypt": ("decrypt", 430, "#35e06a", "#0c1a10", "RAVENWOOD · DECODING", "green ciphertext resolving"),
    "ravenwood-colorshift": ("colorshift", 270, "#ffd166", "#1a150d", "RAVENWOOD · GRADIENT", "rainbow gradient sweeping"),
    "ravenwood-pour": ("pour", 607, "#5cc8ff", "#0d1720", "RAVENWOOD · POURING", "characters pouring in"),
    "ravenwood-sweep": ("sweep", 76, "#bfe9ff", "#10181c", "RAVENWOOD · SWEEP", "block-symbol sweep"),
    "ravenwood-wipe": ("wipe", 54, "#ff9a6b", "#1d130f", "RAVENWOOD · WIPE", "vertical wipe with sunset gradient"),
}


def build_clean(name: str) -> None:
    effect, idx, accent, glow, tag, _desc = CLEAN_FRAMES[name]
    frames = read_frames([effect])
    idx = min(idx, len(frames) - 1)
    grid = parse_grid(frames[idx])
    meta = f"frame {idx + 1} / {len(frames)} · 100×26 · seed {SEED}"
    doc = clean_html(grid, effect=effect, cmd=f"ttfx {effect} -i ravenwood.txt", accent=accent,
                     tag=tag, meta=meta, glow=glow)
    hp = SCRATCH / f"{name}.html"
    hp.write_text(doc)
    chrome_shot(hp, OUT / f"{name}.png", 1600, 1000, scale=1)


# ==========================================================================
# 2. Hero: screensaver terminal window (1920 x 1080)
# ==========================================================================

def build_hero() -> None:
    W, H, win_w, fs = 1920, 1080, 1540, 24
    accent = "#ffcc66"
    frames = read_frames(["colorshift"])
    grid = parse_grid(frames[270])
    css = f"""
html, body {{ width: {W}px; height: {H}px; overflow: hidden; }}
body {{ background:
  radial-gradient(1000px 700px at 14% 8%, color-mix(in srgb, {accent} 13%, transparent) 0%, transparent 62%),
  radial-gradient(900px 650px at 88% 96%, rgba(72,170,220,.10) 0%, transparent 62%),
  linear-gradient(160deg, #0a0f0a 0%, #060806 52%, #080b08 100%); }}
.glow {{ position: absolute; left: 50%; top: 50%; width: 1240px; height: 640px; transform: translate(-50%, -50%);
  background: radial-gradient(closest-side, color-mix(in srgb, {accent} 16%, transparent), transparent 72%);
  filter: blur(30px); opacity: .55; }}
.win {{ position: absolute; left: {int(W / 2 - win_w / 2)}px; top: 50%; transform: translateY(-50%); width: {win_w}px;
  border-radius: 16px; overflow: hidden; border: 1px solid #2a352b; background: {BG};
  box-shadow: 0 50px 120px rgba(0,0,0,.72), 0 10px 30px rgba(0,0,0,.5), 0 0 0 1px rgba(255,255,255,.025),
    0 0 160px color-mix(in srgb, {accent} 10%, transparent); }}
.bar {{ height: 48px; background: linear-gradient(#171d16, #11160f); border-bottom: 1px solid #202a20;
  display: flex; align-items: center; padding: 0 18px; position: relative; font-family: {SANS}; }}
.lights {{ display: flex; gap: 9px; }}
.lights i {{ width: 13px; height: 13px; border-radius: 50%; display: block; opacity: .92;
  box-shadow: inset 0 0 0 1px rgba(0,0,0,.25); }}
.lights i:nth-child(1) {{ background: #e0605a; }} .lights i:nth-child(2) {{ background: #e2b33c; }}
.lights i:nth-child(3) {{ background: #58c46a; }}
.title {{ position: absolute; left: 0; right: 0; text-align: center; color: #9dad9e; font-size: 14.5px;
  font-weight: 500; letter-spacing: .01em; pointer-events: none; }}
.bar .r {{ margin-left: auto; color: #617263; font-size: 12.5px; font-family: {MONO}; letter-spacing: .02em; }}
.term {{ padding: 24px 49px 28px; }}
.cmd {{ font-family: {MONO}; font-size: 18px; line-height: 1; margin: 0 0 16px 0; color: #93a595; white-space: pre; }}
.cmd .p {{ color: {accent}; margin-right: 10px; font-weight: 700; }}
.cmd .a {{ color: #e3ece3; }}
.cursor {{ display: inline-block; width: .6em; height: 1.05em; background: {accent}; vertical-align: -0.2em;
  margin-left: 6px; opacity: .85; border-radius: 1px; }}
.stage {{ display: flex; justify-content: center; }}
.stage .grid {{ font-size: {fs}px; transform: translate(0.3em, 0.55em);
  text-shadow: 0 0 26px color-mix(in srgb, {accent} 25%, transparent); }}
"""
    body = f"""<div class="glow"></div>
<div class="win">
  <div class="bar"><div class="lights"><i></i><i></i><i></i></div>
    <div class="title">ttfx — ravenwood.txt</div><div class="r">100 × 26 · alt-screen · 60 fps</div></div>
  <div class="term">
    <div class="cmd"><span class="p">$</span><span class="a">ttfx screensaver -i ravenwood.txt colorshift</span><span class="cursor"></span></div>
    <div class="stage">{grid_html(grid)}</div>
  </div>
</div>"""
    hp = SCRATCH / "hero-screensaver.html"
    hp.write_text(page("hero", css, body, width=W, height=H))
    chrome_shot(hp, OUT / "hero-screensaver.png", W, H, scale=1)


# ==========================================================================
# 3. Real exported HTML player in headless Chrome (1280 x 680)
# ==========================================================================

def build_player() -> None:
    work = SCRATCH / "player"
    work.mkdir(parents=True, exist_ok=True)
    ttfx = work / "ravenwood.ttfx"
    html_out = work / "ravenwood-player.html"
    env = {k: v for k, v in os.environ.items() if k != "NO_COLOR"}
    subprocess.run([str(BIN), "record", "-i", str(ART), "--max-frames", "120", "-o", str(ttfx), "middleout"],
                   check=True, env=env, capture_output=True, text=True)
    subprocess.run([str(BIN), "export", str(ttfx), "-o", str(html_out), "--title", "Ravenwood"],
                   check=True, env=env, capture_output=True, text=True)
    # Unmodified exported page; --virtual-time-budget advances the 60 fps autoplay to ~frame 100/120.
    out = OUT / "html-player.png"
    cmd = [
        CHROME, "--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
        "--force-color-profile=srgb", "--window-size=1280,680", "--virtual-time-budget=1600",
        f"--screenshot={out}", html_out.resolve().as_uri(),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    if proc.returncode != 0 or not out.exists():
        raise RuntimeError(f"chrome failed: {proc.stderr[-600:]}")
    optimize_png(out)


# ==========================================================================
# 4. Contact sheet (2000 x 1040, supersampled 2x then downscaled)
# ==========================================================================

SHEET_CARDS = [
    # (name, effect, frame idx, accent, blurb)
    ("waves", "waves", 64, "#f2c14e", "wave bars roll across the logo"),
    ("decrypt", "decrypt", 430, "#35e06a", "ciphertext resolves into place"),
    ("colorshift", "colorshift", 270, "#ffd166", "travelling rainbow gradient"),
    ("sweep", "sweep", 76, "#bfe9ff", "block-symbol sweep reveals the art"),
    ("pour", "pour", 607, "#5cc8ff", "characters pour in from above"),
    ("middleout", "middleout", 132, "#6fe3ff", "final frame — gradient lockup"),
]


def build_contact_sheet() -> None:
    W, H = 2000, 1040
    fs = 9.45
    cards_html = []
    for name, effect, idx, accent, blurb in SHEET_CARDS:
        frames = read_frames([effect])
        idx = min(idx, len(frames) - 1)
        grid = parse_grid(frames[idx])
        cards_html.append(f"""<div class="card" style="--accent:{accent}">
  <div class="top"><div class="name"><span class="dot" style="background:{accent};box-shadow:0 0 10px {accent}"></span>{name}<span class="blurb">{blurb}</span></div><div class="fr">frame {idx + 1} / {len(frames)}</div></div>
  <div class="thumb">{grid_html(grid)}</div>
  <div class="bot"><span class="p" style="color:{accent}">$</span> ttfx {effect} -i ravenwood.txt</div>
</div>""")
    css = f"""
html, body {{ width: {W}px; height: {H}px; overflow: hidden; }}
body {{ background:
  radial-gradient(1100px 600px at 12% -10%, rgba(255,204,102,.10) 0%, transparent 60%),
  radial-gradient(1000px 600px at 92% 108%, rgba(72,170,220,.10) 0%, transparent 60%),
  linear-gradient(160deg, #0a0f0a 0%, #070906 55%, #080b08 100%); }}
.wrap {{ position: absolute; inset: 0; padding: 44px 56px 46px; display: flex; flex-direction: column; }}
header {{ display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 24px; }}
h1 {{ margin: 0; font-family: {MONO}; font-size: 33px; font-weight: 700; letter-spacing: -.01em; color: #edf4ed; line-height: 1; }}
h1 .x {{ color: #ffcc66; font-weight: 500; padding: 0 6px; }}
h1 .light {{ color: #9fb2a3; font-weight: 500; }}
.sub {{ margin-top: 11px; font-family: {MONO}; font-size: 15px; color: #7e9183; letter-spacing: .01em; }}
.hright {{ font-family: {MONO}; font-size: 14px; color: #617365; text-align: right; line-height: 1.55; letter-spacing: .02em; }}
.hright b {{ color: #a9bcad; font-weight: 600; }}
.cards {{ flex: 1; display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(2, 1fr); gap: 22px; }}
.card {{ border: 1px solid #1b241b; border-radius: 16px; padding: 18px 20px 16px; display: flex; flex-direction: column;
  background: radial-gradient(430px 250px at 50% 54%, color-mix(in srgb, var(--accent) 9%, #0a0d09) 0%, #0a0d09 72%, #090b08 100%);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.03), 0 14px 34px rgba(0,0,0,.28); overflow: hidden; }}
.top {{ display: flex; justify-content: space-between; align-items: center; font-family: {MONO}; line-height: 1; margin-bottom: 12px; }}
.name {{ display: flex; align-items: center; gap: 10px; font-size: 17px; font-weight: 700; color: #e6efe6; letter-spacing: .01em; }}
.dot {{ width: 8px; height: 8px; border-radius: 50%; display: inline-block; }}
.blurb {{ font-size: 13px; font-weight: 400; color: #728476; margin-left: 4px; letter-spacing: 0; }}
.fr {{ font-size: 13px; color: #5f7064; }}
.thumb {{ flex: 1; display: flex; align-items: center; justify-content: center; }}
.thumb .grid {{ font-size: {fs}px; transform: translate(0.3em, 0.45em);
  text-shadow: 0 0 14px color-mix(in srgb, var(--accent) 22%, transparent); }}
.bot {{ font-family: {MONO}; font-size: 13.5px; color: #8fa192; margin-top: 10px; line-height: 1; }}
.bot .p {{ font-weight: 700; margin-right: 6px; }}
"""
    body = f"""<div class="wrap">
<header>
  <div><h1>ttfx<span class="x">×</span><span class="light">Ravenwood</span></h1>
  <div class="sub">Terminal text effects on the Ravenwood ASCII logo — real frame output, 100 × 26 cells, seed {SEED}</div></div>
  <div class="hright"><b>blood-ttfx</b> · native CLI effects<br>rendered in JetBrains Mono · 60 fps</div>
</header>
<div class="cards">{''.join(cards_html)}</div>
</div>"""
    hp = SCRATCH / "contact-sheet.html"
    hp.write_text(page("contact-sheet", css, body, width=W, height=H))
    raw = SCRATCH / "contact-sheet-2x.png"
    chrome_shot(hp, raw, W, H, scale=2)
    out = OUT / "contact-sheet.png"
    subprocess.run(["magick", str(raw), "-filter", "Lanczos", "-resize", f"{W}x{H}!", "-strip",
                    "-define", "png:compression-level=9", str(out)], check=True)
    raw.unlink(missing_ok=True)


# ==========================================================================

BUILDERS = {
    "hero": build_hero,
    "player": build_player,
    "sheet": build_contact_sheet,
    **{name: (lambda n=name: build_clean(n)) for name in CLEAN_FRAMES},
}


def main() -> int:
    if not BIN.exists():
        print(f"ttfx binary not found at {BIN}; build it first (see repo README)", file=sys.stderr)
        return 1
    if not ART.exists():
        print(f"Ravenwood ASCII art not found at {ART}; set RAVENWOOD_ASCII", file=sys.stderr)
        return 1
    OUT.mkdir(parents=True, exist_ok=True)
    SCRATCH.mkdir(parents=True, exist_ok=True)
    targets = sys.argv[1:] or list(BUILDERS)
    for t in targets:
        BUILDERS[t]()
        print(f"built {t}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY
