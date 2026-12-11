import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { CatalogoPublico, standIdDesdeRuta } from './catalogo'

// /c/<standId> es el catálogo público del QR (sin login); lo demás es la caja.
const standIdCatalogo = standIdDesdeRuta()

// Service worker: la app abre aunque se recargue sin internet (ver public/sw.js).
// Solo en producción: en desarrollo estorbaría a la recarga de Vite.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('No se pudo registrar el service worker', e))
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {standIdCatalogo ? <CatalogoPublico standId={standIdCatalogo} /> : <App />}
  </StrictMode>,
)
