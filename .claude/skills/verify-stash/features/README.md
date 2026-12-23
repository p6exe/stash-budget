# Stash verification map

This directory is the maintained source for verifying what a Stash user can see and do. Read this index before driving the app, then use the matching feature file as the recipe. Phases 1 to 12 of docs/PLAN.md are in. Add a feature file and a journey as each phase lands.

## Baseline preconditions

- `npm install` has run and Playwright's WebKit and Chromium are installed.
- An instance started by this harness: `npm run verify -s -- launch` (preview mode, `http://localhost:4199/stash-budget/`).
- `npm run verify -s -- doctor` prints `HEALTHY` and `"stale": false`.
- Every journey starts with empty storage (a fresh browser context). There is no login. Preview has no seed data; a dev instance loads the screenshots' budget from `/stash-budget/?seed` (arrangement only, see [storage](./storage.md)).
- Never drive an instance this harness did not start.

## Driving conventions

- Run journeys with `npm run verify -s -- run .claude/skills/verify-stash/journeys/<feature>.mjs`.
- Default to WebKit as an iPhone 15. Use `--browser chromium` only to compare, and say so.
- The page is the installed app (`navigator.standalone` is true), as on a Home Screen. A journey about the Safari tab sets `meta.installed = false` ([install help](./install.md)).
- Prefer ARIA roles and accessible names (`getByRole`, `getByLabel`), using the app's exact lowercase labels.
- Treat commands as literal; keep quoted names unchanged.
- After anything that saves, wait with `until`, never a fixed sleep. The money journeys share `scripts/app.mjs`, which adds envelopes, income, stuffings, expenses and moves, reads the card and tiles, and checks with `addsUp` that they total what came in less what was spent, all through the same UI a person uses.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final screen.
- UI proof is a screenshot plus an ARIA snapshot from the same run.
- Saved-data proof includes a reload that shows the value again.
- Name the feature ID, entry point and evidence folder with every claim.
- Report an unreachable path with the attempted command and the unmet precondition. Never report a skipped entry point as verified through a different one.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior, then exactly four H2 sections in this order:

1. `Sub-features`: short IDs, one line each.
2. `How to get to it (user POV)`: every user entry point.
3. `Driving it with verify-stash`: starts with `Preconditions:`, then labeled bullets pairing each user action with the exact command or journey step and the observable result.
4. `Gotchas`: traps that can waste or invalidate a run.

Keep implementation details out. Name only user paths, stable handles, required state, commands and observable proof.

## Features

- [App shell](./shell.md) covers opening the app: header, floating tab bar, empty state, targets, safe areas and focus.
- [First-time setup](./setup.md) covers "set up my budget" on an empty home: three steps, one save, leaving halfway, restoring instead, and another tab getting there first.
- [Envelopes](./envelopes.md) covers the home screen's groups and tiles, making and editing envelopes, arranging, archiving and bringing back, and bills turning overdue.
- [Income](./income.md) covers adding income today, in the past or scheduled, the keypad, what the budget card says, and undo.
- [Stuffing](./stuffing.md) covers the stuff sheet: typing amounts, quick fills, running short or over, stuffing from an envelope, undo and two tabs at once.
- [Spending](./spending.md) covers the + sheet's expense: tap counts, the envelope picker, overspending, switching kinds, scheduling, and spending from an envelope's sheet.
- [Moving](./moving.md) covers moves in every direction, covering an overspent envelope, what ready to stuff is made of, and ready below zero.
- [Transactions](./transactions.md) covers the lists on overview and in an envelope: editing, deleting and undoing every kind of entry, archived envelopes' entries, long lists and two tabs at once.
- [Calendar](./calendar.md) covers the month on overview: marks, other months, a day's panel, adding and editing on a day, paying bills, and the month's figures.
- [Savings](./savings.md) covers a goal's pace on its tile and sheet, fill to targets with savings, a goal date passing, and the celebration when a goal is reached.
- [Reminders](./reminders.md) covers the "needs you" card, making and editing reminders, pay and done with undo, the bills' alert setting, add to calendar, and the app icon count.
- [Months](./months.md) covers the 1st of the month: what carries over, paying and skipping bills, the rollover switch, midnight with the app open, and months away.
- [Tabs](./tabs.md) covers switching between envelopes and overview, reload and history behavior.
- [Sheets](./sheets.md) covers the sheets + and ⋯ open: opening, closing, focus and the one-sheet rule.
- [Color scheme](./color-scheme.md) covers following the phone's light/dark setting with the default palettes.
- [Appearance](./appearance.md) covers the settings sheet: light or dark over the phone's setting, the palettes and a custom accent for each side, the preview, a restart with no flash, currency, week start and arrange envelopes.
- [Install & offline](./pwa-offline.md) covers the web app manifest, the service worker, opening with no network, and budgeting and backing up from an offline cold start.
- [Install help](./install.md) covers home's "add stash to your home screen" card in an iPhone's Safari, the install button elsewhere, settings → about, and the icons and splash screens the build serves.
- [Backup & restore](./backup.md) covers settings → data: back up to a file, restore one with undo, the files it refuses, the needs-you nudge, and delete everything.
- [Updates](./update.md) covers a new version waiting for a safe moment: never under an open sheet, and taking over when the app next comes to the front.
- [On-device storage](./storage.md) covers the IndexedDB database (schema 3) opening online and offline, and the dev seed staying out of production.
- [Accessibility & text size](./a11y.md) covers every screen and sheet: names, targets, labels, headings, focus, and the phone's text size up to 200% on 390px and 320px.
