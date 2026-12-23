// Safari's three steps to the Home Screen, each with what to look for. Home's card and settings → about.
import controls from '../shell/controls.module.css'
import { AddSquareIcon, ShareIcon } from '../shell/icons.tsx'
import { INSTALL_STEPS } from './words.ts'
import styles from './Install.module.css'

const AppIcon = () => <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" />
const GLYPHS = [ShareIcon, AddSquareIcon, AppIcon]

export function InstallSteps() {
  return (
    <ol className={styles.steps}>
      {INSTALL_STEPS.map(({ words, hint }, i) => {
        const Glyph = GLYPHS[i]
        return (
          <li key={words} className={styles.step}>
            <span className={styles.glyph}>
              <Glyph />
            </span>
            <span>
              {words}
              {hint && <span className={`${controls.hint} ${styles.stepHint}`}>{hint}</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
