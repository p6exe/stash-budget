import { EntryList } from '../history/EntryList.tsx'
import { UndoLine } from '../history/UndoLine.tsx'
import { useUndo } from '../history/useUndo.ts'
import { useBudget } from '../budget/useBudget.ts'
import controls from '../shell/controls.module.css'
import styles from '../history/History.module.css'
import { EmptyState } from './EmptyState.tsx'

/** The whole budget's transactions. Sheets open over it while it stays mounted, so closing one keeps your place. */
export function OverviewScreen() {
  const { history } = useBudget()
  const undo = useUndo({ fallback: OVERVIEW_ID })
  const { scheduled, count } = history()
  return (
    <div id={OVERVIEW_ID} tabIndex={-1} className={styles.page} data-undo={undo.shown}>
      {count + scheduled.length === 0 ? <EmptyState art="🧾" title="nothing to show yet" body="income, stuffing and spending you add show up here, newest first." /> : <EntryList first={50} />}
      {undo.shown && (
        <div className={styles.floating}>
          <UndoLine undo={undo} />
        </div>
      )}
      <p className={controls.srOnly} role="status">
        {undo.said}
      </p>
    </div>
  )
}

const OVERVIEW_ID = 'overview'
