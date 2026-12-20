// Two numbers about the month. Each opens what it counts, full width under the pair, one at a time.
import { useId, useState, type ReactNode } from 'react'
import type { MonthView } from '../budget/derive.ts'
import { useBudget } from '../budget/useBudget.ts'
import { UPCOMING_ID } from '../history/rows.ts'
import { CheckIcon, ChevronDownIcon } from '../shell/icons.tsx'
import { ItemRows } from './ItemRows.tsx'
import type { Pay } from './usePay.ts'
import { spendFreeWords, upcomingWords, type StatWords } from './words.ts'
import styles from './Overview.module.css'

type Card = 'free' | 'upcoming'

export function StatCards({ view, pay }: { view: MonthView; pay: Pay }) {
  const budget = useBudget()
  const [opened, setOpened] = useState<Card | null>(null)
  const id = useId()
  const contentId = { free: `${id}days`, upcoming: UPCOMING_ID }
  const words = { free: spendFreeWords(view, budget), upcoming: upcomingWords(view, budget) }
  return (
    <div className={styles.stats}>
      <Stat id={`${id}free`} words={words.free} mark={<CheckIcon />} controls={contentId.free} isOpen={opened === 'free'} onPress={() => setOpened(opened === 'free' ? null : 'free')} />
      <Stat id={`${id}upcoming`} words={words.upcoming} mark={<span className={styles.dot} />} controls={contentId.upcoming} isOpen={opened === 'upcoming'} onPress={() => setOpened(opened === 'upcoming' ? null : 'upcoming')} />
      {opened && (
        <div id={contentId[opened]} role="group" tabIndex={-1} aria-labelledby={`${id}${opened}`} className={styles.opened}>
          {words[opened].lines.length > 0 && (
            <div className={styles.words}>
              {words[opened].lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          )}
          {opened === 'upcoming' && view.upcoming.length > 0 && <ItemRows items={view.upcoming} place="upcoming" pay={pay} labelledBy={`${id}upcoming`} />}
        </div>
      )}
    </div>
  )
}

/** The mark is the one its days have in the calendar. */
function Stat({ id, words, mark, controls, isOpen, onPress }: { id: string; words: StatWords; mark: ReactNode; controls: string; isOpen: boolean; onPress: () => void }) {
  return (
    <button type="button" id={id} className={styles.stat} aria-expanded={isOpen} aria-controls={isOpen ? controls : undefined} onClick={onPress}>
      <span className={styles.count}>
        {words.count}
        <span className={styles.marks} aria-hidden="true">
          {mark}
        </span>
      </span>{' '}
      <span className={styles.statLabel}>{words.label}</span>
      <ChevronDownIcon />
    </button>
  )
}
