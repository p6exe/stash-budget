// The UI's only door to stored budget data. Reads: load and watch give a Snapshot for
// deriveBudget. Writes: each function is one IndexedDB transaction that checks the draft against
// the rows it reads in that same transaction and writes all or nothing. Ids come from the
// caller (or are deterministic), so running any write twice leaves the same state.
import { liveQuery } from 'dexie'
import { db, type SettingsRow, type StashDb } from './db.ts'
import { deriveBudget, hasData, type Snapshot } from './derive.ts'
import { monthOf, type LocalDate, type MonthKey, type Weekday } from './dates.ts'
import { tryChange } from './change.ts'
import { toAmount, type Currency } from './money.ts'
import { RESTORABLE, backupOf, type Backup } from './backup.ts'
import {
  DEFAULT_SETTINGS,
  READY,
  adding,
  checkEnvelope,
  payId,
  checkReminder,
  reminderPaymentId,
  withRollover,
  withSkippedBill,
  type BackupMarks,
  type Change,
  type ClockTime,
  type LeadDays,
  type Reminder,
  type ReminderDraft,
  type ReminderId,
  type Envelope,
  type EnvelopeDraft,
  type EnvelopeId,
  type EnvelopeKind,
  type MovementId,
  type Receipt,
  type Rejection,
  type SetUp,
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

  const tables = [stash.settings, stash.envelopes, stash.movements, stash.reminders]

  const read = async (): Promise<Snapshot & { reminders: readonly Reminder[]; marks: BackupMarks }> => {
    const [row, envelopes, movements, reminders] = await Promise.all([stash.settings.get('app'), stash.envelopes.toArray(), stash.movements.toArray(), stash.reminders.toArray()])
    const { id: _id, lastBackupAt, changedAt, ...settings } = row ?? { id: 'app' }
    return { settings: { ...DEFAULT_SETTINGS, ...settings }, envelopes, movements, reminders, marks: marksOf({ lastBackupAt, changedAt }) }
  }

  const activeOf = async (kind: EnvelopeKind) =>
    (await stash.envelopes.filter((e) => e.kind === kind && !e.archived).toArray()).sort((a, b) => a.order - b.order)

  /** The settings row with `edit` made, in a write. */
  const editRow = async (edit: (row: SettingsRow) => SettingsRow): Promise<void> => {
    await stash.settings.put(edit({ ...DEFAULT_SETTINGS, ...(await stash.settings.get('app')), id: 'app' }))
  }

  /** `stamp`: it changes the budget, so a backup made before it no longer holds everything. */
  const write = async <T>(work: () => Promise<T>, { stamp = true } = {}): Promise<T> => {
    const result = await stash.transaction('rw', tables, async () => {
      const done = await work()
      if (stamp) await editRow((row) => ({ ...row, changedAt: Date.now() as Timestamp }))
      return done
    })
    afterWrite()
    return result
  }

  /** The settings row with `edit` made, from the defaults if there is no row yet. */
  const putSettings = (edit: (settings: Settings) => Partial<Settings>) => write(() => editRow((row) => ({ ...row, ...edit(row) })))

  /** Every table as of now, and the marks beside them, in one read. */
  const dump = async (): Promise<{ readonly backup: Backup; readonly marks: BackupMarks }> => {
    const snapshot = await stash.transaction('r', tables, read)
    return { backup: backupOf(snapshot, Date.now() as Timestamp), marks: snapshot.marks }
  }

  /** Inside a write transaction. */
  const apply = async (change: Change, today: LocalDate): Promise<Receipt> => {
    const { rejection, rows, held } = tryChange(deriveBudget(await read(), today), change, Date.now() as Timestamp)
    if (rejection) throw new RecordError(rejection)
    const kept = new Set(rows.map((m) => m.id))
    await stash.movements.bulkDelete(change.was.map((m) => m.id).filter((id) => !kept.has(id)))
    await stash.movements.bulkPut([...rows])
    return { was: change.was, now: rows, held }
  }

  /** Inside a write transaction. */
  const putEnvelope = async (draft: EnvelopeDraft, today: LocalDate): Promise<void> => {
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
  }

  return {
    /** One consistent snapshot of every table. */
    load: () => stash.transaction('r', tables, read),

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
    saveEnvelope: (draft: EnvelopeDraft, today: LocalDate) => write(() => putEnvelope(draft, today)),

    /**
     * First-time setup: the currency, one income dated `today` and the envelopes in their order, all
     * or nothing. Refused once anything is in the budget, unless that is this same setup, saved already.
     */
    setUp: ({ currency, income, envelopes }: SetUp, today: LocalDate) =>
      write(async () => {
        const stored = await read()
        if (hasData(stored)) {
          const ids = new Set<string>([...stored.envelopes, ...stored.movements].map((row) => row.id))
          const mine = [...envelopes, ...(income ? [income] : [])]
          if (mine.length > 0 && mine.every(({ id }) => ids.has(id))) return
          throw new RecordError({ reason: 'not-empty' })
        }
        await editRow((row) => ({ ...row, currency }))
        if (income) await apply(adding({ kind: 'income', ...income, date: today, note: '' }), today)
        for (const draft of envelopes) await putEnvelope(draft, today)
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

    /**
     * Create or edit a reminder. A new one is made `today` and owes nothing from before it; an edit
     * keeps its creation day and what was marked done.
     */
    saveReminder: (draft: ReminderDraft, today: LocalDate) =>
      write(async () => {
        const envelopes = new Map((await stash.envelopes.toArray()).map((e) => [e.id, e]))
        const rejection = checkReminder(draft, envelopes)
        if (rejection) throw new RecordError(rejection)
        const existing = await stash.reminders.get(draft.id)
        await stash.reminders.put({ doneThrough: null, createdOn: today, ...existing, ...draft, title: draft.title.trim() })
      }),

    /** The row it deleted, for restoreReminder to put back. null when it was already gone. */
    deleteReminder: (id: ReminderId): Promise<Reminder | null> =>
      write(async () => {
        const row = await stash.reminders.get(id)
        await stash.reminders.delete(id)
        return row ?? null
      }),

    /** Puts back exactly the row deleteReminder returned. */
    restoreReminder: (row: Reminder) => write(() => stash.reminders.put(row)),

    /**
     * Settles `occurrence` and every one before it. Marking an earlier one done later changes nothing.
     * Says what doneThrough was, for setReminderDone to put back.
     */
    markReminderDone: (id: ReminderId, occurrence: LocalDate): Promise<{ readonly was: LocalDate | null; readonly now: LocalDate | null }> =>
      write(async () => {
        const reminder = await stash.reminders.get(id)
        if (!reminder) throw new RecordError({ reason: 'unknown-reminder', id })
        const was = reminder.doneThrough
        const now = was && was > occurrence ? was : occurrence
        await stash.reminders.put({ ...reminder, doneThrough: now })
        return { was, now }
      }),

    /** The undo of markReminderDone. */
    setReminderDone: (id: ReminderId, doneThrough: LocalDate | null) =>
      write(async () => {
        const reminder = await stash.reminders.get(id)
        if (!reminder) throw new RecordError({ reason: 'unknown-reminder', id })
        await stash.reminders.put({ ...reminder, doneThrough })
      }),

    /**
     * Pays `occurrence` with one expense of its amount from its envelope, dated today, through the
     * same rules as any expense. Its id names the occurrence, so a double tap or a second tab pays
     * once: null when it is paid already.
     */
    payReminder: (id: ReminderId, occurrence: LocalDate, today: LocalDate): Promise<Receipt | null> =>
      write(async () => {
        const reminder = await stash.reminders.get(id)
        if (!reminder) throw new RecordError({ reason: 'unknown-reminder', id })
        if (!reminder.amount || !reminder.envelopeId) throw new RecordError({ reason: 'nothing-to-pay', id })
        const paymentId = reminderPaymentId(id, occurrence)
        if (await stash.movements.get(paymentId)) return null
        return apply(adding({ kind: 'expense', id: paymentId, from: reminder.envelopeId, amount: reminder.amount, date: today, note: reminder.title }), today)
      }),

    /** When bills alert, in their calendar files. */
    setReminderTime: (reminderTime: ClockTime) => putSettings(() => ({ reminderTime })),

    /** How early bills alert. */
    setReminderLead: (reminderLead: LeadDays) => putSettings(() => ({ reminderLead })),

    dump,

    exportBackup: async (): Promise<Backup> => (await dump()).backup,

    /**
     * Replace everything with a backup, atomically, and the marks with `marks`. Restoring is not a
     * change since a backup. The dev seed loads through here too.
     */
    restoreBackup: (backup: Backup, marks: BackupMarks = {}) =>
      write(
        async () => {
          if (!RESTORABLE.includes(backup.schema)) throw new Error(`backup schema ${backup.schema} is not one of ${RESTORABLE.join(', ')}`)
          await Promise.all(tables.map((table) => table.clear()))
          await Promise.all([
            stash.settings.put({ ...DEFAULT_SETTINGS, ...backup.settings, ...marksOf(marks), id: 'app' }),
            stash.envelopes.bulkPut([...backup.envelopes]),
            stash.movements.bulkPut([...backup.movements]),
            stash.reminders.bulkPut([...(backup.reminders ?? [])]),
          ])
        },
        { stamp: false },
      ),

    /** A backup reached the phone's files: it holds everything as of `exportedAt`. */
    markBackedUp: (exportedAt: Timestamp) => write(() => editRow((row) => ({ ...row, lastBackupAt: exportedAt })), { stamp: false }),

    /** Every row of every table, gone. There is no undo. */
    deleteEverything: () => write(() => Promise.all(tables.map((table) => table.clear())), { stamp: false }),
  }
}

/** Only the marks that are set, so a stored row never holds an undefined. */
function marksOf({ lastBackupAt, changedAt }: BackupMarks): BackupMarks {
  return { ...(lastBackupAt !== undefined && { lastBackupAt }), ...(changedAt !== undefined && { changedAt }) }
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
