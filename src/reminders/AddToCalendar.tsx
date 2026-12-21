// "add to calendar" for a reminder or a bill: the phone's Calendar does the real alerts.
import { useId, useState } from 'react'
import controls from '../shell/controls.module.css'
import { canOpenDirectly, openCalendar, shareCalendar, type Delivered } from './deliver.ts'
import { icsText, type CalendarEvent } from './ics.ts'
import { CALENDAR_COPY, SHARE_HINT } from './words.ts'
import styles from './Reminders.module.css'

type Path = 'share' | 'open'

/** Which path is the button and which the quiet link under it. Swap them once a real iPhone says which works. */
const PATHS: readonly [main: Path, quiet: Path] = ['share', 'open']

const DELIVER: { readonly [P in Path]: (text: string, file: { name: string; slug: string }) => Promise<Delivered> } = {
  share: (text, { name }) => shareCalendar(text, name),
  open: (text, { slug }) => openCalendar(text, slug),
}
const LINK_WORDS: { readonly [P in Path]: string } = { share: 'share it instead', open: 'open it directly instead' }
const HINTS: { readonly [P in Path]: string | null } = { share: SHARE_HINT, open: null }

const DELIVERED_WORDS: { readonly [D in Delivered]: string | null } = {
  shared: null,
  cancelled: null,
  downloaded: 'downloaded. open the file to add it to your calendar.',
  opened: null,
}

type Props = {
  readonly event: CalendarEvent
  /** The url's name for the file: a random id. */
  readonly slug: string
  /** The file's own name, readable in Files. */
  readonly name: string
  readonly id?: string
}

export function AddToCalendar({ event, slug, name, id }: Props) {
  const [said, setSaid] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const hintId = useId()
  const [main, quiet] = PATHS
  const paths = quiet === 'open' && !canOpenDirectly() ? [main] : PATHS
  const go = async (path: Path) => {
    setSaid(null)
    setFailure(null)
    try {
      setSaid(DELIVERED_WORDS[await DELIVER[path](icsText(event, new Date()), { name, slug })])
    } catch {
      setFailure("that didn't reach your calendar. try again.")
    }
  }
  const hint = HINTS[main]
  return (
    <div className={styles.calendar}>
      <button type="button" id={id} className={controls.secondary} aria-describedby={hint ? hintId : undefined} onClick={() => void go(main)}>
        add to calendar
      </button>
      {hint && (
        <p id={hintId} className={controls.hint}>
          {hint}
        </p>
      )}
      {paths.length > 1 && (
        <button type="button" className={styles.quiet} onClick={() => void go(quiet)}>
          {LINK_WORDS[quiet]}
        </button>
      )}
      <p className={controls.hint}>{CALENDAR_COPY}</p>
      <p className={controls.hint} role="status">
        {said}
      </p>
      {failure && (
        <p className={controls.failure} role="alert">
          {failure}
        </p>
      )}
    </div>
  )
}
