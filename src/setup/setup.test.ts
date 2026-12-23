import { describe, expect, it } from 'vitest'
import type { LocalDate } from '../budget/dates.ts'
import { CURRENCIES } from '../budget/money.ts'
import type { FormValues } from '../envelopes/form.ts'
import { TEMPLATES } from '../envelopes/kinds.ts'
import { currencyForLanguages } from './currency.ts'
import { readSetup, startSetup, summaryOf, withStarter, type SetupValues, type Step } from './form.ts'

const TODAY = '2026-12-20' as LocalDate
const read = (setup: SetupValues, upTo: Step = 'envelopes') => readSetup(setup, TODAY, upTo, 'en-US')

/** `start` with these starters ticked and typed into. */
function ticked(picks: Record<string, Partial<FormValues>>, money = ''): SetupValues {
  const start: SetupValues = { ...startSetup('USD'), money }
  return Object.entries(picks).reduce((setup, [name, typed]) => {
    const { id } = setup.starters.find((s) => s.seed.name === name)!
    return withStarter(setup, id, (s) => ({ ...s, picked: true, values: { ...s.values, ...typed } }))
  }, start)
}
const idOf = (setup: SetupValues, name: string) => setup.starters.find((s) => s.seed.name === name)!.id
const plan = (setup: SetupValues) => {
  const reading = read(setup)
  if (!reading.ok) throw new Error('expected a plan')
  return reading.plan
}

describe('the currency setup starts on', () => {
  it.each([
    [['en-GB'], 'GBP'],
    [['fr-FR', 'en-US'], 'EUR'],
    [['de-CH'], 'CHF'],
    [['zh-Hant-HK'], 'HKD'],
    [['en', 'en-CA'], 'CAD'],
    // The first region is where the phone is, offered or not.
    [['ja-JP', 'en-US'], null],
    [['en'], null],
    [[], null],
    [['not a language', 'pl-PL'], 'PLN'],
  ])('%j is %s', (languages, currency) => {
    expect(currencyForLanguages(languages)).toBe(currency)
  })

  it('can be any currency stash offers', () => {
    const home = { USD: 'US', EUR: 'DE', GBP: 'GB', CAD: 'CA', AUD: 'AU', NZD: 'NZ', CHF: 'CH', SEK: 'SE', NOK: 'NO', DKK: 'DK', PLN: 'PL', MXN: 'MX', BRL: 'BR', INR: 'IN', SGD: 'SG', HKD: 'HK', ZAR: 'ZA' }
    for (const currency of CURRENCIES) expect(currencyForLanguages([`en-${home[currency]}`])).toBe(currency)
  })
})

describe('reading setup', () => {
  it('starts with every template and none of them ticked', () => {
    const start = startSetup('EUR')
    expect(start.starters.map((s) => s.seed)).toEqual(TEMPLATES)
    expect(start.starters.some((s) => s.picked)).toBe(false)
    expect(plan(start)).toEqual({ currency: 'EUR', income: null, envelopes: [] })
  })

  it('makes the income and the ticked envelopes, in template order whatever order they were ticked in', () => {
    const setup = ticked({ 'emergency fund': { goal: '5,000', goalDate: '2027-06-11' }, rent: { bill: '$701.42' }, groceries: {}, 'fun money': { target: '50' } }, '1,200.50')
    expect(plan(setup)).toEqual({
      currency: 'USD',
      income: { id: setup.incomeId, amount: 120050 },
      envelopes: [
        { id: idOf(setup, 'groceries'), kind: 'variable', emoji: '🛒', name: 'groceries', monthlyTarget: null },
        { id: idOf(setup, 'fun money'), kind: 'variable', emoji: '🎉', name: 'fun money', monthlyTarget: 5000 },
        { id: idOf(setup, 'rent'), kind: 'fixed', emoji: '🏠', name: 'rent', bill: 70142, dueDay: 1 },
        { id: idOf(setup, 'emergency fund'), kind: 'savings', emoji: '🚨', name: 'emergency fund', goal: 500000, goalDate: '2027-06-11' },
      ],
    })
  })

  it.each([
    ['', null],
    ['0', null],
    ['  ', null],
    ['20', 2000],
  ])('money typed as %j is %s', (money, amount) => {
    expect(plan({ ...startSetup('USD'), money }).income?.amount ?? null).toBe(amount)
  })

  it('stops at money that is not money, before the envelopes', () => {
    const setup = ticked({ rent: {} }, '12.505')
    expect(read(setup)).toMatchObject({ ok: false, first: { step: 'money' }, problems: { money: "that doesn't look like an amount" } })
  })

  it('says what every ticked envelope lacks in the form’s own words, and points at the first', () => {
    const setup = ticked({ 'phone bill': {}, rent: {}, 'emergency fund': { goal: '10', goalDate: TODAY }, groceries: { target: 'abc' } })
    const reading = read(setup)
    if (reading.ok) throw new Error('expected problems')
    expect(reading.first).toEqual({ step: 'envelopes', id: idOf(setup, 'groceries'), field: 'target' })
    expect(Object.fromEntries(setup.starters.flatMap((s) => (reading.problems.starters.has(s.id) ? [[s.seed.name, reading.problems.starters.get(s.id)]] : [])))).toEqual({
      groceries: { target: "that doesn't look like an amount" },
      rent: { bill: 'how much is the bill?' },
      'phone bill': { bill: 'how much is the bill?', dueDay: "pick the day it's due" },
      'emergency fund': { goalDate: 'pick a date after today' },
    })
  })

  it('leaves the envelopes alone while on the money step, and what an unticked one holds', () => {
    const setup = ticked({ rent: { bill: 'abc' } })
    expect(read(setup, 'money').ok).toBe(true)
    expect(read(withStarter(setup, idOf(setup, 'rent'), (s) => ({ ...s, picked: false }))).ok).toBe(true)
  })
})

describe('the summary', () => {
  it.each([
    ['money and envelopes', ticked({ groceries: {}, 'fun money': {} }, '500'), '$500.00 to split across 2 envelopes'],
    ['one envelope', ticked({ groceries: {} }, '500'), '$500.00 to split across 1 envelope'],
    ['money alone', ticked({}, '500'), '$500.00 to budget'],
    ['envelopes alone', ticked({ groceries: {} }), '1 envelope, ready for money'],
    ['neither', ticked({}), 'nothing added yet'],
  ])('%s', (_, setup, words) => {
    expect(summaryOf(plan(setup), 'en-US').words).toBe(words)
  })

  it('is in the currency just picked', () => {
    expect(summaryOf(plan({ ...startSetup('GBP'), money: '5' }), 'en-US').words).toBe('£5.00 to budget')
  })
})
