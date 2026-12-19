import { describe, expect, it } from 'vitest'
import { KEYPAD_MAX, toCents, ZERO } from '../budget/money.ts'
import { keyOf, paste, press, type Pad, type PadKey } from './pad.ts'

const type = (start: Pad, ...keys: PadKey[]) => keys.reduce(press, start)
const at = (cents: number, selected = false): Pad => ({ cents: toCents(cents), selected })

describe('typing an amount', () => {
  it.each([
    ['cents digit by digit', at(0), [1, 2, 3, 4], 1234],
    ['$2,000.00 in four keys', at(0), [2, '00', '00', 0], 200000],
    ['nothing from zeros', at(0), [0, '00'], 0],
    ['⌫ takes the last digit', at(1234), ['backspace'], 123],
    ['⌫ on nothing', at(0), ['backspace'], 0],
    ['clear', at(1234), ['clear'], 0],
    ['a digit replaces a selected amount', at(30000, true), [5], 5],
    ['only the first digit replaces it', at(30000, true), [5, 0], 50],
    ['⌫ clears a selected amount', at(30000, true), ['backspace'], 0],
    ['a digit past the limit is ignored', at(KEYPAD_MAX), [1], KEYPAD_MAX],
    ['00 adds both zeros or neither', at(99_999_999), ['00'], 9_999_999_900],
    ['00 past the limit is ignored whole', at(100_000_000), ['00'], 100_000_000],
  ] as const)('%s', (_, start, keys, cents) => {
    expect(type(start, ...keys)).toEqual({ cents, selected: false })
  })
})

describe('other ways in', () => {
  const key = (name: string, modifier: object = {}) => keyOf({ key: name, metaKey: false, ctrlKey: false, altKey: false, ...modifier })

  it('reads digits, backspace and delete from a hardware keyboard and leaves the rest to the browser', () => {
    expect(['7', '0', 'Backspace', 'Delete'].map((k) => key(k))).toEqual([7, 0, 'backspace', 'clear'])
    expect(['Tab', 'Enter', 'ArrowLeft', 'a', '.'].map((k) => key(k))).toEqual([null, null, null, null, null])
    expect([key('v', { metaKey: true }), key('1', { ctrlKey: true }), key('1', { altKey: true })]).toEqual([null, null, null])
  })

  it('reads pasted text as money and refuses anything else', () => {
    expect(paste('12')).toEqual({ cents: 1200, selected: false })
    expect(paste('$1,234.56')?.cents).toBe(123456)
    expect(paste('0')?.cents).toBe(ZERO)
    expect(['', 'abc', '12.345', '-5'].map(paste)).toEqual([null, null, null, null])
  })
})
