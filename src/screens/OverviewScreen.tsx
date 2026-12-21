// The month, and under it every transaction there is. Sheets open over it while it stays mounted, so
// closing one keeps your place.
import { useEffect, useLayoutEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { addMonths, monthOf, type LocalDate, type MonthKey } from '../budget/dates.ts'
import { BudgetContext } from '../budget/useBudget.ts'
import { EntryList } from '../history/EntryList.tsx'
import { UndoLine } from '../history/UndoLine.tsx'
import { useUndo } from '../history/useUndo.ts'
import { Calendar, MonthHeader, type Turn } from '../overview/Calendar.tsx'
import { DayPanel } from '../overview/DayPanel.tsx'
import { dayId } from '../overview/ids.ts'
import { MonthFigures } from '../overview/MonthFigures.tsx'
import { StatCards } from '../overview/StatCards.tsx'
import { usePay } from '../overview/usePay.ts'
import { REMINDER_UNDO_ID, useReminderUndo } from '../reminders/useReminderUndo.ts'
import overview from '../overview/Overview.module.css'
import controls from '../shell/controls.module.css'
import styles from '../history/History.module.css'
import { EmptyState } from './EmptyState.tsx'

const OVERVIEW_ID = 'overview'

/** The day whose panel is open. The shell holds it because + starts on it too. */
export type OverviewProps = { readonly day: LocalDate | null; readonly onDay: (day: LocalDate | null) => void }

export function OverviewScreen({ day, onDay }: OverviewProps) {
  const pay = usePay()
  const { budget } = pay
  const { thisMonth, monthRange } = budget
  const undo = useUndo({ fallback: OVERVIEW_ID })
  const reminderUndo = useReminderUndo()
  const isReminderUndo = Boolean(reminderUndo.offers ?? reminderUndo.failure)
  /** null is this month, whichever that is by now. */
  const [chosen, setChosen] = useState<MonthKey | null>(null)
  const [turned, setTurned] = useState<Turn | 0>(0)
  const month = chosen ?? thisMonth
  const view = budget.month(month)
  const selected = view.days.find((d) => d.date === day)
  const { scheduled, count } = budget.history()

  useEffect(() => () => onDay(null), [onDay])
  // Midnight on the 31st turns the page without anyone asking.
  useLayoutEffect(() => {
    if (day && monthOf(day) !== month) onDay(null)
  }, [day, month, onDay])

  const show = (next: MonthKey) => {
    setChosen(next === thisMonth ? null : next)
    setTurned(next > month ? 1 : -1)
    onDay(null)
  }
  const turn = (by: Turn) => {
    if (by < 0 ? month > monthRange.first : month < monthRange.last) show(addMonths(month, by))
  }
  const select = (date: LocalDate | null, byKeyboard: boolean) => {
    flushSync(() => onDay(date))
    const button = date === null && day && document.getElementById(dayId(day))
    if (!button) return
    button.focus({ preventScroll: true, focusVisible: byKeyboard } as FocusOptions)
    button.scrollIntoView({ block: 'nearest' })
  }

  return (
    <div id={OVERVIEW_ID} tabIndex={-1} className={styles.page} data-undo={undo.shown || isReminderUndo}>
      <BudgetContext value={budget}>
        <div className={overview.page}>
          <MonthHeader view={view} onTurn={turn} onToday={() => show(thisMonth)} />
          <StatCards view={view} pay={pay} />
          <Calendar view={view} selected={selected?.date ?? null} onSelect={select} onTurn={turn} turned={turned} />
          {selected && <DayPanel day={selected} pay={pay} onClose={(byKeyboard) => select(null, byKeyboard)} />}
          <MonthFigures view={view} />
        </div>
      </BudgetContext>
      {count + scheduled.length === 0 ? <EmptyState art="🧾" title="nothing to show yet" body="income, stuffing and spending you add show up here, newest first." /> : <EntryList title="all transactions" first={50} />}
      {/* It comes up where a pay button can be, so it waits out the second half of a double tap. */}
      {(undo.shown || isReminderUndo) && pay.phase === 'idle' && (
        <div className={styles.floating}>
          {undo.shown && <UndoLine undo={undo} />}
          {isReminderUndo && <UndoLine undo={reminderUndo} id={REMINDER_UNDO_ID} />}
        </div>
      )}
      <p className={controls.srOnly} role="status">
        {undo.said}
      </p>
    </div>
  )
}
