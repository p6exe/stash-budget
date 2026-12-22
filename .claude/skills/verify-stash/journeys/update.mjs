// Feature: updates (see ../features/update.md)
// Deploys a second build over the running preview while someone is typing in a sheet, and shows that
// the new version waits: through the app coming back to the front with the sheet open, and after the
// sheet closes, until the app next comes back to the front. Then it takes over, with nothing lost.
// It rebuilds the preview's dist, so run it alone, never beside another journey.
import { driveApp } from '../scripts/app.mjs'

export const meta = { mode: 'preview' }

const NEXT = 'next-build'

/** The phone putting the app away and bringing it back, which is what the app listens for. */
const backToFront = (page) =>
  page.evaluate(() => {
    const set = (state) => {
      Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }
    set('hidden')
    set('visible')
  })

const waiting = (page) => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting))
const sameLoad = (page) => page.evaluate(() => window.__load === 'first').catch(() => false)

export default async function ({ page, url, shot, check, log, until, redeploy }) {
  const app = driveApp({ page, until }, '2026-12-20T12:00:00')
  const version = async () => {
    await page.getByRole('button', { name: 'settings', exact: true }).click()
    const about = app.dialog('settings').getByRole('region', { name: 'about', exact: true })
    const words = await about.getByText(/^version /).innerText()
    await app.button('close', app.top).click()
    await app.closed()
    return words
  }

  await app.tick()
  await page.goto(url)
  await page.getByRole('heading', { name: 'no envelopes yet' }).waitFor()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.getByRole('heading', { name: 'no envelopes yet' }).waitFor()
  check(await page.evaluate(() => !!navigator.serviceWorker.controller), 'the service worker controls the page')
  const first = await version()
  log(`running ${first}`)
  await page.evaluate(() => (window.__load = 'first'))

  try {
    await app.button('+ income').click()
    await app.type(app.addSheet, '12')
    await until(async () => (await app.main().innerText()).includes('$12.00'), 'someone has typed $12.00 into add income')
    await shot('typing')

    redeploy(NEXT)
    await backToFront(page)
    await until(() => waiting(page), 'coming back to the front found the new version, and it waits', 20000)
    await page.waitForTimeout(1500)
    check(await sameLoad(page), 'the page was not reloaded under the open sheet')
    check((await app.main().innerText()).includes('$12.00'), 'the $12.00 typed is still there')

    await backToFront(page)
    await page.waitForTimeout(1500)
    check(await sameLoad(page), 'coming back to the front again with the sheet open still waits')
    check((await app.main().innerText()).includes('$12.00'), 'and the $12.00 is still there')
    await shot('still-typing')

    await app.addSheet.getByRole('button', { name: /^add \$12\.00/ }).click()
    await app.closed()
    await until(async () => (await app.ready()) === 'ready to stuff $12.00', 'the income was saved')
    await page.waitForTimeout(1500)
    check(await sameLoad(page), 'closing the sheet is not a safe moment by itself: no reload under the finger that tapped')
    check(await waiting(page), 'the new version still waits')

    await backToFront(page)
    await until(async () => !(await sameLoad(page)), 'back at the front with no sheet open, the new version takes over with a reload', 15000)
    await page.getByRole('heading', { name: 'variable envelopes' }).waitFor()
    await until(async () => (await app.ready()) === 'ready to stuff $12.00', 'nothing saved was lost')
    const second = await version()
    check(second === `version ${NEXT}`, `settings → about now says ${second}`)
    check(!(await waiting(page)), 'and nothing waits any more')
    await shot('updated')
  } finally {
    redeploy()
  }
}
