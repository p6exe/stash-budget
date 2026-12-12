# Color scheme

Stash follows the phone's appearance setting. In light mode the accent is rose on a cream background; in dark mode the accent is purple on a near-black background. Phase 9 of docs/PLAN.md adds user-chosen palettes; extend this file with a palette sub-feature then.

## Sub-features

- `scheme-light` shows the light palette when the phone is in light mode.
- `scheme-dark` shows the dark palette when the phone is in dark mode.

## How to get to it (user POV)

- Change iPhone Settings → Display & Brightness → Light / Dark, then open Stash.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README.

- **Light and dark.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/color-scheme.mjs`. For each scheme the journey switches the emulated phone setting, reloads, and reads the colors the user sees.
- **Light result.** The heading color is `rgb(214, 69, 122)` and the page background is `rgb(248, 245, 242)`.
- **Dark result.** The heading color is `rgb(176, 102, 217)` and the page background is `rgb(21, 17, 16)`.
- **Proof.** `01-light.png` and `02-dark.png` show both palettes; `steps.log` records the measured colors.

## Gotchas

- The expected colors are hard-coded in the journey. When the palette changes on purpose, update the journey and this file together.
- `--color-scheme` on the command line does not matter for this journey; it sets each scheme itself.
