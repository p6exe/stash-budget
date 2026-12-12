import { describe, expect, it } from 'vitest'
import type { LocalDate } from '../budget/dates.ts'
import { toAmount, toCents, type Amount } from '../budget/money.ts'
import type { EnvelopeId, SavingsEnvelope } from '../budget/model.ts'
import { readForm, valuesOf, type FormValues } from './form.ts'
import { TEMPLATES } from './kinds.ts'

const TODAY = '2026-12-20' as LocalDate
const ID = 'e1' as EnvelopeId
const BLANK: FormValues = { emoji: '🏠', name: 'rent', target: '', bill: '', dueDay: '', goal: '', goalDate: '' }
const amount = (cents: number) => toAmount(toCents(cents)) as Amount

describe('readForm', () => {
  it('builds a draft for each kind from what the inputs hold', () => {
    expect(readForm('variable', ID, { ...BLANK, emoji: '🛒', name: '  groceries ', target: '100' }, { today: TODAY })).toEqual({
      ok: true,
      draft: { id: ID, kind: 'variable', emoji: '🛒', name: 'groceries', monthlyTarget: amount(10000) },
    })
    expect(readForm('variable', ID, { ...BLANK, target: '' }, { today: TODAY })).toMatchObject({ ok: true, draft: { monthlyTarget: null } })
    expect(readForm('fixed', ID, { ...BLANK, bill: '$701.42', dueDay: '31' }, { today: TODAY })).toEqual({
      ok: true,
      draft: { id: ID, kind: 'fixed', emoji: '🏠', name: 'rent', bill: amount(70142), dueDay: 31 },
    })
    expect(readForm('savings', ID, { ...BLANK, goal: '5,000', goalDate: '2027-06-11' }, { today: TODAY })).toMatchObject({
      ok: true,
      draft: { kind: 'savings', goal: amount(500000), goalDate: '2027-06-11' },
    })
  })

  it.each<[string, Partial<FormValues>, Record<string, string>]>([
    ['no emoji', { emoji: '' }, { emoji: 'pick one emoji' }],
    ['two emoji', { emoji: '🏠🏠' }, { emoji: 'pick one emoji' }],
    ['a letter for an emoji', { emoji: 'a' }, { emoji: 'pick one emoji' }],
    ['a blank name', { name: '   ' }, { name: 'give it a name' }],
    ['a long name', { name: 'x'.repeat(31) }, { name: 'keep it to 30 characters' }],
    ['no bill', { bill: '' }, { bill: 'how much is the bill?' }],
    ['a zero bill', { bill: '0' }, { bill: 'how much is the bill?' }],
    ['three decimals', { bill: '12.505' }, { bill: "that doesn't look like an amount" }],
    ['a negative bill', { bill: '-5' }, { bill: "that doesn't look like an amount" }],
    ['a huge bill', { bill: '99999999999' }, { bill: "that's more than stash can hold" }],
    ['no due day', { bill: '12', dueDay: '' }, { dueDay: "pick the day it's due" }],
  ])('says what is wrong with %s', (_, change, errors) => {
    const values = { ...BLANK, bill: '12.50', dueDay: '18', ...change }
    expect(readForm('fixed', ID, values, { today: TODAY })).toMatchObject({ ok: false, errors })
  })

  it('names every bad field and points at the first one on screen', () => {
    const result = readForm('fixed', ID, { ...BLANK, name: '', bill: 'abc' }, { today: TODAY })
    expect(result).toEqual({
      ok: false,
      first: 'name',
      errors: { name: 'give it a name', bill: "that doesn't look like an amount", dueDay: "pick the day it's due" },
    })
  })

  it('wants a goal date after today, unless an edit keeps the old one', () => {
    const past = { ...BLANK, goal: '100', goalDate: '2026-12-01' }
    expect(readForm('savings', ID, past, { today: TODAY })).toMatchObject({ ok: false, errors: { goalDate: 'pick a date after today' } })
    expect(readForm('savings', ID, { ...past, goalDate: TODAY }, { today: TODAY })).toMatchObject({ ok: false })

    const original = { id: ID, kind: 'savings', goalDate: '2026-12-01' } as SavingsEnvelope
    expect(readForm('savings', ID, past, { today: TODAY, original })).toMatchObject({ ok: true })
  })

  it('ignores the fields another kind would show', () => {
    expect(readForm('variable', ID, { ...BLANK, bill: 'abc', goalDate: 'nope' }, { today: TODAY })).toMatchObject({ ok: true })
  })
})

describe('valuesOf', () => {
  it('fills the form from a template, with a due day only where the template has one', () => {
    const rent = TEMPLATES.find((t) => t.name === 'rent')!
    expect(valuesOf(rent)).toEqual({ ...BLANK, dueDay: '1' })
  })

  it('reads back what an envelope was saved with', () => {
    const values = { ...BLANK, bill: '701.42', dueDay: '31' }
    const read = readForm('fixed', ID, values, { today: TODAY })
    if (!read.ok) throw new Error('expected a draft')
    const envelope = { ...read.draft, order: 0, archived: false, createdOn: TODAY }
    expect(readForm('fixed', ID, valuesOf(envelope, 'en-US'), { today: TODAY })).toEqual(read)
  })
})
