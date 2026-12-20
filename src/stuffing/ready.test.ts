import { describe, expect, it } from 'vitest'
import type { MonthKey } from '../budget/dates.ts'
import { deriveBudget } from '../budget/derive.ts'
import { READY } from '../budget/model.ts'
import { fun, groceries, ledger, move, pay, rent, stuffing } from '../budget/testLedger.ts'
import { readySteps } from './ready.ts'

describe('what ready to stuff is made of', () => {
  it.each([
    ['nothing', [], []],
    ['a first month', [pay(100000), stuffing([[groceries, 60000]])], [['came in', 100000], ['put in envelopes', -60000]]],
    [
      'everything at once, a move out of ready counted with the stuffing and coming income left out',
      [pay(30000, { date: '2026-11-10' }), pay(100000), stuffing([[groceries, 60000]]), move(READY, fun.id, 5000), move(groceries.id, READY, 2000), pay(700, { date: '2026-12-28' })],
      [['ready on dec 1', 30000], ['came in', 100000], ['put in envelopes', -65000], ['came back from envelopes', 2000]],
    ],
    ['more stuffed than came in', [pay(1000), stuffing([[groceries, 3000]])], [['came in', 1000], ['put in envelopes', -3000]]],
    ['what the 1st swept in, apart from what was moved back', [pay(100000, { date: '2026-11-10' }), move(READY, groceries.id, 30000, { date: '2026-11-11' }), move(READY, rent.id, 5000), move(rent.id, READY, 2000)], [['ready on dec 1', 70000], ['left over from november', 30000], ['put in envelopes', -5000], ['came back from envelopes', 2000]], true],
  ] as const)('%s', (_, saves, steps, sweeps: boolean = false) => {
    const { snapshot, today } = ledger(saves)
    const budget = deriveBudget({ ...snapshot, settings: { ...snapshot.settings, rollover: sweeps ? [{ from: '2026-12' as MonthKey, on: false }] : [] } }, today)
    const found = readySteps(budget, 'en-US')
    expect(found.map((s) => [s.words, s.amount])).toEqual(steps)
    expect(found.reduce((total, s) => total + s.amount, 0)).toBe(budget.ready.amount)
  })
})
