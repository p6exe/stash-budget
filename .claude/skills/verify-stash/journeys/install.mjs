// Feature: install help (see ../features/install.md)
// The card in an iPhone's Safari tab, its back up chip once there is data, not now for 14 days, no card
// in the installed app or on a computer, the install button where the browser offers one, settings →
// about, and the icons, splash screens and manifest the built app serves, at their real sizes.
import { driveApp } from '../scripts/app.mjs'

export const meta = { mode: 'preview', installed: false }

const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

/** A PNG's width and height, from its IHDR chunk. */
const pngSize = (bytes) => (bytes.subarray(1, 4).toString() === 'PNG' ? [bytes.readUInt32BE(16), bytes.readUInt32BE(20)] : null)

export default async function ({ page, browser, url, shot, aria, check, log, until }) {
  const app = driveApp({ page, until }, '2026-12-20T12:00:00')
  const card = page.getByRole('region', { name: 'add stash to your home screen', exact: true })
  const home = () => page.getByRole('heading', { name: 'variable envelopes' }).waitFor()

  // ---- what the built app serves ----------------------------------------------------------
  const get = async (path) => {
    const response = await page.request.get(new URL(path, url).href)
    check(response.ok(), `${path} is served`)
    return response
  }
  const manifest = await (await get('manifest.webmanifest')).json()
  log(`manifest: ${JSON.stringify(manifest)}`)
  check(manifest.id === '/stash-budget/' && manifest.scope === '/stash-budget/' && manifest.start_url === '/stash-budget/', 'id, scope and start_url are all /stash-budget/')
  const pngs = manifest.icons.filter((icon) => icon.type === 'image/png')
  check(JSON.stringify(pngs.map((i) => `${i.sizes} ${i.purpose}`)) === JSON.stringify(['192x192 any', '512x512 any', '512x512 maskable']), 'the manifest names a 192 and a 512 icon, and a maskable 512')
  for (const icon of pngs) {
    const response = await get(icon.src)
    const size = pngSize(await response.body())
    check(response.headers()['content-type'] === 'image/png' && size?.join('x') === icon.sizes, `${icon.src} is a ${icon.sizes} png`)
  }
  const html = await (await get('')).text()
  const touch = /<link rel="apple-touch-icon" href="([^"]+)"/.exec(html)?.[1]
  check(touch === '/stash-budget/icons/apple-touch-icon.png', `index.html links the apple-touch-icon under the base: ${touch}`)
  const touchBytes = await (await get(touch)).body()
  check(pngSize(touchBytes)?.join('x') === '180x180', 'it is 180x180')
  const transparent = await page.evaluate(async (base64) => {
    const image = new Image()
    image.src = `data:image/png;base64,${base64}`
    await image.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
    const context = canvas.getContext('2d')
    context.drawImage(image, 0, 0)
    return context.getImageData(0, 0, image.width, image.height).data.filter((_, i) => i % 4 === 3 && _ !== 255).length
  }, touchBytes.toString('base64'))
  check(transparent === 0, 'and every pixel is opaque, so iOS has nothing to fill with black')
  const splashes = [...html.matchAll(/<link rel="apple-touch-startup-image" media="([^"]+)" href="([^"]+)"/g)].map(([, media, href]) => ({ media, href }))
  check(splashes.length === 16, `index.html links 16 startup images: 8 iPhones, light and dark`)
  for (const { media, href } of splashes) {
    const [, w, h, r] = /device-width: (\d+)px\) and \(device-height: (\d+)px\) and \(-webkit-device-pixel-ratio: (\d)/.exec(media)
    const dark = media.includes('prefers-color-scheme: dark')
    check(href.startsWith('/stash-budget/splash/') && href.includes(dark ? 'dark-' : 'light-'), `${href} is under the base and named for its scheme`)
    check(pngSize(await (await get(href)).body())?.join('x') === `${w * r}x${h * r}`, `${href} is ${w * r}x${h * r}, as its media says`)
  }
  const sw = await (await get('sw.js')).text()
  check(['icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'].every((icon) => sw.includes(`url:"${icon}"`)), 'the precache holds every icon the manifest and index.html name')
  check(!sw.includes('splash/'), 'and none of the splash screens, since each phone needs only one')
  check(/<meta name="apple-mobile-web-app-status-bar-style" content="default"/.test(html), 'the status bar style is default')

  // ---- a Safari tab on an iPhone ------------------------------------------------------------
  await app.tick()
  await page.goto(url)
  await home()
  await card.waitFor()
  const steps = await card.getByRole('listitem').allInnerTexts()
  check(JSON.stringify(steps.map((s) => s.trim().replace(/\s+/g, ' '))) === JSON.stringify(["tap share on newer iphones it's behind ⋯", 'scroll down to add to home screen and tap it', 'open stash from the new icon']), `three steps: ${steps.join(' / ')}`)
  check(await card.getByText('the home screen app keeps its own data, separate from this safari tab.', { exact: true }).isVisible(), 'one honest line about the data')
  check((await card.getByText('back up here first, then restore in the app.').count()) === 0, 'with nothing in this tab, no backup is offered')
  await aria('card-empty')
  await shot('card-empty')

  await app.makeEnvelope('add groceries', {})
  await until(() => card.getByText('back up here first, then restore in the app.', { exact: true }).isVisible(), 'once this tab has data, it says to back up here first')
  check(await card.getByRole('button', { name: 'back up', exact: true }).isVisible(), 'with a back up chip')
  await shot('card-with-data')

  await page.setViewportSize({ width: 320, height: 640 })
  await shot('card-320')
  check(!(await page.evaluate(() => document.documentElement.scrollWidth > 320)), 'the card is not wider than 320px')
  await page.setViewportSize({ width: 390, height: 664 })

  await card.getByRole('button', { name: /^not now/ }).click()
  await until(async () => (await card.count()) === 0, 'not now hides it')
  await page.reload()
  await home()
  check((await card.count()) === 0, 'and it stays hidden after a reload')
  await app.goTo('2027-01-02T12:00:00')
  await page.reload()
  await home()
  check((await card.count()) === 0, '13 days later it is still hidden')
  await app.goTo('2027-01-03T12:00:00')
  await page.reload()
  await home()
  await until(() => card.isVisible(), '14 days later it is back')

  // ---- about ------------------------------------------------------------------------------
  await page.getByRole('button', { name: 'settings', exact: true }).click()
  const settings = app.dialog('settings')
  const about = settings.getByRole('region', { name: 'about', exact: true })
  await about.scrollIntoViewIfNeeded()
  check(await about.getByText('your data stays on this phone. there is no server and no account.', { exact: true }).isVisible(), 'about says where the data lives')
  const version = await about.getByText(/^version /).innerText()
  check(/^version [0-9a-f]{7,}$/.test(version), `and the version: ${version}`)
  check((await about.getByRole('listitem').count()) === 3, 'and the install steps, always reachable')
  check((await about.getByRole('link', { name: 'the source on github' }).getAttribute('href')) === 'https://github.com/p6exe/stash-budget', 'and links to the source')
  const sections = await settings.getByRole('region').evaluateAll((all) => all.map((s) => s.querySelector('h3')?.textContent).filter(Boolean))
  check(JSON.stringify(sections) === JSON.stringify(['appearance', 'budget', 'reminders', 'envelopes', 'data', 'about']), `settings has ${sections.join(', ')}`)
  await aria('about')
  await shot('about')

  // ---- share stash ------------------------------------------------------------------------
  const share = about.getByRole('button', { name: 'share stash', exact: true })
  const says = () => about.getByRole('status').innerText()
  await page.evaluate(() => {
    history.replaceState(null, '', '?from=somewhere#overview')
    window.__shared = []
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (data) => void window.__shared.push(data) })
  })
  await share.click()
  await until(async () => JSON.stringify(await page.evaluate(() => window.__shared)) === JSON.stringify([{ title: 'Stash', url }]), 'share stash hands over the title and the address, with no query, hash or anything else')
  check((await says()) === '', 'and says nothing, since the share sheet did')
  await page.evaluate(() => {
    window.__copied = []
    Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(new DOMException('', 'AbortError')) })
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => void window.__copied.push(text) } })
  })
  await share.click()
  await page.waitForTimeout(300)
  check((await says()) === '' && (await about.getByRole('alert').count()) === 0 && (await page.evaluate(() => window.__copied.length)) === 0, 'a cancelled share is not an error, and copies nothing')
  await page.evaluate(() => Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }))
  await share.click()
  await until(async () => (await says()) === 'link copied', 'without a share sheet it says "link copied"')
  check((await page.evaluate(() => window.__copied.join())) === url, 'and the link is the same address')
  await shot('share-copied')

  // ---- installed ---------------------------------------------------------------------------
  const installed = await page.context().newPage()
  await installed.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true, configurable: true }))
  await installed.clock.setFixedTime(new Date('2027-01-03T12:00:00'))
  await installed.goto(url)
  await installed.getByRole('heading', { name: 'variable envelopes' }).waitFor()
  check((await installed.getByRole('region', { name: 'add stash to your home screen' }).count()) === 0, 'opened from the Home Screen there is no card')
  await installed.close()

  // ---- a computer, with and without the browser's own install ------------------------------------
  const desk = await browser.newContext({ userAgent: WINDOWS, viewport: { width: 390, height: 664 } })
  const computer = await desk.newPage()
  await computer.goto(url)
  await computer.getByRole('heading', { name: 'no envelopes yet' }).waitFor()
  const deskCard = computer.getByRole('region', { name: 'add stash to your home screen' })
  check((await deskCard.count()) === 0, 'a browser that offers no install gets nothing on home')
  await computer.evaluate(() => {
    const offer = new Event('beforeinstallprompt', { cancelable: true })
    offer.prompt = async () => (window.__prompted = true)
    dispatchEvent(offer)
  })
  await deskCard.getByRole('button', { name: 'install', exact: true }).click()
  await until(() => computer.evaluate(() => window.__prompted === true), "one that offers its own gets an install button, which asks the browser's prompt")
  check((await deskCard.getByRole('listitem').count()) === 0, 'and no Safari steps')
  await desk.close()
}

