// "spent $42.10 from groceries [undo]": the card's last line, the pill over the tab bar on overview
// and the dock of a sheet about one pot.
import controls from '../shell/controls.module.css'
import type { Undo } from './useUndo.ts'
import styles from './History.module.css'

/** Where focus goes after a delete: the line that says what is gone and offers it back. */
export const UNDO_ID = 'undo-line'

export function UndoLine({ undo: { offers, phase, failure, press } }: { undo: Undo }) {
  return (
    <>
      {offers && (
        <div className={styles.undo}>
          <span id={UNDO_ID} tabIndex={-1} className={styles.did}>
            {offers}
          </span>
          <button type="button" className={controls.chip} aria-label={phase === 'saved' ? undefined : `undo: ${offers}`} aria-disabled={phase !== 'idle'} onClick={press}>
            {phase === 'saved' ? 'undone ✓' : 'undo'}
          </button>
        </div>
      )}
      {failure && (
        <p className={controls.failure} role="alert">
          {failure}
        </p>
      )}
    </>
  )
}
