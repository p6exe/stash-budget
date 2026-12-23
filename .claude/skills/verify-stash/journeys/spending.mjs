// Feature: spending (see ../features/spending.md)
// The whole flow from income to envelopes to expenses, adding up after every step: the first expense
// and a repeat with their taps counted, overspending, switching kinds, double taps, an expense from
// an envelope's own sheet, one that is scheduled and the day it arrives.
import { driveApp } from '../scripts/app.mjs'

export const meta = { mode: 'preview' }

export default async function ({ page, url, shot, aria, check, until }) {
  const app = driveApp({ page, until }, '2026-12-20T12:00:00')
  const { top, main, plus, pot, button, card, undoLine } = app
  const cardSays = (text) => until(() => card.getByText(text, { exact: true }).isVisible(), `the card says "${text}"`)
  const potSays = async (side, text) => check((await pot(side).getAttribute('aria-label')) === text, `the ${side} card reads "${text}"`)
  const afterReload = async (dollars) => {
    await page.reload()
    await card.waitFor()
    await app.addsUp(dollars)
  }
  let taps = 0
  const tap = async (target) => {
    taps++
    await target.click()
  }

  await app.tick()
  await page.goto(url)
  await app.makeEnvelope('add groceries', { 'monthly target': '400' })
  await app.makeEnvelope('new envelope', { name: 'eating out' })
  await app.makeEnvelope('add rent', { 'bill amount': '701.42', 'due on the': '31' })
  await plus.click()
  check((await top.getAttribute('aria-labelledby')) && (await app.dialog('add income').isVisible()), '+ opens income while no envelope has had money')
  await button('close', top).click()
  await app.addIncome('1000')
  await app.addsUp('$1,000.00')
  await app.stuff({ groceries: '100', 'eating out': '20', rent: '701.42' })
  await app.addsUp('$1,000.00')
  await app.readyIs('$178.58')

  // The first expense: + , envelope, groceries, spend.
  await app.tick()
  await tap(plus)
  check(await app.dialog('add expense').isVisible(), '+ opens expense once an envelope has had money')
  check(await top.getByLabel('amount', { exact: true }).evaluate((el) => el === document.activeElement && el.inputMode === 'none'), 'the amount has focus and asks for no phone keyboard')
  check((await main().innerText()) === 'enter an amount', 'the button says what is missing')
  await aria('expense-empty')
  await shot('expense-empty')
  await app.type(top, '42.10')
  check((await main().innerText()) === 'choose an envelope', 'then that an envelope is')
  await tap(main())
  check(await app.dialog('choose envelope').isVisible(), 'which opens the picker')
  check(!(await top.getByText('ready to stuff').count()), 'without ready to stuff in it')
  await aria('picker')
  await shot('picker')
  await tap(top.getByRole('button', { name: 'groceries, $100.00' }))
  await until(async () => (await app.focused()).startsWith('envelope, groceries'), "focus is back on the envelope's card")
  await potSays('envelope', 'envelope, groceries, $57.90 left')
  await top.getByLabel('note').fill("trader joe's")
  await aria('expense')
  await shot('expense')
  await tap(button('spend $42.10', top))
  await app.closed()
  check(taps === 4, `the first expense took ${taps} taps besides the digits`)
  await cardSays('spent $42.10 from groceries')
  await cardSays('$42.10 spent')
  await app.tileIs('groceries', 'groceries, $57.90, 57% left')
  await until(async () => (await app.focused()).startsWith('ready to stuff'), 'focus is on the card heading')
  await app.addsUp('$957.90')
  await shot('spent')
  await afterReload('$957.90')

  // A repeat: + and spend, with a real double tap on spend.
  taps = 0
  await app.tick()
  await tap(plus)
  await potSays('envelope', 'envelope, groceries, $57.90 left')
  await app.type(top, '7.90')
  taps++
  await app.doubleTap(button('spend $7.90', top))
  await app.closed()
  check(taps === 2, `a repeat took ${taps} taps besides the digits`)
  await app.addsUp('$950.00')
  await app.tileIs('groceries', 'groceries, $50.00, 50% left')
  check((await page.getByRole('dialog').count()) === 0, 'the second tap opened nothing')

  // Undo it with a double tap: one save back, not two.
  await app.doubleTap(undoLine, 350)
  await app.addsUp('$957.90')
  await cardSays('spent $42.10 from groceries')
  await new Promise((r) => setTimeout(r, 600))
  await app.addsUp('$957.90')
  await until(async () => (await card.getByRole('status').textContent()) === 'undone. $7.90 is back in groceries', 'the undo is spoken')

  // Nothing on the form moves while typing, whatever it has to say, and nothing is cut off.
  await plus.click()
  const places = () =>
    top.evaluate((d) =>
      [...d.querySelectorAll('input[aria-label], button, [role=group], label')]
        .filter((el) => !el.closest('[class*=lineRow]'))
        .map((el) => [el.getAttribute('aria-label')?.split(',')[0] ?? el.textContent.slice(0, 5), el.getBoundingClientRect()].map((v) => (typeof v === 'string' ? v.replace(/\$.*/, '') : [v.x, v.y, v.height].map(Math.round).join())).slice(1).join())
        .join(' '),
    )
  const overflow = () => top.evaluate((d) => [...d.querySelectorAll('*')].filter((el) => el.getBoundingClientRect().right > innerWidth + 0.5).length + (d.scrollWidth > d.clientWidth ? 1 : 0))
  await app.atRest()
  const still = await places()
  for (const key of ['5', '9', '00', '00', '00', '0']) {
    await app.press(top, key)
    check((await places()) === still, `nothing moved at ${await top.getByLabel('amount', { exact: true }).inputValue()}`)
  }
  check((await overflow()) === 0, 'nothing runs off the side')
  await shot('expense-huge')
  await top.getByLabel('amount', { exact: true }).press('Delete')
  const small = await top.locator('button, input, label').evaluateAll((all) => all.filter((el) => el.getBoundingClientRect().height < 44).map((el) => el.getAttribute('aria-label') ?? el.textContent))
  check(small.length === 0, `everything you can press is at least 44px tall${small.length ? `: ${small.join(', ')}` : ''}`)

  // Overspending is said before saving and allowed.
  await app.type(top, '32')
  await app.pick('envelope', 'eating out')
  await potSays('envelope', 'envelope, eating out, overspent by $12.00')
  check(await top.getByRole('status').getByText('this overspends eating out', { exact: true }).count(), 'VoiceOver is told too')
  await aria('overspending')
  await shot('overspending')
  // Switching kinds keeps everything, and comes back to the same.
  await top.getByLabel('note').fill('pizza')
  await app.kind('income')
  check((await app.dialog('add income').isVisible()) && (await main().innerText()) === 'add $32.00' && (await top.getByLabel('note').inputValue()) === 'pizza', 'income has the same amount and note')
  await app.kind('move')
  await potSays('from', 'from, eating out, has $20.00')
  await potSays('to', 'to, not chosen')
  check((await main().innerText()) === 'choose where to', 'move keeps the envelope and asks for the other side')
  await top.getByRole('radio', { name: 'move' }).press('ArrowLeft')
  await until(() => app.dialog('add expense').isVisible(), 'arrow keys switch kinds')
  await potSays('envelope', 'envelope, eating out, overspent by $12.00')
  await app.tick()
  await button('spend $32.00', top).click()
  await app.closed()
  await app.tileIs('eating out', 'eating out, −$12.00, overspent by $12.00')
  await app.addsUp('$925.90')
  await shot('overspent-tile')
  await afterReload('$925.90')

  // From the envelope's own sheet, and back to it.
  await app.tile('groceries').click()
  const sheet = app.dialog('groceries')
  await button('expense', sheet).click()
  await potSays('envelope', 'envelope, groceries, $57.90 left')
  await app.type(top, '10')
  await app.tick()
  await app.doubleTap(button('spend $10.00', top))
  await sheet.waitFor()
  await until(() => sheet.getByText('$47.90', { exact: true }).isVisible(), 'back on the envelope, now $47.90')
  check((await page.getByRole('dialog').count()) === 1, 'the second tap pressed nothing on it')
  await until(() => app.entry('spent $10.00 from groceries').isVisible(), 'with the expense in its transactions')
  check(await undoLine.last().isVisible(), 'and its undo')
  await shot('envelope-after')
  await button('close', sheet).click()
  await app.closed()
  await app.addsUp('$915.90')

  // Scheduled: it counts for nothing until its day.
  await plus.click()
  await app.type(top, '701.42')
  await app.pick('envelope', 'rent')
  await top.getByLabel('date').fill('2026-12-24')
  check((await app.line()) === 'scheduled. it counts from dec 24, not before', 'the line says it is scheduled')
  await potSays('envelope', 'envelope, rent, $701.42 left')
  await shot('schedule')
  await app.tick()
  await app.doubleTap(button('schedule $701.42', top))
  await app.closed()
  await cardSays('scheduled $701.42 from rent for dec 24')
  await app.tileIs('rent', 'rent, $701.42, funded, due dec 31')
  await app.addsUp('$915.90')
  await afterReload('$915.90')
  await app.goTo('2026-12-24T09:00:00')
  await page.reload()
  await card.waitFor()
  await app.tileIs('rent', 'rent, $0.00, paid for december')
  await app.addsUp('$214.48')
  check((await undoLine.count()) === 0, "yesterday's save cannot be undone")
  await aria('its-day')
  await shot('its-day')

  // A day in the past counts at once, and one years away can't be saved.
  await plus.click()
  await app.type(top, '5')
  await app.pick('envelope', 'groceries')
  await top.getByLabel('date').fill('2062-12-01')
  check((await app.line()) === 'pick a date within a year of today' && (await main().getAttribute('aria-disabled')) === 'true', 'a date years away is refused')
  await shot('far-date')
  await top.getByLabel('date').fill('2026-12-18')
  check((await app.line()) === 'counted from dec 18', 'a past day says so')
  await app.tick()
  await button('spend $5.00', top).click()
  await app.closed()
  await cardSays('spent $5.00 from groceries, dated dec 18')
  await app.addsUp('$209.48')

  // Opened from the Home Screen an iPhone 15 is 852px tall with insets. 664px is Safari, which has none.
  await page.setViewportSize({ width: 393, height: 852 })
  await page.reload() // WebKit here keeps the old 100dvh until the page loads again
  await page.addStyleTag({ content: ':root{--safe-top:59px;--safe-bottom:34px}' })
  await plus.click()
  await app.atRest()
  const box = await main().boundingBox()
  check(box.y + box.height <= page.viewportSize().height - 34, 'the button is clear of the home bar')
  const pad = await top.getByRole('group', { name: /keypad/ }).boundingBox()
  const field = await pot('envelope').boundingBox()
  check(field.y + field.height < pad.y, 'and the envelope is clear of the keypad')
  const note = await top.getByRole('textbox', { name: 'note' }).boundingBox()
  check(note.y + note.height < pad.y, 'and so are the date and note')
  await shot('insets')
}
