// Open exactly while mounted: the shell decides by rendering it, so React state and the
// dialog's own open state cannot disagree. SheetProvider puts focus back afterwards.
import { useId, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { CloseIcon } from './icons.tsx'
import styles from './SheetDialog.module.css'

type Props = {
  readonly title: string
  readonly onClose: () => void
  readonly children: ReactNode
  /** Pinned under the title: the number that must stay in view. */
  readonly lead?: ReactNode
  /** Pinned at the bottom, above the home bar: the main button or the keypad. Only the body between scrolls. */
  readonly dock?: ReactNode
  /** Focused on open instead of the dialog. Only for a field that opens no phone keyboard. */
  readonly initialFocus?: RefObject<HTMLElement | null>
}

export function SheetDialog({ title, onClose, children, lead, dock, initialFocus }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    // showModal focuses the close button, and WebKit then rings it even after a tap.
    ;(initialFocus?.current ?? dialog).focus()
    return () => dialog.close()
  }, [initialFocus])

  return (
    <dialog
      ref={ref}
      className={styles.sheet}
      aria-labelledby={titleId}
      tabIndex={-1}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <header className={styles.top}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <button type="button" className={styles.close} aria-label="close" onClick={onClose}>
          <CloseIcon />
        </button>
      </header>
      {lead && <div className={styles.lead}>{lead}</div>}
      <div className={styles.body}>{children}</div>
      {dock && <div className={styles.dock}>{dock}</div>}
    </dialog>
  )
}
