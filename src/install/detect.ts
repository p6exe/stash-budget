// Whether stash runs as the installed Home Screen app, in a browser on an iPhone or iPad, or anywhere
// else. Pure: install.ts reads the browser and passes it in.

export type InstallEnv = {
  readonly userAgent: string
  readonly maxTouchPoints: number
  /** matchMedia('(display-mode: standalone)').matches */
  readonly displayStandalone: boolean
  /** iOS's own navigator.standalone, undefined elsewhere. */
  readonly navigatorStandalone: boolean | undefined
}

/** installed: opened from the Home Screen. ios-safari: a tab on an iPhone or iPad, where installing is share → add to home screen. */
export type InstallPlace = 'installed' | 'ios-safari' | 'other'

export function installPlace({ userAgent, maxTouchPoints, displayStandalone, navigatorStandalone }: InstallEnv): InstallPlace {
  if (displayStandalone || navigatorStandalone === true) return 'installed'
  // iPadOS asks for desktop sites, so it says Macintosh: a Mac has no touch screen.
  const isApple = /\b(iPhone|iPad|iPod)\b/.test(userAgent) || (/\bMacintosh\b/.test(userAgent) && maxTouchPoints > 1)
  return isApple ? 'ios-safari' : 'other'
}
