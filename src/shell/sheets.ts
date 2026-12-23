// Which sheets are open, as a stack whose top one is the only one rendered, so two dialogs can
// never be open at once. Any screen opens one through useSheets(). A sheet opened from a sheet
// keeps that one underneath, as a value and not a mounted dialog: back() renders it again from
// today's budget, where it was scrolled to.
import { createContext, use, type ComponentType } from 'react'
import type { BackupFile } from '../budget/backup.ts'
import type { EntryId, EnvelopeId } from '../budget/model.ts'
import type { EntryStart } from '../entry/form.ts'
import type { FormStart } from '../envelopes/form.ts'
import type { ListPlace } from '../history/rows.ts'
import type { ReminderStart } from '../reminders/form.ts'
import type { SetupValues } from '../setup/form.ts'

export type Sheet =
  /** The one entry form: a new expense, move or income, or an old one to edit or delete. */
  | { readonly kind: 'entry'; readonly start: EntryStart }
  /** Split ready to stuff across envelopes, or edit the stuffing `entry`. `at` starts on that envelope's amount. */
  | { readonly kind: 'stuff'; readonly at?: EnvelopeId; readonly entry?: EntryId }
  /** What makes up ready to stuff, and every entry that touched it. */
  | { readonly kind: 'ready' }
  | { readonly kind: 'settings' }
  /** Tapping a tile: the envelope's balance, status, settings, stuff, edit and archive. */
  | { readonly kind: 'envelope'; readonly id: EnvelopeId }
  /** The one envelope form, creating from a starting point or editing. */
  | { readonly kind: 'envelope-form'; readonly start: FormStart }
  /** Order each group and bring archived envelopes back. */
  | { readonly kind: 'arrange' }
  /** Every bill's alert and every reminder, and the way to a new one. */
  | { readonly kind: 'reminders' }
  /** The one reminder form, new or editing. */
  | { readonly kind: 'reminder-form'; readonly start: ReminderStart }
  /** What a chosen backup file holds, and replacing everything with it. */
  | { readonly kind: 'restore'; readonly file: BackupFile }
  /** First-time setup, for an empty budget: money, envelopes, then one save. */
  | { readonly kind: 'setup' }
  /** The confirm before every envelope, entry and reminder goes. */
  | { readonly kind: 'delete-everything' }

export type SheetKind = Sheet['kind']

export type SheetProps<K extends SheetKind> = {
  readonly sheet: Extract<Sheet, { kind: K }>
  /**
   * The way out after a save: to the sheet this one was opened from, or closed. `focusId` is where
   * focus goes, when that element is there and the opener is gone or is not the best place.
   */
  readonly back: (focusId?: string) => void
  /** Out of every sheet. */
  readonly close: (focusId?: string) => void
}

/** One component per kind: a kind without an entry fails to compile. Each renders its own SheetDialog. */
export type SheetRegistry = { readonly [K in SheetKind]: ComponentType<SheetProps<K>> }

export type Sheets = Pick<SheetProps<SheetKind>, 'back' | 'close'> & {
  /** `from` is the part of the page it is opened from, when that is where it should come back to. */
  readonly open: (sheet: Sheet, from?: ListPlace) => void
  /** False from the moment the last sheet is told to go. */
  readonly isOpen: () => boolean
}

export const SheetContext = createContext<Sheets | null>(null)

type Memory = {
  readonly scroll?: number
  /** What had focus, so a button that opens a sheet from a sheet needs an id. */
  readonly focusId?: string
  /** How far a list in it was opened with "show earlier". */
  readonly shown?: number
  /** What setup had typed when a backup file covered it. */
  readonly setup?: SetupValues
}

/** The sheet this is rendered in. null on the page. */
export type Frame = {
  /** Opened from another sheet, so there is one to go back to. */
  readonly nested: boolean
  /** The list its entry goes back to: the sheet's underneath, or the one on the page it was opened from. */
  readonly place: ListPlace
  /** What it needs to look as it did once the sheet over it goes away. Read when a sheet opens, never to render from. */
  readonly recall: () => Memory
  readonly remember: (what: Memory) => void
  /** Shown before, and back again now that the sheet over it is gone. */
  readonly seen?: boolean
  /** Named by the sheet that went back here. Comes before what had focus. */
  readonly focusId?: string
}
export const FrameContext = createContext<Frame | null>(null)

export function useSheets(): Sheets {
  const sheets = use(SheetContext)
  if (!sheets) throw new Error('useSheets outside <SheetProvider>')
  return sheets
}
