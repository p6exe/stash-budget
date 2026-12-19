import { describe, expect, it } from 'vitest'
import { PRESETS, contrast, type PresetId, type Scheme } from './palette.ts'

const sides = (Object.keys(PRESETS) as PresetId[]).flatMap((preset) =>
  (['light', 'dark'] as Scheme[]).map((scheme) => ({ preset, scheme, t: PRESETS[preset][scheme] })),
)

describe('every preset side meets the contrast floor', () => {
  it.each(sides)('$preset $scheme: body and muted text reach 4.5:1 on bg and surface', ({ t }) => {
    for (const ground of [t.bg, t.surface]) {
      expect(contrast(t.text, ground)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(t.muted, ground)).toBeGreaterThanOrEqual(4.5)
    }
    expect(contrast(t.text, t.accentSoft)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(sides)('$preset $scheme: accent reaches 3:1 wherever it is drawn as large text or an icon', ({ t }) => {
    expect(contrast(t.accent, t.bg)).toBeGreaterThanOrEqual(3)
    expect(contrast(t.accent, t.surface)).toBeGreaterThanOrEqual(3)
    expect(contrast(t.accent, t.accentSoft)).toBeGreaterThanOrEqual(3)
  })

  it.each(sides)('$preset $scheme: warn and danger read as text on every ground a tile uses, and show as a fill on the bar track', ({ t }) => {
    for (const tone of [t.warn, t.danger]) {
      for (const ground of [t.bg, t.surface, t.accentSoft]) expect(contrast(tone, ground)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(tone, t.line)).toBeGreaterThanOrEqual(3)
    }
  })

  it.each(sides)('$preset $scheme: muted reaches 3:1 on line, for the large words of a button that is not ready', ({ t }) => {
    expect(contrast(t.muted, t.line)).toBeGreaterThanOrEqual(3)
  })

  it.each(sides)('$preset $scheme: onAccent is the better of white and ink, and reaches 3:1', ({ t }) => {
    const best = Math.max(contrast('#ffffff', t.accent), contrast('#1d1a19', t.accent))
    expect(contrast(t.onAccent, t.accent)).toBe(best)
    expect(best).toBeGreaterThanOrEqual(3)
  })
})

describe('contrast', () => {
  it('matches the WCAG reference values', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
    expect(contrast('#ffffff', '#ffffff')).toBe(1)
  })
})
