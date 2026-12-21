// Bills still to pay and entries, in one list: a day's panel and the upcoming card.
import { useId } from 'react'
import type { BillItem } from '../budget/derive.ts'
import type { Entry } from '../budget/entries.ts'
import { useBudget } from '../budget/useBudget.ts'
import { EntryRow } from '../history/EntryRow.tsx'
import history from '../history/History.module.css'
import type { ListPlace } from '../history/rows.ts'
import { AlertRow } from '../reminders/AlertRow.tsx'
import type { ReminderItem } from '../reminders/due.ts'
import controls from '../shell/controls.module.css'
import { useSheets } from '../shell/sheets.ts'
import type { Pay } from './usePay.ts'
import { billWords } from './words.ts'
import styles from './Overview.module.css'

type Item = BillItem | ReminderItem | { readonly kind: 'scheduled' | 'posted'; readonly entry: Entry }

export function ItemRows({ items, place, pay, labelledBy }: { items: readonly Item[]; place: ListPlace; pay: Pay; labelledBy: string }) {
  return (
    <ul role="list" aria-labelledby={labelledBy} className={history.rows}>
      {items.map((item) =>
        item.kind === 'bill' ? (
          <li key={`${item.envelope.id} ${item.month}`}>
            <BillRow bill={item} place={place} pay={pay} />
          </li>
        ) : item.kind === 'reminder' ? (
          <li key={`${item.reminder.id} ${item.date}`}>
            <AlertRow item={item} place={place} pay={pay} />
          </li>
        ) : (
          <li key={item.entry.id}>
            <EntryRow entry={item.entry} place={place} />
          </li>
        ),
      )}
    </ul>
  )
}

/** Tapping it opens the envelope, which can also say that last month's wasn't owed. */
function BillRow({ bill, place, pay }: { bill: BillItem; place: ListPlace; pay: Pay }) {
  const budget = useBudget()
  const { open } = useSheets()
  const shortId = useId()
  const words = billWords(bill, budget)
  const { id, name, emoji } = bill.envelope
  const isPressed = pay.pressedOn(bill, place) !== null
  const isPaid = isPressed && pay.phase === 'saved'
  return (
    <div className={styles.bill} data-overdue={bill.overdue}>
      <button type="button" className={history.row} aria-label={words.label} aria-haspopup="dialog" onClick={() => open({ kind: 'envelope', id }, place)}>
        <span className={history.emoji} aria-hidden="true">
          {emoji}
        </span>
        <span className={history.what}>
          <span className={history.name}>{name}</span>
          <span className={styles.billDetail}>{words.detail}</span>
        </span>
        <span className={history.amount}>{words.amount}</span>
      </button>
      {words.pay && (
        <button type="button" className={controls.chip} aria-label={isPaid ? undefined : words.pay} aria-describedby={words.short ? shortId : undefined} aria-disabled={pay.phase !== 'idle'} onClick={() => pay.press(bill, place)}>
          {isPaid ? 'paid ✓' : 'pay'}
        </button>
      )}
      {words.short && (
        <p id={shortId} className={styles.short}>
          {words.short}
        </p>
      )}
      {isPressed && pay.failure && (
        <p className={controls.failure} role="alert">
          {pay.failure}
        </p>
      )}
    </div>
  )
}
