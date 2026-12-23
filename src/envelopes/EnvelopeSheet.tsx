// Tapping a tile opens this: the envelope's balance and status, what can be done with its money,
// this month, its transactions, its settings, edit and archive.
import { useId, useState, type CSSProperties, type ReactNode } from 'react'
import { addMonths } from '../budget/dates.ts'
import type { Budget, EnvelopeView } from '../budget/derive.ts'
import { newMovementId } from '../budget/model.ts'
import { toCents } from '../budget/money.ts'
import { rejectionMessage } from '../budget/messages.ts'
import { store } from '../budget/store.ts'
import { useBudget } from '../budget/useBudget.ts'
import { useCommit, type Commit } from '../budget/useCommit.ts'
import { STILL_BEAT, useSave, type Save } from '../budget/useSave.ts'
import { coverStart, type EntryStart } from '../entry/form.ts'
import { EntryList } from '../history/EntryList.tsx'
import { SHEET_UNDO_ID } from '../history/rows.ts'
import { UndoLine } from '../history/UndoLine.tsx'
import { useUndo } from '../history/useUndo.ts'
import { AddToCalendar } from '../reminders/AddToCalendar.tsx'
import { billEvent, fileSlug } from '../reminders/ics.ts'
import { EmptyState } from '../screens/EmptyState.tsx'
import controls from '../shell/controls.module.css'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import { useSheets, type SheetProps } from '../shell/sheets.ts'
import { mainAction, payOffer } from './bill.ts'
import { BillActions } from './BillActions.tsx'
import { Bar } from './EnvelopeTile.tsx'
import { ARRANGE_ID } from './kinds.ts'
import { dateNear, monthName, ordinal, present, shortDate } from './present.ts'
import styles from './Sheets.module.css'

export function EnvelopeSheet({ sheet, close }: SheetProps<'envelope'>) {
  const saving = useSave()
  const billing = useCommit(STILL_BEAT)
  const { budget } = saving.phase === 'idle' ? billing : saving
  const { open } = useSheets()
  const undo = useUndo({ pot: sheet.id })
  const view = budget.envelope(sheet.id)
  if (!view) {
    return (
      <SheetDialog title="envelope">
        <EmptyState art="✉️" title="this envelope is gone" body="it may have changed in another tab." />
      </SheetDialog>
    )
  }

  const { envelope } = view
  const p = present(view, budget)
  const movedOut = toCents(view.added - view.putIn)
  return (
    <SheetDialog title={envelope.name} dock={undo.shown && <UndoLine undo={undo} id={SHEET_UNDO_ID} />}>
      <div className={styles.hero} data-tone={p.tone}>
        <span className={styles.heroEmoji} aria-hidden="true">
          {envelope.emoji}
        </span>
        <p className={styles.balance} style={{ '--chars': p.amount.length } as CSSProperties}>
          {p.amount}
          {p.amountNote && <span className={styles.balanceNote}> {p.amountNote}</span>}
        </p>
        <p className={styles.status}>{p.status}</p>
        <Bar value={p.bar} />
      </div>

      {!envelope.archived && <MoneyActions view={view} budget={budget} billing={billing} />}
      {view.kind === 'fixed' && !envelope.archived && (
        <div className={styles.calendar}>
          <AddToCalendar event={billEvent(view, budget)} slug={`bill-${envelope.id}`} name={fileSlug(`${envelope.name} bill`)} />
        </div>
      )}

      <Rows title="this month">
        {(view.carriedIn !== 0 || view.returned > 0) && (
          <Row
            label={`from ${monthName(addMonths(budget.thisMonth, -1))}`}
            value={budget.format(view.carriedIn)}
            note={view.returned > 0 ? `${budget.format(view.returned)} went back to ready to stuff on the 1st` : undefined}
          />
        )}
        <Row label="added" value={budget.format(view.added)} />
        {movedOut > 0 && <Row label="moved out" value={budget.format(movedOut)} />}
        <Row label="spent" value={budget.format(view.spent)} />
      </Rows>

      <div className={styles.rows}>
        <EntryList pot={envelope.id} first={5} />
      </div>

      <Rows title="settings">
        <SettingRows view={view} />
        <Row label="made" value={dateNear(envelope.createdOn, budget.today)} />
      </Rows>

      <p className={controls.srOnly} role="status">
        {undo.said}
      </p>

      <div className={styles.actions}>
        <button type="button" id="envelope-edit" className={controls.secondary} aria-haspopup="dialog" onClick={() => open({ kind: 'envelope-form', start: { mode: 'edit', id: envelope.id } })}>
          edit
        </button>
        {!envelope.archived && <Archive view={view} close={close} {...saving} />}
      </div>
    </SheetDialog>
  )
}

/** One accent button at a time: the one that answers what the balance asks for. Stuff is there only while there is money for it, as on the card. */
function MoneyActions({ view, budget, billing }: { view: EnvelopeView; budget: Budget; billing: Commit }) {
  const { open } = useSheets()
  const { balance } = view
  const { id } = view.envelope
  const canStuff = budget.ready.amount > 0
  const offer = view.kind === 'fixed' ? payOffer(view, budget) : null
  const main = mainAction(view, offer, canStuff)
  const start = (action: string, start: EntryStart) => ({
    id: `envelope-${action}`,
    className: action === main ? controls.primary : controls.secondary,
    onClick: () => open({ kind: 'entry', start }),
  })
  return (
    <div className={styles.actionsForMoney}>
      {balance < 0 && (
        <button type="button" aria-haspopup="dialog" {...start('cover', coverStart(budget, id))}>
          cover {budget.format(toCents(-balance))}
        </button>
      )}
      {view.kind === 'fixed' && <BillActions view={view} offer={offer} isMain={main === 'pay'} billing={billing} />}
      {main === 'new-date' && (
        <button type="button" id="envelope-new-date" className={controls.primary} aria-haspopup="dialog" onClick={() => open({ kind: 'envelope-form', start: { mode: 'edit', id } })}>
          set a new date
        </button>
      )}
      <div className={styles.trio}>
        <button type="button" aria-haspopup="dialog" {...start('expense', { mode: 'new', kind: 'expense', from: id })}>
          expense
        </button>
        <button type="button" aria-haspopup="dialog" {...start('move', { mode: 'new', kind: 'move', [balance > 0 ? 'from' : 'to']: id })}>
          move
        </button>
        {canStuff && (
          <button type="button" id="envelope-stuff" className={main === 'stuff' ? controls.primary : controls.secondary} aria-haspopup="dialog" onClick={() => open({ kind: 'stuff', at: id })}>
            stuff
          </button>
        )}
      </div>
    </div>
  )
}

/** No confirm step: archiving loses nothing, and arrange envelopes brings it back. */
function Archive({ view, close, budget, save, phase, failure }: Save & { view: EnvelopeView; close: (focusId?: string) => void }) {
  // One id for this sheet's life, so a retry after a lost reply never returns the money twice.
  const [returnId] = useState(newMovementId)
  const noteId = useId()
  const plan = budget.archivePlan(view.envelope.id)
  const archive = async () => {
    if (!plan.ok) return
    if (await save(() => store.archiveEnvelope(view.envelope.id, budget.today, returnId))) close(ARRANGE_ID)
  }
  const note = plan.ok
    ? `hides it from your envelopes. its history still counts.${plan.returns > 0 ? ` its ${budget.format(plan.returns)} goes back to ready to stuff.` : ''}`
    : rejectionMessage(plan.rejection, budget)
  return (
    <>
      <button type="button" className={controls.secondary} aria-disabled={!plan.ok || phase !== 'idle'} aria-describedby={noteId} onClick={() => void archive()}>
        {phase === 'saved' ? 'archived ✓' : 'archive'}
      </button>
      <p id={noteId} className={styles.actionNote}>
        {note}
      </p>
      {failure && (
        <p className={controls.failure} role="alert">
          {failure}
        </p>
      )}
    </>
  )
}

function SettingRows({ view }: { view: EnvelopeView }) {
  const { format } = useBudget()
  switch (view.kind) {
    case 'variable':
      return <Row label="monthly target" value={view.envelope.monthlyTarget ? format(view.envelope.monthlyTarget) : 'none'} />
    case 'fixed': {
      const day = view.envelope.dueDay
      return (
        <>
          <Row label="bill" value={format(view.envelope.bill)} />
          <Row label="due" value={`the ${ordinal(day)} of each month`} note={day > 28 ? "in shorter months it's the last day" : undefined} />
          <Row label="bill due" value={shortDate(view.due)} />
        </>
      )
    }
    case 'savings':
      return (
        <>
          <Row label="goal" value={format(view.envelope.goal)} />
          <Row label="by" value={shortDate(view.envelope.goalDate, undefined, { year: true })} />
          {view.pace !== 'reached' && view.pace !== 'passed' && <Row label="pace" value={`${format(view.perMonth)} a month`} />}
        </>
      )
  }
}

function Rows({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.rows}>
      <h3 className={styles.rowsTitle}>{title}</h3>
      <dl className={styles.list}>{children}</dl>
    </section>
  )
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className={styles.row}>
      <dt>{label}</dt>
      <dd>
        {value}
        {note && <span className={styles.rowNote}>{note}</span>}
      </dd>
    </div>
  )
}
