import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { tryChange } from './change.ts'
import { addDays, addMonths, monthOf, type LocalDate, type MonthKey } from './dates.ts'
import { StashDb } from './db.ts'
import { deriveBudget, type Budget, type FixedView, type Snapshot } from './derive.ts'
import {
  DEFAULT_SETTINGS,
  OUTSIDE,
  READY,
  adding,
  deleting,
  flowOf,
  isEnvelopeId,
  moneyMove,
  newEntryId,
  newMovementId,
  stuffDrafts,
  undoing,
  type Change,
  type Envelope,
  type EnvelopeId,
  type Movement,
  type MovementDraft,
  type MovementId,
  type Pot,
  type Receipt,
  type Timestamp,
} from './model.ts'
import { toAmount, toCents, type Amount } from './money.ts'
import { createStore, RecordError } from './store.ts'

const d = (s: string) => s as LocalDate
const $ = (n: number): Amount => toAmount(toCents(n))!
const TODAY = d('2026-12-10')

const envelope = (i: number): Envelope =>
  ({
    id: `e${i}` as EnvelopeId,
    name: `e${i}`,
    emoji: '✉️',
    order: i,
    archived: false,
    createdOn: d('2026-01-01'),
    ...(i % 3 === 0 ? { kind: 'variable', monthlyTarget: null } : i % 3 === 1 ? { kind: 'fixed', bill: $(5000), dueDay: 15 } : { kind: 'savings', goal: $(90000), goalDate: d('2027-06-01') }),
  }) as Envelope

const [a, b] = ['e0', 'e3'] as EnvelopeId[]
type Fields<M = Movement> = M extends Movement ? Omit<M, 'id' | 'recordedAt' | 'note' | 'date'> & { date?: LocalDate } : never
const rowsOf = (...fields: Fields[]) => fields.map((f, i) => ({ date: TODAY, ...f, id: `m${i}` as MovementId, recordedAt: i as Timestamp, note: '' }) as Movement)
const book = (movements: readonly Movement[], envelopes = [0, 1, 2, 3].map(envelope)) => deriveBudget({ settings: DEFAULT_SETTINGS, envelopes, movements }, TODAY)

describe('tryChange', () => {
  const rows = rowsOf({ kind: 'income', amount: $(10000) }, { kind: 'stuff', to: a, amount: $(6000) }, { kind: 'expense', from: a, amount: $(5000) }, { kind: 'move', from: a, to: b, amount: $(500) })
  const [income, stuff, expense, move] = rows
  const edit = (was: Movement, fields: object): Change => ({ was: [was], now: [{ ...was, ...fields } as Movement] })
  const add = (fields: object) => adding({ id: 'new' as MovementId, date: TODAY, note: '', ...fields } as MovementDraft)

  // a holds $5.00, b $5.00, ready $40.00
  it.each<[string, Change, { refused?: object; shorts?: object[] }]>([
    ['an expense may overspend, and says by how much', add({ kind: 'expense', from: a, amount: 1200 }), { shorts: [{ pot: a, by: 700 }] }],
    ['income that was stuffed may be deleted', deleting([income]), { shorts: [{ pot: READY, by: 6000 }] }],
    ['income that was stuffed may be lowered', edit(income, { amount: 5000 }), { shorts: [{ pot: READY, by: 1000 }] }],
    ['a move takes everything its source holds', add({ kind: 'move', from: a, to: b, amount: 500 }), {}],
    ['a move takes no more than that', add({ kind: 'move', from: a, to: b, amount: 501 }), { refused: { reason: 'not-enough', from: a, has: 500, asked: 501 } }],
    ['a raised move counts what it already took', edit(move, { amount: 1001 }), { refused: { reason: 'not-enough', from: a, has: 1000, asked: 1001 } }],
    ['a move out of ready takes no more than is ready', add({ kind: 'stuff', to: a, amount: 4001 }), { refused: { reason: 'not-enough', from: READY, has: 4000, asked: 4001 } }],
    ['a stuffing that was spent may be lowered', edit(stuff, { amount: 1000 }), { shorts: [{ pot: a, by: 4500 }] }],
    ['a move whose money was needed may be pointed elsewhere', edit(move, { to: READY }), {}],
    ['an expense may move to another envelope', edit(expense, { from: b }), { shorts: [{ pot: b, by: 4500 }] }],
    ['a move to itself is refused', add({ kind: 'move', from: a, to: a, amount: 1 }), { refused: { reason: 'same-pot' } }],
    ['a move ahead of time is refused', add({ kind: 'move', from: a, to: b, amount: 1, date: addDays(TODAY, 1) }), { refused: { reason: 'future-date', kind: 'move' } }],
    ['an unknown envelope is refused', add({ kind: 'expense', from: 'nope', amount: 1 }), { refused: { reason: 'unknown-envelope', id: 'nope' } }],
    ['a row that changed since is refused', { was: [{ ...expense, amount: $(1) }], now: [] }, { refused: { reason: 'changed-elsewhere', gone: false } }],
    ['a row that is gone is refused', { was: [{ ...expense, id: 'gone' as MovementId }], now: [{ ...expense, id: 'gone' as MovementId, amount: $(1) }] }, { refused: { reason: 'changed-elsewhere', gone: true } }],
  ])('%s', (_, change, { refused = null, shorts = [] }) => {
    const trial = tryChange(book(rows), change)
    expect(trial.rejection).toEqual(refused)
    if (!refused) expect(trial.shorts).toEqual(shorts)
  })

  it('lets the other rows of a stuffing change around an archived envelope, and not its own', () => {
    const envelopes = [{ ...envelope(0), archived: true }, envelope(3)]
    const stuffing = [a, b].map((to) => ({ kind: 'stuff', id: `s/${to}` as MovementId, to, amount: $(1000), date: TODAY, note: '', recordedAt: 5 as Timestamp }) as Movement)
    const back = { kind: 'move', id: 'back' as MovementId, from: a, to: READY, amount: $(1000), date: TODAY, note: 'archived', recordedAt: 6 as Timestamp } as Movement
    const budget = book([income, ...stuffing, back], envelopes)
    const now = (first: number, second: number) => stuffing.map((m, i) => ({ ...m, amount: $([first, second][i]) }) as Movement)
    expect(tryChange(budget, { was: stuffing, now: now(1000, 400) }).rejection).toBeNull()
    expect(tryChange(budget, { was: stuffing, now: now(900, 400) }).rejection).toEqual({ reason: 'archived-envelope', id: a })
    expect(tryChange(budget, deleting(stuffing)).rejection).toEqual({ reason: 'archived-envelope', id: a })
  })
})

afterEach(() => vi.useRealTimers())

const random = (seed: number) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const byId = (rows: readonly Movement[]) => rows.toSorted((x, y) => (x.id < y.id ? -1 : 1))

/** What is on screen: ready and every group's total. */
const shown = (budget: Budget) => budget.ready.amount + budget.groups.reduce((total, g) => total + g.total, 0)

/** Counted from the rows alone, without derive: what came in less what went out, up to today. */
function net({ movements }: Snapshot, today: LocalDate): number {
  let total = 0
  for (const m of movements) {
    if (m.date > today) continue
    const { from, to } = flowOf(m)
    if (from === OUTSIDE) total += m.amount
    if (to === OUTSIDE) total -= m.amount
  }
  return total
}

describe('property: random histories through the real store', () => {
  it('money adds up after every add, edit, delete, undo, archive, bill paid or skipped, rollover switched, and day or month that passes', { timeout: 120_000 }, async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const seen: Record<string, number> = {}
    const count = (what: string) => (seen[what] = (seen[what] ?? 0) + 1)

    for (let seed = 1; seed <= 60; seed++) {
      const r = random(seed * 7919)
      const int = (n: number) => Math.floor(r() * n)
      const pick = <T,>(xs: readonly T[]): T => xs[int(xs.length)]
      const stash = new StashDb(`random-${seed}`)
      const store = createStore(stash)
      let today = TODAY
      let clock = new Date(2026, 11, 10, 9).getTime()
      vi.setSystemTime(clock)
      const rollover = seed % 4 === 0 ? [{ from: '2026-01' as MonthKey, on: false }] : []
      await store.restoreBackup({ format: 'stash-backup', schema: 2, exportedAt: 0 as Timestamp, settings: { ...DEFAULT_SETTINGS, rollover }, envelopes: [0, 1, 2, 3, 4].map(envelope), movements: [] })
      let older: Receipt | null = null

      for (let step = 0; step < 110; step++) {
        const where = `seed ${seed}, step ${step}`
        vi.setSystemTime((clock += 60_000))
        const before = await store.load()
        const budget = deriveBudget(before, today)
        const history = budget.history()
        const entries = [...history.scheduled, ...history.days.flatMap((day) => day.entries)]
        const active = before.envelopes.filter((e) => !e.archived)
        const pots: Pot[] = [READY, ...before.envelopes.map((e) => e.id)]
        const anyDay = () => addDays(today, int(50) - 40)
        const pastDay = () => addDays(today, -int(40))
        const plan = () => new Map(active.filter(() => r() < 0.6).map((e) => [e.id, $(1 + int(5000))]))
        const id = newMovementId()

        let change: Change | null = null
        const roll = int(17)
        if (roll <= 1) change = adding({ kind: 'income', id, amount: $(1 + int(20000)), date: anyDay(), note: '' })
        else if (roll <= 3) change = adding({ kind: 'expense', id, from: pick(before.envelopes).id, amount: $(1 + int(9000)), date: anyDay(), note: '' })
        else if (roll === 4) {
          // Often takes what undoing a deleted move would need, which chance alone hardly ever does.
          const wanted = older?.was[0] && flowOf(older.was[0]).from
          const from = wanted && wanted !== OUTSIDE && r() < 0.6 ? wanted : pick(pots)
          const all = toAmount(budget.balance(from))
          const move = moneyMove({ id, from, to: pick(pots), amount: all && r() < 0.5 ? all : $(1 + int(9000)), date: pastDay(), note: '' })
          change = move && adding(move)
        } else if (roll === 5) change = adding(...stuffDrafts(newEntryId(), plan(), pastDay()))
        else if (roll === 6 && entries.length > 0) change = deleting(pick(entries).rows)
        else if (roll <= 8 && entries.length > 0) {
          const entry = pick(entries)
          if (entry.kind === 'stuffing') change = { was: entry.rows, now: stuffDrafts(entry.id, plan(), entry.date) }
          else {
            const { recordedAt: _, ...draft } = entry.rows[0] as Movement
            const elsewhere = draft.kind === 'expense' && r() < 0.4 ? { from: pick(before.envelopes).id } : {}
            change = { was: entry.rows, now: [{ ...draft, amount: $(1 + int(9000)), ...(r() < 0.3 ? { date: pastDay() } : {}), ...elsewhere } as MovementDraft] }
          }
        } else if (roll === 9 && active.length > 1) await store.archiveEnvelope(pick(active).id, today, newMovementId()).then(() => count('archived'), () => count('archive refused'))
        else if (roll === 10) {
          const archived = before.envelopes.filter((e) => e.archived)
          if (archived.length > 0) await store.bringBackEnvelope(pick(archived).id)
        } else if (roll === 11) today = addDays(today, r() < 0.2 ? 31 + int(100) : int(9))
        else if (roll === 12 && older) {
          change = undoing(older)
          older = null
        } else if (roll === 13) {
          const on = r() < 0.5
          await store.setRollover(on, today)
          const after = deriveBudget(await store.load(), today)
          for (const pot of pots) expect(after.balance(pot), where).toBe(budget.balance(pot))
          for (const e of before.envelopes) for (const back of [0, -1, -2]) expect(after.envelopeMonth(e.id, addMonths(budget.thisMonth, back)), where).toEqual(budget.envelopeMonth(e.id, addMonths(budget.thisMonth, back)))
          const next = after.envelopeMonth('e0' as EnvelopeId, addMonths(budget.thisMonth, 1))!
          expect(next.returned, where).toBe(on ? 0 : Math.max(0, budget.balance('e0' as EnvelopeId)))
          count(on ? 'rollover on' : 'rollover off')
        } else if (roll >= 14) {
          const view = budget.envelope(pick(['e1', 'e4']) as EnvelopeId) as FixedView
          const { id: bill, archived } = view.envelope
          if (roll === 14 && (view.missed || view.skipped)) {
            const { month } = (view.missed ?? view.skipped)!
            await store.skipBill(bill, month, view.missed !== null)
            const after = deriveBudget(await store.load(), today)
            for (const pot of pots) expect(after.balance(pot), where).toBe(budget.balance(pot))
            expect(after.envelope(bill), where).toMatchObject({ missed: view.skipped, skipped: view.missed })
            count(view.missed ? 'skipped' : 'owed after all')
          } else if (roll > 14 && !archived && view.payable.length > 0) {
            const { month, owed } = view.payable[0]
            const receipt = (await store.payBill(bill, month, today))!
            const paid = await store.load()
            const after = deriveBudget(paid, today)
            expect(after.balance(bill), where).toBe(budget.balance(bill) - owed)
            expect((after.envelope(bill) as FixedView).payable, where).toEqual(view.payable.slice(1))
            expect(paid.movements.filter((m) => !receipt.now.some((n) => n.id === m.id)), where).toEqual(before.movements)
            expect(await store.payBill(bill, month, today), where).toBeNull()
            count(month === budget.thisMonth ? 'paid this month' : 'paid last month')
            if (receipt.now[0].id.split(':').length > 3) count('paid beside a payment that was changed')
            if (r() < 0.3) {
              await store.change(undoing(receipt), today)
              expect(byId((await store.load()).movements), where).toEqual(byId(before.movements))
            }
          }
        }

        if (change && change.was.length + change.now.length > 0) {
          const trial = tryChange(budget, change)
          const result = await store.change(change, today).catch((e: unknown) => {
            if (e instanceof RecordError) return e.rejection
            throw e
          })
          if ('reason' in result) {
            expect(trial.rejection, where).toEqual(result)
            expect(await store.load(), where).toEqual(before)
            count(change.held ? `undo refused: ${result.reason}` : result.reason)
            if (change.held && result.reason === 'not-enough') {
              expect(trial.after.balance(result.from), where).toBeLessThan(0)
              expect(trial.after.balance(result.from), where).toBeLessThan(change.held.get(result.from)!)
            }
          } else {
            expect(trial.rejection, where).toBeNull()
            count(change.held ? 'undone later' : change.was.length === 0 ? 'added' : change.now.length === 0 ? 'deleted' : 'edited')
            const saved = await store.load()
            const after = deriveBudget(saved, today)
            for (const pot of pots) expect(trial.after.balance(pot), where).toBe(after.balance(pot))
            // Only a fact, or taking a plan back, may leave a pot shorter than it was.
            const plans = change.was.length === 0 && result.now.every((m) => m.kind === 'stuff' || m.kind === 'move')
            if (plans) for (const pot of pots) expect(after.balance(pot), where).toBeGreaterThanOrEqual(Math.min(0, budget.balance(pot), change.held?.get(pot) ?? 0))
            await store.change(change, today)
            expect(await store.load(), `${where}, retried`).toEqual(saved)

            // Already so before it was asked for, such as a second undo: it changed nothing to take back.
            if (JSON.stringify(byId(saved.movements)) === JSON.stringify(byId(before.movements))) continue

            await store.change(undoing(result), today)
            expect(byId((await store.load()).movements), `${where}, undone`).toEqual(byId(before.movements))
            await store.change({ ...change, now: result.now }, today)
            expect(byId((await store.load()).movements), `${where}, done again`).toEqual(byId(saved.movements))
            const tookPlanBack = result.now.length === 0 && result.was.every((m) => m.kind === 'stuff' || m.kind === 'move')
            if (tookPlanBack || (!older && r() < 0.3)) older = result
          }
        }

        const end = await store.load()
        const now = deriveBudget(end, today)
        expect(shown(now), where).toBe(net(end, today))
        for (const e of end.envelopes) if (e.archived) expect(now.balance(e.id), where).toBe(0)
        const { carriedIn, sweptThisMonth, incomeThisMonth, stuffedThisMonth, returnedThisMonth, amount } = now.ready
        expect(carriedIn + sweptThisMonth + incomeThisMonth - stuffedThisMonth + returnedThisMonth, where).toBe(amount)
        for (const back of [0, -1, -2]) {
          const month = now.month(addMonths(now.thisMonth, back))
          expect(month.spending.reduce((total, s) => total + s.amount, 0), where).toBe(month.moneyOut)
          expect(month.days.flatMap((d) => d.entries).length, where).toBe(now.history().days.concat({ date: today, entries: now.history().scheduled }).flatMap((d) => d.entries).filter((e) => monthOf(e.date) === month.month).length)
          for (const bill of month.upcoming) if (bill.kind === 'bill') expect((now.envelope(bill.envelope.id) as FixedView).payable, where).toContainEqual({ month: bill.month, due: bill.date, owed: bill.amount })
        }
        for (const e of now.history().days.flatMap((day) => day.entries)) for (const m of e.rows) expect(Object.values(flowOf(m)).some((p) => p === READY || isEnvelopeId(p)), where).toBe(true)
      }
      await stash.delete()
    }
    // A generator that never reaches a case proves nothing about it.
    for (const what of ['added', 'edited', 'deleted', 'undone later', 'archived', 'not-enough', 'archived-envelope', 'undo refused: not-enough', 'undo refused: changed-elsewhere', 'rollover on', 'rollover off', 'skipped', 'owed after all', 'paid this month', 'paid last month', 'paid beside a payment that was changed']) expect(seen[what] ?? 0, `${what}: ${JSON.stringify(seen)}`).toBeGreaterThan(0)
  })
})
