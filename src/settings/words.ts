// Every word the settings sheet shows beyond its fixed labels. Components render these and choose nothing.
import type { LocalDate, Weekday } from '../budget/dates.ts'
import type { Currency } from '../budget/money.ts'
import { formatDate } from '../envelopes/present.ts'
import type { Mode } from '../theme/appearance.ts'
import type { Scheme } from '../theme/palette.ts'

export const MODE_WORDS: Record<Mode, string> = { phone: 'match phone', light: 'light', dark: 'dark' }

/** "US dollar (USD)": words lowercased, as the app writes, and initials kept. */
export function currencyName(currency: Currency, locale?: string): string {
  const name = new Intl.DisplayNames(locale, { type: 'currency' }).of(currency) ?? currency
  return `${name.replace(/\b\p{Lu}\p{Ll}+/gu, (word) => word.toLowerCase())} (${currency})`
}

export const CURRENCY_HINT = 'amounts stay the same, they are not converted.'

/** "sunday" for 0. 2023-01-01 was a sunday. */
export function weekdayName(day: Weekday, locale?: string): string {
  return formatDate(`2023-01-0${day + 1}` as LocalDate, locale, { weekday: 'long' })
}

/** Under a custom color the contrast rule had to move. */
export function nudgeWords(scheme: Scheme): string {
  return `made a little ${scheme === 'light' ? 'darker' : 'lighter'} so it stays readable`
}

export const LATER = 'reminders, backup and restore, and install help come later.'
