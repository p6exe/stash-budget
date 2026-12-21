// Feature: on-device storage (see ../features/storage.md)
// Every launch opens the "stash" database, online and offline, and the production build carries no dev seed.
// Reads of IndexedDB here are observation only; the journey never writes to it.
export const meta = { mode: 'preview' }

// Dexie stores schema version n as IndexedDB version n × 10.
const SCHEMA_3 = 30
const SEED_MARKER = 'stash-dev-seed'

const readStash = (page) =>
  page.evaluate(async () => {
    const info = (await indexedDB.databases()).find((d) => d.name === 'stash')
    if (!info) return null
    return new Promise((resolve, reject) => {
      const open = indexedDB.open('stash')
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const db = open.result
        const stores = [...db.objectStoreNames].sort()
        const tx = db.transaction(stores, 'readonly')
        const counts = {}
        for (const name of stores) tx.objectStore(name).count().onsuccess = (e) => (counts[name] = e.target.result)
        tx.oncomplete = () => {
          db.close()
          resolve({ version: info.version, stores, counts })
        }
      }
    })
  })

export default async function ({ page, context, url, shot, aria, check, log }) {
  const empty = () => page.getByRole('heading', { level: 2, name: 'no envelopes yet' })

  const sw = await (await page.request.get(new URL('sw.js', url).href)).text()
  const scripts = [...new Set([...sw.matchAll(/url:"([^"]+\.(?:js|html))"/g)].map((m) => m[1]))]
  check(scripts.some((src) => src.endsWith('.js')), `service worker precaches the app's code: ${scripts.join(', ')}`)
  for (const src of [...scripts, 'sw.js']) {
    const body = await (await page.request.get(new URL(src, url).href)).text()
    check(!body.includes(SEED_MARKER), `no dev seed in ${src}`)
  }

  await page.goto(url)
  await empty().waitFor()
  const online = await readStash(page)
  log(`database online: ${JSON.stringify(online)}`)
  check(online?.version === SCHEMA_3, 'the app opened the "stash" database at schema version 3')
  check(JSON.stringify(online?.stores) === JSON.stringify(['envelopes', 'movements', 'reminders', 'settings']), 'it has the envelopes, movements, reminders and settings stores')
  check(Object.values(online?.counts ?? {}).every((n) => n === 0), 'a first launch starts with no data')
  await shot('online')

  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  check(await page.evaluate(() => !!navigator.serviceWorker.controller), 'page is controlled by the service worker')
  await context.setOffline(true)
  log('network set offline')
  await page.reload()
  await empty().waitFor({ timeout: 5000 })
  const offline = await readStash(page)
  log(`database offline: ${JSON.stringify(offline)}`)
  check(offline?.version === SCHEMA_3, 'offline launch opens the same database, still schema version 3')
  check(await page.getByRole('navigation', { name: 'main' }).isVisible(), 'the shell renders offline, not the storage error')
  await shot('offline')
  await context.setOffline(false)

  await page.goto(new URL('?seed', url).href)
  await empty().waitFor()
  const afterSeed = await readStash(page)
  log(`database after ?seed: ${JSON.stringify(afterSeed)}`)
  check(Object.values(afterSeed?.counts ?? {}).every((n) => n === 0), 'production build ignores ?seed: the database is still empty')
  check(await empty().isVisible(), 'production build ignores ?seed: still "no envelopes yet"')
  check(!(await page.getByRole('heading', { name: "couldn't open your data" }).isVisible()), 'no storage error state')
  await aria('after-seed-param')
  await shot('after-seed-param')
}
