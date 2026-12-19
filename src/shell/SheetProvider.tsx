import { useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { FrameContext, SheetContext, type Frame, type Sheet, type SheetKind, type SheetProps, type SheetRegistry, type Sheets } from './sheets.ts'

function newFrame(nested: boolean): Frame {
  let memory: ReturnType<Frame['recall']> = {}
  return {
    nested,
    recall: () => memory,
    remember: (what) => {
      memory = { ...memory, ...what }
    },
  }
}

function TopSheet({ registry, sheet, back, close }: { registry: SheetRegistry } & SheetProps<SheetKind>) {
  const Current = registry[sheet.kind] as ComponentType<SheetProps<SheetKind>>
  return <Current sheet={sheet} back={back} close={close} />
}

export function SheetProvider({ registry, children }: { registry: SheetRegistry; children: ReactNode }) {
  // `n` is never used twice, so moving from one sheet to the next never reuses a dialog's state.
  const [stack, setStack] = useState<readonly { sheet: Sheet; n: number; frame: Frame }[]>([])
  const top = stack.at(-1)
  // Focus returns to what opened the first sheet, unless the way out names something else.
  const depth = useRef(0)
  const count = useRef(0)
  const opener = useRef<Element | null>(null)
  const focusAfterClose = useRef<string | null>(null)

  const sheets = useMemo<Sheets>(
    () => ({
      open: (sheet) => {
        if (depth.current === 0) opener.current = document.activeElement
        const added = { sheet, n: ++count.current, frame: newFrame(depth.current > 0) }
        depth.current++
        setStack((current) => [...current, added])
      },
      back: (focusId) => {
        if (depth.current > 0) depth.current--
        focusAfterClose.current = focusId ?? null
        setStack((current) => {
          const under = current.at(-2)
          return under ? [...current.slice(0, -2), { ...under, frame: { ...under.frame, focusId } }] : []
        })
      },
      close: (focusId) => {
        depth.current = 0
        focusAfterClose.current = focusId ?? null
        setStack([])
      },
    }),
    [],
  )

  const isOpen = top !== undefined
  useLayoutEffect(() => {
    if (isOpen) return
    const focusId = focusAfterClose.current
    const target = opener.current
    focusAfterClose.current = null
    opener.current = null
    if (!focusId) {
      if (target instanceof HTMLElement && target.isConnected) target.focus({ preventScroll: true })
      return
    }
    // A new tile renders only once the store's change reaches the page, which can be after the
    // sheet is gone: wait briefly for it, unless focus has gone somewhere on purpose meanwhile.
    // The opener doesn't count: closing a dialog puts focus back there by itself.
    const tryFocus = () => {
      const el = document.getElementById(focusId)
      const at = document.activeElement
      const free = at === document.body || at === null || at === target
      if (!free) return true
      el?.focus({ preventScroll: true })
      if (el === null || document.activeElement !== el) return false
      el.scrollIntoView({ block: 'nearest' })
      return true
    }
    if (tryFocus()) return
    const watch = new MutationObserver(() => tryFocus() && stop())
    // WebKit ignores focus() on an element added by the same commit that took the dialog away.
    const frame = requestAnimationFrame(() => tryFocus() && stop())
    const timer = setTimeout(() => stop(), 2000)
    const stop = () => {
      watch.disconnect()
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
    watch.observe(document.body, { childList: true, subtree: true })
    return stop
  }, [isOpen])

  return (
    <SheetContext value={sheets}>
      {children}
      {top && (
        <FrameContext key={top.n} value={top.frame}>
          <TopSheet registry={registry} sheet={top.sheet} {...sheets} />
        </FrameContext>
      )}
    </SheetContext>
  )
}
