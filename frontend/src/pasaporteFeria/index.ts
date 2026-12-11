// Pasaporte de la feria (Issue #17). Ojo: carpeta pasaporteFeria (src/pasaporte.ts es de la caja). Para conectarlo (Diego), en main.tsx antes de <App/>:
//   const ruta = rutaPasaporte()
//   ruta?.tipo === 'inscripcion' → <Inscripcion />            (/pasaporte, sin login)
//   ruta?.tipo === 'tarjeta'     → <MiPasaporte llave={ruta.llave} />  (/pasaporte/<llave>, sin login)
// y en el menú del organizador: <PanelPasaporte />
export { default as Inscripcion } from './Inscripcion'
export { default as MiPasaporte } from './MiPasaporte'
export { rutaPasaporte, URL_ENTRADA } from './api'
export { default as PanelPasaporte } from './PanelPasaporte'
