import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'
import { DEFAULT_THEME, themeCss, tokensFor } from './src/theme/palette.ts'

const light = tokensFor(DEFAULT_THEME, 'light')
const dark = tokensFor(DEFAULT_THEME, 'dark')

// Baked into index.html so the first paint, before any script runs, already has the palette.
function theme(): Plugin {
  return {
    name: 'stash-theme',
    transformIndexHtml: () => [
      { tag: 'style', attrs: { id: 'stash-theme' }, children: themeCss(DEFAULT_THEME), injectTo: 'head' },
      { tag: 'meta', attrs: { name: 'theme-color', media: '(prefers-color-scheme: light)', content: light.bg }, injectTo: 'head' },
      { tag: 'meta', attrs: { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: dark.bg }, injectTo: 'head' },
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
      },
      manifest: {
        name: 'Stash: Envelope Budget',
        short_name: 'Stash',
        description: 'Envelope budgeting that lives on your phone.',
        display: 'standalone',
        start_url: '.',
        // A manifest cannot follow light/dark, so the splash uses the light palette.
        background_color: light.bg,
        theme_color: light.bg,
        // TODO (Phase 11): add 192px and 512px PNG icons and an apple-touch-icon.
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
})
