// Feature: install & offline (see ../features/pwa-offline.md)
// The production build has a valid manifest, registers a service worker, and still opens with the network off.
export const meta = { mode: 'preview' }

const nunitoLoaded = (page) =>
  page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Nunito' && f.weight === '900' && f.status === 'loaded')
  })

export default async function ({ page, context, url, shot, check, log }) {
  const manifestRes = await page.request.get(new URL('manifest.webmanifest', url).href)
  check(manifestRes.ok(), 'manifest.webmanifest is served')
  const manifest = await manifestRes.json()
  log(`manifest: ${JSON.stringify({ name: manifest.name, short_name: manifest.short_name, display: manifest.display, start_url: manifest.start_url, theme_color: manifest.theme_color, background_color: manifest.background_color })}`)
  check(manifest.short_name === 'Stash', 'manifest short_name is "Stash"')
  check(manifest.display === 'standalone', 'manifest display is "standalone" (full screen from the Home Screen)')
  check(Array.isArray(manifest.icons) && manifest.icons.length > 0, 'manifest lists at least one icon')
  check(manifest.theme_color === '#f8f5f2' && manifest.background_color === '#f8f5f2', 'manifest colors are the light background #f8f5f2')

  const sw = await (await page.request.get(new URL('sw.js', url).href)).text()
  check(/\.woff2/.test(sw), 'service worker precaches the woff2 fonts')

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
  await context.setOffline(false)
}
