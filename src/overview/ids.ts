import type { LocalDate } from '../budget/dates.ts'

/** A day's button, where focus goes when the day is closed. */
export const dayId = (date: LocalDate): string => `day-${date}`
