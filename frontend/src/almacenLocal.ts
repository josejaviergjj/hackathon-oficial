// Lo que se guarda en el navegador (localStorage). Todo pasa por aquí para que
// las claves estén en un solo sitio.

export const CLAVES = {
  sesion: 'caja.sesion',
  /** Sesión del organizador guardada mientras entra a la caja de un stand. */
  sesionOrganizador: 'caja.sesionOrganizador',
  config: 'caja.config',
  tasa: 'caja.tasa',
  productos: (standId: string) => `caja.productos.${standId}`,
  listas: (standId: string) => `caja.listas.${standId}`,
  stand: (standId: string) => `caja.stand.${standId}`,
  ventasDelDia: (standId: string) => `caja.ventas.${standId}`,
  pedidos: (standId: string) => `caja.pedidos.${standId}`,
  cola: 'caja.cola',
  rechazadas: 'caja.rechazadas',
  simularSinInternet: 'caja.simularSinInternet',
  datosFalsos: 'caja.datosFalsos',
  mock: 'caja.mock.db.v3', // v3: stands de la feria (Gurumis, Sugar Bloom, Amazonas Shop y Pescalo)
  dispositivo: 'caja.dispositivo',
  menuPlegado: 'caja.menuPlegado',
  respaldo: 'caja.respaldo',
  ultimaSincronizacion: 'caja.ultimaSincronizacion',
} as const

export function leer<T>(clave: string, porDefecto: T): T {
  try {
    const texto = localStorage.getItem(clave)
    return texto === null ? porDefecto : (JSON.parse(texto) as T)
  } catch {
    return porDefecto
  }
}

export function guardar(clave: string, valor: unknown): void {
  localStorage.setItem(clave, JSON.stringify(valor))
}

export function borrar(clave: string): void {
  localStorage.removeItem(clave)
}
