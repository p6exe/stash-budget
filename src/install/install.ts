// Where stash is running, and the install prompt that browsers other than iOS Safari offer. The
// prompt can come before React does, so it is caught when this module loads.
import { useSyncExternalStore } from 'react'
import { installPlace, type InstallPlace } from './detect.ts'

type InstallPrompt = Event & { readonly prompt: () => Promise<void> }

let prompt: InstallPrompt | null = null
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((notify) => notify())

addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  prompt = event as InstallPrompt
  changed()
})
addEventListener('appinstalled', () => {
  prompt = null
  changed()
})

export function currentPlace(): InstallPlace {
  return installPlace({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    displayStandalone: matchMedia('(display-mode: standalone)').matches,
    navigatorStandalone: (navigator as Navigator & { standalone?: boolean }).standalone,
  })
}

const subscribe = (notify: () => void) => {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

/** The browser's own install, where it offers one. Each prompt can be shown once. */
export function useInstallPrompt(): (() => Promise<void>) | null {
  const current = useSyncExternalStore(subscribe, () => prompt, () => null)
  return (
    current &&
    (async () => {
      prompt = null
      changed()
      await current.prompt()
    })
  )
}
