// What the budget card says, decided once from the Budget, as present.ts does for tiles. The
// component renders this and makes no choices.
import type { Budget, LatestEntry, SpentSinceStuff } from '../budget/derive.ts'
import { fraction, sum, toCents } from '../budget/money.ts'
import { shortDate } from '../envelopes/present.ts'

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
  return {
    tone,
    amount: budget.format(budget.ready.amount),
    lines: linesFor(tone, budget, hasEnvelopes, locale).filter((line) => line !== null),
    canStuff: tone === 'ready' && hasEnvelopes,
    since: budget.spentSinceLastStuff && sinceOf(budget.spentSinceLastStuff, budget, locale),
  }
}

function toneOf({ ready, spentSinceLastStuff }: Budget): CardTone {
  if (ready.amount > 0) return 'ready'
  if (ready.amount < 0) return 'over'
  if (spentSinceLastStuff) return 'done'
  return ready.coming ? 'waiting' : 'start'
}

function linesFor(tone: CardTone, { ready, format }: Budget, hasEnvelopes: boolean, locale?: string): (string | null)[] {
  const { coming } = ready
  const first = coming && shortDate(coming.next, locale)
  const arrives = coming && (coming.count === 1 ? `${format(coming.amount)} comes in on ${first}` : `${format(coming.amount)} is coming, the first on ${first}`)
  switch (tone) {
    case 'start':
      return ['add your first income, then split it across your envelopes.']
    case 'waiting':
      return [arrives]
    case 'ready':
      return [cameIn(ready, format), coming && (coming.count === 1 ? `${format(coming.amount)} more on ${first}` : `${format(coming.amount)} more coming, the first on ${first}`), hasEnvelopes ? null : 'make an envelope below, then stuff it.']
    case 'done':
      return ['all stuffed ✓', arrives]
    case 'over':
      return [`you've stuffed ${format(toCents(-ready.amount))} more than came in. add income to even it out.`, arrives]
  }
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
    when: `since you last stuffed, ${shortDate(on, locale, { year: on.slice(0, 4) !== today.slice(0, 4) })}`,
    parts: total === 0 ? [] : (['variable', 'fixed', 'spent'] as const).map((key) => ({ key, amount: format(bar[key]), share: fraction(bar[key], total) })),
  }
}

type Context = Pick<Budget, 'format' | 'today' | 'envelope'>

/** "added $2,000.00", "scheduled $800.00 for dec 24", "put $2,000.00 into 6 envelopes". */
export function latestWords(latest: LatestEntry, { format, today, envelope }: Context, locale?: string): string {
  const amount = format(latest.amount)
  if (latest.kind === 'stuffing') return `put ${amount} into ${latest.into.length === 1 ? envelope(latest.into[0])!.envelope.name : `${latest.into.length} envelopes`}`
  if (latest.date === today) return `added ${amount}`
  return latest.date > today ? `scheduled ${amount} for ${shortDate(latest.date, locale)}` : `added ${amount}, dated ${shortDate(latest.date, locale)}`
}

export function undoneWords(latest: LatestEntry, { format, today }: Context): string {
  const amount = format(latest.amount)
  if (latest.kind === 'stuffing') return `undone. ${amount} is ready to stuff again`
  return latest.date > today ? `undone. ${amount} is no longer scheduled` : `undone. ${amount} is taken back out of ready to stuff`
}
