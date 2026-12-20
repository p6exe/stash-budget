// Feature: appearance (see ../features/appearance.md)
// Expected colors come from src/theme/palette.ts itself, so this checks that the app draws what the
// palette says; the palette's own contrast is held by its unit tests.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { devices } from 'playwright'
import { PRESETS, PRESET_IDS, customSide } from '../../../../src/theme/palette.ts'
import { driveApp } from '../scripts/app.mjs'

export const meta = { mode: 'preview' }

const { defaultBrowserType: _, ...iPhone } = devices['iPhone 15']

const rgb = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`

async function measure(page) {
  return page.evaluate(() => {
    const color = (el, prop) => getComputedStyle(el)[prop]
    const nav = document.querySelector('nav[aria-label="main"]')
    const add = nav?.querySelector('button[aria-label="add"]')
    return {
      logo: color(document.querySelector('h1'), 'color'),
      add: add && color(add, 'backgroundColor'),
      plus: add && color(add, 'color'),
      pill: nav && color(nav.querySelector('a[aria-current="page"]'), 'backgroundColor'),
      bg: color(document.documentElement, 'backgroundColor'),
      themeColor: [...document.querySelectorAll('meta[name="theme-color"]')].find((m) => matchMedia(m.media || 'all').matches)?.content,
    }
  })
}

const matches = (seen, t) =>
  seen.logo === rgb(t.accent) && seen.add === rgb(t.accent) && seen.plus === rgb(t.onAccent) && seen.pill === rgb(t.accentSoft) && seen.bg === rgb(t.bg) && seen.themeColor === t.bg

export default async function ({ page, context, browser, url, shot, aria, log, check, until }) {
  const app = driveApp({ page, until }, '2026-12-20T12:00:00')
  const runScheme = (await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)) ? 'dark' : 'light'
  const shows = (t, what, p = page) =>
    until(async () => {
      const seen = await measure(p)
      log(`${what}: ${JSON.stringify(seen)}`)
      return matches(seen, t)
    }, what)

  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00'))
  await page.goto(url)
  await page.getByRole('heading', { level: 1, name: 'stash' }).waitFor()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  check(await page.evaluate(() => !!navigator.serviceWorker.controller), 'the service worker controls the page')
  await shows(runScheme === 'light' ? PRESETS.rose.light : PRESETS.grape.dark, `the default is ${runScheme === 'light' ? 'rose light' : 'grape dark'} with the phone in ${runScheme}`)

  await app.makeEnvelope('add groceries', { 'monthly target': '300' })
  await app.addIncome('500')
  await app.stuff({ groceries: '100' })
  await app.readyIs('$400.00')

  const sheet = app.dialog('settings')
  const openSettings = async () => {
    await page.getByRole('button', { name: 'settings' }).click()
    await sheet.waitFor()
  }
  const closeSettings = async () => {
    await sheet.getByRole('button', { name: 'close' }).click()
    await sheet.waitFor({ state: 'detached' })
  }
  const choose = (group, name, s = sheet) => s.getByRole('radiogroup', { name: group }).getByRole('radio', { name, exact: true }).check()
  const phone = (colorScheme) => page.emulateMedia({ colorScheme })

  // ---- light or dark, each with the phone set the other way --------------------------------------
  await openSettings()
  await aria('settings')
  check((await sheet.getByRole('radiogroup', { name: 'light or dark' }).getByRole('radio', { name: 'match phone' }).isChecked()) === true, 'match phone is chosen at first')
  await phone('dark')
  await choose('light or dark', 'light')
  await shows(PRESETS.rose.light, 'light wins over a dark phone: rose light, theme-color included')
  await shot('mode-light-phone-dark')
  await phone('light')
  await choose('light or dark', 'dark')
  await shows(PRESETS.grape.dark, 'dark wins over a light phone: grape dark, theme-color included')
  await shot('mode-dark-phone-light')
  await choose('light or dark', 'match phone')
  await shows(PRESETS.rose.light, 'match phone with a light phone is rose light')
  await phone('dark')
  await shows(PRESETS.grape.dark, 'match phone follows a live switch to dark with no reload')

  // ---- every preset, on both sides ------------------------------------------------------------------
  for (const id of PRESET_IDS) {
    await choose('light palette', id)
    await choose('dark palette', id)
    await closeSettings()
    for (const scheme of ['light', 'dark']) {
      await phone(scheme)
      await shows(PRESETS[id][scheme], `${id} ${scheme}: logo, +, pill, background and theme-color`)
      await shot(`preset-${id}-${scheme}`)
    }
    await openSettings()
  }

  // ---- custom accents ----------------------------------------------------------------------------------
  const preview = (scheme) => sheet.getByRole('img', { name: `${scheme} preview` })
  const previewAccent = (scheme) => preview(scheme).evaluate((el) => getComputedStyle(el).getPropertyValue('--accent').trim())
  const hint = (scheme) => sheet.getByLabel(`${scheme} accent`).evaluate((el) => document.getElementById(el.getAttribute('aria-describedby')).textContent)

  await phone('light')
  await choose('light palette', 'custom')
  await sheet.getByLabel('light accent').fill('#ffff00')
  const yellow = customSide('#ffff00', 'light').tokens
  await shows(yellow, `a yellow that fails 3:1 is used as ${yellow.accent}`)
  await until(async () => (await hint('light')) === `made a little darker so it stays readable: ${yellow.accent}`, `the picker says it made the yellow darker, and shows ${yellow.accent}`)
  check(yellow.accent !== '#ffff00', 'the color used is not the one picked')
  await until(async () => (await previewAccent('light')) === yellow.accent, 'the light preview uses the readable yellow')
  await preview('light').scrollIntoViewIfNeeded()
  await shot('custom-nudged')

  await sheet.getByLabel('light accent').fill('#2364c8')
  await shows(customSide('#2364c8', 'light').tokens, 'a blue that is readable already is used as picked')
  await until(async () => (await hint('light')) === '', 'nothing is said under a color that needed no help')
  await until(async () => (await previewAccent('light')) === '#2364c8', 'the light preview follows the picker')

  await choose('dark palette', 'custom')
  await sheet.getByLabel('dark accent').fill('#0000ff')
  const blue = customSide('#0000ff', 'dark').tokens
  await until(async () => (await previewAccent('dark')) === blue.accent, `with the phone in light, the dark preview shows the lightened blue ${blue.accent}`)
  await until(async () => (await hint('dark')) === `made a little lighter so it stays readable: ${blue.accent}`, 'the dark picker says it made the blue lighter')
  const previewBg = await preview('dark').evaluate((el) => getComputedStyle(el).backgroundColor)
  check(previewBg === rgb(blue.bg), `the dark preview is drawn on the dark background ${blue.bg} while the app is light`)
  await preview('dark').scrollIntoViewIfNeeded()
  await shot('custom-previews')
  await phone('dark')
  await shows(blue, 'the custom dark side is what a dark phone shows')

  // ---- another tab, a reload, offline ---------------------------------------------------------------
  await phone('light')
  const other = await context.newPage()
  await other.emulateMedia({ colorScheme: 'light' })
  await other.goto(url)
  await other.getByRole('heading', { level: 1, name: 'stash' }).waitFor()
  await shows(customSide('#2364c8', 'light').tokens, 'a second tab opens with the custom light side', other)
  await choose('light palette', 'ocean')
  await shows(PRESETS.ocean.light, 'the second tab follows a change made in the first, with no reload', other)
  await other.close()

  await page.reload()
  await shows(PRESETS.ocean.light, 'a reload keeps ocean light')
  await openSettings()
  check(await sheet.getByRole('radiogroup', { name: 'light palette' }).getByRole('radio', { name: 'ocean' }).isChecked(), 'the sheet shows ocean chosen after the reload')

  await context.setOffline(true)
  log('network set offline')
  await choose('light palette', 'mint')
  await choose('light or dark', 'dark')
  await choose('dark palette', 'mint')
  await page.reload()
  await shows(PRESETS.mint.dark, 'offline, a change and a reload keep mint dark over a light phone')
  check(await page.getByRole('navigation', { name: 'main' }).isVisible(), 'the app still opens offline')
  await shot('offline-mint-dark')
  await context.setOffline(false)

  // ---- the first paint, before the app's script -------------------------------------------------------
  const first = await browser.newContext({ ...iPhone, colorScheme: 'light', storageState: await context.storageState(), serviceWorkers: 'block' })
  const bare = await first.newPage()
  await bare.route(/\/assets\/.*\.js$/, (route) => route.abort())
  await bare.goto(url)
  const painted = await bare.evaluate(() => ({
    appRan: document.getElementById('root').childElementCount > 0,
    bg: getComputedStyle(document.documentElement).backgroundColor,
    accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
    themeColor: [...document.querySelectorAll('meta[name="theme-color"]')].find((m) => matchMedia(m.media || 'all').matches)?.content,
  }))
  log(`first paint with the app's script blocked: ${JSON.stringify(painted)}`)
  check(!painted.appRan, "the app's script did not run")
  check(painted.bg === rgb(PRESETS.mint.dark.bg) && painted.accent === PRESETS.mint.dark.accent && painted.themeColor === PRESETS.mint.dark.bg, 'the first paint is already mint dark over a light phone: no flash of the default')
  await first.close()

  // ---- a full browser restart -------------------------------------------------------------------------
  const profile = mkdtempSync(path.join(tmpdir(), 'stash-appearance-'))
  try {
    const launch = () => browser.browserType().launchPersistentContext(profile, { ...iPhone, colorScheme: 'dark' })
    const before = await launch()
    const p1 = before.pages()[0] ?? (await before.newPage())
    await p1.goto(url)
    await p1.getByRole('button', { name: 'settings' }).click()
    const s1 = p1.getByRole('dialog', { name: 'settings' })
    await choose('light or dark', 'light', s1)
    await choose('light palette', 'sunset', s1)
    await shows(PRESETS.sunset.light, 'in a fresh browser, sunset light over a dark phone', p1)
    await before.close()
    log('browser closed')

    const after = await launch()
    const p2 = after.pages()[0] ?? (await after.newPage())
    await p2.goto(url)
    await p2.getByRole('heading', { level: 1, name: 'stash' }).waitFor()
    await shows(PRESETS.sunset.light, 'after a full browser restart, sunset light is kept', p2)
    await after.close()
  } finally {
    rmSync(profile, { recursive: true, force: true })
  }

  // ---- currency and week start ---------------------------------------------------------------------------
  await phone(runScheme)
  await openSettings()
  await choose('light or dark', 'match phone')
  await closeSettings()
  await app.tabTo('overview')
  const month = page.getByRole('group', { name: 'december 2026' })
  const header = () => month.evaluate((el) => el.previousElementSibling.textContent)
  const leftOf = async (a, b) => (await page.getByRole('button', { name: new RegExp(`^${a}(,|$)`) }).boundingBox()).x < (await page.getByRole('button', { name: new RegExp(`^${b}(,|$)`) }).boundingBox()).x
  check((await header()) === 'sumotuwethfrsa', 'the calendar starts its weeks on sunday')
  check(await leftOf('sunday, december 6', 'monday, december 7'), 'sunday the 6th starts its row')

  await openSettings()
  const currency = sheet.getByLabel('currency')
  check((await currency.inputValue()) === 'USD', 'the currency is US dollar at first')
  check(await sheet.getByText('amounts stay the same, they are not converted.').isVisible(), 'the sheet says a currency change converts nothing')
  await currency.selectOption({ label: 'euro (EUR)' })
  await choose('week starts on', 'monday')
  await until(async () => (await header()) === 'motuwethfrsasu', 'the calendar header behind the sheet starts on monday at once')
  await shot('budget-settings')
  await closeSettings()
  check(await leftOf('monday, december 7', 'sunday, december 6'), 'monday the 7th now starts its row, sunday the 6th ends the one before')
  await shot('calendar-monday')

  await app.tabTo('envelopes')
  await app.readyIs('€400.00')
  check((await app.label('groceries')).includes('€100.00'), 'groceries still holds 100.00, now in euros: nothing was re-valued')
  await app.tile('groceries').click()
  await app.dialog('groceries').getByRole('button', { name: 'edit', exact: true }).click()
  const form = app.dialog('edit groceries')
  await form.waitFor()
  check((await form.innerText()).includes('€') && !(await form.innerText()).includes('$'), 'the envelope form draws € by its amounts')
  check((await form.getByLabel('monthly target').inputValue()).replace(',', '.') === '300.00', 'the monthly target is still 300.00')
  await form.getByRole('button', { name: 'close' }).click()

  await page.reload()
  await app.readyIs('€400.00')
  await openSettings()
  check((await currency.inputValue()) === 'EUR', 'euro is kept after a reload')
  check(await sheet.getByRole('radiogroup', { name: 'week starts on' }).getByRole('radio', { name: 'monday' }).isChecked(), 'monday is kept after a reload')

  // ---- the envelopes section ----------------------------------------------------------------------------
  await sheet.getByRole('button', { name: 'arrange envelopes' }).click()
  const arrange = app.dialog('arrange envelopes')
  await arrange.waitFor()
  check(await arrange.getByText('groceries').first().isVisible(), 'arrange envelopes opens from settings')
  await arrange.getByRole('button', { name: 'back' }).click()
  await sheet.waitFor()
  const where = await sheet.getByRole('button', { name: 'arrange envelopes' }).evaluate((b) => {
    const { top, bottom } = b.getBoundingClientRect()
    return top >= 0 && bottom <= innerHeight
  })
  check(where, 'back returns to settings, scrolled to where it was, with arrange envelopes in view')

  // ---- 320px wide ---------------------------------------------------------------------------------------
  await page.setViewportSize({ width: 320, height: 640 })
  await sheet.getByRole('heading', { name: 'appearance' }).scrollIntoViewIfNeeded()
  const fits = await sheet.evaluate((dialog) => {
    const body = [dialog, ...dialog.querySelectorAll('*')].filter((el) => el.scrollWidth > el.clientWidth + 1 && ['auto', 'scroll'].includes(getComputedStyle(el).overflowX))
    const segment = [...dialog.querySelectorAll('label')].find((l) => l.textContent === 'match phone')
    return { scrollers: body.map((el) => `${el.tagName} ${el.className} ${el.scrollWidth}>${el.clientWidth}`), pageWide: document.documentElement.scrollWidth, matchPhone: segment.getBoundingClientRect().height }
  })
  log(`320px: ${JSON.stringify(fits)}`)
  check(fits.pageWide <= 320 && fits.scrollers.length === 0, 'nothing in the sheet scrolls sideways at 320px')
  check(fits.matchPhone < 50, '"match phone" stays on one line at 320px')
  await shot('narrow-appearance')
  await sheet.getByRole('heading', { name: 'budget' }).scrollIntoViewIfNeeded()
  await shot('narrow-budget')
}
