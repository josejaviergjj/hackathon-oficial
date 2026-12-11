// Respaldo de los datos del servidor en el navegador del organizador.
// En Render gratis el disco se borra al redesplegar o dormirse: el backend vuelve
// a la semilla. Cada 60 s miramos /health y, si el servidor sigue siendo el mismo
// (mismo datos.creadosEn), bajamos el respaldo y lo guardamos. Si cambió y el
// respaldo tenía ventas, NO lo pisamos: avisamos para restaurarlo.

import { useCallback, useEffect, useState } from 'react'
import { getHealth, getRespaldo, restaurarRespaldo, type Respaldo } from './api'
import { borrar, CLAVES, guardar, leer } from './almacenLocal'
import { useRed } from './red'

const CADA_MS = 60_000

export function ventasDelRespaldo(r: Respaldo | null): number {
  const v = r?.datos?.ventas
  if (!v) return 0
  return Array.isArray(v) ? v.length : Object.keys(v as object).length
}

/** Baja un respaldo nuevo y lo guarda (después de restaurar o de cargar la demo). */
export async function refrescarRespaldo() {
  const r = await getRespaldo()
  guardar(CLAVES.respaldo, r)
  return r
}

export function useRespaldo(activo: boolean) {
  const { enLinea } = useRed()
  const [reinicio, setReinicio] = useState<Respaldo | null>(null)
  const [ultimo, setUltimo] = useState<string | null>(() => leer<Respaldo | null>(CLAVES.respaldo, null)?.creadoEn ?? null)

  const revisar = useCallback(async () => {
    try {
      const salud = await getHealth()
      const guardado = leer<Respaldo | null>(CLAVES.respaldo, null)
      const creadosEn = salud.datos?.creadosEn
      if (guardado && creadosEn && creadosEn !== guardado.datosCreadosEn && ventasDelRespaldo(guardado) > 0) {
        setReinicio(guardado) // el servidor se reinició: se guarda el respaldo bueno
        return
      }
      const r = await refrescarRespaldo()
      setUltimo(r.creadoEn)
    } catch {
      // Sin internet o sin permiso: se intenta en el próximo ciclo.
    }
  }, [])

  useEffect(() => {
    if (!activo || !enLinea || reinicio) return
    revisar()
    const t = setInterval(revisar, CADA_MS)
    return () => clearInterval(t)
  }, [activo, enLinea, reinicio, revisar])

  async function restaurar() {
    if (!reinicio) return null
    const r = await restaurarRespaldo(reinicio)
    await refrescarRespaldo()
    setReinicio(null)
    return r
  }

  /** El organizador decide seguir con los datos actuales del servidor. */
  async function descartar() {
    await refrescarRespaldo()
    setReinicio(null)
  }

  /** El respaldo es de otros datos (409 RESPALDO_DE_OTROS_DATOS): se borra para que no vuelva a preguntar. */
  function olvidar() {
    borrar(CLAVES.respaldo)
    setReinicio(null)
  }

  return { reinicio, ultimo, restaurar, descartar, olvidar }
}
