// "later" and "not now": a card hidden until a day, kept on this phone in localStorage, never in the
// budget or a backup.
import { useSyncExternalStore } from 'react'
import { parseLocalDate, type LocalDate } from '../budget/dates.ts'

export const BACKUP_SNOOZE = 'stash.backup-later'
export const INSTALL_SNOOZE = 'stash.install-later'
export type SnoozeKey = typeof BACKUP_SNOOZE | typeof INSTALL_SNOOZE

const listeners = new Set<() => void>()
const changed = () => listeners.forEach((notify) => notify())
/** For when storage refuses: the card still goes for this visit. */
const memory = new Map<SnoozeKey, LocalDate>()

function read(key: SnoozeKey): LocalDate | null {
  try {
    return parseLocalDate(localStorage.getItem(key) ?? '') ?? memory.get(key) ?? null
  } catch {
    return memory.get(key) ?? null
  }
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify)
  window.addEventListener('storage', notify)
  return () => {
    listeners.delete(notify)
    window.removeEventListener('storage', notify)
  }
}

/** The day the card comes back, or null when it isn't hidden. */
export function useSnoozedUntil(key: SnoozeKey): LocalDate | null {
  return useSyncExternalStore(subscribe, () => read(key), () => null)
}

/** Hides the card before `until`. Private browsing may refuse to store it, and then it is back next launch. */
export function snooze(key: SnoozeKey, until: LocalDate): void {
  memory.set(key, until)
  try {
    localStorage.setItem(key, until)
  } catch {
    // Kept in memory for this visit.
  }
  changed()
}

export function clearSnooze(key: SnoozeKey): void {
  memory.delete(key)
  try {
    localStorage.removeItem(key)
  } catch {
    // Nothing was stored.
  }
  changed()
}
