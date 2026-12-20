// The entry form without its pixels: what is filled in, and everything the sheet says about it.
// Pure, so every sentence, balance and button state is a table test. EntrySheet renders a Reading
// and decides nothing.
import { sameRows, tryChange, type Trial } from '../budget/change.ts'
import type { LocalDate } from '../budget/dates.ts'
import type { Budget } from '../budget/derive.ts'
import type { Entry } from '../budget/entries.ts'
import { rejectionMessage } from '../budget/messages.ts'
import { deleting, flowOf, isEnvelopeId, moneyMove, newMovementId, READY, type Change, type EntryId, type EnvelopeId, type MovementDraft, type MovementId, type Pot } from '../budget/model.ts'
import { positivePart, toAmount, toCents, ZERO, type Amount } from '../budget/money.ts'
import { potName, READY_EMOJI } from '../history/words.ts'
import { dateNote } from './date.ts'
import type { Pad } from './pad.ts'

/** The kinds + offers, in the switcher's order. */
export const NEW_KINDS = ['expense', 'move', 'income'] as const
export type NewKind = (typeof NEW_KINDS)[number]
/** Nothing makes a refund, but a restored backup may hold one. A stuffing opens in the stuff sheet. */
export type FormKind = NewKind | 'refund'

export type Side = 'from' | 'to'

/** Every difference between the kinds that the sheet cares about. Another kind is another row. */
export const FORMS: {
  readonly [K in FormKind]: {
    /** The pots it asks for, in screen order. */
    readonly sides: readonly Side[]
    readonly add: string
    readonly edit: string
    readonly verb: string
    readonly done: string
    readonly placeholder: string
  }
} = {
  expense: { sides: ['from'], add: 'add expense', edit: 'edit expense', verb: 'spend', done: 'spent', placeholder: 'what was it for? (optional)' },
  move: { sides: ['from', 'to'], add: 'move money', edit: 'edit move', verb: 'move', done: 'moved', placeholder: "what's it for? (optional)" },
  income: { sides: [], add: 'add income', edit: 'edit income', verb: 'add', done: 'added', placeholder: "what's it from? (optional)" },
  refund: { sides: ['to'], add: 'add refund', edit: 'edit refund', verb: 'add', done: 'added', placeholder: 'what came back? (optional)' },
}

/** Where a form starts. Without a kind it is an expense once there is money in envelopes, and income before. */
export type EntryStart =
  | { readonly mode: 'new'; readonly kind?: NewKind; readonly from?: Pot; readonly to?: Pot; readonly amount?: Amount; readonly date?: LocalDate }
  | { readonly mode: 'edit'; readonly id: EntryId }

/** Moves exactly what `pot` is short of into it: from ready to stuff if that has enough, else the person picks. */
export function coverStart(budget: Budget, pot: Pot): EntryStart {
  const amount = toAmount(positivePart(toCents(-budget.balance(pot)))) ?? undefined
  const from = pot !== READY && amount && budget.ready.amount >= amount ? READY : undefined
  return { mode: 'new', kind: 'move', from, to: pot, amount }
}

/** One for all kinds, so switching loses nothing: a kind doesn't read the fields it has no use for. */
export type EntryForm = {
  /** One for the form's life, so a double tap or a retry writes the same row. */
  readonly id: MovementId
  readonly kind: FormKind
  readonly pad: Pad
  /** null is today, so a sheet left open past midnight still means today. */
  readonly picked: LocalDate | null
  readonly note: string
  /** Chosen by the person or by what opened the form. null is not chosen. */
  readonly from: Pot | null
  readonly to: Pot | null
  /** What an expense comes from until an envelope is chosen: the last one spent from, or the only one there is. */
  readonly suggested: EnvelopeId | null
}

const activeIn = (budget: Budget): readonly EnvelopeId[] => budget.groups.flatMap((g) => g.envelopes.map((v) => v.envelope.id))

export function startForm(budget: Budget, start: EntryStart, original: Entry | null): EntryForm {
  const active = activeIn(budget)
  if (original) {
    const [row] = original.rows
    const { from, to } = flowOf(row)
    const pot = (account: typeof from) => (account === READY || isEnvelopeId(account) ? account : null)
    return { id: row.id, kind: original.kind as FormKind, pad: { cents: row.amount, selected: true }, picked: row.date, note: row.note, from: pot(from), to: pot(to), suggested: null }
  }
  const { kind, from = null, to = null, amount, date } = start.mode === 'new' ? start : {}
  return {
    id: newMovementId(),
    kind: kind ?? (budget.everFunded && active.length > 0 ? 'expense' : 'income'),
    pad: { cents: amount ?? ZERO, selected: amount !== undefined },
    picked: date && date !== budget.today ? date : null,
    note: '',
    from,
    to,
    suggested: budget.lastSpentFrom ?? (active.length === 1 ? active[0] : null),
  }
}

/** Choosing the pot that is already on the other side swaps the two, so a move to itself can't be made. */
export function choosePot(form: EntryForm, side: Side, pot: Pot): EntryForm {
  const other = side === 'from' ? 'to' : 'from'
  return { ...form, [side]: pot, ...(form[other] === pot && { [other]: form[side] }) }
}

/** The pot on one side as the form's kind reads it. One archived in another tab since is not chosen any more. */
export function chosenPot(budget: Budget, form: EntryForm, side: Side): Pot | null {
  const usable = (pot: Pot | null) => pot !== null && (pot === READY ? form.kind === 'move' : budget.envelope(pot)?.envelope.archived === false)
  const pot = form[side]
  if (usable(pot)) return pot
  return form.kind === 'expense' && side === 'from' && usable(form.suggested) ? form.suggested : null
}

export type PotReading = {
  readonly side: Side
  readonly pot: Pot | null
  readonly emoji: string
  readonly name: string
  /** The balance with this entry in it: "$57.90 left", "overspent by $12.00", "will have $62.00". */
  readonly words: string
  /** Below zero, or not enough to move. Colors the words, which say it too. */
  readonly short: boolean
  /** What is left of what it had this month, 0..1. */
  readonly bar: number
}

/** The one line under the fields. The chip is the way out of a refusal. */
export type Line = {
  readonly words: string
  readonly tone: 'plain' | 'danger'
  readonly chip?: { readonly words: string; readonly amount: Amount } | { readonly words: string; readonly reload: true }
}

/** What the main button does next. It always says it, so nothing else has to point at what is missing. */
export type Next =
  | { readonly do: 'type' | 'date' | 'make' | 'nothing'; readonly label: string }
  | { readonly do: 'choose'; readonly label: string; readonly side: Side }
  | { readonly do: 'save'; readonly label: string; readonly done: string; readonly change: Change }

export type Reading = {
  readonly title: string
  /** The day it would be saved for. A move is never after today, so a coming day picked for an expense reads as today there. */
  readonly date: LocalDate
  readonly dateOk: boolean
  readonly pots: readonly PotReading[]
  readonly line: Line | null
  readonly next: Next
  /** An entry of an archived envelope: shown, but nothing about it can change until this is brought back. */
  readonly locked: EnvelopeId | null
}

/** The first archived envelope in an entry, which locks it. */
export function lockedBy(budget: Budget, entry: Entry): EnvelopeId | null {
  return entry.rows.flatMap((m) => Object.values(flowOf(m))).filter(isEnvelopeId).find((id) => budget.envelope(id)?.envelope.archived) ?? null
}

/** The budget as if `entry` had never been saved: what an edit's balances start from. */
export function without(budget: Budget, entry: Entry | null): Budget {
  return entry ? tryChange(budget, deleting(entry.rows)).after : budget
}

const CHOOSE: { readonly [K in Side]: string } = { from: 'choose where from', to: 'choose where to' }

/**
 * `original` is the entry as it was when the sheet opened, null for a new one. Balances, refusals and
 * the words about what ends below zero all come from one tryChange.
 */
export function readForm(budget: Budget, form: EntryForm, original: Entry | null, locale?: string): Reading {
  const { today, format } = budget
  const copy = FORMS[form.kind]
  const picked = form.picked ?? today
  const movedToToday = form.kind === 'move' && picked > today
  const date = movedToToday ? today : picked
  const when = original?.date === date ? { ok: true, words: '' } : dateNote(date, today, locale)
  const amount = toAmount(form.pad.cents)
  const pots = copy.sides.map((side) => ({ side, pot: chosenPot(budget, form, side) }))
  const missing = pots.find(({ pot }) => pot === null)

  const stored = original && budget.entry(original.id)
  const stale = original !== null && !(stored && sameRows(original.rows, stored.rows))

  const draft = amount && !missing ? draftOf(form, amount, date, pots) : null
  const change = draft && { was: original?.rows ?? [], now: [draft] }
  const trial = change && when.ok && !stale ? tryChange(budget, change) : null
  const rejection = trial?.rejection ?? null
  const after = trial && !rejection ? trial.after : without(budget, stale ? null : original)

  const reading = {
    title: original ? copy.edit : copy.add,
    date,
    dateOk: when.ok,
    pots: pots.map(({ side, pot }) => readPot(side, pot, after, form.kind, { live: trial !== null && !rejection, refused: rejection?.reason === 'not-enough' && rejection.from === pot })),
    locked: original && lockedBy(budget, original),
  }
  const say = (line: Line | null, next: Next): Reading => ({ ...reading, line, next })
  const danger = (words: string, chip?: Line['chip']): Line => ({ words, tone: 'danger', chip })

  if (stale) {
    const gone = !stored
    return say(danger(rejectionMessage({ reason: 'changed-elsewhere', gone }, budget), gone ? undefined : { words: 'show it', reload: true }), { do: 'nothing', label: gone ? 'nothing to save' : 'changed in another tab' })
  }
  if (copy.sides.length > 0 && activeIn(budget).length === 0) return say(null, { do: 'make', label: 'make an envelope first' })

  const scheduled = date > today
  const line: Line | null = !when.ok
    ? danger(when.words)
    : rejection?.reason === 'not-enough'
      ? danger(rejectionMessage(rejection, budget), rejection.has > 0 ? { words: `move all ${format(rejection.has)}`, amount: toAmount(rejection.has)! } : undefined)
      : rejection
        ? danger(rejectionMessage(rejection, budget))
        : (shortLine(trial, pots, budget) ?? plainLine(movedToToday ? "moves can't be dated ahead, so this one is today" : when.words))

  if (!amount) return say(line, { do: 'type', label: 'enter an amount' })
  if (missing) return say(line, { do: 'choose', side: missing.side, label: copy.sides.length === 1 ? 'choose an envelope' : CHOOSE[missing.side] })
  if (!when.ok) return say(line, { do: 'date', label: 'pick another date' })
  if (rejection) return say(line, { do: 'nothing', label: rejection.reason === 'not-enough' ? 'not enough to move' : "can't save this" })
  if (original && sameRows([draft!], original.rows)) return say(line, { do: 'nothing', label: 'no changes yet' })
  if (original) return say(line, { do: 'save', label: 'save changes', done: 'saved', change: change! })
  return say(line, { do: 'save', label: `${scheduled ? 'schedule' : copy.verb} ${format(amount)}`, done: scheduled ? 'scheduled' : copy.done, change: change! })
}

const plainLine = (words: string): Line | null => (words ? { words, tone: 'plain' } : null)

/** A pot this leaves short that has no card of its own to say so. */
function shortLine(trial: Trial | null, pots: readonly { readonly pot: Pot | null }[], budget: Budget): Line | null {
  const hidden = trial?.shorts.find(({ pot }) => !pots.some((shown) => shown.pot === pot))
  if (!hidden) return null
  const by = budget.format(toCents(-trial!.after.balance(hidden.pot)))
  return { tone: 'danger', words: hidden.pot === READY ? `ready to stuff will be ${by} short` : `${potName(hidden.pot, budget)} will be overspent by ${by}` }
}

function draftOf(form: EntryForm, amount: Amount, date: LocalDate, pots: readonly { readonly side: Side; readonly pot: Pot | null }[]): MovementDraft | null {
  const common = { id: form.id, amount, date, note: form.note.trim() }
  const at = (side: Side) => pots.find((p) => p.side === side)!.pot!
  switch (form.kind) {
    case 'income':
      return { kind: 'income', ...common }
    case 'expense':
      return { kind: 'expense', ...common, from: at('from') as EnvelopeId }
    case 'refund':
      return { kind: 'refund', ...common, to: at('to') as EnvelopeId }
    case 'move':
      return moneyMove({ ...common, from: at('from'), to: at('to') })
  }
}

function readPot(side: Side, pot: Pot | null, after: Budget, kind: FormKind, { live, refused }: { live: boolean; refused: boolean }): PotReading {
  if (pot === null) return { side, pot, emoji: '', name: kind === 'move' ? 'choose' : 'choose an envelope', words: '', short: false, bar: 0 }
  const balance = after.balance(pot)
  const view = pot === READY ? null : after.envelope(pot)!
  const amount = after.format(toCents(Math.abs(balance)))
  const words = balance < 0 ? (view ? `overspent by ${amount}` : `${amount} short`) : kind === 'move' ? `${live ? 'will have' : 'has'} ${amount}` : `${amount} left`
  return { side, pot, emoji: view?.envelope.emoji ?? READY_EMOJI, name: potName(pot, after), words, short: balance < 0 || refused, bar: balance > 0 && view ? view.left : 0 }
}
