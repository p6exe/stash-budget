// Tapping a tile opens this: the envelope's own sheet, with what exists today (balance, status,
// this month, settings, edit, archive). Later phases add stuff, expense, move and history to it, so a tap
// never changes meaning.
import { useId, useState, type ReactNode } from 'react'
import type { EnvelopeView } from '../budget/derive.ts'
import { newMovementId } from '../budget/model.ts'
import { toCents } from '../budget/money.ts'
import { RecordError, store } from '../budget/store.ts'
import { useBudget } from '../budget/useBudget.ts'
import { EmptyState } from '../screens/EmptyState.tsx'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import { useSheets, type SheetProps } from '../shell/sheets.ts'
import { Bar } from './EnvelopeTile.tsx'
import { ARRANGE_ID } from './kinds.ts'
import { rejectionMessage } from './messages.ts'
import { ordinal, present, shortDate } from './present.ts'
import styles from './Sheets.module.css'

export function EnvelopeSheet({ sheet, close }: SheetProps<'envelope'>) {
  const budget = useBudget()
  const { open } = useSheets()
  const view = budget.envelope(sheet.id)
  if (!view) {
    return (
      <SheetDialog title="envelope" onClose={() => close()}>
        <EmptyState art="✉️" title="this envelope is gone" body="it may have changed in another tab." />
      </SheetDialog>
    )
  }

  const { envelope } = view
  const p = present(view, budget)
  const movedOut = toCents(view.added - view.putIn)
  return (
    <SheetDialog title={envelope.name} onClose={() => close()}>
      <div className={styles.hero} data-tone={p.tone}>
        <span className={styles.heroEmoji} aria-hidden="true">
          {envelope.emoji}
        </span>
        <p className={styles.balance}>
          {p.amount}
          {p.amountNote && <span className={styles.balanceNote}> {p.amountNote}</span>}
        </p>
        <p className={styles.status}>{p.status}</p>
        <Bar value={p.bar} />
      </div>

      <Rows title="this month">
        <Row label="carried in" value={budget.format(view.carriedIn)} />
        <Row label="added" value={budget.format(view.added)} />
        {movedOut > 0 && <Row label="moved out" value={budget.format(movedOut)} />}
        <Row label="spent" value={budget.format(view.spent)} />
      </Rows>

      <Rows title="settings">
        <SettingRows view={view} />
        <Row label="made" value={shortDate(envelope.createdOn, undefined, { year: envelope.createdOn.slice(0, 4) !== budget.today.slice(0, 4) })} />
      </Rows>

      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={() => open({ kind: 'envelope-form', start: { mode: 'edit', id: envelope.id } })}>
          edit
        </button>
        {!envelope.archived && <Archive view={view} close={close} />}
      </div>
    </SheetDialog>
  )
}

/** No confirm step: archiving loses nothing, and arrange envelopes brings it back. */
function Archive({ view, close }: { view: EnvelopeView; close: (focusId?: string) => void }) {
  const budget = useBudget()
  // One id for this sheet's life, so a retry after a lost reply never returns the money twice.
  const [returnId] = useState(newMovementId)
  const [failure, setFailure] = useState<string | null>(null)
  const noteId = useId()
  const plan = budget.archivePlan(view.envelope.id)
  const archive = async () => {
    if (!plan.ok) return
    setFailure(null)
    try {
      await store.archiveEnvelope(view.envelope.id, budget.today, returnId)
      close(ARRANGE_ID)
    } catch (error) {
      setFailure(error instanceof RecordError ? rejectionMessage(error.rejection, budget) : "that didn't save. try again")
    }
  }
  const note = plan.ok
    ? `hides it from your envelopes. its history still counts.${plan.returns > 0 ? ` its ${budget.format(plan.returns)} goes back to ready to stuff.` : ''}`
    : rejectionMessage(plan.rejection, budget)
  return (
    <>
      <button type="button" className={styles.secondary} aria-disabled={!plan.ok} aria-describedby={noteId} onClick={() => void archive()}>
        archive
      </button>
      <p id={noteId} className={styles.actionNote}>
        {note}
      </p>
      {failure && (
        <p className={styles.failure} role="alert">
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
          <Row label="pace" value={view.reached ? 'goal reached' : `${format(view.perMonth)} a month`} />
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
