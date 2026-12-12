import type { ComponentType } from 'react'
import { EnvelopesScreen } from './screens/EnvelopesScreen.tsx'
import { OverviewScreen } from './screens/OverviewScreen.tsx'
import { MoreIcon } from './shell/icons.tsx'
import { TabBar } from './shell/TabBar.tsx'
import { useTab, type Tab } from './shell/tabs.ts'
import styles from './App.module.css'

const SCREENS: Record<Tab, ComponentType> = { envelopes: EnvelopesScreen, overview: OverviewScreen }

export default function App() {
  const tab = useTab()
  const Screen = SCREENS[tab]

  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.logo}>stash</h1>
        <button type="button" className={styles.round} aria-label="settings" aria-haspopup="dialog">
          <MoreIcon />
        </button>
      </header>
      <main className={styles.main} aria-label={tab}>
        <Screen />
      </main>
      <TabBar active={tab} onAdd={() => {}} />
    </>
  )
}
