# Install & offline

Stash can be added to the iPhone Home Screen as a full-screen app, and once it has been opened online it opens again with no network. The production build serves a web app manifest and registers a service worker that caches the app.

## Sub-features

- `pwa-manifest` serves a manifest named "Stash" with standalone display, an icon and the light background `#f8f5f2` as its colors.
- `pwa-sw` registers a service worker scoped to `/stash-budget/` that controls the page after a reload.
- `pwa-offline` opens the app with the network off.
- `pwa-fonts` precaches the woff2 fonts, so the display font still loads offline.

## How to get to it (user POV)

- In Safari, open the app, tap Share → Add to Home Screen, then open it from the icon.
- Open the app once online, turn on Airplane Mode, and open it again.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README, with a **preview** instance (`npm run verify -s -- launch`). The journey refuses a dev instance because the dev server has no service worker.

- **Manifest.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/pwa-offline.mjs`. The journey fetches `manifest.webmanifest` and checks `short_name` is `Stash`, `display` is `standalone`, at least one icon is listed and `theme_color` and `background_color` are `#f8f5f2`. It also fetches `sw.js` and checks it lists a `.woff2` file.
- **Service worker.** The journey opens the app, waits for the service worker to be ready with a scope ending `/stash-budget/`, reloads, and checks the page is controlled by it.
- **Offline.** The journey turns the network off, reloads, and checks the heading `no envelopes yet`, the heading `stash` and navigation `main` still render, and that a Nunito 900 face is `loaded`.
- **Proof.** `01-online.png` and `02-offline.png` show the same screen; `steps.log` records the manifest fields and the service-worker scope.

## Gotchas

- Playwright cannot press Safari's Add to Home Screen. The journey proves what installation depends on (manifest + service worker + offline), not the install gesture itself; the real install stays a manual check on an iPhone.
- The icon is an SVG for now. iOS Home Screen icons need PNGs (Phase 11); until then a real install shows a screenshot-style icon, which this journey does not catch.
- Going offline before the service worker controls the page makes the reload fail. Keep the reload-then-offline order.
