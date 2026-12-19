import type { Pot } from '../budget/model.ts'
import type { PotSection } from './pots.ts'
import styles from './Entry.module.css'

/** The body of the sheet while a pot is being chosen: one tap each, and no search, since the order is the home screen's. */
export function PotPicker({ sections, onPick }: { sections: readonly PotSection[]; onPick: (pot: Pot, byKeyboard: boolean) => void }) {
  return sections.map(({ title, rows }) => (
    <section key={title} className={styles.section} aria-label={title}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      <ul role="list" className={styles.choices}>
        {rows.map((row) => (
          <li key={row.pot}>
            <button
              type="button"
              className={styles.choice}
              aria-label={`${row.name}, ${row.words}`}
              aria-current={row.chosen || undefined}
              aria-disabled={row.blocked}
              onClick={(e) => !row.blocked && onPick(row.pot, e.detail === 0)}
            >
              <span className={styles.emoji} aria-hidden="true">
                {row.emoji}
              </span>
              <span className={styles.choiceName}>{row.name}</span>
              <span className={styles.choiceWords} data-short={row.short}>
                {row.words}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  ))
}
