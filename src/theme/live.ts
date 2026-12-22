// The appearance on screen: read from localStorage, written there with the theme it makes, and put
// into the page's <style id="stash-theme"> and theme-color metas, which vite.config.ts bakes in.
import { useSyncExternalStore } from 'react'
import { DEFAULT_APPEARANCE, parseStored, STORAGE_KEY, storedFor, themeFor, type Appearance } from './appearance.ts'

const listeners = new Set<() => void>()
let current = read()

function stored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function read(): Appearance {
  return parseStored(stored())
}

function apply(appearance: Appearance): void {
  const { css, colors } = themeFor(appearance)
  document.getElementById('stash-theme')!.textContent = css
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta, i) => (meta.content = colors[i]))
}

function store(appearance: Appearance): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(storedFor(appearance)))
  } catch {
    // Storage full or blocked: this visit still shows the choice, and the next starts from the default.
  }
}

/**
 * Once, before the first render. Rewrites what is stored from the choice, so an update that changed a
 * preset reaches the boot script too, and follows a change made in another tab.
 */
export function startAppearance(): void {
  if (stored() !== null) store(current)
  apply(current)
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY && e.key !== null) return
    current = read()
    apply(current)
    listeners.forEach((notify) => notify())
  })
}

export function setAppearance(appearance: Appearance): void {
  current = appearance
  store(appearance)
  apply(appearance)
  listeners.forEach((notify) => notify())
}

/** Back to the default, with nothing stored, as on a first launch. */
export function resetAppearance(): void {
  current = DEFAULT_APPEARANCE
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Blocked storage held nothing to remove.
  }
  apply(current)
  listeners.forEach((notify) => notify())
}

/** What is on screen now, for code outside React. */
export function appearanceNow(): Appearance {
  return current
}

export function useAppearance(): Appearance {
  return useSyncExternalStore(subscribe, () => current)
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify)
  return () => listeners.delete(notify)
}
