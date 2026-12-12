// Tapping a tile opens this: the envelope's own sheet, with what exists today (balance, status,
// this month, settings, edit). Later phases add stuff, expense, move and history to it, so a tap
// never changes meaning.
import type { ReactNode } from 'react'
import type { EnvelopeView } from '../budget/derive.ts'
import { useBudget } from '../budget/useBudget.ts'
import { EmptyState } from '../screens/EmptyState.tsx'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import { useSheets, type SheetProps } from '../shell/sheets.ts'
import { Bar } from './EnvelopeTile.tsx'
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
      </div>
    </SheetDialog>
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
