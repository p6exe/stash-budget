// Every entry, or those that touch one pot, newest first. Tapping one opens what it was made in.
import { use, useId, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Day, Entry } from '../budget/entries.ts'
import { isEnvelopeId, type Pot } from '../budget/model.ts'
import { useBudget } from '../budget/useBudget.ts'
import { dayName } from '../entry/date.ts'
import controls from '../shell/controls.module.css'
import { FrameContext, useSheets, type Sheet } from '../shell/sheets.ts'
import { entryRowId } from './rows.ts'
import { rowWords } from './words.ts'
import styles from './History.module.css'

const MORE = 100

/** `first` is how many show before "show earlier". Whole days only, so it can be a few more. */
export function EntryList({ pot, first }: { pot?: Pot; first: number }) {
  const budget = useBudget()
  const frame = use(FrameContext)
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
    document.getElementById(entryRowId(next.id))?.focus({ preventScroll: true })
  }

  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.title}>
        transactions
      </h2>
      {scheduled.length > 0 && <Rows title="scheduled, not counted yet" entries={scheduled} pot={pot} />}
      {shown.map(({ date, entries }) => (
        <Rows key={date} title={dayName(date, budget.today)} entries={entries} pot={pot} />
      ))}
      {out < count && (
        <button type="button" className={`${controls.secondary} ${styles.more}`} onClick={showEarlier}>
          show earlier
        </button>
      )}
    </section>
  )
}

function Rows({ title, entries, pot }: { title: string; entries: readonly Entry[]; pot?: Pot }) {
  const titleId = useId()
  const budget = useBudget()
  const { open } = useSheets()
  return (
    <div className={styles.day}>
      <h3 id={titleId} className={styles.dayTitle}>
        {title}
      </h3>
      <ul role="list" aria-labelledby={titleId} className={styles.rows}>
        {entries.map((entry) => {
          const { emoji, title: name, detail, amount, label } = rowWords(entry, budget, pot)
          return (
            <li key={entry.id}>
              <button type="button" id={entryRowId(entry.id)} className={styles.row} aria-label={label} aria-haspopup="dialog" onClick={() => open(sheetFor(entry, pot))}>
                <span className={styles.emoji} aria-hidden="true">
                  {emoji}
                </span>
                <span className={styles.what}>
                  <span className={styles.name}>{name}</span>
                  {detail && <span className={styles.detail}>{detail}</span>}
                </span>
                <span className={styles.amount}>{amount}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** A stuffing opens in the stuff sheet, on the envelope whose list it was tapped in. Anything else opens in the entry form. */
function sheetFor(entry: Entry, pot?: Pot): Sheet {
  if (entry.kind !== 'stuffing') return { kind: 'entry', start: { mode: 'edit', id: entry.id } }
  return { kind: 'stuff', entry: entry.id, at: pot && isEnvelopeId(pot) ? pot : undefined }
}
