# Ravenwood × ttfx — launch film (30 s, v2)

30-second, 1080p60 title film for **Blood ttfx** (terminal text effects in pure Blood), built around
the **Ravenwood** ASCII raven and wordmark. Code-first, authored in Blood and rendered with
Bloodshot. This is the **v2 rebuild** that replaces the 18 s cut.

| File | What |
| --- | --- |
| `ravenwood-ttfx.mp4` | Final film — 30.0 s, 1920×1080, 60 fps, H.264 High + AAC-LC stereo |
| `poster-opening.png` | 1080p poster — full-bleed ASCII raven + wordmark riding the first wave (source frame 312, 5.2 s) |
| `poster-mid.png` | 1080p poster — `COLORSHIFT` gradient title, palette swatches and a light wash (source frame 1240, 20.67 s) |
| `poster-end.png` | 1080p poster — end card `ttfx. × RAVENWOOD` with command bar and sparkles (source frame 1700, 28.33 s) |
| `ravenwood_ttfx.blood.txt` | Exact copy of the film source that produced this cut (kept as `.txt` here so the blood-ttfx package check ignores it; the canonical film is the `.blood` in Bloodshot) |

## Source

- Film: [`ravenwood_ttfx.blood.txt`](ravenwood_ttfx.blood.txt) — exact copy of
  `bloodshot/src/examples/flagship/ravenwood_ttfx.blood` (`namespace bloodshot.ravenwood_ttfx`,
  short name `ravenwood_ttfx`; rebuild from the Bloodshot checkout).
- One film file only — no Bloodshot engine/core files were modified. No external images, fonts or
  audio clips are loaded: the ASCII art (`ravenwood.txt`, 80×23 cells, wordmark at column 50) is
  embedded, every frame is drawn from primitives, and the whole soundtrack is synthesized in
  `build_audio()` with `audio.Score`, a bowed `bloodshot.Ensemble` pad and `audio.sfx.Track` foley.

## What changed from the 18 s cut (v1)

- **No browser chrome.** The persistent top bar and bottom progress rail are gone; each act has its
  own minimal corner label and a clean cinematic frame.
- **Full-bleed hero art, varied compositions.** Every act has a different staging: cold-open
  full-bleed raven reveal → full-bleed raven surfing a wave with gold/teal ribbons → wave-to-title
  slam → full-frame decode monitor (rain margins, scan bar, hex payload, cascade lines) → per-cell
  palette-ramp raven → giant gradient `COLORSHIFT` + swatches → `.TTFX` cartridge + mode plate →
  end card. No repeated "title next to panel" layout.
- **No dead air or abrupt resets.** The cold open starts on a dim aurora forest, types the command
  and floods the ciphertext wall inside 0.5 s; every cut lands on a beat with a matching
  whoosh/impact/riser; the reveal, title and end card compositions hold long enough to read;
  fade-in from deep shadow and a late accelerating fade-out close the film.
- **Cleaner transitions and fewer effects fighting each other.** Scrims and light washes are soft
  and subtle, the decode-resolution ghost raven drops to a faint backdrop, and the rain margins
  fade out at the reveal.
- **A real 30 s score.** 15 bars at 120 BPM in D minor with a defined arc: quiet pulse and pad
  open, drums and bass enter with the raven, full groove for WAVES/DECRYPT, a brighter lift for
  COLORSHIFT, punch for the cartridge/modes, and a warm resolved chord + chime for the end card.
  Bowed string pad chords (`Ensemble.bow` + hall) sit under the score; foley ticks, whooshes,
  locks and impacts are placed on the same beat grid. Section loudness rises and falls
  deliberately (below) instead of staying flat.
- **Copy updated** to `blood-ttfx 0.3` and `30.0 s`.

## Delivery specs

| | |
| --- | --- |
| Duration | 30.000 s (1800 frames @ 60 fps) |
| Picture | 1920×1080, yuv420p, BT.709 limited range, H.264 High, CRF 14 x264 `slow` (`--preset print`), 16.26 Mbps |
| Canvas | 960×540 pt authored layout at 2× backing scale, deep (16-bit float) compositing, 4× Hann shutter at 180°, `CinemaGrade` bloom + halation + vignette + fine grain |
| Audio | AAC-LC 48 kHz stereo, 255 kbps; mastered in Blood from the synthesized 16-bit WAV |
| Loudness | Master WAV: −15.02 LUFS integrated, −1.30 dBTP true peak. Decoded MP4 mix: −15.03 LUFS, −1.24 dBTP, 0 clipped samples, 0 clicks |
| File size | 61,977,982 bytes (59.1 MiB), overall 16.53 Mbps |
| SHA-256 | `3704e0d81926c34cdefb9eae777b7312f29d68ed09a96c6151df17ba44d3f545` |

### Palette (Ravenwood forest)

`#0b0d0a` / `#121710` deep olive/charcoal ground with drifting emerald/teal/gold aurora pools and
dust · `#e8d5b7` warm beige text · `#4ade80` emerald · `#2dd4bf` teal · `#64d8b0` mint ·
`#f8c86c` gold · sparing `#fbbf24` amber and `#f86856` red (REC dot and one title period only).

## Film structure (120 BPM, beat = 0.5 s = 30 frames, 60 beats, 15 bars)

| Time | Beats | Scene | Picture | Sound |
| --- | --- | --- | --- | --- |
| 0.0–5.5 s | 0–11 | **01 — RAVENWOOD** | Cold open from dim aurora; `$ ttfx play ravenwood.ttfx --loop` types; an 80×23 ciphertext wall floods in and decrypts on an ordered diagonal scan into the full-bleed raven (emerald→teal) + `RAVENWOOD` wordmark (beige); `TEXT BECOMES MOTION` lands at 4.0 s as the art starts to ripple and the camera pushes in | Soft air + key ticks, 16 decode ticks climbing, riser, impact + harmonic ping at 4.0 s, wave air into the drop |
| 5.5–11.0 s | 11–22 | **02 — WAVES** | Full-bleed art (18 pt) rides a big sine wave with gold/teal diamond ribbons; at 8.0 s giant gradient `WAVES` letters slam in letter-by-letter while the raven recedes behind a scrim; subline, typed `ttfx waves --wave-count 2`, chips and a triple sine underline | Drop impact + lock at 5.5 s; wave swells; 8.0 s impact, key ticks, riser into DECRYPT |
| 11.0–16.5 s | 22–33 | **03 — DECRYPT** | Full-frame decode monitor: `DECRYPT.` title, falling code-rain margins, giant mono `RAVENWOOD` flipping cipher glyphs cell-by-cell under a scan bar, progress bar, three columns of hex (random while decoding, then a fixed ASCII payload), three output lines decoding in cascade; at 14.5 s it resolves — heat flash, `RESOLVED // OK`, rain fades, ghost raven appears behind, caption | Impact + tick, 14 decode ticks panned left→right, line pings, riser + whoosh, big impact + chime + lock at 14.5 s |
| 16.5–21.5 s | 33–43 | **04 — COLORSHIFT** | 17.5 s of palette-ramp raven as every row is split into four gradient segments cycling the five stops while soft teal/gold light washes sweep over the art; at 18.0 s giant `COLORSHIFT` letters enter with a five-stop gradient and wave bob over the receded raven, followed by the subline, rule, five hex swatch cards, live gradient ramp and sweeping light washes | Impact + lock; colour whooshes; 18.0 s impact, 10-step letter zipper, 5 swatch taps, wash whooshes, riser into cartridge |
| 21.5–26.0 s | 43–52 | **05 — .TTFX CARTRIDGE → 06 — RECORD · PLAY · ANYWHERE** | Huge `.TTFX` lockup, chips, typed `ttfx record -i ravenwood.txt -o ravenwood.ttfx`, spec line; 432 pt-tall cartridge player with animated 28-bar waveform, sweeping playhead, ruler, REC dot, LOOP / REPEAT x1 / HOLD 2s chips, `READY`. At 23.5 s it cross-fades to `RECORD ONCE.` (23.5 s) and `PLAY ANYWHERE.` (24.0 s) with four mode tiles (RECORD, PLAY, SCREENSAVER, EXPORT) cascading in and the tagline row | Impact + lock, key ticks, scan whoosh, READY chime at 23.0 s; impacts + locks at 23.5 s and 24.0 s, 4 tile ticks, riser into end card |
| 26.0–30.0 s | 52–60 | **07 — RAVENWOOD.TTFX** | End card: live 80×23 raven + wordmark on the left, `ttfx.` + `× RAVENWOOD`, tagline `record · play · screensaver · export`, typed `$ ttfx play ravenwood.ttfx --loop`, credits `blood-ttfx 0.3 // ravenwood.ttfx` and `pure Blood · 1080p60 · bloodshot`; sparkles twinkle, a soft sheen sweeps the lockup at 27.15 s, hold, then late accelerating fade-out from 29.64 s | Big impact + hero lock + chime, key ticks, sheen whoosh, chimes at 27.2 s and 28.05 s, long tail fade |

Hard cuts are declared in `Scene.cuts`: 5.5, 11.0, 16.5, 21.5, 26.0 s (all on the 0.5 s beat
grid). Reading holds are declared in `Scene.holds` and passed to `qa --hold`: 3.95–5.48, 8.8–10.98,
14.6–16.48, 19.3–21.28, 22.45–23.42, 24.35–25.98, 26.5–29.65 s.

Per-section loudness of the master WAV: open −17.2 LUFS · waves −15.1 · decrypt −14.5 ·
colorshift −14.3 · cartridge −14.0 · modes −14.4 · end card −16.7; 0 clicks and no clipping in
every section.

## Rebuild from scratch

Run from the Bloodshot checkout. The standard Linux setup is `./scripts/bloodshot setup` once
(Clang 23 + C23, Fedora devel headers, wgpu-native v29.0.1.1 under `WGPU_HOME`). In this container
the provisioned `/tmp` toolchain was cleared between sessions, so a matching local toolchain was
rebuilt under `~/.cache/bs-toolchain` and is loaded with:

```sh
cd /mnt/development/bloodshot
source ~/.cache/bs-toolchain/bs-env.sh   # BLOOD_CC wrapper (clang 23), WGPU_HOME, CPATH, LIBRARY_PATH, LD_LIBRARY_PATH, ffmpeg PATH

# 1. CPU verifier: layout, motion, contrast, blur, audio gate (CLEAN = 0 findings)
./scripts/bloodshot verify ravenwood_ttfx

# 2. Full 1080p60 render with Bloodshot's `print` preset (H.264 CRF 14, x264 slow, ffmpeg sink)
./scripts/bloodshot render ravenwood_ttfx target/ravenwood-ttfx.mp4 --preset print --backend ffmpeg

# 3. Poster stills at 1080p (video shutter, exact film look)
./target/ravenwood_ttfx --stills target/rw_posters --at f312,f1240,f1700 --json
#    f312  -> poster-opening.png   f1240 -> poster-mid.png   f1700 -> poster-end.png

# 4. Mixdown for audio analysis (48 kHz stereo 16-bit WAV, no GPU host)
./target/ravenwood_ttfx --audio-out target/ravenwood_ttfx.wav

# 5. Copy deliverables
mkdir -p ../blood-ttfx/docs/media
cp target/ravenwood-ttfx.mp4 ../blood-ttfx/docs/media/ravenwood-ttfx.mp4
cp target/rw_posters/f312.png  ../blood-ttfx/docs/media/poster-opening.png
cp target/rw_posters/f1240.png ../blood-ttfx/docs/media/poster-mid.png
cp target/rw_posters/f1700.png ../blood-ttfx/docs/media/poster-end.png
cp src/examples/flagship/ravenwood_ttfx.blood ../blood-ttfx/docs/media/ravenwood_ttfx.blood.txt
```

Render cost on the 12-core Linux CPU (software WGPU): ~264 s at ~6.8 fps for 1800 frames; stills
~0.2 s each; `verify` ~0.7 s; `lint` clean for the film.

## QA record (final v2 cut)

**Verifier — `./scripts/bloodshot verify ravenwood_ttfx`**

```
CLEAN (1800 frames, 0 findings)
```

0 motion / pad / dropped / clip / contrast / text-jitter / strobe / ghost / audio findings.
`./scripts/bloodshot lint` reports no warnings or advice for `ravenwood_ttfx`.

**Master WAV — `./scripts/bloodshot qa --audio target/ravenwood_ttfx.wav --json`**

`passed: true` · −15.02 LUFS · true peak −1.30 dBTP · LRA 2.49 LU · 0 clipped · 0 clicks ·
stereo correlation 0.78 · sub/side −52.2 dB · SOF/EOF chop checks pass · HF floor clean.

**Decoded film — `ffmpeg` all frames + AAC mix → `./scripts/bloodshot qa`**

```sh
rm -rf target/rw-qa && mkdir -p target/rw-qa
ffmpeg -v error -xerror -nostdin -i target/ravenwood-ttfx.mp4 -map 0:v:0 \
  -fps_mode passthrough -start_number 0 'target/rw-qa/%06d.png'
ffmpeg -v error -xerror -nostdin -i target/ravenwood-ttfx.mp4 -map 0:a:0 \
  -c:a pcm_s16le target/rw-qa/mix.wav
./scripts/bloodshot qa --frames target/rw-qa --fps 60 --audio target/rw-qa/mix.wav \
  --strict-small-patch --flicker \
  --hold 3.95..5.48 --hold 8.8..10.98 --hold 14.6..16.48 --hold 19.3..21.28 \
  --hold 22.45..23.42 --hold 24.35..25.98 --hold 26.5..29.65 \
  --cues '4.0,5.5,8.0,11.0,14.5,16.5,18.0,21.5,23.5,24.0,26.0' --json
```

Result: **`passed: true`**, 1800 picture frames scanned at 1920×1080 / 60 fps, **0 warnings**.

| Check | Result |
| --- | --- |
| Flash safety (general + saturated red, strict small patches) | 0 violations, 0 warnings; peak 3 general flashes/s at cut boundaries, 0 red flashes |
| Black head / tail, low-luma spans | 0 / 0 / 0 (no near-black dead frames; fade-in from 64 % shadow, late fade-out) |
| Frozen spans outside declared holds | 0 (warning_count 0) |
| Decoded audio | passed: −15.03 LUFS, −1.24 dBTP, 0 clipped, 0 clicks, SOF/EOF clean, HF floor clean |
| A/V cues (video luma step vs audio onset, ±150 ms window) | 5.5 s +1 ms · 11.0 s +1 ms · 14.5 s +1 ms · 16.5 s +1 ms · 21.5 s +1 ms · 26.0 s +1 ms · 24.0 s +9 ms · 8.0 s −33 ms · 18.0 s −32 ms · 4.0 s +68 ms (reveal flash peaks a few frames before the impact) · 23.5 s −133 ms (E2 line starts during the crossfade before the 23.5 s impact) |
| `ffprobe` | video: h264 High, 1920×1080, yuv420p, bt709 / tv, 60/1 fps, 1800 frames, 30.000 s, 16.26 Mbps; audio: AAC-LC 48 kHz stereo, 30.000 s, 255 kbps; container 61,977,982 bytes |

## Notes / limitations

- **Watched vs measured:** stills were inspected at every beat, plus encoded contact sheets at 1 s
  intervals, frame-by-frame sheets across every cut, the opening flood, the DECRYPT resolve and the
  end-card fade, and the audio spectrogram/waveform. The soundtrack was checked by measurement,
  section loudness and spectrogram (clear transient impacts on cuts, sustained bowed pad and sub,
  gradual build, smooth tail); it was not auditioned by ear in this environment.
- **Holds:** the listed ranges are intentional reading holds on settled compositions; subtle
  motion (aurora/dust, art waves, gradient cycling, playhead, sparkles) continues inside them. They
  are declared in `Scene.holds` and passed to `qa --hold`, so `qa` does not misread them as frozen
  frames. No other spans are exempt.
- **Determinism:** poster stills are byte-identical across runs. The audio bounce can differ by
  ≤2 LSB between runs (tiny dither/seed variation in the synth), with identical loudness and QA
  results.
- **Embedded easter egg:** after DECRYPT resolves, the three hex columns decode to
  `RAVENWOOD × TTFX / record ONCE / PLAY ANYWHERE / -- play ravenwood.ttfx --loop / // ttfx record ready`.
- **Toolchain note:** the container's `/tmp/opencode/bs-env.sh` from the previous session was wiped;
  this cut was built with an equivalent rebuilt toolchain at `~/.cache/bs-toolchain` (Clang 23.1.8,
  Fedora 45 devel sysroot, wgpu-native v29.0.1.1). `scripts/bloodshot` itself was not modified.
- **Bloodshot helper tooling:** `./scripts/bloodshot frames|sheet` cannot compile in this container
  (ImageMagick `MagickWand.h` is missing), so contact sheets were assembled with system `ffmpeg`;
  `verify`, `render`, `qa`, `lint` and `--stills` all ran natively.
