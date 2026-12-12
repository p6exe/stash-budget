// The URL hash is the tab: a reload keeps it, and a Home Screen launch (start_url, no hash)
// opens envelopes. Switching replaces the history entry, so Back never cycles tabs.
import { useSyncExternalStore } from 'react'

export const TABS = ['envelopes', 'overview'] as const
export type Tab = (typeof TABS)[number]

const HASH: Record<Tab, string> = { envelopes: '', overview: '#overview' }

export function parseTab(hash: string): Tab {
  return TABS.find((tab) => HASH[tab] === hash) ?? 'envelopes'
}

/** A real link target for the tab, relative so it works under any base path. */
export function tabHref(tab: Tab): string {
  return HASH[tab] || '.'
}

export function useTab(): Tab {
  return useSyncExternalStore(subscribe, () => parseTab(location.hash), () => 'envelopes')
}

export function selectTab(tab: Tab): void {
  if (parseTab(location.hash) !== tab) {
    history.replaceState(history.state, '', HASH[tab] || location.pathname + location.search)
    listeners.forEach((notify) => notify())
  }
  window.scrollTo(0, 0)
}

const listeners = new Set<() => void>()

function subscribe(notify: () => void): () => void {
  listeners.add(notify)
  window.addEventListener('hashchange', notify)
  return () => {
    listeners.delete(notify)
    window.removeEventListener('hashchange', notify)
  }
}
