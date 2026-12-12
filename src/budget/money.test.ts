import { describe, expect, it } from 'vitest'
import {
  CURRENCIES,
  KEYPAD_MAX,
  ZERO,
  currencySymbol,
  divideUp,
  formatMoney,
  formatMoneyInput,
  parseMoneyInput,
  pressBackspace,
  pressDigit,
  toAmount,
  toCents,
  type Cents,
  type Digit,
} from './money.ts'

const type = (digits: Digit[], from: Cents = ZERO) => digits.reduce(pressDigit, from)

describe('keypad', () => {
  it('types cents digit by digit: 1 2 3 4 is $12.34', () => {
    expect(type([1, 2, 3, 4])).toBe(1234)
    expect(formatMoney(type([1, 2, 3, 4]), 'USD', 'en-US')).toBe('$12.34')
  })

  it('ignores leading zeros', () => {
    expect(type([0, 0, 5])).toBe(5)
    expect(formatMoney(type([0, 0, 5]), 'USD', 'en-US')).toBe('$0.05')
  })

  it('backspace drops the last digit and stops at zero', () => {
    expect(pressBackspace(toCents(1234))).toBe(123)
    expect(pressBackspace(toCents(5))).toBe(0)
    expect(pressBackspace(ZERO)).toBe(0)
  })

  it('ignores a digit that would pass $99,999,999.99', () => {
    expect(formatMoney(KEYPAD_MAX, 'USD', 'en-US')).toBe('$99,999,999.99')
    expect(pressDigit(KEYPAD_MAX, 9)).toBe(KEYPAD_MAX)
    expect(pressDigit(toCents(999_999_999), 9)).toBe(KEYPAD_MAX)
  })
})

describe('toCents and toAmount', () => {
  it.each([0.1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])('rejects %d', (n) => {
    expect(() => toCents(n)).toThrow(RangeError)
  })

  it('accepts negative whole cents for balances', () => {
    expect(toCents(-4210)).toBe(-4210)
  })

  it('has no amount at $0.00 or below, so "add" stays disabled', () => {
    expect(toAmount(ZERO)).toBeNull()
    expect(toAmount(toCents(-1))).toBeNull()
    expect(toAmount(toCents(1))).toBe(1)
  })
})

describe('divideUp', () => {
  it('rounds a pace up so it reaches the total', () => {
    expect(divideUp(toCents(500_000), 6)).toBe(83_334)
    expect(divideUp(toCents(600), 6)).toBe(100)
    expect(divideUp(ZERO, 6)).toBe(0)
  })
})

describe('formatMoney', () => {
  it('formats US dollars with grouping', () => {
    expect(formatMoney(toCents(200_000), 'USD', 'en-US')).toBe('$2,000.00')
    expect(formatMoney(toCents(70_142), 'USD', 'en-US')).toBe('$701.42')
    expect(formatMoney(ZERO, 'USD', 'en-US')).toBe('$0.00')
  })

  it('writes negatives with a real minus sign', () => {
    expect(formatMoney(toCents(-4210), 'USD', 'en-US')).toBe('−$42.10')
  })

  it("uses the locale's separators", () => {
    expect(formatMoney(toCents(123_456), 'EUR', 'de-DE')).toBe('1.234,56 €')
  })

  it.each(CURRENCIES)('%s has exactly two minor digits, so cents mean hundredths', (currency) => {
    const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
    expect(digits.maximumFractionDigits).toBe(2)
    expect(digits.minimumFractionDigits).toBe(2)
  })
})

describe('parseMoneyInput', () => {
  const cents = (text: string, locale = 'en-US') => {
    const read = parseMoneyInput(text, locale)
    return read.ok ? read.cents : read.problem
  }

  it.each([
    ['12', 1200],
    ['12.5', 1250],
    ['12.50', 1250],
    ['  701.42 ', 70142],
    ['$1,234.56', 123456],
    ['1,234', 123400],
    ['12,50', 1250],
    ['.5', 50],
    ['0', 0],
    ['$5 ', 500],
    ['99999999.99', 999999999_9],
  ])('reads %j as %d cents in the US', (text, expected) => {
    expect(cents(text)).toBe(expected)
  })

  it.each([
    ['', 'blank'],
    ['   ', 'blank'],
    ['$', 'blank'],
    ['-5', 'not-money'],
    ['abc', 'not-money'],
    ['12.345', 'not-money'],
    ['1.234.56', 'not-money'],
    ['1e5', 'not-money'],
    ['100000000', 'too-big'],
    ['9999999999999999', 'too-big'],
  ])('refuses %j as %s', (text, problem) => {
    expect(cents(text)).toBe(problem)
  })

  it("follows the locale's decimal point", () => {
    expect(cents('1.234,56', 'de-DE')).toBe(123456)
    expect(cents('1.234', 'de-DE')).toBe(123400)
    expect(cents('12,345', 'de-DE')).toBe('not-money')
  })

  it('reads back what formatMoneyInput writes', () => {
    for (const locale of ['en-US', 'de-DE']) {
      for (const c of [1, 50, 70142, 999999999_9]) expect(cents(formatMoneyInput(toCents(c), locale), locale)).toBe(c)
    }
    expect(formatMoneyInput(toCents(70142), 'en-US')).toBe('701.42')
  })

  it('names the currency symbol for the field prefix', () => {
    expect(currencySymbol('USD', 'en-US')).toBe('$')
    expect(currencySymbol('EUR', 'en-US')).toBe('€')
    expect(currencySymbol('GBP', 'en-GB')).toBe('£')
  })
})
