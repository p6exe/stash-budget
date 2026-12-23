// Feature: accessibility and text size (see ../features/a11y.md)
// Fills a budget with the longest things it can hold, then walks both tabs and every sheet and view.
// At the phone's own text size it measures names, targets, labels, headings and focus. At 200%, on a
// 390px and a 320px screen, it measures that nothing is cut off, overlaps, scrolls sideways or can't
// be reached. The phone's text size is stubbed where the app measures it.
import { driveApp } from '../scripts/app.mjs'
import { measureSurface, reachEverything } from '../scripts/audit.mjs'

export const meta = { mode: 'preview' }

/** Every surface is measured on these too, at the default size: the smallest iPhone, a mini, the largest, and an iPad. */
const OTHER_SCREENS = [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 440, height: 780 },
  { width: 820, height: 1000 },
]

const LONG = 'presents for the neighbourhood'

/** Smaller than 44px on purpose. Each is at least the size named here. */
const EXCEPTIONS = [
  // Seven days share a row. On a 320px phone that leaves 37px each, and they are 48px tall.
  { selector: '[id^="day-"]', width: 37, height: 48 },
]

/** The phone's share sheet, which keeps the backup file's text. */
function stubShare() {
  navigator.canShare = ({ files } = {}) => Array.isArray(files) && files.length > 0
  navigator.share = async ({ files }) => {
    window.__backup = await files[0].text()
  }
}

/** iOS's answer to "how big is body text", which no desktop WebKit gives. */
function stubTextSize() {
  const supports = CSS.supports.bind(CSS)
  CSS.supports = (...args) => (args[0] === '-webkit-touch-callout' ? true : supports(...args))
  const computed = window.getComputedStyle.bind(window)
  window.getComputedStyle = (el, ...rest) => (el.dataset?.textProbe === undefined ? computed(el, ...rest) : { fontSize: `${sessionStorage.getItem('journey.body-px') ?? 17}px` })
}

export default async function ({ page, url, shot, check, until, log }) {
  const app = driveApp({ page, until }, '2026-12-22T12:00:00')
  const { button, top, tile } = app
  const root = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))
  const home = () => page.getByRole('heading', { name: 'variable envelopes' }).waitFor()
  const settle = () => page.evaluate(() => Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished)))
  let isLarge = false
  const phoneSays = async (px) => {
    isLarge = px > 17
    await page.evaluate((size) => {
      sessionStorage.setItem('journey.body-px', size)
      document.dispatchEvent(new Event('visibilitychange'))
    }, px)
  }

  await page.addInitScript(stubTextSize)
  await page.addInitScript(stubShare)
  await app.tick()
  await page.goto(url)
  await home()

  let found = []
  let measured = 0
  let shots = null
  const measure = async (name, p = page) => {
    await settle()
    const { problems, controls } = await p.evaluate(measureSurface, { exceptions: EXCEPTIONS, ellipsis: !isLarge })
    const covered = await p.evaluate(reachEverything)
    measured += controls
    found.push(...problems.map((p) => `${name}: ${p}`), ...covered.map((c) => `${name}: can't be reached: "${c}"`))
    if (!isLarge && p === page) {
      const was = page.viewportSize()
      for (const size of OTHER_SCREENS) {
        await page.setViewportSize(size)
        const { problems } = await page.evaluate(measureSurface, { exceptions: EXCEPTIONS, ellipsis: true })
        found.push(...problems.map((problem) => `${name} on ${size.width}px: ${problem}`))
      }
      await page.setViewportSize(was)
    }
    if (shots) await shot(`${shots}-${name.replaceAll(' ', '-')}`)
  }

  /** Opens `opener` from the keyboard, measures it, and leaves by Escape. Focus goes in, then back out to the opener. */
  const sheet = async (name, opener, inside = async () => {}) => {
    const isNested = (await top.count()) > 0
    const under = isNested ? await top.getAttribute('aria-labelledby') : null
    await opener.focus()
    await page.keyboard.press('Enter')
    await until(async () => (await top.count()) === 1 && (await top.getAttribute('aria-labelledby')) !== under, `${name} opens`)
    const isIn = await page.evaluate(() => document.querySelector('dialog[open]').contains(document.activeElement))
    if (!isIn) found.push(`${name}: focus did not move into it`)
    await measure(name)
    await inside()
    await page.keyboard.press('Escape')
    await until(async () => (isNested ? (await top.count()) === 1 && (await top.getAttribute('aria-labelledby')) !== null : (await top.count()) === 0), `${name} closes on Escape`)
    const isBack = await opener.evaluate((el) => el === document.activeElement)
    if (!isBack) found.push(`${name}: focus did not go back to what opened it`)
  }
  // Every walk is finished before the verdict, so one failed run names everything there is to fix.
  const verdicts = []
  const report = (words) => {
    verdicts.push({ words, measured, found })
    log(`${words}: ${measured} controls measured, ${found.length} problems`)
    for (const problem of found) log(`  ${problem}`)
    found = []
    measured = 0
  }

  // ---- an empty budget: home, overview and first-time setup -----------------------------------
  const walkEmpty = async () => {
    await measure('home empty')
    await sheet('setup money', button('set up my budget'), async () => {
      await top.getByLabel('how much money').fill('99,999,999.99')
      await button('next', top).click()
      await top.getByRole('checkbox').first().waitFor()
      for (const box of await top.getByRole('checkbox').all()) await box.check()
      await measure('setup envelopes')
      await page.waitForTimeout(500)
      await button('next', top).click()
      await page.waitForTimeout(100)
      await measure('setup problems')
      for (const field of await top.locator('input[inputmode="decimal"]').all()) if (!(await field.inputValue())) await field.fill('12345.67')
      for (const field of await top.locator('input[type="date"]').all()) await field.fill('2027-12-11')
      for (const field of await top.getByLabel('due on the').all()) await field.selectOption('31')
      await button('next', top).click()
      await button('start budgeting', top).waitFor()
      await measure('setup ready')
      await page.waitForTimeout(500)
      await button('back', top).click()
      await page.waitForTimeout(500)
      await button('back', top).click()
      await top.getByLabel('how much money').waitFor()
    })
    await app.tabTo('overview')
    await measure('overview empty')
    await app.tabTo('envelopes')
  }
  await walkEmpty()
  report('an empty budget at the default size')
  await phoneSays(34)
  await until(async () => (await root()) === 32, 'when the phone says 34px body text, 1rem is 32px')
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: width === 390 ? 664 : 568 })
    await walkEmpty()
    report(`an empty budget at 200% on ${width}px`)
  }

  // ---- a budget with the longest things in it --------------------------------------------------
  await phoneSays(17)
  await page.setViewportSize({ width: 390, height: 664 })
  await until(async () => (await root()) === 16, 'back at the default, 1rem is 16px again')
  await app.makeEnvelope('add groceries', { 'monthly target': '300' })
  await app.makeEnvelope('new envelope', { name: LONG })
  await app.makeEnvelope('new envelope', { name: 'old hobbies' })
  await app.makeEnvelope('add rent', { 'bill amount': '12345.67', 'due on the': '23' })
  await app.makeEnvelope('new bill', { name: 'phone', 'bill amount': '40', 'due on the': '20' })
  await app.makeEnvelope('add emergency fund', { 'goal amount': '123456.78', 'save it by': '2027-12-11' })
  await app.addIncome('98765.43', { note: 'december pay and the christmas bonus' })
  await app.addIncome('2500', { date: '2026-12-30' })
  await app.stuff({ groceries: '300', [LONG]: '12345.67', 'old hobbies': '20', phone: '40', 'emergency fund': '5000' })
  await app.spend('312.45', { from: 'groceries', note: 'the big shop before the holidays' })
  await app.spend('1234.56', { from: LONG })
  await app.spend('5', { from: 'old hobbies' })
  await app.move('100', LONG, 'groceries')
  await tile('old hobbies').click()
  await button('archive', top).click()
  await app.closed()
  await button('settings').click()
  await button('all reminders', top).click()
  await button('+ new reminder', top).click()
  await top.getByLabel('what').fill('renew the passports for the summer trip')
  await top.getByLabel('amount').fill('1234.56')
  await top.getByLabel('from envelope').selectOption({ index: 2 })
  await top.getByLabel('first date').fill('2026-12-21')
  await button('save', top).click()
  await button('done', top).click()
  await button('close', top).click()
  await app.closed()

  /** Goes on from the open sheet to a view inside it, measures that, and comes back the way a person does. */
  const view = async (name, press, leave = () => button('back', top).click()) => {
    await press()
    await measure(name)
    await leave()
  }
  const kind = (name) => top.getByRole('radio', { name, exact: true })
  const tapKeys = (...keys) => app.press(top, ...keys)
  const walkFull = async () => {
    await measure('home')
    await sheet('add an expense', app.plus, async () => {
      await tapKeys('9', '9', '9', '9', '9', '9', '9', '9', '9', '9')
      await measure('expense typed')
      await view('expense picker', () => app.pot('envelope').click())
      await app.pick('envelope', LONG)
      await measure('expense overspends')
      await kind('move').check({ force: true })
      await measure('move')
      await app.pick('to', 'groceries')
      await measure('move filled in')
      await kind('income').check({ force: true })
      await measure('income')
    })
    await sheet('stuff', button('stuff', app.card), async () => {
      await app.amount(LONG).click()
      await measure('stuff with the keypad')
      await tapKeys('9', '9', '9', '9', '9', '9', '9', '9', '9', '9')
      await measure('stuff more than there is')
      await button('done', top).click()
      await measure('stuff over')
      await button('clear all amounts', top).click()
      await button('fill to targets', top).click()
      await measure('stuff filled')
    })
    await sheet('ready', app.card.getByRole('heading').getByRole('button'))
    for (const name of [LONG, 'rent', 'phone', 'emergency fund']) {
      await sheet(`envelope ${name}`, tile(name), async () => {
        await sheet(`edit ${name}`, button('edit', top), async () => {
          if (name === LONG) await view('emoji picker', () => top.getByRole('button', { name: /emoji/ }).click(), () => top.getByRole('button', { name: /emoji/ }).click())
          if (name !== 'rent') return
          await top.getByLabel('name', { exact: true }).fill('')
          await top.getByLabel('bill amount').fill('lots')
          await button('save', top).click()
          await measure('edit rent problems')
        })
      })
    }
    await sheet('new goal', button('new savings goal'))
    await sheet('arrange', page.getByRole('button', { name: /^arrange envelopes/ }))
    await sheet('settings', button('settings'), async () => {
      await sheet('reminders', button('all reminders', top), async () => {
        await sheet('new reminder', button('+ new reminder', top))
        await sheet('edit reminder', top.getByRole('button', { name: /renew the passports/ }))
      })
      const palette = (words) => top.getByRole('radiogroup', { name: 'light palette' }).getByRole('radio', { name: words })
      await palette('custom').check({ force: true })
      await measure('settings with a custom color')
      await palette('rose').check({ force: true })
      await sheet('arrange from settings', button('arrange envelopes', top))
      await sheet('delete everything', button('delete everything', top))
      await button('back up now', top).click()
      await until(() => page.evaluate(() => Boolean(window.__backup)), 'back up now hands over a file')
      await top.getByLabel('restore from a backup').setInputFiles({ name: 'stash.json', mimeType: 'application/json', buffer: Buffer.from(await page.evaluate(() => window.__backup)) })
      await app.dialog('restore from a backup').waitFor()
      await measure('restore')
      await button('back', top).click()
    })
    await app.tabTo('overview')
    await measure('overview')
    await page.getByRole('button', { name: /^tuesday, december 22/ }).click()
    await page.getByRole('button', { name: /upcoming/ }).click()
    await measure('overview day and upcoming')
    await page.getByRole('button', { name: /upcoming/ }).click()
    await page.getByRole('button', { name: /spend-free/ }).last().click()
    await measure('overview spend-free')
    await sheet('edit an expense', app.entry(/^spent \$312.45/))
    await sheet('edit a stuffing', app.entry(/^put .* into 5 envelopes/))
    await sheet('an archived entry', app.entry(/^spent \$5.00 from old hobbies/))
    await app.tabTo('envelopes')
  }
  await walkFull()
  report('a full budget at the default size')
  shots = 'large'
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: width === 390 ? 664 : 568 })
    await phoneSays(34)
    await until(async () => (await root()) === 32, `1rem is 32px on ${width}px`)
    await walkFull()
    report(`a full budget at 200% on ${width}px`)
    shots = 'large-320'
  }

  // ---- the install card, in a Safari tab with a budget in it --------------------------------------
  const tab = await page.context().newPage()
  await tab.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { value: false, configurable: true })
    sessionStorage.setItem('journey.body-px', '34')
  })
  await tab.addInitScript(stubTextSize)
  await tab.clock.setFixedTime(new Date('2026-12-23T12:00:00'))
  await tab.setViewportSize({ width: 320, height: 568 })
  await tab.goto(url)
  await tab.getByRole('button', { name: /^not now/ }).waitFor()
  await measure('home in safari', tab)
  report('the install card at 200% on 320px')
  await tab.close()

  // ---- the text size: before the first paint, clamped, and gone at the default ------------------
  const blocked = await page.context().newPage()
  await blocked.route(/assets\/index-.*\.js/, (route) => route.abort())
  await blocked.goto(url)
  check((await blocked.evaluate(() => getComputedStyle(document.documentElement).fontSize)) === '32px', "with the app's own script blocked, the last text size is on screen already")
  await blocked.close()
  await phoneSays(60)
  check((await root()) === 32, 'a phone asking for more than 200% gets 200%')
  await phoneSays(14)
  await until(async () => Math.abs((await root()) - 13.6) < 0.01, 'a smaller size makes everything a little smaller, to 85% at least')
  check((await page.evaluate(() => [...document.querySelectorAll('h2, button')].filter((el) => getComputedStyle(el).backgroundColor === getComputedStyle(document.querySelector('nav button')).backgroundColor && el.textContent.trim()).every((el) => parseFloat(getComputedStyle(el).fontSize) >= 19))), 'but words on the accent never go under 19px')
  await phoneSays(17)
  await until(async () => (await root()) === 16, 'back at the default it is 16px')
  check((await page.evaluate(() => [localStorage.getItem('stash.text-scale'), document.documentElement.style.fontSize].join('|'))) === '|', 'with nothing stored and nothing set')

  for (const { words, measured: n, found: problems } of verdicts) check(problems.length === 0, `${words}: nothing wrong on ${n} controls`)
}
