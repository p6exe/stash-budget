// The UI's only door to stored budget data. Reads: load and watch give a Snapshot for
// deriveBudget. Writes: each function is one IndexedDB transaction that checks the draft against
// the rows it reads in that same transaction and writes all or nothing. Ids come from the
// caller (or are deterministic), so running any write twice leaves the same state.
import { liveQuery } from 'dexie'
import { db, SCHEMA_VERSION, type StashDb } from './db.ts'
import { deriveBudget, type Snapshot } from './derive.ts'
import { monthOf, type LocalDate } from './dates.ts'
import { positivePart, sum, toAmount, toCents } from './money.ts'
import {
  DEFAULT_SETTINGS,
  READY,
  checkEnvelope,
  checkMovement,
  entryOf,
  payId,
  withRollover,
  type EntryId,
  type Envelope,
  type EnvelopeDraft,
  type EnvelopeId,
  type EnvelopeKind,
  type Movement,
  type MovementDraft,
  type MovementId,
  type Rejection,
  type Settings,
  type Timestamp,
} from './model.ts'

export class RecordError extends Error {
  readonly rejection: Rejection
  constructor(rejection: Rejection) {
    super(rejection.reason)
    this.rejection = rejection
  }
}

/** A straight dump of every table, JSON-safe as is. Phase 11 adds the file picker and parsing. */
export type Backup = {
  readonly format: 'stash-backup'
  readonly schema: number
  readonly exportedAt: Timestamp
  readonly settings: Settings
  readonly envelopes: readonly Envelope[]
  readonly movements: readonly Movement[]
}

export type BudgetLoad =
  | { readonly status: 'opening' }
  | { readonly status: 'ready'; readonly snapshot: Snapshot }
  | { readonly status: 'failed'; readonly error: unknown }

export function createStore(stash: StashDb) {
  let persistRequested = false

  // Browsers grant persistence more readily once the site has been used, and before the first
  // write there is nothing worth keeping, so ask after the first successful write, never at launch.
  const afterWrite = () => {
    if (persistRequested) return
    persistRequested = true
    void navigator.storage?.persist?.().catch(() => false)
  }

  const read = async (): Promise<Snapshot> => {
    const [row, envelopes, movements] = await Promise.all([stash.settings.get('app'), stash.envelopes.toArray(), stash.movements.toArray()])
    if (!row) return { settings: DEFAULT_SETTINGS, envelopes, movements }
    const { id: _id, ...settings } = row
    return { settings, envelopes, movements }
  }

  const activeOf = async (kind: EnvelopeKind) =>
    (await stash.envelopes.filter((e) => e.kind === kind && !e.archived).toArray()).sort((a, b) => a.order - b.order)

  const write = async <T>(work: () => Promise<T>): Promise<T> => {
    const result = await stash.transaction('rw', stash.settings, stash.envelopes, stash.movements, work)
    afterWrite()
    return result
  }

  return {
    /** One consistent snapshot of all three tables. */
    load: () => stash.transaction('r', stash.settings, stash.envelopes, stash.movements, read),

    /** Calls onChange with the latest snapshot now and after every change (other tabs included), or once with the failure. */
    watch(onChange: (load: BudgetLoad) => void): () => void {
      const subscription = liveQuery(read).subscribe({
        next: (snapshot) => onChange({ status: 'ready', snapshot }),
        error: (error: unknown) => onChange({ status: 'failed', error }),
      })
      return () => subscription.unsubscribe()
    },

    /**
     * Add or edit movements, all or nothing. An edit keeps its recordedAt, so it keeps its place in
     * the day. A batch with a stuff in it is refused if it leaves ready to stuff below zero and
     * lower than it was, judged on the rows this transaction reads, so two tabs can't stuff the
     * same dollar. Writing the same rows again changes nothing, so a retry always goes through.
     */
    record: (today: LocalDate, ...drafts: readonly MovementDraft[]) =>
      write(async () => {
        const before = await read()
        const envelopes = new Map(before.envelopes.map((e) => [e.id, e]))
        const existing = await stash.movements.bulkGet(drafts.map((draft) => draft.id))
        const now = Date.now() as Timestamp
        const seen = new Set<MovementId>()
        const rows = drafts.map((draft, i) => {
          if (seen.has(draft.id)) throw new RecordError({ reason: 'duplicate-id', id: draft.id })
          seen.add(draft.id)
          const rejection = checkMovement(draft, envelopes, existing[i] !== undefined, today)
          if (rejection) throw new RecordError(rejection)
          return { ...draft, recordedAt: existing[i]?.recordedAt ?? now } as Movement
        })
        const asked = sum(rows.filter((row) => row.kind === 'stuff').map((row) => row.amount))
        if (asked > 0) {
          const readyIn = (snapshot: Snapshot) => deriveBudget(snapshot, today).ready.amount
          const left = readyIn({ ...before, movements: [...before.movements.filter((m) => !seen.has(m.id)), ...rows] })
          if (left < 0 && left < readyIn(before)) throw new RecordError({ reason: 'not-enough-ready', ready: positivePart(toCents(left + asked)), asked })
        }
        await stash.movements.bulkPut(rows)
      }),

    /**
     * Take back one save, all or nothing: every row of `entry`. Already gone is fine, so a double
     * tap undoes it once. Refused unless it is still budget.latest in the rows read here, because
     * another tab may have saved something since.
     */
    undo: (entry: EntryId, today: LocalDate) =>
      write(async () => {
        const snapshot = await read()
        const ids = snapshot.movements.filter((m) => entryOf(m.id) === entry).map((m) => m.id)
        if (ids.length === 0) return
        if (deriveBudget(snapshot, today).latest?.id !== entry) throw new RecordError({ reason: 'not-latest' })
        await stash.movements.bulkDelete(ids)
      }),

    /** Delete one movement. Resolves to its undo, which puts back the identical row. */
    remove: (id: MovementId) =>
      write(async () => {
        const row = await stash.movements.get(id)
        await stash.movements.delete(id)
        return async () => {
          if (row) await write(() => stash.movements.put(row))
        }
      }),

    /**
     * Create or edit an envelope. A new one goes last in its kind and is made `today`; an edit
     * keeps its place, archived state and creation day. The kind never changes.
     */
    saveEnvelope: (draft: EnvelopeDraft, today: LocalDate) =>
      write(async () => {
        const existing = await stash.envelopes.get(draft.id)
        const rejection = checkEnvelope(draft, existing)
        if (rejection) throw new RecordError(rejection)
        const siblings = await stash.envelopes.filter((e) => e.kind === draft.kind).toArray()
        const order = existing?.order ?? Math.max(-1, ...siblings.map((e) => e.order)) + 1
        const stored = { order, archived: existing?.archived ?? false, createdOn: existing?.createdOn ?? today }
        await stash.envelopes.put({ ...draft, name: draft.name.trim(), ...stored } as Envelope)
      }),

    /**
     * Put `id` at position `to` (clamped) among the active envelopes of its kind and renumber
     * them from 0. Absolute, so a double tap that lands before the re-render moves once.
     */
    moveEnvelope: (id: EnvelopeId, to: number) =>
      write(async () => {
        const envelope = await stash.envelopes.get(id)
        if (!envelope) throw new RecordError({ reason: 'unknown-envelope', id })
        if (envelope.archived) throw new RecordError({ reason: 'archived-envelope', id })
        const others = (await activeOf(envelope.kind)).filter((e) => e.id !== id)
        others.splice(Math.max(0, Math.min(to, others.length)), 0, envelope)
        await stash.envelopes.bulkPut(others.flatMap((e, order) => (e.order === order ? [] : [{ ...e, order }])))
      }),

    /**
     * Hide `id` from the groups, all or nothing. A positive balance goes back to ready to stuff
     * as a move with the caller's `returnId`, so a retry never returns it twice. Refused while
     * it is overspent or has scheduled movements (budget.archivePlan says why).
     */
    archiveEnvelope: (id: EnvelopeId, today: LocalDate, returnId: MovementId) =>
      write(async () => {
        const snapshot = await read()
        const plan = deriveBudget(snapshot, today).archivePlan(id)
        if (!plan.ok) throw new RecordError(plan.rejection)
        const envelope = snapshot.envelopes.find((e) => e.id === id)!
        if (envelope.archived) return
        const returns = toAmount(plan.returns)
        if (returns) await stash.movements.put({ kind: 'move', id: returnId, from: id, to: READY, amount: returns, date: today, note: 'archived', recordedAt: Date.now() as Timestamp })
        await stash.envelopes.put({ ...envelope, archived: true })
      }),

    /** Unarchive `id`, last in its kind. The money it returned stays in ready to stuff. */
    bringBackEnvelope: (id: EnvelopeId) =>
      write(async () => {
        const envelope = await stash.envelopes.get(id)
        if (!envelope) throw new RecordError({ reason: 'unknown-envelope', id })
        if (!envelope.archived) return
        const order = Math.max(-1, ...(await activeOf(envelope.kind)).map((e) => e.order)) + 1
        await stash.envelopes.put({ ...envelope, archived: false, order })
      }),

    /**
     * Bring this month's bill to fully paid with one expense dated today. Its id is
     * pay:<envelope>:<month>, so a double tap writes the same row and never pays twice.
     */
    payBill: (id: EnvelopeId, today: LocalDate) =>
      write(async () => {
        const snapshot = await read()
        const view = deriveBudget(snapshot, today).envelope(id)
        if (view?.kind !== 'fixed') throw new RecordError(view ? { reason: 'not-a-bill', id } : { reason: 'unknown-envelope', id })
        const paymentId = payId(id, monthOf(today))
        const previous = snapshot.movements.find((m) => m.id === paymentId)
        const paidElsewhere = view.spent - (previous?.amount ?? 0)
        const amount = toAmount(positivePart(toCents(view.envelope.bill - paidElsewhere)))
        if (!amount) return
        const draft: MovementDraft = { kind: 'expense', id: paymentId, from: id, amount, date: today, note: '' }
        const rejection = checkMovement(draft, new Map(snapshot.envelopes.map((e) => [e.id, e])), previous !== undefined, today)
        if (rejection) throw new RecordError(rejection)
        await stash.movements.put({ ...draft, recordedAt: previous?.recordedAt ?? (Date.now() as Timestamp) })
      }),

    /** The rollover toggle: takes effect next month, never rewriting a month already lived. */
    setRollover: (on: boolean, today: LocalDate) =>
      write(async () => {
        const settings = (await stash.settings.get('app')) ?? { ...DEFAULT_SETTINGS, id: 'app' as const }
        await stash.settings.put({ ...settings, rollover: withRollover(settings.rollover, on, today) })
      }),

    exportBackup: async (): Promise<Backup> => {
      const { settings, envelopes, movements } = await stash.transaction('r', stash.settings, stash.envelopes, stash.movements, read)
      return { format: 'stash-backup', schema: SCHEMA_VERSION, exportedAt: Date.now() as Timestamp, settings, envelopes, movements }
    },

    /** Replace everything with a backup, atomically. The dev seed loads through here too. */
    restoreBackup: (backup: Backup) =>
      write(async () => {
        if (backup.schema !== SCHEMA_VERSION) throw new Error(`backup schema ${backup.schema} is not ${SCHEMA_VERSION}`)
        await Promise.all([stash.settings.clear(), stash.envelopes.clear(), stash.movements.clear()])
        await Promise.all([
          stash.settings.put({ ...backup.settings, id: 'app' }),
          stash.envelopes.bulkPut([...backup.envelopes]),
          stash.movements.bulkPut([...backup.movements]),
        ])
      }),
  }
}

export const store = createStore(db)
