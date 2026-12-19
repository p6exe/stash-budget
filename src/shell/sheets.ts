// Which sheet is open, as one nullable value, so two sheets can never be open at once. Any
// screen opens one through useSheets(); opening while one is open replaces it, which only the
// open sheet itself can do because the page behind it is inert.
import { createContext, use, type ComponentType } from 'react'
import type { EnvelopeId } from '../budget/model.ts'
import type { FormStart } from '../envelopes/form.ts'

export type Sheet =
  /** Log one movement. Expense and move join `entry` in Phase 4. */
  | { readonly kind: 'add'; readonly entry: 'income' }
  /** Split ready to stuff across envelopes. `at` starts on that envelope's amount and returns to its sheet. */
  | { readonly kind: 'stuff'; readonly at?: EnvelopeId }
  | { readonly kind: 'settings' }
  /** Tapping a tile: the envelope's balance, status, settings, stuff, edit and archive. */
  | { readonly kind: 'envelope'; readonly id: EnvelopeId }
  /** The one envelope form, creating from a starting point or editing. */
  | { readonly kind: 'envelope-form'; readonly start: FormStart }
  /** Order each group and bring archived envelopes back. */
  | { readonly kind: 'arrange' }

export type SheetKind = Sheet['kind']

export type SheetProps<K extends SheetKind> = {
  readonly sheet: Extract<Sheet, { kind: K }>
  /** Close; focus the element with `focusId` when the opener is gone (a new tile, after an archive). */
  readonly close: (focusId?: string) => void
}

/** One component per kind: a kind without an entry fails to compile. Each renders its own SheetDialog. */
export type SheetRegistry = { readonly [K in SheetKind]: ComponentType<SheetProps<K>> }

export type Sheets = { readonly open: (sheet: Sheet) => void; readonly close: (focusId?: string) => void }

export const SheetContext = createContext<Sheets | null>(null)

export function useSheets(): Sheets {
  const sheets = use(SheetContext)
  if (!sheets) throw new Error('useSheets outside <SheetProvider>')
  return sheets
}
