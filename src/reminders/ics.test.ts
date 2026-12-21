import { describe, expect, it } from 'vitest'
import { addDays, addMonths, dateIn, daysInMonth, monthOf, type DayOfMonth, type LocalDate, type MonthKey } from '../budget/dates.ts'
import { deriveBudget, type FixedView } from '../budget/derive.ts'
import { DEFAULT_SETTINGS, type ClockTime, type Envelope, type EnvelopeId, type Reminder, type ReminderId, type Repeat } from '../budget/model.ts'
import { $, d, groceries } from '../budget/testLedger.ts'
import { between } from './occurrences.ts'
import { billEvent, escapeText, fileSlug, fold, icsText, reminderEvent, ruleOf, type CalendarEvent } from './ics.ts'

const STAMP = new Date(Date.UTC(2026, 11, 20, 15, 4, 5))

const reminder = (fields: Partial<Reminder> = {}): Reminder => ({
  id: 'r-1' as ReminderId,
  title: 'car insurance',
  amount: $(4000),
  envelopeId: groceries.id,
  start: d('2026-12-18'),
  time: '09:00' as ClockTime,
  repeat: 'monthly',
  leadDays: 1,
  active: true,
  doneThrough: null,
  createdOn: d('2026-12-01'),
  ...fields,
})

const fileOf = (r: Reminder, today = '2026-12-10') => {
  const budget = deriveBudget({ settings: DEFAULT_SETTINGS, envelopes: [groceries], movements: [], reminders: [r] }, d(today))
  return icsText(reminderEvent(budget.reminder(r.id)!, budget), STAMP)
}

const golden = (rule: string | null, { start = '20261218T090000', trigger = '-P1D', summary = 'car insurance', description = '$40.00 from groceries. from stash' } = {}) =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//stash//stash-budget//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    'UID:r-1@stash-budget',
    'DTSTAMP:20261220T150405Z',
    `DTSTART:${start}`,
    'DURATION:PT15M',
    ...(rule ? [`RRULE:${rule}`] : []),
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary}`,
    `TRIGGER:${trigger}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')

describe('the calendar file', () => {
  it.each([
    ['none', null],
    ['weekly', 'FREQ=WEEKLY'],
    ['biweekly', 'FREQ=WEEKLY;INTERVAL=2'],
    ['monthly', 'FREQ=MONTHLY'],
    ['yearly', 'FREQ=YEARLY'],
  ] as const)('is exactly the golden file for %s', (repeat, rule) => {
    expect(fileOf(reminder({ repeat }))).toBe(golden(rule))
  })

  it('takes the last day of short months for days 29 to 31, and feb 28 for feb 29', () => {
    expect(fileOf(reminder({ start: d('2027-01-31') }))).toBe(golden('FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1', { start: '20270131T090000' }))
    expect(ruleOf({ repeat: 'monthly', day: 29, month: 1 })).toBe('FREQ=MONTHLY;BYMONTHDAY=28,29;BYSETPOS=-1')
    expect(fileOf(reminder({ start: d('2028-02-29'), repeat: 'yearly' }))).toBe(golden('FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1', { start: '20280229T090000' }))
  })

  it('alerts on the day at its time, or its lead days before, and starts at the next owed occurrence', () => {
    expect(fileOf(reminder({ leadDays: 0, time: '18:30' as ClockTime }))).toContain('DTSTART:20261218T183000\r\nDURATION:PT15M')
    expect(fileOf(reminder({ leadDays: 0 }))).toContain('TRIGGER:-PT0M\r\n')
    expect(fileOf(reminder({ leadDays: 7 }))).toContain('TRIGGER:-P7D\r\n')
    expect(fileOf(reminder({ doneThrough: d('2026-12-18') }))).toContain('DTSTART:20270118T090000\r\n')
  })

  it('says only "from stash" for a reminder with no amount', () => {
    expect(fileOf(reminder({ amount: null, envelopeId: null }))).toContain('\r\nDESCRIPTION:from stash\r\n')
  })

  it('escapes text and folds long lines at 75 octets without splitting a character', () => {
    expect(escapeText('a\\b;c,d\ne')).toBe('a\\\\b\\;c\\,d\\ne')
    const title = 'pay the 🏠 rent, water; and the 👨‍👩‍👧 family phone plan before it renews again on the first'
    const file = fileOf(reminder({ title }))
    const lines = file.split('\r\n')
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(lines.filter((line) => line.startsWith(' ')).length).toBeGreaterThan(0)
    const unfolded = file.replace(/\r\n /g, '')
    expect(unfolded).toContain(`\r\nSUMMARY:${escapeText(title)}\r\n`)
    expect(new TextDecoder('utf-8', { fatal: true }).decode(new TextEncoder().encode(file))).toBe(file)
    expect(fold('x'.repeat(75))).toBe('x'.repeat(75))
    expect(fold('x'.repeat(76))).toBe(`${'x'.repeat(75)}\r\n x`)
  })

  it('makes a bill monthly from its next unpaid due date, at the bills alert time and lead', () => {
    const phone: Envelope = { id: 'p-1' as EnvelopeId, name: 'phone bill', emoji: '📱', order: 0, archived: false, createdOn: d('2026-12-01'), kind: 'fixed', bill: $(1250), dueDay: 31 }
    const settings = { ...DEFAULT_SETTINGS, reminderTime: '07:15' as ClockTime, reminderLead: 3 as const }
    const budget = deriveBudget({ settings, envelopes: [phone], movements: [] }, d('2026-12-20'))
    const event = billEvent(budget.envelope(phone.id) as FixedView, budget)
    expect(event).toMatchObject({ uid: 'bill:p-1', summary: 'phone bill bill', first: '2026-12-31', day: 31 })
    const file = icsText(event, STAMP)
    expect(file).toContain('UID:bill:p-1@stash-budget\r\n')
    expect(file).toContain('DTSTART:20261231T071500\r\n')
    expect(file).toContain('RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1\r\n')
    expect(file).toContain('DESCRIPTION:$12.50 from phone bill. from stash\r\n')
    expect(file).toContain('TRIGGER:-P3D\r\n')

    const paid = deriveBudget({ settings, envelopes: [phone], movements: [{ kind: 'expense', id: 'x' as never, from: phone.id, amount: $(1250), date: d('2026-12-20'), note: '', recordedAt: 1 as never }] }, d('2026-12-20'))
    expect(billEvent(paid.envelope(phone.id) as FixedView, paid).first).toBe('2027-01-31')
  })

  it('names the file from the title, never with more than letters, digits and dashes', () => {
    expect(fileSlug('Phone Bill!')).toBe('phone-bill')
    expect(fileSlug('café ☕ run')).toBe('cafe-run')
    expect(fileSlug('🎉')).toBe('reminder')
  })
})

// The few parts of RFC 5545's RRULE the file uses, expanded the way a calendar does.
function expand(rule: string | null, first: LocalDate, until: LocalDate): LocalDate[] {
  if (!rule) return [first]
  const parts = Object.fromEntries(rule.split(';').map((p) => p.split('='))) as Record<string, string>
  const interval = Number(parts.INTERVAL ?? 1)
  const dates: LocalDate[] = []
  if (parts.FREQ === 'WEEKLY') {
    for (let at = first; at <= until; at = addDays(at, 7 * interval)) dates.push(at)
    return dates
  }
  const days = parts.BYMONTHDAY?.split(',').map(Number) ?? [Number(first.slice(8))]
  const monthsStep = parts.FREQ === 'YEARLY' ? 12 : 1
  for (let month = monthOf(first); dateIn(month, 1) <= until; month = addMonths(month, monthsStep)) {
    const target = parts.BYMONTH ? (`${month.slice(0, 5)}${parts.BYMONTH.padStart(2, '0')}` as MonthKey) : month
    const valid = days.filter((day) => day <= daysInMonth(target)).map((day) => dateIn(target, day as DayOfMonth))
    const picked = parts.BYSETPOS === '-1' ? valid.slice(-1) : valid
    dates.push(...picked.filter((at) => at >= first && at <= until))
  }
  return dates
}

describe("the repeat rule matches the app's own occurrences for a year", () => {
  const cases: readonly (readonly [string, Repeat])[] = [
    ['2026-12-18', 'weekly'],
    ['2026-12-18', 'biweekly'],
    ['2026-12-18', 'monthly'],
    ['2027-01-29', 'monthly'],
    ['2027-01-30', 'monthly'],
    ['2027-01-31', 'monthly'],
    ['2027-03-31', 'monthly'],
    ['2028-01-31', 'monthly'],
    ['2026-12-18', 'yearly'],
    ['2028-02-29', 'yearly'],
  ]
  it.each(cases)('from %s, %s', (start, repeat) => {
    const event: CalendarEvent = reminderEvent({ reminder: reminder({ start: d(start), repeat }), next: d(start) } as never, { format: String, envelope: () => undefined } as never)
    const until = repeat === 'yearly' ? addDays(d(start), 365 * 8) : addDays(d(start), 365)
    expect(expand(ruleOf(event), event.first, until)).toEqual(between(d(start), repeat, d(start), until))
  })

  it('from a clamped occurrence on, as a bill due on the 31st that starts in february', () => {
    const event = { repeat: 'monthly', day: 31, month: 2 } as const
    const until = d('2028-02-28')
    expect(expand(ruleOf(event), d('2027-02-28'), until)).toEqual(between(d('2027-01-31'), 'monthly', d('2027-02-28'), until))
  })
})
