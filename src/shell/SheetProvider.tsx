import { useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { SheetContext, type Sheet, type SheetKind, type SheetProps, type SheetRegistry, type Sheets } from './sheets.ts'

export function SheetProvider({ registry, children }: { registry: SheetRegistry; children: ReactNode }) {
  // `n` remounts the dialog on every open, so moving from one sheet to the next never reuses state.
  const [open, setOpen] = useState<{ sheet: Sheet; n: number } | null>(null)
  // Focus returns to what opened the first sheet, even after one sheet hands off to another
  // (envelope → edit → envelope), unless close names something else.
  const isOpen = useRef(false)
  const opener = useRef<Element | null>(null)
  const focusAfterClose = useRef<string | null>(null)

  const sheets = useMemo<Sheets>(
    () => ({
      open: (sheet) => {
        if (!isOpen.current) opener.current = document.activeElement
        isOpen.current = true
        setOpen((current) => ({ sheet, n: (current?.n ?? 0) + 1 }))
      },
      close: (focusId) => {
        isOpen.current = false
        focusAfterClose.current = focusId ?? null
        setOpen(null)
      },
    }),
    [],
  )

  useLayoutEffect(() => {
    if (open) return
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
      return el !== null && document.activeElement === el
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
  }, [open])

  const Current = open && (registry[open.sheet.kind] as ComponentType<SheetProps<SheetKind>>)
  return (
    <SheetContext value={sheets}>
      {children}
      {open && Current && <Current key={open.n} sheet={open.sheet} close={sheets.close} />}
    </SheetContext>
  )
}
