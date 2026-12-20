import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { CelebrateContext } from './goals.ts'
import styles from './Celebration.module.css'

/** How long the words stay. */
const SHOWN_FOR = 4000
/** The burst's 1.5s, and its pieces' latest start. */
const FALLING_FOR = 1700

/**
 * A popover, so it is drawn over an open sheet too, and never takes a tap: everything in it lets
 * taps through. The words are set a frame after it opens, so VoiceOver hears them as a change.
 */
export function Celebration({ children }: { children: ReactNode }) {
  const layer = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState<{ readonly words: string; readonly id: number } | null>(null)
  const [said, setSaid] = useState('')
  const [falling, setFalling] = useState(false)
  const celebrate = useCallback((words: string) => setShown((was) => ({ words, id: (was?.id ?? 0) + 1 })), [])

  useEffect(() => {
    const el = layer.current
    if (!shown || !el) return
    if (el.matches(':popover-open')) el.hidePopover()
    el.showPopover()
    setSaid('')
    setFalling(true)
    const frame = requestAnimationFrame(() => setSaid(shown.words))
    const landed = setTimeout(() => setFalling(false), FALLING_FOR)
    const end = setTimeout(() => {
      el.hidePopover()
      setSaid('')
      setShown(null)
    }, SHOWN_FOR)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(landed)
      clearTimeout(end)
    }
  }, [shown])

  return (
    <CelebrateContext value={celebrate}>
      {children}
      <div ref={layer} popover="manual" className={styles.layer}>
        {shown && falling && <Confetti key={shown.id} />}
        <p role="status" className={styles.words}>
          {said}
        </p>
      </div>
    </CelebrateContext>
  )
}

/** Theme colors only, so it looks at home in every palette, light or dark. */
const COLORS = ['var(--accent)', 'var(--warn)', 'var(--danger)', 'var(--accent-soft)', 'var(--text)']

/** 0..1, scattered, and the same each time. */
const scatter = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
  return x - Math.floor(x)
}

const PIECES = Array.from({ length: 36 }, (_, i) => ({
  '--dx': `${Math.round((scatter(i, 1) - 0.5) * 90)}vw`,
  '--dy': `${Math.round(45 + scatter(i, 2) * 45)}vh`,
  '--turn': `${Math.round((scatter(i, 3) - 0.5) * 4 * 360)}deg`,
  '--delay': `${Math.round(scatter(i, 4) * 150)}ms`,
  '--color': COLORS[i % COLORS.length],
})) as CSSProperties[]

function Confetti() {
  return (
    <div className={styles.confetti} aria-hidden="true">
      {PIECES.map((style, i) => (
        <span key={i} className={styles.piece} data-shape={i % 3} style={style} />
      ))}
    </div>
  )
}
