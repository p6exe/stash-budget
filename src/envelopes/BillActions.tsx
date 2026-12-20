// Paying the oldest unpaid bill from its envelope's sheet, or saying last month's wasn't owed. Either
// can be taken back from the same sheet.
import { useLayoutEffect, useRef, useState } from 'react'
import type { MonthKey } from '../budget/dates.ts'
import type { FixedView } from '../budget/derive.ts'
import { store } from '../budget/store.ts'
import type { Commit } from '../budget/useCommit.ts'
import { SHEET_UNDO_ID } from '../history/rows.ts'
import controls from '../shell/controls.module.css'
import { scheduledWords, skippedWords, type PayOffer } from './bill.ts'
import { monthName } from './present.ts'
import styles from './Sheets.module.css'

const BILL_WORDS_ID = 'bill-words'
const SKIPPED_ID = 'bill-skipped'

type Props = { readonly view: FixedView; readonly offer: PayOffer | null; readonly isMain: boolean; readonly billing: Commit }

export function BillActions({ view, offer, isMain, billing: { budget, record, save, phase, failure } }: Props) {
  const { id } = view.envelope
  const { skipped } = view
  const onItsWay = scheduledWords(view, budget)
  const [pressed, setPressed] = useState<'pay' | 'skip' | 'unskip'>('pay')
  const isSaved = (action: typeof pressed) => phase === 'saved' && pressed === action

  // The pressed button goes away with what it was about, so focus moves to what says how it stands now.
  const landing = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (phase !== 'idle' || !landing.current) return
    if (failure === null) document.getElementById(landing.current)?.focus({ preventScroll: true })
    landing.current = null
  }, [phase, failure])

  const pay = ({ month }: PayOffer) => {
    if (phase !== 'idle') return
    setPressed('pay')
    landing.current = SHEET_UNDO_ID
    void record(() => store.payBill(id, month, budget.today))
  }
  const skip = (month: MonthKey, isSkipped: boolean) => {
    if (phase !== 'idle') return
    setPressed(isSkipped ? 'skip' : 'unskip')
    landing.current = isSkipped ? SKIPPED_ID : BILL_WORDS_ID
    void save(() => store.skipBill(id, month, isSkipped))
  }

  return (
    <>
      {offer && (
        <>
          <button type="button" id="envelope-pay" className={isMain ? controls.primary : controls.secondary} data-phase={pressed === 'pay' ? phase : 'idle'} aria-disabled={phase !== 'idle'} aria-describedby={BILL_WORDS_ID} onClick={() => pay(offer)}>
            {isSaved('pay') ? 'paid ✓' : offer.label}
          </button>
          <p id={BILL_WORDS_ID} tabIndex={-1} className={styles.billWords} data-short={offer.short}>
            {offer.words}
          </p>
        </>
      )}
      {onItsWay && <p className={styles.billWords}>{onItsWay}</p>}
      {offer?.late && (
        <button type="button" id="envelope-skip" className={controls.secondary} aria-disabled={phase !== 'idle'} onClick={() => skip(offer.month, true)}>
          {isSaved('skip') ? 'not owed ✓' : "it wasn't owed"}
        </button>
      )}
      {skipped && (
        <div className={styles.skipped}>
          <p id={SKIPPED_ID} tabIndex={-1} className={styles.billWords}>
            {skippedWords(skipped)}
          </p>
          <button type="button" id="envelope-unskip" className={controls.chip} aria-label={`${monthName(skipped.month)}'s bill was owed`} aria-disabled={phase !== 'idle'} onClick={() => skip(skipped.month, false)}>
            {isSaved('unskip') ? 'owed ✓' : 'it was owed'}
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
