import { globSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEFAULT_THEME, themeCss } from './palette.ts'

const stylesheets = globSync('src/**/*.css').map((file) => ({
  file,
  css: readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''),
}))

const declared = (css: string) => new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))
const themeVars = declared(themeCss(DEFAULT_THEME))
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

  it('contain no raw color values', () => {
    const literal = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|\b(?:white|black)\b(?!-)/gi
    const found = stylesheets.flatMap(({ file, css }) => [...css.matchAll(literal)].map((m) => `${file}: ${m[0]}`))
    expect(found).toEqual([])
  })
})
