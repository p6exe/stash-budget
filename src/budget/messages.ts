// The one map from a store refusal to words a person reads. The switch is exhaustive, so a new
// refusal fails to compile until it has words.
import type { Budget } from './derive.ts'
import { toCents } from './money.ts'
import { READY, type EnvelopeId, type Rejection } from './model.ts'
import { RecordError } from './store.ts'

type Context = Pick<Budget, 'format' | 'envelope'>

/** What to say when a write fails, refused or not. */
export function failureMessage(error: unknown, budget: Context): string {
  return error instanceof RecordError ? rejectionMessage(error.rejection, budget) : "that didn't save. try again"
}

export function rejectionMessage(rejection: Rejection, budget: Context): string {
  const name = (id: EnvelopeId) => budget.envelope(id)?.envelope.name ?? 'that envelope'
  switch (rejection.reason) {
    case 'blank-name':
      return 'give it a name'
    case 'kind-change':
      return "an envelope's kind can't change. make a new one instead"
    case 'unknown-envelope':
      return 'that envelope is gone. it may have changed in another tab'
    case 'archived-envelope':
      return `${name(rejection.id)} is archived, so its money can't change. bring it back first`
    case 'archive-overspent':
      return `${name(rejection.id)} is overspent by ${budget.format(toCents(-rejection.balance))}. cover it before archiving`
    case 'archive-scheduled':
      return `${name(rejection.id)} has ${rejection.count === 1 ? 'a scheduled payment' : `${rejection.count} scheduled payments`}. move or delete ${rejection.count === 1 ? 'it' : 'them'} before archiving`
    case 'not-enough':
      if (rejection.from === READY) return rejection.has > 0 ? `only ${budget.format(rejection.has)} is ready to stuff` : 'nothing is ready to stuff'
      return rejection.has > 0 ? `${name(rejection.from)} has only ${budget.format(rejection.has)}` : `${name(rejection.from)} has nothing to move`
    case 'changed-elsewhere':
      return rejection.gone ? 'this is gone. it was deleted in another tab' : 'this changed in another tab'
    case 'future-date':
      return "moves and stuffing can't be dated ahead. pick today or earlier"
    case 'not-empty':
      return "there is a budget here already, from another tab. nothing was added to it. close this to see it"
    case 'blank-title':
      return 'say what it is'
    case 'amount-without-envelope':
      return 'pick the envelope it comes from'
    case 'envelope-without-amount':
      return 'how much is it?'
    case 'unknown-reminder':
      return 'this reminder is gone. it may have changed in another tab'
    case 'nothing-to-pay':
      return 'it has no amount to pay. mark it done instead'
    case 'same-pot':
    case 'duplicate-id':
    case 'not-a-bill':
      return "that didn't save. try again"
  }
}
