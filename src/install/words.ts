// Every word about installing and about stash itself.
import type { Sent } from './share.ts'

export const INSTALL_TITLE = 'add stash to your home screen'

/** The three steps in Safari, each beside its icon. */
export const INSTALL_STEPS = [
  { words: 'tap share', hint: "on newer iphones it's behind ⋯" },
  { words: 'scroll down to add to home screen and tap it', hint: null },
  { words: 'open stash from the new icon', hint: null },
] as const

export const OWN_DATA = 'the home screen app keeps its own data, separate from this safari tab.'
/** The same fact in settings → about, which the installed app shows too. */
export const OWN_DATA_ABOUT = 'the home screen app keeps its own data, separate from safari. back up in one and restore in the other to move a budget.'
export const BACK_UP_FIRST = 'back up here first, then restore in the app.'

export const PRIVACY = 'your data stays on this phone. there is no server and no account.'
export const SHARED_WORDS: { readonly [S in Sent]: string | null } = { shared: null, cancelled: null, copied: 'link copied' }
export const SHARE_FAILED = "that didn't share. try again."
export const SOURCE_URL = 'https://github.com/p6exe/stash-budget'

export const versionWords = (version: string): string => `version ${version}`
