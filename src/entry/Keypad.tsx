// 1 to 9, 00, 0 and ⌫. No "done" key: it would save in one sheet and hide the keypad in another,
// so each sheet puts its own worded button beside the pad.
import { useEffect, useRef, useState } from 'react'
import { useBudget } from '../budget/useBudget.ts'
import controls from '../shell/controls.module.css'
import { BackspaceIcon } from '../shell/icons.tsx'
import { press, type Pad, type PadKey } from './pad.ts'
import styles from './Entry.module.css'

const KEYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, '00', 0] as const
const HOLD = 500

/** `label` names what is being typed: "amount", "groceries amount". */
export function Keypad({ label, pad, onPad }: { label: string; pad: Pad; onPad: (pad: Pad) => void }) {
  const { format } = useBudget()
  // VoiceOver doesn't read a field that changes while focus is elsewhere, so the pad says it.
  const [said, setSaid] = useState('')
  const enter = (key: PadKey) => {
    const next = press(pad, key)
    onPad(next)
    setSaid(format(next.cents))
  }

  const timer = useRef(0)
  const held = useRef(false)
  const release = () => window.clearTimeout(timer.current)
  useEffect(() => release, [])

  return (
    // Keeping the press from moving focus leaves it in the amount field, for a hardware keyboard.
    <div role="group" aria-label={`${label} keypad`} className={styles.pad} onPointerDown={(e) => e.preventDefault()}>
      {KEYS.map((key) => (
        <button key={key} type="button" tabIndex={-1} className={styles.key} onClick={() => enter(key)}>
          {key}
        </button>
      ))}
      <button
        type="button"
        tabIndex={-1}
        className={styles.key}
        aria-label="delete last digit"
        onPointerDown={() => {
          held.current = false
          release()
          timer.current = window.setTimeout(() => {
            held.current = true
            enter('clear')
          }, HOLD)
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (!held.current) enter('backspace')
          held.current = false
        }}
      >
        <BackspaceIcon />
      </button>
      <p className={controls.srOnly} role="status">
        {said}
      </p>
    </div>
  )
}
