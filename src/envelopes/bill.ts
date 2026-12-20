// What an envelope's sheet says about paying its bill, decided once from the view. The component
// renders this and makes no choices.
import type { MonthKey } from '../budget/dates.ts'
import type { Budget, EnvelopeView, FixedView, OwedBill } from '../budget/derive.ts'
import { toCents } from '../budget/money.ts'
import { dateNear, monthName, shortDate } from './present.ts'

export type PayOffer = {
  readonly month: MonthKey
  readonly label: string
  /** The expense it writes and what that leaves, before it is pressed. */
  readonly words: string
  /** It would leave the envelope overspent. The words say so too. */
  readonly short: boolean
  /** Last month's, which may also not have been owed. */
  readonly late: boolean
}

/** The oldest bill that can be paid today. One at a time, so a press is never about two months. */
export function payOffer({ envelope, balance, missed, payable }: FixedView, { format, today }: Pick<Budget, 'format' | 'today'>, locale?: string): PayOffer | null {
  const bill = payable.at(0)
  if (!bill || envelope.archived) return null
  const after = toCents(balance - bill.owed)
  const late = bill === missed
  return {
    month: bill.month,
    label: late ? `mark ${monthName(bill.month, locale)} paid` : 'mark paid',
    words: `spends ${format(bill.owed)} ${late ? `on ${dateNear(bill.due, today, locale)}` : 'today'}. ${envelope.name} will ${after < 0 ? `be overspent by ${format(toCents(-after))}` : `have ${format(after)} left`}.`,
    short: after < 0,
    late,
  }
}

/** Why there is less to pay, or nothing: this month's payment is on its way. null while the offer is about last month's. */
export function scheduledWords({ scheduled, missed, owed }: FixedView, { format }: Pick<Budget, 'format'>, locale?: string): string | null {
  if (!scheduled || missed || owed === 0) return null
  const { amount, count, next } = scheduled
  return `${format(amount)} is already scheduled${count === 1 ? ' for' : ', the first on'} ${shortDate(next, locale)}.`
}

export function skippedWords({ month }: OwedBill, locale?: string): string {
  return `${monthName(month, locale)}'s bill isn't counted as owed.`
}

export type MoneyAction = 'cover' | 'pay' | 'new-date' | 'stuff' | 'expense'

/**
 * The one accent button: what the envelope needs most. A bill that can't be covered yet wants money
 * before it wants paying. A goal whose date has passed wants a new date before it wants money.
 */
export function mainAction(view: EnvelopeView, offer: PayOffer | null, canStuff: boolean): MoneyAction {
  if (view.balance < 0) return 'cover'
  if (view.kind === 'savings' && view.pace === 'passed') return 'new-date'
  const isOverdue = view.kind === 'fixed' && view.billStatus === 'overdue'
  if (offer && (offer.late || isOverdue || !offer.short || !canStuff)) return 'pay'
  const isShort = view.kind === 'fixed' && (view.needed ?? 0) > 0
  if (canStuff && (offer || isShort || view.balance === 0)) return 'stuff'
  return 'expense'
}
