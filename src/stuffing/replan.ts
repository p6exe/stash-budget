// Editing a stuffing is planning it again: the stuff sheet runs on the budget as if the stuffing
// had not happened, with its amounts already typed in.
import { deriveBudget, type Budget } from '../budget/derive.ts'
import type { Entry } from '../budget/entries.ts'
import { stuffDrafts, type Change, type EnvelopeId, type Stuff } from '../budget/model.ts'
import { sum, type Amount, type Cents } from '../budget/money.ts'
import type { Draft } from './plan.ts'

export type Stuffing = Extract<Entry, { kind: 'stuffing' }>

export type Replan = {
  /** The budget without the rows that can change: what planStuffing plans against. */
  readonly base: Budget
  /** Rows of envelopes archived since. They stay as they are. */
  readonly locked: readonly Stuff[]
  /** What the rows that can change took from ready to stuff. No more than this is always allowed. */
  readonly already: Cents
}

export function replan(budget: Budget, { rows }: Stuffing): Replan {
  const locked = rows.filter((m) => budget.envelope(m.to)?.envelope.archived)
  const open = new Map(rows.filter((m) => !locked.includes(m)).map((m) => [m.id, m]))
  const { snapshot, today } = budget
  const base = deriveBudget({ ...snapshot, movements: snapshot.movements.filter((m) => !open.has(m.id)) }, today)
  return { base, locked, already: sum(Array.from(open.values(), (m) => m.amount)) }
}

/** Every row as if you had typed it. The plan leaves out the archived ones until they are back. */
export function draftFrom({ rows }: Stuffing): Draft {
  return new Map(rows.map((m) => [m.to, { amount: m.amount, by: 'you' }]))
}

/** Same entry, same day. An envelope left at zero drops out of it. */
export function replanned(entry: Stuffing, locked: readonly Stuff[], amounts: ReadonlyMap<EnvelopeId, Amount>): Change {
  return { was: entry.rows, now: [...locked, ...stuffDrafts(entry.id, amounts, entry.date)] }
}
