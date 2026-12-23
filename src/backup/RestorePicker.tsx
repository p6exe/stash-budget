// "restore from a backup": the phone's file picker, then the sheet that says what the file holds, or
// why it can't be restored. In settings → data and in first-time setup.
import { useState } from 'react'
import { parseBackup } from '../budget/backup.ts'
import { useBudget } from '../budget/useBudget.ts'
import controls from '../shell/controls.module.css'
import { useSheets } from '../shell/sheets.ts'
import { problemWords } from './words.ts'

/** `className` draws the label, which is the whole target. `onOpen` runs just before the restore sheet covers this one. */
export function RestorePicker({ className, onOpen }: { className: string; onOpen?: () => void }) {
  const { today } = useBudget()
  const { open } = useSheets()
  const [problem, setProblem] = useState<string | null>(null)

  const choose = async (input: HTMLInputElement) => {
    const chosen = input.files?.[0]
    // So choosing the same file again is a change too.
    input.value = ''
    if (!chosen) return
    setProblem(null)
    const reading = parseBackup(await chosen.text(), today)
    if (!reading.ok) return setProblem(problemWords(reading.problem))
    onOpen?.()
    open({ kind: 'restore', file: reading.file })
  }

  return (
    <>
      <label className={className}>
        restore from a backup
        <input type="file" accept=".json,application/json" className={controls.srOnly} onChange={(e) => void choose(e.currentTarget)} />
      </label>
      {problem && (
        <p className={controls.failure} role="alert">
          {problem}
        </p>
      )}
    </>
  )
}
