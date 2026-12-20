// Split ready to stuff across envelopes: one sheet for all of them and for one (`at`), and for
// changing a stuffing that was saved (`entry`).
import { use, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { sameRows } from '../budget/change.ts'
import { adding, deleting, newEntryId, stuffDrafts, type EnvelopeId } from '../budget/model.ts'
import { toCents, ZERO, type Cents } from '../budget/money.ts'
import { store } from '../budget/store.ts'
import { useBudget } from '../budget/useBudget.ts'
import { useCommit } from '../budget/useCommit.ts'
import { AmountField } from '../entry/AmountField.tsx'
import { dayName } from '../entry/date.ts'
import { Keypad } from '../entry/Keypad.tsx'
import type { Pad } from '../entry/pad.ts'
import { KIND_COPY } from '../envelopes/kinds.ts'
import { entryRowId, SHEET_UNDO_ID, UNDO_ID } from '../history/rows.ts'
import { EmptyState } from '../screens/EmptyState.tsx'
import controls from '../shell/controls.module.css'
import { SaveButton } from '../shell/SaveButton.tsx'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import { FrameContext, type SheetProps } from '../shell/sheets.ts'
import { BUDGET_CARD_ID } from './card.ts'
import { applyFill, EMPTY_DRAFT, fillsFor, planStuffing, setAmount, type Fill, type Plan, type PlanRow } from './plan.ts'
import { draftFrom, replan, replanned, type Stuffing } from './replan.ts'
import { FILL_LABELS, fillWords, rowWords } from './words.ts'
import styles from './Stuffing.module.css'

const SAVE_ID = 'stuff-save'
const OVER_ID = 'stuff-over'
const LOCKED_ID = 'stuff-locked'
const rowId = (id: EnvelopeId) => `stuff-row-${id}`
const fieldId = (id: EnvelopeId) => `stuff-amount-${id}`
const wordsId = (id: EnvelopeId) => `stuff-words-${id}`

export function StuffSheet(props: SheetProps<'stuff'>) {
  // Another tab changed the stuffing: "show it" starts over from what is there now.
  const [round, setRound] = useState(0)
  return <Planner key={round} {...props} reload={() => setRound(round + 1)} />
}

function Planner({ sheet, back, reload }: SheetProps<'stuff'> & { reload: () => void }) {
  const { budget: whole, save, commit, phase, failure } = useCommit()
  const { nested, place } = use(FrameContext)!
  // One id for this sheet's life, so a double tap or a retry writes the same rows.
  const [entry] = useState(newEntryId)
  const [original] = useState<Stuffing | null>(() => {
    const found = sheet.entry && whole.entry(sheet.entry)
    return found && found.kind === 'stuffing' ? found : null
  })
  const { base: budget, locked, already } = useMemo(() => (original ? replan(whole, original) : { base: whole, locked: [], already: ZERO }), [whole, original])
  const [draft, setDraft] = useState(() => (original ? draftFrom(original) : EMPTY_DRAFT))
  /** Which press `phase` is about. */
  const [pressed, setPressed] = useState<'save' | 'delete' | EnvelopeId>('save')
  /** The row being typed into: the keypad shows while there is one. `selected` is its Pad's. */
  const [typing, setTyping] = useState<{ readonly id: EnvelopeId; readonly selected: boolean } | null>(sheet.at ? { id: sheet.at, selected: true } : null)
  const [said, setSaid] = useState('')
  // Open past midnight on the 31st, the amounts stay but "every target is covered" was about december.
  const [month, setMonth] = useState(budget.thisMonth)
  if (month !== budget.thisMonth) {
    setMonth(budget.thisMonth)
    setSaid('')
  }
  const startField = useRef<HTMLInputElement>(null)

  const plan = planStuffing(budget, draft, already)
  const rows = plan.groups.flatMap((group) => group.rows)
  const active = rows.find((row) => row.view.envelope.id === typing?.id)

  // The keypad takes the bottom half when it opens, so the row may have to come out from under it.
  const activeId = active?.view.envelope.id
  useLayoutEffect(() => {
    if (activeId) document.getElementById(rowId(activeId))?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  const padOf = ({ view, amount }: PlanRow): Pad => ({ cents: amount, selected: typing?.id === view.envelope.id && typing.selected })
  const type = (id: EnvelopeId) => (pad: Pad) => {
    setDraft((current) => setAmount(current, id, pad.cents))
    setTyping({ id, selected: pad.selected })
  }
  const activate = (id: EnvelopeId) => {
    setTyping({ id, selected: true })
    setSaid('')
  }
  const done = () => {
    flushSync(() => setTyping(null))
    document.getElementById(SAVE_ID)?.focus()
  }
  const next = (row: PlanRow) => {
    const after = rows[rows.indexOf(row) + 1]
    if (after) document.getElementById(fieldId(after.view.envelope.id))?.focus()
    else done()
  }
  const fill = (kind: Fill) => {
    const filled = applyFill(budget, draft, kind)
    setDraft(filled.draft)
    setSaid(fillWords(filled.report, budget))
    setTyping(null)
  }
  // The button goes away with the amounts, so focus moves on as it does for done.
  const clear = () => {
    setDraft(EMPTY_DRAFT)
    setSaid('')
    done()
  }
  // A shortcut goes away once it is used. Focus first: it selects the amount, and typing goes on from it.
  const pick = (id: EnvelopeId, cents: Cents) => {
    document.getElementById(fieldId(id))?.focus()
    type(id)({ cents, selected: false })
  }
  const stored = original && whole.entry(original.id)
  const stale = original !== null && !(stored && sameRows(original.rows, stored.rows))
  const amounts = plan.save.state === 'fits' ? plan.save.amounts : null
  const change = amounts && (original ? replanned(original, locked, amounts) : adding(...stuffDrafts(entry, amounts, budget.today)))
  const unchanged = original !== null && change !== null && sameRows(change.now, original.rows)
  const blocked = !change || stale || unchanged
  const nameOf = (id: EnvelopeId) => whole.envelope(id)!.envelope.name
  const submit = async () => {
    if (!change || blocked) return
    setPressed('save')
    if (await commit(change)) back(original ? entryRowId(original.id, place) : BUDGET_CARD_ID)
  }
  const remove = async () => {
    if (!original || stale || locked.length > 0) return
    setPressed('delete')
    if (await commit(deleting(original.rows))) back(nested ? SHEET_UNDO_ID : UNDO_ID)
  }
  const bringBack = async (id: EnvelopeId) => {
    setPressed(id)
    if (await save(() => store.bringBackEnvelope(id))) document.getElementById(fieldId(id))?.focus()
  }

  if (sheet.entry && !original) {
    return (
      <SheetDialog title="edit stuffing">
        <EmptyState art="✉️" title="this is gone" body="it was deleted in another tab." />
      </SheetDialog>
    )
  }

  if (rows.length === 0 && !original) {
    return (
      <SheetDialog title="stuff envelopes">
        <EmptyState art="✉️" title="nothing to stuff" body="make an envelope first." />
      </SheetDialog>
    )
  }

  return (
    <SheetDialog
      title={original ? 'edit stuffing' : 'stuff envelopes'}
      initialFocus={sheet.at ? startField : undefined}
      lead={<Left plan={plan} onClear={clear} />}
      dock={
        active ? (
          <>
            <Shortcuts row={active} onPick={(cents) => pick(active.view.envelope.id, cents)} onDone={done} />
            <Keypad key={activeId} label={`${active.view.envelope.name} amount`} pad={padOf(active)} onPad={type(active.view.envelope.id)} />
          </>
        ) : (
          <>
            {plan.save.state === 'over' && (
              <p id={OVER_ID} className={controls.hint}>
                lower an amount or add income first.
              </p>
            )}
            {stale && (
              <div className={styles.stale}>
                <p className={controls.failure} role="alert">
                  {stored ? 'this changed in another tab' : 'this is gone. it was deleted in another tab'}
                </p>
                {stored && (
                  <button type="button" className={controls.chip} onClick={reload}>
                    show it
                  </button>
                )}
              </div>
            )}
            {locked.length > 0 && (
              <p id={LOCKED_ID} className={controls.hint}>
                bring back {locked.map((m) => nameOf(m.to)).join(' and ')} to delete this.
              </p>
            )}
            {failure && (
              <p className={controls.failure} role="alert">
                {failure}
              </p>
            )}
            <div className={original ? styles.editing : undefined}>
              {original && (
                <button
                  type="button"
                  className={controls.secondary}
                  aria-disabled={phase !== 'idle' || stale || locked.length > 0}
                  aria-describedby={locked.length > 0 ? LOCKED_ID : undefined}
                  onClick={() => void remove()}
                >
                  {pressed === 'delete' && phase === 'saved' ? 'deleted ✓' : 'delete'}
                </button>
              )}
              <SaveButton
                type="button"
                id={SAVE_ID}
                phase={pressed === 'save' ? phase : 'idle'}
                done={original ? 'saved' : 'stuffed'}
                blocked={blocked || (pressed !== 'save' && phase !== 'idle')}
                aria-describedby={plan.save.state === 'over' ? OVER_ID : undefined}
                onClick={() => void submit()}
              >
                {plan.save.state === 'empty' ? 'choose some amounts' : unchanged ? 'no changes yet' : original ? 'save changes' : `stuff ${budget.format(plan.total)}`}
              </SaveButton>
            </div>
          </>
        )
      }
    >
      {original ? (
        <p className={styles.said}>stuffed {dayName(original.date, budget.today)}. change the amounts and it stays on that day.</p>
      ) : (
        <div className={styles.fills}>
          {fillsFor(budget).map((kind) => (
            <button key={kind} type="button" className={controls.chip} onClick={() => fill(kind)}>
              {FILL_LABELS[kind]}
            </button>
          ))}
        </div>
      )}
      <p className={styles.said} role="status">
        {said}
      </p>
      {plan.groups.map((group) => (
        <section key={group.kind} className={styles.group}>
          <h3 className={styles.groupTitle}>
            {KIND_COPY[group.kind].group} <span>{budget.format(group.total)}</span>
          </h3>
          <ul role="list" className={styles.rows}>
            {group.rows.map((row) => {
              const { id, emoji, name } = row.view.envelope
              return (
                <li key={id} id={rowId(id)} className={styles.row}>
                  <span className={styles.emoji} aria-hidden="true">
                    {emoji}
                  </span>
                  <span className={styles.who}>
                    <span className={styles.name}>{name}</span>
                    <span id={wordsId(id)} className={styles.words}>
                      {rowWords(row, budget)}
                    </span>
                  </span>
                  <AmountField
                    ref={id === sheet.at ? startField : undefined}
                    id={fieldId(id)}
                    size="row"
                    aria-label={`${name} amount`}
                    aria-describedby={wordsId(id)}
                    pad={padOf(row)}
                    onPad={type(id)}
                    onActivate={() => activate(id)}
                    onEnter={() => next(row)}
                  />
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {locked.length > 0 && (
        <section className={styles.group}>
          <h3 className={styles.groupTitle}>archived, so it stays</h3>
          <ul role="list" className={styles.rows}>
            {locked.map(({ to, amount }) => (
              <li key={to} className={styles.row}>
                <span className={styles.emoji} aria-hidden="true">
                  {whole.envelope(to)!.envelope.emoji}
                </span>
                <span className={styles.who}>
                  <span className={styles.name}>{nameOf(to)}</span>
                  <span className={styles.words}>got {budget.format(amount)}</span>
                </span>
                <button type="button" className={controls.chip} aria-label={`bring back ${nameOf(to)}`} aria-disabled={phase !== 'idle'} onClick={() => void bringBack(to)}>
                  {pressed === to && phase === 'saved' ? "it's back ✓" : 'bring back'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </SheetDialog>
  )
}

function Left({ plan, onClear }: { plan: Plan; onClear: () => void }) {
  const { format } = useBudget()
  const over = plan.left < 0
  // Spoken when it crosses zero, not on every key.
  const [wasOver, setWasOver] = useState(over)
  const [said, setSaid] = useState('')
  if (over !== wasOver) {
    setWasOver(over)
    setSaid(over ? "that's more than you have" : 'that fits again')
  }
  return (
    <div className={styles.left} data-over={over}>
      <p className={styles.leftWords}>
        <strong>{format(over ? toCents(-plan.left) : plan.left)}</strong> {over ? 'more than you have' : 'left to stuff'}
      </p>
      {plan.total > 0 && (
        <button type="button" className={styles.clear} aria-label="clear all amounts" onClick={onClear}>
          clear
        </button>
      )}
      <p className={controls.srOnly} role="status">
        {said}
      </p>
    </div>
  )
}

/** One tap for the two amounts people reach for, and the way out of the keypad. */
function Shortcuts({ row, onPick, onDone }: { row: PlanRow; onPick: (cents: Cents) => void; onDone: () => void }) {
  const { format } = useBudget()
  const { amount, most } = row
  const needed = row.view.needed ?? 0
  return (
    <div className={styles.shortcuts}>
      {needed > 0 && needed !== amount && needed < most && (
        <button type="button" className={controls.chip} onClick={() => onPick(toCents(needed))}>
          needs {format(toCents(needed))}
        </button>
      )}
      {most > 0 && most !== amount && (
        <button type="button" className={controls.chip} onClick={() => onPick(most)}>
          the rest, {format(most)}
        </button>
      )}
      <button type="button" className={`${controls.chip} ${styles.done}`} onClick={onDone}>
        done
      </button>
    </div>
  )
}
