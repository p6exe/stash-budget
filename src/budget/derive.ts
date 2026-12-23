// Every number the UI shows, computed from the stored facts as of one `today`. Pure: no clock,
// no storage, no React. The whole ledger is in memory (a decade of use is ~20k small rows) and
// every balance is a sum over history, so one pass over it beats per-question queries.
import { divideUp, formatMoney, fraction, positivePart, sum, toCents, ZERO, type Cents } from './money.ts'
import { addDays, addMonths, addMonthsToDate, dateIn, daysOf, firstDayOf, localDateOf, monthOf, monthsBetween, type LocalDate, type MonthKey } from './dates.ts'
import {
  ENVELOPE_KINDS,
  READY,
  entryOf,
  firstBillMonth,
  flowOf,
  isBillPayment,
  isEnvelopeId,
  isStuffing,
  reminderPaymentOf,
  rolloverInto,
  type EntryId,
  type Envelope,
  type EnvelopeId,
  type EnvelopeKind,
  type FixedEnvelope,
  type BackupMarks,
  type Expense,
  type Movement,
  type Pot,
  type Rejection,
  type Reminder,
  type ReminderId,
  type SavingsEnvelope,
  type Settings,
  type Timestamp,
  type VariableEnvelope,
} from './model.ts'
import { entriesOf, entryFrom, historyOf, newestOf, type Entry, type History } from './entries.ts'
import { billAlerts, byUrgency, owedBetween, paidThrough, reminderItem, reminderState, type AlertItem, type ReminderItem, type ReminderState } from '../reminders/due.ts'

export type Snapshot = {
  readonly settings: Settings
  readonly envelopes: readonly Envelope[]
  /** Any order: derive sorts by ledger order (date, recordedAt, id). */
  readonly movements: readonly Movement[]
  /** Any order. Left out, there are none. */
  readonly reminders?: readonly Reminder[]
  /** When this phone last backed up and last changed. Nothing derived reads it. */
  readonly marks?: BackupMarks
}

/** Whether there is anything at all in it: something worth a backup, and past first-time setup. */
export function hasData({ envelopes, movements, reminders = [] }: Snapshot): boolean {
  return envelopes.length + movements.length + reminders.length > 0
}

/** The budget as of `today`. Immutable; rebuilt when the data or the day changes. */
export type Budget = {
  readonly today: LocalDate
  readonly thisMonth: MonthKey
  /** What it was computed from: tryChange rebuilds the budget with a change in it. */
  readonly snapshot: Snapshot
  readonly settings: Settings
  /** formatMoney in the budget's currency. */
  format(c: Cents): string
  readonly ready: ReadyToStuff
  /** The newest save, if it was made today and names no archived envelope, whose rows can't change. useCommit offers its undo. */
  readonly latest: Entry | null
  /** When the newest save was made, 0 before the first. */
  readonly newestAt: Timestamp
  /** The envelope a new expense starts on: the last one spent from by hand that is still active. */
  readonly lastSpentFrom: EnvelopeId | null
  /** Whether an envelope ever had money put in it. Before that there is nothing to spend. */
  readonly everFunded: boolean
  /** What a pot holds today: ready.amount for READY. */
  balance(pot: Pot): Cents
  entry(id: EntryId): Entry | undefined
  /** Every save, or those that touch `pot`. Built when first asked for, then kept. */
  history(pot?: Pot): History
  /** null until the first stuffing. Moving money out of ready is not one. */
  readonly spentSinceLastStuff: SpentSinceStuff | null
  /** What every envelope together started this month with, after any sweep. */
  readonly carriedOver: Cents
  /** One group per kind, in ENVELOPE_KINDS order, archived envelopes left out. */
  readonly groups: readonly EnvelopeGroup[]
  /** Archived envelopes by name. */
  readonly archived: readonly EnvelopeView[]
  /** Whether `id` can be archived today and what it sends back to ready to stuff. store.archiveEnvelope obeys it. */
  archivePlan(id: EnvelopeId): ArchivePlan
  /** Archived envelopes resolve too, for old movements that name them. */
  envelope(id: EnvelopeId): EnvelopeView | undefined
  /** An envelope's numbers for any month: past, current (as of today) or future (projected carry). */
  envelopeMonth(id: EnvelopeId, month: MonthKey): EnvelopeMonth | undefined
  month(month: MonthKey): MonthView
  /** The months there is anything to see in: back to the first movement or envelope, and a year ahead or to the last scheduled entry. */
  readonly monthRange: { readonly first: MonthKey; readonly last: MonthKey }
  /** Spend-free days in a row, ending yesterday. */
  readonly spendFreeStreak: number
  /** Every reminder: the ones still to come by their next date, then the finished ones. */
  readonly reminders: readonly ReminderState[]
  reminder(id: ReminderId): ReminderState | undefined
  /** The bills and reminders that alert today, most urgent first. The app icon counts them. */
  readonly needsYou: readonly AlertItem[]
}

/** Archiving again is ok and returns nothing. */
export type ArchivePlan = { readonly ok: true; readonly returns: Cents } | { readonly ok: false; readonly rejection: Rejection }

export type ReadyToStuff = {
  /**
   * store.change refuses a stuffing or a move that would take it below zero. It can still be
   * negative when the past changes under it: income is lowered or deleted, or the phone's date moves.
   */
  readonly amount: Cents
  /** What was ready when last month ended. carriedIn + swept + income + returned − stuffed is `amount`. */
  readonly carriedIn: Cents
  /** Whether any money up to today ever went in or out of it. */
  readonly used: boolean
  /** Income dated after today, so money saved for later is never invisible. `next` is the earliest day. */
  readonly coming: { readonly amount: Cents; readonly count: number; readonly next: LocalDate } | null
  readonly depositsThisMonth: number
  readonly incomeThisMonth: Cents
  /** Stuffed, or moved out to an envelope. */
  readonly stuffedThisMonth: Cents
  /** Moved back from envelopes. */
  readonly returnedThisMonth: Cents
  /** Leftovers that came back on the 1st (rollover off). No entry stands for them. */
  readonly sweptThisMonth: Cents
}

export type SpentSinceStuff = {
  /** Date of the latest stuffing. */
  readonly on: LocalDate
  readonly spent: Cents
  readonly spentByKind: Readonly<Record<EnvelopeKind, Cents>>
  /** The card's stacked bar: what is left in variable and fixed envelopes, and what was spent. */
  readonly bar: { readonly variable: Cents; readonly fixed: Cents; readonly spent: Cents }
}

export type EnvelopeGroup = { readonly kind: EnvelopeKind; readonly total: Cents; readonly envelopes: readonly EnvelopeView[] }

export type EnvelopeMonth = {
  /** Balance at the start of the month, after any return. Negative balances always carry. */
  readonly carriedIn: Cents
  /** Positive leftover sent back to ready to stuff on the 1st (variable envelopes, rollover off). */
  readonly returned: Cents
  /** Stuffs, moves in and refunds. */
  readonly added: Cents
  readonly stuffed: Cents
  readonly spent: Cents
  /**
   * What was put in and left in: added minus moved out. `added` alone still counts money that went
   * back to ready when an envelope was archived, so pace, needs and "like last month" read this.
   */
  readonly putIn: Cents
  /** End of the month, or today's balance for the current month. */
  readonly balance: Cents
}

export type EnvelopeStatus = 'empty' | 'low' | 'ok' | 'overspent'
export const LOW_FRACTION = 0.2

type ViewCommon = EnvelopeMonth & {
  /** max(0, carriedIn) + putIn: the bar's 100%. */
  readonly available: Cents
  /** balance / available, 0..1. */
  readonly left: number
  readonly status: EnvelopeStatus
  /**
   * What would meet this month's target today, never below 0: the rest of a variable target or a
   * savings pace, or what a bill still lacks. null when no target is set.
   */
  readonly needed: Cents | null
  /** The most that is useful in it: `needed` for a bill, the rest of the goal for savings. null is no limit. */
  readonly room: Cents | null
}

export type VariableView = ViewCommon & { readonly kind: 'variable'; readonly envelope: VariableEnvelope }
/**
 * Where the bill it is working toward stands:
 *   paid      this month's bill is paid in full
 *   overdue   still owed and its due day has passed, funded or not: the date is the news
 *   funded    still owed, not yet due, and the balance covers it (the ✓)
 *   upcoming  still owed, not yet due, not yet covered
 */
export type BillStatus = 'upcoming' | 'funded' | 'overdue' | 'paid'

/** One month's bill and what it still lacks, always more than 0. */
export type OwedBill = { readonly month: MonthKey; readonly due: LocalDate; readonly owed: Cents }

export type FixedView = ViewCommon & {
  readonly kind: 'fixed'
  readonly envelope: FixedEnvelope
  /**
   * Last month's bill if it was never marked paid. `needed` and `room` count it as still owed, so its
   * money isn't offered to this month's. Only last month is looked at: older history never nags.
   */
  readonly missed: OwedBill | null
  /** The same, once the person said it wasn't owed. It counts for nothing, and can be put back. */
  readonly skipped: OwedBill | null
  /** Expenses from it still to come this month, earliest first. Their money is spoken for, not yet spent. */
  readonly scheduled: { readonly amount: Cents; readonly count: number; readonly next: LocalDate } | null
  /**
   * What can be paid today, oldest first: `missed`, then this month's bill less what is already
   * scheduled for it, so marking it paid never pays it twice.
   */
  readonly payable: readonly OwedBill[]
  /** The bill it is working toward: this month's due date, or the first one when billing starts next month. */
  readonly due: LocalDate
  /** What that bill still needs: the bill minus this month's expenses, never below 0. The full bill before billing starts. */
  readonly owed: Cents
  readonly billStatus: BillStatus
}
/**
 * Where a goal stands, the first that holds:
 *   overspent  the balance is below zero
 *   reached    the balance is at or over the goal: nothing more is asked of it
 *   passed     the goal date is before today: it can't be on pace any more, so it asks for nothing a month
 *   on-pace    this month's share is in (`needed` is 0)
 *   needs      this month's share isn't, saved yet or not
 */
export type SavingsPace = 'overspent' | 'reached' | 'passed' | 'on-pace' | 'needs'

export type SavingsView = ViewCommon & {
  readonly kind: 'savings'
  readonly envelope: SavingsEnvelope
  readonly goalProgress: number
  readonly reached: boolean
  readonly pace: SavingsPace
  /**
   * ceil((goal − carriedIn) / months from this month up to, not including, the goal month), at least
   * one month, so the goal month asks for all that is left. 0 once the goal date has passed.
   */
  readonly perMonth: Cents
}
export type EnvelopeView = VariableView | FixedView | SavingsView

export type MonthView = {
  readonly month: MonthKey
  readonly days: readonly DayView[]
  readonly spendFreeDays: readonly LocalDate[]
  /** Income and refunds dated in the month, up to today. */
  readonly moneyIn: Cents
  /** Expenses dated in the month, up to today. */
  readonly moneyOut: Cents
  /** moneyOut by envelope, the most first, archived ones too. The amounts add up to it. */
  readonly spending: readonly EnvelopeSpending[]
  /** null for a month to come, and when the budget had not started by the day it would be compared to. */
  readonly monthBefore: MonthBefore | null
  /**
   * Unpaid bills, overdue ones included, reminders owed and scheduled entries, by date. Of the months
   * gone by only last month can have bills: its missed ones.
   */
  readonly upcoming: readonly UpcomingItem[]
}

export type EnvelopeSpending = { readonly envelope: Envelope; readonly amount: Cents }

/** What the month before spent, to hold moneyOut against. */
export type MonthBefore = {
  readonly month: MonthKey
  readonly spent: Cents
  /** This month is compared so far, so `spent` stops at the same day, or at the end of a shorter month. null: all of it. */
  readonly until: LocalDate | null
}

/**
 * spend-free: a finished day since the budget started with no expense from a variable envelope
 * (bills and savings don't count). spent: it had one. open: today or later, nothing spent yet.
 */
export type DayState = 'before-start' | 'spend-free' | 'spent' | 'open'
export type DayView = {
  readonly date: LocalDate
  readonly state: DayState
  /** Bills still unpaid that are due on it. */
  readonly bills: readonly BillItem[]
  /** Every entry dated on it, the last one saved first. After today they are scheduled. */
  readonly entries: readonly Entry[]
  /** Reminders owed on it. */
  readonly reminders: readonly ReminderItem[]
}

export type BillItem = {
  readonly kind: 'bill'
  readonly date: LocalDate
  readonly month: MonthKey
  readonly envelope: FixedEnvelope
  /** What it still lacks, less what is already scheduled for it. */
  readonly amount: Cents
  readonly overdue: boolean
  /** What paying it today would leave in the envelope. null when its month hasn't come, so it can't be paid yet. */
  readonly leaves: Cents | null
}
export type UpcomingItem = BillItem | ReminderItem | { readonly kind: 'scheduled'; readonly date: LocalDate; readonly entry: Entry }

type Flows = { added: number; taken: number; stuffed: number; spent: number }
type MonthTotals = { readyIn: number; readyOut: number; income: number; deposits: number; refunds: number; expenses: number }
type MonthBucket = { readonly envelopes: Map<EnvelopeId, Flows>; readonly totals: MonthTotals }
type WalkedMonth = { readonly envelopes: ReadonlyMap<EnvelopeId, EnvelopeMonth>; readonly ready: Cents; readonly returned: Cents }

const NO_FLOWS: Flows = { added: 0, taken: 0, stuffed: 0, spent: 0 }

function inLedgerOrder(a: Movement, b: Movement): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1
  if (a.recordedAt !== b.recordedAt) return a.recordedAt - b.recordedAt
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

export function deriveBudget(snapshot: Snapshot, today: LocalDate): Budget {
  const { settings, envelopes } = snapshot
  const thisMonth = monthOf(today)
  const byId = new Map(envelopes.map((e) => [e.id, e]))
  const ledger = [...snapshot.movements].sort(inLedgerOrder)
  const posted = ledger.filter((m) => m.date <= today)
  const scheduled = ledger.filter((m) => m.date > today)
  const start = posted.length > 0 ? monthOf(posted[0].date) : thisMonth

  const buckets = new Map<MonthKey, MonthBucket>()
  const spentOn = new Set<LocalDate>()
  for (const m of posted) {
    const month = monthOf(m.date)
    let bucket = buckets.get(month)
    if (!bucket) {
      bucket = { envelopes: new Map(), totals: { readyIn: 0, readyOut: 0, income: 0, deposits: 0, refunds: 0, expenses: 0 } }
      buckets.set(month, bucket)
    }
    const flowsOf = (id: EnvelopeId) => {
      let flows = bucket.envelopes.get(id)
      if (!flows) bucket.envelopes.set(id, (flows = { ...NO_FLOWS }))
      return flows
    }
    const { from, to } = flowOf(m)
    if (from === READY) bucket.totals.readyOut += m.amount
    else if (isEnvelopeId(from)) flowsOf(from).taken += m.amount
    if (to === READY) bucket.totals.readyIn += m.amount
    else if (isEnvelopeId(to)) flowsOf(to).added += m.amount
    if (m.kind === 'income') {
      bucket.totals.income += m.amount
      bucket.totals.deposits += 1
    } else if (m.kind === 'stuff') {
      flowsOf(m.to).stuffed += m.amount
    } else if (m.kind === 'refund') {
      bucket.totals.refunds += m.amount
    } else if (m.kind === 'expense') {
      flowsOf(m.from).spent += m.amount
      bucket.totals.expenses += m.amount
      if (byId.get(m.from)?.kind === 'variable') spentOn.add(m.date)
    }
  }

  // The month walk: each month starts from last month's ends, minus what returns to ready.
  const walked: WalkedMonth[] = []
  const walkTo = (month: MonthKey): WalkedMonth | undefined => {
    const index = monthsBetween(start, month)
    if (index < 0) return undefined
    while (walked.length <= index) {
      const m = addMonths(start, walked.length)
      const prev = walked.at(-1)
      const carries = rolloverInto(settings.rollover, m)
      const bucket = buckets.get(m)
      const ends = new Map<EnvelopeId, EnvelopeMonth>()
      let returnedAll = 0
      for (const e of envelopes) {
        const prevEnd = prev?.envelopes.get(e.id)?.balance ?? ZERO
        const returned = prev && e.kind === 'variable' && !carries ? positivePart(prevEnd) : ZERO
        const flows = bucket?.envelopes.get(e.id) ?? NO_FLOWS
        const carriedIn = prevEnd - returned
        returnedAll += returned
        ends.set(e.id, {
          carriedIn: toCents(carriedIn),
          returned,
          added: toCents(flows.added),
          stuffed: toCents(flows.stuffed),
          spent: toCents(flows.spent),
          putIn: toCents(flows.added - flows.taken + flows.spent),
          balance: toCents(carriedIn + flows.added - flows.taken),
        })
      }
      const ready = (prev?.ready ?? 0) + returnedAll + (bucket ? bucket.totals.readyIn - bucket.totals.readyOut : 0)
      walked.push({ envelopes: ends, ready: toCents(ready), returned: toCents(returnedAll) })
    }
    return walked[index]
  }

  const now = walkTo(thisMonth)!
  const last = walkTo(addMonths(thisMonth, -1))
  const nowTotals = buckets.get(thisMonth)?.totals

  const envelopeMonth = (id: EnvelopeId, month: MonthKey): EnvelopeMonth | undefined => {
    if (!byId.has(id)) return undefined
    const empty = { carriedIn: ZERO, returned: ZERO, added: ZERO, stuffed: ZERO, spent: ZERO, putIn: ZERO, balance: ZERO }
    return walkTo(month)?.envelopes.get(id) ?? empty
  }

  const scheduledFrom = (id: EnvelopeId, month: MonthKey) => scheduled.filter((m) => m.kind === 'expense' && m.from === id && monthOf(m.date) === month)

  const views = new Map<EnvelopeId, EnvelopeView>()
  for (const e of envelopes) views.set(e.id, viewOf(e, now.envelopes.get(e.id)!, last?.envelopes.get(e.id)?.spent ?? ZERO, scheduledFrom(e.id, thisMonth), today))

  const active = envelopes.filter((e) => !e.archived).sort((a, b) => a.order - b.order)
  const groups = ENVELOPE_KINDS.map((kind) => {
    const members = active.filter((e) => e.kind === kind).map((e) => views.get(e.id)!)
    return { kind, total: sum(members.map((v) => v.balance)), envelopes: members }
  })

  const archived = envelopes
    .filter((e) => e.archived)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((e) => views.get(e.id)!)

  const archivePlan = (id: EnvelopeId): ArchivePlan => {
    const view = views.get(id)
    if (!view) return { ok: false, rejection: { reason: 'unknown-envelope', id } }
    if (view.envelope.archived) return { ok: true, returns: ZERO }
    if (view.balance < 0) return { ok: false, rejection: { reason: 'archive-overspent', id, balance: view.balance } }
    const count = scheduled.filter((m) => Object.values(flowOf(m)).includes(id)).length
    if (count > 0) return { ok: false, rejection: { reason: 'archive-scheduled', id, count } }
    return { ok: true, returns: positivePart(view.balance) }
  }

  const positiveTotal = (kind: EnvelopeKind) => sum(groups.find((g) => g.kind === kind)!.envelopes.map((v) => positivePart(v.balance)))
  const lastStuff = posted.findLastIndex(isStuffing)
  let spentSinceLastStuff: SpentSinceStuff | null = null
  if (lastStuff >= 0) {
    const byKind: Record<EnvelopeKind, number> = { variable: 0, fixed: 0, savings: 0 }
    for (const m of posted.slice(lastStuff + 1)) if (m.kind === 'expense') byKind[byId.get(m.from)!.kind] += m.amount
    const spent = toCents(byKind.variable + byKind.fixed + byKind.savings)
    spentSinceLastStuff = {
      on: posted[lastStuff].date,
      spent,
      spentByKind: { variable: toCents(byKind.variable), fixed: toCents(byKind.fixed), savings: toCents(byKind.savings) },
      bar: { variable: positiveTotal('variable'), fixed: positiveTotal('fixed'), spent },
    }
  }

  let grouped: readonly Entry[] | null = null
  const entries = () => (grouped ??= entriesOf(ledger))
  const histories = new Map<Pot | undefined, History>()
  const history = (pot?: Pot): History => {
    let found = histories.get(pot)
    if (!found) histories.set(pot, (found = historyOf(entries(), today, pot)))
    return found
  }
  const isActive = (id: EnvelopeId) => byId.get(id)?.archived === false

  const firstPosted = posted[0]?.date
  const dayState = (date: LocalDate): DayState => {
    if (spentOn.has(date)) return 'spent'
    if (date >= today) return 'open'
    if (!firstPosted || date < firstPosted) return 'before-start'
    return 'spend-free'
  }

  let spendFreeStreak = 0
  for (let day = addDays(today, -1); dayState(day) === 'spend-free'; day = addDays(day, -1)) spendFreeStreak++

  const billsIn = (m: MonthKey): BillItem[] =>
    active.flatMap((e) => {
      if (e.kind !== 'fixed') return []
      const { payable, balance } = views.get(e.id) as FixedView
      const bill = m > thisMonth ? comingBill(e, m, scheduledFrom(e.id, m)) : payable.find((b) => b.month === m)
      if (!bill) return []
      return [{ kind: 'bill', date: bill.due, month: m, envelope: e, amount: bill.owed, overdue: bill.due < today, leaves: m > thisMonth ? null : toCents(balance - bill.owed) }]
    })

  let byDay: Map<LocalDate, Entry[]> | null = null
  const entriesOn = (date: LocalDate): readonly Entry[] => {
    if (!byDay) {
      byDay = new Map()
      for (const entry of entries().toReversed()) byDay.set(entry.date, [...(byDay.get(entry.date) ?? []), entry])
    }
    return byDay.get(date) ?? []
  }

  const monthBefore = (m: MonthKey): MonthBefore | null => {
    if (m > thisMonth) return null
    const before = addMonths(m, -1)
    const until = m === thisMonth ? addMonthsToDate(today, -1) : null
    if (!firstPosted || (until ?? dateIn(before, 31)) < firstPosted) return null
    const spent = posted.filter((p) => p.kind === 'expense' && monthOf(p.date) === before && (until === null || p.date <= until)).map((p) => p.amount)
    return { month: before, spent: sum(spent), until }
  }

  const paid = paidThrough(ledger)
  const reminders = (snapshot.reminders ?? [])
    .map((r) => reminderState(r, paid.get(r.id), today))
    .sort((a, b) => Number(a.finished) - Number(b.finished) || (a.next ?? '').localeCompare(b.next ?? '') || a.reminder.title.localeCompare(b.reminder.title))
  const reminderEnvelopes = { envelope: (id: EnvelopeId) => byId.get(id), balance: (id: EnvelopeId) => views.get(id)?.balance ?? ZERO }
  const remindersIn = (m: MonthKey): ReminderItem[] =>
    reminders.flatMap((state) => owedBetween(state, firstDayOf(m), dateIn(m, 31)).map((date) => reminderItem(state, date, today, reminderEnvelopes)))
  const needsYou = [
    ...[addMonths(thisMonth, -1), thisMonth].flatMap(billsIn).filter((bill) => billAlerts(bill, today, settings.reminderLead)),
    ...reminders.flatMap((state) => (state.shown ? [reminderItem(state, state.shown, today, reminderEnvelopes)] : [])),
  ].sort(byUrgency)

  const months = new Map<MonthKey, MonthView>()
  const month = (m: MonthKey): MonthView => {
    let view = months.get(m)
    if (view) return view
    const bills = billsIn(m)
    const owed = remindersIn(m)
    const days = daysOf(m).map((date) => ({ date, state: dayState(date), bills: bills.filter((b) => b.date === date), entries: entriesOn(date), reminders: owed.filter((r) => r.date === date) }))
    const coming = days.filter((d) => d.date > today).flatMap((d) => d.entries)
    const bucket = buckets.get(m)
    view = {
      month: m,
      days,
      spendFreeDays: days.filter((d) => d.state === 'spend-free').map((d) => d.date),
      moneyIn: toCents((bucket?.totals.income ?? 0) + (bucket?.totals.refunds ?? 0)),
      moneyOut: toCents(bucket?.totals.expenses ?? 0),
      spending: Array.from(bucket?.envelopes ?? [], ([id, flows]) => ({ envelope: byId.get(id)!, amount: toCents(flows.spent) }))
        .filter((s) => s.amount > 0)
        .sort((a, b) => b.amount - a.amount || a.envelope.name.localeCompare(b.envelope.name)),
      monthBefore: monthBefore(m),
      upcoming: [...bills, ...owed, ...coming.map((entry) => ({ kind: 'scheduled' as const, date: entry.date, entry }))].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
    }
    months.set(m, view)
    return view
  }

  return {
    today,
    thisMonth,
    snapshot,
    settings,
    format: (c) => formatMoney(c, settings.currency),
    ready: {
      amount: now.ready,
      carriedIn: last?.ready ?? ZERO,
      used: now.returned > 0 || posted.some((m) => Object.values(flowOf(m)).includes(READY)),
      coming: comingIncome(scheduled),
      depositsThisMonth: nowTotals?.deposits ?? 0,
      incomeThisMonth: toCents(nowTotals?.income ?? 0),
      stuffedThisMonth: toCents(nowTotals?.readyOut ?? 0),
      returnedThisMonth: toCents(nowTotals ? nowTotals.readyIn - nowTotals.income : 0),
      sweptThisMonth: now.returned,
    },
    latest: latestEntry(ledger, today, isActive),
    newestAt: newestOf(ledger)?.recordedAt ?? (0 as Timestamp),
    lastSpentFrom: newestOf(ledger.filter((m): m is Expense => m.kind === 'expense' && isActive(m.from) && !isBillPayment(m.id) && !reminderPaymentOf(m.id)))?.from ?? null,
    everFunded: posted.some((m) => isEnvelopeId(flowOf(m).to)),
    balance: (pot) => (pot === READY ? now.ready : (views.get(pot)?.balance ?? ZERO)),
    entry: (id) => entries().find((entry) => entry.id === id),
    history,
    spentSinceLastStuff,
    carriedOver: sum(Array.from(now.envelopes.values(), (m) => m.carriedIn)),
    groups,
    archived,
    archivePlan,
    envelope: (id) => views.get(id),
    envelopeMonth,
    month,
    monthRange: {
      first: [thisMonth, ...ledger.slice(0, 1).map((m) => monthOf(m.date)), ...envelopes.map((e) => monthOf(e.createdOn))].reduce((a, b) => (b < a ? b : a)),
      last: [addMonths(thisMonth, 12), ...ledger.slice(-1).map((m) => monthOf(m.date))].reduce((a, b) => (b > a ? b : a)),
    },
    spendFreeStreak,
    reminders,
    reminder: (id) => reminders.find((state) => state.reminder.id === id),
    needsYou,
  }
}

/** `scheduled` is in date order. */
function comingIncome(scheduled: readonly Movement[]): ReadyToStuff['coming'] {
  const income = scheduled.filter((m) => m.kind === 'income')
  if (income.length === 0) return null
  return { amount: sum(income.map((m) => m.amount)), count: income.length, next: income[0].date }
}

/** Newest by when it was saved, not by its date, so a backdated or scheduled income counts as just saved. */
function latestEntry(ledger: readonly Movement[], today: LocalDate, isActive: (id: EnvelopeId) => boolean): Entry | null {
  const newest = newestOf(ledger)
  if (!newest || localDateOf(new Date(newest.recordedAt)) !== today) return null
  const id = entryOf(newest.id)
  const rows = ledger.filter((m) => entryOf(m.id) === id)
  const envelopes = rows.flatMap((m) => Object.values(flowOf(m))).filter(isEnvelopeId)
  return envelopes.every(isActive) ? entryFrom(id, rows) : null
}

/** Last month's bill if it isn't fully paid. An archived envelope takes no payment, so it never asks for one. */
function lastBill(envelope: FixedEnvelope, spentLastMonth: Cents, today: LocalDate): OwedBill | null {
  const month = addMonths(monthOf(today), -1)
  const owed = positivePart(toCents(envelope.bill - spentLastMonth))
  if (envelope.archived || month < firstBillMonth(envelope) || owed === 0) return null
  return { month, due: dateIn(month, envelope.dueDay), owed }
}

/** A later month's bill, less what is already scheduled for it. null when that covers it, or before the first one. */
function comingBill(envelope: FixedEnvelope, month: MonthKey, scheduled: readonly Movement[]): OwedBill | null {
  const owed = positivePart(toCents(envelope.bill - sum(scheduled.map((s) => s.amount))))
  return month < firstBillMonth(envelope) || owed === 0 ? null : { month, due: dateIn(month, envelope.dueDay), owed }
}

function viewOf(envelope: Envelope, m: EnvelopeMonth, spentLastMonth: Cents, coming: readonly Movement[], today: LocalDate): EnvelopeView {
  const available = toCents(positivePart(m.carriedIn) + m.putIn)
  const left = fraction(m.balance, available)
  const status: EnvelopeStatus = m.balance < 0 ? 'overspent' : m.balance === 0 ? 'empty' : left < LOW_FRACTION ? 'low' : 'ok'
  const common = { ...m, available, left, status }
  switch (envelope.kind) {
    case 'variable':
      return { ...common, kind: 'variable', envelope, needed: envelope.monthlyTarget && positivePart(toCents(envelope.monthlyTarget - m.putIn)), room: null }
    case 'fixed': {
      const thisMonth = monthOf(today)
      const first = firstBillMonth(envelope)
      const billMonth = thisMonth >= first ? thisMonth : first
      const due = dateIn(billMonth, envelope.dueDay)
      const owed = billMonth === thisMonth ? positivePart(toCents(envelope.bill - m.spent)) : envelope.bill
      const unpaid = lastBill(envelope, spentLastMonth, today)
      const isSkipped = unpaid !== null && envelope.skippedBills?.includes(unpaid.month) === true
      const missed = isSkipped ? null : unpaid
      const scheduled = coming.length > 0 ? { amount: sum(coming.map((s) => s.amount)), count: coming.length, next: coming[0].date } : null
      const unscheduled = positivePart(toCents(owed - (scheduled?.amount ?? 0)))
      const payable = [...(missed ? [missed] : []), ...(billMonth === thisMonth && unscheduled > 0 ? [{ month: thisMonth, due, owed: unscheduled }] : [])]
      const owedInAll = toCents(owed + (missed?.owed ?? 0))
      const needed = positivePart(toCents(owedInAll - m.balance))
      const billStatus: BillStatus = owed === 0 ? 'paid' : due < today ? 'overdue' : m.balance >= owedInAll ? 'funded' : 'upcoming'
      return { ...common, kind: 'fixed', envelope, due, owed, billStatus, missed, skipped: isSkipped ? unpaid : null, scheduled, payable, needed, room: needed }
    }
    case 'savings': {
      const passed = envelope.goalDate < today
      const monthsLeft = Math.max(1, monthsBetween(monthOf(today), monthOf(envelope.goalDate)))
      const perMonth = passed ? ZERO : divideUp(positivePart(toCents(envelope.goal - m.carriedIn)), monthsLeft)
      const needed = positivePart(toCents(perMonth - m.putIn))
      const reached = m.balance >= envelope.goal
      const pace: SavingsPace = m.balance < 0 ? 'overspent' : reached ? 'reached' : passed ? 'passed' : needed === 0 ? 'on-pace' : 'needs'
      return {
        ...common,
        kind: 'savings',
        envelope,
        goalProgress: fraction(m.balance, envelope.goal),
        reached,
        pace,
        perMonth,
        needed,
        room: positivePart(toCents(envelope.goal - m.balance)),
      }
    }
  }
}
