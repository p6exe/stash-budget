import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseScale, rootFontSize, scaleOf, TEXT_BOOT_SCRIPT, TEXT_SCALE_KEY } from './textSize.ts'

describe('the text scale', () => {
  it.each([
    [17, 1],
    [14, 0.85],
    [21, 21 / 17],
    [34, 2],
    [53, 2],
    [NaN, 1],
    [0, 1],
    [-17, 1],
    [Infinity, 1],
  ])('%s px is %s', (px, scale) => {
    expect(scaleOf(px)).toBe(scale)
  })

  it('leaves the root alone at the default', () => {
    expect(rootFontSize(1)).toBe('')
    expect(rootFontSize(1.5)).toBe('150%')
  })

  it.each([
    [null, 1],
    ['', 1],
    ['big', 1],
    ['0', 1],
    ['0.5', 1],
    ['9', 1],
    ['{"v":1}', 1],
    ['1.5', 1.5],
    [String(21 / 17), 21 / 17],
  ])('stored as %j reads as %s', (raw, scale) => {
    expect(parseScale(raw)).toBe(scale)
  })
})

describe('the boot script', () => {
  afterEach(() => vi.unstubAllGlobals())
  const boot = (raw: string | null) => {
    const style = { fontSize: '' }
    vi.stubGlobal('localStorage', { getItem: (key: string) => (key === TEXT_SCALE_KEY ? raw : null) })
    vi.stubGlobal('document', { documentElement: { style } })
    new Function(TEXT_BOOT_SCRIPT)()
    return style.fontSize
  }

  it('applies exactly what the app would, for a good or a bad stored value', () => {
    for (const raw of [null, '', '1.5', '2', '0.85', '9', 'big', '{}']) expect(boot(raw)).toBe(rootFontSize(parseScale(raw)))
  })

  it('leaves the page alone when storage is blocked', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked') } })
    expect(() => new Function(TEXT_BOOT_SCRIPT)()).not.toThrow()
  })
})
