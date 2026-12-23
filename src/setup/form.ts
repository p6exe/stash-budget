// First-time setup's text, read at this one boundary into what the store writes. Every envelope goes
// through the envelope form's own reader, so a starter is never checked differently here.
import type { LocalDate } from '../budget/dates.ts'
import { newEnvelopeId, newMovementId, type EnvelopeDraft, type EnvelopeId, type MovementId, type SetUp } from '../budget/model.ts'
import { formatMoney, type Currency } from '../budget/money.ts'
import { optionalAmount, readForm, valuesOf, type FieldErrors, type FieldName, type FormValues } from '../envelopes/form.ts'
import { TEMPLATES, type EnvelopeSeed } from '../envelopes/kinds.ts'

export type Step = 'money' | 'envelopes' | 'ready'
export const STEPS = ['money', 'envelopes', 'ready'] as const satisfies readonly Step[]

export type Starter = {
  readonly id: EnvelopeId
  readonly seed: EnvelopeSeed
  readonly picked: boolean
  /** Kept while it isn't picked, so ticking it again finds what was typed. */
  readonly values: FormValues
}

/** Everything typed so far, and the ids it is saved with. */
export type SetupValues = {
  readonly currency: Currency
  readonly money: string
  readonly incomeId: MovementId
  /** Every template, in order. */
  readonly starters: readonly Starter[]
}

export function startSetup(currency: Currency): SetupValues {
  return { currency, money: '', incomeId: newMovementId(), starters: TEMPLATES.map((seed) => ({ id: newEnvelopeId(), seed, picked: false, values: valuesOf(seed) })) }
}

export function withStarter(setup: SetupValues, id: EnvelopeId, change: (starter: Starter) => Starter): SetupValues {
  return { ...setup, starters: setup.starters.map((starter) => (starter.id === id ? change(starter) : starter)) }
}

/** What is wrong, by field. Empty when nothing is. */
export type SetupProblems = { readonly money?: string; readonly starters: ReadonlyMap<EnvelopeId, FieldErrors> }
export const NO_PROBLEMS: SetupProblems = { starters: new Map() }

/** Where to put focus for the first problem. */
export type ProblemAt = { readonly step: 'money' } | { readonly step: 'envelopes'; readonly id: EnvelopeId; readonly field: FieldName }

export type SetupReading = { readonly ok: true; readonly plan: SetUp } | { readonly ok: false; readonly problems: SetupProblems; readonly first: ProblemAt }

/** Reads the steps up to and including `upTo`. A later step's fields can't be wrong yet. */
export function readSetup({ currency, money, incomeId, starters }: SetupValues, today: LocalDate, upTo: Step, locale?: string): SetupReading {
  const amount = optionalAmount(money, locale)
  if ('error' in amount) return { ok: false, problems: { ...NO_PROBLEMS, money: amount.error }, first: { step: 'money' } }

  const envelopes: EnvelopeDraft[] = []
  const errors = new Map<EnvelopeId, FieldErrors>()
  let first: ProblemAt | null = null
  for (const { id, seed, values } of upTo === 'money' ? [] : starters.filter((starter) => starter.picked)) {
    const read = readForm(seed.kind, id, values, { today, locale })
    if (read.ok) envelopes.push(read.draft)
    else {
      errors.set(id, read.errors)
      first ??= { step: 'envelopes', id, field: read.first }
    }
  }
  if (first) return { ok: false, problems: { starters: errors }, first }
  return { ok: true, plan: { currency, income: amount.value && { id: incomeId, amount: amount.value }, envelopes } }
}

export type Summary = { readonly words: string; readonly next: string }

/** What the last step says it will save, and what comes after it. */
export function summaryOf({ currency, income, envelopes }: SetUp, locale?: string): Summary {
  const count = envelopes.length
  const some = count === 1 ? '1 envelope' : `${count} envelopes`
  if (income) {
    const money = formatMoney(income.amount, currency, locale)
    return count > 0
      ? { words: `${money} to split across ${some}`, next: 'next, choose how much goes into each one.' }
      : { words: `${money} to budget`, next: 'next, make envelopes for it from the home screen.' }
  }
  return count > 0
    ? { words: `${some}, ready for money`, next: 'next, add your first income from the home screen.' }
    : { words: 'nothing added yet', next: "that's fine. add income and envelopes from the home screen whenever you like." }
}
