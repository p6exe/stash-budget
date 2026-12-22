// "delete everything": every table, and what this phone keeps beside them, so the next screen is a
// first launch. The confirm sheet is the only guard: nothing here can be undone.
import { store } from '../budget/store.ts'
import { chooseBadge } from '../reminders/badge.ts'
import { holdReminder } from '../reminders/useReminderUndo.ts'
import { BACKUP_SNOOZE, clearSnooze } from '../shell/snooze.ts'
import { resetAppearance } from '../theme/live.ts'
import { forgetRestore } from './restore.ts'

export async function eraseEverything(): Promise<void> {
  await store.deleteEverything()
  resetAppearance()
  clearSnooze(BACKUP_SNOOZE)
  forgetRestore()
  holdReminder(null)
  await chooseBadge(false)
}
