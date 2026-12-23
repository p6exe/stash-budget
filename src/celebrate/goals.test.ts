import { describe, expect, it } from 'vitest'
import type { Budget, SavingsView } from '../budget/derive.ts'
import type { Envelope, EnvelopeId, Movement, SavingsEnvelope, Timestamp } from '../budget/model.ts'
import { $, d, fun, groceries, gym, ledger, move, pay, refund, rent, spend, stuffing } from '../budget/testLedger.ts'
import { celebrationFor, goalsReached, monthStuffed, reachedWords } from './goals.ts'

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
    expect(reached(fund)).toBe('emergency fund reached its $5,000.00 goal')
    expect(reached(fund, trip)).toBe('emergency fund and trip reached their goals')
    expect(reached(fund, trip, { ...trip, id: 'h' as EnvelopeId, name: 'house' })).toBe('emergency fund, trip and house reached their goals')
  })
})

describe('a month fully stuffed', () => {
  const food = { ...groceries, monthlyTarget: $(30000) } as const
  const share = { ...fund, goal: $(120000), goalDate: d('2027-04-10') }
  // Needs 300 for food, 700 for rent and 300 for the fund. Fun money asks for nothing.
  const all = [food, fun, rent, gym, share]
  type Saves = Parameters<typeof ledger>[0]
  const month = (saves: Saves, own: readonly Envelope[] = all, today?: string) => ledger([income, ...saves], { envelopes: own, today })
  const paidNovember = spend(rent, 70000, { date: '2026-11-30' })
  const almost = [stuffing([[rent, 70000]], { date: '2026-11-02' }), paidNovember, stuffing([[food, 30000], [rent, 70000], [share, 29999]])]
  const full = [...almost, stuffing([[share, 1]])]
  const crosses = (saves: Saves, next: Saves[number], own?: readonly Envelope[]) => monthStuffed(month(saves, own), { was: [], now: rows(next) })

  it.each<[string, Saves, Saves[number], boolean]>([
    ['the last cent of the last envelope', almost, stuffing([[share, 1]]), true],
    ['one stuffing for everything', almost.slice(0, 2), stuffing([[food, 30000], [rent, 70000], [share, 30000]]), true],
    ['more than was needed', almost, stuffing([[share, 500]]), true],
    ['a move from an envelope that asks for nothing', [...almost, stuffing([[fun, 5]])], move(fun.id, share.id, 5), true],
    ['a stuffing that still leaves a cent', almost.slice(0, 2), stuffing([[food, 30000], [rent, 70000], [share, 29999]]), false],
    ['more into a month already full', full, stuffing([[fun, 100]]), false],
    ['a move that fills one and empties another', almost, move(food.id, share.id, 1), false],
    ['spending', almost, spend(food, 100), false],
    ['paying the bill', almost, spend(rent, 70000), false],
    ['income', almost, pay(100), false],
  ])('%s', (_, saves, next, expected) => {
    expect(crosses(saves, next)).toBe(expected)
  })

  it('is never reached by an expense, whatever is short', () => {
    for (const short of [food, rent, share])
      for (const cents of [1, 29999, 30000, 70000, 200000])
        for (const date of ['2026-11-30', '2026-12-20', '2026-12-24'])
          for (const from of all.filter((e) => e !== gym)) {
            const rest = ([[food, 30000], [rent, 70000], [share, 30000]] as [Envelope, number][]).filter(([e]) => e !== short)
            expect(crosses([...almost.slice(0, 2), stuffing(rest)], spend(from, cents, { date }))).toBe(false)
          }
  })

  it('counts an edited stuffing, and crossing again after money moved out', () => {
    const budget = month(almost)
    const was = stored(budget, 'e3')
    expect(monthStuffed(budget, { was, now: rows(stuffing([[food, 30000], [rent, 70000], [share, 30000]]), 'e3') })).toBe(true)
    expect(crosses([...full, move(food.id, fun.id, 500)], move(fun.id, food.id, 500))).toBe(true)
  })

  it('leaves archived envelopes out', () => {
    const hidden = { ...food, id: 'h' as EnvelopeId, archived: true }
    expect(crosses(almost, stuffing([[share, 1]]), [...all, hidden])).toBe(true)
  })

  it('needs something to have been asked for this month', () => {
    const met = { ...fund, goal: $(100) }
    const past = { ...fund, id: 'p' as EnvelopeId, goalDate: d('2026-12-01') }
    expect(crosses([], stuffing([[fun, 100]]), [fun])).toBe(false)
    expect(crosses([stuffing([[met, 100]], { date: '2026-11-02' })], stuffing([[fun, 100], [past, 100]]), [fun, met, past])).toBe(false)
    expect(crosses([stuffing([[met, 100]], { date: '2026-11-02' })], refund(fun, 100), [fun, met])).toBe(false)
  })

  it('still asks for last month’s unpaid bill', () => {
    const november = [stuffing([[food, 30000], [share, 30000]])]
    expect(crosses(november, stuffing([[rent, 70000]]))).toBe(false)
    expect(crosses(november, stuffing([[rent, 140000]]))).toBe(true)
  })

  it('says the month, the goal, or both in one line', () => {
    const says = (saves: Saves, next: Saves[number], own?: readonly Envelope[]) => celebrationFor(month(saves, own), { was: [], now: rows(next) }, 'en-US')
    expect(says(almost, stuffing([[share, 1]]))).toBe('every envelope is stuffed for december 🎉')
    expect(says(almost, stuffing([[share, 90001]]))).toBe('emergency fund reached its $1,200.00 goal, and every envelope is stuffed for december 🎉')
    expect(says(full, stuffing([[share, 90000]]))).toBe('emergency fund reached its $1,200.00 goal 🎉')
    expect(says(almost, spend(food, 1))).toBeNull()
  })
})
