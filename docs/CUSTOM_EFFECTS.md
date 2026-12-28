# Custom effects

Blood 0.0.25 has no trait objects, so effects are statically dispatched through the
`ttfx.Effect` trait:

```blood
pub trait Effect {
    fn dispatch_callback(mut h: Self, mut ctx: EngineCtx, id: u32, cb: EffectCallback) {}
    fn build(mut e: Self, mut ctx: EngineCtx) -> Option<EngineError>;
    fn next_frame(mut e: Self, mut ctx: EngineCtx) -> Option<str>;
}
```

- `dispatch_callback` is optional; implement it only if your effect registers
  `EventAction.Callback` actions.
- `build` runs once and should set up scenes/paths/visibility/active characters.
- `next_frame` returns a rendered frame or `.None` when complete. Effects usually call
  `EngineCtx.update<Self>(mut ctx, mut e)` and then `.Some(ctx.frame())`.
- `EngineCtx` exposes the engine primitives: `get_characters`, `get_characters_grouped`,
  `arena` (characters), `canvas`, `rng`, `active_*`, `register_event`, `activate_scene`,
  `activate_path`, `add_character`, `set_character_visibility`, `frame`, etc.
- Everything in the core package is pure (`caps: []`): no I/O or clock access. Use
  `ctx.rng` for randomness; `ctx.clock_time` is the engine's virtual/real time.

## Original custom effect: `blooddrip`

`src/effects/blooddrip.blood` is a fuller original effect built on the same public
primitives: it simulates viscous blood beads, trailing threads, gravity and splats over
the input text. Its CLI parser lives in `host/src/parsers/blooddrip.blood`. See
[BLOODDRIP.md](BLOODDRIP.md) for the research notes, options and design.

## Other original effects

- `blooddrip` — viscous blood-drop simulation ([BLOODDRIP.md](BLOODDRIP.md)).
- `pipes` — terminal 3D Pipes screensaver homage with elbow/tee/cross joints and a
  mixed-mode teapot easter egg.
- `aquarium` — terminal marine aquarium with fish, bubbles, swaying kelp and a
  subtle caustic backdrop.

See [SCREENSAVERS.md](SCREENSAVERS.md) for research notes, options and examples.

## Worked example: `pulse`

`src/effects/pulse.blood` defines `PulseConfig`, `Pulse`, implements `Effect`, and includes an
engine test. It colors every input character with one color for one frame.

To expose a custom effect on the CLI:

1. Put the effect in a core `.blood` file under `namespace ttfx` (like `src/effects/pulse.blood`).
2. Add a value parser and dispatch branch in `host/src/main.blood` (see `parse_pulse_args` and
   the `effect_name == "pulse"` branch):

   ```blood
   if effect_name == "pulse" {
       let cfg = match parse_pulse_args(cli.effect_args) { ... }
       let eff = ttfx.Pulse.new(cfg)
       return run_effect<ttfx.Pulse>(mut eff, mut ctx, flags)
   }
   ```

3. Add the name to the `--random-effect` list and the help text if desired.
4. Rebuild with `blood build ttfx_cli.main -o target/ttfx-blood`.

Because `run_effect<E: ttfx.Effect>` is generic, the compiler monomorphizes each effect and
there is no vtable overhead or dynamic registration. Rebuilds are incremental.

## A more ambitious effect

For effects built from the existing engine primitives, follow the pattern in
`src/effects/motion.blood`:

1. Compute final colors with `Gradient.new` / `build_coordinate_color_mapping`.
2. Create scenes with `Animation.new_scene`, add frames/gradients with `add_frame` /
   `apply_gradient`.
3. Set up paths with `Motion.new_path` + `Path.new_waypoint`, attach events with
   `EngineCtx.register_event`, activate with `activate_scene` / `activate_path`.
4. Mark characters with `active_insert` and let the engine tick them.
5. Drive the animation in `next_frame` with `EngineCtx.update`.

If you need runtime/third-party effects, `blood pkg add` a package that exposes an
`Effect` implementation or a service; Blood compiles it into your binary. Dynamic
`.so`/Python plugin loading is intentionally out of scope, matching ttfx.
