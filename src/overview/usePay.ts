// Paying a bill or a reminder from a list, or marking a reminder done. Every list on the page shares
// one of these, so one press is one payment wherever it lands, and nothing on the page moves under the
// second half of a double tap.
import { useLayoutEffect, useRef, useState } from 'react'
import type { Budget } from '../budget/derive.ts'
import { store } from '../budget/store.ts'
import type { Timestamp } from '../budget/model.ts'
import { useCommit } from '../budget/useCommit.ts'
import { STILL_BEAT, type SavePhase } from '../budget/useSave.ts'
import { UNDO_ID, type ListPlace } from '../history/rows.ts'
import type { AlertItem, ReminderItem } from '../reminders/due.ts'
import { holdReminder, REMINDER_UNDO_ID } from '../reminders/useReminderUndo.ts'

export type PayAction = 'pay' | 'done'

export type Pay = {
  /** Holds still from the press until the beat is over. */
  readonly budget: Budget
  readonly phase: SavePhase
  readonly failure: string | null
  /** Which of its buttons, if `phase` and `failure` are about this item pressed in this list. */
  readonly pressedOn: (item: AlertItem, place: ListPlace) => PayAction | null
  readonly press: (item: AlertItem, place: ListPlace) => void
  readonly done: (item: ReminderItem, place: ListPlace) => void
}

const keyOf = (item: AlertItem, place: ListPlace) => (item.kind === 'bill' ? `${place} ${item.envelope.id} ${item.month}` : `${place} ${item.reminder.id} ${item.date}`)

export function usePay(): Pay {
  const { budget, record, save, phase, failure } = useCommit(STILL_BEAT)
  const [pressed, setPressed] = useState<{ readonly key: string; readonly action: PayAction } | null>(null)

  // The row goes away, so focus moves to what was done and the way back.
  const landing = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (phase !== 'idle' || !landing.current) return
    if (failure === null) document.getElementById(landing.current)?.focus({ preventScroll: true })
    landing.current = null
  }, [phase, failure])

  const start = (item: AlertItem, place: ListPlace, action: PayAction) => {
    if (phase !== 'idle') return false
    setPressed({ key: keyOf(item, place), action })
    landing.current = action === 'pay' ? UNDO_ID : REMINDER_UNDO_ID
    return true
  }

  return {
    budget,
    phase,
    failure,
    pressedOn: (item, place) => (pressed?.key === keyOf(item, place) ? pressed.action : null),
    press: (item, place) => {
      if (!start(item, place, 'pay')) return
      void record(() => (item.kind === 'bill' ? store.payBill(item.envelope.id, item.month, budget.today) : store.payReminder(item.reminder.id, item.date, budget.today)))
    },
    done: (item, place) => {
      if (!start(item, place, 'done')) return
      const { id, title } = item.reminder
      void save(async () => {
        const { was, now } = await store.markReminderDone(id, item.date)
        holdReminder({ kind: 'done', id, title, was, now, at: Date.now() as Timestamp })
      })
    },
  }
}
