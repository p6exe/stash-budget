import { describe, expect, it } from 'vitest'
import { backupFile } from '../budget/backup.ts'
import { DEFAULT_SETTINGS, type Envelope, type Movement, type MovementId, type Reminder, type Timestamp } from '../budget/model.ts'
import { DEFAULT_APPEARANCE } from '../theme/appearance.ts'
import { nudgeWords, previewWords, problemWords, statusWords } from './words.ts'

const at = new Date(2026, 11, 20, 21, 14).getTime() as Timestamp

describe('backup words', () => {
  it('say how the backup stands', () => {
    expect(statusWords({ kind: 'never' }, 'en-US')).toBe('never backed up')
    expect(statusWords({ kind: 'current', at }, 'en-US')).toBe('last backup dec 20, 2026')
    expect(statusWords({ kind: 'changed', at }, 'en-US')).toBe('changed since your last backup')
  })

  it("say what a file holds and what restoring it does, counting a stuffing as one entry", () => {
    const envelopes = ['a', 'b', 'c'].map((id) => ({ id }) as Envelope)
    const movements = ['paycheck', 'stuffing/a', 'stuffing/b', 'stuffing/c', 'coffee'].map((id) => ({ id: id as MovementId }) as Movement)
    const reminders = [{} as Reminder, {} as Reminder]
    const file = backupFile({ format: 'stash-backup', schema: 3, exportedAt: at, settings: DEFAULT_SETTINGS, envelopes, movements, reminders }, DEFAULT_APPEARANCE, 'abc1234')
    expect(previewWords(file, 'en-US')).toBe('backup from dec 20, 2026 at 9:14 pm: 3 envelopes, 3 entries, 2 reminders. it replaces everything on this phone.')
    expect(previewWords({ ...file, envelopes: file.envelopes.slice(0, 1), movements: [], reminders: [] }, 'en-US')).toBe(
      'backup from dec 20, 2026 at 9:14 pm: 1 envelope, no entries, no reminders. it replaces everything on this phone.',
    )
  })

  it('say why a file is refused, naming the part and row that is damaged', () => {
    expect(problemWords({ reason: 'not-json' })).toBe("that file can't be read. stash backups are .json files. nothing changed.")
    expect(problemWords({ reason: 'not-stash' })).toBe("that file isn't a stash backup. nothing changed.")
    expect(problemWords({ reason: 'newer', schema: 4 })).toBe('that backup is from a newer stash. update stash first, then restore it. nothing changed.')
    expect(problemWords({ reason: 'damaged', part: 'entries', row: 12 })).toBe("that backup is damaged in its entries (entry 12), so it can't be restored. nothing changed.")
    expect(problemWords({ reason: 'damaged', part: 'settings' })).toBe("that backup is damaged in its settings, so it can't be restored. nothing changed.")
  })

  it("say the nudge's row", () => {
    expect(nudgeWords({ last: null })).toEqual({ title: 'back up your budget', when: 'never backed up' })
    expect(nudgeWords({ last: { at, days: 16 } })).toEqual({ title: 'back up your budget', when: 'last one 16 days ago' })
  })
})
