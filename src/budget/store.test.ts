import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StashDb } from './db.ts'
import { createStore, RecordError, type Backup, type BudgetLoad } from './store.ts'
import { deriveBudget } from './derive.ts'
import type { LocalDate } from './dates.ts'
import { toAmount, toCents, type Amount } from './money.ts'
import {
  DEFAULT_SETTINGS,
  READY,
  adding,
  deleting,
  newEntryId,
  newEnvelopeId,
  newMovementId,
  stuffDrafts,
  undoing,
  type EnvelopeDraft,
  type EnvelopeId,
  type Change,
  type Movement,
  type MovementDraft,
  type Rejection,
  type Timestamp,
} from './model.ts'

const TODAY = '2026-12-11' as LocalDate
const NOW = new Date(2026, 11, 11, 10, 0).getTime()
const $ = (n: number): Amount => toAmount(toCents(n))!

let names = 0
let stash: StashDb
let store: ReturnType<typeof createStore>

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  stash = new StashDb(`test-${++names}`)
  store = createStore(stash)
})

afterEach(async () => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  await stash.delete()
})

const groceries: EnvelopeDraft = { id: newEnvelopeId(), kind: 'variable', name: 'groceries', emoji: '🛒', monthlyTarget: $(30000) }
const rent: EnvelopeDraft = { id: newEnvelopeId(), kind: 'fixed', name: 'rent', emoji: '🏠', bill: $(70142), dueDay: 31 }
const fund: EnvelopeDraft = { id: newEnvelopeId(), kind: 'savings', name: 'emergency fund', emoji: '🚨', goal: $(500000), goalDate: '2027-06-11' as LocalDate }

const income = (amount: number, date = TODAY): MovementDraft => ({ kind: 'income', id: newMovementId(), amount: $(amount), date, note: 'paycheck' })
const stuff = (to: EnvelopeDraft, amount: number, date = TODAY): MovementDraft => ({ kind: 'stuff', id: newMovementId(), to: to.id, amount: $(amount), date, note: '' })
const expense = (from: EnvelopeDraft, amount: number, date = TODAY): MovementDraft => ({ kind: 'expense', id: newMovementId(), from: from.id, amount: $(amount), date, note: '' })

const record = (today: LocalDate, ...drafts: MovementDraft[]) => store.change(adding(...drafts), today)
const edit = (was: Movement, fields: object): Change => {
  const { recordedAt: _, ...draft } = was
  return { was: [was], now: [{ ...draft, ...fields } as MovementDraft] }
}

async function rejection(write: Promise<unknown>): Promise<Rejection> {
  const error = await write.then(() => null, (e: unknown) => e)
  expect(error).toBeInstanceOf(RecordError)
  return (error as RecordError).rejection
}

async function withEnvelopes() {
  for (const draft of [groceries, rent, fund]) await store.saveEnvelope(draft, TODAY)
}

describe('opening', () => {
  it('starts empty with default settings, at schema version 2', async () => {
    expect(await store.load()).toEqual({ settings: DEFAULT_SETTINGS, envelopes: [], movements: [] })
    expect(stash.verno).toBe(2)
    expect(stash.tables.map((t) => t.name).sort()).toEqual(['envelopes', 'movements', 'settings'])
  })
})

describe('schema 2 upgrade', () => {
  it('gives each schema-1 envelope the day of its first movement, else the upgrade day, and keeps its bills', async () => {
    const name = `upgrade-${++names}`
    const v1 = new Dexie(name)
    v1.version(1).stores({ envelopes: 'id', movements: 'id', settings: 'id' })
    const used = { ...rent, order: 0, archived: false }
    const unused = { ...groceries, order: 0, archived: false }
    await v1.table('envelopes').bulkPut([used, unused])
    await v1.table('movements').bulkPut([
      { ...income(100000, '2026-10-01' as LocalDate), recordedAt: 1 },
      { ...stuff(rent, 70142, '2026-10-20' as LocalDate), recordedAt: 2 },
      { ...stuff(rent, 70142, '2026-11-02' as LocalDate), recordedAt: 3 },
    ])
    v1.close()

    const upgraded = new StashDb(name)
    const snapshot = await createStore(upgraded).load()
    expect(upgraded.verno).toBe(2)
    expect(snapshot.envelopes.find((e) => e.id === rent.id)?.createdOn).toBe('2026-10-20')
    expect(snapshot.envelopes.find((e) => e.id === groceries.id)?.createdOn).toBe(TODAY)
    expect(snapshot.movements).toHaveLength(3)
    await upgraded.delete()
  })
})

describe('round trip', () => {
  it('reads back every row after the database is closed and opened again', async () => {
    await withEnvelopes()
    const drafts: MovementDraft[] = [
      income(200000),
      stuff(groceries, 10000),
      { kind: 'move', id: newMovementId(), from: groceries.id, to: READY, amount: $(500), date: TODAY, note: 'too much' },
      expense(groceries, 4210),
      { kind: 'refund', id: newMovementId(), to: groceries.id, amount: $(210), date: TODAY, note: '' },
      expense(rent, 70142, '2026-12-31' as LocalDate),
    ]
    await record(TODAY, ...drafts)
    await store.setRollover(false, TODAY)
    stash.close()

    const reopened = createStore(new StashDb(stash.name))
    const loaded = await reopened.load()
    expect(loaded.settings).toEqual({ ...DEFAULT_SETTINGS, rollover: [{ from: '2027-01', on: false }] })
    expect(loaded.envelopes).toEqual(
      expect.arrayContaining([
        { ...groceries, order: 0, archived: false, createdOn: TODAY },
        { ...rent, order: 0, archived: false, createdOn: TODAY },
        { ...fund, order: 0, archived: false, createdOn: TODAY },
      ]),
    )
    expect(loaded.envelopes).toHaveLength(3)
    expect(loaded.movements).toEqual(expect.arrayContaining(drafts.map((draft) => ({ ...draft, recordedAt: NOW }))))
    expect(loaded.movements).toHaveLength(drafts.length)
  })
})

describe('change', () => {
  it('writes a retried draft once, and an edit keeps its recorded time', async () => {
    await withEnvelopes()
    const draft = expense(groceries, 1000)
    await record(TODAY, draft)
    await record(TODAY, draft)
    vi.setSystemTime(NOW + 60_000)
    await store.change(edit((await store.load()).movements[0], { amount: 1500 }), TODAY)
    expect((await store.load()).movements).toEqual([{ ...draft, amount: 1500, recordedAt: NOW }])
  })

  it('writes nothing when any draft in a batch is rejected', async () => {
    await withEnvelopes()
    const ghost = { ...groceries, id: newEnvelopeId() }
    const why = await rejection(record(TODAY, stuff(groceries, 100), stuff(ghost, 100)))
    expect(why).toEqual({ reason: 'unknown-envelope', id: ghost.id })
    expect((await store.load()).movements).toEqual([])
  })

  it('lets only income and expense be dated after today', async () => {
    await withEnvelopes()
    const tomorrow = '2026-12-12' as LocalDate
    await record(TODAY, income(1000, tomorrow), expense(groceries, 100, tomorrow))
    expect(await rejection(record(TODAY, stuff(groceries, 100, tomorrow)))).toEqual({ reason: 'future-date', kind: 'stuff' })
    const move: MovementDraft = { kind: 'move', id: newMovementId(), from: groceries.id, to: READY, amount: $(1), date: tomorrow, note: '' }
    expect(await rejection(record(TODAY, move))).toEqual({ reason: 'future-date', kind: 'move' })
    expect((await store.load()).movements).toHaveLength(2)
  })

  it('refuses a move to the same envelope and the same id twice in one batch', async () => {
    await withEnvelopes()
    const move: MovementDraft = { kind: 'move', id: newMovementId(), from: groceries.id, to: groceries.id, amount: $(1), date: TODAY, note: '' }
    expect(await rejection(record(TODAY, move))).toEqual({ reason: 'same-pot' })
    const twice = income(100)
    expect(await rejection(record(TODAY, twice, twice))).toEqual({ reason: 'duplicate-id', id: twice.id })
  })

  it('keeps every row of an archived envelope as it is, until the envelope is brought back', async () => {
    const row = { ...expense(groceries, 100, '2026-11-02' as LocalDate), recordedAt: 1 as Timestamp } as Movement
    await store.restoreBackup(backupOf({ envelopes: [{ ...groceries, order: 0, archived: true, createdOn: TODAY }], movements: [row] }))
    const refused = { reason: 'archived-envelope', id: groceries.id }
    expect(await rejection(record(TODAY, expense(groceries, 100)))).toEqual(refused)
    expect(await rejection(store.change(edit(row, { amount: 40 }), TODAY))).toEqual(refused)
    expect(await rejection(store.change(edit(row, { note: 'typo' }), TODAY))).toEqual(refused)
    expect(await rejection(store.change(deleting([row]), TODAY))).toEqual(refused)
    expect((await store.load()).movements).toEqual([row])
    await store.bringBackEnvelope(groceries.id)
    await store.change(edit(row, { amount: 40 }), TODAY)
    expect((await store.load()).movements).toEqual([{ ...row, amount: 40 }])
  })

  it('lets one of two tabs edit, and deleting in both is one delete', async () => {
    await withEnvelopes()
    const other = new StashDb(stash.name)
    const tab = createStore(other)
    const { now } = await record(TODAY, expense(groceries, 100))
    const tries = await Promise.allSettled([store.change(edit(now[0], { amount: 200 }), TODAY), tab.change(edit(now[0], { amount: 300 }), TODAY)])
    expect(tries.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(await rejection(tab.change(deleting(now), TODAY))).toEqual({ reason: 'changed-elsewhere', gone: false })
    const [current] = (await store.load()).movements
    await Promise.all([store.change(deleting([current]), TODAY), tab.change(deleting([current]), TODAY)])
    expect(await rejection(tab.change(edit(current, { amount: 5 }), TODAY))).toEqual({ reason: 'changed-elsewhere', gone: true })
    expect((await store.load()).movements).toEqual([])
    other.close()
  })
})

const into = (...pairs: [EnvelopeDraft, number][]) => new Map(pairs.map(([e, n]) => [e.id, $(n)]))
const readyNow = async () => deriveBudget(await store.load(), TODAY).ready.amount

describe('stuffing', () => {
  it('writes once however often it is retried, even when it used up ready to stuff', async () => {
    await withEnvelopes()
    await record(TODAY, income(10000))
    const drafts = stuffDrafts(newEntryId(), into([groceries, 6000], [rent, 4000]), TODAY)
    await Promise.all([record(TODAY, ...drafts), record(TODAY, ...drafts)])
    const b = deriveBudget(await store.load(), TODAY)
    expect(b.ready.amount).toBe(0)
    expect(b.groups.map((g) => g.total)).toEqual([6000, 4000, 0])
  })

  it('refuses one cent too much, says how much there was, and writes nothing', async () => {
    await withEnvelopes()
    await record(TODAY, income(10000))
    expect(await rejection(record(TODAY, ...stuffDrafts(newEntryId(), into([groceries, 6000], [rent, 4001]), TODAY)))).toEqual({ reason: 'not-enough', from: READY, has: 10000, asked: 10001 })
    expect((await store.load()).movements).toHaveLength(1)
  })

  it('lets one of two tabs stuff the same money', async () => {
    await withEnvelopes()
    await record(TODAY, income(10000))
    const otherDb = new StashDb(stash.name)
    const tries = await Promise.allSettled([
      record(TODAY, ...stuffDrafts(newEntryId(), into([groceries, 7000]), TODAY)),
      createStore(otherDb).change(adding(...stuffDrafts(newEntryId(), into([rent, 3500], [fund, 3500]), TODAY)), TODAY),
    ])
    otherDb.close()
    expect(tries.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    const lost = tries.find((r) => r.status === 'rejected') as PromiseRejectedResult
    expect(lost.reason.rejection).toEqual({ reason: 'not-enough', from: READY, has: 3000, asked: 7000 })
    expect(await readyNow()).toBe(3000)
  })

  it('counts only income that has arrived, and lets a stuffing be lowered while ready is below zero', async () => {
    await withEnvelopes()
    await record(TODAY, income(50000, '2026-12-24' as LocalDate))
    const tooMuch = stuff(groceries, 9000)
    expect(await rejection(record(TODAY, tooMuch))).toEqual({ reason: 'not-enough', from: READY, has: 0, asked: 9000 })
    const envelope = { ...groceries, order: 0, archived: false, createdOn: TODAY }
    const row = { ...tooMuch, recordedAt: 1 as Timestamp } as Movement
    await store.restoreBackup(backupOf({ envelopes: [envelope], movements: [row] }))
    expect(await rejection(store.change(edit(row, { amount: 9001 }), TODAY))).toEqual({ reason: 'not-enough', from: READY, has: 0, asked: 9001 })
    await store.change(edit(row, { amount: 4000 }), TODAY)
    expect(await readyNow()).toBe(-4000)
  })
})

describe('undo', () => {
  let clock = NOW
  const tick = () => vi.setSystemTime((clock += 60_000))
  const back = { kind: 'move', from: groceries.id, to: READY, date: TODAY, note: '' } as const

  it('takes back a whole stuffing, then the income before it, each once however often it runs', async () => {
    await withEnvelopes()
    const pay = await record(TODAY, income(10000))
    tick()
    const stuffing = await record(TODAY, ...stuffDrafts(newEntryId(), into([groceries, 6000], [rent, 4000]), TODAY))
    expect(deriveBudget(await store.load(), TODAY).latest).toMatchObject({ kind: 'stuffing', amount: 10000 })
    await Promise.all([store.change(undoing(stuffing), TODAY), store.change(undoing(stuffing), TODAY)])
    expect(await readyNow()).toBe(10000)
    await store.change(undoing(pay), TODAY)
    expect((await store.load()).movements).toEqual([])
    expect(deriveBudget(await store.load(), TODAY).latest).toBeNull()
  })

  it('puts back the identical rows of a delete, whenever it is undone', async () => {
    await withEnvelopes()
    await record(TODAY, income(10000))
    const { now } = await record(TODAY, ...stuffDrafts(newEntryId(), into([groceries, 6000], [rent, 4000]), TODAY))
    const before = await store.load()
    tick()
    const deleted = await store.change(deleting(now), TODAY)
    tick()
    await store.change(undoing(deleted), TODAY)
    await store.change(undoing(deleted), TODAY)
    expect(await store.load()).toEqual(before)
  })

  it('puts a deleted move back even while its source is already below zero', async () => {
    await withEnvelopes()
    await record(TODAY, income(10000), stuff(groceries, 5000))
    const { now } = await record(TODAY, { ...back, id: newMovementId(), amount: $(5000) })
    await record(TODAY, expense(groceries, 700))
    const deleted = await store.change(deleting(now), TODAY)
    await store.change(undoing(deleted), TODAY)
    expect(deriveBudget(await store.load(), TODAY).balance(groceries.id)).toBe(-700)
  })

  it('refuses to put a plan back on money that went somewhere else since', async () => {
    await withEnvelopes()
    await record(TODAY, income(10000))
    const { now } = await record(TODAY, ...stuffDrafts(newEntryId(), into([groceries, 10000]), TODAY))
    const deleted = await store.change(deleting(now), TODAY)
    await record(TODAY, ...stuffDrafts(newEntryId(), into([rent, 4000]), TODAY))
    expect(await rejection(store.change(undoing(deleted), TODAY))).toEqual({ reason: 'not-enough', from: READY, has: 6000, asked: 10000 })
    expect(await readyNow()).toBe(6000)
  })

  it('refuses a stuffing once an envelope in it was archived, whose money is already back', async () => {
    await withEnvelopes()
    await record(TODAY, income(10000))
    const stuffing = await record(TODAY, ...stuffDrafts(newEntryId(), into([groceries, 6000], [rent, 4000]), TODAY))
    tick()
    await store.archiveEnvelope(groceries.id, TODAY, newMovementId())
    expect(deriveBudget(await store.load(), TODAY).latest).toBeNull()
    expect(await rejection(store.change(undoing(stuffing), TODAY))).toEqual({ reason: 'archived-envelope', id: groceries.id })
    expect(await readyNow()).toBe(6000)
  })
})

describe('saveEnvelope', () => {
  it('puts a new envelope last in its kind, made today, and keeps order, archived and creation day on edit', async () => {
    const fun: EnvelopeDraft = { id: newEnvelopeId(), kind: 'variable', name: '  fun money ', emoji: '🎉', monthlyTarget: null }
    await withEnvelopes()
    await store.saveEnvelope(fun, TODAY)
    await store.saveEnvelope(fun, TODAY)
    await store.saveEnvelope({ ...groceries, name: 'food' }, '2027-01-05' as LocalDate)
    const rows = (await store.load()).envelopes
    expect(rows.find((e) => e.id === fun.id)).toMatchObject({ name: 'fun money', order: 1, createdOn: TODAY })
    expect(rows.find((e) => e.id === groceries.id)).toMatchObject({ name: 'food', order: 0, archived: false, createdOn: TODAY })
    expect(rows).toHaveLength(4)
  })

  it('refuses a blank name and a change of kind', async () => {
    await withEnvelopes()
    expect(await rejection(store.saveEnvelope({ ...groceries, id: newEnvelopeId(), name: '   ' }, TODAY))).toEqual({ reason: 'blank-name' })
    expect(await rejection(store.saveEnvelope({ ...rent, id: groceries.id }, TODAY))).toEqual({ reason: 'kind-change' })
  })
})

describe('moveEnvelope', () => {
  const variable = (name: string): EnvelopeDraft => ({ id: newEnvelopeId(), kind: 'variable', name, emoji: '✉️', monthlyTarget: null })
  const activeNames = async () =>
    (await store.load()).envelopes
      .filter((e) => e.kind === 'variable' && !e.archived)
      .sort((a, b) => a.order - b.order)
      .map((e) => e.name)

  it('puts an envelope at an absolute position among its kind, so repeating it moves once', async () => {
    const [a, b, c] = ['a', 'b', 'c'].map(variable)
    for (const draft of [a, b, c, rent]) await store.saveEnvelope(draft, TODAY)
    await store.moveEnvelope(c.id, 0)
    await store.moveEnvelope(c.id, 0)
    expect(await activeNames()).toEqual(['c', 'a', 'b'])
    await store.moveEnvelope(c.id, 99)
    expect(await activeNames()).toEqual(['a', 'b', 'c'])
    await store.moveEnvelope(b.id, -3)
    expect(await activeNames()).toEqual(['b', 'a', 'c'])
    expect((await store.load()).envelopes.find((e) => e.id === rent.id)?.order).toBe(0)
  })

  it('ignores archived siblings and refuses an archived or unknown envelope', async () => {
    const [a, b, c] = ['a', 'b', 'c'].map(variable)
    for (const draft of [a, b, c]) await store.saveEnvelope(draft, TODAY)
    await store.archiveEnvelope(a.id, TODAY, newMovementId())
    await store.moveEnvelope(c.id, 0)
    expect(await activeNames()).toEqual(['c', 'b'])
    expect(await rejection(store.moveEnvelope(a.id, 0))).toEqual({ reason: 'archived-envelope', id: a.id })
    const ghost = newEnvelopeId()
    expect(await rejection(store.moveEnvelope(ghost, 0))).toEqual({ reason: 'unknown-envelope', id: ghost })
  })
})

describe('archiveEnvelope and bringBackEnvelope', () => {
  it('hides the envelope and sends its balance back to ready to stuff once, however often it runs', async () => {
    await withEnvelopes()
    await record(TODAY, income(10000), stuff(groceries, 4210))
    const returnId = newMovementId()
    await store.archiveEnvelope(groceries.id, TODAY, returnId)
    await store.archiveEnvelope(groceries.id, TODAY, returnId)
    await store.archiveEnvelope(groceries.id, TODAY, newMovementId())
    const snapshot = await store.load()
    expect(snapshot.envelopes.find((e) => e.id === groceries.id)?.archived).toBe(true)
    expect(snapshot.movements.filter((m) => m.kind === 'move')).toEqual([
      { kind: 'move', id: returnId, from: groceries.id, to: READY, amount: 4210, date: TODAY, note: 'archived', recordedAt: NOW },
    ])
    const b = deriveBudget(snapshot, TODAY)
    expect(b.ready.amount).toBe(10000)
    expect(b.groups[0].envelopes).toEqual([])
  })

  it('writes nothing for an envelope with nothing in it except the archived flag', async () => {
    await withEnvelopes()
    await store.archiveEnvelope(rent.id, TODAY, newMovementId())
    const snapshot = await store.load()
    expect(snapshot.movements).toEqual([])
    expect(snapshot.envelopes.find((e) => e.id === rent.id)?.archived).toBe(true)
  })

  it('refuses an overspent envelope and leaves everything as it was', async () => {
    await withEnvelopes()
    await record(TODAY, income(10000), stuff(groceries, 100), expense(groceries, 300))
    const before = await store.load()
    expect(await rejection(store.archiveEnvelope(groceries.id, TODAY, newMovementId()))).toEqual({ reason: 'archive-overspent', id: groceries.id, balance: -200 })
    expect(await store.load()).toEqual(before)
  })

  it('brings an envelope back last in its kind, without the money it returned', async () => {
    const fun: EnvelopeDraft = { id: newEnvelopeId(), kind: 'variable', name: 'fun money', emoji: '🎉', monthlyTarget: null }
    await withEnvelopes()
    await store.saveEnvelope(fun, TODAY)
    await record(TODAY, income(10000), stuff(groceries, 4210))
    await store.archiveEnvelope(groceries.id, TODAY, newMovementId())
    await store.bringBackEnvelope(groceries.id)
    await store.bringBackEnvelope(groceries.id)
    const b = deriveBudget(await store.load(), TODAY)
    expect(b.groups[0].envelopes.map((v) => [v.envelope.name, v.balance])).toEqual([
      ['fun money', 0],
      ['groceries', 0],
    ])
    expect(b.ready.amount).toBe(10000)
    expect(b.archived).toEqual([])
  })
})

describe('payBill', () => {
  it('pays the bill once however many times it is tapped', async () => {
    await withEnvelopes()
    await store.payBill(rent.id as EnvelopeId, TODAY)
    await store.payBill(rent.id as EnvelopeId, TODAY)
    const payments = (await store.load()).movements
    expect(payments).toEqual([{ kind: 'expense', id: `pay:${rent.id}:2026-12`, from: rent.id, amount: 70142, date: TODAY, note: '', recordedAt: NOW }])
  })

  it('pays only what is still owed, and nothing once paid', async () => {
    await withEnvelopes()
    await record(TODAY, expense(rent, 70000, '2026-12-01' as LocalDate))
    await store.payBill(rent.id as EnvelopeId, TODAY)
    const pay = (await store.load()).movements.find((m) => m.id.startsWith('pay:'))
    expect(pay?.amount).toBe(142)
    await store.payBill(rent.id as EnvelopeId, TODAY)
    expect((await store.load()).movements).toHaveLength(2)
  })

  it('pays next month with a new id', async () => {
    await withEnvelopes()
    await store.payBill(rent.id as EnvelopeId, TODAY)
    await store.payBill(rent.id as EnvelopeId, '2027-01-03' as LocalDate)
    expect((await store.load()).movements.map((m) => m.id).sort()).toEqual([`pay:${rent.id}:2026-12`, `pay:${rent.id}:2027-01`])
  })

  it('refuses an envelope that is not a bill', async () => {
    await withEnvelopes()
    expect(await rejection(store.payBill(groceries.id as EnvelopeId, TODAY))).toEqual({ reason: 'not-a-bill', id: groceries.id })
  })
})

describe('setRollover', () => {
  it('records the toggle once, from next month', async () => {
    await store.setRollover(false, TODAY)
    await store.setRollover(false, TODAY)
    expect((await store.load()).settings.rollover).toEqual([{ from: '2027-01', on: false }])
    await store.setRollover(true, TODAY)
    expect((await store.load()).settings).toEqual(DEFAULT_SETTINGS)
  })
})

function backupOf(rows: Partial<Pick<Backup, 'envelopes' | 'movements' | 'settings'>>): Backup {
  return { format: 'stash-backup', schema: 2, exportedAt: NOW as Timestamp, settings: DEFAULT_SETTINGS, envelopes: [], movements: [], ...rows }
}

describe('backup', () => {
  it('restores by replacing everything, and exports exactly what is stored', async () => {
    await withEnvelopes()
    await record(TODAY, income(999))
    const backup = backupOf({
      settings: { ...DEFAULT_SETTINGS, currency: 'EUR' },
      envelopes: [{ ...fund, order: 0, archived: false, createdOn: TODAY }],
      movements: [{ ...stuff(fund, 500), recordedAt: 7 as Timestamp }],
    })
    await store.restoreBackup(backup)
    await store.restoreBackup(backup)
    expect(await store.exportBackup()).toEqual(backup)
  })

  it('refuses a backup from another schema and keeps the data', async () => {
    await withEnvelopes()
    await expect(store.restoreBackup({ ...backupOf({}), schema: 1 })).rejects.toThrow()
    expect((await store.load()).envelopes).toHaveLength(3)
  })
})

describe('persistent storage', () => {
  it('is requested once, after the first successful write, never at load or after a rejected write', async () => {
    const persist = vi.fn(async () => true)
    vi.stubGlobal('navigator', { storage: { persist } })
    await store.load()
    await rejection(record(TODAY, stuff(groceries, 100)))
    expect(persist).not.toHaveBeenCalled()
    await withEnvelopes()
    await record(TODAY, income(100))
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('does not break a write where the browser has no storage API', async () => {
    vi.stubGlobal('navigator', {})
    await withEnvelopes()
    expect((await store.load()).envelopes).toHaveLength(3)
  })
})

describe('watch', () => {
  const next = (loads: BudgetLoad[], count: number) => vi.waitFor(() => expect(loads.length).toBeGreaterThanOrEqual(count), { timeout: 2000 })

  it('emits the snapshot, then a new one after every write', async () => {
    vi.useRealTimers()
    const loads: BudgetLoad[] = []
    const stop = store.watch((load) => loads.push(load))
    await next(loads, 1)
    expect(loads[0]).toEqual({ status: 'ready', snapshot: { settings: DEFAULT_SETTINGS, envelopes: [], movements: [] } })
    await store.saveEnvelope(groceries, TODAY)
    await next(loads, 2)
    const last = loads.at(-1)!
    expect(last.status === 'ready' && last.snapshot.envelopes.map((e) => e.name)).toEqual(['groceries'])
    stop()
  })

  it('reports a database that cannot be opened instead of hanging', async () => {
    vi.useRealTimers()
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open(stash.name, 50)
      open.onsuccess = () => (open.result.close(), resolve())
      open.onerror = () => reject(open.error)
    })
    const loads: BudgetLoad[] = []
    const stop = store.watch((load) => loads.push(load))
    await next(loads, 1)
    expect(loads[0].status).toBe('failed')
    stop()
  })
})

describe('a ledger written by the version before spending and moving', () => {
  // Exactly the rows that version stored, written without the store.
  const [g, r] = ['0b6d1c1e-5b7e-4c5e-9d2f-1f0a6c1b2a01', '0b6d1c1e-5b7e-4c5e-9d2f-1f0a6c1b2a02']
  const [pay, stuffing, later] = ['aa6d1c1e-5b7e-4c5e-9d2f-1f0a6c1b2a03', 'bb6d1c1e-5b7e-4c5e-9d2f-1f0a6c1b2a04', 'cc6d1c1e-5b7e-4c5e-9d2f-1f0a6c1b2a05']
  const envelopes = [
    { id: g, kind: 'variable', name: 'groceries', emoji: '🛒', order: 0, archived: false, createdOn: '2026-12-01', monthlyTarget: 40000 },
    { id: r, kind: 'fixed', name: 'rent', emoji: '🏠', order: 0, archived: false, createdOn: '2026-12-01', bill: 80000, dueDay: 1 },
  ]
  const movements = [
    { kind: 'income', id: pay, amount: 200000, date: '2026-12-02', note: 'paycheck', recordedAt: NOW - 3 },
    { kind: 'stuff', id: `${stuffing}/${g}`, to: g, amount: 40000, date: '2026-12-02', note: '', recordedAt: NOW - 2 },
    { kind: 'stuff', id: `${stuffing}/${r}`, to: r, amount: 80000, date: '2026-12-02', note: '', recordedAt: NOW - 2 },
    { kind: 'income', id: later, amount: 50000, date: '2026-12-24', note: '', recordedAt: NOW - 1 },
  ]

  it('reads the same and stays as it was written', async () => {
    await stash.envelopes.bulkAdd(envelopes as never)
    await stash.movements.bulkAdd(movements as never)
    const budget = deriveBudget(await store.load(), TODAY)
    expect(budget.ready).toMatchObject({ amount: 80000, incomeThisMonth: 200000, stuffedThisMonth: 120000, coming: { amount: 50000, next: '2026-12-24' } })
    expect([g, r].map((id) => budget.balance(id as EnvelopeId))).toEqual([40000, 80000])
    expect(budget.spentSinceLastStuff).toMatchObject({ on: '2026-12-02', spent: 0 })
    expect(budget.latest).toMatchObject({ kind: 'income', id: later })
    expect(budget.history()).toMatchObject({ scheduled: [{ id: later }], days: [{ entries: [{ id: stuffing, kind: 'stuffing', amount: 120000 }, { id: pay, kind: 'income' }] }] })

    await record(TODAY, expense({ id: g } as EnvelopeDraft, 4210))
    expect((await stash.movements.toArray()).filter((m) => m.kind !== 'expense')).toEqual(movements.toSorted((x, y) => (x.id < y.id ? -1 : 1)))
    expect(await stash.envelopes.toArray()).toEqual(envelopes)
  })
})
