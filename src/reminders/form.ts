// The reminder form's text, read into a ReminderDraft at this one boundary. The form holds strings;
// nothing past readReminderForm sees a string amount or date.
import { parseLocalDate, type LocalDate } from '../budget/dates.ts'
import { formatMoneyInput, parseMoneyInput, toAmount, type Amount } from '../budget/money.ts'
import { parseClockTime, type ClockTime, type EnvelopeId, type LeadDays, type Reminder, type ReminderDraft, type ReminderId, type Repeat } from '../budget/model.ts'

export type ReminderStart = { readonly mode: 'new' } | { readonly mode: 'edit'; readonly id: ReminderId }

/** Exactly what the inputs hold. */
export type ReminderValues = {
  readonly title: string
  readonly amount: string
  /** '' is none. */
  readonly envelopeId: string
  /** 'YYYY-MM-DD'. */
  readonly start: string
  /** 'HH:MM'. */
  readonly time: string
  readonly repeat: Repeat
  readonly leadDays: LeadDays
  readonly active: boolean
}

export type ReminderField = 'title' | 'amount' | 'envelopeId' | 'start' | 'time'
/** In the form's order, so the first bad one is the one to focus. */
const FIELDS: readonly ReminderField[] = ['title', 'amount', 'envelopeId', 'start', 'time']

export const TITLE_MAX = 40

export type ReminderErrors = Partial<Readonly<Record<ReminderField, string>>>

export type ReminderRead = { readonly ok: true; readonly draft: ReminderDraft } | { readonly ok: false; readonly errors: ReminderErrors; readonly first: ReminderField }

type Context = {
  readonly today: LocalDate
  /** Editing: a one-time reminder may keep a date back to the day it was made. */
  readonly original?: Reminder
  readonly locale?: string
}

export function readReminderForm(id: ReminderId, values: ReminderValues, { today, original, locale }: Context): ReminderRead {
  const errors: Partial<Record<ReminderField, string>> = {}
  const title = values.title.trim()
  if (title === '') errors.title = 'say what it is'
  else if ([...new Intl.Segmenter().segment(title)].length > TITLE_MAX) errors.title = `keep it to ${TITLE_MAX} characters`

  let amount: Amount | null = null
  const money = parseMoneyInput(values.amount, locale)
  if (money.ok) amount = toAmount(money.cents)
  else if (money.problem !== 'blank') errors.amount = money.problem === 'too-big' ? "that's more than stash can hold" : "that doesn't look like an amount"
  const envelopeId = values.envelopeId === '' ? null : (values.envelopeId as EnvelopeId)
  if (!errors.amount && amount !== null && envelopeId === null) errors.envelopeId = 'pick the envelope it comes from'
  if (!errors.amount && amount === null && envelopeId !== null) errors.amount = 'how much is it? or pick none below'

  const start = parseLocalDate(values.start)
  const earliest = original?.createdOn ?? today
  if (!start) errors.start = 'pick a date'
  else if (values.repeat === 'none' && start < earliest) errors.start = original ? 'pick a date on or after the day it was made' : 'pick today or later'

  const time = parseClockTime(values.time)
  if (!time) errors.time = 'pick a time'

  const first = FIELDS.find((field) => errors[field])
  if (first) return { ok: false, errors, first }
  return {
    ok: true,
    draft: { id, title, amount, envelopeId, start: start!, time: time as ClockTime, repeat: values.repeat, leadDays: values.leadDays, active: values.active },
  }
}

/** A new one starts today at the bills' alert time, monthly, a day ahead. */
export function reminderValues(original: Reminder | undefined, { today, time, locale }: { today: LocalDate; time: ClockTime; locale?: string }): ReminderValues {
  if (!original) return { title: '', amount: '', envelopeId: '', start: today, time, repeat: 'monthly', leadDays: 1, active: true }
  return {
    title: original.title,
    amount: original.amount ? formatMoneyInput(original.amount, locale) : '',
    envelopeId: original.envelopeId ?? '',
    start: original.start,
    time: original.time,
    repeat: original.repeat,
    leadDays: original.leadDays,
    active: original.active,
  }
}
