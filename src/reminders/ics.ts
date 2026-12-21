// A reminder or a bill as an iCalendar file (RFC 5545) with one event, its repeat rule and an alarm,
// for the phone's Calendar to alert from. Pure: the caller gives the moment it is made.
import { addMonths, dateIn, monthOf, type DayOfMonth, type LocalDate } from '../budget/dates.ts'
import type { Budget, FixedView } from '../budget/derive.ts'
import type { ClockTime, LeadDays, Repeat } from '../budget/model.ts'
import type { ReminderState } from './due.ts'

export type CalendarEvent = {
  /** Before "@stash-budget". Adding it again replaces nothing: calendars keep their own copy. */
  readonly uid: string
  readonly summary: string
  readonly description: string
  /** The first occurrence it shows. */
  readonly first: LocalDate
  readonly time: ClockTime
  readonly repeat: Repeat
  /** The day monthly and yearly repeats keep, clamped in short months: a reminder's start, or a bill's due day. */
  readonly day: DayOfMonth
  /** The month a yearly repeat keeps, 1 to 12. */
  readonly month: number
  readonly leadDays: LeadDays
}

export function reminderEvent({ reminder, next }: ReminderState, budget: Pick<Budget, 'format' | 'envelope'>): CalendarEvent {
  const envelope = reminder.envelopeId ? budget.envelope(reminder.envelopeId)?.envelope : undefined
  const paid = reminder.amount !== null && envelope ? `${budget.format(reminder.amount)} from ${envelope.name}. ` : ''
  return {
    uid: reminder.id,
    summary: reminder.title,
    description: `${paid}from stash`,
    first: next ?? reminder.start,
    time: reminder.time,
    repeat: reminder.repeat,
    day: Number(reminder.start.slice(8)) as DayOfMonth,
    month: Number(reminder.start.slice(5, 7)),
    leadDays: reminder.leadDays,
  }
}

/** Monthly from its next unpaid due date, at the bills' alert time. */
export function billEvent(view: FixedView, { format, settings }: Pick<Budget, 'format' | 'settings'>): CalendarEvent {
  const { envelope, owed, due } = view
  return {
    uid: `bill:${envelope.id}`,
    summary: `${envelope.name} bill`,
    description: `${format(envelope.bill)} from ${envelope.name}. from stash`,
    first: owed > 0 ? due : dateIn(addMonths(monthOf(due), 1), envelope.dueDay),
    time: settings.reminderTime,
    repeat: 'monthly',
    day: envelope.dueDay,
    month: Number(due.slice(5, 7)),
    leadDays: settings.reminderLead,
  }
}

/** The RRULE value, or null for a one-time event. Days 29 to 31 take the month's last day when it is shorter. */
export function ruleOf({ repeat, day, month }: Pick<CalendarEvent, 'repeat' | 'day' | 'month'>): string | null {
  switch (repeat) {
    case 'none':
      return null
    case 'weekly':
      return 'FREQ=WEEKLY'
    case 'biweekly':
      return 'FREQ=WEEKLY;INTERVAL=2'
    case 'monthly':
      return day > 28 ? `FREQ=MONTHLY;BYMONTHDAY=${Array.from({ length: day - 27 }, (_, i) => 28 + i).join(',')};BYSETPOS=-1` : 'FREQ=MONTHLY'
    case 'yearly':
      return month === 2 && day === 29 ? 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1' : 'FREQ=YEARLY'
  }
}

/** TEXT values: backslash, semicolon, comma and newline escaped. */
export function escapeText(text: string): string {
  return text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n')
}

const encoder = new TextEncoder()

/** Lines longer than 75 octets go on in lines that start with a space, never splitting a character. */
export function fold(line: string): string {
  const parts: string[] = []
  let part = ''
  let octets = 0
  for (const char of line) {
    const size = encoder.encode(char).length
    if (octets + size > (parts.length === 0 ? 75 : 74)) {
      parts.push(part)
      part = ''
      octets = 0
    }
    part += char
    octets += size
  }
  parts.push(part)
  return parts.join('\r\n ')
}

const stampOf = (at: Date) => at.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const localStart = (date: LocalDate, time: ClockTime) => `${date.replaceAll('-', '')}T${time.replace(':', '')}00`

/** The whole file, CRLF line endings. DTSTART is floating, so it is the time on the phone's own clock. */
export function icsText(event: CalendarEvent, madeAt: Date): string {
  const rule = ruleOf(event)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//stash//stash-budget//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.uid}@stash-budget`,
    `DTSTAMP:${stampOf(madeAt)}`,
    `DTSTART:${localStart(event.first, event.time)}`,
    'DURATION:PT15M',
    ...(rule ? [`RRULE:${rule}`] : []),
    `SUMMARY:${escapeText(event.summary)}`,
    `DESCRIPTION:${escapeText(event.description)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(event.summary)}`,
    `TRIGGER:${event.leadDays === 0 ? '-PT0M' : `-P${event.leadDays}D`}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return `${lines.map(fold).join('\r\n')}\r\n`
}

/** "phone-bill": the file's name, readable in Files. Never part of a url. */
export function fileSlug(title: string): string {
  const slug = title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '')
  return slug || 'reminder'
}
