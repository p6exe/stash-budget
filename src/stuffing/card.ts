// What the budget card says, decided once from the Budget, as present.ts does for tiles. The
// component renders this and makes no choices.
import { addMonths, monthOf } from '../budget/dates.ts'
import type { Budget, SpentSinceStuff } from '../budget/derive.ts'
import { fraction, sum, toCents } from '../budget/money.ts'
import { dateNear, monthName } from '../envelopes/present.ts'

/** Where focus lands after adding income, stuffing or undoing: the card's heading. */
export const BUDGET_CARD_ID = 'budget-card'

/**
 *   start    nothing has come in or is on its way
 *   waiting  nothing ready, but income is scheduled
 *   ready    money to stuff
 *   done     every dollar has an envelope, so the card shrinks
 *   over     below zero
 */
export type CardTone = 'start' | 'waiting' | 'ready' | 'done' | 'over'

export type Card = {
  readonly tone: CardTone
  readonly amount: string
  readonly lines: readonly string[]
  readonly canStuff: boolean
  /** Below zero, with an envelope that still has some to give back. */
  readonly canTakeBack: boolean
  /** Whether the amount has anything behind it to show. */
  readonly canOpen: boolean
  /** null until the first stuffing. */
  readonly since: Since | null
}

export type Since = {
  readonly spent: string
  readonly when: string
  /** In bar order. The words carry the meaning and `share` only draws it. Empty when all three are zero. */
  readonly parts: readonly { readonly key: keyof SpentSinceStuff['bar']; readonly amount: string; readonly share: number }[]
}

export function presentCard(budget: Budget, locale?: string): Card {
  const tone = toneOf(budget)
  const hasEnvelopes = budget.groups.some((g) => g.envelopes.length > 0)
  const canTakeBack = tone === 'over' && budget.groups.some((g) => g.envelopes.some((v) => v.balance > 0))
  return {
    tone,
    amount: budget.format(budget.ready.amount),
    lines: linesFor(tone, budget, { hasEnvelopes, canTakeBack }, locale).filter((line) => line !== null),
    canStuff: tone === 'ready' && hasEnvelopes,
    canTakeBack,
    canOpen: tone !== 'start',
    since: budget.spentSinceLastStuff && sinceOf(budget.spentSinceLastStuff, budget, locale),
  }
}

function toneOf({ ready }: Budget): CardTone {
  if (ready.amount > 0) return 'ready'
  if (ready.amount < 0) return 'over'
  if (ready.used) return 'done'
  return ready.coming ? 'waiting' : 'start'
}

/** "$800.00 comes in on dec 24". null with no income on its way. */
export function coming({ ready: { coming }, format, today }: Pick<Budget, 'ready' | 'format' | 'today'>, locale?: string): string | null {
  if (!coming) return null
  const first = dateNear(coming.next, today, locale)
  return coming.count === 1 ? `${format(coming.amount)} comes in on ${first}` : `${format(coming.amount)} is coming, the first on ${first}`
}

function linesFor(tone: CardTone, budget: Budget, { hasEnvelopes, canTakeBack }: { hasEnvelopes: boolean; canTakeBack: boolean }, locale?: string): (string | null)[] {
  const { ready, format } = budget
  const arrives = coming(budget, locale)
  const month = newMonth(budget, locale)
  const more = ready.coming && `${format(ready.coming.amount)} more ${ready.coming.count === 1 ? 'on' : 'coming, the first on'} ${dateNear(ready.coming.next, budget.today, locale)}`
  switch (tone) {
    case 'start':
      return ['add your first income, then split it across your envelopes.']
    case 'waiting':
      return [month, arrives]
    case 'ready':
      return [month, cameIn(ready, format), more, hasEnvelopes ? null : 'make an envelope below, then stuff it.']
    case 'done':
      return ['all stuffed ✓', month, arrives]
    case 'over':
      return [`you've stuffed ${format(toCents(-ready.amount))} more than came in. add income to even it out${canTakeBack ? ', or take some back from an envelope' : ''}.`, month, arrives]
  }
}

/**
 * "it's january. $1,284.00 carried over in your envelopes.", from the 1st until the first stuffing of
 * the month. Other lines say what this month did: this one says what it started with.
 */
function newMonth({ ready, thisMonth, carriedOver, spentSinceLastStuff, format }: Budget, locale?: string): string | null {
  if (spentSinceLastStuff && monthOf(spentSinceLastStuff.on) === thisMonth) return null
  const started = [
    carriedOver > 0 && `${format(carriedOver)} carried over in your envelopes.`,
    ready.sweptThisMonth > 0 && `${format(ready.sweptThisMonth)} left over from ${monthName(addMonths(thisMonth, -1), locale)} came back.`,
  ].filter(Boolean)
  return started.length > 0 ? `it's ${monthName(thisMonth, locale)}. ${started.join(' ')}` : null
}

/** null with no income this month: what is ready then came from before. */
function cameIn({ incomeThisMonth, stuffedThisMonth, returnedThisMonth }: Budget['ready'], format: Budget['format']): string | null {
  if (incomeThisMonth === 0) return null
  const stuffed = stuffedThisMonth > 0 ? `, ${format(stuffedThisMonth)} stuffed` : ''
  const back = returnedThisMonth > 0 ? `, ${format(returnedThisMonth)} came back` : ''
  return `${format(incomeThisMonth)} came in this month${stuffed}${back}`
}

function sinceOf({ on, spent, bar }: SpentSinceStuff, { format, today }: Budget, locale?: string): Since {
  const total = sum(Object.values(bar))
  return {
    spent: `${format(spent)} spent`,
    when: `since you last stuffed, ${dateNear(on, today, locale)}`,
    parts: total === 0 ? [] : (['variable', 'fixed', 'spent'] as const).map((key) => ({ key, amount: format(bar[key]), share: fraction(bar[key], total) })),
  }
}
