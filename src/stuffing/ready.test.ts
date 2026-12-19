import { describe, expect, it } from 'vitest'
import { READY } from '../budget/model.ts'
import { fun, groceries, ledger, move, pay, stuffing } from '../budget/testLedger.ts'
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
  ] as const)('%s', (_, saves, steps) => {
    const budget = ledger(saves)
    const found = readySteps(budget, 'en-US')
    expect(found.map((s) => [s.words, s.amount])).toEqual(steps)
    expect(found.reduce((total, s) => total + s.amount, 0)).toBe(budget.ready.amount)
  })
})
