// What the money journeys do over and over, through the real UI only.

export const cents = (text) => {
  const digits = Number(text.replace(/[^\d]/g, ''))
  return /^[-−]/.test(text) ? -digits : digits
}

/** `start` is a local date and time. Each save needs a later one, so the clock moves before every write. */
export function driveApp({ page, until }, start) {
  let now = Date.parse(start)
  // setFixedTime makes Date.now stand still, and "latest" is decided by it.
  const tick = () => page.clock.setFixedTime(new Date((now += 60_000)))
  const goTo = (time) => {
    now = Date.parse(time)
    return page.clock.setFixedTime(new Date(now))
  }

  const on = (p = page) => {
    const button = (name, root = p) => root.getByRole('button', { name, exact: true })
    const dialog = (name) => p.getByRole('dialog', { name, exact: true })
    const card = p.getByRole('region', { name: /^ready to stuff/ })
    const keypad = (root) => root.getByRole('group', { name: /keypad$/ })
    const press = async (root, ...keys) => {
      for (const key of keys) await button(key, keypad(root)).click()
    }
    /** Types dollars on the app's keypad, in cents, ending in 00 where it can. */
    const type = (root, dollars) => {
      const cents = String(Math.round(Number(dollars) * 100))
      const keys = cents.endsWith('00') ? [...cents.slice(0, -2), '00'] : [...cents]
      return press(root, ...keys)
    }
    const top = p.locator('dialog[open]')
    /** The one button a sheet is saved with, whatever it says. */
    const main = () => top.locator('button[data-phase]')
    const pot = (side) => top.getByRole('button', { name: new RegExp(`^${side}, `) })
    /** Opens the picker on one side and taps `name` under its own group. */
    const pick = async (side, name) => {
      await pot(side).click()
      await top.getByRole('button', { name: new RegExp(`^${name}, `) }).last().click()
      await pot(side).waitFor()
    }
    /** The list on overview, which the calendar above it can repeat rows of. */
    const transactions = p.getByRole('region', { name: 'all transactions', exact: true })
    /** A row of whichever list is in front, by the start of its sentence. */
    const entry = (words) => top.or(transactions).last().getByRole('button', { name: words }).first()
    // A tile, not a row naming the same envelope (the "needs you" card has those).
    const tile = (name) => p.locator('[id^="tile-"]').and(p.getByRole('button', { name: new RegExp(`^${name},`) }))
    return {
      button,
      dialog,
      card,
      press,
      type,
      tile,
      top,
      main,
      pot,
      pick,
      entry,
      transactions,
      kind: (name) => top.getByRole('radiogroup').getByText(name, { exact: true }).click(),
      plus: p.getByRole('navigation').getByRole('button', { name: 'add', exact: true }),
      line: () => top.getByRole('status').first().innerText(),
      undoLine: p.getByRole('button', { name: /^undo: / }),
      stuffSheet: dialog('stuff envelopes'),
      addSheet: dialog('add income'),
      ready: () => card.getByRole('heading').innerText().then((text) => text.replace(/\s+/g, ' ')),
      label: (name) => tile(name).getAttribute('aria-label'),
      focused: () => p.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? ''),
      row: (name) => dialog('stuff envelopes').getByRole('listitem').filter({ has: p.getByLabel(`${name} amount`, { exact: true }) }),
      amount: (name) => dialog('stuff envelopes').getByLabel(`${name} amount`, { exact: true }),
    }
  }
  const ui = on()

  /** What the screen shows, read in one go: ready, each group's total and its tiles' sum. */
  const shown = (p = page) =>
    p.evaluate(() => ({
      ready: document.querySelector('#budget-card').textContent.replace('ready to stuff', '').trim(),
      groups: [...document.querySelectorAll('main section')]
        .filter((s) => / envelopes /.test(s.querySelector('h2')?.textContent ?? ''))
        .map((s) => ({ total: s.querySelector('h2').textContent.match(/[-−]?\$[\d,.]+/)?.[0] ?? '$0.00', tiles: [...s.querySelectorAll('button[aria-label*=", "]')].map((b) => b.getAttribute('aria-label').split(', ').find((part) => /^[-−]?\$/.test(part)).split(' ')[0]) })),
    }))
  /** Every dollar that came in and was not spent is in ready or on a tile, and each group header is its tiles' sum. */
  const addsUp = (dollars, p = page) =>
    until(async () => {
      const { ready, groups } = await shown(p)
      const sums = groups.every((g) => g.tiles.reduce((t, a) => t + cents(a), 0) === cents(g.total))
      return sums && cents(ready) + groups.reduce((t, g) => t + cents(g.total), 0) === cents(dollars)
    }, `ready and the group totals add up to ${dollars}, and each total is the sum of its tiles`)

  /** Until whatever was opening is where it stays, for a journey that measures places. */
  const atRest = () => page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)))

  /** Two taps on one spot, as far apart as a quick finger's. The second lands on whatever is there by then. */
  const doubleTap = async (target, gap = 180) => {
    await target.waitFor()
    await atRest()
    const box = await target.boundingBox()
    const spot = [box.x + box.width / 2, box.y + box.height / 2]
    await page.mouse.click(...spot)
    await new Promise((r) => setTimeout(r, gap))
    await page.mouse.click(...spot)
  }

  const makeEnvelope = async (add, fields) => {
    await tick()
    await ui.button(add).click()
    const form = page.getByRole('dialog')
    for (const [label, value] of Object.entries(fields)) {
      const field = form.getByLabel(label)
      if (label === 'due on the') await field.selectOption(value)
      else await field.fill(value)
    }
    await ui.button('save', form).click()
    await form.waitFor({ state: 'detached' })
  }

  const addIncome = async (dollars, { date, note } = {}) => {
    await tick()
    await ui.button('+ income').click()
    await ui.type(ui.addSheet, dollars)
    if (date) await ui.addSheet.getByLabel('date').fill(date)
    if (note) await ui.addSheet.getByLabel('note').fill(note)
    await ui.addSheet.getByRole('button', { name: /^(add|schedule) \$/ }).click()
    await ui.addSheet.waitFor({ state: 'detached' })
  }

  const tabTo = (name) => page.getByRole('navigation').getByRole('link', { name }).click()
  const closed = () => page.locator('dialog[open]').waitFor({ state: 'detached' })
  /** From +, or from whatever entry sheet is open already. */
  const spend = async (dollars, { from, date, note } = {}) => {
    await tick()
    if (!(await ui.top.count())) await ui.plus.click()
    await ui.type(ui.top, dollars)
    if (from) await ui.pick('envelope', from)
    if (date) await ui.top.getByLabel('date').fill(date)
    if (note) await ui.top.getByLabel('note').fill(note)
    await ui.top.getByRole('button', { name: /^(spend|schedule) \$/ }).click()
    await closed()
  }
  const move = async (dollars, from, to) => {
    await tick()
    if (!(await ui.top.count())) await ui.plus.click()
    await ui.kind('move')
    await ui.type(ui.top, dollars)
    if (from) await ui.pick('from', from)
    if (to) await ui.pick('to', to)
    await ui.top.getByRole('button', { name: /^move \$/ }).click()
    await closed()
  }
  /** Opens the stuff sheet from the card and types each amount. */
  const stuff = async (amounts) => {
    await tick()
    await ui.button('stuff', ui.card).click()
    for (const [name, dollars] of Object.entries(amounts)) {
      await ui.amount(name).click()
      await ui.type(ui.stuffSheet, dollars)
    }
    await ui.button('done', ui.stuffSheet).click()
    await ui.main().click()
    await closed()
  }
  const readyIs = (amount) => until(async () => (await ui.ready()) === `ready to stuff ${amount}`, `ready to stuff is ${amount}`)
  const tileIs = (name, label) => until(async () => (await ui.label(name)) === label, `tile "${label}"`)

  return { ...ui, on, tick, goTo, atRest, doubleTap, makeEnvelope, addIncome, spend, move, stuff, shown, addsUp, tabTo, closed, readyIs, tileIs }
}
