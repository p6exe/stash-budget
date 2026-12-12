// Links in a nav rather than a tablist: a tablist may only own tabs, and the + sits between them.
import type { ComponentType, MouseEvent } from 'react'
import { EnvelopeIcon, OverviewIcon, PlusIcon } from './icons.tsx'
import { selectTab, tabHref, type Tab } from './tabs.ts'
import styles from './TabBar.module.css'

const ICONS: Record<Tab, ComponentType> = { envelopes: EnvelopeIcon, overview: OverviewIcon }

export function TabBar({ active, onAdd }: { active: Tab; onAdd: () => void }) {
  const link = (tab: Tab) => {
    const Icon = ICONS[tab]
    return (
      <a
        className={styles.tab}
        href={tabHref(tab)}
        aria-current={tab === active ? 'page' : undefined}
        onClick={(e: MouseEvent) => {
          e.preventDefault()
          selectTab(tab)
        }}
      >
        <Icon />
        <span>{tab}</span>
      </a>
    )
  }

  return (
    <nav className={styles.bar} aria-label="main">
      {link('envelopes')}
      <button type="button" className={styles.add} aria-label="add" aria-haspopup="dialog" onClick={onAdd}>
        <PlusIcon />
      </button>
      {link('overview')}
    </nav>
  )
}
