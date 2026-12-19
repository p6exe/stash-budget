// Logging one movement, which today is income. Amount, date and note are what every kind of
// movement has, so the expense and move entries of Phase 4 share this layout.
import { useRef, useState } from 'react'
import { parseLocalDate, type LocalDate } from '../budget/dates.ts'
import { newMovementId } from '../budget/model.ts'
import { toAmount, ZERO } from '../budget/money.ts'
import { store } from '../budget/store.ts'
import { useSave } from '../budget/useSave.ts'
import controls from '../shell/controls.module.css'
import { CalendarIcon } from '../shell/icons.tsx'
import { SaveButton } from '../shell/SaveButton.tsx'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import type { SheetProps } from '../shell/sheets.ts'
import { selectTab } from '../shell/tabs.ts'
import { BUDGET_CARD_ID } from '../stuffing/card.ts'
import { AmountField } from './AmountField.tsx'
import { dateNote, datesAround, dayName } from './date.ts'
import { Keypad } from './Keypad.tsx'
import type { Pad } from './pad.ts'
import styles from './Entry.module.css'

const FORM_ID = 'add-entry'
const DATE_NOTE_ID = 'add-entry-date-note'
const NOTE_MAX = 80

export function AddSheet({ close }: SheetProps<'add'>) {
  const { budget, save, phase, failure } = useSave()
  // One id for this sheet's life, so a double tap or a retry writes the same income.
  const [id] = useState(newMovementId)
  const [pad, setPad] = useState<Pad>({ cents: ZERO, selected: false })
  // null is today, so a sheet left open past midnight still means today.
  const [picked, setPicked] = useState<LocalDate | null>(null)
  const [note, setNote] = useState('')
  const amountField = useRef<HTMLInputElement>(null)
  const dateField = useRef<HTMLInputElement>(null)

  const { today } = budget
  const amount = toAmount(pad.cents)
  const date = picked ?? today
  const when = dateNote(date, today)
  const scheduled = date > today

  const submit = async () => {
    if (!amount) return amountField.current?.focus()
    if (!when.ok) return dateField.current?.focus()
    if (!(await save(() => store.record(today, { kind: 'income', id, amount, date, note: note.trim() })))) return
    // The card is the offer to stuff, so go where it is. This also scrolls to the top.
    selectTab('envelopes')
    close(BUDGET_CARD_ID)
  }

  return (
    <SheetDialog
      title="add income"
      onClose={() => close()}
      initialFocus={amountField}
      dock={
        <>
          <Keypad label="amount" pad={pad} onPad={setPad} />
          {failure && (
            <p className={controls.failure} role="alert">
              {failure}
            </p>
          )}
          <SaveButton type="submit" form={FORM_ID} phase={phase} done={scheduled ? 'scheduled' : 'added'} blocked={!amount || !when.ok}>
            {amount ? `${scheduled ? 'schedule' : 'add'} ${budget.format(amount)}` : 'enter an amount'}
          </SaveButton>
        </>
      }
    >
      <form
        id={FORM_ID}
        className={styles.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className={styles.hero}>
          <AmountField ref={amountField} size="hero" aria-label="amount" pad={pad} onPad={setPad} />
        </div>
        <div className={styles.details}>
          <label className={styles.date} data-invalid={!when.ok}>
            <CalendarIcon />
            <span aria-hidden="true">{dayName(date, today)}</span>
            {/* Laid over the words and see-through, so a tap opens the phone's own date picker. */}
            <input
              ref={dateField}
              type="date"
              aria-label="date"
              aria-describedby={DATE_NOTE_ID}
              aria-invalid={!when.ok || undefined}
              {...datesAround(today)}
              value={date}
              onChange={(e) => setPicked(parseLocalDate(e.target.value))}
            />
          </label>
          <input
            className={controls.input}
            aria-label="note"
            placeholder="what's it from? (optional)"
            maxLength={NOTE_MAX}
            autoComplete="off"
            enterKeyHint="done"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <p id={DATE_NOTE_ID} className={styles.dateNote} data-invalid={!when.ok} role="status">
          {when.words}
        </p>
      </form>
    </SheetDialog>
  )
}
