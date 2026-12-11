import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { CatalogoPublico, standIdDesdeRuta } from './catalogo'
import { Inscripcion, MiPasaporte, rutaPasaporte } from './pasaporteFeria'
import { esRutaFeria } from './feria/api'
import FeriaPublica from './feria/FeriaPublica'
import { CLAVES, leer } from './almacenLocal'

// Páginas públicas (sin login): /c/<standId> es el catálogo del QR del stand,
// /pasaporte la inscripción (QR de la entrada) y /pasaporte/<llave> el pasaporte
// del visitante. Todo lo demás es la caja.
const standIdCatalogo = standIdDesdeRuta()
const rutaPas = rutaPasaporte()
// /feria es la página de todas las tiendas. En "/" la ve quien no tiene sesión en este
// dispositivo; las cajas entran por /entrar (o ya tienen la sesión guardada).
const verFeria = esRutaFeria() || (window.location.pathname === '/' && !leer(CLAVES.sesion, null))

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
