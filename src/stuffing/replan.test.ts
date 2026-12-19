import { describe, expect, it } from 'vitest'
import { sameRows, tryChange } from '../budget/change.ts'
import { READY, type EntryId } from '../budget/model.ts'
import { toCents } from '../budget/money.ts'
import { fun, groceries, gym, ledger, move, pay, rent, spend, stuffing } from '../budget/testLedger.ts'
import { planStuffing, setAmount } from './plan.ts'
import { draftFrom, replan, replanned, type Stuffing } from './replan.ts'

const saves = [pay(100000), stuffing([[groceries, 60000], [rent, 30000]]), spend(groceries, 50000)]
const open = (b = ledger(saves)) => {
  const entry = b.entry('e1' as EntryId) as Stuffing
  const { base, locked, already } = replan(b, entry)
  const plan = (draft = draftFrom(entry)) => planStuffing(base, draft, already)
  return { b, entry, base, locked, already, plan, draft: draftFrom(entry) }
}

describe('editing a stuffing', () => {
  it('starts as it was saved, planned on the budget without it', () => {
    const { b, entry, plan, locked } = open()
    expect(b.ready.amount).toBe(10000)
    expect(plan()).toMatchObject({ total: 90000, left: 10000, save: { state: 'fits' } })
    const { save } = plan()
    expect(save.state === 'fits' && sameRows(replanned(entry, locked, save.amounts).now, entry.rows)).toBe(true)
  })

  it('adds, lowers and drops envelopes in the same entry on the same day', () => {
    const { b, entry, plan, draft, locked } = open()
    const { save } = plan(setAmount(setAmount(setAmount(draft, groceries.id, toCents(55000)), rent.id, toCents(0)), fun.id, toCents(45000)))
    const trial = tryChange(b, replanned(entry, locked, save.state === 'fits' ? save.amounts : new Map()))
    expect(trial.rejection).toBeNull()
    expect(trial.after.entry('e1' as EntryId)).toMatchObject({ date: entry.date, recordedAt: entry.recordedAt, amount: 100000 })
    expect([READY, groceries.id, rent.id, fun.id].map((pot) => trial.after.balance(pot as typeof READY))).toEqual([0, 5000, 0, 45000])
  })

  it('never more than there is, but as much as it had even while ready is below zero', () => {
    expect(open().plan(setAmount(open().draft, rent.id, toCents(40001))).save).toEqual({ state: 'over', by: 1 })
    const short = open(ledger([pay(50000), ...saves.slice(1)]))
    expect(short.b.ready.amount).toBe(-40000)
    expect(short.plan().save.state).toBe('fits')
    expect(short.plan(setAmount(short.draft, rent.id, toCents(10000)))).toMatchObject({ left: -20000, save: { state: 'fits' } })
    expect(short.plan(setAmount(short.draft, rent.id, toCents(30001))).save).toMatchObject({ state: 'over' })
  })

  it('leaves the row of an archived envelope alone', () => {
    const b = ledger([pay(100000), stuffing([[groceries, 1000], [gym, 2000]]), move(gym.id, READY, 2000)])
    const { entry, locked, plan, draft } = open(b)
    expect(locked.map((m) => m.to)).toEqual([gym.id])
    const { save, total } = plan(setAmount(draft, groceries.id, toCents(500)))
    expect(total).toBe(500)
    const trial = tryChange(b, replanned(entry, locked, save.state === 'fits' ? save.amounts : new Map()))
    expect(trial.rejection).toBeNull()
    expect(trial.after.entry('e1' as EntryId)!.amount).toBe(2500)
    expect(trial.after.balance(gym.id)).toBe(0)
  })
})
