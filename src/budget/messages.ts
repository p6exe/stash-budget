// The one map from a store refusal to words a person reads. The switch is exhaustive, so a new
// refusal fails to compile until it has words.
import type { Budget } from './derive.ts'
import { toCents } from './money.ts'
import type { EnvelopeId, Rejection } from './model.ts'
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
      return `${name(rejection.id)} is archived. bring it back from arrange envelopes first`
    case 'archive-overspent':
      return `${name(rejection.id)} is overspent by ${budget.format(toCents(-rejection.balance))}. cover it before archiving`
    case 'archive-scheduled':
      return `${name(rejection.id)} has ${rejection.count === 1 ? 'a scheduled payment' : `${rejection.count} scheduled payments`}. move or delete ${rejection.count === 1 ? 'it' : 'them'} before archiving`
    case 'not-enough-ready':
      return rejection.ready > 0
        ? `only ${budget.format(rejection.ready)} is ready to stuff now. it may have changed in another tab`
        : 'nothing is ready to stuff now. it may have changed in another tab'
    case 'not-latest':
      return "something newer was saved, so this one can't be undone any more"
    case 'same-pot':
    case 'future-date':
    case 'duplicate-id':
    case 'not-a-bill':
      return "that didn't save. try again"
  }
}
