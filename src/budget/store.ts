// The UI's only door to stored budget data. Reads: load and watch give a Snapshot for
// deriveBudget. Writes: each function is one IndexedDB transaction that checks the draft against
// the rows it reads in that same transaction and writes all or nothing. Ids come from the
// caller (or are deterministic), so running any write twice leaves the same state.
import { liveQuery } from 'dexie'
import { db, SCHEMA_VERSION, type StashDb } from './db.ts'
import { deriveBudget, type Snapshot } from './derive.ts'
import { monthOf, type LocalDate, type MonthKey, type Weekday } from './dates.ts'
import { tryChange } from './change.ts'
import { toAmount, type Currency } from './money.ts'
import {
  DEFAULT_SETTINGS,
  READY,
  adding,
  checkEnvelope,
  payId,
  withRollover,
  withSkippedBill,
  type Change,
  type Envelope,
  type EnvelopeDraft,
  type EnvelopeId,
  type EnvelopeKind,
  type Movement,
  type MovementId,
  type Receipt,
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

  /** The settings row with `edit` made, from the defaults if there is no row yet. */
  const putSettings = (edit: (settings: Settings) => Partial<Settings>) =>
    write(async () => {
      const settings = (await stash.settings.get('app')) ?? { ...DEFAULT_SETTINGS, id: 'app' as const }
      await stash.settings.put({ ...settings, ...edit(settings) })
    })

  /** Inside a write transaction. */
  const apply = async (change: Change, today: LocalDate): Promise<Receipt> => {
    const { rejection, rows, held } = tryChange(deriveBudget(await read(), today), change, Date.now() as Timestamp)
    if (rejection) throw new RecordError(rejection)
    const kept = new Set(rows.map((m) => m.id))
    await stash.movements.bulkDelete(change.was.map((m) => m.id).filter((id) => !kept.has(id)))
    await stash.movements.bulkPut([...rows])
    return { was: change.was, now: rows, held }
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
     * The one way to add, edit, delete and undo money rows, all or nothing. tryChange judges it on
     * the rows this transaction reads, so two tabs can't stuff the same dollar, and what a sheet
     * previewed is what is checked. Saving the same change twice writes once.
     */
    change: (change: Change, today: LocalDate): Promise<Receipt> => write(() => apply(change, today)),

    /**
     * Create or edit an envelope. A new one goes last in its kind and is made `today`; an edit
     * keeps its place, archived state, creation day and skipped bills. The kind never changes.
     */
    saveEnvelope: (draft: EnvelopeDraft, today: LocalDate) =>
      write(async () => {
        const snapshot = await read()
        const existing = snapshot.envelopes.find((e) => e.id === draft.id)
        const rejection = checkEnvelope(draft, existing)
        if (rejection) throw new RecordError(rejection)
        const name = draft.name.trim()
        if (!existing) {
          const order = Math.max(-1, ...snapshot.envelopes.filter((e) => e.kind === draft.kind).map((e) => e.order)) + 1
          await stash.envelopes.put({ ...draft, name, order, archived: false, createdOn: today })
          return
        }
        const edited = { ...existing, ...draft, name } as Envelope
        await stash.envelopes.put(keepingLastBillSettled(snapshot, edited, today))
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
     * Pay what `month`'s bill still lacks, with one expense. This month's is dated today, and last
     * month's on its due day, because an expense counts for the month it is dated in. null when
     * nothing is owed, which is how a double tap and a second tab pay once.
     */
    payBill: (id: EnvelopeId, month: MonthKey, today: LocalDate): Promise<Receipt | null> =>
      write(async () => {
        const snapshot = await read()
        const view = deriveBudget(snapshot, today).envelope(id)
        if (view?.kind !== 'fixed') throw new RecordError(view ? { reason: 'not-a-bill', id } : { reason: 'unknown-envelope', id })
        const bill = view.payable.find((b) => b.month === month)
        const amount = bill && toAmount(bill.owed)
        if (!amount) return null
        const date = month === monthOf(today) ? today : bill.due
        return apply(adding({ kind: 'expense', id: payId(id, month, snapshot.movements), from: id, amount, date, note: '' }), today)
      }),

    /** Say that `month`'s unpaid bill wasn't owed, or that it was after all. */
    skipBill: (id: EnvelopeId, month: MonthKey, skipped: boolean) =>
      write(async () => {
        const envelope = await stash.envelopes.get(id)
        if (envelope?.kind !== 'fixed') throw new RecordError(envelope ? { reason: 'not-a-bill', id } : { reason: 'unknown-envelope', id })
        await stash.envelopes.put(withSkippedBill(envelope, month, skipped))
      }),

    /** The rollover toggle: takes effect next month, never rewriting a month already lived. */
    setRollover: (on: boolean, today: LocalDate) => putSettings(({ rollover }) => ({ rollover: withRollover(rollover, on, today) })),

    /** The currency's symbol only: every stored amount stays the same number of cents. */
    setCurrency: (currency: Currency) => putSettings(() => ({ currency })),

    /** The calendar's first column. */
    setWeekStart: (weekStart: Weekday) => putSettings(() => ({ weekStart })),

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

/**
 * An edit is about the bills to come: a higher amount, or a later due day, must not turn last month's
 * bill, settled until now, into one that was never paid.
 */
function keepingLastBillSettled(snapshot: Snapshot, edited: Envelope, today: LocalDate): Envelope {
  const missedIn = (envelopes: readonly Envelope[]) => {
    const view = deriveBudget({ ...snapshot, envelopes }, today).envelope(edited.id)
    return view?.kind === 'fixed' ? view.missed : null
  }
  if (edited.kind !== 'fixed' || missedIn(snapshot.envelopes)) return edited
  const missed = missedIn(snapshot.envelopes.map((e) => (e.id === edited.id ? edited : e)))
  return missed ? withSkippedBill(edited, missed.month, true) : edited
}

export const store = createStore(db)
