# Stash

An envelope budgeting app built as a Progressive Web App (PWA). It installs on an iPhone from Safari with **Add to Home Screen**. There is no server: all data is stored on the device in IndexedDB.

## Install it

Open **https://p6exe.github.io/stash-budget/** on your phone.

**iPhone** (in Safari)

1. Tap Share. On newer iPhones it's behind the ⋯ button.
2. Scroll down to **Add to Home Screen** and tap it, then tap **Add**.
3. Open Stash from the new icon, not from Safari.

**Android** (in Chrome)

1. Tap **install** on the card at the top of Stash, or the ⋮ menu and then **Install app** (some phones say **Add to Home screen**).
2. Open Stash from the new icon.

Good to know:

- Each phone keeps its own budget. Nothing is shared between people or phones, and there is no account.
- On an iPhone the Home Screen app keeps its own data, separate from Safari. Set up your budget in the app, not in the tab.
- Back up now and then: settings → data → **back up now** saves a file you can restore on any phone.
- Deleting the app deletes its data. Back up first.

The full design and build plan is in [docs/PLAN.md](docs/PLAN.md).

## Tech

Vite · React · TypeScript · Dexie (IndexedDB) · vite-plugin-pwa · Vitest

## Run it

```bash
npm install
npm run dev      # dev server at http://localhost:5173
npm run build    # production build in dist/
npm run preview  # serve the production build
npm test         # unit tests
```

To try it on your phone while developing, run `npm run dev -- --host` and open the "Network" address on a phone connected to the same Wi-Fi.
