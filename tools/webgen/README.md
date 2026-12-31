# webgen data tools

Source data for the static ttfx web site lives in `web/site/data/`:

- `effects.json` — 39 effects (37 ttfx + `blooddrip` + `pulse`), each with a
  default run, 1–3 presets and curated CLI flag hints. Every `options` array is
  an ordered list of effect-parser tokens (after the effect name).
- `gallery.json` — featured Ravenwood (`waves`, 80×23) plus 15 showcase items
  drawn from the manifest effects.

## Validate

Static schema/text checks (stdlib only):

```sh
python3 tools/webgen/validate_manifest.py
```

Run every manifest default, preset and gallery item through the CLI
(`target/ttfx-blood`, 8 frames, virtual clock, temp HOME/TMPDIR):

```sh
python3 tools/webgen/validate_manifest.py --run
```

Options: `--effects PATH`, `--gallery PATH`, `--bin PATH`, `--max-frames N`,
`--timeout SECONDS`.

The validator enforces the 39 expected effect ids, unique preset/gallery names,
scale caps (`cols` 20–240, `rows` 8–120, `fps` 1–60, non-negative seeds), line
count/display width fit, and that `flags` covers every option flag used by the
default and presets.
