// Every word about a reminder or a bill's alert. Components render these and choose nothing.
import { daysBetween, type LocalDate } from '../budget/dates.ts'
import type { Budget, FixedView } from '../budget/derive.ts'
import { toCents } from '../budget/money.ts'
import type { ClockTime, LeadDays, Repeat } from '../budget/model.ts'
import { dateNear, formatDate, ordinal } from '../envelopes/present.ts'
import type { BadgeState } from './badge.ts'
import type { AlertItem, ReminderState } from './due.ts'

/** The form's repeat choices. */
export const REPEAT_LABELS: { readonly [R in Repeat]: string } = { none: 'none', weekly: 'weekly', biweekly: 'every 2 weeks', monthly: 'monthly', yearly: 'yearly' }

/** The form's and settings' alert choices. */
export const LEAD_LABELS: { readonly [L in LeadDays]: string } = { 0: 'on the day', 1: '1 day before', 3: '3 days before', 7: '7 days before' }

/** "9:00 am", "12:30 pm". */
export function timeWords(time: ClockTime): string {
  const [h, m] = time.split(':').map(Number)
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

const alertPart = (lead: LeadDays) => `alert ${lead === 0 ? 'on the day' : LEAD_LABELS[lead]}`
const weekday = (date: LocalDate, locale?: string) => formatDate(date, locale, { weekday: 'long' })

/** "every month on the 18th", "every 2 weeks on friday", "on friday, december 18". */
export function repeatWords(start: LocalDate, repeat: Repeat, locale?: string): string {
  switch (repeat) {
    case 'none':
      return `on ${formatDate(start, locale, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}`
    case 'weekly':
      return `every ${weekday(start, locale)}`
    case 'biweekly':
      return `every 2 weeks on ${weekday(start, locale)}`
    case 'monthly':
      return `every month on the ${ordinal(Number(start.slice(8)))}`
    case 'yearly':
      return `every year on ${formatDate(start, locale, { month: 'long', day: 'numeric' })}`
  }
}

/** The form's live line: "every month on the 18th at 9:00 am, alert 1 day before". */
export function scheduleWords({ start, repeat, time, leadDays }: { start: LocalDate; repeat: Repeat; time: ClockTime; leadDays: LeadDays }, locale?: string): string {
  const shortMonth = repeat === 'monthly' && Number(start.slice(8)) > 28 ? ", or the month's last day when it is shorter" : ''
  return `${repeatWords(start, repeat, locale)}${shortMonth} at ${timeWords(time)}, ${alertPart(leadDays)}`
}

/** "due today", "due tomorrow", "due in 3 days", "1 day late". */
export function whenWords(date: LocalDate, today: LocalDate): string {
  const days = daysBetween(today, date)
  if (days < 0) return `${-days} ${days === -1 ? 'day' : 'days'} late`
  if (days === 0) return 'due today'
  if (days === 1) return 'due tomorrow'
  return `due in ${days} days`
}

export type AlertWords = {
  readonly emoji: string
  readonly title: string
  /** "due tomorrow", "2 days late". */
  readonly when: string
  readonly amount: string | null
  /** The row's accessible name: everything it shows. */
  readonly label: string
  /** The pay button's accessible name. null when it can't be paid. */
  readonly pay: string | null
  /** Paying would leave the envelope below zero. */
  readonly short: string | null
  /** The done button's accessible name. null for a bill, which can't be marked done. */
  readonly done: string | null
}

/** A row of "needs you" or of a day's list. */
export function alertWords(item: AlertItem, { format, today }: Pick<Budget, 'format' | 'today'>): AlertWords {
  const when = whenWords(item.date, today)
  const isBill = item.kind === 'bill'
  const emoji = isBill ? item.envelope.emoji : (item.envelope?.emoji ?? '🔔')
  const title = isBill ? item.envelope.name : item.reminder.title
  const cents = isBill ? item.amount : item.reminder.amount
  const amount = cents === null ? null : format(cents)
  const from = item.envelope
  const short = item.leaves !== null && item.leaves < 0 && from ? `paying it leaves ${from.name} overspent by ${format(toCents(-item.leaves))}` : null
  return {
    emoji,
    title,
    when,
    amount,
    label: [title, amount, when].filter(Boolean).join(', '),
    pay: item.leaves === null || amount === null ? null : `pay ${title}, spends ${amount} from ${from!.name} today`,
    short,
    done: isBill ? null : `mark ${title} done`,
  }
}

/** A bill in the reminders sheet: "the 18th of each month · alert 1 day before at 9:00 am". */
export function billLineWords(view: FixedView, { settings }: Pick<Budget, 'settings'>): string {
  const day = view.envelope.dueDay
  return `the ${ordinal(day)} of each month${day > 28 ? ', or its last day' : ''} · ${alertPart(settings.reminderLead)} at ${timeWords(settings.reminderTime)}`
}

/** A reminder in the reminders sheet: "next dec 18 · every month on the 18th · alert 1 day before". */
export function reminderLineWords({ reminder, next, shown, finished }: ReminderState, { today, format }: Pick<Budget, 'today' | 'format'>, locale?: string): string {
  const amount = reminder.amount === null ? [] : [format(reminder.amount)]
  if (finished) return [...amount, `was ${dateNear(reminder.start, today, locale)}`].join(' · ')
  const when = shown ? whenWords(shown, today) : next ? `next ${dateNear(next, today, locale)}` : null
  const repeat = reminder.repeat === 'none' ? 'once' : repeatWords(reminder.start, reminder.repeat, locale)
  return [...amount, ...(reminder.active ? [when] : ['off']), repeat, alertPart(reminder.leadDays)].filter(Boolean).join(' · ')
}

/** What the done line says, with undo beside it. */
export const doneWords = (title: string): string => `${title} marked done`
export const deletedWords = (title: string): string => `${title} deleted`

/** Under add to calendar. */
export const CALENDAR_COPY = 'your calendar keeps its own copy. if you change this later, add it again and delete the old one there.'
export const SHARE_HINT = "pick calendar if it's there, or save to files and open the file."

/** Why the reminders sheet exists, when it has nothing to list. */
export const EMPTY_WORDS = 'reminders show on your home screen when something is due, and add to calendar lets your phone alert you. bills remind you by themselves.'

/** Under the app icon count switch. */
export const BADGE_WORDS: { readonly [S in BadgeState]: string } = {
  unsupported: 'add stash to your home screen to show a count on its icon.',
  denied: "notifications are off for stash in your phone's settings.",
  on: 'the icon shows how many things need you.',
  off: 'shows how many things need you on the icon. your phone asks first.',
}
