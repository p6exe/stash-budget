// Feature: color scheme (see ../features/color-scheme.md)
// Light uses the rose palette, dark the grape palette. Expected values are copied from
// src/theme/palette.ts: change both together.
const EXPECTED = {
  light: { accent: 'rgb(214, 69, 122)', accentSoft: 'rgb(249, 221, 230)', onAccent: 'rgb(255, 255, 255)', bg: 'rgb(248, 245, 242)', themeColor: '#f8f5f2' },
  dark: { accent: 'rgb(176, 102, 217)', accentSoft: 'rgb(58, 37, 70)', onAccent: 'rgb(29, 26, 25)', bg: 'rgb(21, 17, 16)', themeColor: '#151110' },
}

async function measure(page) {
  const style = (loc, prop) => loc.evaluate((el, p) => getComputedStyle(el)[p], prop)
  const nav = page.getByRole('navigation', { name: 'main' })
  return {
    logo: await style(page.getByRole('heading', { level: 1, name: 'stash' }), 'color'),
    add: await style(nav.getByRole('button', { name: 'add' }), 'backgroundColor'),
    plus: await style(nav.getByRole('button', { name: 'add' }), 'color'),
    pill: await style(nav.getByRole('link', { name: 'envelopes' }), 'backgroundColor'),
    bg: await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor),
    themeColor: await page.evaluate(
      () => [...document.querySelectorAll('meta[name="theme-color"]')].find((m) => matchMedia(m.media || 'all').matches)?.content,
    ),
  }
}

export default async function ({ page, url, shot, check, log }) {
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto(url)
    await page.getByRole('heading', { level: 1, name: 'stash' }).waitFor()
    const seen = await measure(page)
    const e = EXPECTED[scheme]
    log(`${scheme}: ${JSON.stringify(seen)}`)
    check(seen.logo === e.accent && seen.add === e.accent, `${scheme}: logo and + use accent ${e.accent}`)
    check(seen.plus === e.onAccent, `${scheme}: + glyph uses onAccent ${e.onAccent}`)
    check(seen.pill === e.accentSoft, `${scheme}: active tab pill is accentSoft ${e.accentSoft}`)
    check(seen.bg === e.bg, `${scheme}: page background is ${e.bg}`)
    check(seen.themeColor === e.themeColor, `${scheme}: the theme-color that applies is the background ${e.themeColor}`)
    await shot(scheme)
  }

  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto(url)
  await page.getByRole('heading', { level: 1, name: 'stash' }).waitFor()
  await page.emulateMedia({ colorScheme: 'dark' })
  const flipped = await measure(page)
  log(`live switch to dark: ${JSON.stringify(flipped)}`)
  check(flipped.bg === EXPECTED.dark.bg && flipped.add === EXPECTED.dark.accent, 'a live light-to-dark switch re-themes without a reload')

  await page.evaluate(() => document.fonts.ready)
  const fonts = await page.evaluate(() => ({
    nunitoLoaded: [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Nunito' && f.weight === '900' && f.status === 'loaded'),
    check: document.fonts.check('900 1em Nunito'),
    logoFamily: getComputedStyle(document.querySelector('h1')).fontFamily,
  }))
  log(`fonts: ${JSON.stringify(fonts)}`)
  check(fonts.nunitoLoaded && fonts.check, 'display font Nunito 900 is loaded')
  check(fonts.logoFamily.replace(/"/g, '').startsWith('Nunito'), 'the logo is set in Nunito')
}
