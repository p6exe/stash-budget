import type { ComponentProps } from 'react'
import { CURRENCIES, type Currency } from '../budget/money.ts'
import controls from '../shell/controls.module.css'
import styles from './Settings.module.css'
import { currencyName } from './words.ts'

type Props = Pick<ComponentProps<'select'>, 'aria-describedby'> & { readonly value: Currency; readonly onChange: (currency: Currency) => void }

/** The label holds the select, so the word and the field are one target. */
export function CurrencySelect({ value, onChange, ...select }: Props) {
  return (
    <label className={styles.labelled}>
      <span className={styles.label}>currency</span>
      <select {...select} className={controls.input} value={value} onChange={(e) => onChange(e.target.value as Currency)}>
        {CURRENCIES.map((currency) => (
          <option key={currency} value={currency}>
            {currencyName(currency)}
          </option>
        ))}
      </select>
    </label>
  )
}
