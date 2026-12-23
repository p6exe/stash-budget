// The version, where the data lives, how to install, sharing the app's address, and the source.
import { useState } from 'react'
import { InstallSteps } from '../install/InstallSteps.tsx'
import { shareAddress, shareStash } from '../install/share.ts'
import { INSTALL_TITLE, OWN_DATA_ABOUT, PRIVACY, SHARE_FAILED, SHARED_WORDS, SOURCE_URL, versionWords } from '../install/words.ts'
import controls from '../shell/controls.module.css'
import { VERSION } from '../version.ts'
import styles from './Settings.module.css'

function ShareButton() {
  const [said, setSaid] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const share = async () => {
    setSaid(null)
    setFailure(null)
    try {
      setSaid(SHARED_WORDS[await shareStash(shareAddress(import.meta.env.BASE_URL, location.href))])
    } catch {
      setFailure(SHARE_FAILED)
    }
  }
  return (
    <>
      <button type="button" className={controls.secondary} onClick={() => void share()}>
        share stash
      </button>
      <p className={controls.hint} role="status">
        {said}
      </p>
      {failure && (
        <p className={controls.failure} role="alert">
          {failure}
        </p>
      )}
    </>
  )
}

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
        <ShareButton />
      </div>
      <div className={styles.field}>
        <a className={`${styles.setting} ${styles.link}`} href={SOURCE_URL} target="_blank" rel="noreferrer">
          the source on github
        </a>
      </div>
    </div>
  )
}
