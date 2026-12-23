// Feature: savings (see ../features/savings.md)
// Makes a goal and reads its pace, stuffs part and then all of this month's share, crosses the
// goal by a stuffing (confetti and words, once) and undoes it (nothing), crosses by a move, again
// with reduced motion (words only), and from another tab (nothing here). Moves the clock past the
// goal date, fills to targets with money short, sets a new date, and reloads.
import { driveApp } from '../scripts/app.mjs'

export const meta = { mode: 'preview' }

const FUND = 'emergency fund'
const OF = 'saved of $1,200.00 goal by apr 10, 2027'

export default async function ({ page, context, url, shot, aria, check, until }) {
  const app = driveApp({ page, until }, '2026-12-20T12:00:00')
  const { button, card, stuffSheet, top, main, undoLine } = app
  const sheet = app.dialog(FUND)
  const tileSays = (words) => until(() => app.tile(FUND).getByText(words, { exact: true }).isVisible(), `the tile says "${words}"`)
  const sheetSays = (words) => until(() => sheet.getByText(words, { exact: true }).isVisible(), `the sheet says "${words}"`)
  const rowSays = (name, words) => until(() => app.row(name).getByText(words, { exact: true }).isVisible(), `${name}'s row says "${words}"`)
  /** The buttons drawn in the accent color, in the sheet in front. */
  const accent = () =>
    top.last().evaluate((dialog) => {
      const probe = document.createElement('i')
      probe.style.color = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
      document.body.append(probe)
      const rgb = getComputedStyle(probe).color
      probe.remove()
      return [...dialog.querySelectorAll('button')].filter((b) => getComputedStyle(b).backgroundColor === rgb).map((b) => b.textContent)
    })
  const accentIs = (label) => until(async () => (await accent()).join() === label, `the one accent button is "${label}"`)
  const said = (words) => until(() => stuffSheet.getByText(words, { exact: true }).isVisible(), `the sheet says "${words}"`)
  const openSheet = async () => {
    await app.tile(FUND).click()
    await sheet.waitFor()
  }
  const shut = async () => {
    await button('close', top.last()).click()
    await app.closed()
  }

  // The celebration: words in a polite live region, and a burst that never takes a tap.
  const celebration = (p = page) => p.getByRole('status').filter({ hasText: '🎉' })
  const confetti = (p = page) => p.locator('[popover] [aria-hidden="true"] > span')
  const celebrated = async (words) => {
    await until(async () => (await celebration().innerText()) === words, `it says "${words}"`)
    check((await celebration().getAttribute('role')) === 'status', 'in a status line, which VoiceOver reads politely')
  }
  const quiet = async (what) => {
    await until(async () => (await celebration().count()) === 0 && (await confetti().count()) === 0, `the last celebration is over before ${what}`)
  }
  const nothingCelebrates = async (what) => {
    // A celebration starts the moment a save lands, so a second is long enough to know there is none.
    await page.waitForTimeout(1000)
    check((await celebration().count()) === 0 && (await confetti().count()) === 0, `${what} celebrates nothing`)
  }

  await app.tick()
  await page.goto(url)
  await app.makeEnvelope('add groceries', { 'monthly target': '300' })
  await app.makeEnvelope('add emergency fund', { 'goal amount': '1200', 'save it by': '2027-04-10' })
  await app.addIncome('2000')

  // ---- the pace ----
  await app.tileIs(FUND, `${FUND}, $0.00 ${OF}, needs $300.00 this month`)
  await tileSays('$300.00 to go')
  await aria('not-started')
  await shot('not-started')
  await openSheet()
  await sheetSays('needs $300.00 this month')
  await sheetSays('$300.00 a month')
  await sheetSays('$1,200.00')
  await sheetSays('apr 10, 2027')
  await shot('not-started-sheet')
  await shut()

  // Part of this month's share, by hand.
  await app.stuff({ [FUND]: '100' })
  await app.tileIs(FUND, `${FUND}, $100.00 ${OF}, needs $200.00 this month`)
  await tileSays('$200.00 to go')

  // The rest of it, with fill to targets, which counts savings.
  await app.tick()
  await button('stuff', card).click()
  await rowSays(FUND, 'needs $200.00 this month')
  await button('fill to targets', stuffSheet).click()
  await said('every target is covered.')
  check((await app.amount('groceries').inputValue()) === '$300.00' && (await app.amount(FUND).inputValue()) === '$200.00', 'groceries gets its target and the goal the rest of this month\'s share')
  await rowSays(FUND, 'covered')
  await shot('fill-to-targets')
  await main().click()
  await celebrated('every envelope is stuffed for december 🎉')
  await shot('full-month')
  await app.closed()
  await app.tileIs(FUND, `${FUND}, $300.00 ${OF}, on track, $300.00 in this month`)
  await tileSays('on track')
  await openSheet()
  await sheetSays('on track, $300.00 in this month')
  await sheetSays('$300.00 a month')
  await shut()
  await aria('on-track')
  await shot('on-track')
  await app.readyIs('$1,400.00')

  // ---- crossing the goal by a stuffing, in a month already fully stuffed ----
  await quiet('reaching the goal')
  const reachedIt = `${FUND} reached its $1,200.00 goal 🎉`
  await app.tick()
  await button('stuff', card).click()
  await app.amount(FUND).click()
  await app.type(stuffSheet, '900')
  await button('done', stuffSheet).click()
  await rowSays(FUND, 'covered')
  await main().click()
  await celebrated(reachedIt)
  check((await confetti().count()) > 0 && (await confetti().first().isVisible()), 'confetti bursts, over the sheet that saved it')
  await shot('crossed-mid-burst')
  await app.closed()
  await aria('crossed')
  // The burst lets taps through: the tile under it opens at once, not once the words are gone.
  await app.tile(FUND).click({ timeout: 1000 }).catch(() => check(false, 'the confetti and the words let a tap through to the tile under them'))
  await sheet.waitFor()
  check((await celebration().count()) === 1, 'the words are said once')
  await sheetSays('goal reached')
  check(!(await sheet.getByText('pace', { exact: true }).count()), 'a reached goal has no pace to keep')
  await shut()
  await until(async () => (await confetti().count()) === 0, 'the confetti is over within about 1.5s')
  await shot('crossed-after')
  await app.tileIs(FUND, `${FUND}, $1,200.00 ${OF}, goal reached`)
  await tileSays('reached')
  await quiet('the undo')

  // ---- undo: back under the goal, and nothing to celebrate ----
  await app.tick()
  await undoLine.click()
  await app.tileIs(FUND, `${FUND}, $300.00 ${OF}, on track, $300.00 in this month`)
  await nothingCelebrates('undoing it')

  // ---- crossing by a move ----
  await app.stuff({ groceries: '900' })
  await app.move('900', 'groceries', FUND)
  await celebrated(reachedIt)
  await app.tileIs(FUND, `${FUND}, $1,200.00 ${OF}, goal reached`)
  await shot('crossed-by-a-move')
  await quiet('spending from it')

  // Back under it: no celebration for going down.
  await app.spend('100', { from: FUND })
  await app.tileIs(FUND, `${FUND}, $1,100.00 ${OF}, on track, $1,200.00 in this month`)
  await nothingCelebrates('spending from a reached goal')

  // ---- reduced motion: words, no confetti ----
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await app.move('100', 'groceries', FUND)
  await celebrated(reachedIt)
  check(!(await confetti().first().isVisible()), 'no confetti with reduced motion, only the words')
  await shot('reduced-motion')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await quiet('another tab')

  // ---- another tab's save celebrates there, not here ----
  await app.spend('100', { from: FUND })
  await quiet('the other tab')
  const other = await context.newPage()
  await other.goto(url)
  const there = app.on(other)
  await there.card.waitFor()
  await app.tick()
  await there.button('stuff', there.card).click()
  await there.amount(FUND).click()
  await there.type(there.stuffSheet, '100')
  await there.button('done', there.stuffSheet).click()
  await there.main().click()
  await until(async () => (await celebration(other).count()) === 1, 'the tab that saved it celebrates')
  await app.tileIs(FUND, `${FUND}, $1,200.00 ${OF}, goal reached`)
  check((await celebration().count()) === 0 && (await confetti().count()) === 0, 'this tab shows the goal reached and celebrates nothing')
  await other.close()

  // ---- reload: the goal stays reached, and nothing celebrates on load ----
  await page.reload()
  await card.waitFor()
  await app.tileIs(FUND, `${FUND}, $1,200.00 ${OF}, goal reached`)
  await nothingCelebrates('a reload')

  // ---- the goal date passes short of the goal ----
  await app.spend('200', { from: FUND })
  await app.tileIs(FUND, `${FUND}, $1,000.00 ${OF}, on track, $1,400.00 in this month`)
  await app.goTo('2027-04-11T09:00:00')
  await page.reload()
  await card.waitFor()
  await nothingCelebrates('the clock moving on')
  await app.tileIs(FUND, `${FUND}, $1,000.00 ${OF}, $200.00 short of the goal, which was due apr 10`)
  await tileSays('date passed')
  await aria('date-passed')
  await shot('date-passed')
  await openSheet()
  await sheetSays('$200.00 short of the goal, which was due apr 10')
  check(!(await sheet.getByText('pace', { exact: true }).count()), 'a goal past its date asks for nothing a month')
  const newDate = button('set a new date', sheet)
  await accentIs('set a new date')
  await shot('date-passed-sheet')
  await shut()

  // Fill to targets gives it nothing, and nothing says it is short. Money is short for a new goal.
  await app.makeEnvelope('new savings goal', { name: 'trip', 'goal amount': '600', 'save it by': '2027-06-30' })
  await app.tick()
  await button('stuff', card).click()
  await rowSays(FUND, 'date passed · $200.00 short of the goal')
  await rowSays('trip', 'needs $300.00 this month')
  await button('fill to targets', stuffSheet).click()
  await said('not enough for every target, so variable went first, then savings. trip is $200.00 short.')
  check((await app.amount(FUND).inputValue()) === '$0.00', 'the goal past its date gets nothing from fill to targets')
  check((await app.amount('groceries').inputValue()) === '$300.00' && (await app.amount('trip').inputValue()) === '$100.00', 'groceries first, then trip gets what is left')
  await shot('fill-short')
  // It can still be filled by typing.
  await button('clear all amounts', stuffSheet).click()
  await app.amount(FUND).click()
  await app.type(stuffSheet, '200')
  await rowSays(FUND, 'date passed · reaches the goal')
  await button('done', stuffSheet).click()
  await shot('typed-past-date')
  await button('close', stuffSheet).click()
  await app.closed()

  // The way out: a new date.
  await openSheet()
  await newDate.click()
  const form = app.dialog(`edit ${FUND}`)
  await form.getByLabel('save it by').fill('2027-06-11')
  await button('save', form).click()
  await form.waitFor({ state: 'detached' })
  await sheetSays('needs $100.00 this month')
  await sheetSays('$100.00 a month')
  await shot('new-date')
  await shut()
  await app.tileIs(FUND, `${FUND}, $1,000.00 saved of $1,200.00 goal by jun 11, 2027, needs $100.00 this month`)
  await tileSays('$100.00 to go')
  await aria('new-date-tile')
  await shot('new-date-tile')
}
