import { describe, expect, it } from 'vitest'
import { BOOT_SCRIPT, DEFAULT_APPEARANCE, parseStored, readSide, STORAGE_KEY, storedFor, themeFor, type Appearance } from './appearance.ts'
import { PRESETS } from './palette.ts'

const oceanMint: Appearance = { mode: 'phone', light: { palette: 'ocean', custom: '#d6457a' }, dark: { palette: 'mint', custom: '#b066d9' } }

describe('the theme an appearance makes', () => {
  it('follows the phone by default: rose in light, grape in dark behind a media query', () => {
    const { css, colors } = themeFor(DEFAULT_APPEARANCE)
    expect(css).toMatch(/^:root\{color-scheme:light;--accent:#d6457a;[^}]*\}@media \(prefers-color-scheme: dark\)\{:root\{color-scheme:dark;--accent:#b066d9;[^}]*\}\}$/)
    expect(colors).toEqual([PRESETS.rose.light.bg, PRESETS.grape.dark.bg])
  })

  it('in light or dark, declares only that side, with no media query, and gives both theme-colors its background', () => {
    const light = themeFor({ ...oceanMint, mode: 'light' })
    expect(light.css).not.toContain('@media')
    expect(light.css).toContain('color-scheme:light;--accent:#2364c8')
    expect(light.colors).toEqual([PRESETS.ocean.light.bg, PRESETS.ocean.light.bg])

    const dark = themeFor({ ...oceanMint, mode: 'dark' })
    expect(dark.css).not.toContain('@media')
    expect(dark.css).toContain('color-scheme:dark;--accent:#4fcf9f')
    expect(dark.colors).toEqual([PRESETS.mint.dark.bg, PRESETS.mint.dark.bg])
  })

  it('declares every token and the tile vars once per side', () => {
    const { css } = themeFor(DEFAULT_APPEARANCE)
    for (const name of ['--accent-soft', '--on-accent', '--shadow', '--tile-fill', '--tile-track']) expect(css.split(`${name}:`)).toHaveLength(3)
  })

  it('uses the readable accent for a custom side, never the pick when that fails', () => {
    const side = { palette: 'custom', custom: '#ffff00' } as const
    const { tokens, nudged } = readSide(side, 'light')
    expect(nudged).toBe(true)
    expect(themeFor({ ...DEFAULT_APPEARANCE, mode: 'light', light: side }).css).toContain(`--accent:${tokens.accent};`)
    expect(themeFor({ ...DEFAULT_APPEARANCE, mode: 'light', light: side }).css).not.toContain('#ffff00')
  })
})

describe('what is stored', () => {
  it('reads back what was written', () => {
    const custom: Appearance = { mode: 'dark', light: { palette: 'custom', custom: '#123456' }, dark: { palette: 'mono', custom: '#abcdef' } }
    expect(parseStored(JSON.stringify(storedFor(custom)))).toEqual(custom)
  })

  it('keeps the theme beside the choice, for the boot script', () => {
    expect(storedFor(oceanMint)).toEqual({ v: 1, choice: oceanMint, ...themeFor(oceanMint) })
  })

  it.each([
    ['nothing', null],
    ['not JSON', '{oops'],
    ['JSON null', 'null'],
    ['another version', JSON.stringify({ ...storedFor(oceanMint), v: 2 })],
    ['an unknown mode', JSON.stringify({ v: 1, choice: { ...oceanMint, mode: 'sepia' } })],
    ['an unknown palette', JSON.stringify({ v: 1, choice: { ...oceanMint, light: { palette: 'lava', custom: '#123456' } } })],
    ['a custom color that is not hex', JSON.stringify({ v: 1, choice: { ...oceanMint, dark: { palette: 'custom', custom: 'red' } } })],
    ['a side missing', JSON.stringify({ v: 1, choice: { mode: 'phone', light: oceanMint.light } })],
  ])('falls back to the default for %s', (_, raw) => {
    expect(parseStored(raw)).toEqual(DEFAULT_APPEARANCE)
  })
})

describe('the boot script', () => {
  const boot = (raw: string | null) => {
    const style = { textContent: 'baked' }
    const metas = [{ content: 'light-bg' }, { content: 'dark-bg' }]
    const document = { getElementById: (id: string) => (id === 'stash-theme' ? style : null), querySelectorAll: () => metas }
    const localStorage = { getItem: (key: string) => (key === STORAGE_KEY ? raw : null) }
    new Function('document', 'localStorage', BOOT_SCRIPT)(document, localStorage)
    return { css: style.textContent, colors: metas.map((m) => m.content) }
  }

  it('applies the stored theme as it is', () => {
    const stored = storedFor({ ...oceanMint, mode: 'dark' })
    expect(boot(JSON.stringify(stored))).toEqual({ css: stored.css, colors: [...stored.colors] })
  })

  it('leaves the baked default for nothing, junk or another version', () => {
    for (const raw of [null, '{oops', '[]', JSON.stringify({ ...storedFor(oceanMint), v: 2 }), JSON.stringify({ v: 1, css: 5 })]) {
      expect(boot(raw)).toEqual({ css: 'baked', colors: ['light-bg', 'dark-bg'] })
    }
  })

  it('stays small and knows no palette', () => {
    expect(BOOT_SCRIPT.length).toBeLessThan(400)
    expect(BOOT_SCRIPT).not.toMatch(/#[0-9a-f]{6}|accent|rose|grape/)
  })
})
