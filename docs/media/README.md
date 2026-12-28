# Ravenwood × ttfx — launch promo media

18-second, 1080p60 title film for **Blood ttfx** (terminal text effects in pure Blood) built around
the **Ravenwood** ASCII raven and wordmark. Code-first, authored in Blood and rendered with
Bloodshot.

| File | What |
| --- | --- |
| `ravenwood-ttfx.mp4` | Final film — 18.0 s, 1920×1080, 60 fps, H.264 High + AAC-LC stereo |
| `poster-opening.png` | 1080p poster — opening: raven + wordmark resolved over a live wave (source frame 192) |
| `poster-mid.png` | 1080p poster — `COLORSHIFT` kinetic gradient title + palette swatches (source frame 720) |
| `poster-end.png` | 1080p poster — end card `ttfx. × RAVENWOOD` with command bar (source frame 1050) |

## Source

- Film: [`ravenwood_ttfx.blood`](ravenwood_ttfx.blood) — copy of `bloodshot/src/examples/flagship/ravenwood_ttfx.blood`; rebuild from the Bloodshot checkout.
  (`namespace bloodshot.ravenwood_ttfx`, short name `ravenwood_ttfx`).
- One new file only — no Bloodshot engine/core files were modified. No external images, fonts or
  audio clips are loaded: the ASCII art (`ravenwood.txt`, 80×23 cells, wordmark at column 50) is
  embedded, every frame is drawn from primitives, and the whole soundtrack is synthesized in
  `build_audio()` with `audio.Score` + `audio.sfx.Track` foley.

## Delivery specs

| | |
| --- | --- |
| Duration | 18.000 s (1080 frames @ 60 fps) |
| Picture | 1920×1080, yuv420p, BT.709 limited range, H.264 High, CRF 14 x264 `slow` (`--preset print`), 11.6 Mbps |
| Canvas | 960×540 pt authored layout at 2× backing scale, deep (16-bit float) compositing, 4× Hann shutter at 180°, `CinemaGrade` bloom + halation + vignette + fine grain |
| Audio | AAC-LC 256 kbps-class, 48 kHz stereo, 254 kbps; mastered in Blood from the synthesized 16-bit WAV |
| Loudness | −15.0 LUFS integrated, −1.3 dBTP master (decoded MP4 mix: −15.01 LUFS, −1.12 dBTP, 0 clipped samples, 0 clicks) |
| File size | 26,709,906 bytes (25.5 MiB), overall 11.87 Mbps |
| SHA-256 | `841130f3d740bedac082aa2a40353ec02bdb2d194261d57bce5d131f0a8fc6a0` |

### Palette (Ravenwood forest)

`#0b0d0a` / `#121710` deep olive/charcoal ground · `#1b221a` panels · `#e8d5b7` warm beige text ·
`#4ade80` emerald · `#2dd4bf` teal · `#64d8b0` mint · sparing `#fbbf24` amber and `#f86856` red.

## Film structure (120 BPM, beat = 0.5 s = 30 frames)

| Time | Beat | Scene | Picture | Sound |
| --- | --- | --- | --- | --- |
| 0.0–4.0 s | 0–8 | **01 // RAVENWOOD** | `$ ttfx play ravenwood.ttfx --loop` types; 80×23 ciphertext wall decrypts on an ordered diagonal scan into the raven (emerald→teal) and `RAVENWOOD` wordmark (beige); settled art rides a live sine wave | Boot pulse, 14 rising cascade ticks, sub riser, impact + chime on reveal (2.5 s) |
| 4.0–7.0 s | 8–14 | **02 // WAVES** | `WAVES` slams in; terminal pane plays `ravenwood.txt` with rows drifting on a wave; typed `ttfx waves --wave-count 2`, parameter chips, caption | Whoosh + impact + lock, wave-swell whooshes, riser into cut |
| 7.0–10.0 s | 14–20 | **03 // DECRYPT** | `DECRYPT.` title; decode monitor resolves `RAVENWOOD` one cell at a time with a moving scan bar, live hex stream, progress bar; three ciphertext lines decode in cascade | Impact, 12 decode ticks, verify chime + lock at 9.0 s |
| 10.0–13.0 s | 20–26 | **04 // COLORSHIFT** | Per-letter `COLORSHIFT` cycles the five-stop palette while bobbing; five HEX swatch cards pop in; live cycling 20-segment ramp | Impact, 10-step zipper ticks, 5 swatch taps, riser |
| 13.0–14.5 s | 26–29 | **05 // .TTFX CARTRIDGE** | `.TTFX` lockup, chips (`zlib + crc-32c`), typed `ttfx record -i ravenwood.txt -o ravenwood.ttfx`; cartridge panel with animated 32-bar waveform, playhead sweep, LOOP / REPEAT / HOLD flags | Impact, key ticks, scan whoosh, lock chime |
| 14.5–16.0 s | 29–32 | **06 // RECORD · PLAY · ANYWHERE** | `RECORD ONCE.` (14.5 s) and `PLAY ANYWHERE.` (15.0 s) hammer in; four mode tiles cascade: RECORD, PLAY, SCREENSAVER, EXPORT | Double impact + locks, 4 tile ticks, riser into end card |
| 16.0–18.0 s | 32–36 | **07 // RAVENWOOD.TTFX** | End card: animated ASCII raven + wordmark, `ttfx.` + `× RAVENWOOD`, tagline `record · play · screensaver · export`, typed `$ ttfx play ravenwood.ttfx --loop`, credits; hold, then 0.38 s fade to black | Big impact + hero lock + chime, command key ticks, final shimmer (17.05 s), tail fade |

Hard cuts are declared in `Scene.cuts` (4.0, 7.0, 10.0, 13.0, 14.5, 16.0 s). Reading holds are
declared in `Scene.holds` (4.3–7.0, 9.0–10.0, 15.2–16.0, 16.5–17.65 s) and passed to `qa --hold`.

Per-section loudness (decoded mix): open −16.6 LUFS, waves −15.1, decrypt −14.9, colorshift −15.0,
cartridge −14.2, modes −14.3, end card −15.7; no clicks, no clipping; SOF/EOF edges silent.

## Rebuild from scratch

Run from the Bloodshot checkout. On this Linux box the pre-provisioned toolchain env is loaded
first (or run `./scripts/bloodshot setup` once on a fresh checkout):

```sh
cd /mnt/development/bloodshot
source /tmp/opencode/bs-env.sh        # BLOOD_CC, WGPU_HOME, CPATH, LD_LIBRARY_PATH, ffmpeg

# 1. CPU verifier: layout, motion, contrast, blur, audio gate (CLEAN = 0 findings)
./scripts/bloodshot verify ravenwood_ttfx

# 2. Full 1080p60 render with Bloodshot's `print` preset (H.264 CRF 14, x264 slow, ffmpeg sink)
./scripts/bloodshot render ravenwood_ttfx target/ravenwood-ttfx.mp4 --preset print --backend ffmpeg

# 3. Poster stills at 1080p (video shutter, exact film look)
./target/ravenwood_ttfx --stills target/rw_posters --at f192,f720,f1050 --json
#    f192 -> poster-opening.png   f720 -> poster-mid.png   f1050 -> poster-end.png

# 4. Mixdown for audio analysis (48 kHz stereo 16-bit WAV, no GPU host)
./target/ravenwood_ttfx --audio-out target/ravenwood_ttfx.wav

# 5. Copy deliverables
mkdir -p ../blood-ttfx/docs/media
cp target/ravenwood-ttfx.mp4 ../blood-ttfx/docs/media/ravenwood-ttfx.mp4
cp target/rw_posters/f192.png  ../blood-ttfx/docs/media/poster-opening.png
cp target/rw_posters/f720.png  ../blood-ttfx/docs/media/poster-mid.png
cp target/rw_posters/f1050.png ../blood-ttfx/docs/media/poster-end.png
```

Render cost on the 12-core Linux CPU (software WGPU): ~150 s at ~7.2 fps for 1080 frames; stills
~0.2 s each; `verify` ~0.3 s.

## QA record (final cut)

**Verifier — `./scripts/bloodshot verify ravenwood_ttfx`**

```
CLEAN (1080 frames, 0 findings, 295 ms)
```

0 motion / pad / dropped / clip / contrast / text-jitter / strobe / ghost / audio findings.

**Master WAV — `./scripts/bloodshot qa --audio target/ravenwood_ttfx.wav --json`**

`passed: true` · −15.0 LUFS · true peak −1.3 dBTP · 0 clipped · 0 clicks · DC 0.0007 ·
stereo correlation 0.81 · sub/side −61 dB · SOF/EOF chop checks pass · HF floor clean.

**Decoded film — `ffmpeg` frames + AAC mix → `./scripts/bloodshot qa`**

```sh
rm -rf target/rw-qa && mkdir -p target/rw-qa
ffmpeg -v error -xerror -nostdin -i target/ravenwood-ttfx.mp4 -map 0:v:0 \
  -fps_mode passthrough -start_number 0 'target/rw-qa/%06d.png'
ffmpeg -v error -xerror -nostdin -i target/ravenwood-ttfx.mp4 -map 0:a:0 \
  -c:a pcm_s16le target/rw-qa/mix.wav
./scripts/bloodshot qa --frames target/rw-qa --fps 60 --audio target/rw-qa/mix.wav \
  --strict-small-patch --flicker \
  --hold 4.3..7.0 --hold 9.0..10.0 --hold 15.2..16.0 --hold 16.5..17.65 \
  --cues '2.5,4.0,7.0,9.0,10.0,13.0,14.5,15.0,16.0' --json
```

Result: **`passed: true`**, 1080 picture frames scanned at 1920×1080 / 60 fps.

| Check | Result |
| --- | --- |
| Flash safety (general + saturated red, small patches strict) | 0 violations, 0 warnings; peak 3 general flashes/s (cut boundaries), 0 red |
| Black head / tail, low-luma spans, frozen spans (outside declared holds) | 0 / 0 / 0 / 0, 0 warnings |
| Decoded audio | passed: −15.01 LUFS, −1.12 dBTP, 0 clicks, SOF/EOF clean, HF floor clean |
| A/V cues (luma step vs audio onset) | 4.0 s +26 ms · 7.0 s +1 ms · 9.0 s +26 ms · 10.0 s +1 ms · 13.0 s +1 ms · 14.5 s +43 ms · 15.0 s −16 ms · 16.0 s +1 ms (the 2.5 s music impact is exact; the visual luma lift begins ~134 ms early as the reveal completes and the wave starts) |
| `ffprobe` | 1080 video frames, 60/1 fps, 18.000 s, 1920×1080 h264 High yuv420p bt709 tv; AAC LC 48 kHz stereo, 18.000 s |

## Notes / limitations

- **Watched vs measured:** stills were inspected at every beat, plus 640×360 / 800×450 contact
  sheets decoded from the final MP4, a decoded-frame sweep of the opening decrypt and the DECRYPT
  act, and the audio spectrogram/waveform. The soundtrack was checked by measurement and
  spectrogram (dense percussive score with clear impacts on every cut, sub bass, FM plucks and
  foley ticks); it was not auditioned by ear in this environment.
- **Decorative motion in holds:** holds keep subtle life (art rows drift on the wave, blinking
  carets, grain) while the type and panels hold for reading; the hold ranges are declared in
  `Scene.holds` so `qa` does not misread them as frozen frames.
- **Determinism:** poster stills are byte-identical across runs with the final binary. Two runs of
  the audio bounce differ by at most 2 LSB (about −84 dBFS) in ~27% of samples; loudness, peak,
  and every QA check are identical.
- **Bloodshot helper tooling:** `./scripts/bloodshot frames|sheet` failed to build in this
  container (ImageMagick `MagickWand.h` is not installed), so contact sheets were assembled with
  system `ffmpeg`; the film, `verify`, `render`, `qa`, and stills commands all ran natively.
- **Effects shown:** WAVES, DECRYPT and COLORSHIFT are the three ttfx effects featured; the
  cartridge / screensaver / HTML-export modes are represented by their CLI commands and the four
  mode tiles, matching the state documented in the blood-ttfx README.
