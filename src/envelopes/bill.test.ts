import { describe, expect, it } from 'vitest'
import { monthOf } from '../budget/dates.ts'
import type { FixedView } from '../budget/derive.ts'
import { withSkippedBill, type EnvelopeId, type FixedEnvelope, type SavingsEnvelope } from '../budget/model.ts'
import { $, d, groceries, ledger, pay, rent, spend, stuffing } from '../budget/testLedger.ts'
import { mainAction, payOffer, scheduledWords } from './bill.ts'

const home: FixedEnvelope = { ...rent, createdOn: d('2026-12-01') }
const $700 = stuffing([[home, 70000]])

/** The rent sheet's bill part, and its one accent button. */
function shown(today: string, saves: Parameters<typeof ledger>[0], envelope: FixedEnvelope = home) {
  const budget = ledger([pay(300000), ...saves], { envelopes: [groceries, envelope], today })
  const view = budget.envelope(envelope.id) as FixedView
  const offer = payOffer(view, budget, 'en-US')
  return { offer: offer && { label: offer.label, words: offer.words, short: offer.short }, main: mainAction(view, offer, budget.ready.amount > 0) }
}

describe('paying a bill from its sheet', () => {
  it.each([
    ['covered', '2026-12-20', [$700], { offer: { label: 'mark paid', words: 'spends $700.00 today. rent will have $0.00 left.', short: false }, main: 'pay' }],
    ['not covered yet: it wants money first', '2026-12-20', [stuffing([[home, 50000]])], { offer: { label: 'mark paid', words: 'spends $700.00 today. rent will be overspent by $200.00.', short: true }, main: 'stuff' }],
    ['partly paid', '2026-12-20', [$700, spend(home, 10000)], { offer: { label: 'mark paid', words: 'spends $600.00 today. rent will have $0.00 left.', short: false }, main: 'pay' }],
    ['paid', '2026-12-20', [$700, spend(home, 70000)], { offer: null, main: 'stuff' }],
    ['overspent: covering it comes first', '2026-12-20', [spend(home, 500)], { offer: { label: 'mark paid', words: 'spends $695.00 today. rent will be overspent by $700.00.', short: true }, main: 'cover' }],
    ["last month's", '2027-01-02', [$700], { offer: { label: 'mark december paid', words: 'spends $700.00 on dec 31, 2026. rent will have $0.00 left.', short: false }, main: 'pay' }],
    ["last month's, with nothing put away for it", '2027-01-02', [], { offer: { label: 'mark december paid', words: 'spends $700.00 on dec 31, 2026. rent will be overspent by $700.00.', short: true }, main: 'pay' }],
    ["this month's once last month's is paid", '2027-01-02', [stuffing([[home, 140000]]), spend(home, 70000, { date: '2026-12-31' })], { offer: { label: 'mark paid', words: 'spends $700.00 today. rent will have $0.00 left.', short: false }, main: 'pay' }],
  ] as const)('%s', (_, today, saves, expected) => {
    expect(shown(today, saves)).toEqual(expected)
  })

  it.each([
    ['all of it', '2026-12-20', [$700, spend(home, 70000, { date: '2026-12-31' })], null, '$700.00 is already scheduled for dec 31.'],
    ['part of it', '2026-12-20', [$700, spend(home, 20000, { date: '2026-12-31' })], 'spends $500.00 today. rent will have $200.00 left.', '$200.00 is already scheduled for dec 31.'],
    ['in two parts', '2026-12-20', [$700, spend(home, 30000, { date: '2026-12-31' }), spend(home, 40000, { date: '2026-12-24' })], null, '$700.00 is already scheduled, the first on dec 24.'],
    ['for next month, which is another bill', '2026-12-20', [$700, spend(home, 70000, { date: '2027-01-31' })], 'spends $700.00 today. rent will have $0.00 left.', null],
    ["this month's, while last month's is asked about", '2027-01-02', [$700, spend(home, 70000, { date: '2027-01-31' })], 'spends $700.00 on dec 31, 2026. rent will have $0.00 left.', null],
  ] as const)('scheduled already: %s', (_, today, saves, words, scheduled) => {
    const budget = ledger([pay(300000), ...saves], { envelopes: [groceries, home], today })
    const view = budget.envelope(home.id) as FixedView
    expect(payOffer(view, budget, 'en-US')?.words ?? null).toBe(words)
    expect(scheduledWords(view, budget, 'en-US')).toBe(scheduled)
  })

  it('a scheduled payment still wants its money put away', () => {
    expect(shown('2026-12-20', [stuffing([[home, 20000]]), spend(home, 70000, { date: '2026-12-31' })])).toEqual({ offer: null, main: 'stuff' })
  })

  it("asks about this month once last month's wasn't owed", () => {
    const today = '2027-01-02'
    const skipped = withSkippedBill(home, monthOf(home.createdOn), true)
    expect(shown(today, [$700], skipped)).toMatchObject({ offer: { label: 'mark paid' }, main: 'pay' })
  })

  it('offers nothing to an archived envelope, or before the first bill', () => {
    expect(shown('2026-12-20', [], { ...home, archived: true }).offer).toBeNull()
    expect(shown('2026-12-20', [], { ...home, dueDay: 18, createdOn: d('2026-12-20') }).offer).toBeNull()
  })
})

describe("a goal's sheet", () => {
  const fund: SavingsEnvelope = { archived: false, createdOn: d('2026-11-01'), id: 's' as EnvelopeId, name: 'trip', emoji: '✈️', order: 0, kind: 'savings', goal: $(100000), goalDate: d('2026-12-19') }
  const main = (today: string, saves: Parameters<typeof ledger>[0]) => {
    const budget = ledger([pay(300000, { date: '2026-12-01' }), ...saves], { envelopes: [fund], today })
    return mainAction(budget.envelope(fund.id)!, null, budget.ready.amount > 0)
  }

  it('leads with a new date once the date has passed short of the goal, and with stuff before it', () => {
    expect([main('2026-12-19', []), main('2026-12-20', []), main('2026-12-20', [stuffing([[fund, 100000]], { date: '2026-12-02' })])]).toEqual(['stuff', 'new-date', 'expense'])
  })

  it('still leads with cover when it is overspent', () => {
    expect(main('2026-12-20', [spend(fund, 100, { date: '2026-12-02' })])).toBe('cover')
  })
})
