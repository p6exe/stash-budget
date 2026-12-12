// Feature: install & offline (see ../features/pwa-offline.md)
// The production build has a valid manifest, registers a service worker, and still opens with the network off.
export const meta = { mode: 'preview' }

export default async function ({ page, context, url, shot, check, log }) {
  const manifestRes = await page.request.get(new URL('manifest.webmanifest', url).href)
  check(manifestRes.ok(), 'manifest.webmanifest is served')
  const manifest = await manifestRes.json()
  log(`manifest: ${JSON.stringify({ name: manifest.name, short_name: manifest.short_name, display: manifest.display, start_url: manifest.start_url })}`)
  check(manifest.short_name === 'Stash', 'manifest short_name is "Stash"')
  check(manifest.display === 'standalone', 'manifest display is "standalone" (full screen from the Home Screen)')
  check(Array.isArray(manifest.icons) && manifest.icons.length > 0, 'manifest lists at least one icon')

  await page.goto(url)
  await page.getByRole('heading', { level: 1, name: 'stash' }).waitFor()
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  check(scope.endsWith('/stash-budget/'), `service worker is active with scope ${scope}`)
  // Reload once so the page is controlled by the service worker before going offline.
  await page.reload()
  check(await page.evaluate(() => !!navigator.serviceWorker.controller), 'page is controlled by the service worker')
  await shot('online')

  await context.setOffline(true)
  log('network set offline')
  await page.reload()
  await page.getByRole('heading', { level: 1, name: 'stash' }).waitFor({ timeout: 5000 })
  check(await page.getByText('envelope budgeting, coming soon.').isVisible(), 'app still renders while offline')
  await shot('offline')
  await context.setOffline(false)
}
