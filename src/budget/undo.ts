// The one thing undo offers: the last save of the day. An add is read from the ledger, so it outlives
// a reload. An edit or a delete leaves nothing there to read, so BudgetGate holds its receipt until
// the app closes.
import { createContext } from 'react'
import { sameRows } from './change.ts'
import { localDateOf } from './dates.ts'
import type { Budget } from './derive.ts'
import { entryOf, type Receipt, type Timestamp } from './model.ts'

export type Correction = { readonly receipt: Receipt; readonly at: Timestamp }

export const CorrectionContext = createContext<{ readonly correction: Correction | null; readonly hold: (correction: Correction | null) => void } | null>(null)

/** The held correction or the newest entry, whichever was saved last, if that was today. */
export function undoableOf(budget: Budget, correction: Correction | null): Receipt | null {
  const { latest, newestAt, today } = budget
  if (correction && correction.at >= newestAt && localDateOf(new Date(correction.at)) === today && stands(budget, correction.receipt)) return correction.receipt
  return latest && { was: [], now: latest.rows, held: new Map() }
}

/** Another tab may have changed the entry again since: then there is nothing left to take back. */
function stands({ snapshot }: Budget, { was, now }: Receipt): boolean {
  const ids = new Set([...was, ...now].map((m) => entryOf(m.id)))
  return sameRows(now, snapshot.movements.filter((m) => ids.has(entryOf(m.id))))
}
