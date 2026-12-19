import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { StashDb } from './db.ts'
import { deriveBudget, type SavingsView } from './derive.ts'
import type { LocalDate } from './dates.ts'
import { createStore } from './store.ts'
import { SEED_MARKER, seedBackup } from './seed.ts'
import { adding, type EnvelopeDraft, type EnvelopeId, type MovementDraft } from './model.ts'

const seeded = (today: string) => deriveBudget(seedBackup(today as LocalDate), today as LocalDate)
const seedId = (slug: string) => `${SEED_MARKER}:${slug}` as EnvelopeId

describe('dev seed', () => {
  it('reproduces the screenshots on 2026-12-11', () => {
    const b = seeded('2026-12-11')
    expect(b.format(b.ready.amount)).toBe('$611.08')
    expect(b.ready.depositsThisMonth).toBe(2)
    expect(b.groups.map((g) => [g.kind, g.total])).toEqual([
      ['variable', 60000],
      ['fixed', 78892],
      ['savings', 0],
    ])
    expect(b.groups[0].envelopes.map((v) => [v.envelope.name, v.balance])).toEqual([
      ['groceries', 10000],
      ['fun money', 5000],
      ['credit card', 45000],
      ['eating out', 0],
    ])
    expect(b.envelope(seedId('eating-out'))!.status).toBe('empty')
    expect(b.envelope(seedId('rent'))).toMatchObject({ due: '2026-12-31', billStatus: 'funded' })
    expect(b.envelope(seedId('phone-bill'))).toMatchObject({ due: '2026-12-18', owed: 1250 })
    const fund = b.envelope(seedId('emergency-fund')) as SavingsView
    expect(fund.envelope.goalDate).toBe('2027-06-11')
    expect(b.format(fund.perMonth)).toBe('$833.34')
    expect(b.spentSinceLastStuff).toMatchObject({ on: '2026-12-11', spent: 0 })
  })

  it.each(['2027-03-01', '2028-02-29', '2026-12-31'])('adds up the same way on %s', (today) => {
    const b = seeded(today)
    expect(b.ready.amount).toBe(61108)
    expect(b.ready.depositsThisMonth).toBe(2)
    expect(b.ready.amount + b.groups.reduce((total, g) => total + g.total, 0)).toBe(200000)
  })

  it('obeys the same write rules as a user, so it is a budget a user could have built', async () => {
    const today = '2026-12-11' as LocalDate
    const { envelopes, movements } = seedBackup(today)
    const stash = new StashDb('seed-rules')
    const store = createStore(stash)
    for (const { order: _order, archived: _archived, createdOn, ...draft } of envelopes) await store.saveEnvelope(draft as EnvelopeDraft, createdOn)
    await store.change(adding(...movements.map(({ recordedAt: _recordedAt, ...draft }) => draft as MovementDraft)), today)
    const snapshot = await store.load()
    expect(snapshot.envelopes).toEqual(expect.arrayContaining([...envelopes]))
    expect(deriveBudget(snapshot, today).ready.amount).toBe(61108)
    await stash.delete()
  })

  it('loads through the restore path and exports back unchanged', async () => {
    const backup = seedBackup('2026-12-11' as LocalDate)
    const stash = new StashDb('seed-restore')
    const store = createStore(stash)
    await store.restoreBackup(backup)
    const exported = await store.exportBackup()
    const byId = <T extends { id: string }>(rows: readonly T[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id))
    expect(exported.settings).toEqual(backup.settings)
    expect(byId(exported.envelopes)).toEqual(byId(backup.envelopes))
    expect(byId(exported.movements)).toEqual(byId(backup.movements))
    await stash.delete()
  })

  it('marks every row, so the storage journey can search the production bundle for it', () => {
    const { envelopes, movements } = seedBackup('2026-12-11' as LocalDate)
    for (const row of [...envelopes, ...movements]) expect(row.id.startsWith(`${SEED_MARKER}:`)).toBe(true)
  })
})
