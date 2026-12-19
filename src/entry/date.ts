// The day a movement is for, in words.
import { addDays, addMonthsToDate, type LocalDate } from '../budget/dates.ts'
import { shortDate } from '../envelopes/present.ts'

const year = (date: LocalDate) => date.slice(0, 4)

/** "today", "yesterday", "dec 24", "jan 3, 2027". */
export function dayName(date: LocalDate, today: LocalDate, locale?: string): string {
  if (date === today) return 'today'
  if (date === addDays(today, -1)) return 'yesterday'
  return shortDate(date, locale, { year: year(date) !== year(today) })
}

/** Further than this from today is taken as a mistyped year, which would hide the money. */
export function datesAround(today: LocalDate): { readonly min: LocalDate; readonly max: LocalDate } {
  return { min: addMonthsToDate(today, -12), max: addMonthsToDate(today, 12) }
}

export type DateNote = { readonly ok: boolean; readonly words: string }

export function dateNote(date: LocalDate, today: LocalDate, locale?: string): DateNote {
  const { min, max } = datesAround(today)
  if (date < min || date > max) return { ok: false, words: 'pick a date within a year of today' }
  const day = shortDate(date, locale, { year: year(date) !== year(today) })
  if (date > today) return { ok: true, words: `scheduled. it counts from ${day}, not before` }
  return { ok: true, words: date < today ? `counted from ${day}` : '' }
}
