import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { CatalogoPublico, standIdDesdeRuta } from './catalogo'
import { Inscripcion, MiPasaporte, rutaPasaporte } from './pasaporteFeria'
import { esRutaFeria } from './feria/api'
import FeriaPublica from './feria/FeriaPublica'

// Páginas públicas (sin login): /c/<standId> es el catálogo del QR del stand,
// /pasaporte la inscripción (QR de la entrada) y /pasaporte/<llave> el pasaporte
// del visitante. Todo lo demás es la caja.
const standIdCatalogo = standIdDesdeRuta()
const rutaPas = rutaPasaporte()
// La feria (todas las tiendas) es la página principal: "/" y "/feria".
// Las cajas y el organizador entran por /entrar (ahí sigue su sesión guardada).
const verFeria = esRutaFeria() || window.location.pathname === '/'

function Pagina() {
  if (rutaPas?.tipo === 'inscripcion') return <Inscripcion />
  if (rutaPas?.tipo === 'tarjeta') return <MiPasaporte llave={rutaPas.llave} />
  if (standIdCatalogo) return <CatalogoPublico standId={standIdCatalogo} />
  if (verFeria) return <FeriaPublica />
  return <App />
}

// Service worker: la app abre aunque se recargue sin internet (ver public/sw.js).
// Solo en producción: en desarrollo estorbaría a la recarga de Vite.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('No se pudo registrar el service worker', e))
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Pagina />
  </StrictMode>,
)
