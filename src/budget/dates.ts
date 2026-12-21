// Calendar days, not instants. A budget day is what the phone's calendar says, so days are
// 'YYYY-MM-DD' strings and months 'YYYY-MM'. Arithmetic runs on UTC fields, which have no DST,
// so a time zone can never move a day. Zero-padded strings sort chronologically, so `a < b`
// compares two LocalDates. localDateOf is the only place an instant becomes a day.
import { useSyncExternalStore } from 'react'

declare const dateBrand: unique symbol
declare const monthBrand: unique symbol

/** 'YYYY-MM-DD', always a real calendar date. */
export type LocalDate = string & { readonly [dateBrand]: true }
/** 'YYYY-MM'. */
export type MonthKey = string & { readonly [monthBrand]: true }

export type DayOfMonth =
  | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16
  | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28 | 29 | 30 | 31

/** 0 = sunday … 6 = saturday, as Date#getDay. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

const pad = (n: number, width = 2) => String(n).padStart(width, '0')

function fromUtc(t: number): LocalDate {
  const d = new Date(t)
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` as LocalDate
}

function fields(d: LocalDate): [year: number, month: number, day: number] {
  return [Number(d.slice(0, 4)), Number(d.slice(5, 7)), Number(d.slice(8, 10))]
}

function monthFields(m: MonthKey): [year: number, month: number] {
  return [Number(m.slice(0, 4)), Number(m.slice(5, 7))]
}

export function parseLocalDate(text: string): LocalDate | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null
  const [y, m, d] = fields(text as LocalDate)
  if (m < 1 || m > 12 || d < 1) return null
  return d <= daysInMonth(`${pad(y, 4)}-${pad(m)}` as MonthKey) ? (text as LocalDate) : null
}

/** The calendar day an instant falls on in the device's time zone. */
export function localDateOf(instant: Date): LocalDate {
  return `${pad(instant.getFullYear(), 4)}-${pad(instant.getMonth() + 1)}-${pad(instant.getDate())}` as LocalDate
}

export function monthOf(d: LocalDate): MonthKey {
  return d.slice(0, 7) as MonthKey
}

export function weekdayOf(d: LocalDate): Weekday {
  const [y, m, day] = fields(d)
  return new Date(Date.UTC(y, m - 1, day)).getUTCDay() as Weekday
}

export function firstDayOf(m: MonthKey): LocalDate {
  return `${m}-01` as LocalDate
}

export function daysInMonth(m: MonthKey): number {
  const [y, mo] = monthFields(m)
  return new Date(Date.UTC(y, mo, 0)).getUTCDate()
}

/** Day `day` of month m, clamped to the month's length: the 31st in February is the 28th or 29th. */
export function dateIn(m: MonthKey, day: DayOfMonth): LocalDate {
  return `${m}-${pad(Math.min(day, daysInMonth(m)))}` as LocalDate
}

export function addDays(d: LocalDate, n: number): LocalDate {
  const [y, m, day] = fields(d)
  return fromUtc(Date.UTC(y, m - 1, day + n))
}

export function addMonths(m: MonthKey, n: number): MonthKey {
  const [y, mo] = monthFields(m)
  return monthOf(fromUtc(Date.UTC(y, mo - 1 + n, 1)))
}

/** The same day n months later, clamped: Jan 31 + 1 month = Feb 28. */
export function addMonthsToDate(d: LocalDate, n: number): LocalDate {
  return dateIn(addMonths(monthOf(d), n), fields(d)[2] as DayOfMonth)
}

/** b − a in whole months: monthsBetween('2026-12', '2027-06') === 6. */
export function monthsBetween(a: MonthKey, b: MonthKey): number {
  const [ya, ma] = monthFields(a)
  const [yb, mb] = monthFields(b)
  return (yb - ya) * 12 + (mb - ma)
}

/** b − a in days: daysBetween('2026-12-30', '2027-01-02') === 3. */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  const at = (d: LocalDate) => {
    const [y, m, day] = fields(d)
    return Date.UTC(y, m - 1, day)
  }
  return Math.round((at(b) - at(a)) / 86_400_000)
}

export function daysOf(m: MonthKey): LocalDate[] {
  return Array.from({ length: daysInMonth(m) }, (_, i) => `${m}-${pad(i + 1)}` as LocalDate)
}

/**
 * Today, re-rendering when the day changes. Pure code never reads the clock; this hook is the
 * UI's one reader. iOS freezes timers in a backgrounded Home Screen app, so the midnight timer
 * alone is not enough: whenever the app comes back to the foreground the day is read again and the
 * timer set anew, since a timer that was frozen for hours would go off hours after midnight.
 */
export function useToday(): LocalDate {
  return useSyncExternalStore(subscribeToday, readToday, readToday)
}

function readToday(): LocalDate {
  return localDateOf(new Date())
}

function subscribeToday(notify: () => void): () => void {
  let timer = 0
  const arm = () => {
    window.clearTimeout(timer)
    const now = new Date()
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    timer = window.setTimeout(() => {
      notify()
      arm()
    }, midnight.getTime() - now.getTime() + 1000)
  }
  const wake = () => {
    arm()
    notify()
  }
  arm()
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('pageshow', wake)
  return () => {
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', wake)
    window.removeEventListener('pageshow', wake)
  }
}
