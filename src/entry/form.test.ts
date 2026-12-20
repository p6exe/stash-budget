import { describe, expect, it } from 'vitest'
import { tryChange } from '../budget/change.ts'
import type { Budget } from '../budget/derive.ts'
import { newMovementId, READY, type EntryId, type MovementId } from '../budget/model.ts'
import { toCents } from '../budget/money.ts'
import { $, d, fun, groceries, gym, ledger, move, pay, refund, rent, spend, stuffing, TODAY } from '../budget/testLedger.ts'
import { choosePot, coverStart, readForm, startForm, type EntryForm, type EntryStart } from './form.ts'

const locale = 'en-US'
const read = (b: Budget, form: EntryForm) => readForm(b, form, null, locale)
const start = (b: Budget, s: EntryStart = { mode: 'new' }) => startForm(b, s, null)
const typed = (form: EntryForm, cents: number): EntryForm => ({ ...form, pad: { cents: toCents(cents), selected: false } })
/** $320.00 ready, groceries $100.00, fun money $5.00, rent −$20.00. */
const usual = () => ledger([pay(42500), stuffing([[groceries, 10000], [fun, 500]]), spend(rent, 2000)])

describe('where a form starts', () => {
  const none = { envelopes: [] }
  it.each([
    ['nothing at all', ledger([], none), 'income'],
    ['envelopes but no money in any', ledger([pay(1000)]), 'income'],
    ['money put in an envelope once, even if it was spent', ledger([pay(1000), stuffing([[groceries, 1000]]), spend(groceries, 1000)]), 'expense'],
    ['every envelope archived since', ledger([pay(1000), stuffing([[groceries, 1000]])], { envelopes: [{ ...groceries, archived: true }] }), 'income'],
  ])('%s', (_, b, kind) => {
    expect(start(b).kind).toBe(kind)
  })

  it('an expense offers the last envelope spent from, or the only one, and no move does', () => {
    const b = ledger([pay(10000), stuffing([[groceries, 1000], [fun, 1000]]), spend(fun, 100)])
    expect(read(b, start(b)).pots).toMatchObject([{ pot: fun.id, words: '$9.00 left' }])
    expect(read(b, { ...start(b), kind: 'move' }).pots).toMatchObject([{ pot: null }, { pot: null }])
    const one = ledger([pay(10000), stuffing([[groceries, 1000]])], { envelopes: [groceries] })
    expect(read(one, start(one)).pots).toMatchObject([{ pot: groceries.id }])
    const several = ledger([pay(10000), stuffing([[groceries, 1000]])])
    expect(read(several, typed(start(several), 100)).next).toEqual({ do: 'choose', side: 'from', label: 'choose an envelope' })
  })

  it('starts on the day it was opened for, whichever kind it becomes', () => {
    const on = (date: string) => start(usual(), { mode: 'new', date: d(date) })
    expect(['expense', 'income'].map((kind) => read(usual(), { ...on('2026-12-24'), kind } as EntryForm).date)).toEqual(['2026-12-24', '2026-12-24'])
    expect(read(usual(), { ...on('2026-12-18'), kind: 'move' }).date).toBe('2026-12-18')
    expect(on(TODAY).picked).toBeNull()
  })

  it("keeps its suggestion when another tab spends from somewhere else", () => {
    const saves = [pay(10000), stuffing([[groceries, 1000], [fun, 1000]]), spend(fun, 100)]
    const form = start(ledger(saves))
    expect(read(ledger([...saves, spend(groceries, 100)]), form).pots).toMatchObject([{ pot: fun.id }])
  })

  it('cover takes what is short from ready when that is enough, and asks otherwise', () => {
    const b = usual()
    expect(b.balance(rent.id)).toBe(-2000)
    expect(coverStart(b, rent.id)).toEqual({ mode: 'new', kind: 'move', from: READY, to: rent.id, amount: 2000 })
    const poor = ledger([pay(1000), spend(rent, 2000)])
    expect(coverStart(poor, rent.id)).toMatchObject({ from: undefined, to: rent.id, amount: 2000 })
    const over = ledger([stuffing([[groceries, 1000]])])
    expect(coverStart(over, READY)).toMatchObject({ from: undefined, to: READY, amount: 1000 })
  })
})

describe('switching kinds', () => {
  it('keeps the amount, the note, the day and the envelope that was chosen', () => {
    const b = usual()
    const form = { ...choosePot(typed(start(b), 1200), 'from', groceries.id), note: 'milk', picked: d('2026-12-24') }
    expect(read(b, form).next).toMatchObject({ label: 'schedule $12.00', change: { now: [{ kind: 'expense', from: groceries.id, date: '2026-12-24', note: 'milk' }] } })
    const asMove = read(b, choosePot({ ...form, kind: 'move' }, 'to', fun.id))
    expect(asMove).toMatchObject({ date: TODAY, line: { words: "moves can't be dated ahead, so this one is today" }, next: { label: 'move $12.00', change: { now: [{ kind: 'move', from: groceries.id, to: fun.id, date: TODAY, note: 'milk' }] } } })
    expect(read(b, { ...form, kind: 'income' }).next).toMatchObject({ label: 'schedule $12.00', change: { now: [{ kind: 'income', note: 'milk' }] } })
    expect(read(b, { ...form, kind: 'expense' }).date).toBe('2026-12-24')
  })

  it('ready to stuff is for moves only: an expense goes back to its suggestion', () => {
    const b = ledger([pay(10000), stuffing([[groceries, 1000]]), spend(groceries, 100)])
    const form = choosePot({ ...start(b), kind: 'move' }, 'from', READY)
    expect(read(b, { ...form, kind: 'expense' }).pots).toMatchObject([{ pot: groceries.id }])
  })

  it('choosing the pot on the other side swaps the two', () => {
    const b = usual()
    const form = choosePot(choosePot({ ...start(b), kind: 'move' }, 'from', groceries.id), 'to', fun.id)
    expect(choosePot(form, 'from', fun.id)).toMatchObject({ from: fun.id, to: groceries.id })
    expect(choosePot(form, 'to', groceries.id)).toMatchObject({ from: fun.id, to: groceries.id })
    expect(choosePot({ ...form, to: null }, 'to', groceries.id)).toMatchObject({ from: null, to: groceries.id })
  })
})

describe('what a new entry says', () => {
  const b = usual()
  const expense = (cents: number, extra: Partial<EntryForm> = {}) => read(b, { ...typed(start(b), cents), from: groceries.id, ...extra })
  const moving = (from: EntryForm['from'], to: EntryForm['to'], cents: number) => read(b, { ...typed(start(b), cents), kind: 'move', from, to })

  it('an expense', () => {
    expect(expense(0)).toMatchObject({ title: 'add expense', pots: [{ words: '$100.00 left', short: false }], line: null, next: { do: 'type', label: 'enter an amount' } })
    expect(expense(4210)).toMatchObject({ pots: [{ words: '$57.90 left', short: false }], line: null, next: { do: 'save', label: 'spend $42.10', done: 'spent' } })
    expect(expense(11200)).toMatchObject({ pots: [{ words: 'overspent by $12.00', short: true, bar: 0 }], line: null, next: { do: 'save', label: 'spend $112.00' } })
  })

  it('a day', () => {
    expect(expense(100, { picked: d('2026-12-18') })).toMatchObject({ line: { words: 'counted from dec 18', tone: 'plain' }, next: { label: 'spend $1.00' } })
    expect(expense(100, { picked: d('2026-12-24') })).toMatchObject({ pots: [{ words: '$100.00 left' }], line: { words: 'scheduled. it counts from dec 24, not before' }, next: { label: 'schedule $1.00', done: 'scheduled' } })
    expect(expense(100, { picked: d('2062-12-24') })).toMatchObject({ dateOk: false, line: { words: 'pick a date within a year of today', tone: 'danger' }, next: { do: 'date', label: 'pick another date' } })
  })

  it('a move', () => {
    expect(moving(null, null, 100).next).toEqual({ do: 'choose', side: 'from', label: 'choose where from' })
    expect(moving(READY, null, 100).next).toEqual({ do: 'choose', side: 'to', label: 'choose where to' })
    expect(moving(READY, rent.id, 2000)).toMatchObject({
      title: 'move money',
      pots: [{ name: 'ready to stuff', words: 'will have $300.00' }, { name: 'rent', words: 'will have $0.00', short: false }],
      next: { label: 'move $20.00', done: 'moved', change: { now: [{ kind: 'stuff', to: rent.id }] } },
    })
    expect(moving(READY, rent.id, 500)).toMatchObject({ pots: [{}, { words: 'overspent by $15.00', short: true }], next: { do: 'save' } })
    expect(moving(groceries.id, READY, 2000).next).toMatchObject({ change: { now: [{ kind: 'move', from: groceries.id, to: READY }] } })
  })

  it('a move of too much says what there is and offers it', () => {
    expect(moving(fun.id, groceries.id, 1200)).toMatchObject({
      pots: [{ words: 'has $5.00', short: true }, { words: 'has $100.00', short: false }],
      line: { words: 'fun money has only $5.00', tone: 'danger', chip: { words: 'move all $5.00', amount: 500 } },
      next: { do: 'nothing', label: 'not enough to move' },
    })
    expect(moving(rent.id, groceries.id, 1200)).toMatchObject({ line: { words: 'rent has nothing to move', chip: undefined }, pots: [{ words: 'overspent by $20.00' }, {}] })
  })

  it('with no envelopes an expense asks for one first, and income does not', () => {
    const none = ledger([], { envelopes: [] })
    expect(read(none, { ...start(none), kind: 'expense' }).next).toEqual({ do: 'make', label: 'make an envelope first' })
    expect(read(none, typed(start(none), 100)).next).toMatchObject({ do: 'save', label: 'add $1.00' })
  })

  it('an envelope archived in another tab is not chosen any more', () => {
    expect(read(b, { ...typed(start(b), 100), from: gym.id, suggested: null }).next).toMatchObject({ do: 'choose' })
  })
})

describe('what an edit says', () => {
  const saves = [pay(100000), stuffing([[groceries, 60000], [rent, 40000]]), spend(groceries, 4210, { note: 'milk' }), move(groceries.id, fun.id, 5000), spend(fun, 5000), refund(rent, 100)]
  const b = ledger(saves)
  const entry = (id: string) => b.entry(id as EntryId)!
  const edit = (id: string, fields: Partial<EntryForm> = {}, now = b) => readForm(now, { ...startForm(b, { mode: 'edit', id: id as EntryId }, entry(id)), ...fields }, entry(id), locale)
  const cents = (n: number): Partial<EntryForm> => ({ pad: { cents: toCents(n), selected: false } })

  it('starts as it was saved, with nothing to save', () => {
    expect(startForm(b, { mode: 'edit', id: 'e2' as EntryId }, entry('e2'))).toMatchObject({ id: 'e2', kind: 'expense', pad: { cents: 4210, selected: true }, picked: TODAY, note: 'milk', from: groceries.id, to: null })
    for (const id of ['e0', 'e2', 'e3', 'e5']) expect(edit(id).next).toEqual({ do: 'nothing', label: 'no changes yet' })
    expect(['e0', 'e2', 'e3', 'e5'].map((id) => edit(id).title)).toEqual(['edit income', 'edit expense', 'edit move', 'edit refund'])
  })

  it('counts the balance without the old amount', () => {
    expect(edit('e2', cents(2000))).toMatchObject({ pots: [{ words: '$530.00 left' }], next: { do: 'save', label: 'save changes', done: 'saved', change: { was: entry('e2').rows, now: [{ id: 'e2', amount: 2000, note: 'milk' }] } } })
    expect(edit('e2', cents(0))).toMatchObject({ pots: [{ words: '$550.00 left' }], next: { do: 'type' } })
    expect(edit('e3', cents(60790))).toMatchObject({ line: { words: 'groceries has only $557.90', chip: { amount: 55790 } } })
  })

  it('says what a correction leaves short where no card does', () => {
    expect(edit('e0', cents(70000))).toMatchObject({ line: { words: 'ready to stuff will be $300.00 short', tone: 'danger' }, next: { do: 'save' } })
    expect(edit('e3', { to: READY })).toMatchObject({ line: { words: 'fun money will be overspent by $50.00' }, next: { do: 'save' } })
    expect(edit('e3', cents(1000))).toMatchObject({ line: null, pots: [{}, { words: 'overspent by $40.00' }] })
  })

  it('keeps its own day however old it is', () => {
    const old = ledger([spend(groceries, 100, { date: '2024-01-05' })])
    const row = old.entry('e0' as EntryId)!
    const form = startForm(old, { mode: 'edit', id: 'e0' as EntryId }, row)
    expect(readForm(old, typed(form, 200), row, locale)).toMatchObject({ dateOk: true, line: null, next: { do: 'save' } })
    expect(readForm(old, { ...typed(form, 200), picked: d('2024-01-06') }, row, locale)).toMatchObject({ dateOk: false, next: { do: 'date' } })
  })

  it('is locked by an archived envelope', () => {
    const locked = ledger([spend(gym, 100)])
    const row = locked.entry('e0' as EntryId)!
    expect(readForm(locked, startForm(locked, { mode: 'edit', id: 'e0' as EntryId }, row), row, locale).locked).toBe(gym.id)
    expect(edit('e2').locked).toBeNull()
  })

  it('stops when another tab changed or deleted it', () => {
    const gone = tryChange(b, { was: entry('e2').rows, now: [] }).after
    expect(edit('e2', cents(1), gone)).toMatchObject({ line: { words: 'this is gone. it was deleted in another tab', chip: undefined }, next: { do: 'nothing', label: 'nothing to save' } })
    const changed = tryChange(b, { was: entry('e2').rows, now: [{ ...entry('e2').rows[0], amount: $(1) }] }).after
    expect(edit('e2', cents(2), changed)).toMatchObject({ line: { words: 'this changed in another tab', chip: { words: 'show it', reload: true } }, next: { do: 'nothing' } })
  })

  it('every change it offers is one the store takes', () => {
    for (const [id, fields] of [['e0', cents(1)], ['e2', cents(99999)], ['e3', { to: READY }], ['e3', cents(100)], ['e5', cents(5)]] as const) {
      const { next } = edit(id, fields)
      expect(next.do === 'save' && tryChange(b, next.change).rejection).toBeNull()
    }
    expect(newMovementId()).not.toBe('e0' as MovementId)
  })
})
