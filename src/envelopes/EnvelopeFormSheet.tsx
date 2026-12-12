// The one envelope form, for creating and editing. The kind comes from where it was opened and
// never shows as a field. Nothing is checked while typing; save checks every field, marks each
// bad one and moves focus to the first.
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { addDays } from '../budget/dates.ts'
import { currencySymbol } from '../budget/money.ts'
import { newEnvelopeId, type Envelope, type EnvelopeKind } from '../budget/model.ts'
import { RecordError, store } from '../budget/store.ts'
import { useBudget } from '../budget/useBudget.ts'
import { EmptyState } from '../screens/EmptyState.tsx'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import { useSheets, type SheetProps } from '../shell/sheets.ts'
import { KIND_FIELDS, NAME_MAX, readForm, valuesOf, type FieldErrors, type FieldName, type FormValues, type KindField } from './form.ts'
import { EMOJI_CHOICES, KIND_COPY, tileId, type EnvelopeSeed } from './kinds.ts'
import { rejectionMessage } from './messages.ts'
import { ordinal } from './present.ts'
import styles from './Sheets.module.css'

export function EnvelopeFormSheet({ sheet, close }: SheetProps<'envelope-form'>) {
  const budget = useBudget()
  const { start } = sheet
  if (start.mode === 'create') return <EnvelopeForm kind={start.seed.kind} from={start.seed} close={close} />
  const original = budget.envelope(start.id)?.envelope
  if (!original) {
    return (
      <SheetDialog title="edit envelope" onClose={() => close()}>
        <EmptyState art="✉️" title="this envelope is gone" body="it may have changed in another tab." />
      </SheetDialog>
    )
  }
  return <EnvelopeForm kind={original.kind} from={original} close={close} />
}

function EnvelopeForm({ kind, from, close }: { kind: EnvelopeKind; from: EnvelopeSeed | Envelope; close: (focusId?: string) => void }) {
  const budget = useBudget()
  const { open } = useSheets()
  const original = 'id' in from ? from : undefined
  const [id] = useState(() => original?.id ?? newEnvelopeId())
  const [title] = useState(() => (original ? `edit ${original.name}` : KIND_COPY[kind].add))
  const [values, setValues] = useState<FormValues>(() => valuesOf(from))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [picking, setPicking] = useState(false)
  const formId = useId()
  const fieldId = (field: FieldName) => `${formId}-${field}`

  const set = (field: FieldName) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }))
    setErrors(({ [field]: _cleared, ...rest }) => rest)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    const result = readForm(kind, id, values, { today: budget.today, original })
    if (!result.ok) {
      // Rendered synchronously so the errors and the focus move arrive together, and a
      // just-opened emoji picker exists to focus into.
      flushSync(() => {
        setErrors(result.errors)
        if (result.first === 'emoji') setPicking(true)
      })
      const input = document.getElementById(result.first === 'emoji' ? `${formId}-other-emoji` : fieldId(result.first))
      input?.focus({ preventScroll: true })
      // Centered, so the field's error line stays clear of the sticky save button.
      input?.parentElement?.scrollIntoView({ block: 'center' })
      return
    }
    setSaving(true)
    setFailure(null)
    try {
      await store.saveEnvelope(result.draft, budget.today)
    } catch (error) {
      setFailure(error instanceof RecordError ? rejectionMessage(error.rejection, budget) : "that didn't save. try again")
      setSaving(false)
      return
    }
    if (original) open({ kind: 'envelope', id })
    else close(tileId(id))
  }

  return (
    <SheetDialog title={title} onClose={() => close()}>
      <form className={styles.form} noValidate onSubmit={submit}>
        {original && <p className={styles.kindLine}>{KIND_COPY[kind].noun} · the kind can't change</p>}

        <div className={styles.identity}>
          <button
            type="button"
            id={fieldId('emoji')}
            className={styles.emojiButton}
            aria-label={`choose emoji, now ${values.emoji || 'none'}`}
            aria-expanded={picking}
            aria-controls={`${formId}-emoji-picker`}
            aria-invalid={errors.emoji ? true : undefined}
            onClick={() => setPicking((p) => !p)}
          >
            <span aria-hidden="true">{values.emoji || '?'}</span>
          </button>
          <Field id={fieldId('name')} label="name" error={errors.name}>
            {(props) => (
              <input {...props} className={styles.input} value={values.name} maxLength={NAME_MAX} autoComplete="off" enterKeyHint="next" onChange={(e) => set('name')(e.target.value)} />
            )}
          </Field>
        </div>
        {picking && <EmojiPicker id={`${formId}-emoji-picker`} otherId={`${formId}-other-emoji`} value={values.emoji} error={errors.emoji} onChange={set('emoji')} />}
        {errors.emoji && !picking && <p className={styles.error}>{errors.emoji}</p>}

        {KIND_FIELDS[kind].map((name) => (
          <Field key={name} id={fieldId(name)} label={FIELD_LABELS[name]} hint={hintFor(name, values)} error={errors[name]}>
            {(props) => <KindControl name={name} control={props} value={values[name]} onChange={set(name)} />}
          </Field>
        ))}

        {failure && (
          <p className={styles.failure} role="alert">
            {failure}
          </p>
        )}
        <div className={styles.footer}>
          <button type="submit" className={styles.primary} aria-disabled={saving}>
            save
          </button>
        </div>
      </form>
    </SheetDialog>
  )
}

type ControlProps = { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: (props: ControlProps) => ReactNode }) {
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': described || undefined })}
      {hint && (
        <p id={`${id}-hint`} className={styles.hint}>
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

function KindControl({ name, control, value, onChange }: { name: KindField; control: ControlProps; value: string; onChange: (v: string) => void }) {
  const budget = useBudget()
  switch (name) {
    case 'target':
    case 'bill':
    case 'goal':
      return <MoneyInput {...control} symbol={currencySymbol(budget.settings.currency)} value={value} onChange={onChange} />
    case 'dueDay':
      return (
        <select {...control} className={styles.input} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">pick a day</option>
          {Array.from({ length: 31 }, (_, i) => (
            <option key={i} value={String(i + 1)}>
              {ordinal(i + 1)}
            </option>
          ))}
        </select>
      )
    case 'goalDate':
      return <input {...control} type="date" className={styles.input} min={addDays(budget.today, 1)} value={value} onChange={(e) => onChange(e.target.value)} />
  }
}

function MoneyInput({ symbol, value, onChange, ...props }: ControlProps & { symbol: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className={styles.money}>
      <span className={styles.symbol} aria-hidden="true">
        {symbol}
      </span>
      <input {...props} className={styles.moneyInput} inputMode="decimal" autoComplete="off" enterKeyHint="done" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

function EmojiPicker({ id, otherId, value, error, onChange }: { id: string; otherId: string; value: string; error?: string; onChange: (v: string) => void }) {
  const name = useId()
  const listed = (EMOJI_CHOICES as readonly string[]).includes(value)
  return (
    <div id={id} className={styles.picker}>
      <div role="radiogroup" aria-label="emoji" className={styles.emojiGrid}>
        {EMOJI_CHOICES.map((emoji) => (
          <label key={emoji} className={styles.emojiChoice}>
            <input type="radio" name={name} value={emoji} checked={value === emoji} onChange={() => onChange(emoji)} />
            <span>{emoji}</span>
          </label>
        ))}
      </div>
      <input
        id={otherId}
        className={styles.input}
        aria-label="other emoji"
        placeholder="or type any emoji"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${otherId}-error` : undefined}
        value={listed ? '' : value}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
      />
      {error && (
        <p id={`${otherId}-error`} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  )
}
