import { describe, expect, it } from 'vitest'
import { CURRENCIES } from '../budget/money.ts'
import { currencyName, nudgeWords, weekdayName } from './words.ts'

describe('settings words', () => {
  it('name each currency in lowercase words, keeping initials and the code', () => {
    expect(currencyName('USD', 'en-US')).toBe('US dollar (USD)')
    expect(currencyName('EUR', 'en-US')).toBe('euro (EUR)')
    expect(currencyName('NZD', 'en-US')).toBe('new zealand dollar (NZD)')
    for (const currency of CURRENCIES) expect(currencyName(currency, 'en-US')).toMatch(new RegExp(`^[^A-Z]*(?:[A-Z]{2,}[^A-Z]*)*\\(${currency}\\)$`))
  })

  it('name the two days a week can start on', () => {
    expect([weekdayName(0, 'en-US'), weekdayName(1, 'en-US')]).toEqual(['sunday', 'monday'])
  })

  it('say which way a custom color moved', () => {
    expect(nudgeWords('light')).toBe('made a little darker so it stays readable')
    expect(nudgeWords('dark')).toBe('made a little lighter so it stays readable')
  })
})
