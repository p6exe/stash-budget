// One save button's life: idle, saving, saved, or back to idle with words about what went wrong.
import { useEffect, useRef, useState } from 'react'
import type { Budget } from './derive.ts'
import { failureMessage } from './messages.ts'
import { useBudget } from './useBudget.ts'

export type SavePhase = 'idle' | 'saving' | 'saved'

/**
 * How long "saved" shows before save() resolves. A sheet stays on top for it, so the second half
 * of a double tap lands on the button that was pressed and never on the + or archive behind it.
 */
export const SAVED_BEAT = 400

/**
 * The beat for a save that stays where it is and puts something else under the same finger: the undo
 * before it, or the next month's bill. Long enough that a slow double tap doesn't press that too.
 */
export const STILL_BEAT = 700

export type Save = {
  /**
   * The budget to show. It holds still from the press until the beat is over, so a sheet never
   * shows its own amounts taken off twice, and nothing moves under a double tap.
   */
  readonly budget: Budget
  readonly phase: SavePhase
  /** The last failure in words, until the next try. Render it with role="alert". */
  readonly failure: string | null
  /** Runs `work` unless one is running. True once it is saved, the beat is over and the component is still there. */
  readonly save: (work: () => Promise<unknown>) => Promise<boolean>
}

export function useSave(beat = SAVED_BEAT): Save {
  const live = useBudget()
  const [held, setHeld] = useState<Budget | null>(null)
  const [phase, setPhase] = useState<SavePhase>('idle')
  const [failure, setFailure] = useState<string | null>(null)
  const busy = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const save: Save['save'] = async (work) => {
    if (busy.current) return false
    busy.current = true
    setHeld(live)
    setPhase('saving')
    setFailure(null)
    let saved = false
    try {
      await work()
      saved = true
      setPhase('saved')
      await new Promise((resolve) => setTimeout(resolve, beat))
    } catch (error) {
      setFailure(failureMessage(error, live))
    }
    busy.current = false
    setPhase('idle')
    setHeld(null)
    return saved && mounted.current
  }

  return { budget: held ?? live, phase, failure, save }
}
