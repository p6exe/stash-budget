# Sheets

The + button opens the add sheet (see [Income](./income.md) and [Spending](./spending.md)) and the ⋯ settings button opens the settings sheet. Each is a full-screen sheet with a lowercase title and a close button. The page behind an open sheet cannot be used, so only one sheet is ever open. A sheet opened from a sheet takes its place and gets a back arrow: the arrow and Escape return to the one underneath, as it was, and ✕ closes both. Sheets never change the address or the history.

## Sub-features

- `sheet-add` + opens dialog "add income" with focus on the amount.
- `sheet-settings` the settings button opens dialog "settings" with appearance, budget and envelopes sections (see [Appearance](./appearance.md) and [Months](./months.md)).
- `sheet-dismiss` the close button and Escape close the sheet; a keyboard user's focus returns to the button that opened it.
- `sheet-single` while a sheet is open the page behind it does not respond, so a second sheet cannot open.
- `sheet-nested` edit on an envelope's sheet opens with a back arrow; the arrow and Escape come back to the same scroll position and focus; ✕ leaves both.
- `sheet-motion` a sheet rises from the page and slides away when it closes, a tab fades in and a new tile settles, each in 250ms or less. Nothing waits for any of it, and reduced motion turns it all off.
- `sheet-safe-area` the close button is a 44px target below the top inset.

## How to get to it (user POV)

- Tap the big + in the middle of the floating bar.
- Tap the round ⋯ button at the top right.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README.

- **Add sheet.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/sheets.mjs`. The journey focuses button `add` and presses Enter, then checks dialog `add income` covers the screen and focus is on its `amount` field.
- **Single sheet.** With the add sheet open the journey tries to click button `settings` for one second; the click must fail and exactly one `dialog[open]` must exist.
- **Close.** The journey clicks the sheet's button `close` and checks no dialog is open and focus is back on `add`.
- **Settings and Escape.** The journey opens button `settings` from the keyboard, checks dialog `settings` and its appearance heading, presses Escape, and checks it closed with focus back on `settings`. It then taps `settings` again to prove it reopens.
- **Motion.** The journey presses the sheet's close and looks at once: no dialog is open, and a copy of the sheet that is inert, hidden from VoiceOver and without ids slides away for 250ms at most while taps reach the page. Button `settings` opens again while it leaves. With reduced motion there is no copy.
- **A sheet from a sheet.** With an envelope made, the journey opens its sheet and presses `edit`: one `dialog[open]`, with buttons `back` and `close`. `back` and Escape each return to the envelope's sheet with focus on `edit` and the same scroll position; `close` leaves no dialog and focus on the tile.
- **Safe area.** With `--safe-top: 59px` simulated, the journey checks the close button starts below 59px and is at least 44×44.
- **URL and history.** At the end the hash is empty and `history.length` is unchanged.
- **Proof.** `add-sheet.aria.txt` shows dialog `add income` with heading and close button; `01-add-sheet.png`, `02-add-closed.png`, `03-settings-sheet.png` and `04-settings-simulated-insets.png` show each step.

## Gotchas

- A tap does not focus a button in WebKit (or on iOS), so there is nothing to return focus to after a tap. The focus-return checks use the keyboard path on purpose.
- The sheet takes focus itself on open, not its close button, so no focus ring shows after a tap. Tab moves to the close button.
- Clicks behind an open sheet hang until their timeout, because the page is inert. Pass a short `timeout` when probing them.
