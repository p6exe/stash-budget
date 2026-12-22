// Every word about backups, restoring, the phone's storage and deleting everything. Components render
// these and choose nothing.
import type { BackupFile, BackupPart, BackupProblem } from '../budget/backup.ts'
import { localDateOf } from '../budget/dates.ts'
import { entryOf, type ClockTime, type Timestamp } from '../budget/model.ts'
import { shortDate } from '../envelopes/present.ts'
import { timeWords } from '../reminders/words.ts'
import type { BackupStatus, Nudge } from './status.ts'

const count = (n: number, one: string, many: string) => (n === 0 ? `no ${many}` : `${n} ${n === 1 ? one : many}`)

/** "dec 20, 2026". */
const dayOf = (at: Timestamp, locale?: string) => shortDate(localDateOf(new Date(at)), locale, { year: true })

/** "9:14 pm". */
function timeOf(at: Timestamp): string {
  const date = new Date(at)
  const pad = (n: number) => String(n).padStart(2, '0')
  return timeWords(`${pad(date.getHours())}:${pad(date.getMinutes())}` as ClockTime)
}

/** Under "back up now". */
export function statusWords(status: BackupStatus, locale?: string): string {
  switch (status.kind) {
    case 'never':
      return 'never backed up'
    case 'current':
      return `last backup ${dayOf(status.at, locale)}`
    case 'changed':
      return 'changed since your last backup'
  }
}

/** Under "back up now", where the phone can share files: what to pick in the share sheet. */
export const SHARE_HINT = 'save to files or icloud drive'

export const downloadedWords = (name: string): string => `downloaded ${name}. keep it somewhere safe, like files or icloud drive.`

export const BACKUP_FAILED = "that didn't back up. try again."

const PART_WORDS: { readonly [P in BackupPart]: string } = {
  file: 'its first lines',
  settings: 'its settings',
  look: 'its colors',
  envelopes: 'its envelopes',
  entries: 'its entries',
  reminders: 'its reminders',
}

const ROW_WORDS: { readonly [P in BackupPart]?: string } = { envelopes: 'envelope', entries: 'entry', reminders: 'reminder' }

/** Why a chosen file can't be restored. Nothing on the phone changed. */
export function problemWords(problem: BackupProblem): string {
  switch (problem.reason) {
    case 'not-json':
      return "that file can't be read. stash backups are .json files. nothing changed."
    case 'not-stash':
      return "that file isn't a stash backup. nothing changed."
    case 'newer':
      return 'that backup is from a newer stash. update stash first, then restore it. nothing changed.'
    case 'damaged': {
      const row = problem.row !== undefined && ROW_WORDS[problem.part] ? ` (${ROW_WORDS[problem.part]} ${problem.row})` : ''
      return `that backup is damaged in ${PART_WORDS[problem.part]}${row}, so it can't be restored. nothing changed.`
    }
  }
}

/** What the restore sheet says before anything is replaced. */
export function previewWords(file: BackupFile, locale?: string): string {
  const entries = new Set(file.movements.map((m) => entryOf(m.id))).size
  const what = [count(file.envelopes.length, 'envelope', 'envelopes'), count(entries, 'entry', 'entries'), count(file.reminders?.length ?? 0, 'reminder', 'reminders')]
  return `backup from ${dayOf(file.exportedAt, locale)} at ${timeOf(file.exportedAt)}: ${what.join(', ')}. it replaces everything on this phone.`
}

/** Under the preview, when the file carries a look. */
export const LOOK_WORDS = 'its colors come too.'

export const RESTORED = 'restored'
export const RESTORE_FAILED = "that didn't restore. nothing changed. try again."

/** In settings → data, from navigator.storage.persisted(). null when the phone can't say. */
export const PERSIST_WORDS: { readonly [K in 'persisted' | 'not']: string } = {
  persisted: "this phone keeps stash's data even when space runs low.",
  not: "the phone may clear stash's data if space runs low. back up now and then.",
}

/** The needs you card's row. */
export function nudgeWords({ last }: Nudge): { readonly title: string; readonly when: string } {
  return { title: 'back up your budget', when: last === null ? 'never backed up' : `last one ${last.days} days ago` }
}

export const DELETE_WORDS = "this deletes every envelope, entry and reminder on this phone. it can't be undone."
export const DELETE_FAILED = "that didn't delete. try again."
