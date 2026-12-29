# Parked experimental effects

This directory holds unfinished prototypes that are **not** part of the active `ttfx`
package, workspace, CLI, tests, or screensaver playlist.

## `pipes/` and `aquarium/`

These two screensaver-inspired experiments (`pipes` and `aquarium`) were moved out of
`src/effects/` and `host/src/parsers/` after early visual prototypes were judged not good
enough for the main effect set. Their original Blood source plus CLI parsers are preserved
here for a future redesign:

- `pipes/effect.blood`, `pipes/parser.blood`
- `aquarium/effect.blood`, `aquarium/parser.blood`
- Research notes and old option tables: [`SCREENSAVERS.md`](SCREENSAVERS.md)

To revive one, move the effect back under `src/effects/`, its parser under
`host/src/parsers/`, wire it into `host/src/main.blood` (help, unknown-effect list,
random-effect list, dispatch), add smoke coverage, and run the full verification suite.
These files are intentionally outside `package.blood`'s `src: "src"` root and `host`'s
`src: "src"` root, so they are neither compiled nor packaged.
