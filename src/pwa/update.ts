// When a new version of stash may take over the page. It never does while someone could be typing or
// tapping: only at launch, before a touch, or when the app comes back to the front, and never with a
// sheet open. Pure: register.ts reads the page and does what this says.

/** none: nothing new. waiting: a new version is installed and waits. reload: it already controls the page, which still runs the old one. */
export type Pending = 'none' | 'waiting' | 'reload'

/** found: the waiting version was just found. front: the app just came back to the front. */
export type Moment = 'found' | 'front'

export type PageState = {
  /** Tapped or typed since the app launched or last came to the front. */
  readonly touched: boolean
  readonly sheetOpen: boolean
}

export type Step = 'activate' | 'reload' | 'wait'

/** A moment where nothing typed can be lost and nothing moves under a finger. */
export function isSafe(moment: Moment, { touched, sheetOpen }: PageState): boolean {
  return !sheetOpen && (moment === 'front' || !touched)
}

export function nextStep(pending: Pending, moment: Moment, page: PageState): Step {
  if (pending === 'none' || !isSafe(moment, page)) return 'wait'
  return pending === 'waiting' ? 'activate' : 'reload'
}
