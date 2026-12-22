// Back up, restore, what the phone decided about keeping the data, and delete everything.
import { useId, useState } from 'react'
import { backupStatus } from '../backup/status.ts'
import { useBackUp } from '../backup/useBackUp.ts'
import { usePersistence } from '../backup/persist.ts'
import { PERSIST_WORDS, problemWords, SHARE_HINT, statusWords } from '../backup/words.ts'
import { parseBackup } from '../budget/backup.ts'
import { useBudget } from '../budget/useBudget.ts'
import { canShareFiles } from '../reminders/deliver.ts'
import controls from '../shell/controls.module.css'
import { useSheets } from '../shell/sheets.ts'
import styles from './Settings.module.css'

export const BACKUP_NOW_ID = 'settings-backup'

export function DataSettings() {
  const budget = useBudget()
  const { open } = useSheets()
  const backUp = useBackUp()
  const persistence = usePersistence()
  const [problem, setProblem] = useState<string | null>(null)
  const hintId = useId()
  const canShare = canShareFiles()

  const choose = async (input: HTMLInputElement) => {
    const chosen = input.files?.[0]
    // So choosing the same file again is a change too.
    input.value = ''
    if (!chosen) return
    setProblem(null)
    const reading = parseBackup(await chosen.text(), budget.today)
    if (reading.ok) open({ kind: 'restore', file: reading.file })
    else setProblem(problemWords(reading.problem))
  }

  return (
    <>
      <div className={styles.card}>
        <div className={styles.field}>
          <button
            type="button"
            id={BACKUP_NOW_ID}
            className={controls.secondary}
            aria-describedby={canShare ? hintId : undefined}
            aria-disabled={backUp.busy}
            onClick={() => void backUp.backUp()}
          >
            back up now
          </button>
          {canShare && (
            <p id={hintId} className={controls.hint}>
              {SHARE_HINT}
            </p>
          )}
          <p className={controls.hint} role="status">
            {statusWords(backupStatus(budget.snapshot))}
          </p>
          {backUp.said && <p className={controls.hint}>{backUp.said}</p>}
          {backUp.failure && (
            <p className={controls.failure} role="alert">
              {backUp.failure}
            </p>
          )}
        </div>
        <div className={styles.field}>
          <label className={styles.file}>
            restore from a backup
            <input type="file" accept=".json,application/json" className={controls.srOnly} onChange={(e) => void choose(e.currentTarget)} />
          </label>
          {problem && (
            <p className={controls.failure} role="alert">
              {problem}
            </p>
          )}
        </div>
        {persistence && (
          <div className={styles.field}>
            <p className={controls.hint}>{PERSIST_WORDS[persistence]}</p>
          </div>
        )}
      </div>
      <button type="button" className={`${styles.row} ${styles.danger}`} aria-haspopup="dialog" onClick={() => open({ kind: 'delete-everything' })}>
        delete everything
      </button>
    </>
  )
}
