// Every bill's alert and every reminder, and the way to a new one. Never a dead end: with nothing in
// it, it says what reminders are for and offers the + button.
import { useId, type ReactNode } from 'react'
import type { FixedView } from '../budget/derive.ts'
import { useBudget } from '../budget/useBudget.ts'
import history from '../history/History.module.css'
import { UndoLine } from '../history/UndoLine.tsx'
import controls from '../shell/controls.module.css'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import { useSheets } from '../shell/sheets.ts'
import type { ReminderState } from './due.ts'
import { reminderRowId } from './ids.ts'
import { REMINDER_UNDO_ID, useReminderUndo } from './useReminderUndo.ts'
import { billLineWords, EMPTY_WORDS, reminderLineWords } from './words.ts'
import styles from './Reminders.module.css'

const NEW_REMINDER_ID = 'new-reminder'

export function RemindersSheet() {
  const budget = useBudget()
  const { open } = useSheets()
  const undo = useReminderUndo()
  const bills = budget.groups.flatMap((g) => g.envelopes).filter((v): v is FixedView => v.kind === 'fixed')
  const toCome = budget.reminders.filter((s) => !s.finished)
  const finished = budget.reminders.filter((s) => s.finished)
  const isEmpty = bills.length === 0 && budget.reminders.length === 0
  return (
    <SheetDialog title="reminders" dock={(undo.offers ?? undo.failure) && <UndoLine undo={undo} id={REMINDER_UNDO_ID} />}>
      <div className={styles.sheet}>
        <button type="button" id={NEW_REMINDER_ID} className={controls.primary} aria-haspopup="dialog" onClick={() => open({ kind: 'reminder-form', start: { mode: 'new' } })}>
          + new reminder
        </button>
        {isEmpty && <p className={styles.empty}>{EMPTY_WORDS}</p>}
        {bills.length > 0 && (
          <Section title="bills">
            {bills.map((view) => (
              <li key={view.envelope.id}>
                <button type="button" className={history.row} aria-haspopup="dialog" onClick={() => open({ kind: 'envelope', id: view.envelope.id })}>
                  <span className={history.emoji} aria-hidden="true">
                    {view.envelope.emoji}
                  </span>
                  <span className={history.what}>
                    <span className={history.name}>{view.envelope.name}</span>
                    <span className={styles.line}>{billLineWords(view, budget)}</span>
                  </span>
                  <span className={history.amount}>{budget.format(view.envelope.bill)}</span>
                </button>
              </li>
            ))}
          </Section>
        )}
        {toCome.length > 0 && (
          <Section title="your reminders">
            {toCome.map((state) => (
              <ReminderRow key={state.reminder.id} state={state} />
            ))}
          </Section>
        )}
        {finished.length > 0 && (
          <Section title="done">
            {finished.map((state) => (
              <ReminderRow key={state.reminder.id} state={state} />
            ))}
          </Section>
        )}
      </div>
    </SheetDialog>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className={styles.section}>
      <h3 id={titleId} className={styles.sectionTitle}>
        {title}
      </h3>
      <ul role="list" className={styles.list}>
        {children}
      </ul>
    </section>
  )
}

function ReminderRow({ state }: { state: ReminderState }) {
  const budget = useBudget()
  const { open } = useSheets()
  const { reminder } = state
  const emoji = reminder.envelopeId ? (budget.envelope(reminder.envelopeId)?.envelope.emoji ?? '🔔') : '🔔'
  return (
    <li>
      <button type="button" id={reminderRowId(reminder.id)} className={history.row} aria-haspopup="dialog" onClick={() => open({ kind: 'reminder-form', start: { mode: 'edit', id: reminder.id } })}>
        <span className={history.emoji} aria-hidden="true">
          {emoji}
        </span>
        <span className={history.what}>
          <span className={history.name}>{reminder.title}</span>
          <span className={styles.line} data-late={state.shown !== null && state.shown < budget.today}>
            {reminderLineWords(state, budget)}
          </span>
        </span>
      </button>
    </li>
  )
}
