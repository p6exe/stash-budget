// The only place a theme color is written down, and the rule every palette must meet. vite.config.ts
// imports this file at build time, so it must stay free of DOM globals.
import { contrast, fromHsl, mix, toHsl, type Hex } from './color.ts'

export { contrast, type Hex } from './color.ts'

export const TOKENS = [
  'accent', //     the + button, the logo, active-tab icon, focus ring
  'accentSoft', // tinted fills: the active tab pill, a light tile with money in it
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
export type Tokens = Readonly<Record<Token, Hex>>
export type Scheme = 'light' | 'dark'
export const SCHEMES: readonly Scheme[] = ['light', 'dark']
export type Palette = Readonly<Record<Scheme, Tokens>>

/** What a palette must reach, as [color, ground, ratio]. A unit test holds every preset to it, and a custom accent is moved until it does. */
export const CONTRAST_RULE: readonly (readonly [Token, Token, number])[] = [
  ['text', 'bg', 4.5],
  ['text', 'surface', 4.5],
  ['text', 'accentSoft', 4.5],
  ['muted', 'bg', 4.5],
  ['muted', 'surface', 4.5],
  // Large words on a button that is not ready yet.
  ['muted', 'line', 3],
  // The accent is drawn only as large text, icons and fills.
  ['accent', 'bg', 3],
  ['accent', 'surface', 3],
  ['accent', 'accentSoft', 3],
  // onAccent is only used for large text and glyphs.
  ['onAccent', 'accent', 3],
  // Words on every ground a tile uses, and a bar fill on its track.
  ...(['warn', 'danger'] as const).flatMap((tone) => [
    [tone, 'bg', 4.5] as const,
    [tone, 'surface', 4.5] as const,
    [tone, 'accentSoft', 4.5] as const,
    [tone, 'line', 3] as const,
  ]),
]

/** "accent on surface 2.1" for each part of the rule a palette side misses. */
export function contrastFailures(t: Tokens): string[] {
  return CONTRAST_RULE.filter(([fg, ground, min]) => contrast(t[fg], t[ground]) < min).map(
    ([fg, ground]) => `${fg} on ${ground} ${contrast(t[fg], t[ground]).toFixed(2)}`,
  )
}

const INK: Hex = '#1d1a19'

/** White or ink, whichever contrasts more with accent. */
export function onAccentFor(accent: Hex): Hex {
  return contrast('#ffffff', accent) >= contrast(INK, accent) ? '#ffffff' : INK
}

const WARM_LIGHT = { bg: '#f8f5f2', surface: '#ffffff', text: INK, muted: '#766c68', line: '#ebe4df', shadow: '#1d1a1924', warn: '#8f5a00', danger: '#b8322a' } as const
const WARM_DARK = { bg: '#151110', surface: '#211c1a', text: '#f3eeec', muted: '#8f8581', line: '#2e2725', shadow: '#00000066', warn: '#e3a33b', danger: '#ff7b6b' } as const

// Each side is made by hand; onAccent is always onAccentFor(accent), which a test checks.
// Rose light muted is darker than PLAN's #8a807c, which fails 4.5:1 on cream.
export const PRESETS = {
  rose: {
    light: { ...WARM_LIGHT, accent: '#d6457a', accentSoft: '#f9dde6', onAccent: '#ffffff' },
    dark: { ...WARM_DARK, accent: '#e0628f', accentSoft: '#3d2230', onAccent: INK },
  },
  grape: {
    light: { accent: '#8e44c4', accentSoft: '#eedff7', onAccent: '#ffffff', bg: '#f6f3f8', surface: '#ffffff', text: '#1b1820', muted: '#6f6878', line: '#e6e0ec', shadow: '#1b182024', warn: '#8f5a00', danger: '#b8322a' },
    dark: { ...WARM_DARK, accent: '#b066d9', accentSoft: '#3a2546', onAccent: INK },
  },
  mint: {
    light: { accent: '#16805d', accentSoft: '#d9f1e6', onAccent: '#ffffff', bg: '#f2f7f4', surface: '#ffffff', text: '#16201c', muted: '#5d6c65', line: '#dde8e2', shadow: '#16201c24', warn: '#8f5a00', danger: '#b8322a' },
    dark: { accent: '#4fcf9f', accentSoft: '#183a2d', onAccent: INK, bg: '#0f1412', surface: '#18201c', text: '#edf4f0', muted: '#86948d', line: '#25302b', shadow: '#00000066', warn: '#e3a33b', danger: '#ff7b6b' },
  },
  ocean: {
    light: { accent: '#2364c8', accentSoft: '#dce7f8', onAccent: '#ffffff', bg: '#f3f6fa', surface: '#ffffff', text: '#151a21', muted: '#5f6977', line: '#dfe5ee', shadow: '#151a2124', warn: '#8f5a00', danger: '#b8322a' },
    dark: { accent: '#5ba3ff', accentSoft: '#1a2c45', onAccent: INK, bg: '#0e1218', surface: '#171d26', text: '#edf2f8', muted: '#8892a1', line: '#252d39', shadow: '#00000066', warn: '#e3a33b', danger: '#ff7b6b' },
  },
  sunset: {
    light: { accent: '#c84d1a', accentSoft: '#fbe3d5', onAccent: '#ffffff', bg: '#faf4ef', surface: '#ffffff', text: '#201814', muted: '#75665d', line: '#efe3d9', shadow: '#20181424', warn: '#8a5700', danger: '#b02a3a' },
    dark: { accent: '#ff8a4c', accentSoft: '#45261a', onAccent: INK, bg: '#16110e', surface: '#221a16', text: '#f6eee9', muted: '#968780', line: '#32271f', shadow: '#00000066', warn: '#e8b04a', danger: '#ff7b8a' },
  },
  mono: {
    light: { accent: '#2b2b2b', accentSoft: '#e8e8e8', onAccent: '#ffffff', bg: '#f5f5f4', surface: '#ffffff', text: '#1a1a1a', muted: '#696969', line: '#e4e4e2', shadow: '#1a1a1a24', warn: '#8f5a00', danger: '#b8322a' },
    dark: { accent: '#ededed', accentSoft: '#363636', onAccent: INK, bg: '#111111', surface: '#1c1c1c', text: '#f2f2f2', muted: '#8f8f8f', line: '#2b2b2b', shadow: '#00000066', warn: '#e3a33b', danger: '#ff7b6b' },
  },
} as const satisfies Record<string, Palette>

export type PresetId = keyof typeof PRESETS
export const PRESET_IDS = Object.keys(PRESETS) as PresetId[]

// ---- custom: one accent, every other token made from it ------------------------------------

/** The neutrals a custom accent sits on: rose's, which grape shares in dark. */
const CUSTOM_BASE: Record<Scheme, Omit<Tokens, 'accent' | 'accentSoft' | 'onAccent'>> = { light: WARM_LIGHT, dark: WARM_DARK }

/** How much accent tints the surface for accentSoft, strongest first: the first that keeps the rule wins. */
const SOFT_STEPS = [0.18, 0.15, 0.12, 0.09, 0.06]

/** Lightness moved per try, toward the readable end: darker on light grounds, lighter on dark ones. */
const NUDGE_STEP = 0.005

export type Custom = {
  readonly tokens: Tokens
  /** The accent had to move to keep the contrast rule: `tokens.accent` is what is used instead of the pick. */
  readonly nudged: boolean
}

function sideWith(accent: Hex, scheme: Scheme): Tokens | null {
  const base = CUSTOM_BASE[scheme]
  for (const amount of SOFT_STEPS) {
    const tokens = { ...base, accent, accentSoft: mix(accent, base.surface, amount), onAccent: onAccentFor(accent) }
    if (contrastFailures(tokens).length === 0) return tokens
  }
  return null
}

/**
 * The palette side a picked accent makes, with the accent moved in lightness only, and as little
 * as needed, until the side keeps the contrast rule. Black on light and white on dark always do.
 */
export function customSide(picked: Hex, scheme: Scheme): Custom {
  const exact = sideWith(picked, scheme)
  if (exact) return { tokens: exact, nudged: false }
  const { h, s, l } = toHsl(picked)
  const toward = scheme === 'light' ? -NUDGE_STEP : NUDGE_STEP
  for (let i = 1; ; i++) {
    const lightness = Math.min(1, Math.max(0, l + toward * i))
    const tokens = sideWith(fromHsl({ h, s, l: lightness }), scheme)
    if (tokens) return { tokens, nudged: true }
    if (lightness === 0 || lightness === 1) throw new Error(`no readable accent from ${picked} in ${scheme}`)
  }
}

// ---- the stylesheet ------------------------------------------------------------------------

/** `accentSoft` -> `--accent-soft` */
export function cssVar(token: Token): `--${string}` {
  return `--${token.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`
}

/**
 * What changes with light and dark beyond the palette. Light tints a tile with money in it; dark
 * keeps the surface and lets the bar speak.
 */
const SCHEME_VARS: Record<Scheme, Readonly<Record<`--${string}`, string>>> = {
  light: { '--tile-fill': 'var(--accent-soft)', '--tile-track': 'var(--surface)' },
  dark: { '--tile-fill': 'var(--surface)', '--tile-track': 'var(--line)' },
}

/** Every custom property one side declares, for :root or for a preview drawn in the other scheme. */
export function sideVars(tokens: Tokens, scheme: Scheme): Readonly<Record<`--${string}`, string>> {
  return { ...Object.fromEntries(TOKENS.map((t) => [cssVar(t), tokens[t]])), ...SCHEME_VARS[scheme] }
}

/** `:root{…}` for one side. */
export function sideCss(tokens: Tokens, scheme: Scheme): string {
  const vars = Object.entries(sideVars(tokens, scheme)).map(([name, value]) => `${name}:${value}`)
  return `:root{color-scheme:${scheme};${vars.join(';')}}`
}
