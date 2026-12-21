import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'
import { BOOT_SCRIPT, DEFAULT_APPEARANCE, themeFor } from './src/theme/appearance.ts'

const { css, colors } = themeFor(DEFAULT_APPEARANCE)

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
  plugins: [
    react(),
    theme(),
    noDevSeed(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon.svg'],
      workbox: {
        // The default pattern leaves fonts out, so an offline launch would fall back to system fonts.
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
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
        start_url: '.',
        // A manifest cannot follow light/dark, so the splash uses the light palette.
        background_color: colors[0],
        theme_color: colors[0],
        // TODO (Phase 11): add 192px and 512px PNG icons and an apple-touch-icon.
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
})
