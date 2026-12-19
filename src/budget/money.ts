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

/** Both zeros or neither: $5.00 → $500.00, unchanged when that would pass KEYPAD_MAX. */
export function pressDoubleZero(c: Cents): Cents {
  const next = c * 100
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

/** What an amount field holds once read: cents, or why it isn't money. */
export type MoneyInput = { readonly ok: true; readonly cents: Cents } | { readonly ok: false; readonly problem: 'blank' | 'not-money' | 'too-big' }

function decimalSeparator(locale?: string): string {
  return new Intl.NumberFormat(locale).formatToParts(1.5).find((p) => p.type === 'decimal')?.value ?? '.'
}

/**
 * Reads what a person types in an amount field, with integer math only. Currency symbols and
 * spaces around it are ignored. The last "." or "," followed by one or two digits is the decimal
 * point and any other is grouping, so "$1,234.56", "1234.5" and "12,50" all read. Three digits
 * after the locale's own decimal point ("12.345" in the US) is a typo, not $12,345. Negative
 * amounts are not money here: direction lives in what the amount is for.
 */
export function parseMoneyInput(text: string, locale?: string): MoneyInput {
  const t = text.replace(/\s/g, '').replace(/^(?:\p{Sc}|[A-Z]{3})+|(?:\p{Sc}|[A-Z]{3})+$/gu, '')
  if (t === '') return { ok: false, problem: 'blank' }
  if (!/^[\d.,]+$/.test(t) || !/\d/.test(t)) return { ok: false, problem: 'not-money' }

  const point = Math.max(t.lastIndexOf('.'), t.lastIndexOf(','))
  const tail = point < 0 ? '' : t.slice(point + 1)
  const hasDecimals = point >= 0 && /^\d{1,2}$/.test(tail)
  if (point >= 0 && t[point] === decimalSeparator(locale) && tail.length === 3) return { ok: false, problem: 'not-money' }

  const whole = hasDecimals ? t.slice(0, point) : t
  if (hasDecimals && whole.includes(t[point])) return { ok: false, problem: 'not-money' }
  const digits = whole.replace(/[.,]/g, '')
  if (digits.length > 12) return { ok: false, problem: 'too-big' }
  const cents = Number(digits || '0') * 100 + (hasDecimals ? Number(tail.padEnd(2, '0')) : 0)
  return cents > KEYPAD_MAX ? { ok: false, problem: 'too-big' } : { ok: true, cents: toCents(cents) }
}

/** 70142 → "701.42" (or "701,42"): an amount field's starting text, which parseMoneyInput reads back. */
export function formatMoneyInput(c: Cents, locale?: string): string {
  return (c / 100).toFixed(2).replace('.', decimalSeparator(locale))
}

/** "$" for USD: the prefix drawn in an amount field. */
export function currencySymbol(currency: Currency, locale?: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency
}
