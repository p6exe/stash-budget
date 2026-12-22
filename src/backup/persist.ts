// What the phone decided about keeping stash's data when space runs low. The store asks for it after
// the first write, so this asks again whenever the budget changes.
import { useEffect, useState } from 'react'
import { useBudget } from '../budget/useBudget.ts'

/** null: the phone can't say. */
export type Persistence = 'persisted' | 'not' | null

export function usePersistence(): Persistence {
  const { newestAt, snapshot } = useBudget()
  const [persistence, setPersistence] = useState<Persistence>(null)
  const changedAt = snapshot.marks?.changedAt
  useEffect(() => {
    let live = true
    void navigator.storage
      ?.persisted?.()
      .then((persisted) => live && setPersistence(persisted ? 'persisted' : 'not'))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [newestAt, changedAt])
  return persistence
}
