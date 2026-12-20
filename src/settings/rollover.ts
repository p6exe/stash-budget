// What the rollover switch shows: where it stands from next month on, and in words what happens on
// the 1st and from when.
import { addMonths } from '../budget/dates.ts'
import type { Budget } from '../budget/derive.ts'
import { rolloverInto } from '../budget/model.ts'
import { monthName } from '../envelopes/present.ts'

export type RolloverReading = { readonly on: boolean; readonly words: string }

export function readRollover({ settings: { rollover }, thisMonth }: Pick<Budget, 'settings' | 'thisMonth'>, locale?: string): RolloverReading {
  const next = addMonths(thisMonth, 1)
  const on = rolloverInto(rollover, next)
  const isPending = on !== rolloverInto(rollover, thisMonth)
  const from = `from ${monthName(next, locale)} 1`
  if (on) return { on, words: isPending ? `${from}, what's left in an envelope stays there.` : "what's left in an envelope on the 1st stays there." }
  return { on, words: `${isPending ? from : 'on the 1st of each month'}, what's left in variable envelopes goes back to ready to stuff. bills and savings always carry over.` }
}
