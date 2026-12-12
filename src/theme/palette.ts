// The only place a theme color is written down. vite.config.ts imports this file at build
// time, so it must stay free of DOM globals and imports.

export const TOKENS = [
  'accent', //     the + button, the logo, active-tab icon, focus ring
  'accentSoft', // tinted fills: the active tab pill
  'onAccent', //   glyphs drawn on accent
  'bg', //         page background and the status bar (theme-color)
  'surface', //    cards, the tab bar, round header buttons
  'text',
  'muted', //      secondary text, inactive tab labels
  'line', //       hairlines
  'shadow', //     shadow color, with alpha
  'warn', //       "low": a bar fill and its word
  'danger', //     "overspent" and "overdue": words and red amounts
] as const

export type Token = (typeof TOKENS)[number]
export type Hex = `#${string}`
export type Tokens = Readonly<Record<Token, Hex>>
export type Scheme = 'light' | 'dark'
export type Palette = Readonly<Record<Scheme, Tokens>>

// onAccent is white or ink (#1d1a19), whichever contrasts more with accent.
// Rose light muted is darker than PLAN's #8a807c, which fails 4.5:1 on cream.
export const PRESETS = {
  rose: {
    light: {
      accent: '#d6457a',
      accentSoft: '#f9dde6',
      onAccent: '#ffffff',
      bg: '#f8f5f2',
      surface: '#ffffff',
      text: '#1d1a19',
      muted: '#766c68',
      line: '#ebe4df',
      shadow: '#1d1a1924',
      warn: '#8f5a00',
      danger: '#b8322a',
    },
    dark: {
      accent: '#e0628f',
      accentSoft: '#3d2230',
      onAccent: '#1d1a19',
      bg: '#151110',
      surface: '#211c1a',
      text: '#f3eeec',
      muted: '#8f8581',
      line: '#2e2725',
      shadow: '#00000066',
      warn: '#e3a33b',
      danger: '#ff7b6b',
    },
  },
  grape: {
    light: {
      accent: '#8e44c4',
      accentSoft: '#eedff7',
      onAccent: '#ffffff',
      bg: '#f6f3f8',
      surface: '#ffffff',
      text: '#1b1820',
      muted: '#6f6878',
      line: '#e6e0ec',
      shadow: '#1b182024',
      warn: '#8f5a00',
      danger: '#b8322a',
    },
    dark: {
      accent: '#b066d9',
      accentSoft: '#3a2546',
      onAccent: '#1d1a19',
      bg: '#151110',
      surface: '#211c1a',
      text: '#f3eeec',
      muted: '#8f8581',
      line: '#2e2725',
      shadow: '#00000066',
      warn: '#e3a33b',
      danger: '#ff7b6b',
    },
  },
} as const satisfies Record<string, Palette>

export type PresetId = keyof typeof PRESETS

export type ThemeChoice = Readonly<Record<Scheme, PresetId>>

export const DEFAULT_THEME: ThemeChoice = { light: 'rose', dark: 'grape' }

export function tokensFor(choice: ThemeChoice, scheme: Scheme): Tokens {
  return PRESETS[choice[scheme]][scheme]
}

/** `accentSoft` -> `--accent-soft` */
export function cssVar(token: Token): `--${string}` {
  return `--${token.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`
}

/**
 * The stylesheet that declares every token. The browser picks the block from the phone's
 * appearance, so following a live light/dark switch needs no script.
 */
export function themeCss(choice: ThemeChoice): string {
  const block = (scheme: Scheme) => {
    const tokens = tokensFor(choice, scheme)
    return `:root{color-scheme:${scheme};${TOKENS.map((t) => `${cssVar(t)}:${tokens[t]}`).join(';')}}`
  }
  return `${block('light')}@media (prefers-color-scheme: dark){${block('dark')}}`
}

/** WCAG 2 contrast ratio of two colors, from 1 to 21. Alpha is ignored. */
export function contrast(a: Hex, b: Hex): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function luminance(hex: Hex): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
