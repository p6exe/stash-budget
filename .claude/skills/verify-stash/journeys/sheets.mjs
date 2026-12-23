// Feature: sheets (see ../features/sheets.md)
// + opens the add income sheet and the settings button opens the settings sheet. Each closes by its
// close button or Escape, focus returns to the opener, and only one sheet is ever open.
export default async function ({ page, url, shot, aria, check, until, log }) {
  await page.goto(url)
  const nav = page.getByRole('navigation', { name: 'main' })
  const add = nav.getByRole('button', { name: 'add' })
  const settings = page.getByRole('button', { name: 'settings' })
  await add.waitFor()
  const startLength = await page.evaluate(() => history.length)
  const openDialogs = () => page.evaluate(() => document.querySelectorAll('dialog[open]').length)

  // Keyboard path: a focused + opens the sheet, so focus has somewhere to return to.
  // (A tap on iOS does not focus a button, so there is nothing to restore after a tap.)
  await add.focus()
  await page.keyboard.press('Enter')
  const addSheet = page.getByRole('dialog', { name: 'add income' })
  await addSheet.waitFor()
  check(await addSheet.getByLabel('amount', { exact: true }).evaluate((el) => el === document.activeElement), 'focus moved to the amount')
  const viewport = page.viewportSize()
  const covers = (box) => box.x === 0 && box.y === 0 && box.width === viewport.width && box.height === viewport.height
  await until(async () => covers(await addSheet.boundingBox()), 'the add sheet rises to cover the whole screen', 1000)
  await aria('add-sheet')
  await shot('add-sheet')

  const blocked = await settings.click({ timeout: 1000 }).then(() => false, () => true)
  check(blocked && (await openDialogs()) === 1, 'the page behind an open sheet cannot open a second sheet')

  await addSheet.getByRole('button', { name: 'close' }).click()
  await addSheet.waitFor({ state: 'detached' })
  check((await openDialogs()) === 0, 'close button closes the add sheet')
  check(await add.evaluate((b) => b === document.activeElement), 'focus returned to +')
  await shot('add-closed')

  await settings.focus()
  await page.keyboard.press('Enter')
  const settingsSheet = page.getByRole('dialog', { name: 'settings' })
  await settingsSheet.waitFor()
  check(await settingsSheet.getByRole('heading', { name: 'appearance' }).isVisible(), 'settings sheet opens on its appearance section')
  await shot('settings-sheet')
  await page.keyboard.press('Escape')
  await settingsSheet.waitFor({ state: 'detached' })
  check((await openDialogs()) === 0, 'Escape closes the settings sheet')
  check(await settings.evaluate((b) => b === document.activeElement), 'focus returned to settings')

  await settings.click()
  check(await settingsSheet.waitFor({ timeout: 5000 }).then(() => true, () => false), 'settings sheet opens again after Escape')
  await page.addStyleTag({ content: ':root{--safe-top:59px;--safe-bottom:34px}' })
  const close = settingsSheet.getByRole('button', { name: 'close' })
  const closeBox = await close.boundingBox()
  log(`close button with simulated insets: ${JSON.stringify(closeBox)}`)
  check(closeBox.y >= 59 && closeBox.width >= 44 && closeBox.height >= 44, 'close button is a 44px target below the top inset')
  await shot('settings-simulated-insets')

  // ---- motion: it slides away after it is already gone, and nothing waits for it ----
  /** Presses close in the page and looks at once, with a frame of leaving still ahead. */
  const leaving = () =>
    page.evaluate(async () => {
      document.querySelector('dialog[open] button[aria-label="close"]').click()
      await new Promise((r) => setTimeout(r, 0))
      const copy = document.querySelector('body > [aria-hidden="true"][inert]')
      const under = document.elementFromPoint(innerWidth / 2, 200)
      return {
        open: document.querySelectorAll('dialog[open]').length,
        copy: Boolean(copy),
        ids: copy?.querySelectorAll('[id], [name]').length ?? 0,
        taps: Boolean(under && !copy?.contains(under) && under !== copy),
        ms: copy ? Math.max(...copy.getAnimations().map((a) => a.effect.getTiming().duration)) : 0,
      }
    })
  const moved = await leaving()
  log(`leaving: ${JSON.stringify(moved)}`)
  check(moved.open === 0 && moved.copy && moved.ms > 0 && moved.ms <= 250, 'the sheet is closed at once, and what is seen leaving is a copy, for 250ms at most')
  check(moved.ids === 0 && moved.taps, 'the copy has no ids or names, is hidden from VoiceOver, and lets every tap through')
  await settings.click({ timeout: 1000 })
  await settingsSheet.waitFor()
  check(true, 'the page answers a tap while it leaves')
  await until(async () => (await page.locator('body > [aria-hidden="true"][inert]').count()) === 0, 'then the copy is gone')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const still = await leaving()
  check(still.open === 0 && !still.copy, 'with reduced motion nothing slides')
  await page.emulateMedia({ reducedMotion: 'no-preference' })

  // A sheet opened from a sheet: the arrow and Escape go back to it, ✕ goes out of both.
  await page.setViewportSize({ width: viewport.width, height: 560 })
  await page.getByRole('button', { name: 'add groceries' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'save' }).click()
  const tile = page.getByRole('button', { name: /^groceries,/ })
  await tile.waitFor()
  check((await page.locator('li[data-new="true"]').count()) === 1, 'the new tile settles in, and only that one')
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  await tile.focus()
  await page.keyboard.press('Enter')
  const envelope = page.getByRole('dialog', { name: 'groceries', exact: true })
  const edit = envelope.getByRole('button', { name: 'edit', exact: true })
  const form = page.getByRole('dialog', { name: 'edit groceries' })
  await envelope.waitFor()
  check(!(await envelope.getByRole('button', { name: 'back' }).count()), 'a sheet opened from the page has no back arrow')
  const scrolled = () => envelope.evaluate((el) => Math.max(el.scrollTop, ...[...el.children].map((c) => c.scrollTop)))
  for (const way of ['arrow', 'Escape']) {
    await edit.focus()
    // WebKit may scroll to what was focused a frame after focus() returns.
    await until(async () => (await scrolled()) > 0, 'the envelope is scrolled down to edit')
    const before = await scrolled()
    await page.keyboard.press('Enter')
    await form.waitFor()
    check((await openDialogs()) === 1, 'still one dialog at a time')
    if (way === 'arrow') await shot('nested')
    if (way === 'arrow') await form.getByRole('button', { name: 'back' }).click()
    else await page.keyboard.press('Escape')
    await envelope.waitFor()
    check((await form.count()) === 0, `${way} goes back to the envelope`)
    check((await scrolled()) === before, 'where it was scrolled to')
    check(await edit.evaluate((b) => b === document.activeElement), 'with focus on the button that was pressed')
  }
  await edit.click()
  await form.getByRole('button', { name: 'close' }).click()
  await form.waitFor({ state: 'detached' })
  check((await openDialogs()) === 0, 'close goes out of both')
  check(await tile.evaluate((b) => b === document.activeElement), 'focus returned to the tile')

  check((await page.evaluate(() => location.hash)) === '', 'sheets leave the URL alone')
  check((await page.evaluate(() => history.length)) === startLength, 'sheets add no history entries')
}
