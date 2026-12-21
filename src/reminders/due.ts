// Which occurrence of a reminder is owed, which one alerts today, and what needs you. Pure: derive.ts
// feeds it the stored rows and today, and every screen reads the result from the budget.
import { addDays, type LocalDate } from '../budget/dates.ts'
import type { BillItem } from '../budget/derive.ts'
import { toCents, type Cents } from '../budget/money.ts'
import { reminderPaymentOf, type Envelope, type EnvelopeId, type LeadDays, type Movement, type Reminder, type ReminderId } from '../budget/model.ts'
import { between, firstFrom, lastUntil } from './occurrences.ts'

export type ReminderState = {
  readonly reminder: Reminder
  /** The later of what was marked done and the latest occurrence with a payment, edited or not. */
  readonly settledThrough: LocalDate | null
  /** The earliest occurrence still owed: after settledThrough, and on or after both start and createdOn. */
  readonly pending: LocalDate | null
  /**
   * The occurrence that alerts: the latest owed one up to today, which the missed ones before it fold
   * into, else the first owed one once its alert day has come. null while off.
   */
  readonly shown: LocalDate | null
  /** The occurrence lists name: the latest owed one up to today, else the first owed one. */
  readonly next: LocalDate | null
  /** A one-time reminder with nothing left owed. */
  readonly finished: boolean
}

/** The latest occurrence paid of each reminder, read from the ids of its payment rows. */
export function paidThrough(movements: readonly Movement[]): ReadonlyMap<ReminderId, LocalDate> {
  const paid = new Map<ReminderId, LocalDate>()
  for (const m of movements) {
    const of = reminderPaymentOf(m.id)
    if (!of) continue
    const seen = paid.get(of.reminder)
    if (!seen || of.occurrence > seen) paid.set(of.reminder, of.occurrence)
  }
  return paid
}

const later = (a: LocalDate | null | undefined, b: LocalDate | null | undefined): LocalDate | null => (a && b ? (a > b ? a : b) : (a ?? b ?? null))

/** The day an occurrence starts to alert. */
export const alertDay = (date: LocalDate, leadDays: LeadDays): LocalDate => addDays(date, -leadDays)

export function reminderState(reminder: Reminder, paid: LocalDate | undefined, today: LocalDate): ReminderState {
  const { start, repeat, createdOn, active, leadDays } = reminder
  const settledThrough = later(reminder.doneThrough, paid)
  const from = later(later(start, createdOn), settledThrough && addDays(settledThrough, 1))!
  const pending = firstFrom(start, repeat, from)
  const late = pending && pending <= today ? lastUntil(start, repeat, today) : null
  const next = late ?? pending
  const alerting = late ?? (pending && alertDay(pending, leadDays) <= today ? pending : null)
  return { reminder, settledThrough, pending, shown: active ? alerting : null, next, finished: repeat === 'none' && pending === null }
}

/**
 * An occurrence still owed, as the lists show it. Missed ones fold into the latest, so a list never
 * has the same reminder late twice.
 */
export type ReminderItem = {
  readonly kind: 'reminder'
  readonly date: LocalDate
  readonly reminder: Reminder
  readonly overdue: boolean
  /** Its envelope, when it has one and an amount. */
  readonly envelope: Envelope | null
  /** What paying it today would leave in the envelope. null when it can't be paid: no amount, or the envelope is archived. */
  readonly leaves: Cents | null
}

type Envelopes = {
  readonly envelope: (id: EnvelopeId) => Envelope | undefined
  readonly balance: (id: EnvelopeId) => Cents
}

export function reminderItem({ reminder }: ReminderState, date: LocalDate, today: LocalDate, { envelope, balance }: Envelopes): ReminderItem {
  const found = reminder.envelopeId ? (envelope(reminder.envelopeId) ?? null) : null
  const canPay = found !== null && !found.archived && reminder.amount !== null
  return { kind: 'reminder', date, reminder, overdue: date < today, envelope: found, leaves: canPay ? toCents(balance(found.id) - reminder.amount!) : null }
}

/** The occurrences owed from `from` through `to`, starting at the one lists name. None while off. */
export function owedBetween(state: ReminderState, from: LocalDate, to: LocalDate): LocalDate[] {
  const { reminder, next } = state
  if (!reminder.active || !next) return []
  return between(reminder.start, reminder.repeat, next > from ? next : from, to)
}

export type AlertItem = BillItem | ReminderItem

/** A bill alerts from its due date less the lead days, and while it is overdue or last month's. */
export function billAlerts(bill: BillItem, today: LocalDate, lead: LeadDays): boolean {
  return bill.overdue || alertDay(bill.date, lead) <= today
}

/** Overdue first, then by date, then bills before reminders and by name. */
export function byUrgency(a: AlertItem, b: AlertItem): number {
  if (a.overdue !== b.overdue) return a.overdue ? -1 : 1
  if (a.date !== b.date) return a.date < b.date ? -1 : 1
  if (a.kind !== b.kind) return a.kind === 'bill' ? -1 : 1
  return titleOf(a).localeCompare(titleOf(b))
}

export const titleOf = (item: AlertItem): string => (item.kind === 'bill' ? item.envelope.name : item.reminder.title)
