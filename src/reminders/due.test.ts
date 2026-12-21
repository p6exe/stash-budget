import { describe, expect, it } from 'vitest'
import { deriveBudget, type Snapshot } from '../budget/derive.ts'
import { DEFAULT_SETTINGS, reminderPaymentId, type ClockTime, type Envelope, type EnvelopeId, type Movement, type Reminder, type ReminderId, type Repeat, type Timestamp } from '../budget/model.ts'
import { $, d, groceries } from '../budget/testLedger.ts'
import { between, firstFrom, lastUntil, occurrence } from './occurrences.ts'

const reminder = (fields: Partial<Reminder> = {}): Reminder => ({
  id: 'rem' as ReminderId,
  title: 'car insurance',
  amount: null,
  envelopeId: null,
  start: d('2026-12-18'),
  time: '09:00' as ClockTime,
  repeat: 'monthly',
  leadDays: 1,
  active: true,
  doneThrough: null,
  createdOn: d('2026-12-01'),
  ...fields,
})

const budgetOn = (today: string, reminders: readonly Reminder[], { movements = [] as Movement[], envelopes = [groceries] as Envelope[], settings = DEFAULT_SETTINGS } = {}) =>
  deriveBudget({ settings, envelopes, movements, reminders } satisfies Snapshot, d(today))

const stateOn = (today: string, r: Reminder, movements: Movement[] = []) => budgetOn(today, [r], { movements }).reminder(r.id)!

const paying = (r: Reminder, occurrence: string, date = occurrence): Movement => ({
  kind: 'expense',
  id: reminderPaymentId(r.id, d(occurrence)),
  from: groceries.id,
  amount: $(4000),
  date: d(date),
  note: r.title,
  recordedAt: 1 as Timestamp,
})

const listOf = (start: string, repeat: Repeat, count: number) => Array.from({ length: count }, (_, n) => occurrence(d(start), repeat, n))

describe('occurrences', () => {
  it.each([
    ['2027-01-31', 'monthly', ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']],
    ['2027-01-30', 'monthly', ['2027-01-30', '2027-02-28', '2027-03-30', '2027-04-30']],
    ['2027-12-29', 'monthly', ['2027-12-29', '2028-01-29', '2028-02-29', '2028-03-29']],
    ['2026-12-29', 'monthly', ['2026-12-29', '2027-01-29', '2027-02-28', '2027-03-29']],
    ['2028-02-29', 'yearly', ['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']],
    ['2026-12-18', 'weekly', ['2026-12-18', '2026-12-25', '2027-01-01']],
    ['2026-12-18', 'biweekly', ['2026-12-18', '2027-01-01', '2027-01-15']],
  ] as const)('clamps %s %s to short months, anchored to the start', (start, repeat, expected) => {
    expect(listOf(start, repeat, expected.length)).toEqual(expected)
  })

  it('has one occurrence for a one-time reminder', () => {
    expect(listOf('2026-12-18', 'none', 2)).toEqual(['2026-12-18', null])
    expect(firstFrom(d('2026-12-18'), 'none', d('2026-12-19'))).toBeNull()
    expect(lastUntil(d('2026-12-18'), 'none', d('2026-12-17'))).toBeNull()
  })

  it('finds the occurrence on either side of a day, and every one in between', () => {
    expect(firstFrom(d('2027-01-31'), 'monthly', d('2027-03-01'))).toBe('2027-03-31')
    expect(lastUntil(d('2027-01-31'), 'monthly', d('2027-03-30'))).toBe('2027-02-28')
    expect(firstFrom(d('2026-12-18'), 'biweekly', d('2027-01-01'))).toBe('2027-01-01')
    expect(lastUntil(d('2026-12-18'), 'weekly', d('2026-12-17'))).toBeNull()
    expect(between(d('2026-12-18'), 'weekly', d('2027-01-01'), d('2027-01-31'))).toEqual(['2027-01-01', '2027-01-08', '2027-01-15', '2027-01-22', '2027-01-29'])
  })
})

describe('when a reminder is due', () => {
  it('alerts from its lead days before, on the day, and late, folding missed ones into the latest', () => {
    const r = reminder({ leadDays: 3 })
    expect(stateOn('2026-12-14', r)).toMatchObject({ pending: '2026-12-18', shown: null, next: '2026-12-18' })
    expect(stateOn('2026-12-15', r).shown).toBe('2026-12-18')
    expect(stateOn('2026-12-18', r).shown).toBe('2026-12-18')
    expect(stateOn('2027-01-20', r)).toMatchObject({ pending: '2026-12-18', shown: '2027-01-18', next: '2027-01-18' })
  })

  it('alerts on the day only, with no lead days', () => {
    const r = reminder({ leadDays: 0 })
    expect(stateOn('2026-12-17', r).shown).toBeNull()
    expect(stateOn('2026-12-18', r).shown).toBe('2026-12-18')
  })

  it('is settled through what was marked done, which settles every occurrence before it', () => {
    const r = reminder({ doneThrough: d('2027-01-18') })
    expect(stateOn('2027-01-20', r)).toMatchObject({ settledThrough: '2027-01-18', pending: '2027-02-18', shown: null })
    expect(stateOn('2027-02-17', r).shown).toBe('2027-02-18')
  })

  it('is settled through the latest occurrence with a payment, edited to another day or not, and undoing it owes it again', () => {
    const r = reminder({ amount: $(4000), envelopeId: groceries.id })
    const paid = paying(r, '2026-12-18', '2026-12-25')
    expect(stateOn('2026-12-25', r, [paid])).toMatchObject({ settledThrough: '2026-12-18', shown: null, next: '2027-01-18' })
    expect(stateOn('2026-12-25', r, [paying(r, '2026-12-18'), paying(r, '2027-01-18', '2026-12-25')]).settledThrough).toBe('2027-01-18')
    expect(stateOn('2026-12-25', reminder({ doneThrough: d('2027-01-18') }), [paid]).settledThrough).toBe('2027-01-18')
    expect(stateOn('2026-12-25', r).shown).toBe('2026-12-18')
  })

  it('owes nothing from before the day it was made', () => {
    const r = reminder({ start: d('2026-10-05'), createdOn: d('2026-12-20') })
    expect(stateOn('2026-12-20', r)).toMatchObject({ pending: '2027-01-05', shown: null })
    expect(stateOn('2027-01-04', r).shown).toBe('2027-01-05')
  })

  it('is never shown while off, and a settled one-time reminder is finished', () => {
    expect(stateOn('2026-12-18', reminder({ active: false }))).toMatchObject({ shown: null, next: '2026-12-18', finished: false })
    const once = reminder({ repeat: 'none' })
    expect(stateOn('2026-12-30', once)).toMatchObject({ shown: '2026-12-18', finished: false })
    expect(stateOn('2026-12-30', { ...once, doneThrough: d('2026-12-18') })).toMatchObject({ shown: null, next: null, finished: true })
  })

  it('lists reminders to come by their next date, finished ones last', () => {
    const b = budgetOn('2026-12-20', [
      reminder({ id: 'done' as ReminderId, title: 'a', repeat: 'none', doneThrough: d('2026-12-18') }),
      reminder({ id: 'late' as ReminderId, title: 'b', start: d('2027-01-02') }),
      reminder({ id: 'soon' as ReminderId, title: 'c', start: d('2026-12-19') }),
    ])
    expect(b.reminders.map((s) => s.reminder.id)).toEqual(['soon', 'late', 'done'])
  })
})

describe('needs you', () => {
  const phone: Envelope = { id: 'p' as EnvelopeId, name: 'phone bill', emoji: '📱', order: 1, archived: false, createdOn: d('2026-12-01'), kind: 'fixed', bill: $(1250), dueDay: 21 }

  it('holds bills from their lead day and while overdue or missed, and reminders that alert, overdue first, then by date', () => {
    const late = reminder({ id: 'late' as ReminderId, title: 'late one', start: d('2026-12-10'), repeat: 'none' })
    const soon = reminder({ id: 'soon' as ReminderId, title: 'soon one', start: d('2026-12-21') })
    const later = reminder({ id: 'later' as ReminderId, title: 'later one', start: d('2026-12-27'), leadDays: 7 })
    const far = reminder({ id: 'far' as ReminderId, title: 'far one', start: d('2026-12-28'), leadDays: 7 })
    const b = budgetOn('2026-12-20', [far, later, soon, late], { envelopes: [groceries, phone] })
    expect(b.needsYou.map((item) => [item.kind, item.date, item.overdue])).toEqual([
      ['reminder', '2026-12-10', true],
      ['bill', '2026-12-21', false],
      ['reminder', '2026-12-21', false],
      ['reminder', '2026-12-27', false],
    ])
    expect(budgetOn('2026-12-20', [], { envelopes: [phone], settings: { ...DEFAULT_SETTINGS, reminderLead: 0 } }).needsYou).toEqual([])
    expect(budgetOn('2026-12-20', [], { envelopes: [phone], settings: { ...DEFAULT_SETTINGS, reminderLead: 7 } }).needsYou).toHaveLength(1)
    expect(budgetOn('2026-12-24', [], { envelopes: [phone], settings: { ...DEFAULT_SETTINGS, reminderLead: 0 } }).needsYou).toMatchObject([{ kind: 'bill', overdue: true }])
  })

  it("puts last month's missed bill in, and nothing for a bill that is paid or scheduled", () => {
    const missed = budgetOn('2027-01-02', [], { envelopes: [phone] }).needsYou
    expect(missed).toMatchObject([{ kind: 'bill', month: '2026-12', overdue: true }])
    const scheduled: Movement = { kind: 'expense', id: 's' as never, from: phone.id, amount: $(1250), date: d('2026-12-22'), note: '', recordedAt: 1 as Timestamp }
    expect(budgetOn('2026-12-21', [], { envelopes: [phone], movements: [scheduled] }).needsYou).toEqual([])
  })

  it('says what paying a reminder leaves, and nothing for one with no amount or an archived envelope', () => {
    const paid = reminder({ amount: $(4000), envelopeId: groceries.id })
    expect(budgetOn('2026-12-18', [paid]).needsYou).toMatchObject([{ kind: 'reminder', leaves: -4000 }])
    expect(budgetOn('2026-12-18', [reminder()]).needsYou).toMatchObject([{ kind: 'reminder', leaves: null, envelope: null }])
    expect(budgetOn('2026-12-18', [paid], { envelopes: [{ ...groceries, archived: true }] }).needsYou).toMatchObject([{ kind: 'reminder', leaves: null }])
  })
})

describe('the month', () => {
  it("dots each owed occurrence, folding missed ones, and counts them among what's coming", () => {
    const weekly = reminder({ start: d('2026-12-04'), repeat: 'weekly' })
    const b = budgetOn('2026-12-20', [weekly])
    const days = b.month(b.thisMonth).days.filter((day) => day.reminders.length > 0).map((day) => day.date)
    expect(days).toEqual(['2026-12-18', '2026-12-25'])
    expect(b.month(b.thisMonth).upcoming.filter((u) => u.kind === 'reminder').map((u) => [u.date, u.overdue])).toEqual([
      ['2026-12-18', true],
      ['2026-12-25', false],
    ])
    expect(b.month('2027-01' as never).upcoming).toHaveLength(5)
    expect(budgetOn('2026-12-20', [{ ...weekly, active: false }]).month(b.thisMonth).upcoming).toEqual([])
  })
})
