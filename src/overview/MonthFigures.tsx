// What the month adds up to, under its days. A part with nothing to say is left out.
import { useId, type CSSProperties, type ReactNode } from 'react'
import type { MonthView } from '../budget/derive.ts'
import { useBudget } from '../budget/useBudget.ts'
import { EnvelopeTile } from '../envelopes/EnvelopeTile.tsx'
import envelopes from '../envelopes/Envelopes.module.css'
import { monthName } from '../envelopes/present.ts'
import history from '../history/History.module.css'
import { MoneyInIcon, MoneyOutIcon } from '../shell/icons.tsx'
import { slicesOf, versusWords, type Slice } from './words.ts'
import styles from './Overview.module.css'

export function MonthFigures({ view }: { view: MonthView }) {
  const budget = useBudget()
  const { format } = budget
  const { month, moneyIn, moneyOut } = view
  const goals = month === budget.thisMonth ? budget.groups.find((g) => g.kind === 'savings')!.envelopes : []
  const versus = versusWords(view, budget)
  return (
    <>
      {(moneyIn > 0 || moneyOut > 0) && (
        <Part title={`${monthName(month)} totals`}>
          <dl className={styles.totals}>
            <Total label="money in" amount={format(moneyIn)} icon={<MoneyInIcon />} />
            <Total label="money out" amount={format(moneyOut)} icon={<MoneyOutIcon />} />
          </dl>
        </Part>
      )}
      {moneyOut > 0 && (
        <Part title="spending by envelope">
          <Donut slices={slicesOf(view, budget)} total={format(moneyOut)} />
        </Part>
      )}
      {goals.length > 0 && (
        <Part title="savings goals">
          <div className={envelopes.group}>
            <ul role="list" className={envelopes.list} data-kind="savings">
              {goals.map((goal) => (
                <li key={goal.envelope.id} className={envelopes.cell}>
                  <EnvelopeTile view={goal} />
                </li>
              ))}
            </ul>
          </div>
        </Part>
      )}
      {versus && (
        <Part title={versus.title}>
          <p className={styles.words}>{versus.words}</p>
        </Part>
      )}
    </>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className={`${history.title} ${styles.partTitle}`}>
        {title}
      </h2>
      {children}
    </section>
  )
}

/** For font sizes that shrink to fit a long amount. */
const charsOf = (text: string) => ({ '--chars': text.length }) as CSSProperties

function Total({ label, amount, icon }: { label: string; amount: string; icon: ReactNode }) {
  return (
    <div className={styles.total}>
      <dt>
        {icon}
        {label}
      </dt>
      <dd style={charsOf(amount)}>{amount}</dd>
    </div>
  )
}

/** A circle this wide is 100 around, so a share is a length along it. */
const RADIUS = 50 / Math.PI
const GAP = 0.9
/** A sliver keeps enough of itself to be seen beside its gap. */
const SLIVER = 0.4

/** The legend says everything the ring shows. */
function Donut({ slices, total }: { slices: readonly Slice[]; total: string }) {
  const gap = slices.length > 1 ? GAP : 0
  return (
    <div className={styles.spending}>
      <div className={styles.donut} aria-hidden="true">
        <svg viewBox="0 0 40 40" focusable="false">
          {slices.map(({ start, share }, i) => {
            const length = Math.max(share * 100 - gap, SLIVER)
            return <circle key={i} data-step={i} cx="20" cy="20" r={RADIUS} strokeDasharray={`${length} ${100 - length}`} strokeDashoffset={-start * 100} />
          })}
        </svg>
        <p className={styles.donutTotal} style={charsOf(total)}>
          {total}
          <span>spent</span>
        </p>
      </div>
      <ul role="list" className={styles.legend}>
        {slices.map(({ emoji, name, amount, percent }, i) => (
          <li key={i} data-step={i}>
            <span className={styles.who}>
              {emoji && <span aria-hidden="true">{emoji}</span>} {name}
            </span>{' '}
            <span className={styles.slice}>{amount}</span> <span className={styles.percent}>{percent}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
