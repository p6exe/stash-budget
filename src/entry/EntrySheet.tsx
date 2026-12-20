// Adding and editing one expense, move or income. One dialog with two views: the form over its
// keypad, and the pot picker, which takes the whole sheet while it is open.
import { use, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { parseLocalDate, type LocalDate } from '../budget/dates.ts'
import type { Entry } from '../budget/entries.ts'
import { deleting, entryOf, flowOf, OUTSIDE, type EnvelopeId, type Pot } from '../budget/model.ts'
import { store } from '../budget/store.ts'
import { useCommit } from '../budget/useCommit.ts'
import type { Save } from '../budget/useSave.ts'
import { blankSeed } from '../envelopes/kinds.ts'
import { entryRowId, SHEET_UNDO_ID, UNDO_ID } from '../history/rows.ts'
import { potName } from '../history/words.ts'
import { EmptyState } from '../screens/EmptyState.tsx'
import controls from '../shell/controls.module.css'
import { CalendarIcon } from '../shell/icons.tsx'
import { SaveButton } from '../shell/SaveButton.tsx'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import { FrameContext, useSheets, type SheetProps } from '../shell/sheets.ts'
import { selectTab, useTab } from '../shell/tabs.ts'
import { BUDGET_CARD_ID } from '../stuffing/card.ts'
import { AmountField } from './AmountField.tsx'
import { datesAround, dayName } from './date.ts'
import { choosePot, chosenPot, FORMS, NEW_KINDS, readForm, startForm, without, type EntryForm, type FormKind, type NewKind, type PotReading, type Side } from './form.ts'
import { Keypad } from './Keypad.tsx'
import { PotPicker } from './PotPicker.tsx'
import { potSections } from './pots.ts'
import styles from './Entry.module.css'

const FORM_ID = 'entry-form'
const LINE_ID = 'entry-line'
const NOTE_MAX = 80
const potId = (side: Side) => `entry-${side}`

export function EntrySheet(props: SheetProps<'entry'>) {
  // Another tab changed the entry: "show it" starts over from what is there now.
  const [round, setRound] = useState(0)
  return <Form key={round} {...props} reload={() => setRound(round + 1)} />
}

function Form({ sheet: { start }, back, close, reload }: SheetProps<'entry'> & { reload: () => void }) {
  const saving = useCommit()
  const { budget, commit, phase, failure } = saving
  const { open } = useSheets()
  const tab = useTab()
  const { nested, place } = use(FrameContext)!
  const [original] = useState<Entry | null>(() => (start.mode === 'edit' ? (budget.entry(start.id) ?? null) : null))
  const [form, setForm] = useState<EntryForm>(() => startForm(budget, start, original))
  const [choosing, setChoosing] = useState<Side | null>(null)
  const [deleted, setDeleted] = useState(false)
  const amountField = useRef<HTMLInputElement>(null)
  const dateField = useRef<HTMLInputElement>(null)
  const set = (fields: Partial<EntryForm>) => setForm((current) => ({ ...current, ...fields }))

  if (start.mode === 'edit' && !original) {
    return (
      <SheetDialog title="transaction">
        <EmptyState art="🧾" title="this is gone" body="it was deleted in another tab." />
      </SheetDialog>
    )
  }

  const { today } = budget
  const reading = readForm(budget, form, original)
  const { next, line, pots } = reading
  const copy = FORMS[form.kind]

  const endChoosing = (side: Side, byKeyboard: boolean) => {
    flushSync(() => setChoosing(null))
    // WebKit leaves focus on the dialog when the row that had it goes away. Its ring is for keyboards.
    document.getElementById(potId(side))?.focus({ focusVisible: byKeyboard } as FocusOptions)
  }
  if (choosing) {
    const pick = (pot: Pot, byKeyboard: boolean) => {
      setForm((current) => choosePot(current, choosing, pot))
      endChoosing(choosing, byKeyboard)
    }
    return (
      <SheetDialog title={form.kind === 'move' ? `move ${choosing}` : 'choose envelope'} view="picker" onBack={() => endChoosing(choosing, true)}>
        <PotPicker sections={potSections(without(budget, original), form.kind, choosing, chosenPot(budget, form, choosing))} onPick={pick} />
      </SheetDialog>
    )
  }

  if (reading.locked && original) return <Locked entry={original} by={reading.locked} title={reading.title} {...saving} />

  const leave = () => {
    if (original) return back(entryRowId(original.id, place))
    if (nested) return back()
    const added = entryRowId(entryOf(form.id), place)
    // Added to the day that is open on the calendar, which stays where it is and shows it.
    if (place === 'day') return close(added)
    // Income is offered to be stuffed, so it goes where the card is. The rest stay on the tab, at their row.
    const to = form.kind === 'income' ? 'envelopes' : tab
    selectTab(to)
    close(to === 'envelopes' ? BUDGET_CARD_ID : added)
  }
  const press = async () => {
    switch (next.do) {
      case 'type':
        return amountField.current?.focus()
      case 'date':
        return dateField.current?.focus()
      case 'choose':
        return setChoosing(next.side)
      case 'make':
        return open({ kind: 'envelope-form', start: { mode: 'create', seed: blankSeed('variable') } })
      case 'save':
        if (await commit(next.change)) leave()
    }
  }
  const remove = async () => {
    setDeleted(true)
    if (await commit(deleting(original!.rows))) back(nested ? SHEET_UNDO_ID : UNDO_ID)
    else setDeleted(false)
  }

  const save = (
    <SaveButton type="submit" form={FORM_ID} phase={deleted ? 'idle' : phase} done={next.do === 'save' ? next.done : ''} blocked={deleted || !['save', 'choose', 'make'].includes(next.do)} aria-describedby={LINE_ID}>
      {next.label}
    </SaveButton>
  )
  return (
    <SheetDialog
      title={reading.title}
      switcher={original ? undefined : <KindSwitch kind={form.kind} onKind={(kind) => set({ kind })} />}
      initialFocus={amountField}
      dock={
        <>
          <Keypad label="amount" pad={form.pad} onPad={(pad) => set({ pad })} />
          {failure && (
            <p className={controls.failure} role="alert">
              {failure}
            </p>
          )}
          {original ? (
            <div className={styles.editing}>
              <button type="button" className={controls.secondary} aria-disabled={phase !== 'idle'} onClick={() => void remove()}>
                {deleted && phase === 'saved' ? 'deleted ✓' : 'delete'}
              </button>
              {save}
            </div>
          ) : (
            save
          )}
        </>
      }
    >
      <form
        id={FORM_ID}
        className={styles.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void press()
        }}
      >
        <div className={styles.hero}>
          <AmountField ref={amountField} size="hero" aria-label="amount" pad={form.pad} onPad={(pad) => set({ pad })} />
        </div>
        {pots.length > 0 && (
          <div className={styles.pots}>
            {pots.map((pot) => (
              <PotButton key={pot.side} reading={pot} half={pots.length > 1} onPress={() => setChoosing(pot.side)} />
            ))}
          </div>
        )}
        <div className={styles.details}>
          <label className={styles.date} data-invalid={!reading.dateOk}>
            <CalendarIcon />
            <span aria-hidden="true">{dayName(reading.date, today)}</span>
            {/* Laid over the words and see-through, so a tap opens the phone's own date picker. */}
            <input
              ref={dateField}
              type="date"
              aria-label="date"
              aria-describedby={LINE_ID}
              aria-invalid={!reading.dateOk || undefined}
              {...datesAround(today)}
              {...(form.kind === 'move' && { max: today })}
              value={reading.date}
              onChange={(e) => set({ picked: pickedDate(e.target.value) })}
            />
          </label>
          <input
            className={controls.input}
            aria-label="note"
            placeholder={copy.placeholder}
            maxLength={NOTE_MAX}
            autoComplete="off"
            enterKeyHint="done"
            value={form.note}
            onChange={(e) => set({ note: e.target.value })}
          />
        </div>
        <div className={styles.lineRow}>
          <p id={LINE_ID} className={styles.line} data-tone={line?.tone} role="status">
            {line?.words}
          </p>
          {line?.chip && (
            <button
              type="button"
              className={controls.chip}
              onClick={() => {
                if ('reload' in line.chip!) return reload()
                set({ pad: { cents: line.chip!.amount, selected: false } })
                amountField.current?.focus()
              }}
            >
              {line.chip.words}
            </button>
          )}
        </div>
        {/* The cards show it at every key. This says it once, when it starts. */}
        <p className={controls.srOnly} role="status">
          {next.do === 'save' &&
            pots
              .filter((pot) => pot.short)
              .map((pot) => `this overspends ${pot.name}`)
              .join('. ')}
        </p>
      </form>
    </SheetDialog>
  )
}

/** null is today. A cleared field means today too. */
const pickedDate = (value: string): LocalDate | null => (value ? parseLocalDate(value) : null)

/** Radios, so arrow keys work and VoiceOver says "1 of 3". */
function KindSwitch({ kind, onKind }: { kind: FormKind; onKind: (kind: NewKind) => void }) {
  return (
    <div className={styles.switch} role="radiogroup" aria-label="what to add">
      {NEW_KINDS.map((option) => (
        <label key={option} className={styles.option}>
          <input type="radio" name="kind" value={option} checked={kind === option} onChange={() => onKind(option)} />
          {option}
        </label>
      ))}
    </div>
  )
}

function PotButton({ reading: { side, pot, emoji, name, words, short, bar }, half, onPress }: { reading: PotReading; half: boolean; onPress: () => void }) {
  const label = [half ? side : 'envelope', pot ? name : 'not chosen', words].filter(Boolean).join(', ')
  return (
    <button type="button" id={potId(side)} className={styles.pot} data-half={half} data-empty={pot === null} aria-label={label} onClick={onPress}>
      {half && <span className={styles.side}>{side}</span>}
      <span className={styles.potName}>
        {emoji && <span aria-hidden="true">{emoji}</span>} {name}
      </span>
      <span className={styles.potWords} data-short={short}>
        {words}
      </span>
      {!half && <span className={styles.bar} aria-hidden="true" style={{ '--fill': bar } as CSSProperties} />}
    </button>
  )
}

/** Its money can't change while the envelope is archived, so it is shown and not a form, with the way to unlock it. */
function Locked({ entry, by, title, budget, save, phase, failure }: Save & { entry: Entry; by: EnvelopeId; title: string }) {
  const name = budget.envelope(by)!.envelope.name
  const { from, to } = flowOf(entry.rows[0])
  const facts = [
    { term: 'from', value: from === OUTSIDE ? null : potName(from, budget) },
    { term: 'to', value: to === OUTSIDE ? null : potName(to, budget) },
    { term: 'day', value: dayName(entry.date, budget.today) },
    { term: 'note', value: entry.note || null },
  ]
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
          <SaveButton type="button" phase={phase} done="it's back" onClick={() => void save(() => store.bringBackEnvelope(by))}>
            bring back {name}
          </SaveButton>
        </>
      }
    >
      <p className={styles.lockedAmount}>{budget.format(entry.amount)}</p>
      <dl className={styles.facts}>
        {facts.map(
          ({ term, value }) =>
            value && (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
      <p className={styles.lockedWhy}>{name} is archived, so its money can't change. bring it back to edit or delete this. it comes back last in its group.</p>
    </SheetDialog>
  )
}
