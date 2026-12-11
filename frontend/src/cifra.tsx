// Cifra del panel: título, número grande que sube animado y un detalle.
import { useEffect, useRef, useState } from 'react'
import { Icono, type NombreIcono } from './iconos'

/** Separa "$ 1.234,56" en prefijo, número y sufijo para animarlo sin perder el formato. */
function partir(valor: string) {
  const m = valor.match(/^(.*?)(-?[\d.]+(?:,\d+)?)(.*)$/)
  if (!m) return null
  const decimales = m[2].includes(',') ? m[2].split(',')[1].length : 0
  const n = Number(m[2].replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? { antes: m[1], n, despues: m[3], decimales } : null
}

function NumeroAnimado({ valor }: { valor: string }) {
  const p = partir(valor)
  const [actual, setActual] = useState(p ? 0 : NaN)
  const desde = useRef(0)
  useEffect(() => {
    if (!p) return
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const inicio = performance.now()
    const de = desde.current
    const dur = quieto ? 0 : 900
    let id = 0
    const paso = (t: number) => {
      const k = dur ? Math.min(1, (t - inicio) / dur) : 1
      const suave = 1 - Math.pow(1 - k, 3)
      setActual(de + (p.n - de) * suave)
      if (k < 1) id = requestAnimationFrame(paso)
      else desde.current = p.n
    }
    id = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor])
  if (!p) return <>{valor}</>
  const texto = actual.toLocaleString('es-VE', { minimumFractionDigits: p.decimales, maximumFractionDigits: p.decimales })
  return (
    <>
      {p.antes}
      {texto}
      {p.despues}
    </>
  )
}

export function Cifra({
  titulo,
  valor,
  detalle,
  icono,
  tono = 'acento',
  destacada,
}: {
  titulo: string
  valor: string
  detalle?: string
  icono?: NombreIcono
  tono?: 'acento' | 'ok' | 'info' | 'violeta'
  destacada?: boolean
}) {
  return (
    <div className={`cifra cifra--${tono} ${destacada ? 'cifra--destacada' : ''}`}>
      <div className="cifra__cabeza">
        <span className="cifra__titulo">{titulo}</span>
        {icono && (
          <span className="cifra__icono" aria-hidden="true">
            <Icono nombre={icono} tam={18} />
          </span>
        )}
      </div>
      <strong className="cifra__valor" aria-label={valor}>
        <NumeroAnimado valor={valor} />
      </strong>
      {detalle && <span className="cifra__detalle">{detalle}</span>}
    </div>
  )
}
