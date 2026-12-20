# Tabs

The floating bar switches between the envelopes and overview screens. The current tab is a soft accent pill. The tab lives in the address (`#overview` for overview, no hash for envelopes), so a reload keeps it, while a launch from the Home Screen always opens envelopes. Switching tabs never adds history entries, so Back leaves the app instead of cycling tabs.

## Sub-features

- `tabs-switch` on an empty budget tapping overview shows "nothing to show yet" and marks overview current; tapping envelopes switches back.
- `tabs-reload` a reload keeps the current tab.
- `tabs-default` the start URL, and any unknown hash, opens envelopes; `#overview` deep-links to overview.
- `tabs-no-history` switching tabs keeps `history.length` unchanged.

## How to get to it (user POV)

- Tap "overview" or "envelopes" in the floating bar at the bottom of the screen.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README.

- **Switch.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/tabs.mjs`. The journey taps link `overview` and checks it has `aria-current="page"`, envelopes does not, heading `nothing to show yet` shows, `no envelopes yet` is gone, and the hash is `#overview`.
- **Reload.** The journey reloads and checks overview is still current.
- **Back to envelopes.** The journey taps link `envelopes` and checks the URL has no `#`.
- **No history.** The journey compares `history.length` before and after both switches; it must not change.
- **Defaults.** In a fresh page the journey opens the start URL (envelopes), `#overview` (overview) and `#nope` (envelopes).
- **Proof.** `01-envelopes.png` and `02-overview.png` show both screens; `overview.aria.txt` shows overview current; `steps.log` records each check.

## Gotchas

- The tab pill animates for 160ms. Wait for `document.getAnimations()` to be empty before a screenshot, or the old pill shows mid-fade.
- Same-page `goto(url + '#…')` is a hash change, not a reload; the app follows both.
