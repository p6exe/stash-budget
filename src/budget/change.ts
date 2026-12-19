// What a change to the ledger would do, and whether it may. Pure, and the only judge: sheets call it
// to preview, and store.change calls it again inside its transaction on the rows it reads there.
//
//   You can always correct what happened. You can't plan with money that isn't there.
//
//   - Income, expenses and refunds are facts: any of them may be added, edited or deleted, even if a
//     pot ends below zero. `shorts` names those pots, so the sheet can say so before saving.
//   - Stuffing and moving are plans: a change may not take more out of a pot than it holds. Taking a
//     plan back is a correction, so it is always allowed.
//   - An undo of a plan is held to what the pot held before: it may put back a shortfall that was
//     already there, but not make one by using money that has gone somewhere else since.
//   - Rows that name an archived envelope stay exactly as they are, so no money gets stranded in it.
import { deriveBudget, type Budget } from './derive.ts'
import { positivePart, toCents, ZERO, type Cents } from './money.ts'
import {
  READY,
  checkMovement,
  entryOf,
  flowOf,
  isEnvelopeId,
  type Change,
  type EnvelopeId,
  type Held,
  type Movement,
  type MovementDraft,
  type Pot,
  type Rejection,
  type Timestamp,
} from './model.ts'

export type Short = { readonly pot: Pot; readonly by: Cents }

export type Trial = {
  /** null: store.change would save it, as long as no other tab gets there first. */
  readonly rejection: Rejection | null
  /** The whole budget with the change in it. The unchanged budget when the rows themselves are refused. */
  readonly after: Budget
  /** change.now as it would be stored. */
  readonly rows: readonly Movement[]
  /** Pots this leaves below zero and lower than they were. */
  readonly shorts: readonly Short[]
  /** For Receipt.held. */
  readonly held: Held
}

/** A preview's rows sort last in their day, where a save would put them. */
const UNSAVED = Number.MAX_SAFE_INTEGER as Timestamp

const FIELDS = ['id', 'kind', 'date', 'amount', 'note', 'from', 'to'] as const

/** `a` may be a draft, which has no recordedAt yet and matches any. */
function isSame(a: MovementDraft | Movement, b: Movement): boolean {
  const field = (m: object, key: string) => (m as Record<string, unknown>)[key]
  return FIELDS.every((key) => field(a, key) === field(b, key)) && (!('recordedAt' in a) || a.recordedAt === b.recordedAt)
}

export function sameRows(a: readonly (MovementDraft | Movement)[], b: readonly Movement[]): boolean {
  return a.length === b.length && a.every((m) => b.some((n) => isSame(m, n)))
}

export function tryChange(budget: Budget, change: Change, at: Timestamp = UNSAVED): Trial {
  const { snapshot, today } = budget
  const touched = new Set([...change.was, ...change.now].map((m) => entryOf(m.id)))
  const stored = snapshot.movements.filter((m) => touched.has(entryOf(m.id)))
  const held: Held = new Map([READY as Pot, ...takes(stored).keys()].map((pot) => [pot, budget.balance(pot)]))
  const refuse = (rejection: Rejection, after = budget): Trial => ({ rejection, after, rows: [], shorts: [], held })

  if (sameRows(change.now, stored)) return { rejection: null, after: budget, rows: stored, shorts: [], held }
  if (!sameRows(change.was, stored)) return refuse({ reason: 'changed-elsewhere', gone: stored.length === 0 })

  const envelopes = new Map(snapshot.envelopes.map((e) => [e.id, e]))
  const archivedIn = (m: MovementDraft | Movement) => potsOf(m).find((pot): pot is EnvelopeId => isEnvelopeId(pot) && envelopes.get(pot)?.archived === true)
  const changed = [...stored.filter((m) => !change.now.some((n) => isSame(n, m))), ...change.now.filter((n) => !stored.some((m) => isSame(n, m)))]
  for (const m of changed) {
    const id = archivedIn(m)
    if (id) return refuse({ reason: 'archived-envelope', id })
  }
  const seen = new Set<string>()
  for (const m of change.now) {
    if (seen.has(m.id)) return refuse({ reason: 'duplicate-id', id: m.id })
    seen.add(m.id)
    const rejection = checkMovement(m, envelopes, today)
    if (rejection) return refuse(rejection)
  }

  // An envelope added to an old stuffing takes the stuffing's place in the day.
  const recordedAt = (m: MovementDraft | Movement): Timestamp =>
    'recordedAt' in m ? m.recordedAt : ((stored.find((s) => s.id === m.id) ?? stored.find((s) => entryOf(s.id) === entryOf(m.id)))?.recordedAt ?? at)
  const rows = change.now.map((m) => ({ ...m, recordedAt: recordedAt(m) }) as Movement)
  const after = deriveBudget({ ...snapshot, movements: [...snapshot.movements.filter((m) => !touched.has(entryOf(m.id))), ...rows] }, today)

  const endsShort = (pot: Pot, before: Cents) => after.balance(pot) < 0 && after.balance(pot) < before
  const before = takes(stored)
  const now = takes(rows)
  const raised = [...now.keys()].filter((pot) => now.get(pot)! > (before.get(pot) ?? 0))
  if (raised.length > 0) {
    // Ready too: a backdated move can take what rollover had returned to it on the 1st.
    const pot = [...raised, READY as Pot].find((p) => endsShort(p, change.held?.get(p) ?? budget.balance(p)))
    if (pot) {
      const asked = now.get(pot) ?? ZERO
      return refuse({ reason: 'not-enough', from: pot, has: positivePart(toCents(after.balance(pot) + asked)), asked }, after)
    }
  }
  const pots: Pot[] = [READY, ...snapshot.envelopes.map((e) => e.id)]
  const shorts = pots.filter((pot) => endsShort(pot, budget.balance(pot))).map((pot) => ({ pot, by: toCents(-after.balance(pot)) }))
  return { rejection: null, after, rows, shorts, held }
}

const potsOf = (m: MovementDraft | Movement) => Object.values(flowOf(m as Movement))

/** How much stuffing and moving take out of each pot. */
function takes(rows: readonly Movement[]): Map<Pot, Cents> {
  const taken = new Map<Pot, Cents>()
  for (const m of rows) {
    if (m.kind !== 'stuff' && m.kind !== 'move') continue
    const from = flowOf(m).from as Pot
    taken.set(from, toCents((taken.get(from) ?? 0) + m.amount))
  }
  return taken
}
