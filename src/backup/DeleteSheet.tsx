// "delete everything", the other place stash asks to confirm. It offers a backup first, and there is
// no undo after.
import { useSave } from '../budget/useSave.ts'
import { useBudget } from '../budget/useBudget.ts'
import controls from '../shell/controls.module.css'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import type { SheetProps } from '../shell/sheets.ts'
import { selectTab } from '../shell/tabs.ts'
import { eraseEverything } from './erase.ts'
import { backupStatus } from './status.ts'
import { useBackUp } from './useBackUp.ts'
import { DELETE_FAILED, DELETE_WORDS, statusWords } from './words.ts'
import styles from './Backup.module.css'

export function DeleteSheet({ close }: SheetProps<'delete-everything'>) {
  const budget = useBudget()
  const backUp = useBackUp()
  const { save, phase, failure } = useSave()
  const erase = async () => {
    if (!(await save(eraseEverything))) return
    close()
    selectTab('envelopes')
  }
  return (
    <SheetDialog title="delete everything">
      <div className={styles.sheet}>
        <p className={styles.words}>{DELETE_WORDS}</p>
        <button type="button" className={controls.secondary} aria-disabled={backUp.busy} onClick={() => void backUp.backUp()}>
          back up first
        </button>
        <p className={controls.hint} role="status">
          {backUp.said ?? statusWords(backupStatus(budget.snapshot))}
        </p>
        {backUp.failure && (
          <p className={controls.failure} role="alert">
            {backUp.failure}
          </p>
        )}
        <button type="button" className={controls.danger} data-phase={phase} aria-disabled={phase !== 'idle'} onClick={() => void erase()}>
          {phase === 'saved' ? 'deleted ✓' : 'delete everything'}
        </button>
        {failure && (
          <p className={controls.failure} role="alert">
            {DELETE_FAILED}
          </p>
        )}
      </div>
    </SheetDialog>
  )
}
