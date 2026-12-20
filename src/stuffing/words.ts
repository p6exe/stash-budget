// The stuff sheet's sentences: what a quick fill did, and where each row stands.
import type { Budget, EnvelopeView } from '../budget/derive.ts'
import { toCents, type Cents } from '../budget/money.ts'
import type { EnvelopeId, EnvelopeKind } from '../budget/model.ts'
import { monthName, shortDate } from '../envelopes/present.ts'
import type { Fill, FillReport, PlanRow } from './plan.ts'

export const FILL_LABELS: { readonly [F in Fill]: string } = { targets: 'fill to targets', 'last-month': 'like last month', split: 'split evenly' }

const SERVED: { readonly [K in EnvelopeKind]: string } = { fixed: 'bills', variable: 'variable', savings: 'savings' }

type Context = Pick<Budget, 'format' | 'envelope'>

export function fillWords(report: FillReport, budget: Context): string {
  const typed = report.kept === 0 ? '' : report.kept === 1 ? ' the amount you typed stays.' : ` the ${report.kept} amounts you typed stay.`
  return (report.fill === 'split' ? splitWords(report, budget) : pourWords(report, budget)) + typed
}

const POUR: { readonly [F in Exclude<Fill, 'split'>]: { readonly nothing: string; readonly all: string; readonly short: string } } = {
  targets: { nothing: 'nothing needs more this month.', all: 'every target is covered.', short: 'not enough for every target' },
  'last-month': { nothing: 'this month already matches last month.', all: 'the same as last month.', short: 'not enough to match last month' },
}

function pourWords({ fill, filled, order, partial, missed }: FillReport, { format, envelope }: Context): string {
  const words = POUR[fill as Exclude<Fill, 'split'>]
  const name = (id: EnvelopeId) => envelope(id)!.envelope.name
  if (order.length === 0) return words.nothing
  if (!partial && missed.length === 0) return words.all
  if (filled === 0) return 'no money is left to share out.'
  const first = order.length === 1 ? '' : `, so ${SERVED[order[0]]} went first${order.slice(1).map((kind) => `, then ${SERVED[kind]}`).join('')}`
  const left = [partial && `${name(partial.id)} is ${format(partial.short)} short`, missed.length > 0 && `${missed.length === 1 ? name(missed[0]) : missed.length} got nothing`]
  return `${words.short}${first}. ${left.filter(Boolean).join(', ')}.`
}

function splitWords({ filled, capped, left }: FillReport, { format }: Context): string {
  if (filled === 0) return left > 0 ? `every envelope has what it needs. ${format(left)} stays ready.` : 'nothing left to split.'
  const stops = [capped.includes('fixed') && 'bills stop at what they need', capped.includes('savings') && 'goals stop at the goal'].filter(Boolean).join(', ')
  return `split evenly.${stops && ` ${stops}.`}${left > 0 ? ` ${format(left)} stays ready.` : ''}`
}

/** Under an envelope's name, live as its amount changes. */
export function rowWords({ view, amount }: PlanRow, { format }: Pick<Budget, 'format'>, locale?: string): string {
  const { needed } = view
  const balance = toCents(view.balance + amount)
  // A stuffing lowered below what was spent from it since.
  if (balance < 0 && amount > 0) return `overspent by ${format(toCents(-balance))}`
  if (needed === null) return amount > 0 ? `will have ${format(balance)}` : `has ${format(view.balance)}`
  return `${prefix(view, locale)}${standing(needed, amount, view, format)}`
}

function prefix(view: EnvelopeView, locale?: string): string {
  if (view.kind === 'savings') return view.pace === 'passed' ? 'date passed · ' : ''
  if (view.kind !== 'fixed') return ''
  if (view.missed) return `${monthName(view.missed.month, locale, 'short')} unpaid · `
  if (view.billStatus === 'paid') return ''
  return `${view.billStatus === 'overdue' ? 'overdue' : `due ${shortDate(view.due, locale)}`} · `
}

function standing(needed: Cents, amount: Cents, view: EnvelopeView, format: (c: Cents) => string): string {
  if (view.kind === 'savings' && view.reached) return 'goal reached'
  // It asks for nothing a month, so what is left is to the goal itself.
  if (view.kind === 'savings' && view.pace === 'passed') {
    const short = toCents((view.room ?? 0) - amount)
    return short > 0 ? `${format(short)} short of the goal` : 'reaches the goal'
  }
  if (view.kind === 'fixed' && view.billStatus === 'paid' && !view.missed && needed === 0) return 'paid'
  if (amount >= needed) return 'covered'
  if (amount > 0) return `${format(toCents(needed - amount))} short`
  return `needs ${format(needed)}${view.kind === 'savings' ? ' this month' : ''}`
}
