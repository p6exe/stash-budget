// Paying a bill from a list. Every list on the page shares one of these, so one press is one payment
// wherever it lands, and nothing on the page moves under the second half of a double tap.
import { useLayoutEffect, useRef, useState } from 'react'
import type { BillItem, Budget } from '../budget/derive.ts'
import { store } from '../budget/store.ts'
import { useCommit } from '../budget/useCommit.ts'
import { STILL_BEAT, type SavePhase } from '../budget/useSave.ts'
import { UNDO_ID, type ListPlace } from '../history/rows.ts'

export type Pay = {
  /** Holds still from the press until the beat is over. */
  readonly budget: Budget
  readonly phase: SavePhase
  readonly failure: string | null
  /** Whether `phase` and `failure` are about this bill, pressed in this list. */
  readonly isPressed: (bill: BillItem, place: ListPlace) => boolean
  readonly press: (bill: BillItem, place: ListPlace) => void
}

const keyOf = ({ envelope, month }: BillItem, place: ListPlace) => `${place} ${envelope.id} ${month}`

export function usePay(): Pay {
  const { budget, record, phase, failure } = useCommit(STILL_BEAT)
  const [pressed, setPressed] = useState<string | null>(null)

  // The paid bill's row goes away, so focus moves to what was done and the way back.
  const isLanding = useRef(false)
  useLayoutEffect(() => {
    if (phase !== 'idle' || !isLanding.current) return
    isLanding.current = false
    if (failure === null) document.getElementById(UNDO_ID)?.focus({ preventScroll: true })
  }, [phase, failure])

  return {
    budget,
    phase,
    failure,
    isPressed: (bill, place) => pressed === keyOf(bill, place),
    press: (bill, place) => {
      if (phase !== 'idle') return
      setPressed(keyOf(bill, place))
      isLanding.current = true
      void record(() => store.payBill(bill.envelope.id, bill.month, budget.today))
    },
  }
}
