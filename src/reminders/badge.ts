// The count on the app's icon: how many things need you. A per-device choice, kept in localStorage
// and never in the budget or a backup. iPhone shows it only for an installed web app that was given
// notification permission, which it asks for only from a tap.
import { useEffect, useSyncExternalStore } from 'react'

const KEY = 'stash.badge'

/** unsupported: no badge or no permission to ask for. denied: the phone said no. */
export type BadgeState = 'unsupported' | 'off' | 'denied' | 'on'

const isSupported = () => 'setAppBadge' in navigator && 'clearAppBadge' in navigator && 'Notification' in window

function isChosen(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on'
  } catch {
    return false
  }
}

export function badgeState(): BadgeState {
  if (!isSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  return isChosen() && Notification.permission === 'granted' ? 'on' : 'off'
}

const listeners = new Set<() => void>()
const changed = () => {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  // Permission can change in the phone's settings while the app is away.
  document.addEventListener('visibilitychange', listener)
  return () => {
    listeners.delete(listener)
    document.removeEventListener('visibilitychange', listener)
  }
}

export function useBadgeState(): BadgeState {
  return useSyncExternalStore(subscribe, badgeState, badgeState)
}

/** From the switch's tap, which is the only time iPhone lets a web app ask. */
export async function chooseBadge(on: boolean): Promise<void> {
  try {
    if (on) localStorage.setItem(KEY, 'on')
    else localStorage.removeItem(KEY)
  } catch {
    // Private browsing can refuse storage: the switch then stays as it was.
  }
  if (on && isSupported() && Notification.permission === 'default') await Notification.requestPermission()
  if (!on && isSupported()) await navigator.clearAppBadge().catch(() => undefined)
  changed()
}

function show(count: number): void {
  if (badgeState() !== 'on') return
  void (count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge()).catch(() => undefined)
}

/** Puts `count` on the icon on every change of `budget`, at midnight (a new budget) and when the app comes back. */
export function useAppBadge(count: number, budget: unknown): void {
  const state = useBadgeState()
  useEffect(() => {
    if (state === 'on') show(count)
  }, [count, budget, state])
  useEffect(() => {
    const again = () => document.visibilityState === 'visible' && show(count)
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [count])
}
