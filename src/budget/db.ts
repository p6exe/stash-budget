// The Dexie database, private to src/budget/ (a lint rule fails any import from outside).
// Rows are the domain types from model.ts; the only storage-only shape is the settings key.
import Dexie, { type Table, type Transaction } from 'dexie'
import { localDateOf, type LocalDate } from './dates.ts'
import { flowOf, isEnvelopeId, type BackupMarks, type Envelope, type EnvelopeId, type Movement, type MovementId, type Reminder, type ReminderId, type Settings } from './model.ts'

export const DB_NAME = 'stash'
/** Backups carry it. Never edit a shipped version(n): add version(n + 1) with an upgrade. */
export const SCHEMA_VERSION = 3

/** The marks share the row, so they needed no schema change. */
export type SettingsRow = Settings & BackupMarks & { readonly id: 'app' }

export class StashDb extends Dexie {
  envelopes!: Table<Envelope, EnvelopeId>
  movements!: Table<Movement, MovementId>
  settings!: Table<SettingsRow, 'app'>
  reminders!: Table<Reminder, ReminderId>

  constructor(name: string = DB_NAME) {
    super(name)
    // Keys only: every read loads a whole table and derive.ts indexes it in memory.
    this.version(1).stores({ envelopes: 'id', movements: 'id', settings: 'id' })
    this.version(2).stores({ envelopes: 'id', movements: 'id', settings: 'id' }).upgrade(backfillCreatedOn)
    // Adds the table only. Settings rows from before it get reminderTime and reminderLead from the defaults when read.
    this.version(3).stores({ envelopes: 'id', movements: 'id', settings: 'id', reminders: 'id' })
  }
}

/**
 * Schema 2 adds Envelope.createdOn. An existing envelope gets the date of the first movement
 * that names it, so money stuffed into rent on dec 11 still says rent existed on dec 11, else
 * the upgrade day. Rows that already have one are left alone.
 */
async function backfillCreatedOn(tx: Transaction): Promise<void> {
  const first = new Map<EnvelopeId, LocalDate>()
  for (const m of (await tx.table('movements').toArray()) as Movement[]) {
    const { from, to } = flowOf(m)
    for (const account of [from, to]) {
      if (!isEnvelopeId(account)) continue
      const seen = first.get(account)
      if (!seen || m.date < seen) first.set(account, m.date)
    }
  }
  const today = localDateOf(new Date())
  await tx
    .table('envelopes')
    .toCollection()
    .modify((e: { id: EnvelopeId; createdOn?: LocalDate }) => {
      e.createdOn ??= first.get(e.id) ?? today
    })
}

export const db = new StashDb()
