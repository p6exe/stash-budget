// What the money journeys do over and over, through the real UI only.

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
    const tile = (name) => p.getByRole('button', { name: new RegExp(`^${name},`) })
    return {
      button,
      dialog,
      card,
      press,
      type,
      tile,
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

  /** Two taps on one spot, as far apart as a nervous finger's. The second lands on whatever is there by then. */
  const doubleTap = async (target, gap = 180) => {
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

  const readyIs = (amount) => until(async () => (await ui.ready()) === `ready to stuff ${amount}`, `ready to stuff is ${amount}`)
  const tileIs = (name, label) => until(async () => (await ui.label(name)) === label, `tile "${label}"`)

  return { ...ui, on, tick, goTo, doubleTap, makeEnvelope, addIncome, readyIs, tileIs }
}
