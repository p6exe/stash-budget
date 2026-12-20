// The stuffing being planned: who gets how much, before anything is saved. Pure: the sheet holds
// a Draft and renders a Plan. No cent can get lost, because amounts are whole Cents and `left` is
// always ready minus the sum of the rows.
import type { Budget, EnvelopeView, FixedView } from '../budget/derive.ts'
import { addMonths } from '../budget/dates.ts'
import type { EnvelopeId, EnvelopeKind } from '../budget/model.ts'
import { positivePart, sum, toAmount, toCents, ZERO, type Amount, type Cents } from '../budget/money.ts'

/**
 * `by` says who chose the amount. A quick fill only ever writes 'fill' entries, so what you typed
 * stays. An envelope without an entry gets nothing: zero is written one way.
 */
export type Draft = ReadonlyMap<EnvelopeId, { readonly amount: Amount; readonly by: 'you' | 'fill' }>
export const EMPTY_DRAFT: Draft = new Map()

/** One envelope's amount as typed. Zero removes the entry, which hands the row back to the quick fills. */
export function setAmount(draft: Draft, id: EnvelopeId, cents: Cents): Draft {
  const next = new Map(draft)
  const amount = toAmount(cents)
  if (amount) next.set(id, { amount, by: 'you' })
  else next.delete(id)
  return next
}

export type PlanRow = {
  readonly view: EnvelopeView
  readonly amount: Cents
  /** What the other rows leave for this one: "the rest". */
  readonly most: Cents
}

export type Plan = {
  /** Every active envelope in screen order, empty groups left out. */
  readonly groups: readonly { readonly kind: EnvelopeKind; readonly rows: readonly PlanRow[]; readonly total: Cents }[]
  readonly total: Cents
  /** ready − total, negative when over. It follows the live budget, so another tab's stuffing shows at once. */
  readonly left: Cents
  /** Only 'fits' carries amounts, so an over-allocated plan can't reach the store. */
  readonly save: { readonly state: 'empty' } | { readonly state: 'over'; readonly by: Cents } | { readonly state: 'fits'; readonly amounts: ReadonlyMap<EnvelopeId, Amount> }
}

const rowsOf = (budget: Budget): readonly EnvelopeView[] => budget.groups.flatMap((g) => g.envelopes)

/** The draft's entries for envelopes still on screen: one archived in another tab drops out with its row. */
function shown(budget: Budget, draft: Draft): Draft {
  const active = new Set(rowsOf(budget).map((v) => v.envelope.id))
  return new Map([...draft].filter(([id]) => active.has(id)))
}

const totalOf = (draft: Draft): Cents => sum(Array.from(draft.values(), (entry) => entry.amount))

/** `already` is what a stuffing being edited took before: no more than that fits even with nothing ready. */
export function planStuffing(budget: Budget, draft: Draft, already: Cents = ZERO): Plan {
  const entries = shown(budget, draft)
  const total = totalOf(entries)
  const left = toCents(budget.ready.amount - total)
  const groups = budget.groups
    .filter((group) => group.envelopes.length > 0)
    .map((group) => {
      const rows = group.envelopes.map((view) => {
        const amount = entries.get(view.envelope.id)?.amount ?? ZERO
        return { view, amount, most: positivePart(toCents(left + amount)) }
      })
      return { kind: group.kind, rows, total: sum(rows.map((r) => r.amount)) }
    })
  const save: Plan['save'] =
    total === 0 ? { state: 'empty' } : left < 0 && total > already ? { state: 'over', by: toCents(-left) } : { state: 'fits', amounts: new Map(Array.from(entries, ([id, entry]) => [id, entry.amount])) }
  return { groups, total, left, save }
}

// ---- quick fills -----------------------------------------------------------------------

export type Fill = 'targets' | 'last-month' | 'split'

/** The fills worth showing, in button order. */
export function fillsFor(budget: Budget): readonly Fill[] {
  const rows = rowsOf(budget)
  const last = lastMonthsPutIn(budget)
  return [
    ...(rows.some((v) => v.needed !== null) ? (['targets'] as const) : []),
    ...(rows.some((v) => last(v) > 0) ? (['last-month'] as const) : []),
    ...(rows.length > 1 ? (['split'] as const) : []),
  ]
}

/** What a fill did, for fillWords to say. */
export type FillReport = {
  readonly fill: Fill
  /** Rows left as typed. */
  readonly kept: number
  /** Rows the fill gave money to. */
  readonly filled: number
  /** Kinds that wanted money, first served first. Empty for split, which serves all at once. */
  readonly order: readonly EnvelopeKind[]
  /** The row the money ran out on, and how far short it is. */
  readonly partial: { readonly id: EnvelopeId; readonly short: Cents } | null
  /** Rows that wanted money and got none. */
  readonly missed: readonly EnvelopeId[]
  /** Split only: kinds that took less than an even share because they needed no more. */
  readonly capped: readonly EnvelopeKind[]
  /** Still ready afterwards. */
  readonly left: Cents
}

/**
 * Typed amounts stay. What is shared out is ready minus those, never below zero, so a fill can't
 * take the plan over. Pressing one twice is the same as once.
 *
 * targets and last-month replace earlier fills: each row in fillOrder gets what it wants before
 * the next gets a cent. split goes on top of earlier fills, so "fill to targets" then "split
 * evenly" gives every dollar an envelope.
 */
export function applyFill(budget: Budget, draft: Draft, fill: Fill): { readonly draft: Draft; readonly report: FillReport } {
  const before = shown(budget, draft)
  const next = new Map([...before].filter(([, entry]) => entry.by === 'you' || fill === 'split'))
  const open = (v: EnvelopeView) => before.get(v.envelope.id)?.by !== 'you'
  const money = positivePart(toCents(budget.ready.amount - totalOf(next)))
  const give = (v: EnvelopeView, cents: Cents) => {
    const amount = toAmount(toCents((next.get(v.envelope.id)?.amount ?? 0) + cents))
    if (amount) next.set(v.envelope.id, { amount, by: 'fill' })
  }

  const shared = fill === 'split' ? splitEvenly(rowsOf(budget).filter(open), next, money, give) : pour(fillOrder(budget).filter(open), wantOf(budget, fill), money, give)
  const kept = [...before.values()].filter((entry) => entry.by === 'you').length
  return { draft: next, report: { fill, kept, ...shared } }
}

/** Who gets money first: bills by due date, one unpaid since last month or overdue first, then variable, then savings, each in screen order. */
export function fillOrder(budget: Budget): readonly EnvelopeView[] {
  const of = (kind: EnvelopeKind) => budget.groups.find((g) => g.kind === kind)!.envelopes
  const since = (v: FixedView) => v.missed?.due ?? v.due
  const bills = of('fixed').filter((v) => v.kind === 'fixed').sort((a, b) => (since(a) < since(b) ? -1 : since(a) > since(b) ? 1 : 0))
  return [...bills, ...of('variable'), ...of('savings')]
}

const lastMonthsPutIn = (budget: Budget) => {
  const last = addMonths(budget.thisMonth, -1)
  return (v: EnvelopeView): Cents => positivePart(budget.envelopeMonth(v.envelope.id, last)!.putIn)
}

function wantOf(budget: Budget, fill: 'targets' | 'last-month'): (v: EnvelopeView) => Cents {
  if (fill === 'targets') return (v) => v.needed ?? ZERO
  // Less what this month already put in, so a second paycheck tops up instead of doubling.
  const last = lastMonthsPutIn(budget)
  return (v) => positivePart(toCents(last(v) - v.putIn))
}

type Shared = Omit<FillReport, 'fill' | 'kept'>
type Give = (v: EnvelopeView, cents: Cents) => void

function pour(rows: readonly EnvelopeView[], want: (v: EnvelopeView) => Cents, money: Cents, give: Give): Shared {
  let left = money
  let filled = 0
  let partial: FillReport['partial'] = null
  const missed: EnvelopeId[] = []
  const wanting = rows.filter((v) => want(v) > 0)
  for (const v of wanting) {
    const gets = toCents(Math.min(want(v), left))
    give(v, gets)
    left = toCents(left - gets)
    if (gets === 0) missed.push(v.envelope.id)
    else filled++
    if (gets > 0 && gets < want(v)) partial = { id: v.envelope.id, short: toCents(want(v) - gets) }
  }
  return { filled, order: [...new Set(wanting.map((v) => v.kind))], partial, missed, capped: [], left }
}

/**
 * Equal shares in whole cents, the odd cents going one each to the first rows on screen. A row
 * with less room than a share takes its room, and the others split the rest again.
 */
function splitEvenly(rows: readonly EnvelopeView[], draft: Draft, money: Cents, give: Give): Shared {
  const start = rows.map((view) => ({ view, room: view.room === null ? Infinity : view.room - (draft.get(view.envelope.id)?.amount ?? 0) }))
  let open = start.filter((r) => r.room > 0)
  const capped = new Set(start.filter((r) => r.room <= 0).map((r) => r.view.kind))
  const given = new Set<EnvelopeId>()
  let left: number = money
  while (left > 0 && open.length > 0) {
    const share = Math.floor(left / open.length)
    const full = open.filter((r) => r.room <= share)
    const turn = full.length > 0 ? full.map((r) => ({ view: r.view, cents: r.room })) : open.map((r, i) => ({ view: r.view, cents: share + (i < left % open.length ? 1 : 0) }))
    for (const { view, cents } of turn) {
      if (cents === 0) continue
      give(view, toCents(cents))
      given.add(view.envelope.id)
    }
    left -= turn.reduce((total, r) => total + r.cents, 0)
    for (const r of full) capped.add(r.view.kind)
    open = full.length > 0 ? open.filter((r) => r.room > share) : []
  }
  return { filled: given.size, order: [], partial: null, missed: [], capped: [...capped], left: toCents(left) }
}
