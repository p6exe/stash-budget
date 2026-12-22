// Feature: backup and restore (see ../features/backup.md)
// Backs up through a stubbed share sheet and reads the file, changes the budget and the look, restores
// that file through the real file input and undoes it, refuses a damaged, a foreign and a newer file,
// moves the clock 14 days for the nudge and later, deletes everything through its confirm, and looks
// at it all at 320px.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { driveApp } from '../scripts/app.mjs'

export const meta = { mode: 'preview' }

/** The share sheet, standing in for the phone's: it keeps the file's name, type and text. */
function stubShare() {
  window.__shared = []
  navigator.canShare = ({ files } = {}) => Array.isArray(files) && files.length > 0
  navigator.share = async ({ files }) => {
    for (const file of files) window.__shared.push({ name: file.name, type: file.type, text: await file.text() })
  }
}

export default async function ({ page, url, shot, aria, check, log, until }) {
  const app = driveApp({ page, until }, '2026-12-20T12:00:00')
  const { button, top } = app
  const settings = app.dialog('settings')
  const needs = page.getByRole('region', { name: 'needs you', exact: true })
  const nudge = needs.getByText('back up your budget', { exact: true })
  const shared = () => page.evaluate(() => window.__shared)
  const stored = (key) => page.evaluate((k) => localStorage.getItem(k), key)
  const look = async () => JSON.parse((await stored('stash.appearance')) ?? 'null')?.choice ?? null
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stash-backup-'))
  const saveFile = (name, text) => {
    const file = path.join(dir, name)
    fs.writeFileSync(file, text)
    return file
  }
  const groceriesHas = (amount) => until(async () => (await app.label('groceries'))?.startsWith(`groceries, ${amount}`), `groceries has ${amount}`)
  const openData = async () => {
    await button('settings').click()
    await settings.waitFor()
    await settings.getByRole('button', { name: 'back up now' }).scrollIntoViewIfNeeded()
  }
  const status = (words) => until(() => settings.getByText(words, { exact: true }).isVisible(), `settings → data says "${words}"`)
  const shut = async () => {
    await button('close', top.last()).click()
    await app.closed()
  }
  const choose = (file) => settings.getByLabel('restore from a backup').setInputFiles(file)
  const home = () => page.getByRole('heading', { name: 'variable envelopes' }).waitFor()

  await page.addInitScript(stubShare)
  await app.tick()
  await page.goto(url)
  await home()
  check((await needs.count()) === 0, 'an empty budget is not asked for a backup')

  // ---- make a budget and a look -----------------------------------------------------------
  await app.makeEnvelope('add groceries', { 'monthly target': '300' })
  await app.makeEnvelope('new bill', { name: 'phone bill', 'bill amount': '12.50', 'due on the': '28' })
  await app.addIncome('500')
  await app.stuff({ groceries: '300', 'phone bill': '12.50' })
  await groceriesHas('$300.00')
  await until(() => nudge.isVisible(), 'needs you asks for a backup that was never made')
  check(await needs.getByText('never backed up', { exact: true }).isVisible(), 'and says never backed up')
  check((await needs.getByRole('heading', { name: 'needs you' }).count()) === 1, 'under the title needs you, with nothing else due')
  await shot('nudge-never')

  await openData()
  await settings.getByRole('radiogroup', { name: 'light palette' }).getByRole('radio', { name: 'ocean', exact: true }).check()
  await settings.getByRole('radiogroup', { name: 'dark palette' }).getByRole('radio', { name: 'mint', exact: true }).check()
  await until(async () => (await look())?.light.palette === 'ocean', 'the look is ocean and mint')
  await settings.getByRole('button', { name: 'back up now' }).scrollIntoViewIfNeeded()
  await status('never backed up')
  check(await settings.getByText('save to files or icloud drive', { exact: true }).isVisible(), 'it says what to pick in the share sheet')
  await shot('data-never')

  // ---- back up ----------------------------------------------------------------------------
  await settings.getByRole('button', { name: 'back up now' }).click()
  await until(async () => (await shared()).length === 1, 'the share sheet got one file')
  const backup = (await shared())[0]
  log(`shared ${backup.name} (${backup.type}), ${backup.text.length} characters:\n${backup.text.slice(0, 400)}…`)
  check(backup.name === 'stash-backup-2026-12-20.json' && backup.type === 'application/json', 'it is stash-backup-2026-12-20.json, application/json')
  check(backup.text.startsWith('{\n  "app": "stash",\n  "format": "stash-backup",\n  "schema": 3,'), 'pretty-printed, naming the app, the format and schema 3')
  const json = JSON.parse(backup.text)
  check(json.envelopes.length === 2 && json.movements.length === 3 && json.reminders.length === 0, 'it holds 2 envelopes, 3 rows of entries and no reminders')
  check(json.appearance.light.palette === 'ocean' && json.appearance.dark.palette === 'mint', 'and the look: ocean and mint')
  check(typeof json.version === 'string' && json.version.length > 0, `and the version, ${json.version}`)
  check(!('lastBackupAt' in json.settings) && !('changedAt' in json.settings), 'and nothing this phone keeps about backups')
  const good = saveFile(backup.name, backup.text)
  await status('last backup dec 20, 2026')
  await shot('backed-up')
  await shut()
  await until(async () => (await nudge.count()) === 0, 'the nudge is gone once backed up')

  // ---- change things, then restore ---------------------------------------------------------
  await app.spend('40', { from: 'groceries' })
  await groceriesHas('$260.00')
  await openData()
  await settings.getByRole('radiogroup', { name: 'light palette' }).getByRole('radio', { name: 'sunset', exact: true }).check()
  await until(async () => (await look())?.light.palette === 'sunset', 'the look is now sunset')
  await settings.getByRole('button', { name: 'back up now' }).scrollIntoViewIfNeeded()
  await status('changed since your last backup')

  await choose(good)
  const restore = app.dialog('restore from a backup')
  await restore.waitFor()
  const preview = await restore.getByText(/^backup from /).innerText()
  log(`preview: ${preview}`)
  check(/^backup from dec 20, 2026 at 12:\d\d pm: 2 envelopes, 2 entries, no reminders\. it replaces everything on this phone\.$/.test(preview), 'the sheet says what is in the file and that it replaces everything')
  check(await restore.getByText('its colors come too.', { exact: true }).isVisible(), 'and that its colors come too')
  await aria('restore-sheet')
  await shot('restore-sheet')
  await button('cancel', restore).click()
  await settings.waitFor()
  check(await settings.isVisible(), 'cancel goes back to settings, with nothing replaced')

  await choose(good)
  await restore.waitFor()
  await app.doubleTap(button('replace with backup', restore))
  await app.closed()
  await groceriesHas('$300.00')
  check((await look())?.light.palette === 'ocean', "the backup's look came back at once: ocean")
  const restored = page.getByRole('button', { name: 'undo: restored' })
  check(await restored.isVisible(), 'home says restored · undo')
  await shot('restored')

  await restored.click()
  await groceriesHas('$260.00')
  await until(async () => (await look())?.light.palette === 'sunset', 'undo put back the budget and the look from before: sunset')
  await until(async () => (await restored.count()) === 0, 'and the line is gone')
  await shot('restore-undone')

  await openData()
  await status('changed since your last backup')
  await choose(good)
  await restore.waitFor()
  await button('replace with backup', restore).click()
  await app.closed()
  await groceriesHas('$300.00')
  await page.reload()
  await home()
  await groceriesHas('$300.00')
  check((await look())?.light.palette === 'ocean', 'after a reload the restored budget and look are still there')
  check((await restored.count()) === 0, 'and restored · undo lasts only until the app closes')
  await openData()
  await status('last backup dec 20, 2026')

  // ---- files that are not backups it can restore ------------------------------------------
  const damaged = JSON.parse(backup.text)
  damaged.movements[1].amount = -5
  const refusals = [
    ['damaged.json', JSON.stringify(damaged), "that backup is damaged in its entries (entry 2), so it can't be restored. nothing changed."],
    ['notes.json', JSON.stringify({ hello: 'world' }), "that file isn't a stash backup. nothing changed."],
    ['newer.json', JSON.stringify({ ...JSON.parse(backup.text), schema: 4 }), 'that backup is from a newer stash. update stash first, then restore it. nothing changed.'],
    ['broken.json', backup.text.slice(0, 200), "that file can't be read. stash backups are .json files. nothing changed."],
  ]
  for (const [name, text, words] of refusals) {
    await choose(saveFile(name, text))
    await until(() => settings.getByRole('alert').filter({ hasText: words }).isVisible(), `${name}: "${words}"`)
    check((await page.locator('dialog[open]').count()) === 1, `${name} opens no restore sheet`)
  }
  await shot('refused')
  await shut()
  await groceriesHas('$300.00')

  // ---- the nudge, 14 days on ---------------------------------------------------------------
  await app.goTo('2026-12-21T09:00:00')
  await page.reload()
  await home()
  await app.spend('10', { from: 'groceries' })
  await groceriesHas('$290.00')
  check((await nudge.count()) === 0, 'a day after the backup nothing asks, though something changed')
  await app.goTo('2027-01-02T09:00:00')
  await page.reload()
  await home()
  check((await nudge.count()) === 0, '13 days after the backup it still does not ask')
  await app.goTo('2027-01-03T09:00:00')
  await page.reload()
  await home()
  await until(() => nudge.isVisible(), '14 days after, with a save since, needs you asks, under the phone bill that is due')
  check(await needs.getByText('last one 14 days ago', { exact: true }).isVisible(), 'and says the last one was 14 days ago')
  await shot('nudge-14-days')
  await needs.getByRole('button', { name: /^later/ }).click()
  await until(async () => (await nudge.count()) === 0, 'later hides it')
  await page.reload()
  await home()
  check((await nudge.count()) === 0, 'and it stays hidden after a reload')
  await app.goTo('2027-01-06T09:00:00')
  await page.reload()
  await home()
  await until(() => needs.getByText('last one 17 days ago', { exact: true }).isVisible(), '3 days later it asks again')

  // ---- 320px ------------------------------------------------------------------------------
  await page.setViewportSize({ width: 320, height: 640 })
  await shot('nudge-320')
  check(!(await page.evaluate(() => document.documentElement.scrollWidth > 320)), 'home is not wider than 320px')
  await openData()
  await shot('data-320')
  await choose(good)
  await restore.waitFor()
  await shot('restore-sheet-320')
  check(!(await restore.evaluate((d) => d.scrollWidth > d.clientWidth)), 'the restore sheet is not wider than 320px')
  await button('cancel', restore).click()
  await settings.waitFor()

  // ---- delete everything -------------------------------------------------------------------
  await settings.getByRole('button', { name: 'delete everything' }).click()
  const confirm = app.dialog('delete everything')
  await confirm.waitFor()
  check(await confirm.getByText("this deletes every envelope, entry and reminder on this phone. it can't be undone.", { exact: true }).isVisible(), 'the confirm says what goes and that it is for good')
  check(await button('back up first', confirm).isVisible(), 'and offers a backup first')
  await aria('delete-sheet')
  await shot('delete-sheet-320')
  await page.setViewportSize({ width: 390, height: 664 })
  const before = (await shared()).length
  await button('back up first', confirm).click()
  await until(async () => (await shared()).length === before + 1, 'back up first hands over a file')
  await until(() => confirm.getByText('last backup jan 6, 2027', { exact: true }).isVisible(), 'and the confirm says it was made')
  await button('delete everything', confirm).click()
  await app.closed()
  await page.getByRole('heading', { level: 2, name: 'no envelopes yet' }).waitFor()
  check((await needs.count()) === 0, 'the first-run screen, with nothing asking for a backup')
  check((await stored('stash.appearance')) === null && (await stored('stash.backup-later')) === null, 'the look and the snooze are gone too')
  await shot('deleted')
  await page.reload()
  await page.getByRole('heading', { level: 2, name: 'no envelopes yet' }).waitFor()
  await openData()
  await status('never backed up')
  check(await settings.getByRole('radiogroup', { name: 'light palette' }).getByRole('radio', { name: 'rose', exact: true }).isChecked(), 'after a reload it is a first launch: rose, never backed up')
  fs.rmSync(dir, { recursive: true, force: true })
}
