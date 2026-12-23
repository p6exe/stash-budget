// Home's "add stash to your home screen": in an iPhone's Safari, the steps and what installing means
// for the data in this tab; where the browser offers its own install, that button. Nowhere else.
import { useId } from 'react'
import { useBackUp } from '../backup/useBackUp.ts'
import { addDays } from '../budget/dates.ts'
import { hasData } from '../budget/derive.ts'
import { useBudget } from '../budget/useBudget.ts'
import controls from '../shell/controls.module.css'
import { INSTALL_SNOOZE, snooze, useSnoozedUntil } from '../shell/snooze.ts'
import { currentPlace, useInstallPrompt } from './install.ts'
import { InstallSteps } from './InstallSteps.tsx'
import { BACK_UP_FIRST, INSTALL_TITLE, OWN_DATA } from './words.ts'
import styles from './Install.module.css'

/** How long "not now" hides the card. */
const NOT_NOW_DAYS = 14

export function InstallCard() {
  const budget = useBudget()
  const install = useInstallPrompt()
  const until = useSnoozedUntil(INSTALL_SNOOZE)
  const backUp = useBackUp()
  const headingId = useId()
  const place = currentPlace()
  const isSafari = place === 'ios-safari'
  if ((until !== null && budget.today < until) || !(isSafari || (place === 'other' && install))) return null
  return (
    <section aria-labelledby={headingId} className={styles.card}>
      <h2 id={headingId} className={styles.title}>
        {INSTALL_TITLE}
      </h2>
      {isSafari ? (
        <>
          <InstallSteps />
          <p className={styles.note}>{OWN_DATA}</p>
          {hasData(budget.snapshot) && (
            <div className={styles.backUp}>
              <p className={styles.note}>{BACK_UP_FIRST}</p>
              <button type="button" className={controls.chip} aria-disabled={backUp.busy} onClick={() => void backUp.backUp()}>
                back up
              </button>
            </div>
          )}
          {backUp.said && <p className={styles.note}>{backUp.said}</p>}
          {backUp.failure && (
            <p className={controls.failure} role="alert">
              {backUp.failure}
            </p>
          )}
        </>
      ) : (
        install && (
          <button type="button" className={controls.primary} onClick={() => void install()}>
            install
          </button>
        )
      )}
      <div className={styles.chips}>
        <button type="button" className={controls.chip} aria-label="not now: hide this for 14 days" onClick={() => snooze(INSTALL_SNOOZE, addDays(budget.today, NOT_NOW_DAYS))}>
          not now
        </button>
      </div>
    </section>
  )
}
