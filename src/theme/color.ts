// Color math on six-digit hex strings. vite.config.ts reaches this through palette.ts, so it must
// stay free of DOM globals.

export type Hex = `#${string}`

type Rgb = readonly [r: number, g: number, b: number]

const HEX = /^#[0-9a-f]{6}$/i

/** A six-digit hex color, lowercased, or null. The only door from outside text to Hex. */
export function parseHex(text: string): Hex | null {
  return HEX.test(text) ? (text.toLowerCase() as Hex) : null
}

function rgb(hex: Hex): Rgb {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb
}

function toHex(channels: Rgb): Hex {
  return `#${channels.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('')}`
}

/** `a` laid over `b` at `amount` (0 is b, 1 is a), per sRGB channel. */
export function mix(a: Hex, b: Hex, amount: number): Hex {
  const [x, y] = [rgb(a), rgb(b)]
  return toHex(x.map((c, i) => c * amount + y[i] * (1 - amount)) as unknown as Rgb)
}

/** WCAG 2 contrast ratio of two colors, from 1 to 21. Any alpha digits are ignored. */
export function contrast(a: Hex, b: Hex): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function luminance(hex: Hex): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export type Hsl = { readonly h: number; readonly s: number; readonly l: number }

export function toHsl(hex: Hex): Hsl {
  const [r, g, b] = rgb(hex).map((c) => c / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return { h: 0, s: 0, l }
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: h * 60, s, l }
}

export function fromHsl({ h, s, l }: Hsl): Hex {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return toHex([(r + m) * 255, (g + m) * 255, (b + m) * 255])
}
