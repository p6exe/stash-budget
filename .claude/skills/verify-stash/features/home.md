# Home screen

Opening Stash shows the app's name, "stash", and the tagline "envelope budgeting, coming soon.", centered and fitting a phone screen. This is a placeholder until Phase 1 of docs/PLAN.md replaces it with the envelopes screen; update this file then.

## Sub-features

- `home-open` opens the app at its root URL.
- `home-identity` shows the heading "stash" and the tab title "Stash".
- `home-fit` keeps the content inside an iPhone-width viewport.

## How to get to it (user POV)

- Open `https://p6exe.github.io/stash-budget/` in Safari (locally: the launched URL).
- Tap the Stash icon on the Home Screen after installing (see [Install & offline](./pwa-offline.md)).

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README.

- **Open the app.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/home.mjs`. The journey goes to the root URL and waits for the heading named `stash`.
- **Identity.** The journey checks the heading `stash` and the text `envelope budgeting, coming soon.` are visible and that the page title is `Stash`.
- **Fit.** The journey checks the heading's box sits within the viewport width.
- **Proof.** `home.aria.txt` lists the heading and the tagline; `01-home.png` shows them centered on a cream background.

## Gotchas

- The heading text is lowercase `stash`; the page title is capitalized `Stash`. Match each exactly.
- The app lives under `/stash-budget/`. Opening `http://localhost:4199/` without the base path shows nothing useful.
