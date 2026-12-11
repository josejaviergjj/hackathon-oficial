// Latido de la caja: cada 15 s le dice al servidor cuántas ventas tiene en la cola.
// Sin internet el latido falla en silencio: el servidor deduce "sin conexión" tras
// 45 s sin latidos. Con "Simular sin internet" el latido SÍ sale
// (simulandoSinInternet: true) para que el panel marque la caja al instante en la
// demo; las ventas siguen yendo a la cola.

import { useEffect } from 'react'
import { mandarLatido } from './api'
import { CLAVES, leer } from './almacenLocal'
import { useCola } from './cola'
import { dispositivo } from './dispositivo'
import { useRed } from './red'

export const CADA_MS = 15_000

/** Manda latidos mientras haya una caja abierta (emprendedor con stand). */
export function useLatido(standId: string | null, nombrePorDefecto: string) {
  const { cola } = useCola()
  const { simulado } = useRed()
  const pendientes = cola.filter((v) => v.standId === standId).length

  useEffect(() => {
    if (!standId) return
    const yo = dispositivo(nombrePorDefecto)
    const latir = () => {
      const ultima = leer<string | null>(CLAVES.ultimaSincronizacion, null)
      mandarLatido({
        dispositivoId: yo.id,
        standId,
        nombre: nombrePorDefecto, // "Caja de <usuario>": si la laptop la usa otro, sale el nombre nuevo
        pendientes: leer<{ standId: string }[]>(CLAVES.cola, []).filter((v) => v.standId === standId).length,
        ...(ultima ? { ultimaSincronizacion: ultima } : {}),
        simulandoSinInternet: leer(CLAVES.simularSinInternet, false),
      }).catch(() => {}) // sin internet: se reintenta en el próximo latido
    }
    latir()
    const t = setInterval(latir, CADA_MS)
    return () => clearInterval(t)
    // Al cambiar la cola o el interruptor se manda uno enseguida (el panel lo ve al instante).
  }, [standId, nombrePorDefecto, pendientes, simulado])
}

