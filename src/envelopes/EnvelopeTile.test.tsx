// The tile renders what present() says and nothing more: the status is always in words on the
// tile and in its accessible name, so no state is shown by color alone.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { deriveBudget } from '../budget/derive.ts'
import type { LocalDate } from '../budget/dates.ts'
import { toAmount, toCents, type Amount } from '../budget/money.ts'
import { DEFAULT_SETTINGS, type Envelope, type EnvelopeId, type Movement, type MovementId, type Timestamp } from '../budget/model.ts'
import { BudgetContext } from '../budget/useBudget.ts'
import { SheetContext } from '../shell/sheets.ts'
import { EnvelopeTile } from './EnvelopeTile.tsx'

const d = (s: string) => s as LocalDate
const $ = (n: number): Amount => toAmount(toCents(n))!
const common = { emoji: '✉️', order: 0, archived: false, createdOn: d('2026-12-01') }
const groceries: Envelope = { ...common, id: 'groceries' as EnvelopeId, name: 'groceries', kind: 'variable', monthlyTarget: null }
const phone: Envelope = { ...common, id: 'phone' as EnvelopeId, name: 'phone bill', kind: 'fixed', bill: $(1250), dueDay: 18 }
const fund: Envelope = { ...common, id: 'fund' as EnvelopeId, name: 'emergency fund', kind: 'savings', goal: $(500000), goalDate: d('2027-06-11') }

let n = 0
const move = (kind: 'stuff' | 'expense', e: Envelope, cents: number, date = '2026-12-02'): Movement => {
  const fields = { id: `m${++n}` as MovementId, date: d(date), amount: $(cents), note: '', recordedAt: n as Timestamp }
  return kind === 'stuff' ? { ...fields, kind, to: e.id } : { ...fields, kind, from: e.id }
}
const income: Movement = { kind: 'income', id: 'pay' as MovementId, date: d('2026-12-01'), amount: $(1000000), note: '', recordedAt: 0 as Timestamp }

function tile(envelope: Envelope, movements: Movement[], today = '2026-12-11') {
  const budget = deriveBudget({ settings: DEFAULT_SETTINGS, envelopes: [groceries, phone, fund], movements: [income, ...movements] }, d(today))
  const html = renderToStaticMarkup(
    <BudgetContext value={budget}>
      <SheetContext value={{ open: () => {}, back: () => {}, close: () => {}, isOpen: () => false }}>
        <EnvelopeTile view={budget.envelope(envelope.id)!} />
      </SheetContext>
    </BudgetContext>,
  )
  const attr = (name: string) => html.match(new RegExp(`${name}="([^"]*)"`))?.[1]
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  return { tone: attr('data-tone'), label: attr('aria-label'), text }
}

describe('EnvelopeTile', () => {
  it.each([
    ['low', groceries, [move('stuff', groceries, 10000), move('expense', groceries, 8800)], undefined, 'low', 'low'],
    ['overspent', groceries, [move('stuff', groceries, 500), move('expense', groceries, 1700)], undefined, 'overspent', 'overspent'],
    ['funded', phone, [move('stuff', phone, 1250)], undefined, 'funded', 'dec 18'],
    ['paid', phone, [move('stuff', phone, 1250), move('expense', phone, 1250, '2026-12-10')], undefined, 'paid', 'paid'],
    ['overdue', phone, [move('stuff', phone, 500)], '2026-12-19', 'overdue', 'overdue'],
    ['goal reached', fund, [move('stuff', fund, 500000)], undefined, 'reached', 'reached'],
    ['a goal on track', fund, [move('stuff', fund, 83334)], undefined, 'ok', 'on track'],
    ['what a goal needs', fund, [move('stuff', fund, 50000)], undefined, 'ok', '$333.34 to go'],
    ['a goal past its date', fund, [move('stuff', fund, 50000)], '2027-06-12', 'overdue', 'date passed'],
  ] as const)('shows %s in words on the tile and in its name', (_, envelope, movements, today, tone, words) => {
    const shown = tile(envelope, [...movements], today)
    expect(shown.tone).toBe(tone)
    expect(shown.text).toContain(words)
    expect(shown.label?.startsWith(`${envelope.name}, `)).toBe(true)
  })

  it('puts the amount and the status in the accessible name', () => {
    expect(tile(groceries, [move('stuff', groceries, 10000), move('expense', groceries, 8800)]).label).toBe('groceries, $12.00, low, 12% left')
    expect(tile(phone, [move('stuff', phone, 500)], '2026-12-19').label).toBe('phone bill, $5.00, overdue since dec 18, needs $7.50')
    expect(tile(fund, [move('stuff', fund, 50000)]).label).toBe('emergency fund, $500.00 saved of $5,000.00 goal by jun 11, 2027, needs $333.34 this month')
  })
})
