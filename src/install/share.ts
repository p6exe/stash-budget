// "share stash": the app's own address, and nothing from the budget.

/** The app's address with no query and no hash, whichever screen it is shared from. */
export function shareAddress(base: string, here: string): string {
  const { origin, pathname } = new URL(base, here)
  return origin + pathname
}

export type Sent = 'shared' | 'cancelled' | 'copied'

/** The share sheet, else a copied link. Throws when neither worked. */
export async function shareStash(url: string): Promise<Sent> {
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Stash', url })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    }
  }
  await navigator.clipboard.writeText(url)
  return 'copied'
}
