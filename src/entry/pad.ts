// An amount being typed, digit by digit in cents, however the key arrives: our keypad, a hardware
// keyboard or paste.
import { parseMoneyInput, pressBackspace, pressDigit, pressDoubleZero, ZERO, type Cents, type Digit } from '../budget/money.ts'

export type Pad = {
  readonly cents: Cents
  /**
   * Like selected text: the next digit replaces the amount and ⌫ clears it. An amount opened for
   * typing starts selected, so 5 over $300.00 gives $0.05 and not $3,000.05.
   */
  readonly selected: boolean
}

export type PadKey = Digit | '00' | 'backspace' | 'clear'

export function press({ cents, selected }: Pad, key: PadKey): Pad {
  const from = selected ? ZERO : cents
  const next = key === 'clear' ? ZERO : key === 'backspace' ? pressBackspace(from) : key === '00' ? pressDoubleZero(from) : pressDigit(from, key)
  return { cents: next, selected: false }
}

/** A hardware key as a PadKey. null leaves it to the browser: Tab, Enter, arrows, ⌘V. */
export function keyOf(event: { readonly key: string; readonly metaKey: boolean; readonly ctrlKey: boolean; readonly altKey: boolean }): PadKey | null {
  if (event.metaKey || event.ctrlKey || event.altKey) return null
  if (/^[0-9]$/.test(event.key)) return Number(event.key) as Digit
  if (event.key === 'Backspace') return 'backspace'
  if (event.key === 'Delete') return 'clear'
  return null
}

/** Pasted text is money, not digits: "12" is $12.00. null when it isn't an amount. */
export function paste(text: string): Pad | null {
  const money = parseMoneyInput(text)
  return money.ok ? { cents: money.cents, selected: false } : null
}
