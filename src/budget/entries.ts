// The ledger as a person remembers it: one entry per save. A stuffing wrote a row per envelope and
// is still one entry. The list, the card's last line, undo and the edit sheets all speak in these.
import type { LocalDate } from './dates.ts'
import { sum, toCents, type Cents } from './money.ts'
import { entryOf, flowOf, isStuffing, type EntryId, type Expense, type Income, type Move, type Movement, type Pot, type Refund, type Stuff, type Timestamp } from './model.ts'

type EntryAs<K extends string, M extends Movement> = {
  readonly kind: K
  readonly id: EntryId
  readonly date: LocalDate
  readonly recordedAt: Timestamp
  readonly note: string
  /** The rows' sum. Never signed: see effectOn. */
  readonly amount: Cents
  /** Never empty. Exactly what Change.was takes. */
  readonly rows: readonly M[]
}

/** `move` covers ready → envelope too, which is stored as one `stuff` row. */
export type Entry =
  | EntryAs<'income', Income>
  | EntryAs<'expense', Expense>
  | EntryAs<'refund', Refund>
  | EntryAs<'move', Move | Stuff>
  | EntryAs<'stuffing', Stuff>

export type Day = { readonly date: LocalDate; readonly entries: readonly Entry[] }

export type History = {
  /** Dated after today, the soonest first. They count for nothing yet. */
  readonly scheduled: readonly Entry[]
  /** Today and before, newest day first, and in a day the last one saved first. */
  readonly days: readonly Day[]
  /** How many entries `days` holds. */
  readonly count: number
}

/** Rows grouped by entryOf, in the ledger's order. */
export function entriesOf(ledger: readonly Movement[]): readonly Entry[] {
  const groups = new Map<EntryId, Movement[]>()
  for (const m of ledger) {
    const id = entryOf(m.id)
    const rows = groups.get(id)
    if (rows) rows.push(m)
    else groups.set(id, [m])
  }
  return Array.from(groups, ([id, rows]) => entryFrom(id, rows))
}

/** One save's rows as an entry. */
export function entryFrom(id: EntryId, rows: readonly Movement[]): Entry {
  const [first] = rows
  const kind = isStuffing(first) ? 'stuffing' : first.kind === 'stuff' ? 'move' : first.kind
  return { kind, id, date: first.date, recordedAt: first.recordedAt, note: first.note, amount: sum(rows.map((m) => m.amount)), rows } as Entry
}

export function touches(entry: Entry, pot: Pot): boolean {
  return entry.rows.some((m) => Object.values(flowOf(m)).includes(pot))
}

/** `entries` in the ledger's order. */
export function historyOf(entries: readonly Entry[], today: LocalDate, pot?: Pot): History {
  const shown = pot ? entries.filter((e) => touches(e, pot)) : entries
  const posted = shown.filter((e) => e.date <= today)
  const days: { date: LocalDate; entries: Entry[] }[] = []
  for (const e of posted.toReversed()) {
    const day = days.at(-1)
    if (day?.date === e.date) day.entries.push(e)
    else days.push({ date: e.date, entries: [e] })
  }
  return { scheduled: shown.filter((e) => e.date > today), days, count: posted.length }
}

/** The last one written, by recordedAt. */
export function newestOf<M extends Movement>(ledger: readonly M[]): M | null {
  return ledger.reduce<M | null>((best, m) => (best && best.recordedAt > m.recordedAt ? best : m), null)
}

/** What an entry does to one pot, signed: a $200 stuffing that gave groceries $50 is +$50 there and −$200 in ready. */
export function effectOn(entry: Entry, pot: Pot): Cents {
  let total = 0
  for (const m of entry.rows) {
    const { from, to } = flowOf(m)
    if (to === pot) total += m.amount
    if (from === pot) total -= m.amount
  }
  return toCents(total)
}
