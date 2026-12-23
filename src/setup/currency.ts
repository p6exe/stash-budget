// The currency first-time setup starts on. Pure: the caller reads the phone's languages.
import type { Currency } from '../budget/money.ts'

/** Where each currency is what people pay with. Keyed by currency, so a new one fails to compile until it has its places. */
const REGIONS: { readonly [C in Currency]: string } = {
  USD: 'US PR GU VI AS MP EC SV',
  EUR: 'AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK AD MC ME SM VA XK',
  GBP: 'GB GG IM JE',
  CAD: 'CA',
  AUD: 'AU KI NR TV',
  NZD: 'NZ CK NU TK',
  CHF: 'CH LI',
  SEK: 'SE',
  NOK: 'NO SJ',
  DKK: 'DK FO GL',
  PLN: 'PL',
  MXN: 'MX',
  BRL: 'BR',
  INR: 'IN',
  SGD: 'SG',
  HKD: 'HK',
  ZAR: 'ZA',
}

const BY_REGION = new Map(Object.entries(REGIONS).flatMap(([currency, regions]) => regions.split(' ').map((region) => [region, currency as Currency])))

function regionOf(language: string): string | undefined {
  try {
    return new Intl.Locale(language).region
  } catch {
    return undefined
  }
}

/**
 * The currency of the first of `languages` ("en-GB", "fr") that names a region, or null when none does
 * or stash doesn't offer that region's. A language alone says nothing: "en" could be anywhere.
 */
export function currencyForLanguages(languages: readonly string[]): Currency | null {
  const region = languages.map(regionOf).find((found) => found !== undefined)
  return region === undefined ? null : (BY_REGION.get(region) ?? null)
}
