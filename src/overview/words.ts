// Every word and share on the overview tab above the transactions. Components render these and
// choose nothing.
import { addDays, addMonths, firstDayOf, monthOf, weekdayOf, type LocalDate, type MonthKey, type Weekday } from '../budget/dates.ts'
import type { BillItem, Budget, DayView, MonthView } from '../budget/derive.ts'
import { toCents, type Cents } from '../budget/money.ts'
import { dateNear, formatDate, monthName } from '../envelopes/present.ts'
import { potName, rowWords } from '../history/words.ts'

type Format = Pick<Budget, 'format' | 'today'>
type Context = Format & Pick<Budget, 'envelope' | 'balance'>

/** "december 2026". */
export function monthTitle(month: MonthKey, locale?: string): string {
  return formatDate(firstDayOf(month), locale, { month: 'long', year: 'numeric' })
}

// ---- the calendar ---------------------------------------------------------------------

/** "thursday, december 24", with the year once it isn't this year's. */
export function dayTitle(date: LocalDate, today: LocalDate, locale?: string): string {
  return formatDate(date, locale, { weekday: 'long', month: 'long', day: 'numeric', ...(date.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) })
}

/** "su", "mo" and so on from the day weeks start on. 2023-01-01 was a sunday. */
export function weekdayNames(weekStart: Weekday, locale?: string): readonly string[] {
  return Array.from({ length: 7 }, (_, i) => formatDate(addDays('2023-01-01' as LocalDate, weekStart + i), locale, { weekday: 'short' }).slice(0, 2))
}

/** How many columns are blank before the 1st. */
export function blanksBefore(month: MonthKey, weekStart: Weekday): number {
  return (weekdayOf(firstDayOf(month)) - weekStart + 7) % 7
}

export type DayMarks = { readonly free: boolean; readonly coming: 'overdue' | 'due' | null }

export function dayMarks({ date, state, bills, entries, reminders }: DayView, today: LocalDate): DayMarks {
  const isComing = bills.length > 0 || reminders.length > 0 || (date > today && entries.length > 0)
  const isOverdue = bills.some((b) => b.overdue) || reminders.some((r) => r.overdue)
  return { free: state === 'spend-free', coming: isOverdue ? 'overdue' : isComing ? 'due' : null }
}

/** A day's accessible name, which says what its color and marks show: "thursday, december 24, today, phone bill due". */
export function dayLabel(day: DayView, budget: Context, locale?: string): string {
  const { date, bills, entries, reminders } = day
  const { today } = budget
  return [
    dayTitle(date, today, locale),
    date === today && 'today',
    dayMarks(day, today).free && 'spend-free',
    ...bills.map((b) => `${b.envelope.name} ${b.overdue ? 'overdue' : 'due'}`),
    ...reminders.map((r) => `${r.reminder.title} ${r.overdue ? 'late' : 'due'}`),
    ...(date > today ? entries.map((entry) => `${rowWords(entry, budget, undefined, locale).title} scheduled`) : []),
  ]
    .filter(Boolean)
    .join(', ')
}

/** A day's panel with nothing in it. */
export function emptyDayWords(date: LocalDate, today: LocalDate): string {
  return date > today ? 'nothing scheduled' : 'nothing on this day'
}

// ---- the stat cards -------------------------------------------------------------------

/** "dec 3 to 4, dec 6, dec 8 to 9". `days` are in order. */
export function rangesOf(days: readonly LocalDate[], locale?: string): string {
  const runs: { from: LocalDate; to: LocalDate }[] = []
  for (const day of days) {
    const last = runs.at(-1)
    if (last && addDays(last.to, 1) === day) last.to = day
    else runs.push({ from: day, to: day })
  }
  return runs.map(({ from, to }) => formatDate(from, locale, { month: 'short', day: 'numeric' }, from === to ? undefined : to)).join(', ')
}

export type StatWords = { readonly count: string; readonly label: string; readonly lines: readonly string[] }

export function spendFreeWords({ month, spendFreeDays }: MonthView, { thisMonth, spendFreeStreak: streak }: Pick<Budget, 'thisMonth' | 'spendFreeStreak'>, locale?: string): StatWords {
  const count = spendFreeDays.length
  const name = monthName(month, locale)
  const days =
    count > 0
      ? `${rangesOf(spendFreeDays, locale)}.`
      : month > thisMonth
        ? `${name} hasn't started yet.`
        : month < thisMonth
          ? `none in ${name}.`
          : "none yet this month. a day counts once it's over with nothing spent from a variable envelope."
  const inARow = streak === 0 ? 'no streak right now.' : `a streak of ${streak} ${streak === 1 ? 'day' : 'days'}, up to yesterday.`
  return { count: String(count), label: count === 1 ? 'spend-free day' : 'spend-free days', lines: month === thisMonth ? [days, inARow] : [days] }
}

export function upcomingWords({ month, upcoming }: MonthView, { thisMonth }: Pick<Budget, 'thisMonth'>, locale?: string): StatWords {
  const name = monthName(month, locale)
  return { count: String(upcoming.length), label: 'upcoming', lines: upcoming.length > 0 ? [] : [month < thisMonth ? `${name} is over.` : `nothing coming up in ${name}.`] }
}

// ---- a bill ---------------------------------------------------------------------------

export type BillWords = {
  readonly amount: string
  /** "due dec 31", "overdue since dec 18 · the rest of $700.00". */
  readonly detail: string
  /** The row's accessible name. */
  readonly label: string
  /** Paying would leave the envelope below zero. */
  readonly short: string | null
  /** The pay button's accessible name: what it spends, and on which day. null while it can't be paid. */
  readonly pay: string | null
}

export function billWords({ envelope, date, month, amount, overdue, leaves }: BillItem, { format, today }: Format, locale?: string): BillWords {
  const { name, bill } = envelope
  const day = dateNear(date, today, locale)
  const when = overdue ? `overdue since ${day}` : date === today ? 'due today' : `due ${day}`
  const detail = amount < bill ? `${when} · the rest of ${format(bill)}` : when
  return {
    amount: format(amount),
    detail,
    label: `${name}, ${format(amount)}, ${detail.replace(' · ', ', ')}`,
    short: leaves !== null && leaves < 0 ? `paying it leaves ${name} overspent by ${format(toCents(-leaves))}` : null,
    pay: leaves === null ? null : `pay ${name}, spends ${format(amount)} ${month === monthOf(today) ? 'today' : `on ${day}`}`,
  }
}

// ---- where the money went ---------------------------------------------------------------

export const NAMED_SLICES = 5

export type Slice = {
  readonly emoji: string
  readonly name: string
  readonly amount: string
  readonly percent: string
  /** Both 0..1 of the whole circle. */
  readonly start: number
  readonly share: number
}

/** The donut and its legend: the envelopes most was spent from, then everything else as one. */
export function slicesOf({ spending, moneyOut }: Pick<MonthView, 'spending' | 'moneyOut'>, budget: Pick<Budget, 'format' | 'envelope'>): readonly Slice[] {
  const named = spending.slice(0, NAMED_SLICES).map(({ envelope, amount }) => ({ emoji: envelope.emoji, name: potName(envelope.id, budget), cents: amount }))
  const others = spending.slice(NAMED_SLICES)
  const rest = others.reduce((total, s) => total + s.amount, 0)
  const all = others.length > 0 ? [...named, { emoji: '', name: `other (${others.length} ${others.length === 1 ? 'envelope' : 'envelopes'})`, cents: toCents(rest) }] : named
  let before = 0
  return all.map(({ emoji, name, cents }) => {
    const start = before / moneyOut
    before += cents
    return { emoji, name, amount: budget.format(cents), percent: percentOf(cents, moneyOut), start, share: cents / moneyOut }
  })
}

/** Rounded, but never "0%" of something or "100%" of less than all of it. */
export function percentOf(part: Cents, whole: Cents): string {
  const percent = (part / whole) * 100
  if (percent < 1) return 'under 1%'
  if (percent > 99 && percent < 100) return 'over 99%'
  return `${Math.round(percent)}%`
}

export type Versus = { readonly title: string; readonly words: string }

/** null when there is no month before to hold it against, or neither spent anything. */
export function versusWords({ month, moneyOut, monthBefore }: MonthView, { format, today }: Format, locale?: string): Versus | null {
  if (!monthBefore || (moneyOut === 0 && monthBefore.spent === 0)) return null
  const { spent, until } = monthBefore
  const difference = toCents(Math.abs(moneyOut - spent))
  const so = difference === 0 ? 'the same' : `${format(difference)} ${moneyOut < spent ? 'less' : 'more'}`
  const before = monthName(addMonths(month, -1), locale)
  return until
    ? { title: 'vs last month', words: `${format(moneyOut)} spent by ${dateNear(today, today, locale)}. by ${dateNear(until, today, locale)} it was ${format(spent)}, so ${so}.` }
    : { title: `vs ${before}`, words: `${format(moneyOut)} spent in ${monthName(month, locale)}. in ${before} it was ${format(spent)}, so ${so}.` }
}
