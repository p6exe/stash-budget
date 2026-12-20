// One entry in a list. Tapping it opens what it was made in.
import type { Entry } from '../budget/entries.ts'
import { isEnvelopeId, type Pot } from '../budget/model.ts'
import { useBudget } from '../budget/useBudget.ts'
import { useSheets, type Sheet } from '../shell/sheets.ts'
import { entryRowId, type ListPlace } from './rows.ts'
import { rowWords } from './words.ts'
import styles from './History.module.css'

export function EntryRow({ entry, pot, place }: { entry: Entry; pot?: Pot; place: ListPlace }) {
  const budget = useBudget()
  const { open } = useSheets()
  const { emoji, title, detail, amount, label } = rowWords(entry, budget, pot)
  return (
    <button type="button" id={entryRowId(entry.id, place)} className={styles.row} aria-label={label} aria-haspopup="dialog" onClick={() => open(sheetFor(entry, pot), place)}>
      <span className={styles.emoji} aria-hidden="true">
        {emoji}
      </span>
      <span className={styles.what}>
        <span className={styles.name}>{title}</span>
        {detail && <span className={styles.detail}>{detail}</span>}
      </span>
      <span className={styles.amount}>{amount}</span>
    </button>
  )
}

/** A stuffing opens in the stuff sheet, on the envelope whose list it was tapped in. Anything else opens in the entry form. */
function sheetFor(entry: Entry, pot?: Pot): Sheet {
  if (entry.kind !== 'stuffing') return { kind: 'entry', start: { mode: 'edit', id: entry.id } }
  return { kind: 'stuff', entry: entry.id, at: pot && isEnvelopeId(pot) ? pot : undefined }
}
