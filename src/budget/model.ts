// What a budget is made of: envelopes, one ledger of money movements, and settings. These are
// the stored rows too (brands are type-only), so a backup is a straight dump and there is no
// row-to-domain mapping. Nothing here is derived: balances, ready to stuff, "scheduled" and
// "last stuffed" are all computed in derive.ts.
import { DEFAULT_CURRENCY, type Amount, type Cents, type Currency } from './money.ts'
import { addMonths, dateIn, monthOf, type DayOfMonth, type LocalDate, type MonthKey, type Weekday } from './dates.ts'

declare const envelopeIdBrand: unique symbol
declare const movementIdBrand: unique symbol
declare const timestampBrand: unique symbol
declare const entryIdBrand: unique symbol
declare const reminderIdBrand: unique symbol
declare const clockTimeBrand: unique symbol

export type EnvelopeId = string & { readonly [envelopeIdBrand]: true }
export type MovementId = string & { readonly [movementIdBrand]: true }
/**
 * One save: an income, or every row one stuffing wrote. It is what undo takes back. entryOf reads
 * it from a movement's id, so nothing extra is stored and the schema stays at version 2.
 */
export type EntryId = string & { readonly [entryIdBrand]: true }
export type ReminderId = string & { readonly [reminderIdBrand]: true }
/** Epoch milliseconds. Orders movements recorded on the same day, and says which save is the latest. */
export type Timestamp = number & { readonly [timestampBrand]: true }

// crypto.randomUUID only exists in secure contexts, and `npm run dev -- --host` opened on a
// phone is plain http on a LAN address.
function uuid(): string {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** Make one per form opening, so a double tap or a retry writes the same row. */
export function newEnvelopeId(): EnvelopeId {
  return uuid() as EnvelopeId
}
export function newMovementId(): MovementId {
  return uuid() as MovementId
}
/** Make one per reminder form opening. */
export function newReminderId(): ReminderId {
  return uuid() as ReminderId
}
/** Make one per stuff sheet opening: stuffDrafts turns it into one movement id per envelope. */
export function newEntryId(): EntryId {
  return uuid() as EntryId
}

// ---- envelopes ------------------------------------------------------------------------

/** Display order of the groups. The group is the kind: there is no groups table. */
export const ENVELOPE_KINDS = ['variable', 'fixed', 'savings'] as const
export type EnvelopeKind = (typeof ENVELOPE_KINDS)[number]

type EnvelopeCommon = {
  readonly id: EnvelopeId
  readonly name: string
  readonly emoji: string
  /** Position within its kind. */
  readonly order: number
  /** Hidden from groups and upcoming bills; its history still counts. */
  readonly archived: boolean
  /** The day it was made. The store stamps it on create and never changes it. */
  readonly createdOn: LocalDate
}

/** Spent bit by bit. `monthlyTarget` is what "fill to targets" stuffs each month. */
export type VariableEnvelope = EnvelopeCommon & { readonly kind: 'variable'; readonly monthlyTarget: Amount | null }
/**
 * A monthly bill of `bill`, due on `dueDay` (clamped in short months). `skippedBills` are months
 * whose unpaid bill wasn't owed after all. Rows from before it existed don't have it.
 */
export type FixedEnvelope = EnvelopeCommon & {
  readonly kind: 'fixed'
  readonly bill: Amount
  readonly dueDay: DayOfMonth
  readonly skippedBills?: readonly MonthKey[]
}
/** Save `goal` by `goalDate`. */
export type SavingsEnvelope = EnvelopeCommon & { readonly kind: 'savings'; readonly goal: Amount; readonly goalDate: LocalDate }

export type Envelope = VariableEnvelope | FixedEnvelope | SavingsEnvelope

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

/** What the envelope form submits. The store owns order, archived, createdOn and skippedBills. */
export type EnvelopeDraft = DistributiveOmit<Envelope, 'order' | 'archived' | 'createdOn' | 'skippedBills'>

/**
 * The first month a bill is owed: the month it was made if its due day (clamped) is today or
 * later, otherwise the next month. A bill made after its due day is never overdue at once.
 */
export function firstBillMonth(e: Pick<FixedEnvelope, 'createdOn' | 'dueDay'>): MonthKey {
  const month = monthOf(e.createdOn)
  return dateIn(month, e.dueDay) >= e.createdOn ? month : addMonths(month, 1)
}

/** `envelope` with `month`'s bill counted as owed or not. The same object when nothing changes. */
export function withSkippedBill(envelope: FixedEnvelope, month: MonthKey, skipped: boolean): FixedEnvelope {
  const { skippedBills = [] } = envelope
  if (skippedBills.includes(month) === skipped) return envelope
  return { ...envelope, skippedBills: skipped ? [...skippedBills, month].sort() : skippedBills.filter((m) => m !== month) }
}

// ---- the ledger -----------------------------------------------------------------------

/** Unallocated money. Envelope ids never equal it. */
export const READY = 'ready'
/** Where money sits inside the budget. */
export type Pot = EnvelopeId | typeof READY
/** Money entering or leaving the budget. */
export const OUTSIDE = 'outside'
export type Account = Pot | typeof OUTSIDE

type MovementCommon = {
  readonly id: MovementId
  /** The day the user chose. After today it is scheduled and moves no money until it arrives. */
  readonly date: LocalDate
  readonly amount: Amount
  readonly note: string
  /** When it was written: breaks ties between movements on the same date. */
  readonly recordedAt: Timestamp
}

export type Income = MovementCommon & { readonly kind: 'income' }
export type Stuff = MovementCommon & { readonly kind: 'stuff'; readonly to: EnvelopeId }
/** Envelope to envelope, or back to ready to stuff ("unstuff"). */
export type Move = MovementCommon & { readonly kind: 'move'; readonly from: EnvelopeId; readonly to: Pot }
export type Expense = MovementCommon & { readonly kind: 'expense'; readonly from: EnvelopeId }
export type Refund = MovementCommon & { readonly kind: 'refund'; readonly to: EnvelopeId }

export type Movement = Income | Stuff | Move | Expense | Refund
export type MovementKind = Movement['kind']
type MovementOf<K extends MovementKind> = Extract<Movement, { kind: K }>

export type Flow = { readonly from: Account; readonly to: Account }

/**
 * Every kind's accounting in one table: where its money comes from and goes to, and whether it
 * may be dated after today. Only income and expense are plans a user makes ahead; a future
 * stuff or move has no meaning. Adding a kind fails to compile until its row exists.
 */
export const MOVEMENT_KINDS: { readonly [K in MovementKind]: { readonly schedulable: boolean; readonly flow: (m: MovementOf<K>) => Flow } } = {
  income: { schedulable: true, flow: () => ({ from: OUTSIDE, to: READY }) },
  stuff: { schedulable: false, flow: (m) => ({ from: READY, to: m.to }) },
  move: { schedulable: false, flow: (m) => ({ from: m.from, to: m.to }) },
  expense: { schedulable: true, flow: (m) => ({ from: m.from, to: OUTSIDE }) },
  refund: { schedulable: false, flow: (m) => ({ from: OUTSIDE, to: m.to }) },
}

export function flowOf(m: Movement): Flow {
  return (MOVEMENT_KINDS[m.kind].flow as (m: Movement) => Flow)(m)
}

export function isEnvelopeId(account: Account): account is EnvelopeId {
  return account !== READY && account !== OUTSIDE
}

/** A row as a form makes it. The store stamps recordedAt. */
export type MovementDraft = DistributiveOmit<Movement, 'recordedAt'>

/**
 * The one way money rows change: `was` are the rows the person was looking at, `now` is what they
 * become. Adding has no `was`, deleting has no `now`. It is a compare-and-swap: refused if the
 * ledger no longer holds `was`, nothing to do if it already holds `now`. So a double tap, a retry
 * and another tab's edit need no rules of their own. `was` holds whole entries, never part of one.
 */
export type Change = {
  readonly was: readonly Movement[]
  readonly now: readonly (MovementDraft | Movement)[]
  /** Only on an undo: what the pots it takes from held before the change it takes back. */
  readonly held?: Held
}
export type Held = ReadonlyMap<Pot, Cents>
/** A change once it is saved, and all that taking it back needs. */
export type Receipt = { readonly was: readonly Movement[]; readonly now: readonly Movement[]; readonly held: Held }

export const adding = (...now: readonly MovementDraft[]): Change => ({ was: [], now })
export const deleting = (rows: readonly Movement[]): Change => ({ was: rows, now: [] })
/** Puts back the identical rows, recordedAt included, so they keep their place in the day. */
export const undoing = ({ was, now, held }: Receipt): Change => ({ was: now, now: was, held })

/**
 * The add sheet's move segment picks two pots. Ready → envelope is a stuff, envelope → anything
 * is a move, and a pot to itself is null so the sheet can disable "add".
 */
export function moneyMove(fields: { id: MovementId; from: Pot; to: Pot; amount: Amount; date: LocalDate; note: string }): Extract<MovementDraft, { kind: 'stuff' | 'move' }> | null {
  const { from, to, ...rest } = fields
  if (from === to) return null
  if (from === READY) return { ...rest, kind: 'stuff', to: to as EnvelopeId }
  return { ...rest, kind: 'move', from, to }
}

/**
 * One stuffing as movements. Ids are `<entry>/<envelope>`, so an envelope is in it
 * at most once and a double tap or a retry writes the same rows.
 */
export function stuffDrafts(entry: EntryId, amounts: ReadonlyMap<EnvelopeId, Amount>, today: LocalDate): Extract<MovementDraft, { kind: 'stuff' }>[] {
  return Array.from(amounts, ([to, amount]) => ({ kind: 'stuff', id: `${entry}/${to}` as MovementId, to, amount, date: today, note: '' }))
}

/** The save a movement came from. A movement saved alone is its own entry. */
export function entryOf(id: MovementId): EntryId {
  return id.split('/', 1)[0] as EntryId
}

/**
 * Written by the stuff sheet, whose rows are `<entry>/<envelope>`. A move out of ready is a `stuff`
 * row too, but not a stuffing.
 */
export function isStuffing(m: Movement): boolean {
  return m.kind === 'stuff' && (entryOf(m.id) as string) !== m.id
}

/**
 * The first payment of a month's bill is `pay:<envelope>:<month>`. That row can be edited like any
 * other, to another day or envelope, so a later payment of the month gets the next free id instead
 * of writing over it.
 */
export function payId(envelope: EnvelopeId, month: MonthKey, taken: readonly Movement[]): MovementId {
  const ids = new Set<string>(taken.map((m) => m.id))
  const first = `pay:${envelope}:${month}`
  let id = first
  for (let n = 2; ids.has(id); n++) id = `${first}:${n}`
  return id as MovementId
}

export function isBillPayment(id: MovementId): boolean {
  return id.startsWith('pay:')
}

// ---- reminders ------------------------------------------------------------------------

export const REPEATS = ['none', 'weekly', 'biweekly', 'monthly', 'yearly'] as const
export type Repeat = (typeof REPEATS)[number]
/** How many days before an occurrence it starts to alert. */
export const LEAD_DAYS = [0, 1, 3, 7] as const
export type LeadDays = (typeof LEAD_DAYS)[number]
/** 'HH:MM', 24-hour, on the phone's clock. */
export type ClockTime = string & { readonly [clockTimeBrand]: true }

export function parseClockTime(text: string): ClockTime | null {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(text) ? (text as ClockTime) : null
}

/**
 * Something to remember on a date, maybe again and again. Bills are not stored here: every active
 * fixed envelope has one, derived. `amount` and `envelopeId` are both set or both null, and then it
 * can be paid, as one expense from that envelope.
 */
export type Reminder = {
  readonly id: ReminderId
  readonly title: string
  readonly amount: Amount | null
  readonly envelopeId: EnvelopeId | null
  /** The first occurrence. Monthly and yearly ones keep its day, clamped in short months. */
  readonly start: LocalDate
  readonly time: ClockTime
  readonly repeat: Repeat
  readonly leadDays: LeadDays
  /** Off: never shown, never counted. */
  readonly active: boolean
  /** Marked done up to and including this occurrence. The store owns it. */
  readonly doneThrough: LocalDate | null
  /** The day it was made: nothing before it is owed. The store stamps it. */
  readonly createdOn: LocalDate
}

/** What the reminder form submits. */
export type ReminderDraft = Omit<Reminder, 'doneThrough' | 'createdOn'>

/** Paying an occurrence writes this one expense, so a double tap pays once. */
export function reminderPaymentId(id: ReminderId, occurrence: LocalDate): MovementId {
  return `remind:${id}:${occurrence}` as MovementId
}

/** The reminder and occurrence a payment row was written for, edited or not. */
export function reminderPaymentOf(id: MovementId): { readonly reminder: ReminderId; readonly occurrence: LocalDate } | null {
  const match = /^remind:(.+):(\d{4}-\d{2}-\d{2})$/.exec(id)
  return match ? { reminder: match[1] as ReminderId, occurrence: match[2] as LocalDate } : null
}

// ---- settings -------------------------------------------------------------------------

/** From month `from` on, leftovers carry (on) or variable ones return to ready to stuff (off). */
export type RolloverChange = { readonly from: MonthKey; readonly on: boolean }

export type Settings = {
  readonly currency: Currency
  readonly weekStart: Weekday
  /** History, oldest first. Empty means on. A toggle takes effect next month, so past months never change. */
  readonly rollover: readonly RolloverChange[]
  /** When a bill alerts, in the calendar file. Rows from before reminders don't have it: the store reads defaults under them. */
  readonly reminderTime: ClockTime
  /** How early bills alert. */
  readonly reminderLead: LeadDays
}
// Appearance is not here: the theme module keeps it in localStorage so first paint knows it.

/** What this phone knows about backups. Kept beside the settings, in no backup file. */
export type BackupMarks = {
  /** The exportedAt of the last backup made here, or of the file last restored. */
  readonly lastBackupAt?: Timestamp
  /** When the budget last changed. */
  readonly changedAt?: Timestamp
}

export const DEFAULT_SETTINGS: Settings = { currency: DEFAULT_CURRENCY, weekStart: 0, rollover: [], reminderTime: '09:00' as ClockTime, reminderLead: 1 }

/** Whether leftovers carry into month `into` from the month before. */
export function rolloverInto(rollover: readonly RolloverChange[], into: MonthKey): boolean {
  return rollover.findLast((change) => change.from <= into)?.on ?? true
}

/** The rollover toggle, flipped on `today`: effective from next month, idempotent, no redundant entries. */
export function withRollover(rollover: readonly RolloverChange[], on: boolean, today: LocalDate): RolloverChange[] {
  const from = addMonths(monthOf(today), 1)
  const kept = rollover.filter((change) => change.from < from)
  return rolloverInto(kept, from) === on ? kept : [...kept, { from, on }]
}

// ---- first-time setup -----------------------------------------------------------------

/** What setup writes into an empty budget, in one go. The ids are made when its sheet opens, so saving twice writes once. */
export type SetUp = {
  readonly currency: Currency
  /** Dated the day it is saved. null when no money was typed. */
  readonly income: { readonly id: MovementId; readonly amount: Amount } | null
  /** In the order they are to stand in. */
  readonly envelopes: readonly EnvelopeDraft[]
}

// ---- the write boundary ---------------------------------------------------------------
// Types already rule out negative amounts and fields of the wrong kind. These checks cover what
// types cannot: references to other rows, dates against today, and free text.

export type Rejection =
  | { readonly reason: 'unknown-envelope'; readonly id: EnvelopeId }
  /** An archived envelope holds nothing, so rows that name one stay exactly as they are. */
  | { readonly reason: 'archived-envelope'; readonly id: EnvelopeId }
  | { readonly reason: 'same-pot' }
  | { readonly reason: 'future-date'; readonly kind: MovementKind }
  | { readonly reason: 'duplicate-id'; readonly id: MovementId }
  /** Stuffing and moving never take more than is there. `has` is what there was for this save, `asked` what it wanted. */
  | { readonly reason: 'not-enough'; readonly from: Pot; readonly has: Cents; readonly asked: Cents }
  /** The rows a change started from are no longer what is stored. `gone` when none are left. */
  | { readonly reason: 'changed-elsewhere'; readonly gone: boolean }
  /** Setup is only for a budget with nothing in it. */
  | { readonly reason: 'not-empty' }
  | { readonly reason: 'blank-name' }
  | { readonly reason: 'kind-change' }
  | { readonly reason: 'not-a-bill'; readonly id: EnvelopeId }
  // An archived envelope takes no new movements, so archiving must not strand money in it.
  | { readonly reason: 'archive-overspent'; readonly id: EnvelopeId; readonly balance: Cents }
  | { readonly reason: 'archive-scheduled'; readonly id: EnvelopeId; readonly count: number }
  | { readonly reason: 'blank-title' }
  /** A reminder's amount and envelope go together: both or neither. */
  | { readonly reason: 'amount-without-envelope' }
  | { readonly reason: 'envelope-without-amount' }
  | { readonly reason: 'unknown-reminder'; readonly id: ReminderId }
  /** Paying needs an envelope and an amount. */
  | { readonly reason: 'nothing-to-pay'; readonly id: ReminderId }

/** What one row can break by itself. What a change does to the rest of the budget is tryChange's to judge. */
export function checkMovement(m: MovementDraft, envelopes: ReadonlyMap<EnvelopeId, Envelope>, today: LocalDate): Rejection | null {
  const { from, to } = flowOf(m as Movement)
  if (from === to) return { reason: 'same-pot' }
  for (const account of [from, to]) {
    if (isEnvelopeId(account) && !envelopes.has(account)) return { reason: 'unknown-envelope', id: account }
  }
  if (m.date > today && !MOVEMENT_KINDS[m.kind].schedulable) return { reason: 'future-date', kind: m.kind }
  return null
}

export function checkEnvelope(draft: EnvelopeDraft, existing: Envelope | undefined): Rejection | null {
  if (draft.name.trim() === '') return { reason: 'blank-name' }
  if (existing && existing.kind !== draft.kind) return { reason: 'kind-change' }
  return null
}

export function checkReminder(draft: ReminderDraft, envelopes: ReadonlyMap<EnvelopeId, Envelope>): Rejection | null {
  if (draft.title.trim() === '') return { reason: 'blank-title' }
  if (draft.amount !== null && draft.envelopeId === null) return { reason: 'amount-without-envelope' }
  if (draft.amount === null && draft.envelopeId !== null) return { reason: 'envelope-without-amount' }
  if (draft.envelopeId === null) return null
  const envelope = envelopes.get(draft.envelopeId)
  if (!envelope) return { reason: 'unknown-envelope', id: draft.envelopeId }
  if (envelope.archived) return { reason: 'archived-envelope', id: draft.envelopeId }
  return null
}
