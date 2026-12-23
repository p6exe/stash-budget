import { globSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_APPEARANCE, themeFor } from './appearance.ts'

const stylesheets = globSync('src/**/*.css').map((file) => ({
  file,
  css: readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''),
}))

const declared = (css: string) => new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))
const themeVars = declared(themeFor(DEFAULT_APPEARANCE).css)
const sheetVars = new Set(stylesheets.flatMap(({ css }) => [...declared(css)]))

describe('stylesheets', () => {
  it('exist (the glob found them)', () => {
    expect(stylesheets.length).toBeGreaterThan(0)
  })

  it('read only variables that the theme or a stylesheet declares', () => {
    const undeclared = stylesheets.flatMap(({ file, css }) =>
      [...css.matchAll(/var\(\s*(--[\w-]+)/g)]
        .map((m) => m[1])
        .filter((v) => !themeVars.has(v) && !sheetVars.has(v))
        .map((v) => `${file}: ${v}`),
    )
    expect(undeclared).toEqual([])
  })

  it('never redeclare a theme token', () => {
    expect([...sheetVars].filter((v) => themeVars.has(v))).toEqual([])
  })

  // Presets only promise onAccent 3:1 against accent, which is enough for large text and icons.
  it('put text on accent only at 19px or more and 900, which counts as large text, whatever the text size', () => {
    const iconOnly = ['TabBar.module.css .add']
    const onAccent = stylesheets.flatMap(({ file, css }) =>
      [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(([, , body]) => body.includes('var(--on-accent)'))
        .map(([, selector, body]) => ({ rule: `${basename(file)} ${selector.trim()}`, size: body.match(/font-size:\s*([^;]+);/)?.[1] ?? '', weight: body.match(/font-weight:\s*(\d+)/)?.[1] })),
    )
    expect(onAccent.length).toBeGreaterThan(0)
    expect(onAccent.filter(({ rule, size, weight }) => !iconOnly.includes(rule) && !((size === 'var(--large)' || size.startsWith('clamp(19px, ')) && weight === '900'))).toEqual([])
  })

  it('contain no raw color values', () => {
    const literal = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|\b(?:white|black)\b(?!-)/gi
    const found = stylesheets.flatMap(({ file, css }) => [...css.matchAll(literal)].map((m) => `${file}: ${m[0]}`))
    expect(found).toEqual([])
  })
})
