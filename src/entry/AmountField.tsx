// A real text field that never opens the phone's keyboard, so VoiceOver, Tab and a hardware
// keyboard treat it like any other. Our keypad edits the same Pad without taking its focus.
import { useEffect, useEffectEvent, useRef, type ComponentProps, type CSSProperties, type RefObject } from 'react'
import { useBudget } from '../budget/useBudget.ts'
import { keyOf, paste, press, type Pad } from './pad.ts'
import styles from './Entry.module.css'

type Props = Pick<ComponentProps<'input'>, 'id' | 'aria-label' | 'aria-describedby' | 'aria-invalid'> & {
  readonly ref?: RefObject<HTMLInputElement | null>
  readonly pad: Pad
  readonly onPad: (pad: Pad) => void
  /** 'hero' is the big number of an add sheet, 'row' a box in a list. */
  readonly size: 'hero' | 'row'
  /** Focused or tapped. Both, because tapping a field that still has focus fires no focus event. */
  readonly onActivate?: () => void
  /** Without it Enter submits the form. */
  readonly onEnter?: () => void
}

export function AmountField({ ref, pad, onPad, size, onActivate, onEnter, ...field }: Props) {
  const { format } = useBudget()
  const own = useRef<HTMLInputElement>(null)
  const input = ref ?? own
  const text = format(pad.cents)

  // Dictation and braille input arrive without a keydown. React has no event for beforeinput.
  const onBeforeInput = useEffectEvent((e: InputEvent) => {
    e.preventDefault()
    const digits = [...(e.data ?? '')].map((key) => keyOf({ key, metaKey: false, ctrlKey: false, altKey: false })).filter((key) => key !== null)
    if (digits.length > 0) onPad(digits.reduce(press, pad))
  })
  useEffect(() => {
    const el = input.current!
    const listen = (e: InputEvent) => onBeforeInput(e)
    el.addEventListener('beforeinput', listen)
    return () => el.removeEventListener('beforeinput', listen)
  }, [input])

  return (
    <input
      {...field}
      ref={input}
      className={styles.amount}
      data-size={size}
      data-selected={pad.selected && pad.cents > 0}
      style={{ '--chars': text.length } as CSSProperties}
      type="text"
      inputMode="none"
      autoComplete="off"
      value={text}
      onChange={() => {}}
      onFocus={onActivate}
      onClick={onActivate}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && onEnter) {
          e.preventDefault()
          onEnter()
          return
        }
        // Not in beforeinput: WebKit sends none for ⌫ when a tap put the caret at the start.
        const key = keyOf(e)
        if (key === null) return
        e.preventDefault()
        onPad(press(pad, key))
      }}
      onPaste={(e) => {
        e.preventDefault()
        const pasted = paste(e.clipboardData.getData('text'))
        if (pasted) onPad(pasted)
      }}
    />
  )
}
