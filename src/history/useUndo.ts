import { useLayoutEffect, useRef, useState } from 'react'
import type { Budget } from '../budget/derive.ts'
import { flowOf, type Pot } from '../budget/model.ts'
import { useCommit } from '../budget/useCommit.ts'
import { STILL_BEAT, type SavePhase } from '../budget/useSave.ts'
import { receiptWords, undoneWords } from './words.ts'

export type Undo = {
  /** Holds still with the line, for a place that shows more than the line. */
  readonly budget: Budget
  readonly phase: SavePhase
  /** What the last save did: "spent $42.10 from groceries". null with nothing to take back. */
  readonly offers: string | null
  readonly failure: string | null
  /** Whether there is anything to show: an offer, or why the last press failed. */
  readonly shown: boolean
  /** For a role="status" that stays when the line goes. */
  readonly said: string
  readonly press: () => void
}

/** `pot`: only offer a save that touches it. `fallback`: the id focus goes to when the line takes its button away. */
export function useUndo({ pot, fallback }: { pot?: Pot; fallback?: string } = {}): Undo {
  const { budget, phase, failure, undoable, undo } = useCommit(STILL_BEAT)
  const [said, setSaid] = useState('')
  const touching = undoable && (!pot || [...undoable.was, ...undoable.now].some((m) => Object.values(flowOf(m)).includes(pot)))

  const pressed = useRef(false)
  useLayoutEffect(() => {
    if (phase !== 'idle' || !pressed.current) return
    pressed.current = false
    const target = fallback ? document.getElementById(fallback) : document.querySelector<HTMLElement>('dialog[open]')
    if (document.activeElement === document.body) target?.focus({ preventScroll: true })
  }, [phase, fallback])

  const press = async () => {
    pressed.current = true
    setSaid('')
    if ((await undo()) && undoable) setSaid(undoneWords(undoable, budget))
  }

  const offers = touching ? receiptWords(undoable, budget) : null
  return { budget, phase, failure, said, offers, shown: offers !== null || failure !== null, press: () => void press() }
}
