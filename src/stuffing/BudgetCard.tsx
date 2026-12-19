import type { CSSProperties } from 'react'
import { UndoLine } from '../history/UndoLine.tsx'
import { useUndo } from '../history/useUndo.ts'
import controls from '../shell/controls.module.css'
import { useSheets } from '../shell/sheets.ts'
import { BUDGET_CARD_ID, presentCard, type Since } from './card.ts'
import styles from './Stuffing.module.css'

export function BudgetCard() {
  const { open } = useSheets()
  const undo = useUndo({ fallback: BUDGET_CARD_ID })
  const card = presentCard(undo.budget)
  const urgent = card.tone === 'start' || card.tone === 'over'
  return (
    <section className={styles.card} data-tone={card.tone} aria-labelledby={BUDGET_CARD_ID}>
      <div className={styles.top}>
        <h2 id={BUDGET_CARD_ID} tabIndex={-1} className={styles.ready}>
          <span className={styles.readyTitle}>ready to stuff</span>{' '}
          <span className={styles.readyAmount} style={{ '--chars': card.amount.length } as CSSProperties}>
            {card.amount}
          </span>
        </h2>
        {card.lines.map((line) => (
          <p key={line} className={styles.line}>
            {line}
          </p>
        ))}
        <div className={styles.buttons}>
          <button type="button" className={urgent ? controls.primary : controls.secondary} aria-haspopup="dialog" onClick={() => open({ kind: 'entry', start: { mode: 'new', kind: 'income' } })}>
            + income
          </button>
          {card.canStuff && (
            <button type="button" className={controls.primary} aria-haspopup="dialog" onClick={() => open({ kind: 'stuff' })}>
              stuff
            </button>
          )}
        </div>
      </div>

      {card.since && <SinceStuffed since={card.since} />}

      {undo.shown && (
        <div className={styles.latest}>
          <UndoLine undo={undo} />
        </div>
      )}
      <p className={controls.srOnly} role="status">
        {undo.said}
      </p>
    </section>
  )
}

function SinceStuffed({ since }: { since: Since }) {
  return (
    <div className={styles.since}>
      <p className={styles.spent}>{since.spent}</p>
      <p className={styles.line}>{since.when}</p>
      {since.parts.length > 0 && (
        <>
          <div className={styles.bar} aria-hidden="true">
            {since.parts.map(({ key, share }) => share > 0 && <span key={key} data-part={key} style={{ '--share': share } as CSSProperties} />)}
          </div>
          <ul role="list" className={styles.legend}>
            {since.parts.map(({ key, amount }) => (
              <li key={key} data-part={key}>
                {key} {amount}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
