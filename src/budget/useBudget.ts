import { createContext, use } from 'react'
import type { Budget } from './derive.ts'

export const BudgetContext = createContext<Budget | null>(null)

/** The budget as of today. Throws outside BudgetGate, which is a wiring bug, not a state. */
export function useBudget(): Budget {
  const budget = use(BudgetContext)
  if (!budget) throw new Error('useBudget outside <BudgetGate>')
  return budget
}
