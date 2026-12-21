// One bill or reminder that is owed: what it is and when, then pay and, for a reminder, done. Tapping
// it opens the reminder's form, or the bill's envelope.
import { useId } from 'react'
import { useBudget } from '../budget/useBudget.ts'
import history from '../history/History.module.css'
import type { ListPlace } from '../history/rows.ts'
import type { Pay } from '../overview/usePay.ts'
import controls from '../shell/controls.module.css'
import { useSheets } from '../shell/sheets.ts'
import type { AlertItem } from './due.ts'
import { alertWords } from './words.ts'
import styles from './Reminders.module.css'

export function AlertRow({ item, place, pay }: { item: AlertItem; place: ListPlace; pay: Pay }) {
  const budget = useBudget()
  const { open } = useSheets()
  const shortId = useId()
  const words = alertWords(item, budget)
  const action = pay.pressedOn(item, place)
  const isSaved = (which: typeof action) => action === which && pay.phase === 'saved'
  const openIt = () =>
    item.kind === 'bill' ? open({ kind: 'envelope', id: item.envelope.id }, place) : open({ kind: 'reminder-form', start: { mode: 'edit', id: item.reminder.id } }, place)
  return (
    <div className={styles.alertBox}>
      <div className={styles.alert} data-overdue={item.overdue}>
        <button type="button" className={history.row} aria-label={words.label} aria-haspopup="dialog" onClick={openIt}>
          <span className={history.emoji} aria-hidden="true">
            {words.emoji}
          </span>
          <span className={history.what}>
            <span className={history.name}>{words.title}</span>
            <span className={styles.when}>{[words.amount, words.when].filter(Boolean).join(' · ')}</span>
          </span>
        </button>
        <div className={styles.chips}>
          {words.pay && (
            <button
              type="button"
              className={controls.chip}
              aria-label={isSaved('pay') ? undefined : words.pay}
              aria-describedby={words.short ? shortId : undefined}
              aria-disabled={pay.phase !== 'idle'}
              onClick={() => pay.press(item, place)}
            >
              {isSaved('pay') ? 'paid ✓' : 'pay'}
            </button>
          )}
          {words.done && item.kind === 'reminder' && (
            <button type="button" className={controls.chip} aria-label={isSaved('done') ? undefined : words.done} aria-disabled={pay.phase !== 'idle'} onClick={() => pay.done(item, place)}>
              {isSaved('done') ? 'done ✓' : 'done'}
            </button>
          )}
        </div>
        {words.short && (
          <p id={shortId} className={styles.short}>
            {words.short}
          </p>
        )}
        {action && pay.failure && (
          <p className={controls.failure} role="alert">
            {pay.failure}
          </p>
        )}
      </div>
    </div>
  )
}
