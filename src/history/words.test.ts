import { describe, expect, it } from 'vitest'
import { tryChange } from '../budget/change.ts'
import type { Budget } from '../budget/derive.ts'
import { deleting, READY, undoing, type Change, type EntryId, type Receipt } from '../budget/model.ts'
import { $, d, fun, groceries, gym, ledger, move, pay, refund, rent, spend, stuffing } from '../budget/testLedger.ts'
import { entryWords, receiptWords, rowWords, undoneWords } from './words.ts'

const locale = 'en-US'
const entryOf = (budget: Budget, id = 'e0') => budget.entry(id as EntryId)!

describe('what a save did', () => {
  it.each([
    ['income', pay(200000), 'added $2,000.00', 'undone. $2,000.00 is taken back out of ready to stuff'],
    ['income from before', pay(50000, { date: '2026-12-18' }), 'added $500.00, dated dec 18', 'undone. $500.00 is taken back out of ready to stuff'],
    ['income from another year', pay(50000, { date: '2025-12-28' }), 'added $500.00, dated dec 28, 2025', 'undone. $500.00 is taken back out of ready to stuff'],
    ['coming income', pay(80000, { date: '2026-12-24' }), 'scheduled $800.00 for dec 24', 'undone. $800.00 is no longer scheduled'],
    ['an expense', spend(groceries, 4210), 'spent $42.10 from groceries', 'undone. $42.10 is back in groceries'],
    ['a coming expense', spend(rent, 70000, { date: '2026-12-31' }), 'scheduled $700.00 from rent for dec 31', 'undone. $700.00 is no longer scheduled'],
    ['a move', move(fun.id, groceries.id, 5000), 'moved $50.00 from fun money to groceries', 'undone. $50.00 is back in fun money'],
    ['a move to ready', move(fun.id, READY, 5000), 'moved $50.00 from fun money to ready to stuff', 'undone. $50.00 is back in fun money'],
    ['a move out of ready', move(READY, fun.id, 5000), 'moved $50.00 from ready to stuff to fun money', 'undone. $50.00 is back in ready to stuff'],
    ['a stuffing of one', stuffing([[groceries, 5000]]), 'put $50.00 into groceries', 'undone. $50.00 is ready to stuff again'],
    ['a stuffing of three', stuffing([[groceries, 5000], [fun, 1000], [rent, 70000]]), 'put $760.00 into 3 envelopes', 'undone. $760.00 is ready to stuff again'],
    ['a refund', refund(groceries, 1200), 'refunded $12.00 back to groceries', 'undone. $12.00 is taken back out of groceries'],
    ['one from an archived envelope', spend(gym, 2000), 'spent $20.00 from gym (archived)', 'undone. $20.00 is back in gym (archived)'],
  ])('%s', (_, save, words, undone) => {
    const budget = ledger([save])
    const entry = entryOf(budget)
    const receipt: Receipt = { was: [], now: entry.rows, held: new Map() }
    expect(entryWords(entry, budget, locale)).toBe(words)
    expect(receiptWords(receipt, budget, locale)).toBe(words)
    expect(undoneWords(receipt, budget)).toBe(undone)
  })
})

describe('what an edit or a delete did', () => {
  const start = [pay(100000), stuffing([[groceries, 60000], [rent, 40000]]), spend(groceries, 4210), move(groceries.id, fun.id, 5000), spend(fun, 1000, { date: '2026-12-28' })]
  /** The receipt and the budget after it, as the undo line gets them. */
  const after = (change: Change, budget = ledger(start)) => {
    const trial = tryChange(budget, change)
    expect(trial.rejection).toBeNull()
    return { receipt: { was: change.was, now: trial.rows, held: trial.held }, budget: trial.after }
  }
  const edit = (id: string, ...fields: object[]): Change => {
    const { rows } = entryOf(ledger(start), id)
    return { was: rows, now: rows.map((row, i) => ({ ...row, ...fields[i] })) as Change['now'] }
  }
  const remove = (id: string) => deleting(entryOf(ledger(start), id).rows)

  it.each([
    ['delete an expense', remove('e2'), 'deleted $42.10 from groceries', 'undone. $42.10 from groceries is back'],
    ['delete a move', remove('e3'), 'deleted $50.00 from groceries to fun money', 'undone. $50.00 from groceries to fun money is back'],
    ['delete a scheduled expense', remove('e4'), 'deleted $10.00 from fun money', 'undone. $10.00 from fun money is back'],
    ['delete stuffed income', remove('e0'), 'deleted $1,000.00 of income. ready to stuff is $1,000.00 short', 'undone. $1,000.00 of income is back'],
    ['delete a spent stuffing', remove('e1'), 'deleted $1,000.00 into 2 envelopes. groceries is overspent by $92.10', 'undone. $1,000.00 into 2 envelopes is back'],
    ['lower an expense', edit('e2', { amount: $(2000) }), 'changed to $20.00 from groceries', "undone. it's $42.10 from groceries again"],
    ['move it to another envelope', edit('e2', { from: rent.id }), 'changed to $42.10 from rent', "undone. it's $42.10 from groceries again"],
    ['overspend with it', edit('e2', { amount: $(60000) }), 'changed to $600.00 from groceries. groceries is overspent by $50.00', "undone. it's $42.10 from groceries again"],
    ['change its day', edit('e2', { date: d('2026-12-18') }), 'changed to $42.10 from groceries, dated dec 18', "undone. it's $42.10 from groceries again"],
    ['schedule it', edit('e2', { date: d('2026-12-27') }), 'changed to $42.10 from groceries, scheduled for dec 27', "undone. it's $42.10 from groceries again"],
    ['lower stuffed income', edit('e0', { amount: $(70000) }), 'changed to $700.00 of income. ready to stuff is $300.00 short', "undone. it's $1,000.00 of income again"],
    ['lower one part of a stuffing', edit('e1', {}, { amount: $(30000) }), 'changed to $900.00 into 2 envelopes', "undone. it's $1,000.00 into 2 envelopes again"],
    ['change only the note', edit('e2', { note: 'milk' }), 'changed the note on $42.10 from groceries', 'undone. the note is as it was'],
  ])('%s', (_, change, words, undone) => {
    const { receipt, budget } = after(change)
    expect(receiptWords(receipt, budget, locale)).toBe(words)
    expect(undoneWords(receipt, budget)).toBe(undone)
    expect(tryChange(budget, undoing(receipt)).rejection).toBeNull()
  })
})

describe('a row of a list', () => {
  const many = stuffing([[groceries, 5000], [fun, 1000], [rent, 70000], [gym, 500]])
  it.each([
    ['income', pay(200000, { note: 'paycheck' }), undefined, ['income', 'paycheck', '+$2,000.00', 'added $2,000.00, paycheck']],
    ['coming income', pay(80000, { date: '2026-12-24' }), undefined, ['income', 'counts from dec 24', '+$800.00', 'scheduled $800.00 for dec 24']],
    ['an expense', spend(groceries, 4210, { note: 'milk' }), undefined, ['groceries', 'milk', '−$42.10', 'spent $42.10 from groceries, milk']],
    ['an expense in its envelope', spend(groceries, 4210), groceries, ['spent', null, '−$42.10', 'spent $42.10 from groceries']],
    ['a coming expense with a note', spend(groceries, 4210, { date: '2027-01-02', note: 'party' }), undefined, ['groceries', 'counts from jan 2, 2027 · party', '−$42.10', 'scheduled $42.10 from groceries for jan 2, 2027, party']],
    ['a move', move(fun.id, groceries.id, 5000), undefined, ['fun money → groceries', 'moved', '$50.00', 'moved $50.00 from fun money to groceries']],
    ['a move from where it left', move(fun.id, groceries.id, 5000), fun, ['to groceries', 'moved', '−$50.00', 'moved $50.00 from fun money to groceries']],
    ['a move from where it arrived', move(fun.id, groceries.id, 5000), groceries, ['from fun money', 'moved', '+$50.00', 'moved $50.00 from fun money to groceries']],
    ['a stuffing of one', stuffing([[groceries, 5000]]), undefined, ['stuffed groceries', null, '$50.00', 'put $50.00 into groceries']],
    ['a stuffing of two', stuffing([[groceries, 5000], [rent, 5000]]), undefined, ['stuffed 2 envelopes', 'groceries and rent', '$100.00', 'put $100.00 into 2 envelopes']],
    ['a stuffing of four', many, undefined, ['stuffed 4 envelopes', 'rent, groceries and 2 more', '$765.00', 'put $765.00 into 4 envelopes']],
    ['one envelope of it', many, fun, ['stuffed', 'part of $765.00 into 4 envelopes', '+$10.00', 'put $765.00 into 4 envelopes, $10.00 of it into fun money']],
    ['a refund', refund(groceries, 1200), undefined, ['groceries', 'refund', '+$12.00', 'refunded $12.00 back to groceries']],
    ['one from an archived envelope', spend(gym, 2000), undefined, ['gym (archived)', null, '−$20.00', 'spent $20.00 from gym (archived)']],
  ])('%s', (_, save, pot, [title, detail, amount, label]) => {
    const budget = ledger([save])
    expect(rowWords(entryOf(budget), budget, pot?.id, locale)).toMatchObject({ title, detail, amount, label })
  })

  it('seen from ready to stuff, a stuffing takes its whole amount out and income puts it in', () => {
    const budget = ledger([pay(100000), many, move(READY, fun.id, 100)])
    const seen = (id: string) => rowWords(entryOf(budget, id), budget, READY, locale)
    expect([seen('e0'), seen('e1'), seen('e2')].map((r) => [r.title, r.amount])).toEqual([['income', '+$1,000.00'], ['stuffed 4 envelopes', '−$765.00'], ['to fun money', '−$1.00']])
  })
})
