// What the person chose for how stash looks, how it is kept in localStorage, and the stylesheet it
// makes. Appearance never goes in Dexie: the first paint must know it, and an IndexedDB read is
// never ready that early. vite.config.ts imports this file, so it must stay free of DOM globals.
import { parseHex, type Hex } from './color.ts'
import { PRESET_IDS, PRESETS, customSide, sideCss, type PresetId, type Scheme, type Tokens } from './palette.ts'

/** "match phone" follows the phone's setting, live; light and dark win over it. */
export const MODES = ['phone', 'light', 'dark'] as const
export type Mode = (typeof MODES)[number]

export type PaletteId = PresetId | 'custom'

export type Side = {
  readonly palette: PaletteId
  /** Kept while a preset is chosen, so going back to custom finds the color again. */
  readonly custom: Hex
}

export type Appearance = { readonly mode: Mode } & Readonly<Record<Scheme, Side>>

export const DEFAULT_APPEARANCE: Appearance = {
  mode: 'phone',
  light: { palette: 'rose', custom: PRESETS.rose.light.accent },
  dark: { palette: 'grape', custom: PRESETS.grape.dark.accent },
}

export type SideReading = { readonly tokens: Tokens; readonly nudged: boolean }

export function readSide(side: Side, scheme: Scheme): SideReading {
  return side.palette === 'custom' ? customSide(side.custom, scheme) : { tokens: PRESETS[side.palette][scheme], nudged: false }
}

export type Theme = {
  readonly css: string
  /** The theme-color for the `(prefers-color-scheme: light)` meta, then the dark one. */
  readonly colors: readonly [Hex, Hex]
}

export function themeFor(appearance: Appearance): Theme {
  const light = readSide(appearance.light, 'light').tokens
  const dark = readSide(appearance.dark, 'dark').tokens
  switch (appearance.mode) {
    case 'phone':
      return { css: `${sideCss(light, 'light')}@media (prefers-color-scheme: dark){${sideCss(dark, 'dark')}}`, colors: [light.bg, dark.bg] }
    case 'light':
      return { css: sideCss(light, 'light'), colors: [light.bg, light.bg] }
    case 'dark':
      return { css: sideCss(dark, 'dark'), colors: [dark.bg, dark.bg] }
  }
}

// ---- storage ---------------------------------------------------------------------------------

export const STORAGE_KEY = 'stash.appearance'
const VERSION = 1

/** What is stored: the choice, and beside it the theme it makes, which the boot script applies as is. */
export type Stored = { readonly v: typeof VERSION; readonly choice: Appearance } & Theme

export function storedFor(choice: Appearance): Stored {
  return { v: VERSION, choice, ...themeFor(choice) }
}

/** The stored choice, or the default for anything missing, unreadable or of another version. */
export function parseStored(raw: string | null): Appearance {
  try {
    const { v, choice } = JSON.parse(raw ?? 'null') ?? {}
    return (v === VERSION && parseAppearance(choice)) || DEFAULT_APPEARANCE
  } catch {
    return DEFAULT_APPEARANCE
  }
}

/** A choice from anywhere outside the app, such as a backup file. null unless every part of it is one. */
export function parseAppearance(choice: unknown): Appearance | null {
  if (typeof choice !== 'object' || choice === null) return null
  const { mode, light, dark } = choice as Record<string, unknown>
  if (!MODES.includes(mode as Mode)) return null
  const lightSide = parseSide(light)
  const darkSide = parseSide(dark)
  return lightSide && darkSide ? { mode: mode as Mode, light: lightSide, dark: darkSide } : null
}

function parseSide(side: unknown): Side | null {
  if (typeof side !== 'object' || side === null) return null
  const { palette, custom } = side as Record<string, unknown>
  const hex = typeof custom === 'string' ? parseHex(custom) : null
  const isPalette = palette === 'custom' || PRESET_IDS.includes(palette as PresetId)
  return isPalette && hex ? { palette: palette as PaletteId, custom: hex } : null
}

/**
 * Runs in <head> before the app's script, so the first paint already has the stored theme. It only
 * copies what the app computed: no palette logic, so it never goes stale.
 */
export const BOOT_SCRIPT = `try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(STORAGE_KEY)}));if(s&&s.v===${VERSION}&&typeof s.css=="string"){document.getElementById("stash-theme").textContent=s.css;var m=document.querySelectorAll('meta[name="theme-color"]');m[0].content=s.colors[0];m[1].content=s.colors[1]}}catch(e){}`
