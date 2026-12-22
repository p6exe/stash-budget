// What a backup file holds and what restoring it does, before anything is replaced. One of the two
// places stash asks to confirm: the budget on this phone goes.
import { useSave } from '../budget/useSave.ts'
import controls from '../shell/controls.module.css'
import { SaveButton } from '../shell/SaveButton.tsx'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import type { SheetProps } from '../shell/sheets.ts'
import { selectTab } from '../shell/tabs.ts'
import { restoreFrom } from './restore.ts'
import { LOOK_WORDS, previewWords, RESTORE_FAILED } from './words.ts'
import styles from './Backup.module.css'

export function RestoreSheet({ sheet, back, close }: SheetProps<'restore'>) {
  const { save, phase, failure } = useSave()
  const replace = async () => {
    if (!(await save(() => restoreFrom(sheet.file)))) return
    close()
    selectTab('envelopes')
  }
  return (
    <SheetDialog
      title="restore from a backup"
      dock={
        <>
          <SaveButton phase={phase} done="restored" onClick={() => void replace()}>
            replace with backup
          </SaveButton>
          <button type="button" className={controls.secondary} onClick={() => back()}>
            cancel
          </button>
        </>
      }
    >
      <div className={styles.sheet}>
        <p className={styles.words}>{previewWords(sheet.file)}</p>
        {sheet.file.appearance && <p className={controls.hint}>{LOOK_WORDS}</p>}
        {failure && (
          <p className={controls.failure} role="alert">
            {RESTORE_FAILED}
          </p>
        )}
      </div>
    </SheetDialog>
  )
}
