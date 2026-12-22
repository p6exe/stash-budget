// Feature: install & offline (see ../features/pwa-offline.md)
// The production build has a valid manifest, registers a service worker, and still opens with the network off.
// Then, from a cold start with the network off, it budgets, backs up and reloads, and everything is there.
import { driveApp } from '../scripts/app.mjs'

export const meta = { mode: 'preview' }

/** The share sheet, standing in for the phone's: it keeps the file's name and text. */
function stubShare() {
  window.__shared = []
  navigator.canShare = ({ files } = {}) => Array.isArray(files) && files.length > 0
  navigator.share = async ({ files }) => {
    for (const file of files) window.__shared.push({ name: file.name, text: await file.text() })
  }
}

const nunitoLoaded = (page) =>
  page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Nunito' && f.weight === '900' && f.status === 'loaded')
  })

export default async function ({ page, context, url, shot, check, log, until }) {
  const manifestRes = await page.request.get(new URL('manifest.webmanifest', url).href)
  check(manifestRes.ok(), 'manifest.webmanifest is served')
  const manifest = await manifestRes.json()
  log(`manifest: ${JSON.stringify({ name: manifest.name, short_name: manifest.short_name, display: manifest.display, start_url: manifest.start_url, theme_color: manifest.theme_color, background_color: manifest.background_color })}`)
  check(manifest.short_name === 'Stash', 'manifest short_name is "Stash"')
  check(manifest.display === 'standalone', 'manifest display is "standalone" (full screen from the Home Screen)')
  check(Array.isArray(manifest.icons) && manifest.icons.length > 0, 'manifest lists at least one icon')
  check(manifest.theme_color === '#f8f5f2' && manifest.background_color === '#f8f5f2', 'manifest colors are the light background #f8f5f2')
  const sizes = manifest.icons.filter((i) => i.type === 'image/png').map((i) => i.sizes)
  check(sizes.includes('192x192') && sizes.includes('512x512'), `manifest lists png icons: ${sizes.join(', ')}`)

  const sw = await (await page.request.get(new URL('sw.js', url).href)).text()
  check(/\.woff2/.test(sw), 'service worker precaches the woff2 fonts')
  check(/url:"icons\/icon-192\.png"/.test(sw) && /url:"icons\/apple-touch-icon\.png"/.test(sw), 'and the icons')

  const shell = () => page.getByRole('heading', { level: 2, name: 'no envelopes yet' })
  await page.goto(url)
  await shell().waitFor()
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  check(scope.endsWith('/stash-budget/'), `service worker is active with scope ${scope}`)
  // Reload once so the page is controlled by the service worker before going offline.
  await page.reload()
  check(await page.evaluate(() => !!navigator.serviceWorker.controller), 'page is controlled by the service worker')
  await shot('online')

  await context.setOffline(true)
  log('network set offline')
  await page.reload()
  await shell().waitFor({ timeout: 5000 })
  check(await page.getByRole('heading', { level: 1, name: 'stash' }).isVisible(), 'shell still renders while offline')
  check(await page.getByRole('navigation', { name: 'main' }).isVisible(), 'tab bar still renders while offline')
  check(await nunitoLoaded(page), 'display font Nunito 900 loads while offline')
  await shot('offline')

  // ---- a cold start with no network ---------------------------------------------------------
  // Leave the app for a blank page and come back, so nothing of the last load is left in memory.
  const cold = page
  await cold.addInitScript(stubShare)
  await cold.goto('about:blank')
  const app = driveApp({ page: cold, until }, '2026-12-20T12:00:00')
  await app.tick()
  await cold.goto(url)
  await cold.getByRole('heading', { level: 2, name: 'no envelopes yet' }).waitFor({ timeout: 5000 })
  check(await cold.evaluate(() => !navigator.onLine), 'the app opens again from nothing with the network still off')
  check(await nunitoLoaded(cold), 'Nunito 900 loads from the cache on a cold start too')
  check(await cold.evaluate(() => getComputedStyle(document.documentElement).backgroundColor) !== 'rgba(0, 0, 0, 0)', 'the boot theme is there: the page has its background')
  await app.makeEnvelope('add groceries', {})
  await app.addIncome('500')
  await app.stuff({ groceries: '200' })
  await app.spend('42.10', { from: 'groceries' })
  await until(async () => (await app.label('groceries'))?.startsWith('groceries, $157.90'), 'offline: $500 in, $200 stuffed, $42.10 spent leaves groceries $157.90')
  await app.readyIs('$300.00')
  await cold.getByRole('button', { name: 'settings', exact: true }).click()
  const settings = app.dialog('settings')
  await settings.getByRole('button', { name: 'back up now' }).click()
  await until(async () => (await cold.evaluate(() => window.__shared.length)) === 1, 'offline: back up now hands a file to the share sheet')
  const file = await cold.evaluate(() => window.__shared[0])
  const json = JSON.parse(file.text)
  check(file.name === 'stash-backup-2026-12-20.json' && json.envelopes.length === 1 && json.movements.length === 3, `${file.name} holds the envelope and the three entries' rows`)
  await until(() => settings.getByText('last backup dec 20, 2026', { exact: true }).isVisible(), 'and settings says it was made')
  await app.button('close', app.top).click()
  await app.closed()
  await shot('offline-budget')
  await cold.reload()
  await cold.getByRole('heading', { name: 'variable envelopes' }).waitFor({ timeout: 5000 })
  await until(async () => (await app.label('groceries'))?.startsWith('groceries, $157.90'), 'after an offline reload groceries still has $157.90')
  await app.readyIs('$300.00')
  await cold.getByRole('button', { name: 'settings', exact: true }).click()
  await until(() => settings.getByText('last backup dec 20, 2026', { exact: true }).isVisible(), 'and the backup is still remembered')
  await shot('offline-reloaded')
  await context.setOffline(false)
}
