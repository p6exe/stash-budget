import { useId, type ReactNode } from 'react'
import type { Weekday } from '../budget/dates.ts'
import { CURRENCIES, type Currency } from '../budget/money.ts'
import { store } from '../budget/store.ts'
import { useBudget } from '../budget/useBudget.ts'
import controls from '../shell/controls.module.css'
import { SheetDialog } from '../shell/SheetDialog.tsx'
import { useSheets } from '../shell/sheets.ts'
import { AppearanceSettings, Segments } from './AppearanceSettings.tsx'
import { AboutSettings } from './AboutSettings.tsx'
import { DataSettings } from './DataSettings.tsx'
import { ReminderSettings } from './ReminderSettings.tsx'
import { readRollover } from './rollover.ts'
import styles from './Settings.module.css'
import { useSettingSave } from './useSettingSave.ts'
import { CURRENCY_HINT, currencyName, weekdayName } from './words.ts'

const ARRANGE_FROM_SETTINGS_ID = 'settings-arrange'
const WEEK_STARTS: readonly Weekday[] = [0, 1]

export function SettingsSheet() {
  const { open } = useSheets()
  return (
    <SheetDialog title="settings">
      <Section title="appearance">
        <AppearanceSettings />
      </Section>
      <Section title="budget">
        <div className={styles.card}>
          <CurrencySetting />
          <WeekStartSetting />
          <RolloverSwitch />
        </div>
      </Section>
      <Section title="reminders">
        <ReminderSettings />
      </Section>
      <Section title="envelopes">
        <button type="button" id={ARRANGE_FROM_SETTINGS_ID} className={styles.row} aria-haspopup="dialog" onClick={() => open({ kind: 'arrange' })}>
          arrange envelopes
        </button>
      </Section>
      <Section title="data">
        <DataSettings />
      </Section>
      <Section title="about">
        <AboutSettings />
      </Section>
    </SheetDialog>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className={styles.section}>
      <h3 id={titleId} className={styles.title}>
        {title}
      </h3>
      {children}
    </section>
  )
}

function Failure({ failure }: { failure: string | null }) {
  return (
    failure && (
      <p className={controls.failure} role="alert">
        {failure}
      </p>
    )
  )
}

function CurrencySetting() {
  const { settings } = useBudget()
  const { shown, failure, change } = useSettingSave(settings.currency, store.setCurrency)
  const hintId = useId()
  return (
    <div className={styles.field}>
      {/* The label holds the select, so the word and the field are one target. */}
      <label className={styles.labelled}>
        <span className={styles.label}>currency</span>
        <select className={controls.input} value={shown} aria-describedby={hintId} onChange={(e) => void change(e.target.value as Currency)}>
          {CURRENCIES.map((currency) => (
            <option key={currency} value={currency}>
              {currencyName(currency)}
            </option>
          ))}
        </select>
      </label>
      <p id={hintId} className={controls.hint}>
        {CURRENCY_HINT}
      </p>
      <Failure failure={failure} />
    </div>
  )
}

function WeekStartSetting() {
  const { settings } = useBudget()
  const { shown, failure, change } = useSettingSave(settings.weekStart, store.setWeekStart)
  return (
    <div className={styles.field}>
      <Segments label="week starts on" name="week-start" options={WEEK_STARTS} value={shown} words={(day) => weekdayName(day)} onChange={(day) => void change(day)} />
      <Failure failure={failure} />
    </div>
  )
}

function RolloverSwitch() {
  const budget = useBudget()
  const { on, words } = readRollover(budget)
  const { shown, failure, change } = useSettingSave(on, (to) => store.setRollover(to, budget.today))
  const wordsId = useId()
  return (
    <div className={styles.field}>
      <label className={styles.setting}>
        <span>carry leftovers into next month</span>
        <input type="checkbox" role="switch" className={styles.switch} checked={shown} aria-describedby={wordsId} onChange={(e) => void change(e.target.checked)} />
      </label>
      <p id={wordsId} className={controls.hint} role="status">
        {words}
      </p>
      <Failure failure={failure} />
    </div>
  )
}
