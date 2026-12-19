import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useToday } from './dates.ts'
import { deriveBudget } from './derive.ts'
import { store, type BudgetLoad } from './store.ts'
import { CorrectionContext, type Correction } from './undo.ts'
import { BudgetContext } from './useBudget.ts'

/**
 * Opens the database and keeps one Budget for today. Renders nothing for the frame or two
 * before the first read, so below it the budget is never "loading"; renders `failed` if the
 * database cannot be opened.
 */
export function BudgetGate({ children, failed }: { children: ReactNode; failed: ReactNode }) {
  const [load, setLoad] = useState<BudgetLoad>({ status: 'opening' })
  useEffect(() => store.watch(setLoad), [])
  const today = useToday()
  const [correction, hold] = useState<Correction | null>(null)
  const undo = useMemo(() => ({ correction, hold }), [correction])
  const budget = useMemo(() => (load.status === 'ready' ? deriveBudget(load.snapshot, today) : null), [load, today])

  useEffect(() => {
    if (load.status === 'failed') console.error('stash could not open its database', load.error)
  }, [load])

  if (load.status === 'failed') return failed
  return (
    budget && (
      <BudgetContext value={budget}>
        <CorrectionContext value={undo}>{children}</CorrectionContext>
      </BudgetContext>
    )
  )
}
