// Punto de entrada del catálogo público (Issue #8).
// Para conectarlo (Diego):
//   const standId = standIdDesdeRuta()
//   if (standId) return <CatalogoPublico standId={standId} />   // ruta /c/:standId, sin login
//   ...y en la caja: <BotonVerQR standId={usuario.standId} />
export { default as CatalogoPublico } from './CatalogoPublico'
export { default as BotonVerQR } from './BotonVerQR'
export { standIdDesdeRuta, urlCatalogo } from './api'
// Pantalla del panel del emprendedor (Issue #12): <MiCatalogo standId={usuario.standId} />
export { default as MiCatalogo } from './MiCatalogo'
