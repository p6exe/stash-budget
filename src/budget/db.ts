// The Dexie database, private to src/budget/ (a lint rule fails any import from outside).
// Rows are the domain types from model.ts; the only storage-only shape is the settings key.
import Dexie, { type Table } from 'dexie'
import type { Envelope, EnvelopeId, Movement, MovementId, Settings } from './model.ts'

export const DB_NAME = 'stash'
/** Backups carry it. Never edit version(1) once shipped: add version(2) with an upgrade. */
export const SCHEMA_VERSION = 1

export type SettingsRow = Settings & { readonly id: 'app' }

export class StashDb extends Dexie {
  envelopes!: Table<Envelope, EnvelopeId>
  movements!: Table<Movement, MovementId>
  settings!: Table<SettingsRow, 'app'>

  constructor(name: string = DB_NAME) {
    super(name)
    // Keys only: every read loads a whole table and derive.ts indexes it in memory.
    this.version(SCHEMA_VERSION).stores({ envelopes: 'id', movements: 'id', settings: 'id' })
  }
}

export const db = new StashDb()
