import { describe, expect, it } from 'vitest'
import { addDays, type LocalDate } from '../budget/dates.ts'
import type { Snapshot } from '../budget/derive.ts'
import { DEFAULT_SETTINGS, type BackupMarks, type Envelope, type EnvelopeId, type Timestamp } from '../budget/model.ts'
import { backupNudge, backupStatus } from './status.ts'

const TODAY = '2026-12-20' as LocalDate
const at = (date: string, hour = 12) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d, hour).getTime() as Timestamp
}
const envelope = { id: 'e' as EnvelopeId, kind: 'variable', name: 'groceries', emoji: '🛒', order: 0, archived: false, createdOn: TODAY, monthlyTarget: null } satisfies Envelope
const snapshot = (marks: BackupMarks, rows = true): Snapshot => ({ settings: DEFAULT_SETTINGS, envelopes: rows ? [envelope] : [], movements: [], reminders: [], marks })

describe('backupStatus', () => {
  it('is never before the first backup', () => {
    expect(backupStatus(snapshot({}))).toEqual({ kind: 'never' })
    expect(backupStatus(snapshot({ changedAt: at('2026-12-01') }))).toEqual({ kind: 'never' })
  })

  it('is current until a save after the backup, then changed', () => {
    expect(backupStatus(snapshot({ lastBackupAt: at('2026-12-10'), changedAt: at('2026-12-09') }))).toEqual({ kind: 'current', at: at('2026-12-10') })
    expect(backupStatus(snapshot({ lastBackupAt: at('2026-12-10') }))).toEqual({ kind: 'current', at: at('2026-12-10') })
    expect(backupStatus(snapshot({ lastBackupAt: at('2026-12-10'), changedAt: at('2026-12-10', 13) }))).toEqual({ kind: 'changed', at: at('2026-12-10') })
  })
})

describe('the backup nudge', () => {
  it('asks a budget that has never been backed up, but not an empty one', () => {
    expect(backupNudge(snapshot({ changedAt: at('2026-12-19') }), TODAY, null)).toEqual({ last: null })
    expect(backupNudge(snapshot({}, false), TODAY, null)).toBeNull()
  })

  it('asks once the last backup is 14 days old with saves after it, not at 13', () => {
    const thirteen = snapshot({ lastBackupAt: at('2026-12-07', 9), changedAt: at('2026-12-15') })
    const fourteen = snapshot({ lastBackupAt: at('2026-12-06', 23), changedAt: at('2026-12-15') })
    expect(backupNudge(thirteen, TODAY, null)).toBeNull()
    expect(backupNudge(fourteen, TODAY, null)).toEqual({ last: { at: at('2026-12-06', 23), days: 14 } })
    expect(backupNudge(fourteen, addDays(TODAY, 2), null)).toMatchObject({ last: { days: 16 } })
  })

  it('never asks when nothing was saved since the last backup, however old', () => {
    expect(backupNudge(snapshot({ lastBackupAt: at('2026-01-01'), changedAt: at('2025-12-31') }), TODAY, null)).toBeNull()
    expect(backupNudge(snapshot({ lastBackupAt: at('2026-01-01') }), TODAY, null)).toBeNull()
  })

  it('is hidden by later until the day it ends', () => {
    const never = snapshot({ changedAt: at('2026-12-19') })
    expect(backupNudge(never, TODAY, addDays(TODAY, 3))).toBeNull()
    expect(backupNudge(never, addDays(TODAY, 2), addDays(TODAY, 3))).toBeNull()
    expect(backupNudge(never, addDays(TODAY, 3), addDays(TODAY, 3))).toEqual({ last: null })
  })
})
