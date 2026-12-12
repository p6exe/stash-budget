import { describe, expect, it } from 'vitest'
import type { LocalDate } from './dates.ts'
import { toAmount, toCents } from './money.ts'
import { READY, moneyMove, newEnvelopeId, newMovementId, type EnvelopeId } from './model.ts'

const groceries = 'groceries' as EnvelopeId
const fun = 'fun' as EnvelopeId
const fields = { id: newMovementId(), amount: toAmount(toCents(500))!, date: '2026-12-11' as LocalDate, note: '' }

describe('moneyMove', () => {
  it('makes ready → envelope a stuff', () => {
    expect(moneyMove({ ...fields, from: READY, to: groceries })).toEqual({ ...fields, kind: 'stuff', to: groceries })
  })

  it('makes envelope → envelope and envelope → ready a move', () => {
    expect(moneyMove({ ...fields, from: groceries, to: fun })).toEqual({ ...fields, kind: 'move', from: groceries, to: fun })
    expect(moneyMove({ ...fields, from: groceries, to: READY })).toEqual({ ...fields, kind: 'move', from: groceries, to: READY })
  })

  it('has no movement for a pot to itself', () => {
    expect(moneyMove({ ...fields, from: READY, to: READY })).toBeNull()
    expect(moneyMove({ ...fields, from: groceries, to: groceries })).toBeNull()
  })
})

describe('ids', () => {
  it('are distinct UUID v4 strings, never equal to ready', () => {
    const ids = new Set(Array.from({ length: 1000 }, newEnvelopeId))
    expect(ids.size).toBe(1000)
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})
