import { useState, type ComponentType } from 'react'
import { BudgetGate } from './budget/BudgetGate.tsx'
import { EmptyState } from './screens/EmptyState.tsx'
import { EnvelopesScreen } from './screens/EnvelopesScreen.tsx'
import { OverviewScreen } from './screens/OverviewScreen.tsx'
import { MoreIcon } from './shell/icons.tsx'
import { SheetDialog } from './shell/SheetDialog.tsx'
import { TabBar } from './shell/TabBar.tsx'
import { useTab, type Tab } from './shell/tabs.ts'
import styles from './App.module.css'

const SCREENS: Record<Tab, ComponentType> = { envelopes: EnvelopesScreen, overview: OverviewScreen }

/** One nullable value, so two sheets can never be open at once. */
type Sheet = 'add' | 'settings'

const SHEETS: Record<Sheet, { art: string; body: string }> = {
  add: { art: '➕', body: 'logging an expense, moving money and adding income are coming soon.' },
  settings: { art: '⚙️', body: "for now stash follows your phone's light or dark setting. palettes, currency and backups come later." },
}

export default function App() {
  const tab = useTab()
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const Screen = SCREENS[tab]

  // The whole shell waits for the first read, so it paints in one piece instead of the
  // screen popping in a frame after the header.
  return (
    <BudgetGate failed={<StorageFailed />}>
      <header className={styles.header}>
        <h1 className={styles.logo}>stash</h1>
        <button
          type="button"
          className={styles.round}
          aria-label="settings"
          aria-haspopup="dialog"
          onClick={() => setSheet('settings')}
        >
          <MoreIcon />
        </button>
      </header>
      <main className={styles.main} aria-label={tab}>
        <Screen />
      </main>
      <TabBar active={tab} onAdd={() => setSheet('add')} />
      {sheet && (
        <SheetDialog title={sheet} onClose={() => setSheet(null)}>
          <EmptyState {...SHEETS[sheet]} />
        </SheetDialog>
      )}
    </BudgetGate>
  )
}

function StorageFailed() {
  return (
    <main className={styles.main}>
      <EmptyState art="⚠️" title="couldn't open your data" body="stash can't reach the storage on this device right now. close any other stash tabs, then open it again." />
    </main>
  )
}
