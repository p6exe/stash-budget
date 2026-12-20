import { describe, expect, it } from 'vitest'
import { monthOf, type LocalDate } from '../budget/dates.ts'
import { DEFAULT_SETTINGS, withRollover, type RolloverChange } from '../budget/model.ts'
import { readRollover } from './rollover.ts'

const d = (s: string) => s as LocalDate
const read = (rollover: readonly RolloverChange[], today: string) => readRollover({ settings: { ...DEFAULT_SETTINGS, rollover }, thisMonth: monthOf(d(today)) }, 'en-US')

describe('the rollover switch', () => {
  const off = withRollover([], false, d('2026-12-20'))
  const stays = "what's left in an envelope on the 1st stays there."

  it('is on until it is switched off, which starts next month and then says so for every month', () => {
    expect(read([], '2026-12-20')).toEqual({ on: true, words: stays })
    expect(read(off, '2026-12-20')).toEqual({ on: false, words: "from january 1, what's left in variable envelopes goes back to ready to stuff. bills and savings always carry over." })
    expect(read(off, '2027-01-02')).toEqual({ on: false, words: "on the 1st of each month, what's left in variable envelopes goes back to ready to stuff. bills and savings always carry over." })
  })

  it('switched back before it started, says nothing is coming', () => {
    expect(read(withRollover(off, true, d('2026-12-31')), '2026-12-31')).toEqual({ on: true, words: stays })
  })

  it('switched back later, names the month that starts in', () => {
    const on = withRollover(off, true, d('2027-01-02'))
    expect(read(on, '2027-01-02')).toEqual({ on: true, words: "from february 1, what's left in an envelope stays there." })
    expect(read(on, '2027-02-01')).toEqual({ on: true, words: stays })
  })
})
