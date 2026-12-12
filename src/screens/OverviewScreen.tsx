import { EmptyState } from './EmptyState.tsx'

export function OverviewScreen() {
  return (
    <EmptyState
      art="📅"
      title="nothing to show yet"
      body="once you log some spending, this month's calendar, spend-free days and totals show up here."
    />
  )
}
