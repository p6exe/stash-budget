// Back up, restore, what the phone decided about keeping the data, and delete everything.
import { useId } from 'react'
import { backupStatus } from '../backup/status.ts'
import { useBackUp } from '../backup/useBackUp.ts'
import { usePersistence } from '../backup/persist.ts'
import { RestorePicker } from '../backup/RestorePicker.tsx'
import { PERSIST_WORDS, SHARE_HINT, statusWords } from '../backup/words.ts'
import { useBudget } from '../budget/useBudget.ts'
import { canShareFiles } from '../reminders/deliver.ts'
import controls from '../shell/controls.module.css'
import { useSheets } from '../shell/sheets.ts'
import styles from './Settings.module.css'

export const BACKUP_NOW_ID = 'settings-backup'
const DELETE_FROM_SETTINGS_ID = 'settings-delete'

export function DataSettings() {
  const budget = useBudget()
  const { open } = useSheets()
  const backUp = useBackUp()
  const persistence = usePersistence()
  const hintId = useId()
  const canShare = canShareFiles()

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
          <RestorePicker className={styles.file} />
        </div>
        {persistence && (
          <div className={styles.field}>
            <p className={controls.hint}>{PERSIST_WORDS[persistence]}</p>
          </div>
        )}
      </div>
      <button type="button" id={DELETE_FROM_SETTINGS_ID} className={`${styles.row} ${styles.danger}`} aria-haspopup="dialog" onClick={() => open({ kind: 'delete-everything' })}>
        delete everything
      </button>
    </>
  )
}
