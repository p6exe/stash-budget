import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonths,
  addMonthsToDate,
  dateIn,
  daysOf,
  localDateOf,
  monthOf,
  monthsBetween,
  parseLocalDate,
  type LocalDate,
  type MonthKey,
} from './dates.ts'

const d = (s: string) => s as LocalDate
const m = (s: string) => s as MonthKey

describe('parseLocalDate', () => {
  it.each(['2026-02-29', '2026-13-01', '2026-04-31', '2026-00-10', '2026-2-1', '', '2026-12-11T00:00'])('rejects %j', (text) => {
    expect(parseLocalDate(text)).toBeNull()
  })

  it.each(['2028-02-29', '2026-12-31', '2027-01-01'])('accepts %j', (text) => {
    expect(parseLocalDate(text)).toBe(text)
  })
})

describe('localDateOf', () => {
  it('uses the local calendar fields of the instant', () => {
    expect(localDateOf(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31')
    expect(localDateOf(new Date(2027, 0, 1, 0, 0))).toBe('2027-01-01')
    expect(localDateOf(new Date(2026, 2, 8, 2, 30))).toBe('2026-03-08')
  })
})

describe('day arithmetic', () => {
  it('moves exactly one calendar day across DST changes and year ends', () => {
    expect(addDays(d('2026-03-07'), 1)).toBe('2026-03-08')
    expect(addDays(d('2026-03-08'), 1)).toBe('2026-03-09')
    expect(addDays(d('2026-10-31'), 1)).toBe('2026-11-01')
    expect(addDays(d('2026-03-29'), -1)).toBe('2026-03-28')
    expect(addDays(d('2026-12-31'), 1)).toBe('2027-01-01')
    expect(addDays(d('2027-01-01'), -1)).toBe('2026-12-31')
  })

  it('clamps a due day to short months', () => {
    expect(dateIn(m('2027-02'), 31)).toBe('2027-02-28')
    expect(dateIn(m('2028-02'), 31)).toBe('2028-02-29')
    expect(dateIn(m('2026-04'), 31)).toBe('2026-04-30')
    expect(dateIn(m('2026-12'), 18)).toBe('2026-12-18')
  })

  it('counts and steps months', () => {
    expect(monthsBetween(m('2026-12'), m('2027-06'))).toBe(6)
    expect(monthsBetween(m('2027-06'), m('2026-12'))).toBe(-6)
    expect(addMonths(m('2026-12'), 1)).toBe('2027-01')
    expect(addMonths(m('2027-01'), -1)).toBe('2026-12')
    expect(addMonthsToDate(d('2027-01-31'), 1)).toBe('2027-02-28')
    expect(addMonthsToDate(d('2026-12-11'), 6)).toBe('2027-06-11')
    expect(monthOf(d('2026-12-11'))).toBe('2026-12')
  })

  it('lists every day of a month', () => {
    expect(daysOf(m('2026-12'))).toHaveLength(31)
    expect(daysOf(m('2028-02')).at(-1)).toBe('2028-02-29')
    expect(daysOf(m('2026-12'))[0]).toBe('2026-12-01')
  })
})
