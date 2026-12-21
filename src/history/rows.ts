// The element ids focus lands on around a list of entries.
import type { EntryId } from '../budget/model.ts'

/** Where an entry is listed. It can be on screen in several of them at once, so each has ids of its own. */
export type ListPlace = 'list' | 'day' | 'upcoming' | 'sheet' | 'needs'

/** A list's row, after an edit or a save that added it. */
export const entryRowId = (id: EntryId | string, place: ListPlace): string => `${place}-entry-${id}`

export const DAY_PANEL_ID = 'day-panel'
export const UPCOMING_ID = 'upcoming'
/** The home screen's "needs you" card. */
export const NEEDS_YOU_ID = 'needs-you'

/** Where focus goes when the row it left from is gone, so the page never jumps to the same entry further down. */
export const HOME_IDS: { readonly [P in ListPlace]?: string } = { day: DAY_PANEL_ID, upcoming: UPCOMING_ID, needs: NEEDS_YOU_ID }

/** The line that says what was just deleted and offers it back: on the page, and in a sheet over it. */
export const UNDO_ID = 'undo-line'
export const SHEET_UNDO_ID = 'sheet-undo-line'
