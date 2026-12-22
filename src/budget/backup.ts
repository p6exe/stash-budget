// The backup file: what goes in it, and reading one back. A file comes from outside the app, so
// parseBackup trusts nothing in it: every row has to pass what the store asks of a write, and the
// budget it makes has to derive. Pure: the settings sheet and the store do the reading and writing.
import { CURRENCIES, type Amount, type Currency } from './money.ts'
import { addDays, localDateOf, parseLocalDate, type DayOfMonth, type LocalDate, type MonthKey, type Weekday } from './dates.ts'
import { deriveBudget, type Snapshot } from './derive.ts'
import { SCHEMA_VERSION } from './db.ts'
import {
  DEFAULT_SETTINGS,
  ENVELOPE_KINDS,
  LEAD_DAYS,
  MOVEMENT_KINDS,
  REPEATS,
  checkEnvelope,
  checkMovement,
  checkReminder,
  parseClockTime,
  type Envelope,
  type EnvelopeId,
  type EnvelopeKind,
  type LeadDays,
  type Movement,
  type MovementId,
  type MovementKind,
  type Pot,
  type Reminder,
  type ReminderId,
  type Repeat,
  type RolloverChange,
  type Settings,
  type Timestamp,
} from './model.ts'
import { parseAppearance, type Appearance } from '../theme/appearance.ts'

/** A straight dump of every table, JSON-safe as is. */
export type Backup = {
  readonly format: 'stash-backup'
  readonly schema: number
  readonly exportedAt: Timestamp
  readonly settings: Settings
  readonly envelopes: readonly Envelope[]
  readonly movements: readonly Movement[]
  /** Schema 3 on. A schema 2 backup has none. */
  readonly reminders?: readonly Reminder[]
}

/** The schemas a file can be restored from. Schema 2 is schema 3 without reminders. */
export const RESTORABLE: readonly number[] = [2, SCHEMA_VERSION]

/** What a file holds: the dump, the look this phone had, and which app and version wrote it. */
export type BackupFile = Backup & {
  readonly app: 'stash'
  readonly version: string
  /** Left out, a restore keeps the phone's own. */
  readonly appearance?: Appearance
}

/** The budget as a backup made at `exportedAt`. */
export function backupOf({ settings, envelopes, movements, reminders = [] }: Snapshot, exportedAt: Timestamp): Backup {
  return { format: 'stash-backup', schema: SCHEMA_VERSION, exportedAt, settings, envelopes, movements, reminders }
}

export function backupFile(backup: Backup, appearance: Appearance | undefined, version: string): BackupFile {
  const { format, schema, exportedAt, settings, envelopes, movements, reminders } = backup
  return { app: 'stash', format, schema, version, exportedAt, ...(appearance && { appearance }), settings, envelopes, movements, ...(reminders && { reminders }) }
}

/** Pretty-printed, so a person can read it. */
export function backupText(file: BackupFile): string {
  return `${JSON.stringify(file, null, 2)}\n`
}

/** stash-backup-2026-12-20.json, by the phone's calendar. */
export function backupFileName(exportedAt: Timestamp): string {
  return `stash-backup-${localDateOf(new Date(exportedAt))}.json`
}

// ---- reading one -----------------------------------------------------------------------------

export type BackupPart = 'file' | 'settings' | 'look' | 'envelopes' | 'entries' | 'reminders'

export type BackupProblem =
  | { readonly reason: 'not-json' }
  | { readonly reason: 'not-stash' }
  | { readonly reason: 'newer'; readonly schema: number }
  /** `row` counts from 1, for envelopes, entries and reminders. */
  | { readonly reason: 'damaged'; readonly part: BackupPart; readonly row?: number }

export type BackupReading = { readonly ok: true; readonly file: BackupFile } | { readonly ok: false; readonly problem: BackupProblem }

class Damaged extends Error {
  readonly part: BackupPart
  readonly row?: number
  constructor(part: BackupPart, row?: number) {
    super(`damaged ${part}`)
    this.part = part
    this.row = row
  }
}

type Fields = Record<string, unknown>

const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string'
const isId = (value: unknown): value is string => isText(value) && value !== ''
const isStamp = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0
const isAmount = (value: unknown): value is Amount => Number.isSafeInteger(value) && (value as number) > 0
const isDate = (value: unknown): value is LocalDate => isText(value) && parseLocalDate(value) !== null
const isMonth = (value: unknown): value is MonthKey => isText(value) && /^\d{4}-\d{2}$/.test(value) && isDate(`${value}-01`)
const isOneOf = <T>(options: readonly T[], value: unknown): value is T => options.includes(value as T)

/**
 * A backup file's text as a backup this phone can restore, or the reason it isn't one. `today` judges
 * dates the way a write today would.
 */
export function parseBackup(text: string, today: LocalDate): BackupReading {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { ok: false, problem: { reason: 'not-json' } }
  }
  if (!isFields(json) || json.format !== 'stash-backup' || (json.app !== undefined && json.app !== 'stash')) return { ok: false, problem: { reason: 'not-stash' } }
  if (Number.isSafeInteger(json.schema) && (json.schema as number) > SCHEMA_VERSION) return { ok: false, problem: { reason: 'newer', schema: json.schema as number } }
  try {
    return { ok: true, file: readFile(json, today) }
  } catch (error) {
    if (error instanceof Damaged) return { ok: false, problem: { reason: 'damaged', part: error.part, ...(error.row !== undefined && { row: error.row }) } }
    throw error
  }
}

function readFile(json: Fields, today: LocalDate): BackupFile {
  const { schema, exportedAt, version = '', appearance } = json
  if (!isOneOf(RESTORABLE, schema) || !isStamp(exportedAt) || !isText(version)) throw new Damaged('file')
  const look = appearance === undefined ? undefined : (parseAppearance(appearance) ?? undefined)
  if (appearance !== undefined && !look) throw new Damaged('look')
  const settings = readSettings(json.settings)
  const envelopes = readRows(json.envelopes, 'envelopes', readEnvelope)
  const byId = new Map(envelopes.map((e) => [e.id, e]))
  // A phone further east can already be a day ahead, so what was made there today is dated tomorrow here.
  const latest = addDays(today, 1)
  const movements = readRows(json.movements, 'entries', (row, n) => readMovement(row, n, byId, latest))
  const reminders = schema === 2 && json.reminders === undefined ? undefined : readRows(json.reminders, 'reminders', (row, n) => readReminder(row, n, byId))
  // Read as this schema: a schema 2 backup is one with no reminders.
  const backup: Backup = { format: 'stash-backup', schema: SCHEMA_VERSION, exportedAt: exportedAt as Timestamp, settings, envelopes, movements, reminders: reminders ?? [] }
  try {
    deriveBudget(backup, today)
  } catch {
    throw new Damaged('entries')
  }
  return backupFile(backup, look, version)
}

/** Unique ids, and every row read by `read`, which throws Damaged for its own row. */
function readRows<T extends { readonly id: string }>(rows: unknown, part: BackupPart, read: (row: Fields, n: number) => T): T[] {
  if (!Array.isArray(rows)) throw new Damaged(part)
  const seen = new Set<string>()
  return rows.map((row: unknown, i) => {
    const n = i + 1
    if (!isFields(row)) throw new Damaged(part, n)
    const parsed = read(row, n)
    if (seen.has(parsed.id)) throw new Damaged(part, n)
    seen.add(parsed.id)
    return parsed
  })
}

function readSettings(value: unknown): Settings {
  if (!isFields(value)) throw new Damaged('settings')
  const { currency, weekStart, rollover, reminderTime = DEFAULT_SETTINGS.reminderTime, reminderLead = DEFAULT_SETTINGS.reminderLead } = value
  const time = isText(reminderTime) ? parseClockTime(reminderTime) : null
  const isRollover = (change: unknown): change is RolloverChange => isFields(change) && isMonth(change.from) && typeof change.on === 'boolean'
  if (
    !isOneOf<Currency>(CURRENCIES, currency) ||
    !(Number.isInteger(weekStart) && (weekStart as number) >= 0 && (weekStart as number) <= 6) ||
    !Array.isArray(rollover) ||
    !rollover.every(isRollover) ||
    !time ||
    !isOneOf<LeadDays>(LEAD_DAYS, reminderLead)
  ) {
    throw new Damaged('settings')
  }
  return { currency, weekStart: weekStart as Weekday, rollover: rollover.map(({ from, on }) => ({ from, on })), reminderTime: time, reminderLead }
}

function readEnvelope(row: Fields, n: number): Envelope {
  const { id, kind, name, emoji, order, archived, createdOn } = row
  const damaged = () => new Damaged('envelopes', n)
  if (!isId(id) || id === 'ready' || id === 'outside' || !isOneOf<EnvelopeKind>(ENVELOPE_KINDS, kind) || !isText(name) || !isText(emoji)) throw damaged()
  if (!Number.isSafeInteger(order) || typeof archived !== 'boolean' || !isDate(createdOn)) throw damaged()
  const common = { id: id as EnvelopeId, name, emoji, order: order as number, archived, createdOn }
  const envelope = ((): Envelope => {
    switch (kind) {
      case 'variable': {
        const { monthlyTarget } = row
        if (monthlyTarget !== null && !isAmount(monthlyTarget)) throw damaged()
        return { ...common, kind, monthlyTarget }
      }
      case 'fixed': {
        const { bill, dueDay, skippedBills } = row
        if (!isAmount(bill) || !(Number.isInteger(dueDay) && (dueDay as number) >= 1 && (dueDay as number) <= 31)) throw damaged()
        if (skippedBills !== undefined && !(Array.isArray(skippedBills) && skippedBills.every(isMonth))) throw damaged()
        return { ...common, kind, bill, dueDay: dueDay as DayOfMonth, ...(skippedBills && { skippedBills: [...skippedBills] }) }
      }
      case 'savings': {
        const { goal, goalDate } = row
        if (!isAmount(goal) || !isDate(goalDate)) throw damaged()
        return { ...common, kind, goal, goalDate }
      }
    }
  })()
  if (checkEnvelope(envelope, undefined)) throw damaged()
  return envelope
}

/** Where each kind's money comes from and goes to, read from the row. */
const ENDPOINTS: { readonly [K in MovementKind]: readonly ('from' | 'to')[] } = { income: [], stuff: ['to'], move: ['from', 'to'], expense: ['from'], refund: ['to'] }

function readMovement(row: Fields, n: number, envelopes: ReadonlyMap<EnvelopeId, Envelope>, today: LocalDate): Movement {
  const { id, kind, date, amount, note, recordedAt } = row
  const damaged = () => new Damaged('entries', n)
  if (!isId(id) || !isOneOf<MovementKind>(Object.keys(MOVEMENT_KINDS) as MovementKind[], kind) || !isDate(date) || !isAmount(amount) || !isText(note) || !isStamp(recordedAt)) throw damaged()
  const ends: Partial<Record<'from' | 'to', Pot>> = {}
  for (const end of ENDPOINTS[kind]) {
    const pot = row[end]
    if (!isId(pot)) throw damaged()
    ends[end] = pot as Pot
  }
  const movement = { id: id as MovementId, kind, date, amount, note, recordedAt: recordedAt as Timestamp, ...ends } as Movement
  if (checkMovement(movement, envelopes, today)) throw damaged()
  return movement
}

function readReminder(row: Fields, n: number, envelopes: ReadonlyMap<EnvelopeId, Envelope>): Reminder {
  const { id, title, amount, envelopeId, start, time, repeat, leadDays, active, doneThrough, createdOn } = row
  const damaged = () => new Damaged('reminders', n)
  const clock = isText(time) ? parseClockTime(time) : null
  if (!isId(id) || !isText(title) || (amount !== null && !isAmount(amount)) || (envelopeId !== null && !isId(envelopeId))) throw damaged()
  if (!isDate(start) || !clock || !isOneOf<Repeat>(REPEATS, repeat) || !isOneOf<LeadDays>(LEAD_DAYS, leadDays) || typeof active !== 'boolean') throw damaged()
  if ((doneThrough !== null && !isDate(doneThrough)) || !isDate(createdOn)) throw damaged()
  const reminder: Reminder = { id: id as ReminderId, title, amount, envelopeId: envelopeId as EnvelopeId | null, start, time: clock, repeat, leadDays, active, doneThrough, createdOn }
  // An envelope archived after its reminder was made is how it was left, not damage.
  const rejection = checkReminder(reminder, envelopes)
  if (rejection && rejection.reason !== 'archived-envelope') throw damaged()
  return reminder
}
