// Every sentence about an entry. The card's last line, the lists and undo all read the same words.
import { sameRows } from '../budget/change.ts'
import type { LocalDate } from '../budget/dates.ts'
import type { Budget } from '../budget/derive.ts'
import { effectOn, entryFrom, type Entry } from '../budget/entries.ts'
import { READY, entryOf, flowOf, isEnvelopeId, type EnvelopeId, type Pot, type Receipt } from '../budget/model.ts'
import { toCents, ZERO, type Cents } from '../budget/money.ts'
import { dateNear } from '../envelopes/present.ts'

type Context = Pick<Budget, 'format' | 'today' | 'envelope' | 'balance'>

/** "groceries", "gym (archived)", "ready to stuff". */
export function potName(pot: Pot, { envelope }: Pick<Budget, 'envelope'>): string {
  if (pot === READY) return 'ready to stuff'
  const found = envelope(pot)!.envelope
  return found.archived ? `${found.name} (archived)` : found.name
}

/** The two ends of a move, which is always one row. */
export function moveEnds(entry: Extract<Entry, { kind: 'move' }>): { readonly from: Pot; readonly to: Pot } {
  return flowOf(entry.rows[0]) as { from: Pot; to: Pot }
}

const day = (entry: Entry, today: LocalDate, locale?: string) => dateNear(entry.date, today, locale)

/** "$42.10 from groceries", "$50.00 from eating out to groceries", "$1,000.00 into 4 envelopes". */
function what(entry: Entry, budget: Context): string {
  const amount = budget.format(entry.amount)
  const name = (pot: Pot) => potName(pot, budget)
  switch (entry.kind) {
    case 'income':
      return amount
    case 'expense':
      return `${amount} from ${name(entry.rows[0].from)}`
    case 'refund':
      return `${amount} back to ${name(entry.rows[0].to)}`
    case 'move': {
      const { from, to } = moveEnds(entry)
      return `${amount} from ${name(from)} to ${name(to)}`
    }
    case 'stuffing':
      return `${amount} into ${entry.rows.length === 1 ? name(entry.rows[0].to) : `${entry.rows.length} envelopes`}`
  }
}

const VERBS: { readonly [K in Entry['kind']]: string } = { income: 'added', expense: 'spent', refund: 'refunded', move: 'moved', stuffing: 'put' }

/**
 * "spent $42.10 from groceries", "added $2,000.00", "put $1,000.00 into 4 envelopes", "scheduled
 * $12.50 from phone bill for dec 28". A day before today is added: ", dated dec 18".
 */
export function entryWords(entry: Entry, budget: Context, locale?: string): string {
  if (entry.date > budget.today) return `scheduled ${what(entry, budget)} for ${day(entry, budget.today, locale)}`
  return `${VERBS[entry.kind]} ${what(entry, budget)}${entry.date < budget.today ? `, dated ${day(entry, budget.today, locale)}` : ''}`
}

const entryIn = (rows: Receipt['now']): Entry | null => (rows.length > 0 ? entryFrom(entryOf(rows[0].id), rows) : null)

/**
 * What a save did, beside the button that takes it back. Adding reads as the entry. Otherwise
 * "deleted $42.10 from groceries" or "changed to $20.00 from groceries", and what that left short.
 */
export function receiptWords(receipt: Receipt, budget: Context, locale?: string): string {
  const was = entryIn(receipt.was)
  const now = entryIn(receipt.now)
  if (!was) return entryWords(now!, budget, locale)
  const dated = (entry: Entry) => (entry.date === budget.today ? '' : `, ${entry.date > budget.today ? 'scheduled for' : 'dated'} ${day(entry, budget.today, locale)}`)
  const says = !now ? `deleted ${whatWas(was, budget)}` : onlyNote(receipt) ? `changed the note on ${whatWas(now, budget)}` : `changed to ${whatWas(now, budget)}${dated(now)}`
  const pots = new Set([...receipt.was, ...receipt.now].flatMap((m) => Object.values(flowOf(m))).filter((a): a is Pot => a === READY || isEnvelopeId(a)))
  return [says, ...[...pots].filter((pot) => budget.balance(pot) < 0).map((pot) => shortWords(pot, budget))].join('. ')
}

/** `what` away from its verb, where a bare amount wouldn't say it was income. */
const whatWas = (entry: Entry, budget: Context) => `${what(entry, budget)}${entry.kind === 'income' ? ' of income' : ''}`

const onlyNote = ({ was, now }: Receipt) => sameRows(now.map((m) => ({ ...m, note: '' })), was.map((m) => ({ ...m, note: '' })))

/** "groceries is overspent by $5.00", "ready to stuff is $300.00 short". */
function shortWords(pot: Pot, budget: Context): string {
  const by = budget.format(toCents(-budget.balance(pot)))
  return pot === READY ? `ready to stuff is ${by} short` : `${potName(pot, budget)} is overspent by ${by}`
}

/** Spoken once an undo is done. */
export function undoneWords(receipt: Receipt, budget: Context): string {
  const was = entryIn(receipt.was)
  const now = entryIn(receipt.now)
  if (was && !now) return `undone. ${whatWas(was, budget)} is back`
  if (was) return onlyNote(receipt) ? 'undone. the note is as it was' : `undone. it's ${whatWas(was, budget)} again`
  const amount = budget.format(now!.amount)
  if (now!.date > budget.today) return `undone. ${amount} is no longer scheduled`
  switch (now!.kind) {
    case 'income':
      return `undone. ${amount} is taken back out of ready to stuff`
    case 'stuffing':
      return `undone. ${amount} is ready to stuff again`
    case 'expense':
      return `undone. ${amount} is back in ${potName(now!.rows[0].from, budget)}`
    case 'refund':
      return `undone. ${amount} is taken back out of ${potName(now!.rows[0].to, budget)}`
    case 'move':
      return `undone. ${amount} is back in ${potName(moveEnds(now!).from, budget)}`
  }
}

export type RowWords = {
  readonly emoji: string
  readonly title: string
  /** The note, "rent, groceries and 2 more", or "counts from dec 24" for a scheduled one. */
  readonly detail: string | null
  /** Signed for what it does to `pot`. In the whole list income is +, an expense −, a move or stuffing unsigned. */
  readonly amount: string
  /** The row's accessible name, a sentence. */
  readonly label: string
}

/** One row of a list: of the whole budget, or as `pot` sees it. */
export function rowWords(entry: Entry, budget: Context, pot?: Pot, locale?: string): RowWords {
  const { title, detail, effect } = pot ? seenFrom(pot, entry, budget) : seenWhole(entry, budget)
  const counts = entry.date > budget.today ? `counts from ${day(entry, budget.today, locale)}` : null
  const note = entry.note || null
  const share = pot && pot !== READY && entry.kind === 'stuffing' && entry.rows.length > 1 ? `, ${budget.format(effect)} of it into ${potName(pot, budget)}` : ''
  const sign = effect > 0 ? '+' : effect < 0 ? '−' : ''
  return {
    emoji: emojiOf(entry, budget, pot),
    title,
    detail: [counts, detail, note].filter(Boolean).join(' · ') || null,
    amount: `${sign}${budget.format(effect === 0 ? entry.amount : toCents(Math.abs(effect)))}`,
    label: `${entryWords(entry, budget, locale)}${share}${note ? `, ${note}` : ''}`,
  }
}

type Seen = { readonly title: string; readonly detail: string | null; readonly effect: Cents }

function seenWhole(entry: Entry, budget: Context): Seen {
  const name = (pot: Pot) => potName(pot, budget)
  switch (entry.kind) {
    case 'income':
      return { title: 'income', detail: null, effect: entry.amount }
    case 'expense':
      return { title: name(entry.rows[0].from), detail: null, effect: toCents(-entry.amount) }
    case 'refund':
      return { title: name(entry.rows[0].to), detail: 'refund', effect: entry.amount }
    case 'move': {
      const { from, to } = moveEnds(entry)
      return { title: `${name(from)} → ${name(to)}`, detail: 'moved', effect: ZERO }
    }
    case 'stuffing':
      return { ...stuffed(entry, budget), effect: ZERO }
  }
}

function seenFrom(pot: Pot, entry: Entry, budget: Context): Seen {
  const effect = effectOn(entry, pot)
  switch (entry.kind) {
    case 'income':
      return { title: 'income', detail: null, effect }
    case 'expense':
      return { title: 'spent', detail: null, effect }
    case 'refund':
      return { title: 'refund', detail: null, effect }
    case 'move': {
      const { from, to } = moveEnds(entry)
      return { title: to === pot ? `from ${potName(from, budget)}` : `to ${potName(to, budget)}`, detail: 'moved', effect }
    }
    case 'stuffing':
      return pot === READY ? { ...stuffed(entry, budget), effect } : { title: 'stuffed', detail: entry.rows.length > 1 ? `part of ${what(entry, budget)}` : null, effect }
  }
}

function stuffed(entry: Extract<Entry, { kind: 'stuffing' }>, budget: Context): Pick<Seen, 'title' | 'detail'> {
  const names = entry.rows.toSorted((a, b) => b.amount - a.amount).map((m) => potName(m.to, budget))
  if (names.length === 1) return { title: `stuffed ${names[0]}`, detail: null }
  const listed = names.length <= 3 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`
  return { title: `stuffed ${names.length} envelopes`, detail: listed }
}

export const READY_EMOJI = '💰'

function emojiOf(entry: Entry, { envelope }: Pick<Budget, 'envelope'>, pot?: Pot): string {
  const of = (p: Pot) => (p === READY ? READY_EMOJI : envelope(p as EnvelopeId)!.envelope.emoji)
  switch (entry.kind) {
    case 'income':
      return READY_EMOJI
    case 'expense':
      return of(entry.rows[0].from)
    case 'refund':
      return of(entry.rows[0].to)
    case 'move': {
      const { from, to } = moveEnds(entry)
      return of(to === pot ? from : to)
    }
    case 'stuffing':
      return entry.rows.length === 1 && pot !== entry.rows[0].to ? of(entry.rows[0].to) : '✉️'
  }
}
