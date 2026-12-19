import { describe, expect, it } from 'vitest'
import type { LocalDate } from '../budget/dates.ts'
import { deriveBudget, type Budget } from '../budget/derive.ts'
import { DEFAULT_SETTINGS, type Envelope, type EnvelopeId, type Movement, type MovementId, type Timestamp } from '../budget/model.ts'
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
