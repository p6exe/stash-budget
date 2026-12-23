// First-time setup: money, envelopes, then one save. Offered on home only while the budget is empty,
// and nothing is stored until "start budgeting", so leaving halfway leaves nothing behind.
import { use, useId, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { RestorePicker } from '../backup/RestorePicker.tsx'
import { ENVELOPE_KINDS, type EnvelopeId } from '../budget/model.ts'
import { currencySymbol, DEFAULT_CURRENCY } from '../budget/money.ts'
import { store } from '../budget/store.ts'
import { SAVED_BEAT, useSave } from '../budget/useSave.ts'
import { Field, KindFields, MoneyInput } from '../envelopes/Fields.tsx'
import type { FieldName } from '../envelopes/form.ts'
import { KIND_COPY } from '../envelopes/kinds.ts'
import { CurrencySelect } from '../settings/CurrencySelect.tsx'
import controls from '../shell/controls.module.css'
import { SaveButton } from '../shell/SaveButton.tsx'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import { FrameContext, useSheets, type SheetProps } from '../shell/sheets.ts'
import { BUDGET_CARD_ID } from '../stuffing/card.ts'
import { currencyForLanguages } from './currency.ts'
import { NO_PROBLEMS, readSetup, startSetup, STEPS, summaryOf, withStarter, type ProblemAt, type SetupProblems, type Starter, type Step } from './form.ts'
import styles from './Setup.module.css'

const TITLES: Record<Step, string> = { money: 'your money', envelopes: 'your envelopes', ready: 'ready' }

export function SetupSheet({ close }: SheetProps<'setup'>) {
  const { budget, save, phase, failure } = useSave()
  const { open } = useSheets()
  const frame = use(FrameContext)
  // Back from looking at a backup file, what was typed is still there.
  const [values, setValues] = useState(
    () =>
      frame?.recall().setup ??
      // A currency other than the default was picked in settings, so the phone's region doesn't overrule it.
      startSetup((budget.settings.currency === DEFAULT_CURRENCY && currencyForLanguages(navigator.languages)) || budget.settings.currency),
  )
  const [step, setStep] = useState<Step>('money')
  const [problems, setProblems] = useState<SetupProblems>(NO_PROBLEMS)
  const formId = useId()
  const moneyId = `${formId}-money`
  const fieldId = (id: EnvelopeId) => (field: FieldName) => `${formId}-${id}-${field}`

  // The next step's button is under the finger that pressed this one's, so the second half of a
  // double tap waits out the same beat a save does.
  const turning = useRef(false)
  const turnTo = (to: Step) => {
    turning.current = true
    setTimeout(() => (turning.current = false), SAVED_BEAT)
    setProblems(NO_PROBLEMS)
    setStep(to)
  }
  const back = () => {
    if (!turning.current && phase === 'idle') turnTo(STEPS[STEPS.indexOf(step) - 1])
  }

  const point = (at: ProblemAt, found: SetupProblems) => {
    flushSync(() => {
      setStep(at.step)
      setProblems(found)
    })
    const input = document.getElementById(at.step === 'money' ? moneyId : fieldId(at.id)(at.field))
    input?.focus({ preventScroll: true })
    // Centered, so the field's error line is in view too.
    input?.parentElement?.scrollIntoView({ block: 'center' })
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (turning.current) return
    const reading = readSetup(values, budget.today, step)
    if (!reading.ok) return point(reading.first, reading.problems)
    if (step !== 'ready') return turnTo(STEPS[STEPS.indexOf(step) + 1])
    const { plan } = reading
    if (!(await save(() => store.setUp(plan, budget.today)))) return
    close(BUDGET_CARD_ID)
    // Home is underneath, and splitting the money is the next thing to do.
    if (plan.income && plan.envelopes.length > 0) open({ kind: 'stuff' })
  }

  const setStarter = (id: EnvelopeId, change: (starter: Starter) => Starter) => {
    setValues((current) => withStarter(current, id, change))
    setProblems(({ starters, ...rest }) => ({ ...rest, starters: new Map([...starters].filter(([other]) => other !== id)) }))
  }
  const symbol = currencySymbol(values.currency)
  const summary = step === 'ready' ? readSetup(values, budget.today, 'ready') : null

  return (
    <SheetDialog
      title={TITLES[step]}
      view={step}
      onBack={step === 'money' ? undefined : back}
      dock={
        <>
          {failure && (
            <p className={controls.failure} role="alert">
              {failure}
            </p>
          )}
          <SaveButton type="submit" form={formId} phase={phase} done="saved">
            {step === 'ready' ? 'start budgeting' : 'next'}
          </SaveButton>
        </>
      }
    >
      <form id={formId} className={styles.form} noValidate onSubmit={(e) => void submit(e)}>
        <p className={styles.step}>
          step {STEPS.indexOf(step) + 1} of {STEPS.length}
        </p>

        {step === 'money' && (
          <>
            <CurrencySelect value={values.currency} onChange={(currency) => setValues((current) => ({ ...current, currency }))} />
            <Field id={moneyId} label="how much money do you have to budget right now?" hint="you can add it later." error={problems.money}>
              {(props) => (
                <MoneyInput
                  {...props}
                  symbol={symbol}
                  value={values.money}
                  onChange={(money) => {
                    setValues((current) => ({ ...current, money }))
                    setProblems(NO_PROBLEMS)
                  }}
                />
              )}
            </Field>
            <div>
              <p className={controls.hint}>moving over from safari or another phone?</p>
              <RestorePicker className={styles.restore} onOpen={() => frame?.remember({ setup: values })} />
            </div>
          </>
        )}

        {step === 'envelopes' && (
          <>
            <p className={styles.words}>tick the ones you want. you can make more later, and change any of them.</p>
            {ENVELOPE_KINDS.map((kind) => (
              <section key={kind} aria-labelledby={`${formId}-${kind}`}>
                <h3 id={`${formId}-${kind}`} className={styles.kind}>
                  {KIND_COPY[kind].group}
                </h3>
                <p className={controls.hint}>{KIND_COPY[kind].hint}</p>
                <ul role="list" className={styles.starters}>
                  {values.starters
                    .filter(({ seed }) => seed.kind === kind)
                    .map(({ id, seed, picked, values: typed }) => (
                      <li key={id}>
                        <label className={styles.starter}>
                          <input type="checkbox" checked={picked} onChange={(e) => setStarter(id, (starter) => ({ ...starter, picked: e.target.checked }))} />
                          <span aria-hidden="true">{seed.emoji}</span>
                          {seed.name}
                        </label>
                        {picked && (
                          <div role="group" aria-label={seed.name} className={styles.fields}>
                            <KindFields
                              kind={kind}
                              values={typed}
                              errors={problems.starters.get(id) ?? {}}
                              idOf={fieldId(id)}
                              symbol={symbol}
                              onChange={(field) => (value) => setStarter(id, (starter) => ({ ...starter, values: { ...starter.values, [field]: value } }))}
                            />
                          </div>
                        )}
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </>
        )}

        {summary?.ok && (
          <div className={styles.ready}>
            <p className={styles.summary}>{summaryOf(summary.plan).words}</p>
            {summary.plan.envelopes.length > 0 && (
              <ul role="list" className={styles.chosen}>
                {summary.plan.envelopes.map(({ id, emoji, name }) => (
                  <li key={id}>
                    <span aria-hidden="true">{emoji}</span> {name}
                  </li>
                ))}
              </ul>
            )}
            <p className={styles.words}>{summaryOf(summary.plan).next}</p>
          </div>
        )}
      </form>
    </SheetDialog>
  )
}
