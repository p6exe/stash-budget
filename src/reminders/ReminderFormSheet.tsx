// The one reminder form, for making and editing. Nothing is checked while typing; save checks every
// field, marks each bad one and moves focus to the first. A new one is offered to the calendar at once.
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { parseLocalDate } from '../budget/dates.ts'
import { currencySymbol } from '../budget/money.ts'
import { LEAD_DAYS, REPEATS, newReminderId, parseClockTime, type Reminder, type Timestamp } from '../budget/model.ts'
import { store } from '../budget/store.ts'
import { useBudget } from '../budget/useBudget.ts'
import { useSave } from '../budget/useSave.ts'
import sheets from '../envelopes/Sheets.module.css'
import { EmptyState } from '../screens/EmptyState.tsx'
import settings from '../settings/Settings.module.css'
import controls from '../shell/controls.module.css'
import { SaveButton } from '../shell/SaveButton.tsx'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import type { SheetProps } from '../shell/sheets.ts'
import { AddToCalendar } from './AddToCalendar.tsx'
import { readReminderForm, reminderValues, TITLE_MAX, type ReminderErrors, type ReminderField, type ReminderValues } from './form.ts'
import { fileSlug, reminderEvent } from './ics.ts'
import { reminderRowId } from './ids.ts'
import { holdReminder } from './useReminderUndo.ts'
import { LEAD_LABELS, REPEAT_LABELS, scheduleWords } from './words.ts'
import styles from './Reminders.module.css'

export function ReminderFormSheet({ sheet, back }: SheetProps<'reminder-form'>) {
  const budget = useBudget()
  const { start } = sheet
  // Held from opening, so deleting it doesn't turn the form into "gone" while it closes.
  const [original] = useState(() => (start.mode === 'edit' ? budget.reminder(start.id)?.reminder : undefined))
  if (start.mode === 'new') return <ReminderForm leave={back} />
  if (!original) {
    return (
      <SheetDialog title="reminder">
        <EmptyState art="🔔" title="this reminder is gone" body="it may have been deleted in another tab." />
      </SheetDialog>
    )
  }
  return <ReminderForm original={original} leave={back} />
}

function ReminderForm({ original, leave }: { original?: Reminder; leave: (focusId?: string) => void }) {
  const { budget, save, phase, failure } = useSave()
  const deleting = useSave()
  // Made when the form opens, so a double tap or a retry saves one reminder.
  const [id] = useState(() => original?.id ?? newReminderId())
  const [values, setValues] = useState<ReminderValues>(() => reminderValues(original, { today: budget.today, time: budget.settings.reminderTime }))
  const [errors, setErrors] = useState<ReminderErrors>({})
  const [isSaved, setSaved] = useState(false)
  const formId = useId()
  const fieldId = (field: ReminderField) => `${formId}-${field}`

  const set = <K extends keyof ReminderValues>(field: K, value: ReminderValues[K]) => {
    setValues((v) => ({ ...v, [field]: value }))
    setErrors(({ [field as ReminderField]: _cleared, ...rest }) => rest)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const result = readReminderForm(id, values, { today: budget.today, original })
    if (!result.ok) {
      flushSync(() => setErrors(result.errors))
      const input = document.getElementById(fieldId(result.first))
      input?.focus({ preventScroll: true })
      input?.parentElement?.scrollIntoView({ block: 'center' })
      return
    }
    if (!(await save(() => store.saveReminder(result.draft, budget.today)))) return
    if (original) leave(reminderRowId(id))
    else setSaved(true)
  }

  const remove = async () => {
    if (!original) return
    const gone: { row: Reminder | null } = { row: null }
    const isGone = await deleting.save(async () => {
      gone.row = await store.deleteReminder(original.id)
      if (gone.row) holdReminder({ kind: 'deleted', row: gone.row, at: Date.now() as Timestamp })
    })
    if (isGone) leave()
  }

  if (isSaved) return <Saved id={id} leave={leave} />

  const date = parseLocalDate(values.start)
  const time = parseClockTime(values.time)
  const envelopes = budget.groups.flatMap((g) => g.envelopes.map((v) => v.envelope))
  const state = original && budget.reminder(original.id)
  return (
    <SheetDialog
      title={original ? `edit ${original.title}` : 'new reminder'}
      dock={
        <>
          {(failure ?? deleting.failure) && (
            <p className={controls.failure} role="alert">
              {failure ?? deleting.failure}
            </p>
          )}
          <SaveButton type="submit" form={formId} phase={phase} done="saved">
            save
          </SaveButton>
        </>
      }
    >
      <form id={formId} className={sheets.form} noValidate onSubmit={submit}>
        <Field id={fieldId('title')} label="what" error={errors.title}>
          {(props) => <input {...props} className={controls.input} value={values.title} maxLength={TITLE_MAX * 2} autoComplete="off" enterKeyHint="next" onChange={(e) => set('title', e.target.value)} />}
        </Field>

        <Field id={fieldId('amount')} label="amount" hint="optional. with an envelope, pay spends it from there" error={errors.amount}>
          {(props) => (
            <div className={`${controls.money} ${sheets.money}`}>
              <span className={sheets.symbol} aria-hidden="true">
                {currencySymbol(budget.settings.currency)}
              </span>
              <input {...props} className={sheets.moneyInput} inputMode="decimal" autoComplete="off" enterKeyHint="done" value={values.amount} onChange={(e) => set('amount', e.target.value)} />
            </div>
          )}
        </Field>

        <Field id={fieldId('envelopeId')} label="from envelope" error={errors.envelopeId}>
          {(props) => (
            <select {...props} className={controls.input} value={values.envelopeId} onChange={(e) => set('envelopeId', e.target.value)}>
              <option value="">none</option>
              {envelopes.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.emoji} {e.name}
                </option>
              ))}
            </select>
          )}
        </Field>

        <div className={styles.pair}>
          <Field id={fieldId('start')} label="first date" error={errors.start}>
            {(props) => <input {...props} type="date" className={controls.input} value={values.start} onChange={(e) => set('start', e.target.value)} />}
          </Field>
          <Field id={fieldId('time')} label="time" error={errors.time}>
            {(props) => <input {...props} type="time" className={controls.input} value={values.time} onChange={(e) => set('time', e.target.value)} />}
          </Field>
        </div>

        <Choices label="repeat" name={`${formId}-repeat`} options={REPEATS} value={values.repeat} words={(r) => REPEAT_LABELS[r]} onChange={(r) => set('repeat', r)} />
        <Choices label="alert" name={`${formId}-lead`} options={LEAD_DAYS} value={values.leadDays} words={(l) => LEAD_LABELS[l]} onChange={(l) => set('leadDays', l)} />

        <p className={styles.schedule} role="status">
          {date && time ? scheduleWords({ start: date, repeat: values.repeat, time, leadDays: values.leadDays }) : 'pick a date and a time'}
        </p>

        {original && (
          <label className={settings.setting}>
            <span>on</span>
            <input type="checkbox" role="switch" className={settings.switch} checked={values.active} onChange={(e) => set('active', e.target.checked)} />
          </label>
        )}
      </form>

      {original && state && (
        <div className={`${sheets.actions} ${styles.actions}`}>
          <AddToCalendar event={reminderEvent(state, budget)} slug={original.id} name={fileSlug(original.title)} />
          <button type="button" className={controls.secondary} aria-disabled={deleting.phase !== 'idle'} onClick={() => void remove()}>
            {deleting.phase === 'saved' ? 'deleted ✓' : 'delete'}
          </button>
        </div>
      )}
    </SheetDialog>
  )
}

/** Right after a new one is saved: it is offered to the calendar while it is fresh in mind. */
function Saved({ id, leave }: { id: Reminder['id']; leave: (focusId?: string) => void }) {
  const budget = useBudget()
  const state = budget.reminder(id)
  if (!state) {
    return (
      <SheetDialog title="reminder">
        <EmptyState art="🔔" title="this reminder is gone" body="it may have been deleted in another tab." />
      </SheetDialog>
    )
  }
  const { reminder } = state
  return (
    <SheetDialog
      title={`${reminder.title} saved`}
      dock={
        <button type="button" className={controls.primary} onClick={() => leave(reminderRowId(id))}>
          done
        </button>
      }
    >
      <div className={styles.sheet}>
        <p className={styles.saved}>saved ✓ {scheduleWords(reminder)}</p>
        <AddToCalendar event={reminderEvent(state, budget)} slug={reminder.id} name={fileSlug(reminder.title)} />
      </div>
    </SheetDialog>
  )
}

type ControlProps = { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: (props: ControlProps) => ReactNode }) {
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div className={sheets.field}>
      <label className={sheets.label} htmlFor={id}>
        {label}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': described || undefined })}
      {hint && (
        <p id={`${id}-hint`} className={controls.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className={sheets.error}>
          {error}
        </p>
      )}
    </div>
  )
}

type ChoicesProps<T extends string | number> = {
  readonly label: string
  readonly name: string
  readonly options: readonly T[]
  readonly value: T
  readonly words: (option: T) => string
  readonly onChange: (option: T) => void
}

/** Radios as pills that wrap, for choices whose words don't fit side by side on a small phone. */
export function Choices<T extends string | number>({ label, name, options, value, words, onChange }: ChoicesProps<T>) {
  const labelId = useId()
  return (
    <div className={sheets.field}>
      <span id={labelId} className={sheets.label}>
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={labelId} className={styles.choices}>
        {options.map((option) => (
          <label key={option} className={styles.choice}>
            <input type="radio" name={name} value={option} checked={option === value} onChange={() => onChange(option)} />
            {words(option)}
          </label>
        ))}
      </div>
    </div>
  )
}
