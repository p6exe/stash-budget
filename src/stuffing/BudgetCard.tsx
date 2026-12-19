import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { LatestEntry } from '../budget/derive.ts'
import { store } from '../budget/store.ts'
import { useSave } from '../budget/useSave.ts'
import controls from '../shell/controls.module.css'
import { useSheets } from '../shell/sheets.ts'
import { BUDGET_CARD_ID, latestWords, presentCard, undoneWords, type Since } from './card.ts'
import styles from './Stuffing.module.css'

/**
 * How long the card holds still after an undo. Undoing shows the save before it, or makes the card
 * taller or shorter, all under the same finger: without this a double tap would take back two
 * saves, or press whatever moved there.
 */
const UNDONE_BEAT = 700

export function BudgetCard() {
  const { open } = useSheets()
  const { budget, save, phase, failure } = useSave(UNDONE_BEAT)
  const [said, setSaid] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const card = presentCard(budget)
  const { latest } = budget

  // Undoing the first save of the day takes its own button away.
  const pressed = useRef(false)
  useLayoutEffect(() => {
    if (phase !== 'idle' || !pressed.current) return
    pressed.current = false
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true })
  }, [phase])

  const undo = async (entry: LatestEntry) => {
    pressed.current = true
    setSaid('')
    if (await save(() => store.undo(entry.id, budget.today))) setSaid(undoneWords(entry, budget))
  }

  const urgent = card.tone === 'start' || card.tone === 'over'
  return (
    <section className={styles.card} data-tone={card.tone} aria-labelledby={BUDGET_CARD_ID}>
      <div className={styles.top}>
        <h2 id={BUDGET_CARD_ID} ref={heading} tabIndex={-1} className={styles.ready}>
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
          <button type="button" className={urgent ? controls.primary : controls.secondary} aria-haspopup="dialog" onClick={() => open({ kind: 'add', entry: 'income' })}>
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

      {latest && (
        <div className={styles.latest}>
          <span>{latestWords(latest, budget)}</span>
          <button type="button" className={styles.chip} aria-label={phase === 'saved' ? undefined : `undo: ${latestWords(latest, budget)}`} aria-disabled={phase !== 'idle'} onClick={() => void undo(latest)}>
            {phase === 'saved' ? 'undone ✓' : 'undo'}
          </button>
        </div>
      )}
      {failure && (
        <p className={`${controls.failure} ${styles.failure}`} role="alert">
          {failure}
        </p>
      )}
      <p className={controls.srOnly} role="status">
        {said}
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
