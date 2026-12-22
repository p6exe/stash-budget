# Updates

A new version of Stash never reloads the app under someone. The service worker looks for one each time the app comes to the front. A version found while nobody has touched the app since it opened or came to the front takes over at once; otherwise it waits until the app next comes to the front. Either way it never takes over while a sheet is open. Closing a sheet is not a moment by itself, since the finger that closed it may be about to tap again.

## Sub-features

- `update-wait` a new version found while a sheet is open, with something typed, waits.
- `update-front` it takes over when the app next comes to the front with no sheet open, with nothing saved lost.

## How to get to it (user POV)

- Nothing to tap. Settings → about says which version is running.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README on a preview instance. **Run this journey alone**: it rebuilds `dist` under the running preview, so a journey beside it may be served the other build. It puts this commit's build back when it ends, pass or fail.

- **Wait and take over.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/update.mjs`. Once the service worker controls the page, it types $12 into + income, then `redeploy('next-build')`. The app is sent to the back and brought to the front (`visibilityState` and a `visibilitychange` event); the new version installs and waits, and the page is the same page with $12.00 still typed. Again at the front with the sheet open: still the same page. Saving the income and closing the sheet: still the same page, still waiting. At the front once more it reloads, ready to stuff is $12.00, and settings → about says `version next-build`.
- **Proof.** `typing`, `still-typing` and `updated` screenshots; `steps.log` names the version before and after.

## Gotchas

- `redeploy` takes a few seconds (a full vite build), so the journey's first wait is 20 seconds.
- A real iPhone checks for a new service worker on its own schedule too; the journey drives only the moments the app itself listens for.
