// Estado de la conexión (el GIRO: "se fue el internet").
// Hay conexión si: no está activado "Simular sin internet", el navegador dice
// que está en línea (navigator.onLine) y la última llamada al backend no falló.
// api.ts avisa aquí de cada éxito o fallo de red.

import { useSyncExternalStore } from 'react'
import { CLAVES, guardar, leer } from './almacenLocal'

interface EstadoRed {
  simulado: boolean
  navegadorEnLinea: boolean
  /** La última llamada no llegó al servidor. */
  fallo: boolean
}

let estado: EstadoRed = {
  simulado: leer(CLAVES.simularSinInternet, false),
  navegadorEnLinea: navigator.onLine,
  fallo: false,
}
const oyentes = new Set<() => void>()

function cambiar(cambios: Partial<EstadoRed>) {
  const nuevo = { ...estado, ...cambios }
  if (nuevo.simulado === estado.simulado && nuevo.navegadorEnLinea === estado.navegadorEnLinea && nuevo.fallo === estado.fallo)
    return
  estado = nuevo
  oyentes.forEach((o) => o())
}

export const hayConexion = () => !estado.simulado && estado.navegadorEnLinea && !estado.fallo
/** ¿Se puede intentar llamar al backend? (no si es simulado o el navegador está sin red) */
export const sePuedeIntentar = () => !estado.simulado && estado.navegadorEnLinea

export const marcarFallo = () => cambiar({ fallo: true })
export const marcarExito = () => cambiar({ fallo: false })

export function setSimularSinInternet(valor: boolean) {
  guardar(CLAVES.simularSinInternet, valor)
  cambiar({ simulado: valor, fallo: false })
}

window.addEventListener('online', () => cambiar({ navegadorEnLinea: true, fallo: false }))
window.addEventListener('offline', () => cambiar({ navegadorEnLinea: false }))

export function suscribirRed(oyente: () => void): () => void {
  oyentes.add(oyente)
  return () => oyentes.delete(oyente)
}

export function useRed() {
  const s = useSyncExternalStore(suscribirRed, () => estado)
  return { ...s, enLinea: !s.simulado && s.navegadorEnLinea && !s.fallo }
}
