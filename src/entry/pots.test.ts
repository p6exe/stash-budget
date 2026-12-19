import { describe, expect, it } from 'vitest'
import { READY, type Envelope, type EnvelopeId } from '../budget/model.ts'
import { groceries, gym, ledger, move, pay, rent, spend, stuffing } from '../budget/testLedger.ts'
import { potSections } from './pots.ts'

describe('the picker', () => {
  const b = ledger([pay(20000), stuffing([[groceries, 10000]]), spend(rent, 1200), spend(gym, 100)])
  const shape = (...args: Parameters<typeof potSections>) => potSections(...args).map((s) => [s.title, s.rows.map((r) => `${r.name} ${r.words}${r.blocked ? ' ×' : ''}${r.chosen ? ' ✓' : ''}`)])

  it('for an expense: the active envelopes in home order', () => {
    expect(shape(b, 'expense', 'from', groceries.id)).toEqual([
      ['variable envelopes', ['groceries $100.00 ✓', 'fun money $0.00']],
      ['fixed envelopes', ['rent overspent by $12.00']],
    ])
  })

  it('for a move: ready first, and what has nothing stays in its place', () => {
    expect(shape(b, 'move', 'from', null)).toEqual([
      ['ready to stuff', ['ready to stuff $100.00']],
      ['variable envelopes', ['groceries $100.00', 'fun money nothing to move ×']],
      ['fixed envelopes', ['rent nothing to move ×']],
    ])
    expect(shape(b, 'move', 'to', READY)[0]).toEqual(['ready to stuff', ['ready to stuff $100.00 ✓']])
    expect(shape(b, 'move', 'to', READY)[2]).toEqual(['fixed envelopes', ['rent overspent by $12.00']])
  })

  it('with many envelopes the last four used on this side come first, stuffings left out', () => {
    const many = Array.from({ length: 9 }, (_, i): Envelope => ({ ...groceries, id: `e${i}` as EnvelopeId, name: `n${i}`, order: i }))
    const envelopes = [...many, gym]
    const saves = [pay(90000), stuffing(many.map((e) => [e, 1000] as const)), spend(many[8], 1), spend(many[2], 1), spend(many[2], 1), spend(gym, 1), move(many[3].id, many[0].id, 1), spend(many[5], 1), spend(many[6], 1)]
    const lately = (side: 'from' | 'to', archived?: EnvelopeId) => potSections(ledger(saves, { envelopes: envelopes.map((e) => (e.id === archived ? { ...e, archived: true } : e)) }), 'move', side, null).find((s) => s.title === 'lately')?.rows.map((r) => r.name)
    expect(lately('from')).toEqual(['n6', 'n5', 'n3', 'n2'])
    expect(lately('to')).toEqual(['n0'])
    expect(lately('from', many[1].id)).toBeUndefined()
  })
})
