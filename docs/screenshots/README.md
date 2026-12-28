# Screenshots — blood-ttfx × Ravenwood

Marketing / documentation stills of the native `ttfx-blood` effects and the
standalone HTML player, all rendering the Ravenwood ASCII logo
(`/mnt/development/ravenwood/public/ascii/ravenwood.txt`, 79 × 23 cells placed on
a 100 × 26 canvas, seed 3, 60 fps).

![Contact sheet: six ttfx effects on the Ravenwood ASCII logo](contact-sheet.png)

## Files

| File | Dimensions | Size | Shows |
| --- | --- | --- | --- |
| `hero-screensaver.png` | 1920 × 1080 | 756 KB | Terminal-window mock with `$ ttfx screensaver -i ravenwood.txt colorshift` and the full logo in `colorshift` (frame 271 / 528) |
| `contact-sheet.png` | 2000 × 1040 | 1.13 MB | Labeled 3 × 2 sheet: `waves`, `decrypt`, `colorshift`, `sweep`, `pour`, `middleout` |
| `html-player.png` | 1280 × 680 | 124 KB | Real headless-Chrome capture of the unmodified exported HTML player (`Ravenwood`, 79 × 23, 60 FPS, Frame 101 / 120, Pause / Restart / Loop / Speed controls) |
| `ravenwood-middleout.png` | 1600 × 1000 | 696 KB | `middleout` final frame (133 / 133) — white → cyan → violet gradient lockup |
| `ravenwood-waves.png` | 1600 × 1000 | 502 KB | `waves` mid-effect (frame 65 / 548) — gold and blue wave bars rolling over the raven |
| `ravenwood-decrypt.png` | 1600 × 1000 | 547 KB | `decrypt` mid-effect (frame 431 / 1270) — green ciphertext resolving into the logo |
| `ravenwood-colorshift.png` | 1600 × 1000 | 696 KB | `colorshift` mid-effect (frame 271 / 528) — travelling rainbow gradient |
| `ravenwood-pour.png` | 1600 × 1000 | 589 KB | `pour` mid-effect (frame 608 / 946) — characters pouring in from above |
| `ravenwood-sweep.png` | 1600 × 1000 | 946 KB | `sweep` mid-effect (frame 77 / 220) — block-symbol (`█▓▒░`) sweep band revealing the art |
| `ravenwood-wipe.png` | 1600 × 1000 | 580 KB | `wipe` mid-effect (frame 55 / 138) — vertical wipe with an orange → violet gradient |

Total: 10 PNGs, ~6.3 MB. All are 8-bit sRGB, opaque, dark background (`#0b0d0a`
terminal, `#050705` page), stripped and PNG-compressed with ImageMagick.

## How the images are produced

- **Effect frames** (`ravenwood-*.png`, `hero-screensaver.png`, `contact-sheet.png`)
  are built from the native binary's own render output: `target/ttfx-blood
  --seed 3 --frame-rate 60 --virtual-clock --parity-dump --canvas-width 100
  --canvas-height 26 --anchor-canvas c --anchor-text c
  --ignore-terminal-dimensions <effect>` run with the Ravenwood art on stdin.
  The 24-bit ANSI SGR cells of the chosen frame are laid out as monospace rows
  (JetBrains Mono; `█` is drawn as a CSS box so full blocks tile seamlessly) and
  photographed in headless Google Chrome. Colors are exactly the binary's
  truecolor output; only the surrounding card, labels and captions are styling
  added for docs. Frame numbers shown in each image are 1-based
  (`frame N / total`).
- **`hero-screensaver.png`** frames the `colorshift` frame in a CSS terminal
  window (title bar, command prompt with cursor, soft glow) to illustrate the
  full-screen `ttfx screensaver` look.
- **`html-player.png`** is a literal browser capture: the art is recorded with
  `ttfx record -i ravenwood.txt --max-frames 120 -o ravenwood.ttfx middleout`,
  exported with `ttfx export ravenwood.ttfx -o ravenwood-player.html --title
  "Ravenwood"`, and the unmodified HTML file is screenshotted with headless
  Chrome at `--window-size=1280,680 --virtual-time-budget=1600` (the virtual
  clock lets the 60 fps autoplay advance to frame 101 of 120, so the Pause
  button and a fully drawn logo are visible).
- **`contact-sheet.png`** renders the six effect frames at 2× device scale and
  downsamples to 2000 × 1040 with Lanczos for crisp small text.

## Reproduce

```sh
# rebuild everything into docs/screenshots/ (deterministic, byte-identical)
./docs/screenshots/capture.sh

# rebuild selected targets
./docs/screenshots/capture.sh hero player sheet ravenwood-waves
```

Requirements: prebuilt `target/ttfx-blood`, `python3` (stdlib only),
`google-chrome` (headless), ImageMagick 7 (`magick`) and the JetBrains Mono
font. Overrides: `TTFX_BIN`, `RAVENWOOD_ASCII`, `TTFX_SHOTS_OUT`,
`TTFX_SHOTS_SCRATCH`, `CHROME`.

Manual equivalents for the key commands:

```sh
ART=/mnt/development/ravenwood/public/ascii/ravenwood.txt
B=target/ttfx-blood

# frame stream used for the stills (parity-dump = length-prefixed ANSI frames)
$B --seed 3 --frame-rate 60 --virtual-clock --parity-dump \
   --canvas-width 100 --canvas-height 26 --anchor-canvas c --anchor-text c \
   --ignore-terminal-dimensions waves < "$ART"

# HTML player recording + export (then screenshot the HTML in Chrome)
$B record -i "$ART" --max-frames 120 -o ravenwood.ttfx middleout
$B export ravenwood.ttfx -o ravenwood-player.html --title "Ravenwood"
google-chrome --headless=new --disable-gpu --no-sandbox --hide-scrollbars \
  --window-size=1280,680 --virtual-time-budget=1600 \
  --screenshot=docs/screenshots/html-player.png file://$PWD/ravenwood-player.html
```

## Notes

- Rebuilding with `capture.sh` reproduces all ten PNGs byte-for-byte.
- The HTML player's own font stack resolves to Noto Sans Mono on this machine;
  the standalone stills use JetBrains Mono.
- `ttfx screensaver` needs a real terminal; `hero-screensaver.png` is a styled
  terminal-window composition around real `ttfx` frame output, not a desktop
  window-manager screen grab (no GUI terminal is installed in this environment).
