// Replacing everything with a backup file, and taking that back. What was there is kept in memory
// from just before, so "restored · undo" lasts until the app closes, and only while nothing has been
// saved since: undoing then would throw that save away.
import { useSyncExternalStore } from 'react'
import type { Backup, BackupFile } from '../budget/backup.ts'
import type { BackupMarks, Timestamp } from '../budget/model.ts'
import { store } from '../budget/store.ts'
import { useBudget } from '../budget/useBudget.ts'
import { STILL_BEAT, useSave, type SavePhase } from '../budget/useSave.ts'
import { holdReminder } from '../reminders/useReminderUndo.ts'
import type { Appearance } from '../theme/appearance.ts'
import { appearanceNow, setAppearance } from '../theme/live.ts'
import { RESTORED } from './words.ts'

type Held = { readonly backup: Backup; readonly marks: BackupMarks; readonly look: Appearance; readonly at: Timestamp }

let held: Held | null = null
const listeners = new Set<() => void>()

/** Forget what a restore replaced: deleting everything has no undo. */
export function forgetRestore(): void {
  held = null
  for (const listener of listeners) listener()
}

/** `file` replaces the budget, and its look the phone's when it has one. The file counts as this phone's last backup. */
export async function restoreFrom(file: BackupFile): Promise<void> {
  const before = await store.dump()
  const look = appearanceNow()
  await store.restoreBackup(file, { lastBackupAt: file.exportedAt })
  if (file.appearance) setAppearance(file.appearance)
  // A reminder's undo would put a row from the old budget into this one.
  holdReminder(null)
  held = { ...before, look, at: Date.now() as Timestamp }
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const read = () => held

export type RestoreUndo = {
  readonly offers: string | null
  readonly phase: SavePhase
  readonly failure: string | null
  readonly press: () => void
}

export function useRestoreUndo(): RestoreUndo {
  const budget = useBudget()
  const { save, phase, failure } = useSave(STILL_BEAT)
  const current = useSyncExternalStore(subscribe, read, read)
  const stands = current !== null && (budget.snapshot.marks?.changedAt ?? 0) <= current.at
  const press = () => {
    if (!current || phase !== 'idle') return
    void save(async () => {
      await store.restoreBackup(current.backup, current.marks)
      setAppearance(current.look)
      forgetRestore()
    })
  }
  return { offers: stands || phase !== 'idle' ? RESTORED : null, phase, failure, press }
}
