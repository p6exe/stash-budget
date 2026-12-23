// Feature: envelopes (see ../features/envelopes.md)
// Builds the screenshots' envelope list through the UI (starter tiles, add tiles, the form and its
// errors), then edits, arranges, archives and brings back, reloads, watches a second tab follow,
// and moves the clock forward so a bill made after its due day turns overdue a month later.
export const meta = { mode: 'preview' }

// The page clock is environment emulation, like the color scheme: the app reads today's date
// from the device, and this pins it so the dates on screen are the same on every run.
const DEC_20 = new Date('2026-12-20T12:00:00')
const JAN_19 = new Date('2027-01-19T12:00:00')

export default async function ({ page, context, url, shot, aria, check, until, log }) {
  await page.clock.setFixedTime(DEC_20)
  await page.goto(url)
  await page.getByRole('heading', { level: 2, name: 'no envelopes yet' }).waitFor()

  const group = (name, p = page) => p.getByRole('region', { name: new RegExp(`^${name}`) })
  // A tile's accessible name is "<name>, <amount>, <status>"; starter and add tiles have no comma.
  const tiles = (name, p = page) =>
    group(name, p)
      .getByRole('button')
      .evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label') ?? '').filter((label) => label.includes(',')))
  const names = async (name, p = page) => (await tiles(name, p)).map((label) => label.split(',')[0])
  const tile = (name, p = page) => p.getByRole('button', { name: new RegExp(`^${name},`) })
  const focusedName = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '')

  // New user: every group shows, with starters for each.
  for (const g of ['variable envelopes', 'fixed envelopes', 'savings envelopes']) check(await group(g).isVisible(), `${g} shows with no envelopes`)
  const order = await page.getByRole('main').getByRole('region').evaluateAll((regions) => regions.map((r) => r.getAttribute('aria-label') ?? document.getElementById(r.getAttribute('aria-labelledby')).textContent))
  check(order[0].startsWith('ready to stuff') && order.length === 4, 'the budget card comes first, above the groups')
  for (const starter of ['groceries', 'eating out', 'fun money', 'rent', 'phone bill', 'emergency fund'])
    check(await page.getByRole('button', { name: `add ${starter}` }).isVisible(), `starter tile "add ${starter}"`)
  check(await page.getByRole('button', { name: 'new envelope' }).isVisible(), 'variable group ends in "new envelope"')
  check(!(await page.getByRole('button', { name: /^arrange envelopes/ }).isVisible()), 'no arrange button before the first envelope')
  await aria('new-user')
  await shot('new-user')

  const form = (title) => page.getByRole('dialog', { name: title })
  const save = async (dialog) => {
    await dialog.getByRole('button', { name: 'save', exact: true }).click()
    await dialog.waitFor({ state: 'detached' })
  }
  const pickEmoji = async (dialog, emoji) => {
    await dialog.getByRole('button', { name: /^choose emoji/ }).click()
    await dialog.getByRole('radiogroup', { name: 'emoji' }).locator(`input[value="${emoji}"]`).check()
  }

  // A starter opens the form filled in; saving puts focus on the new tile.
  await page.getByRole('button', { name: 'add groceries' }).click()
  let dialog = form('new envelope')
  await dialog.waitFor()
  check((await dialog.getByLabel('name').inputValue()) === 'groceries', 'the groceries starter fills in the name')
  await dialog.getByLabel('monthly target').fill('100')
  await shot('groceries-form')
  await save(dialog)
  await until(async () => (await focusedName()).startsWith('groceries,'), 'focus lands on the new tile')
  check(!(await page.getByRole('button', { name: 'add eating out' }).isVisible()), 'starters leave a group once it has an envelope')

  // Errors: say what is wrong under each field and focus the first.
  await page.getByRole('button', { name: 'new envelope' }).click()
  dialog = form('new envelope')
  await dialog.waitFor()
  await dialog.getByLabel('monthly target').fill('12.505')
  await dialog.getByRole('button', { name: 'save', exact: true }).click()
  await dialog.getByText('give it a name').waitFor()
  check(await dialog.getByText("that doesn't look like an amount").isVisible(), 'a third decimal is refused in words')
  check(await dialog.getByLabel('name').evaluate((el) => el === document.activeElement && el.getAttribute('aria-invalid') === 'true'), 'the empty name is focused and marked invalid')
  check((await dialog.getByLabel('name').getAttribute('aria-describedby')) !== null, 'the name field points at its error')
  await aria('form-errors')
  await shot('form-errors')
  await dialog.getByLabel('name').fill('fun money')
  await dialog.getByLabel('monthly target').fill('50')
  await pickEmoji(dialog, '🎉')
  await save(dialog)

  const variable = [
    ['credit card', '💳', '450'],
    ['eating out', '🍽️', ''],
  ]
  for (const [name, emoji, target] of variable) {
    await page.getByRole('button', { name: 'new envelope' }).click()
    dialog = form('new envelope')
    await dialog.getByLabel('name').fill(name)
    await pickEmoji(dialog, emoji)
    if (target) await dialog.getByLabel('monthly target').fill(target)
    await save(dialog)
  }

  // Rent's starter is due on the 1st; this rent is due on the 31st.
  await page.getByRole('button', { name: 'add rent' }).click()
  dialog = form('new bill')
  await dialog.waitFor()
  check((await dialog.getByLabel('due on the').inputValue()) === '1', 'the rent starter is due on the 1st')
  await dialog.getByLabel('bill amount').fill('701.42')
  await dialog.getByLabel('due on the').selectOption('31')
  check(await dialog.getByText("in shorter months it's the last day").isVisible(), 'a day after the 28th explains shorter months')
  await save(dialog)
  for (const [name, emoji, bill, day] of [
    ['phone bill', '📱', '12.50', '18'],
    ['student loan', '🎓', '75', '30'],
  ]) {
    await page.getByRole('button', { name: 'new bill' }).click()
    dialog = form('new bill')
    await dialog.getByLabel('name').fill(name)
    await pickEmoji(dialog, emoji)
    await dialog.getByLabel('bill amount').fill(bill)
    await dialog.getByLabel('due on the').selectOption(day)
    await save(dialog)
  }

  await page.getByRole('button', { name: 'add emergency fund' }).click()
  dialog = form('new savings goal')
  await dialog.getByLabel('goal amount').fill('$5,000')
  await dialog.getByLabel('save it by').fill('2027-06-11')
  await save(dialog)

  const built = {
    variable: await names('variable envelopes'),
    fixed: await names('fixed envelopes'),
    savings: await names('savings envelopes'),
  }
  log(`built: ${JSON.stringify(built)}`)
  check(built.variable.join() === 'groceries,fun money,credit card,eating out', 'variable envelopes in the order made')
  check(built.fixed.join() === 'rent,phone bill,student loan', 'fixed envelopes in the order made')
  check(built.savings.join() === 'emergency fund', 'the savings goal')
  const labels = [...(await tiles('fixed envelopes')), ...(await tiles('savings envelopes'))]
  log(`labels: ${labels.join(' | ')}`)
  check(labels.includes('rent, $0.00, due dec 31, needs $701.42'), 'rent: due dec 31, needs $701.42')
  check(labels.includes('student loan, $0.00, due dec 30, needs $75.00'), 'student loan: due dec 30')
  // Made on the 20th, after the 18th: the first bill is January's, so nothing is overdue yet.
  check(labels.includes('phone bill, $0.00, due jan 18, needs $12.50'), 'phone bill made after its due day is due jan 18, not overdue')
  check(labels.includes('emergency fund, $0.00 saved of $5,000.00 goal by jun 11, 2027, needs $833.34 this month'), 'emergency fund: $5,000.00 goal by jun 11, 2027, needs $833.34 this month')
  check(!(await page.getByRole('button', { name: /overdue/ }).count()), 'nothing is overdue on dec 20')
  await aria('built')
  await shot('built')

  // Every control on the screen is at least 44px tall.
  const small = await page.getByRole('main').getByRole('button').evaluateAll((buttons) =>
    buttons.filter((b) => b.getBoundingClientRect().height < 44).map((b) => b.getAttribute('aria-label') ?? b.textContent),
  )
  check(small.length === 0, `every button is at least 44px tall${small.length ? `: ${small.join(', ')}` : ''}`)

  // Reduced motion: the progress bar fills without a transition.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const transition = await tile('groceries').evaluate((t) => {
    const bar = t.querySelector('[aria-hidden="true"]:last-child')
    return getComputedStyle(bar, '::after').transitionDuration
  })
  check(transition === '0s', `bar fill transition is ${transition} with reduced motion`)
  await page.emulateMedia({ reducedMotion: null })

  // Edit: the tile opens the envelope's sheet, edit opens the form, save comes back to the sheet.
  await tile('groceries').click()
  let sheet = page.getByRole('dialog', { name: 'groceries' })
  await sheet.waitFor()
  check(await sheet.getByText('monthly target').isVisible(), 'the envelope sheet lists its settings')
  await shot('envelope-sheet')
  await sheet.getByRole('button', { name: 'edit', exact: true }).click()
  dialog = form('edit groceries')
  await dialog.waitFor()
  check(await dialog.getByText("the kind can't change").isVisible(), "the edit form says the kind can't change")
  await dialog.getByLabel('monthly target').fill('120')
  // A double tap: save sits at the bottom of the form, where edit and archive are on the sheet behind it.
  const saveBox = await dialog.getByRole('button', { name: 'save', exact: true }).boundingBox()
  const spot = [saveBox.x + saveBox.width / 2, saveBox.y + saveBox.height / 2]
  await page.mouse.click(...spot)
  await new Promise((r) => setTimeout(r, 180))
  await page.mouse.click(...spot)
  sheet = page.getByRole('dialog', { name: 'groceries', exact: true })
  await sheet.getByText('$120.00').waitFor()
  check((await page.getByRole('dialog').count()) === 1, 'the second tap pressed nothing on the sheet behind it')
  check(await sheet.getByText('$120.00').isVisible(), 'saving an edit returns to the sheet with the new target')
  await shot('edited')
  await sheet.getByRole('button', { name: 'close' }).click()
  await sheet.waitFor({ state: 'detached' })

  // Arrange: move eating out earlier; the order holds on the screen.
  const arrange = page.getByRole('button', { name: /^arrange envelopes/ })
  await arrange.click()
  sheet = page.getByRole('dialog', { name: 'arrange envelopes' })
  await sheet.waitFor()
  check((await sheet.getByRole('button', { name: 'move groceries earlier' }).getAttribute('aria-disabled')) === 'true', 'the first envelope cannot move earlier')
  await sheet.getByRole('button', { name: 'move eating out earlier' }).click()
  await sheet.getByRole('status').getByText('eating out moved to 3 of 4').waitFor()
  check((await focusedName()) === 'move eating out earlier', 'focus stays on the pressed button')
  await aria('arrange')
  await shot('arrange')
  await sheet.getByRole('button', { name: 'close' }).click()
  await sheet.waitFor({ state: 'detached' })
  await until(async () => (await names('variable envelopes')).join() === 'groceries,fun money,eating out,credit card', 'eating out now comes before credit card')

  // Archive: no confirm; the tile goes and focus lands on arrange, which counts it.
  await tile('fun money').click()
  sheet = page.getByRole('dialog', { name: 'fun money' })
  await sheet.waitFor()
  check(await sheet.getByText('hides it from your envelopes. its history still counts.').isVisible(), 'archive says what it does before it is pressed')
  await sheet.getByRole('button', { name: 'archive', exact: true }).scrollIntoViewIfNeeded()
  await shot('before-archive')
  await sheet.getByRole('button', { name: 'archive', exact: true }).click()
  await sheet.waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'arrange envelopes · 1 archived' }).waitFor()
  check(!(await tile('fun money').count()), 'fun money is gone from the screen')
  await until(async () => (await focusedName()).startsWith('arrange envelopes'), 'focus lands on arrange envelopes')
  await shot('archived')

  await arrange.click()
  sheet = page.getByRole('dialog', { name: 'arrange envelopes' })
  await sheet.getByRole('button', { name: 'bring back fun money' }).click()
  await sheet.getByRole('status').getByText('fun money is back, last in variable envelopes').waitFor()
  await shot('brought-back')
  await sheet.getByRole('button', { name: 'close' }).click()
  await sheet.waitFor({ state: 'detached' })
  await until(async () => (await names('variable envelopes')).join() === 'groceries,eating out,credit card,fun money', 'fun money is back, last in its group')
  const before = { variable: await names('variable envelopes'), fixed: await names('fixed envelopes') }
  check(await page.getByRole('button', { name: 'arrange envelopes', exact: true }).isVisible(), 'no archived count once it is back')

  // Saved: a reload shows the same envelopes in the same order.
  await page.reload()
  await group('variable envelopes').waitFor()
  const after = { variable: await names('variable envelopes'), fixed: await names('fixed envelopes') }
  log(`after reload: ${JSON.stringify(after)}`)
  check(JSON.stringify(after) === JSON.stringify(before), 'the order and names survive a reload')
  await tile('groceries').click()
  check(await page.getByRole('dialog', { name: 'groceries' }).getByText('$120.00').isVisible(), 'the edited target survives a reload')
  await page.getByRole('dialog').getByRole('button', { name: 'close' }).click()

  // A second tab follows without a reload.
  const other = await context.newPage()
  await other.goto(url)
  await group('fixed envelopes', other).waitFor()
  check((await names('fixed envelopes', other)).join() === 'rent,phone bill,student loan', 'the second tab starts with the same order')
  await arrange.click()
  sheet = page.getByRole('dialog', { name: 'arrange envelopes' })
  await sheet.getByRole('button', { name: 'move student loan earlier' }).click()
  await sheet.getByRole('status').getByText('student loan moved to 2 of 3').waitFor()
  await until(async () => (await names('fixed envelopes', other)).join() === 'rent,student loan,phone bill', 'the second tab shows the new order without a reload')
  await other.close()
  await sheet.getByRole('button', { name: 'close' }).click()

  // A month on, January's phone bill is a day late and unfunded: overdue, in words.
  await page.clock.setFixedTime(JAN_19)
  await page.reload()
  await group('fixed envelopes').waitFor()
  const january = await tiles('fixed envelopes')
  log(`jan 19: ${january.join(' | ')}`)
  check(january.includes('phone bill, $0.00, overdue since jan 18, needs $12.50'), 'phone bill is overdue since jan 18')
  check(january.includes("rent, $0.00, december's bill isn't marked paid, $701.42"), "rent still asks about december's")
  check(await tile('phone bill').getByText('overdue').isVisible(), 'the tile says overdue in words, not only color')
  await aria('overdue')
  // A full-page capture draws the floating bar where the viewport is: put the bills above it.
  await group('fixed envelopes').evaluate((g) => window.scrollTo(0, g.getBoundingClientRect().top + window.scrollY - 16))
  await shot('overdue')
}
