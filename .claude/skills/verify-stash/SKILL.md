---
name: verify-stash
description: Drive the Stash envelope-budget PWA in a real browser with an iPhone-sized viewport (Playwright WebKit) and capture proof that a feature works the way a user sees it. Use after changing any screen, flow, theme, or PWA/offline behavior, or whenever you need to prove Stash behavior rather than assume it.
---

# Verify Stash

Stash is a mobile web app (PWA) with no server: everything a user touches is in the browser, and all data lives in the browser's IndexedDB. Verification means: start the app locally, open it in WebKit (Safari's engine) sized as an iPhone, act like a user, and keep screenshots and logs as proof.

All commands run from the repo root through one helper, `.claude/skills/verify-stash/scripts/stash.mjs`, wired up as `npm run verify`. Add `-s` to hide npm's banner.

## Launch

```powershell
npm run verify -s -- launch                # production build + `vite preview` on http://localhost:4199/stash-budget/
npm run verify -s -- launch --mode dev     # `vite` dev server on http://localhost:5199/stash-budget/ (no service worker)
npm run verify -s -- launch --port 4300    # pick another port
```

- Use **preview** (the default) for proofs: it is the same bundle GitHub Pages serves, service worker included. Use **dev** only for quick looks while coding.
- Launch rebuilds, starts the server detached, and waits until the page answers with `<title>Stash</title>`. It prints `READY <url> (mode=…, pid=…, commit=…)` when the app is usable. Anything else is a failure; the server log path is printed.
- It refuses to start if this harness already has an instance running, or if the port already serves something it did not start. Never drive a server you did not launch.
- There is no login. Every `run` uses a fresh browser context, so IndexedDB starts empty on every journey. Two runs can share one instance safely. A dev instance loads the screenshots' budget from `/stash-budget/?seed`; use it only to arrange state, never as the proof (see `features/storage.md`).
- Requires `npm install` and the Playwright browsers. If a run says a browser is missing: `npx playwright install webkit chromium`.

## Doctor

```powershell
npm run verify -s -- doctor
```

Read-only. Prints the instance record and `HEALTHY`, or `UNHEALTHY` with reasons (exit code 1): the server process is gone, the URL does not serve Stash, or, in preview mode, the manifest is missing. If it prints `"stale": true` and a WARNING, the code changed since the preview was built, so the running app is **not** the code you are verifying: run cleanup, then launch again. Run doctor first whenever anything looks off.

## Drive

A journey is a small ES module that acts like a user. Run one with:

```powershell
npm run verify -s -- run .claude/skills/verify-stash/journeys/shell.mjs
npm run verify -s -- run <journey.mjs> --color-scheme dark
npm run verify -s -- run <journey.mjs> --browser chromium --device "Pixel 7"
```

Defaults: `webkit`, device `iPhone 15` (390×664 viewport, touch, mobile user agent), `light` color scheme. A journey can set its own defaults with `export const meta = { mode: 'preview', browser, device, colorScheme }`. `mode` makes the run refuse an instance of the wrong kind.

Journey shape:

```js
export default async function ({ page, context, browser, url, shot, aria, log, check, until, redeploy }) {
  await page.goto(url)                                            // url = the app root, with the /stash-budget/ base
  await page.getByRole('button', { name: 'stuff' }).click()        // act through roles and accessible names
  check(await page.getByText('ready to stuff').isVisible(), 'budget card is showing')
  await aria('after-stuff')   // writes <label>.aria.txt (the accessibility tree)
  await shot('after-stuff')   // writes NN-<label>.png (full page)
}
```

- `check(condition, message)` fails the journey with `message`. Each pass is logged as `ok: …`.
- `until(read, message, timeout = 5000)` polls `read` until it is truthy, then logs `message`; it fails with the last value read. Use it, not `check`, for anything a write changes (add, stuff, undo, archive, another tab): the screen follows the database a moment later, and reading once is how checks turn flaky. `check` is for what is already on screen.
- Any uncaught page error fails the run even if every check passed.
- Prefer `getByRole` / `getByLabel` / `getByText` with the exact visible words. Never use coordinates or CSS position. If a control has no accessible name, give it one in the app (that is an accessibility bug too) rather than selecting around it.
- To prove a value was saved, reload the page (or open it in a second page of the same `context`) and read it back from the screen. A toast or a status message alone is not proof.
- Dates: the app reads today from the device. Pin it with `await page.clock.setFixedTime(new Date('2026-12-20T12:00:00'))` before `page.goto`, and set it again then reload to move time on. That is environment emulation, like the color scheme, not a test hook (see journeys/envelopes.mjs).
- Offline: `await context.setOffline(true)` (works in preview mode only, once the service worker controls the page; see journeys/pwa-offline.mjs).
- A new deploy: `redeploy('name')` builds the app again into `dist`, with settings → about saying `version name`, under the running preview; `redeploy()` puts this commit's build back. Preview reads `dist` on every request, so the next fetch of `sw.js` finds the new version. A journey that redeploys changes what every other running journey is served, so run it alone (see journeys/update.mjs).
- Existing journeys live in `journeys/`, one per feature in `features/`. Add a journey whenever you add a feature file.

## Evidence

Every run writes `.verify/evidence/<YYYYMMDD-HHMMSS>-<journey>-<browser>-<scheme>/` (git-ignored):

| File | What it proves |
|---|---|
| `NN-<label>.png` | What the user saw at each step: the full page, or the viewport while a sheet is open |
| `<label>.aria.txt` | The accessibility tree: labels, roles, text |
| `steps.log` | Every check and capture, timestamped |
| `console.log` | Browser console output and page errors |
| `trace.zip` | Full Playwright trace. Open with `npx playwright show-trace <path>` |
| `result.json` | Pass/fail, error, browser, device, URL, commit, and whether the tree was dirty |

The run prints `PASS`/`FAIL` and the evidence path; the exit code is 0 or 1.

Proof standards:
- Drive the real user path (buttons, keypad, sheets), never internal setters, direct IndexedDB writes or test-only hooks.
- Capture the action **and** the resulting state: a screenshot before and after, not only the final screen.
- Verify side effects: after saving, reload and show the data is still there (that proves it reached IndexedDB).
- Report which feature, entry point and evidence folder each claim rests on. A path you could not drive is reported as not verified, with the reason, never as covered by a different path.
- Verify the code you changed: if doctor says `stale`, relaunch first.

## Cleanup

```powershell
npm run verify -s -- cleanup
```

Kills only the process tree this harness started (by the pid in `.verify/instance.json`), and removes the instance record and server log. Evidence in `.verify/evidence/` is kept. Run it after every session and after every failed attempt. Delete old evidence folders by hand when you no longer need them.

## Feature map

`features/README.md` indexes the user-facing features and how to verify each one. Read it before driving, and keep it current as features land (see the pstack `maintain-verification-skill`).

## Helpers

| Path | What it is |
|---|---|
| `scripts/stash.mjs` | The harness: `launch`, `doctor`, `run`, `cleanup` (run through `npm run verify -s -- <command>`) |
| `scripts/app.mjs` | Steps the money journeys share: add an envelope, add income, type on the keypad, read the card and tiles |
| `journeys/*.mjs` | One runnable journey per feature |
| `features/*.md` | The feature map |
