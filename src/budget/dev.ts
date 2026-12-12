// Dev-server only: main.tsx imports this behind import.meta.env.DEV, which `vite build` folds to
// false, so neither this file nor seed.ts can reach the production bundle (a build check
// enforces it). Open /stash-budget/?seed to replace everything with the screenshots' budget.
import { localDateOf } from './dates.ts'
import { seedBackup } from './seed.ts'
import { store } from './store.ts'

/** Applies ?seed through the real restore path, then drops it from the URL so a reload doesn't re-seed. */
export async function applyDevUrl(): Promise<void> {
  const params = new URLSearchParams(location.search)
  if (!params.has('seed')) return
  await store.restoreBackup(seedBackup(localDateOf(new Date())))
  params.delete('seed')
  const query = params.size > 0 ? `?${params}` : ''
  history.replaceState(history.state, '', location.pathname + query + location.hash)
}
