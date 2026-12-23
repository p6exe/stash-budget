import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Latin subsets only: a package's index.css pulls every subset into dist and the precache.
import '@fontsource/nunito/latin-900.css'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import './index.css'
import App from './App.tsx'
import { startUpdates } from './pwa/register.ts'
import { startAppearance } from './theme/live.ts'
import { startTextSize } from './theme/textSizeLive.ts'

if (import.meta.env.DEV) await import('./budget/dev.ts').then((dev) => dev.applyDevUrl())

startAppearance()
startTextSize()
if (import.meta.env.PROD) startUpdates()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
