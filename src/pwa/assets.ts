// The images a Home Screen install uses, in one list that scripts/icons.mjs draws and vite.config.ts
// links, so a size can't be drawn and never linked, or linked and never drawn. Paths are relative to
// public/ and to the base. No DOM here: vite.config.ts and a plain node script import it.

export type Icon = { readonly file: string; readonly size: number; readonly purpose: 'any' | 'maskable' }

/** What the manifest names. The maskable one fills the square, with the mark inside the safe zone. */
export const MANIFEST_ICONS: readonly Icon[] = [
  { file: 'icons/icon-192.png', size: 192, purpose: 'any' },
  { file: 'icons/icon-512.png', size: 512, purpose: 'any' },
  { file: 'icons/maskable-512.png', size: 512, purpose: 'maskable' },
]

/** iOS fills transparency with black and rounds the corners itself, so this one is a full opaque square. */
export const APPLE_TOUCH_ICON: Icon = { file: 'icons/apple-touch-icon.png', size: 180, purpose: 'maskable' }

/** A phone in portrait, in CSS pixels, and how many image pixels each has. */
export type Screen = { readonly width: number; readonly height: number; readonly ratio: 2 | 3; readonly phones: string }

export const SCREENS: readonly Screen[] = [
  { width: 375, height: 667, ratio: 2, phones: 'SE' },
  { width: 375, height: 812, ratio: 3, phones: '12 mini, 13 mini' },
  { width: 390, height: 844, ratio: 3, phones: '12, 13, 14' },
  { width: 393, height: 852, ratio: 3, phones: '14 Pro, 15, 15 Pro, 16' },
  { width: 402, height: 874, ratio: 3, phones: '16 Pro' },
  { width: 428, height: 926, ratio: 3, phones: '12 Pro Max, 13 Pro Max, 14 Plus' },
  { width: 430, height: 932, ratio: 3, phones: '14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus' },
  { width: 440, height: 956, ratio: 3, phones: '16 Pro Max' },
]

export type SplashScheme = 'light' | 'dark'

export const splashFile = ({ width, height, ratio }: Screen, scheme: SplashScheme): string => `splash/${scheme}-${width * ratio}x${height * ratio}.png`

/** The media query iOS matches a startup image against. Only dark names a color scheme, so light is what any other phone gets. */
export function splashMedia({ width, height, ratio }: Screen, scheme: SplashScheme): string {
  const media = `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`
  return scheme === 'dark' ? `${media} and (prefers-color-scheme: dark)` : media
}

/** The mark's size on a splash screen, in CSS pixels. */
export const SPLASH_MARK = 128
