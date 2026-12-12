// Money is whole cents in a branded number. The only ways to make Cents are toCents (rejects
// non-integers), the keypad (integer math) and the helpers below, so a float never reaches
// storage. Every offered currency has two minor digits, so "cents" means hundredths for all of
// them and switching currency never reinterprets a stored amount.

declare const centsBrand: unique symbol
declare const amountBrand: unique symbol

/** A signed whole number of cents: balances, totals, differences. */
export type Cents = number & { readonly [centsBrand]: true }

/**
 * Strictly positive cents: the size of one money movement. Direction lives in the movement's
 * kind, never in a sign, so "an expense of −$5" cannot be written down.
 */
export type Amount = Cents & { readonly [amountBrand]: true }

export const ZERO = 0 as Cents

/** The one door from number to Cents. Throws RangeError unless n is a safe integer. */
export function toCents(n: number): Cents {
  if (!Number.isSafeInteger(n)) throw new RangeError(`not a whole number of cents: ${n}`)
  return n as Cents
}

/** null for zero or less: the type a "save" button needs before it enables. */
export function toAmount(c: Cents): Amount | null {
  return c > 0 ? (c as Amount) : null
}

export function sum(xs: Iterable<Cents>): Cents {
  let total = 0
  for (const x of xs) total += x
  return toCents(total)
}

/** max(0, c): the part of a balance that can be spent or returned. */
export function positivePart(c: Cents): Cents {
  return c > 0 ? c : ZERO
}

/** ceil(total / parts) in whole cents: a pace guaranteed to reach the total. */
export function divideUp(total: Cents, parts: number): Cents {
  return toCents(Math.ceil(total / parts))
}

/** part / whole clamped to 0..1, and 0 when whole ≤ 0. For bars only, never stored. */
export function fraction(part: Cents, whole: Cents): number {
  if (whole <= 0) return 0
  return Math.min(1, Math.max(0, part / whole))
}

// The keypad's state is Cents itself, not a digit string: one representation, no parse step.

export type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9

/** $99,999,999.99: ten keypad digits. */
export const KEYPAD_MAX = 9_999_999_999 as Cents

/** c × 10 + d, unchanged when that would pass KEYPAD_MAX. */
export function pressDigit(c: Cents, d: Digit): Cents {
  const next = c * 10 + d
  return next > KEYPAD_MAX ? c : toCents(next)
}

/** floor(c / 10): $12.34 → $1.23. */
export function pressBackspace(c: Cents): Cents {
  return toCents(Math.floor(c / 10))
}

/** Two-decimal currencies only (a test checks Intl agrees), which keeps Cents currency-independent. */
export const CURRENCIES = [
  'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'MXN', 'BRL', 'INR', 'SGD', 'HKD', 'ZAR',
] as const

export type Currency = (typeof CURRENCIES)[number]

export const DEFAULT_CURRENCY: Currency = 'USD'

const formatters = new Map<string, Intl.NumberFormat>()

/** "$1,234.56", negatives with U+2212 ("−$42.10") as the design shows. `locale` defaults to the device's. */
export function formatMoney(c: Cents, currency: Currency, locale?: string): string {
  const key = `${currency}|${locale ?? ''}`
  let format = formatters.get(key)
  if (!format) {
    format = new Intl.NumberFormat(locale, { style: 'currency', currency })
    formatters.set(key, format)
  }
  return format
    .formatToParts(c / 100)
    .map((part) => (part.type === 'minusSign' ? '−' : part.value))
    .join('')
}
