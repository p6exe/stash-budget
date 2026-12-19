// A small ledger for table tests of words, forms and lists. Rows are saved a minute apart on
// dec 20, 2026, and named by their place: e0, e1. A stuffing is one entry of several rows.
import type { LocalDate } from './dates.ts'
import { deriveBudget, type Budget } from './derive.ts'
import { DEFAULT_SETTINGS, moneyMove, stuffDrafts, type EntryId, type Envelope, type EnvelopeId, type Movement, type MovementDraft, type MovementId, type Pot, type Timestamp } from './model.ts'
import { toAmount, toCents, type Amount } from './money.ts'

export const TODAY = '2026-12-20' as LocalDate
export const d = (s: string) => s as LocalDate
export const $ = (cents: number): Amount => toAmount(toCents(cents))!

const common = { archived: false, createdOn: d('2026-11-01') }
export const groceries = { ...common, id: 'g' as EnvelopeId, name: 'groceries', emoji: '🛒', order: 0, kind: 'variable', monthlyTarget: null } as const satisfies Envelope
export const fun = { ...common, id: 'f' as EnvelopeId, name: 'fun money', emoji: '🎉', order: 1, kind: 'variable', monthlyTarget: null } as const satisfies Envelope
export const rent = { ...common, id: 'r' as EnvelopeId, name: 'rent', emoji: '🏠', order: 0, kind: 'fixed', bill: $(70000), dueDay: 31 } as const satisfies Envelope
export const gym = { ...common, id: 'y' as EnvelopeId, name: 'gym', emoji: '🏋️', order: 2, kind: 'variable', monthlyTarget: null, archived: true } as const satisfies Envelope

type Save = (id: string) => readonly (MovementDraft | null)[]
type Extra = { readonly date?: string; readonly note?: string }
const base = (id: string, cents: number, { date = TODAY, note = '' }: Extra) => ({ id: id as MovementId, amount: $(cents), date: d(date), note })

export const pay = (cents: number, extra: Extra = {}): Save => (id) => [{ kind: 'income', ...base(id, cents, extra) }]
export const spend = (from: Envelope, cents: number, extra: Extra = {}): Save => (id) => [{ kind: 'expense', ...base(id, cents, extra), from: from.id }]
export const refund = (to: Envelope, cents: number, extra: Extra = {}): Save => (id) => [{ kind: 'refund', ...base(id, cents, extra), to: to.id }]
export const move = (from: Pot, to: Pot, cents: number, extra: Extra = {}): Save => (id) => [moneyMove({ ...base(id, cents, extra), from, to })]
export const stuffing = (amounts: readonly (readonly [Envelope, number])[], { date = TODAY }: Extra = {}): Save => (id) => stuffDrafts(id as EntryId, new Map(amounts.map(([e, cents]) => [e.id, $(cents)])), d(date))

export function ledger(saves: readonly Save[], { envelopes = [groceries, fun, rent, gym], today = TODAY as string }: { envelopes?: readonly Envelope[]; today?: string } = {}): Budget {
  const start = new Date(2026, 11, 20, 9).getTime()
  const movements = saves.flatMap((save, i) => save(`e${i}`).map((m) => ({ ...m!, recordedAt: (start + i * 60_000) as Timestamp }) as Movement))
  return deriveBudget({ settings: DEFAULT_SETTINGS, envelopes, movements }, d(today))
}
