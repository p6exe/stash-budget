import { useId, useState } from 'react'
import { hasData, type EnvelopeGroup } from '../budget/derive.ts'
import type { EnvelopeId } from '../budget/model.ts'
import { useBudget } from '../budget/useBudget.ts'
import { AddTile, EnvelopeTile, GhostTile } from './EnvelopeTile.tsx'
import controls from '../shell/controls.module.css'
import { useSheets } from '../shell/sheets.ts'
import { NeedsYou } from '../reminders/NeedsYou.tsx'
import { BudgetCard } from '../stuffing/BudgetCard.tsx'
import { RestoredLine } from '../backup/RestoredLine.tsx'
import { InstallCard } from '../install/InstallCard.tsx'
import { ARRANGE_ID, KIND_COPY, unusedTemplates } from './kinds.ts'
import styles from './Envelopes.module.css'

/** The home screen: the budget card, then all three groups always, so no kind is ever a dead end. */
export function EnvelopesScreen() {
  const budget = useBudget()
  const { open } = useSheets()
  // What was there when the screen came up is just there. A tile that comes later settles in.
  const [known] = useState(() => new Set(budget.groups.flatMap((g) => g.envelopes.map((v) => v.envelope.id))))
  const started = budget.groups.some((g) => g.envelopes.length > 0) || budget.archived.length > 0
  return (
    <div className={styles.screen}>
      <RestoredLine />
      <InstallCard />
      <BudgetCard />
      <NeedsYou />
      {!started && (
        <div className={styles.intro}>
          <h2 className={styles.introTitle}>no envelopes yet</h2>
          <p className={styles.introBody}>envelopes give every dollar a job. tap a starter below, or make your own.</p>
          {!hasData(budget.snapshot) && (
            <button type="button" className={controls.primary} aria-haspopup="dialog" onClick={() => open({ kind: 'setup' })}>
              set up my budget
            </button>
          )}
        </div>
      )}
      {budget.groups.map((group) => (
        <Group key={group.kind} group={group} known={known} />
      ))}
      {started && (
        <button type="button" id={ARRANGE_ID} className={styles.arrange} aria-haspopup="dialog" onClick={() => open({ kind: 'arrange' })}>
          arrange envelopes
          {budget.archived.length > 0 && <span className={styles.arrangeCount}> · {budget.archived.length} archived</span>}
        </button>
      )}
    </div>
  )
}

function Group({ group, known }: { group: EnvelopeGroup; known: ReadonlySet<EnvelopeId> }) {
  const budget = useBudget()
  const headingId = useId()
  const empty = group.envelopes.length === 0
  return (
    <section className={styles.group} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        <span className={styles.title}>{KIND_COPY[group.kind].group}</span>{' '}
        {!empty && <span className={styles.total}>{budget.format(group.total)}</span>}
      </h2>
      {empty && <p className={styles.hint}>{KIND_COPY[group.kind].hint}</p>}
      {/* role="list" because WebKit drops list semantics from a list with list-style: none. */}
      <ul role="list" className={styles.list} data-kind={group.kind}>
        {group.envelopes.map((view) => (
          <li key={view.envelope.id} className={styles.cell} data-new={!known.has(view.envelope.id)}>
            <EnvelopeTile view={view} />
          </li>
        ))}
        {empty &&
          unusedTemplates(budget.groups, group.kind).map((seed) => (
            <li key={seed.name} className={styles.cell}>
              <GhostTile seed={seed} />
            </li>
          ))}
        <li className={styles.cell}>
          <AddTile kind={group.kind} />
        </li>
      </ul>
    </section>
  )
}
