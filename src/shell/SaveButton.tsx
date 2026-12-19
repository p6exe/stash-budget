import type { ComponentProps } from 'react'
import type { SavePhase } from '../budget/useSave.ts'
import styles from './controls.module.css'

type Props = Omit<ComponentProps<'button'>, 'className' | 'disabled'> & {
  readonly phase: SavePhase
  /** Shown with a check once it is saved. */
  readonly done: string
  /** Not ready to save. It stays focusable, so the reason can be read. */
  readonly blocked?: boolean
}

export function SaveButton({ phase, done, blocked = false, children, ...button }: Props) {
  return (
    <button {...button} className={styles.primary} data-phase={phase} aria-disabled={blocked || phase !== 'idle'}>
      {phase === 'saved' ? `${done} ✓` : children}
    </button>
  )
}
