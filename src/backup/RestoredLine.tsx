import { UndoLine } from '../history/UndoLine.tsx'
import { useRestoreUndo } from './restore.ts'
import styles from './Backup.module.css'

export const RESTORED_ID = 'restored-line'

/** Home's "restored · undo", while taking the restore back loses nothing. */
export function RestoredLine() {
  const undo = useRestoreUndo()
  if (!undo.offers && !undo.failure) return null
  return (
    <div className={styles.restored}>
      <UndoLine undo={undo} id={RESTORED_ID} />
    </div>
  )
}
