// Text follows the phone's text size. Everything is in rem, but on an iPhone rem doesn't follow
// Settings → Display → Text Size for a web app. The system's own body font does, so its size over its
// default is how much to scale the page by. Pure: textSizeLive.ts measures and applies.
// vite.config.ts imports this file, so it must stay free of DOM globals.

/** Its own key, apart from the appearance: this is the phone's setting, not a choice made in stash. */
export const TEXT_SCALE_KEY = 'stash.text-scale'

/** What -apple-system-body measures with the phone's text size left alone. */
const DEFAULT_BODY_PX = 17
const LEAST = 0.85
const MOST = 2

/** How much to scale text when the phone's body font measures `px`. 1 for anything that isn't a size. */
export function scaleOf(px: number): number {
  return Number.isFinite(px) && px > 0 ? Math.min(MOST, Math.max(LEAST, px / DEFAULT_BODY_PX)) : 1
}

/** The stored scale, or 1 when it is missing or not one scaleOf makes. */
export function parseScale(raw: string | null): number {
  const scale = raw ? Number(raw) : NaN
  return scale >= LEAST && scale <= MOST ? scale : 1
}

/** The root's font size, on top of the browser's 16px. Empty is the default, untouched. */
export function rootFontSize(scale: number): string {
  return scale === 1 ? '' : `${scale * 100}%`
}

/** Runs in <head> before the first paint. It only applies what was measured last time. */
export const TEXT_BOOT_SCRIPT = `try{var t=Number(localStorage.getItem(${JSON.stringify(TEXT_SCALE_KEY)}));if(t>=${LEAST}&&t<=${MOST})document.documentElement.style.fontSize=t*100+"%"}catch(e){}`
