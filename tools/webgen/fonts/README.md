# Vendored banner fonts

These are the four vetted FIGlet fonts used by `src/formats/banner.blood` via the generated
glyph tables in `src/formats/banner_fonts.blood`. They are copied byte-for-byte from the
upstream repositories; the original `.flf` header comments are retained.

Regenerate the Blood tables from these files with:

```sh
python3 tools/webgen/gen_banner_fonts.py
```

(Use `--check` to verify `src/formats/banner_fonts.blood` is up to date without writing.)

## Fonts

| Style | File | Upstream | Source snapshot | License / attribution |
| --- | --- | --- | --- | --- |
| `block` | `ANSI Regular.flf` | [miguelmota/figlet-ansi-regular-font](https://github.com/miguelmota/figlet-ansi-regular-font) | `master` commit `82b41d0238967eb2d006f1591cfb8b63fff04e6f` (2017-09-16), path `ANSI Regular.flf` | MIT as declared in the repo README (`ANSI-Regular-README.md`); no separate LICENSE file exists upstream. The README describes it as the [ANSI Shadow](https://github.com/xero/figlet-fonts/blob/master/ANSI%20Shadow.flf) FIGlet font without the shadow. The `.flf` header records font author `?` and creation with patorjk's FIGFont editor. |
| `classic` | `standard.flf` | [cmatsuoka/figlet](https://github.com/cmatsuoka/figlet/tree/master/fonts) | `master` commit `202a0a8110650a943f1125f536b3bb455cf72ee1` (2020-05-12), path `fonts/standard.flf` | BSD-3-Clause (`FIGLET-LICENSE`): Copyright (C) 1991, 1993, 1994 Glenn Chappell and Ian Chai; 1996-2001 John Cowan; 2002 Christiaan Keet; 2011 Claudio Matsuoka. Font header: "Standard by Glenn Chappell & Ian Chai 3/93". |
| `compact` | `small.flf` | [cmatsuoka/figlet](https://github.com/cmatsuoka/figlet/tree/master/fonts) | same snapshot, path `fonts/small.flf` | BSD-3-Clause (`FIGLET-LICENSE`). Font header: "Small by Glenn Chappell 4/93 -- based on Standard", modified by Paul Burton (12/96). |
| `mini` | `mini.flf` | [cmatsuoka/figlet](https://github.com/cmatsuoka/figlet/tree/master/fonts) | same snapshot, path `fonts/mini.flf` | BSD-3-Clause (`FIGLET-LICENSE`). Font header: "Mini by Glenn Chappell 4/93", modified by Paul Burton (12/96). |

`ANSI-Regular-README.md` is the upstream repository README saved verbatim; it states the
license as MIT, without a separate copyright line. `FIGLET-LICENSE` is the upstream
`cmatsuoka/figlet` BSD-3-Clause license saved verbatim.

ANSI Shadow is **not** vendored. The generated tables contain only ASCII 32..126 glyphs for
the four styles above.

## Source file checksums (SHA-256)

- `ANSI Regular.flf`: `ccf4d22902dce7e2643e6dcb65c98e2eaa44d5b0a9f0b2bcde85897890e42b87`
- `standard.flf`: `42df7980ad15f73699b0272633882811e3b6b79699e67cd79f40893d2fe310c1`
- `small.flf`: `c275f3cf053af2eec87804fe60ad5cc865dbb25ea65d5cbbe09a27f332c714f0`
- `mini.flf`: `b5d0194157641407cb0d513f9fab2abf0c4b2c436f8c238a34d718b3911fa54b`
- `ANSI-Regular-README.md`: `2a0e2de188d923631a117c4b7c54cf2280e0cfde2497e7ab5b919daa1113344e`
- `FIGLET-LICENSE`: `f76ebead3d632cd27592ea2c2d5a1de42dd61dfbf021fb883bbd435f0c2a0431`

## Generator notes

`gen_banner_fonts.py` parses the `.flf` header (`flf2a` signature, height, comment lines),
skips the comment block, and reads the 95 ASCII glyphs (codes 32..126). For each glyph row it
strips trailing FIGlet endmarks (`@`/`@@`), replaces the hardblank with a space, converts
ANSI Regular's U+2001 EM QUAD filler cells to ASCII spaces, and trims trailing spaces while
preserving internal spacing. The emitted table stores fixed byte-width row slots plus
per-glyph scalar widths and top/bottom non-blank row indices; runtime rendering never parses
`.flf` files.
