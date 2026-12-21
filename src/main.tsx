import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Self-hosted and bundled, so the app makes no font request of its own and
// works offline. Imported before index.css, which names it in --font-sans.
import '@fontsource-variable/figtree'
import './index.css'
import App from './app/App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
