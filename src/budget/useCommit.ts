// useSave for money rows: the same press, beat and words, plus remembering what undo needs, and
// celebrating a savings goal the save reached. Taking a save back celebrates nothing.
import { use, useState } from 'react'
import { CelebrateContext, goalsReached, reachedWords } from '../celebrate/goals.ts'
import { undoing, type Change, type Receipt, type Timestamp } from './model.ts'
import { store } from './store.ts'
import { CorrectionContext, undoableOf } from './undo.ts'
import { useSave, type Save } from './useSave.ts'

export type Commit = Save & {
  /** Saves `change`. An edit or a delete becomes what undo offers. True as save() is. */
  readonly commit: (change: Change) => Promise<boolean>
  /** commit for a write that makes its own change, such as paying a bill. null changed nothing. */
  readonly record: (write: () => Promise<Receipt | null>) => Promise<boolean>
  /** What undo would take back. Holds still from the press until the beat is over, as `budget` does. */
  readonly undoable: Receipt | null
  /** Takes `undoable` back. There is no redo: undo then offers the save before it. */
  readonly undo: () => Promise<boolean>
}

export function useCommit(beat?: number): Commit {
  const saving = useSave(beat)
  const { budget, save, phase } = saving
  const context = use(CorrectionContext)
  const celebrate = use(CelebrateContext)
  if (!context || !celebrate) throw new Error('useCommit outside <BudgetGate> and <Celebration>')
  const { correction, hold } = context
  const [pressed, setPressed] = useState<Receipt | null>(null)
  const undoable = phase !== 'idle' && pressed ? pressed : undoableOf(budget, correction)

  const record: Commit['record'] = (write) =>
    save(async () => {
      setPressed(null)
      const receipt = await write()
      if (!receipt) return
      hold(receipt.was.length > 0 ? { receipt, at: Date.now() as Timestamp } : null)
      const reached = goalsReached(budget, receipt)
      if (reached.length > 0) celebrate(reachedWords(reached, budget))
    })
  const commit: Commit['commit'] = (change) => record(() => store.change(change, budget.today))

  const undo: Commit['undo'] = async () => {
    if (!undoable) return false
    return save(async () => {
      setPressed(undoable)
      await store.change(undoing(undoable), budget.today)
      hold(null)
    })
  }

  return { ...saving, commit, record, undoable, undo }
}
