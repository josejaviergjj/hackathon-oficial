import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { CatalogoPublico, standIdDesdeRuta } from './catalogo'

// /c/<standId> es el catálogo público del QR (sin login); lo demás es la caja.
const standIdCatalogo = standIdDesdeRuta()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {standIdCatalogo ? <CatalogoPublico standId={standIdCatalogo} /> : <App />}
  </StrictMode>,
)
