// One labelled field with its hint and its error, and the fields each kind of envelope has. The
// envelope form and first-time setup both draw them from here.
import type { ReactNode } from 'react'
import { addDays } from '../budget/dates.ts'
import type { EnvelopeKind } from '../budget/model.ts'
import { useBudget } from '../budget/useBudget.ts'
import controls from '../shell/controls.module.css'
import { KIND_FIELDS, type FieldErrors, type FieldName, type FormValues, type KindField } from './form.ts'
import { ordinal } from './present.ts'
import styles from './Sheets.module.css'

type ControlProps = { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }

type KindFieldsProps = {
  readonly kind: EnvelopeKind
  readonly values: FormValues
  readonly errors: FieldErrors
  readonly idOf: (field: FieldName) => string
  /** The currency's, in front of amounts. */
  readonly symbol: string
  readonly onChange: (field: FieldName) => (value: string) => void
}

export function KindFields({ kind, values, errors, idOf, symbol, onChange }: KindFieldsProps) {
  return KIND_FIELDS[kind].map((name) => (
    <Field key={name} id={idOf(name)} label={FIELD_LABELS[name]} hint={hintFor(name, values)} error={errors[name]}>
      {(props) => <KindControl name={name} control={props} value={values[name]} symbol={symbol} onChange={onChange(name)} />}
    </Field>
  ))
}

export function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: (props: ControlProps) => ReactNode }) {
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': described || undefined })}
      {hint && (
        <p id={`${id}-hint`} className={controls.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  )
}

const FIELD_LABELS: { readonly [F in KindField]: string } = {
  target: 'monthly target',
  bill: 'bill amount',
  dueDay: 'due on the',
  goal: 'goal amount',
  goalDate: 'save it by',
}

function hintFor(name: KindField, values: FormValues): string | undefined {
  if (name === 'target') return 'optional. what you plan to put in each month'
  if (name === 'dueDay' && Number(values.dueDay) > 28) return "in shorter months it's the last day"
  return undefined
}

function KindControl({ name, control, value, symbol, onChange }: { name: KindField; control: ControlProps; value: string; symbol: string; onChange: (v: string) => void }) {
  const { today } = useBudget()
  switch (name) {
    case 'target':
    case 'bill':
    case 'goal':
      return <MoneyInput {...control} symbol={symbol} value={value} onChange={onChange} />
    case 'dueDay':
      return (
        <select {...control} className={controls.input} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">pick a day</option>
          {Array.from({ length: 31 }, (_, i) => (
            <option key={i} value={String(i + 1)}>
              {ordinal(i + 1)}
            </option>
          ))}
        </select>
      )
    case 'goalDate':
      return <input {...control} type="date" className={controls.input} min={addDays(today, 1)} value={value} onChange={(e) => onChange(e.target.value)} />
  }
}

export function MoneyInput({ symbol, value, onChange, ...props }: ControlProps & { symbol: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className={`${controls.money} ${styles.money}`}>
      <span className={styles.symbol} aria-hidden="true">
        {symbol}
      </span>
      <input {...props} className={styles.moneyInput} inputMode="decimal" autoComplete="off" enterKeyHint="done" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}
