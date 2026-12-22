// "back up now", wherever it is: settings, the delete sheet, home's nudge and the install card. The file
// is made from the budget already in memory, so the share sheet opens inside the tap that asked for it.
import { useState } from 'react'
import { backupFile, backupFileName, backupOf, backupText } from '../budget/backup.ts'
import type { Timestamp } from '../budget/model.ts'
import { store } from '../budget/store.ts'
import { useBudget } from '../budget/useBudget.ts'
import { shareFile } from '../reminders/deliver.ts'
import { appearanceNow } from '../theme/live.ts'
import { VERSION } from '../version.ts'
import { BACKUP_FAILED, downloadedWords } from './words.ts'

export type BackUp = {
  /** True once the file reached the share sheet's choice or the downloads. A cancelled share is false and no failure. */
  readonly backUp: () => Promise<boolean>
  readonly busy: boolean
  /** What happened, in words, for a role="status". */
  readonly said: string | null
  readonly failure: string | null
}

export function useBackUp(): BackUp {
  const budget = useBudget()
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)

  const backUp = async () => {
    if (busy) return false
    setBusy(true)
    setSaid(null)
    setFailure(null)
    try {
      const backup = backupOf(budget.snapshot, Date.now() as Timestamp)
      const name = backupFileName(backup.exportedAt)
      const file = new File([backupText(backupFile(backup, appearanceNow(), VERSION))], name, { type: 'application/json' })
      const delivered = await shareFile(file)
      if (delivered === 'cancelled') return false
      await store.markBackedUp(backup.exportedAt)
      setSaid(delivered === 'downloaded' ? downloadedWords(name) : null)
      return true
    } catch {
      setFailure(BACKUP_FAILED)
      return false
    } finally {
      setBusy(false)
    }
  }

  return { backUp, busy, said, failure }
}
