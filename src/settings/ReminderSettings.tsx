// When bills alert, the count on the app's icon, and the way to every reminder.
import { useId } from 'react'
import { LEAD_DAYS, parseClockTime } from '../budget/model.ts'
import { store } from '../budget/store.ts'
import { useBudget } from '../budget/useBudget.ts'
import { chooseBadge, useBadgeState } from '../reminders/badge.ts'
import { Choices } from '../reminders/ReminderFormSheet.tsx'
import { BADGE_WORDS, LEAD_LABELS } from '../reminders/words.ts'
import controls from '../shell/controls.module.css'
import { useSheets } from '../shell/sheets.ts'
import styles from './Settings.module.css'
import { useSettingSave } from './useSettingSave.ts'

export const REMINDERS_FROM_SETTINGS_ID = 'settings-reminders'

export function ReminderSettings() {
  const { open } = useSheets()
  return (
    <>
      <div className={styles.card}>
        <AlertTime />
        <AlertLead />
        <BadgeSwitch />
      </div>
      <button type="button" id={REMINDERS_FROM_SETTINGS_ID} className={styles.row} aria-haspopup="dialog" onClick={() => open({ kind: 'reminders' })}>
        all reminders
      </button>
    </>
  )
}

function AlertTime() {
  const { settings } = useBudget()
  const { shown, failure, change } = useSettingSave(settings.reminderTime, store.setReminderTime)
  return (
    <div className={styles.field}>
      <label className={styles.labelled}>
        <span className={styles.label}>alert time for bills</span>
        <input
          type="time"
          className={controls.input}
          value={shown}
          onChange={(e) => {
            const time = parseClockTime(e.target.value)
            if (time) void change(time)
          }}
        />
      </label>
      <Failure failure={failure} />
    </div>
  )
}

function AlertLead() {
  const { settings } = useBudget()
  const { shown, failure, change } = useSettingSave(settings.reminderLead, store.setReminderLead)
  return (
    <div className={styles.field}>
      <Choices label="alert for bills" name="reminder-lead" options={LEAD_DAYS} value={shown} words={(lead) => LEAD_LABELS[lead]} onChange={(lead) => void change(lead)} />
      <Failure failure={failure} />
    </div>
  )
}

function BadgeSwitch() {
  const state = useBadgeState()
  const wordsId = useId()
  return (
    <div className={styles.field}>
      <label className={styles.setting}>
        <span>app icon count</span>
        <input
          type="checkbox"
          role="switch"
          className={styles.switch}
          checked={state === 'on'}
          disabled={state === 'unsupported'}
          aria-describedby={wordsId}
          onChange={(e) => void chooseBadge(e.target.checked)}
        />
      </label>
      <p id={wordsId} className={controls.hint} role="status">
        {BADGE_WORDS[state]}
      </p>
    </div>
  )
}

function Failure({ failure }: { failure: string | null }) {
  return (
    failure && (
      <p className={controls.failure} role="alert">
        {failure}
      </p>
    )
  )
}
