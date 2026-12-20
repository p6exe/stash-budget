// The one place an envelope's numbers become what a person sees and hears: the tone that colors
// it, the words beside the amount, the bar, and the accessible name. Tiles and the envelope sheet
// render this and decide nothing, so a status can never show as color alone or read differently
// to VoiceOver than it looks.
import type { Budget, EnvelopeView, FixedView, SavingsView, VariableView } from '../budget/derive.ts'
import { firstDayOf, monthOf, type LocalDate, type MonthKey } from '../budget/dates.ts'
import { fraction, toCents, ZERO } from '../budget/money.ts'

/** Drives color through data-tone. Every tone also has words. */
export type Tone = 'empty' | 'ok' | 'low' | 'overspent' | 'overdue' | 'funded' | 'paid' | 'reached'

export type Presentation = {
  readonly tone: Tone
  /** The big number: "$100.00", "−$12.00". */
  readonly amount: string
  /** Small words after the amount: savings say "saved". */
  readonly amountNote: string | null
  /** Small words opposite the amount: "low", "dec 31", "overdue", "dec unpaid", "$375.00 to go". */
  readonly corner: string | null
  /** A check mark before the corner: funded, paid, on track, goal reached. */
  readonly done: boolean
  /** Savings' second line: "of $5,000.00 goal · by jun 11, 2027". */
  readonly detail: string | null
  /** 0..1. */
  readonly bar: number
  /** The status as a phrase, no ✓: "low, 12% left", "due dec 18, needs $12.50", "needs $375.00 this month". */
  readonly status: string
  /** The tile's accessible name, starting with the visible name, then everything the tile shows. */
  readonly label: string
}

type Context = Pick<Budget, 'format' | 'today'>

export function present(view: EnvelopeView, budget: Context, locale?: string): Presentation {
  const parts = presentByKind(view, budget, locale)
  const amount = budget.format(view.balance)
  const spoken = [amount, parts.amountNote, parts.detail?.replace(' · ', ' ')].filter(Boolean).join(' ')
  return { amountNote: null, corner: null, detail: null, done: false, ...parts, amount, label: `${view.envelope.name}, ${spoken}, ${parts.status}` }
}

type Parts = Pick<Presentation, 'tone' | 'bar' | 'status'> & Partial<Pick<Presentation, 'amountNote' | 'corner' | 'detail' | 'done'>>

function presentByKind(view: EnvelopeView, budget: Context, locale?: string): Parts {
  switch (view.kind) {
    case 'variable':
      return variable(view, budget)
    case 'fixed':
      return fixed(view, budget, locale)
    case 'savings':
      return savings(view, budget, locale)
  }
}

const percent = (x: number) => `${Math.floor(x * 100)}%`
const overspentBy = (view: EnvelopeView, { format }: Context) => format(toCents(-view.balance))

function variable(view: VariableView, budget: Context): Parts {
  switch (view.status) {
    case 'overspent':
      return { tone: 'overspent', corner: 'overspent', bar: 0, status: `overspent by ${overspentBy(view, budget)}` }
    case 'empty':
      return { tone: 'empty', corner: 'empty', bar: 0, status: 'empty' }
    case 'low':
      return { tone: 'low', corner: 'low', bar: view.left, status: `low, ${percent(view.left)} left` }
    case 'ok':
      return { tone: 'ok', bar: view.left, status: `${percent(view.left)} left` }
  }
}

function fixed(view: FixedView, budget: Context, locale?: string): Parts {
  const due = shortDate(view.due, locale)
  const needs = view.needed ?? ZERO
  const progress = fraction(view.balance, toCents(view.owed + (view.missed?.owed ?? 0)))
  if (view.balance < 0) return { tone: 'overspent', corner: 'overspent', bar: 0, status: `overspent by ${overspentBy(view, budget)}` }
  if (view.missed) {
    const { month, owed } = view.missed
    return { tone: 'overdue', corner: `${monthName(month, locale, 'short')} unpaid`, bar: progress, status: `${monthName(month, locale)}'s bill isn't marked paid, ${budget.format(owed)}` }
  }
  switch (view.billStatus) {
    case 'overdue':
      return { tone: 'overdue', corner: 'overdue', bar: progress, status: needs > 0 ? `overdue since ${due}, needs ${budget.format(needs)}` : `overdue since ${due}` }
    case 'paid':
      return { tone: 'paid', corner: 'paid', done: true, bar: 1, status: `paid for ${monthName(monthOf(view.due), locale)}` }
    case 'funded':
      return { tone: 'funded', corner: due, done: true, bar: 1, status: `funded, due ${due}` }
    case 'upcoming':
      return { tone: view.balance === 0 ? 'empty' : 'ok', corner: due, bar: progress, status: `due ${due}, needs ${budget.format(needs)}` }
  }
}

/** The corner is the pace in short; the status says it in full, for VoiceOver and the sheet. */
function savings(view: SavingsView, budget: Context, locale?: string): Parts {
  const { format } = budget
  const { goal, goalDate } = view.envelope
  const common = { amountNote: 'saved', detail: `of ${format(goal)} goal · by ${shortDate(goalDate, locale, { year: true })}`, bar: view.goalProgress }
  const saving = { ...common, tone: view.balance === 0 ? 'empty' : 'ok' } as const
  switch (view.pace) {
    case 'overspent':
      return { ...common, tone: 'overspent', corner: 'overspent', bar: 0, status: `overspent by ${overspentBy(view, budget)}` }
    case 'reached':
      return { ...common, tone: 'reached', corner: 'reached', done: true, status: 'goal reached' }
    case 'passed':
      return { ...common, tone: 'overdue', corner: 'date passed', status: `${format(view.room ?? ZERO)} short of the goal, which was due ${dateNear(goalDate, budget.today, locale)}` }
    case 'on-pace':
      return { ...saving, corner: 'on track', done: true, status: view.putIn > 0 ? `on track, ${format(view.putIn)} in this month` : 'on track' }
    case 'needs':
      return { ...saving, corner: `${format(view.needed ?? ZERO)} to go`, status: `needs ${format(view.needed ?? ZERO)} this month` }
  }
}

const dateFormats = new Map<string, Intl.DateTimeFormat>()

/** Any part of a day in the device's own words, lowercased. `to` makes it a range: "dec 3 to 4". */
export function formatDate(date: LocalDate, locale: string | undefined, options: Intl.DateTimeFormatOptions, to?: LocalDate): string {
  const key = `${locale ?? ''}|${JSON.stringify(options)}`
  let format = dateFormats.get(key)
  if (!format) dateFormats.set(key, (format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' })))
  const noon = (day: LocalDate) => {
    const [y, m, d] = day.split('-').map(Number)
    return new Date(Date.UTC(y, m - 1, d, 12))
  }
  return (to ? format.formatRange(noon(date), noon(to)).replace(/\s*[–-]\s*/, ' to ') : format.format(noon(date))).toLowerCase()
}

/** "dec 31", or "jun 11, 2027" with the year: the device's short month, lowercased to match the app's voice. */
export function shortDate(date: LocalDate, locale?: string, { year = false } = {}): string {
  return formatDate(date, locale, { month: 'short', day: 'numeric', ...(year && { year: 'numeric' }) })
}

/** shortDate, with the year once it isn't this year's. */
export function dateNear(date: LocalDate, today: LocalDate, locale?: string): string {
  return shortDate(date, locale, { year: date.slice(0, 4) !== today.slice(0, 4) })
}

/** "december", or "dec". */
export function monthName(month: MonthKey, locale?: string, style: 'long' | 'short' = 'long'): string {
  return formatDate(firstDayOf(month), locale, { month: style })
}

/** 1 → "1st", 22 → "22nd". English, like the rest of the copy. */
export function ordinal(n: number): string {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return `${n}${suffix}`
}
