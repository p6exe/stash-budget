# App shell

Opening Stash shows the frame every screen lives in: the name "stash" and a round ⋯ settings button at the top, the current screen in the middle, and a floating pill bar at the bottom with the envelopes tab, a big accent + button and the overview tab. It opens on the envelopes screen, which on a first launch shows the "no envelopes yet" card above the starter tiles (see [envelopes](./envelopes.md)). Content scrolls under the floating bar and the frame keeps clear of the notch and the home indicator.

## Sub-features

- `shell-header` shows the heading "stash", the settings button and the tab title "Stash".
- `shell-tabbar` shows navigation "main" with the envelopes and overview links and the add button, envelopes marked current.
- `shell-empty` shows the "no envelopes yet" card on first launch.
- `shell-targets` keeps every control at least 44×44 and fully on screen.
- `shell-scroll-under` lets the last content scroll fully above the floating bar.
- `shell-safe-area` keeps the header below the top inset and floats the bar 12px above the bottom inset.
- `shell-focus` shows a 3px accent ring on keyboard focus.
- `shell-reduced-motion` turns tab transitions off when the phone asks for reduced motion.

## How to get to it (user POV)

- Open `https://p6exe.github.io/stash-budget/` in Safari (locally: the launched URL).
- Tap the Stash icon on the Home Screen after installing (see [Install & offline](./pwa-offline.md)).

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README.

- **Open the app.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/shell.mjs`. The journey goes to the root URL and waits for the heading `stash`.
- **Header and bar.** The journey checks button `settings`, navigation `main`, link `envelopes` with `aria-current="page"`, link `overview` without it, button `add`, and heading `no envelopes yet`.
- **Targets.** The journey measures settings, add and both links: each is at least 44×44 and inside the viewport.
- **Scroll under the bar.** The journey shrinks the viewport to 420px tall, scrolls to the end, and checks the last tile, `new savings goal`, ends above the bar's top edge.
- **Safe areas.** The journey sets the shell's `--safe-top: 59px` and `--safe-bottom: 34px` (iPhone 15 insets) and checks the bar's bottom edge sits 34 + 12px above the viewport bottom and the logo and settings button start below 59px.
- **Focus and motion.** The journey presses Tab and checks settings gets a solid 3px outline, then checks the + is reachable by Tab. With reduced motion emulated it checks the tab links' transition duration is 0s.
- **Proof.** `shell.aria.txt` lists the header, navigation and the new-user envelopes screen; `01-shell.png`, `02-keyboard-focus.png`, `03-short-screen-scrolled.png` and `04-simulated-insets.png` show each state; `steps.log` records every box measured.

## Gotchas

- The heading text is lowercase `stash`; the page title is capitalized `Stash`. Match each exactly.
- The app lives under `/stash-budget/`. Opening `http://localhost:4199/` without the base path shows nothing useful.
- Playwright reports zero safe-area insets, so the inset check simulates them through the shell's CSS variables. The real notch and home indicator stay a manual check on an iPhone.
- WebKit's Tab key skips links by default (as Safari does), so on WebKit the Tab order goes settings, the envelope tiles, then add. Chromium also visits the envelopes and overview tab links.
