import type { Budget } from '../budget/derive.ts'
import { firstDayOf } from '../budget/dates.ts'
import { toCents, type Cents } from '../budget/money.ts'
import { shortDate } from '../envelopes/present.ts'

export type ReadyStep = { readonly words: string; readonly amount: Cents }

/** How ready to stuff got to its amount this month. The steps always add up to it, and those at zero are left out. */
export function readySteps({ ready, thisMonth }: Pick<Budget, 'ready' | 'thisMonth'>, locale?: string): readonly ReadyStep[] {
  return [
    { words: `ready on ${shortDate(firstDayOf(thisMonth), locale)}`, amount: ready.carriedIn },
    { words: 'came in', amount: ready.incomeThisMonth },
    { words: 'put in envelopes', amount: toCents(-ready.stuffedThisMonth) },
    { words: 'came back from envelopes', amount: ready.returnedThisMonth },
  ].filter((step) => step.amount !== 0)
}
