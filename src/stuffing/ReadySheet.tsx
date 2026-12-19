// Behind the card's amount: how ready to stuff got there this month, and every entry that touched it.
import { READY } from '../budget/model.ts'
import { EntryList } from '../history/EntryList.tsx'
import { SHEET_UNDO_ID } from '../history/rows.ts'
import { UndoLine } from '../history/UndoLine.tsx'
import { useUndo } from '../history/useUndo.ts'
import controls from '../shell/controls.module.css'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import { coming } from './card.ts'
import { readySteps } from './ready.ts'
import styles from './Stuffing.module.css'

export function ReadySheet() {
  const undo = useUndo({ pot: READY })
  const { budget } = undo
  const { ready, format } = budget
  return (
    <SheetDialog title="ready to stuff" dock={undo.shown && <UndoLine undo={undo} id={SHEET_UNDO_ID} />}>
      <dl className={styles.steps}>
        {readySteps(budget).map(({ words, amount }) => (
          <div key={words}>
            <dt>{words}</dt>
            <dd>{format(amount)}</dd>
          </div>
        ))}
        <div className={styles.total} data-over={ready.amount < 0}>
          <dt>ready to stuff</dt>
          <dd>{format(ready.amount)}</dd>
        </div>
      </dl>
      {ready.coming && <p className={styles.coming}>{coming(budget)}. it isn't counted yet.</p>}
      <div className={styles.entries}>
        <EntryList pot={READY} first={20} />
      </div>
      <p className={controls.srOnly} role="status">
        {undo.said}
      </p>
    </SheetDialog>
  )
}
