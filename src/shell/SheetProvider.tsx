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
    const target = focusAfterClose.current ? document.getElementById(focusAfterClose.current) : opener.current
    focusAfterClose.current = null
    opener.current = null
    if (target instanceof HTMLElement && target.isConnected) target.focus({ preventScroll: true })
  }, [open])

  const Current = open && (registry[open.sheet.kind] as ComponentType<SheetProps<SheetKind>>)
  return (
    <SheetContext value={sheets}>
      {children}
      {open && Current && <Current key={open.n} sheet={open.sheet} close={sheets.close} />}
    </SheetContext>
  )
}
