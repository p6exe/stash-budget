// Feature: app shell (see ../features/shell.md)
// The app opens on the envelopes tab inside the shell: header, floating tab bar, empty state.
export default async function ({ page, url, shot, aria, check, log }) {
  await page.goto(url)
  const logo = page.getByRole('heading', { level: 1, name: 'stash' })
  await logo.waitFor()
  check((await page.title()) === 'Stash', 'document title is "Stash"')

  const settings = page.getByRole('button', { name: 'settings' })
  const nav = page.getByRole('navigation', { name: 'main' })
  const envelopes = nav.getByRole('link', { name: 'envelopes' })
  const overview = nav.getByRole('link', { name: 'overview' })
  const add = nav.getByRole('button', { name: 'add' })
  check(await settings.isVisible(), 'settings button is visible in the header')
  check(await nav.isVisible(), 'navigation "main" is visible')
  check((await envelopes.getAttribute('aria-current')) === 'page', 'envelopes link is the current page')
  check((await overview.getAttribute('aria-current')) === null, 'overview link is not current')
  check(await add.isVisible(), 'add button is visible in the bar')
  check(await page.getByRole('heading', { level: 2, name: 'no envelopes yet' }).isVisible(), 'envelopes empty state is visible')

  const viewport = page.viewportSize()
  for (const [name, loc] of [['settings', settings], ['add', add], ['envelopes', envelopes], ['overview', overview]]) {
    const b = await loc.boundingBox()
    log(`${name}: ${JSON.stringify(b)}`)
    check(b.width >= 44 && b.height >= 44, `${name} target is at least 44x44`)
    check(b.x >= 0 && b.x + b.width <= viewport.width && b.y + b.height <= viewport.height, `${name} is fully on screen`)
  }
  await aria('shell')
  await shot('shell')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  const durations = await envelopes.evaluate((el) => getComputedStyle(el).transitionDuration)
  check(durations.split(',').every((d) => parseFloat(d) === 0), `tab transitions are off with reduced motion (${durations})`)
  await page.emulateMedia({ reducedMotion: 'no-preference' })

  await page.keyboard.press('Tab')
  const ring = await page.evaluate(() => {
    const el = document.activeElement
    const s = getComputedStyle(el)
    return { name: el.getAttribute('aria-label'), outline: `${s.outlineStyle} ${s.outlineWidth}` }
  })
  log(`keyboard focus: ${JSON.stringify(ring)}`)
  check(ring.name === 'settings' && ring.outline === 'solid 3px', 'Tab focuses settings with a visible 3px ring')
  await shot('keyboard-focus')
  // The screen's tiles come first in reading order, then the bar.
  const order = []
  for (let i = 0; i < 20 && order.at(-1) !== 'add'; i++) {
    await page.keyboard.press('Tab')
    order.push(await page.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent))
  }
  log(`Tab order after settings: ${order.join(' > ')}`)
  check(order.includes('add'), 'the + is reachable by keyboard')
  await page.evaluate(() => document.activeElement.blur())

  // A short screen forces scrolling: the last content must clear the floating bar.
  await page.setViewportSize({ width: viewport.width, height: 420 })
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  // The last tile on the screen is the savings group's add tile.
  const body = page.getByRole('button', { name: 'new savings goal' })
  const bodyBox = await body.boundingBox()
  const navBox = await nav.boundingBox()
  log(`short screen: last tile bottom ${bodyBox.y + bodyBox.height}, bar top ${navBox.y}`)
  check(bodyBox.y + bodyBox.height <= navBox.y, 'content scrolls fully above the floating bar')
  await shot('short-screen-scrolled')

  // Playwright has no notch, so stand in for the iPhone 15 insets through the shell's safe-area variables.
  await page.setViewportSize(viewport)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.addStyleTag({ content: ':root{--safe-top:59px;--safe-bottom:34px}' })
  const navInset = await nav.boundingBox()
  const logoInset = await logo.boundingBox()
  const settingsInset = await settings.boundingBox()
  log(`insets: bar bottom ${navInset.y + navInset.height} of ${viewport.height}, logo top ${logoInset.y}, settings top ${settingsInset.y}`)
  check(Math.abs(navInset.y + navInset.height - (viewport.height - 34 - 12)) <= 1, 'bar floats 12px above the home indicator inset')
  check(logoInset.y >= 59 && settingsInset.y >= 59, 'header clears the top inset')
  await shot('simulated-insets')
}
