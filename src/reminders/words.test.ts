import { describe, expect, it } from 'vitest'
import { deriveBudget } from '../budget/derive.ts'
import { DEFAULT_SETTINGS, type ClockTime, type Envelope, type EnvelopeId, type Reminder, type ReminderId } from '../budget/model.ts'
import { $, d, groceries } from '../budget/testLedger.ts'
import { alertWords, billLineWords, reminderLineWords, scheduleWords, timeWords, whenWords } from './words.ts'
import type { FixedView } from '../budget/derive.ts'

const t = (s: string) => s as ClockTime
const reminder = (fields: Partial<Reminder> = {}): Reminder => ({
  id: 'r' as ReminderId,
  title: 'car insurance',
  amount: null,
  envelopeId: null,
  start: d('2026-12-18'),
  time: t('09:00'),
  repeat: 'monthly',
  leadDays: 1,
  active: true,
  doneThrough: null,
  createdOn: d('2026-12-01'),
  ...fields,
})
const phone: Envelope = { id: 'p' as EnvelopeId, name: 'phone bill', emoji: '📱', order: 0, archived: false, createdOn: d('2026-12-01'), kind: 'fixed', bill: $(1250), dueDay: 21 }
const budgetOn = (today: string, reminders: Reminder[] = [], envelopes: Envelope[] = [groceries, phone]) => deriveBudget({ settings: DEFAULT_SETTINGS, envelopes, movements: [], reminders }, d(today))

describe('reminder words', () => {
  it.each([
    ['00:05', '12:05 am'],
    ['09:00', '9:00 am'],
    ['12:30', '12:30 pm'],
    ['18:45', '6:45 pm'],
  ])('says %s as %s', (time, words) => {
    expect(timeWords(t(time))).toBe(words)
  })

  it.each([
    ['2026-12-20', 'due today'],
    ['2026-12-21', 'due tomorrow'],
    ['2026-12-27', 'due in 7 days'],
    ['2026-12-19', '1 day late'],
    ['2026-12-17', '3 days late'],
  ])('says when %s is', (date, words) => {
    expect(whenWords(d(date), d('2026-12-20'))).toBe(words)
  })

  it.each([
    [{ repeat: 'monthly' }, 'every month on the 18th at 9:00 am, alert 1 day before'],
    [{ repeat: 'monthly', start: d('2027-01-31') }, "every month on the 31st, or the month's last day when it is shorter at 9:00 am, alert 1 day before"],
    [{ repeat: 'weekly', leadDays: 0 }, 'every friday at 9:00 am, alert on the day'],
    [{ repeat: 'biweekly', leadDays: 3 }, 'every 2 weeks on friday at 9:00 am, alert 3 days before'],
    [{ repeat: 'yearly', leadDays: 7, time: t('18:30') }, 'every year on december 18 at 6:30 pm, alert 7 days before'],
    [{ repeat: 'none' }, 'on friday, december 18, 2026 at 9:00 am, alert 1 day before'],
  ] as const)('puts a schedule in words: %o', (fields, words) => {
    expect(scheduleWords(reminder(fields))).toBe(words)
  })

  it('says a row of needs you, with pay and done for a reminder with an amount, and pay alone for a bill', () => {
    const paid = reminder({ amount: $(4000), envelopeId: groceries.id, start: d('2026-12-19') })
    const b = budgetOn('2026-12-20', [paid])
    const [bill, late] = [b.needsYou.find((i) => i.kind === 'bill')!, b.needsYou.find((i) => i.kind === 'reminder')!]
    expect(alertWords(late, b)).toEqual({
      emoji: '🛒',
      title: 'car insurance',
      when: '1 day late',
      amount: '$40.00',
      label: 'car insurance, $40.00, 1 day late',
      pay: 'pay car insurance, spends $40.00 from groceries today',
      short: 'paying it leaves groceries overspent by $40.00',
      done: 'mark car insurance done',
    })
    expect(alertWords(bill, b)).toMatchObject({ emoji: '📱', title: 'phone bill', when: 'due tomorrow', amount: '$12.50', pay: 'pay phone bill, spends $12.50 from phone bill today', done: null })
    const bell = budgetOn('2026-12-18', [reminder()]).needsYou[0]
    expect(alertWords(bell, budgetOn('2026-12-18'))).toMatchObject({ emoji: '🔔', amount: null, label: 'car insurance, due today', pay: null })
  })

  it('says each line of the reminders sheet', () => {
    const b = budgetOn('2026-12-10', [reminder(), reminder({ id: 'off' as ReminderId, active: false }), reminder({ id: 'once' as ReminderId, repeat: 'none', doneThrough: d('2026-12-18'), amount: $(500), envelopeId: groceries.id })])
    expect(reminderLineWords(b.reminder('r' as ReminderId)!, b)).toBe('next dec 18 · every month on the 18th · alert 1 day before')
    expect(reminderLineWords(b.reminder('off' as ReminderId)!, b)).toBe('off · every month on the 18th · alert 1 day before')
    expect(reminderLineWords(b.reminder('once' as ReminderId)!, b)).toBe('$5.00 · was dec 18')
    const later = budgetOn('2026-12-20', [reminder()])
    expect(reminderLineWords(later.reminder('r' as ReminderId)!, later)).toBe('2 days late · every month on the 18th · alert 1 day before')
    expect(billLineWords(b.envelope(phone.id) as FixedView, b)).toBe('the 21st of each month · alert 1 day before at 9:00 am')
  })
})
