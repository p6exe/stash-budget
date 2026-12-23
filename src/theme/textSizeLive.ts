// The phone's text size on screen: measured at start and each time the app comes back to the front,
// which is when it can have changed in Settings, and kept for the next launch's first paint.
import { parseScale, rootFontSize, scaleOf, TEXT_SCALE_KEY } from './textSize.ts'

/** Safari on an iPhone or iPad only. Elsewhere rem already follows the browser's own text size. */
const followsPhone = () => CSS.supports('-webkit-touch-callout', 'none')

function measure(): number {
  const probe = document.createElement('span')
  probe.dataset.textProbe = ''
  probe.style.cssText = 'position:absolute;visibility:hidden;font:-apple-system-body'
  document.documentElement.append(probe)
  const px = parseFloat(getComputedStyle(probe).fontSize)
  probe.remove()
  return px
}

function stored(): string | null {
  try {
    return localStorage.getItem(TEXT_SCALE_KEY)
  } catch {
    return null
  }
}

function follow(): void {
  const scale = scaleOf(measure())
  document.documentElement.style.fontSize = rootFontSize(scale)
  if (scale === parseScale(stored())) return
  try {
    if (scale === 1) localStorage.removeItem(TEXT_SCALE_KEY)
    else localStorage.setItem(TEXT_SCALE_KEY, String(scale))
  } catch {
    // Storage blocked: the next launch measures again, a moment after its first paint.
  }
}

/** Once, before the first render. */
export function startTextSize(): void {
  if (!followsPhone()) return
  follow()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') follow()
  })
}
