import type { CSSProperties } from 'react'
import type { EnvelopeView } from '../budget/derive.ts'
import type { EnvelopeKind } from '../budget/model.ts'
import { useBudget } from '../budget/useBudget.ts'
import { CheckIcon } from '../shell/icons.tsx'
import { useSheets } from '../shell/sheets.ts'
import { blankSeed, KIND_COPY, tileId, type EnvelopeSeed } from './kinds.ts'
import { present, type Presentation } from './present.ts'
import styles from './Envelopes.module.css'

/** A button named with everything it shows, so VoiceOver reads the status as well as the amount. */
export function EnvelopeTile({ view }: { view: EnvelopeView }) {
  const budget = useBudget()
  const { open } = useSheets()
  const p = present(view, budget)
  const { id, emoji, name } = view.envelope
  return (
    <button
      type="button"
      id={tileId(id)}
      className={styles.tile}
      data-kind={view.kind}
      data-tone={p.tone}
      aria-label={p.label}
      aria-haspopup="dialog"
      onClick={() => open({ kind: 'envelope', id })}
    >
      <span className={styles.emoji} aria-hidden="true">
        {emoji}
      </span>
      <span className={styles.name}>{name}</span>
      {view.kind === 'savings' ? (
        <>
          <Amount p={p} />
          <span className={styles.detail}>
            {p.corner && (
              <>
                <span className={`${styles.phrase} ${styles.corner}`}>
                  {p.done && <CheckIcon />}
                  {p.corner}
                </span>{' '}
                ·{' '}
              </>
            )}
            {p.detail?.split(' · ').map((part, i) => (
              <span key={i} className={styles.phrase}>
                {i > 0 && ' · '}
                {part}
              </span>
            ))}
          </span>
        </>
      ) : (
        // Wraps the amount under the corner words when both don't fit on one line.
        <span className={styles.foot}>
          {p.corner && (
            <span className={styles.corner}>
              {p.done && <CheckIcon />}
              {p.corner}
            </span>
          )}
          <Amount p={p} />
        </span>
      )}
      <Bar value={p.bar} />
    </button>
  )
}

function Amount({ p }: { p: Presentation }) {
  return (
    <span className={styles.amount}>
      {p.amount}
      {p.amountNote && <span className={styles.note}> {p.amountNote}</span>}
    </span>
  )
}

/** Decorative: the words already carry the status. */
export function Bar({ value }: { value: number }) {
  return <span className={styles.bar} aria-hidden="true" style={{ '--fill': value } as CSSProperties} />
}

/** A dashed starter in an empty group: opens the form filled in, saves nothing by itself. */
export function GhostTile({ seed }: { seed: EnvelopeSeed }) {
  const { open } = useSheets()
  return (
    <button
      type="button"
      className={styles.ghost}
      data-kind={seed.kind}
      aria-label={`add ${seed.name}`}
      aria-haspopup="dialog"
      onClick={() => open({ kind: 'envelope-form', start: { mode: 'create', seed } })}
    >
      <span className={styles.plus} aria-hidden="true">
        +
      </span>
      <span className={styles.ghostName}>
        <span aria-hidden="true">{seed.emoji}</span> {seed.name}
      </span>
    </button>
  )
}

/** The last cell of every group. */
export function AddTile({ kind }: { kind: EnvelopeKind }) {
  const { open } = useSheets()
  const copy = KIND_COPY[kind]
  return (
    <button
      type="button"
      className={styles.add}
      data-kind={kind}
      aria-haspopup="dialog"
      onClick={() => open({ kind: 'envelope-form', start: { mode: 'create', seed: blankSeed(kind) } })}
    >
      <span className={styles.addTitle}>
        <span className={styles.plus} aria-hidden="true">
          +
        </span>{' '}
        {copy.add}
      </span>
    </button>
  )
}
