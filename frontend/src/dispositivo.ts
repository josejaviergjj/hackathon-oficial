// Identidad de esta caja (para el panel de sincronización del organizador).
// El id se crea una sola vez y queda en localStorage; va en cada latido y en la sincronización.

import { CLAVES, guardar, leer } from './almacenLocal'

export interface Dispositivo {
  id: string
  nombre: string
}

/** El id se crea una sola vez por dispositivo y queda en localStorage. */
export function dispositivo(nombrePorDefecto = 'Caja'): Dispositivo {
  const guardado = leer<Dispositivo | null>(CLAVES.dispositivo, null)
  if (guardado?.id) return guardado
  const nuevo = { id: crypto.randomUUID(), nombre: nombrePorDefecto }
  guardar(CLAVES.dispositivo, nuevo)
  return nuevo
}

export function renombrarDispositivo(nombre: string) {
  guardar(CLAVES.dispositivo, { ...dispositivo(), nombre: nombre.trim() || 'Caja' })
}
