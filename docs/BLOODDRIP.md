# `blooddrip` — an original blood-drip effect

`blooddrip` is a blood-ttfx original effect (not part of the 37-effect ttfx reference
matrix). It turns input text into a bleeding surface and lets viscous drops form, stretch,
pinch off, fall and settle.

## Research notes

Blood is not a simple water-like fluid. Literature on blood-drop formation and pinch-off
informs the behaviour modeled here:

- **Beading before release.** Blood's surface tension pulls the fluid into a rounded
  pendant bead before gravity can overcome the neck; proteins and cells give blood a
  shear-thinning, weakly viscoelastic character ([Formation of Blood Droplets: Influence of
  the Plasma Proteins](https://pmc.ncbi.nlm.nih.gov/articles/PMC6173494/)).
- **Thread stretching and pinch-off.** As a drop falls, the neck thins into an elongating
  thread; pinch-off is controlled by the balance of viscous/elastic stresses and surface
  tension rather than simply snapping instantly. Gravity initiates motion, then capillary
  forces drive neck collapse ([Pinch-off of a viscous suspension thread](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/pinchoff-of-a-viscous-suspension-thread/BCB46044F8601F3AA9629694FA542214);
  [Computational Analysis of Drop Formation and Detachment](https://www.flow3d.com/case-studies/computational-analysis-of-drop-formation-and-detachment/)).
- **Wet trail / darkening.** Fresh blood is bright arterial red; a thin trailing film and
  older droplets darken toward coagulated maroon. The effect uses the same progression for
  its text tint and thread colours.

The terminal simulation is intentionally stylized, not a CFD model: each selected source
character swells into a drop, accelerates under a simple gravity/max-speed rule, draws a
velocity-dependent trailing thread (`│`, `:`, `.`) that stays attached only while near its
source, then collapses into a short-lived bottom splat.

## Options

Options follow the effect name on the CLI:

```sh
printf 'Blood in the machine\n' | ttfx --canvas-height 14 --anchor-text n --seed 42 blooddrip \
  --blood-colors ff3347 c4001a 8b0012 4a0009 \
  --drip-chance 0.14 --drip-speed 0.55 --drip-length 6 \
  --drip-delay 18 --drop-symbol '●'
```

| Option | Default | Meaning |
| --- | --- | --- |
| `--blood-colors <COLOR...>` | `ff3347 c4001a 8b0012 4a0009` | Fresh-to-coagulated palette; used for the text ramp and drop/thread colours. Repeat the option to append colours. |
| `--drip-chance <0..1>` | `0.14` | Probability that an input character is a drip source. If `> 0` and no source was chosen on a tiny input, one source is guaranteed. |
| `--drip-speed <FLOAT>` | `0.55` | Maximum fall speed in canvas cells per frame (drops accelerate toward it). |
| `--drip-length <N>` | `6` | Maximum trailing thread length in cells. |
| `--drip-delay <N>` | `18` | Maximum random delay before a source begins to bead. |
| `--drop-symbol <SYMBOL>` | `●` | Single-scalar glyph for the bead/drop/splat. Thread glyphs are `│`, `:` and `.`. |

## Behaviour

1. **Bleed-in:** input characters start in pale bone and reveal into a directional
   arterial-to-coagulated gradient (a diagonal/vertical ramp over the input text).
2. **Seep/swell:** selected sources pulse as a bead at their original cell for a few frames.
3. **Fall:** the drop accelerates from a small initial velocity to `--drip-speed`, moving
   downward one row at a time. A tail grows with velocity and is clipped at the source, so
   the thread detaches once the drop falls farther than `--drip-length`.
4. **Splat:** at the canvas bottom the thread collapses, the drop holds briefly, darkens and
   disappears.
5. **Finish:** once every drop is gone and every character has revealed its blood tint, the
   effect returns the final text. `--seed` makes the sequence deterministic; `--no-color`,
   `--xterm-colors` and `--existing-color-handling always` are respected.

The canvas is normally sized to the input text, so give the drips room below the text with
`--canvas-height` (or `--canvas-height 0` for the full terminal) and `--anchor-text n`.
Without extra height, drips still bead/fall across the text rows and finish cleanly.

## Verification

`src/effects/blooddrip.blood` includes a unit test that builds a seeded multi-line input,
checks that drops appear, that the effect terminates, and that the text finishes revealed.
`tools/demo/smoke.sh` also checks the CLI path, drop glyph output, frame reporting and
invalid-option errors. Because this effect is original, it is not part of the ttfx reference
parity matrix.
