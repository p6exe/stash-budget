import { describe, expect, it } from 'vitest'
import { monthOf } from '../budget/dates.ts'
import type { FixedView } from '../budget/derive.ts'
import { withSkippedBill, type FixedEnvelope } from '../budget/model.ts'
import { d, groceries, ledger, pay, rent, spend, stuffing } from '../budget/testLedger.ts'
import { mainAction, payOffer } from './bill.ts'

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
