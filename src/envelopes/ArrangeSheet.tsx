// Order and bring back, with buttons instead of drag so it works the same by touch, keyboard
// and VoiceOver. Each move is absolute (moveEnvelope(id, index)), so a double tap that lands
// before the list re-renders moves once.
import { useLayoutEffect, useRef, useState } from 'react'
import type { EnvelopeGroup, EnvelopeView } from '../budget/derive.ts'
import { RecordError, store } from '../budget/store.ts'
import { useBudget } from '../budget/useBudget.ts'
import { EmptyState } from '../screens/EmptyState.tsx'
import { ArrowDownIcon, ArrowUpIcon } from '../shell/icons.tsx'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import type { SheetProps } from '../shell/sheets.ts'
import { KIND_COPY } from './kinds.ts'
import { rejectionMessage } from './messages.ts'
import styles from './Sheets.module.css'

const buttonId = (view: EnvelopeView, direction: 'earlier' | 'later') => `arrange-${view.envelope.id}-${direction}`

export function ArrangeSheet({ close }: SheetProps<'arrange'>) {
  const budget = useBudget()
  const [said, setSaid] = useState('')
  const [failure, setFailure] = useState<string | null>(null)
  // The button that pressed last. When the store's change re-renders the list, React moves rows
  // and a node that moves loses focus; a bring back removes the pressed button outright. Only
  // focus that fell to nothing is taken back, so this never steals it from where the user went.
  const refocus = useRef<string | null>(null)
  useLayoutEffect(() => {
    const target = refocus.current && document.getElementById(refocus.current)
    const lost = !document.activeElement || document.activeElement === document.body || document.activeElement.tagName === 'DIALOG'
    if (target && lost) target.focus()
  })

  const run = async (change: Promise<void>, focusId: string, words: string) => {
    setFailure(null)
    try {
      await change
      refocus.current = focusId
      setSaid(words)
    } catch (error) {
      setFailure(error instanceof RecordError ? rejectionMessage(error.rejection, budget) : "that didn't save. try again")
    }
  }

  const groups = budget.groups.filter((g) => g.envelopes.length > 0)
  return (
    <SheetDialog title="arrange envelopes" onClose={() => close()}>
      {groups.length === 0 && budget.archived.length === 0 && <EmptyState art="✉️" title="nothing to arrange yet" body="make an envelope first." />}
      {groups.map((group) => (
        <GroupRows
          key={group.kind}
          group={group}
          move={(view, to) => {
            const direction = to < view.index ? 'earlier' : 'later'
            void run(store.moveEnvelope(view.view.envelope.id, to), buttonId(view.view, direction), `${view.view.envelope.name} moved to ${to + 1} of ${group.envelopes.length}`)
          }}
        />
      ))}
      {budget.archived.length > 0 && (
        <section className={styles.rows}>
          <h3 className={styles.rowsTitle}>archived</h3>
          <ul role="list" className={styles.arrangeList}>
            {budget.archived.map((view) => (
              <li key={view.envelope.id} className={styles.arrangeRow}>
                <span className={styles.arrangeEmoji} aria-hidden="true">
                  {view.envelope.emoji}
                </span>
                <span className={styles.arrangeName}>
                  {view.envelope.name}
                  <span className={styles.arrangeKind}>{KIND_COPY[view.kind].noun}</span>
                </span>
                <button
                  type="button"
                  className={styles.bringBack}
                  aria-label={`bring back ${view.envelope.name}`}
                  onClick={() =>
                    void run(store.bringBackEnvelope(view.envelope.id), buttonId(view, 'earlier'), `${view.envelope.name} is back, last in ${KIND_COPY[view.kind].group}`)
                  }
                >
                  bring back
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {failure && (
        <p className={styles.failure} role="alert">
          {failure}
        </p>
      )}
      <p className={styles.srOnly} role="status">
        {said}
      </p>
    </SheetDialog>
  )
}

type Placed = { readonly view: EnvelopeView; readonly index: number }

function GroupRows({ group, move }: { group: EnvelopeGroup; move: (placed: Placed, to: number) => void }) {
  const last = group.envelopes.length - 1
  return (
    <section className={styles.rows}>
      <h3 className={styles.rowsTitle}>{KIND_COPY[group.kind].group}</h3>
      <ol role="list" className={styles.arrangeList}>
        {group.envelopes.map((view, index) => (
          <li key={view.envelope.id} className={styles.arrangeRow}>
            <span className={styles.arrangeEmoji} aria-hidden="true">
              {view.envelope.emoji}
            </span>
            <span className={styles.arrangeName}>{view.envelope.name}</span>
            {/* aria-disabled, not disabled, so focus stays put when a move reaches the end. */}
            <button
              type="button"
              id={buttonId(view, 'earlier')}
              className={styles.moveButton}
              aria-label={`move ${view.envelope.name} earlier`}
              aria-disabled={index === 0}
              onClick={() => index > 0 && move({ view, index }, index - 1)}
            >
              <ArrowUpIcon />
            </button>
            <button
              type="button"
              id={buttonId(view, 'later')}
              className={styles.moveButton}
              aria-label={`move ${view.envelope.name} later`}
              aria-disabled={index === last}
              onClick={() => index < last && move({ view, index }, index + 1)}
            >
              <ArrowDownIcon />
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
