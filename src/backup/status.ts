// How this phone's backup stands, and when home asks for one. Pure: the clock is `today`, and the
// snooze is read from localStorage by the caller.
import { daysBetween, localDateOf, type LocalDate } from '../budget/dates.ts'
import type { Snapshot } from '../budget/derive.ts'
import type { Timestamp } from '../budget/model.ts'

export type BackupStatus =
  | { readonly kind: 'never' }
  /** Nothing has changed since the backup made `at`. */
  | { readonly kind: 'current'; readonly at: Timestamp }
  | { readonly kind: 'changed'; readonly at: Timestamp }

export function backupStatus({ marks = {} }: Pick<Snapshot, 'marks'>): BackupStatus {
  const { lastBackupAt, changedAt } = marks
  if (lastBackupAt === undefined) return { kind: 'never' }
  return { kind: changedAt !== undefined && changedAt > lastBackupAt ? 'changed' : 'current', at: lastBackupAt }
}

/** A budget with anything at all in it, which is worth a backup. */
export function hasData({ envelopes, movements, reminders = [] }: Snapshot): boolean {
  return envelopes.length + movements.length + reminders.length > 0
}

/** How old a backup has to be, with saves after it, before home asks for another. */
export const NUDGE_AFTER_DAYS = 14
/** How long "later" hides it. */
export const SNOOZE_DAYS = 3

/** The last backup and how many days ago it was made, or null for never. */
export type Nudge = { readonly last: { readonly at: Timestamp; readonly days: number } | null }

/** Whether home's needs you card asks for a backup today. `snoozedUntil`: "later" hides it before this day. */
export function backupNudge(snapshot: Snapshot, today: LocalDate, snoozedUntil: LocalDate | null): Nudge | null {
  if (!hasData(snapshot) || (snoozedUntil !== null && today < snoozedUntil)) return null
  const status = backupStatus(snapshot)
  if (status.kind === 'never') return { last: null }
  const days = daysBetween(localDateOf(new Date(status.at)), today)
  return status.kind === 'changed' && days >= NUDGE_AFTER_DAYS ? { last: { at: status.at, days } } : null
}
