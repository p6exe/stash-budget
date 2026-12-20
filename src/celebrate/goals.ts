// When a savings goal is reached, and what is said about it. Only a save made in this tab is asked
// about, so nothing celebrates on load, at midnight or for another tab, and nothing is stored.
import { createContext } from 'react'
import { deriveBudget, type Budget, type EnvelopeView, type SavingsView } from '../budget/derive.ts'
import { entryOf, type Receipt } from '../budget/model.ts'

/** The goals `saved` took from below to at or over, in screen order. Each time it crosses again counts again. */
export function goalsReached(before: Budget, saved: Pick<Receipt, 'was' | 'now'>): readonly SavingsView[] {
  const touched = new Set([...saved.was, ...saved.now].map((m) => entryOf(m.id)))
  const movements = [...before.snapshot.movements.filter((m) => !touched.has(entryOf(m.id))), ...saved.now]
  const after = deriveBudget({ ...before.snapshot, movements }, before.today)
  const wasShort = (view: EnvelopeView) => before.envelope(view.envelope.id)?.kind === 'savings' && !(before.envelope(view.envelope.id) as SavingsView).reached
  return after.groups.flatMap((group) => group.envelopes).filter((view): view is SavingsView => view.kind === 'savings' && view.reached && wasShort(view))
}

/** "emergency fund reached its $5,000.00 goal 🎉", or every name at once. */
export function reachedWords(goals: readonly SavingsView[], { format }: Pick<Budget, 'format'>): string {
  if (goals.length === 1) return `${goals[0].envelope.name} reached its ${format(goals[0].envelope.goal)} goal 🎉`
  const names = goals.map((view) => view.envelope.name)
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)} reached their goals 🎉`
}

/** Shows `words` once, with confetti unless the phone asks for less motion. */
export const CelebrateContext = createContext<((words: string) => void) | null>(null)
