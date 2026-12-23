// The one envelope form, for creating and editing. The kind comes from where it was opened and
// never shows as a field. Nothing is checked while typing; save checks every field, marks each
// bad one and moves focus to the first.
import { useId, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { currencySymbol } from '../budget/money.ts'
import { newEnvelopeId, type Envelope, type EnvelopeKind } from '../budget/model.ts'
import { store } from '../budget/store.ts'
import { useBudget } from '../budget/useBudget.ts'
import { useSave } from '../budget/useSave.ts'
import { EmptyState } from '../screens/EmptyState.tsx'
import controls from '../shell/controls.module.css'
import { SaveButton } from '../shell/SaveButton.tsx'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import type { SheetProps } from '../shell/sheets.ts'
import { Field, KindFields } from './Fields.tsx'
import { NAME_MAX, readForm, valuesOf, type FieldErrors, type FieldName, type FormValues } from './form.ts'
import { EMOJI_CHOICES, emojiName, KIND_COPY, tileId, type EnvelopeSeed } from './kinds.ts'
import styles from './Sheets.module.css'

export function EnvelopeFormSheet({ sheet, back, close }: SheetProps<'envelope-form'>) {
  const budget = useBudget()
  const { start } = sheet
  if (start.mode === 'create') return <EnvelopeForm kind={start.seed.kind} from={start.seed} leave={close} />
  const original = budget.envelope(start.id)?.envelope
  if (!original) {
    return (
      <SheetDialog title="edit envelope">
        <EmptyState art="✉️" title="this envelope is gone" body="it may have changed in another tab." />
      </SheetDialog>
    )
  }
  return <EnvelopeForm kind={original.kind} from={original} leave={() => back()} />
}

function EnvelopeForm({ kind, from, leave }: { kind: EnvelopeKind; from: EnvelopeSeed | Envelope; leave: (focusId: string) => void }) {
  const { budget, save, phase, failure } = useSave()
  const original = 'id' in from ? from : undefined
  const [id] = useState(() => original?.id ?? newEnvelopeId())
  const [title] = useState(() => (original ? `edit ${original.name}` : KIND_COPY[kind].add))
  const [values, setValues] = useState<FormValues>(() => valuesOf(from))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [picking, setPicking] = useState(false)
  const formId = useId()
  const fieldId = (field: FieldName) => `${formId}-${field}`

  const set = (field: FieldName) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }))
    setErrors(({ [field]: _cleared, ...rest }) => rest)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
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
      // Centered, so the field's error line is in view too.
      input?.parentElement?.scrollIntoView({ block: 'center' })
      return
    }
    if (!(await save(() => store.saveEnvelope(result.draft, budget.today)))) return
    leave(tileId(id))
  }

  return (
    <SheetDialog
      title={title}
      dock={
        <>
          {failure && (
            <p className={controls.failure} role="alert">
              {failure}
            </p>
          )}
          <SaveButton type="submit" form={formId} phase={phase} done="saved">
            save
          </SaveButton>
        </>
      }
    >
      <form id={formId} className={styles.form} noValidate onSubmit={submit}>
        {original && <p className={styles.kindLine}>{KIND_COPY[kind].noun} · the kind can't change</p>}

        <div className={styles.identity}>
          <button
            type="button"
            id={fieldId('emoji')}
            className={styles.emojiButton}
            aria-label={`choose emoji, now ${emojiName(values.emoji) || 'none'}`}
            aria-expanded={picking}
            aria-controls={`${formId}-emoji-picker`}
            aria-invalid={errors.emoji ? true : undefined}
            onClick={() => setPicking((p) => !p)}
          >
            <span aria-hidden="true">{values.emoji || '?'}</span>
          </button>
          <Field id={fieldId('name')} label="name" error={errors.name}>
            {(props) => (
              <input {...props} className={controls.input} value={values.name} maxLength={NAME_MAX} autoComplete="off" enterKeyHint="next" onChange={(e) => set('name')(e.target.value)} />
            )}
          </Field>
        </div>
        {picking && <EmojiPicker id={`${formId}-emoji-picker`} otherId={`${formId}-other-emoji`} value={values.emoji} error={errors.emoji} onChange={set('emoji')} />}
        {errors.emoji && !picking && <p className={styles.error}>{errors.emoji}</p>}

        <KindFields kind={kind} values={values} errors={errors} idOf={fieldId} symbol={currencySymbol(budget.settings.currency)} onChange={set} />
      </form>
    </SheetDialog>
  )
}

function EmojiPicker({ id, otherId, value, error, onChange }: { id: string; otherId: string; value: string; error?: string; onChange: (v: string) => void }) {
  const name = useId()
  const listed = EMOJI_CHOICES.some(([emoji]) => emoji === value)
  return (
    <div id={id} className={styles.picker}>
      <div role="radiogroup" aria-label="emoji" className={styles.emojiGrid}>
        {EMOJI_CHOICES.map(([emoji, words]) => (
          <label key={emoji} className={styles.emojiChoice}>
            <input type="radio" name={name} value={emoji} aria-label={words} checked={value === emoji} onChange={() => onChange(emoji)} />
            <span aria-hidden="true">{emoji}</span>
          </label>
        ))}
      </div>
      <input
        id={otherId}
        className={controls.input}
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
