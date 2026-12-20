import { describe, expect, it } from 'vitest'
import { addDays, type MonthKey } from '../budget/dates.ts'
import type { Budget } from '../budget/derive.ts'
import type { Envelope, EnvelopeId } from '../budget/model.ts'
import { toCents, type Cents } from '../budget/money.ts'
import { $, d, fun, groceries, gym, ledger, pay, rent, spend, stuffing, TODAY } from '../budget/testLedger.ts'
import { billWords, blanksBefore, dayLabel, dayMarks, dayTitle, emptyDayWords, monthTitle, percentOf, rangesOf, slicesOf, spendFreeWords, upcomingWords, versusWords, weekdayNames } from './words.ts'

const locale = 'en-US'
const mk = (s: string) => s as MonthKey
const phone = { ...rent, id: 'p' as EnvelopeId, name: 'phone bill', emoji: '📱', bill: $(1250), dueDay: 18, createdOn: d('2026-12-01') } as const satisfies Envelope
const home = { ...rent, createdOn: d('2026-12-01') } as const satisfies Envelope
const day = (budget: Budget, date: string) => budget.month(mk(date.slice(0, 7))).days[Number(date.slice(8)) - 1]

describe('the calendar', () => {
  it('names its month and its weeks', () => {
    expect(monthTitle(mk('2026-12'), locale)).toBe('december 2026')
    expect(weekdayNames(0, locale)).toEqual(['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'])
    expect(weekdayNames(1, locale)[0]).toBe('mo')
  })

  it.each([
    ['2026-12', 0, 2],
    ['2026-12', 1, 1],
    ['2026-11', 0, 0],
    ['2026-11', 1, 6],
    ['2028-02', 0, 2],
  ] as const)('%s with weeks from day %s starts after %s blanks', (month, weekStart, blanks) => {
    expect(blanksBefore(mk(month), weekStart)).toBe(blanks)
  })

  const budget = ledger([pay(100000, { date: '2026-12-10' }), spend(groceries, 500, { date: '2026-12-12' }), spend(fun, 4210, { date: '2026-12-31' }), pay(500, { date: '2026-12-24' })], { envelopes: [groceries, fun, phone, home] })
  it.each([
    ['2026-12-09', 'wednesday, december 9', { free: false, coming: null }],
    ['2026-12-11', 'friday, december 11, spend-free', { free: true, coming: null }],
    ['2026-12-12', 'saturday, december 12', { free: false, coming: null }],
    ['2026-12-18', 'friday, december 18, spend-free, phone bill overdue', { free: true, coming: 'overdue' }],
    ['2026-12-20', 'sunday, december 20, today', { free: false, coming: null }],
    ['2026-12-24', 'thursday, december 24, income scheduled', { free: false, coming: 'due' }],
    ['2026-12-31', 'thursday, december 31, rent due, fun money scheduled', { free: false, coming: 'due' }],
    ['2027-01-18', 'monday, january 18, 2027, phone bill due', { free: false, coming: 'due' }],
  ])('%s says all it shows', (date, label, marks) => {
    expect(dayLabel(day(budget, date), budget, locale)).toBe(label)
    expect(dayMarks(day(budget, date), TODAY)).toEqual(marks)
  })

  it('heads a day, and says when nothing is on it', () => {
    expect(dayTitle(d('2026-12-24'), TODAY, locale)).toBe('thursday, december 24')
    expect(['2026-12-19', '2026-12-20', '2026-12-21'].map((date) => emptyDayWords(d(date), TODAY))).toEqual(['nothing on this day', 'nothing on this day', 'nothing scheduled'])
  })
})

describe('the spend-free card', () => {
  it('groups days in a row', () => {
    const days = (...dates: number[]) => dates.map((n) => addDays(d('2026-11-30'), n))
    expect(rangesOf(days(3, 4, 6, 7, 8, 9, 11), locale)).toBe('dec 3 to 4, dec 6 to 9, dec 11')
    expect(rangesOf(days(3, 4), 'en-GB')).toBe('3 to 4 dec')
  })

  const none = "none yet this month. a day counts once it's over with nothing spent from a variable envelope."
  it.each([
    ['nothing yet', '2026-12-20', [], '2026-12', { count: '0', label: 'spend-free days', lines: [none, 'no streak right now.'] }],
    ['one', '2026-12-20', [pay(100, { date: '2026-12-19' })], '2026-12', { count: '1', label: 'spend-free day', lines: ['dec 19.', 'a streak of 1 day, up to yesterday.'] }],
    ['several', '2026-12-20', [pay(100, { date: '2026-12-15' }), spend(groceries, 1, { date: '2026-12-16' })], '2026-12', { count: '4', label: 'spend-free days', lines: ['dec 15, dec 17 to 19.', 'a streak of 3 days, up to yesterday.'] }],
    ['a streak from last month, on the 1st', '2027-01-01', [pay(100, { date: '2026-12-30' })], '2027-01', { count: '0', label: 'spend-free days', lines: [none, 'a streak of 2 days, up to yesterday.'] }],
    ['last month, with no streak', '2027-01-01', [pay(100, { date: '2026-12-30' })], '2026-12', { count: '2', label: 'spend-free days', lines: ['dec 30 to 31.'] }],
    ['a month with none', '2026-12-20', [], '2026-11', { count: '0', label: 'spend-free days', lines: ['none in november.'] }],
    ['a month to come', '2026-12-20', [pay(100, { date: '2026-12-15' })], '2027-01', { count: '0', label: 'spend-free days', lines: ["january hasn't started yet."] }],
  ])('%s', (_, today, saves, month, expected) => {
    const budget = ledger(saves, { today })
    expect(spendFreeWords(budget.month(mk(month)), budget, locale)).toEqual(expected)
  })
})

describe('the upcoming card', () => {
  it.each([
    ['2026-12', { count: '0', lines: ['nothing coming up in december.'] }],
    ['2026-11', { count: '0', lines: ['november is over.'] }],
    ['2027-01', { count: '1', lines: [] }],
  ])('%s', (month, expected) => {
    const budget = ledger([pay(100, { date: '2027-01-04' })], { envelopes: [] })
    expect(upcomingWords(budget.month(mk(month)), budget, locale)).toMatchObject({ label: 'upcoming', ...expected })
  })
})

describe('a bill', () => {
  const words = (today: string, month: string, saves: Parameters<typeof ledger>[0] = []) => {
    const budget = ledger([pay(300000), ...saves], { envelopes: [home], today })
    const item = budget.month(mk(month)).upcoming.find((i) => i.kind === 'bill')!
    return billWords(item as Extract<typeof item, { kind: 'bill' }>, budget, locale)
  }
  const $700 = stuffing([[home, 70000]])
  it.each([
    ['not due yet', '2026-12-20', '2026-12', [$700], { amount: '$700.00', detail: 'due dec 31', label: 'rent, $700.00, due dec 31', short: null, pay: 'pay rent, spends $700.00 today' }],
    ['due today, with nothing put away for it', '2026-12-31', '2026-12', [], { detail: 'due today', short: 'paying it leaves rent overspent by $700.00', pay: 'pay rent, spends $700.00 today' }],
    ['partly paid', '2026-12-20', '2026-12', [$700, spend(home, 60000)], { amount: '$100.00', detail: 'due dec 31 · the rest of $700.00', label: 'rent, $100.00, due dec 31, the rest of $700.00', short: null }],
    ["last month's", '2027-01-02', '2026-12', [$700], { detail: 'overdue since dec 31, 2026', short: null, pay: 'pay rent, spends $700.00 on dec 31, 2026' }],
    ["next month's", '2026-12-20', '2027-01', [], { detail: 'due jan 31, 2027', short: null, pay: null }],
  ])('%s', (_, today, month, saves, expected) => {
    expect(words(today, month, saves)).toMatchObject(expected)
  })
})

describe('spending by envelope', () => {
  const seven = Array.from({ length: 7 }, (_, i): Envelope => ({ ...groceries, id: `x${i}` as EnvelopeId, name: `n${i}`, order: i }))
  it('names the five largest and puts the rest in one, which together are the whole', () => {
    const budget = ledger(seven.map((e, i) => spend(e, 1000 - i * 100)), { envelopes: seven })
    const view = budget.month(mk('2026-12'))
    const slices = slicesOf(view, budget)
    expect(slices.map((s) => [s.name, s.amount, s.percent])).toEqual([['n0', '$10.00', '20%'], ['n1', '$9.00', '18%'], ['n2', '$8.00', '16%'], ['n3', '$7.00', '14%'], ['n4', '$6.00', '12%'], ['other (2 envelopes)', '$9.00', '18%']])
    expect(slices.reduce((total, s) => total + s.share, 0)).toBeCloseTo(1)
    expect(slices.map((s) => Number(s.start.toFixed(2)))).toEqual([0, 0.2, 0.39, 0.55, 0.69, 0.82])
  })

  it('has no "other" for five, and says when one is archived', () => {
    const budget = ledger([spend(gym, 100), ...seven.slice(0, 4).map((e) => spend(e, 10))], { envelopes: [gym, ...seven] })
    expect(slicesOf(budget.month(mk('2026-12')), budget).map((s) => s.name)).toEqual(['gym (archived)', 'n0', 'n1', 'n2', 'n3'])
  })

  it.each([
    [1, 100000, 'under 1%'],
    [999, 100000, 'under 1%'],
    [1000, 100000, '1%'],
    [33333, 100000, '33%'],
    [99600, 100000, 'over 99%'],
    [100000, 100000, '100%'],
  ])('%s of %s is %s', (part, whole, words) => {
    expect(percentOf(toCents(part), toCents(whole) as Cents)).toBe(words)
  })
})

describe('against the month before', () => {
  const nov = (cents: number, date: string) => spend(groceries, cents, { date })
  const words = (month: string, today: string, ...saves: Parameters<typeof ledger>[0]) => {
    const budget = ledger([pay(100, { date: '2026-10-01' }), ...saves], { today })
    return versusWords(budget.month(mk(month)), budget, locale)
  }
  it.each([
    ['less so far', '2026-12', '2026-12-20', [nov(15000, '2026-11-20'), nov(99900, '2026-11-21'), spend(groceries, 12000)], { title: 'vs last month', words: '$120.00 spent by dec 20. by nov 20 it was $150.00, so $30.00 less.' }],
    ['more', '2026-12', '2026-12-20', [nov(1000, '2026-11-20'), spend(groceries, 12000)], { title: 'vs last month', words: '$120.00 spent by dec 20. by nov 20 it was $10.00, so $110.00 more.' }],
    ['the same, over new year', '2027-01', '2027-01-20', [spend(groceries, 500), spend(groceries, 500, { date: '2027-01-02' })], { title: 'vs last month', words: '$5.00 spent by jan 20. by dec 20, 2026 it was $5.00, so the same.' }],
    ['two whole months', '2026-11', '2026-12-20', [nov(2000, '2026-11-30'), nov(5000, '2026-10-31')], { title: 'vs october', words: '$20.00 spent in november. in october it was $50.00, so $30.00 less.' }],
    ['nothing in either', '2026-12', '2026-12-20', [], null],
    ['the first month', '2026-10', '2026-12-20', [nov(5000, '2026-10-31')], null],
  ])('%s', (_, month, today, saves, expected) => {
    expect(words(month, today, ...saves)).toEqual(expected)
  })
})
