// Feature: stuffing (see ../features/stuffing.md)
// Stuffs a small budget by hand and with each quick fill, runs short and over, double taps stuff
// and undo, stuffs from an envelope's sheet, archives and brings back, races two tabs for the same
// money, and reaches "more stuffed than came in" by moving the clock.
import { driveApp } from '../scripts/app.mjs'

export const meta = { mode: 'preview' }

const cents = (text) => {
  const digits = Number(text.replace(/[^\d]/g, ''))
  return /^[-−]/.test(text) ? -digits : digits
}

export default async function ({ page, context, url, shot, aria, check, until, log }) {
  const app = driveApp({ page, until }, '2026-12-20T12:00:00')
  const { card, stuffSheet, button, amount, row } = app
  const main = (root = stuffSheet) => root.getByRole('button', { name: /^stuff \$|^choose some amounts$/ })
  const fill = (name) => button(name, stuffSheet).click()
  const typeInto = async (name, dollars) => {
    await amount(name).click()
    await app.type(stuffSheet, dollars)
  }
  const openStuff = async () => {
    await app.tick()
    await button('stuff', card).click()
    await stuffSheet.waitFor()
  }
  const stuff = async () => {
    await main().click()
    await stuffSheet.waitFor({ state: 'detached' })
  }
  const amounts = async (...names) => {
    const all = []
    for (const name of names) all.push(await amount(name).inputValue())
    return all.join(' ')
  }
  const said = (text) => until(() => stuffSheet.getByRole('status').getByText(text, { exact: true }).isVisible(), `the sheet says "${text}"`)
  const leftIs = (text) => until(async () => (await stuffSheet.getByRole('paragraph').first().innerText()) === text, `"${text}"`)
  const cardSays = (text) => until(() => card.getByText(text, { exact: true }).isVisible(), `the card says "${text}"`)
  const onHeading = () => until(async () => (await app.focused()).startsWith('ready to stuff'), 'focus is on the card heading')
  // Every dollar that came in is either ready or on a tile, and each group header is its tiles' sum.
  const agree = async (cameIn) => {
    const groups = await page.getByRole('region', { name: / envelopes / }).evaluateAll((sections) =>
      sections.map((s) => ({
        total: s.querySelector('h2').textContent,
        tiles: [...s.querySelectorAll('button[aria-label*=", "]')].map((b) => b.getAttribute('aria-label').split(', ')[1].split(' ')[0]),
      })),
    )
    const totals = groups.map((g) => cents(g.total.match(/[-−]?\$[\d,.]+/)[0]))
    check(groups.length === 3 && groups.every((g, i) => g.tiles.reduce((t, a) => t + cents(a), 0) === totals[i]), `each group header is the sum of its tiles: ${groups.map((g) => g.total).join(' | ')}`)
    const ready = cents((await app.ready()).replace('ready to stuff ', ''))
    check(ready + totals.reduce((a, b) => a + b, 0) === cents(cameIn), `ready and the groups add up to the ${cameIn} that came in`)
  }

  await app.tick()
  await page.goto(url)
  await app.makeEnvelope('add groceries', { 'monthly target': '400' })
  await app.makeEnvelope('new envelope', { name: 'eating out' })
  await app.makeEnvelope('add rent', { 'bill amount': '701.42', 'due on the': '31' })
  await app.makeEnvelope('new bill', { name: 'phone bill', 'bill amount': '12.50', 'due on the': '28' })
  await app.makeEnvelope('add emergency fund', { 'goal amount': '5000', 'save it by': '2027-06-11' })
  await app.addIncome('1000')
  await app.readyIs('$1,000.00')
  await shot('ready')

  // With nothing but envelopes: every row at zero, and no keypad until a row is tapped.
  await openStuff()
  check((await amounts('groceries', 'eating out', 'rent', 'phone bill', 'emergency fund')) === '$0.00 $0.00 $0.00 $0.00 $0.00', 'every amount starts at $0.00')
  check((await main().innerText()) === 'choose some amounts' && (await main().getAttribute('aria-disabled')) === 'true', 'nothing to save yet')
  check(!(await stuffSheet.getByRole('group', { name: /keypad/ }).count()), 'no keypad until an amount is tapped')
  check(!(await button('like last month', stuffSheet).count()), 'no "like last month" without a last month')
  await aria('empty-plan')
  await shot('empty-plan')

  // Short of money: bills first, by due date, then variable; savings gets nothing.
  await fill('fill to targets')
  await said('not enough for every target, so bills went first, then variable, then savings. groceries is $113.92 short, emergency fund got nothing.')
  check((await amounts('phone bill', 'rent', 'groceries', 'emergency fund')) === '$12.50 $701.42 $286.08 $0.00', 'bills are covered and groceries gets what is left')
  await leftIs('$0.00 left to stuff')
  await shot('short')
  await fill('fill to targets')
  check((await amounts('phone bill', 'rent', 'groceries', 'emergency fund')) === '$12.50 $701.42 $286.08 $0.00', 'a second press changes nothing')

  // A typed amount stays, and the fill works around it.
  await typeInto('eating out', '50')
  await leftIs('$50.00 more than you have')
  check(await row('eating out').getByText('will have $50.00').isVisible(), 'the row says what it will have')
  await shot('keypad-over')
  await app.atRest()
  const key = await button('0', stuffSheet).boundingBox()
  const view = page.viewportSize()
  check(key.y + key.height <= view.height, 'the keypad is fully on screen')
  const rowBox = await amount('eating out').boundingBox()
  const padBox = await stuffSheet.getByRole('group', { name: 'eating out amount keypad' }).boundingBox()
  check(rowBox.y + rowBox.height < padBox.y, 'the row being typed into is clear of the keypad')
  await button('done', stuffSheet).click()
  check(await stuffSheet.getByText('lower an amount or add income first.').isVisible(), 'over: the sheet says what to do')
  check((await main().getAttribute('aria-disabled')) === 'true', 'over: stuff is not available')
  // force: Playwright itself refuses to click an aria-disabled button. A finger doesn't.
  await main().click({ force: true })
  check(await stuffSheet.isVisible(), 'over: pressing it saves nothing')
  await aria('over')
  await shot('over')
  await fill('fill to targets')
  await leftIs('$0.00 left to stuff')
  check((await amounts('eating out', 'groceries')) === '$50.00 $236.08', 'the typed $50.00 stays and groceries makes room')
  const small = await stuffSheet.locator('button, input').evaluateAll((all) => all.filter((el) => el.getBoundingClientRect().height < 44).map((el) => el.getAttribute('aria-label') ?? el.textContent))
  check(small.length === 0, `everything you can press is at least 44px tall${small.length ? `: ${small.join(', ')}` : ''}`)

  // A real double tap on stuff saves once and opens nothing behind it.
  await main().dblclick()
  await stuffSheet.waitFor({ state: 'detached' })
  await app.readyIs('$0.00')
  await onHeading()
  check((await page.getByRole('dialog').count()) === 0, 'the second tap opened nothing')
  await cardSays('all stuffed ✓')
  await cardSays('put $1,000.00 into 4 envelopes')
  await app.tileIs('rent', 'rent, $701.42, funded, due dec 31')
  await app.tileIs('groceries', 'groceries, $236.08, 100% left')
  await app.tileIs('emergency fund', 'emergency fund, $0.00 saved of $5,000.00 goal by jun 11, 2027, needs $833.34 this month')
  await agree('$1,000.00')
  check((await card.getByRole('list').innerText()).replace(/\s+/g, ' ') === 'variable $286.08 fixed $713.92 spent $0.00', 'the bar is worded: variable, fixed, spent')
  await aria('done')
  await shot('done')

  // Saved: a reload shows the same.
  await page.reload()
  await app.readyIs('$0.00')
  await app.tileIs('rent', 'rent, $701.42, funded, due dec 31')
  await agree('$1,000.00')

  // Undo the stuffing with a double tap: the income before it stays. Then undo that too.
  const undo = card.getByRole('button', { name: /^undo: / })
  await app.doubleTap(undo, 350)
  await app.readyIs('$1,000.00')
  await app.tileIs('rent', 'rent, $0.00, due dec 31, needs $701.42')
  await cardSays('added $1,000.00')
  await agree('$1,000.00')
  await undo.click()
  await app.readyIs('$0.00')
  await cardSays('add your first income, then split it across your envelopes.')

  // Enough for everything: targets, then split evenly gives every dollar an envelope.
  await app.addIncome('2000')
  await openStuff()
  await fill('fill to targets')
  await said('every target is covered.')
  await leftIs('$52.74 left to stuff')
  await fill('split evenly')
  await said('split evenly. bills stop at what they need.')
  await leftIs('$0.00 left to stuff')
  check((await amounts('groceries', 'eating out', 'rent', 'phone bill', 'emergency fund')) === '$417.58 $17.58 $701.42 $12.50 $850.92', 'the $52.74 left is split three ways, bills capped')
  await shot('split')
  await stuff()
  await app.tileIs('emergency fund', 'emergency fund, $850.92 saved of $5,000.00 goal by jun 11, 2027, on track, $850.92 in this month')
  await agree('$2,000.00')

  // By hand, from the envelope's own sheet, and back to it.
  await app.addIncome('300')
  await app.tick()
  await app.tile('eating out').click()
  const envelope = app.dialog('eating out')
  await shot('envelope-sheet')
  await button('stuff', envelope).click()
  await stuffSheet.waitFor()
  check((await app.focused()) === 'eating out amount', "it opens on that envelope's amount")
  await shot('from-envelope')
  await button('the rest, $300.00', stuffSheet).click()
  check((await amount('eating out').inputValue()) === '$300.00', '"the rest" takes everything left')
  check((await app.focused()) === 'eating out amount', 'and focus stays on the amount')
  await app.press(stuffSheet, 'delete last digit', 'delete last digit', 'delete last digit')
  await app.type(stuffSheet, '120')
  check((await amount('eating out').inputValue()) === '$30,120.00', 'typing goes on from what is there')
  await amount('eating out').click()
  await app.type(stuffSheet, '120.25')
  check((await amount('eating out').inputValue()) === '$120.25', 'tapping the amount again types over it')
  await page.keyboard.press('Enter')
  check((await app.focused()) === 'rent amount', 'enter goes on to the next amount')
  await button('done', stuffSheet).click()
  check((await app.focused()) === 'stuff $120.25', 'done puts focus on the stuff button')
  await app.doubleTap(main())
  await envelope.waitFor()
  await until(async () => (await stuffSheet.count()) === 0, 'the stuff sheet is gone')
  check((await page.getByRole('dialog').count()) === 1 && (await button('archive', envelope).isVisible()), 'the second tap pressed nothing on the sheet behind it')
  await until(() => envelope.getByText('$137.83').first().isVisible(), 'back on the envelope, now $137.83')
  await button('close', envelope).click()
  await app.readyIs('$179.75')
  await cardSays('$2,300.00 came in this month, $2,120.25 stuffed')
  await cardSays('put $120.25 into eating out')
  await agree('$2,300.00')

  // Archive gives the money back and the envelope needs it all again once it returns.
  await app.tick()
  await app.tile('groceries').click()
  await button('archive', app.dialog('groceries')).click()
  await app.dialog('groceries').waitFor({ state: 'detached' })
  await app.readyIs('$597.33')
  await cardSays('$2,300.00 came in this month, $2,120.25 stuffed, $417.58 came back')
  await page.getByRole('button', { name: /^arrange envelopes/ }).click()
  const arrange = app.dialog('arrange envelopes')
  await button('bring back groceries', arrange).click()
  await until(() => arrange.getByText('groceries is back, last in variable envelopes').isVisible(), 'groceries is back')
  await button('close', arrange).click()
  await openStuff()
  check(await row('groceries').getByText('needs $400.00', { exact: true }).isVisible(), 'groceries needs its whole $400.00 again')
  await button('close', stuffSheet).click()
  await stuffSheet.waitFor({ state: 'detached' })
  await app.tile('groceries').click()
  await until(() => app.dialog('groceries').getByText('moved out').isVisible(), 'its sheet shows what moved out')
  await shot('brought-back')
  await button('close', app.dialog('groceries')).click()

  // Two tabs plan the same $597.33 and save together: one wins, and ready never goes below zero.
  const other = await context.newPage()
  await other.goto(url)
  const second = app.on(other)
  await until(async () => (await second.ready()) === 'ready to stuff $597.33', 'the second tab shows $597.33')
  await openStuff()
  await typeInto('groceries', '400')
  await button('done', stuffSheet).click()
  await second.button('stuff', second.card).click()
  await second.stuffSheet.waitFor()
  await second.amount('eating out').click()
  await second.type(second.stuffSheet, '500')
  await second.button('done', second.stuffSheet).click()
  await Promise.all([main(), main(second.stuffSheet)].map((b) => b.click({ force: true })))
  const open = async () => [await stuffSheet.count(), await second.stuffSheet.count()]
  await until(async () => (await open()).join() === '0,1' || (await open()).join() === '1,0', 'one tab saved and closed, the other is still open')
  const [loser, sheet] = (await open())[0] ? [page, stuffSheet] : [other, second.stuffSheet]
  await until(() => sheet.getByText(/^\$[\d.]+ more than you have$/).isVisible(), 'the other sees at once that its plan no longer fits')
  const refusal = await sheet.getByRole('alert').allInnerTexts()
  log(`the store's refusal, if it was asked: ${refusal.join(' ') || '(blocked before asking)'}`)
  check((await main(sheet).getAttribute('aria-disabled')) === 'true', 'and cannot save it')
  await aria('race-loser')
  await button('close', sheet).click()
  const won = loser === page ? '$97.33' : '$197.33'
  await app.readyIs(won)
  await until(async () => (await second.ready()) === `ready to stuff ${won}`, 'both tabs agree')
  await agree('$2,300.00')
  await other.close()

  // Next month: last month's amounts come back with one press.
  await app.goTo('2027-01-05T09:00:00')
  await page.reload()
  await app.readyIs(won)
  await app.addIncome('3000')
  await openStuff()
  await fill('like last month')
  await said('the same as last month.')
  check((await amounts('rent', 'phone bill', 'emergency fund')) === '$701.42 $12.50 $850.92', "december's amounts are filled in")
  await shot('like-last-month')
  // Stand in for the iPhone's insets, as in shell.mjs: keypad and button stay clear of the home bar.
  const insets = await page.addStyleTag({ content: ':root{--safe-top:59px;--safe-bottom:34px}' })
  const bottom = async (el) => el.boundingBox().then((b) => b.y + b.height)
  check((await bottom(main())) <= page.viewportSize().height - 34, 'stuff is clear of the home bar')
  await amount('emergency fund').click()
  check((await bottom(button('0', stuffSheet))) <= page.viewportSize().height - 34, 'the keypad is clear of the home bar')
  await app.atRest()
  const last = await amount('emergency fund').boundingBox()
  check(last.y + last.height < (await stuffSheet.getByRole('group', { name: /keypad/ }).boundingBox()).y, 'the last row comes out from under the keypad')
  await shot('insets')
  await insets.evaluate((el) => el.remove())
  await button('clear all amounts', stuffSheet).click()
  check((await main().innerText()) === 'choose some amounts', 'clear empties the plan')
  check((await app.focused()) === 'choose some amounts', 'clear moves focus on, since it goes away')
  await fill('like last month')
  await stuff()
  await app.tileIs('rent', "rent, $1,402.84, december's bill isn't marked paid, $701.42")
  await agree('$5,300.00')

  // A clock set back can hide a stuffing that counts again tomorrow: the card says so in words.
  const stuffTheRest = async () => {
    await openStuff()
    await fill('split evenly')
    await stuff()
    await app.readyIs('$0.00')
  }
  await app.goTo('2027-01-06T09:00:00')
  await page.reload()
  await app.card.waitFor()
  await stuffTheRest()
  await app.goTo('2027-01-05T10:00:00')
  await page.reload()
  await until(async () => !(await app.ready()).endsWith('$0.00'), 'a day earlier the money is ready again')
  await stuffTheRest()
  await app.goTo('2027-01-06T10:00:00')
  await page.reload()
  await until(() => card.getByText(/^you've stuffed \$[\d,.]+ more than came in\. add income to even it out, or take some back from an envelope\.$/).isVisible(), 'the card says more was stuffed than came in')
  check(!(await button('stuff', card).count()), 'no stuff button below zero')
  await aria('card-over')
  await shot('card-over')
}
