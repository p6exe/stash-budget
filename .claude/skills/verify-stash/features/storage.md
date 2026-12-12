# On-device storage

Stash keeps the budget in the browser's IndexedDB on the phone, with no server. Every launch opens the `stash` database, online or offline, and a first launch starts with an empty budget. The production app never contains the development seed data, so `?seed` does nothing there. Phase 2 has no screen that writes or shows budget data yet, so "what I enter survives a reload" is not provable through the UI until Phase 3.

## Sub-features

- `storage-open` opens the `stash` database at schema version 1 with the `envelopes`, `movements` and `settings` stores, empty on a first launch.
- `storage-offline` opens the same database with the network off.
- `storage-no-seed` keeps the dev seed out of every script the production build serves, and ignores `?seed`.
- `storage-error` shows "couldn't open your data" instead of the app when the database cannot be opened.

## How to get to it (user POV)

- Open the app. The database opens before the first screen paints; nothing on screen changes.
- Open the app once online, turn on Airplane Mode, and open it again.
- Open `/stash-budget/?seed` on the production site: the app looks the same as without it.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README, with a **preview** instance (`npm run verify -s -- launch`). The journey refuses a dev instance: dev has no service worker, and dev deliberately accepts `?seed`.

- **No seed in the bundle.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/storage.mjs`. The journey reads `sw.js`'s precache list, fetches every precached script and page, and checks none contains `stash-dev-seed` (every seed row's id carries it). `steps.log` lists the files checked. `npm run build` also fails on its own if `seed.ts` or `dev.ts` reaches the bundle.
- **Opens the database.** The journey opens the app, waits for the heading `no envelopes yet`, and reads IndexedDB without writing: `stash` exists at IndexedDB version 10 (Dexie stores schema version n as n × 10), has exactly the three stores, and every store is empty. `01-online.png` shows the normal first screen.
- **Offline.** The journey waits for the service worker to control the page, turns the network off, reloads, and checks the same database at the same version and the tab bar rendering. `02-offline.png`.
- **`?seed` ignored.** The journey opens `?seed` and checks the database is still empty, `no envelopes yet` is visible and the error heading is not. `03-after-seed-param.png` and `after-seed-param.aria.txt`.
- **Error state.** Not driven: making WebKit refuse IndexedDB would take a test-only hook. It is covered by the unit test `src/budget/store.test.ts` ("reports a database that cannot be opened"). Report it as not verified in the browser.

## Gotchas

- `indexedDB.databases()` reports the IndexedDB version, which is the Dexie schema version × 10. Expect `10`, not `1`.
- Reading IndexedDB from `page.evaluate` is observation; writing to it is the test-only hook the proof standards forbid. Never write.
- Going offline before the service worker controls the page makes the reload fail. Keep the reload-then-offline order.
- Dev mode (`launch --mode dev`) accepts `/stash-budget/?seed`, which replaces the whole database with the screenshots' budget and strips `?seed` from the URL. That arranges state for later journeys; it never proves a feature on its own.
