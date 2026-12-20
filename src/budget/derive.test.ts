import { describe, expect, it } from 'vitest'
import { deriveBudget, type Budget, type FixedView, type SavingsView } from './derive.ts'
import { addDays, type LocalDate, type MonthKey } from './dates.ts'
import { toAmount, toCents, type Amount } from './money.ts'
import {
  DEFAULT_SETTINGS,
  READY,
  withRollover,
  type Envelope,
  type EnvelopeId,
  type Movement,
  type MovementId,
  type Pot,
  type RolloverChange,
  type Timestamp,
} from './model.ts'

const d = (s: string) => s as LocalDate
const mk = (s: string) => s as MonthKey
const $ = (n: number): Amount => toAmount(toCents(n))!
const id = (s: string) => s as EnvelopeId

const base = { emoji: '✉️', archived: false, createdOn: d('2026-01-01') }
const groceries: Envelope = { ...base, id: id('groceries'), name: 'groceries', order: 0, kind: 'variable', monthlyTarget: $(30000) }
const fun: Envelope = { ...base, id: id('fun'), name: 'fun money', order: 1, kind: 'variable', monthlyTarget: null }
const bills = { ...base, createdOn: d('2026-12-01') }
const rent: Envelope = { ...bills, id: id('rent'), name: 'rent', order: 0, kind: 'fixed', bill: $(70142), dueDay: 31 }
const phone: Envelope = { ...bills, id: id('phone'), name: 'phone bill', order: 1, kind: 'fixed', bill: $(1250), dueDay: 18 }
const fund: Envelope = { ...base, id: id('fund'), name: 'emergency fund', order: 0, kind: 'savings', goal: $(500000), goalDate: d('2027-06-11') }
const ALL = [groceries, fun, rent, phone, fund]

type Fields<M = Movement> = M extends Movement ? Omit<M, 'id' | 'recordedAt' | 'note'> : never

/** A readable ledger: movements get ids and recordedAt in the order they are written. `stuff` is the stuff sheet's, `fromReady` a move. */
function book(envelopes: readonly Envelope[] = ALL, rollover: readonly RolloverChange[] = []) {
  const movements: Movement[] = []
  const write = (m: Fields, id = `m${movements.length}`) => {
    movements.push({ ...m, id: id as MovementId, recordedAt: movements.length as Timestamp, note: '' } as Movement)
    return api
  }
  const api = {
    income: (date: string, amount: number) => write({ kind: 'income', date: d(date), amount: $(amount) }),
    stuff: (date: string, to: Envelope, amount: number) => write({ kind: 'stuff', date: d(date), to: to.id, amount: $(amount) }, `m${movements.length}/${to.id}`),
    fromReady: (date: string, to: Envelope, amount: number) => write({ kind: 'stuff', date: d(date), to: to.id, amount: $(amount) }),
    move: (date: string, from: Envelope, to: Envelope | typeof READY, amount: number) =>
      write({ kind: 'move', date: d(date), from: from.id, to: (to === READY ? READY : to.id) as Pot, amount: $(amount) }),
    expense: (date: string, from: Envelope, amount: number) => write({ kind: 'expense', date: d(date), from: from.id, amount: $(amount) }),
    refund: (date: string, to: Envelope, amount: number) => write({ kind: 'refund', date: d(date), to: to.id, amount: $(amount) }),
    at: (today: string): Budget => deriveBudget({ settings: { ...DEFAULT_SETTINGS, rollover }, envelopes, movements }, d(today)),
    movements,
  }
  return api
}

const balance = (b: Budget, e: Envelope) => b.envelope(e.id)!.balance

describe('ready to stuff', () => {
  it('adds income, subtracts stuffing, and adds back money moved to ready', () => {
    const b = book().income('2026-12-01', 200000).stuff('2026-12-02', groceries, 30000).move('2026-12-03', groceries, READY, 5000).at('2026-12-11')
    expect(b.ready.amount).toBe(175000)
    expect(b.ready.incomeThisMonth).toBe(200000)
    expect(b.ready.stuffedThisMonth).toBe(30000)
    expect(b.ready.returnedThisMonth).toBe(5000)
  })

  it('counts deposits this month only', () => {
    const b = book().income('2026-11-28', 100).income('2026-12-01', 200).income('2026-12-05', 300).at('2026-12-11')
    expect(b.ready.depositsThisMonth).toBe(2)
    expect(b.ready.incomeThisMonth).toBe(500)
    expect(b.ready.amount).toBe(600)
  })

  it('ignores expenses, refunds and moves between envelopes', () => {
    const b = book()
      .income('2026-12-01', 10000)
      .stuff('2026-12-01', groceries, 6000)
      .expense('2026-12-02', groceries, 1000)
      .refund('2026-12-03', groceries, 500)
      .move('2026-12-04', groceries, fun, 2000)
      .at('2026-12-11')
    expect(b.ready.amount).toBe(4000)
  })

  it('goes negative when more was stuffed than came in', () => {
    expect(book().income('2026-12-01', 1000).stuff('2026-12-01', groceries, 1500).at('2026-12-11').ready.amount).toBe(-500)
  })

  it('counts a scheduled income only once its day arrives, with no write', () => {
    const ledger = book().income('2026-12-01', 1000).income('2026-12-15', 5000)
    expect(ledger.at('2026-12-14').ready.amount).toBe(1000)
    expect(ledger.at('2026-12-14').ready.depositsThisMonth).toBe(1)
    expect(ledger.at('2026-12-15').ready.amount).toBe(6000)
  })
})

describe('envelope balance and carry', () => {
  it('is stuffed + moved in + refunds − moved out − spent', () => {
    const b = book()
      .income('2026-12-01', 50000)
      .stuff('2026-12-01', groceries, 10000)
      .expense('2026-12-02', groceries, 4210)
      .refund('2026-12-03', groceries, 1000)
      .move('2026-12-04', groceries, fun, 500)
      .at('2026-12-11')
    expect(balance(b, groceries)).toBe(6290)
    expect(balance(b, fun)).toBe(500)
  })

  it('does not count a scheduled expense until its day', () => {
    const ledger = book().income('2026-12-01', 10000).stuff('2026-12-01', groceries, 10000).expense('2026-12-20', groceries, 3000)
    expect(balance(ledger.at('2026-12-19'), groceries)).toBe(10000)
    expect(balance(ledger.at('2026-12-20'), groceries)).toBe(7000)
  })

  it("carries last month's leftover into this month by default", () => {
    const b = book().income('2026-11-01', 10000).stuff('2026-11-01', groceries, 10000).expense('2026-11-15', groceries, 3000).at('2026-12-11')
    const view = b.envelope(groceries.id)!
    expect(view.carriedIn).toBe(7000)
    expect(view.balance).toBe(7000)
    expect(b.envelopeMonth(groceries.id, mk('2026-11'))!.balance).toBe(7000)
  })

  it("shows december's leftovers in january before january begins", () => {
    const b = book().income('2026-12-01', 10000).stuff('2026-12-01', groceries, 10000).expense('2026-12-05', groceries, 2500).at('2026-12-11')
    expect(b.envelopeMonth(groceries.id, mk('2027-01'))!.carriedIn).toBe(7500)
  })

  it('carries an overspent balance as a negative', () => {
    const b = book().stuff('2026-11-01', groceries, 1000).expense('2026-11-20', groceries, 3000).at('2026-12-11')
    expect(b.envelope(groceries.id)!.carriedIn).toBe(-2000)
    expect(b.envelope(groceries.id)!.status).toBe('overspent')
  })
})

describe('rollover off', () => {
  const offFromDecember = withRollover([], false, d('2026-11-20'))

  it('returns a positive variable leftover to ready to stuff on the 1st', () => {
    const b = book(ALL, offFromDecember).income('2026-11-01', 10000).stuff('2026-11-01', groceries, 10000).expense('2026-11-10', groceries, 3000).at('2026-12-11')
    const view = b.envelope(groceries.id)!
    expect(view.returned).toBe(7000)
    expect(view.carriedIn).toBe(0)
    expect(view.balance).toBe(0)
    expect(b.ready.amount).toBe(7000)
    expect(b.ready).toMatchObject({ sweptThisMonth: 7000, returnedThisMonth: 0 })
  })

  it('keeps an overspent variable balance in the envelope', () => {
    const b = book(ALL, offFromDecember).income('2026-11-01', 5000).stuff('2026-11-01', groceries, 1000).expense('2026-11-10', groceries, 3000).at('2026-12-11')
    expect(b.envelope(groceries.id)!.carriedIn).toBe(-2000)
    expect(b.ready.amount).toBe(4000)
  })

  it('always carries fixed and savings envelopes', () => {
    const b = book(ALL, offFromDecember).income('2026-11-01', 100000).stuff('2026-11-01', rent, 70142).stuff('2026-11-01', fund, 20000).at('2026-12-11')
    expect(b.envelope(rent.id)!.carriedIn).toBe(70142)
    expect(b.envelope(fund.id)!.carriedIn).toBe(20000)
  })

  it('shrinks the return when a backdated expense is entered later, with no other write', () => {
    const ledger = book(ALL, offFromDecember).income('2026-11-01', 10000).stuff('2026-11-01', groceries, 10000)
    expect(ledger.at('2026-12-11').ready.amount).toBe(10000)
    ledger.expense('2026-11-29', groceries, 4000)
    expect(ledger.at('2026-12-11').envelope(groceries.id)!.returned).toBe(6000)
    expect(ledger.at('2026-12-11').ready.amount).toBe(6000)
  })
})

describe('rollover history', () => {
  it('takes effect next month and never rewrites a month already lived', () => {
    const offInMarch = withRollover([], false, d('2027-03-10'))
    expect(offInMarch).toEqual([{ from: '2027-04', on: false }])
    const ledger = () => book(ALL, offInMarch).stuff('2027-01-05', groceries, 1000).stuff('2027-03-05', groceries, 500)
    const b = ledger().at('2027-04-02')
    expect(b.envelopeMonth(groceries.id, mk('2027-02'))!.carriedIn).toBe(1000)
    expect(b.envelopeMonth(groceries.id, mk('2027-03'))!.carriedIn).toBe(1000)
    expect(b.envelopeMonth(groceries.id, mk('2027-04'))!.returned).toBe(1500)
  })

  it('sweeps only the months it was off, when switched off and back on', () => {
    const off = withRollover([], false, d('2026-12-05'))
    const offThenOn = withRollover(off, true, d('2027-01-20'))
    expect(offThenOn).toEqual([
      { from: '2027-01', on: false },
      { from: '2027-02', on: true },
    ])
    const b = book(ALL, offThenOn).stuff('2026-12-01', groceries, 1000).stuff('2027-01-02', groceries, 300).at('2027-03-01')
    expect(b.envelopeMonth(groceries.id, mk('2027-01'))!.returned).toBe(1000)
    expect(b.envelopeMonth(groceries.id, mk('2027-02'))!.returned).toBe(0)
    expect(b.envelopeMonth(groceries.id, mk('2027-02'))!.carriedIn).toBe(300)
  })

  it('is idempotent and drops a toggle undone in the same month', () => {
    const off = withRollover([], false, d('2026-12-05'))
    expect(withRollover(off, false, d('2026-12-20'))).toEqual(off)
    expect(withRollover(off, true, d('2026-12-20'))).toEqual([])
  })
})

describe('spent since you last stuffed', () => {
  it('is null before the first stuff', () => {
    expect(book().income('2026-12-01', 1000).at('2026-12-11').spentSinceLastStuff).toBeNull()
  })

  it('counts expenses after the latest stuff in ledger order, split by kind', () => {
    const b = book()
      .income('2026-12-01', 200000)
      .stuff('2026-12-01', groceries, 10000)
      .stuff('2026-12-01', rent, 70142)
      .expense('2026-12-05', groceries, 999)
      .stuff('2026-12-08', fun, 5000)
      .expense('2026-12-09', groceries, 4210)
      .expense('2026-12-10', rent, 70142)
      .at('2026-12-11')
    const since = b.spentSinceLastStuff!
    expect(since.on).toBe('2026-12-08')
    expect(since.spent).toBe(74352)
    expect(since.spentByKind).toEqual({ variable: 4210, fixed: 70142, savings: 0 })
    expect(since.bar).toEqual({ variable: 10000 - 999 - 4210 + 5000, fixed: 0, spent: 74352 })
  })

  it('does not start over when money is moved out of ready, and is null when that is all there was', () => {
    const moved = book().income('2026-12-01', 10000).fromReady('2026-12-02', groceries, 1000)
    expect(moved.at('2026-12-11').spentSinceLastStuff).toBeNull()
    const b = moved.stuff('2026-12-03', groceries, 1000).expense('2026-12-04', groceries, 300).fromReady('2026-12-05', groceries, 500).at('2026-12-11')
    expect(b.spentSinceLastStuff).toMatchObject({ on: '2026-12-03', spent: 300 })
  })

  it('on payday, excludes an expense recorded before the stuff and includes one after', () => {
    const b = book()
      .income('2026-12-11', 10000)
      .stuff('2026-12-01', groceries, 1000)
      .expense('2026-12-11', groceries, 100)
      .stuff('2026-12-11', groceries, 5000)
      .expense('2026-12-11', groceries, 250)
      .at('2026-12-11')
    expect(b.spentSinceLastStuff!.spent).toBe(250)
  })
})

describe('spend-free days', () => {
  const ledger = () =>
    book()
      .income('2026-12-03', 200000)
      .stuff('2026-12-03', groceries, 10000)
      .stuff('2026-12-03', rent, 70142)
      .expense('2026-12-05', groceries, 1000)
      .expense('2026-12-07', rent, 70142)
      .expense('2026-12-11', groceries, 500)

  it('marks finished days with no variable-envelope expense as spend-free; bills do not break it', () => {
    const view = ledger().at('2026-12-10').month(mk('2026-12'))
    expect(view.spendFreeDays).toEqual(['2026-12-03', '2026-12-04', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09'])
    const state = (day: number) => view.days[day - 1].state
    expect(state(2)).toBe('before-start')
    expect(state(5)).toBe('spent')
    expect(state(7)).toBe('spend-free')
    expect(state(10)).toBe('open')
    expect(state(11)).toBe('open')
  })

  it('shows today as spent as soon as a variable expense is logged', () => {
    expect(ledger().at('2026-12-11').month(mk('2026-12')).days[10].state).toBe('spent')
  })

  it('counts the streak back from yesterday', () => {
    expect(ledger().at('2026-12-10').spendFreeStreak).toBe(4)
    expect(ledger().at('2026-12-06').spendFreeStreak).toBe(0)
    expect(book().at('2026-12-10').spendFreeStreak).toBe(0)
  })
})

describe('month totals', () => {
  it('counts income and refunds in, expenses out, up to today; stuffing and moves count in neither', () => {
    const ledger = book()
      .income('2026-11-30', 99999)
      .income('2026-12-01', 200000)
      .stuff('2026-12-01', groceries, 10000)
      .move('2026-12-02', groceries, fun, 1000)
      .expense('2026-12-03', groceries, 4210)
      .refund('2026-12-04', groceries, 210)
      .expense('2026-12-20', fun, 500)
      .income('2026-12-24', 5000)
    const dec = ledger.at('2026-12-11').month(mk('2026-12'))
    expect(dec.moneyIn).toBe(200210)
    expect(dec.moneyOut).toBe(4210)
    expect(ledger.at('2026-12-11').month(mk('2026-11')).moneyIn).toBe(99999)
    expect(ledger.at('2026-12-31').month(mk('2026-12')).moneyIn).toBe(205210)
  })
})

describe('the months there are to look at', () => {
  const range = (b: Budget) => [b.monthRange.first, b.monthRange.last]
  const none: Envelope[] = []

  it('is this month and a year ahead when there is nothing yet', () => {
    expect(range(book(none).at('2026-12-20'))).toEqual(['2026-12', '2027-12'])
  })

  it('goes back to whichever came first, an envelope or a movement', () => {
    expect(range(book([phone]).at('2027-03-20'))).toEqual(['2026-12', '2028-03'])
    expect(range(book([phone]).income('2026-10-31', 100).at('2027-03-20'))).toEqual(['2026-10', '2028-03'])
  })

  it('goes on to a scheduled entry further than a year ahead', () => {
    expect(range(book(none).income('2028-02-01', 100).at('2026-12-20'))).toEqual(['2026-12', '2028-02'])
  })
})

describe('what a month spent', () => {
  const ledger = () =>
    book()
      .income('2026-11-10', 100000)
      .expense('2026-11-10', groceries, 3000)
      .expense('2026-11-20', rent, 5000)
      .expense('2026-11-21', groceries, 7000)
      .expense('2026-12-01', groceries, 1000)
      .expense('2026-12-02', fun, 4000)
      .expense('2026-12-03', groceries, 2000)
      .expense('2026-12-28', fund, 9000)

  it('is split by envelope, the most first, and adds up to money out', () => {
    const dec = ledger().at('2026-12-20').month(mk('2026-12'))
    expect(dec.spending.map((s) => [s.envelope.name, s.amount])).toEqual([['fun money', 4000], ['groceries', 3000]])
    expect(dec.moneyOut).toBe(7000)
    expect(ledger().at('2026-12-20').month(mk('2027-01')).spending).toEqual([])
  })

  it('counts an archived envelope', () => {
    const old: Envelope = { ...fun, archived: true }
    expect(book([old]).expense('2026-12-02', old, 4000).at('2026-12-20').month(mk('2026-12')).spending).toEqual([{ envelope: old, amount: 4000 }])
  })

  it.each([
    ['this month, up to the same day of last month', '2026-12-20', '2026-12', { month: '2026-11', spent: 8000, until: '2026-11-20' }],
    ['a finished month, whole', '2027-01-05', '2026-12', { month: '2026-11', spent: 15000, until: null }],
    ['nothing spent last month by then', '2027-02-01', '2027-02', { month: '2027-01', spent: 0, until: '2027-01-01' }],
    ['the month the budget started in', '2026-12-20', '2026-11', null],
    ['this month, when the budget started later last month', '2026-12-09', '2026-12', null],
    ['the day the budget started, a month on', '2026-12-10', '2026-12', { month: '2026-11', spent: 3000, until: '2026-11-10' }],
    ['a month to come', '2026-12-20', '2027-01', null],
  ])('is held against the month before: %s', (_, today, month, expected) => {
    expect(ledger().at(today).month(mk(month)).monthBefore).toEqual(expected)
  })

  it.each([
    ['2027-03-31', '2027-02-28'],
    ['2028-03-31', '2028-02-29'],
    ['2028-02-29', '2028-01-29'],
  ])('on %s it is all of a shorter month, to %s', (today, until) => {
    const b = book().income('2027-01-01', 100).expense(until, groceries, 700).at(today)
    expect(b.month(b.thisMonth).monthBefore).toMatchObject({ spent: 700, until })
  })
})

describe('a day of the month', () => {
  const day = (b: Budget, date: string) => b.month(mk(date.slice(0, 7))).days.find((x) => x.date === date)!

  it('has its entries, the last saved first, a stuffing once, and its unpaid bills', () => {
    const b = book([groceries, phone]).income('2026-12-18', 5000).expense('2026-12-18', groceries, 300).expense('2026-12-24', groceries, 400).at('2026-12-20')
    expect(day(b, '2026-12-18')).toMatchObject({ entries: [{ kind: 'expense', amount: 300 }, { kind: 'income' }], bills: [{ envelope: { name: 'phone bill' }, amount: 1250, overdue: true, leaves: -1250 }] })
    expect(day(b, '2026-12-24')).toMatchObject({ entries: [{ amount: 400 }], bills: [] })
    expect(day(b, '2026-12-19')).toMatchObject({ entries: [], bills: [] })
  })

  it('has every day of a leap february, with a bill for the 31st on the 29th', () => {
    const feb = book([rent]).at('2027-12-20').month(mk('2028-02'))
    expect(feb.days).toHaveLength(29)
    expect(feb.upcoming).toEqual([expect.objectContaining({ kind: 'bill', date: '2028-02-29', amount: 70142, overdue: false, leaves: null })])
  })
})

describe('fixed envelopes and upcoming', () => {
  it('clamps the due day to the month and knows when the bill is funded and paid', () => {
    const ledger = book([{ ...rent, createdOn: d('2027-02-01') }]).income('2027-02-01', 100000).stuff('2027-02-01', rent, 70142)
    const funded = ledger.at('2027-02-10').envelope(rent.id) as FixedView
    expect(funded.due).toBe('2027-02-28')
    expect(funded.owed).toBe(70142)
    expect(funded.billStatus).toBe('funded')
    ledger.expense('2027-02-12', rent, 70142)
    const paid = ledger.at('2027-02-12').envelope(rent.id) as FixedView
    expect(paid.owed).toBe(0)
    expect(paid.billStatus).toBe('paid')
  })

  it('is upcoming until covered, and overdue once the due day passes unpaid, funded or not', () => {
    const ledger = book().income('2026-12-01', 100000).stuff('2026-12-01', phone, 1000)
    const status = (today: string) => (ledger.at(today).envelope(phone.id) as FixedView).billStatus
    expect(status('2026-12-18')).toBe('upcoming')
    ledger.stuff('2026-12-02', phone, 250)
    expect(status('2026-12-18')).toBe('funded')
    expect(status('2026-12-19')).toBe('overdue')
  })

  describe('a bill made after its due day', () => {
    const late: Envelope = { ...phone, createdOn: d('2026-12-20') }

    it('first owes next month: not overdue, not in this month\'s upcoming, in next month\'s', () => {
      const b = book([late]).at('2026-12-20')
      expect(b.envelope(late.id)).toMatchObject({ due: '2027-01-18', owed: 1250, billStatus: 'upcoming' })
      expect(b.month(mk('2026-12')).upcoming).toEqual([])
      expect(b.month(mk('2027-01')).upcoming).toEqual([expect.objectContaining({ kind: 'bill', date: '2027-01-18', amount: 1250, overdue: false })])
    })

    it('counts as funded toward that first bill, and an early expense does not pay it', () => {
      const b = book([late]).income('2026-12-20', 5000).stuff('2026-12-20', late, 1250).expense('2026-12-21', late, 500).at('2026-12-22')
      expect(b.envelope(late.id)).toMatchObject({ due: '2027-01-18', owed: 1250, balance: 750, billStatus: 'upcoming' })
    })

    it('is overdue once that first due day passes unpaid', () => {
      expect(book([late]).at('2027-01-19').envelope(late.id)).toMatchObject({ due: '2027-01-18', billStatus: 'overdue' })
    })
  })

  it('owes from the month it was made when made on or before its due day', () => {
    const made = (createdOn: string, dueDay: 18 | 31) => (book([{ ...phone, dueDay, createdOn: d(createdOn) }]).at(createdOn).envelope(phone.id) as FixedView).due
    expect(made('2026-12-18', 18)).toBe('2026-12-18')
    expect(made('2026-12-10', 18)).toBe('2026-12-18')
    expect(made('2027-02-28', 31)).toBe('2027-02-28')
  })

  it('lists unpaid bills and scheduled movements by date, marking bills already due as overdue', () => {
    const b = book().income('2026-12-01', 100000).expense('2026-12-24', groceries, 4210).income('2027-01-02', 5000).at('2026-12-20')
    const upcoming = b.month(mk('2026-12')).upcoming
    expect(upcoming.map((item) => [item.kind, item.date])).toEqual([
      ['bill', '2026-12-18'],
      ['scheduled', '2026-12-24'],
      ['bill', '2026-12-31'],
    ])
    expect(upcoming[0]).toMatchObject({ kind: 'bill', amount: 1250, overdue: true })
    expect(upcoming[2]).toMatchObject({ kind: 'bill', amount: 70142, overdue: false })
  })

  it('drops a paid bill, keeps what is left of a partly paid one, and lists every bill in a future month', () => {
    const b = book().income('2026-12-01', 100000).stuff('2026-12-01', rent, 70142).stuff('2026-12-01', phone, 1250).expense('2026-12-05', phone, 1250).expense('2026-12-06', rent, 70000).at('2026-12-11')
    expect(b.month(mk('2026-12')).upcoming).toEqual([expect.objectContaining({ kind: 'bill', date: '2026-12-31', amount: 142 })])
    expect(b.month(mk('2027-01')).upcoming.map((item) => item.kind === 'bill' && item.amount)).toEqual([1250, 70142])
    expect(b.month(mk('2026-11')).upcoming).toEqual([])
  })
})

describe("a month's upcoming bills", () => {
  const bills = (b: Budget, month: string) => b.month(mk(month)).upcoming.map((item) => item.kind === 'bill' && [item.envelope.name, item.date, item.amount, item.overdue, item.leaves])

  it('can be paid this month, for what is not scheduled yet, and say what that leaves', () => {
    const ledger = book([rent]).income('2026-12-01', 100000).stuff('2026-12-01', rent, 70000).expense('2026-12-31', rent, 20000)
    const { upcoming } = ledger.at('2026-12-20').month(mk('2026-12'))
    expect(upcoming).toMatchObject([{ kind: 'bill', amount: 50142, overdue: false, leaves: 19858 }, { kind: 'scheduled', date: '2026-12-31', entry: { amount: 20000 } }])
    expect(bills(ledger.expense('2026-12-30', rent, 50142).at('2026-12-20'), '2026-12')).toEqual([false, false])
  })

  it('cannot be paid before their month comes, and are less what is scheduled for them', () => {
    const ledger = book([rent]).expense('2027-01-31', rent, 142)
    expect(ledger.at('2026-12-20').month(mk('2027-01')).upcoming).toMatchObject([{ kind: 'bill', date: '2027-01-31', amount: 70000, leaves: null }, { kind: 'scheduled' }])
    expect(bills(ledger.at('2026-12-20'), '2027-02')).toEqual([['rent', '2027-02-28', 70142, false, null]])
  })

  it("are last month's missed ones, on their due day, and nothing older", () => {
    const b = book([rent, phone]).income('2026-12-01', 200000).expense('2026-12-31', rent, 70000).expense('2027-01-18', phone, 1250).at('2027-01-20')
    expect(bills(b, '2026-12')).toEqual([['phone bill', '2026-12-18', 1250, true, -2500], ['rent', '2026-12-31', 142, true, -70142]])
    expect(b.month(mk('2026-12')).days[17].bills).toHaveLength(1)
    expect(bills(b, '2027-01')).toEqual([['rent', '2027-01-31', 70142, false, -140142]])
    expect(bills(book([rent, phone]).at('2027-02-20'), '2026-12')).toEqual([])
  })

  it('leave out one that was skipped', () => {
    expect(bills(book([{ ...phone, skippedBills: [mk('2026-12')] }]).at('2027-01-05'), '2026-12')).toEqual([])
  })
})

describe("last month's bill that was never marked paid", () => {
  const funded = () => book([rent, phone]).income('2026-12-01', 200000).stuff('2026-12-02', rent, 70142)
  const at = (ledger: ReturnType<typeof book>, today: string, e: Envelope = rent) => ledger.at(today).envelope(e.id) as FixedView

  it('is missed from the 1st, and the money kept for it does not count for the new bill', () => {
    const ledger = funded()
    expect(at(ledger, '2026-12-31')).toMatchObject({ missed: null, needed: 0, billStatus: 'funded', payable: [{ month: '2026-12', due: '2026-12-31', owed: 70142 }] })
    const january = at(ledger, '2027-01-01')
    expect(january).toMatchObject({ missed: { month: '2026-12', due: '2026-12-31', owed: 70142 }, due: '2027-01-31', owed: 70142, billStatus: 'upcoming', needed: 70142, room: 70142 })
    expect(january.payable.map((b) => b.month)).toEqual(['2026-12', '2027-01'])
    ledger.income('2027-01-01', 70142).stuff('2027-01-01', rent, 70142)
    expect(at(ledger, '2027-01-02')).toMatchObject({ needed: 0, billStatus: 'funded' })
  })

  it('is what a partly paid one still lacks, and gone once an expense dated in its month covers it', () => {
    const ledger = funded().expense('2026-12-20', rent, 70000)
    expect(at(ledger, '2027-01-05')).toMatchObject({ missed: { owed: 142 }, balance: 142, needed: 70142 })
    ledger.expense('2026-12-31', rent, 142)
    expect(at(ledger, '2027-01-05')).toMatchObject({ missed: null, needed: 70142, payable: [{ month: '2027-01' }] })
  })

  it('still asks for the old one after the new one is paid', () => {
    expect(at(funded().expense('2027-01-03', rent, 70142), '2027-01-05')).toMatchObject({ billStatus: 'paid', missed: { owed: 70142 }, needed: 70142, payable: [{ month: '2026-12' }] })
  })

  it('looks at last month only, so a long time away asks about one bill', () => {
    const april = at(funded(), '2027-04-10')
    expect(april).toMatchObject({ missed: { month: '2027-03', due: '2027-03-31', owed: 70142 }, needed: 70142 })
    expect(april.payable).toHaveLength(2)
  })

  it('names the last day of a short month', () => {
    expect(at(funded(), '2027-03-01').missed).toEqual({ month: '2027-02', due: '2027-02-28', owed: 70142 })
  })

  it.each([
    ['a month before the first bill', { ...phone, createdOn: d('2026-12-20') }, null],
    ['an archived envelope', { ...phone, archived: true }, null],
    ['one that was skipped', { ...phone, skippedBills: [mk('2026-12')] }, { month: '2026-12', due: '2026-12-18', owed: 1250 }],
  ] as const)('is not missed for %s', (_, envelope, skipped) => {
    expect(at(book([envelope]), '2027-01-05', envelope)).toMatchObject({ missed: null, skipped, needed: 1250 })
  })

  it('a skipped month says nothing about the next', () => {
    const envelope: Envelope = { ...phone, skippedBills: [mk('2026-12')] }
    expect(at(book([envelope]), '2027-02-05', envelope)).toMatchObject({ missed: { month: '2027-01' }, skipped: null })
  })

  it('has nothing to pay before the first bill', () => {
    expect(at(book([{ ...phone, createdOn: d('2026-12-20') }]), '2026-12-20', phone)).toMatchObject({ owed: 1250, payable: [] })
  })
})

describe('what a month starts with', () => {
  it('is every balance carried in, with nothing added to it when rollover swept the rest to ready', () => {
    const ledger = (rollover: readonly RolloverChange[]) =>
      book(ALL, rollover).income('2026-12-01', 200000).stuff('2026-12-01', groceries, 4500).stuff('2026-12-01', rent, 70142).stuff('2026-12-01', fun, 1000).expense('2026-12-30', fun, 3000)
    expect(ledger([]).at('2027-01-01').carriedOver).toBe(4500 + 70142 - 2000)
    const off = ledger(withRollover([], false, d('2026-12-05'))).at('2027-01-01')
    expect(off.carriedOver).toBe(70142 - 2000)
    expect(off.ready.sweptThisMonth).toBe(4500)
    expect(off.ready.amount).toBe(200000 - 75642 + 4500)
  })
})

describe('savings pace', () => {
  const pace = (b: Budget) => b.envelope(fund.id) as SavingsView

  it('spreads what is left over the months before the goal month, rounded up', () => {
    const view = pace(book().at('2026-12-11'))
    expect(view.perMonth).toBe(83334)
    expect(view.needed).toBe(83334)
  })

  it('keeps the pace through the month while stuffing lowers what is still needed', () => {
    const ledger = book().income('2026-12-01', 200000).stuff('2026-12-05', fund, 83334)
    expect(pace(ledger.at('2026-12-11')).perMonth).toBe(83334)
    expect(pace(ledger.at('2026-12-11')).needed).toBe(0)
    expect(pace(ledger.at('2027-01-03')).perMonth).toBe(83334)
  })

  it('asks for everything left in the goal month, up to the goal date itself', () => {
    const ledger = book().income('2027-01-01', 100000).stuff('2027-01-01', fund, 100000)
    for (const day of ['2027-06-01', '2027-06-11']) expect(pace(ledger.at(day))).toMatchObject({ perMonth: 400000, needed: 400000, pace: 'needs' })
  })

  it('asks for nothing a month once the goal date has passed, and still has room for the rest', () => {
    const ledger = book().income('2027-01-01', 100000).stuff('2027-01-01', fund, 100000)
    for (const day of ['2027-06-12', '2027-08-01']) expect(pace(ledger.at(day))).toMatchObject({ perMonth: 0, needed: 0, room: 400000, pace: 'passed' })
  })

  it('needs nothing once the goal is reached', () => {
    const view = pace(book().income('2026-12-01', 600000).stuff('2026-12-01', fund, 500000).at('2027-01-05'))
    expect(view.perMonth).toBe(0)
    expect(view.reached).toBe(true)
    expect(view.goalProgress).toBe(1)
  })

  it.each([
    ['not started', [], 'needs', 83334],
    ['part of this month\'s share in', [['stuff', 50000]], 'needs', 33334],
    ['this month\'s share in', [['stuff', 83334]], 'on-pace', 0],
    ['a cent under the goal', [['stuff', 499999]], 'on-pace', 0],
    ['exactly the goal', [['stuff', 500000]], 'reached', 0],
    ['over the goal', [['stuff', 500100]], 'reached', 0],
    ['spent below zero', [['expense', 100]], 'overspent', 83334],
    ['spent back under the goal', [['stuff', 500000], ['expense', 1]], 'on-pace', 0],
  ] as const)('is %s', (_, steps, state, needed) => {
    const ledger = book().income('2026-12-01', 600000)
    for (const [kind, cents] of steps) (kind === 'stuff' ? ledger.stuff : ledger.expense)('2026-12-02', fund, cents)
    expect(pace(ledger.at('2026-12-11'))).toMatchObject({ pace: state, needed })
  })

  it('reached beats a passed date, and overspent beats both', () => {
    const ledger = book().income('2026-12-01', 600000).stuff('2026-12-02', fund, 500000)
    expect(pace(ledger.at('2027-07-01')).pace).toBe('reached')
    expect(pace(book().expense('2026-12-02', fund, 100).at('2027-07-01')).pace).toBe('overspent')
  })

  it('works the month after it was made out from what it carried in', () => {
    const late: Envelope = { ...fund, createdOn: d('2026-12-20'), goal: $(100000), goalDate: d('2027-04-01') }
    const ledger = book([late]).income('2026-12-20', 100000).stuff('2026-12-20', late, 10000)
    expect(pace(ledger.at('2026-12-21'))).toMatchObject({ perMonth: 25000, needed: 15000, pace: 'needs' })
    expect(pace(ledger.at('2027-01-02'))).toMatchObject({ perMonth: 30000, needed: 30000, pace: 'needs' })
  })

  it('rounds the monthly share up, so the last month never asks for more', () => {
    const odd: Envelope = { ...fund, goal: $(100000), goalDate: d('2027-03-15') }
    expect(pace(book([odd]).at('2026-12-11')).perMonth).toBe(33334)
  })
})

describe('income on its way and the latest save', () => {
  const at = (hour: number, day = 11) => new Date(2026, 11, day, hour).getTime() as Timestamp
  const row = (m: Fields, id: string, recordedAt: Timestamp) => ({ ...m, id: id as MovementId, recordedAt, note: '' }) as Movement
  const income = (id: string, date: string, amount: number, recordedAt: Timestamp) => row({ kind: 'income', date: d(date), amount: $(amount) }, id, recordedAt)
  const budget = (...movements: Movement[]) => deriveBudget({ settings: DEFAULT_SETTINGS, envelopes: ALL, movements }, d('2026-12-11'))

  it('sums scheduled income and names the earliest day, and counts none of it as ready', () => {
    const b = book().income('2026-12-24', 80000).income('2026-12-18', 500).expense('2026-12-12', groceries, 100).at('2026-12-11')
    expect(b.ready.coming).toEqual({ amount: 80500, count: 2, next: '2026-12-18' })
    expect(b.ready.amount).toBe(0)
    expect(book().income('2026-12-24', 80000).at('2026-12-24').ready.coming).toBeNull()
  })

  it.each([
    ['today', '2026-12-11'],
    ['backdated', '2026-12-02'],
    ['scheduled', '2026-12-24'],
  ])('the latest save is the last one written, even %s', (_, date) => {
    expect(budget(income('old', '2026-12-11', 100, at(9)), income('new', date, 200, at(10))).latest).toMatchObject({ kind: 'income', id: 'new', amount: 200, date })
  })

  it('gathers every row of one stuffing and leaves out others', () => {
    const stuff = (id: string, e: Envelope, amount: number, when: Timestamp) => row({ kind: 'stuff', date: d('2026-12-11'), to: e.id, amount: $(amount) }, id, when)
    const b = budget(income('pay', '2026-12-11', 10000, at(8)), stuff('a/groceries', groceries, 100, at(9)), stuff('b/groceries', groceries, 200, at(10)), stuff('b/rent', rent, 300, at(10)))
    expect(b.latest).toMatchObject({ kind: 'stuffing', id: 'b', amount: 500, rows: [{ to: 'groceries' }, { to: 'rent' }] })
  })

  it('is null for a save made yesterday, or when the newest one names an archived envelope', () => {
    const back = row({ kind: 'move', date: d('2026-12-11'), from: groceries.id, to: READY, amount: $(50) }, 'back', at(10))
    expect(budget(income('pay', '2026-12-11', 100, at(23, 10))).latest).toBeNull()
    expect(budget(income('pay', '2026-12-11', 100, at(9)), back).latest).toMatchObject({ kind: 'move', id: 'back' })
    expect(deriveBudget({ settings: DEFAULT_SETTINGS, envelopes: [{ ...groceries, archived: true }], movements: [back] }, d('2026-12-11')).latest).toBeNull()
  })
})

describe('the envelope a new expense starts on', () => {
  it('is the one of the last expense saved, whatever its date, skipping archived envelopes and paid bills', () => {
    const b = book().income('2026-12-01', 10000).expense('2026-12-11', groceries, 100).expense('2026-12-02', fun, 100)
    expect(b.at('2026-12-11').lastSpentFrom).toBe(fun.id)
    const paid = { ...b.movements[2], id: 'pay:rent:2026-12' as MovementId, from: rent.id, recordedAt: 9 as Timestamp } as Movement
    const gone = [groceries, { ...fun, archived: true }, rent]
    expect(deriveBudget({ settings: DEFAULT_SETTINGS, envelopes: ALL, movements: [...b.movements, paid] }, d('2026-12-11')).lastSpentFrom).toBe(fun.id)
    expect(deriveBudget({ settings: DEFAULT_SETTINGS, envelopes: gone, movements: b.movements }, d('2026-12-11')).lastSpentFrom).toBe(groceries.id)
    expect(book().income('2026-12-01', 100).at('2026-12-11').lastSpentFrom).toBeNull()
  })
})

describe('what ready to stuff is made of', () => {
  it('starts from what was ready at the end of last month, keeps what the 1st swept in apart from moves, and adds up', () => {
    const ready = book([groceries], [{ from: mk('2026-12'), on: false }])
      .income('2026-11-01', 10000)
      .stuff('2026-11-02', groceries, 4000)
      .income('2026-12-01', 5000)
      .fromReady('2026-12-02', groceries, 3000)
      .move('2026-12-03', groceries, READY, 500)
      .at('2026-12-11').ready
    expect(ready).toMatchObject({ carriedIn: 6000, incomeThisMonth: 5000, stuffedThisMonth: 3000, returnedThisMonth: 500, sweptThisMonth: 4000, amount: 12500, used: true })
    expect(book().income('2026-12-24', 100).at('2026-12-11').ready).toMatchObject({ carriedIn: 0, used: false })
  })
})

describe('what an envelope still needs', () => {
  const needed = (b: Budget, e: Envelope) => b.envelope(e.id)!.needed
  const room = (b: Budget, e: Envelope) => b.envelope(e.id)!.room

  it('is the rest of the target, of the bill, or of the month\'s savings, and null without a target', () => {
    const b = book().income('2026-12-01', 200000).stuff('2026-12-02', groceries, 10000).stuff('2026-12-02', rent, 142).stuff('2026-12-02', fund, 3334).at('2026-12-11')
    expect([groceries, fun, rent, phone, fund].map((e) => needed(b, e))).toEqual([20000, null, 70000, 1250, 80000])
    expect([groceries, fun, rent, phone, fund].map((e) => room(b, e))).toEqual([null, null, 70000, 1250, 496666])
  })

  it('spending does not bring a met target back, but an overspent bill envelope is made whole', () => {
    const b = book().income('2026-12-01', 200000).stuff('2026-12-01', groceries, 30000).expense('2026-12-02', groceries, 12000).expense('2026-12-02', phone, 500).at('2026-12-11')
    expect(needed(b, groceries)).toBe(0)
    expect(needed(b, phone)).toBe(1250)
  })

  it('counts money that went back to ready as gone: an archived envelope brought back needs its whole target', () => {
    const ledger = book().income('2026-12-01', 200000)
    for (const e of [groceries, fund]) ledger.stuff('2026-12-01', e, 30000).move('2026-12-02', e, READY, 30000)
    const empty = ledger.at('2026-12-11')
    expect(needed(empty, groceries)).toBe(30000)
    expect(needed(empty, fund)).toBe(83334)
    const refilled = ledger.stuff('2026-12-03', groceries, 30000).at('2026-12-11').envelope(groceries.id)!
    expect(refilled.needed).toBe(0)
    expect(refilled.left).toBe(1)
  })

  it('a paid bill needs nothing, and carried money counts toward next month\'s', () => {
    const ledger = book().income('2026-12-01', 200000).stuff('2026-12-01', phone, 2500).expense('2026-12-18', phone, 1250)
    expect(needed(ledger.at('2026-12-19'), phone)).toBe(0)
    expect(needed(ledger.at('2027-01-02'), phone)).toBe(0)
    expect(needed(ledger.at('2027-01-02'), groceries)).toBe(30000)
  })
})

describe('envelope status and groups', () => {
  it('reads empty, low under 20% left, ok, and overspent', () => {
    const ledger = book().income('2026-12-01', 100000).stuff('2026-12-01', groceries, 10000).stuff('2026-12-01', fun, 1000)
    expect(ledger.at('2026-12-11').envelope(rent.id)!.status).toBe('empty')
    ledger.expense('2026-12-02', groceries, 8000)
    expect(ledger.at('2026-12-11').envelope(groceries.id)!.status).toBe('ok')
    ledger.expense('2026-12-03', groceries, 1)
    expect(ledger.at('2026-12-11').envelope(groceries.id)!.status).toBe('low')
    ledger.expense('2026-12-04', fun, 1001)
    expect(ledger.at('2026-12-11').envelope(fun.id)!.status).toBe('overspent')
  })

  it('always has three groups in kind order, with totals, archived envelopes left out', () => {
    const archivedFun = { ...fun, archived: true }
    const b = book([groceries, archivedFun, rent, phone, fund]).income('2026-12-01', 100000).stuff('2026-12-01', groceries, 10000).stuff('2026-12-01', rent, 70142).at('2026-12-11')
    expect(b.groups.map((g) => g.kind)).toEqual(['variable', 'fixed', 'savings'])
    expect(b.groups.map((g) => g.total)).toEqual([10000, 70142, 0])
    expect(b.groups[0].envelopes.map((v) => v.envelope.name)).toEqual(['groceries'])
    expect(b.groups[1].envelopes.map((v) => v.envelope.name)).toEqual(['rent', 'phone bill'])
    expect(b.envelope(archivedFun.id)?.envelope.name).toBe('fun money')
    expect(b.archived.map((v) => v.envelope.name)).toEqual(['fun money'])
  })
})

describe('archive plan', () => {
  const ledger = () => book().income('2026-12-01', 100000).stuff('2026-12-01', groceries, 4210)

  it('returns a positive balance to ready to stuff, and nothing from an empty envelope', () => {
    const b = ledger().at('2026-12-11')
    expect(b.archivePlan(groceries.id)).toEqual({ ok: true, returns: 4210 })
    expect(b.archivePlan(rent.id)).toEqual({ ok: true, returns: 0 })
  })

  it('refuses an overspent envelope, so its debt cannot vanish from view', () => {
    const b = ledger().expense('2026-12-05', groceries, 5000).at('2026-12-11')
    expect(b.archivePlan(groceries.id)).toEqual({ ok: false, rejection: { reason: 'archive-overspent', id: groceries.id, balance: -790 } })
  })

  it('refuses an envelope with scheduled movements, which would post from a hidden envelope', () => {
    const b = ledger().expense('2026-12-20', groceries, 100).expense('2027-01-03', groceries, 100).at('2026-12-11')
    expect(b.archivePlan(groceries.id)).toEqual({ ok: false, rejection: { reason: 'archive-scheduled', id: groceries.id, count: 2 } })
  })

  it('is ok and returns nothing for an envelope already archived, and refuses an unknown one', () => {
    const b = book([{ ...groceries, archived: true }]).at('2026-12-11')
    expect(b.archivePlan(groceries.id)).toEqual({ ok: true, returns: 0 })
    expect(b.archivePlan(id('nope'))).toEqual({ ok: false, rejection: { reason: 'unknown-envelope', id: 'nope' } })
  })
})

// A small seeded generator keeps the property test reproducible without a new dependency.
function lcg(seed: number) {
  let s = seed
  return (n: number) => {
    s = (s * 1664525 + 1013904223) % 2 ** 32
    return s % n
  }
}

describe('conservation', () => {
  it('every random ledger satisfies: income + refunds − expenses = ready + all envelope balances', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rand = lcg(seed)
      const pick = <T,>(xs: readonly T[]) => xs[rand(xs.length)]
      const day = () => addDays(d('2026-09-01'), rand(200))
      const envelopes = ALL.map((e) => ({ ...e, archived: rand(5) === 0 }))
      const rollover: RolloverChange[] = []
      for (const month of ['2026-10', '2026-11', '2026-12', '2027-01', '2027-02']) if (rand(3) === 0) rollover.push({ from: mk(month), on: rand(2) === 0 })
      const ledger = book(envelopes, rollover)
      for (let i = rand(60); i > 0; i--) {
        const amount = 1 + rand(50000)
        const [a, b] = [pick(envelopes), pick(envelopes)]
        const kind = rand(6)
        if (kind === 0) ledger.income(day(), amount)
        else if (kind === 1) ledger.stuff(day(), a, amount)
        else if (kind === 2 && a !== b) ledger.move(day(), a, b, amount)
        else if (kind === 3) ledger.move(day(), a, READY, amount)
        else if (kind === 4) ledger.expense(day(), a, amount)
        else ledger.refund(day(), a, amount)
      }
      for (const today of ['2026-09-15', '2026-11-01', '2026-12-31', '2027-03-20']) {
        const b = ledger.at(today)
        const sign = { income: 1, refund: 1, expense: -1, stuff: 0, move: 0 } as const
        const net = ledger.movements.filter((m) => m.date <= today).reduce((total, m) => total + sign[m.kind] * m.amount, 0)
        const held = b.ready.amount + envelopes.reduce((total, e) => total + balance(b, e), 0)
        expect({ seed, today, held }).toEqual({ seed, today, held: net })
      }
    }
  })
})
