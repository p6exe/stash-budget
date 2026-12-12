// Feature: color scheme (see ../features/color-scheme.md)
// The app follows the phone's light/dark setting: rose accent on cream in light, purple on near-black in dark.
const EXPECTED = {
  light: { accent: 'rgb(214, 69, 122)', bg: 'rgb(248, 245, 242)' },
  dark: { accent: 'rgb(176, 102, 217)', bg: 'rgb(21, 17, 16)' },
}

export default async function ({ page, url, shot, check, log }) {
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto(url)
    const heading = page.getByRole('heading', { level: 1, name: 'stash' })
    await heading.waitFor()
    const accent = await heading.evaluate((el) => getComputedStyle(el).color)
    const bg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
    log(`${scheme}: heading color ${accent}, page background ${bg}`)
    check(accent === EXPECTED[scheme].accent, `${scheme} heading uses the ${scheme} accent ${EXPECTED[scheme].accent}`)
    check(bg === EXPECTED[scheme].bg, `${scheme} page background is ${EXPECTED[scheme].bg}`)
    await shot(scheme)
  }
}
