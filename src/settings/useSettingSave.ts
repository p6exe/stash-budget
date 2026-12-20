import { useState } from 'react'
import { failureMessage } from '../budget/messages.ts'
import { useBudget } from '../budget/useBudget.ts'

/**
 * A setting saved in the budget's settings row. `shown` is what was picked until the store says the
 * same: a moment, or never if the save fails, which puts back what is saved and says so.
 */
export function useSettingSave<T>(saved: T, save: (to: T) => Promise<void>) {
  const budget = useBudget()
  const [wanted, setWanted] = useState<{ readonly to: T } | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  if (wanted && Object.is(wanted.to, saved)) setWanted(null)

  const change = async (to: T) => {
    setWanted({ to })
    setFailure(null)
    try {
      await save(to)
    } catch (error) {
      setWanted(null)
      setFailure(failureMessage(error, budget))
    }
  }

  return { shown: wanted ? wanted.to : saved, failure, change }
}
