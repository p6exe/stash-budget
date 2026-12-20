import { useId, useState } from 'react'
import { failureMessage } from '../budget/messages.ts'
import { store } from '../budget/store.ts'
import { useBudget } from '../budget/useBudget.ts'
import { EmptyState } from '../screens/EmptyState.tsx'
import controls from '../shell/controls.module.css'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import { readRollover } from './rollover.ts'
import styles from './Settings.module.css'

export function SettingsSheet() {
  const titleId = useId()
  return (
    <SheetDialog title="settings">
      <section aria-labelledby={titleId}>
        <h3 id={titleId} className={styles.title}>
          budget
        </h3>
        <RolloverSwitch />
      </section>
      <EmptyState art="⚙️" body="for now stash follows your phone's light or dark setting. palettes, currency and backups come later." />
    </SheetDialog>
  )
}

function RolloverSwitch() {
  const budget = useBudget()
  const { on, words } = readRollover(budget)
  // Where the thumb was put, until the store says the same: a moment, or never if the save fails.
  const [wanted, setWanted] = useState<boolean | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const wordsId = useId()
  if (wanted === on) setWanted(null)

  const flip = async (to: boolean) => {
    setWanted(to)
    setFailure(null)
    try {
      await store.setRollover(to, budget.today)
    } catch (error) {
      setWanted(null)
      setFailure(failureMessage(error, budget))
    }
  }

  return (
    <div className={styles.card}>
      <label className={styles.setting}>
        <span>carry leftovers into next month</span>
        <input type="checkbox" role="switch" className={styles.switch} checked={wanted ?? on} aria-describedby={wordsId} onChange={(e) => void flip(e.target.checked)} />
      </label>
      <p id={wordsId} className={controls.hint} role="status">
        {words}
      </p>
      {failure && (
        <p className={controls.failure} role="alert">
          {failure}
        </p>
      )}
    </div>
  )
}
