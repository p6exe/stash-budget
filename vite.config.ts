import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves the app at https://p6exe.github.io/stash-budget/
  base: '/stash-budget/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon.svg'],
      manifest: {
        name: 'Stash: Envelope Budget',
        short_name: 'Stash',
        description: 'Envelope budgeting that lives on your phone.',
        display: 'standalone',
        start_url: '.',
        background_color: '#f8f5f2',
        theme_color: '#d6457a',
        // TODO (Phase 11): add 192px and 512px PNG icons and an apple-touch-icon.
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
})
