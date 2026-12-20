import { describe, expect, it } from 'vitest'
import { addDays, type DayOfMonth, type LocalDate } from '../budget/dates.ts'
import { deriveBudget, type Budget } from '../budget/derive.ts'
import { sum, toAmount, toCents, type Amount } from '../budget/money.ts'
import { DEFAULT_SETTINGS, newEntryId, READY, stuffDrafts, type Envelope, type EnvelopeId, type Movement, type MovementId, type Timestamp } from '../budget/model.ts'
import { applyFill, EMPTY_DRAFT, fillOrder, fillsFor, planStuffing, setAmount, type Draft, type Fill } from './plan.ts'
import { fillWords, rowWords } from './words.ts'

const d = (s: string) => s as LocalDate
const $ = (n: number): Amount => toAmount(toCents(n))!
const eid = (name: string) => name as EnvelopeId
const common = { emoji: '✉️', archived: false, createdOn: d('2026-12-20') }
const variable = (name: string, order: number, target: number | null): Envelope => ({ ...common, id: eid(name), name, order, kind: 'variable', monthlyTarget: target === null ? null : $(target) })
const bill = (name: string, order: number, cents: number, dueDay: DayOfMonth): Envelope => ({ ...common, id: eid(name), name, order, kind: 'fixed', bill: $(cents), dueDay })
const goal = (name: string, order: number, cents: number): Envelope => ({ ...common, id: eid(name), name, order, kind: 'savings', goal: $(cents), goalDate: d('2027-06-11') })

const groceries = variable('groceries', 0, 30000)
const fun = variable('fun money', 1, 5000)
const eating = variable('eating out', 2, null)
const rent = bill('rent', 0, 70142, 31)
const phone = bill('phone bill', 1, 1250, 18)
const fund = goal('emergency fund', 0, 500000)
const ALL = [groceries, fun, eating, rent, phone, fund]

type Fields<M = Movement> = M extends Movement ? Omit<M, 'id' | 'recordedAt' | 'note'> : never
const at = (today: string, envelopes: readonly Envelope[], ...rows: Fields[]): Budget =>
  deriveBudget({ settings: DEFAULT_SETTINGS, envelopes, movements: rows.map((r, i) => ({ ...r, id: `m${i}` as MovementId, recordedAt: i as Timestamp, note: '' }) as Movement) }, d(today))
const pay = (cents: number, date = '2026-12-20'): Fields => ({ kind: 'income', date: d(date), amount: $(cents) })
const put = (e: Envelope, cents: number, date = '2026-12-20'): Fields => ({ kind: 'stuff', date: d(date), to: e.id, amount: $(cents) })
const typed = (...pairs: [Envelope, number][]): Draft => pairs.reduce((draft, [e, n]) => setAmount(draft, e.id, toCents(n)), EMPTY_DRAFT)
const amounts = (draft: Draft) => Object.fromEntries(Array.from(draft, ([id, entry]) => [id, entry.amount]))
const left = (budget: Budget, draft: Draft) => planStuffing(budget, draft).left
/** The fills pressed in turn, and the last one's sentence. */
function press(budget: Budget, start: Draft, ...fills: Fill[]) {
  let draft = start
  let said = ''
  for (const fill of fills) {
    const next = applyFill(budget, draft, fill)
    draft = next.draft
    said = fillWords(next.report, budget)
  }
  return { amounts: amounts(draft), left: left(budget, draft), said }
}

describe('a goal past its date', () => {
  const late = { ...fund, goal: $(100000), goalDate: d('2026-12-01') }
  const b = at('2026-12-20', [groceries, late], pay(200000), put(late, 40000))

  it('gets nothing from fill to targets, and is not said to be short', () => {
    expect(press(b, EMPTY_DRAFT, 'targets')).toMatchObject({ amounts: { groceries: 30000 }, said: 'every target is covered.' })
  })

  it('still takes a share of split evenly up to the goal, and what is typed', () => {
    expect(press(b, EMPTY_DRAFT, 'split')).toMatchObject({ amounts: { groceries: 100000, 'emergency fund': 60000 }, said: 'split evenly. goals stop at the goal.' })
    expect(planStuffing(b, typed([late, 6000])).save).toMatchObject({ state: 'fits' })
  })
})

describe('the plan', () => {
  it('adds up rows, groups and what is left, and hands over amounts only while they fit', () => {
    const b = at('2026-12-20', ALL, pay(50000))
    expect(planStuffing(b, EMPTY_DRAFT)).toMatchObject({ total: 0, left: 50000, save: { state: 'empty' } })
    const plan = planStuffing(b, typed([groceries, 30000], [rent, 20000]))
    expect(plan.groups.map((g) => [g.kind, g.total])).toEqual([['variable', 30000], ['fixed', 20000], ['savings', 0]])
    expect(plan.left).toBe(0)
    expect(plan.save).toEqual({ state: 'fits', amounts: new Map([[groceries.id, 30000], [rent.id, 20000]]) })
    expect(planStuffing(b, typed([groceries, 30000], [rent, 20001])).save).toEqual({ state: 'over', by: 1 })
  })

  it('offers each row what the others leave', () => {
    const b = at('2026-12-20', ALL, pay(50000))
    const most = (draft: Draft) => Object.fromEntries(planStuffing(b, draft).groups.flatMap((g) => g.rows.map((r) => [r.view.envelope.name, r.most])))
    expect(most(typed([groceries, 30000]))).toMatchObject({ groceries: 50000, rent: 20000 })
    expect(most(typed([groceries, 30000], [rent, 40000]))).toMatchObject({ groceries: 10000, rent: 20000, 'fun money': 0 })
  })

  it('drops an envelope archived in another tab, and zero takes a row out', () => {
    const draft = typed([groceries, 30000], [fun, 100])
    const b = at('2026-12-20', ALL.map((e) => (e === groceries ? { ...e, archived: true } : e)), pay(50000))
    expect(planStuffing(b, draft)).toMatchObject({ total: 100, left: 49900 })
    expect(setAmount(draft, fun.id, toCents(0)).size).toBe(1)
  })
})

describe('fill to targets', () => {
  it('gives every envelope what it needs when there is enough', () => {
    expect(press(at('2026-12-20', ALL, pay(200000)), EMPTY_DRAFT, 'targets')).toEqual({
      amounts: { rent: 70142, 'phone bill': 1250, groceries: 30000, 'fun money': 5000, 'emergency fund': 83334 },
      left: 10274,
      said: 'every target is covered.',
    })
  })

  it('pays bills first when money is short, each in full before the next, and says who missed out', () => {
    expect(press(at('2026-12-20', ALL, pay(80000)), EMPTY_DRAFT, 'targets')).toEqual({
      amounts: { rent: 70142, 'phone bill': 1250, groceries: 8608 },
      left: 0,
      said: 'not enough for every target, so bills went first, then variable, then savings. groceries is $213.92 short, 2 got nothing.',
    })
    expect(press(at('2026-12-20', [rent], pay(100)), EMPTY_DRAFT, 'targets').said).toBe('not enough for every target. rent is $700.42 short.')
    expect(press(at('2026-12-20', [groceries, fund], pay(30000)), EMPTY_DRAFT, 'targets').said).toBe('not enough for every target, so variable went first, then savings. emergency fund got nothing.')
  })

  it('orders bills by due date, an overdue one first', () => {
    const early = { ...phone, createdOn: d('2026-12-01') }
    expect(fillOrder(at('2026-12-20', [rent, early, groceries, fund])).map((v) => v.envelope.name)).toEqual(['phone bill', 'rent', 'groceries', 'emergency fund'])
    expect(fillOrder(at('2026-12-20', ALL)).map((v) => v.envelope.name)).toEqual(['rent', 'phone bill', 'groceries', 'fun money', 'eating out', 'emergency fund'])
  })

  it("puts last month's unpaid bill first, and keeps its money out of every fill", () => {
    const soon = bill('water', 2, 3000, 2)
    const b = at('2027-01-02', [rent, phone, soon], pay(100000), put(rent, 70142), pay(60000, '2027-01-02'))
    expect(fillOrder(b).map((v) => v.envelope.name)).toEqual(['rent', 'water', 'phone bill'])
    expect(press(b, EMPTY_DRAFT, 'targets').amounts).toEqual({ rent: 70142, water: 3000, 'phone bill': 1250 })
    expect(press(b, EMPTY_DRAFT, 'split').amounts.rent).toBe(70142)
  })

  it('keeps what was typed, and replaces an earlier fill', () => {
    const b = at('2026-12-20', ALL, pay(80000))
    expect(press(b, typed([fun, 2500]), 'split', 'targets')).toEqual({
      amounts: { 'fun money': 2500, rent: 70142, 'phone bill': 1250, groceries: 6108 },
      left: 0,
      said: 'not enough for every target, so bills went first, then variable, then savings. groceries is $238.92 short, emergency fund got nothing. the amount you typed stays.',
    })
  })

  it('tops up what already has some, and refills an envelope archived and brought back', () => {
    const b = at('2026-12-20', [groceries, fun], pay(90000), put(groceries, 10000), put(fun, 5000), { kind: 'move', date: d('2026-12-20'), from: fun.id, to: READY, amount: $(5000) })
    expect(press(b, EMPTY_DRAFT, 'targets').amounts).toEqual({ groceries: 20000, 'fun money': 5000 })
  })

  it('has words for nothing to do and for nothing to share out', () => {
    expect(press(at('2026-12-20', [phone], pay(5000), put(phone, 1250)), EMPTY_DRAFT, 'targets').said).toBe('nothing needs more this month.')
    expect(press(at('2026-12-20', ALL, pay(5000)), typed([eating, 5000]), 'targets').said).toBe('no money is left to share out. the amount you typed stays.')
  })
})

describe('split evenly', () => {
  it('shares whole cents, the odd ones first on screen, and stops a bill at what it needs', () => {
    expect(press(at('2026-12-20', ALL, pay(200000)), EMPTY_DRAFT, 'split')).toEqual({
      amounts: { groceries: 39750, 'fun money': 39750, 'eating out': 39750, rent: 39750, 'phone bill': 1250, 'emergency fund': 39750 },
      left: 0,
      said: 'split evenly. bills stop at what they need.',
    })
    expect(press(at('2026-12-20', [groceries, fun, eating], pay(1001)), EMPTY_DRAFT, 'split').amounts).toEqual({ groceries: 334, 'fun money': 334, 'eating out': 333 })
  })

  it('hands out what "fill to targets" left over, on top of it', () => {
    expect(press(at('2026-12-20', ALL, pay(200000)), EMPTY_DRAFT, 'targets', 'split')).toMatchObject({
      amounts: { rent: 70142, 'phone bill': 1250, groceries: 32569, 'fun money': 7569, 'eating out': 2568, 'emergency fund': 85902 },
      left: 0,
    })
  })

  it('shares around typed amounts, and says what stays ready when every envelope is full', () => {
    expect(press(at('2026-12-20', [groceries, fun, eating], pay(1000)), typed([fun, 500], [eating, 100]), 'split')).toMatchObject({ amounts: { groceries: 400, 'fun money': 500, 'eating out': 100 }, said: 'split evenly. the 2 amounts you typed stay.' })
    const small = at('2026-12-20', [phone, goal('trip', 0, 1000)], pay(5000))
    expect(press(small, EMPTY_DRAFT, 'split')).toEqual({ amounts: { 'phone bill': 1250, trip: 1000 }, left: 2750, said: 'split evenly. bills stop at what they need, goals stop at the goal. $27.50 stays ready.' })
    expect(press(small, EMPTY_DRAFT, 'split', 'split').said).toBe('every envelope has what it needs. $27.50 stays ready.')
    expect(press(at('2026-12-20', ALL, pay(5000)), typed([eating, 5000]), 'split').said).toBe('nothing left to split. the amount you typed stays.')
  })
})

describe('like last month', () => {
  const december = [pay(200000), put(groceries, 12000), put(rent, 70142), put(fun, 5000)]
  const back: Fields = { kind: 'move', date: d('2026-12-21'), from: fun.id, to: READY, amount: $(5000) }

  it('is offered once last month put money in an envelope that is still here', () => {
    expect(fillsFor(at('2026-12-20', ALL, ...december))).toEqual(['targets', 'split'])
    expect(fillsFor(at('2027-01-02', ALL, ...december))).toEqual(['targets', 'last-month', 'split'])
    expect(fillsFor(at('2027-01-02', [eating], pay(200000)))).toEqual([])
  })

  it('puts in what last month did, less what this month already has and what went back', () => {
    const january = [...december, back, pay(200000, '2027-01-02')]
    expect(press(at('2027-01-02', ALL, ...january), EMPTY_DRAFT, 'last-month')).toMatchObject({ amounts: { rent: 70142, groceries: 12000 }, said: 'the same as last month.' })
    expect(press(at('2027-01-02', ALL, ...january, put(groceries, 5000, '2027-01-02')), EMPTY_DRAFT, 'last-month').amounts).toEqual({ rent: 70142, groceries: 7000 })
    const done = at('2027-01-02', [groceries], pay(90000), put(groceries, 12000), put(groceries, 12000, '2027-01-02'))
    expect(press(done, EMPTY_DRAFT, 'last-month').said).toBe('this month already matches last month.')
  })

  it('runs short in the same order as targets', () => {
    const b = at('2027-01-02', ALL, pay(87142), put(groceries, 12000), put(rent, 70142), put(fun, 5000), pay(70142 + 6000, '2027-01-02'))
    expect(press(b, EMPTY_DRAFT, 'last-month')).toMatchObject({
      amounts: { rent: 70142, groceries: 6000 },
      said: 'not enough to match last month, so bills went first, then variable. groceries is $60.00 short, fun money got nothing.',
    })
  })
})

describe('a row says where it stands', () => {
  const b = at('2026-12-20', [groceries, eating, rent, { ...phone, createdOn: d('2026-12-01') }, fund], pay(200000), put(eating, 1000))
  const words = (e: Envelope, cents: number, budget = b) => {
    const row = planStuffing(budget, typed([e, cents])).groups.flatMap((g) => g.rows).find((r) => r.view.envelope.id === e.id)!
    return rowWords(row, budget, 'en-US')
  }
  it.each([
    [groceries, 0, 'needs $300.00'],
    [groceries, 8608, '$213.92 short'],
    [groceries, 30000, 'covered'],
    [groceries, 40000, 'covered'],
    [eating, 0, 'has $10.00'],
    [eating, 500, 'will have $15.00'],
    [rent, 0, 'due dec 31 · needs $701.42'],
    [rent, 70142, 'due dec 31 · covered'],
    [phone, 1000, 'overdue · $2.50 short'],
    [fund, 0, 'needs $833.34 this month'],
    [fund, 100, '$832.34 short'],
  ])('%#: %o with %i cents', (e, cents, expected) => {
    expect(words(e, cents)).toBe(expected)
  })

  it("says when last month's bill is unpaid, even once this month's is paid", () => {
    const unpaid = at('2027-01-02', [rent], pay(300000), put(rent, 70142))
    expect([words(rent, 0, unpaid), words(rent, 70142, unpaid)]).toEqual(['dec unpaid · needs $701.42', 'dec unpaid · covered'])
    const paid = at('2027-01-02', [rent], pay(300000), put(rent, 140284), { kind: 'expense', date: d('2027-01-02'), from: rent.id, amount: $(70142) })
    expect(words(rent, 0, paid)).toBe('dec unpaid · covered')
  })

  it('says how far a goal past its date is from it, as the amount grows', () => {
    const late = { ...fund, goal: $(100000), goalDate: d('2026-12-01') }
    const passed = at('2026-12-20', [late], pay(200000), put(late, 40000))
    expect([0, 10000, 60000, 70000].map((cents) => words(late, cents, passed))).toEqual(['date passed · $600.00 short of the goal', 'date passed · $500.00 short of the goal', 'date passed · reaches the goal', 'date passed · reaches the goal'])
  })

  it('says paid and goal reached', () => {
    const done = at('2026-12-20', [rent, goal('trip', 0, 1000)], pay(200000), put(rent, 70142), { kind: 'expense', date: d('2026-12-20'), from: rent.id, amount: $(70142) }, put(goal('trip', 0, 1000), 1000))
    expect(words(rent, 0, done)).toBe('paid')
    expect(words(goal('trip', 0, 1000), 0, done)).toBe('goal reached')
  })
})

function lcg(seed: number) {
  let s = seed
  return (n: number) => (s = (s * 1664525 + 1013904223) % 2 ** 32) % n
}

describe('property: on random budgets with a past', () => {
  it('a fill loses no cent, never takes ready below zero, keeps typed amounts, and twice is once', () => {
    for (let seed = 1; seed <= 4000; seed++) {
      const rand = lcg(seed)
      const envelopes = Array.from({ length: 1 + rand(8) }, (_, i): Envelope => {
        const kind = rand(3)
        const e = kind === 0 ? variable(`e${i}`, i, rand(3) ? 1 + rand(50000) : null) : kind === 1 ? bill(`e${i}`, i, 1 + rand(90000), (1 + rand(31)) as DayOfMonth) : goal(`e${i}`, i, 1 + rand(500000))
        return { ...e, createdOn: d('2026-11-01'), archived: rand(7) === 0 }
      })
      const rows: Fields[] = [pay(1 + rand(400000), '2026-11-02'), pay(1 + rand(200000), '2026-12-05')]
      for (let i = rand(14); i > 0; i--) {
        const e = envelopes[rand(envelopes.length)].id
        const date = addDays(d('2026-11-03'), rand(48))
        const amount = $(1 + rand(40000))
        const kind = rand(4)
        rows.push(kind === 0 ? { kind: 'move', date, from: e, to: READY, amount } : kind === 1 ? { kind: 'expense', date, from: e, amount } : { kind: 'stuff', date, to: e, amount })
      }
      const b = at('2026-12-20', envelopes, ...rows)
      const active = b.groups.flatMap((g) => g.envelopes)
      let draft = EMPTY_DRAFT
      for (const { envelope } of active) if (rand(4) === 0) draft = setAmount(draft, envelope.id, toCents(rand(20000)))
      const start = draft
      const startsOver = left(b, start) < 0

      for (let press = 0; press < 3; press++) {
        const fill = (['targets', 'last-month', 'split'] as const)[rand(3)]
        const where = `seed ${seed}, press ${press}, ${fill}`
        const before = draft
        const next = applyFill(b, before, fill)
        draft = next.draft
        const plan = planStuffing(b, draft)
        const entries = [...draft.values()]

        expect(entries.every((e) => Number.isSafeInteger(e.amount) && e.amount > 0), where).toBe(true)
        expect(plan.total + plan.left, where).toBe(b.ready.amount)
        if (startsOver) expect(plan.left, where).toBe(left(b, start))
        else expect(plan.left >= 0 || b.ready.amount < 0, where).toBe(true)
        expect(next.report.left, where).toBe(Math.max(0, plan.left))
        for (const [id, entry] of start) expect(draft.get(id), where).toEqual(entry)
        expect(applyFill(b, draft, fill).draft, where).toEqual(draft)

        const open = active.filter((v) => !start.has(v.envelope.id))
        for (const v of open) if (v.room !== null && fill !== 'last-month') expect(draft.get(v.envelope.id)?.amount ?? 0, where).toBeLessThanOrEqual(Math.max(v.room, before.get(v.envelope.id)?.amount ?? 0))
        const limitless = open.filter((v) => v.room === null)
        if (fill === 'split' && limitless.length > 0) {
          expect(Math.max(0, plan.left), where).toBe(0)
          const shares = limitless.map((v) => (draft.get(v.envelope.id)?.amount ?? 0) - (before.get(v.envelope.id)?.amount ?? 0))
          expect(Math.max(...shares) - Math.min(...shares), where).toBeLessThanOrEqual(1)
        }
      }

      const plan = planStuffing(b, draft)
      if (plan.save.state !== 'fits') continue
      const saved = deriveBudget({ settings: DEFAULT_SETTINGS, envelopes, movements: [...rows.map((r, i) => ({ ...r, id: `m${i}`, recordedAt: i, note: '' }) as unknown as Movement), ...stuffDrafts(newEntryId(), plan.save.amounts, d('2026-12-20')).map((m) => ({ ...m, recordedAt: 99 as Timestamp }))] }, d('2026-12-20'))
      expect(saved.ready.amount, `seed ${seed} saved`).toBe(plan.left)
      expect(sum(saved.groups.map((g) => g.total)) - sum(b.groups.map((g) => g.total)), `seed ${seed} saved`).toBe(plan.total)
    }
  })
})
