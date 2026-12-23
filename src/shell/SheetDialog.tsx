// Open exactly while mounted: the shell decides by rendering it, so React state and the
// dialog's own open state cannot disagree. SheetProvider puts focus back afterwards.
//
// ✕ is always out of every sheet. The arrow goes back: to the sheet underneath, or out of a view
// inside this one. Escape does what the arrow does, or closes where there is none.
import { use, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import controls from './controls.module.css'
import { BackIcon, CloseIcon } from './icons.tsx'
import { slideAway } from './leave.ts'
import { FrameContext, useSheets } from './sheets.ts'
import styles from './SheetDialog.module.css'

type Props = {
  readonly title: string
  /** Takes the heading's place on screen. The heading stays for VoiceOver. */
  readonly switcher?: ReactNode
  /** Back inside this sheet. Comes before the sheet underneath. */
  readonly onBack?: () => void
  /** Names a second view inside this sheet. Going to it starts at the top, with focus on the dialog. */
  readonly view?: string
  readonly children: ReactNode
  /** Pinned under the title: the number that must stay in view. */
  readonly lead?: ReactNode
  /** Pinned at the bottom, above the home bar: the main button or the keypad. Only the body between scrolls. */
  readonly dock?: ReactNode
  /** Focused on open instead of the dialog. Only for a field that opens no phone keyboard. */
  readonly initialFocus?: RefObject<HTMLElement | null>
}

export function SheetDialog({ title, switcher, onBack, view, children, lead, dock, initialFocus }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const { back, close, isOpen } = useSheets()
  const frame = use(FrameContext)
  const [enter] = useState(() => (frame?.seen ? undefined : frame?.nested ? 'forward' : 'rise'))
  const goBack = onBack ?? (frame?.nested ? () => back() : null)

  useLayoutEffect(() => {
    const dialog = ref.current!
    // On a phone on its side the whole sheet scrolls instead of the body.
    const scrollers = [dialog, body.current!]
    const { scroll = 0, focusId } = frame?.recall() ?? {}
    dialog.showModal()
    for (const el of scrollers) el.scrollTop = scroll
    const inside = (id?: string) => (id ? dialog.querySelector<HTMLElement>(`#${CSS.escape(id)}`) : null)
    const remembered = inside(frame?.focusId) ?? inside(focusId)
    if (remembered) {
      remembered.focus({ preventScroll: true })
      remembered.scrollIntoView({ block: 'nearest' })
    } else {
      // showModal focuses the close button, and WebKit then rings it even after a tap.
      ;(initialFocus?.current ?? dialog).focus()
    }
    return () => {
      if (!isOpen()) slideAway(dialog)
      frame?.remember({ scroll: Math.max(...scrollers.map((el) => el.scrollTop)), focusId: document.activeElement?.id || undefined })
      dialog.close()
    }
  }, [initialFocus, frame, isOpen])

  const shown = useRef(view)
  useLayoutEffect(() => {
    if (shown.current === view) return
    shown.current = view
    for (const el of [ref.current!, body.current!]) el.scrollTop = 0
    ref.current!.focus()
  }, [view])

  return (
    <dialog
      ref={ref}
      className={styles.sheet}
      data-enter={enter}
      aria-labelledby={titleId}
      tabIndex={-1}
      onCancel={(e) => {
        e.preventDefault()
        ;(goBack ?? close)()
      }}
    >
      <header className={styles.top}>
        {goBack && (
          <button type="button" className={styles.round} aria-label="back" onClick={goBack}>
            <BackIcon />
          </button>
        )}
        <h2 id={titleId} className={switcher ? controls.srOnly : styles.title}>
          {title}
        </h2>
        {switcher}
        <button type="button" className={styles.round} aria-label="close" onClick={() => close()}>
          <CloseIcon />
        </button>
      </header>
      {lead && <div className={styles.lead}>{lead}</div>}
      <div ref={body} className={styles.body}>
        {children}
      </div>
      {dock && <div className={styles.dock}>{dock}</div>}
    </dialog>
  )
}
