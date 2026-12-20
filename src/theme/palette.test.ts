import { describe, expect, it } from 'vitest'
import { contrast, fromHsl, mix, parseHex, toHsl, type Hex } from './color.ts'
import { CONTRAST_RULE, PRESET_IDS, PRESETS, SCHEMES, contrastFailures, customSide, onAccentFor } from './palette.ts'

const sides = PRESET_IDS.flatMap((preset) => SCHEMES.map((scheme) => ({ preset, scheme, t: PRESETS[preset][scheme] })))

describe('every preset', () => {
  it('comes as rose, grape, mint, ocean, sunset and mono, each with a light and a dark side', () => {
    expect(PRESET_IDS).toEqual(['rose', 'grape', 'mint', 'ocean', 'sunset', 'mono'])
  })

  it.each(sides)('$preset $scheme keeps the contrast rule', ({ t }) => {
    expect(contrastFailures(t)).toEqual([])
  })

  it.each(sides)('$preset $scheme draws on accent in the better of white and ink', ({ t }) => {
    expect(t.onAccent).toBe(onAccentFor(t.accent))
  })
})

describe('the contrast rule', () => {
  it('asks 4.5:1 of body, muted, warn and danger text, and 3:1 of the accent and what is drawn on it', () => {
    const ratio = (fg: string, ground: string) => CONTRAST_RULE.find(([f, g]) => f === fg && g === ground)?.[2]
    for (const fg of ['text', 'muted', 'warn', 'danger']) for (const ground of ['bg', 'surface']) expect(ratio(fg, ground)).toBe(4.5)
    for (const ground of ['bg', 'surface']) expect(ratio('accent', ground)).toBe(3)
    expect(ratio('onAccent', 'accent')).toBe(3)
  })

  it('names what a side misses', () => {
    expect(contrastFailures({ ...PRESETS.rose.light, accent: '#f0c0d0' })).toEqual(expect.arrayContaining([expect.stringMatching(/^accent on bg \d/), expect.stringMatching(/^accent on surface \d/)]))
  })
})

describe('a custom accent', () => {
  const hues = Array.from({ length: 24 }, (_, i) => i * 15)
  const sweep: Hex[] = [
    ...hues.flatMap((h) => [0.2, 0.35, 0.5, 0.65, 0.8, 0.92].flatMap((l) => [1, 0.5].map((s) => fromHsl({ h, s, l })))),
    '#000000',
    '#ffffff',
    '#ffff00',
    '#0000ff',
  ]
  const cases = sweep.flatMap((picked) => SCHEMES.map((scheme) => ({ picked, scheme })))

  it.each(cases)('$picked in $scheme makes a side that keeps the rule', ({ picked, scheme }) => {
    const { tokens } = customSide(picked, scheme)
    expect(contrastFailures(tokens)).toEqual([])
    expect(tokens.onAccent).toBe(onAccentFor(tokens.accent))
  })

  it.each(cases)('$picked in $scheme moves only in lightness, and only toward the readable end', ({ picked, scheme }) => {
    const { tokens, nudged } = customSide(picked, scheme)
    expect(nudged).toBe(tokens.accent !== picked)
    if (!nudged) return
    const [was, is] = [toHsl(picked), toHsl(tokens.accent)]
    if (scheme === 'light') expect(is.l).toBeLessThan(was.l)
    else expect(is.l).toBeGreaterThan(was.l)
    if (was.s > 0.05 && is.l > 0.05 && is.l < 0.95) expect(Math.abs(is.h - was.h) % 360).toBeLessThan(3)
  })

  it('moves as little as needed: one step less would not be readable', () => {
    const { tokens } = customSide('#ffff00', 'light')
    const back = fromHsl({ ...toHsl(tokens.accent), l: toHsl(tokens.accent).l + 0.006 })
    expect(contrast(tokens.accent, tokens.bg)).toBeGreaterThanOrEqual(3)
    expect(Math.min(contrast(back, tokens.bg), contrast(back, tokens.surface))).toBeLessThan(3)
  })

  it('stays as picked when it is already readable', () => {
    expect(customSide('#d6457a', 'light')).toMatchObject({ nudged: false, tokens: { accent: '#d6457a', onAccent: '#ffffff', bg: PRESETS.rose.light.bg } })
    expect(customSide('#ffff00', 'dark')).toMatchObject({ nudged: false, tokens: { accent: '#ffff00', onAccent: '#1d1a19', bg: PRESETS.rose.dark.bg } })
  })

  it('takes its neutrals from the default sides and tints accentSoft from the surface', () => {
    const { tokens } = customSide('#2364c8', 'light')
    expect(tokens).toMatchObject({ bg: '#f8f5f2', surface: '#ffffff', text: '#1d1a19', muted: '#766c68', line: '#ebe4df', warn: '#8f5a00', danger: '#b8322a' })
    expect([0.18, 0.15, 0.12, 0.09, 0.06].map((amount) => mix('#2364c8', '#ffffff', amount))).toContain(tokens.accentSoft)
  })
})

describe('color math', () => {
  it('reads six-digit hex in any case, and nothing else', () => {
    expect(parseHex('#D6457A')).toBe('#d6457a')
    for (const bad of ['d6457a', '#d645', '#d6457a80', '#gggggg', '', 'red']) expect(parseHex(bad)).toBeNull()
  })

  it('mixes per channel', () => {
    expect(mix('#000000', '#ffffff', 0)).toBe('#ffffff')
    expect(mix('#000000', '#ffffff', 1)).toBe('#000000')
    expect(mix('#ff0000', '#0000ff', 0.5)).toBe('#800080')
  })

  it('goes to HSL and back', () => {
    for (const hex of ['#d6457a', '#8e44c4', '#16805d', '#000000', '#ffffff', '#ffff00', '#0000ff'] as Hex[]) expect(fromHsl(toHsl(hex))).toBe(hex)
    expect(toHsl('#ff0000')).toEqual({ h: 0, s: 1, l: 0.5 })
  })

  it('matches the WCAG reference contrast values', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
    expect(contrast('#ffffff', '#ffffff')).toBe(1)
  })
})
