// "En vivo" entre varios dispositivos del mismo stand (#33): repite una carga cada cierto
// tiempo mientras hay internet y la pestaña está a la vista, y también al volver a ella.
import { useEffect, useRef } from 'react'
import { useRed } from './red'

export function useCadaRato(cargar: () => unknown, ms: number, activo = true) {
  const { enLinea } = useRed()
  const ultima = useRef(cargar)
  useEffect(() => {
    ultima.current = cargar
  })

  useEffect(() => {
    if (!activo || !enLinea) return
    const siSeVe = () => {
      if (document.visibilityState === 'visible') ultima.current()
    }
    const id = setInterval(siSeVe, ms)
    document.addEventListener('visibilitychange', siSeVe)
    window.addEventListener('focus', siSeVe)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', siSeVe)
      window.removeEventListener('focus', siSeVe)
    }
  }, [ms, activo, enLinea])
}
