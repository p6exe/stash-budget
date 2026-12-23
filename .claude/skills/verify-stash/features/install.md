# Install help

A Safari tab and the Home Screen app keep separate data on an iPhone, so Stash says how to install and what that means before anyone builds a budget in the tab. In Safari on an iPhone or iPad (an iPad that says it is a Mac included), when not opened from the Home Screen, home shows **add stash to your home screen** above the budget card: three steps (`tap share` with the share glyph and the hint `on newer iphones it's behind ⋯`, `scroll down to add to home screen and tap it` with its glyph, `open stash from the new icon` with the app's icon), `the home screen app keeps its own data, separate from this safari tab.`, and, once the tab has data, `back up here first, then restore in the app.` with a **back up** chip. **not now** hides it for 14 days. A browser that offers its own install gets an **install** button on the same card instead; any other browser sees nothing. Settings → **about** has the version, `your data stays on this phone. there is no server and no account.`, the steps again, **share stash**, and a link to the source. share stash opens the share sheet with the app's address and title and nothing else; where there is no share sheet it copies the link and says `link copied`; a cancelled share says nothing.

## Sub-features

- `install-card` the card, its back up chip, and not now.
- `install-prompt` the install button where `beforeinstallprompt` fires.
- `about` the settings section, and the settings sections' order.
- `share-app` share stash: the app's address through the share sheet, or copied.
- `home-screen-assets` the manifest's id, scope and icons, the apple-touch-icon, the 16 splash screens and what the service worker precaches.

## How to get to it (user POV)

- Home, in Safari on an iPhone.
- ⋯ settings, **about**, last.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README on a preview instance. The journey sets `meta.installed = false`, so the page is a Safari tab on an iPhone rather than the installed app. Clock on Dec 20, 2026.

- **Assets.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/install.mjs`. The manifest's id, scope and start_url are `/stash-budget/`, and its PNG icons are 192 any, 512 any and 512 maskable, each served as a PNG of that size. index.html links `/stash-budget/icons/apple-touch-icon.png`, 180x180 with every pixel opaque, and 16 startup images, each named for its scheme and as big as its media query says. `sw.js` precaches all four icons and none of the splash screens. The status bar style is `default`.
- **Card.** Home shows the card with the three steps and the data line, and no backup line while empty. After making groceries it shows `back up here first, then restore in the app.` and a back up chip. It fits 320px. Not now hides it through a reload and on Jan 2; on Jan 3 it is back.
- **About.** Settings' sections are appearance, budget, reminders, envelopes, data, about. About says where the data lives, `version <commit>`, the three steps, and links `the source on github` to https://github.com/p6exe/stash-budget.
- **Share.** With `?from=somewhere#overview` in the address and a stubbed `navigator.share`, `share stash` hands over exactly `{ title: 'Stash', url: 'http://localhost:4199/stash-budget/' }`. A share that is cancelled says nothing and copies nothing. With no share sheet the same address is copied and about says `link copied`.
- **Installed.** A page with `navigator.standalone` true has no card.
- **Elsewhere.** A Windows Chrome context has no card until a `beforeinstallprompt` fires; then the card has **install**, which calls the event's `prompt()`, and no steps.
- **Proof.** `card-empty`, `card-with-data`, `card-320` and `about` screenshots and aria snapshots; every asset's size in `steps.log`.

## Gotchas

- Adding to the Home Screen, the splash screen at launch and the icon on the Home Screen can't be driven here. They need a real iPhone.
