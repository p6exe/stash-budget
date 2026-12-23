// Every word that depends on an envelope's kind, and the starter templates. The only list of
// either, keyed by kind so a new kind fails to compile until it has its copy.
import type { EnvelopeGroup } from '../budget/derive.ts'
import type { DayOfMonth } from '../budget/dates.ts'
import type { EnvelopeId, EnvelopeKind } from '../budget/model.ts'

/** Where a new envelope's form starts. Amounts are always the user's to type. */
export type EnvelopeSeed = { readonly kind: EnvelopeKind; readonly emoji: string; readonly name: string; readonly dueDay?: DayOfMonth }

export const KIND_COPY: {
  readonly [K in EnvelopeKind]: {
    /** Group heading. */
    readonly group: string
    /** The add tile and the new-envelope sheet's title. */
    readonly add: string
    /** What the kind is for, under the add tile of an empty group. */
    readonly hint: string
    /** The edit form's read-only kind line. */
    readonly noun: string
    /** A blank envelope of this kind starts with it. */
    readonly emoji: string
  }
} = {
  variable: { group: 'variable envelopes', add: 'new envelope', hint: 'spent bit by bit, like groceries', noun: 'variable envelope', emoji: '✉️' },
  fixed: { group: 'fixed envelopes', add: 'new bill', hint: 'the same amount on the same day each month', noun: 'fixed envelope', emoji: '🧾' },
  savings: { group: 'savings envelopes', add: 'new savings goal', hint: 'save up an amount by a date', noun: 'savings envelope', emoji: '🐷' },
}

/** A tile's element id, so focus can land on a tile that did not exist when its sheet opened. */
/** The arrange button: where focus lands once an archived envelope's tile is gone. */
export const ARRANGE_ID = 'arrange-envelopes'

export const tileId = (id: EnvelopeId) => `tile-${id}`

export const blankSeed = (kind: EnvelopeKind): EnvelopeSeed => ({ kind, emoji: KIND_COPY[kind].emoji, name: '' })

/** Starters for an empty group. Rent starts on the 1st because most leases say so; the rest wait for the user. */
export const TEMPLATES: readonly EnvelopeSeed[] = [
  { kind: 'variable', emoji: '🛒', name: 'groceries' },
  { kind: 'variable', emoji: '🍽️', name: 'eating out' },
  { kind: 'variable', emoji: '🎉', name: 'fun money' },
  { kind: 'fixed', emoji: '🏠', name: 'rent', dueDay: 1 },
  { kind: 'fixed', emoji: '📱', name: 'phone bill' },
  { kind: 'savings', emoji: '🚨', name: 'emergency fund' },
]

/** Starters of `kind` with no active envelope of the same name. Archiving "groceries" offers it again. */
export function unusedTemplates(groups: readonly EnvelopeGroup[], kind: EnvelopeKind): readonly EnvelopeSeed[] {
  const taken = new Set(groups.flatMap((g) => g.envelopes.map((v) => v.envelope.name.toLowerCase())))
  return TEMPLATES.filter((t) => t.kind === kind && !taken.has(t.name))
}

/** The emoji picker's choices; "other" takes any single emoji. */
export const EMOJI_CHOICES = [
  ['🛒', 'shopping cart'],
  ['🍽️', 'plate'],
  ['🎉', 'party'],
  ['☕', 'coffee'],
  ['⛽', 'gas pump'],
  ['🚗', 'car'],
  ['🏠', 'house'],
  ['📱', 'phone'],
  ['💡', 'light bulb'],
  ['🎓', 'graduation cap'],
  ['💳', 'card'],
  ['🏥', 'hospital'],
  ['🐶', 'dog'],
  ['🎁', 'present'],
  ['✈️', 'plane'],
  ['🚨', 'siren'],
  ['🐷', 'piggy bank'],
  ['🧾', 'receipt'],
  ['✉️', 'envelope'],
  ['💰', 'money bag'],
  ['👕', 'shirt'],
] as const

/** What to call an emoji out loud. One typed by hand is left to the phone to name. */
export const emojiName = (emoji: string): string => EMOJI_CHOICES.find(([listed]) => listed === emoji)?.[1] ?? emoji
