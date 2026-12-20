# Color scheme

Stash follows the phone's appearance setting, live and without a reload. In light mode it uses the rose palette (pink accent on cream); in dark mode the grape palette (purple accent on near-black). The status bar color follows the page background. These are the defaults, with light or dark set to "match phone"; choosing another mode or palette is covered by [Appearance](./appearance.md).

## Sub-features

- `scheme-light` shows the rose light palette when the phone is in light mode.
- `scheme-dark` shows the grape dark palette when the phone is in dark mode.
- `scheme-live` re-themes when the phone switches appearance while the app is open.
- `scheme-theme-color` gives the status bar the page background for the current appearance.
- `scheme-fonts` renders the logo in the Nunito display font.

## How to get to it (user POV)

- Change iPhone Settings → Display & Brightness → Light / Dark, with Stash open or closed.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README.

- **Light and dark.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/color-scheme.mjs`. For each scheme the journey switches the emulated phone setting, reloads, and reads the colors the user sees.
- **Light result.** Logo and + background `rgb(214, 69, 122)`, + glyph `rgb(255, 255, 255)`, active tab pill `rgb(249, 221, 230)`, page background `rgb(248, 245, 242)`, applicable `theme-color` `#f8f5f2`.
- **Dark result.** Logo and + background `rgb(176, 102, 217)`, + glyph `rgb(29, 26, 25)`, active tab pill `rgb(58, 37, 70)`, page background `rgb(21, 17, 16)`, applicable `theme-color` `#151110`.
- **Live switch.** The journey loads in light, flips the emulated setting to dark without reloading, and checks the background and + now use the dark values.
- **Fonts.** The journey waits for `document.fonts.ready` and checks a Nunito 900 face is `loaded`, `document.fonts.check('900 1em Nunito')` is true and the logo's font family starts with Nunito.
- **Proof.** `01-light.png` and `02-dark.png` show both palettes; `steps.log` records the measured colors and font state.

## Gotchas

- The expected colors are copied from `src/theme/palette.ts` into the journey. When the palette changes on purpose, update the journey and this file together.
- `--color-scheme` on the command line does not matter for this journey; it sets each scheme itself.
- The "applicable" theme-color is the `meta[name=theme-color]` whose `media` matches. Both metas are always in the page.
- Whether iOS standalone mode recolors the status bar from a media-qualified theme-color is a manual iPhone check; Playwright cannot show the status bar.
