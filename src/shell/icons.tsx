import type { ReactNode } from 'react'

function Icon({ size = 22, children }: { size?: number; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

export const EnvelopeIcon = () => (
  <Icon>
    <rect x="3" y="5.5" width="18" height="13" rx="3" />
    <path d="m4 7.5 8 5.5 8-5.5" />
  </Icon>
)

export const OverviewIcon = () => (
  <Icon>
    <path d="M6 20v-6M12 20V5M18 20v-9" />
  </Icon>
)

export const PlusIcon = () => (
  <Icon size={28}>
    <path d="M12 5v14M5 12h14" strokeWidth={2.8} />
  </Icon>
)

export const MoreIcon = () => (
  <Icon>
    <circle cx="5" cy="12" r="1.3" fill="currentColor" />
    <circle cx="12" cy="12" r="1.3" fill="currentColor" />
    <circle cx="19" cy="12" r="1.3" fill="currentColor" />
  </Icon>
)

export const CheckIcon = () => (
  <Icon size={14}>
    <path d="m5 12.5 4.5 4.5L19 7.5" strokeWidth={3} />
  </Icon>
)

export const ArrowUpIcon = () => (
  <Icon>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </Icon>
)

export const ArrowDownIcon = () => (
  <Icon>
    <path d="M12 5v14M6 13l6 6 6-6" />
  </Icon>
)

export const BackspaceIcon = () => (
  <Icon size={24}>
    <path d="M9 5.5h9.5a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9L3 12z" />
    <path d="m11.5 9.5 5 5M16.5 9.5l-5 5" />
  </Icon>
)

export const CalendarIcon = () => (
  <Icon size={18}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
    <path d="M3.5 10h17M8 2.8v4M16 2.8v4" />
  </Icon>
)

export const BackIcon = () => (
  <Icon>
    <path d="M14.5 5.5 8 12l6.5 6.5" />
  </Icon>
)

export const ForwardIcon = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M9.5 5.5 16 12l-6.5 6.5" />
  </Icon>
)

export const ChevronDownIcon = () => (
  <Icon size={18}>
    <path d="M5.5 9.5 12 16l6.5-6.5" />
  </Icon>
)

export const MoneyInIcon = () => (
  <Icon size={18}>
    <path d="M18 6 6 18M6 8.5V18h9.5" />
  </Icon>
)

export const MoneyOutIcon = () => (
  <Icon size={18}>
    <path d="M6 18 18 6M8.5 6H18v9.5" />
  </Icon>
)

export const CloseIcon = () => (
  <Icon>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
)

/** iOS Safari's share button: a box with an arrow out of its top. */
export const ShareIcon = () => (
  <Icon>
    <path d="M12 3.5v11M8 7l4-4 4 4" />
    <path d="M8.5 10H7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1.5" />
  </Icon>
)

/** "Add to Home Screen" in the share sheet: a plus in a rounded square. */
export const AddSquareIcon = () => (
  <Icon>
    <rect x="4" y="4" width="16" height="16" rx="4" />
    <path d="M12 8.5v7M8.5 12h7" />
  </Icon>
)
