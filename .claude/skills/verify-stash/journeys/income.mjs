// Feature: income (see ../features/income.md)
// Adds income from the card and from +, by keypad, keyboard and paste, for today, a past day and a
// coming one; double taps add and undo; undoes back to nothing; and moves the clock to the day
// scheduled income arrives.
import { driveApp } from '../scripts/app.mjs'

export const meta = { mode: 'preview' }

export default async function ({ page, context, url, shot, aria, check, until, log }) {
  const app = driveApp({ page, until }, '2026-12-20T12:00:00')
  const { card, addSheet, button } = app
  const amountField = addSheet.getByLabel('amount', { exact: true })
  const typed = () => amountField.inputValue()
  const save = (root = addSheet) => root.getByRole('button', { name: /^(add|schedule) \$|^enter an amount$|^pick another date$/ })
  const cardSays = (text) => until(() => card.getByText(text, { exact: true }).isVisible(), `the card says "${text}"`)
  const spoken = async () => (await card.getByRole('status').textContent()) ?? ''
  const onHeading = () => until(async () => (await app.focused()).startsWith('ready to stuff'), 'focus is on the card heading')

  await app.tick()
  await page.goto(url)
  await card.waitFor()
  await app.readyIs('$0.00')
  await cardSays('add your first income, then split it across your envelopes.')
  check(!(await button('stuff', card).count()), 'no stuff button with nothing ready')
  await aria('start')
  await shot('start')

  // The sheet opens ready to type, with no phone keyboard.
  await button('+ income', card).click()
  await addSheet.waitFor()
  check(await amountField.evaluate((el) => el === document.activeElement && el.inputMode === 'none'), 'the amount has focus and asks for no phone keyboard')
  check((await save().getAttribute('aria-disabled')) === 'true', '"enter an amount" cannot save yet')
  await shot('add-empty')

  // Keypad, then a hardware keyboard, then paste, in cents.
  await app.press(addSheet, '2', '00', '00', '0')
  check((await typed()) === '$2,000.00', '2, 00, 00, 0 types $2,000.00')
  check(await amountField.evaluate((el) => el === document.activeElement), 'the keypad leaves focus on the amount')
  await button('delete last digit', addSheet).click()
  check((await typed()) === '$200.00', 'one press of delete takes one digit')
  await page.keyboard.type('5')
  await page.keyboard.press('Backspace')
  await page.keyboard.type('0x')
  check((await typed()) === '$2,000.00', 'a hardware keyboard types and deletes digits, and letters do nothing')
  await amountField.evaluate((el) => {
    const data = new DataTransfer()
    data.setData('text', '$12.50')
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  })
  check((await typed()) === '$12.50', 'pasted money replaces the amount')
  await app.atRest()
  const backspace = await button('delete last digit', addSheet).boundingBox()
  await page.mouse.move(backspace.x + 20, backspace.y + 20)
  await page.mouse.down()
  await until(async () => (await typed()) === '$0.00', 'holding delete clears the amount')
  await page.mouse.up()
  await app.type(addSheet, '2000')

  const small = await addSheet.locator('button, input, label').evaluateAll((all) => all.filter((el) => el.getBoundingClientRect().height < 44).map((el) => el.getAttribute('aria-label') ?? el.textContent))
  check(small.length === 0, `everything you can press is at least 44px tall${small.length ? `: ${small.join(', ')}` : ''}`)
  await aria('add-today')
  await shot('add-today')

  // A real double tap on add, right where the + of the tab bar is behind the sheet.
  await app.atRest()
  const plus = await page.locator('nav').getByRole('button', { name: 'add', exact: true, includeHidden: true }).boundingBox()
  const add = await save().boundingBox()
  const spot = { x: plus.x + plus.width / 2, y: Math.min(plus.y + plus.height - 4, add.y + add.height / 2) }
  check(spot.y > plus.y && spot.y > add.y && spot.y < add.y + add.height, 'the double tap lands on both the save button and the + behind it')
  await page.mouse.click(spot.x, spot.y)
  await new Promise((r) => setTimeout(r, 180))
  await page.mouse.click(spot.x, spot.y)
  await addSheet.waitFor({ state: 'detached' })
  await app.readyIs('$2,000.00')
  await cardSays('$2,000.00 came in this month')
  await onHeading()
  check((await page.getByRole('dialog').count()) === 0, 'the second tap opened nothing')
  await cardSays('added $2,000.00')
  await aria('ready-no-envelopes')
  await shot('ready-no-envelopes')

  // + on the other tab adds income too, and saving comes back to the card.
  await page.getByRole('link', { name: 'overview' }).or(page.getByRole('button', { name: 'overview' })).first().click()
  await app.tick()
  await page.locator('nav').getByRole('button', { name: 'add', exact: true }).click()
  await addSheet.waitFor()
  await app.type(addSheet, '800')
  await addSheet.getByLabel('date').fill('2062-12-24')
  await addSheet.getByText('pick a date within a year of today').waitFor()
  check((await save().getAttribute('aria-disabled')) === 'true', 'a date years away cannot be saved')
  await shot('add-far-date')
  await addSheet.getByLabel('date').fill('2026-12-24')
  await addSheet.getByLabel('note').fill('paycheck')
  await addSheet.getByText('scheduled. it counts from dec 24, not before').waitFor()
  check(await button('schedule $800.00', addSheet).isVisible(), 'the button says schedule, not add')
  await aria('add-scheduled')
  await shot('add-scheduled')
  await button('schedule $800.00', addSheet).dblclick()
  await addSheet.waitFor({ state: 'detached' })
  await cardSays('$800.00 more on dec 24')
  await app.readyIs('$2,000.00')
  await cardSays('scheduled $800.00 for dec 24')
  await onHeading()

  // A past day counts at once.
  await app.addIncome('500', { date: '2026-12-18' })
  await app.readyIs('$2,500.00')
  await cardSays('added $500.00, dated dec 18')
  await shot('ready')

  // It is saved, and a second tab has it.
  await page.reload()
  await app.readyIs('$2,500.00')
  const tab = await context.newPage()
  await tab.goto(url)
  await until(async () => (await app.on(tab).ready()) === 'ready to stuff $2,500.00', 'a second tab shows the same amount')

  // A double tap on undo takes back one save, not two. The taps are far enough apart for the first
  // undo to be written and the save before it to be next in line.
  const undo = card.getByRole('button', { name: /^undo: / })
  await app.doubleTap(undo, 350)
  await app.readyIs('$2,000.00')
  await until(async () => (await spoken()).startsWith('undone. $500.00 '), 'undoing the $500.00 is spoken')
  // Nothing to wait for when nothing should happen: give a second undo time to show, then look.
  await new Promise((r) => setTimeout(r, 600))
  check(await card.getByText('scheduled $800.00 for dec 24').isVisible(), 'the second tap undid nothing: the $800.00 is next in line')
  check(await card.getByText('$800.00 more on dec 24').isVisible(), 'and still on its way')
  await until(async () => (await app.on(tab).ready()) === 'ready to stuff $2,000.00', 'the second tab follows the undo')
  await tab.close()
  await undo.click()
  await cardSays('added $2,000.00')
  check(!(await card.getByText('$800.00 more on dec 24').count()), 'undoing scheduled income takes its line away')
  await until(async () => (await spoken()) === 'undone. $800.00 is no longer scheduled', 'the undo is spoken')
  await undo.focus()
  await page.keyboard.press('Enter')
  await app.readyIs('$0.00')
  await until(async () => (await undo.count()) === 0, 'nothing is left to undo')
  await onHeading()

  // Only scheduled income: the card waits, then the day comes.
  await app.addIncome('800', { date: '2026-12-24' })
  await cardSays('$800.00 comes in on dec 24')
  await app.readyIs('$0.00')
  await shot('waiting')
  await app.goTo('2026-12-24T09:00:00')
  await page.reload()
  await app.readyIs('$800.00')
  await cardSays('$800.00 came in this month')
  check((await undo.count()) === 0, "yesterday's save cannot be undone")
  log(await card.ariaSnapshot())
}
