// The last row of home's needs you card while a backup is due: back up, or later for 3 days. It is never
// counted on the app's icon.
import { addDays } from '../budget/dates.ts'
import { useBudget } from '../budget/useBudget.ts'
import history from '../history/History.module.css'
import reminders from '../reminders/Reminders.module.css'
import controls from '../shell/controls.module.css'
import { BACKUP_SNOOZE, snooze } from '../shell/snooze.ts'
import { SNOOZE_DAYS, type Nudge } from './status.ts'
import { useBackUp } from './useBackUp.ts'
import { nudgeWords } from './words.ts'

export function NudgeRow({ nudge }: { nudge: Nudge }) {
  const { today } = useBudget()
  const backUp = useBackUp()
  const { title, when } = nudgeWords(nudge)
  return (
    <div className={reminders.alertBox}>
      <div className={`${reminders.alert} ${reminders.stacked}`}>
        <div className={history.row}>
          <span className={history.emoji} aria-hidden="true">
            💾
          </span>
          <span className={history.what}>
            <span className={history.name}>{title}</span>
            <span className={reminders.when}>{when}</span>
          </span>
        </div>
        <div className={reminders.chips}>
          <button type="button" className={controls.chip} aria-label={`back up: ${title}, ${when}`} aria-disabled={backUp.busy} onClick={() => void backUp.backUp()}>
            back up
          </button>
          <button type="button" className={controls.chip} aria-label="later: ask again in 3 days" onClick={() => snooze(BACKUP_SNOOZE, addDays(today, SNOOZE_DAYS))}>
            later
          </button>
        </div>
        {backUp.failure && (
          <p className={controls.failure} role="alert">
            {backUp.failure}
          </p>
        )}
      </div>
    </div>
  )
}
