// Feature: sheets (see ../features/sheets.md)
// + opens the add income sheet and the settings button opens the settings sheet. Each closes by its
// close button or Escape, focus returns to the opener, and only one sheet is ever open.
export default async function ({ page, url, shot, aria, check, log }) {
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
  const box = await addSheet.boundingBox()
  const viewport = page.viewportSize()
  check(box.x === 0 && box.y === 0 && box.width === viewport.width && box.height === viewport.height, 'add sheet covers the whole screen')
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
  check(await settingsSheet.getByText("follows your phone's light or dark setting", { exact: false }).isVisible(), 'settings sheet shows its placeholder')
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
  await close.click()
  await settingsSheet.waitFor({ state: 'detached' })

  check((await page.evaluate(() => location.hash)) === '', 'sheets leave the URL alone')
  check((await page.evaluate(() => history.length)) === startLength, 'sheets add no history entries')
}
