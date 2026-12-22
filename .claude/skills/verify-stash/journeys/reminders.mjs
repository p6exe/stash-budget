// Feature: reminders (see ../features/reminders.md)
// Makes a monthly reminder with an envelope and an amount, adds it to the calendar (the share sheet
// stubbed to keep the file), reloads, lets its alert day come, pays it and undoes that, marks it
// done and undoes that, watches a bill come into "needs you" and follow the alert setting, opens a
// day on overview, deletes and brings it back, opens the file the service worker serves, and puts a
// count on the icon with permission granted, denied and not there at all. Then 320px.
import fs from 'node:fs'
import path from 'node:path'
import { driveApp } from '../scripts/app.mjs'

export const meta = { mode: 'preview' }

const TITLE = 'car insurance'
const PAY = `pay ${TITLE}, spends $40.00 from groceries today`

/** The share sheet, standing in for the phone's: it keeps the file's name, type and text. */
function stubShare() {
  window.__shared = []
  navigator.canShare = ({ files } = {}) => Array.isArray(files) && files.length > 0
  navigator.share = async ({ files }) => {
    for (const file of files) window.__shared.push({ name: file.name, type: file.type, text: await file.text() })
  }
}

/** Badge and notification permission as a phone would have them, or not at all. */
function stubBadge(permission) {
  window.__badge = []
  if (permission === 'unsupported') {
    delete Navigator.prototype.setAppBadge
    delete Navigator.prototype.clearAppBadge
    delete window.Notification
    return
  }
  navigator.setAppBadge = async (n) => window.__badge.push(n)
  navigator.clearAppBadge = async () => window.__badge.push(0)
  // A phone remembers its answer, so a reload keeps it.
  window.Notification = class {
    static get permission() {
      return localStorage.getItem('journey.permission') ?? 'default'
    }
    static async requestPermission() {
      localStorage.setItem('journey.permission', permission)
      return permission
    }
  }
}

export default async function ({ page, browser, url, shot, aria, check, log, until }) {
  const app = driveApp({ page, until }, '2026-12-10T12:00:00')
  const { button, top } = app
  const needs = page.getByRole('region', { name: 'needs you', exact: true })
  const settings = app.dialog('settings')
  const remindersSheet = app.dialog('reminders')
  const shared = () => page.evaluate(() => window.__shared)
  const lastShared = async () => (await shared()).at(-1)
  const groceriesHas = (amount) => until(async () => (await app.label('groceries'))?.startsWith(`groceries, ${amount}`), `groceries has ${amount}`)
  const needsRows = () => needs.getByRole('listitem').locator('button[aria-haspopup]').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')))
  const needsIs = (...rows) => until(async () => (rows.length === 0 ? (await needs.count()) === 0 || (await needsRows()).length === 0 : (await needsRows()).join('; ') === rows.join('; ')), `needs you lists ${rows.join('; ') || 'nothing'}`)
  const openReminders = async () => {
    await button('settings').click()
    await button('all reminders', settings).click()
    await remindersSheet.waitFor()
  }
  const shut = async () => {
    await button('close', top.last()).click()
    await app.closed()
  }
  const moveTo = async (time) => {
    await app.goTo(time)
    await page.reload()
    await page.getByRole('heading', { name: 'variable envelopes' }).waitFor()
  }

  await page.addInitScript(stubShare)
  await page.addInitScript(stubBadge, 'granted')
  await app.tick()
  await page.goto(url)
  await app.makeEnvelope('add groceries', { 'monthly target': '300' })
  await app.makeEnvelope('new bill', { name: 'phone bill', 'bill amount': '12.50', 'due on the': '18' })
  await app.addIncome('500')
  await app.stuff({ groceries: '300', 'phone bill': '12.50' })
  await groceriesHas('$300.00')
  check((await needsRows()).length === 0, 'nothing is due on dec 10')
  check((await needs.getByRole('listitem').allInnerTexts()).every((row) => row.includes('back up your budget')), 'so the card holds only the backup nudge, as it would with no reminders at all')

  // ---- make one --------------------------------------------------------------------------
  await openReminders()
  check(await remindersSheet.getByText('phone bill', { exact: true }).isVisible(), 'the reminders sheet lists the phone bill under bills')
  check(await remindersSheet.getByText('the 18th of each month · alert 1 day before at 9:00 am', { exact: true }).isVisible(), "and says when it alerts")
  await shot('reminders-sheet')
  await button('+ new reminder', remindersSheet).click()
  const form = app.dialog('new reminder')
  await form.getByLabel('what').fill(TITLE)
  await form.getByLabel('amount').fill('40')
  await form.getByLabel('from envelope').selectOption({ label: '🛒 groceries' })
  await form.getByLabel('first date').fill('2026-12-15')
  await form.getByRole('radio', { name: 'monthly' }).check()
  await form.getByRole('radio', { name: '1 day before' }).check()
  await until(() => form.getByText('every month on the 15th at 9:00 am, alert 1 day before', { exact: true }).isVisible(), 'the form says the schedule in words')
  await shot('form')
  await app.doubleTap(button('save', form))
  const saved = app.dialog(`${TITLE} saved`)
  await saved.waitFor()
  check(await saved.getByText("pick calendar if it's there, or save to files and open the file.", { exact: true }).isVisible(), 'it offers add to calendar at once, and says what to pick')
  await shot('saved')

  await button('add to calendar', saved).click()
  await until(async () => (await shared()).length === 1, 'the share sheet got one file')
  const file = await lastShared()
  log(`shared ${file.name} (${file.type}):\n${file.text}`)
  check(file.name === 'stash-car-insurance.ics' && file.type === 'text/calendar', 'it is stash-car-insurance.ics, text/calendar')
  for (const line of ['DTSTART:20261215T090000', 'RRULE:FREQ=MONTHLY', 'TRIGGER:-P1D', `SUMMARY:${TITLE}`, 'DESCRIPTION:$40.00 from groceries. from stash', 'DURATION:PT15M']) {
    check(file.text.includes(`\r\n${line}\r\n`), `the file has ${line}`)
  }
  check(file.text.split('\r\n').every((line) => new TextEncoder().encode(line).length <= 75), 'no line is longer than 75 octets')
  await button('done', saved).click()
  await remindersSheet.waitFor()
  await until(() => remindersSheet.getByText('$40.00 · next dec 15 · every month on the 15th · alert 1 day before', { exact: true }).isVisible(), 'the sheet lists it with its next date, repeat and alert')
  check((await page.locator('dialog[open]').count()) === 1, 'the double tap on save made one reminder and one sheet')
  check((await remindersSheet.getByRole('button', { name: new RegExp(`^${TITLE}`) }).count()) === 1, 'there is one car insurance')
  await shut()

  await page.reload()
  await openReminders()
  await until(() => remindersSheet.getByRole('button', { name: new RegExp(`^${TITLE}`) }).isVisible(), 'after a reload it is still there')
  await aria('reminders-sheet')
  await shut()

  // ---- its alert day: pay, undo --------------------------------------------------------------
  await moveTo('2026-12-14T09:00:00')
  await needsIs(`${TITLE}, $40.00, due tomorrow`)
  await shot('needs-you')
  await aria('needs-you')
  await app.doubleTap(needs.getByRole('button', { name: PAY }))
  await needsIs()
  await groceriesHas('$260.00')
  await until(() => app.undoLine.isVisible(), 'the undo line offers the payment back')
  check((await app.undoLine.getAttribute('aria-label')) === 'undo: spent $40.00 from groceries', 'it says what was spent')
  await shot('paid')
  await app.undoLine.click()
  await needsIs(`${TITLE}, $40.00, due tomorrow`)
  await groceriesHas('$300.00')

  // ---- mark done, undo -----------------------------------------------------------------------
  await needs.getByRole('button', { name: `mark ${TITLE} done` }).click()
  await until(() => needs.getByText(`${TITLE} marked done`, { exact: true }).isVisible(), 'the card says it was marked done')
  await needsIs()
  check((await needs.getByRole('button', { name: 'all reminders' }).isVisible()) && (await needs.getByRole('button', { name: `undo: ${TITLE} marked done` }).isVisible()), 'the card stays for its undo')
  await shot('done')
  await needs.getByRole('button', { name: `undo: ${TITLE} marked done` }).click()
  await needsIs(`${TITLE}, $40.00, due tomorrow`)
  await groceriesHas('$300.00')

  // ---- a bill, and the alert setting ---------------------------------------------------------
  await moveTo('2026-12-17T09:00:00')
  await needsIs(`${TITLE}, $40.00, 2 days late`, 'phone bill, $12.50, due tomorrow')
  await button('settings').click()
  await settings.getByRole('radio', { name: 'on the day' }).check()
  await shut()
  await needsIs(`${TITLE}, $40.00, 2 days late`)
  await button('settings').click()
  await settings.getByRole('radio', { name: '3 days before' }).check()
  await settings.getByLabel('alert time for bills').fill('07:30')
  await shot('settings')
  await aria('settings')
  await shut()
  await needsIs(`${TITLE}, $40.00, 2 days late`, 'phone bill, $12.50, due tomorrow')
  await page.reload()
  await needsIs(`${TITLE}, $40.00, 2 days late`, 'phone bill, $12.50, due tomorrow')

  await app.tile('phone bill').click()
  const bill = app.dialog('phone bill')
  await button('add to calendar', bill).click()
  await until(async () => (await shared()).length === 1, "the bill's file went to the share sheet")
  const billFile = await lastShared()
  check(billFile.name === 'stash-phone-bill-bill.ics', `it is ${billFile.name}`)
  for (const line of ['SUMMARY:phone bill bill', 'DTSTART:20261218T073000', 'RRULE:FREQ=MONTHLY', 'TRIGGER:-P3D']) check(billFile.text.includes(`\r\n${line}\r\n`), `the bill's file has ${line}`)
  await shot('bill-sheet')
  await shut()

  // ---- overview -------------------------------------------------------------------------------
  await app.tabTo('overview')
  const days = page.getByRole('group', { name: /^[a-z]+ \d{4}$/ }).getByRole('button')
  await until(async () => /^tuesday, december 15, .*car insurance late$/.test(await days.nth(14).getAttribute('aria-label')), 'dec 15 says the reminder is late')
  check((await days.nth(14).locator('[data-overdue="true"]').count()) === 1, 'and has the late dot')
  const upcoming = page.getByRole('button', { name: /^\d+ upcoming$/ })
  check((await upcoming.innerText()).replace(/\s+/g, ' ').startsWith('2 '), "upcoming counts the reminder with the month's bill")
  await days.nth(14).click()
  const panel = page.locator('#day-panel')
  await until(() => panel.getByRole('button', { name: `mark ${TITLE} done` }).isVisible(), 'the day panel lists it with done')
  check(await panel.getByRole('button', { name: PAY }).isVisible(), 'and with pay')
  await shot('overview-day')
  await panel.getByRole('button', { name: `mark ${TITLE} done` }).click()
  await until(async () => (await panel.getByRole('listitem').count()) === 0, 'done takes it off the day')
  await until(() => page.getByRole('button', { name: `undo: ${TITLE} marked done` }).isVisible(), 'and the line over the tab bar offers it back')
  await page.getByRole('button', { name: `undo: ${TITLE} marked done` }).click()
  await until(() => panel.getByRole('button', { name: `mark ${TITLE} done` }).isVisible(), 'undo puts it back on the day')
  await app.tabTo('envelopes')

  // ---- delete, undo ---------------------------------------------------------------------------
  await openReminders()
  await remindersSheet.getByRole('button', { name: new RegExp(`^${TITLE}`) }).click()
  const edit = app.dialog(`edit ${TITLE}`)
  await edit.waitFor()
  await shot('edit')
  await button('delete', edit).click()
  await until(() => remindersSheet.getByText(`${TITLE} deleted`, { exact: true }).isVisible(), 'the list says it was deleted')
  check((await remindersSheet.getByRole('button', { name: new RegExp(`^${TITLE}`) }).count()) === 0, 'and it is gone from the list')
  await shot('deleted')
  await button(`undo: ${TITLE} deleted`, remindersSheet).click()
  await until(() => remindersSheet.getByRole('button', { name: new RegExp(`^${TITLE}`) }).isVisible(), 'undo brings it back')
  await shut()

  // ---- the file the service worker serves ------------------------------------------------------
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  check(await page.evaluate(() => !!navigator.serviceWorker.controller), 'the page is controlled by the service worker')
  await openReminders()
  await remindersSheet.getByRole('button', { name: new RegExp(`^${TITLE}`) }).click()
  const leaving = page.waitForEvent('framenavigated', { timeout: 5000 }).catch(() => null)
  const downloading = page.waitForEvent('download', { timeout: 5000 }).catch(() => null)
  await button('open it directly instead', edit).click()
  const [navigated, downloaded] = await Promise.all([leaving, downloading])
  const icsUrl = downloaded?.url() ?? navigated?.url() ?? page.url()
  log(`open it directly went to ${icsUrl}${downloaded ? ' (as a download)' : ''}`)
  check(/\/stash-budget\/calendar\/[0-9a-f-]{36}\.ics$/.test(icsUrl), 'it went to /calendar/<random id>.ics, with nothing typed in the url')
  await app.tick()
  await page.goto(url)
  await page.getByRole('heading', { name: 'variable envelopes' }).waitFor()
  const served = await page.evaluate(async (at) => {
    const res = await fetch(at)
    return { type: res.headers.get('content-type'), text: await res.text() }
  }, icsUrl)
  check(served.type === 'text/calendar; charset=utf-8', `the url answers ${served.type}`)
  check(served.text.includes(`SUMMARY:${TITLE}`) && served.text.includes('RRULE:FREQ=MONTHLY') && !served.text.includes('<title>Stash'), 'with the calendar file, not the app')
  const other = await page.goto(new URL('calendar/never-made.ics', url).href).catch((e) => e)
  const otherText = other instanceof Error ? other.message : await other.text()
  check(!otherText.includes('<title>Stash</title>'), 'a calendar url that was never made is not answered by the app shell')
  await page.goto(url)
  await page.getByRole('heading', { name: 'variable envelopes' }).waitFor()

  // ---- 320px ------------------------------------------------------------------------------------
  await page.setViewportSize({ width: 320, height: 640 })
  await needs.scrollIntoViewIfNeeded()
  await shot('needs-you-320')
  const tooWide = await page.evaluate(() => document.documentElement.scrollWidth > 320)
  check(!tooWide, 'nothing is wider than 320px')
  const small = await needs.getByRole('button').evaluateAll((all) => all.filter((b) => b.getBoundingClientRect().height < 44).map((b) => b.textContent))
  check(small.length === 0, `every button in the card is at least 44px tall${small.length ? `: ${small.join()}` : ''}`)
  await openReminders()
  await remindersSheet.getByRole('button', { name: new RegExp(`^${TITLE}`) }).click()
  await edit.waitFor()
  await shot('edit-320')
  await shut()

  // ---- the icon count -------------------------------------------------------------------------------
  // Granted on this page. Denied and missing in contexts of their own, whose screenshots go beside the others.
  const badgeWords = { granted: 'the icon shows how many things need you.', denied: "notifications are off for stash in your phone's settings.", unsupported: 'add stash to your home screen to show a count on its icon.' }
  const badgeOf = (p) => p.evaluate(() => window.__badge)
  await page.setViewportSize({ width: 390, height: 664 })
  await button('settings').click()
  const toggle = settings.getByRole('switch', { name: 'app icon count' })
  check(!(await toggle.isChecked()), 'the icon count starts off')
  check(await settings.getByText('shows how many things need you on the icon. your phone asks first.', { exact: true }).isVisible(), 'and says what it does')
  await toggle.click()
  await until(() => settings.getByText(badgeWords.granted, { exact: true }).isVisible(), `granted: it says "${badgeWords.granted}"`)
  await until(async () => toggle.isChecked(), 'granted: the switch is on')
  await until(async () => (await badgeOf(page)).at(-1) === 2, 'the icon shows 2: the late reminder and the phone bill')
  await toggle.scrollIntoViewIfNeeded()
  await shot('badge-granted')
  await shut()
  await page.reload()
  await needs.waitFor()
  await until(async () => (await badgeOf(page)).at(-1) === 2, 'after a reload the choice holds and the count is set again')
  await needs.getByRole('button', { name: 'pay phone bill, spends $12.50 from phone bill today' }).click()
  await until(async () => (await badgeOf(page)).at(-1) === 1, 'paying the bill takes the count down to 1')
  await needs.getByRole('button', { name: `mark ${TITLE} done` }).click()
  await until(async () => (await badgeOf(page)).at(-1) === 0, 'marking the reminder done clears it')

  const evidence = fs.readdirSync('.verify/evidence').filter((name) => name.includes('-reminders-')).sort().at(-1)
  const scheme = await page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  for (const permission of ['denied', 'unsupported']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 664 }, colorScheme: scheme })
    await context.addInitScript(stubBadge, permission)
    const p = await context.newPage()
    const other = driveApp({ page: p, until }, '2026-12-17T09:00:00')
    await other.tick()
    await p.goto(url)
    await other.makeEnvelope('new bill', { name: 'phone bill', 'bill amount': '12.50', 'due on the': '18' })
    await p.getByRole('button', { name: 'settings' }).click()
    const sheet = p.getByRole('dialog', { name: 'settings' })
    const sw = sheet.getByRole('switch', { name: 'app icon count' })
    if (permission === 'unsupported') check(await sw.isDisabled(), 'unsupported: the switch is disabled')
    else await sw.click()
    await until(() => sheet.getByText(badgeWords[permission], { exact: true }).isVisible(), `${permission}: it says "${badgeWords[permission]}"`)
    check(!(await sw.isChecked()), `${permission}: the switch shows off`)
    check((await badgeOf(p)).length === 0, `${permission}: nothing is put on the icon`)
    await sw.scrollIntoViewIfNeeded()
    const file = path.join('.verify/evidence', evidence, `badge-${permission}.png`)
    await p.screenshot({ path: file })
    log(`screenshot ${file}`)
    await context.close()
  }
}
