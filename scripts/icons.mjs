#!/usr/bin/env node
// Draws the Home Screen icons and splash screens from public/icon.svg, with the Playwright the repo
// already has. Run `node scripts/icons.mjs` after changing the mark, the default palettes or a size in
// src/pwa/assets.ts, and commit what it writes. The same inputs write the same bytes.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'
import { APPLE_TOUCH_ICON, MANIFEST_ICONS, SCREENS, SPLASH_MARK, splashFile } from '../src/pwa/assets.ts'
import { DEFAULT_APPEARANCE, themeFor } from '../src/theme/appearance.ts'

const PUBLIC = path.resolve(import.meta.dirname, '..', 'public')
const svg = fs.readFileSync(path.join(PUBLIC, 'icon.svg'), 'utf8')
// The icon's own background: a full-bleed icon is the mark on it, so its rounded corners vanish.
const rose = /<rect[^>]*fill="(#[0-9a-f]{6})"/i.exec(svg)[1]
const [lightBg, darkBg] = themeFor(DEFAULT_APPEARANCE).colors

/** Every size in image pixels. `bg` null leaves the corners transparent. */
const jobs = [
  // The maskable icon may be cut to a circle 80% wide: at 80% the envelope's corners stay inside it.
  ...MANIFEST_ICONS.map(({ file, size, purpose }) => ({ file, width: size, height: size, mark: purpose === 'maskable' ? Math.round(size * 0.8) : size, bg: purpose === 'maskable' ? rose : null })),
  { file: APPLE_TOUCH_ICON.file, width: APPLE_TOUCH_ICON.size, height: APPLE_TOUCH_ICON.size, mark: APPLE_TOUCH_ICON.size, bg: rose },
  ...SCREENS.flatMap((screen) =>
    [
      ['light', lightBg],
      ['dark', darkBg],
    ].map(([scheme, bg]) => ({ file: splashFile(screen, scheme), width: screen.width * screen.ratio, height: screen.height * screen.ratio, mark: SPLASH_MARK * screen.ratio, bg })),
  ),
]

// A canvas, not a page screenshot: the compositor rasterizes a large page in tiles that antialias a
// little differently from run to run, while the mark drawn at its own size on whole pixels does not.
const draw = async ({ svg, width, height, mark, bg }) => {
  const image = new Image()
  image.src = `data:image/svg+xml;base64,${btoa(svg.replace('<svg ', `<svg width="${mark}" height="${mark}" `))}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (bg) {
    context.fillStyle = bg
    context.fillRect(0, 0, width, height)
  }
  context.drawImage(image, Math.floor((width - mark) / 2), Math.floor((height - mark) / 2))
  return canvas.toDataURL('image/png').split(',')[1]
}

// Software rendering and one color profile, so the bytes don't depend on the machine's GPU.
const browser = await chromium.launch({ args: ['--disable-gpu', '--force-color-profile=srgb'] })
try {
  const tab = await browser.newPage()
  for (const job of jobs) {
    const out = path.join(PUBLIC, job.file)
    fs.mkdirSync(path.dirname(out), { recursive: true })
    fs.writeFileSync(out, Buffer.from(await tab.evaluate(draw, { svg, ...job }), 'base64'))
    console.log(`${job.file} ${job.width}x${job.height}`)
  }
} finally {
  await browser.close()
}
