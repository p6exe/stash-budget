// The element ids focus lands on around a list of entries.
import type { EntryId } from '../budget/model.ts'

/** A list's row, after an edit or a save that added it. */
export const entryRowId = (id: EntryId | string): string => `entry-${id}`
/** The line that says what was just deleted and offers it back: on the page, and in a sheet over it. */
export const UNDO_ID = 'undo-line'
export const SHEET_UNDO_ID = 'sheet-undo-line'
