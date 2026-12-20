// The shown month: its name and the way to other months, and its days. Swiping the days sideways does
// what the arrows do.
import { useRef, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import type { LocalDate } from '../budget/dates.ts'
import type { MonthView } from '../budget/derive.ts'
import { useBudget } from '../budget/useBudget.ts'
import controls from '../shell/controls.module.css'
import { BackIcon, CheckIcon, ForwardIcon } from '../shell/icons.tsx'
import { dayId } from './ids.ts'
import { blanksBefore, dayLabel, dayMarks, monthTitle, weekdayNames } from './words.ts'
import styles from './Overview.module.css'

const MONTH_TITLE_ID = 'month-title'

export type Turn = -1 | 1

type Props = {
  readonly view: MonthView
  readonly selected: LocalDate | null
  /** null deselects. `byKeyboard` is whether a focus ring should follow. */
  readonly onSelect: (date: LocalDate | null, byKeyboard: boolean) => void
  /** Does nothing at either end. */
  readonly onTurn: (by: Turn) => void
  /** Which way the last change of month went, for the slide. 0 is no slide. */
  readonly turned: Turn | 0
}

export function MonthHeader({ view: { month }, onTurn, onToday }: Pick<Props, 'view' | 'onTurn'> & { onToday: () => void }) {
  const { thisMonth, monthRange } = useBudget()
  const toToday = () => {
    // The chip goes away with what it was for.
    document.getElementById(MONTH_TITLE_ID)?.focus({ preventScroll: true })
    onToday()
  }
  return (
    <div className={styles.header}>
      <h2 id={MONTH_TITLE_ID} tabIndex={-1} className={styles.month} aria-live="polite">
        {monthTitle(month)}
      </h2>
      {month !== thisMonth && (
        <button type="button" className={controls.chip} onClick={toToday}>
          today
        </button>
      )}
      <div className={styles.turns}>
        <button type="button" className={styles.turn} aria-label="previous month" aria-disabled={month <= monthRange.first} onClick={() => onTurn(-1)}>
          <BackIcon />
        </button>
        <button type="button" className={styles.turn} aria-label="next month" aria-disabled={month >= monthRange.last} onClick={() => onTurn(1)}>
          <ForwardIcon size={22} />
        </button>
      </div>
    </div>
  )
}

export function Calendar({ view, selected, onSelect, onTurn, turned }: Props) {
  const budget = useBudget()
  const { today, settings } = budget
  const firstColumn = { '--first': blanksBefore(view.month, settings.weekStart) + 1 } as CSSProperties
  return (
    <div className={styles.calendar} {...useSwipe(onTurn)}>
      <div className={styles.week} aria-hidden="true">
        {weekdayNames(settings.weekStart).map((name, i) => (
          <span key={i}>{name}</span>
        ))}
      </div>
      <div key={view.month} role="group" aria-labelledby={MONTH_TITLE_ID} className={styles.days} data-turned={turned} style={firstColumn}>
        {view.days.map((day) => {
          const { date } = day
          const { free, coming } = dayMarks(day, today)
          const isSelected = date === selected
          return (
            <button
              key={date}
              type="button"
              id={dayId(date)}
              className={styles.day}
              data-when={date === today ? 'today' : date < today ? 'past' : 'coming'}
              aria-label={dayLabel(day, budget)}
              aria-pressed={isSelected}
              onClick={(e) => onSelect(isSelected ? null : date, e.detail === 0)}
            >
              <span className={styles.number}>{Number(date.slice(8))}</span>
              <span className={styles.marks}>
                {free && <CheckIcon />}
                {coming && <span className={styles.dot} data-overdue={coming === 'overdue'} />}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** How far a finger goes, mostly sideways, to change the month. */
const SWIPE = 40
/** Further than this and it wasn't a tap. */
const SLOP = 10
/** Long enough for the click a browser may still send after the finger lifts. */
const CLICK_LATE = 400

/** The browser keeps vertical scrolling (touch-action) and cancels the pointer once it starts. */
function useSwipe(onSwipe: (by: Turn) => void) {
  const start = useRef<{ readonly x: number; readonly y: number } | null>(null)
  const draggedAt = useRef(-Infinity)
  return {
    onPointerDown: ({ isPrimary, clientX, clientY }: PointerEvent) => {
      draggedAt.current = -Infinity
      start.current = isPrimary ? { x: clientX, y: clientY } : null
    },
    onPointerCancel: () => {
      start.current = null
    },
    onPointerUp: ({ clientX, clientY, timeStamp }: PointerEvent) => {
      if (!start.current) return
      const dx = clientX - start.current.x
      const dy = clientY - start.current.y
      start.current = null
      if (Math.hypot(dx, dy) > SLOP) draggedAt.current = timeStamp
      if (Math.abs(dx) >= SWIPE && Math.abs(dx) > 2 * Math.abs(dy)) onSwipe(dx < 0 ? 1 : -1)
    },
    onClickCapture: (e: MouseEvent) => {
      if (e.timeStamp - draggedAt.current < CLICK_LATE) e.stopPropagation()
    },
  }
}
