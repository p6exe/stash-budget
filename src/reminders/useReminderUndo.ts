// "car insurance marked done · undo" and "car insurance deleted · undo". Neither moves money, so the
// ledger's undo can't see them: the last one is held here until the app closes, and offered while
// nothing has been saved since and the reminder still stands as it was left.
import { useState, useSyncExternalStore } from 'react'
import type { Budget } from '../budget/derive.ts'
import type { LocalDate } from '../budget/dates.ts'
import type { Reminder, ReminderId, Timestamp } from '../budget/model.ts'
import { store } from '../budget/store.ts'
import { STILL_BEAT, useSave, type SavePhase } from '../budget/useSave.ts'
import { deletedWords, doneWords } from './words.ts'

export type HeldReminder =
  | { readonly kind: 'done'; readonly id: ReminderId; readonly title: string; readonly was: LocalDate | null; readonly now: LocalDate | null; readonly at: Timestamp }
  | { readonly kind: 'deleted'; readonly row: Reminder; readonly at: Timestamp }

export const REMINDER_UNDO_ID = 'reminder-undo-line'

let held: HeldReminder | null = null
const listeners = new Set<() => void>()

export function holdReminder(next: HeldReminder | null): void {
  held = next
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const read = () => held

/** Whether `held` is still what the budget shows: nothing saved since, and the reminder as it was left. */
export function stands(held: HeldReminder, { newestAt, reminder }: Pick<Budget, 'newestAt' | 'reminder'>): boolean {
  if (newestAt > held.at) return false
  if (held.kind === 'deleted') return reminder(held.row.id) === undefined
  return reminder(held.id)?.reminder.doneThrough === held.now
}

export type ReminderUndo = {
  readonly offers: string | null
  readonly phase: SavePhase
  readonly failure: string | null
  readonly press: () => void
}

export function useReminderUndo(): ReminderUndo {
  const { budget, save, phase, failure } = useSave(STILL_BEAT)
  const current = useSyncExternalStore(subscribe, read, read)
  const [pressed, setPressed] = useState<HeldReminder | null>(null)
  const shown = phase !== 'idle' && pressed ? pressed : current && stands(current, budget) ? current : null
  const press = () => {
    if (!shown || phase !== 'idle') return
    setPressed(shown)
    void save(async () => {
      if (shown.kind === 'done') await store.setReminderDone(shown.id, shown.was)
      else await store.restoreReminder(shown.row)
      holdReminder(null)
    })
  }
  const offers = shown && (shown.kind === 'done' ? doneWords(shown.title) : deletedWords(shown.row.title))
  return { offers, phase, failure, press }
}
