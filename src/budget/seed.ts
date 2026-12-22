// The reference screenshots as a budget, for development only. dev.ts and tests import it, and a
// build check fails `vite build` if it reaches the production bundle. Every id starts with
// SEED_MARKER, so the storage journey can also search the served JS for it.
import { addDays, addMonthsToDate, firstDayOf, monthOf, type DayOfMonth, type LocalDate } from './dates.ts'
import { toAmount, toCents, type Amount } from './money.ts'
import { DEFAULT_SETTINGS, type ClockTime, type Envelope, type EnvelopeId, type Movement, type MovementId, type Reminder, type ReminderId, type Timestamp } from './model.ts'
import { SCHEMA_VERSION } from './db.ts'
import type { Backup } from './backup.ts'

export const SEED_MARKER = 'stash-dev-seed'

const $ = (cents: number): Amount => toAmount(toCents(cents))!

type Row<M = Movement> = M extends Movement ? Omit<M, 'id' | 'recordedAt' | 'note'> & { note?: string } : never
type Spec = readonly [slug: string, emoji: string, name: string, stuffed: number]

const VARIABLE: readonly (readonly [...Spec, target: number | null])[] = [
  ['groceries', '🛒', 'groceries', 10000, 30000],
  ['fun-money', '🎉', 'fun money', 5000, 5000],
  ['credit-card', '💳', 'credit card', 45000, 45000],
  ['eating-out', '🍽️', 'eating out', 0, null],
]
const FIXED: readonly (readonly [...Spec, dueDay: DayOfMonth])[] = [
  ['rent', '🏠', 'rent', 70142, 31],
  ['phone-bill', '📱', 'phone bill', 1250, 18],
  ['student-loan', '🎓', 'student loan', 7500, 30],
]

/**
 * Relative to `today`, so the seed looks current whenever it is opened; on 2026-12-11 it is the
 * screenshots. Income $1,200 on the 1st and $800 today, then every bill and allowance stuffed
 * today: ready to stuff $611.08 from 2 deposits, groups $600.00 / $788.92 / $0.00, and the
 * emergency fund needs $833.34/mo for its $5,000 goal six months out.
 */
export function seedBackup(today: LocalDate): Backup {
  const envId = (slug: string) => `${SEED_MARKER}:${slug}` as EnvelopeId
  const common = (slug: string, emoji: string, name: string, order: number) => ({ id: envId(slug), emoji, name, order, archived: false, createdOn: firstDayOf(monthOf(today)) })
  const envelopes: Envelope[] = [
    ...VARIABLE.map(([slug, emoji, name, , target], order): Envelope => ({ ...common(slug, emoji, name, order), kind: 'variable', monthlyTarget: target === null ? null : $(target) })),
    ...FIXED.map(([slug, emoji, name, bill, dueDay], order): Envelope => ({ ...common(slug, emoji, name, order), kind: 'fixed', bill: $(bill), dueDay })),
    { ...common('emergency-fund', '🚨', 'emergency fund', 0), kind: 'savings', goal: $(500000), goalDate: addMonthsToDate(today, 6) },
  ]

  const movements: Movement[] = []
  const add = (slug: string, row: Row) =>
    movements.push({ note: '', ...row, id: `${SEED_MARKER}:${slug}` as MovementId, recordedAt: (movements.length + 1) as Timestamp } as Movement)
  add('paycheck', { kind: 'income', date: firstDayOf(monthOf(today)), amount: $(120000), note: 'paycheck' })
  add('side-gig', { kind: 'income', date: today, amount: $(80000), note: 'side gig' })
  for (const [slug, , , stuffed] of [...VARIABLE, ...FIXED]) {
    if (stuffed > 0) add(`stuffing/${envId(slug)}`, { kind: 'stuff', date: today, to: envId(slug), amount: $(stuffed) })
  }

  const reminder = (slug: string, fields: Omit<Reminder, 'id' | 'active' | 'doneThrough' | 'createdOn' | 'time'>): Reminder => ({
    id: `${SEED_MARKER}:${slug}` as ReminderId,
    time: '09:00' as ClockTime,
    active: true,
    doneThrough: null,
    createdOn: firstDayOf(monthOf(today)),
    ...fields,
  })
  const reminders: Reminder[] = [
    reminder('credit-card', { title: 'pay the credit card', amount: $(45000), envelopeId: envId('credit-card'), start: addDays(today, 2), repeat: 'monthly', leadDays: 3 }),
    reminder('plants', { title: 'water the plants', amount: null, envelopeId: null, start: addDays(today, 1), repeat: 'weekly', leadDays: 0 }),
    reminder('registration', { title: 'car registration', amount: null, envelopeId: null, start: addMonthsToDate(today, 2), repeat: 'yearly', leadDays: 7 }),
  ]

  return { format: 'stash-backup', schema: SCHEMA_VERSION, exportedAt: 0 as Timestamp, settings: DEFAULT_SETTINGS, envelopes, movements, reminders }
}
