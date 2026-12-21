// When a reminder comes round. Every occurrence is counted from its start, never from the one before,
// so a monthly reminder on the 31st is on feb 28 and then on mar 31 again, clamped like a bill's due day.
import { addDays, addMonthsToDate, daysBetween, monthOf, monthsBetween, type LocalDate } from '../budget/dates.ts'
import type { Repeat } from '../budget/model.ts'

type Step = { readonly days: number } | { readonly months: number } | null

const STEPS: { readonly [R in Repeat]: Step } = {
  none: null,
  weekly: { days: 7 },
  biweekly: { days: 14 },
  monthly: { months: 1 },
  yearly: { months: 12 },
}

/** The nth occurrence, 0 being `start`. A one-time reminder has only that one. */
export function occurrence(start: LocalDate, repeat: Repeat, n: number): LocalDate | null {
  const step = STEPS[repeat]
  if (n < 0 || (!step && n > 0)) return null
  if (!step) return start
  return 'days' in step ? addDays(start, step.days * n) : addMonthsToDate(start, step.months * n)
}

/** About how many steps from `start` to `date`: never more than one off, never below 0. */
function stepsTo(start: LocalDate, repeat: Repeat, date: LocalDate): number {
  const step = STEPS[repeat]
  if (!step) return 0
  const n = 'days' in step ? Math.floor(daysBetween(start, date) / step.days) : Math.floor(monthsBetween(monthOf(start), monthOf(date)) / step.months)
  return Math.max(0, n)
}

/** The first occurrence on or after `date`. null for a one-time reminder whose day is before it. */
export function firstFrom(start: LocalDate, repeat: Repeat, date: LocalDate): LocalDate | null {
  for (let n = Math.max(0, stepsTo(start, repeat, date) - 1); ; n++) {
    const at = occurrence(start, repeat, n)
    if (at === null || at >= date) return at
  }
}

/** The last occurrence on or before `date`. null before the start. */
export function lastUntil(start: LocalDate, repeat: Repeat, date: LocalDate): LocalDate | null {
  let found: LocalDate | null = null
  for (let n = Math.max(0, stepsTo(start, repeat, date) - 1); ; n++) {
    const at = occurrence(start, repeat, n)
    if (at === null || at > date) return found
    found = at
  }
}

/** Every occurrence from `from` through `to`, in order. */
export function between(start: LocalDate, repeat: Repeat, from: LocalDate, to: LocalDate): LocalDate[] {
  const dates: LocalDate[] = []
  for (let at = firstFrom(start, repeat, from); at !== null && at <= to; at = firstFrom(start, repeat, addDays(at, 1))) dates.push(at)
  return dates
}
