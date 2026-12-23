// The envelope form's text, read into an EnvelopeDraft at this one boundary. The form holds
// strings; nothing past readForm sees a string amount, and nothing builds a draft by hand.
import { parseLocalDate, type DayOfMonth, type LocalDate } from '../budget/dates.ts'
import { formatMoneyInput, parseMoneyInput, toAmount, type Amount } from '../budget/money.ts'
import type { Envelope, EnvelopeDraft, EnvelopeId, EnvelopeKind } from '../budget/model.ts'
import type { EnvelopeSeed } from './kinds.ts'

export type FormStart = { readonly mode: 'create'; readonly seed: EnvelopeSeed } | { readonly mode: 'edit'; readonly id: EnvelopeId }

/** Exactly what the inputs hold. Flat on purpose: the kind is fixed for the form's life, and other kinds' fields are ignored. */
export type FormValues = {
  readonly emoji: string
  readonly name: string
  /** variable, optional. */
  readonly target: string
  readonly bill: string
  /** '' or '1'..'31'. */
  readonly dueDay: string
  readonly goal: string
  /** '' or 'YYYY-MM-DD'. */
  readonly goalDate: string
}

export type FieldName = keyof FormValues

/** Every kind starts with these: the form's first row. */
export const COMMON_FIELDS = ['emoji', 'name'] as const satisfies readonly FieldName[]
export type KindField = Exclude<FieldName, (typeof COMMON_FIELDS)[number]>

/** The fields only that kind shows, in order. The form renders from it and readForm checks from it, so they can't drift. */
export const KIND_FIELDS: { readonly [K in EnvelopeKind]: readonly KindField[] } = {
  variable: ['target'],
  fixed: ['bill', 'dueDay'],
  savings: ['goal', 'goalDate'],
}

export const NAME_MAX = 30

export type FieldErrors = Partial<Readonly<Record<FieldName, string>>>

export type FormResult =
  | { readonly ok: true; readonly draft: EnvelopeDraft }
  /** `first` is the first bad field in the form's order, to focus. */
  | { readonly ok: false; readonly errors: FieldErrors; readonly first: FieldName }

export type Read<T> = { readonly value: T } | { readonly error: string }

const NOT_MONEY = "that doesn't look like an amount"
const TOO_BIG = "that's more than stash can hold"

function amount(text: string, missing: string, locale?: string): Read<Amount> {
  const read = parseMoneyInput(text, locale)
  if (!read.ok) return { error: read.problem === 'blank' ? missing : read.problem === 'too-big' ? TOO_BIG : NOT_MONEY }
  const value = toAmount(read.cents)
  return value ? { value } : { error: missing }
}

/** Blank and zero are no amount, which is fine. */
export function optionalAmount(text: string, locale?: string): Read<Amount | null> {
  const read = parseMoneyInput(text, locale)
  if (!read.ok) return read.problem === 'blank' ? { value: null } : { error: read.problem === 'too-big' ? TOO_BIG : NOT_MONEY }
  return { value: toAmount(read.cents) }
}

const graphemes = (text: string) => [...new Intl.Segmenter().segment(text)].length

type Context = { readonly today: LocalDate; readonly original?: Envelope; readonly locale?: string }

const READERS: { readonly [F in FieldName]: (values: FormValues, context: Context) => Read<unknown> } = {
  emoji: ({ emoji }) => (graphemes(emoji.trim()) === 1 && /\p{Extended_Pictographic}/u.test(emoji) ? { value: emoji.trim() } : { error: 'pick one emoji' }),
  name: ({ name }) => {
    const trimmed = name.trim()
    if (trimmed === '') return { error: 'give it a name' }
    if (graphemes(trimmed) > NAME_MAX) return { error: `keep it to ${NAME_MAX} characters` }
    return { value: trimmed }
  },
  target: ({ target }, { locale }) => optionalAmount(target, locale),
  bill: ({ bill }, { locale }) => amount(bill, 'how much is the bill?', locale),
  dueDay: ({ dueDay }) => {
    const day = Number(dueDay)
    return Number.isInteger(day) && day >= 1 && day <= 31 ? { value: day as DayOfMonth } : { error: "pick the day it's due" }
  },
  goal: ({ goal }, { locale }) => amount(goal, 'how much do you want to save?', locale),
  goalDate: ({ goalDate }, { today, original }) => {
    const date = parseLocalDate(goalDate)
    if (!date) return { error: 'pick the date you want it by' }
    const unchanged = original?.kind === 'savings' && original.goalDate === date
    return date > today || unchanged ? { value: date } : { error: 'pick a date after today' }
  },
}

/** Check every field the kind shows and build the draft, or say what is wrong with each bad field. */
export function readForm(kind: EnvelopeKind, id: EnvelopeId, values: FormValues, context: Context): FormResult {
  const read: Partial<Record<FieldName, unknown>> = {}
  const errors: Partial<Record<FieldName, string>> = {}
  const fields = [...COMMON_FIELDS, ...KIND_FIELDS[kind]]
  for (const field of fields) {
    const result = READERS[field](values, context)
    if ('error' in result) errors[field] = result.error
    else read[field] = result.value
  }
  const first = fields.find((field) => errors[field])
  if (first) return { ok: false, errors, first }

  const common = { id, emoji: read.emoji as string, name: read.name as string }
  switch (kind) {
    case 'variable':
      return { ok: true, draft: { ...common, kind, monthlyTarget: read.target as Amount | null } }
    case 'fixed':
      return { ok: true, draft: { ...common, kind, bill: read.bill as Amount, dueDay: read.dueDay as DayOfMonth } }
    case 'savings':
      return { ok: true, draft: { ...common, kind, goal: read.goal as Amount, goalDate: read.goalDate as LocalDate } }
  }
}

const EMPTY: FormValues = { emoji: '', name: '', target: '', bill: '', dueDay: '', goal: '', goalDate: '' }

/** Starting values: a seed when creating, the stored envelope when editing. */
export function valuesOf(from: EnvelopeSeed | Envelope, locale?: string): FormValues {
  const values = { ...EMPTY, emoji: from.emoji, name: from.name }
  if (!('id' in from)) return { ...values, dueDay: from.dueDay ? String(from.dueDay) : '' }
  switch (from.kind) {
    case 'variable':
      return { ...values, target: from.monthlyTarget ? formatMoneyInput(from.monthlyTarget, locale) : '' }
    case 'fixed':
      return { ...values, bill: formatMoneyInput(from.bill, locale), dueDay: String(from.dueDay) }
    case 'savings':
      return { ...values, goal: formatMoneyInput(from.goal, locale), goalDate: from.goalDate }
  }
}
