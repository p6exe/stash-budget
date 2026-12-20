# Appearance

The settings sheet (⋯) has three sections. **appearance**: "light or dark" (match phone, light, dark), a palette for light and one for dark (rose, grape, mint, ocean, sunset, mono or custom, each a swatch with its name), and a preview of a tile and a button in both chosen sides at once. Light or dark wins over the phone's setting, status bar color included; match phone follows the phone live. Custom shows a color picker for that side's accent; a color too faint to read is made darker (light) or lighter (dark), as little as needed, and the sheet says "made a little darker so it stays readable: #919100". Every change re-themes the whole app at once, another open tab follows, and the choice is kept on this device across reloads, restarts and offline, with the right colors from the very first paint. **budget**: currency (a list such as "US dollar (USD)", which changes the symbol only: "amounts stay the same, they are not converted."), week starts on sunday or monday (the calendar follows at once), and the rollover switch. **envelopes**: "arrange envelopes", which opens the arrange sheet. A last line says reminders, backup and restore, and install help come later.

## Sub-features

- `appearance-mode` match phone, light or dark, with light and dark winning over the phone's setting and match phone following a live switch.
- `appearance-presets` each of the six presets on each side: logo, +, + glyph, tab pill, background and theme-color.
- `appearance-custom` a custom accent per side; one that fails contrast is moved and the sheet names the color used; one that passes is used as picked and nothing is said.
- `appearance-preview` both sides drawn side by side, updating while the picker moves.
- `appearance-kept` a reload, a full browser restart and offline keep the choice; another tab follows; the first paint already has it.
- `settings-currency` the symbol changes everywhere and no amount is re-valued.
- `settings-week-start` the calendar's first column.
- `settings-arrange` arrange envelopes from settings, and back.

## How to get to it (user POV)

- The ⋯ button (`settings`) in the header, from either tab. Inside: radio groups `light or dark`, `light palette`, `dark palette`, `week starts on`; color pickers `light accent` and `dark accent` once custom is chosen; images `light preview` and `dark preview`; select `currency`; button `arrange envelopes`.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README, on a preview instance (the journey sets `meta.mode = 'preview'`, because it goes offline and checks the service worker serves the page).
- The journey makes groceries ($300 target), adds $500 and stuffs $100, with the clock on Dec 20, 2026.

- **Run.** `npm run verify -s -- run .claude/skills/verify-stash/journeys/appearance.mjs`, then again with `--color-scheme dark` (that only changes the first check, of the default, and the scheme of the last screenshots). Expected colors are read from `src/theme/palette.ts`.
- **Mode.** With the phone dark, `light` gives rose light and the light theme-color; with the phone light, `dark` gives grape dark. `match phone` follows `page.emulateMedia` both ways without a reload.
- **Presets.** Each preset chosen for both sides, then the phone switched light and dark: logo and + in accent, + glyph in onAccent, the envelopes pill in accentSoft, page background and the applicable `theme-color` meta in bg. Screenshots `preset-<id>-<scheme>.png` show the home screen for all twelve.
- **Custom.** `light accent` filled with `#ffff00`: the app uses `#919100` and the hint reads `made a little darker so it stays readable: #919100`. `#2364c8` is used as picked and the hint is empty. `dark accent` `#0000ff` becomes `#5252ff`, "lighter", and the `dark preview` shows it on the dark background while the app is light.
- **Kept.** A second page follows a palette change with no reload. A reload keeps it and the sheet shows it chosen. Offline, a change and a reload keep it. A new context with the stored data, the service worker blocked and the app's script aborted paints mint dark over a light phone with `#root` still empty: that is the first paint. A persistent profile is closed and launched again and keeps sunset light.
- **Currency and week start.** The calendar header reads `sumotuwethfrsa` and Sunday the 6th starts its row. Choosing `euro (EUR)` and `monday` changes the header behind the sheet at once to `motuwethfrsasu`; ready to stuff reads `€400.00`, groceries still holds `€100.00`, and the edit form shows `€ 300.00`. Both are kept after a reload.
- **Arrange and narrow.** `arrange envelopes` opens dialog `arrange envelopes`; back returns to settings scrolled where it was. At 320px nothing scrolls sideways and "match phone" stays on one line.
- **Proof.** `settings.aria.txt`, `mode-*.png`, `preset-*.png`, `custom-nudged.png`, `custom-previews.png`, `offline-mint-dark.png`, `budget-settings.png`, `calendar-monday.png`, `narrow-*.png`, and every measured color in `steps.log`.

## Gotchas

- Colors are read with `until`: the tab pill and the switch fade between colors, so a single read can land mid-transition.
- WebKit on a desktop draws `<input type="color">` as a text field; `locator.fill('#rrggbb')` sets it. An iPhone shows its color well instead, which only a phone can show.
- Appearance is in `localStorage` key `stash.appearance`, not IndexedDB. A fresh context starts at the default; carry it with `context.storageState()` or a persistent profile.
- The first-paint check must block the service worker, or the page and script come from its cache and the route never sees them.
- A tap focuses nothing in WebKit, so coming back from arrange envelopes lands on the sheet, not on the button.
- Whether iOS recolors the status bar from the theme-color meta is a manual iPhone check.
