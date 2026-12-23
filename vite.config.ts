import { execSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'
import { APPLE_TOUCH_ICON, MANIFEST_ICONS, SCREENS, splashFile, splashMedia, type SplashScheme } from './src/pwa/assets.ts'
import { BOOT_SCRIPT, DEFAULT_APPEARANCE, themeFor } from './src/theme/appearance.ts'
import { TEXT_BOOT_SCRIPT } from './src/theme/textSize.ts'

const { css, colors } = themeFor(DEFAULT_APPEARANCE)

/** STASH_VERSION wins, so the update journey can build a second version of the same commit. */
function version(): string {
  if (process.env.STASH_VERSION) return process.env.STASH_VERSION
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return 'dev'
  }
}

// Baked into index.html so the first paint already has the default theme, and the boot script, before
// the app's script, swaps in a stored one. The boot script expects the light meta first.
function theme(): Plugin {
  return {
    name: 'stash-theme',
    transformIndexHtml: () => [
      { tag: 'style', attrs: { id: 'stash-theme' }, children: css, injectTo: 'head' },
      { tag: 'meta', attrs: { name: 'theme-color', media: '(prefers-color-scheme: light)', content: colors[0] }, injectTo: 'head' },
      { tag: 'meta', attrs: { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: colors[1] }, injectTo: 'head' },
      { tag: 'script', children: BOOT_SCRIPT, injectTo: 'head' },
      { tag: 'script', children: TEXT_BOOT_SCRIPT, injectTo: 'head' },
    ],
  }
}

// What a Home Screen install shows before the app has drawn anything: scripts/icons.mjs draws them.
// Dark comes first, so a phone that takes the first match only takes it in dark mode.
function homeScreen(): Plugin {
  let base = '/'
  return {
    name: 'stash-home-screen',
    configResolved: (config) => {
      base = config.base
    },
    transformIndexHtml: () => [
      { tag: 'link', attrs: { rel: 'apple-touch-icon', href: base + APPLE_TOUCH_ICON.file }, injectTo: 'head' },
      ...(['dark', 'light'] as const satisfies readonly SplashScheme[]).flatMap((scheme) =>
        SCREENS.map((screen) => ({ tag: 'link', attrs: { rel: 'apple-touch-startup-image', media: splashMedia(screen, scheme), href: base + splashFile(screen, scheme) }, injectTo: 'head' as const })),
      ),
    ],
  }
}

// main.tsx loads the dev seed behind import.meta.env.DEV; this proves the build dropped it.
function noDevSeed(): Plugin {
  return {
    name: 'stash-no-dev-seed',
    apply: 'build',
    generateBundle(_, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue
        const leaked = chunk.moduleIds.filter((id) => /[\\/]src[\\/]budget[\\/](seed|dev)\.ts$/.test(id))
        if (leaked.length > 0) this.error(`dev seed code reached ${chunk.fileName}: ${leaked.join(', ')}`)
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  test: { include: ['src/**/*.test.{ts,tsx}'] },
  // GitHub Pages serves the app at https://p6exe.github.io/stash-budget/
  base: '/stash-budget/',
  define: { __STASH_VERSION__: JSON.stringify(version()) },
  plugins: [
    react(),
    theme(),
    homeScreen(),
    noDevSeed(),
    VitePWA({
      // A new version waits for a safe moment (src/pwa/update.ts), never reloading under someone typing.
      registerType: 'prompt',
      injectRegister: false,
      // The svgs come in by globPatterns and the manifest's icons by themselves. The splash screens stay
      // out: each phone wants only one, and iOS fetches it when the app is added to the Home Screen, online.
      includeAssets: [APPLE_TOUCH_ICON.file],
      workbox: {
        // The default pattern leaves fonts out, so an offline launch would fall back to system fonts.
        // No png, so splash/ stays out.
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        // Only the first install takes the page at once. An update waits for SKIP_WAITING from the page.
        clientsClaim: true,
        // "open it directly" puts a calendar file in this cache and goes to its url. Only the cache
        // answers it, never the app shell.
        navigateFallbackDenylist: [/\/calendar\//],
        runtimeCaching: [{ urlPattern: /\/calendar\/[^/]+\.ics$/, handler: 'CacheOnly', options: { cacheName: 'stash-calendar' } }],
      },
      manifest: {
        name: 'Stash: Envelope Budget',
        short_name: 'Stash',
        description: 'Envelope budgeting that lives on your phone.',
        display: 'standalone',
        id: '/stash-budget/',
        scope: '/stash-budget/',
        start_url: '/stash-budget/',
        // A manifest cannot follow light/dark, so Android's splash uses the light palette. iOS uses the startup images.
        background_color: colors[0],
        theme_color: colors[0],
        icons: [
          ...MANIFEST_ICONS.map(({ file, size, purpose }) => ({ src: file, sizes: `${size}x${size}`, type: 'image/png', purpose })),
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
    }),
  ],
})
