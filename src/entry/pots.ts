// The picker's list. Pure.
import type { Budget, EnvelopeView } from '../budget/derive.ts'
import { flowOf, isBillPayment, isEnvelopeId, isStuffing, READY, type EnvelopeId, type Pot } from '../budget/model.ts'
import { toCents } from '../budget/money.ts'
import { KIND_COPY } from '../envelopes/kinds.ts'
import { READY_EMOJI } from '../history/words.ts'
import type { FormKind, Side } from './form.ts'

export type PotRow = {
  readonly pot: Pot
  readonly emoji: string
  readonly name: string
  /** "$100.00", "overspent by $12.00", "nothing to move". */
  readonly words: string
  readonly short: boolean
  readonly chosen: boolean
  /** Nothing to move out of it. The row stays in its place and says so. */
  readonly blocked: boolean
}
export type PotSection = { readonly title: string; readonly rows: readonly PotRow[] }

/** Fewer envelopes than this all fit on the screen, so a shortcut would only repeat them. */
const LATELY_FROM = 9
const LATELY = 4

/**
 * Ready to stuff first (moves only), then "lately" (the last ones used on this side, with many
 * envelopes), then the groups as on the home screen. Archived envelopes are never in it.
 */
export function potSections(budget: Budget, kind: FormKind, side: Side, chosen: Pot | null): readonly PotSection[] {
  const row = (pot: Pot, emoji: string, name: string): PotRow => {
    const balance = budget.balance(pot)
    const amount = budget.format(toCents(Math.abs(balance)))
    const blocked = kind === 'move' && side === 'from' && balance <= 0
    const words = blocked ? 'nothing to move' : balance >= 0 ? amount : pot === READY ? `${amount} short` : `overspent by ${amount}`
    return { pot, emoji, name, words, short: balance < 0 && !blocked, chosen: pot === chosen, blocked }
  }
  const ofView = ({ envelope }: EnvelopeView) => row(envelope.id, envelope.emoji, envelope.name)
  const views = budget.groups.flatMap((g) => g.envelopes)
  const lately = views.length < LATELY_FROM ? [] : lastUsed(budget, side).map((id) => ofView(budget.envelope(id)!))
  return [
    ...(kind === 'move' ? [{ title: 'ready to stuff', rows: [row(READY, READY_EMOJI, 'ready to stuff')] }] : []),
    { title: 'lately', rows: lately },
    ...budget.groups.map((g) => ({ title: KIND_COPY[g.kind].group, rows: g.envelopes.map(ofView) })),
  ].filter((section) => section.rows.length > 0)
}

/** Envelopes money last went out of or into by hand, the latest save first. A stuffing names them all, so it says nothing. */
function lastUsed({ snapshot, envelope }: Budget, side: Side): readonly EnvelopeId[] {
  const found = new Set<EnvelopeId>()
  for (const m of snapshot.movements.toSorted((a, b) => b.recordedAt - a.recordedAt)) {
    if (found.size === LATELY) break
    const account = flowOf(m)[side]
    if (isEnvelopeId(account) && !isStuffing(m) && !isBillPayment(m.id) && envelope(account)?.envelope.archived === false) found.add(account)
  }
  return [...found]
}
