import { describe, expect, it } from 'vitest'
import { deriveBudget, type Budget } from '../budget/derive.ts'
import type { LocalDate, MonthKey } from '../budget/dates.ts'
import { toAmount, toCents, type Amount } from '../budget/money.ts'
import { DEFAULT_SETTINGS, type Envelope, type EnvelopeId, type Movement, type MovementId, type Timestamp } from '../budget/model.ts'
import { dateNear, monthName, ordinal, present, shortDate } from './present.ts'

const d = (s: string) => s as LocalDate
const $ = (n: number): Amount => toAmount(toCents(n))!
const common = { emoji: '✉️', order: 0, archived: false, createdOn: d('2026-12-01') }
const groceries: Envelope = { ...common, id: 'groceries' as EnvelopeId, name: 'groceries', kind: 'variable', monthlyTarget: null }
const rent: Envelope = { ...common, id: 'rent' as EnvelopeId, name: 'rent', kind: 'fixed', bill: $(70142), dueDay: 31 }
const JAN_5 = '2027-01-05'
const phone: Envelope = { ...common, id: 'phone' as EnvelopeId, name: 'phone bill', kind: 'fixed', bill: $(1250), dueDay: 18 }
const fund: Envelope = { ...common, id: 'fund' as EnvelopeId, name: 'emergency fund', kind: 'savings', goal: $(500000), goalDate: d('2027-06-11') }

type Step = readonly [kind: 'stuff' | 'expense', envelope: Envelope, cents: number, date?: string]

/** The envelope as derived from a real ledger: $10,000 of income on dec 1, then `steps`. */
function shown(envelope: Envelope, steps: readonly Step[], today = '2026-12-11') {
  const movements: Movement[] = [{ kind: 'income', id: 'pay' as MovementId, date: d('2026-12-01'), amount: $(1000000), note: '', recordedAt: 0 as Timestamp }]
  steps.forEach(([kind, e, cents, date = '2026-12-02'], i) => {
    const fields = { id: `m${i}` as MovementId, date: d(date), amount: $(cents), note: '', recordedAt: (i + 1) as Timestamp }
    movements.push(kind === 'stuff' ? { ...fields, kind, to: e.id } : { ...fields, kind, from: e.id })
  })
  const budget: Budget = deriveBudget({ settings: DEFAULT_SETTINGS, envelopes: [groceries, rent, phone, fund], movements }, d(today))
  return present(budget.envelope(envelope.id)!, budget, 'en-US')
}

describe('variable envelopes', () => {
  it.each([
    ['ok', [['stuff', groceries, 10000]], { tone: 'ok', corner: null, done: false, bar: 1, label: 'groceries, $100.00, 100% left' }],
    ['low under 20% left', [['stuff', groceries, 10000], ['expense', groceries, 8800]], { tone: 'low', corner: 'low', bar: 0.12, label: 'groceries, $12.00, low, 12% left' }],
    ['empty', [], { tone: 'empty', corner: 'empty', bar: 0, label: 'groceries, $0.00, empty' }],
    ['empty after spending it all', [['stuff', groceries, 500], ['expense', groceries, 500]], { tone: 'empty', corner: 'empty', label: 'groceries, $0.00, empty' }],
    ['overspent', [['stuff', groceries, 500], ['expense', groceries, 1700]], { tone: 'overspent', corner: 'overspent', bar: 0, amount: '−$12.00', label: 'groceries, −$12.00, overspent by $12.00' }],
  ] as const)('%s', (_, steps, expected) => {
    expect(shown(groceries, steps)).toMatchObject(expected)
  })
})

describe('fixed envelopes', () => {
  it.each([
    ['upcoming with nothing in it', [], '2026-12-11', { tone: 'empty', corner: 'dec 18', bar: 0, label: 'phone bill, $0.00, due dec 18, needs $12.50' }],
    ['partly funded', [['stuff', phone, 500]], '2026-12-11', { tone: 'ok', corner: 'dec 18', bar: 0.4, label: 'phone bill, $5.00, due dec 18, needs $7.50' }],
    ['funded', [['stuff', phone, 1250]], '2026-12-11', { tone: 'funded', corner: 'dec 18', done: true, bar: 1, label: 'phone bill, $12.50, funded, due dec 18' }],
    ['overdue and short', [['stuff', phone, 500]], '2026-12-19', { tone: 'overdue', corner: 'overdue', bar: 0.4, label: 'phone bill, $5.00, overdue since dec 18, needs $7.50' }],
    ['overdue though funded', [['stuff', phone, 1250]], '2026-12-19', { tone: 'overdue', corner: 'overdue', label: 'phone bill, $12.50, overdue since dec 18' }],
    ['paid', [['stuff', phone, 1250], ['expense', phone, 1250, '2026-12-10']], '2026-12-11', { tone: 'paid', corner: 'paid', done: true, bar: 1, label: 'phone bill, $0.00, paid for december' }],
    ['overspent beats every bill status', [['stuff', phone, 1250], ['expense', phone, 2000, '2026-12-10']], '2026-12-11', { tone: 'overspent', corner: 'overspent', label: 'phone bill, −$7.50, overspent by $7.50' }],
    ["last month's unpaid, with its money there", [['stuff', phone, 1250]], JAN_5, { tone: 'overdue', corner: 'dec unpaid', done: false, bar: 0.5, label: "phone bill, $12.50, december's bill isn't marked paid, $12.50" }],
    ['with enough for both', [['stuff', phone, 2500]], JAN_5, { tone: 'overdue', corner: 'dec unpaid', bar: 1, label: "phone bill, $25.00, december's bill isn't marked paid, $12.50" }],
    ["last month's partly paid", [['stuff', phone, 1250], ['expense', phone, 1000, '2026-12-10']], JAN_5, { corner: 'dec unpaid', label: "phone bill, $2.50, december's bill isn't marked paid, $2.50" }],
    ['overspent beats that too', [['expense', phone, 500, '2026-12-10']], JAN_5, { tone: 'overspent', corner: 'overspent', label: 'phone bill, −$5.00, overspent by $5.00' }],
    ["last month's paid", [['stuff', phone, 1250], ['expense', phone, 1250, '2026-12-18']], JAN_5, { tone: 'empty', corner: 'jan 18', label: 'phone bill, $0.00, due jan 18, needs $12.50' }],
  ] as const)('%s', (_, steps, today, expected) => {
    expect(shown(phone, steps, today)).toMatchObject(expected)
  })

  it('shows next month\'s date for a bill made after its due day, never overdue', () => {
    const late: Envelope = { ...phone, createdOn: d('2026-12-20') }
    const budget = deriveBudget({ settings: DEFAULT_SETTINGS, envelopes: [late], movements: [] }, d('2026-12-20'))
    expect(present(budget.envelope(late.id)!, budget, 'en-US')).toMatchObject({ tone: 'empty', corner: 'jan 18', label: 'phone bill, $0.00, due jan 18, needs $12.50' })
  })
})

describe('savings envelopes', () => {
  const of = 'emergency fund, $%s saved of $5,000.00 goal by jun 11, 2027, '
  it.each([
    ['not started', [], '2026-12-11', { tone: 'empty', amountNote: 'saved', detail: 'of $5,000.00 goal · by jun 11, 2027', corner: '$833.34 to go', done: false, bar: 0, status: 'needs $833.34 this month' }],
    ['needing the rest of this month\'s share', [['stuff', fund, 50000]], '2026-12-11', { tone: 'ok', corner: '$333.34 to go', done: false, bar: 0.1, status: 'needs $333.34 this month' }],
    ['on track', [['stuff', fund, 83334]], '2026-12-11', { tone: 'ok', corner: 'on track', done: true, status: 'on track, $833.34 in this month' }],
    ['a cent under the goal', [['stuff', fund, 499999]], '2026-12-11', { tone: 'ok', corner: 'on track', done: true, status: 'on track, $4,999.99 in this month' }],
    ['reached at exactly the goal', [['stuff', fund, 500000]], '2026-12-11', { tone: 'reached', corner: 'reached', done: true, bar: 1, status: 'goal reached' }],
    ['on its date', [['stuff', fund, 120000]], '2027-06-11', { tone: 'ok', corner: '$3,800.00 to go', status: 'needs $3,800.00 this month' }],
    ['past its date', [['stuff', fund, 120000]], '2027-06-12', { tone: 'overdue', corner: 'date passed', done: false, bar: 0.24, status: '$3,800.00 short of the goal, which was due jun 11' }],
    ['past its date in another year', [['stuff', fund, 120000]], '2028-01-02', { status: '$3,800.00 short of the goal, which was due jun 11, 2027' }],
    ['overspent', [['expense', fund, 100]], '2026-12-11', { tone: 'overspent', corner: 'overspent', bar: 0, status: 'overspent by $1.00' }],
  ] as const)('%s', (_, steps, today, expected) => {
    expect(shown(fund, steps, today)).toMatchObject(expected)
  })

  it('names everything the tile shows, the pace in full', () => {
    expect(shown(fund, []).label).toBe(`${of.replace('%s', '0.00')}needs $833.34 this month`)
    expect(shown(fund, [['stuff', fund, 500000]]).label).toBe(`${of.replace('%s', '5,000.00')}goal reached`)
  })
})

describe('words', () => {
  it('writes dates in the device locale, lowercased, with the year only when asked', () => {
    expect(shortDate(d('2026-12-31'), 'en-US')).toBe('dec 31')
    expect(shortDate(d('2027-06-11'), 'en-US', { year: true })).toBe('jun 11, 2027')
    expect(shortDate(d('2026-12-31'), 'en-GB')).toBe('31 dec')
  })

  it('adds the year to a day of another year, and names months', () => {
    expect([d('2026-12-31'), d('2027-01-02')].map((day) => dateNear(day, d('2026-12-20'), 'en-US'))).toEqual(['dec 31', 'jan 2, 2027'])
    expect([monthName('2026-12' as MonthKey, 'en-US'), monthName('2026-12' as MonthKey, 'en-US', 'short')]).toEqual(['december', 'dec'])
  })

  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 30, 31].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '30th', '31st'])
  })
})
