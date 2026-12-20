import { describe, expect, it } from 'vitest'
import type { Budget, SavingsView } from '../budget/derive.ts'
import type { EnvelopeId, Movement, SavingsEnvelope, Timestamp } from '../budget/model.ts'
import { $, d, groceries, ledger, move, pay, spend, stuffing } from '../budget/testLedger.ts'
import { goalsReached, reachedWords } from './goals.ts'

const goal = (id: string, name: string, cents: number, order = 0): SavingsEnvelope => ({ archived: false, createdOn: d('2026-11-01'), id: id as EnvelopeId, name, emoji: '🚨', order, kind: 'savings', goal: $(cents), goalDate: d('2027-06-11') })
const fund = goal('s', 'emergency fund', 500000)
const trip = goal('t', 'trip', 100000, 1)
const envelopes = [groceries, fund, trip]
const income = pay(1000000, { date: '2026-12-01' })

/** The saves so far, and the next save's rows as the store would write them. */
const before = (...saves: Parameters<typeof ledger>[0]) => ledger([income, ...saves], { envelopes })
const rows = (save: Parameters<typeof ledger>[0][number], id = 'next'): Movement[] => save(id).map((m) => ({ ...m!, recordedAt: 1 as Timestamp }) as Movement)
const stored = (budget: Budget, entry: string) => budget.snapshot.movements.filter((m) => m.id.split('/')[0] === entry)
const names = (budget: Budget, saved: { was: readonly Movement[]; now: readonly Movement[] }) => goalsReached(budget, saved).map((v) => v.envelope.name)

describe('a save that reaches a goal', () => {
  it.each([
    ['a stuffing to exactly the goal', [stuffing([[fund, 400000]])], stuffing([[fund, 100000]]), ['emergency fund']],
    ['a stuffing a cent short of it', [stuffing([[fund, 400000]])], stuffing([[fund, 99999]]), []],
    ['a stuffing past it from nothing', [], stuffing([[fund, 600000]]), ['emergency fund']],
    ['a move in', [stuffing([[groceries, 100000], [fund, 450000]])], move(groceries.id, fund.id, 50000), ['emergency fund']],
    ['more for a goal already reached', [stuffing([[fund, 500000]])], stuffing([[fund, 100]]), []],
    ['two goals at once', [], stuffing([[fund, 500000], [trip, 100000], [groceries, 100]]), ['emergency fund', 'trip']],
    ['spending from a goal', [stuffing([[fund, 500000]])], spend(fund, 100), []],
    ['crossing again after going back below', [stuffing([[fund, 500000]]), spend(fund, 100)], stuffing([[fund, 100]]), ['emergency fund']],
  ] as const)('%s', (_, saves, next, expected) => {
    expect(names(before(...saves), { was: [], now: rows(next) })).toEqual(expected)
  })

  it('counts an edited stuffing that now reaches it', () => {
    const budget = before(stuffing([[fund, 400000]]))
    const was = stored(budget, 'e1')
    expect(names(budget, { was, now: rows(stuffing([[fund, 500000]]), 'e1') })).toEqual(['emergency fund'])
    expect(names(budget, { was, now: rows(stuffing([[fund, 450000]]), 'e1') })).toEqual([])
  })

  it('counts a deleted expense that puts it back over', () => {
    const budget = before(stuffing([[fund, 500000]]), spend(fund, 100))
    expect(names(budget, { was: stored(budget, 'e2'), now: [] })).toEqual(['emergency fund'])
  })

  it('counts nothing for taking money out, or for a save about other envelopes', () => {
    const budget = before(stuffing([[fund, 500000]]))
    expect(names(budget, { was: stored(budget, 'e1'), now: [] })).toEqual([])
    expect(names(budget, { was: [], now: rows(stuffing([[groceries, 100]])) })).toEqual([])
  })
})

describe('the words', () => {
  const reached = (...goals: SavingsEnvelope[]) => reachedWords(goals.map((envelope) => ({ envelope })) as unknown as SavingsView[], before())

  it('name the goal and its amount, or every goal reached at once', () => {
    expect(reached(fund)).toBe('emergency fund reached its $5,000.00 goal 🎉')
    expect(reached(fund, trip)).toBe('emergency fund and trip reached their goals 🎉')
    expect(reached(fund, trip, { ...trip, id: 'h' as EnvelopeId, name: 'house' })).toBe('emergency fund, trip and house reached their goals 🎉')
  })
})
