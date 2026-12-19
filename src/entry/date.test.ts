import { describe, expect, it } from 'vitest'
import type { LocalDate } from '../budget/dates.ts'
import { dateNote, dayName } from './date.ts'

const d = (s: string) => s as LocalDate
const TODAY = d('2026-12-20')

describe('the day of an income', () => {
  it.each([
    ['2026-12-20', 'today', { ok: true, words: '' }],
    ['2026-12-19', 'yesterday', { ok: true, words: 'counted from dec 19' }],
    ['2026-12-24', 'dec 24', { ok: true, words: 'scheduled. it counts from dec 24, not before' }],
    ['2027-01-03', 'jan 3, 2027', { ok: true, words: 'scheduled. it counts from jan 3, 2027, not before' }],
    ['2025-12-20', 'dec 20, 2025', { ok: true, words: 'counted from dec 20, 2025' }],
    ['2025-12-19', 'dec 19, 2025', { ok: false, words: 'pick a date within a year of today' }],
    ['2027-12-21', 'dec 21, 2027', { ok: false, words: 'pick a date within a year of today' }],
    ['2062-12-24', 'dec 24, 2062', { ok: false, words: 'pick a date within a year of today' }],
  ])('%s is "%s"', (date, name, note) => {
    expect(dayName(d(date), TODAY, 'en-US')).toBe(name)
    expect(dateNote(d(date), TODAY, 'en-US')).toEqual(note)
  })
})
