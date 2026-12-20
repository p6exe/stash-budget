// Every entry, or those that touch one pot, newest first.
import { use, useId, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Day, Entry } from '../budget/entries.ts'
import type { Pot } from '../budget/model.ts'
import { useBudget } from '../budget/useBudget.ts'
import { dayName } from '../entry/date.ts'
import controls from '../shell/controls.module.css'
import { FrameContext } from '../shell/sheets.ts'
import { EntryRow } from './EntryRow.tsx'
import { entryRowId, type ListPlace } from './rows.ts'
import styles from './History.module.css'

const MORE = 100

/** `first` is how many show before "show earlier". Whole days only, so it can be a few more. */
export function EntryList({ pot, first, title = 'transactions' }: { pot?: Pot; first: number; title?: string }) {
  const budget = useBudget()
  const frame = use(FrameContext)
  const place = frame ? 'sheet' : 'list'
  const titleId = useId()
  const [limit, setLimit] = useState(() => frame?.recall().shown ?? first)
  const { scheduled, days, count } = budget.history(pot)
  if (count + scheduled.length === 0) return null

  const shown: Day[] = []
  let out = 0
  for (const day of days) {
    if (out >= limit) break
    shown.push(day)
    out += day.entries.length
  }
  const showEarlier = () => {
    const next = days[shown.length].entries[0]
    frame?.remember({ shown: out + MORE })
    flushSync(() => setLimit(out + MORE))
    document.getElementById(entryRowId(next.id, place))?.focus({ preventScroll: true })
  }

  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.title}>
        {title}
      </h2>
      {scheduled.length > 0 && <Rows title="scheduled, not counted yet" entries={scheduled} pot={pot} place={place} />}
      {shown.map(({ date, entries }) => (
        <Rows key={date} title={dayName(date, budget.today)} entries={entries} pot={pot} place={place} />
      ))}
      {out < count && (
        <button type="button" className={`${controls.secondary} ${styles.more}`} onClick={showEarlier}>
          show earlier
        </button>
      )}
    </section>
  )
}

function Rows({ title, entries, pot, place }: { title: string; entries: readonly Entry[]; pot?: Pot; place: ListPlace }) {
  const titleId = useId()
  return (
    <div className={styles.day}>
      <h3 id={titleId} className={styles.dayTitle}>
        {title}
      </h3>
      <ul role="list" aria-labelledby={titleId} className={styles.rows}>
        {entries.map((entry) => (
          <li key={entry.id}>
            <EntryRow entry={entry} pot={pot} place={place} />
          </li>
        ))}
      </ul>
    </div>
  )
}
