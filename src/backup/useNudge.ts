import { useBudget } from '../budget/useBudget.ts'
import { BACKUP_SNOOZE, useSnoozedUntil } from '../shell/snooze.ts'
import { backupNudge, type Nudge } from './status.ts'

/** Whether home asks for a backup today. */
export function useNudge(): Nudge | null {
  const { snapshot, today } = useBudget()
  return backupNudge(snapshot, today, useSnoozedUntil(BACKUP_SNOOZE))
}
