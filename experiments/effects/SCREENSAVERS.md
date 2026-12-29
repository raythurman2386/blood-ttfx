# `pipes` and `aquarium` — classic screensaver homages

Both effects were early blood-ttfx prototypes (now parked under `experiments/effects/`
and no longer registered in the CLI or built by the package) and are built to stay cheap: preallocated added characters, cached interned
visual ids, fixed-size grid/state arrays and no per-frame allocation in the simulation loop.

## Research notes

### Microsoft 3D Pipes

- 3D Pipes shipped with Windows NT 3.5/Windows 95, growing from an earlier OpenGL demo
  contest at Microsoft. It draws interconnected colored pipes over a black field; the
  original preview seeded 4–6 pipes before the screen saver filled in more
  ([The Register](https://www.theregister.com/on-prem/2024/06/13/the-origin-of-iconic-windows-screensaver-3d-pipes/375287),
  [Microsoft Wiki](https://microsoft.fandom.com/wiki/3D_Pipes)).
- Joint modes included **elbow**, **tee**, **cross** and **mixed**. In mixed mode the
  original had a famous 1/1000 chance that a joint was a teapot, documented by Raymond
  Chen ([The Old New Thing](https://devblogs.microsoft.com/oldnewthing/20241224-00/?p=110675/)).
- Terminal translation: box-drawing pipes grow cell by cell on a grid, turn into
  elbows/tees/crosses, connect into existing runs, and respect a joint-degree cap. `mixed`
  mode keeps a 1/1000 teapot easter egg rendered as `♨` in gold. The input text sits on a
  layer above the pipe network.

### Microsoft / SereneScreen Aquarium

- The Windows aquarium line began with simple moving fish bitmaps using `(` / `)` to
  suggest water and `o` for bubbles, inspired by a dentist's-office aquarium; Jim Sachs's
  SereneScreen Marine Aquarium later became the iconic Windows Plus! / Vista-era
  screensaver ([PC Gamer](https://www.pcgamer.com/hardware/the-iconic-windows-fish-screensaver-was-inspired-by-a-dentists-office-which-makes-a-lot-of-sense-when-you-think-about-it/),
  [Slashdot](https://hardware.slashdot.org/story/25/02/01/0129243/the-25-year-success-story-of-serenescreen)).
- Terminal translation: colored fish sprites (`<o>`, `<(@)>`, `<((@))>` and their
  left-facing reverses) glide across rows with sinusoidal bobbing, bubbles (`o`, `O`, `.`,
  `°`) rise and wobble, kelp sways from the bottom, a sparse deep-to-light blue dot field
  suggests water, and the input text stays readable on the top layer. The effect runs for
  a finite `--duration`; use `ttfx screensaver` to loop it like the original.

## `pipes`

```sh
printf 'ttfx\n' | ttfx --canvas-width 0 --canvas-height 0 --anchor-text n --seed 42 pipes \
  --pipe-colors e74c3c 2ecc71 3498db f1c40f 9b59b6 1abc9c e67e22 ecf0f1 \
  --pipe-count 8 --joint-mode mixed --growth-rate 1 --turn-chance 0.14 --teapot-chance 0.001
```

| Option | Default | Meaning |
| --- | --- | --- |
| `--pipe-colors <COLOR...>` | 8 classic pipe colors | Palette; each seeded pipe picks one. Repeat to append. |
| `--pipe-count <N>` | `8` | Number of seeded pipes (capped to canvas cells). |
| `--joint-mode elbow\|tee\|cross\|mixed` | `mixed` | Maximum joint degree (2/3/4); `mixed` allows crosses and rolls the 1/1000 teapot. |
| `--growth-rate <N>` | `1` | Cells each active pipe advances per frame. |
| `--turn-chance <0..1>` | `0.14` | Chance per step to prefer a 90° elbow over straight growth. |
| `--teapot-chance <0..1>` | `0.001` | Teapot odds when a new pipe connects into an existing joint in `mixed` mode. |

Each frame every active pipe takes one step, updating only the cells it touches. When a
pipe hits a wall it turns or stops; when it reaches another pipe within the joint-degree
limit it forms a junction and terminates. The effect ends once all pipes stop.

## `aquarium`

```sh
printf 'reef\n' | ttfx --canvas-width 0 --canvas-height 0 --anchor-text n --seed 7 aquarium \
  --duration 240 --fish-count 8 --bubble-count 20 --plant-count 6
```

| Option | Default | Meaning |
| --- | --- | --- |
| `--water-colors <COLOR...>` | deep-to-light blue ramp | Colors for the sparse static caustic dots. |
| `--fish-colors <COLOR...>` | 8 bright fish colors | Fish palette; repeat to append. |
| `--plant-colors <COLOR...>` | 4 green/teal colors | Kelp palette; repeat to append. |
| `--fish-count <N>` | `8` | Number of fish sprites (3, 5 or 7 cells long). |
| `--fish-speed <FLOAT>` | `0.35` | Base horizontal swim speed (cells/frame); each fish varies ±35%. |
| `--bubble-count <N>` | `20` | Rising bubbles. |
| `--bubble-speed <FLOAT>` | `0.28` | Base bubble rise speed. |
| `--plant-count <N>` | `6` | Swaying kelp stalks at the bottom. |
| `--duration <N>` | `240` | Frames before the effect ends (4 seconds at 60 fps). |

The fish wrap from one side to the other and pick a new row; bubbles reset at the bottom
when they leave the top; kelp height is capped at 8 rows. Deterministic from `--seed`.

## Verification

the parked `experiments/effects/pipes/effect.blood` and `experiments/effects/aquarium/effect.blood` each include a deterministic
unit test; `tools/demo/smoke.sh` exercises CLI output, frame reporting and invalid-option
errors. Neither effect is in the ttfx reference parity matrix.
