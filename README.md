# Stash

An envelope budgeting app built as a Progressive Web App (PWA). It installs on an iPhone from Safari with **Add to Home Screen**. There is no server: all data is stored on the device in IndexedDB.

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
