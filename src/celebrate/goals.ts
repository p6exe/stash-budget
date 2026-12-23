// When a savings goal is reached or a month is fully stuffed, and what is said about it. Only a save
// made in this tab is asked about, so nothing celebrates on load, at midnight or for another tab, and
// nothing is stored.
import { createContext } from 'react'
import { deriveBudget, type Budget, type EnvelopeView, type SavingsView } from '../budget/derive.ts'
import { entryOf, type Receipt } from '../budget/model.ts'
import { monthName } from '../envelopes/present.ts'

type Saved = Pick<Receipt, 'was' | 'now'>

function budgetAfter(before: Budget, saved: Saved): Budget {
  const touched = new Set([...saved.was, ...saved.now].map((m) => entryOf(m.id)))
  const movements = [...before.snapshot.movements.filter((m) => !touched.has(entryOf(m.id))), ...saved.now]
  return deriveBudget({ ...before.snapshot, movements }, before.today)
}

/** The goals `saved` took from below to at or over, in screen order. Each time it crosses again counts again. */
export function goalsReached(before: Budget, saved: Saved): readonly SavingsView[] {
  const after = budgetAfter(before, saved)
  const wasShort = (view: EnvelopeView) => before.envelope(view.envelope.id)?.kind === 'savings' && !(before.envelope(view.envelope.id) as SavingsView).reached
  return after.groups.flatMap((group) => group.envelopes).filter((view): view is SavingsView => view.kind === 'savings' && view.reached && wasShort(view))
}

/** Something the envelope is meant to get this month: a target, a bill, or a goal's share. */
function asksThisMonth(view: EnvelopeView): boolean {
  switch (view.kind) {
    case 'variable':
      return view.envelope.monthlyTarget !== null
    case 'fixed':
      return true
    case 'savings':
      return view.perMonth > 0
  }
}

function isFullyStuffed({ groups }: Budget): boolean {
  const views = groups.flatMap((group) => group.envelopes)
  return views.some(asksThisMonth) && views.every((view) => !view.needed)
}

/**
 * Whether `saved` gave the last envelope what it still needed this month. Spending can't do it: what
 * an envelope needs is less what was put in, and a bill's payment takes as much out as it pays off.
 */
export function monthStuffed(before: Budget, saved: Saved): boolean {
  return !isFullyStuffed(before) && isFullyStuffed(budgetAfter(before, saved))
}

/** One celebration for the save, naming the goals and the month together. null when there is nothing to celebrate. */
export function celebrationFor(before: Budget, saved: Saved, locale?: string): string | null {
  const goals = goalsReached(before, saved)
  const month = monthStuffed(before, saved) && `every envelope is stuffed for ${monthName(before.thisMonth, locale)}`
  const words = [goals.length > 0 && reachedWords(goals, before), month].filter(Boolean)
  return words.length > 0 ? `${words.join(', and ')} 🎉` : null
}

/** "emergency fund reached its $5,000.00 goal", or every name at once. */
export function reachedWords(goals: readonly SavingsView[], { format }: Pick<Budget, 'format'>): string {
  if (goals.length === 1) return `${goals[0].envelope.name} reached its ${format(goals[0].envelope.goal)} goal`
  const names = goals.map((view) => view.envelope.name)
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)} reached their goals`
}

/** Shows `words` once, with confetti unless the phone asks for less motion. */
export const CelebrateContext = createContext<((words: string) => void) | null>(null)
