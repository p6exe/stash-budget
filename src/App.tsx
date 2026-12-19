import type { ComponentType } from 'react'
import { BudgetGate } from './budget/BudgetGate.tsx'
import { EntrySheet } from './entry/EntrySheet.tsx'
import { EnvelopeFormSheet } from './envelopes/EnvelopeFormSheet.tsx'
import { ArrangeSheet } from './envelopes/ArrangeSheet.tsx'
import { EnvelopeSheet } from './envelopes/EnvelopeSheet.tsx'
import { EnvelopesScreen } from './envelopes/EnvelopesScreen.tsx'
import { EmptyState } from './screens/EmptyState.tsx'
import { OverviewScreen } from './screens/OverviewScreen.tsx'
import { MoreIcon } from './shell/icons.tsx'
import { SheetDialog } from './shell/SheetDialog.tsx'
import { SheetProvider } from './shell/SheetProvider.tsx'
import { useSheets, type SheetRegistry } from './shell/sheets.ts'
import { ReadySheet } from './stuffing/ReadySheet.tsx'
import { StuffSheet } from './stuffing/StuffSheet.tsx'
import { TabBar } from './shell/TabBar.tsx'
import { useTab, type Tab } from './shell/tabs.ts'
import styles from './App.module.css'

const SCREENS: Record<Tab, ComponentType> = { envelopes: EnvelopesScreen, overview: OverviewScreen }

const placeholder = (title: string, art: string, body: string) =>
  function Placeholder() {
    return (
      <SheetDialog title={title}>
        <EmptyState art={art} body={body} />
      </SheetDialog>
    )
  }

const SHEETS: SheetRegistry = {
  entry: EntrySheet,
  stuff: StuffSheet,
  ready: ReadySheet,
  settings: placeholder('settings', '⚙️', "for now stash follows your phone's light or dark setting. palettes, currency and backups come later."),
  envelope: EnvelopeSheet,
  'envelope-form': EnvelopeFormSheet,
  arrange: ArrangeSheet,
}

export default function App() {
  // The whole shell waits for the first read, so it paints in one piece instead of the
  // screen popping in a frame after the header.
  return (
    <BudgetGate failed={<StorageFailed />}>
      <SheetProvider registry={SHEETS}>
        <Shell />
      </SheetProvider>
    </BudgetGate>
  )
}

function Shell() {
  const tab = useTab()
  const { open } = useSheets()
  const Screen = SCREENS[tab]
  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.logo}>stash</h1>
        <button type="button" className={styles.round} aria-label="settings" aria-haspopup="dialog" onClick={() => open({ kind: 'settings' })}>
          <MoreIcon />
        </button>
      </header>
      <main className={styles.main} aria-label={tab}>
        <Screen />
      </main>
      <TabBar active={tab} onAdd={() => open({ kind: 'entry', start: { mode: 'new' } })} />
    </>
  )
}

function StorageFailed() {
  return (
    <main className={styles.main}>
      <EmptyState art="⚠️" title="couldn't open your data" body="stash can't reach the storage on this device right now. close any other stash tabs, then open it again." />
    </main>
  )
}
