// Safari's three steps to the Home Screen, each with what to look for. Home's card and settings → about.
import { AddSquareIcon, ShareIcon } from '../shell/icons.tsx'
import { INSTALL_STEPS } from './words.ts'
import styles from './Install.module.css'

export function InstallSteps() {
  const [share, add, open] = INSTALL_STEPS
  return (
    <ol className={styles.steps}>
      <li className={styles.step}>
        <span className={styles.glyph}>
          <ShareIcon />
        </span>
        {share}
      </li>
      <li className={styles.step}>
        <span className={styles.glyph}>
          <AddSquareIcon />
        </span>
        {add}
      </li>
      <li className={styles.step}>
        <span className={styles.glyph}>
          <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" />
        </span>
        {open}
      </li>
    </ol>
  )
}
