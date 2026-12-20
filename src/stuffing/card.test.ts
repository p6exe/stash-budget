import { describe, expect, it } from 'vitest'
import type { LocalDate, MonthKey } from '../budget/dates.ts'
import { deriveBudget, type Budget } from '../budget/derive.ts'
import { DEFAULT_SETTINGS, type Envelope, type EnvelopeId, type Movement, type MovementId, type RolloverChange, type Timestamp } from '../budget/model.ts'
import { toAmount, toCents, type Amount } from '../budget/money.ts'
import { presentCard } from './card.ts'

const d = (s: string) => s as LocalDate
const $ = (n: number): Amount => toAmount(toCents(n))!
const common = { emoji: '✉️', archived: false, createdOn: d('2026-11-01') }
const groceries: Envelope = { ...common, id: 'g' as EnvelopeId, name: 'groceries', order: 0, kind: 'variable', monthlyTarget: null }
const rent: Envelope = { ...common, id: 'r' as EnvelopeId, name: 'rent', order: 0, kind: 'fixed', bill: $(70000), dueDay: 31 }

type Fields<M = Movement> = M extends Movement ? Omit<M, 'id' | 'recordedAt' | 'note'> & { id?: string } : never
/** Rows are recorded a minute apart on dec 20, each its own save. */
const at = (today: string, ...rows: Fields[]): Budget => {
  const start = new Date(2026, 11, 20, 9).getTime()
  return deriveBudget(
    { settings: DEFAULT_SETTINGS, envelopes: [groceries, rent], movements: rows.map((r, i) => ({ ...r, id: `m${i}${r.id ?? ''}` as MovementId, recordedAt: (start + i * 60_000) as Timestamp, note: '' }) as Movement) },
    d(today),
  )
}
const pay = (cents: number, date = '2026-12-20'): Fields => ({ kind: 'income', date: d(date), amount: $(cents) })
const put = (e: Envelope, cents: number, date = '2026-12-20'): Fields => ({ kind: 'stuff', id: `/${e.id}`, date: d(date), to: e.id, amount: $(cents) })
const moveIn = (e: Envelope, cents: number): Fields => ({ kind: 'stuff', date: d('2026-12-20'), to: e.id, amount: $(cents) })
const spend = (e: Envelope, cents: number, date = '2026-12-20'): Fields => ({ kind: 'expense', date: d(date), from: e.id, amount: $(cents) })
const card = (b: Budget) => presentCard(b, 'en-US')

describe('what the card says', () => {
  it.each([
    ['nothing yet', [], 'start', '$0.00', ['add your first income, then split it across your envelopes.'], false],
    ['only scheduled income', [pay(80000, '2026-12-24')], 'waiting', '$0.00', ['$800.00 comes in on dec 24'], false],
    ['two scheduled', [pay(80000, '2026-12-24'), pay(10000, '2026-12-22')], 'waiting', '$0.00', ['$900.00 is coming, the first on dec 22'], false],
    ['income to stuff', [pay(200000)], 'ready', '$2,000.00', ['$2,000.00 came in this month'], true],
    ['income to stuff and more coming', [pay(200000), pay(80000, '2026-12-24')], 'ready', '$2,000.00', ['$2,000.00 came in this month', '$800.00 more on dec 24'], true],
    ['partly stuffed', [pay(200000), put(groceries, 50000)], 'ready', '$1,500.00', ['$2,000.00 came in this month, $500.00 stuffed'], true],
    ['left over from last month', [pay(5000, '2026-11-20')], 'ready', '$50.00', [], true],
    ['every dollar stuffed', [pay(50000), put(groceries, 50000)], 'done', '$0.00', ['all stuffed ✓'], false],
    ['every dollar moved to an envelope without stuffing', [pay(50000), moveIn(groceries, 50000)], 'done', '$0.00', ['all stuffed ✓'], false],
    ['only spending, before any income', [spend(groceries, 500)], 'start', '$0.00', ['add your first income, then split it across your envelopes.'], false],
    ['more stuffed than came in', [pay(10000), put(groceries, 20000)], 'over', '−$100.00', ["you've stuffed $100.00 more than came in. add income to even it out, or take some back from an envelope."], false],
    ['more stuffed than came in, and all of it spent', [pay(10000), put(groceries, 20000), spend(groceries, 20000)], 'over', '−$100.00', ["you've stuffed $100.00 more than came in. add income to even it out."], false],
  ] as const)('%s', (_, rows, tone, amount, lines, canStuff) => {
    expect(card(at('2026-12-20', ...rows))).toMatchObject({ tone, amount, lines, canStuff })
  })

  it('asks for an envelope when there is money and nowhere to put it', () => {
    const none = deriveBudget({ settings: DEFAULT_SETTINGS, envelopes: [], movements: [{ ...pay(5000), id: 'm' as MovementId, recordedAt: 0 as Timestamp, note: '' } as Movement] }, d('2026-12-20'))
    expect(card(none)).toMatchObject({ tone: 'ready', canStuff: false, lines: ['$50.00 came in this month', 'make an envelope below, then stuff it.'] })
  })
})

describe('a new month', () => {
  const december = [pay(200000), put(groceries, 4500), put(rent, 70000)]
  const off = [{ from: '2027-01' as MonthKey, on: false }]
  const lines = (today: string, rollover: readonly RolloverChange[], ...rows: Fields[]) => {
    const { snapshot } = at(today, ...rows)
    return card(deriveBudget({ ...snapshot, settings: { ...DEFAULT_SETTINGS, rollover } }, d(today))).lines
  }

  it.each([
    ['not before the 1st', '2026-12-31', [], december, ['$2,000.00 came in this month, $745.00 stuffed']],
    ['what carried over', '2027-01-01', [], december, ["it's january. $745.00 carried over in your envelopes."]],
    ['less what was overspent', '2027-01-01', [], [...december, spend(groceries, 5000)], ["it's january. $695.00 carried over in your envelopes."]],
    ['what carried and what came back', '2027-01-01', off, december, ["it's january. $700.00 carried over in your envelopes. $45.00 left over from december came back."]],
    ['only what came back', '2027-01-01', off, [pay(200000), put(groceries, 4500)], ["it's january. $45.00 left over from december came back."]],
    ['still there on the 20th, before any stuffing', '2027-01-20', [], [...december, pay(5000, '2027-01-19')], ["it's january. $745.00 carried over in your envelopes.", '$50.00 came in this month']],
    ['until one', '2027-01-20', [], [...december, pay(5000, '2027-01-19'), put(groceries, 1000, '2027-01-19')], ['$50.00 came in this month, $10.00 stuffed']],
    ['months later, for the month it is', '2027-04-02', off, december, ["it's april. $700.00 carried over in your envelopes."]],
    ['nothing carried', '2027-01-01', [], [pay(200000)], []],
    ['everything was stuffed', '2027-01-01', [], [pay(4500), put(groceries, 4500)], ['all stuffed ✓', "it's january. $45.00 carried over in your envelopes."]],
    ['coming income says its year', '2026-12-20', [], [pay(80000, '2027-01-02')], ['$800.00 comes in on jan 2, 2027']],
  ] as const)('%s', (_, today, rollover, rows, expected) => {
    expect(lines(today, rollover, ...rows)).toEqual(expected)
  })
})

describe('since you last stuffed', () => {
  it('splits what was put in into variable, fixed and spent, with shares that add up to the whole bar', () => {
    const since = card(at('2026-12-20', pay(100000), put(groceries, 30000), put(rent, 70000), spend(groceries, 10000))).since!
    expect(since).toMatchObject({ spent: '$100.00 spent', when: 'since you last stuffed, dec 20' })
    expect(since.parts).toEqual([
      { key: 'variable', amount: '$200.00', share: 0.2 },
      { key: 'fixed', amount: '$700.00', share: 0.7 },
      { key: 'spent', amount: '$100.00', share: 0.1 },
    ])
  })

  it('is left out before the first stuffing, and names the year once it is another one', () => {
    expect(card(at('2026-12-20', pay(100000))).since).toBeNull()
    expect(card(at('2027-01-02', pay(100000), put(groceries, 30000))).since!.when).toBe('since you last stuffed, dec 20, 2026')
  })
})
