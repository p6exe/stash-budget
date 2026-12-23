import { useState, type ComponentType } from 'react'
import { BudgetGate } from './budget/BudgetGate.tsx'
import { useBudget } from './budget/useBudget.ts'
import { useAppBadge } from './reminders/badge.ts'
import { Celebration } from './celebrate/Celebration.tsx'
import type { LocalDate } from './budget/dates.ts'
import { EntrySheet } from './entry/EntrySheet.tsx'
import { EnvelopeFormSheet } from './envelopes/EnvelopeFormSheet.tsx'
import { ArrangeSheet } from './envelopes/ArrangeSheet.tsx'
import { EnvelopeSheet } from './envelopes/EnvelopeSheet.tsx'
import { EnvelopesScreen } from './envelopes/EnvelopesScreen.tsx'
import { EmptyState } from './screens/EmptyState.tsx'
import { OverviewScreen, type OverviewProps } from './screens/OverviewScreen.tsx'
import { DeleteSheet } from './backup/DeleteSheet.tsx'
import { RestoreSheet } from './backup/RestoreSheet.tsx'
import { ReminderFormSheet } from './reminders/ReminderFormSheet.tsx'
import { RemindersSheet } from './reminders/RemindersSheet.tsx'
import { SettingsSheet } from './settings/SettingsSheet.tsx'
import { SetupSheet } from './setup/SetupSheet.tsx'
import { MoreIcon } from './shell/icons.tsx'
import { SheetProvider } from './shell/SheetProvider.tsx'
import { useSheets, type SheetRegistry } from './shell/sheets.ts'
import { ReadySheet } from './stuffing/ReadySheet.tsx'
import { StuffSheet } from './stuffing/StuffSheet.tsx'
import { TabBar } from './shell/TabBar.tsx'
import { useTab, type Tab } from './shell/tabs.ts'
import styles from './App.module.css'

const SCREENS: Record<Tab, ComponentType<OverviewProps>> = { envelopes: EnvelopesScreen, overview: OverviewScreen }

const SHEETS: SheetRegistry = {
  entry: EntrySheet,
  stuff: StuffSheet,
  ready: ReadySheet,
  settings: SettingsSheet,
  envelope: EnvelopeSheet,
  'envelope-form': EnvelopeFormSheet,
  arrange: ArrangeSheet,
  reminders: RemindersSheet,
  'reminder-form': ReminderFormSheet,
  restore: RestoreSheet,
  setup: SetupSheet,
  'delete-everything': DeleteSheet,
}

export default function App() {
  // The whole shell waits for the first read, so it paints in one piece instead of the
  // screen popping in a frame after the header.
  return (
    <BudgetGate failed={<StorageFailed />}>
      <Celebration>
        <SheetProvider registry={SHEETS}>
          <Shell />
        </SheetProvider>
      </Celebration>
    </BudgetGate>
  )
}

function Shell() {
  const budget = useBudget()
  useAppBadge(budget.needsYou.length, budget)
  const tab = useTab()
  const { open } = useSheets()
  // Here because it is also the day + starts on.
  const [day, setDay] = useState<LocalDate | null>(null)
  const Screen = SCREENS[tab]
  // The first screen of a launch is just there. After that, changing tab fades the next one in.
  const [first, setFirst] = useState<Tab | null>(tab)
  if (first !== null && tab !== first) setFirst(null)
  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.logo}>stash</h1>
        <button type="button" className={styles.round} aria-label="settings" aria-haspopup="dialog" onClick={() => open({ kind: 'settings' })}>
          <MoreIcon />
        </button>
      </header>
      <main className={styles.main} aria-label={tab}>
        <div key={tab} className={first === null ? styles.fade : undefined}>
          <Screen day={day} onDay={setDay} />
        </div>
      </main>
      <TabBar active={tab} onAdd={() => (day ? open({ kind: 'entry', start: { mode: 'new', date: day } }, 'day') : open({ kind: 'entry', start: { mode: 'new' } }))} />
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
