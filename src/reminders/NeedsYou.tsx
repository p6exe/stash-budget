// The home screen's card of what is due: bills from their alert day, reminders that alert, and the
// way to every reminder. Only there while something alerts, or while marking one done can be undone.
import { useId } from 'react'
import { NudgeRow } from '../backup/NudgeRow.tsx'
import { useNudge } from '../backup/useNudge.ts'
import { NEEDS_YOU_ID } from '../history/rows.ts'
import { UndoLine } from '../history/UndoLine.tsx'
import { usePay } from '../overview/usePay.ts'
import { useSheets } from '../shell/sheets.ts'
import { AlertRow } from './AlertRow.tsx'
import { REMINDER_UNDO_ID, useReminderUndo } from './useReminderUndo.ts'
import styles from './Reminders.module.css'

export const ALL_REMINDERS_ID = 'all-reminders'

export function NeedsYou() {
  const pay = usePay()
  const undo = useReminderUndo()
  const { open } = useSheets()
  const headingId = useId()
  const items = pay.budget.needsYou
  // A backup due shows the card by itself, but never counts as something due.
  const nudge = useNudge()
  if (items.length === 0 && !nudge && !undo.offers && !undo.failure) return null
  return (
    <section id={NEEDS_YOU_ID} tabIndex={-1} aria-labelledby={headingId} className={styles.card}>
      <h2 id={headingId} className={styles.heading}>
        needs you
      </h2>
      {(items.length > 0 || nudge) && (
        <ul role="list" aria-labelledby={headingId} className={styles.list}>
          {items.map((item) => (
            <li key={item.kind === 'bill' ? `${item.envelope.id} ${item.month}` : `${item.reminder.id} ${item.date}`}>
              <AlertRow item={item} place="needs" pay={pay} />
            </li>
          ))}
          {nudge && (
            <li>
              <NudgeRow nudge={nudge} />
            </li>
          )}
        </ul>
      )}
      {(undo.offers ?? undo.failure) && <UndoLine undo={undo} id={REMINDER_UNDO_ID} />}
      <button type="button" id={ALL_REMINDERS_ID} className={styles.all} aria-haspopup="dialog" onClick={() => open({ kind: 'reminders' }, 'needs')}>
        all reminders
      </button>
    </section>
  )
}
