// What is on the day that was tapped, right under the calendar.
import { useId, useLayoutEffect, useRef } from 'react'
import type { DayView } from '../budget/derive.ts'
import { useBudget } from '../budget/useBudget.ts'
import { DAY_PANEL_ID } from '../history/rows.ts'
import controls from '../shell/controls.module.css'
import { ItemRows } from './ItemRows.tsx'
import type { Pay } from './usePay.ts'
import { dayTitle, emptyDayWords } from './words.ts'
import styles from './Overview.module.css'

export function DayPanel({ day: { date, bills, entries, reminders }, pay, onClose }: { day: DayView; pay: Pay; onClose: (byKeyboard: boolean) => void }) {
  const { today } = useBudget()
  const titleId = useId()
  const panel = useRef<HTMLElement>(null)
  // On a short screen it opens behind the tab bar.
  useLayoutEffect(() => {
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    panel.current!.scrollIntoView({ block: 'nearest', behavior: isStill ? 'auto' : 'smooth' })
  }, [date])

  const items = [...bills, ...reminders, ...entries.map((entry) => ({ kind: 'posted' as const, entry }))]
  return (
    <section ref={panel} id={DAY_PANEL_ID} tabIndex={-1} aria-labelledby={titleId} className={styles.panel}>
      <div className={styles.panelTop}>
        <h3 id={titleId} className={styles.panelTitle}>
          {dayTitle(date, today)}
        </h3>
        <button type="button" className={controls.chip} onClick={(e) => onClose(e.detail === 0)}>
          close
        </button>
      </div>
      {items.length > 0 ? <ItemRows items={items} place="day" pay={pay} labelledBy={titleId} /> : <p className={styles.words}>{emptyDayWords(date, today)}</p>}
    </section>
  )
}
