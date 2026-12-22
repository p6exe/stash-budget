// The service worker's side of the page: registers it, looks for a new version whenever the app comes
// back to the front, and lets update.ts decide when that version takes over. Production only: the dev
// server has no service worker.
import { nextStep, type Moment, type Pending } from './update.ts'

export function startUpdates(): void {
  if (!('serviceWorker' in navigator)) return
  const container = navigator.serviceWorker
  let pending: Pending = 'none'
  let touched = false
  let asked = false
  let registration: ServiceWorkerRegistration | null = null
  // The first install claims the page, which is not an update.
  let hadController = container.controller !== null

  const settle = (moment: Moment) => {
    const step = nextStep(pending, moment, { touched, sheetOpen: document.querySelector('dialog[open]') !== null })
    if (step === 'activate') {
      asked = true
      registration?.waiting?.postMessage({ type: 'SKIP_WAITING' })
    }
    if (step === 'reload') location.reload()
  }
  const found = () => {
    pending = 'waiting'
    settle('found')
  }

  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => (touched = true), { capture: true })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    touched = false
    settle('front')
    void registration?.update().catch(() => undefined)
  })
  container.addEventListener('controllerchange', () => {
    if (!hadController) {
      hadController = true
      return
    }
    // This page asked at a safe moment a moment ago. Otherwise another tab did, and this one waits for its own.
    pending = 'reload'
    if (asked) location.reload()
    else settle('found')
  })

  const base = import.meta.env.BASE_URL
  void container
    .register(`${base}sw.js`, { scope: base })
    .then((r) => {
      registration = r
      const watch = (worker: ServiceWorker) =>
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && container.controller) found()
        })
      if (r.installing) watch(r.installing)
      r.addEventListener('updatefound', () => r.installing && watch(r.installing))
      if (r.waiting && container.controller) found()
    })
    .catch((error: unknown) => console.error('stash could not register its service worker', error))
}
