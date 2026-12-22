import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { backupFile, backupFileName, backupText, parseBackup, type BackupProblem } from './backup.ts'
import { StashDb } from './db.ts'
import type { LocalDate } from './dates.ts'
import { seedBackup, SEED_MARKER } from './seed.ts'
import { createStore } from './store.ts'
import type { Timestamp } from './model.ts'
import { DEFAULT_APPEARANCE, type Appearance } from '../theme/appearance.ts'

const TODAY = '2026-12-20' as LocalDate
const LOOK: Appearance = { mode: 'dark', light: { palette: 'mint', custom: '#d6457a' }, dark: { palette: 'custom', custom: '#00aaff' } }
const seed = { ...seedBackup(TODAY), exportedAt: new Date(2026, 11, 20, 21, 14).getTime() as Timestamp }
const file = backupFile(seed, LOOK, 'abc1234')
const json = () => JSON.parse(backupText(file)) as Record<string, unknown> & { [part: string]: unknown }
const id = (slug: string) => `${SEED_MARKER}:${slug}`

const read = (value: unknown) => parseBackup(typeof value === 'string' ? value : JSON.stringify(value), TODAY)
const problem = (value: unknown): BackupProblem | null => {
  const reading = read(value)
  return reading.ok ? null : reading.problem
}

/** The file with row `n` (from 1) of `part` changed by `patch`, a key set to undefined removed. */
function withRow(part: 'envelopes' | 'movements' | 'reminders', n: number, patch: Record<string, unknown>) {
  const whole = json()
  const rows = [...(whole[part] as Record<string, unknown>[])]
  rows[n - 1] = JSON.parse(JSON.stringify({ ...rows[n - 1], ...patch }))
  return { ...whole, [part]: rows }
}
const rowOf = (part: 'envelopes' | 'movements' | 'reminders', slug: string) => (json()[part] as { id: string }[]).findIndex((row) => row.id === id(slug)) + 1

describe('the backup file', () => {
  it('says which app, format, schema and version wrote it, then the look and every table, pretty-printed', () => {
    const text = backupText(file)
    expect(Object.keys(JSON.parse(text))).toEqual(['app', 'format', 'schema', 'version', 'exportedAt', 'appearance', 'settings', 'envelopes', 'movements', 'reminders'])
    expect(text.startsWith('{\n  "app": "stash",\n  "format": "stash-backup",\n  "schema": 3,\n  "version": "abc1234",')).toBe(true)
    expect(text.endsWith('}\n')).toBe(true)
  })

  it('is named for the day it was made, by the phone calendar', () => {
    expect(backupFileName(new Date(2026, 11, 20, 23, 59).getTime() as Timestamp)).toBe('stash-backup-2026-12-20.json')
    expect(backupFileName(new Date(2027, 0, 1, 0, 1).getTime() as Timestamp)).toBe('stash-backup-2027-01-01.json')
  })

  it('reads back as the same file', () => {
    expect(read(backupText(file))).toEqual({ ok: true, file })
  })
})

describe('parseBackup says why a file is not a backup it can restore', () => {
  it.each(['', '{', 'stash', '{"format": "stash-backup",}'])('not JSON: %j', (text) => {
    expect(problem(text)).toEqual({ reason: 'not-json' })
  })

  it.each([null, 42, '"a string"', [], {}, { format: 'something-else' }, { ...json(), app: 'another-app' }, { ...json(), format: undefined }])('not a stash backup: %j', (value) => {
    expect(problem(value)).toEqual({ reason: 'not-stash' })
  })

  it('from a newer stash', () => {
    expect(problem({ ...json(), schema: 4 })).toEqual({ reason: 'newer', schema: 4 })
  })

  it.each([
    ['schema 1, which nothing restores', { schema: 1 }],
    ['a schema that is not a number', { schema: '3' }],
    ['no exportedAt', { exportedAt: undefined }],
    ['a negative exportedAt', { exportedAt: -1 }],
    ['a version that is not text', { version: 7 }],
  ])('damaged file: %s', (_, patch) => {
    expect(problem(JSON.parse(JSON.stringify({ ...json(), ...patch })))).toEqual({ reason: 'damaged', part: 'file' })
  })

  it.each([{ mode: 'sepia', light: LOOK.light, dark: LOOK.dark }, { ...LOOK, dark: { palette: 'teal', custom: '#000000' } }, { ...LOOK, light: { palette: 'custom', custom: 'pink' } }, 'dark'])('damaged look: %j', (appearance) => {
    expect(problem({ ...json(), appearance })).toEqual({ reason: 'damaged', part: 'look' })
  })

  it.each([
    ['no settings', undefined],
    ['a currency it has never offered', { currency: 'XYZ' }],
    ['a week starting on day 7', { weekStart: 7 }],
    ['a week starting on day 1.5', { weekStart: 1.5 }],
    ['a rollover from no real month', { rollover: [{ from: '2026-13', on: false }] }],
    ['a rollover that is not a list', { rollover: { from: '2027-01', on: false } }],
    ['an alert time that is not a clock time', { reminderTime: '9:00' }],
    ['an alert lead it has never offered', { reminderLead: 2 }],
  ])('damaged settings: %s', (_, patch) => {
    const settings = patch === undefined ? undefined : { ...(json().settings as object), ...patch }
    expect(problem(JSON.parse(JSON.stringify({ ...json(), settings })))).toEqual({ reason: 'damaged', part: 'settings' })
  })
})

describe('every row passes what the store asks of a write', () => {
  const groceries = rowOf('envelopes', 'groceries')
  const rent = rowOf('envelopes', 'rent')
  const fund = rowOf('envelopes', 'emergency-fund')

  it.each([
    ['no id', groceries, { id: '' }],
    ['the id of ready to stuff', groceries, { id: 'ready' }],
    ['a kind there is no group for', groceries, { kind: 'weekly' }],
    ['a blank name', groceries, { name: '   ' }],
    ['an emoji that is not text', groceries, { emoji: 5 }],
    ['an order that is not whole', groceries, { order: 1.5 }],
    ['archived that is not yes or no', groceries, { archived: 'no' }],
    ['a day that never was', groceries, { createdOn: '2026-02-30' }],
    ['a target of nothing', groceries, { monthlyTarget: 0 }],
    ['a negative target', groceries, { monthlyTarget: -500 }],
    ['a target in part cents', groceries, { monthlyTarget: 12.5 }],
    ['a bill of nothing', rent, { bill: 0 }],
    ['a bill due on the 32nd', rent, { dueDay: 32 }],
    ['a skipped bill in no real month', rent, { skippedBills: ['2026-13'] }],
    ['no goal', fund, { goal: undefined }],
    ['a goal date that never was', fund, { goalDate: '2027-06-31' }],
    ['the id of the envelope before it', rowOf('envelopes', 'fun-money'), { id: id('groceries') }],
  ])('envelope with %s', (_, n, patch) => {
    expect(problem(withRow('envelopes', n, patch))).toEqual({ reason: 'damaged', part: 'envelopes', row: n })
  })

  const paycheck = rowOf('movements', 'paycheck')
  const stuffing = (json().movements as { id: string }[]).findIndex((m) => m.id.includes('/')) + 1

  it.each([
    ['no id', paycheck, { id: undefined }],
    ['a kind of entry there is none of', paycheck, { kind: 'gift' }],
    ['a day that never was', paycheck, { date: '2026-12-32' }],
    ['an amount of nothing', paycheck, { amount: 0 }],
    ['a negative amount', paycheck, { amount: -12000 }],
    ['an amount in part cents', paycheck, { amount: 120000.5 }],
    ['an amount as text', paycheck, { amount: '120000' }],
    ['no note', paycheck, { note: undefined }],
    ['a negative recordedAt', paycheck, { recordedAt: -1 }],
    ['an envelope that is not in the file', stuffing, { to: 'nowhere' }],
    ['no envelope at all', stuffing, { to: undefined }],
    ['a stuffing dated two days ahead', stuffing, { date: '2026-12-22' }],
    ['the id of the entry before it', paycheck + 1, { id: id('paycheck') }],
  ])('entry with %s', (_, n, patch) => {
    expect(problem(withRow('movements', n, patch))).toEqual({ reason: 'damaged', part: 'entries', row: n })
  })

  it('a move from an envelope to itself', () => {
    const moved = { ...json(), movements: [...(json().movements as object[]), { kind: 'move', id: 'm', from: id('groceries'), to: id('groceries'), amount: 100, date: TODAY, note: '', recordedAt: 99 }] }
    expect(problem(moved)).toEqual({ reason: 'damaged', part: 'entries', row: (json().movements as object[]).length + 1 })
  })

  const card = rowOf('reminders', 'credit-card')
  const plants = rowOf('reminders', 'plants')

  it.each([
    ['a blank title', plants, { title: ' ' }],
    ['an amount and no envelope', card, { envelopeId: null }],
    ['an envelope and no amount', card, { amount: null }],
    ['an envelope that is not in the file', card, { envelopeId: 'nowhere' }],
    ['an amount of nothing', card, { amount: 0 }],
    ['a first date that never was', plants, { start: '2026-11-31' }],
    ['a time that is not on the clock', plants, { time: '25:00' }],
    ['a repeat there is none of', plants, { repeat: 'daily' }],
    ['an alert it has never offered', plants, { leadDays: 2 }],
    ['active that is not yes or no', plants, { active: 'yes' }],
    ['a done day that never was', plants, { doneThrough: '2026-12-99' }],
    ['no day it was made', plants, { createdOn: undefined }],
    ['the id of the reminder before it', plants, { id: id('credit-card') }],
  ])('reminder with %s', (_, n, patch) => {
    expect(problem(withRow('reminders', n, patch))).toEqual({ reason: 'damaged', part: 'reminders', row: n })
  })

  it('a reminder whose envelope was archived after it is how the phone left it, so it restores', () => {
    expect(read(withRow('envelopes', rowOf('envelopes', 'credit-card'), { archived: true })).ok).toBe(true)
  })
})

describe('schemas', () => {
  it('a stuffing made just after midnight restores in a time zone where it is still the day before', () => {
    const stuffed = (date: string) => ({ ...json(), movements: [...(json().movements as object[]), { kind: 'stuff', id: 'late', to: id('groceries'), amount: 100, date, note: '', recordedAt: 99 }] })
    expect(problem(stuffed('2026-12-21'))).toBeNull()
    expect(problem(stuffed('2026-12-22'))).toMatchObject({ reason: 'damaged', part: 'entries' })
  })

  it('restores schema 3 with its reminders, and needs them', () => {
    const reading = read(json())
    expect(reading.ok && reading.file.reminders).toHaveLength(3)
    expect(problem({ ...json(), reminders: undefined })).toEqual({ reason: 'damaged', part: 'reminders' })
  })

  it('restores schema 2, which has no reminders and no alert settings, as schema 3 with none and the defaults', () => {
    const { reminderTime: _time, reminderLead: _lead, ...settings } = json().settings as Record<string, unknown>
    const reading = read({ ...json(), schema: 2, reminders: undefined, settings })
    expect(reading.ok && reading.file).toMatchObject({ schema: 3, reminders: [], settings: { reminderTime: '09:00', reminderLead: 1 } })
  })

  it('keeps the look out of a file that has none, so the phone keeps its own', () => {
    const reading = read({ ...json(), appearance: undefined })
    expect(reading.ok && 'appearance' in reading.file).toBe(false)
  })
})

describe('a round trip through a file', () => {
  it('exports the seed with its reminders and look, restores it, and exports the same backup apart from exportedAt', async () => {
    const stash = new StashDb('backup-round-trip')
    const store = createStore(stash)
    await store.restoreBackup(seed)
    const first = backupFile(await store.exportBackup(), LOOK, 'abc1234')
    expect(first.reminders).toHaveLength(3)

    await store.deleteEverything()
    const reading = read(backupText(first))
    if (!reading.ok) throw new Error(`not restorable: ${JSON.stringify(reading.problem)}`)
    expect(reading.file.appearance).toEqual(LOOK)
    await store.restoreBackup(reading.file, { lastBackupAt: reading.file.exportedAt })
    expect((await store.load()).marks).toEqual({ lastBackupAt: first.exportedAt })

    const second = backupFile(await store.exportBackup(), LOOK, 'abc1234')
    expect({ ...second, exportedAt: 0 }).toEqual({ ...first, exportedAt: 0 })
    await stash.delete()
  })

  it('carries the default look like any other', () => {
    const reading = read(backupText(backupFile(seed, DEFAULT_APPEARANCE, 'abc1234')))
    expect(reading.ok && reading.file.appearance).toEqual(DEFAULT_APPEARANCE)
  })
})

