// The version, where the data lives, how to install, and the source.
import { InstallSteps } from '../install/InstallSteps.tsx'
import { INSTALL_TITLE, OWN_DATA_ABOUT, PRIVACY, SOURCE_URL, versionWords } from '../install/words.ts'
import controls from '../shell/controls.module.css'
import { VERSION } from '../version.ts'
import styles from './Settings.module.css'

export function AboutSettings() {
  return (
    <div className={styles.card}>
      <div className={styles.field}>
        <p className={styles.about}>{PRIVACY}</p>
        <p className={controls.hint}>{versionWords(VERSION)}</p>
      </div>
      <div className={styles.field}>
        <p className={styles.label}>{INSTALL_TITLE}</p>
        <InstallSteps />
        <p className={controls.hint}>{OWN_DATA_ABOUT}</p>
      </div>
      <div className={styles.field}>
        <a className={`${styles.setting} ${styles.link}`} href={SOURCE_URL} target="_blank" rel="noreferrer">
          the source on github
        </a>
      </div>
    </div>
  )
}
